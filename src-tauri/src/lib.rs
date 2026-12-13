#[cfg(target_os = "macos")]
mod active_tab;
mod backup;
mod browser;
mod capture;
mod error;
mod metadata;
mod quick_save;
mod storage;
mod web_url;

#[cfg(any(windows, target_os = "linux"))]
use tauri::Manager;
use tauri_plugin_deep_link::DeepLinkExt;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Windows and Linux start a second copy of the app for each rush:// link.
    // It passes the link to this one and quits. Must be the first plugin.
    #[cfg(any(windows, target_os = "linux"))]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }));
    }

    #[cfg(target_os = "macos")]
    {
        builder = builder.plugin(capture::shortcuts::plugin());
    }

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_notification::init())
        .manage(capture::Pending::default())
        .manage(quick_save::Panel::default())
        .setup(|app| {
            quick_save::create(app.handle())?;
            let handle = app.handle().clone();
            app.deep_link()
                .on_open_url(move |event| capture::handle_links(&handle, event.urls()));

            #[cfg(any(windows, target_os = "linux"))]
            {
                // Installed builds register the scheme; this covers `cargo tauri dev`.
                let _ = app.deep_link().register_all();
                // A link that started the app arrives as an argument, not an event.
                if let Ok(Some(urls)) = app.deep_link().get_current() {
                    capture::handle_links(app.handle(), urls);
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage::load_library,
            storage::save_library,
            browser::open_link,
            metadata::fetch_metadata,
            capture::take_captures,
            backup::backup_status,
            backup::backup_connect,
            backup::backup_disconnect,
            backup::backup_list,
            backup::backup_now,
            backup::backup_download,
            quick_save::quick_save_request,
            quick_save::quick_save,
            quick_save::close_panel,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
