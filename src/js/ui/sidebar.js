import { $, html, render } from "../lib/html.js";
import * as store from "../store.js";
import { folderSwatch } from "./components.js";
import { showFolderMenu } from "./context-menus.js";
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

export function renderSidebar() {
  const links = store.allLinks();
  const folderItems = store.folders().map((folder) =>
    navItem({
      section: Section.folder(folder.id),
      glyph: folderSwatch(folder.color),
      label: folder.name,
      count: store.linksInFolder(folder.id).length + store.pagesInFolder(folder.id).length,
      attributes: html`draggable="true" data-folder-id="${folder.id}"`,
    })
  );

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
        ${navItem({ section: Section.LATER, glyph: icon("later"), label: "Read later", count: store.unreadCount() })}
        ${navItem({
          section: Section.BOOKMARKS,
          glyph: icon("bookmark"),
          label: "Bookmarks",
          count: store.pagesIn(Section.BOOKMARKS).length,
        })}
      </div>
      <div class="nav-head">
        <span>Folders</span>
        <button type="button" class="icon-btn" data-new-folder title="New folder (${keyLabel("⇧⌘N")})" aria-label="New folder">${icon("plus")}</button>
      </div>
      <div class="nav-group">
        ${folderItems.length
          ? folderItems
          : html`<button type="button" class="nav-empty" data-new-folder>Group links by project, client or team</button>`}
      </div>`
  );
}

const folderAt = (target) => store.getFolder(target.closest("[data-folder-id]")?.dataset.folderId);

export function installSidebar() {
  nav.addEventListener("click", (e) => {
    if (e.target.closest("[data-new-folder]")) return openFolderEditor();
    const item = e.target.closest("[data-section]");
    if (item) store.setSection(item.dataset.section);
  });
  nav.addEventListener("dblclick", (e) => {
    const folder = folderAt(e.target);
    if (folder) openFolderEditor({ folder });
  });
  nav.addEventListener("contextmenu", (e) => {
    const folder = folderAt(e.target);
    if (!folder) return;
    e.preventDefault();
    showFolderMenu(folder, { x: e.clientX, y: e.clientY });
  });
}
