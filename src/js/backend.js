/** The Rust commands, one function each. Errors arrive as plain message strings. */

const { invoke } = window.__TAURI__.core;

export const loadLibrary = () => invoke("load_library");
export const saveLibrary = (data) => invoke("save_library", { data });
export const openUrl = (url) => invoke("open_link", { url });
export const fetchMetadata = (url) => invoke("fetch_metadata", { url });
