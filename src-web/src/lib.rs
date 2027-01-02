//! Runs the editor's commands inside a web page. The page's worker passes one JSON
//! request at a time to [`web_invoke`] and provides the file system (see src/web/wasi.ts).
#![allow(dead_code)]

#[path = "../../src-tauri/src/marshal/mod.rs"]
pub mod marshal;
#[path = "../../src-tauri/src/models/mod.rs"]
pub mod models;
#[path = "../../src-tauri/src/platform.rs"]
mod platform;

pub mod commands;

use commands::{database::*, pbs::*, project::*, project_archive::*, assets::*, battle_animations::*, effects::*, playtest::*, plugins::*, references::*, save_points::*, scripts::*, todo::*};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use std::future::Future;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

/// Nothing here ever waits on anything, so each command finishes on its first poll.
fn finish<T>(future: impl Future<Output = T>) -> T {
    let mut future = pin!(future);
    match future.as_mut().poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(value) => value,
        Poll::Pending => unreachable!("a command waited for something"),
    }
}

/// Tauri sends `map_id` from the page as `mapId`.
fn argument<T: DeserializeOwned>(args: &mut Value, name: &str) -> Result<T, String> {
    let mut key = String::with_capacity(name.len());
    let mut upper = false;
    for letter in name.chars() {
        match letter {
            '_' => upper = true,
            _ if upper => {
                key.push(letter.to_ascii_uppercase());
                upper = false;
            }
            _ => key.push(letter),
        }
    }
    let value = args.get_mut(&key).map(Value::take).unwrap_or(Value::Null);
    serde_json::from_value(value).map_err(|error| format!("Invalid argument {key}: {error}"))
}

macro_rules! commands {
    ($command:expr, $args:expr; { $($name:ident($($arg:ident),*);)* } with app { $($app:ident($($app_arg:ident),*);)* }) => {
        match $command {
            $(stringify!($name) => {
                $(let $arg = argument(&mut $args, stringify!($arg))?;)*
                serde_json::to_value(finish($name($($arg),*))?).map_err(|e| e.to_string())
            })*
            $(stringify!($app) => {
                $(let $app_arg = argument(&mut $args, stringify!($app_arg))?;)*
                serde_json::to_value(finish($app(tauri::AppHandle, $($app_arg),*))?).map_err(|e| e.to_string())
            })*
            other => Err(format!("The web version does not support {other}")),
        }
    };
}

fn run(command: &str, mut args: Value) -> Result<Value, String> {
    commands!(command, args; {
        open_project(path);
        load_map(project_path, map_id);
        load_tileset(project_path, tileset_id);
        get_asset_path(project_path, asset_type, asset_name);
        list_asset_files(project_path, asset_type);
        load_event(project_path, map_id, event_id);
        save_event(project_path, map_id, event);
        save_events(project_path, map_id, events);
        create_event(project_path, map_id, x, y);
        delete_event(project_path, map_id, event_id);
        save_map(project_path, map_id, tiles, width, height);
        get_map_properties(project_path, map_id);
        save_map_properties(project_path, props);
        create_map(project_path, name, parent_id, width, height, tileset_id);
        delete_map(project_path, map_id);
        rename_map(project_path, map_id, new_name);
        list_tileset_names(project_path);
        load_script_list(project_path);
        load_script_source(project_path, script_id);
        save_all_scripts(project_path, scripts);
        create_script(project_path, title, after_id);
        delete_script(project_path, script_id);
        load_database(project_path, filename);
        save_database(project_path, filename, data);
        load_system(project_path);
        save_system(project_path, data);
        list_pbs_files(project_path);
        load_pbs_file(project_path, filename);
        save_pbs_file(project_path, filename, sections);
        asset_exists(path);
        read_raw_pbs_file(project_path, filename);
        write_raw_pbs_file(project_path, filename, content);
        load_map_events(project_path, map_id);
        load_all_script_sources(project_path);
        read_project_graphic(project_path, path);
        read_project_audio(project_path, asset_type, asset_name);
        rename_record_assets(project_path, kind, from, to, apply);
        list_assets(project_path);
        take_import_leftovers();
        rename_asset(project_path, path, name);
        rename_game(project_path, title);
        read_battle_animations(project_path);
        read_todo_list(project_path);
        write_todo_list(project_path, text);
        write_battle_animation(project_path, path, text);
        write_asset(project_path, path, data, replace);
        delete_asset(project_path, path);
        list_fonts(project_path);
        read_effects(project_path);
        write_effects(project_path, script);
        list_plugins(project_path);
        set_plugin_enabled(project_path, folder, enabled);
        } with app {
        begin_project_archive_import();
        append_project_archive_chunk(import_id, expected_offset, chunk_base64);
        inspect_plugin_archive(project_path, import_id, archive_name);
        install_plugin_archive(project_path, import_id, archive_name, replace);
        remove_plugin(project_path, folder);
        finish_project_archive_import(import_id);
        abort_project_archive_import(import_id);
        discard_failed_project_import(project_path);
        list_stored_projects();
        delete_stored_project(project_path);
        list_save_points(project_path);
        create_save_point(project_path, name);
        keep_save_point(project_path);
        compare_save_point(project_path, id);
        restore_save_point(project_path, id);
        delete_save_point(project_path, id);
        begin_project_archive_export(project_path);
        begin_playtest_export(project_path, start);
        discard_project_archive_export(export_id);
        read_private_project_image(project_path, asset_type, asset_name);
        save_private_project_sprite(project_path, source_name, target_name, mode, image_data);
        import_private_project_sprite(project_path, target_name, image_data);
    })
}

#[no_mangle]
pub extern "C" fn web_alloc(length: usize) -> *mut u8 {
    Box::leak(vec![0u8; length].into_boxed_slice()).as_mut_ptr()
}

/// # Safety
/// `pointer` must come from [`web_alloc`] with this `length`, or point at a reply of
/// [`web_invoke`] with `length` counting its four-byte prefix. It must not be used again.
#[no_mangle]
pub unsafe extern "C" fn web_free(pointer: *mut u8, length: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(pointer, length)));
}

/// Takes `{"command", "args"}` and returns a four-byte length followed by
/// `{"ok": …}` or `{"error": "…"}`. It frees the request.
///
/// # Safety
/// `pointer` must come from [`web_alloc`] with this `length`.
#[no_mangle]
pub unsafe extern "C" fn web_invoke(pointer: *mut u8, length: usize) -> *mut u8 {
    let request = Box::from_raw(std::ptr::slice_from_raw_parts_mut(pointer, length));
    let result = serde_json::from_slice::<Value>(&request)
        .map_err(|error| format!("Invalid request: {error}"))
        .and_then(|mut request| {
            let args = request.get_mut("args").map(Value::take).unwrap_or(Value::Null);
            run(request["command"].as_str().unwrap_or_default(), args)
        });
    let reply = match result {
        Ok(value) => json!({ "ok": value }),
        Err(error) => json!({ "error": error }),
    }
    .to_string();
    let mut bytes = Vec::with_capacity(reply.len() + 4);
    bytes.extend_from_slice(&(reply.len() as u32).to_le_bytes());
    bytes.extend_from_slice(reply.as_bytes());
    Box::leak(bytes.into_boxed_slice()).as_mut_ptr()
}
