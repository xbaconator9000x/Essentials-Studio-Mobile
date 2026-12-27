//! Loopback-only browser development bridge. Never expose this server on a network.
//! Reuses the editor's native Rust project/PBS/Marshal commands; no alternate serializer.
//! A selected, extracted project root is the ONLY accessible project directory.
use base64::{engine::general_purpose::STANDARD, Engine as _};
use essentials_studio_lib::commands::{assets, database, pbs, project, project_archive, references, scripts};
use serde::{de::DeserializeOwned, Serialize};
use serde_json::{json, Value};
use std::{
    env, fs,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    path::{Path, PathBuf},
    time::Duration,
};

const MAX_REQUEST: usize = 16 * 1024 * 1024;
const MAX_HEADERS: usize = 16 * 1024;
const MAX_IMAGE: u64 = 32 * 1024 * 1024;

fn required<T: DeserializeOwned>(args: &Value, key: &str) -> Result<T, String> {
    serde_json::from_value(
        args.get(key)
            .cloned()
            .ok_or_else(|| format!("Missing argument: {key}"))?,
    )
    .map_err(|e| format!("Invalid {key}: {e}"))
}

fn serial<T: Serialize>(result: Result<T, String>) -> Result<Value, String> {
    result.and_then(|v| serde_json::to_value(v).map_err(|e| e.to_string()))
}

fn inside(root: &Path, relative: &Path) -> Result<PathBuf, String> {
    let canonical = fs::canonicalize(root.join(relative))
        .map_err(|e| format!("Project file unavailable: {e}"))?;
    if !canonical.starts_with(root) {
        return Err("Project file escapes the selected project root".into());
    }
    Ok(canonical)
}

fn scoped_project(args: &Value, root: &Path) -> Result<String, String> {
    let supplied: String = args
        .get("projectPath")
        .or_else(|| args.get("path"))
        .ok_or("Missing project path")
        .and_then(|v| v.as_str().ok_or("Invalid project path"))?
        .to_owned();
    let actual = fs::canonicalize(&supplied).map_err(|e| e.to_string())?;
    if actual != root {
        return Err("Browser bridge only permits its explicitly selected project root".into());
    }
    Ok(root.to_string_lossy().into_owned())
}

fn map_file(root: &Path, id: i64) -> Result<(), String> {
    if !(1..=999).contains(&id) {
        return Err("Invalid XP map ID".into());
    }
    inside(root, Path::new(&format!("Data/Map{id:03}.rxdata")))?;
    Ok(())
}

/// Optional Essentials PBS files (e.g. pokemon_forms.txt) legitimately do
/// not exist. Read commands return empty data for those files, matching native
/// Tauri, but writes remain limited to existing, scoped project files.
fn pbs_file(root: &Path, filename: &str, require_existing: bool) -> Result<(), String> {
    if filename.is_empty()
        || !filename.ends_with(".txt")
        || !filename[..filename.len() - 4]
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | ' '))
    {
        return Err("Invalid PBS filename".into());
    }
    let directory = inside(root, Path::new("PBS"))?;
    let candidate = directory.join(filename);
    match fs::symlink_metadata(&candidate) {
        Ok(_) => {
            // Resolve symlinks, including a symlink to an outside file.
            // Broken links fail closed rather than masquerading as absent files.
            let resolved = fs::canonicalize(&candidate)
                .map_err(|e| format!("PBS file unavailable: {e}"))?;
            if !resolved.starts_with(root) || !resolved.is_file() {
                return Err("PBS file escapes the selected project root or is not a file".into());
            }
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound && !require_existing => {}
        Err(error) => return Err(format!("PBS file unavailable: {error}")),
    }
    Ok(())
}

fn image_data(root: &Path, asset_type: &str, name: &str) -> Result<String, String> {
    let asset_dir = match asset_type {
        "tileset" => "Tilesets",
        "autotile" => "Autotiles",
        "character" => "Characters",
        _ => return Err("Unsupported project image type".into()),
    };
    if name.is_empty() || name == "." || name.contains('/') || name.contains('\\')
        || name.contains("..") || name.chars().any(char::is_control)
    {
        return Err("Invalid project image request".into());
    }

    let relative_dir = Path::new("Graphics").join(asset_dir);
    // Canonicalize the directory too: an imported-project symlink must not
    // redirect a case-insensitive search outside the selected project.
    let directory = inside(root, &relative_dir)?;
    if !directory.is_dir() {
        return Err("Project graphics directory is not a directory".into());
    }
    let supported = [
        ("png", "image/png"), ("jpg", "image/jpeg"),
        ("jpeg", "image/jpeg"), ("gif", "image/gif"), ("bmp", "image/bmp"),
    ];
    let mut selected = None;
    // Preserve existing exact-name and extension precedence. A filesystem
    // error or unsafe symlink must fail closed, not trigger a mock image.
    for &(extension, mime) in &supported {
        let relative = relative_dir.join(format!("{name}.{extension}"));
        match fs::symlink_metadata(root.join(&relative)) {
            Ok(_) => {
                let file = inside(root, &relative)?;
                if !file.is_file() {
                    return Err("Project image is not a regular file".into());
                }
                selected = Some((file, mime));
                break;
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(format!("Project image unavailable: {error}")),
        }
    }
    // Real XP archives can differ in filename/extension case from the name
    // recorded in Tilesets.rxdata. Only use a fallback when exact lookup fails,
    // and reject ambiguous case-folded matches instead of choosing arbitrarily.
    if selected.is_none() {
        for entry in fs::read_dir(&directory).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let disk_name = entry.file_name();
            let Some(filename) = disk_name.to_str() else { continue };
            let disk_path = Path::new(filename);
            let Some(stem) = disk_path.file_stem().and_then(|s| s.to_str()) else { continue };
            if !stem.eq_ignore_ascii_case(name) { continue; }
            let Some(extension) = disk_path.extension().and_then(|s| s.to_str()) else { continue };
            let Some(&(_, mime)) = supported.iter()
                .find(|(ext, _)| ext.eq_ignore_ascii_case(extension)) else { continue };
            let file = inside(root, &relative_dir.join(filename))?;
            if !file.is_file() {
                return Err("Project image is not a regular file".into());
            }
            if selected.is_some() {
                return Err("Ambiguous case-insensitive project image filename".into());
            }
            selected = Some((file, mime));
        }
    }
    let (path, mime) = selected.ok_or("Project image not found")?;
    let size = fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if size > MAX_IMAGE {
        return Err("Project image exceeds the 32 MiB limit".into());
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

/// A deterministic-location, non-overwriting ZIP outside the editable project.
/// The user cannot supply an arbitrary output path through the HTTP bridge.
fn browser_export_destination(root: &Path) -> Result<PathBuf, String> {
    let parent = root.parent().ok_or("Project root has no export parent directory")?;
    let stem = root.file_name().and_then(|name| name.to_str()).unwrap_or("Essentials");
    let safe: String = stem.chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || *ch == '_' || *ch == '-')
        .take(48)
        .collect();
    let name = if safe.is_empty() { "Essentials" } else { &safe };
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| format!("System clock unavailable: {e}"))?
        .as_nanos();
    Ok(parent.join(format!("{name}-edited-{}-{stamp}.zip", std::process::id())))
}

async fn dispatch(command: &str, args: &Value, root: &Path) -> Result<Value, String> {
    if command == "project_root" {
        return Ok(json!(root.to_string_lossy().to_string()));
    }
    let path = scoped_project(args, root)?;
    match command {
        "export_browser_project_archive" => {
            // The selected project root has already been validated by scoped_project.
            // Never accept a browser-supplied destination, overwrite an existing
            // archive or include the exported ZIP inside its own project.
            let destination = browser_export_destination(root)?;
            let output = destination.clone();
            let selected_project = PathBuf::from(path);
            let size = tokio::task::spawn_blocking(move || {
                project_archive::export_archive_to_new_file(&selected_project, &output)
            }).await.map_err(|e| format!("ZIP export worker failed: {e}"))??;
            Ok(json!({"path": destination.to_string_lossy(), "size": size}))
        }
        "open_project" => {
            for f in ["Game.rxproj", "Data/MapInfos.rxdata", "Data/System.rxdata", "Data/Tilesets.rxdata"] {
                inside(root, Path::new(f))?;
            }
            serial(project::open_project(path).await)
        }
        "load_map" => {
            let id: i64 = required(args, "mapId")?;
            map_file(root, id)?;
            serial(project::load_map(path, id).await)
        }
        "save_map" => {
            let id: i64 = required(args, "mapId")?;
            map_file(root, id)?;
            serial(project::save_map(
                path, id, required(args, "tiles")?,
                required(args, "width")?, required(args, "height")?,
            ).await)
        }
        "load_tileset" => {
            inside(root, Path::new("Data/Tilesets.rxdata"))?;
            serial(project::load_tileset(path, required(args, "tilesetId")?).await)
        }
        "load_event" => {
            let id: i64 = required(args, "mapId")?;
            map_file(root, id)?;
            serial(project::load_event(path, id, required(args, "eventId")?).await)
        }
        "load_map_events" => {
            let id: i64 = required(args, "mapId")?;
            map_file(root, id)?;
            serial(references::load_map_events(path, id).await)
        }
        "load_all_script_sources" => {
            inside(root, Path::new("Data/Scripts.rxdata"))?;
            serial(scripts::load_all_script_sources(path).await)
        }
        "rename_record_assets" => serial(references::rename_record_assets(
            path, required(args, "kind")?, required(args, "from")?,
            required(args, "to")?, required(args, "apply")?,
        ).await),
        "save_event" => {
            let id: i64 = required(args, "mapId")?;
            map_file(root, id)?;
            serial(project::save_event(path, id, required(args, "event")?).await)
        }
        "get_map_properties" => {
            let id: i64 = required(args, "mapId")?;
            map_file(root, id)?;
            serial(project::get_map_properties(path, id).await)
        }
        "list_tileset_names" => {
            inside(root, Path::new("Data/Tilesets.rxdata"))?;
            serial(project::list_tileset_names(path).await)
        }
        "load_system" => {
            inside(root, Path::new("Data/System.rxdata"))?;
            serial(database::load_system(path).await)
        }
        "load_database" => {
            let filename: String = required(args, "filename")?;
            if filename.contains('/') || filename.contains('\\') || !filename.ends_with(".rxdata") {
                return Err("Invalid database filename".into());
            }
            inside(root, Path::new("Data").join(&filename).as_path())?;
            serial(database::load_database(path, filename).await)
        }
        "save_database" => {
            let filename: String = required(args, "filename")?;
            if filename.contains('/') || filename.contains('\\') || !filename.ends_with(".rxdata") {
                return Err("Invalid database filename".into());
            }
            inside(root, Path::new("Data").join(&filename).as_path())?;
            serial(database::save_database(path, filename, required(args, "data")?).await)
        }
        "load_script_list" => {
            inside(root, Path::new("Data/Scripts.rxdata"))?;
            serial(scripts::load_script_list(path).await)
        }
        "load_script_source" => {
            inside(root, Path::new("Data/Scripts.rxdata"))?;
            serial(scripts::load_script_source(path, required(args, "scriptId")?).await)
        }
        "list_pbs_files" => {
            inside(root, Path::new("PBS"))?;
            serial(pbs::list_pbs_files(path).await)
        }
        "load_pbs_file" => {
            let name: String = required(args, "filename")?;
            pbs_file(root, &name, false)?;
            serial(pbs::load_pbs_file(path, name).await)
        }
        "save_pbs_file" => {
            let name: String = required(args, "filename")?;
            pbs_file(root, &name, true)?;
            serial(pbs::save_pbs_file(path, name, required(args, "sections")?).await)
        }
        "read_raw_pbs_file" => {
            let name: String = required(args, "filename")?;
            pbs_file(root, &name, false)?;
            serial(pbs::read_raw_pbs_file(path, name).await)
        }
        "write_raw_pbs_file" => {
            let name: String = required(args, "filename")?;
            pbs_file(root, &name, true)?;
            serial(pbs::write_raw_pbs_file(path, name, required(args, "content")?).await)
        }
        "list_asset_files" => {
            let asset_type: String = required(args, "assetType")?;
            if !matches!(asset_type.as_str(), "tileset" | "autotile" | "character") {
                return Err("Unsupported asset directory".into());
            }
            let dir = match asset_type.as_str() { "tileset" => "Tilesets", "autotile" => "Autotiles", _ => "Characters" };
            if root.join("Graphics").join(dir).exists() {
                inside(root, Path::new("Graphics").join(dir).as_path())?;
            }
            serial(project::list_asset_files(path, asset_type).await)
        }
        "list_assets" => serial(assets::list_assets(path).await),
        "write_asset" => serial(assets::write_asset(path, required(args, "path")?, required(args, "data")?, required(args, "replace")?).await),
        "read_project_graphic" => serial(project_archive::read_project_graphic(path, required(args, "path")?).await),
        "read_private_project_image" => {
            let kind: String = required(args, "assetType")?;
            let name: String = required(args, "assetName")?;
            Ok(json!(image_data(root, &kind, &name)?))
        }
        "get_asset_path" => {
            // The browser cannot use native filesystem paths. Return a scoped
            // data URL that existing image controls can render directly.
            let kind: String = required(args, "assetType")?;
            let name: String = required(args, "assetName")?;
            Ok(json!(image_data(root, &kind, &name)?))
        }
        "save_private_project_sprite" => {
            let project = PathBuf::from(path);
            let source_name: String = required(args, "sourceName")?;
            let target_name: String = required(args, "targetName")?;
            let mode: String = required(args, "mode")?;
            let image_data: String = required(args, "imageData")?;
            let saved_name = tokio::task::spawn_blocking(move || {
                project_archive::save_project_sprite(
                    &project,
                    &source_name,
                    &target_name,
                    &mode,
                    &image_data,
                )
            })
            .await
            .map_err(|e| format!("Sprite save worker failed: {e}"))??;
            Ok(json!(saved_name))
        }
        "import_private_project_sprite" => {
            let project = PathBuf::from(path);
            let target_name: String = required(args, "targetName")?;
            let image_data: String = required(args, "imageData")?;
            let saved_name = tokio::task::spawn_blocking(move || {
                project_archive::import_project_sprite(&project, &target_name, &image_data)
            })
            .await
            .map_err(|e| format!("Sprite import worker failed: {e}"))??;
            Ok(json!(saved_name))
        }
        _ => Err(format!(
            "Browser bridge does not support {command}. Use native Tauri for ZIP import/export or other operations."
        )),
    }
}

fn http_response(stream: &mut TcpStream, status: &str, body: Value) {
    let payload = body.to_string();
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}",
        payload.len(), payload
    );
    let _ = stream.write_all(response.as_bytes());
}

fn handle(mut stream: TcpStream, token: &str, root: &Path, rt: &tokio::runtime::Runtime) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(15)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(15)));
    let result: Result<Value, String> = (|| {
        let mut data = Vec::new();
        let mut chunk = [0u8; 8192];
        let header_end = loop {
            let n = stream.read(&mut chunk).map_err(|e| e.to_string())?;
            if n == 0 { return Err("Incomplete HTTP request".into()); }
            data.extend_from_slice(&chunk[..n]);
            if let Some(pos) = data.windows(4).position(|w| w == b"\r\n\r\n") {
                break pos + 4;
            }
            if data.len() > MAX_HEADERS { return Err("HTTP headers too large".into()); }
        };
        if header_end > MAX_HEADERS { return Err("HTTP headers too large".into()); }
        let headers = std::str::from_utf8(&data[..header_end]).map_err(|e| e.to_string())?;
        let mut lines = headers.split("\r\n");
        if lines.next() != Some("POST /invoke HTTP/1.1") {
            return Err("Only POST /invoke is supported".into());
        }
        let mut authorization = None;
        let mut origin = None;
        let mut content_type = None;
        let mut client = None;
        let mut length = None;
        let mut host = None;
        for line in lines {
            if let Some((key, value)) = line.split_once(':') {
                let key = key.trim().to_ascii_lowercase();
                let value = value.trim();
                match key.as_str() {
                    "authorization" => authorization = Some(value),
                    "origin" => origin = Some(value),
                    "content-type" => content_type = Some(value),
                    "x-essentials-client" => client = Some(value),
                    "content-length" => length = value.parse::<usize>().ok(),
                    "host" => host = Some(value),
                    "transfer-encoding" => return Err("Chunked requests are not supported".into()),
                    _ => {}
                }
            }
        }
        if authorization != Some(format!("Bearer {token}").as_str())
            || origin != Some("http://127.0.0.1:5173")
            || host != Some("127.0.0.1:5174")
            || client != Some("browser-dev")
            || content_type != Some("application/json")
        {
            return Err("Browser bridge request failed origin or authentication checks".into());
        }
        let size = length.ok_or("Missing Content-Length")?;
        if size > MAX_REQUEST { return Err("Request exceeds 16 MiB".into()); }
        if data.len() > header_end + size { return Err("Unexpected trailing HTTP bytes".into()); }
        while data.len() - header_end < size {
            let remaining = size - (data.len() - header_end);
            let take = remaining.min(chunk.len());
            let n = stream.read(&mut chunk[..take]).map_err(|e| e.to_string())?;
            if n == 0 { return Err("Truncated request body".into()); }
            data.extend_from_slice(&chunk[..n]);
        }
        let request: Value = serde_json::from_slice(&data[header_end..])
            .map_err(|e| format!("Invalid JSON: {e}"))?;
        let cmd = request.get("command").and_then(Value::as_str).ok_or("Missing command")?;
        let args = request.get("args").unwrap_or(&Value::Null);
        rt.block_on(dispatch(cmd, args, root))
    })();
    match result {
        Ok(value) => http_response(&mut stream, "200 OK", json!({"ok":true,"result":value})),
        Err(error) => http_response(&mut stream, "400 Bad Request", json!({"ok":false,"error":error})),
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let root = env::var("ESSENTIALS_BROWSER_PROJECT_ROOT")
        .map_err(|_| "Set ESSENTIALS_BROWSER_PROJECT_ROOT to an extracted, disposable RMXP project")?;
    let root = fs::canonicalize(root)?;
    if !root.is_dir() { return Err("Project root must be a directory".into()); }
    for file in ["Game.rxproj", "Data/MapInfos.rxdata", "Data/System.rxdata", "Data/Tilesets.rxdata"] {
        inside(&root, Path::new(file))?;
    }
    let token = env::var("ESSENTIALS_BROWSER_TOKEN")
        .map_err(|_| "Missing ephemeral browser token")?;
    if token.len() < 32 { return Err("Browser token is too short".into()); }
    let rt = tokio::runtime::Builder::new_current_thread().enable_all().build()?;
    let listener = TcpListener::bind("127.0.0.1:5174")?;
    println!("Browser bridge ready on 127.0.0.1:5174 (selected root only)");
    for stream in listener.incoming() {
        match stream {
            Ok(stream) => handle(stream, &token, &root, &rt),
            Err(e) => eprintln!("Browser bridge connection error: {e}"),
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn browser_export_path_is_a_sibling_not_inside_project() {
        let root = std::env::temp_dir().join("synthetic-project");
        let output = browser_export_destination(&root).unwrap();
        assert_eq!(output.parent(), root.parent());
        assert_eq!(output.extension().and_then(|e| e.to_str()), Some("zip"));
        assert!(!output.starts_with(&root));
        assert!(output.file_name().unwrap().to_string_lossy().starts_with("synthetic-project-edited-"));
    }

    #[test]
    fn browser_export_rejects_a_different_project_path() {
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let root = fs::canonicalize(std::env::temp_dir()).unwrap();
        let outside = root.parent().unwrap().to_string_lossy().to_string();
        let args = json!({"projectPath": outside, "destination": "/tmp/overwrite.zip"});
        assert!(rt.block_on(dispatch("export_browser_project_archive", &args, &root)).is_err());
    }

    #[test]
    fn rejects_unsupported_commands() {
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let root = std::fs::canonicalize(std::env::temp_dir()).unwrap();
        let args = json!({"projectPath":root.to_string_lossy()});
        let result = rt.block_on(dispatch("begin_project_archive_export", &args, &root));
        assert!(result.unwrap_err().contains("does not support"));
    }
    #[test]
    fn only_selected_project_root_is_accepted() {
        let root = std::fs::canonicalize(std::env::temp_dir()).unwrap();
        let outside = root.parent().unwrap();
        assert!(scoped_project(&json!({ "projectPath": outside.to_string_lossy() }), &root).is_err());
        assert!(scoped_project(&json!({ "projectPath": root.to_string_lossy() }), &root).is_ok());
    }

    #[test]
    fn loopback_http_requires_token_and_exact_origin() {
        use std::net::Shutdown;
        fn request(token: &str, origin: &str) -> String {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let address = listener.local_addr().unwrap();
            let root = std::fs::canonicalize(std::env::temp_dir()).unwrap();
            let worker = std::thread::spawn(move || {
                let (stream, _) = listener.accept().unwrap();
                let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
                handle(stream, &"a".repeat(64), &root, &rt);
            });
            let body = r#"{"command":"project_root","args":{}}"#;
            let wire = format!(
                "POST /invoke HTTP/1.1\r\nHost: 127.0.0.1:5174\r\nOrigin: {origin}\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nX-Essentials-Client: browser-dev\r\nContent-Length: {}\r\n\r\n{body}",
                body.len()
            );
            let mut client = TcpStream::connect(address).unwrap();
            client.write_all(wire.as_bytes()).unwrap();
            client.shutdown(Shutdown::Write).unwrap();
            let mut response = String::new();
            client.read_to_string(&mut response).unwrap();
            worker.join().unwrap();
            response
        }
        assert!(request(&"a".repeat(64), "http://127.0.0.1:5173").contains("\"ok\":true"));
        assert!(request("wrong", "http://127.0.0.1:5173").contains("\"ok\":false"));
        assert!(request(&"a".repeat(64), "http://evil.example").contains("\"ok\":false"));
    }

    #[test]
    fn optional_pbs_reads_match_native_without_permitting_new_writes() {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let base = std::env::temp_dir().join(format!("essentials-pbs-{}-{nonce}", std::process::id()));
        let project = base.join("project");
        fs::create_dir_all(project.join("PBS")).unwrap();
        let root = fs::canonicalize(&project).unwrap();
        assert!(pbs_file(&root, "pokemon_forms.txt", false).is_ok());
        assert!(pbs_file(&root, "pokemon_forms.txt", true).is_err());
        assert!(pbs_file(&root, "../outside.txt", false).is_err());
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let args = json!({"projectPath": root.to_string_lossy(), "filename": "pokemon_forms.txt"});
        assert_eq!(rt.block_on(dispatch("load_pbs_file", &args, &root)).unwrap(), json!([]));
        assert!(rt.block_on(dispatch("save_pbs_file", &json!({
            "projectPath": root.to_string_lossy(), "filename": "pokemon_forms.txt", "sections": []
        }), &root)).is_err());
        assert!(!root.join("PBS/pokemon_forms.txt").exists());
        fs::remove_dir_all(base).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn optional_pbs_reads_reject_outside_and_dangling_symlinks() {
        use std::os::unix::fs::symlink;
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let base = std::env::temp_dir().join(format!("essentials-pbs-link-{}-{nonce}", std::process::id()));
        let project = base.join("project");
        fs::create_dir_all(project.join("PBS")).unwrap();
        fs::write(base.join("outside.txt"), "secret").unwrap();
        symlink(base.join("outside.txt"), project.join("PBS/pokemon_forms.txt")).unwrap();
        let root = fs::canonicalize(&project).unwrap();
        assert!(pbs_file(&root, "pokemon_forms.txt", false).is_err());
        fs::remove_file(project.join("PBS/pokemon_forms.txt")).unwrap();
        symlink(base.join("missing.txt"), project.join("PBS/pokemon_forms.txt")).unwrap();
        assert!(pbs_file(&root, "pokemon_forms.txt", false).is_err());
        fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn browser_graphics_resolve_case_mismatched_xp_filenames() {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let base = std::env::temp_dir().join(format!("essentials-browser-image-{}-{nonce}", std::process::id()));
        let project = base.join("project");
        fs::create_dir_all(project.join("Graphics/Tilesets")).unwrap();
        fs::write(project.join("Graphics/Tilesets/Forest.PNG"), b"synthetic-png").unwrap();
        let root = fs::canonicalize(&project).unwrap();
        let url = image_data(&root, "tileset", "forest").unwrap();
        assert_eq!(url, "data:image/png;base64,c3ludGhldGljLXBuZw==");
        assert!(image_data(&root, "tileset", "../forest").is_err());
        fs::write(project.join("Graphics/Tilesets/FOREST.png"), b"ambiguous").unwrap();
        assert!(image_data(&root, "tileset", "forest").unwrap_err().contains("Ambiguous"));
        fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn sprite_save_uses_selected_project_and_rejects_unscoped_paths() {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let base = std::env::temp_dir().join(format!("essentials-browser-sprite-{}-{nonce}", std::process::id()));
        let project = base.join("project");
        fs::create_dir_all(project.join("Graphics/Characters")).unwrap();
        fs::write(project.join("Game.rxproj"), b"fixture").unwrap();
        let root = fs::canonicalize(&project).unwrap();

        let mut png = std::io::Cursor::new(Vec::new());
        image::RgbaImage::from_pixel(2, 2, image::Rgba([1, 2, 3, 255]))
            .write_to(&mut png, image::ImageFormat::Png).unwrap();
        let image_data = format!(
            "data:image/png;base64,{}",
            STANDARD.encode(png.into_inner())
        );
        let args = json!({
            "projectPath": root.to_string_lossy(),
            "sourceName": "",
            "targetName": "Imported_Sprite",
            "mode": "copy",
            "imageData": image_data,
        });
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        assert_eq!(
            rt.block_on(dispatch("save_private_project_sprite", &args, &root)).unwrap(),
            json!("Imported_Sprite")
        );
        let saved = image::open(project.join("Graphics/Characters/Imported_Sprite.png")).unwrap();
        assert_eq!(saved.to_rgba8().get_pixel(0, 0).0, [1, 2, 3, 255]);

        let import_args = json!({
            "projectPath": root.to_string_lossy(),
            "targetName": "Picker_Import",
            "imageData": args["imageData"],
        });
        assert_eq!(
            rt.block_on(dispatch("import_private_project_sprite", &import_args, &root)).unwrap(),
            json!("Picker_Import")
        );
        assert!(project.join("Graphics/Characters/Picker_Import.png").is_file());
        assert!(rt
            .block_on(dispatch("import_private_project_sprite", &import_args, &root))
            .is_err());

        let outside_args = json!({
            "projectPath": base.to_string_lossy(),
            "targetName": "Escaped",
            "imageData": args["imageData"],
        });
        assert!(rt
            .block_on(dispatch("import_private_project_sprite", &outside_args, &root))
            .is_err());
        assert!(!base.join("Graphics/Characters/Escaped.png").exists());
        fs::remove_dir_all(base).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn browser_graphics_reject_outside_symlinks_even_on_case_fallback() {
        use std::os::unix::fs::symlink;
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let base = std::env::temp_dir().join(format!("essentials-browser-image-link-{}-{nonce}", std::process::id()));
        let project = base.join("project");
        fs::create_dir_all(project.join("Graphics/Tilesets")).unwrap();
        fs::write(base.join("secret.PNG"), b"outside").unwrap();
        symlink(base.join("secret.PNG"), project.join("Graphics/Tilesets/Forest.PNG")).unwrap();
        let root = fs::canonicalize(&project).unwrap();
        assert!(image_data(&root, "tileset", "forest").is_err());
        fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn rejects_invalid_asset_names() {
        let root = std::env::temp_dir();
        assert!(image_data(&root, "Tilesets", "../../secrets").is_err());
        assert!(image_data(&root, "Scripts", "test").is_err());
    }
}
