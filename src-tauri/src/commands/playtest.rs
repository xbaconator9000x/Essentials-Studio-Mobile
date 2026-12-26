//! Runs the real game from a test copy of the project. The project itself is
//! only ever read. The copy keeps up with it a changed file at a time, and gets
//! a small helper plugin (see playtest/helper.rb) that starts the game at a
//! chosen place and notes down errors.

use crate::commands::project_archive::{begin_export_with, ProjectArchiveExport};
use crate::commands::save_points::checked_project;
use crate::commands::scripts::{with_first_script, SCRIPTS_FILE};
use std::collections::BTreeMap;
use std::path::Path;
use tauri::AppHandle;

const HELPER: &str = include_str!("../playtest/helper.rb");
const META: &str = "Name = Essentials Studio playtest\nVersion = 1.0\nCredits = Essentials Studio Mobile\n";
const HELPER_FOLDER: &str = "Plugins/Essentials Studio playtest";
const START: &str = "Playtest/start.txt";
const ERRORS: &str = "Playtest/errors.txt";
/// Essentials only takes in changed PBS files and plugins in debug mode, and
/// some players have no way to ask for it.
const DEBUG_SCRIPT: &str = "# Only in the test copy that Essentials Studio makes.\n$DEBUG = true\n";
/// An encrypted copy of the game's files would be used instead of the edited ones.
const LEFT_OUT: [&str; 1] = ["Game.rgssad"];

/// Where to begin, and what the player has. Without one, the game opens as usual.
#[derive(serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PlaytestStart {
    pub map_id: u32,
    pub x: u32,
    pub y: u32,
    pub facing: u8,
    pub party: Vec<(String, u32)>,
    pub items: Vec<(String, u32)>,
    pub badges: u32,
    pub switches: Vec<u32>,
}

/// The lines the helper reads. An ID goes into the game's scripts as a symbol, so it can only be one.
fn start_text(start: &PlaytestStart) -> Result<String, String> {
    let id = |id: &str| if !id.is_empty() && id.len() <= 100 && id.chars().all(|c| c.is_alphanumeric() || c == '_') {
        Ok(id.to_string())
    } else {
        Err(format!("“{id}” is not a valid ID"))
    };
    let mut lines = vec![format!("start {} {} {} {}", start.map_id, start.x, start.y, start.facing)];
    for (species, level) in start.party.iter().take(6) {
        lines.push(format!("party {} {}", id(species)?, (*level).max(1)));
    }
    for (item, quantity) in &start.items {
        lines.push(format!("item {} {}", id(item)?, (*quantity).max(1)));
    }
    if start.badges > 0 {
        lines.push(format!("badges {}", start.badges));
    }
    lines.extend(start.switches.iter().map(|id| format!("switch {id}")));
    Ok(lines.join("\n") + "\n")
}

/// Files the test copy has that the project does not, or has in another form.
fn extra_files(project: &Path, start: Option<&PlaytestStart>) -> Result<BTreeMap<String, Vec<u8>>, String> {
    Ok(BTreeMap::from([
        (format!("{HELPER_FOLDER}/meta.txt"), META.as_bytes().to_vec()),
        (format!("{HELPER_FOLDER}/helper.rb"), HELPER.as_bytes().to_vec()),
        (START.into(), start.map(start_text).transpose()?.unwrap_or_default().into_bytes()),
        (ERRORS.into(), Vec::new()),
        (SCRIPTS_FILE.into(), with_first_script(project, "Essentials Studio", DEBUG_SCRIPT)?),
    ]))
}

/// A ZIP of the test copy, to unpack and play anywhere.
#[tauri::command]
pub async fn begin_playtest_export(
    app: AppHandle, project_path: String, start: Option<PlaytestStart>,
) -> Result<ProjectArchiveExport, String> {
    let extras = extra_files(&checked_project(&project_path)?, start.as_ref())?;
    begin_export_with(app, project_path, extras, &LEFT_OUT).await
}

#[cfg(not(target_family = "wasm"))]
pub use native::*;

#[cfg(not(target_family = "wasm"))]
mod native {
    use super::*;
    use std::fs::{self, File};
    use std::io;
    use std::path::PathBuf;
    use std::time::UNIX_EPOCH;
    use tauri::Manager;

    /// What the test copy has of the project: each file's size and date when it was copied.
    #[derive(serde::Serialize, serde::Deserialize, Default)]
    struct Copied {
        folder: PathBuf,
        files: BTreeMap<String, (u64, u64)>,
    }

    #[derive(serde::Serialize, Clone)]
    #[serde(rename_all = "camelCase")]
    pub struct PlaytestProgress { done: u64, total: u64 }

    #[derive(serde::Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct PlaytestCopy {
        /// Empty until there is one.
        folder: String,
        /// What the next run has to copy.
        bytes: u64,
        /// Whether something here can run the game. On Android that is another app.
        engine: bool,
    }

    /// The project's files, and its folders, some of which may be empty.
    fn listed(project: &Path) -> Result<(BTreeMap<String, (u64, u64)>, Vec<PathBuf>), String> {
        let mut files = BTreeMap::new();
        let mut all = Vec::new();
        let mut folders = vec![project.to_path_buf()];
        while let Some(folder) = folders.pop() {
            for entry in fs::read_dir(&folder).map_err(|e| format!("Could not read {}: {e}", folder.display()))? {
                let path = entry.map_err(|e| e.to_string())?.path();
                let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
                if meta.is_dir() {
                    // Another tool's history is not part of the game.
                    if path.file_name().is_none_or(|name| name != ".git") {
                        all.push(path.strip_prefix(project).map_err(|e| e.to_string())?.to_path_buf());
                        folders.push(path);
                    }
                } else if meta.is_file() {
                    let name = path.strip_prefix(project).map_err(|e| e.to_string())?
                        .to_str().ok_or("A file has a name that cannot be copied")?.replace('\\', "/");
                    let changed = meta.modified().ok().and_then(|at| at.duration_since(UNIX_EPOCH).ok())
                        .map_or(0, |since| since.as_nanos() as u64);
                    if !LEFT_OUT.contains(&name.as_str()) { files.insert(name, (meta.len(), changed)); }
                }
            }
        }
        Ok((files, all))
    }

    /// Big files that the game only reads can be the same file on disk, where the disk allows it.
    fn put(from: &Path, to: &Path, name: &str) -> io::Result<()> {
        if let Some(folder) = to.parent() { fs::create_dir_all(folder)?; }
        #[cfg(not(target_os = "android"))]
        {
            if ["Graphics/", "Audio/"].iter().any(|kind| name.starts_with(kind)) {
                let _ = fs::remove_file(to);
                if fs::hard_link(from, to).is_ok() { return Ok(()); }
            }
            fs::copy(from, to).map(|_| ())
        }
        // Shared storage has no permissions to copy along.
        #[cfg(target_os = "android")]
        {
            let _ = name;
            io::copy(&mut File::open(from)?, &mut File::create(to)?).map(|_| ())
        }
    }

    /// Bring the copy up to date. What the game itself wrote there stays, unless the project has a newer one.
    fn update(
        project: &Path, copied: &mut Copied, extras: &BTreeMap<String, Vec<u8>>, mut tell: impl FnMut(u64, u64),
    ) -> Result<(), String> {
        let folder = copied.folder.clone();
        let (mut files, folders) = listed(project)?;
        for inner in folders { fs::create_dir_all(folder.join(inner)).map_err(|e| e.to_string())?; }
        for name in extras.keys() { files.remove(name); }
        let gone: Vec<String> = copied.files.keys().filter(|name| !files.contains_key(*name)).cloned().collect();
        for name in gone {
            if !extras.contains_key(&name) { let _ = fs::remove_file(folder.join(&name)); }
            copied.files.remove(&name);
        }
        let mut wanted: Vec<_> = files.into_iter()
            .filter(|(name, stamp)| copied.files.get(name) != Some(stamp) || !folder.join(name).is_file()).collect();
        // Essentials takes in PBS files that are newer than its data, so those go last.
        wanted.sort_by_key(|(name, _)| name.starts_with("PBS/"));
        let total = wanted.iter().map(|(_, (size, _))| size).sum();
        let mut done = 0;
        for (name, stamp) in wanted {
            put(&project.join(&name), &folder.join(&name), &name).map_err(|e| match e.kind() {
                io::ErrorKind::StorageFull => "There is not enough space for a test copy of the game.".to_string(),
                _ => format!("Could not copy {name}: {e}"),
            })?;
            copied.files.insert(name, stamp);
            done += stamp.0;
            tell(done, total);
        }
        for (name, bytes) in extras {
            let path = folder.join(name);
            // An unchanged helper keeps its date, so the game has no reason to take it in again.
            if fs::read(&path).is_ok_and(|now| &now == bytes) { continue; }
            if let Some(parent) = path.parent() { fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
            fs::write(&path, bytes).map_err(|e| format!("Could not write {name}: {e}"))?;
        }
        Ok(())
    }

    fn record_path(app: &AppHandle, project: &Path) -> Result<PathBuf, String> {
        let folder = app.path().app_data_dir().map_err(|e| e.to_string())?.join("playtest");
        fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        Ok(folder.join(format!("{}.json", crate::commands::save_points::folder_name(project))))
    }

    fn read_record(path: &Path) -> Copied {
        fs::read(path).ok().and_then(|text| serde_json::from_slice(&text).ok()).unwrap_or_default()
    }

    fn can_write(folder: &Path) -> bool {
        let probe = folder.join("test.txt");
        fs::create_dir_all(folder).is_ok() && fs::write(&probe, "x").is_ok() && fs::remove_file(probe).is_ok()
    }

    /// Android: a public folder, because the app that plays the game cannot see into this one.
    fn parent_folder(app: &AppHandle) -> Result<PathBuf, String> {
        #[cfg(target_os = "android")]
        {
            let _ = app;
            let parent = PathBuf::from("/storage/emulated/0/Download/Essentials Studio");
            // Keeps the game's pictures out of the phone's gallery.
            let _ = fs::create_dir_all(&parent).and_then(|()| fs::write(parent.join(".nomedia"), ""));
            Ok(parent)
        }
        #[cfg(not(target_os = "android"))]
        Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("test-copies"))
    }

    fn new_folder(parent: &Path, name: &str) -> Result<PathBuf, String> {
        let clean: String = name.chars().map(|c| if c.is_alphanumeric() || " -_".contains(c) { c } else { ' ' }).collect();
        let clean = clean.split_whitespace().collect::<Vec<_>>().join(" ");
        let clean = if clean.is_empty() { "Game".to_string() } else { clean.chars().take(60).collect() };
        // A folder left by an earlier install belongs to that one, and cannot be written to.
        (1..100).map(|n| parent.join(if n == 1 { clean.clone() } else { format!("{clean} {n}") }))
            .find(|folder| !folder.exists() && can_write(folder))
            .ok_or_else(|| "This device does not let the app make a test copy.".to_string())
    }

    /// The program that runs the game in this folder, and what goes before it.
    #[cfg(not(target_os = "android"))]
    fn engine(folder: &Path) -> Option<(PathBuf, Vec<PathBuf>)> {
        let windows = folder.join("Game.exe");
        if cfg!(windows) { return windows.is_file().then(|| (windows, vec![])); }
        #[cfg(target_os = "macos")]
        for entry in fs::read_dir(folder).ok()?.flatten().map(|entry| entry.path()).filter(|path| path.extension().is_some_and(|ext| ext == "app")) {
            if let Some(program) = fs::read_dir(entry.join("Contents/MacOS")).ok().and_then(|mut found| found.next()?.ok()) {
                return Some((program.path(), vec![]));
            }
        }
        let own = ["Game", "Game.x86_64", "Game.AppImage", "mkxp-z", "mkxp-z.x86_64", "mkxp-z.AppImage"].iter()
            .map(|name| folder.join(name)).find(|path| path.is_file());
        if let Some(program) = own { return Some((program, vec![])); }
        if !windows.is_file() { return None; }
        std::env::split_paths(&std::env::var_os("PATH")?).map(|dir| dir.join("wine")).find(|path| path.is_file())
            .map(|wine| (wine, vec![windows]))
    }

    /// The test copy as it is, and what it is missing.
    #[tauri::command]
    pub async fn playtest_copy(app: AppHandle, project_path: String) -> Result<PlaytestCopy, String> {
        let project = checked_project(&project_path)?;
        let copied = read_record(&record_path(&app, &project)?);
        let there = !copied.folder.as_os_str().is_empty() && copied.folder.is_dir();
        let bytes = listed(&project)?.0.iter()
            .filter(|(name, stamp)| !there || copied.files.get(*name).is_none_or(|before| before != *stamp) && *name != SCRIPTS_FILE)
            .map(|(_, (size, _))| size).sum();
        #[cfg(not(target_os = "android"))]
        let engine = engine(&project).is_some();
        #[cfg(target_os = "android")]
        let engine = false;
        Ok(PlaytestCopy { folder: if there { copied.folder.display().to_string() } else { String::new() }, bytes, engine })
    }

    /// Make or update the test copy, ready to play. Returns its folder.
    #[tauri::command]
    pub async fn prepare_playtest(
        app: AppHandle, project_path: String, start: Option<PlaytestStart>, progress: tauri::ipc::Channel<PlaytestProgress>,
    ) -> Result<String, String> {
        tauri::async_runtime::spawn_blocking(move || {
            let project = checked_project(&project_path)?;
            let extras = extra_files(&project, start.as_ref())?;
            let record = record_path(&app, &project)?;
            let mut copied = read_record(&record);
            if copied.folder.as_os_str().is_empty() || !can_write(&copied.folder) {
                let name = crate::commands::project::project_title(&project);
                copied = Copied { folder: new_folder(&parent_folder(&app)?, &name)?, files: BTreeMap::new() };
            }
            let mut told = std::time::Instant::now();
            let result = update(&project, &mut copied, &extras, |done, total| {
                if done == total || told.elapsed().as_millis() > 100 {
                    told = std::time::Instant::now();
                    let _ = progress.send(PlaytestProgress { done, total });
                }
            });
            // Kept after a failure too, so the next try carries on from there.
            fs::write(&record, serde_json::to_vec(&copied).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
            result.map(|()| copied.folder.display().to_string())
        }).await.map_err(|e| format!("The test copy stopped: {e}"))?
    }

    /// Start the game in the test copy. On Android, open JoiPlay, which plays it.
    #[tauri::command]
    pub async fn start_playtest(app: AppHandle, project_path: String) -> Result<(), String> {
        let copied = read_record(&record_path(&app, &checked_project(&project_path)?)?);
        if !copied.folder.is_dir() { return Err("There is no test copy yet.".into()); }
        #[cfg(target_os = "android")]
        return open_joiplay();
        #[cfg(not(target_os = "android"))]
        {
            let (program, before) = engine(&copied.folder)
                .ok_or("Nothing here can run the game. Its folder needs a Game.exe, or the version of it for this system.")?;
            // Never through a shell, and only ever with this one word.
            let mut child = std::process::Command::new(&program).args(before).arg("debug").current_dir(&copied.folder)
                .spawn().map_err(|e| format!("Could not start {}: {e}", program.display()))?;
            std::thread::spawn(move || { let _ = child.wait(); });
            Ok(())
        }
    }

    /// Errors the game wrote down during its last run.
    #[tauri::command]
    pub async fn playtest_errors(app: AppHandle, project_path: String) -> Result<String, String> {
        use io::{Read, Seek, SeekFrom};
        const MOST: u64 = 256 * 1024;
        let copied = read_record(&record_path(&app, &checked_project(&project_path)?)?);
        let Ok(mut file) = File::open(copied.folder.join(ERRORS)) else { return Ok(String::new()) };
        let size = file.metadata().map_err(|e| e.to_string())?.len();
        file.seek(SeekFrom::Start(size.saturating_sub(MOST))).map_err(|e| e.to_string())?;
        let mut bytes = Vec::new();
        file.take(MOST).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
        Ok(String::from_utf8_lossy(&bytes).into_owned())
    }

    /// Delete the test copy, with anything saved in it.
    #[tauri::command]
    pub async fn delete_playtest_copy(app: AppHandle, project_path: String) -> Result<(), String> {
        let record = record_path(&app, &checked_project(&project_path)?)?;
        let copied = read_record(&record);
        // Only ever a folder this app made.
        if copied.folder.join(HELPER_FOLDER).is_dir() {
            fs::remove_dir_all(&copied.folder).map_err(|e| format!("Could not delete all of the test copy: {e}"))?;
        }
        if record.exists() { fs::remove_file(record).map_err(|e| e.to_string())?; }
        Ok(())
    }

    #[cfg(target_os = "android")]
    fn open_joiplay() -> Result<(), String> {
        use jni::objects::{JObject, JValue};
        let open = || -> Result<bool, jni::errors::Error> {
            let context = ndk_context::android_context();
            let vm = unsafe { jni::JavaVM::from_raw(context.vm().cast()) }?;
            let mut env = vm.attach_current_thread()?;
            let activity = unsafe { JObject::from_raw(context.context().cast()) };
            let action = JObject::from(env.new_string("android.intent.action.MAIN")?);
            let intent = env.new_object("android/content/Intent", "(Ljava/lang/String;)V", &[JValue::Object(&action)])?;
            let category = JObject::from(env.new_string("android.intent.category.LAUNCHER")?);
            env.call_method(&intent, "addCategory", "(Ljava/lang/String;)Landroid/content/Intent;", &[JValue::Object(&category)])?;
            let package = JObject::from(env.new_string("cyou.joiplay.joiplay")?);
            env.call_method(&intent, "setPackage", "(Ljava/lang/String;)Landroid/content/Intent;", &[JValue::Object(&package)])?;
            const NEW_TASK: i32 = 0x1000_0000;
            env.call_method(&intent, "addFlags", "(I)Landroid/content/Intent;", &[JValue::Int(NEW_TASK)])?;
            let started = env.call_method(&activity, "startActivity", "(Landroid/content/Intent;)V", &[JValue::Object(&intent)]);
            if env.exception_check()? {
                env.exception_clear()?;
                return Ok(false);
            }
            started.map(|_| true)
        };
        match open() {
            Ok(true) => Ok(()),
            Ok(false) => Err("JoiPlay is not on this device. Install it, with its RPG Maker plugin, to play here.".into()),
            Err(e) => Err(format!("Could not open JoiPlay: {e}")),
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        fn folder(name: &str) -> PathBuf {
            let path = std::env::temp_dir().join(format!("playtest-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).unwrap();
            path
        }
        fn write(root: &Path, name: &str, text: &str) {
            let path = root.join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        }
        fn read(root: &Path, name: &str) -> String { fs::read_to_string(root.join(name)).unwrap() }

        #[test]
        fn a_copy_follows_the_project_and_keeps_what_the_game_wrote() {
            let project = folder("project");
            let mut copied = Copied { folder: folder("copy"), files: BTreeMap::new() };
            for (name, text) in [("Data/Map001.rxdata", "one"), ("Data/items.dat", "old"), ("PBS/items.txt", "items"),
                ("Graphics/Tilesets/a.png", "png"), ("Game.rgssad", "locked"), (".git/config", "git")] { write(&project, name, text); }
            let extras = BTreeMap::from([(START.to_string(), b"start 1 2 3 2\n".to_vec())]);
            update(&project, &mut copied, &extras, |_, _| {}).unwrap();
            let copy = copied.folder.clone();
            assert_eq!(read(&copy, "Graphics/Tilesets/a.png"), "png");
            assert_eq!(read(&copy, START), "start 1 2 3 2\n");
            assert!(!copy.join("Game.rgssad").exists() && !copy.join(".git").exists());

            // The game takes in the PBS files, and makes a save.
            write(&copy, "Data/items.dat", "compiled");
            write(&copy, "Playtest/save.rxdata", "save");
            write(&project, "Data/Map001.rxdata", "one, edited");
            fs::remove_file(project.join("Graphics/Tilesets/a.png")).unwrap();
            let mut last = (0, 0);
            update(&project, &mut copied, &BTreeMap::from([(START.to_string(), Vec::new())]), |done, total| last = (done, total)).unwrap();
            assert_eq!(last, (11, 11), "only the edited map is copied again");
            assert_eq!(read(&copy, "Data/Map001.rxdata"), "one, edited");
            assert_eq!(read(&copy, "Data/items.dat"), "compiled");
            assert_eq!(read(&copy, "Playtest/save.rxdata"), "save");
            assert_eq!(read(&copy, START), "");
            assert!(!copy.join("Graphics/Tilesets/a.png").exists());
            assert_eq!(read(&project, "Data/items.dat"), "old", "the project is never written to");
            // Data files are never shared with the copy, since the game writes to them.
            assert!(!project.join(START).exists());
            fs::remove_dir_all(project).unwrap();
            fs::remove_dir_all(copy).unwrap();
        }

        #[test]
        fn a_new_folder_gets_a_safe_name_of_its_own() {
            let parent = folder("names");
            assert_eq!(new_folder(&parent, "Pokémon: Opal/../v2").unwrap(), parent.join("Pokémon Opal v2"));
            assert_eq!(new_folder(&parent, "Pokémon Opal v2").unwrap(), parent.join("Pokémon Opal v2 2"));
            assert_eq!(new_folder(&parent, "...").unwrap(), parent.join("Game"));
            fs::remove_dir_all(parent).unwrap();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_start_is_written_for_the_helper_and_only_takes_ids() {
        let mut start = PlaytestStart {
            map_id: 5, x: 3, y: 9, facing: 8, party: vec![("PIKACHU".into(), 20)], items: vec![("POKEBALL".into(), 5)], badges: 2, switches: vec![7, 12],
        };
        assert_eq!(start_text(&start).unwrap(), "start 5 3 9 8\nparty PIKACHU 20\nitem POKEBALL 5\nbadges 2\nswitch 7\nswitch 12\n");
        for bad in ["", "A B", "A\nswitch", "X;exit"] {
            start.party[0].0 = bad.into();
            assert!(start_text(&start).is_err(), "{bad:?}");
        }
    }
}
