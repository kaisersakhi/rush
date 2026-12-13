/**
 * The quick-save panel. A capture shortcut opens it over the browser with the
 * current tab; pick Read later or Bookmarks and a folder, then press Return.
 * Folders come from the saved library; the main window does the actual saving.
 */

import { $, $$, html, render } from "./lib/html.js";
import { isMac, keyLabel, hasModifier } from "./lib/platform.js";
import { fuzzyScore } from "./domain/search.js";
import { prettyUrl } from "./domain/url.js";
import { hydrateIcons } from "./ui/icons.js";

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

/** The folder last saved into, preselected next time. Empty means no folder. */
const LAST_FOLDER_KEY = "rush.quickSave.lastFolder";
const NO_FOLDER = { id: null, name: "No folder" };

const titleInput = $("#qs-title");
const filter = $("#qs-filter");
const list = $("#qs-folders");

let request = null;
let folders = [];
let results = [];
let selected = 0;
let saving = false;

function matching(query) {
  const all = [NO_FOLDER, ...folders];
  if (!query) return all;
  return all
    .map((folder) => ({ folder, score: fuzzyScore(query, folder.name) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.folder);
}

function renderFolders() {
  if (!results.length) {
    render(list, html`<p class="pal-empty">No folder matches “${filter.value.trim()}”.</p>`);
    return;
  }
  render(
    list,
    results.map(
      (folder, i) => html`<div class="pal-item ${i === selected && "selected"}" role="option" data-index="${i}" aria-selected="${String(i === selected)}">
        <span class="qs-swatch ${!folder.id && "none"}" style="--f:${folder.color ?? "transparent"}"></span>
        <span class="pal-text"><span class="pal-name">${folder.name}</span></span>
      </div>`
    )
  );
  $(".selected", list)?.scrollIntoView({ block: "nearest" });
}

function setList(name) {
  request.list = name;
  for (const button of $$("[data-list]")) button.setAttribute("aria-pressed", String(button.dataset.list === name));
}

function update() {
  results = matching(filter.value.trim());
  selected = Math.min(selected, Math.max(0, results.length - 1));
  renderFolders();
}

/** Fills the panel for the page the shortcut found. */
async function load() {
  request = await invoke("quick_save_request");
  if (!request) return;
  saving = false;
  try {
    const json = await invoke("load_library");
    folders = json ? (JSON.parse(json).folders ?? []) : [];
  } catch {
    folders = [];
  }
  titleInput.value = request.title ?? "";
  $("#qs-host").textContent = prettyUrl(request.url);
  setList(request.list);
  filter.value = "";
  results = matching("");
  const last = localStorage.getItem(LAST_FOLDER_KEY) || null;
  selected = Math.max(0, results.findIndex((f) => f.id === last));
  renderFolders();
  filter.focus();
}

async function save() {
  const folder = results[selected];
  if (!request || !folder || saving) return;
  saving = true;
  localStorage.setItem(LAST_FOLDER_KEY, folder.id ?? "");
  const capture = { ...request, title: titleInput.value.trim() || null, folderId: folder.id };
  request = null;
  await invoke("quick_save", { capture });
}

function cancel() {
  if (!request || saving) return;
  request = null;
  invoke("close_panel");
}

function move(step) {
  selected = Math.max(0, Math.min(results.length - 1, selected + step));
  renderFolders();
}

document.documentElement.dataset.platform = isMac ? "mac" : "other";
for (const kbd of $$("kbd")) kbd.textContent = keyLabel(kbd.textContent);
hydrateIcons();

document.addEventListener("keydown", (e) => {
  if (!request) return;
  if (e.key === "Escape") return cancel();
  if (e.key === "Enter") {
    e.preventDefault();
    return save();
  }
  if (hasModifier(e) && (e.key === "1" || e.key === "2")) {
    e.preventDefault();
    return setList(e.key === "1" ? "later" : "bookmarks");
  }
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step && e.target !== titleInput) {
    e.preventDefault();
    move(step);
  }
});

filter.addEventListener("input", () => {
  selected = 0;
  update();
});

list.addEventListener("click", (e) => {
  const item = e.target.closest(".pal-item");
  if (!item) return;
  selected = Number(item.dataset.index);
  save();
});

$(".qs-lists").addEventListener("click", (e) => {
  const button = e.target.closest("[data-list]");
  if (button && request) setList(button.dataset.list);
});

// Clicking back into the browser dismisses the panel, like Spotlight.
window.addEventListener("blur", cancel);

listen("quick-save", load);
load();
