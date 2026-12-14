/** ⌘K: search links, folders and saved pages, then open one without touching the mouse. */

import { $, $$, html, render } from "../lib/html.js";
import { plural } from "../lib/util.js";
import { environmentById } from "../domain/environments.js";
import { displayName, sortLinks } from "../domain/links.js";
import { LISTS, pageTitle } from "../domain/pages.js";
import { LINK_FOLDERS } from "../domain/folders.js";
import { fuzzyScore } from "../domain/search.js";
import { host, looksLikeUrl, normalizeUrl, prettyUrl } from "../domain/url.js";
import * as store from "../store.js";
import { openLink, openPage } from "./actions.js";
import { environmentBadge, folderDot, folderSwatch, linkIcon } from "./components.js";
import { openFolderEditor } from "./folder-editor.js";
import { icon } from "./icons.js";
import { openLinkEditor } from "./link-editor.js";
import { hasModifier, keyLabel } from "../lib/platform.js";

const MAX_RESULTS = 40;
const MAX_SUGGESTIONS = 10;
const RECENT_SUGGESTIONS = 6;
/** Frequently opened links rank a little higher, capped so they can't drown out a better match. */
const OPEN_COUNT_BOOST = 0.3;
const MAX_BOOSTED_OPENS = 20;

const dialog = $("#palette");
const input = $("#pal-input");
const list = $("#pal-list");
let results = [];
let selected = 0;

const commands = () => [
  { kind: "command", label: "Add link", glyph: "plus", shortcut: "⌘N", run: () => openLinkEditor() },
  { kind: "command", label: "New folder", glyph: "folder", shortcut: "⇧⌘N", run: () => openFolderEditor() },
];

/** With no query: recently opened, then pinned, else the first links. */
function suggestions() {
  const links = store.allLinks();
  const recent = sortLinks(links.filter((l) => l.lastOpenedAt), "recent").slice(0, RECENT_SUGGESTIONS);
  const pinned = sortLinks(links.filter((l) => l.pinned && !recent.includes(l)));
  let picks = [...recent, ...pinned].slice(0, MAX_SUGGESTIONS);
  if (!picks.length) picks = sortLinks(links).slice(0, MAX_SUGGESTIONS);
  return [...picks.map((link) => ({ kind: "link", link })), ...commands()];
}

function linkScore(query, link) {
  const folder = store.getFolder(link.folderId);
  const best = Math.max(
    fuzzyScore(query, displayName(link)) * 1.2,
    fuzzyScore(query, host(link.url)),
    fuzzyScore(query, prettyUrl(link.url)) * 0.8,
    fuzzyScore(query, folder?.name) * 0.6,
    fuzzyScore(query, environmentById(link.env)?.label) * 0.6
  );
  return best > 0 ? best + Math.min(link.openCount ?? 0, MAX_BOOSTED_OPENS) * OPEN_COUNT_BOOST : -1;
}

/** Saved pages rank a little below links, which are what the palette is mostly for. */
function pageScore(query, page) {
  return Math.max(fuzzyScore(query, pageTitle(page)), fuzzyScore(query, host(page.url)) * 0.8) * 0.85;
}

function search(query) {
  const scored = [
    ...store.allLinks().map((link) => ({ score: linkScore(query, link), result: { kind: "link", link } })),
    ...store.allFolders().map((folder) => ({ score: fuzzyScore(query, folder.name) * 0.9, result: { kind: "folder", folder } })),
    ...store.allPages().map((page) => ({ score: pageScore(query, page), result: { kind: "page", page } })),
  ];
  const matches = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RESULTS)
    .map((s) => s.result);

  if (looksLikeUrl(query)) {
    const url = normalizeUrl(query);
    matches.push({ kind: "command", label: `Add ${prettyUrl(url)}`, glyph: "plus", run: () => openLinkEditor({ url }) });
  }
  return matches;
}

function pageFolder(page) {
  const folder = store.getFolder(page.folderId);
  return folder && html`<span class="pal-folder">${folderDot(folder.color)}${folder.name}</span>`;
}

function folderSummary(folder) {
  const kind = store.folderKind(folder);
  if (kind === LINK_FOLDERS) return `Folder with ${plural(store.linksInFolder(folder.id).length, "link")}`;
  const { label, item } = LISTS[kind];
  return `${label} folder with ${plural(store.pagesInFolder(folder.id).length, item)}`;
}

function resultMarkup(result, index) {
  const attributes = html`role="option" data-index="${index}" aria-selected="${String(index === selected)}"`;
  const cls = `pal-item ${index === selected ? "selected" : ""}`;

  if (result.kind === "link") {
    const { link } = result;
    const folder = store.getFolder(link.folderId);
    return html`<div class="${cls}" ${attributes}>
      ${linkIcon(link, "pal-icon")}
      <span class="pal-text"><span class="pal-name">${displayName(link)}</span><span class="pal-sub">${prettyUrl(link.url)}</span></span>
      ${environmentBadge(link.env)}
      ${folder && html`<span class="pal-folder">${folderDot(folder.color)}${folder.name}</span>`}
    </div>`;
  }
  if (result.kind === "page") {
    const { page } = result;
    return html`<div class="${cls}" ${attributes}>
      ${linkIcon({ ...page, name: pageTitle(page) }, "pal-icon")}
      <span class="pal-text"><span class="pal-name">${pageTitle(page)}</span><span class="pal-sub">${host(page.url)}</span></span>
      <span class="pal-folder">${icon(page.list)}${LISTS[page.list].label}</span>
      ${pageFolder(page)}
    </div>`;
  }
  if (result.kind === "folder") {
    return html`<div class="${cls}" ${attributes}>
      <span class="pal-icon pal-glyph">${folderSwatch(result.folder.color)}</span>
      <span class="pal-text"><span class="pal-name">${result.folder.name}</span><span class="pal-sub">${folderSummary(result.folder)}</span></span>
    </div>`;
  }
  return html`<div class="${cls}" ${attributes}>
    <span class="pal-icon pal-glyph">${icon(result.glyph)}</span>
    <span class="pal-text"><span class="pal-name">${result.label}</span></span>
    ${result.shortcut && html`<kbd>${keyLabel(result.shortcut)}</kbd>`}
  </div>`;
}

function update() {
  const query = input.value.trim();
  results = query ? search(query) : suggestions();
  selected = Math.min(selected, Math.max(0, results.length - 1));
  if (!results.length) {
    render(list, html`<p class="pal-empty">No links match “${query}”.</p>`);
    return;
  }
  render(list, results.map(resultMarkup));
  $(".selected", list)?.scrollIntoView({ block: "nearest" });
}

function select(index) {
  selected = index;
  for (const el of $$(".pal-item", list)) {
    const isSelected = Number(el.dataset.index) === index;
    el.classList.toggle("selected", isSelected);
    el.setAttribute("aria-selected", String(isSelected));
  }
  $(".selected", list)?.scrollIntoView({ block: "nearest" });
}

/** Runs a result. With `edit`, a link opens in the editor instead of the browser. */
function choose(result, { edit = false } = {}) {
  dialog.close();
  if (!result) return;
  if (result.kind === "link") return edit ? openLinkEditor({ link: result.link }) : openLink(result.link);
  if (result.kind === "page") return openPage(result.page);
  if (result.kind === "folder") return store.setSection(store.Section.folder(result.folder.id));
  result.run();
}

/** Opens the palette, optionally with text already typed (type-to-search). */
export function openPalette(initialQuery = "") {
  input.value = initialQuery;
  selected = 0;
  update();
  dialog.showModal();
  input.focus();
  input.setSelectionRange(initialQuery.length, initialQuery.length);
}

export function installPalette() {
  $("[data-open-palette]").addEventListener("click", () => openPalette());

  input.addEventListener("input", () => {
    selected = 0;
    update();
  });

  input.addEventListener("keydown", (e) => {
    const down = e.key === "ArrowDown" || (e.ctrlKey && e.key === "n");
    const up = e.key === "ArrowUp" || (e.ctrlKey && e.key === "p");
    if (down || up) {
      e.preventDefault();
      select(Math.max(0, Math.min(results.length - 1, selected + (down ? 1 : -1))));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[selected], { edit: hasModifier(e) });
    }
  });

  list.addEventListener("mousemove", (e) => {
    const item = e.target.closest(".pal-item");
    if (item && Number(item.dataset.index) !== selected) select(Number(item.dataset.index));
  });

  list.addEventListener("click", (e) => {
    const item = e.target.closest(".pal-item");
    if (item) choose(results[Number(item.dataset.index)], { edit: hasModifier(e) });
  });
}
