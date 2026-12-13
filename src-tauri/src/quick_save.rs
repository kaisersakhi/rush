//! The quick-save panel: a small floating window that opens over the browser
//! when a capture shortcut is pressed, so the page can go into a folder.
//!
//! It is created hidden at startup and reused. The panel reads folders from the
//! saved library and hands its choice back through [`quick_save`], which queues
//! it for the main window like any other capture.

use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::capture::{self, Capture};
use crate::error::Result;

pub const LABEL: &str = "quick-save";

#[derive(Default)]
pub struct Panel(Mutex<PanelState>);

#[derive(Default)]
struct PanelState {
    request: Option<Capture>,
    /// Whether Rush was in front when the panel opened. If not, closing the
    /// panel hides Rush again so the browser comes back to the front.
    rush_was_active: bool,
}

pub fn create(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("quick-save.html".into()))
        .title("Save page")
        .inner_size(460.0, 400.0)
        .resizable(false)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .center();
    #[cfg(target_os = "macos")]
    let builder = builder.transparent(true);
    builder.build()
}

/// Shows the panel for a page the shortcut found.
pub fn open(app: &AppHandle, capture: Capture) {
    let rush_was_active = app
        .get_webview_window("main")
        .and_then(|w| w.is_focused().ok())
        .unwrap_or(false);
    *app.state::<Panel>().0.lock().unwrap() = PanelState {
        request: Some(capture),
        rush_was_active,
    };
    let Some(panel) = app.get_webview_window(LABEL) else {
        return;
    };
    let _ = panel.emit_to(LABEL, "quick-save", ());
    let _ = panel.center();
    let _ = panel.show();
    let _ = panel.set_focus();
}

/// The page the panel was opened for.
#[tauri::command]
pub fn quick_save_request(panel: State<Panel>) -> Option<Capture> {
    panel.0.lock().unwrap().request.clone()
}

/// Saves what the panel chose and closes it.
#[tauri::command]
pub fn quick_save(app: AppHandle, capture: Capture) -> Result<()> {
    capture::queue(&app, capture);
    close_panel(app)
}

/// Closes the panel. When it opened over another app, that app returns to the front.
#[tauri::command]
pub fn close_panel(app: AppHandle) -> Result<()> {
    let rush_was_active = {
        let panel = app.state::<Panel>();
        let mut state = panel.0.lock().unwrap();
        state.request = None;
        state.rush_was_active
    };
    if let Some(panel) = app.get_webview_window(LABEL) {
        panel.hide()?;
    }
    #[cfg(target_os = "macos")]
    if !rush_was_active {
        app.hide()?;
    }
    #[cfg(not(target_os = "macos"))]
    let _ = rush_was_active;
    Ok(())
}
