//! Project-wide reads for searching, and renaming the art and sound files that
//! Essentials finds by a record's internal ID.

use crate::marshal;
use crate::models::*;
use crate::platform::canonicalize;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

/// A map's size, music and events, without its tiles.
#[derive(Debug, Clone, Serialize)]
pub struct MapEvents {
    pub width: i64,
    pub height: i64,
    pub bgm: String,
    pub bgs: String,
    pub events: Vec<RpgEvent>,
}

/// Every event on one map with all of its pages, ordered by ID.
#[tauri::command]
pub async fn load_map_events(project_path: String, map_id: i64) -> Result<MapEvents, String> {
    let file = PathBuf::from(&project_path)
        .join("Data")
        .join(format!("Map{map_id:03}.rxdata"));
    let value = marshal::load_file(&file).map_err(|e| format!("Failed to parse map: {e}"))?;
    let map = RpgMap::from_ruby_value(&value)
        .ok_or_else(|| "Failed to interpret map data".to_string())?;
    let mut events: Vec<RpgEvent> = map.events.values().cloned().collect();
    events.sort_by_key(|event| event.id);
    Ok(MapEvents { width: map.width, height: map.height, bgm: map.bgm.name, bgs: map.bgs.name, events })
}

const SPECIES_SUFFIXES: &[&str] = &["female", "shadow", "shiny", "icon", "cracks"];

/// Folder and the text before the ID in filenames, by kind of record.
fn asset_locations(project: &Path, kind: &str) -> Result<Vec<(PathBuf, &'static str)>, String> {
    let at = |path: &str| project.join(path);
    Ok(match kind {
        "species" => {
            let mut found = vec![
                (at("Audio/SE/Cries"), ""),
                (at("Graphics/Characters/Followers"), ""),
                (at("Graphics/Characters/Followers shiny"), ""),
            ];
            if let Ok(entries) = fs::read_dir(at("Graphics/Pokemon")) {
                for entry in entries.flatten() {
                    // file_type does not follow links, so a linked folder is skipped.
                    if entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                        found.push((entry.path(), ""));
                    }
                }
            }
            found
        }
        "item" => vec![
            (at("Graphics/Items"), ""),
            (at("Graphics/UI/Party"), "icon_ball_"),
            (at("Graphics/UI/Mail"), "mail_"),
        ],
        "trainerType" => vec![
            (at("Graphics/Trainers"), ""),
            (at("Graphics/Characters"), "trainer_"),
            (at("Graphics/UI/Town Map"), "player_"),
        ],
        "type" => vec![(at("Graphics/Items"), "machine_"), (at("Graphics/Items"), "machine_hm_"), (at("Graphics/Items"), "machine_tr_")],
        "move" | "ability" => vec![],
        _ => return Err("Unknown kind of record".into()),
    })
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && !id.starts_with(|c: char| c.is_ascii_digit())
        && id.chars().all(|c| c.is_alphanumeric() || c == '_')
}

/// The part after the ID, if this filename belongs to the record:
/// `PICHU_2_female` does for PICHU, `MR_MIME` does not for MR.
fn suffix_for<'a>(stem: &'a str, prefix: &str, id: &str, kind: &str) -> Option<&'a str> {
    let rest = stem.strip_prefix(prefix)?.strip_prefix(id)?;
    if rest.is_empty() {
        return Some(rest);
    }
    let known = |part: &str| match kind {
        "species" => part.chars().all(|c| c.is_ascii_digit()) || SPECIES_SUFFIXES.contains(&part),
        "trainerType" => part.chars().all(|c| c.is_ascii_digit()) || part == "back",
        _ => false,
    };
    let parts = rest.strip_prefix('_')?;
    parts
        .split('_')
        .all(|part| !part.is_empty() && known(part))
        .then_some(rest)
}

/// List, and with `apply` rename, the files named after a record. Nothing is
/// overwritten, and a failure part way puts the earlier files back.
#[tauri::command]
pub async fn rename_record_assets(
    project_path: String,
    kind: String,
    from: String,
    to: String,
    apply: bool,
) -> Result<Vec<String>, String> {
    if !valid_id(&from) || !valid_id(&to) || from == to {
        return Err("Invalid internal ID".into());
    }
    let project = canonicalize(&project_path).map_err(|e| e.to_string())?;
    let mut moves: Vec<(PathBuf, PathBuf)> = Vec::new();
    for (folder, prefix) in asset_locations(&project, &kind)? {
        // A linked folder could lead outside the project.
        match canonicalize(&folder) {
            Ok(real) if real.starts_with(&project) => {}
            _ => continue,
        }
        let Ok(entries) = fs::read_dir(&folder) else { continue };
        for entry in entries.flatten() {
            let path = entry.path();
            if !entry.file_type().is_ok_and(|kind| kind.is_file()) {
                continue;
            }
            let (Some(stem), Some(extension)) = (
                path.file_stem().and_then(|s| s.to_str()),
                path.extension().and_then(|s| s.to_str()),
            ) else {
                continue;
            };
            if let Some(suffix) = suffix_for(stem, prefix, &from, &kind) {
                let target = folder.join(format!("{prefix}{to}{suffix}.{extension}"));
                moves.push((path, target));
            }
        }
    }
    moves.sort();
    moves.dedup();
    let show = |path: &Path| {
        path.strip_prefix(&project)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/")
    };
    for (_, target) in &moves {
        if fs::symlink_metadata(target).is_ok() {
            return Err(format!("{} already exists", show(target)));
        }
    }
    if apply {
        for (done, (source, target)) in moves.iter().enumerate() {
            if let Err(error) = fs::rename(source, target) {
                for (source, target) in moves[..done].iter().rev() {
                    let _ = fs::rename(target, source);
                }
                return Err(format!("Could not rename {}: {error}", show(source)));
            }
        }
    }
    Ok(moves.iter().map(|(source, _)| show(source)).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TempProject(PathBuf);
    impl TempProject {
        fn path(&self) -> &Path {
            &self.0
        }
    }
    impl Drop for TempProject {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn project(files: &[&str]) -> TempProject {
        static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let number = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let dir = TempProject(std::env::temp_dir().join(format!("essentials-references-{}-{number}", std::process::id())));
        for file in files {
            let path = dir.path().join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, file).unwrap();
        }
        dir
    }

    async fn rename(dir: &TempProject, kind: &str, from: &str, to: &str, apply: bool) -> Result<Vec<String>, String> {
        rename_record_assets(dir.path().to_string_lossy().into_owned(), kind.into(), from.into(), to.into(), apply).await
    }

    #[tokio::test]
    async fn renames_only_files_that_belong_to_the_species() {
        let dir = project(&[
            "Graphics/Pokemon/Front/MR.png",
            "Graphics/Pokemon/Front shiny/MR_2_female.png",
            "Graphics/Pokemon/Front/MR_MIME.png",
            "Graphics/Pokemon/Front/MRS.png",
            "Graphics/Items/MR.png",
            "Audio/SE/Cries/MR.ogg",
        ]);
        let listed = rename(&dir, "species", "MR", "SIR", false).await.unwrap();
        assert_eq!(listed.len(), 3, "{listed:?}");
        assert!(dir.path().join("Graphics/Pokemon/Front/MR.png").exists(), "listing must not rename");

        rename(&dir, "species", "MR", "SIR", true).await.unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("Graphics/Pokemon/Front shiny/SIR_2_female.png")).unwrap(),
            "Graphics/Pokemon/Front shiny/MR_2_female.png");
        for kept in ["Graphics/Pokemon/Front/MR_MIME.png", "Graphics/Pokemon/Front/MRS.png", "Graphics/Items/MR.png"] {
            assert!(dir.path().join(kept).exists(), "{kept} is not this species");
        }
    }

    #[tokio::test]
    async fn never_overwrites_and_rejects_paths() {
        let dir = project(&["Graphics/Items/A.png", "Graphics/Items/B.png"]);
        assert!(rename(&dir, "item", "A", "B", true).await.unwrap_err().contains("already exists"));
        assert_eq!(fs::read_to_string(dir.path().join("Graphics/Items/B.png")).unwrap(), "Graphics/Items/B.png");
        assert!(rename(&dir, "item", "A", "../B", true).await.is_err());
        assert!(rename(&dir, "nonsense", "A", "C", true).await.is_err());
    }
}
