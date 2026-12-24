//! The few system calls that the web version, compiled to WebAssembly, has to do without.
use std::io;
use std::path::{Path, PathBuf};

#[cfg(not(target_family = "wasm"))]
pub fn canonicalize(path: impl AsRef<Path>) -> io::Result<PathBuf> {
    std::fs::canonicalize(path)
}

/// The web version's disk has no links, so tidying the path and checking that it exists is enough.
#[cfg(target_family = "wasm")]
pub fn canonicalize(path: impl AsRef<Path>) -> io::Result<PathBuf> {
    use std::path::Component;
    let mut clean = PathBuf::from("/");
    for part in path.as_ref().components() {
        match part {
            Component::Normal(name) => clean.push(name),
            Component::ParentDir => {
                clean.pop();
            }
            _ => {}
        }
    }
    std::fs::metadata(&clean).map(|_| clean)
}

pub fn process_id() -> u32 {
    #[cfg(not(target_family = "wasm"))]
    return std::process::id();
    #[cfg(target_family = "wasm")]
    return 1;
}
