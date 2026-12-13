//! Looks up a site's name, description and icon so a new link can fill itself in.

mod icon;
mod page;

use std::time::Duration;

use serde::Serialize;

use crate::{error::Result, web_url};

const USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

#[derive(Serialize, Default)]
pub struct Metadata {
    /// The normalized address that was looked up.
    url: String,
    title: Option<String>,
    site_name: Option<String>,
    description: Option<String>,
    theme_color: Option<String>,
    /// The best icon found, as a data URL so it works offline and behind logins.
    icon: Option<String>,
    /// Whether the site answered at all.
    reachable: bool,
    status: Option<u16>,
}

#[tauri::command]
pub async fn fetch_metadata(url: String) -> Result<Metadata> {
    let target = web_url::normalize(&url)?;
    let client = http_client()?;
    let mut meta = Metadata {
        url: target.to_string(),
        ..Default::default()
    };
    let mut icons = Vec::new();
    let mut origin = target.clone();

    if let Some(page) = page::fetch(&client, &target).await {
        meta.reachable = true;
        meta.status = Some(page.status);
        origin = page.final_url;
        if let Some(info) = page.info {
            meta.title = info.title;
            meta.site_name = info.site_name;
            meta.description = info.description;
            meta.theme_color = info.theme_color;
            icons = info.icons;
            if let Some(manifest) = info.manifest {
                icons.extend(icon::from_manifest(&client, &manifest).await);
            }
        }
    }

    // Login redirects often land on another host, so try well-known paths on both.
    icons.extend(icon::well_known(&[&origin, &target]));
    meta.icon = icon::first_available(&client, icons).await;
    Ok(meta)
}

fn http_client() -> Result<reqwest::Client> {
    Ok(reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .timeout(Duration::from_secs(8))
        .connect_timeout(Duration::from_secs(5))
        .redirect(reqwest::redirect::Policy::limited(8))
        .build()?)
}

/// Reads a response body, giving up on anything larger than `limit` bytes.
async fn read_limited(response: reqwest::Response, limit: usize) -> Option<Vec<u8>> {
    if response
        .content_length()
        .is_some_and(|len| len as usize > limit)
    {
        return None;
    }
    let bytes = response.bytes().await.ok()?;
    (bytes.len() <= limit).then(|| bytes.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Hits the network: `cargo test -- --ignored`
    #[test]
    #[ignore]
    fn finds_icons_for_real_sites() {
        for site in ["github.com", "grafana.com", "vercel.com"] {
            let meta = tauri::async_runtime::block_on(fetch_metadata(site.into())).unwrap();
            assert!(meta.reachable, "{site} should answer");
            assert!(meta.icon.is_some(), "{site} should have an icon");
        }
    }
}
