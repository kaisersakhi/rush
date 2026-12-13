/** The main area: toolbar, then the current section's links as a grid, list or folder lanes, or its saved pages. */

import { $, $$, html, render } from "../lib/html.js";
import { plural } from "../lib/util.js";
import { SORT_OPTIONS } from "../domain/links.js";
import { LISTS } from "../domain/pages.js";
import * as store from "../store.js";
import { openLink, openPage, toggleRead } from "./actions.js";
import { openCaptureHelp } from "./capture-help.js";
import { openReminder, reminderSummary } from "./later.js";
import { folderDot, pageRow, row, tile } from "./components.js";
import { showLinkMenu, showPageMenu, showSortMenu } from "./context-menus.js";
import { focusedLinkElement, focusedPageElement, linkElement, pageElement } from "./focus.js";
import { icon } from "./icons.js";
import { openLinkEditor } from "./link-editor.js";
import { hasModifier, keyLabel } from "../lib/platform.js";

const { Section } = store;
const content = $("#content");

/* ---------------------------------------------------------------- toolbar */

function subtitle(links) {
  const section = store.section();
  if (section === Section.LATER) return store.unreadCount() ? `${store.unreadCount()} waiting` : "";
  if (section === Section.BOOKMARKS) {
    const count = store.pagesIn(section).length;
    return count ? plural(count, "bookmark") : "";
  }
  return links.length ? plural(links.length, "link") : "";
}

function renderToolbar(links) {
  const { sort } = store.prefs();
  const view = store.view();
  const saved = Section.isSaved(store.section());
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
    </header>
    ${!collapsed && linksMarkup(links, { showFolder: false })}
  </section>`;
}

/** Lanes: one column per folder, side by side. A collapsed lane folds into a narrow strip. */
function laneMarkup({ key, folder, links }) {
  const collapsed = store.isCollapsed(key);
  const name = folder?.name ?? "Unfiled";
  return html`<section class="lane ${collapsed && "collapsed"}" data-drop-folder="${folder?.id ?? ""}">
    <header class="lane-head">
      <button type="button" class="group-toggle" data-toggle-group="${key}" aria-expanded="${String(!collapsed)}" title="${collapsed ? `Show ${name}` : `Fold ${name}`}">
        <span class="chev">${icon("chevron")}</span>
        ${folder ? folderDot(folder.color) : html`<span class="fdot none"></span>`}
        <h2>${name}</h2>
        <span class="count">${links.length}</span>
      </button>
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
  return html`<div class="empty">
    <h2>${later ? "Nothing saved for later" : "No bookmarks yet"}</h2>
    <p>${later
      ? "Save articles from your browser with a shortcut or a bookmarklet, and they wait here until you've read them."
      : "Save pages worth keeping from your browser with a shortcut or a bookmarklet. You can also paste an address here."}</p>
    ${captureHelpButton("Save from your browser")}
  </div>`;
}

function savedMarkup(list) {
  const pages = store.pagesIn(list);
  if (!pages.length) return savedEmptyMarkup(list);
  const rows = (some) => html`<div class="rows">${some.map((p) => pageRow(p, { showFolder: true }))}</div>`;
  if (list === Section.BOOKMARKS) return rows(pages);

  const unread = pages.filter((p) => !p.readAt);
  const read = pages.filter((p) => p.readAt);
  return [
    unread.length
      ? rows(unread)
      : html`<div class="empty"><h2>All caught up</h2><p>Everything you saved to ${LISTS[list].label} is done.</p></div>`,
    read.length > 0 && readGroupMarkup(read),
  ];
}

/** Below a folder's links: its unread Later pages, then its bookmarks. */
function folderPagesMarkup(folderId) {
  const later = store.pagesInFolder(folderId, Section.LATER).filter((p) => !p.readAt);
  const bookmarks = store.pagesInFolder(folderId, Section.BOOKMARKS);
  const group = (list, pages) =>
    pages.length > 0 &&
    html`<section class="group page-group">
      <header class="group-head">
        <span class="group-label">${icon(list)}<h2>${LISTS[list].label}</h2><span class="count">${pages.length}</span></span>
        <span class="rule"></span>
      </header>
      <div class="rows">${pages.map((p) => pageRow(p))}</div>
    </section>`;
  return [group(Section.LATER, later), group(Section.BOOKMARKS, bookmarks)];
}

function contentMarkup(links) {
  const section = store.section();
  if (Section.isSaved(section)) return savedMarkup(section);
  const folderId = Section.folderId(section);
  if (folderId) {
    const pages = folderPagesMarkup(folderId);
    if (!links.length && !pages.some(Boolean)) return emptyMarkup();
    return [links.length > 0 && linksMarkup(links, { showFolder: false }), pages];
  }
  if (!links.length) return emptyMarkup();
  if (store.view() === "lanes") return lanesMarkup(links);
  if (section === Section.ALL && store.folders().length) return store.groupByFolder(links).map(groupMarkup);
  return linksMarkup(links, { showFolder: mixesFolders(section) });
}

export function renderCollection() {
  const links = store.linksIn();
  const focusedId = focusedLinkElement()?.dataset.linkId;
  const focusedPageId = focusedPageElement()?.dataset.pageId;
  renderToolbar(links);
  render(content, contentMarkup(links));
  content.classList.toggle("has-lanes", store.view() === "lanes" && !!$(".lanes", content));
  if (focusedId) linkElement(focusedId)?.focus({ preventScroll: true });
  if (focusedPageId) pageElement(focusedPageId)?.focus({ preventScroll: true });
}

/* ---------------------------------------------------------------- events */

const linkAt = (target) => store.getLink(target.closest("[data-link-id]")?.dataset.linkId);
const pageAt = (target) => store.getPage(target.closest("[data-page-id]")?.dataset.pageId);

export function installCollection() {
  content.addEventListener("click", (e) => {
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
