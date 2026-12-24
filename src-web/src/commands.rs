//! The commands the web version offers, straight from the desktop and Android app.
#[path = "../../src-tauri/src/commands/database.rs"]
pub mod database;
#[path = "../../src-tauri/src/commands/event_merge.rs"]
pub(crate) mod event_merge;
#[path = "../../src-tauri/src/commands/pbs.rs"]
pub mod pbs;
#[path = "../../src-tauri/src/commands/project.rs"]
pub mod project;
#[path = "../../src-tauri/src/commands/project_archive.rs"]
pub mod project_archive;
#[path = "../../src-tauri/src/commands/references.rs"]
pub mod references;
#[path = "../../src-tauri/src/commands/scripts.rs"]
pub mod scripts;
#[path = "../../src-tauri/src/commands/util.rs"]
pub mod util;
