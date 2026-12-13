//! Where backups go. The connection details live in `backup.json` next to the
//! library (never inside it, so they aren't uploaded); the secret key lives in
//! the system keychain.

use std::{fs, io::ErrorKind, path::PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::error::Result;

const FILE_NAME: &str = "backup.json";
const KEYCHAIN_SERVICE: &str = "Rush backups";

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    /// Which preset the settings sheet showed ("r2", "aws"…). Only the sheet uses it.
    pub provider: String,
    /// e.g. https://<account>.r2.cloudflarestorage.com or https://s3.eu-west-1.amazonaws.com
    pub endpoint: String,
    /// "auto" suits R2; AWS needs the bucket's region.
    pub region: String,
    pub bucket: String,
    /// A folder inside the bucket.
    pub prefix: String,
    pub access_key_id: String,
    /// Path-style addresses (endpoint/bucket/key) instead of bucket.endpoint/key.
    pub path_style: bool,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub config: Option<Config>,
    /// SHA-256 of the last library uploaded, so an unchanged library isn't uploaded again.
    pub last_hash: Option<String>,
    pub last_backup_at: Option<i64>,
}

fn path(app: &AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_data_dir()?;
    fs::create_dir_all(&dir)?;
    Ok(dir.join(FILE_NAME))
}

pub fn load(app: &AppHandle) -> Result<Settings> {
    match fs::read_to_string(path(app)?) {
        Ok(json) => Ok(serde_json::from_str(&json).unwrap_or_default()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(Settings::default()),
        Err(e) => Err(e.into()),
    }
}

pub fn save(app: &AppHandle, settings: &Settings) -> Result<()> {
    let path = path(app)?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, serde_json::to_string_pretty(settings)?)?;
    fs::rename(&tmp, &path)?;
    Ok(())
}

fn keychain(access_key_id: &str) -> Result<keyring::Entry> {
    Ok(keyring::Entry::new(KEYCHAIN_SERVICE, access_key_id)?)
}

pub fn secret(access_key_id: &str) -> Result<String> {
    Ok(keychain(access_key_id)?.get_password()?)
}

pub fn store_secret(access_key_id: &str, secret: &str) -> Result<()> {
    Ok(keychain(access_key_id)?.set_password(secret)?)
}

pub fn forget_secret(access_key_id: &str) {
    if let Ok(entry) = keychain(access_key_id) {
        let _ = entry.delete_credential();
    }
}
