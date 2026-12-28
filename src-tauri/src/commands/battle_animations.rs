//! The battle animations of Essentials v22: one text file each, in folders under PBS/Animations.

use crate::commands::save_points::checked_project;
use crate::commands::util::validate_asset_name;
use crate::platform::canonicalize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(serde::Serialize, Debug)]
pub struct AnimationFile {
    /// From PBS/Animations, such as `Fire/Ember.txt`.
    path: String,
    text: String,
}

fn located(project: &Path, path: &str) -> Result<PathBuf, String> {
    for part in path.split('/') {
        validate_asset_name(part)?;
        if part.starts_with('.') || part.ends_with([' ', '.']) || part.len() > 150
            || part.chars().any(|c| c.is_control() || "<>:\"|?*".contains(c)) {
            return Err(format!("“{part}” cannot be used as a file name"));
        }
    }
    if !path.ends_with(".txt") || path.ends_with("/.txt") { return Err("A battle animation has to be a .txt file".into()); }
    let file = project.join("PBS").join("Animations").join(path);
    // A link among the folders could lead out of the project.
    let mut there = file.as_path();
    while !there.exists() { there = there.parent().ok_or("There is no such folder")?; }
    if !canonicalize(there).map_err(|e| e.to_string())?.starts_with(project) {
        return Err("That folder is outside the project".into());
    }
    Ok(file)
}

/// Every animation, or null for a project from before v22, which has none of these.
#[tauri::command]
pub async fn read_battle_animations(project_path: String) -> Result<Option<Vec<AnimationFile>>, String> {
    let project = checked_project(&project_path)?;
    let base = project.join("PBS").join("Animations");
    if !base.is_dir() { return Ok(None); }
    let mut found = Vec::new();
    let mut folders = vec![base.clone()];
    while let Some(folder) = folders.pop() {
        for entry in fs::read_dir(&folder).map_err(|e| e.to_string())?.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            if kind.is_dir() { folders.push(entry.path()); }
            let path = entry.path();
            if !kind.is_file() || path.extension().and_then(|e| e.to_str()) != Some("txt") { continue; }
            let Some(name) = path.strip_prefix(&base).ok().and_then(Path::to_str) else { continue };
            let text = fs::read_to_string(&path).map_err(|e| format!("Could not read {name}: {e}"))?;
            found.push(AnimationFile { path: name.replace('\\', "/"), text });
        }
    }
    found.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(Some(found))
}

/// Write one animation, or delete it when there is no text.
#[tauri::command]
pub async fn write_battle_animation(project_path: String, path: String, text: Option<String>) -> Result<(), String> {
    let project = checked_project(&project_path)?;
    let file = located(&project, &path)?;
    let Some(text) = text else { return fs::remove_file(&file).map_err(|e| format!("Could not delete {path}: {e}")) };
    let folder = file.parent().ok_or("There is no such folder")?;
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let temporary = folder.join(".essentials-studio.partial");
    fs::write(&temporary, text).and_then(|()| fs::rename(&temporary, &file)).map_err(|e| {
        let _ = fs::remove_file(&temporary);
        format!("Could not save {path}: {e}")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reads_writes_and_deletes_only_under_its_folder() {
        let root = std::env::temp_dir().join(format!("essentials-animations-{}", std::process::id()));
        fs::create_dir_all(root.join("PBS")).unwrap();
        fs::create_dir_all(root.join("Data")).unwrap();
        fs::write(root.join("Game.rxproj"), "RPGXP 1.03").unwrap();
        let project = root.to_string_lossy().into_owned();
        assert!(read_battle_animations(project.clone()).await.unwrap().is_none());
        write_battle_animation(project.clone(), "Fire/Ember.txt".into(), Some("[Move,EMBER]\n".into())).await.unwrap();
        let all = read_battle_animations(project.clone()).await.unwrap().unwrap();
        assert_eq!((all.len(), all[0].path.as_str(), all[0].text.as_str()), (1, "Fire/Ember.txt", "[Move,EMBER]\n"));
        for bad in ["../moves.txt", "/etc/x.txt", "Fire/Ember.rb", "Fire/.txt", "a\\b.txt", ""] {
            assert!(write_battle_animation(project.clone(), bad.into(), Some(String::new())).await.is_err(), "{bad}");
        }
        write_battle_animation(project.clone(), "Fire/Ember.txt".into(), None).await.unwrap();
        assert!(read_battle_animations(project).await.unwrap().unwrap().is_empty());
        fs::remove_dir_all(root).unwrap();
    }
}
