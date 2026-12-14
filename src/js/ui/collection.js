/** The main area: toolbar, then the current section's links as a grid, list or folder lanes, or its saved pages. */

import { $, $$, html, render } from "../lib/html.js";
import { plural } from "../lib/util.js";
import { SORT_OPTIONS } from "../domain/links.js";
import { LINK_FOLDERS } from "../domain/folders.js";
import * as store from "../store.js";
import { moveFolderFromClick, openLink, openPage, toggleRead } from "./actions.js";
import { openCaptureHelp } from "./capture-help.js";
import { openReminder, reminderSummary } from "./later.js";
import { folderDot, folderMoveButtons, pageRow, row, tile } from "./components.js";
import { showFolderMenu, showLinkMenu, showPageMenu, showSortMenu } from "./context-menus.js";
import { focusedLinkElement, focusedPageElement, linkElement, pageElement } from "./focus.js";
import { icon } from "./icons.js";
import { openLinkEditor } from "./link-editor.js";
import { hasModifier, keyLabel } from "../lib/platform.js";

const { Section } = store;
const content = $("#content");

/* ---------------------------------------------------------------- toolbar */

/** A saved-page section's pages: a whole list, or one of its folders. */
function sectionPages() {
  const folderId = Section.folderId(store.section());
  return folderId ? store.pagesInFolder(folderId) : store.pagesIn(store.savedList());
}

function subtitle(links) {
  const list = store.savedList();
  if (list === Section.LATER) {
    const waiting = sectionPages().filter((p) => !p.readAt).length;
    return waiting ? `${waiting} waiting` : "";
  }
  if (list === Section.BOOKMARKS) {
    const count = sectionPages().length;
    return count ? plural(count, "bookmark") : "";
  }
  return links.length ? plural(links.length, "link") : "";
}

function renderToolbar(links) {
  const { sort } = store.prefs();
  const view = store.view();
  const saved = !!store.savedList();
  $("#title").textContent = store.sectionTitle();
  $("#subtitle").textContent = subtitle(links);

  // Saved pages are always a list, newest first, and come from the browser rather than the Add link sheet.
  $(".seg").hidden = saved;
  $(".toolbar [data-add-link]").hidden = saved;
  $(".toolbar [data-capture-help]").hidden = !saved;

  const reminderButton = $("#reminder-btn");
  reminderButton.hidden = store.section() !== Section.LATER;
  reminderButton.title = "Weekly reminder";
  render(reminderButton, html`${icon("bell")}<span>${reminderSummary() ?? "Weekly reminder"}</span>`);

  const sortButton = $("#sort-btn");
  sortButton.hidden = saved || store.section() === Section.RECENT || !store.allLinks().length;
  render(sortButton, html`${icon("sort")}<span>${SORT_OPTIONS.find((o) => o.id === sort)?.label}</span>`);

  $('[data-view="lanes"]').hidden = !store.lanesAvailable();
  for (const button of $$("[data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === view));
}

/* ---------------------------------------------------------------- content */

/** Folder names are worth showing in list rows wherever folders are mixed together. */
const mixesFolders = (section) => !Section.folderId(section);

function linksMarkup(links, { showFolder }) {
  if (store.view() === "list") return html`<div class="rows">${links.map((l) => row(l, { showFolder }))}</div>`;
  return html`<div class="grid">${links.map((l) => tile(l))}</div>`;
}

function groupMarkup({ key, folder, links }) {
  const collapsed = store.isCollapsed(key);
  return html`<section class="group ${collapsed && "collapsed"}" data-drop-folder="${folder?.id ?? ""}">
    <header class="group-head">
      <button type="button" class="group-toggle" data-toggle-group="${key}" aria-expanded="${String(!collapsed)}">
        <span class="chev">${icon("chevron")}</span>
        ${folder ? folderDot(folder.color) : html`<span class="fdot none"></span>`}
        <h2>${folder?.name ?? "Unfiled"}</h2>
        <span class="count">${links.length}</span>
      </button>
      <span class="rule"></span>
      ${folder && folderMoveButtons(folder)}
    </header>
    ${!collapsed && linksMarkup(links, { showFolder: false })}
  </section>`;
}

/**
 * Lanes: a card per folder, only as tall as its links, flowing into columns so
 * short folders stack. A folded lane is just its header. Drag a header to reorder folders.
 */
function laneMarkup({ key, folder, links }) {
  const collapsed = store.isCollapsed(key);
  const name = folder?.name ?? "Unfiled";
  const folderAttributes = folder ? html` data-folder-id="${folder.id}"` : "";
  return html`<section class="lane ${collapsed && "collapsed"}" data-drop-folder="${folder?.id ?? ""}"${folderAttributes}>
    <header class="lane-head">
      <button type="button" class="group-toggle" ${folder && html`draggable="true"`} data-toggle-group="${key}" aria-expanded="${String(!collapsed)}" title="${collapsed ? `Show ${name}` : `Fold ${name}`}">
        <span class="chev">${icon("chevron")}</span>
        ${folder ? folderDot(folder.color) : html`<span class="fdot none"></span>`}
        <h2>${name}</h2>
        <span class="count">${links.length}</span>
      </button>
      ${folder && folderMoveButtons(folder)}
    </header>
    ${!collapsed &&
    html`<div class="lane-body">
      ${links.length
        ? html`<div class="rows">${links.map((l) => row(l, { showFolder: false }))}</div>`
        : html`<p class="lane-empty">Drag links here</p>`}
    </div>`}
  </section>`;
}

const lanesMarkup = (links) => html`<div class="lanes">${store.groupByFolder(links, { keepEmptyFolders: true }).map(laneMarkup)}</div>`;

const addButton = (label) => html`<button type="button" class="primary" data-add-link>${icon("plus")}${label}</button>`;

function emptyMarkup() {
  const section = store.section();
  if (!store.allLinks().length) {
    return html`<div class="empty empty-hero">
      <div class="ghosts" aria-hidden="true"><i></i><i></i><i></i></div>
      <h2>Add the apps you open every day</h2>
      <p>Paste an address anywhere in this window, drag a link in from your browser, or press <kbd>${keyLabel("⌘N")}</kbd>. Rush picks up the name and icon for you.</p>
      ${addButton("Add your first link")}
    </div>`;
  }
  if (section === Section.PINNED) {
    return html`<div class="empty"><h2>Nothing pinned</h2><p>Right-click a link and choose Pin, or drag it onto Pinned in the sidebar.</p></div>`;
  }
  if (section === Section.RECENT) {
    return html`<div class="empty"><h2>Nothing opened yet</h2><p>Links you open from Rush show up here, newest first.</p></div>`;
  }
  return html`<div class="empty">
    <h2>${store.sectionTitle()} is empty</h2>
    <p>Drag links onto this folder in the sidebar, or add a new one here.</p>
    ${addButton("Add link")}
  </div>`;
}

/* ---------------------------------------------------------------- saved pages */

/** The Done group is folded away unless opened, so finished pages stay out of the way. */
const READ_GROUP_OPEN = "_read";

function readGroupMarkup(pages) {
  const open = store.isCollapsed(READ_GROUP_OPEN);
  const newestRead = [...pages].sort((a, b) => b.readAt - a.readAt);
  return html`<section class="group ${!open && "collapsed"}">
    <header class="group-head">
      <button type="button" class="group-toggle" data-toggle-group="${READ_GROUP_OPEN}" aria-expanded="${String(open)}">
        <span class="chev">${icon("chevron")}</span>
        <h2>Done</h2>
        <span class="count">${pages.length}</span>
      </button>
      <span class="rule"></span>
    </header>
    ${open && html`<div class="rows">${newestRead.map((p) => pageRow(p, { showFolder: true }))}</div>`}
  </section>`;
}

const captureHelpButton = (label) => html`<button type="button" class="primary" data-capture-help>${icon("later")}${label}</button>`;

function savedEmptyMarkup(list) {
  const later = list === Section.LATER;
  if (Section.folderId(store.section())) {
    return html`<div class="empty">
      <h2>${store.sectionTitle()} is empty</h2>
      <p>Pick this folder when you save from your browser, or drag ${later ? "pages" : "bookmarks"} onto it in the sidebar.</p>
      ${captureHelpButton("Save from your browser")}
    </div>`;
  }
  return html`<div class="empty">
    <h2>${later ? "Nothing saved for later" : "No bookmarks yet"}</h2>
    <p>${later
      ? "Save articles from your browser with a shortcut or a bookmarklet, and they wait here until you've read them."
      : "Save pages worth keeping from your browser with a shortcut or a bookmarklet. You can also paste an address here."}</p>
    ${captureHelpButton("Save from your browser")}
  </div>`;
}

function savedMarkup(list) {
  const pages = sectionPages();
  if (!pages.length) return savedEmptyMarkup(list);
  const showFolder = !Section.folderId(store.section());
  const rows = (some) => html`<div class="rows">${some.map((p) => pageRow(p, { showFolder }))}</div>`;
  if (list === Section.BOOKMARKS) return rows(pages);

  const unread = pages.filter((p) => !p.readAt);
  const read = pages.filter((p) => p.readAt);
  return [
    unread.length
      ? rows(unread)
      : html`<div class="empty"><h2>All caught up</h2><p>Everything you saved to ${store.sectionTitle()} is done.</p></div>`,
    read.length > 0 && readGroupMarkup(read),
  ];
}

function contentMarkup(links) {
  const section = store.section();
  const list = store.savedList(section);
  if (list) return savedMarkup(list);
  if (!links.length) return emptyMarkup();
  if (store.view() === "lanes") return lanesMarkup(links);
  if (section === Section.ALL && store.folders(LINK_FOLDERS).length) {
    // In the grid, small folders sit side by side instead of each taking a full row.
    return html`<div class="groups ${store.view() === "grid" && "compact"}">${store.groupByFolder(links).map(groupMarkup)}</div>`;
  }
  return linksMarkup(links, { showFolder: mixesFolders(section) });
}

export function renderCollection() {
  const links = store.linksIn();
  const focusedId = focusedLinkElement()?.dataset.linkId;
  const focusedPageId = focusedPageElement()?.dataset.pageId;
  renderToolbar(links);
  render(content, contentMarkup(links));
  if (focusedId) linkElement(focusedId)?.focus({ preventScroll: true });
  if (focusedPageId) pageElement(focusedPageId)?.focus({ preventScroll: true });
}

/* ---------------------------------------------------------------- events */

const linkAt = (target) => store.getLink(target.closest("[data-link-id]")?.dataset.linkId);
const pageAt = (target) => store.getPage(target.closest("[data-page-id]")?.dataset.pageId);

export function installCollection() {
  content.addEventListener("click", (e) => {
    if (moveFolderFromClick(e)) return;
    const group = e.target.closest("[data-toggle-group]");
    if (group) return store.toggleCollapsed(group.dataset.toggleGroup);
    if (e.target.closest("[data-add-link]")) return openLinkEditor();
    if (e.target.closest("[data-capture-help]")) return openCaptureHelp();
    const page = pageAt(e.target);
    if (page) return e.target.closest("[data-toggle-read]") ? toggleRead(page) : openPage(page);
    const link = linkAt(e.target);
    if (!link) return;
    if (hasModifier(e)) openLinkEditor({ link });
    else openLink(link);
  });

  content.addEventListener("contextmenu", (e) => {
    const laneFolder = e.target.closest(".lane-head") && store.getFolder(e.target.closest(".lane")?.dataset.folderId);
    if (laneFolder) {
      e.preventDefault();
      return showFolderMenu(laneFolder, { x: e.clientX, y: e.clientY });
    }
    const page = pageAt(e.target);
    if (page) {
      e.preventDefault();
      pageElement(page.id)?.focus();
      return showPageMenu(page, { x: e.clientX, y: e.clientY });
    }
    const link = linkAt(e.target);
    if (!link) return;
    e.preventDefault();
    linkElement(link.id)?.focus();
    showLinkMenu(link, { x: e.clientX, y: e.clientY });
  });

  $(".toolbar").addEventListener("click", (e) => {
    const viewButton = e.target.closest("[data-view]");
    if (viewButton) return store.setPref("view", viewButton.dataset.view);
    if (e.target.closest("[data-add-link]")) return openLinkEditor();
    if (e.target.closest("[data-capture-help]")) return openCaptureHelp();
    if (e.target.closest("#reminder-btn")) return openReminder();
    const sortButton = e.target.closest("#sort-btn");
    if (sortButton) {
      const { left, bottom } = sortButton.getBoundingClientRect();
      showSortMenu({ x: left, y: bottom + 6 });
    }
  });
}
