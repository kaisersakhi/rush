mod browser;
mod error;
mod metadata;
mod storage;
mod web_url;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            storage::load_library,
            storage::save_library,
            browser::open_link,
            metadata::fetch_metadata,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
