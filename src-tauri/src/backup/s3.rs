//! A small S3 client: just the four calls backups need. Requests are presigned
//! with rusty-s3 and sent with reqwest, so it works with any S3-compatible
//! service (AWS, Cloudflare R2, Backblaze B2, Wasabi, MinIO…).

use std::time::Duration;

use rusty_s3::{actions::ListObjectsV2, Bucket, Credentials, S3Action, UrlStyle};
use serde::Serialize;
use url::Url;

use super::settings::Config;
use crate::error::{Error, Result};

const SIGNED_FOR: Duration = Duration::from_secs(300);
const NAME_PREFIX: &str = "library-";
const NAME_SUFFIX: &str = ".json";

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
    pub key: String,
    /// When it was uploaded, in milliseconds since the epoch.
    pub saved_at: i64,
    pub size: u64,
}

pub struct Store {
    bucket: Bucket,
    credentials: Credentials,
    prefix: String,
    http: reqwest::Client,
}

impl Store {
    pub fn new(config: &Config, secret: &str) -> Result<Self> {
        let endpoint = Url::parse(config.endpoint.trim())
            .map_err(|_| Error::Message("The endpoint must be a full address, like https://…".into()))?;
        let style = if config.path_style { UrlStyle::Path } else { UrlStyle::VirtualHost };
        let region = match config.region.trim() {
            "" => "auto".to_string(),
            region => region.to_string(),
        };
        let bucket = Bucket::new(endpoint, style, config.bucket.trim().to_string(), region)
            .map_err(|e| Error::Message(format!("Check the endpoint and bucket name: {e}")))?;
        Ok(Self {
            bucket,
            credentials: Credentials::new(config.access_key_id.trim(), secret.trim()),
            prefix: folder_prefix(&config.prefix),
            http: reqwest::Client::builder().timeout(Duration::from_secs(60)).build()?,
        })
    }

    /// Every backup in the folder, newest first.
    pub async fn list(&self) -> Result<Vec<Backup>> {
        let mut backups = Vec::new();
        let mut token: Option<String> = None;
        loop {
            let mut action = self.bucket.list_objects_v2(Some(&self.credentials));
            action.with_prefix(format!("{}{NAME_PREFIX}", self.prefix));
            if let Some(token) = &token {
                action.with_continuation_token(token.clone());
            }
            let body = self.send(self.http.get(action.sign(SIGNED_FOR))).await?.text().await?;
            let page = ListObjectsV2::parse_response(&body)
                .map_err(|_| Error::Message("The storage service sent a listing Rush couldn't read".into()))?;
            backups.extend(page.contents.into_iter().filter_map(|object| {
                let saved_at = object.last_modified.as_deref().and_then(parse_time)?;
                object.key.ends_with(NAME_SUFFIX).then(|| Backup {
                    key: object.key,
                    saved_at,
                    size: object.size.unwrap_or(0),
                })
            }));
            match page.next_continuation_token {
                Some(next) => token = Some(next),
                None => break,
            }
        }
        backups.sort_by_key(|b| std::cmp::Reverse(b.saved_at));
        Ok(backups)
    }

    /// Uploads a library snapshot under a new, timestamped name.
    pub async fn upload(&self, data: String, now: jiff::Timestamp) -> Result<String> {
        let key = format!("{}{NAME_PREFIX}{}{NAME_SUFFIX}", self.prefix, now.strftime("%Y-%m-%dT%H-%M-%S%.3fZ"));
        let url = self.bucket.put_object(Some(&self.credentials), &key).sign(SIGNED_FOR);
        self.send(self.http.put(url).header("content-type", "application/json").body(data))
            .await?;
        Ok(key)
    }

    pub async fn download(&self, key: &str) -> Result<String> {
        let url = self.bucket.get_object(Some(&self.credentials), key).sign(SIGNED_FOR);
        Ok(self.send(self.http.get(url)).await?.text().await?)
    }

    pub async fn delete(&self, key: &str) -> Result<()> {
        let url = self.bucket.delete_object(Some(&self.credentials), key).sign(SIGNED_FOR);
        self.send(self.http.delete(url)).await?;
        Ok(())
    }

    async fn send(&self, request: reqwest::RequestBuilder) -> Result<reqwest::Response> {
        let response = request.send().await.map_err(|e| {
            Error::Message(format!("Couldn't reach the storage service. Check the endpoint and your connection ({e})"))
        })?;
        let status = response.status();
        if status.is_success() {
            return Ok(response);
        }
        let body = response.text().await.unwrap_or_default();
        Err(Error::Message(describe_failure(status.as_u16(), &body)))
    }
}

/// "rush", "/rush/" and "rush/" all become "rush/"; blank stays blank (the bucket's top level).
fn folder_prefix(prefix: &str) -> String {
    match prefix.trim().trim_matches('/') {
        "" => String::new(),
        folder => format!("{folder}/"),
    }
}

fn parse_time(text: &str) -> Option<i64> {
    text.parse::<jiff::Timestamp>().ok().map(|t| t.as_millisecond())
}

/// Turns an S3 error response into something a person can act on.
fn describe_failure(status: u16, body: &str) -> String {
    let code = xml_tag(body, "Code").unwrap_or_default();
    match (status, code.as_str()) {
        (_, "NoSuchBucket") => "That bucket doesn't exist. Check its name".into(),
        (_, "InvalidAccessKeyId") => "The access key ID isn't recognised".into(),
        (_, "SignatureDoesNotMatch") => "The secret access key doesn't match the access key ID".into(),
        (401 | 403, _) => "Access denied. Check the keys, and that they can read and write this bucket".into(),
        _ => {
            let message = xml_tag(body, "Message").unwrap_or(code);
            format!("The storage service answered {status}{}", if message.is_empty() { String::new() } else { format!(": {message}") })
        }
    }
}

fn xml_tag(body: &str, tag: &str) -> Option<String> {
    let start = body.find(&format!("<{tag}>"))? + tag.len() + 2;
    let end = body[start..].find(&format!("</{tag}>"))? + start;
    Some(body[start..end].to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalises_the_folder() {
        assert_eq!(folder_prefix(" /rush/ "), "rush/");
        assert_eq!(folder_prefix("a/b"), "a/b/");
        assert_eq!(folder_prefix(""), "");
    }

    #[test]
    fn reads_s3_timestamps() {
        assert_eq!(parse_time("1970-01-01T00:00:01.500Z"), Some(1500));
        assert_eq!(parse_time("yesterday"), None);
    }

    #[test]
    fn explains_common_failures() {
        let body = "<Error><Code>NoSuchBucket</Code><Message>nope</Message></Error>";
        assert!(describe_failure(404, body).contains("doesn't exist"));
        assert_eq!(describe_failure(500, "<Error><Message>Busy</Message></Error>"), "The storage service answered 500: Busy");
    }
}

/// Runs against a real S3-compatible server. For a local one:
/// `rclone serve s3 --auth-key test,testsecret --addr 127.0.0.1:8333 <empty dir>` with a `backups`
/// folder inside it, then `RUSH_S3_TEST=http://127.0.0.1:8333 cargo test -- --ignored round_trip`.
#[cfg(test)]
mod live {
    use super::*;

    #[test]
    #[ignore = "needs an S3 server; see the comment above"]
    fn round_trip() {
        let endpoint = std::env::var("RUSH_S3_TEST").expect("RUSH_S3_TEST");
        let config = Config {
            endpoint,
            bucket: "backups".into(),
            prefix: "rush".into(),
            access_key_id: "test".into(),
            path_style: true,
            ..Default::default()
        };
        let store = Store::new(&config, "testsecret").unwrap();
        tauri::async_runtime::block_on(async {
            let before = store.list().await.unwrap().len();
            let key = store.upload(r#"{"links":[]}"#.into(), jiff::Timestamp::now()).await.unwrap();
            assert!(key.starts_with("rush/library-"), "{key}");
            let backups = store.list().await.unwrap();
            assert_eq!(backups.len(), before + 1);
            assert_eq!(backups[0].key, key);
            assert_eq!(store.download(&key).await.unwrap(), r#"{"links":[]}"#);
            store.delete(&key).await.unwrap();
            assert_eq!(store.list().await.unwrap().len(), before);

            let wrong = Store::new(&config, "nope").unwrap();
            let error = wrong.list().await.unwrap_err().to_string();
            println!("wrong secret says: {error}");
        });
    }
}
