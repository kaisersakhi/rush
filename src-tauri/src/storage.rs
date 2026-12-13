//! The library is one JSON document owned by the frontend; Rust only stores it.

use std::{fs, io::ErrorKind, path::PathBuf};

use tauri::{AppHandle, Manager};

use crate::error::Result;

const FILE_NAME: &str = "library.json";

fn library_path(app: &AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_data_dir()?;
    fs::create_dir_all(&dir)?;
    Ok(dir.join(FILE_NAME))
}

#[tauri::command]
pub fn load_library(app: AppHandle) -> Result<Option<String>> {
    match fs::read_to_string(library_path(&app)?) {
        Ok(json) => Ok(Some(json)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.into()),
    }
}

/// Writes to a temporary file first so a crash mid-write never corrupts the library.
#[tauri::command]
pub fn save_library(app: AppHandle, data: String) -> Result<()> {
    let path = library_path(&app)?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, data)?;
    fs::rename(&tmp, &path)?;
    Ok(())
}
