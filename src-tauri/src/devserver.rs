//! Local dev servers behind launcher links. A link can carry a folder and a
//! command (`bin/rails server`, `mix phx.server`, `npm run dev`…). Opening it
//! starts the command if nothing answers on the link's port yet.
//!
//! Rush stops the servers it started when it quits. Servers started some other
//! way are never touched.
//!
//! Commands live in the library, which can arrive from a backup. So a command
//! runs without asking only if it was typed on this computer: its fingerprint
//! is in `trusted-commands.json`, which stays local and is never backed up.
//! Anything else needs a one-time confirmation first.

use std::{
    collections::{HashMap, HashSet},
    fs::{self, File},
    io::ErrorKind,
    net::{TcpStream, ToSocketAddrs},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State};

use crate::{
    error::{Error, Result},
    web_url,
};

const TRUST_FILE: &str = "trusted-commands.json";
const LOG_DIR: &str = "server-logs";
const PORT_CHECK_TIMEOUT: Duration = Duration::from_millis(300);
const STOP_GRACE: Duration = Duration::from_secs(4);
const LOG_TAIL_BYTES: usize = 16 * 1024;

/// Servers Rush started, by link id.
#[derive(Default)]
pub struct Servers(Mutex<HashMap<String, Child>>);

#[derive(Serialize, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Start {
    Started,
    /// The command wasn't typed on this computer; ask before running it.
    Untrusted,
}

/// Whether anything answers on the address's host and port.
#[tauri::command]
pub async fn port_open(url: String) -> Result<bool> {
    let url = web_url::parse(&url)?;
    let host = url.host_str().unwrap_or("localhost").trim_matches(['[', ']']).to_string();
    let port = url.port_or_known_default().unwrap_or(80);
    Ok(tauri::async_runtime::spawn_blocking(move || is_listening(&host, port))
        .await
        .unwrap_or(false))
}

fn is_listening(host: &str, port: u16) -> bool {
    // "localhost" can mean 127.0.0.1 or ::1, and dev servers listen on either.
    (host, port)
        .to_socket_addrs()
        .map(|addrs| addrs.into_iter().any(|a| TcpStream::connect_timeout(&a, PORT_CHECK_TIMEOUT).is_ok()))
        .unwrap_or(false)
}

#[tauri::command]
pub fn start_server(
    app: AppHandle,
    servers: State<Servers>,
    id: String,
    folder: String,
    command: String,
) -> Result<Start> {
    if !trusted(&app)?.contains(&fingerprint(&folder, &command)) {
        return Ok(Start::Untrusted);
    }
    let mut running = servers.0.lock().unwrap();
    if let Some(child) = running.get_mut(&id)
        && child.try_wait()?.is_none()
    {
        return Ok(Start::Started);
    }
    let folder = expand_home(&folder);
    if !folder.is_dir() {
        return Err(Error::Message(format!("The folder {} doesn't exist", folder.display())));
    }
    let log = log_path(&app, &id)?;
    running.insert(id, spawn(&folder, &command, &log)?);
    Ok(Start::Started)
}

/// Records that the person approved this folder and command on this computer.
#[tauri::command]
pub fn trust_command(app: AppHandle, folder: String, command: String) -> Result<()> {
    let mut set = trusted(&app)?;
    if set.insert(fingerprint(&folder, &command)) {
        let path = app.path().app_data_dir()?.join(TRUST_FILE);
        fs::write(path, serde_json::to_string(&set)?)?;
    }
    Ok(())
}

#[tauri::command]
pub fn stop_server(servers: State<Servers>, id: String) {
    if let Some(child) = servers.0.lock().unwrap().remove(&id) {
        stop(child);
    }
}

/// Ids of the links whose servers Rush started and are still running.
#[tauri::command]
pub fn running_servers(servers: State<Servers>) -> Vec<String> {
    let mut running = servers.0.lock().unwrap();
    running.retain(|_, child| matches!(child.try_wait(), Ok(None)));
    running.keys().cloned().collect()
}

/// The end of a server's output.
#[tauri::command]
pub fn server_output(app: AppHandle, id: String) -> Result<String> {
    match fs::read(log_path(&app, &id)?) {
        Ok(bytes) => {
            let tail = &bytes[bytes.len().saturating_sub(LOG_TAIL_BYTES)..];
            Ok(String::from_utf8_lossy(tail).into_owned())
        }
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(String::new()),
        Err(e) => Err(e.into()),
    }
}

/// Stops every server Rush started. Called when Rush quits.
pub fn stop_all(app: &AppHandle) {
    let children: Vec<Child> = app.state::<Servers>().0.lock().unwrap().drain().map(|(_, c)| c).collect();
    for child in children {
        stop(child);
    }
}

fn fingerprint(folder: &str, command: &str) -> String {
    hex::encode(Sha256::digest(format!("{}\0{}", folder.trim(), command.trim())))
}

fn trusted(app: &AppHandle) -> Result<HashSet<String>> {
    let path = app.path().app_data_dir()?.join(TRUST_FILE);
    match fs::read_to_string(path) {
        Ok(json) => Ok(serde_json::from_str(&json).unwrap_or_default()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(HashSet::new()),
        Err(e) => Err(e.into()),
    }
}

fn log_path(app: &AppHandle, id: &str) -> Result<PathBuf> {
    let dir = app.path().app_data_dir()?.join(LOG_DIR);
    fs::create_dir_all(&dir)?;
    // Link ids are UUIDs; keep anything else out of the path.
    let name: String = id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
    Ok(dir.join(format!("{name}.log")))
}

fn expand_home(folder: &str) -> PathBuf {
    let folder = folder.trim();
    match (folder.strip_prefix("~/"), std::env::var_os("HOME")) {
        (Some(rest), Some(home)) => Path::new(&home).join(rest),
        _ => PathBuf::from(folder),
    }
}

/// Runs the command through the person's own shell, as an interactive login
/// shell, so version managers (asdf, mise, rbenv, nvm) set up PATH as they do
/// in a terminal. Output goes to the log file. On Unix the server gets its own
/// process group, so stopping it stops everything it started too.
#[cfg(unix)]
fn spawn(folder: &Path, command: &str, log: &Path) -> Result<Child> {
    use std::os::unix::process::CommandExt;
    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".into());
    let out = File::create(log)?;
    Ok(Command::new(shell)
        .args(["-l", "-i", "-c", command])
        .current_dir(folder)
        .stdin(Stdio::null())
        .stdout(out.try_clone()?)
        .stderr(out)
        .process_group(0)
        .spawn()?)
}

#[cfg(windows)]
fn spawn(folder: &Path, command: &str, log: &Path) -> Result<Child> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let out = File::create(log)?;
    Ok(Command::new("cmd")
        .args(["/C", command])
        .current_dir(folder)
        .stdin(Stdio::null())
        .stdout(out.try_clone()?)
        .stderr(out)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()?)
}

/// Asks the server to stop, then insists if it hasn't after a few seconds.
#[cfg(unix)]
fn stop(mut child: Child) {
    let group = format!("-{}", child.id());
    let signal = |name: &str| {
        let _ = Command::new("kill").args([name, "--", &group]).status();
    };
    signal("-TERM");
    let deadline = Instant::now() + STOP_GRACE;
    while Instant::now() < deadline {
        if matches!(child.try_wait(), Ok(Some(_))) {
            // The shell is gone; make sure nothing it started lingers.
            signal("-KILL");
            return;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    signal("-KILL");
    let _ = child.wait();
}

#[cfg(windows)]
fn stop(mut child: Child) {
    let _ = Command::new("taskkill").args(["/PID", &child.id().to_string(), "/T", "/F"]).status();
    let _ = child.wait();
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn fingerprints_ignore_surrounding_space_but_not_content() {
        assert_eq!(fingerprint(" ~/a ", "npm run dev "), fingerprint("~/a", "npm run dev"));
        assert_ne!(fingerprint("~/a", "npm run dev"), fingerprint("~/a", "npm run dev; rm x"));
        assert_ne!(fingerprint("~/a", "b"), fingerprint("~/ab", ""));
    }

    #[test]
    fn expands_the_home_folder() {
        let home = std::env::var("HOME").unwrap();
        assert_eq!(expand_home("~/code/x"), Path::new(&home).join("code/x"));
        assert_eq!(expand_home("/srv/x"), PathBuf::from("/srv/x"));
    }

    /// Starts a real server through the login shell, sees it listen, stops it. The command is
    /// compound, so the shell stays as the parent and stopping must reach the server under it.
    #[test]
    #[ignore = "starts python3 through your login shell"]
    fn starts_and_stops_a_server() {
        let dir = std::env::temp_dir();
        let log = dir.join("rush-devserver-test.log");
        let port = 18_765;
        let child = spawn(&dir, &format!("echo starting && python3 -m http.server {port}"), &log).unwrap();
        let deadline = Instant::now() + Duration::from_secs(20);
        while !is_listening("localhost", port) {
            assert!(Instant::now() < deadline, "never listened: {}", fs::read_to_string(&log).unwrap());
            std::thread::sleep(Duration::from_millis(200));
        }
        stop(child);
        std::thread::sleep(Duration::from_millis(300));
        assert!(!is_listening("localhost", port), "still listening after stop");
    }
}
