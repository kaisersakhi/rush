/**
 * The quick-save panel. A capture shortcut opens it over the browser with the
 * current tab; pick Later or Bookmarks and one of that list's folders, then
 * press Return. Typing a name that isn't a folder offers to create it, in a
 * colour Tab cycles through. Folders come from the saved library; the main
 * window does the actual saving (and creating).
 */

import { $, $$, html, render } from "./lib/html.js";
import { isMac, keyLabel, hasModifier } from "./lib/platform.js";
import { FOLDER_COLORS, nextFolderColor } from "./domain/colors.js";
import { findFolderNamed, kindOf } from "./domain/folders.js";
import { fuzzyScore } from "./domain/search.js";
import { prettyUrl } from "./domain/url.js";
import { hydrateIcons } from "./ui/icons.js";

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

/** The folder last saved into for each list, preselected next time: its name, or empty for no folder. */
const lastFolderKey = (list) => `rush.quickSave.lastFolder.${list}`;
const NO_FOLDER = { id: null, name: "No folder" };

const titleInput = $("#qs-title");
const filter = $("#qs-filter");
const list = $("#qs-folders");

let request = null;
/** Every folder in the library; the panel shows the current list's. */
let folders = [];
/** The colour a folder created from the panel gets. */
let newColor = FOLDER_COLORS[0];
let results = [];
let selected = 0;
let saving = false;

const listFolders = () => folders.filter((f) => kindOf(f) === request.list);

/** The list's folders matching `query`, then an offer to create it when no folder has that exact name. */
function matching(query) {
  const all = [NO_FOLDER, ...listFolders()];
  if (!query) return all;
  const matches = all
    .map((folder) => ({ folder, score: fuzzyScore(query, folder.name) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.folder);
  const exists = findFolderNamed(folders, request.list, query) || query.toLowerCase() === NO_FOLDER.name.toLowerCase();
  return exists ? matches : [...matches, { create: true, name: query }];
}

const colorPicker = () => html`<span class="qs-colors" role="radiogroup" aria-label="Colour">
  ${FOLDER_COLORS.map(
    (color) => html`<button type="button" class="qs-color" style="--f:${color}" data-color="${color}" role="radio" aria-checked="${String(color === newColor)}" aria-label="${color}" tabindex="-1"></button>`
  )}
</span>`;

function itemMarkup(folder, i) {
  const isSelected = i === selected;
  const attributes = html`role="option" data-index="${i}" aria-selected="${String(isSelected)}"`;
  if (folder.create) {
    return html`<div class="pal-item qs-create ${isSelected && "selected"}" ${attributes}>
      <span class="qs-swatch" style="--f:${newColor}"></span>
      <span class="pal-text"><span class="pal-name">Create “${folder.name}”</span></span>
      ${isSelected && colorPicker()}
    </div>`;
  }
  return html`<div class="pal-item ${isSelected && "selected"}" ${attributes}>
    <span class="qs-swatch ${!folder.id && "none"}" style="--f:${folder.color ?? "transparent"}"></span>
    <span class="pal-text"><span class="pal-name">${folder.name}</span></span>
  </div>`;
}

const creating = () => !!results[selected]?.create;

function renderFolders() {
  render(list, results.map(itemMarkup));
  $("#qs-color-hint").hidden = !creating();
  $(".selected", list)?.scrollIntoView({ block: "nearest" });
}

/** Switches between Later and Bookmarks, each with its own folders, starting on the one last used there. */
function setList(name) {
  request.list = name;
  for (const button of $$("[data-list]")) button.setAttribute("aria-pressed", String(button.dataset.list === name));
  newColor = nextFolderColor(listFolders().length);
  results = matching(filter.value.trim());
  const last = localStorage.getItem(lastFolderKey(name)) || null;
  selected = filter.value.trim() ? 0 : Math.max(0, results.findIndex((f) => f.id && f.name === last));
  renderFolders();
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
  filter.value = "";
  setList(request.list);
  filter.focus();
}

async function save() {
  const folder = results[selected];
  if (!request || !folder || saving) return;
  saving = true;
  localStorage.setItem(lastFolderKey(request.list), folder.create || folder.id ? folder.name : "");
  const capture = {
    ...request,
    title: titleInput.value.trim() || null,
    folderId: folder.id ?? null,
    newFolder: folder.create ? { name: folder.name, color: newColor } : null,
  };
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

function cycleColor(step) {
  const i = FOLDER_COLORS.indexOf(newColor);
  newColor = FOLDER_COLORS[(i + step + FOLDER_COLORS.length) % FOLDER_COLORS.length];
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
  if (e.key === "Tab" && creating()) {
    e.preventDefault();
    return cycleColor(e.shiftKey ? -1 : 1);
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
  const swatch = e.target.closest("[data-color]");
  if (swatch) {
    newColor = swatch.dataset.color;
    renderFolders();
    return filter.focus();
  }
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
