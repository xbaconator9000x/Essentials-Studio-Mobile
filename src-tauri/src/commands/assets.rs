//! The pictures, sounds and fonts of a project: list them, and add, replace or delete one.

use crate::commands::save_points::checked_project;
use crate::platform::canonicalize;
use crate::commands::util::validate_asset_name;
use base64::{engine::general_purpose::STANDARD, Engine};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

const PICTURES: [&str; 5] = ["png", "gif", "jpg", "jpeg", "bmp"];
const SOUNDS: [&str; 6] = ["ogg", "mp3", "wav", "mid", "midi", "wma"];
const FONTS: [&str; 2] = ["ttf", "otf"];
const MOST_BYTES: usize = 64 * 1024 * 1024;

#[derive(serde::Serialize, Debug)]
pub struct Asset {
    /// From the project's folder, such as `Audio/BGM/Battle.ogg`.
    path: String,
    size: u64,
}

fn extensions(base: &str) -> Option<&'static [&'static str]> {
    match base {
        "Graphics" => Some(&PICTURES),
        "Audio" => Some(&SOUNDS),
        "Fonts" => Some(&FONTS),
        _ => None,
    }
}

fn extension(name: &str) -> String {
    name.rsplit_once('.').map(|(_, ext)| ext.to_lowercase()).unwrap_or_default()
}

/// The folder and file name for a path under Graphics, Audio or Fonts, once it is known to stay there.
fn located(project: &Path, path: &str) -> Result<(PathBuf, String), String> {
    let parts: Vec<&str> = path.split('/').collect();
    let base = extensions(parts[0]).ok_or("Only files under Graphics, Audio or Fonts can be changed here")?;
    let (Some(name), true) = (parts.last(), parts.len() >= if parts[0] == "Fonts" { 2 } else { 3 }) else { return Err("Choose a folder for it first".into()) };
    for part in &parts {
        validate_asset_name(part)?;
        if part.starts_with('.') || part.ends_with([' ', '.']) || part.len() > 150
            || part.chars().any(|c| c.is_control() || "<>:\"|?*".contains(c)) {
            return Err(format!("“{part}” cannot be used as a file name"));
        }
    }
    if !base.contains(&extension(name).as_str()) || name.starts_with(&format!(".{}", extension(name))) {
        return Err(format!("{name} is not a kind of file the game can use here. It takes {}.", base.join(", ")));
    }
    let folder = parts[..parts.len() - 1].iter().fold(project.to_path_buf(), |at, part| at.join(part));
    // A link among the folders could lead out of the project.
    let mut there = folder.as_path();
    while !there.exists() { there = there.parent().ok_or("There is no such folder")?; }
    if !canonicalize(there).map_err(|e| e.to_string())?.starts_with(project) {
        return Err("That folder is outside the project".into());
    }
    Ok((folder, name.to_string()))
}

/// What the file really is, whatever it is called. The game would stop on a mislabelled one.
fn is_what_it_says(name: &str, bytes: &[u8]) -> bool {
    match extension(name).as_str() {
        "png" => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        "gif" => bytes.starts_with(b"GIF8"),
        "jpg" | "jpeg" => bytes.starts_with(b"\xff\xd8\xff"),
        "bmp" => bytes.starts_with(b"BM"),
        "ogg" => bytes.starts_with(b"OggS"),
        "mp3" => bytes.starts_with(b"ID3") || (bytes.len() > 1 && bytes[0] == 0xff && bytes[1] & 0xe0 == 0xe0),
        "wav" => bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WAVE"),
        "mid" | "midi" => bytes.starts_with(b"MThd") || bytes.starts_with(b"RIFF"),
        "wma" => bytes.starts_with(&[0x30, 0x26, 0xb2, 0x75]),
        "ttf" | "otf" => [&b"\0\x01\0\0"[..], b"OTTO", b"true"].iter().any(|start| bytes.starts_with(start)),
        _ => false,
    }
}

/// Files the game would mix up with this one: it asks for `Battle`, whatever comes after the dot or in capitals.
fn same_name(folder: &Path, name: &str, kinds: &[&str]) -> Result<Vec<PathBuf>, String> {
    let stem = |name: &str| name.rsplit_once('.').map_or(name, |(stem, _)| stem).to_lowercase();
    if !folder.is_dir() { return Ok(vec![]); }
    Ok(fs::read_dir(folder).map_err(|e| e.to_string())?.flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .filter(|entry| entry.file_name().to_str().is_some_and(|other| stem(other) == stem(name) && kinds.contains(&extension(other).as_str())))
        .map(|entry| entry.path()).collect())
}

/// Every picture, sound and font in the project.
#[tauri::command]
pub async fn list_assets(project_path: String) -> Result<Vec<Asset>, String> {
    let project = checked_project(&project_path)?;
    let mut found = Vec::new();
    for base in ["Graphics", "Audio", "Fonts"] {
        let kinds = extensions(base).unwrap_or_default();
        let mut folders = vec![project.join(base)];
        while let Some(folder) = folders.pop() {
            let Ok(entries) = fs::read_dir(&folder) else { continue };
            for entry in entries.flatten() {
                let Ok(kind) = entry.file_type() else { continue };
                if kind.is_dir() { folders.push(entry.path()); }
                if !kind.is_file() { continue; }
                let Some(name) = entry.file_name().to_str().map(str::to_string) else { continue };
                if name.starts_with('.') || !kinds.contains(&extension(&name).as_str()) { continue; }
                let path = entry.path();
                let Some(path) = path.strip_prefix(&project).ok().and_then(Path::to_str) else { continue };
                found.push(Asset { path: path.replace('\\', "/"), size: entry.metadata().map_or(0, |meta| meta.len()) });
            }
        }
    }
    found.sort_by(|a, b| a.path.to_lowercase().cmp(&b.path.to_lowercase()));
    Ok(found)
}

/// Add a file, or with `replace` take the place of the one the game now finds under that name.
#[tauri::command]
pub async fn write_asset(project_path: String, path: String, data: String, replace: bool) -> Result<(), String> {
    let project = checked_project(&project_path)?;
    let (folder, name) = located(&project, &path)?;
    if data.len() / 4 * 3 > MOST_BYTES { return Err(format!("{name} is too big")); }
    let bytes = STANDARD.decode(data).map_err(|_| "The file did not arrive in one piece")?;
    if !is_what_it_says(&name, &bytes) {
        return Err(format!("{name} is damaged, or is really another kind of file"));
    }
    let kinds = extensions(path.split('/').next().unwrap_or_default()).unwrap_or_default();
    let before = same_name(&folder, &name, kinds)?;
    if !replace && !before.is_empty() { return Err(format!("There is already a file called {name}")); }
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let temporary = folder.join(".essentials-studio.partial");
    let written = OpenOptions::new().write(true).create(true).truncate(true).open(&temporary)
        .and_then(|mut file| file.write_all(&bytes).and_then(|()| file.sync_all()))
        // An existing file keeps its name as it was, capitals and all.
        .and_then(|()| {
            let target = before.iter().find(|old| old.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case(&extension(&name))))
                .cloned().unwrap_or_else(|| folder.join(&name));
            fs::rename(&temporary, &target).map(|()| target)
        });
    match written {
        Ok(target) => {
            for old in before.iter().filter(|old| **old != target) { fs::remove_file(old).map_err(|e| e.to_string())?; }
            Ok(())
        }
        Err(e) => {
            let _ = fs::remove_file(&temporary);
            Err(format!("Could not save {name}: {e}"))
        }
    }
}

#[tauri::command]
pub async fn delete_asset(project_path: String, path: String) -> Result<(), String> {
    let project = checked_project(&project_path)?;
    let (folder, name) = located(&project, &path)?;
    let file = folder.join(&name);
    if !fs::symlink_metadata(&file).is_ok_and(|meta| meta.is_file()) { return Err(format!("{name} is not there any more")); }
    fs::remove_file(file).map_err(|e| format!("Could not delete {name}: {e}"))
}

/// Change the capitals of a file's name, and nothing else about it. `name` has no extension.
#[tauri::command]
pub async fn rename_asset(project_path: String, path: String, name: String) -> Result<(), String> {
    let project = checked_project(&project_path)?;
    let (folder, old) = located(&project, &path)?;
    let (stem, ext) = old.rsplit_once('.').ok_or("That file has no extension")?;
    if stem.to_lowercase() != name.to_lowercase() { return Err("Only the capitals of a name can be changed here".into()); }
    let to = folder.join(format!("{name}.{ext}"));
    if fs::read_dir(&folder).map_err(|e| e.to_string())?.flatten().any(|entry| entry.path() == to) {
        return Err(format!("There is already a file called {name}.{ext}"));
    }
    // Windows sees both names as one file, so it goes by way of a third.
    let between = folder.join(".essentials-studio.renaming");
    fs::rename(folder.join(&old), &between).map_err(|e| format!("Could not rename {old}: {e}"))?;
    fs::rename(&between, &to).map_err(|e| {
        let _ = fs::rename(&between, folder.join(&old));
        format!("Could not rename {old}: {e}")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\nrest";

    fn project(name: &str) -> (PathBuf, String) {
        let root = std::env::temp_dir().join(format!("assets-{name}-{}", std::process::id()));
        fs::create_dir_all(root.join("Graphics/Items")).unwrap();
        fs::create_dir_all(root.join("Data")).unwrap();
        fs::write(root.join("Game.rxproj"), "RPGXP 1.03").unwrap();
        let path = root.to_string_lossy().into_owned();
        (root, path)
    }

    #[tokio::test]
    async fn files_are_added_replaced_and_deleted() {
        let (root, path) = project("files");
        let add = |at: &str, bytes: &[u8], replace| write_asset(path.clone(), at.into(), STANDARD.encode(bytes), replace);
        add("Graphics/Items/POTION.png", PNG, false).await.unwrap();
        // The game does not tell these apart, so neither may slip in beside the first.
        assert!(add("Graphics/Items/potion.png", PNG, false).await.is_err());
        assert!(add("Graphics/Items/Potion.gif", b"GIF89a", false).await.is_err());
        add("Graphics/Items/Potion.gif", b"GIF89a", true).await.unwrap();
        add("Audio/SE/Cries/GLIDEON.ogg", b"OggS...", false).await.unwrap();
        let listed: Vec<String> = list_assets(path.clone()).await.unwrap().into_iter().map(|asset| asset.path).collect();
        assert_eq!(listed, ["Audio/SE/Cries/GLIDEON.ogg", "Graphics/Items/Potion.gif"]);
        delete_asset(path.clone(), "Graphics/Items/Potion.gif".into()).await.unwrap();
        assert!(delete_asset(path.clone(), "Graphics/Items/Potion.gif".into()).await.is_err());
        assert_eq!(fs::read_dir(root.join("Graphics/Items")).unwrap().count(), 0, "nothing is left behind");
        fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn nothing_goes_outside_or_pretends() {
        let (root, path) = project("safe");
        for at in ["Data/Map001.png", "Graphics/../Data/x.png", "Graphics/x.png", "Graphics/Items/x.rb", "Graphics/Items/.png",
            "Graphics//x.png", "Graphics/Items/a:b.png", "/Graphics/Items/x.png", "Graphics\\Items\\x.png", "Audio/BGM/x.png", "Fonts/x.png"] {
            assert!(write_asset(path.clone(), at.into(), STANDARD.encode(PNG), true).await.is_err(), "{at}");
        }
        assert!(write_asset(path.clone(), "Graphics/Items/x.png".into(), STANDARD.encode(b"GIF89a"), true).await.is_err());
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(std::env::temp_dir(), root.join("Graphics/Away")).unwrap();
            assert!(write_asset(path.clone(), "Graphics/Away/x.png".into(), STANDARD.encode(PNG), true).await.is_err());
        }
        fs::remove_dir_all(root).unwrap();
    }
}
