//! Just enough of Tauri's API for the shared commands to compile for the web.
use std::path::PathBuf;

pub use macros::command;

/// Tauri's handle to the running app. On the web it only knows where files live.
#[derive(Clone)]
pub struct AppHandle;

pub struct PathResolver;

impl PathResolver {
    pub fn app_data_dir(&self) -> Result<PathBuf, String> {
        Ok(PathBuf::from("/"))
    }
}

pub trait Manager {
    fn path(&self) -> PathResolver {
        PathResolver
    }
}

impl Manager for AppHandle {}

pub mod async_runtime {
    /// The web engine already runs away from the page in a worker, so this just does the work.
    pub async fn spawn_blocking<T>(work: impl FnOnce() -> T) -> Result<T, String> {
        Ok(work())
    }
}
