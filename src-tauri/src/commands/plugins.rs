//! Pokémon Essentials plugins: folders in `Plugins`, each with a `meta.txt`.
//! The page reads `meta.txt` and judges versions. This only moves files, and
//! everything that changes the project makes a save point first.

use crate::commands::project_archive::{clean_zip_path, import_root, open_checked_zip, staging_path};
use crate::commands::save_points::{checked_project, create_in, points_root};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

const META: &str = "meta.txt";
/// The game passes over a folder with no `meta.txt`, which is how one is turned off.
const META_OFF: &str = "meta.txt.off";
/// Folders of a game that a plugin may add to. `Data` is not one: it holds the maps.
const SHARED: [&str; 4] = ["Graphics", "Audio", "PBS", "Fonts"];
const MAX_META: u64 = 256 * 1024;
const MAX_BYTES: u64 = 512 * 1024 * 1024;

#[derive(serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PluginFolder {
    pub folder: String,
    pub meta: String,
    pub enabled: bool,
    pub scripts: Vec<String>,
}

#[derive(serde::Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum FileChange {
    New,
    Same,
    /// The project has its own version of this file.
    Different,
}

#[derive(serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ArchivePlugin {
    pub folder: String,
    pub meta: String,
    /// An older copy that this one takes the place of.
    pub replaces: bool,
}

#[derive(serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PluginArchive {
    pub plugins: Vec<ArchivePlugin>,
    /// Files outside the plugins' own folders.
    pub shared: Vec<(String, FileChange)>,
    /// Files in the ZIP that would not be installed.
    pub ignored: Vec<String>,
}

fn read_text(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes)).into_owned()
}

fn plugin_name(meta: &str) -> Option<String> {
    meta.lines().find_map(|line| {
        let line = line.split('#').next()?;
        let (key, value) = line.split_once('=')?;
        let name = value.split(',').next()?.trim();
        (key.trim().eq_ignore_ascii_case("name") && !name.is_empty()).then(|| name.to_string())
    })
}

/// A child of a folder by name, however its letters are written. Windows does not
/// tell `graphics` from `Graphics`, and a phone does.
fn child(folder: &Path, name: &str) -> Option<PathBuf> {
    let exact = folder.join(name);
    if fs::symlink_metadata(&exact).is_ok() {
        return Some(exact);
    }
    fs::read_dir(folder).ok()?.flatten().map(|entry| entry.path())
        .find(|path| path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.eq_ignore_ascii_case(name)))
}

/// Where a file goes in the project, reusing folders and files that are already there.
fn destination(project: &Path, name: &str) -> Result<PathBuf, String> {
    clean_zip_path(name)?;
    let mut path = project.to_path_buf();
    for part in name.split('/') {
        path = child(&path, part).unwrap_or_else(|| path.join(part));
        if fs::symlink_metadata(&path).is_ok_and(|meta| meta.file_type().is_symlink()) {
            return Err(format!("{name} is a link to somewhere else"));
        }
    }
    Ok(path)
}

fn files_in(folder: &Path) -> Result<Vec<String>, String> {
    let mut found = Vec::new();
    let mut pending = vec![folder.to_path_buf()];
    while let Some(dir) = pending.pop() {
        for entry in fs::read_dir(&dir).map_err(|e| e.to_string())? {
            let path = entry.map_err(|e| e.to_string())?.path();
            let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
            if meta.is_dir() {
                pending.push(path);
            } else if let Some(name) = path.strip_prefix(folder).ok().and_then(|p| p.to_str()) {
                found.push(name.replace('\\', "/"));
            }
        }
    }
    found.sort();
    Ok(found)
}

fn list_in(project: &Path) -> Result<Vec<PluginFolder>, String> {
    let Some(root) = child(project, "Plugins") else { return Ok(Vec::new()) };
    let mut plugins = Vec::new();
    for entry in fs::read_dir(&root).into_iter().flatten().flatten() {
        let path = entry.path();
        let Some(folder) = path.file_name().and_then(|n| n.to_str()).map(str::to_string) else { continue };
        if !fs::symlink_metadata(&path).is_ok_and(|meta| meta.is_dir()) {
            continue;
        }
        let on = child(&path, META);
        let Some(meta) = on.clone().or_else(|| child(&path, META_OFF)) else { continue };
        plugins.push(PluginFolder {
            meta: read_text(&fs::read(&meta).map_err(|e| format!("{folder}/{META}: {e}"))?),
            enabled: on.is_some(),
            scripts: files_in(&path)?.into_iter().filter(|name| name.to_lowercase().ends_with(".rb")).collect(),
            folder,
        });
    }
    plugins.sort_by_key(|plugin| plugin.folder.to_lowercase());
    Ok(plugins)
}

fn plugin_folder(project: &Path, folder: &str) -> Result<PathBuf, String> {
    if folder.contains('/') {
        return Err("Unknown plugin".into());
    }
    clean_zip_path(folder)?;
    let path = destination(project, &format!("Plugins/{folder}"))?;
    if !path.is_dir() || (child(&path, META).is_none() && child(&path, META_OFF).is_none()) {
        return Err("This plugin is no longer in the project".into());
    }
    Ok(path)
}

/// What each entry of an archive becomes in the project.
struct Plan {
    plugins: Vec<ArchivePlugin>,
    /// Destination inside the project, by entry in the ZIP.
    files: BTreeMap<usize, String>,
    ignored: Vec<String>,
}

/// Authors pack plugins in a few ways: the game's own folders, perhaps inside a
/// folder of the plugin's name; only the plugin's folder; or only what goes in it.
fn plan(project: &Path, zip: &mut zip::ZipArchive<File>, archive_name: &str) -> Result<Plan, String> {
    let mut names = Vec::new();
    let mut metas = Vec::new();
    for index in 0..zip.len() {
        let mut entry = zip.by_index(index).map_err(|e| e.to_string())?;
        let name = entry.name().to_string();
        let litter = name.split('/').any(|part| part == "__MACOSX" || part == ".DS_Store" || part.eq_ignore_ascii_case("thumbs.db"));
        if entry.is_dir() || litter {
            continue;
        }
        let parts: Vec<String> = name.split('/').map(str::to_string).collect();
        if parts.last().is_some_and(|last| last.eq_ignore_ascii_case(META)) && entry.size() <= MAX_META {
            let mut bytes = Vec::new();
            entry.by_ref().take(MAX_META).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
            let text = read_text(&bytes);
            if plugin_name(&text).is_some() {
                metas.push((parts[..parts.len() - 1].to_vec(), text));
            }
        }
        names.push((index, name, parts));
    }
    // A meta.txt further inside a plugin is a part of it.
    metas.sort_by_key(|(at, _)| at.len());
    let mut tops: Vec<(Vec<String>, String)> = Vec::new();
    for (at, text) in metas {
        if !tops.iter().any(|(top, _)| at.starts_with(top)) {
            tops.push((at, text));
        }
    }
    if tops.is_empty() {
        return Err("There is no plugin in this ZIP. A plugin has a folder with a file called meta.txt in it.".into());
    }

    let installed = list_in(project)?;
    let mut plugins = Vec::new();
    let mut homes: Vec<(Vec<String>, String)> = Vec::new();
    let mut roots: Vec<Vec<String>> = Vec::new();
    for (at, text) in tops {
        let name = plugin_name(&text).unwrap_or_default();
        let own = at.last().cloned().unwrap_or_else(|| {
            let stem = archive_name.rsplit('/').next().unwrap_or("").trim_end_matches(".zip").trim_end_matches(".ZIP");
            let safe: String = stem.chars().filter(|c| c.is_alphanumeric() || " ._-".contains(*c)).collect();
            let safe = safe.trim_matches([' ', '.']).to_string();
            if safe.is_empty() { "Plugin".into() } else { safe }
        });
        // The game stops when two folders hold a plugin of the same name, so a new
        // version goes where the old one is.
        let old = installed.iter().find(|plugin| plugin_name(&plugin.meta).as_deref() == Some(name.as_str()))
            .or_else(|| installed.iter().find(|plugin| plugin.folder.eq_ignore_ascii_case(&own)));
        let folder = old.map_or(own, |plugin| plugin.folder.clone());
        let twice = plugins.iter().any(|plugin: &ArchivePlugin| plugin_name(&plugin.meta).as_deref() == Some(name.as_str()));
        if twice || homes.iter().any(|(_, home)| home.eq_ignore_ascii_case(&folder)) {
            return Err(format!("This ZIP has more than one copy of {name}."));
        }
        // The game's folders sit beside `Plugins`, or beside the plugin's own folder.
        let above = at.len().saturating_sub(1);
        match at[..above].iter().rposition(|part| part.eq_ignore_ascii_case("Plugins")) {
            Some(plugins) => roots.push(at[..plugins].to_vec()),
            // Packed without `Plugins`, they may also be beside meta.txt itself.
            None => roots.extend([at[..above].to_vec(), at.clone()]),
        }
        plugins.push(ArchivePlugin { folder: folder.clone(), meta: text, replaces: old.is_some() });
        homes.push((at, folder));
    }

    let mut files = BTreeMap::new();
    let mut ignored = Vec::new();
    let mut taken = BTreeMap::new();
    for (index, name, parts) in names {
        let shared = roots.iter().find_map(|root| {
            let rest = parts.strip_prefix(root.as_slice())?;
            let folder = SHARED.iter().find(|folder| rest.len() > 1 && rest[0].eq_ignore_ascii_case(folder))?;
            Some(format!("{folder}/{}", rest[1..].join("/")))
        });
        let own = || homes.iter().find_map(|(at, folder)| {
            let rest = parts.strip_prefix(at.as_slice())?;
            Some(format!("Plugins/{folder}/{}", rest.join("/")))
        });
        match shared.or_else(own) {
            Some(target) => {
                if taken.insert(target.to_lowercase(), ()).is_some() {
                    return Err(format!("This ZIP has two files for {target}."));
                }
                files.insert(index, target);
            }
            None => ignored.push(name),
        }
    }
    Ok(Plan { plugins, files, ignored })
}

fn read_entry(zip: &mut zip::ZipArchive<File>, index: usize) -> Result<Vec<u8>, String> {
    let entry = zip.by_index(index).map_err(|e| e.to_string())?;
    let size = entry.size();
    let mut bytes = Vec::new();
    entry.take(MAX_BYTES).read_to_end(&mut bytes).map_err(|e| format!("The ZIP is damaged: {e}"))?;
    if bytes.len() as u64 != size {
        return Err("The ZIP is damaged or has a file that is too large".into());
    }
    Ok(bytes)
}

fn change(target: &Path, bytes: &[u8]) -> Result<FileChange, String> {
    match fs::metadata(target) {
        Err(_) => Ok(FileChange::New),
        Ok(meta) if meta.is_dir() => Err(format!("{} is a folder in the project", target.display())),
        Ok(meta) if meta.len() == bytes.len() as u64 && fs::read(target).map_err(|e| e.to_string())? == bytes => Ok(FileChange::Same),
        Ok(_) => Ok(FileChange::Different),
    }
}

fn inspect_in(project: &Path, archive: &Path, archive_name: &str) -> Result<PluginArchive, String> {
    let mut zip = open_checked_zip(archive)?;
    let Plan { plugins, files, ignored } = plan(project, &mut zip, archive_name)?;
    let mut shared = Vec::new();
    for (index, name) in files.into_iter().filter(|(_, name)| !name.starts_with("Plugins/")) {
        let bytes = read_entry(&mut zip, index)?;
        shared.push((name.clone(), change(&destination(project, &name)?, &bytes)?));
    }
    Ok(PluginArchive { plugins, shared, ignored })
}

fn write_file(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let folder = target.parent().ok_or("Unexpected file")?;
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let beside = folder.join(".installing.tmp");
    File::create(&beside).and_then(|mut file| file.write_all(bytes).and_then(|()| file.sync_all()))
        .and_then(|()| fs::rename(&beside, target))
        .map_err(|e| {
            let _ = fs::remove_file(&beside);
            e.to_string()
        })
}

/// Install what an archive holds. Files the project has its own version of are
/// kept unless `replace` is set. Returns the names of the plugins' folders.
fn install_in(points: &Path, project: &Path, archive: &Path, archive_name: &str, replace: bool) -> Result<Vec<String>, String> {
    let mut zip = open_checked_zip(archive)?;
    let Plan { plugins, files, .. } = plan(project, &mut zip, archive_name)?;
    // Read every file before changing any, so a damaged ZIP does nothing.
    for index in files.keys() {
        read_entry(&mut zip, *index)?;
    }
    let names: Vec<String> = plugins.iter().filter_map(|plugin| plugin_name(&plugin.meta)).collect();
    create_in(points, project, &format!("Before installing {}", names.join(", ")), true)?;

    let mut work = || -> Result<(), String> {
        for plugin in &plugins {
            // Scripts that a new version no longer has would still be loaded.
            let old = destination(project, &format!("Plugins/{}", plugin.folder))?;
            if old.is_dir() {
                fs::remove_dir_all(&old).map_err(|e| format!("{}: {e}", plugin.folder))?;
            }
        }
        for (index, name) in &files {
            let bytes = read_entry(&mut zip, *index)?;
            let target = destination(project, name)?;
            match change(&target, &bytes)? {
                FileChange::Same => {}
                FileChange::Different if !replace && !name.starts_with("Plugins/") => {}
                _ => write_file(&target, &bytes).map_err(|e| format!("{name}: {e}"))?,
            }
        }
        Ok(())
    };
    work().map_err(|e| format!("Installing stopped part way ({e}). The save point made just before has the project as it was."))?;
    Ok(plugins.into_iter().map(|plugin| plugin.folder).collect())
}

fn set_enabled_in(project: &Path, folder: &str, enabled: bool) -> Result<(), String> {
    let path = plugin_folder(project, folder)?;
    let (from, to) = if enabled { (META_OFF, META) } else { (META, META_OFF) };
    let Some(from) = child(&path, from) else { return Ok(()) };
    if child(&path, to).is_some() {
        return Err("This plugin has two meta files. Remove one of them first.".into());
    }
    fs::rename(from, path.join(to)).map_err(|e| e.to_string())
}

fn remove_in(points: &Path, project: &Path, folder: &str) -> Result<(), String> {
    let path = plugin_folder(project, folder)?;
    create_in(points, project, &format!("Before removing {folder}"), true)?;
    fs::remove_dir_all(path).map_err(|e| format!("Could not remove the plugin: {e}"))
}

async fn off_thread<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn list_plugins(project_path: String) -> Result<Vec<PluginFolder>, String> {
    off_thread(move || list_in(&checked_project(&project_path)?)).await
}

#[tauri::command]
pub async fn inspect_plugin_archive(app: AppHandle, project_path: String, import_id: String, archive_name: String) -> Result<PluginArchive, String> {
    let archive = staging_path(&import_root(&app)?, &import_id)?;
    off_thread(move || inspect_in(&checked_project(&project_path)?, &archive, &archive_name)).await
}

#[tauri::command]
pub async fn install_plugin_archive(
    app: AppHandle, project_path: String, import_id: String, archive_name: String, replace: bool,
) -> Result<Vec<String>, String> {
    let archive = staging_path(&import_root(&app)?, &import_id)?;
    let points = points_root(&app)?;
    off_thread(move || install_in(&points, &checked_project(&project_path)?, &archive, &archive_name, replace)).await
}

#[tauri::command]
pub async fn set_plugin_enabled(project_path: String, folder: String, enabled: bool) -> Result<(), String> {
    off_thread(move || set_enabled_in(&checked_project(&project_path)?, &folder, enabled)).await
}

#[tauri::command]
pub async fn remove_plugin(app: AppHandle, project_path: String, folder: String) -> Result<(), String> {
    let points = points_root(&app)?;
    off_thread(move || remove_in(&points, &checked_project(&project_path)?, &folder)).await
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

    fn place(name: &str) -> (Place, PathBuf) {
        let base = std::env::temp_dir().join(format!("plugins-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let project = base.join("project");
        fs::create_dir_all(project.join("Data")).unwrap();
        fs::create_dir_all(project.join("PBS")).unwrap();
        fs::create_dir_all(project.join("Graphics/Icons")).unwrap();
        fs::write(project.join("Data/Map001.rxdata"), b"town").unwrap();
        fs::write(project.join("PBS/items.txt"), b"mine").unwrap();
        (Place(base), project)
    }

    fn pack(keep: &Place, files: &[(&str, &str)]) -> PathBuf {
        let path = keep.0.join(format!("{}.zip", files.len()));
        let mut zip = zip::ZipWriter::new(File::create(&path).unwrap());
        for (name, text) in files {
            zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
            zip.write_all(text.as_bytes()).unwrap();
        }
        zip.finish().unwrap();
        path
    }

    fn install(keep: &Place, project: &Path, files: &[(&str, &str)], replace: bool) -> Result<Vec<String>, String> {
        install_in(&keep.0.join("points"), project, &pack(keep, files), "My Zip.zip", replace)
    }

    #[test]
    fn installs_however_the_author_packed_it() {
        let meta = "\u{feff}Name = Fancy Bag\r\nVersion = 1.0\r\n";
        for (at, files) in [
            ("Bag", vec![("Plugins/Bag/meta.txt", meta), ("Plugins/Bag/a/1.rb", "x"), ("graphics/icons/BAG.png", "p"), ("Readme.txt", "r")]),
            ("Bag", vec![("Fancy v1/Plugins/Bag/meta.txt", meta), ("Fancy v1/Plugins/Bag/a/1.rb", "x"), ("Fancy v1/Graphics/Icons/BAG.png", "p"), ("Readme.txt", "r")]),
            ("Bag", vec![("Bag/meta.txt", meta), ("Bag/a/1.rb", "x"), ("Graphics/Icons/BAG.png", "p"), ("Readme.txt", "r")]),
            ("My Zip", vec![("meta.txt", meta), ("a/1.rb", "x"), ("Graphics/Icons/BAG.png", "p"), ("__MACOSX/._meta.txt", "r")]),
        ] {
            let (keep, project) = place("ways");
            assert_eq!(install(&keep, &project, &files, false).unwrap(), [at], "{files:?}");
            assert_eq!(fs::read(project.join(format!("Plugins/{at}/a/1.rb"))).unwrap(), b"x");
            assert_eq!(fs::read(project.join("Graphics/Icons/BAG.png")).unwrap(), b"p", "existing folders are reused");
            assert!(!project.join("Readme.txt").exists());
            let listed = list_in(&project).unwrap();
            assert_eq!((listed.len(), listed[0].enabled, listed[0].scripts.clone()), (1, true, vec!["a/1.rb".to_string()]));
        }
    }

    #[test]
    fn reads_names_as_the_game_does() {
        assert_eq!(plugin_name("# Name = No\r\n name = [DBK] Kit, x # the kit\r\n").as_deref(), Some("[DBK] Kit"));
        assert_eq!(plugin_name("Name = \nVersion = 1"), None);
    }

    #[test]
    fn a_plugins_own_pictures_stay_with_it() {
        let (keep, project) = place("inside");
        install(&keep, &project, &[("Plugins/Bag/meta.txt", "Name = Bag"), ("Plugins/Bag/Graphics/a.png", "p")], false).unwrap();
        assert!(project.join("Plugins/Bag/Graphics/a.png").exists());
    }

    #[test]
    fn a_new_version_takes_the_old_ones_place() {
        let (keep, project) = place("update");
        install(&keep, &project, &[("Old/meta.txt", "Name = Bag"), ("Old/gone.rb", "x")], false).unwrap();
        let next = [("New/meta.txt", "Name = Bag\nVersion = 2"), ("New/b.rb", "y"), ("PBS/x.txt", "z")];
        assert!(inspect_in(&project, &pack(&keep, &next), "n.zip").unwrap().plugins[0].replaces);
        assert_eq!(install(&keep, &project, &next, false).unwrap(), ["Old"]);
        assert_eq!(files_in(&project.join("Plugins")).unwrap(), ["Old/b.rb", "Old/meta.txt"]);
    }

    #[test]
    fn the_projects_own_files_are_kept_unless_told_otherwise() {
        let (keep, project) = place("own");
        let files = [("Bag/meta.txt", "Name = Bag"), ("PBS/items.txt", "theirs"), ("PBS/items_bag.txt", "extra"), ("Data/Map001.rxdata", "bad")];
        let seen = inspect_in(&project, &pack(&keep, &files), "n.zip").unwrap();
        assert_eq!(seen.shared, [("PBS/items.txt".to_string(), FileChange::Different), ("PBS/items_bag.txt".to_string(), FileChange::New)]);
        assert_eq!(seen.ignored, ["Data/Map001.rxdata"]);
        install(&keep, &project, &files, false).unwrap();
        assert_eq!(fs::read(project.join("PBS/items.txt")).unwrap(), b"mine");
        assert_eq!(fs::read(project.join("PBS/items_bag.txt")).unwrap(), b"extra");
        install(&keep, &project, &files, true).unwrap();
        assert_eq!(fs::read(project.join("PBS/items.txt")).unwrap(), b"theirs");
        assert_eq!(fs::read(project.join("Data/Map001.rxdata")).unwrap(), b"town");
    }

    #[test]
    fn turns_off_on_and_removes() {
        let (keep, project) = place("off");
        install(&keep, &project, &[("Bag/META.TXT", "Name = Bag"), ("Bag/a.rb", "x")], false).unwrap();
        set_enabled_in(&project, "Bag", false).unwrap();
        assert!(!list_in(&project).unwrap()[0].enabled && child(&project.join("Plugins/Bag"), META).is_none());
        set_enabled_in(&project, "Bag", true).unwrap();
        assert!(project.join("Plugins/Bag/meta.txt").exists());
        for wrong in ["..", "", "../Data", "None", "Bag/a.rb"] {
            assert!(remove_in(&keep.0.join("points"), &project, wrong).is_err(), "{wrong}");
        }
        remove_in(&keep.0.join("points"), &project, "Bag").unwrap();
        assert!(list_in(&project).unwrap().is_empty() && project.join("Data/Map001.rxdata").exists());
    }

    #[test]
    fn refuses_what_is_not_a_plugin() {
        let (keep, project) = place("not");
        assert!(install(&keep, &project, &[("Bag/a.rb", "x")], false).unwrap_err().contains("no plugin"));
        assert!(install(&keep, &project, &[("Bag/meta.txt", "Version = 1"), ("b", "")], false).is_err());
        assert!(install(&keep, &project, &[("A/meta.txt", "Name = X"), ("B/meta.txt", "Name = X"), ("c", ""), ("d", "")], false)
            .unwrap_err().contains("more than one copy"));
        assert!(!project.join("Plugins").exists());
        assert!(!project.join("points").exists());
    }
}
