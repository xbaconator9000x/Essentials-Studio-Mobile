//! What new abilities and items do, kept in a plugin of the project's own so that
//! the game's scripts stay as they were. The page writes the script (see src/services/effects.ts).

use crate::commands::save_points::checked_project;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;

const FOLDER: &str = "Plugins/Essentials Studio effects";
const META: &str = "Name = Essentials Studio effects\nVersion = 1.0\nCredits = Essentials Studio Mobile\n";
const MOST: usize = 2 * 1024 * 1024;

fn replace(path: &Path, text: &str) -> Result<(), String> {
    let temporary = path.with_extension("partial");
    File::create(&temporary).and_then(|mut file| file.write_all(text.as_bytes()).and_then(|()| file.sync_all()))
        .and_then(|()| fs::rename(&temporary, path))
        .map_err(|e| {
            let _ = fs::remove_file(&temporary);
            format!("Could not save what it does: {e}")
        })
}

/// The script, or nothing for a project that has none yet.
#[tauri::command]
pub async fn read_effects(project_path: String) -> Result<String, String> {
    match fs::read_to_string(checked_project(&project_path)?.join(FOLDER).join("effects.rb")) {
        Ok(text) => Ok(text),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(e) => Err(format!("Could not read what abilities and items do: {e}")),
    }
}

/// It stays there once it has nothing in it: the game does not notice when a plugin is taken away.
#[tauri::command]
pub async fn write_effects(project_path: String, script: String) -> Result<(), String> {
    if script.len() > MOST { return Err("That is too much for one script".into()); }
    let folder = checked_project(&project_path)?.join(FOLDER);
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    replace(&folder.join("effects.rb"), &script)?;
    if !folder.join("meta.txt").exists() && !folder.join("meta.txt.off").exists() { replace(&folder.join("meta.txt"), META)?; }
    Ok(())
}

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct FontFile {
    pub file: String,
    /// What the game has to call it, which is rarely the name of the file.
    pub names: Vec<String>,
}

/// The family names in a font's `name` table: the one phones and computers go by, then the one Windows used to.
fn family_names(bytes: &[u8]) -> Option<Vec<String>> {
    let two = |at: usize| Some(usize::from(u16::from_be_bytes(bytes.get(at..at + 2)?.try_into().ok()?)));
    let four = |at: usize| Some(u32::from_be_bytes(bytes.get(at..at + 4)?.try_into().ok()?) as usize);
    let table = (0..two(4)?).map(|i| 12 + i * 16).find(|&at| bytes.get(at..at + 4) == Some(b"name"))?;
    let name = four(table + 8)?;
    let strings = name + two(name + 4)?;
    let mut found: Vec<(u8, String)> = Vec::new();
    for at in (0..two(name + 2)?).map(|i| name + 6 + i * 12) {
        let (platform, language, id) = (two(at)?, two(at + 4)?, two(at + 6)?);
        if id != 16 && id != 1 { continue; }
        let start = strings + two(at + 10)?;
        let raw = bytes.get(start..start + two(at + 8)?)?;
        let text = match platform {
            0 | 3 => String::from_utf16(&raw.chunks_exact(2).map(|pair| u16::from_be_bytes([pair[0], pair[1]])).collect::<Vec<_>>()).ok(),
            1 if raw.is_ascii() => String::from_utf8(raw.to_vec()).ok(),
            _ => None,
        };
        // English comes first where a font has its name in several languages.
        let order = u8::from(id == 1) * 2 + u8::from(platform == 3 && language != 0x409);
        if let Some(text) = text.filter(|text| !text.trim().is_empty()) { found.push((order, text)); }
    }
    found.sort_by_key(|(order, _)| *order);
    let mut names: Vec<String> = Vec::new();
    for (_, text) in found { if !names.contains(&text) { names.push(text); } }
    Some(names)
}

#[tauri::command]
pub async fn list_fonts(project_path: String) -> Result<Vec<FontFile>, String> {
    let Ok(entries) = fs::read_dir(checked_project(&project_path)?.join("Fonts")) else { return Ok(vec![]) };
    let mut fonts: Vec<FontFile> = entries.flatten().filter_map(|entry| {
        let file = entry.file_name().to_str()?.to_string();
        let end = file.rsplit_once('.')?.1.to_lowercase();
        if end != "ttf" && end != "otf" { return None; }
        let mut bytes = Vec::new();
        File::open(entry.path()).ok()?.take(64 * 1024 * 1024).read_to_end(&mut bytes).ok()?;
        family_names(&bytes).filter(|names| !names.is_empty()).map(|names| FontFile { file, names })
    }).collect();
    fonts.sort_by_key(|font| font.file.to_lowercase());
    Ok(fonts)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::async_runtime::block_on;

    #[test]
    fn keeps_the_script_in_a_plugin_and_leaves_one_that_is_off() {
        let dir = std::env::temp_dir().join(format!("essentials-effects-{}", std::process::id()));
        fs::create_dir_all(dir.join("Data")).unwrap();
        let project = dir.to_string_lossy().into_owned();
        assert_eq!(block_on(read_effects(project.clone())).unwrap(), "");
        block_on(write_effects(project.clone(), "# one".into())).unwrap();
        let folder = dir.join(FOLDER);
        assert!(fs::read_to_string(folder.join("meta.txt")).unwrap().starts_with("Name = Essentials Studio effects"));
        fs::rename(folder.join("meta.txt"), folder.join("meta.txt.off")).unwrap();
        block_on(write_effects(project.clone(), "# two".into())).unwrap();
        assert!(!folder.join("meta.txt").exists());
        assert_eq!(block_on(read_effects(project)).unwrap(), "# two");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_what_a_font_calls_itself() {
        let text: Vec<u8> = "My Font".encode_utf16().flat_map(u16::to_be_bytes).collect();
        let mut font = b"\0\x01\0\0\0\x01\0\0\0\0\0\0name\0\0\0\0\0\0\0\x1c\0\0\0\0".to_vec();
        font.extend([0, 0, 0, 1, 0, 18, 0, 3, 0, 1, 4, 9, 0, 1, 0, text.len() as u8, 0, 0]);
        font.extend(text);
        assert_eq!(family_names(&font), Some(vec!["My Font".to_string()]));
        assert_eq!(family_names(&font[..30]), None);
    }
}
