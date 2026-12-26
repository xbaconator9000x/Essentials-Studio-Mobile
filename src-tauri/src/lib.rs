pub mod commands;
pub mod marshal;
pub mod models;
pub(crate) mod platform;

use commands::*;
use std::sync::Mutex;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Mutex::new(AudioHandle::new()))
        .invoke_handler(tauri::generate_handler![
            open_project,
            begin_project_archive_import,
            append_project_archive_chunk,
            finish_project_archive_import,
            abort_project_archive_import,
            import_project_archive_from_document,
            discard_failed_project_import,
            list_stored_projects,
            delete_stored_project,
            list_plugins,
            inspect_plugin_archive,
            install_plugin_archive,
            set_plugin_enabled,
            remove_plugin,
            list_save_points,
            create_save_point,
            keep_save_point,
            compare_save_point,
            restore_save_point,
            delete_save_point,
            begin_project_archive_export,
            read_project_archive_export_chunk,
            save_project_archive_to_document,
            discard_incomplete_project_archive_document,
            discard_project_archive_export,
            read_private_project_image,
            save_private_project_sprite,
            import_private_project_sprite,
            begin_sprite_png_export,
            begin_text_export,
            save_staged_export_to_document,
            discard_staged_export,
            load_map,
            load_tileset,
            get_asset_path,
            list_asset_files,
            load_event,
            save_event,
            save_events,
            create_event,
            delete_event,
            save_map,
            get_map_properties,
            save_map_properties,
            create_map,
            delete_map,
            rename_map,
            list_tileset_names,
            preview_audio,
            read_project_audio,
            read_project_graphic,
            stop_audio,
            is_audio_playing,
            load_script_list,
            load_script_source,
            save_all_scripts,
            create_script,
            delete_script,
            load_database,
            save_database,
            load_system,
            save_system,
            launch_game,
            list_pbs_files,
            load_pbs_file,
            save_pbs_file,
            asset_exists,
            read_raw_pbs_file,
            write_raw_pbs_file,
            load_map_events,
            load_all_script_sources,
            rename_record_assets,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
