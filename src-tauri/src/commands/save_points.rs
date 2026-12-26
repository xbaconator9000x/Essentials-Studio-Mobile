//! Save points: copies of a project's data to go back to.
//! They hold `Data`, `PBS` and `Plugins`, which is everything the map, event, data,
//! script and plugin screens write, apart from pictures and sounds. They live in the app's own storage and never inside the project.

use crate::commands::project_archive::clean_zip_path;
use crate::platform::canonicalize;
use std::collections::BTreeMap;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use zip::ZipArchive;

const FOLDERS: [&str; 3] = ["Data", "PBS", "Plugins"];
/// Save points made before plugins were included say nothing about them.
const ALWAYS_HELD: [&str; 2] = ["Data", "PBS"];
/// Automatic ones make way for newer ones. Named ones stay until deleted.
const AUTOMATIC_KEPT: usize = 10;
const MAX_BYTES: u64 = 512 * 1024 * 1024;
const MAX_NAME: usize = 120;

#[derive(serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SavePoint {
    pub id: String,
    pub name: String,
    pub automatic: bool,
    /// Milliseconds since 1970.
    pub made: u64,
    pub bytes: u64,
}

/// Files that going back would change, as paths inside the project.
#[derive(serde::Serialize, Debug, Default, PartialEq)]
pub struct SavePointChanges {
    /// In both, but different.
    pub changed: Vec<String>,
    /// Only in the project now, so going back removes them.
    pub added: Vec<String>,
    /// Only in the save point, so going back returns them.
    pub removed: Vec<String>,
}

pub(crate) fn checked_project(path: &str) -> Result<PathBuf, String> {
    let project = canonicalize(path).map_err(|e| format!("Could not find the project: {e}"))?;
    if !project.join("Data").is_dir() {
        return Err("This folder has no project data".into());
    }
    Ok(project)
}

/// A folder of its own for each project, told apart by where the project is.
pub(crate) fn folder_name(project: &Path) -> String {
    let hash = project.to_string_lossy().bytes()
        .fold(0xcbf2_9ce4_8422_2325u64, |hash, byte| (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3));
    format!("{hash:016x}")
}

pub(crate) fn points_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("save-points"))
}

fn point_path(root: &Path, project: &Path, id: &str) -> Result<PathBuf, String> {
    let known = id.split_once('-').is_some_and(|(made, kind)|
        !made.is_empty() && made.len() < 20 && made.bytes().all(|b| b.is_ascii_digit()) && (kind == "auto" || kind == "named"));
    if !known {
        return Err("Unknown save point".into());
    }
    Ok(root.join(folder_name(project)).join(format!("{id}.zip")))
}

/// Everything under `Data` and `PBS`, by its path inside the project.
fn project_files(project: &Path, folders: &[&str]) -> Result<BTreeMap<String, PathBuf>, String> {
    let mut files = BTreeMap::new();
    for folder in folders {
        let mut pending = vec![project.join(folder)];
        while let Some(dir) = pending.pop() {
            if !dir.is_dir() {
                continue;
            }
            for entry in fs::read_dir(&dir).map_err(|e| e.to_string())? {
                let path = entry.map_err(|e| e.to_string())?.path();
                let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
                if meta.file_type().is_symlink() {
                    return Err("Save points cannot hold a project with links in its data".into());
                }
                if meta.is_dir() {
                    pending.push(path);
                } else if meta.is_file() {
                    let name = path.strip_prefix(project).map_err(|e| e.to_string())?
                        .to_str().ok_or("A data file has a name this device cannot read")?.replace('\\', "/");
                    files.insert(name, path);
                }
            }
        }
    }
    Ok(files)
}

fn now_millis() -> Result<u64, String> {
    Ok(SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis() as u64)
}

fn list_in(root: &Path, project: &Path) -> Result<Vec<SavePoint>, String> {
    let folder = root.join(folder_name(project));
    let mut points = Vec::new();
    for entry in fs::read_dir(&folder).into_iter().flatten().flatten() {
        let path = entry.path();
        let Some(id) = path.file_name().and_then(|n| n.to_str()).and_then(|n| n.strip_suffix(".zip")) else { continue };
        if point_path(root, project, id).is_err() {
            continue;
        }
        // One that cannot be read is left out rather than hiding the rest.
        let Ok(archive) = File::open(&path).map_err(|e| e.to_string()).and_then(|f| ZipArchive::new(f).map_err(|e| e.to_string())) else { continue };
        let (made, kind) = id.split_once('-').unwrap_or((id, ""));
        points.push(SavePoint {
            name: String::from_utf8_lossy(archive.comment()).into_owned(),
            automatic: kind == "auto",
            made: made.parse().unwrap_or(0),
            bytes: entry.metadata().map_or(0, |meta| meta.len()),
            id: id.to_string(),
        });
    }
    points.sort_by(|a, b| b.made.cmp(&a.made));
    Ok(points)
}

pub(crate) fn create_in(root: &Path, project: &Path, name: &str, automatic: bool) -> Result<SavePoint, String> {
    let name: String = name.trim().chars().filter(|c| !c.is_control()).take(MAX_NAME).collect();
    let files = project_files(project, &FOLDERS)?;
    let folder = root.join(folder_name(project));
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    // Two in the same millisecond still get names of their own.
    let mut made = now_millis()?;
    let kind = if automatic { "auto" } else { "named" };
    while ["auto", "named"].iter().any(|kind| folder.join(format!("{made}-{kind}.zip")).exists()) {
        made += 1;
    }
    let id = format!("{made}-{kind}");
    let unfinished = folder.join(format!("{id}.part"));
    let result = (|| {
        let file = OpenOptions::new().write(true).create(true).truncate(true).open(&unfinished).map_err(|e| e.to_string())?;
        // Few, large reads and writes: the web version's disk is slow to turn to for each.
        let mut zip = zip::ZipWriter::new(io::BufWriter::with_capacity(1 << 20, file));
        zip.set_comment(name.as_str());
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated).compression_level(Some(1));
        // Which folders it speaks for, so an empty one is not mistaken for an unknown one.
        for folder in FOLDERS {
            zip.add_directory(format!("{folder}/"), options).map_err(|e| e.to_string())?;
        }
        let mut total = 0u64;
        for (entry, path) in &files {
            zip.start_file(entry.as_str(), options).map_err(|e| e.to_string())?;
            let bytes = fs::read(path).map_err(|e| format!("{entry}: {e}"))?;
            total += bytes.len() as u64;
            io::Write::write_all(&mut zip, &bytes).map_err(|e| e.to_string())?;
            if total > MAX_BYTES {
                return Err("The project's data is too large for a save point".to_string());
            }
        }
        zip.finish().map_err(|e| e.to_string())?.into_inner().map_err(|e| e.to_string())?.sync_all().map_err(|e| e.to_string())?;
        let path = folder.join(format!("{id}.zip"));
        fs::rename(&unfinished, &path).map_err(|e| e.to_string())?;
        fs::metadata(&path).map(|meta| meta.len()).map_err(|e| e.to_string())
    })();
    let bytes = result.map_err(|error| {
        let _ = fs::remove_file(&unfinished);
        format!("Could not make a save point: {error}")
    })?;
    if automatic {
        for old in list_in(root, project)?.iter().filter(|point| point.automatic).skip(AUTOMATIC_KEPT) {
            let _ = fs::remove_file(point_path(root, project, &old.id)?);
        }
    }
    Ok(SavePoint { id, name, automatic, made, bytes })
}

struct Contents {
    folders: Vec<&'static str>,
    files: BTreeMap<String, Vec<u8>>,
}

/// The contents of a save point, all read and checked before anything is written.
fn read_point(path: &Path) -> Result<Contents, String> {
    let unreadable = |e: String| format!("This save point cannot be read: {e}");
    let mut archive = ZipArchive::new(File::open(path).map_err(|e| unreadable(e.to_string()))?)
        .map_err(|e| unreadable(e.to_string()))?;
    let mut files = BTreeMap::new();
    let mut folders = ALWAYS_HELD.to_vec();
    let mut total = 0u64;
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|e| unreadable(e.to_string()))?;
        let name = entry.name().to_string();
        clean_zip_path(&name)?;
        if let Some(folder) = FOLDERS.iter().find(|folder| name == format!("{folder}/")) {
            if !folders.contains(folder) {
                folders.push(folder);
            }
            continue;
        }
        if entry.is_dir() || !FOLDERS.iter().any(|folder| name.starts_with(&format!("{folder}/"))) {
            return Err(unreadable(format!("it holds something unexpected ({name})")));
        }
        let mut bytes = Vec::new();
        entry.by_ref().take(MAX_BYTES - total + 1).read_to_end(&mut bytes).map_err(|e| unreadable(e.to_string()))?;
        total += bytes.len() as u64;
        if total > MAX_BYTES {
            return Err(unreadable("it is too large".into()));
        }
        files.insert(name, bytes);
    }
    if !files.keys().any(|name| name.starts_with("Data/")) {
        return Err(unreadable("it has no project data".into()));
    }
    Ok(Contents { folders, files })
}

fn compare(project: &Path, contents: &Contents) -> Result<SavePointChanges, String> {
    let now = project_files(project, &contents.folders)?;
    let point = &contents.files;
    let mut changes = SavePointChanges::default();
    for (name, path) in &now {
        match point.get(name) {
            None => changes.added.push(name.clone()),
            Some(bytes) => {
                let same_size = fs::metadata(path).map_err(|e| e.to_string())?.len() == bytes.len() as u64;
                if !same_size || &fs::read(path).map_err(|e| e.to_string())? != bytes {
                    changes.changed.push(name.clone());
                }
            }
        }
    }
    changes.removed = point.keys().filter(|name| !now.contains_key(*name)).cloned().collect();
    Ok(changes)
}

fn restore_in(root: &Path, project: &Path, id: &str) -> Result<SavePointChanges, String> {
    let point = read_point(&point_path(root, project, id)?)?;
    let changes = compare(project, &point)?;
    if changes == SavePointChanges::default() {
        return Ok(changes);
    }
    // The way back from going back. Nothing is touched unless this worked.
    create_in(root, project, "Before going back", true)?;
    let apply = || -> Result<(), String> {
        for name in changes.changed.iter().chain(&changes.removed) {
            let target = project.join(name);
            let folder = target.parent().ok_or("Unexpected file in the save point")?;
            fs::create_dir_all(folder).map_err(|e| format!("{name}: {e}"))?;
            // Written beside the real file, so a failure leaves the old one whole.
            let beside = folder.join(".going-back.tmp");
            let written = File::create(&beside)
                .and_then(|mut file| file.write_all(&point.files[name]).and_then(|()| file.sync_all()))
                .and_then(|()| fs::rename(&beside, &target));
            if let Err(e) = written {
                let _ = fs::remove_file(&beside);
                return Err(format!("{name}: {e}"));
            }
        }
        for name in &changes.added {
            let path = project.join(name);
            fs::remove_file(&path).map_err(|e| format!("{name}: {e}"))?;
            // A plugin that goes should not leave its empty folders behind.
            if name.starts_with("Plugins/") {
                for folder in path.ancestors().skip(1).take_while(|folder| *folder != project) {
                    if fs::remove_dir(folder).is_err() {
                        break;
                    }
                }
            }
        }
        Ok(())
    };
    apply().map_err(|e| format!("Going back stopped part way ({e}). The save point called “Before going back” has the project as it was."))?;
    Ok(changes)
}

/// Newest change to the project's data, in milliseconds since 1970.
fn last_change(project: &Path) -> Result<u64, String> {
    Ok(project_files(project, &FOLDERS)?.values().filter_map(|path| fs::metadata(path).ok()?.modified().ok())
        .filter_map(|time| time.duration_since(UNIX_EPOCH).ok()).map(|age| age.as_millis() as u64).max().unwrap_or(0))
}

/// Forget a project's save points, when its copy in the app is deleted.
pub(crate) fn forget_project(app: &AppHandle, project: &Path) {
    if let Ok(root) = points_root(app) {
        let _ = fs::remove_dir_all(root.join(folder_name(project)));
    }
}

async fn off_thread<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn list_save_points(app: AppHandle, project_path: String) -> Result<Vec<SavePoint>, String> {
    let root = points_root(&app)?;
    off_thread(move || list_in(&root, &checked_project(&project_path)?)).await
}

#[tauri::command]
pub async fn create_save_point(app: AppHandle, project_path: String, name: String) -> Result<SavePoint, String> {
    let root = points_root(&app)?;
    off_thread(move || create_in(&root, &checked_project(&project_path)?, &name, false)).await
}

/// Make an automatic save point, unless the newest one already has everything.
#[tauri::command]
pub async fn keep_save_point(app: AppHandle, project_path: String) -> Result<Option<SavePoint>, String> {
    let root = points_root(&app)?;
    off_thread(move || {
        let project = checked_project(&project_path)?;
        if list_in(&root, &project)?.first().is_some_and(|newest| newest.made > last_change(&project).unwrap_or(u64::MAX)) {
            return Ok(None);
        }
        create_in(&root, &project, "", true).map(Some)
    }).await
}

#[tauri::command]
pub async fn compare_save_point(app: AppHandle, project_path: String, id: String) -> Result<SavePointChanges, String> {
    let root = points_root(&app)?;
    off_thread(move || {
        let project = checked_project(&project_path)?;
        compare(&project, &read_point(&point_path(&root, &project, &id)?)?)
    }).await
}

#[tauri::command]
pub async fn restore_save_point(app: AppHandle, project_path: String, id: String) -> Result<SavePointChanges, String> {
    let root = points_root(&app)?;
    off_thread(move || restore_in(&root, &checked_project(&project_path)?, &id)).await
}

#[tauri::command]
pub async fn delete_save_point(app: AppHandle, project_path: String, id: String) -> Result<(), String> {
    let root = points_root(&app)?;
    off_thread(move || {
        let project = checked_project(&project_path)?;
        fs::remove_file(point_path(&root, &project, &id)?).map_err(|e| format!("Could not delete the save point: {e}"))
    }).await
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Place(PathBuf);
    impl Drop for Place {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn place(name: &str) -> (Place, PathBuf, PathBuf) {
        let base = std::env::temp_dir().join(format!("save-points-{name}-{}-{}", std::process::id(), now_millis().unwrap()));
        let project = base.join("project");
        fs::create_dir_all(project.join("Data/Scripts")).unwrap();
        fs::create_dir_all(project.join("PBS")).unwrap();
        fs::write(project.join("Data/Map001.rxdata"), b"town").unwrap();
        fs::write(project.join("Data/Scripts/a.rb"), b"puts 1").unwrap();
        fs::write(project.join("PBS/items.txt"), b"[POTION]").unwrap();
        fs::write(project.join("Game.ini"), b"title").unwrap();
        (Place(base.clone()), base.join("points"), project)
    }

    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|name| name.to_string()).collect()
    }

    #[test]
    fn goes_back_to_exactly_what_was_saved_and_forward_again() {
        let (_keep, root, project) = place("round");
        let point = create_in(&root, &project, " Before the gym\n ", false).unwrap();
        assert_eq!(point.name, "Before the gym");
        fs::write(project.join("Data/Map001.rxdata"), b"ruined").unwrap();
        fs::write(project.join("Data/Map002.rxdata"), b"new").unwrap();
        fs::remove_file(project.join("PBS/items.txt")).unwrap();
        fs::write(project.join("Game.ini"), b"kept").unwrap();

        let expected = SavePointChanges {
            changed: names(&["Data/Map001.rxdata"]), added: names(&["Data/Map002.rxdata"]), removed: names(&["PBS/items.txt"]),
        };
        assert_eq!(restore_in(&root, &project, &point.id).unwrap(), expected);
        assert_eq!(fs::read(project.join("Data/Map001.rxdata")).unwrap(), b"town");
        assert_eq!(fs::read(project.join("PBS/items.txt")).unwrap(), b"[POTION]");
        assert!(!project.join("Data/Map002.rxdata").exists());
        assert_eq!(fs::read(project.join("Game.ini")).unwrap(), b"kept");
        assert_eq!(project_files(&project, &FOLDERS).unwrap().len(), 3, "nothing extra may be left in the project");

        let points = list_in(&root, &project).unwrap();
        assert_eq!(points[0].name, "Before going back");
        restore_in(&root, &project, &points[0].id).unwrap();
        assert_eq!(fs::read(project.join("Data/Map002.rxdata")).unwrap(), b"new");
        assert!(!project.join("PBS/items.txt").exists());
    }

    #[test]
    fn older_points_leave_plugins_alone_and_newer_ones_bring_them_back() {
        let (_keep, root, project) = place("plugins");
        let point = create_in(&root, &project, "", false).unwrap();
        // As they were made before plugins were included.
        let old = point_path(&root, &project, "5-named").unwrap();
        let mut zip = zip::ZipWriter::new(File::create(&old).unwrap());
        zip.start_file("Data/Map001.rxdata", zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(b"town").unwrap();
        zip.finish().unwrap();
        fs::create_dir_all(project.join("Plugins/New")).unwrap();
        fs::write(project.join("Plugins/New/meta.txt"), b"Name = New").unwrap();
        restore_in(&root, &project, "5-named").unwrap();
        assert!(project.join("Plugins/New/meta.txt").exists());
        restore_in(&root, &project, &point.id).unwrap();
        assert!(!project.join("Plugins/New").exists());
    }

    #[test]
    fn going_back_to_the_same_thing_does_nothing() {
        let (_keep, root, project) = place("same");
        let point = create_in(&root, &project, "", false).unwrap();
        assert_eq!(restore_in(&root, &project, &point.id).unwrap(), SavePointChanges::default());
        assert_eq!(list_in(&root, &project).unwrap().len(), 1);
    }

    #[test]
    fn a_damaged_save_point_changes_nothing() {
        let (_keep, root, project) = place("damaged");
        let point = create_in(&root, &project, "", false).unwrap();
        fs::write(project.join("Data/Map001.rxdata"), b"newer").unwrap();
        let path = point_path(&root, &project, &point.id).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        // Inside a file's compressed contents, just after its header and name.
        let name = bytes.windows(18).position(|part| part == b"Data/Map001.rxdata").unwrap();
        let extra = usize::from(u16::from_le_bytes([bytes[name - 2], bytes[name - 1]]));
        bytes[name + 18 + extra + 2] ^= 0xff;
        fs::write(&path, bytes).unwrap();
        assert!(restore_in(&root, &project, &point.id).is_err());
        assert_eq!(fs::read(project.join("Data/Map001.rxdata")).unwrap(), b"newer");
    }

    #[test]
    fn old_automatic_points_go_and_named_ones_stay() {
        let (_keep, root, project) = place("prune");
        create_in(&root, &project, "Mine", false).unwrap();
        for _ in 0..AUTOMATIC_KEPT + 3 {
            create_in(&root, &project, "", true).unwrap();
        }
        let points = list_in(&root, &project).unwrap();
        assert_eq!(points.iter().filter(|point| point.automatic).count(), AUTOMATIC_KEPT);
        assert!(points.iter().any(|point| point.name == "Mine"));
    }

    #[test]
    fn refuses_made_up_ids() {
        let (_keep, root, project) = place("ids");
        for id in ["../../x", "1", "-auto", "12-other", "12-auto/../x", ""] {
            assert!(point_path(&root, &project, id).is_err(), "{id}");
        }
    }
}
