/** The main area: toolbar, then the current section's links as a grid or list. */

import { $, $$, html, render } from "../lib/html.js";
import { plural } from "../lib/util.js";
import { SORT_OPTIONS } from "../domain/links.js";
import * as store from "../store.js";
import { openLink } from "./actions.js";
import { folderDot, row, tile } from "./components.js";
import { showLinkMenu, showSortMenu } from "./context-menus.js";
import { focusedLinkElement, linkElement } from "./focus.js";
import { icon } from "./icons.js";
import { openLinkEditor } from "./link-editor.js";
import { hasModifier, keyLabel } from "../lib/platform.js";

const { Section } = store;
const content = $("#content");

/* ---------------------------------------------------------------- toolbar */

function renderToolbar(links) {
  const { view, sort } = store.prefs();
  $("#title").textContent = store.sectionTitle();
  $("#subtitle").textContent = links.length ? plural(links.length, "link") : "";

  const sortButton = $("#sort-btn");
  sortButton.hidden = store.section() === Section.RECENT || !store.allLinks().length;
  render(sortButton, html`${icon("sort")}<span>${SORT_OPTIONS.find((o) => o.id === sort)?.label}</span>`);

  for (const button of $$("[data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === view));
}

/* ---------------------------------------------------------------- content */

/** Folder names are worth showing in list rows wherever folders are mixed together. */
const mixesFolders = (section) => !Section.folderId(section);

function linksMarkup(links, { showFolder }) {
  if (store.prefs().view === "list") return html`<div class="rows">${links.map((l) => row(l, { showFolder }))}</div>`;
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

function contentMarkup(links) {
  const section = store.section();
  if (!links.length) return emptyMarkup();
  if (section === Section.ALL && store.folders().length) return store.groupByFolder(links).map(groupMarkup);
  return linksMarkup(links, { showFolder: mixesFolders(section) });
}

export function renderCollection() {
  const links = store.linksIn();
  const focusedId = focusedLinkElement()?.dataset.linkId;
  renderToolbar(links);
  render(content, contentMarkup(links));
  if (focusedId) linkElement(focusedId)?.focus({ preventScroll: true });
}

/* ---------------------------------------------------------------- events */

const linkAt = (target) => store.getLink(target.closest("[data-link-id]")?.dataset.linkId);

export function installCollection() {
  content.addEventListener("click", (e) => {
    const group = e.target.closest("[data-toggle-group]");
    if (group) return store.toggleCollapsed(group.dataset.toggleGroup);
    if (e.target.closest("[data-add-link]")) return openLinkEditor();
    const link = linkAt(e.target);
    if (!link) return;
    if (hasModifier(e)) openLinkEditor({ link });
    else openLink(link);
  });

  content.addEventListener("contextmenu", (e) => {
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
    const sortButton = e.target.closest("#sort-btn");
    if (sortButton) {
      const { left, bottom } = sortButton.getBoundingClientRect();
      showSortMenu({ x: left, y: bottom + 6 });
    }
  });
}
