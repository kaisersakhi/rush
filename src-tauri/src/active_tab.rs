//! Reads the address and title of the tab open in the frontmost browser (macOS).
//!
//! Safari and Chromium browsers answer AppleScript. Firefox doesn't, so for it,
//! and for anything else in front, we fall back to an address on the clipboard.

use std::process::Command;

pub struct Tab {
    pub url: String,
    pub title: Option<String>,
}

const SAFARI: &[&str] = &["com.apple.Safari", "com.apple.SafariTechnologyPreview"];
const CHROMIUM: &[&str] = &[
    "com.google.Chrome",
    "com.google.Chrome.beta",
    "com.google.Chrome.dev",
    "com.google.Chrome.canary",
    "org.chromium.Chromium",
    "com.brave.Browser",
    "com.microsoft.edgemac",
    "com.vivaldi.Vivaldi",
    "com.operasoftware.Opera",
    "company.thebrowser.Browser",
];

/// The front browser's current tab, else an address copied to the clipboard.
pub fn current() -> Option<Tab> {
    frontmost_bundle_id()
        .and_then(|id| browser_tab(&id))
        .or_else(clipboard_address)
}

fn browser_tab(bundle_id: &str) -> Option<Tab> {
    let (tab, title) = if SAFARI.contains(&bundle_id) {
        ("current tab", "name")
    } else if CHROMIUM.contains(&bundle_id) {
        ("active tab", "title")
    } else {
        return None;
    };
    let script = format!(
        r#"tell application id "{bundle_id}" to tell front window to return (URL of {tab}) & linefeed & ({title} of {tab})"#
    );
    let output = run("osascript", &["-e", &script])?;
    let (url, title) = output.split_once('\n').unwrap_or((&output, ""));
    let title = title.trim();
    Some(Tab {
        url: url.trim().to_string(),
        title: (!title.is_empty()).then(|| title.to_string()),
    })
}

fn frontmost_bundle_id() -> Option<String> {
    let asn = run("lsappinfo", &["front"])?;
    let info = run("lsappinfo", &["info", "-only", "bundleid", asn.trim()])?;
    parse_bundle_id(&info)
}

/// Pulls `dev.example.App` out of lsappinfo's `bundleID="dev.example.App"` line.
fn parse_bundle_id(info: &str) -> Option<String> {
    let start = info.find("bundleID=\"")? + "bundleID=\"".len();
    let len = info[start..].find('"')?;
    Some(info[start..start + len].to_string()).filter(|id| !id.is_empty())
}

fn clipboard_address() -> Option<Tab> {
    let text = run("pbpaste", &[])?;
    let url = crate::web_url::parse(text.trim()).ok()?;
    Some(Tab {
        url: url.to_string(),
        title: None,
    })
}

fn run(program: &str, args: &[&str]) -> Option<String> {
    let output = Command::new(program).args(args).output().ok()?;
    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_bundle_id_from_lsappinfo() {
        let info = "[ NULL ]  ASN:0x0-0x4f04f: (in front)\n    bundleID=\"com.apple.Safari\"\n";
        assert_eq!(parse_bundle_id(info).as_deref(), Some("com.apple.Safari"));
        assert_eq!(parse_bundle_id("bundleID=[ NULL ]"), None);
    }
}
