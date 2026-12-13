use base64::{Engine, engine::general_purpose::STANDARD};
use reqwest::{Client, header::CONTENT_TYPE};
use serde::Deserialize;
use url::Url;

use super::read_limited;

const MAX_ICON_BYTES: usize = 1024 * 1024;
/// How many candidates to download before giving up.
const MAX_ATTEMPTS: usize = 8;
/// Icons past this size don't look better in the app but cost bytes.
const IDEAL_SIZE: i32 = 256;

/// A place an icon might live, ranked by how good it is likely to look.
#[derive(Clone, Debug)]
pub struct IconCandidate {
    pub url: Url,
    score: i32,
}

impl IconCandidate {
    /// From a `<link rel="…icon…">`. Monochrome mask icons are skipped.
    pub fn from_link(url: Url, rel: &str, sizes: Option<&str>) -> Option<Self> {
        let rel = rel.to_ascii_lowercase();
        if rel.contains("mask-icon") {
            return None;
        }
        let default = if rel.contains("apple-touch-icon") {
            180
        } else {
            32
        };
        let score = score(default, sizes, url.path());
        Some(Self { url, score })
    }
}

fn score(default: i32, sizes: Option<&str>, path: &str) -> i32 {
    let declared = sizes.and_then(|sizes| {
        if sizes.eq_ignore_ascii_case("any") {
            return Some(IDEAL_SIZE);
        }
        sizes
            .split_whitespace()
            .filter_map(|s| s.split(['x', 'X']).next()?.parse::<i32>().ok())
            .max()
    });
    let mut size = declared.unwrap_or(default);
    if path.ends_with(".svg") {
        size = size.max(200);
    }
    if size > IDEAL_SIZE {
        IDEAL_SIZE - (size - IDEAL_SIZE) / 16
    } else {
        size
    }
}

#[derive(Deserialize)]
struct Manifest {
    #[serde(default)]
    icons: Vec<ManifestIcon>,
}

#[derive(Deserialize)]
struct ManifestIcon {
    src: String,
    sizes: Option<String>,
    purpose: Option<String>,
}

/// Icons declared in a web app manifest.
pub async fn from_manifest(client: &Client, manifest_url: &Url) -> Vec<IconCandidate> {
    let Ok(response) = client.get(manifest_url.clone()).send().await else {
        return vec![];
    };
    let Some(body) = read_limited(response, MAX_ICON_BYTES).await else {
        return vec![];
    };
    let Ok(manifest) = serde_json::from_slice::<Manifest>(&body) else {
        return vec![];
    };

    manifest
        .icons
        .into_iter()
        .filter_map(|icon| {
            let purpose = icon.purpose.as_deref().unwrap_or("any");
            if purpose.contains("monochrome") {
                return None;
            }
            let url = manifest_url.join(&icon.src).ok()?;
            let mut score = score(32, icon.sizes.as_deref(), url.path());
            // maskable-only icons carry a wide safe zone and look shrunken
            if purpose.contains("maskable") && !purpose.contains("any") {
                score -= 40;
            }
            Some(IconCandidate { url, score })
        })
        .collect()
}

/// Conventional icon paths, used when the page declares nothing better.
pub fn well_known(origins: &[&Url]) -> Vec<IconCandidate> {
    const PATHS: [(&str, i32); 3] = [
        ("/apple-touch-icon.png", 5),
        ("/favicon.svg", 4),
        ("/favicon.ico", 3),
    ];
    origins
        .iter()
        .flat_map(|origin| {
            PATHS.iter().filter_map(|(path, score)| {
                Some(IconCandidate {
                    url: origin.join(path).ok()?,
                    score: *score,
                })
            })
        })
        .collect()
}

/// Downloads candidates best-first and returns the first real image as a data URL.
pub async fn first_available(
    client: &Client,
    mut candidates: Vec<IconCandidate>,
) -> Option<String> {
    // stable sort: among equal scores, the page's own order wins
    candidates.sort_by_key(|c| std::cmp::Reverse(c.score));
    let mut tried = Vec::new();
    for candidate in candidates {
        if tried.len() == MAX_ATTEMPTS {
            break;
        }
        if tried.contains(&candidate.url) {
            continue;
        }
        if let Some(icon) = download(client, &candidate.url).await {
            return Some(icon);
        }
        tried.push(candidate.url);
    }
    None
}

async fn download(client: &Client, url: &Url) -> Option<String> {
    let response = client.get(url.clone()).send().await.ok()?;
    if !response.status().is_success() {
        return None;
    }
    let declared = response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let body = read_limited(response, MAX_ICON_BYTES).await?;
    let mime = sniff_mime(&body, declared.as_deref())?;
    Some(format!("data:{mime};base64,{}", STANDARD.encode(&body)))
}

/// Identifies image bytes. Servers often answer icon paths with an HTML error page.
fn sniff_mime(bytes: &[u8], declared: Option<&str>) -> Option<&'static str> {
    const SIGNATURES: [(&[u8], &str); 5] = [
        (b"\x89PNG", "image/png"),
        (&[0xFF, 0xD8, 0xFF], "image/jpeg"),
        (b"GIF8", "image/gif"),
        (&[0, 0, 1, 0], "image/x-icon"),
        (&[0, 0, 2, 0], "image/x-icon"),
    ];
    if let Some((_, mime)) = SIGNATURES.iter().find(|(sig, _)| bytes.starts_with(sig)) {
        return Some(mime);
    }
    if bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    let head = String::from_utf8_lossy(&bytes[..bytes.len().min(1024)]).to_ascii_lowercase();
    let looks_like_svg = head.contains("<svg") && !head.contains("<html");
    (looks_like_svg || (declared.is_some_and(|d| d.contains("svg")) && head.contains("<svg")))
        .then_some("image/svg+xml")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn candidate(path: &str, rel: &str, sizes: Option<&str>) -> Option<IconCandidate> {
        IconCandidate::from_link(
            Url::parse("https://a.io").unwrap().join(path).unwrap(),
            rel,
            sizes,
        )
    }

    #[test]
    fn prefers_large_touch_icons_over_tiny_favicons() {
        let touch = candidate("/t.png", "apple-touch-icon", None).unwrap();
        let favicon = candidate("/f.png", "icon", Some("16x16")).unwrap();
        assert!(touch.score > favicon.score);
    }

    #[test]
    fn penalizes_oversized_icons() {
        let ideal = candidate("/a.png", "icon", Some("256x256")).unwrap();
        let huge = candidate("/b.png", "icon", Some("1024x1024")).unwrap();
        assert!(ideal.score > huge.score);
    }

    #[test]
    fn skips_mask_icons() {
        assert!(candidate("/m.svg", "mask-icon", None).is_none());
    }

    #[test]
    fn sniffs_images_and_rejects_html() {
        assert_eq!(sniff_mime(b"\x89PNG\r\n", None), Some("image/png"));
        assert_eq!(
            sniff_mime(b"<svg xmlns='http://www.w3.org/2000/svg'/>", None),
            Some("image/svg+xml")
        );
        assert_eq!(
            sniff_mime(b"<!doctype html><html>404</html>", Some("text/html")),
            None
        );
    }
}
