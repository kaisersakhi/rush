//! Backups of the library to any S3-compatible storage.
//!
//! The frontend calls [`backup_now`] with the library whenever it may have
//! changed. Rust skips the upload when nothing changed since the last one,
//! uploads a new timestamped copy otherwise, then deletes all but the newest
//! 20 copies. Restoring downloads a copy, and the
//! frontend replaces its library with it.

mod retention;
mod s3;
mod settings;

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::AppHandle;

use crate::error::{Error, Result};
use s3::{Backup, Store};
use settings::Config;

/// The connection as the settings sheet shows it. The secret never leaves Rust.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    config: Config,
    last_backup_at: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    /// False when the library hadn't changed, so nothing was uploaded.
    uploaded: bool,
    last_backup_at: Option<i64>,
    deleted: usize,
}

fn connected_store(app: &AppHandle) -> Result<(Store, settings::Settings)> {
    let settings = settings::load(app)?;
    let config = settings
        .config
        .as_ref()
        .ok_or_else(|| Error::Message("Backups aren't set up".into()))?;
    let secret = settings::secret(&config.access_key_id)?;
    Ok((Store::new(config, &secret)?, settings))
}

#[tauri::command]
pub fn backup_status(app: AppHandle) -> Result<Option<Status>> {
    let settings = settings::load(&app)?;
    Ok(settings.config.map(|config| Status {
        config,
        last_backup_at: settings.last_backup_at,
    }))
}

/// Checks the details by listing the bucket, then saves them. Returns the backups already there.
/// A blank secret keeps the one saved for the same access key.
#[tauri::command]
pub async fn backup_connect(app: AppHandle, config: Config, secret: String) -> Result<Vec<Backup>> {
    let secret = match secret.trim() {
        "" => settings::secret(&config.access_key_id)
            .map_err(|_| Error::Message("Enter the secret access key".into()))?,
        secret => secret.to_string(),
    };
    let backups = Store::new(&config, &secret)?.list().await?;

    let previous = settings::load(&app)?.config;
    if let Some(previous) = previous.filter(|p| p.access_key_id != config.access_key_id) {
        settings::forget_secret(&previous.access_key_id);
    }
    settings::store_secret(&config.access_key_id, &secret)?;
    // A new destination starts fresh: the next backup uploads even if the library is unchanged.
    settings::save(&app, &settings::Settings { config: Some(config), ..Default::default() })?;
    Ok(backups)
}

#[tauri::command]
pub fn backup_disconnect(app: AppHandle) -> Result<()> {
    if let Some(config) = settings::load(&app)?.config {
        settings::forget_secret(&config.access_key_id);
    }
    settings::save(&app, &settings::Settings::default())
}

#[tauri::command]
pub async fn backup_list(app: AppHandle) -> Result<Vec<Backup>> {
    connected_store(&app)?.0.list().await
}

/// Uploads the library if it changed since the last backup (or always, with `force`),
/// then deletes all but the newest backups.
#[tauri::command]
pub async fn backup_now(app: AppHandle, data: String, force: bool) -> Result<Outcome> {
    // Check for changes before connecting: connecting reads the secret from the keychain.
    let hash = hex::encode(Sha256::digest(data.as_bytes()));
    let saved = settings::load(&app)?;
    if !force && saved.config.is_some() && saved.last_hash.as_deref() == Some(hash.as_str()) {
        return Ok(Outcome { uploaded: false, last_backup_at: saved.last_backup_at, deleted: 0 });
    }
    let (store, mut settings) = connected_store(&app)?;

    let now = jiff::Timestamp::now();
    store.upload(data, now).await?;
    settings.last_hash = Some(hash);
    settings.last_backup_at = Some(now.as_millisecond());
    settings::save(&app, &settings)?;

    // Tidying up is best effort: a failure here shouldn't count as a failed backup.
    let mut deleted = 0;
    if let Ok(backups) = store.list().await {
        for key in retention::expired(&backups) {
            if store.delete(&key).await.is_ok() {
                deleted += 1;
            }
        }
    }
    Ok(Outcome { uploaded: true, last_backup_at: settings.last_backup_at, deleted })
}

/// A backup's contents: the library as JSON.
#[tauri::command]
pub async fn backup_download(app: AppHandle, key: String) -> Result<String> {
    connected_store(&app)?.0.download(&key).await
}
