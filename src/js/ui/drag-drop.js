/**
 * Rearranging by dragging: links onto folders or Pinned, links between links
 * (manual order), saved pages onto folders of their list, and folders among
 * their kind, in the sidebar or by a lane's header. Dragging a link out of the
 * window carries its URL, so it can be dropped into a browser.
 */

import { $$ } from "../lib/html.js";
import { displayName } from "../domain/links.js";
import { pageTitle } from "../domain/pages.js";
import { LINK_FOLDERS } from "../domain/folders.js";
import * as store from "../store.js";
import { showToast } from "./toast.js";

const { Section } = store;
const DROP_CLASSES = ["drop-target", "drop-before", "drop-after", "dragging"];

/** What is being dragged: { linkId }, { pageId } or { folderId }, or null for drags from outside. */
let dragging = null;

export const isInternalDrag = () => dragging !== null;

function clearMarks() {
  for (const el of $$(DROP_CLASSES.map((c) => `.${c}`).join(","))) el.classList.remove(...DROP_CLASSES);
}

function startDrag(e) {
  const linkEl = e.target.closest?.("#content [data-link-id]");
  const pageEl = e.target.closest?.("#content [data-page-id]");
  const folderEl = e.target.closest?.("[data-folder-id]");

  if (linkEl) {
    const link = store.getLink(linkEl.dataset.linkId);
    dragging = { linkId: link.id };
    e.dataTransfer.effectAllowed = "copyMove";
    e.dataTransfer.setData("text/uri-list", link.url);
    e.dataTransfer.setData("text/plain", link.url);
    requestAnimationFrame(() => linkEl.classList.add("dragging"));
  } else if (pageEl) {
    const page = store.getPage(pageEl.dataset.pageId);
    dragging = { pageId: page.id };
    e.dataTransfer.effectAllowed = "copyMove";
    e.dataTransfer.setData("text/uri-list", page.url);
    e.dataTransfer.setData("text/plain", page.url);
    requestAnimationFrame(() => pageEl.classList.add("dragging"));
  } else if (folderEl) {
    dragging = { folderId: folderEl.dataset.folderId };
    e.dataTransfer.effectAllowed = "move";
    // A lane is dragged by its header but shows the whole lane.
    const lane = folderEl.closest(".lane");
    if (lane) {
      const box = lane.getBoundingClientRect();
      e.dataTransfer.setDragImage(lane, e.clientX - box.left, e.clientY - box.top);
      requestAnimationFrame(() => lane.classList.add("dragging"));
    }
  }
}

const canReorder = () => store.prefs().sort === "manual" && store.section() !== Section.RECENT;

const kindOfFolderEl = (el) => store.folderKind(store.getFolder(el.dataset.folderId));

/** Where the pointer would drop the current drag, or null if nowhere. */
function dropTarget(e) {
  if (dragging?.folderId) {
    const folderEl = e.target.closest("[data-folder-id]");
    const fits =
      folderEl &&
      folderEl.dataset.folderId !== dragging.folderId &&
      kindOfFolderEl(folderEl) === store.folderKind(store.getFolder(dragging.folderId));
    return fits ? { kind: "folder-order", el: folderEl } : null;
  }

  // Things only go in folders of their kind: links in link folders, pages in their list's folders.
  const navFolder = e.target.closest("#nav [data-folder-id]");
  if (navFolder) {
    const kind = dragging.pageId ? store.getPage(dragging.pageId)?.list : LINK_FOLDERS;
    return kindOfFolderEl(navFolder) === kind ? { kind: "into-folder", el: navFolder, folderId: navFolder.dataset.folderId } : null;
  }
  // Saved pages can only be filed into a folder in the sidebar.
  if (dragging.pageId) return null;

  const pinned = e.target.closest('[data-drop="pin"]');
  if (pinned) return { kind: "pin", el: pinned };

  const linkEl = e.target.closest("#content [data-link-id]");
  if (linkEl) {
    if (linkEl.dataset.linkId === dragging.linkId || !canReorder()) return null;
    const box = linkEl.getBoundingClientRect();
    const after =
      store.view() !== "grid" ? e.clientY > box.top + box.height / 2 : e.clientX > box.left + box.width / 2;
    return { kind: "link-order", el: linkEl, after };
  }

  const group = e.target.closest("[data-drop-folder]");
  if (group) return { kind: "into-folder", el: group, folderId: group.dataset.dropFolder || null };
  return null;
}

function markTarget(target) {
  if (target.kind === "link-order") target.el.classList.add(target.after ? "drop-after" : "drop-before");
  else target.el.classList.add("drop-target");
}

function dropLink(link, target) {
  if (target.kind === "pin") {
    store.setPinned(link.id, true);
    showToast(`Pinned ${displayName(link)}`);
  } else if (target.kind === "into-folder") {
    if ((link.folderId ?? null) === target.folderId) return;
    store.moveLink(link.id, target.folderId);
    const folder = store.getFolder(target.folderId);
    showToast(folder ? `Moved ${displayName(link)} to ${folder.name}` : `${displayName(link)} is now unfiled`);
  } else if (target.kind === "link-order") {
    // In All links, dropping into another folder's group moves the link there.
    store.placeLink(link.id, target.el.dataset.linkId, {
      after: target.after,
      joinFolder: store.section() === Section.ALL,
    });
  }
}

function dropPage(page, folderId) {
  if (page.folderId === folderId) return;
  store.movePageToFolder(page.id, folderId);
  showToast(`Moved ${pageTitle(page)} to ${store.getFolder(folderId)?.name}`);
}

export function installDragDrop() {
  document.addEventListener("dragstart", startDrag);

  document.addEventListener("dragend", () => {
    dragging = null;
    clearMarks();
  });

  document.addEventListener("dragover", (e) => {
    if (!dragging) return;
    const target = dropTarget(e);
    clearMarks();
    if (!target) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    markTarget(target);
  });

  document.addEventListener("drop", (e) => {
    if (!dragging) return;
    e.preventDefault();
    const target = dropTarget(e);
    clearMarks();
    if (!target) return;
    if (target.kind === "folder-order") store.placeFolder(dragging.folderId, target.el.dataset.folderId);
    else if (dragging.pageId) dropPage(store.getPage(dragging.pageId), target.folderId);
    else dropLink(store.getLink(dragging.linkId), target);
  });
}
