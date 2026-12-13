/** The Rust commands, one function each. Errors arrive as plain message strings. */

const { invoke } = window.__TAURI__.core;

export const loadLibrary = () => invoke("load_library");
export const saveLibrary = (data) => invoke("save_library", { data });
export const openUrl = (url) => invoke("open_link", { url });
export const fetchMetadata = (url) => invoke("fetch_metadata", { url });
export const takeCaptures = () => invoke("take_captures");

/** Calls `handler` whenever the app saves a page from the browser. */
export const onCaptured = (handler) => window.__TAURI__.event.listen("captured", handler);

export const backupStatus = () => invoke("backup_status");
export const backupConnect = (config, secret) => invoke("backup_connect", { config, secret });
export const backupDisconnect = () => invoke("backup_disconnect");
export const backupList = () => invoke("backup_list");
export const backupNow = (data, force = false) => invoke("backup_now", { data, force });
export const backupDownload = (key) => invoke("backup_download", { key });

export const notify = (title, body) => invoke("send_notification", { title, body });

/** The number on the Dock icon (taskbar on Windows/Linux, where supported). 0 clears it. */
export const setBadgeCount = (count) =>
  window.__TAURI__.window.getCurrentWindow().setBadgeCount(count > 0 ? count : undefined);

export const portOpen = (url) => invoke("port_open", { url });
/** Resolves to "started", or "untrusted" when the command needs confirming first. */
export const startServer = (id, folder, command) => invoke("start_server", { id, folder, command });
export const trustCommand = (folder, command) => invoke("trust_command", { folder, command });
export const stopServer = (id) => invoke("stop_server", { id });
export const runningServers = () => invoke("running_servers");
export const serverOutput = (id) => invoke("server_output", { id });

/** The system folder picker. Resolves to a path, or null if cancelled. */
export const chooseFolder = (title) => window.__TAURI__.dialog.open({ directory: true, title });
