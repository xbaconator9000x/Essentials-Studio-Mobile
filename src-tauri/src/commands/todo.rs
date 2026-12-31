//! The project's to-do list: a text file next to Game.rxproj, so it goes wherever the project goes.

use crate::commands::save_points::checked_project;
use std::fs;
use std::path::{Path, PathBuf};

const FILE: &str = "To-do list.md";

fn located(project: &Path) -> Result<PathBuf, String> {
    let file = project.join(FILE);
    // A link could lead out of the project.
    match fs::symlink_metadata(&file) {
        Ok(found) if !found.is_file() => Err(format!("{FILE} in this project is not an ordinary file")),
        _ => Ok(file),
    }
}

/// Null when the project has none yet.
#[tauri::command]
pub async fn read_todo_list(project_path: String) -> Result<Option<String>, String> {
    let file = located(&checked_project(&project_path)?)?;
    if !file.exists() { return Ok(None); }
    fs::read_to_string(&file).map(Some).map_err(|e| format!("Could not read {FILE}: {e}"))
}

#[tauri::command]
pub async fn write_todo_list(project_path: String, text: String) -> Result<(), String> {
    let project = checked_project(&project_path)?;
    let file = located(&project)?;
    let temporary = project.join(".essentials-studio.partial");
    fs::write(&temporary, text).and_then(|()| fs::rename(&temporary, &file)).map_err(|e| {
        let _ = fs::remove_file(&temporary);
        format!("Could not save {FILE}: {e}")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn keeps_the_list_in_the_project() {
        let root = std::env::temp_dir().join(format!("essentials-todo-{}", std::process::id()));
        fs::create_dir_all(root.join("Data")).unwrap();
        let project = root.to_string_lossy().into_owned();
        assert!(read_todo_list(project.clone()).await.unwrap().is_none());
        write_todo_list(project.clone(), "- [ ] Gym 1\n".into()).await.unwrap();
        assert_eq!(read_todo_list(project.clone()).await.unwrap().unwrap(), "- [ ] Gym 1\n");
        assert!(!root.join(".essentials-studio.partial").exists());
        #[cfg(unix)]
        {
            fs::remove_file(root.join(FILE)).unwrap();
            std::os::unix::fs::symlink("/etc/hostname", root.join(FILE)).unwrap();
            assert!(read_todo_list(project.clone()).await.is_err());
            assert!(write_todo_list(project, String::new()).await.is_err());
        }
        fs::remove_dir_all(root).unwrap();
    }
}
