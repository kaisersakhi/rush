use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

use crate::{error::Result, web_url};

/// Opens a saved link in the default browser. Only http(s) URLs are allowed.
#[tauri::command]
pub fn open_link(app: AppHandle, url: String) -> Result<()> {
    let url = web_url::parse(&url)?;
    app.opener().open_url(url.as_str(), None::<&str>)?;
    Ok(())
}
