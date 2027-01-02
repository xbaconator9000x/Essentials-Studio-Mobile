//! Safe, app-private ZIP ingestion for Essentials / RPG Maker XP projects.
//! Upload is chunked to avoid Android content-URI and large single-IPC payload issues.
//! Original archives are never modified. Editor features use the existing XP backend.

use base64::{engine::general_purpose::STANDARD, Engine as _};
use std::collections::BTreeMap;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use crate::platform::{canonicalize, process_id};
use tauri::{AppHandle, Manager};
use zip::ZipArchive;

// Finished games run to tens of thousands of files and a few gigabytes. These only
// stop an archive made to fill the device. A browser also has to hold a whole
// exported ZIP in memory, so it gets less.
#[cfg(not(target_arch = "wasm32"))]
pub(crate) const MAX_ARCHIVE_BYTES: u64 = 4 * GIB;
#[cfg(target_arch = "wasm32")]
pub(crate) const MAX_ARCHIVE_BYTES: u64 = GIB;
const GIB: u64 = 1024 * 1024 * 1024;
const MAX_CHUNK_BYTES: usize = 256 * 1024;
const MAX_UNPACKED_BYTES: u64 = 2 * MAX_ARCHIVE_BYTES;
const MAX_FILE_BYTES: u64 = GIB;
const MAX_ENTRIES: usize = 300_000;

fn too_large(what: &str, limit: u64) -> String {
    format!("{what} is larger than {} GB, the most this can take", limit / GIB)
}
fn too_many() -> String {
    format!("The project has more than {MAX_ENTRIES} files and folders, the most this can take")
}
/// A full disk is worth saying plainly. `what` says what was being done.
fn disk_error(what: &str, error: &io::Error) -> String {
    if error.kind() == io::ErrorKind::StorageFull {
        return "There is not enough free space on this device. Importing needs room for the ZIP and for everything in it".into();
    }
    format!("{what}: {error}")
}

fn safe_id(id: &str) -> Result<(), String> {
    if !id.starts_with("import-")
        || id.len() > 90
        || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
    {
        return Err("Invalid import ID".into());
    }
    Ok(())
}

pub(crate) fn import_root(app: &AppHandle) -> Result<PathBuf, String> {
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let root = root.join("imports");
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    Ok(root)
}

fn projects_root(app: &AppHandle) -> Result<PathBuf, String> {
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let root = root.join("projects");
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    Ok(root)
}

pub(crate) fn staging_path(root: &Path, id: &str) -> Result<PathBuf, String> {
    safe_id(id)?;
    Ok(root.join(format!("{id}.zip")))
}

fn unique_id() -> Result<String, String> {
    let time = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    Ok(format!("import-{}-{time}", process_id()))
}

#[tauri::command]
pub async fn begin_project_archive_import(app: AppHandle) -> Result<String, String> {
    let root = import_root(&app)?;
    for _ in 0..3 {
        let id = unique_id()?;
        let path = staging_path(&root, &id)?;
        match OpenOptions::new().write(true).create_new(true).open(path) {
            Ok(_) => return Ok(id),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(format!("Could not create import: {e}")),
        }
    }
    Err("Unable to allocate a unique import ID".into())
}

/// Append only at the byte offset acknowledged by the preceding upload.
/// This rejects a replayed chunk after a lost response and an out-of-order
/// chunk rather than silently creating an invalid project archive.
fn append_chunk_at_offset(path: &Path, expected_offset: u64, bytes: &[u8]) -> Result<u64, String> {
    if bytes.is_empty() || bytes.len() > MAX_CHUNK_BYTES {
        return Err("Invalid archive chunk size".into());
    }
    let mut file = OpenOptions::new()
        .append(true)
        .open(path)
        .map_err(|e| e.to_string())?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    if size != expected_offset {
        return Err(format!(
            "Archive upload offset mismatch: expected {size}, received {expected_offset}"
        ));
    }
    let next = size
        .checked_add(bytes.len() as u64)
        .ok_or("Project archive size overflow")?;
    if next > MAX_ARCHIVE_BYTES {
        return Err(too_large("The ZIP", MAX_ARCHIVE_BYTES));
    }
    file.write_all(bytes).map_err(|e| disk_error("Could not copy the ZIP", &e))?;
    Ok(next)
}

#[tauri::command]
pub async fn append_project_archive_chunk(
    app: AppHandle,
    import_id: String,
    expected_offset: u64,
    chunk_base64: String,
) -> Result<u64, String> {
    // A cap on encoded data also limits temporary memory use before decoding.
    if chunk_base64.len() > (MAX_CHUNK_BYTES * 4 / 3 + 8) {
        return Err("Upload chunk exceeds 256 KiB limit".into());
    }
    let bytes = STANDARD
        .decode(chunk_base64.as_bytes())
        .map_err(|_| "Invalid Base64 archive chunk".to_string())?;
    let path = staging_path(&import_root(&app)?, &import_id)?;
    append_chunk_at_offset(&path, expected_offset, &bytes)
}

#[tauri::command]
pub async fn abort_project_archive_import(app: AppHandle, import_id: String) -> Result<(), String> {
    let path = staging_path(&import_root(&app)?, &import_id)?;
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub(crate) fn clean_zip_path(name: &str) -> Result<PathBuf, String> {
    if name.is_empty() || name.contains('\\') || name.contains('\0') || name.contains(':')
        || name.trim_end_matches('/').split('/').any(|part| part.is_empty() || part == "." || part == "..")
        || name.ends_with("//")
    {
        return Err("Archive contains an invalid filename".into());
    }
    let path = Path::new(name);
    if path.components().any(|component| !matches!(component, Component::Normal(_))) {
        return Err("Archive contains path traversal or an absolute path".into());
    }
    Ok(path.to_path_buf())
}

/// zip 2.x indexes files by name and can hide duplicate central-directory
/// entries from ZipArchive::len()/file_names(). Compare its parsed count with
/// the archive's end-of-central-directory count before extraction. That count
/// stops at 65,535, and beyond it the real one is in the ZIP64 record.
fn declared_zip_entry_count(path: &Path) -> Result<usize, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    const MAX_EOCD_SEARCH: u64 = 22 + 65_535;
    let tail_len = size.min(MAX_EOCD_SEARCH) as usize;
    if tail_len < 22 {
        return Err("ZIP archive is too short".into());
    }
    file.seek(SeekFrom::End(-(tail_len as i64))).map_err(|e| e.to_string())?;
    let mut tail = vec![0u8; tail_len];
    file.read_exact(&mut tail).map_err(|e| e.to_string())?;
    for i in (0..=tail_len - 22).rev() {
        if tail[i..i + 4] != [0x50, 0x4b, 0x05, 0x06] {
            continue;
        }
        let read_u16 = |offset: usize| u16::from_le_bytes([tail[i + offset], tail[i + offset + 1]]);
        let comment_len = read_u16(20) as usize;
        if i + 22 + comment_len != tail_len {
            continue;
        }
        if read_u16(4) != 0 || read_u16(6) != 0 || read_u16(8) != read_u16(10) {
            return Err("Multi-disk ZIP archives are not supported".into());
        }
        let entries = read_u16(10);
        if entries == u16::MAX {
            if let Some(entries) = zip64_entry_count(&mut file, size - tail_len as u64 + i as u64)? {
                return Ok(entries);
            }
        }
        return Ok(entries as usize);
    }
    Err("ZIP end-of-central-directory record is missing or invalid".into())
}

/// The count in the ZIP64 record, which a locator just before the ordinary one points to.
/// None when there is no such record, as in an archive of exactly 65,535 files.
fn zip64_entry_count(file: &mut File, end_record: u64) -> Result<Option<usize>, String> {
    let Some(at) = end_record.checked_sub(20) else { return Ok(None) };
    let mut locator = [0u8; 20];
    file.seek(SeekFrom::Start(at)).and_then(|_| file.read_exact(&mut locator)).map_err(|e| e.to_string())?;
    if locator[..4] != [0x50, 0x4b, 0x06, 0x07] { return Ok(None); }
    let long = |bytes: &[u8]| u64::from_le_bytes(bytes.try_into().unwrap_or_default());
    let mut record = [0u8; 56];
    file.seek(SeekFrom::Start(long(&locator[8..16]))).and_then(|_| file.read_exact(&mut record))
        .map_err(|_| "The end of the ZIP is damaged")?;
    if record[..4] != [0x50, 0x4b, 0x06, 0x06] || long(&record[24..32]) != long(&record[32..40]) {
        return Err("The end of the ZIP is damaged".into());
    }
    usize::try_from(long(&record[32..40])).map(Some).map_err(|_| too_many())
}

/// Preflight the entire archive before creating any files. Android's filesystem
/// is case-sensitive, while most desktop XP projects are reopened on Windows:
/// names that differ only by case, DOS device names, or invalid Windows path
/// components would otherwise be silently merged or become inaccessible.
/// Track implicit parent directories too, to catch file/directory collisions.
fn validate_zip_manifest(zip: &mut ZipArchive<File>) -> Result<(), String> {
    use std::collections::HashMap;
    // lowercase path -> (original spelling, is_directory, explicitly listed)
    let mut paths: HashMap<String, (String, bool, bool)> = HashMap::new();
    let mut total_size = 0u64;
    for index in 0..zip.len() {
        let entry = zip.by_index(index).map_err(|e| e.to_string())?;
        clean_zip_path(entry.name())?;
        if let Some(mode) = entry.unix_mode() {
            let kind = mode & 0o170000;
            if kind != 0 && kind != 0o100000 && kind != 0o040000 {
                return Err("Archive contains a symbolic link or special file".into());
            }
        }
        if entry.size() > MAX_FILE_BYTES {
            return Err(too_large("A file in the ZIP", MAX_FILE_BYTES));
        }
        total_size = total_size.checked_add(entry.size()).ok_or("Archive size overflow")?;
        if total_size > MAX_UNPACKED_BYTES {
            return Err(too_large("The unpacked project", MAX_UNPACKED_BYTES));
        }
        let name = entry.name().trim_end_matches('/');
        let components: Vec<&str> = name.split('/').collect();
        for (i, part) in components.iter().enumerate() {
            if part.ends_with('.') || part.ends_with(' ')
                || part.chars().any(|c| c.is_control() || "<>\"|?*".contains(c))
            {
                return Err(format!("ZIP contains a non-portable filename: {name}"));
            }
            let device = part.split('.').next().unwrap_or("").to_ascii_uppercase();
            if matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
                || (device.len() == 4
                    && (device.starts_with("COM") || device.starts_with("LPT"))
                    && matches!(device.as_bytes()[3], b'1'..=b'9'))
            {
                return Err(format!("ZIP contains a reserved Windows filename: {name}"));
            }
            let spelling = components[..=i].join("/");
            let key = spelling.to_lowercase();
            let final_component = i + 1 == components.len();
            let is_dir = !final_component || entry.is_dir();
            match paths.get_mut(&key) {
                Some((existing, was_dir, explicit)) => {
                    if existing != &spelling || *was_dir != is_dir {
                        return Err(format!("ZIP contains colliding project paths: {name}"));
                    }
                    if final_component {
                        if *explicit {
                            return Err(format!("ZIP contains duplicate project paths: {name}"));
                        }
                        *explicit = true;
                    }
                }
                None => {
                    paths.insert(key, (spelling, is_dir, final_component));
                }
            }
        }
    }
    Ok(())
}

/// Open a ZIP only after its whole list of files has been checked.
pub(crate) fn open_checked_zip(archive_path: &Path) -> Result<ZipArchive<File>, String> {
    let src = File::open(archive_path).map_err(|e| e.to_string())?;
    let mut zip = ZipArchive::new(src).map_err(|e| format!("Not a valid ZIP: {e}"))?;
    // A duplicate filename may disappear from the ZIP reader's name index.
    // Refuse the archive rather than silently losing one of its entries.
    if zip.len() != declared_zip_entry_count(archive_path)? {
        return Err("ZIP contains duplicate or hidden central-directory entries".into());
    }
    if zip.len() > MAX_ENTRIES {
        return Err(too_many());
    }
    // Refuse non-portable archives before allocating app-private extraction space.
    validate_zip_manifest(&mut zip)?;
    Ok(zip)
}

fn extract_archive(archive_path: &Path, extracted: &Path, progress: &dyn Fn(usize, usize)) -> Result<PathBuf, String> {
    let mut src = File::open(archive_path).map_err(|e| e.to_string())?;
    let mut signature = [0; 6];
    let is_rar = match src.read_exact(&mut signature) {
        Ok(()) => signature == *b"Rar!\x1a\x07",
        Err(error) if error.kind() == io::ErrorKind::UnexpectedEof => false,
        Err(error) => return Err(error.to_string()),
    };
    if is_rar {
        return Err(
            "RAR archives are not supported. Extract the archive locally, then create a ZIP containing the project folder with Game.rxproj. Renaming .rar to .zip will not convert it."
                .into(),
        );
    }
    drop(src);
    let mut zip = open_checked_zip(archive_path)?;
    fs::create_dir_all(extracted).map_err(|e| e.to_string())?;
    let mut total_unpacked = 0u64;

    let count_all = zip.len();
    for index in 0..count_all {
        // About a hundred times in all, however many files there are.
        if index % (count_all / 100).max(1) == 0 { progress(index, count_all); }
        let mut entry = zip.by_index(index).map_err(|e| e.to_string())?;
        let path = clean_zip_path(entry.name())?;
        // Reject symbolic links and other special Unix file types.
        if let Some(mode) = entry.unix_mode() {
            let kind = mode & 0o170000;
            if kind != 0 && kind != 0o100000 && kind != 0o040000 {
                return Err("Archive contains a symbolic link or special file".into());
            }
        }
        if entry.size() > MAX_FILE_BYTES {
            return Err(too_large("A file in the ZIP", MAX_FILE_BYTES));
        }
        total_unpacked = total_unpacked
            .checked_add(entry.size())
            .ok_or("Archive size overflow")?;
        if total_unpacked > MAX_UNPACKED_BYTES {
            return Err(too_large("The unpacked project", MAX_UNPACKED_BYTES));
        }
        let destination = extracted.join(&path);
        if entry.is_dir() {
            fs::create_dir_all(&destination).map_err(|e| e.to_string())?;
            continue;
        }
        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        // Never follow or overwrite an existing path, even for duplicate ZIP names.
        let mut dest_file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(destination)
            .map_err(|e| disk_error("Duplicate or invalid archive entry", &e))?;
        let count = io::copy(&mut entry.by_ref().take(MAX_FILE_BYTES + 1), &mut dest_file)
            .map_err(|e| disk_error("Could not unpack the ZIP", &e))?;
        if count != entry.size() {
            return Err("Incomplete or oversized archive entry".into());
        }
    }

    let project = discover_project_root(extracted)?;
    // Only the project itself is kept, so whoever imported it has to hear about the rest.
    let inside = project.strip_prefix(extracted).unwrap_or(Path::new("")).to_string_lossy().replace('\\', "/");
    let left_out = zip.file_names().filter(|name| !name.ends_with('/') && !inside.is_empty() && !name.starts_with(&format!("{inside}/"))).count();
    *LEFT_OUT.lock().unwrap_or_else(|held| held.into_inner()) = (left_out > 0).then(|| (inside, left_out));
    Ok(project)
}

/// The project's folder in the last ZIP, and how many files outside it were not kept.
static LEFT_OUT: std::sync::Mutex<Option<(String, usize)>> = std::sync::Mutex::new(None);

/// What the last import left out, told once.
#[tauri::command]
pub async fn take_import_leftovers() -> Result<Option<(String, usize)>, String> {
    Ok(LEFT_OUT.lock().unwrap_or_else(|held| held.into_inner()).take())
}

/// The folder in an unpacked ZIP that is the project, however deep it is and whatever lies beside it.
/// A finished game often leaves out Game.rxproj, which only tells RPG Maker XP that this is a
/// project. With all of its data there, the folder counts as one and the file is put back.
fn discover_project_root(extracted: &Path) -> Result<PathBuf, String> {
    let mut level = vec![extracted.to_path_buf()];
    let (mut found, mut without_rxproj, mut locked) = (Vec::new(), Vec::new(), false);
    while !level.is_empty() {
        let mut next = Vec::new();
        for folder in level {
            let complete = ["MapInfos", "System", "Tilesets"].iter().all(|name| folder.join(format!("Data/{name}.rxdata")).is_file());
            // What is inside a project belongs to it, including any copy of itself.
            if folder.join("Game.rxproj").is_file() { found.push(folder); continue; }
            if complete { without_rxproj.push(folder); continue; }
            locked |= ["Game.rgssad", "Game.rgss2a", "Game.rgss3a"].iter().any(|name| folder.join(name).is_file());
            for entry in fs::read_dir(&folder).map_err(|e| e.to_string())? {
                let entry = entry.map_err(|e| e.to_string())?;
                if entry.file_type().map_err(|e| e.to_string())?.is_dir() { next.push(entry.path()); }
            }
        }
        level = next;
    }
    let mut projects = if found.is_empty() { without_rxproj } else { found };
    if projects.len() > 1 {
        projects.sort();
        let names: Vec<_> = projects.iter().take(4).map(|path| path.strip_prefix(extracted).unwrap_or(path).to_string_lossy().into_owned()).collect();
        return Err(format!("There are {} games in this ZIP ({}). Make a ZIP of just the one you want", projects.len(), names.join(", ")));
    }
    let Some(project) = projects.pop() else {
        return Err(if locked {
            "This game's data is locked inside an encrypted file, so there is nothing here to edit. Only the person who made it has the project"
        } else {
            "There is no Essentials game in this ZIP. It needs the folder that has Data and Graphics in it"
        }.into());
    };
    let marker = project.join("Game.rxproj");
    if !marker.exists() {
        fs::write(marker, "RPGXP 1.03").map_err(|e| disk_error("Could not add Game.rxproj", &e))?;
    }
    Ok(project)
}

fn finish_import(archive_path: PathBuf, imports: PathBuf, projects: PathBuf, id: String, progress: &dyn Fn(usize, usize)) -> Result<String, String> {
    let extracted = imports.join(format!("{id}-extracted"));
    let result = (|| {
        let root = extract_archive(&archive_path, &extracted, progress)?;
        let dest = projects.join(&id);
        fs::rename(&root, &dest).map_err(|e| format!("Could not publish imported project: {e}"))?;
        Ok::<String, String>(dest.to_string_lossy().into_owned())
    })();
    let _ = fs::remove_file(archive_path);
    let _ = fs::remove_dir_all(extracted);
    result
}

/// Big games take minutes to unpack, which looks stuck when nothing is said.
#[cfg(not(target_arch = "wasm32"))]
fn tell_unpacked(app: &AppHandle, done: usize, total: usize) {
    use tauri::Emitter;
    let _ = app.emit("project-unpacked", (done, total));
}
/// The web app has nobody to tell while it is busy.
#[cfg(target_arch = "wasm32")]
fn tell_unpacked(_: &AppHandle, _: usize, _: usize) {}

#[tauri::command]
pub async fn finish_project_archive_import(
    app: AppHandle,
    import_id: String,
) -> Result<String, String> {
    let imports = import_root(&app)?;
    let projects = projects_root(&app)?;
    let archive_path = staging_path(&imports, &import_id)?;
    tauri::async_runtime::spawn_blocking(move || {
        finish_import(archive_path, imports, projects, import_id, &|done, total| tell_unpacked(&app, done, total))
    })
        .await
        .map_err(|e| format!("Import worker failed: {e}"))?
}

/// Remove only an abandoned, directly imported app-private project.
/// Never accept arbitrary project paths or follow a symlink outside the root.
fn discard_imported_project_in(root: &Path, requested: &Path) -> Result<(), String> {
    let root = canonicalize(root).map_err(|e| e.to_string())?;
    // Canonicalizing the requested directory before checking its file type
    // would turn a sibling symlink into the *target* path, potentially
    // deleting a different, active import inside this same projects root.
    let entry = fs::symlink_metadata(requested).map_err(|e| e.to_string())?;
    if entry.file_type().is_symlink() || !entry.is_dir() {
        return Err("Imported project cleanup refuses links and non-directories".into());
    }
    let project = canonicalize(requested).map_err(|e| e.to_string())?;
    if project.parent() != Some(root.as_path()) {
        return Err("Only direct imported app-private projects may be discarded".into());
    }
    let name = project.file_name().and_then(|n| n.to_str())
        .ok_or("Invalid imported project name")?;
    safe_id(name)?;
    if !project.join("Game.rxproj").is_file() {
        return Err("Not an imported RPG Maker XP project".into());
    }
    fs::remove_dir_all(project).map_err(|e| format!("Could not discard failed import: {e}"))
}

/// One project copy kept in the app's private storage.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredProject {
    pub path: String,
    pub name: String,
    pub bytes: u64,
    /// Milliseconds since 1970 of the newest change to the project's data.
    pub modified: u64,
}

fn millis(meta: &fs::Metadata) -> u64 {
    meta.modified().ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |age| age.as_millis() as u64)
}

/// Total size and newest change of everything under `dir`, without following links.
fn measure_directory(dir: &Path) -> (u64, u64) {
    let (mut bytes, mut modified) = (0, 0);
    let mut pending = vec![dir.to_path_buf()];
    while let Some(next) = pending.pop() {
        for entry in fs::read_dir(next).into_iter().flatten().flatten() {
            let Ok(meta) = entry.metadata() else { continue };
            if meta.is_dir() {
                pending.push(entry.path());
            } else if meta.is_file() {
                bytes += meta.len();
                modified = modified.max(millis(&meta));
            }
        }
    }
    (bytes, modified)
}

fn stored_projects_in(root: &Path) -> Result<Vec<StoredProject>, String> {
    let mut projects = Vec::new();
    for entry in fs::read_dir(root).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        let named = entry.file_name().to_str().is_some_and(|name| safe_id(name).is_ok());
        if !named || !entry.file_type().is_ok_and(|kind| kind.is_dir()) || !path.join("Game.rxproj").is_file() {
            continue;
        }
        let (bytes, modified) = measure_directory(&path);
        projects.push(StoredProject {
            name: super::project::project_title(&path),
            path: path.to_string_lossy().into_owned(),
            bytes,
            modified,
        });
    }
    projects.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(projects)
}

/// List the project copies that importing ZIPs has left on this device.
#[tauri::command]
pub async fn list_stored_projects(app: AppHandle) -> Result<Vec<StoredProject>, String> {
    let root = projects_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || stored_projects_in(&root))
        .await
        .map_err(|e| format!("Could not list projects: {e}"))?
}

/// Delete one of those copies for good. Never touches anything outside the app's own storage.
#[tauri::command]
pub async fn delete_stored_project(app: AppHandle, project_path: String) -> Result<(), String> {
    let root = projects_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        // Once the folder is gone, its save points could no longer be told apart.
        let project = canonicalize(&project_path).map_err(|e| e.to_string())?;
        discard_imported_project_in(&root, Path::new(&project_path))?;
        super::save_points::forget_project(&app, &project);
        Ok(())
    })
        .await
        .map_err(|e| format!("Could not delete the project: {e}"))?
}

/// Called only when frontend preflight rejects a newly imported project.
/// Existing open projects and the user's original ZIP are not touched.
#[tauri::command]
pub async fn discard_failed_project_import(
    app: AppHandle,
    project_path: String,
) -> Result<(), String> {
    discard_imported_project_in(&projects_root(&app)?, Path::new(&project_path))
}

#[cfg(test)]
mod tests {
    use super::{clean_zip_path, BoundedArchiveWriter};
    use std::io::{Cursor, Seek, SeekFrom, Write};

    #[test]
    fn reads_a_sound_whatever_the_case_of_its_name() {
        use super::read_project_audio;
        use std::fs;
        let root = std::env::temp_dir().join(format!("essentials-audio-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("Audio/SE/Cries")).unwrap();
        fs::write(root.join("Audio/SE/Cries/Pikachu.OGG"), b"sound").unwrap();
        fs::write(root.join("Audio/secret.ogg"), b"other").unwrap();
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let read = |kind: &str, name: &str| runtime.block_on(read_project_audio(
            root.to_string_lossy().into_owned(), kind.into(), name.into()));
        let sound = read("se", "Cries/PIKACHU").unwrap();
        assert_eq!((sound.file.as_str(), sound.data.as_str()), ("Pikachu.OGG", "data:audio/ogg;base64,c291bmQ="));
        assert!(read("se", "Cries/RAICHU").is_err_and(|e| e.contains("not found")));
        assert!(read("se", "../secret").is_err());
        assert!(read("tileset", "Cries/PIKACHU").is_err());
        fs::create_dir_all(root.join("Graphics/Pokemon/Front")).unwrap();
        fs::write(root.join("Graphics/Pokemon/Front/PIKACHU.png"), b"img").unwrap();
        fs::write(root.join("secret.png"), b"no").unwrap();
        let image = |path: &str| runtime.block_on(super::read_project_graphic(
            root.to_string_lossy().into_owned(), path.into()));
        assert_eq!(image("pokemon/front/Pikachu.PNG").unwrap(), "data:image/png;base64,aW1n");
        assert!(image("../secret.png").is_err());
        assert!(image("Pokemon/Front/RAICHU.png").is_err());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn lists_stored_projects_by_name_with_their_size_newest_first() {
        use super::stored_projects_in;
        use std::fs;
        let root = std::env::temp_dir().join(format!("essentials-stored-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        for (id, title) in [("import-1-1", "Older"), ("import-1-2", "Newer")] {
            let project = root.join(id);
            fs::create_dir_all(project.join("Data")).unwrap();
            fs::write(project.join("Game.rxproj"), b"RPGXP 1.03").unwrap();
            fs::write(project.join("Game.ini"), format!("[Game]\nTitle={title}\n")).unwrap();
            fs::write(project.join("Data/Map001.rxdata"), vec![0; 1000]).unwrap();
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        // Not projects: a stray folder, and one without a project file.
        fs::create_dir_all(root.join("other")).unwrap();
        fs::create_dir_all(root.join("import-1-3")).unwrap();
        let found = stored_projects_in(&root).unwrap();
        assert_eq!(found.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Newer", "Older"]);
        assert!(found[0].bytes > 1000 && found[0].bytes < 1100 && found[0].modified > 0);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn import_rejects_replayed_and_out_of_order_chunks_without_changing_staging() {
        use super::append_chunk_at_offset;
        use std::fs::{self, File};
        let path = std::env::temp_dir().join(format!(
            "essentials-upload-offset-{}-{:?}.zip",
            std::process::id(),
            std::thread::current().id()
        ));
        File::create(&path).unwrap();
        assert_eq!(append_chunk_at_offset(&path, 0, b"first").unwrap(), 5);
        assert!(append_chunk_at_offset(&path, 0, b"replayed").unwrap_err().contains("offset mismatch"));
        assert!(append_chunk_at_offset(&path, 8, b"skipped").unwrap_err().contains("offset mismatch"));
        assert_eq!(fs::read(&path).unwrap(), b"first");
        assert_eq!(append_chunk_at_offset(&path, 5, b"second").unwrap(), 11);
        assert_eq!(fs::read(&path).unwrap(), b"firstsecond");
        fs::remove_file(&path).unwrap();
    }

    #[test]
    fn import_rejects_empty_chunks_and_oversized_offsets_without_mutation() {
        use super::append_chunk_at_offset;
        use std::fs::{self, File};
        let path = std::env::temp_dir().join(format!(
            "essentials-upload-bounds-{}-{:?}.zip",
            std::process::id(),
            std::thread::current().id()
        ));
        File::create(&path).unwrap();
        assert!(append_chunk_at_offset(&path, 0, b"").is_err());
        assert!(append_chunk_at_offset(&path, u64::MAX, b"x").is_err());
        assert_eq!(fs::metadata(&path).unwrap().len(), 0);
        fs::remove_file(&path).unwrap();
    }

    #[test]
    fn bounded_export_rejects_crossing_limit_without_writing_partial_bytes() {
        let mut output = BoundedArchiveWriter::new(Cursor::new(Vec::<u8>::new()), 8);
        output.write_all(&[1, 2, 3, 4]).unwrap();
        output.seek(SeekFrom::Start(7)).unwrap();
        assert!(output.write_all(&[5, 6]).is_err());
        assert_eq!(output.into_inner().into_inner(), vec![1, 2, 3, 4]);
    }

    #[test]
    fn bounded_export_allows_exact_limit_and_safe_header_rewrites() {
        let mut output = BoundedArchiveWriter::new(Cursor::new(Vec::<u8>::new()), 8);
        output.write_all(&[1, 2, 3, 4]).unwrap();
        output.seek(SeekFrom::Start(4)).unwrap();
        output.write_all(&[5, 6, 7, 8]).unwrap();
        output.seek(SeekFrom::Start(0)).unwrap();
        output.write_all(&[9, 10]).unwrap();
        assert_eq!(output.into_inner().into_inner(), vec![9, 10, 3, 4, 5, 6, 7, 8]);
    }

    #[test]
    fn blocks_absolute_and_traversal_paths() {
        for bad in ["../x", "/root/x", "a/../b", "C:/Users/x", "x\\y", "."] {
            assert!(clean_zip_path(bad).is_err(), "Accepted malicious path {bad}");
        }
    }
    #[test]
    fn allows_normal_project_paths() {
        for good in ["Game.rxproj", "Data/Map001.rxdata", "Graphics/Tilesets/forest.png"] {
            assert!(clean_zip_path(good).is_ok());
        }
    }
}


/// An exported ZIP is always created inside the app sandbox before any user share action.
#[derive(serde::Serialize)]
pub struct ProjectArchiveExport {
    pub export_id: String,
    pub size: u64,
}

pub(crate) fn safe_export_id(id: &str) -> Result<(), String> {
    if id.starts_with("export-")
        && id.len() <= 90
        && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
    {
        Ok(())
    } else {
        Err("Invalid export ID".into())
    }
}

pub(crate) fn exports_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("exports");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Bound compressed ZIP bytes as they are written, not only after finish().
/// A poorly compressible project must not consume unbounded app-private disk
/// space before the post-export size check can run.
struct BoundedArchiveWriter<W> {
    inner: W,
    max_len: u64,
}

impl<W> BoundedArchiveWriter<W> {
    fn new(inner: W, max_len: u64) -> Self {
        Self { inner, max_len }
    }

    fn into_inner(self) -> W {
        self.inner
    }
}

impl<W: Write + Seek> Write for BoundedArchiveWriter<W> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        let offset = self.inner.stream_position()?;
        if offset
            .checked_add(buf.len() as u64)
            .is_none_or(|end| end > self.max_len)
        {
            return Err(io::Error::new(
                io::ErrorKind::Other,
                too_large("The exported ZIP", MAX_ARCHIVE_BYTES),
            ));
        }
        self.inner.write(buf)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.inner.flush()
    }
}

impl<W: Seek> Seek for BoundedArchiveWriter<W> {
    fn seek(&mut self, pos: SeekFrom) -> io::Result<u64> {
        self.inner.seek(pos)
    }
}

/// Recompressing media that already uses entropy coding wastes CPU and battery
/// on full Essentials projects (especially OGG music and PNG graphics). Keep
/// ordinary Marshal, PBS and script/text members deflated to avoid ZIP bloat.
/// This changes ZIP transport compression only; member bytes remain identical.
fn archive_member_compression(path: &Path) -> zip::CompressionMethod {
    let extension = path.extension().and_then(|value| value.to_str())
        .unwrap_or("").to_ascii_lowercase();
    match extension.as_str() {
        "ogg" | "mp3" | "flac" | "png" | "jpg" | "jpeg" | "gif" |
        "webp" | "mp4" | "zip" | "gz" | "bz2" | "xz" | "7z" =>
            zip::CompressionMethod::Stored,
        _ => zip::CompressionMethod::Deflated,
    }
}

fn export_zip(project_dir: &Path, target: &Path) -> Result<u64, String> {
    export_zip_with(project_dir, target, &BTreeMap::new(), &[])
}

/// `extras` take the place of the project's own files of the same name, or are added.
fn export_zip_with(
    project_dir: &Path, target: &Path, extras: &BTreeMap<String, Vec<u8>>, left_out: &[&str],
) -> Result<u64, String> {
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(target)
        .map_err(|e| e.to_string())?;
    let mut writer = zip::ZipWriter::new(BoundedArchiveWriter::new(file, MAX_ARCHIVE_BYTES));
    // The game only sets its plugins up again when one is newer than the last time it did.
    // Without this every file in the ZIP has the same date, and a changed plugin is passed over.
    let newer = zip::DateTime::from_date_and_time(1980, 1, 2, 0, 0, 0).map_err(|e| e.to_string())?;
    let options = zip::write::SimpleFileOptions::default()
        .last_modified_time(newer)
        .compression_method(zip::CompressionMethod::Deflated);
    let mut directories = vec![project_dir.to_path_buf()];
    let mut count = 0usize;
    let mut total_bytes = 0u64;
    while let Some(dir) = directories.pop() {
        let mut entries = fs::read_dir(dir)
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        entries.sort_by_key(|entry| entry.file_name());
        for entry in entries {
            let path = entry.path();
            let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
            if meta.file_type().is_symlink() {
                return Err("Cannot export a project containing symlinks".into());
            }
            // ZIP entries include directories as well as files. Count both
            // to enforce the same entry cap on export that import enforces.
            count += 1;
            if count > MAX_ENTRIES {
                return Err(too_many());
            }
            if meta.is_dir() {
                // Empty directories are part of a project too. Record each
                // directory explicitly rather than dropping it during export.
                let rel = path.strip_prefix(project_dir).map_err(|e| e.to_string())?;
                let zip_name = rel
                    .to_str()
                    .ok_or("Cannot export non-Unicode project directory")?
                    .replace('\\', "/");
                clean_zip_path(&zip_name)?;
                writer
                    .add_directory(format!("{zip_name}/"), options)
                    .map_err(|e| e.to_string())?;
                directories.push(path);
                continue;
            }
            if !meta.is_file() {
                return Err("Cannot export a project containing special files".into());
            }
            if meta.len() > MAX_FILE_BYTES {
                return Err(too_large("A file in the project", MAX_FILE_BYTES));
            }
            total_bytes = total_bytes.checked_add(meta.len()).ok_or("Export overflow")?;
            if total_bytes > MAX_UNPACKED_BYTES {
                return Err(too_large("The project", MAX_UNPACKED_BYTES));
            }
            let rel = path.strip_prefix(project_dir).map_err(|e| e.to_string())?;
            let zip_name = rel
                .to_str()
                .ok_or("Cannot export non-Unicode project filename")?
                .replace('\\', "/");
            clean_zip_path(&zip_name)?;
            if extras.contains_key(&zip_name) || left_out.contains(&zip_name.as_str()) {
                continue;
            }
            let mut member_options = options.compression_method(archive_member_compression(&path));
            if path.file_name().is_some_and(|name| name == "PluginScripts.rxdata") { member_options = member_options.last_modified_time(zip::DateTime::default()); }
            writer.start_file(zip_name, member_options).map_err(|e| e.to_string())?;
            let mut source = File::open(path).map_err(|e| e.to_string())?;
            io::copy(&mut source, &mut writer).map_err(|e| e.to_string())?;
        }
    }
    for (name, bytes) in extras {
        clean_zip_path(name)?;
        writer.start_file(name.as_str(), options).map_err(|e| e.to_string())?;
        writer.write_all(bytes).map_err(|e| e.to_string())?;
    }
    let file = writer.finish().map_err(|e| e.to_string())?.into_inner();
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    if size > MAX_ARCHIVE_BYTES {
        return Err(too_large("The exported ZIP", MAX_ARCHIVE_BYTES));
    }
    Ok(size)
}

/// Import a browser-development ZIP into an exclusively new working directory.
/// Reuses the exact native Android ZIP preflight, limits, and root discovery.
/// Never edits or removes the source archive. The caller retains the working
/// directory for subsequent editing; no temporary copy is silently discarded.
pub fn import_archive_into_new_directory(
    archive_path: &Path,
    destination: &Path,
) -> Result<PathBuf, String> {
    let source = canonicalize(archive_path).map_err(|e| e.to_string())?;
    let metadata = fs::metadata(&source).map_err(|e| e.to_string())?;
    if !metadata.is_file() || metadata.len() == 0 || metadata.len() > MAX_ARCHIVE_BYTES {
        return Err("Browser project ZIP must be a nonempty file of at most 4 GiB".into());
    }
    // Atomic create: never extract over an existing project or follow a
    // destination symlink. On failure remove only the directory we created.
    fs::create_dir(destination).map_err(|e| format!("New import directory required: {e}"))?;
    let result = extract_archive(&source, destination, &|_, _| {});
    if result.is_err() {
        let _ = fs::remove_dir_all(destination);
    }
    result
}

/// Write a complete browser-development ZIP without replacing an existing
/// destination. A private sibling temp ZIP is linked into place only after
/// successful native export; hard_link fails atomically if the name exists.
/// The output must live outside the project so it cannot archive itself.
pub fn export_archive_to_new_file(
    project_dir: &Path,
    destination: &Path,
) -> Result<u64, String> {
    let project = canonicalize(project_dir).map_err(|e| e.to_string())?;
    if !project.is_dir() || !project.join("Game.rxproj").is_file() {
        return Err("Not an RPG Maker XP project directory".into());
    }
    let parent = destination.parent().ok_or("ZIP output needs a parent directory")?;
    let parent = canonicalize(parent).map_err(|e| e.to_string())?;
    if parent.starts_with(&project) {
        return Err("ZIP export destination must be outside the project".into());
    }
    let filename = destination.file_name().ok_or("Invalid ZIP output name")?;
    let output = parent.join(filename);
    if output.extension().and_then(|ext| ext.to_str()) != Some("zip") {
        return Err("Browser export destination must end in .zip".into());
    }
    // An existing file or symlink must never be removed, even on failure.
    if fs::symlink_metadata(&output).is_ok() {
        return Err("ZIP export destination already exists".into());
    }
    let temporary = parent.join(format!(".essentials-{}.partial", unique_id()?));
    let result = export_zip(&project, &temporary);
    let size = match result {
        Ok(size) => size,
        Err(error) => {
            let _ = fs::remove_file(&temporary);
            return Err(error);
        }
    };
    if let Err(error) = fs::hard_link(&temporary, &output) {
        let _ = fs::remove_file(&temporary);
        return Err(format!("Could not publish ZIP without overwriting existing files: {error}"));
    }
    fs::remove_file(&temporary).map_err(|e| e.to_string())?;
    Ok(size)
}

#[tauri::command]
pub async fn begin_project_archive_export(
    app: AppHandle,
    project_path: String,
) -> Result<ProjectArchiveExport, String> {
    begin_export_with(app, project_path, BTreeMap::new(), &[]).await
}

pub(crate) async fn begin_export_with(
    app: AppHandle, project_path: String, extras: BTreeMap<String, Vec<u8>>, left_out: &'static [&'static str],
) -> Result<ProjectArchiveExport, String> {
    let root = canonicalize(projects_root(&app)?).map_err(|e| e.to_string())?;
    let project = canonicalize(PathBuf::from(project_path)).map_err(|e| e.to_string())?;
    if !project.starts_with(&root) || project == root || !project.join("Game.rxproj").is_file() {
        return Err("Only imported app-private XP projects can be exported".into());
    }
    let id = unique_id()?.replacen("import-", "export-", 1);
    let target = exports_root(&app)?.join(format!("{id}.zip"));
    let target_copy = target.clone();
    let result = tauri::async_runtime::spawn_blocking(move || export_zip_with(&project, &target_copy, &extras, left_out))
        .await
        .map_err(|e| format!("Export worker failed: {e}"))?;
    match result {
        Ok(size) => Ok(ProjectArchiveExport { export_id: id, size }),
        Err(e) => {
            let _ = fs::remove_file(target);
            Err(e)
        }
    }
}

#[tauri::command]
pub async fn read_project_archive_export_chunk(
    app: AppHandle,
    export_id: String,
    offset: u64,
) -> Result<String, String> {
    safe_export_id(&export_id)?;
    let path = exports_root(&app)?.join(format!("{export_id}.zip"));
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    if offset >= size || size > MAX_ARCHIVE_BYTES {
        return Err("Invalid export offset".into());
    }
    use std::io::Seek;
    file.seek(io::SeekFrom::Start(offset)).map_err(|e| e.to_string())?;
    let mut bytes = Vec::with_capacity(MAX_CHUNK_BYTES);
    file.take(MAX_CHUNK_BYTES as u64)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    Ok(STANDARD.encode(bytes))
}

#[tauri::command]
pub async fn discard_project_archive_export(
    app: AppHandle,
    export_id: String,
) -> Result<(), String> {
    safe_export_id(&export_id)?;
    let path = exports_root(&app)?.join(format!("{export_id}.zip"));
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}



const MAX_IMAGE_BYTES: u64 = 32 * 1024 * 1024;

/// Validate the final resolved path even after a case-insensitive lookup.
/// Android app-private filesystems are case-sensitive; Windows RMXP projects
/// often reference graphics with different filename capitalization.
fn checked_private_image_path(
    candidate: &Path,
    project: &Path,
    ext: &str,
) -> Result<(PathBuf, &'static str), String> {
    let resolved = canonicalize(candidate).map_err(|e| e.to_string())?;
    if !resolved.starts_with(project) {
        return Err("Image resolves outside the private project".into());
    }
    let mime = match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        _ => return Err("Unsupported image format".into()),
    };
    let size = fs::metadata(&resolved).map_err(|e| e.to_string())?.len();
    if size > MAX_IMAGE_BYTES {
        return Err("Project image exceeds the 32 MiB per-image limit".into());
    }
    Ok((resolved, mime))
}

/// Resolve an image strictly within a previously imported, app-private project.
/// Prefer exact names, then a unique case-insensitive match within the single
/// known graphics directory. Reject ambiguous matches rather than guessing,
/// and never rewrite source asset filenames or bytes.
fn private_project_image_path(
    root: &Path,
    requested_project: &Path,
    asset_type: &str,
    asset_name: &str,
) -> Result<(PathBuf, &'static str), String> {
    crate::commands::util::validate_asset_name(asset_name)?;
    let root = canonicalize(root).map_err(|e| e.to_string())?;
    let project = canonicalize(requested_project).map_err(|e| e.to_string())?;
    if project == root || !project.starts_with(&root) || !project.join("Game.rxproj").is_file() {
        return Err("Images can only be read from imported app-private projects".into());
    }
    let (base, directory, extensions) = crate::commands::util::asset_dirs(asset_type)
        .ok_or("Unknown asset type")?;
    if base != "Graphics" {
        return Err("Only project graphics can be read as images".into());
    }
    let image_dir = project.join(base).join(directory);
    let stem = image_dir.join(asset_name);

    // Exact matches always win, preserving existing extension preference.
    for ext in extensions {
        let candidate = stem.with_extension(ext);
        if candidate.is_file() {
            return checked_private_image_path(&candidate, &project, ext);
        }
    }

    // Android/Linux is case-sensitive; desktop Windows RMXP is not. Restrict
    // the fallback to one validated graphics directory and supported types.
    // Read once, check all possible extension spellings in original order.
    let entries = match fs::read_dir(&image_dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            return Err(format!("Project image not found: {asset_type}/{asset_name}"));
        }
        Err(e) => return Err(format!("Could not inspect project graphics: {e}")),
    };
    let mut available = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|e| format!("Could not inspect project graphics: {e}"))?;
        let name = entry.file_name().to_string_lossy().to_lowercase();
        available.push((name, entry.path()));
    }
    for ext in extensions {
        let expected = stem.with_extension(ext)
            .file_name().ok_or("Invalid image filename")?
            .to_string_lossy().to_lowercase();
        let mut matches = available.iter().filter(|(name, _)| *name == expected);
        if let Some((_, candidate)) = matches.next() {
            if matches.next().is_some() {
                return Err(format!(
                    "Ambiguous case-insensitive project image: {asset_type}/{asset_name}"
                ));
            }
            if !candidate.is_file() {
                return Err(format!("Project image is not a regular file: {asset_type}/{asset_name}"));
            }
            return checked_private_image_path(candidate, &project, ext);
        }
    }
    Err(format!("Project image not found: {asset_type}/{asset_name}"))
}

/// Android's WebView cannot be assumed to resolve desktop asset:// URLs.
/// A scoped data URL avoids broad filesystem permissions and never returns
/// arbitrary file bytes. Desktop continues using its existing asset protocol.
#[tauri::command]
pub async fn read_private_project_image(
    app: AppHandle,
    project_path: String,
    asset_type: String,
    asset_name: String,
) -> Result<String, String> {
    let (path, mime) = private_project_image_path(
        &projects_root(&app)?,
        Path::new(&project_path),
        &asset_type,
        &asset_name,
    )?;
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

/// Read any image under the project's Graphics folder, such as `Pokemon/Front/PIKACHU.png`,
/// for pages that cannot open files themselves. File names match whatever their case.
#[tauri::command]
pub async fn read_project_graphic(project_path: String, path: String) -> Result<String, String> {
    let project = canonicalize(&project_path).map_err(|e| e.to_string())?;
    let mut found = project.join("Graphics");
    for part in Path::new(&path).components() {
        let Component::Normal(name) = part else {
            return Err("Invalid image path".into());
        };
        let exact = found.join(name);
        found = if exact.exists() {
            exact
        } else {
            let wanted = name.to_string_lossy().to_lowercase();
            let stem = wanted.strip_suffix(".png");
            let names: Vec<_> = fs::read_dir(&found).map_err(|_| "Image not found")?.flatten()
                .map(|entry| (entry.file_name().to_string_lossy().to_lowercase(), entry.path())).collect();
            // Callers only know a picture by its name, and a few are not PNGs.
            let other = |name: &str| name.rsplit_once('.')
                .is_some_and(|(base, kind)| Some(base) == stem && matches!(kind, "jpg" | "jpeg" | "gif" | "bmp"));
            names.iter().find(|(name, _)| *name == wanted)
                .or_else(|| names.iter().find(|(name, _)| other(name)))
                .ok_or("Image not found")?.1.clone()
        };
    }
    let extension = found.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
    let (file, mime) = checked_private_image_path(&found, &project, &extension)?;
    let bytes = fs::read(file).map_err(|e| e.to_string())?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

/// A sound for the page to play itself, where there is no native player.
#[derive(serde::Serialize)]
pub struct ProjectSound {
    pub file: String,
    pub data: String,
}

/// Read one sound for previewing. RPG Maker ignores the case of file names, so this does too.
#[tauri::command]
pub async fn read_project_audio(
    project_path: String,
    asset_type: String,
    asset_name: String,
) -> Result<ProjectSound, String> {
    crate::commands::util::validate_sound_name(&asset_name)?;
    let project = canonicalize(&project_path).map_err(|e| e.to_string())?;
    let (base, directory, extensions) = crate::commands::util::asset_dirs(&asset_type)
        .filter(|(base, _, _)| *base == "Audio")
        .ok_or("Unknown sound type")?;
    // Cries are asked for as "Cries/NAME".
    let wanted = project.join(base).join(directory).join(&asset_name);
    let missing = || format!("Sound not found: {asset_name}");
    let folder = canonicalize(wanted.parent().ok_or_else(missing)?).map_err(|_| missing())?;
    if !folder.starts_with(&project) {
        return Err("The sound is outside the project".into());
    }
    let name = wanted.file_name().and_then(|n| n.to_str()).ok_or_else(missing)?.to_lowercase();
    let files: Vec<String> = fs::read_dir(&folder).map_err(|e| e.to_string())?.flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .filter_map(|entry| entry.file_name().into_string().ok())
        .collect();
    let file = extensions.iter()
        .find_map(|ext| files.iter().find(|f| f.to_lowercase() == format!("{name}.{ext}")))
        .or_else(|| files.iter().find(|f| f.to_lowercase() == name))
        .ok_or_else(missing)?;
    let path = folder.join(file);
    if fs::metadata(&path).map_err(|e| e.to_string())?.len() > MAX_IMAGE_BYTES {
        return Err(format!("{file} is too big to preview"));
    }
    let kind = match file.rsplit('.').next().unwrap_or_default().to_lowercase().as_str() {
        "ogg" => "audio/ogg",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        _ => "application/octet-stream",
    };
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    Ok(ProjectSound { file: file.clone(), data: format!("data:{kind};base64,{}", STANDARD.encode(bytes)) })
}

const MAX_SPRITE_PIXELS: u64 = 16_777_216;

fn validate_sprite_stem(name: &str) -> Result<(), String> {
    crate::commands::util::validate_asset_name(name)?;
    if name.len() > 128
        || name.ends_with(' ')
        || name.ends_with('.')
        || name
            .chars()
            .any(|c| c.is_control() || "<>:\"|?*".contains(c))
    {
        return Err("Invalid character graphic name".into());
    }
    let device = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    if matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (device.len() == 4
            && (device.starts_with("COM") || device.starts_with("LPT"))
            && matches!(device.as_bytes()[3], b'1'..=b'9'))
    {
        return Err("Character graphic name is reserved on Windows".into());
    }
    Ok(())
}

fn sprite_png_bytes(data_url: &str) -> Result<Vec<u8>, String> {
    const PREFIX: &str = "data:image/png;base64,";
    if !data_url.starts_with(PREFIX)
        || data_url.len() > (MAX_IMAGE_BYTES as usize * 4 / 3 + PREFIX.len() + 8)
    {
        return Err("Sprite edits must be a PNG no larger than 32 MiB".into());
    }
    let bytes = STANDARD
        .decode(&data_url[PREFIX.len()..])
        .map_err(|_| "Invalid sprite PNG data".to_string())?;
    if bytes.len() > MAX_IMAGE_BYTES as usize
        || bytes.get(..8) != Some(b"\x89PNG\r\n\x1a\n")
        || bytes.get(12..16) != Some(&b"IHDR"[..])
        || bytes.len() < 24
    {
        return Err("Invalid sprite PNG data".into());
    }
    let width = u32::from_be_bytes(bytes[16..20].try_into().unwrap()) as u64;
    let height = u32::from_be_bytes(bytes[20..24].try_into().unwrap()) as u64;
    if width == 0
        || height == 0
        || width.checked_mul(height).unwrap_or(u64::MAX) > MAX_SPRITE_PIXELS
    {
        return Err("Sprite image dimensions exceed the 16-megapixel edit limit".into());
    }
    let image = image::load_from_memory_with_format(&bytes, image::ImageFormat::Png)
        .map_err(|_| "Could not decode edited sprite PNG".to_string())?;
    let mut encoded = std::io::Cursor::new(Vec::new());
    image
        .write_to(&mut encoded, image::ImageFormat::Png)
        .map_err(|e| format!("Could not encode edited sprite PNG: {e}"))?;
    let bytes = encoded.into_inner();
    if bytes.len() > MAX_IMAGE_BYTES as usize {
        return Err("Edited sprite PNG exceeds the 32 MiB limit".into());
    }
    Ok(bytes)
}

fn sprite_project_directory(app: &AppHandle, requested: &Path) -> Result<PathBuf, String> {
    let project = canonicalize(requested).map_err(|e| e.to_string())?;
    if !project.is_dir() || !project.join("Game.rxproj").is_file() {
        return Err("Not an RPG Maker XP project directory".into());
    }
    #[cfg(target_os = "android")]
    {
        let root = canonicalize(projects_root(app)?)
            .map_err(|e| e.to_string())?;
        if project == root || !project.starts_with(&root) {
            return Err("Only imported app-private projects can be edited on Android".into());
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = app;
    Ok(project)
}

fn character_graphics_directory(project: &Path) -> Result<PathBuf, String> {
    let directory = project.join("Graphics/Characters");
    for path in [project.join("Graphics"), directory.clone()] {
        let metadata = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
        if metadata.file_type().is_symlink() || !metadata.is_dir() {
            return Err("Character graphics directory must not contain links".into());
        }
    }
    let resolved = canonicalize(directory).map_err(|e| e.to_string())?;
    if !resolved.starts_with(project) || !resolved.is_dir() {
        return Err("Character graphics directory is outside the project".into());
    }
    Ok(resolved)
}

fn resolve_character_png(directory: &Path, project: &Path, name: &str) -> Result<PathBuf, String> {
    validate_sprite_stem(name)?;
    let mut matches = Vec::new();
    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let Some(stem) = path.file_stem().and_then(|value| value.to_str()) else {
            continue;
        };
        let is_png = path
            .extension()
            .and_then(|value| value.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case("png"));
        if stem.eq_ignore_ascii_case(name) && is_png {
            let metadata = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
            if metadata.file_type().is_symlink() || !metadata.is_file() {
                return Err("Character graphic must be a regular project file".into());
            }
            let resolved = canonicalize(path).map_err(|e| e.to_string())?;
            if !resolved.starts_with(project) {
                return Err("Character graphic resolves outside the project".into());
            }
            matches.push(resolved);
        }
    }
    if matches.len() != 1 {
        return Err(if matches.is_empty() {
            format!("PNG character graphic not found: {name}")
        } else {
            format!("Ambiguous character graphic: {name}")
        });
    }
    Ok(matches.remove(0))
}

fn ensure_new_character_name(directory: &Path, name: &str) -> Result<(), String> {
    validate_sprite_stem(name)?;
    let (_, _, extensions) =
        crate::commands::util::asset_dirs("character").ok_or("Unknown character asset type")?;
    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let Some(stem) = path.file_stem().and_then(|value| value.to_str()) else {
            continue;
        };
        let supported = path
            .extension()
            .and_then(|value| value.to_str())
            .is_some_and(|ext| {
                extensions
                    .iter()
                    .any(|candidate| candidate.eq_ignore_ascii_case(ext))
            });
        if stem.eq_ignore_ascii_case(name) && supported {
            return Err(format!("Character graphic already exists: {name}"));
        }
    }
    Ok(())
}

fn write_new_sprite(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|e| format!("Could not create sprite copy: {e}"))?;
    if let Err(error) = file.write_all(bytes).and_then(|_| file.sync_all()) {
        drop(file);
        let _ = fs::remove_file(path);
        return Err(format!("Could not save sprite copy: {error}"));
    }
    Ok(())
}

fn save_sprite_in_directory(
    directory: &Path,
    project: &Path,
    source_name: &str,
    target_name: &str,
    mode: &str,
    png: &[u8],
) -> Result<String, String> {
    match mode {
        "copy" => {
            ensure_new_character_name(directory, target_name)?;
            let target = directory.join(format!("{target_name}.png"));
            write_new_sprite(&target, png)?;
            Ok(target_name.to_string())
        }
        "original" => {
            let original = resolve_character_png(directory, project, source_name)?;
            let temporary = directory.join(format!(".sprite-{}.partial", unique_id()?));
            write_new_sprite(&temporary, png)?;
            if let Err(error) = fs::rename(&temporary, &original) {
                let _ = fs::remove_file(&temporary);
                return Err(format!("Could not replace the original sprite: {error}"));
            }
            Ok(source_name.to_string())
        }
        _ => Err("Invalid sprite save mode".into()),
    }
}

pub fn save_project_sprite(
    project_path: &Path,
    source_name: &str,
    target_name: &str,
    mode: &str,
    image_data: &str,
) -> Result<String, String> {
    let project = canonicalize(project_path).map_err(|e| e.to_string())?;
    if !project.is_dir() || !project.join("Game.rxproj").is_file() {
        return Err("Not an RPG Maker XP project directory".into());
    }
    let directory = character_graphics_directory(&project)?;
    let png = sprite_png_bytes(image_data)?;
    save_sprite_in_directory(
        &directory,
        &project,
        source_name,
        target_name,
        mode,
        &png,
    )
}

pub fn import_project_sprite(
    project_path: &Path,
    target_name: &str,
    image_data: &str,
) -> Result<String, String> {
    let project = canonicalize(project_path).map_err(|e| e.to_string())?;
    if !project.is_dir() || !project.join("Game.rxproj").is_file() {
        return Err("Not an RPG Maker XP project directory".into());
    }
    let directory = character_graphics_directory(&project)?;
    let png = sprite_png_bytes(image_data)?;
    save_sprite_in_directory(&directory, &project, "", target_name, "copy", &png)
}

#[tauri::command]
pub async fn save_private_project_sprite(
    app: AppHandle,
    project_path: String,
    source_name: String,
    target_name: String,
    mode: String,
    image_data: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let project = sprite_project_directory(&app, Path::new(&project_path))?;
        let directory = character_graphics_directory(&project)?;
        let png = sprite_png_bytes(&image_data)?;
        save_sprite_in_directory(
            &directory,
            &project,
            &source_name,
            &target_name,
            &mode,
            &png,
        )
    })
    .await
    .map_err(|e| format!("Sprite save worker failed: {e}"))?
}

#[tauri::command]
pub async fn import_private_project_sprite(
    app: AppHandle,
    project_path: String,
    target_name: String,
    image_data: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let project = sprite_project_directory(&app, Path::new(&project_path))?;
        let directory = character_graphics_directory(&project)?;
        let png = sprite_png_bytes(&image_data)?;
        save_sprite_in_directory(&directory, &project, "", &target_name, "copy", &png)
    })
    .await
    .map_err(|e| format!("Sprite import worker failed: {e}"))?
}

/// Where a small export waits until the person has chosen a place for it.
pub(crate) fn staged_export_path(root: &Path, export_id: &str) -> Result<PathBuf, String> {
    safe_export_id(export_id)?;
    let ending = if export_id.starts_with("export-sprite-") {
        "png"
    } else if export_id.starts_with("export-text-") {
        "csv"
    } else {
        return Err("Invalid export ID".into());
    };
    Ok(root.join(format!("{export_id}.{ending}")))
}

const MAX_TEXT_EXPORT: usize = 32 * 1024 * 1024;

#[tauri::command]
pub async fn begin_text_export(app: AppHandle, text: String) -> Result<SpritePngExport, String> {
    if text.is_empty() || text.len() > MAX_TEXT_EXPORT {
        return Err("There is nothing to export, or far too much".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let export_id = format!("export-text-{}", unique_id()?);
        write_new_sprite(&staged_export_path(&exports_root(&app)?, &export_id)?, text.as_bytes())?;
        Ok(SpritePngExport { export_id, size: text.len() as u64 })
    }).await.map_err(|e| format!("Text export worker failed: {e}"))?
}

#[derive(serde::Serialize)]
pub struct SpritePngExport {
    export_id: String,
    size: u64,
}

fn stage_sprite_png_export(root: &Path, image_data: &str) -> Result<SpritePngExport, String> {
    let png = sprite_png_bytes(image_data)?;
    let export_id = format!("export-sprite-{}", unique_id()?);
    let path = root.join(format!("{export_id}.png"));
    write_new_sprite(&path, &png)?;
    Ok(SpritePngExport { export_id, size: png.len() as u64 })
}

#[tauri::command]
pub async fn begin_sprite_png_export(app: AppHandle, image_data: String) -> Result<SpritePngExport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = exports_root(&app)?;
        stage_sprite_png_export(&root, &image_data)
    }).await.map_err(|e| format!("Sprite export worker failed: {e}"))?
}

#[tauri::command]
pub async fn discard_staged_export(app: AppHandle, export_id: String) -> Result<(), String> {
    let path = staged_export_path(&exports_root(&app)?, &export_id)?;
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

#[cfg(test)]
mod sprite_edit_tests {
    use super::{
        import_project_sprite, save_sprite_in_directory, sprite_png_bytes, validate_sprite_stem,
        MAX_IMAGE_BYTES, MAX_SPRITE_PIXELS,
    };
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use std::fs;
    use std::io::Cursor;
    use std::path::PathBuf;

    struct TempProject(PathBuf);

    impl TempProject {
        fn new() -> Self {
            let root = std::env::temp_dir().join(format!(
                "essentials-sprite-edit-{}",
                super::unique_id().unwrap(),
            ));
            fs::create_dir_all(&root).unwrap();
            fs::write(root.join("Game.rxproj"), b"fixture").unwrap();
            fs::create_dir_all(root.join("Graphics/Characters")).unwrap();
            Self(root)
        }

        fn graphics(&self) -> PathBuf {
            self.0.join("Graphics/Characters")
        }
    }

    impl Drop for TempProject {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn png_data_url(width: u32, height: u32) -> String {
        let image = image::DynamicImage::new_rgba8(width, height);
        let mut encoded = Cursor::new(Vec::new());
        image
            .write_to(&mut encoded, image::ImageFormat::Png)
            .unwrap();
        format!(
            "data:image/png;base64,{}",
            STANDARD.encode(encoded.into_inner())
        )
    }

    #[test]
    fn staged_sprite_export_is_valid_png_and_does_not_modify_project_graphics() {
        let project = TempProject::new();
        let source = project.graphics().join("Guide.png");
        fs::write(&source, b"original").unwrap();
        let staged = super::stage_sprite_png_export(&project.0, &png_data_url(2, 3)).unwrap();
        assert!(staged.export_id.starts_with("export-sprite-"));
        let bytes = fs::read(project.0.join(format!("{}.png", staged.export_id))).unwrap();
        assert_eq!(staged.size, bytes.len() as u64);
        let decoded = image::load_from_memory_with_format(&bytes, image::ImageFormat::Png).unwrap();
        assert_eq!((decoded.width(), decoded.height()), (2, 3));
        assert_eq!(fs::read(source).unwrap(), b"original");
        assert!(super::stage_sprite_png_export(&project.0, "data:image/png;base64,AA==").is_err());
    }

    #[test]
    fn sprite_name_validation_rejects_paths_and_nonportable_names() {
        assert!(validate_sprite_stem("Trainer Red").is_ok());
        for invalid in ["", "../outside", "bad/name", "bad:name", "NUL", "trailing."] {
            assert!(validate_sprite_stem(invalid).is_err(), "{invalid}");
        }
    }

    #[test]
    fn sprite_png_validation_reencodes_small_images_and_rejects_bad_headers() {
        let encoded = png_data_url(2, 2);
        let decoded = sprite_png_bytes(&encoded).unwrap();
        assert!(decoded.len() < MAX_IMAGE_BYTES as usize);
        assert!(image::load_from_memory_with_format(&decoded, image::ImageFormat::Png).is_ok());
        assert!(sprite_png_bytes("data:image/jpeg;base64,AA==").is_err());
        assert!(sprite_png_bytes("data:image/png;base64,AA==").is_err());
    }

    #[test]
    fn sprite_png_validation_rejects_oversized_dimensions_before_decode() {
        let mut bytes = vec![0u8; 24];
        bytes[..8].copy_from_slice(b"\x89PNG\r\n\x1a\n");
        bytes[12..16].copy_from_slice(b"IHDR");
        bytes[16..20].copy_from_slice(&(MAX_SPRITE_PIXELS as u32).to_be_bytes());
        bytes[20..24].copy_from_slice(&2u32.to_be_bytes());
        let encoded = format!("data:image/png;base64,{}", STANDARD.encode(bytes));
        assert!(sprite_png_bytes(&encoded)
            .unwrap_err()
            .contains("dimensions"));
    }

    #[test]
    fn sprite_copy_preserves_source_and_never_overwrites_a_collision() {
        let project = TempProject::new();
        let source = project.graphics().join("Guide.png");
        fs::write(&source, b"source-bytes").unwrap();
        let edited = sprite_png_bytes(&png_data_url(2, 2)).unwrap();

        assert_eq!(
            save_sprite_in_directory(
                &project.graphics(),
                &project.0,
                "Guide",
                "Guide_copy",
                "copy",
                &edited,
            )
            .unwrap(),
            "Guide_copy",
        );
        assert_eq!(fs::read(&source).unwrap(), b"source-bytes");
        assert_eq!(
            fs::read(project.graphics().join("Guide_copy.png")).unwrap(),
            edited
        );
        assert!(save_sprite_in_directory(
            &project.graphics(),
            &project.0,
            "Guide",
            "Guide_copy",
            "copy",
            b"replacement",
        )
        .is_err());
        assert_eq!(
            fs::read(project.graphics().join("Guide_copy.png")).unwrap(),
            edited
        );
    }

    #[test]
    fn sprite_import_creates_only_a_valid_new_project_asset() {
        let project = TempProject::new();
        let encoded = png_data_url(2, 2);

        assert_eq!(
            import_project_sprite(&project.0, "New Hero", &encoded).unwrap(),
            "New Hero",
        );
        let saved = fs::read(project.graphics().join("New Hero.png")).unwrap();
        assert!(image::load_from_memory_with_format(&saved, image::ImageFormat::Png).is_ok());
        assert!(import_project_sprite(&project.0, "new hero", &encoded)
            .unwrap_err()
            .contains("already exists"));
        assert!(import_project_sprite(&project.0, "../outside", &encoded).is_err());
        assert!(import_project_sprite(&project.0, "Broken", "data:image/png;base64,AA==").is_err());
        assert!(!project.0.join("outside.png").exists());
    }

    #[test]
    fn sprite_import_rejects_non_project_directories() {
        let project = TempProject::new();
        fs::remove_file(project.0.join("Game.rxproj")).unwrap();
        assert!(import_project_sprite(&project.0, "New Hero", &png_data_url(2, 2))
            .unwrap_err()
            .contains("Not an RPG Maker XP project"));
    }

    #[test]
    fn explicit_original_mode_replaces_only_the_named_png() {
        let project = TempProject::new();
        let source = project.graphics().join("Guide.png");
        fs::write(&source, b"source-bytes").unwrap();
        let edited = sprite_png_bytes(&png_data_url(2, 2)).unwrap();
        assert_eq!(
            save_sprite_in_directory(
                &project.graphics(),
                &project.0,
                "Guide",
                "",
                "original",
                &edited,
            )
            .unwrap(),
            "Guide",
        );
        assert_eq!(fs::read(source).unwrap(), edited);
    }
}

#[cfg(test)]
mod archive_roundtrip_tests {
    use super::{extract_archive, export_zip, finish_import, import_project_sprite, unique_id};
    use crate::marshal::types::{RubyObject, RubyString, RubyValue};
    use crate::models::{
        EventCommand, EventCondition, EventGraphic, EventPage, MapInfo, MoveCommand, MoveRoute,
        RpgEvent, RpgMap, Table,
    };
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use sha2::{Digest, Sha256};
    use std::fs::{self, File};
    use std::io::{Read, Write};
    use std::path::{Path, PathBuf};
    use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

    struct Sandbox(PathBuf);

    impl Sandbox {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!(
                "essentials-archive-roundtrip-{}",
                unique_id().expect("unique test id")
            ));
            fs::create_dir(&path).expect("create isolated fixture");
            Self(path)
        }

        fn path(&self, name: &str) -> PathBuf {
            self.0.join(name)
        }
    }

    impl Drop for Sandbox {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn test_project_runtime() -> tokio::runtime::Runtime {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
    }

    fn sample_zip(path: &Path, prefix: &str, extra: Option<&str>) {
        let file = File::create(path).unwrap();
        let mut zip = ZipWriter::new(file);
        let options = SimpleFileOptions::default();
        for (name, bytes) in [
            ("Game.rxproj", b"RPGXP 1.02".as_slice()),
            ("Data/Map001.rxdata", &[0, 255, 128, 3, 4, 0][..]),
            ("Data/Scripts.rxdata", &[4, 8, 1, 255, 0, 23][..]),
            ("PBS/pokemon.txt", b"# keep comment\r\n[TEST]\r\nName = Test\r\n"),
            ("Graphics/Tilesets/Example.png", &[137, 80, 78, 71, 0, 1, 2][..]),
        ] {
            zip.start_file(format!("{prefix}{name}"), options).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.add_directory(format!("{prefix}Graphics/Empty/"), options).unwrap();
        if let Some(name) = extra {
            zip.start_file(name, options).unwrap();
            zip.write_all(b"unrelated").unwrap();
        }
        zip.finish().unwrap();
    }

    fn read_zip_file(zip_path: &Path, name: &str) -> Vec<u8> {
        let mut zip = ZipArchive::new(File::open(zip_path).unwrap()).unwrap();
        let mut contents = Vec::new();
        zip.by_name(name).unwrap().read_to_end(&mut contents).unwrap();
        contents
    }

    fn event_command_metadata(map: &RubyValue) -> Option<&RubyValue> {
        let event = map
            .as_object()?
            .get("events")?
            .as_hash()?
            .first()?
            .1
            .as_object()?;
        let page = event.get("pages")?.as_array()?.first()?.as_object()?;
        page.get("list")?
            .as_array()?
            .iter()
            .find(|command| command.as_object().and_then(|obj| obj.get_int("code")) == Some(401))?
            .as_object()?
            .get("plugin_metadata")
    }

    fn ruby_string(text: &str) -> RubyValue {
        RubyValue::String(RubyString::with_encoding(text.as_bytes().to_vec(), "UTF-8".into()))
    }

    fn table_value(table: Table) -> RubyValue {
        RubyValue::UserDefined {
            class_name: "Table".into(),
            data: table.to_bytes(),
        }
    }

    fn add_tileset_tables(tileset: &mut RubyObject) {
        let mut passages = Table::new_1d(384);
        passages.set(7, 0, 0, 0x0f);
        tileset.instance_vars.extend([
            ("@passages".into(), table_value(passages)),
            ("@priorities".into(), table_value(Table::new_1d(384))),
            ("@terrain_tags".into(), table_value(Table::new_1d(384))),
        ]);
    }

    fn add_tileset_tables_with_extension(tileset: &mut RubyObject) {
        add_tileset_tables(tileset);
        let (_, passages) = tileset
            .instance_vars
            .iter_mut()
            .find(|(name, _)| name == "@passages")
            .expect("passages Table");
        let RubyValue::UserDefined { data, .. } = passages else {
            panic!("passages Table");
        };
        data.extend_from_slice(b"fixture-extension");
    }

    /// Fully synthetic PNG artwork for the native ZIP fixture. The previous
    /// fixture wrote ASCII placeholder bytes under a .png name, so successful
    /// project opening could not establish whether Android could actually
    /// decode and render a tileset or event character.
    fn synthetic_png(width: u32, height: u32, character: bool) -> Vec<u8> {
        let pixels = image::RgbaImage::from_fn(width, height, |x, y| {
            let x_band = (x / 32) as u8;
            let y_band = (y / 32) as u8;
            if character && (x % 32 < 4 || y % 32 < 4) {
                image::Rgba([0, 0, 0, 0])
            } else {
                image::Rgba([
                    x_band.wrapping_mul(29).wrapping_add(36),
                    y_band.wrapping_mul(27).wrapping_add(51),
                    if character { 186 } else { 88 },
                    255,
                ])
            }
        });
        let mut encoded = std::io::Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(pixels)
            .write_to(&mut encoded, image::ImageFormat::Png)
            .expect("encode original synthetic PNG pixels");
        encoded.into_inner()
    }

    #[test]
    fn synthetic_fixture_graphics_decode_and_match_xp_layout() {
        let members = synthetic_rxdata_members();
        for (path, width, height) in [
            ("Graphics/Tilesets/Synthetic.png", 256, 256),
            ("Graphics/Characters/SyntheticGuide.png", 128, 128),
        ] {
            let bytes = &members.iter().find(|(name, _)| name == path)
                .expect("synthetic artwork fixture member").1;
            assert!(bytes.starts_with(b"\x89PNG\r\n\x1a\n"));
            let decoded = image::load_from_memory(bytes)
                .expect("synthetic graphics must be valid PNG pixels");
            assert_eq!(decoded.width(), width, "{path} width");
            assert_eq!(decoded.height(), height, "{path} height");
        }
    }

    // Use real zlib-compressed Ruby script tuples in the canonical ZIP fixture.
    // A nil-only Scripts.rxdata exercised byte preservation but never proved
    // that the browser/native reader can decode executable script sources.
    fn synthetic_scripts() -> RubyValue {
        use flate2::{write::ZlibEncoder, Compression};
        let entry = |id: i64, title: &str, source: &str| {
            let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
            encoder.write_all(source.as_bytes()).expect("compress synthetic Ruby");
            RubyValue::Array(vec![
                RubyValue::Integer(id),
                ruby_string(title),
                RubyValue::String(RubyString::new(encoder.finish().unwrap())),
                // XP script tuples may contain opaque trailing metadata.
                RubyValue::Symbol("preserve-extra-field".into()),
            ])
        };
        RubyValue::Array(vec![
            RubyValue::Nil,
            entry(1, "Synthetic bootstrap", "def pbSynthetic; :ok; end\n"),
            entry(2, "Synthetic UTF-8", "# café\ndef pbSecond; :ok; end\n"),
        ])
    }

    fn synthetic_rxdata_members() -> Vec<(String, Vec<u8>)> {
        let mut map = RpgMap::new_blank(2, 2, 1);
        map.data.set(1, 0, 1, 48);
        map.data.set(0, 1, 2, 1024);
        map.events.insert(
            7,
            RpgEvent {
                id: 7,
                name: "Synthetic Guide".into(),
                x: 1,
                y: 1,
                pages: vec![EventPage {
                    source_index: None,
                    condition: EventCondition {
                        switch1_valid: true,
                        switch2_valid: false,
                        variable_valid: false,
                        self_switch_valid: false,
                        switch1_id: 2,
                        ..EventCondition::default()
                    },
                    graphic: EventGraphic {
                        character_name: "SyntheticGuide".into(),
                        ..EventGraphic::default()
                    },
                    move_type: 0,
                    move_speed: 3,
                    move_frequency: 3,
                    move_route: MoveRoute {
                        repeat: true,
                        skippable: false,
                        list: vec![
                            MoveCommand {
                                code: 1,
                                parameters: vec![],
                            },
                            MoveCommand {
                                code: 0,
                                parameters: vec![],
                            },
                        ],
                    },
                    walk_anime: true,
                    step_anime: false,
                    direction_fix: false,
                    through: false,
                    always_on_top: false,
                    trigger: 0,
                    list: vec![
                        EventCommand {
                            code: 101,
                            indent: 0,
                            parameters: vec![
                                serde_json::Value::String(String::new()),
                                serde_json::Value::Number(0.into()),
                                serde_json::Value::Number(0.into()),
                                serde_json::Value::Number(2.into()),
                            ],
                            source_index: None,
                        },
                        EventCommand {
                            code: 401,
                            indent: 0,
                            parameters: vec![serde_json::Value::String("Synthetic dialogue".into())],
                            source_index: None,
                        },
                        EventCommand {
                            code: 0,
                            indent: 0,
                            parameters: vec![],
                            source_index: None,
                        },
                    ],
                }],
            },
        );
        let mut map_value = map.to_ruby_value();
        let RubyValue::Object(map_object) = &mut map_value else {
            panic!("RPG::Map fixture must serialize as an object")
        };
        map_object
            .instance_vars
            .push(("@plugin_metadata".into(), RubyValue::Symbol("keep-map".into())));
        let events = map_object
            .instance_vars
            .iter_mut()
            .find(|(name, _)| name == "@events")
            .map(|(_, value)| value)
            .expect("map event hash");
        let RubyValue::Hash(events) = events else {
            panic!("RPG::Map @events must serialize as a hash")
        };
        let RubyValue::Object(event) = &mut events[0].1 else {
            panic!("RPG::Event fixture must serialize as an object")
        };
        event
            .instance_vars
            .push(("@plugin_metadata".into(), RubyValue::Symbol("keep-event".into())));
        let RubyValue::Array(pages) = event
            .instance_vars
            .iter_mut()
            .find(|(name, _)| name == "@pages")
            .map(|(_, value)| value)
            .expect("event pages")
        else {
            panic!("RPG::Event @pages must serialize as an array")
        };
        let RubyValue::Object(page) = &mut pages[0] else {
            panic!("RPG::Event::Page fixture must serialize as an object")
        };
        let RubyValue::Array(commands) = page
            .instance_vars
            .iter_mut()
            .find(|(name, _)| name == "@list")
            .map(|(_, value)| value)
            .expect("event command list")
        else {
            panic!("RPG::Event::Page @list must serialize as an array")
        };
        let RubyValue::Object(command) = &mut commands[1] else {
            panic!("RPG::EventCommand fixture must serialize as an object")
        };
        command.instance_vars.push((
            "@plugin_metadata".into(),
            RubyValue::Symbol("keep-command".into()),
        ));

        let map_infos = RubyValue::Hash(vec![(
            RubyValue::Integer(1),
            MapInfo {
                name: "Synthetic Map".into(),
                parent_id: 0,
                order: 1,
                expanded: true,
                scroll_x: 0,
                scroll_y: 0,
            }
            .to_ruby_value(),
        )]);
        let mut system = RubyObject::new("RPG::System".into());
        system
            .instance_vars
            .push(("@edit_map_id".into(), RubyValue::Integer(1)));

        let mut tileset = RubyObject::new("RPG::Tileset".into());
        tileset.instance_vars.extend([
            ("@id".into(), RubyValue::Integer(42)),
            ("@name".into(), ruby_string("Synthetic Tileset")),
            ("@tileset_name".into(), ruby_string("Synthetic")),
            (
                "@autotile_names".into(),
                RubyValue::Array(vec![ruby_string(""); 7]),
            ),
        ]);
        add_tileset_tables_with_extension(&mut tileset);
        let tilesets = RubyValue::Array(vec![
            RubyValue::Nil,
            RubyValue::Object(tileset),
        ]);

        [
            (
                "Data/MapInfos.rxdata".into(),
                crate::marshal::dump(&map_infos).unwrap(),
            ),
            (
                "Data/System.rxdata".into(),
                crate::marshal::dump(&RubyValue::Object(system)).unwrap(),
            ),
            (
                "Data/Tilesets.rxdata".into(),
                crate::marshal::dump(&tilesets).unwrap(),
            ),
            (
                "Data/Map001.rxdata".into(),
                crate::marshal::dump(&map_value).unwrap(),
            ),
            (
                "Data/Scripts.rxdata".into(),
                crate::marshal::dump(&synthetic_scripts()).unwrap(),
            ),
        ]
        .into_iter()
        .chain([
            ("Game.rxproj".into(), b"RPGXP 1.02".to_vec()),
            (
                "Game.ini".into(),
                b"[Game]\r\nTitle=Synthetic RMXP\r\n".to_vec(),
            ),
            (
                "PBS/pokemon.txt".into(),
                b"# synthetic PBS\r\n[TEST]\r\nName = Test\r\n".to_vec(),
            ),
            (
                "PluginData/opaque metadata.bin".into(),
                vec![0, 255, 0x52, 0x58, 0x44, 0x41, 0x54, 0x41],
            ),
            (
                "Plugins/GeneratedFixture/plugin.rb".into(),
                b"module GeneratedFixture\nend\n".to_vec(),
            ),
            (
                "Graphics/Tilesets/Synthetic.png".into(),
                synthetic_png(256, 256, false),
            ),
            (
                "Graphics/Characters/SyntheticGuide.png".into(),
                synthetic_png(128, 128, true),
            ),
        ])
        .collect()
    }

    fn write_synthetic_project_zip(path: &Path, prefix: &str, malformed_map: bool) {
        let mut writer = ZipWriter::new(File::create(path).unwrap());
        let options = SimpleFileOptions::default();
        for (name, mut bytes) in synthetic_rxdata_members() {
            if malformed_map && name == "Data/Map001.rxdata" {
                bytes = b"not a Ruby Marshal stream".to_vec();
            }
            writer
                .start_file(format!("{prefix}{name}"), options)
                .unwrap();
            writer.write_all(&bytes).unwrap();
        }
        writer
            .add_directory(format!("{prefix}Graphics/Empty/"), options)
            .unwrap();
        writer.finish().unwrap();
    }

    fn member_sha256(zip_path: &Path, prefix: &str) -> std::collections::BTreeMap<String, String> {
        let mut zip = ZipArchive::new(File::open(zip_path).unwrap()).unwrap();
        let mut hashes = std::collections::BTreeMap::new();
        for index in 0..zip.len() {
            let mut member = zip.by_index(index).unwrap();
            if member.is_dir() {
                continue;
            }
            let name = member
                .name()
                .strip_prefix(prefix)
                .expect("ZIP member is under expected project root")
                .to_string();
            let mut bytes = Vec::new();
            member.read_to_end(&mut bytes).unwrap();
            hashes.insert(name, format!("{:x}", Sha256::digest(&bytes)));
        }
        hashes
    }

    #[test]
    fn export_stores_precompressed_assets_without_changing_member_bytes() {
        let sandbox = Sandbox::new();
        let project = sandbox.path("project");
        fs::create_dir_all(project.join("Audio/BGM")).unwrap();
        fs::create_dir_all(project.join("Graphics/Tilesets")).unwrap();
        fs::create_dir_all(project.join("PBS")).unwrap();
        let members: [(&str, &[u8], zip::CompressionMethod); 3] = [
            ("Audio/BGM/ambient.ogg", b"OggS synthetic rights-cleared audio payload",
                zip::CompressionMethod::Stored),
            ("Graphics/Tilesets/scene.PNG", b"synthetic PNG-like bytes",
                zip::CompressionMethod::Stored),
            ("PBS/pokemon.txt", b"# synthetic PBS\\r\\nName = Example\\r\\n",
                zip::CompressionMethod::Deflated),
        ];
        for (name, bytes, _) in members {
            fs::write(project.join(name), bytes).unwrap();
        }
        let exported = sandbox.path("mixed-compression.zip");
        export_zip(&project, &exported).unwrap();
        let mut zip = ZipArchive::new(File::open(&exported).unwrap()).unwrap();
        for (name, bytes, compression) in members {
            let mut member = zip.by_name(name).unwrap();
            assert_eq!(member.compression(), compression, "wrong ZIP method for {name}");
            let mut actual = Vec::new();
            member.read_to_end(&mut actual).unwrap();
            assert_eq!(actual, bytes, "ZIP transport changed file bytes for {name}");
        }
    }

    #[test]
    fn nested_project_import_export_reimport_preserves_bytes_and_empty_directories() {
        let sandbox = Sandbox::new();
        let imports = sandbox.path("imports");
        let projects = sandbox.path("projects");
        fs::create_dir_all(&imports).unwrap();
        fs::create_dir_all(&projects).unwrap();
        let original = imports.join("import-test.zip");
        sample_zip(&original, "Essentials FRLG/", None);
        let original_zip_bytes = fs::read(&original).unwrap();
        let retained_original = sandbox.path("original-copy.zip");
        fs::copy(&original, &retained_original).unwrap();

        let imported = finish_import(
            original.clone(), imports.clone(), projects.clone(), "import-test".into(), &|_, _| {}
        ).expect("import project");
        let imported = PathBuf::from(imported);
        assert!(imported.join("Game.rxproj").is_file());
        assert!(imported.join("Graphics/Empty").is_dir());
        assert_eq!(fs::read(imported.join("Data/Map001.rxdata")).unwrap(),
            [0, 255, 128, 3, 4, 0]);
        assert_eq!(fs::read(imported.join("PBS/pokemon.txt")).unwrap(),
            b"# keep comment\r\n[TEST]\r\nName = Test\r\n");

        let exported = sandbox.path("exported.zip");
        assert!(export_zip(&imported, &exported).unwrap() > 0);
        for name in [
            "Game.rxproj", "Data/Map001.rxdata", "Data/Scripts.rxdata",
            "PBS/pokemon.txt", "Graphics/Tilesets/Example.png",
        ] {
            let actual = read_zip_file(&exported, name);
            let expected = fs::read(imported.join(name)).unwrap();
            assert_eq!(actual, expected, "byte mismatch in {name}");
        }
        let zip = ZipArchive::new(File::open(&exported).unwrap()).unwrap();
        assert!(zip.file_names().any(|name| name == "Graphics/Empty/"));

        let reimported_root = sandbox.path("reimported");
        let reimported = extract_archive(&exported, &reimported_root, &|_, _| {}).unwrap();
        assert_eq!(fs::read(reimported.join("Data/Scripts.rxdata")).unwrap(),
            fs::read(imported.join("Data/Scripts.rxdata")).unwrap());
        assert!(reimported.join("Graphics/Empty").is_dir());

        // The caller's original input archive is never modified; finish_import
        // deliberately removes only its app-private staging copy.
        assert_eq!(fs::read(retained_original).unwrap(), original_zip_bytes);
    }

    #[test]
    fn discovers_deep_multilevel_project_root_without_losing_source_bytes() {
        let sandbox = Sandbox::new();
        let archive = sandbox.path("multi-wrapper.zip");
        let wrapper = "One/Two/Three/Four/Five/Essentials FRLG/";
        sample_zip(&archive, wrapper, None);
        let original_zip = fs::read(&archive).unwrap();
        let imported = extract_archive(&archive, &sandbox.path("extracted"), &|_, _| {}).unwrap();
        let expected_path = format!("extracted/{}", wrapper.trim_end_matches('/'));
        assert_eq!(
            imported,
            sandbox.path(&expected_path)
        );
        assert_eq!(fs::read(imported.join("PBS/pokemon.txt")).unwrap(),
            b"# keep comment\r\n[TEST]\r\nName = Test\r\n");
        assert_eq!(fs::read(&archive).unwrap(), original_zip);

        let exported = sandbox.path("repacked.zip");
        export_zip(&imported, &exported).unwrap();
        assert_eq!(read_zip_file(&exported, "Data/Scripts.rxdata"),
            read_zip_file(&archive, &format!("{wrapper}Data/Scripts.rxdata")));
        assert_eq!(read_zip_file(&exported, "PBS/pokemon.txt"),
            read_zip_file(&archive, &format!("{wrapper}PBS/pokemon.txt")));

        // Exercise the actual app-private publication path, not only the ZIP
        // extractor: the returned path must be a direct child of projects/.
        let imports = sandbox.path("imports");
        let projects = sandbox.path("projects");
        fs::create_dir_all(&imports).unwrap();
        fs::create_dir_all(&projects).unwrap();
        fs::copy(&archive, imports.join("import-multi.zip")).unwrap();
        let published = PathBuf::from(finish_import(
            imports.join("import-multi.zip"), imports.clone(), projects.clone(),
            "import-multi".into(), &|_, _| {}
        ).unwrap());
        assert_eq!(published, projects.join("import-multi"));
        assert!(published.join("Game.rxproj").is_file());
        assert_eq!(fs::read(published.join("Data/Scripts.rxdata")).unwrap(),
            read_zip_file(&archive, &format!("{wrapper}Data/Scripts.rxdata")));
        assert!(!imports.join("import-multi-extracted").exists());
        assert_eq!(fs::read(&archive).unwrap(), original_zip);
    }

    #[test]
    fn wrapped_project_with_7674_opaque_members_survives_import_export_and_reimport() {
        const MEMBER_COUNT: usize = 7_674;
        let sandbox = Sandbox::new();
        let archive = sandbox.path("large-wrapped-project.zip");
        let wrapper = "Essentials FRLG V1.1/Essentials FRLG/";
        let mut writer = ZipWriter::new(File::create(&archive).unwrap());
        let options = SimpleFileOptions::default();
        let mut member_count = 0;
        for (name, bytes) in [
            ("Game.rxproj", b"RPGXP 1.02".as_slice()),
            ("Game.ini", b"[Game]\r\nTitle=Generated Fixture\r\n"),
            ("Data/MapInfos.rxdata", b"\x04\x08generated map infos"),
            ("Data/System.rxdata", b"\x04\x08generated system"),
            ("Data/Tilesets.rxdata", b"\x04\x08generated tilesets"),
            ("Data/Map001.rxdata", b"\x04\x08generated binary map"),
            ("Data/Scripts.rxdata", b"\x04\x08generated scripts"),
            ("PBS/pokemon.txt", b"# generated fixture\r\n[TEST]\r\n"),
            (
                "Plugins/GeneratedFixture/plugin.rb",
                b"module GeneratedFixture\nend\n",
            ),
        ] {
            writer
                .start_file(format!("{wrapper}{name}"), options)
                .unwrap();
            writer.write_all(bytes).unwrap();
            member_count += 1;
        }
        for index in 0..MEMBER_COUNT - member_count {
            let name = format!("{wrapper}PluginData/opaque-{index:04}.rxdata");
            let bytes = [index as u8, (index >> 8) as u8, (index >> 16) as u8, 0xff];
            writer.start_file(name, options).unwrap();
            writer.write_all(&bytes).unwrap();
        }
        writer.finish().unwrap();

        let input_hashes = member_sha256(&archive, wrapper);
        assert_eq!(input_hashes.len(), MEMBER_COUNT);
        let imported = extract_archive(&archive, &sandbox.path("first-extraction"), &|_, _| {}).unwrap();
        assert!(imported.join("Game.rxproj").is_file());
        assert_eq!(
            fs::read(imported.join("Data/Map001.rxdata")).unwrap(),
            b"\x04\x08generated binary map"
        );

        let exported = sandbox.path("exported-large-project.zip");
        export_zip(&imported, &exported).unwrap();
        assert_eq!(member_sha256(&exported, ""), input_hashes);

        let reimported =
            extract_archive(&exported, &sandbox.path("reimported-large-project"), &|_, _| {}).unwrap();
        let reexported = sandbox.path("reexported-large-project.zip");
        export_zip(&reimported, &reexported).unwrap();
        assert_eq!(member_sha256(&reexported, ""), input_hashes);
    }

    #[test]
    fn wrapped_rxdata_project_opens_edits_and_reads_back_without_losing_source_members() {
        let sandbox = Sandbox::new();
        let source_archive = sandbox.path("original-rxdata.zip");
        let wrapper = "Repository/Essentials/Project/";
        write_synthetic_project_zip(&source_archive, wrapper, false);
        let original_zip_bytes = fs::read(&source_archive).unwrap();
        let original_hashes = member_sha256(&source_archive, wrapper);

        let imports = sandbox.path("imports");
        let projects = sandbox.path("projects");
        fs::create_dir_all(&imports).unwrap();
        fs::create_dir_all(&projects).unwrap();
        let staged_archive = imports.join("import-rxdata.zip");
        fs::copy(&source_archive, &staged_archive).unwrap();
        let imported = PathBuf::from(
            finish_import(
                staged_archive,
                imports.clone(),
                projects.clone(),
                "import-rxdata".into(), &|_, _| {}
            )
            .expect("publish valid wrapped project into app-private storage"),
        );
        assert_eq!(imported, projects.join("import-rxdata"));
        assert!(imported.join("Game.rxproj").is_file());
        assert!(imported.join("Graphics/Empty").is_dir());

        let runtime = test_project_runtime();
        runtime.block_on(async {
            let project = crate::commands::project::open_project(
                imported.to_string_lossy().into_owned(),
            )
            .await
            .expect("open imported RXDATA project");
            assert_eq!(project.name, "Synthetic RMXP");
            assert_eq!(project.edit_map_id, 1);
            assert_eq!(project.map_infos.get(&1).unwrap().name, "Synthetic Map");

            let map = crate::commands::project::load_map(project.path.clone(), 1)
                .await
                .expect("load genuine Marshal map");
            assert_eq!((map.width, map.height, map.tileset_id), (2, 2, 1));
            assert_eq!(map.events.len(), 1);
            let tileset = crate::commands::project::load_tileset(project.path.clone(), 1)
                .await
                .expect("load genuine Marshal tileset");
            assert_eq!(tileset.name, "Synthetic Tileset");
            assert_eq!(tileset.id, map.tileset_id);

            let event =
                crate::commands::project::load_event(project.path.clone(), 1, 7)
                    .await
                    .expect("load genuine Marshal event");
            assert_eq!(event.name, "Synthetic Guide");
            assert_eq!(event.pages[0].list[0].code, 101);
            assert_eq!(event.pages[0].list[0].parameters, vec![
                serde_json::Value::String(String::new()),
                serde_json::Value::Number(0.into()),
                serde_json::Value::Number(0.into()),
                serde_json::Value::Number(2.into()),
            ]);
            assert_eq!(event.pages[0].list[1].code, 401);
            assert_eq!(
                event.pages[0].list[1].parameters[0],
                serde_json::Value::String("Synthetic dialogue".into())
            );
            assert!(event.pages[0].condition.switch1_valid);
            assert_eq!(event.pages[0].condition.switch1_id, 2);
            assert_eq!(
                event.pages[0].move_route.list.iter().map(|command| command.code).collect::<Vec<_>>(),
                vec![1, 0]
            );

            // Decode both nonempty zlib-compressed Ruby scripts through the
            // production reader, including a UTF-8 source and opaque tuple tail.
            let scripts = crate::commands::scripts::load_script_list(project.path.clone())
                .await.expect("list populated synthetic Ruby scripts");
            assert_eq!(scripts.iter().map(|script| script.id).collect::<Vec<_>>(), vec![1, 2]);
            assert_eq!(
                crate::commands::scripts::load_script_source(project.path.clone(), 1)
                    .await.expect("decode first synthetic Ruby script"),
                "def pbSynthetic; :ok; end\n"
            );
            assert_eq!(
                crate::commands::scripts::load_script_source(project.path.clone(), 2)
                    .await.expect("decode UTF-8 synthetic Ruby script"),
                "# café\ndef pbSecond; :ok; end\n"
            );

            // Exercise the actual event-save path, not just read-only parsing.
            let mut edited_event = event;
            edited_event.pages[0].list[1].parameters[0] =
                serde_json::Value::String("Edited dialogue".into());
            crate::commands::project::save_event(
                project.path.clone(), 1, edited_event,
            ).await.expect("save controlled event dialogue edit");
            let saved_event = crate::commands::project::load_event(
                project.path.clone(), 1, 7,
            ).await.expect("reopen edited event");
            assert_eq!(
                saved_event.pages[0].list[0].parameters,
                vec![
                    serde_json::Value::String(String::new()),
                    serde_json::Value::Number(0.into()),
                    serde_json::Value::Number(0.into()),
                    serde_json::Value::Number(2.into()),
                ]
            );
            assert_eq!(
                saved_event.pages[0].list[1].parameters[0],
                serde_json::Value::String("Edited dialogue".into())
            );

            // Edit one structured PBS field through the production command.
            let mut pbs = crate::commands::pbs::load_pbs_file(
                project.path.clone(), "pokemon.txt".into(),
            ).await.expect("load synthetic PBS");
            pbs[0].fields.iter_mut().find(|field| field.key == "Name")
                .expect("Name field").value = "Edited".into();
            crate::commands::pbs::save_pbs_file(
                project.path.clone(), "pokemon.txt".into(), pbs,
            ).await.expect("save controlled PBS field edit");
            let pbs_readback = crate::commands::pbs::load_pbs_file(
                project.path.clone(), "pokemon.txt".into(),
            ).await.expect("reopen edited PBS");
            assert_eq!(
                pbs_readback[0].fields.iter().find(|field| field.key == "Name")
                    .expect("Name field").value,
                "Edited"
            );

            let mut edited_tiles = map.tiles.clone();
            edited_tiles[4] = 777;
            crate::commands::project::save_map(
                project.path.clone(),
                1,
                edited_tiles.clone(),
                2,
                2,
            )
            .await
            .expect("save one bounded XP tile edit");
            let readback = crate::commands::project::load_map(project.path.clone(), 1)
                .await
                .expect("read edited map back");
            assert_eq!(readback.tiles, edited_tiles);
            let imported_sprite = synthetic_png(32, 32, true);
            let imported_sprite_data = format!(
                "data:image/png;base64,{}",
                STANDARD.encode(&imported_sprite),
            );
            assert_eq!(
                import_project_sprite(&imported, "Imported Mobile", &imported_sprite_data)
                    .expect("import a valid PNG through the project-scoped native command"),
                "Imported Mobile",
            );
            let event_readback =
                crate::commands::project::load_event(project.path.clone(), 1, 7)
                    .await
                    .expect("read untouched event back");
            assert_eq!(event_readback.name, "Synthetic Guide");
            assert_eq!(event_readback.pages[0].list[0].code, 101);
            assert_eq!(event_readback.pages[0].list[1].code, 401);
            assert_eq!(event_readback.pages[0].list[0].parameters[0], serde_json::Value::String(String::new()));
            assert_eq!(
                event_readback.pages[0].list[1].parameters[0],
                serde_json::Value::String("Edited dialogue".into())
            );
        });

        let saved_map = crate::marshal::load_file(&imported.join("Data/Map001.rxdata")).unwrap();
        let RubyValue::Object(saved_map) = saved_map else {
            panic!("saved map remains an RPG::Map object")
        };
        assert_eq!(
            saved_map.get("plugin_metadata"),
            Some(&RubyValue::Symbol("keep-map".into()))
        );
        let saved_events = saved_map.get("events").and_then(RubyValue::as_hash).unwrap();
        let RubyValue::Object(saved_event) = &saved_events[0].1 else {
            panic!("saved event remains an RPG::Event object")
        };
        assert_eq!(
            saved_event.get("plugin_metadata"),
            Some(&RubyValue::Symbol("keep-event".into()))
        );
        assert_eq!(
            event_command_metadata(&RubyValue::Object(saved_map.clone())),
            Some(&RubyValue::Symbol("keep-command".into())),
            "dialogue edit must preserve opaque command metadata"
        );

        assert_eq!(
            fs::read(imported.join("PBS/pokemon.txt")).unwrap(),
            b"# synthetic PBS\r\n[TEST]\r\nName = Edited\r\n"
        );
        let exported = sandbox.path("exported-rxdata.zip");
        export_zip(&imported, &exported).unwrap();
        let exported_hashes = member_sha256(&exported, "");
        assert_eq!(exported_hashes.len(), original_hashes.len() + 1);
        assert_eq!(fs::read(&source_archive).unwrap(), original_zip_bytes);
        for (name, original_hash) in &original_hashes {
            if name == "Data/Map001.rxdata" || name == "PBS/pokemon.txt" {
                assert_ne!(exported_hashes.get(name), Some(original_hash));
            } else {
                assert_eq!(exported_hashes.get(name), Some(original_hash), "SHA-256 mismatch in {name}");
            }
        }
        let imported_sprite_path = "Graphics/Characters/Imported Mobile.png";
        let imported_sprite_bytes = fs::read(imported.join(imported_sprite_path)).unwrap();
        assert_eq!(
            exported_hashes.get(imported_sprite_path),
            Some(&format!("{:x}", Sha256::digest(&imported_sprite_bytes))),
            "ZIP export contains the validated imported sprite"
        );
        // Re-import through the native app-private publication path rather than
        // only extracting the ZIP, then exercise the project readers on it.
        let staged_export = imports.join("import-rxdata-reimport.zip");
        fs::copy(&exported, &staged_export).unwrap();
        let reopened_root = PathBuf::from(
            finish_import(
                staged_export,
                imports.clone(),
                projects.clone(),
                "import-rxdata-reimport".into(), &|_, _| {}
            )
            .expect("reimport exported synthetic project ZIP"),
        );
        assert!(reopened_root.join("Graphics/Empty").is_dir());
        let reopened_sprite = image::load_from_memory(
            &fs::read(reopened_root.join(imported_sprite_path)).unwrap(),
        ).expect("imported sprite remains a valid PNG after ZIP reimport");
        assert_eq!((reopened_sprite.width(), reopened_sprite.height()), (32, 32));
        drop(runtime);
        let runtime = test_project_runtime();
        assert_eq!(
            fs::read(reopened_root.join("Data/Scripts.rxdata")).unwrap(),
            fs::read(imported.join("Data/Scripts.rxdata")).unwrap(),
            "reimport must preserve untouched scripts"
        );
        runtime.block_on(async {
            let reopened_project = crate::commands::project::open_project(
                reopened_root.to_string_lossy().into_owned(),
            )
            .await
            .expect("open project reimported from exported ZIP");
            let reopened_scripts = crate::commands::scripts::load_script_list(
                reopened_project.path.clone(),
            ).await.expect("list scripts after native ZIP reimport");
            assert_eq!(reopened_scripts.len(), 2);
            assert_eq!(
                crate::commands::scripts::load_script_source(
                    reopened_project.path.clone(), 2,
                ).await.expect("decode UTF-8 Ruby script after reimport"),
                "# café\ndef pbSecond; :ok; end\n"
            );
            let reopened_map = crate::commands::project::load_map(
                reopened_project.path.clone(), 1,
            )
            .await
            .expect("load edited map from reimported ZIP");
            assert_eq!(reopened_map.tiles[4], 777);
            let reopened_event = crate::commands::project::load_event(
                reopened_project.path.clone(), 1, 7,
            )
            .await
            .expect("load edited event from reimported ZIP");
            assert_eq!(
                reopened_event.pages[0].list[1].parameters[0],
                serde_json::Value::String("Edited dialogue".into())
            );
            let reopened_pbs = crate::commands::pbs::load_pbs_file(
                reopened_project.path.clone(), "pokemon.txt".into(),
            )
            .await
            .expect("load edited PBS from reimported ZIP");
            assert_eq!(
                reopened_pbs[0].fields.iter().find(|field| field.key == "Name")
                    .expect("Name field").value,
                "Edited"
            );
        });
        let reopened_map = crate::marshal::load_file(
            &reopened_root.join("Data/Map001.rxdata"),
        ).expect("reimported map retains Ruby Marshal");
        let RubyValue::Object(reopened_map) = reopened_map else {
            panic!("reimported map remains RPG::Map")
        };
        assert_eq!(
            reopened_map.get("plugin_metadata"),
            Some(&RubyValue::Symbol("keep-map".into())),
            "reimported map must retain opaque metadata"
        );
        assert_eq!(
            event_command_metadata(&RubyValue::Object(reopened_map)),
            Some(&RubyValue::Symbol("keep-command".into())),
            "reimported dialogue command must retain opaque metadata"
        );

        if let Some(directory) = std::env::var_os("PROJECT_ROUNDTRIP_ARTIFACT_DIR") {
            let directory = PathBuf::from(directory);
            fs::create_dir_all(&directory).unwrap();
            fs::copy(&source_archive, directory.join("original.zip")).unwrap();
            fs::copy(&exported, directory.join("exported.zip")).unwrap();
        }
        assert_eq!(fs::read(&source_archive).unwrap(), original_zip_bytes);
        assert!(!imports.join("import-rxdata-extracted").exists());
    }

    /// Rights-cleared synthetic end-to-end gate through the production
    /// import/open/save/export commands, including a second generation that
    /// re-publishes the exported ZIP through `finish_import`. It never uses
    /// private game data and does not prove physical Android/SAF behaviour.
    #[test]
    fn nested_import_edit_export_reimport_second_generation_is_byte_stable_and_fails_closed() {
        let sandbox = Sandbox::new();
        let source_archive = sandbox.path("original-rxdata.zip");
        let wrapper = "Repository/Essentials/Project/";
        write_synthetic_project_zip(&source_archive, wrapper, false);
        let original_hashes = member_sha256(&source_archive, wrapper);

        let imports = sandbox.path("imports");
        let projects = sandbox.path("projects");
        fs::create_dir_all(&imports).unwrap();
        fs::create_dir_all(&projects).unwrap();
        let publish = |zip: &Path, id: &str| {
            let staged = imports.join(format!("{id}.zip"));
            fs::copy(zip, &staged).unwrap();
            PathBuf::from(
                finish_import(staged, imports.clone(), projects.clone(), id.into(), &|_, _| {})
                    .expect("publish ZIP into app-private storage"),
            )
        };
        let imported = publish(&source_archive, "import-gen1");
        let original_map = fs::read(imported.join("Data/Map001.rxdata")).unwrap();
        assert_eq!(
            member_sha256(&source_archive, wrapper)
                .get("Data/Map001.rxdata"),
            Some(&format!("{:x}", Sha256::digest(&original_map))),
            "import must publish the original map bytes"
        );

        let runtime = test_project_runtime();
        let project_path = imported.to_string_lossy().into_owned();
        let tiled_map = runtime.block_on(async {
            crate::commands::project::open_project(project_path.clone()).await.unwrap();
            let map = crate::commands::project::load_map(project_path.clone(), 1).await.unwrap();
            let tileset = crate::commands::project::load_tileset(project_path.clone(), 1)
                .await
                .unwrap();
            assert_eq!(tileset.passages[7], 0x0f);
            let serialized_tilesets =
                crate::marshal::load_file(&imported.join("Data/Tilesets.rxdata")).unwrap();
            let passage_bytes = serialized_tilesets.as_array().unwrap()[1]
                .as_object()
                .unwrap()
                .get("passages")
                .unwrap();
            let RubyValue::UserDefined { data, .. } = passage_bytes else {
                panic!("serialized passages Table");
            };
            assert!(data.ends_with(b"fixture-extension"));
            let event = crate::commands::project::load_event(project_path.clone(), 1, 7)
                .await.unwrap();

            // No-op saves are source-byte-preserving.
            crate::commands::project::save_map(
                project_path.clone(), 1, map.tiles.clone(), 2, 2,
            ).await.unwrap();
            crate::commands::project::save_event(project_path.clone(), 1, event).await.unwrap();
            assert_eq!(fs::read(imported.join("Data/Map001.rxdata")).unwrap(), original_map);

            // Invalid tile payloads fail closed and leave the original bytes.
            for (tiles, width, height) in [
                (map.tiles.clone(), 3, 2),
                (map.tiles[..map.tiles.len() - 1].to_vec(), 2, 2),
            ] {
                assert!(
                    crate::commands::project::save_map(
                        project_path.clone(), 1, tiles, width, height,
                    ).await.is_err(),
                    "invalid map dimensions must be refused"
                );
                assert_eq!(
                    fs::read(imported.join("Data/Map001.rxdata")).unwrap(),
                    original_map,
                    "refused save must not alter the map"
                );
            }

            let mut edited = map.tiles.clone();
            edited[4] = 777;
            crate::commands::project::save_map(project_path.clone(), 1, edited, 2, 2)
                .await.unwrap();
            fs::read(imported.join("Data/Map001.rxdata")).unwrap()
        });
        // A single-cell edit rewrites only that cell inside the XP Table.
        assert_eq!(tiled_map.len(), original_map.len());
        let changed = tiled_map.iter().zip(&original_map).filter(|(a, b)| a != b).count();
        assert!((1..=2).contains(&changed), "{changed} bytes changed for one tile cell");

        let character_directory = imported.join("Graphics/Characters");
        let sprite_source = fs::read(character_directory.join("SyntheticGuide.png")).unwrap();
        let mut edited_sprite_image = image::load_from_memory(&sprite_source)
            .expect("decode synthetic character PNG")
            .to_rgba8();
        edited_sprite_image.put_pixel(7, 9, image::Rgba([255, 0, 0, 255]));
        let mut encoded_sprite = std::io::Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(edited_sprite_image)
            .write_to(&mut encoded_sprite, image::ImageFormat::Png)
            .expect("encode edited synthetic character PNG");
        let edited_sprite = encoded_sprite.into_inner();
        super::save_sprite_in_directory(
            &character_directory,
            &imported,
            "SyntheticGuide",
            "SyntheticGuide_Copy",
            "copy",
            &edited_sprite,
        )
        .unwrap();
        assert_eq!(
            fs::read(character_directory.join("SyntheticGuide.png")).unwrap(),
            sprite_source,
            "saving a copy must not modify the source character graphic"
        );

        let export1 = sandbox.path("export-gen1.zip");
        export_zip(&imported, &export1).unwrap();
        let hashes1 = member_sha256(&export1, "");
        assert_eq!(hashes1.len(), original_hashes.len() + 1);
        for (name, hash) in &original_hashes {
            if name == "Data/Map001.rxdata" {
                assert_ne!(hashes1.get(name), Some(hash));
            } else {
                assert_eq!(hashes1.get(name), Some(hash), "untouched member changed: {name}");
            }
        }
        assert_eq!(
            hashes1.get("Graphics/Characters/SyntheticGuide_Copy.png"),
            Some(&format!("{:x}", Sha256::digest(&edited_sprite))),
            "saved sprite copy must be present in the exported ZIP"
        );

        // Second generation: the exported ZIP is itself a valid import source.
        let regenerated = publish(&export1, "import-gen2");
        assert_eq!(fs::read(regenerated.join("Data/Map001.rxdata")).unwrap(), tiled_map);
        assert_eq!(
            fs::read(regenerated.join("Graphics/Characters/SyntheticGuide_Copy.png")).unwrap(),
            edited_sprite,
            "edited sprite copy must survive export and reimport byte-for-byte"
        );
        let reopened_sprite = image::load_from_memory(
            &fs::read(regenerated.join("Graphics/Characters/SyntheticGuide_Copy.png")).unwrap(),
        )
        .expect("decode reimported edited character PNG");
        assert_eq!((reopened_sprite.width(), reopened_sprite.height()), (128, 128));
        assert_eq!(reopened_sprite.to_rgba8().get_pixel(7, 9), &image::Rgba([255, 0, 0, 255]));
        assert!(regenerated.join("Graphics/Empty").is_dir());
        let gen2_path = regenerated.to_string_lossy().into_owned();
        drop(runtime);
        let runtime = test_project_runtime();
        runtime.block_on(async {
            crate::commands::project::open_project(gen2_path.clone()).await.unwrap();
            let map = crate::commands::project::load_map(gen2_path.clone(), 1).await.unwrap();
            assert_eq!(map.tiles[4], 777);
            let mut event = crate::commands::project::load_event(gen2_path.clone(), 1, 7)
                .await.unwrap();
            event.pages[0].list[1].parameters[0] =
                serde_json::Value::String("Second generation dialogue".into());
            crate::commands::project::save_event(gen2_path.clone(), 1, event).await.unwrap();
            let mut pbs = crate::commands::pbs::load_pbs_file(
                gen2_path.clone(), "pokemon.txt".into(),
            ).await.unwrap();
            pbs[0].fields.iter_mut().find(|field| field.key == "Name").unwrap().value =
                "Second".into();
            crate::commands::pbs::save_pbs_file(
                gen2_path.clone(), "pokemon.txt".into(), pbs,
            ).await.unwrap();
        });
        let export2 = sandbox.path("export-gen2.zip");
        export_zip(&regenerated, &export2).unwrap();
        let hashes2 = member_sha256(&export2, "");
        assert_eq!(hashes1.keys().collect::<Vec<_>>(), hashes2.keys().collect::<Vec<_>>());
        for (name, hash) in &hashes1 {
            if name == "Data/Map001.rxdata" || name == "PBS/pokemon.txt" {
                assert_ne!(hashes2.get(name), Some(hash), "edited member unchanged: {name}");
            } else {
                assert_eq!(hashes2.get(name), Some(hash), "untouched member changed: {name}");
            }
        }

        let gen3 = extract_archive(&export2, &sandbox.path("reopened-gen3"), &|_, _| {}).unwrap();
        assert_eq!(
            fs::read(gen3.join("Graphics/Characters/SyntheticGuide_Copy.png")).unwrap(),
            edited_sprite,
            "edited sprite copy must survive the second ZIP generation"
        );
        let gen3_path = gen3.to_string_lossy().into_owned();
        drop(runtime);
        let runtime = test_project_runtime();
        runtime.block_on(async {
            crate::commands::project::open_project(gen3_path.clone()).await.unwrap();
            let map = crate::commands::project::load_map(gen3_path.clone(), 1).await.unwrap();
            assert_eq!(map.tiles[4], 777);
            let event = crate::commands::project::load_event(gen3_path.clone(), 1, 7)
                .await.unwrap();
            assert_eq!(
                event.pages[0].list[1].parameters[0],
                serde_json::Value::String("Second generation dialogue".into())
            );
            let pbs = crate::commands::pbs::load_pbs_file(
                gen3_path.clone(), "pokemon.txt".into(),
            ).await.unwrap();
            assert_eq!(
                pbs[0].fields.iter().find(|field| field.key == "Name").unwrap().value,
                "Second"
            );
        });
        let reopened_map = crate::marshal::load_file(&gen3.join("Data/Map001.rxdata")).unwrap();
        let RubyValue::Object(reopened_map) = reopened_map else { panic!("RPG::Map expected") };
        assert_eq!(
            reopened_map.get("plugin_metadata"),
            Some(&RubyValue::Symbol("keep-map".into())),
            "opaque map metadata must survive two generations"
        );
    }

    #[test]
    fn malformed_rxdata_is_rejected_and_failed_private_import_is_removed() {
        let sandbox = Sandbox::new();
        let imports = sandbox.path("imports");
        let projects = sandbox.path("projects");
        fs::create_dir_all(&imports).unwrap();
        fs::create_dir_all(&projects).unwrap();
        let archive = sandbox.path("malformed-rxdata.zip");
        write_synthetic_project_zip(&archive, "Repository/Essentials/Project/", true);
        let staged_archive = imports.join("import-malformed.zip");
        fs::copy(&archive, &staged_archive).unwrap();
        let imported = PathBuf::from(
            finish_import(
                staged_archive,
                imports.clone(),
                projects.clone(),
                "import-malformed".into(), &|_, _| {}
            )
            .expect("ZIP extraction completes before editor preflight"),
        );

        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let project = runtime
            .block_on(crate::commands::project::open_project(
                imported.to_string_lossy().into_owned(),
            ))
            .expect("project metadata is readable before invalid initial map rejection");
        let error = runtime
            .block_on(crate::commands::project::load_map(project.path, project.edit_map_id))
            .unwrap_err();
        assert!(error.contains("Failed to parse map"), "{error}");
        super::discard_imported_project_in(&projects, &imported).unwrap();
        assert!(!projects.join("import-malformed").exists());
        assert!(!imports.join("import-malformed-extracted").exists());
    }

    #[test]
    fn rar_signature_returns_local_conversion_guidance_before_extraction() {
        let sandbox = Sandbox::new();
        let archive = sandbox.path("mislabeled.zip");
        fs::write(&archive, b"Rar!\x1a\x07\x01\x00opaque private archive bytes").unwrap();

        let error = extract_archive(&archive, &sandbox.path("extracted"), &|_, _| {}).unwrap_err();
        assert!(error.contains("RAR archives are not supported"));
        assert!(error.contains("Extract the archive locally"));
        assert!(error.contains("Renaming .rar to .zip will not convert it"));
        assert!(!sandbox.path("extracted").exists());
    }

    #[test]
    fn finds_the_project_beside_other_files_at_every_wrapper_level() {
        for sibling in ["Repository/README.md", "Repository/Essentials/notes.txt"] {
            let sandbox = Sandbox::new();
            let imports = sandbox.path("imports");
            let projects = sandbox.path("projects");
            fs::create_dir_all(&imports).unwrap();
            fs::create_dir_all(&projects).unwrap();
            let archive = imports.join("import-test.zip");
            sample_zip(&archive, "Repository/Essentials/Shattered/", Some(sibling));
            let original = sandbox.path("original-with-sibling.zip");
            fs::copy(&archive, &original).unwrap();
            let original_bytes = fs::read(&original).unwrap();
            finish_import(archive, imports.clone(), projects.clone(), "import-test".into(), &|_, _| {}).unwrap();
            assert!(projects.join("import-test/Game.rxproj").is_file());
            assert!(!projects.join("import-test").join(Path::new(sibling).file_name().unwrap()).exists());
            assert!(!imports.join("import-test-extracted").exists());
            assert_eq!(fs::read(&original).unwrap(), original_bytes);
            assert_eq!(read_zip_file(&original, sibling), b"unrelated");
        }
    }

    #[test]
    fn accepts_deep_wrapper_and_rejects_multiple_project_roots() {
        let sandbox = Sandbox::new();
        let deep = sandbox.path("deep.zip");
        sample_zip(&deep, "One/Two/Three/Four/Five/Six/Seven/", None);
        let imported = extract_archive(&deep, &sandbox.path("deep-extracted"), &|_, _| {}).unwrap();
        assert!(imported.join("Game.rxproj").is_file());

        let multi = sandbox.path("multiple-projects.zip");
        let mut zip = ZipWriter::new(File::create(&multi).unwrap());
        for path in ["First/Game.rxproj", "Second/Game.rxproj"] {
            zip.start_file(path, SimpleFileOptions::default()).unwrap();
            zip.write_all(b"RPGXP 1.02").unwrap();
        }
        zip.finish().unwrap();
        let error = extract_archive(&multi, &sandbox.path("multiple-extracted"), &|_, _| {}).unwrap_err();
        assert!(error.contains("2 games in this ZIP (First, Second)"), "{error}");
    }

    #[test]
    fn rejects_nonportable_names_and_case_collisions_before_extraction() {
        let sandbox = Sandbox::new();
        for (index, names) in [
            vec!["Game.rxproj", "Data/Map001.rxdata", "data/Map002.rxdata"],
            vec!["Game.rxproj", "Data/CON.txt"],
            vec!["Game.rxproj", "Graphics/Bad?.png"],
            vec!["Game.rxproj", "Data/Map001.rxdata", "Data/map001.rxdata"],
            vec!["Game.rxproj", "Data/./Map001.rxdata"],
            vec!["Game.rxproj", "Data//Map001.rxdata"],
            vec!["Game.rxproj", "Data/Map001.rxdata", "DATA/"],
            vec!["Game.rxproj", "Data", "Data/Map001.rxdata"],
        ].iter().enumerate() {
            let archive = sandbox.path(&format!("invalid-{index}.zip"));
            let mut writer = ZipWriter::new(File::create(&archive).unwrap());
            for name in names {
                if name.ends_with('/') {
                    writer.add_directory(*name, SimpleFileOptions::default()).unwrap();
                } else {
                    writer.start_file(*name, SimpleFileOptions::default()).unwrap();
                    writer.write_all(b"fixture").unwrap();
                }
            }
            writer.finish().unwrap();
            let output = sandbox.path(&format!("output-{index}"));
            let result = extract_archive(&archive, &output, &|_, _| {});
            assert!(result.is_err(), "accepted nonportable archive {names:?}");
            assert!(!output.exists(), "preflight created files for {names:?}");
        }
    }

    #[test]
    fn portable_mixed_case_project_and_explicit_directories_are_accepted() {
        let sandbox = Sandbox::new();
        let archive = sandbox.path("portable.zip");
        let mut writer = ZipWriter::new(File::create(&archive).unwrap());
        writer.add_directory("Data/", SimpleFileOptions::default()).unwrap();
        for name in ["Game.rxproj", "Data/Map001.rxdata", "Data/Scripts.rxdata"] {
            writer.start_file(name, SimpleFileOptions::default()).unwrap();
            writer.write_all(b"fixture").unwrap();
        }
        writer.finish().unwrap();
        let extracted = extract_archive(&archive, &sandbox.path("portable-project"), &|_, _| {}).unwrap();
        assert_eq!(fs::read(extracted.join("Data/Map001.rxdata")).unwrap(), b"fixture");
    }

    #[test]
    fn corrupted_zip_payload_fails_closed_without_publishing_or_changing_source() {
        let sandbox = Sandbox::new();
        let source = sandbox.path("original.zip");
        let marker = b"opaque-fixture-content";
        {
            let mut writer = ZipWriter::new(File::create(&source).unwrap());
            let options = SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Stored);
            writer.start_file("Game.rxproj", options).unwrap();
            writer.write_all(b"RPGXP 1.02").unwrap();
            writer.start_file("Data/opaque.rxdata", options).unwrap();
            writer.write_all(marker).unwrap();
            writer.finish().unwrap();
        }
        let original_bytes = fs::read(&source).unwrap();
        let imports = sandbox.path("imports");
        let projects = sandbox.path("projects");
        fs::create_dir_all(&imports).unwrap();
        fs::create_dir_all(&projects).unwrap();
        let staged = imports.join("import-corrupted.zip");
        fs::copy(&source, &staged).unwrap();

        let mut corrupted_bytes = fs::read(&staged).unwrap();
        let marker_offset = corrupted_bytes
            .windows(marker.len())
            .position(|window| window == marker)
            .expect("stored archive payload is present");
        corrupted_bytes[marker_offset] ^= 0xff;
        fs::write(&staged, corrupted_bytes).unwrap();

        let error = finish_import(
            staged.clone(),
            imports.clone(),
            projects.clone(),
            "import-corrupted".into(), &|_, _| {}
        )
        .unwrap_err();
        assert!(error.to_lowercase().contains("checksum"), "{error}");
        assert!(!projects.join("import-corrupted").exists());
        assert!(!imports.join("import-corrupted-extracted").exists());
        assert!(!staged.exists(), "failed staged import should be cleaned up");
        assert_eq!(fs::read(&source).unwrap(), original_bytes);
        assert_eq!(read_zip_file(&source, "Data/opaque.rxdata"), marker);
    }

    #[test]
    fn failed_import_cleanup_removes_only_the_requested_direct_private_project() {
        use super::discard_imported_project_in;
        let sandbox = Sandbox::new();
        let root = sandbox.path("projects");
        let good = root.join("import-failed");
        let keep = root.join("import-keep");
        let nested = keep.join("import-nested");
        let other = root.join("manually-created");
        let outside = sandbox.path("outside");
        for dir in [&good, &keep, &nested, &other, &outside] {
            fs::create_dir_all(dir).unwrap();
            fs::write(dir.join("Game.rxproj"), b"RPGXP 1.02").unwrap();
        }
        fs::write(keep.join("Data.txt"), b"must survive").unwrap();
        assert!(discard_imported_project_in(&root, &outside).is_err());
        assert!(discard_imported_project_in(&root, &nested).is_err());
        assert!(discard_imported_project_in(&root, &other).is_err());
        assert!(discard_imported_project_in(&root, &root).is_err());
        assert!(discard_imported_project_in(&root, &good).is_ok());
        assert!(!good.exists());
        assert_eq!(fs::read(keep.join("Data.txt")).unwrap(), b"must survive");
        assert!(outside.join("Game.rxproj").exists());
    }

    #[cfg(unix)]
    #[test]
    fn failed_import_cleanup_does_not_follow_external_project_symlink() {
        use super::discard_imported_project_in;
        use std::os::unix::fs::symlink;
        let sandbox = Sandbox::new();
        let root = sandbox.path("projects");
        let outside = sandbox.path("external");
        fs::create_dir_all(&root).unwrap();
        fs::create_dir_all(&outside).unwrap();
        fs::write(outside.join("Game.rxproj"), b"original").unwrap();
        symlink(&outside, root.join("import-link")).unwrap();
        assert!(discard_imported_project_in(&root, &root.join("import-link")).is_err());
        assert_eq!(fs::read(outside.join("Game.rxproj")).unwrap(), b"original");
    }

    #[cfg(unix)]
    #[test]
    fn failed_import_cleanup_rejects_symlink_to_sibling_active_project() {
        use super::discard_imported_project_in;
        use std::os::unix::fs::symlink;
        let sandbox = Sandbox::new();
        let root = sandbox.path("projects");
        let active = root.join("import-active");
        fs::create_dir_all(&active).unwrap();
        fs::write(active.join("Game.rxproj"), b"original").unwrap();
        fs::write(active.join("Data.txt"), b"must survive").unwrap();
        let alias = root.join("import-failed");
        symlink(&active, &alias).unwrap();
        assert!(discard_imported_project_in(&root, &alias).is_err());
        assert_eq!(fs::read(active.join("Data.txt")).unwrap(), b"must survive");
        assert!(alias.symlink_metadata().unwrap().file_type().is_symlink());
    }

    #[test]
    fn private_image_lookup_is_scoped_to_imported_projects() {
        use super::private_project_image_path;
        let sandbox = Sandbox::new();
        let projects = sandbox.path("projects");
        let inside = projects.join("import-test");
        let outside = sandbox.path("external");
        fs::create_dir_all(inside.join("Graphics/Tilesets")).unwrap();
        fs::create_dir_all(outside.join("Graphics/Tilesets")).unwrap();
        fs::write(inside.join("Game.rxproj"), b"project").unwrap();
        fs::write(outside.join("Game.rxproj"), b"outside").unwrap();
        fs::write(inside.join("Graphics/Tilesets/Forest.png"), b"PNG").unwrap();
        fs::write(outside.join("Graphics/Tilesets/Forest.png"), b"PNG").unwrap();

        let (path, mime) = private_project_image_path(&projects, &inside, "tileset", "Forest").unwrap();
        assert_eq!(mime, "image/png");
        assert_eq!(path, inside.join("Graphics/Tilesets/Forest.png"));
        assert!(private_project_image_path(&projects, &outside, "tileset", "Forest").is_err());
        assert!(private_project_image_path(&projects, &inside, "tileset", "../Forest").is_err());
        assert!(private_project_image_path(&projects, &inside, "bgm", "Forest").is_err());
    }

    #[test]
    fn private_image_lookup_accepts_unique_windows_style_case_mismatch() {
        use super::private_project_image_path;
        let sandbox = Sandbox::new();
        let projects = sandbox.path("projects");
        let inside = projects.join("import-test");
        let graphics = inside.join("Graphics/Characters");
        fs::create_dir_all(&graphics).unwrap();
        fs::write(inside.join("Game.rxproj"), b"project").unwrap();
        let original = graphics.join("Trainer_YOUNGSTER_1.PNG");
        fs::write(&original, b"unchanged original graphic bytes").unwrap();

        let (resolved, mime) = private_project_image_path(
            &projects, &inside, "character", "trainer_youngster_1"
        ).unwrap();
        assert_eq!(mime, "image/png");
        assert_eq!(fs::read(&resolved).unwrap(), b"unchanged original graphic bytes");
        assert!(original.exists(), "case fallback must never rename source files");
        assert!(private_project_image_path(
            &projects, &inside, "character", "not_present"
        ).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn private_image_lookup_rejects_ambiguous_casefold_but_prefers_exact_name() {
        use super::private_project_image_path;
        let sandbox = Sandbox::new();
        let projects = sandbox.path("projects");
        let inside = projects.join("import-test");
        let graphics = inside.join("Graphics/Characters");
        fs::create_dir_all(&graphics).unwrap();
        fs::write(inside.join("Game.rxproj"), b"project").unwrap();
        fs::write(graphics.join("Hero.png"), b"upper").unwrap();
        fs::write(graphics.join("hero.PNG"), b"lower").unwrap();

        let (exact, _) = private_project_image_path(
            &projects, &inside, "character", "Hero"
        ).unwrap();
        assert_eq!(fs::read(exact).unwrap(), b"upper");
        let error = private_project_image_path(
            &projects, &inside, "character", "hErO"
        ).unwrap_err();
        assert!(error.contains("Ambiguous case-insensitive"), "{error}");
    }

    #[cfg(unix)]
    #[test]
    fn private_image_casefold_does_not_follow_external_symlink() {
        use super::private_project_image_path;
        use std::os::unix::fs::symlink;
        let sandbox = Sandbox::new();
        let projects = sandbox.path("projects");
        let inside = projects.join("import-test");
        let graphics = inside.join("Graphics/Characters");
        fs::create_dir_all(&graphics).unwrap();
        fs::write(inside.join("Game.rxproj"), b"project").unwrap();
        let outside = sandbox.path("private.PNG");
        fs::write(&outside, b"secret outside game").unwrap();
        symlink(&outside, graphics.join("SECRET.PNG")).unwrap();
        let error = private_project_image_path(
            &projects, &inside, "character", "secret"
        ).unwrap_err();
        assert!(error.contains("outside the private project"), "{error}");
        assert_eq!(fs::read(outside).unwrap(), b"secret outside game");
    }

    #[cfg(unix)]
    #[test]
    fn private_image_lookup_rejects_symlinks_outside_project() {
        use super::private_project_image_path;
        use std::os::unix::fs::symlink;
        let sandbox = Sandbox::new();
        let projects = sandbox.path("projects");
        let inside = projects.join("import-test");
        fs::create_dir_all(inside.join("Graphics/Tilesets")).unwrap();
        fs::write(inside.join("Game.rxproj"), b"project").unwrap();
        let external = sandbox.path("secret.png");
        fs::write(&external, b"not a game asset").unwrap();
        symlink(&external, inside.join("Graphics/Tilesets/Escape.png")).unwrap();
        assert!(private_project_image_path(&projects, &inside, "tileset", "Escape").is_err());
    }

    #[test]
    fn refuses_traversal_and_duplicate_files() {
        let sandbox = Sandbox::new();
        let traversal = sandbox.path("traversal.zip");
        {
            let mut zip = ZipWriter::new(File::create(&traversal).unwrap());
            zip.start_file("../escape.txt", SimpleFileOptions::default()).unwrap();
            zip.write_all(b"should never escape").unwrap();
            zip.finish().unwrap();
        }
        assert!(extract_archive(&traversal, &sandbox.path("out-traversal"), &|_, _| {}).is_err());
        assert!(!sandbox.path("escape.txt").exists());

        // zip 2.x deliberately refuses to *write* duplicate names. Construct
        // a real duplicate-entry fixture by writing two distinct, equal-length
        // names and changing only the second filename in both ZIP headers.
        // Filenames are not covered by the entry CRC.
        let duplicate = sandbox.path("duplicate.zip");
        {
            let mut zip = ZipWriter::new(File::create(&duplicate).unwrap());
            for name in ["Game.rxproj", "Fake.rxproj"] {
                zip.start_file(name, SimpleFileOptions::default()).unwrap();
                zip.write_all(b"duplicate").unwrap();
            }
            zip.finish().unwrap();
        }
        let mut bytes = fs::read(&duplicate).unwrap();
        let old_name = b"Fake.rxproj";
        let new_name = b"Game.rxproj";
        let offsets: Vec<_> = bytes.windows(old_name.len())
            .enumerate()
            .filter_map(|(offset, window)| (window == old_name).then_some(offset))
            .collect();
        assert_eq!(offsets.len(), 2, "expected local and central ZIP filenames");
        for offset in offsets {
            bytes[offset..offset + old_name.len()].copy_from_slice(new_name);
        }
        fs::write(&duplicate, bytes).unwrap();
        // The ZIP library's name index hides duplicate entries, so check the
        // raw central-directory count instead of trusting file_names()/len().
        assert_eq!(super::declared_zip_entry_count(&duplicate).unwrap(), 2);
        let error = extract_archive(&duplicate, &sandbox.path("out-duplicate"), &|_, _| {}).unwrap_err();
        assert!(error.contains("duplicate or hidden"), "{error}");

        // Also reject a valid ZIP whose file entry is later used as a
        // directory; otherwise extraction could silently drop project data.
        let collision = sandbox.path("file-directory-collision.zip");
        {
            let mut zip = ZipWriter::new(File::create(&collision).unwrap());
            zip.start_file("Data", SimpleFileOptions::default()).unwrap();
            zip.write_all(b"not a directory").unwrap();
            zip.start_file("Data/Map001.rxdata", SimpleFileOptions::default()).unwrap();
            zip.write_all(b"map").unwrap();
            zip.finish().unwrap();
        }
        assert!(extract_archive(&collision, &sandbox.path("out-collision"), &|_, _| {}).is_err());
    }
    #[test]
    fn project_zip_import_open_map_edit_save_export_roundtrip() {
        use crate::marshal::types::RubyObject;
        use crate::marshal::{self, RubyString, RubyValue};
        use crate::models::{MapInfo, RpgMap};
        use flate2::write::ZlibEncoder;
        use flate2::Compression;

        let sandbox = Sandbox::new();
        let project = sandbox.path("xp-fixture");
        fs::create_dir_all(project.join("Data")).unwrap();
        fs::create_dir_all(project.join("PBS")).unwrap();
        fs::create_dir_all(project.join("Graphics/Characters")).unwrap();
        fs::write(project.join("Game.rxproj"), b"RPGXP 1.02").unwrap();
        fs::write(
            project.join("Game.ini"),
            b"[Game]\r\nTitle=Synthetic RMXP Fixture\r\n",
        )
        .unwrap();

        let mut map = RpgMap::new_blank(2, 2, 1);
        for z in 0..3 {
            for y in 0..2 {
                for x in 0..2 {
                    map.data
                        .set(x, y, z, [384, 48, 1024][z as usize] + (y * 2 + x) as i16);
                }
            }
        }
        let mut map_raw = map.to_ruby_value();
        let RubyValue::Object(ref mut obj) = map_raw else {
            panic!("map")
        };
        obj.instance_vars.push((
            "@essentials_custom".into(),
            RubyValue::Symbol("opaque".into()),
        ));
        marshal::dump_file(&project.join("Data/Map001.rxdata"), &map_raw).unwrap();

        let map_infos = RubyValue::Hash(vec![(
            RubyValue::Integer(1),
            MapInfo {
                name: "Synthetic Map".into(),
                parent_id: 0,
                order: 1,
                expanded: true,
                scroll_x: 0,
                scroll_y: 0,
            }
            .to_ruby_value(),
        )]);
        marshal::dump_file(&project.join("Data/MapInfos.rxdata"), &map_infos).unwrap();
        let mut system = RubyObject::new("RPG::System".into());
        system
            .instance_vars
            .push(("@edit_map_id".into(), RubyValue::Integer(1)));
        marshal::dump_file(
            &project.join("Data/System.rxdata"),
            &RubyValue::Object(system),
        )
        .unwrap();
        let mut tileset = RubyObject::new("RPG::Tileset".into());
        tileset.instance_vars.push((
            "@name".into(),
            RubyValue::String(RubyString::new(b"Synthetic Tileset".to_vec())),
        ));
        add_tileset_tables(&mut tileset);
        marshal::dump_file(
            &project.join("Data/Tilesets.rxdata"),
            &RubyValue::Array(vec![RubyValue::Nil, RubyValue::Object(tileset)]),
        )
        .unwrap();

        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(b"def pbFixture; :ok; end\n").unwrap();
        let compressed = encoder.finish().unwrap();
        let scripts = RubyValue::Array(vec![
            RubyValue::Nil,
            RubyValue::Array(vec![
                RubyValue::Integer(1),
                RubyValue::String(RubyString::new(b"Fixture".to_vec())),
                RubyValue::String(RubyString::new(compressed)),
                RubyValue::Integer(991),
            ]),
        ]);
        marshal::dump_file(&project.join("Data/Scripts.rxdata"), &scripts).unwrap();
        fs::write(
            project.join("PBS/pokemon.txt"),
            b"# preserve this comment\r\n[TEST]\r\nName = Example\r\nCustomField = untouched\r\n",
        )
        .unwrap();
        fs::write(
            project.join("Graphics/Characters/NPC.png"),
            [137, 80, 78, 71, 0, 1, 2],
        )
        .unwrap();

        let filenames = [
            "Game.rxproj",
            "Game.ini",
            "Data/Map001.rxdata",
            "Data/MapInfos.rxdata",
            "Data/System.rxdata",
            "Data/Tilesets.rxdata",
            "Data/Scripts.rxdata",
            "PBS/pokemon.txt",
            "Graphics/Characters/NPC.png",
        ];
        let originals: Vec<_> = filenames
            .iter()
            .map(|name| fs::read(project.join(name)).unwrap())
            .collect();

        let archive = sandbox.path("original.zip");
        let mut writer = ZipWriter::new(File::create(&archive).unwrap());
        let options = SimpleFileOptions::default();
        for name in filenames {
            writer
                .start_file(format!("SyntheticXP/{name}"), options)
                .unwrap();
            writer
                .write_all(&fs::read(project.join(name)).unwrap())
                .unwrap();
        }
        writer
            .add_directory("SyntheticXP/Graphics/Empty/", options)
            .unwrap();
        writer.finish().unwrap();
        let original_zip_bytes = fs::read(&archive).unwrap();

        let imports = sandbox.path("imports");
        let projects = sandbox.path("projects");
        fs::create_dir_all(&imports).unwrap();
        fs::create_dir_all(&projects).unwrap();
        let staged = imports.join("import-fixture.zip");
        fs::copy(&archive, &staged).unwrap();
        let imported = PathBuf::from(
            finish_import(staged, imports, projects.clone(), "import-fixture".into(), &|_, _| {})
                .expect("import nested synthetic XP project"),
        );
        assert_eq!(imported.parent(), Some(projects.as_path()));
        assert!(imported.join("Game.rxproj").is_file());
        assert!(imported.join("Graphics/Empty").is_dir());

        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let opened = runtime
            .block_on(crate::commands::project::open_project(
                imported.to_string_lossy().into_owned(),
            ))
            .expect("open imported synthetic RMXP project");
        assert_eq!(opened.name, "Synthetic RMXP Fixture");
        assert_eq!(opened.map_infos.get(&1).unwrap().name, "Synthetic Map");
        assert_eq!(opened.tileset_count, 1);
        assert_eq!(opened.edit_map_id, 1);

        let mut loaded_map = runtime
            .block_on(crate::commands::project::load_map(
                imported.to_string_lossy().into_owned(),
                1,
            ))
            .expect("load genuine-format Map001.rxdata");
        assert_eq!(loaded_map.tiles[0], 384);
        loaded_map.tiles[0] = 385;
        runtime
            .block_on(crate::commands::project::save_map(
                imported.to_string_lossy().into_owned(),
                1,
                loaded_map.tiles,
                loaded_map.width,
                loaded_map.height,
            ))
            .expect("save one controlled map-tile edit");
        let saved_map = runtime
            .block_on(crate::commands::project::load_map(
                imported.to_string_lossy().into_owned(),
                1,
            ))
            .expect("reopen saved map");
        assert_eq!(saved_map.tiles[0], 385);
        assert_eq!(
            &saved_map.tiles[1..],
            &[385, 386, 387, 48, 49, 50, 51, 1024, 1025, 1026, 1027,]
        );

        let reloaded = marshal::load_file(&imported.join("Data/Map001.rxdata")).unwrap();
        assert_eq!(
            reloaded.as_object().unwrap().get("essentials_custom"),
            Some(&RubyValue::Symbol("opaque".into()))
        );
        let reloaded_map = RpgMap::from_ruby_value(&reloaded).unwrap();
        for z in 0..3 {
            for y in 0..2 {
                for x in 0..2 {
                    let expected = if (x, y, z) == (0, 0, 0) {
                        385
                    } else {
                        [384, 48, 1024][z as usize] + (y * 2 + x) as i16
                    };
                    assert_eq!(reloaded_map.data.get(x, y, z), expected);
                }
            }
        }
        assert_eq!(reloaded_map.data.get(0, 0, 0), 385);
        assert_eq!(
            marshal::load_file(&imported.join("Data/Scripts.rxdata")).unwrap(),
            scripts
        );

        let exported = sandbox.path("exported.zip");
        export_zip(&imported, &exported).unwrap();
        for (i, name) in filenames.iter().enumerate() {
            let actual = read_zip_file(&exported, name);
            let expected = if *name == "Data/Map001.rxdata" {
                fs::read(imported.join(name)).unwrap()
            } else {
                originals[i].clone()
            };
            assert_eq!(actual, expected, "archive changed {name}");
        }
        let exported_zip = ZipArchive::new(File::open(&exported).unwrap()).unwrap();
        assert!(exported_zip
            .file_names()
            .any(|name| name == "Graphics/Empty/"));
        assert_eq!(fs::read(&archive).unwrap(), original_zip_bytes);

        // The wrapped fixture above is the sole canonical artifact producer.
        // Multiple parallel Rust tests writing original.zip/exported.zip caused
        // nondeterministic evidence and could pair unrelated ZIPs.
    }


    /// A ZIP made straight from what a finished game's folder has in it.
    fn game_zip(path: &Path, names: impl Iterator<Item = String>) {
        let mut zip = zip::ZipWriter::new(std::io::BufWriter::new(File::create(path).unwrap()));
        let options = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
        for name in names {
            zip.start_file(name, options).unwrap();
            zip.write_all(b"x").unwrap();
        }
        zip.finish().unwrap();
    }

    #[test]
    fn takes_a_finished_game_with_more_files_than_an_old_zip_can_count() {
        let root = std::env::temp_dir().join(format!("essentials-big-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let archive = root.join("big.zip");
        let needed = ["MapInfos", "System", "Tilesets"].map(|name| format!("My Game/Data/{name}.rxdata"));
        game_zip(&archive, needed.into_iter().chain((0..70_000).map(|n| format!("My Game/Graphics/Pokemon/{n}.png"))));
        assert_eq!(super::declared_zip_entry_count(&archive).unwrap(), 70_003);
        let heard = std::cell::RefCell::new(Vec::new());
        let project = extract_archive(&archive, &root.join("out"), &|done, total| heard.borrow_mut().push((done, total))).unwrap();
        assert!((100..=102).contains(&heard.borrow().len()));
        assert_eq!(fs::read_dir(project.join("Graphics/Pokemon")).unwrap().count(), 70_000);
        // It had no Game.rxproj.
        assert_eq!(fs::read_to_string(project.join("Game.rxproj")).unwrap(), "RPGXP 1.03");
        // What comes in can go out again, and back in.
        let exported = root.join("again.zip");
        export_zip(&project, &exported).unwrap();
        extract_archive(&exported, &root.join("again"), &|_, _| {}).unwrap();
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn says_when_a_game_is_locked() {
        let root = std::env::temp_dir().join(format!("essentials-locked-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        game_zip(&root.join("a.zip"), ["Game/Game.exe", "Game/Game.rgssad", "Game/Audio/a.ogg"].map(String::from).into_iter());
        let error = extract_archive(&root.join("a.zip"), &root.join("out"), &|_, _| {}).unwrap_err();
        assert!(error.contains("encrypted"), "{error}");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn finds_a_game_in_a_folder_with_a_shortcut_and_a_stray_data_folder() {
        let root = std::env::temp_dir().join(format!("essentials-deep-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        game_zip(&root.join("a.zip"), ["Outback/Outback/Game - Shortcut.lnk", "Outback/Outback/Files/Data/Animations.rxdata",
            "Outback/Outback/Files/Pokemon Outback/Game.rxproj", "Outback/Outback/Files/Pokemon Outback/Data/Map001.rxdata",
            "Outback/Outback/Files/Pokemon Outback/Backup/Game.rxproj"].map(String::from).into_iter());
        let project = extract_archive(&root.join("a.zip"), &root.join("out"), &|_, _| {}).unwrap();
        assert!(project.ends_with("Files/Pokemon Outback"));
        game_zip(&root.join("none.zip"), ["Notes/readme.txt"].map(String::from).into_iter());
        let error = extract_archive(&root.join("none.zip"), &root.join("none"), &|_, _| {}).unwrap_err();
        assert!(error.contains("no Essentials game"), "{error}");
        fs::remove_dir_all(root).unwrap();
    }
}
