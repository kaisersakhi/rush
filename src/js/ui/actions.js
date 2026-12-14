/** Things a person does to links, folders and saved pages, with their on-screen feedback. */

import { openUrl } from "../backend.js";
import { displayName } from "../domain/links.js";
import { LISTS, pageTitle } from "../domain/pages.js";
import { host } from "../domain/url.js";
import { plural } from "../lib/util.js";
import * as store from "../store.js";
import { linkElement } from "./focus.js";
import { fetchPageDetails, fetchSiteDetails } from "./site-details.js";
import { ensureServer, isRunning, stopServer } from "./servers.js";
import { showToast } from "./toast.js";

const LAUNCH_ANIMATION_MS = 500;

export async function openLink(link) {
  // A dev-server link starts its server first if nothing answers yet.
  if (link.server && !(await ensureServer(link))) return;
  try {
    await openUrl(link.url);
  } catch (e) {
    showToast(`Couldn't open ${displayName(link)}: ${e}`);
    return;
  }
  store.recordOpen(link.id);
  playLaunch(linkElement(link.id));
  // Recently opened reorders after an open; wait for the animation first.
  if (store.section() === store.Section.RECENT) setTimeout(store.refresh, LAUNCH_ANIMATION_MS);
}

function playLaunch(el) {
  if (!el) return;
  el.classList.remove("launching");
  void el.offsetWidth; // restart the animation if it is already running
  el.classList.add("launching");
  el.addEventListener("animationend", () => el.classList.remove("launching"), { once: true });
}

export async function openAll(links) {
  for (const link of links) await openLink(link);
}

export function deleteLink(link) {
  if (isRunning(link.id)) stopServer(link);
  const restore = store.deleteLink(link.id);
  showToast(`Deleted ${displayName(link)}`, { label: "Undo", run: restore });
}

export function togglePin(link) {
  store.setPinned(link.id, !link.pinned);
}

export async function copyAddress(link) {
  await navigator.clipboard.writeText(link.url);
  showToast("Address copied");
}

export async function refreshLink(link) {
  showToast(`Refreshing ${displayName(link)}…`);
  try {
    const details = await fetchSiteDetails(link.url);
    store.applySiteDetails(link.id, details);
    showToast(
      details.reachable
        ? `Refreshed ${displayName(link)}`
        : `${host(link.url)} didn't respond, so only the icon was checked`
    );
  } catch (e) {
    showToast(`Couldn't refresh ${displayName(link)}: ${e}`);
  }
}

/** Handles a click on a folder's up/down button. Returns whether it was one. */
export function moveFolderFromClick(e) {
  const button = e.target.closest("[data-move-folder]");
  if (!button) return false;
  const { moveFolder: id, step } = button.dataset;
  store.shiftFolder(id, Number(step) * (e.shiftKey ? Infinity : 1));
  // The list re-rendered: keep focus on the button that moved, so arrows can be pressed again from the keyboard.
  document.querySelector(`[data-move-folder="${CSS.escape(id)}"][data-step="${step}"]:not(:disabled)`)?.focus({ preventScroll: true });
  return true;
}

export function deleteFolder(folder) {
  const kind = store.folderKind(folder);
  const { restore, unfiled } = store.deleteFolder(folder.id);
  const item = LISTS[kind]?.item ?? "link";
  const note = unfiled ? `. Its ${plural(unfiled, item)} ${unfiled === 1 ? "is" : "are"} now unfiled` : "";
  showToast(`Deleted ${folder.name}${note}`, { label: "Undo", run: restore });
}

/* ---------------------------------------------------------------- saved pages */

/** Saves a page to Later or Bookmarks, then fills in its icon (and title, if it came without one). */
export async function savePage(capture) {
  const { page, isNew } = store.savePage(capture);
  const folder = store.getFolder(page.folderId);
  const list = LISTS[page.list].label + (folder ? ` in ${folder.name}` : "");
  showToast(isNew ? `Saved to ${list}` : `Already in ${list}, so it moved to the top`);
  if (page.icon && page.title) return;
  try {
    const details = await fetchPageDetails(page.url);
    store.updatePage(page.id, {
      icon: page.icon ?? details.icon,
      color: page.color ?? details.color,
      title: page.title || details.title,
    });
  } catch {
    // The page keeps its letter icon and address; nothing to tell the person.
  }
}

export async function openPage(page) {
  try {
    await openUrl(page.url);
  } catch (e) {
    showToast(`Couldn't open ${pageTitle(page)}: ${e}`);
  }
}

export function toggleRead(page) {
  const read = !page.readAt;
  store.setRead(page.id, read);
  if (read) showToast("Marked as done", { label: "Undo", run: () => store.setRead(page.id, false) });
}

export function movePage(page, list) {
  store.movePage(page.id, list);
  showToast(`Moved to ${LISTS[list].label}`);
}

export function movePageToFolder(page, folderId) {
  store.movePageToFolder(page.id, folderId);
  const folder = store.getFolder(folderId);
  showToast(folder ? `Moved ${pageTitle(page)} to ${folder.name}` : `${pageTitle(page)} is now unfiled`);
}

export function deletePage(page) {
  const restore = store.deletePage(page.id);
  showToast(`Deleted ${pageTitle(page)}`, { label: "Undo", run: restore });
}
