//! Saving pages from the browser into Later or Bookmarks while Rush stays in the background.
//!
//! Two ways in, both ending in [`save`]:
//! - `rush://save?list=later&url=…&title=…` links, which the bookmarklets open.
//! - Global shortcuts (macOS), which read the front browser's current tab and open
//!   the quick-save panel (see `quick_save.rs`) to pick a folder.
//!
//! The frontend owns the library, so captures wait in a queue here until it
//! takes them. That way a link that launches Rush isn't lost before the page loads.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;
use url::Url;

use crate::web_url;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum List {
    Later,
    Bookmarks,
}

impl List {
    fn parse(name: &str) -> Option<Self> {
        match name {
            "later" | "read-later" => Some(Self::Later),
            "bookmark" | "bookmarks" => Some(Self::Bookmarks),
            _ => None,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Later => "Later",
            Self::Bookmarks => "Bookmarks",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Capture {
    pub url: String,
    pub title: Option<String>,
    pub list: List,
    /// A folder in the library, or none to leave the page unfiled.
    #[serde(default)]
    pub folder_id: Option<String>,
    /// A folder the quick-save panel asked to create and file the page in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub new_folder: Option<NewFolder>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct NewFolder {
    pub name: String,
    pub color: String,
}

#[derive(Default)]
pub struct Pending(Mutex<Vec<Capture>>);

/// Queues a capture and tells the main window to take it.
pub fn queue(app: &AppHandle, capture: Capture) {
    app.state::<Pending>().0.lock().unwrap().push(capture);
    let _ = app.emit("captured", ());
}

/// Queues a capture and confirms with a notification, since Rush may be out of sight.
pub fn save(app: &AppHandle, capture: Capture) {
    let body = capture.title.clone().unwrap_or_else(|| capture.url.clone());
    let heading = format!("Saved to {}", capture.list.label());
    queue(app, capture);
    notify(app, &heading, &body);
}

pub fn notify(app: &AppHandle, title: &str, body: &str) {
    let _ = app.notification().builder().title(title).body(body).show();
}

/// A system notification, e.g. the weekly Later reminder.
#[tauri::command]
pub fn send_notification(app: AppHandle, title: String, body: String) {
    notify(&app, &title, &body);
}

/// Hands the frontend everything captured since it last asked.
#[tauri::command]
pub fn take_captures(pending: State<Pending>) -> Vec<Capture> {
    std::mem::take(&mut *pending.0.lock().unwrap())
}

/// Reads `rush://save?list=later&url=…&title=…`. Anything else is ignored.
pub fn from_link(link: &Url) -> Option<Capture> {
    if link.scheme() != "rush" || link.host_str() != Some("save") {
        return None;
    }
    let param = |key: &str| {
        link.query_pairs()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.trim().to_string())
            .filter(|v| !v.is_empty())
    };
    Some(Capture {
        url: web_url::parse(&param("url")?).ok()?.to_string(),
        title: param("title"),
        list: param("list").map_or(Some(List::Later), |l| List::parse(&l))?,
        folder_id: None,
        new_folder: None,
    })
}

pub fn handle_links(app: &AppHandle, links: impl IntoIterator<Item = Url>) {
    for link in links {
        match from_link(&link) {
            Some(capture) => save(app, capture),
            None => notify(app, "Couldn't save that page", "The link from your browser was incomplete."),
        }
    }
}

/// Global shortcuts: ⌃⌥⌘L for Later, ⌃⌥⌘B for Bookmarks. Each opens the quick-save panel.
#[cfg(target_os = "macos")]
pub mod shortcuts {
    use tauri::AppHandle;
    use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut, ShortcutState};

    use super::{notify, Capture, List};
    use crate::{active_tab, quick_save};

    const MODIFIERS: Modifiers = Modifiers::CONTROL.union(Modifiers::ALT).union(Modifiers::SUPER);

    pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
        tauri_plugin_global_shortcut::Builder::new()
            .with_shortcuts([later(), bookmark()])
            .expect("valid shortcuts")
            .with_handler(|app, shortcut, event| {
                if event.state != ShortcutState::Pressed {
                    return;
                }
                let list = if *shortcut == later() { List::Later } else { List::Bookmarks };
                let app = app.clone();
                // AppleScript can take a moment, and may wait on a permission prompt.
                std::thread::spawn(move || capture_front_tab(&app, list));
            })
            .build()
    }

    fn later() -> Shortcut {
        Shortcut::new(Some(MODIFIERS), Code::KeyL)
    }

    fn bookmark() -> Shortcut {
        Shortcut::new(Some(MODIFIERS), Code::KeyB)
    }

    fn capture_front_tab(app: &AppHandle, list: List) {
        match active_tab::current() {
            Some(tab) => quick_save::open(
                app,
                Capture { url: tab.url, title: tab.title, list, folder_id: None, new_folder: None },
            ),
            None => notify(
                app,
                "No page to save",
                "Switch to a browser tab, or copy an address first, then press the shortcut again.",
            ),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(link: &str) -> Option<Capture> {
        from_link(&Url::parse(link).unwrap())
    }

    #[test]
    fn reads_a_save_link() {
        let capture = parse("rush://save?list=bookmarks&url=https%3A%2F%2Fa.io%2Fx%3Fy%3D1&title=A%20%26%20B").unwrap();
        assert_eq!(capture.url, "https://a.io/x?y=1");
        assert_eq!(capture.title.as_deref(), Some("A & B"));
        assert_eq!(capture.list, List::Bookmarks);
    }

    #[test]
    fn defaults_to_read_later_without_a_title() {
        let capture = parse("rush://save?url=https://a.io").unwrap();
        assert_eq!(capture.list, List::Later);
        assert_eq!(capture.title, None);
    }

    #[test]
    fn rejects_bad_links() {
        assert!(parse("rush://save?list=later").is_none());
        assert!(parse("rush://save?url=javascript:alert(1)").is_none());
        assert!(parse("rush://save?list=trash&url=https://a.io").is_none());
        assert!(parse("rush://open?url=https://a.io").is_none());
    }
}
