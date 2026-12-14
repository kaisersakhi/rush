import { $, html, render } from "../lib/html.js";
import { LINK_FOLDERS } from "../domain/folders.js";
import * as store from "../store.js";
import { moveFolderFromClick } from "./actions.js";
import { folderMoveButtons, folderSwatch } from "./components.js";
import { showFolderMenu, showListMenu } from "./context-menus.js";
import { openFolderEditor } from "./folder-editor.js";
import { icon } from "./icons.js";
import { keyLabel } from "../lib/platform.js";

const { Section } = store;
const nav = $("#nav");

function navItem({ section, glyph, label, count, attributes = "" }) {
  const active = store.section() === section;
  return html`<button type="button" class="nav-item ${active && "active"}" data-section="${section}" ${attributes}>
    ${glyph}<span class="nav-label">${label}</span><span class="nav-count">${count || ""}</span>
  </button>`;
}

function folderCount(folder, kind) {
  if (kind === LINK_FOLDERS) return store.linksInFolder(folder.id).length;
  const pages = store.pagesInFolder(folder.id);
  return kind === Section.LATER ? pages.filter((p) => !p.readAt).length : pages.length;
}

/** A kind's folders. Later and Bookmarks folders sit indented under their list. */
const folderItems = (kind) =>
  store.folders(kind).map(
    (folder) => html`<div class="nav-row">
      ${navItem({
        section: Section.folder(folder.id),
        glyph: folderSwatch(folder.color),
        label: folder.name,
        count: folderCount(folder, kind),
        attributes: html`draggable="true" data-folder-id="${folder.id}" ${kind !== LINK_FOLDERS && html`data-sub`}`,
      })}
      ${folderMoveButtons(folder)}
    </div>`
  );

export function renderSidebar() {
  const links = store.allLinks();
  const linkFolders = folderItems(LINK_FOLDERS);

  render(
    nav,
    html`<div class="nav-group">
        ${navItem({ section: Section.ALL, glyph: icon("stack"), label: "All links", count: links.length })}
        ${navItem({
          section: Section.PINNED,
          glyph: icon("pin"),
          label: "Pinned",
          count: links.filter((l) => l.pinned).length,
          attributes: html`data-drop="pin"`,
        })}
        ${navItem({ section: Section.RECENT, glyph: icon("clock"), label: "Recently opened" })}
      </div>
      <div class="nav-head"><span>Saved</span></div>
      <div class="nav-group">
        ${navItem({ section: Section.LATER, glyph: icon("later"), label: "Later", count: store.unreadCount(), attributes: html`data-list="later"` })}
        ${folderItems(Section.LATER)}
        ${navItem({
          section: Section.BOOKMARKS,
          glyph: icon("bookmark"),
          label: "Bookmarks",
          count: store.pagesIn(Section.BOOKMARKS).length,
          attributes: html`data-list="bookmarks"`,
        })}
        ${folderItems(Section.BOOKMARKS)}
      </div>
      <div class="nav-head">
        <span>Folders</span>
        <button type="button" class="icon-btn" data-new-folder="${LINK_FOLDERS}" title="New folder (${keyLabel("⇧⌘N")})" aria-label="New folder">${icon("plus")}</button>
      </div>
      <div class="nav-group">
        ${linkFolders.length
          ? linkFolders
          : html`<button type="button" class="nav-empty" data-new-folder="${LINK_FOLDERS}">Group links by project, client or team</button>`}
      </div>`
  );
}

const folderAt = (target) => store.getFolder(target.closest("[data-folder-id]")?.dataset.folderId);

export function installSidebar() {
  nav.addEventListener("click", (e) => {
    if (moveFolderFromClick(e)) return;
    const newFolder = e.target.closest("[data-new-folder]");
    if (newFolder) return openFolderEditor({ kind: newFolder.dataset.newFolder });
    const item = e.target.closest("[data-section]");
    if (item) store.setSection(item.dataset.section);
  });
  nav.addEventListener("dblclick", (e) => {
    const folder = folderAt(e.target);
    if (folder) openFolderEditor({ folder });
  });
  nav.addEventListener("contextmenu", (e) => {
    const point = { x: e.clientX, y: e.clientY };
    const list = e.target.closest("[data-list]")?.dataset.list;
    if (list) {
      e.preventDefault();
      return showListMenu(list, point);
    }
    const folder = folderAt(e.target);
    if (!folder) return;
    e.preventDefault();
    showFolderMenu(folder, point);
  });
}
