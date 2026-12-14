/**
 * The library (links, folders, saved pages, preferences) and the current section.
 * Every change goes through a function here, which saves and notifies subscribers.
 */

import { loadLibrary, saveLibrary } from "./backend.js";
import { debounce, uid } from "./lib/util.js";
import { sortLinks } from "./domain/links.js";
import { LISTS, byNewest, savePageInto } from "./domain/pages.js";
import { DEFAULT_REMINDER } from "./domain/later.js";
import { LINK_FOLDERS, findFolderNamed, kindOf, splitSharedFolders } from "./domain/folders.js";

/* ---------------------------------------------------------------- sections */

const FOLDER_PREFIX = "folder:";

export const Section = {
  ALL: "all",
  PINNED: "pinned",
  RECENT: "recent",
  /** Saved-page sections are named after their list. */
  LATER: "later",
  BOOKMARKS: "bookmarks",
  isSaved: (section) => section in LISTS,
  folder: (id) => FOLDER_PREFIX + id,
  folderId: (section) => (section.startsWith(FOLDER_PREFIX) ? section.slice(FOLDER_PREFIX.length) : null),
};

/** The collapsed-state key for the "Unfiled" group in All links. */
export const UNFILED = "_";

const RECENT_LIMIT = 40;

/* ---------------------------------------------------------------- state */

const LIBRARY_VERSION = 2;

const emptyLibrary = () => ({
  version: LIBRARY_VERSION,
  folders: [],
  links: [],
  pages: [],
  prefs: { view: "grid", sort: "manual", collapsed: {}, reminder: { ...DEFAULT_REMINDER } },
});

let library = emptyLibrary();
let currentSection = Section.ALL;
const listeners = new Set();
let reportError = console.error;

const persist = debounce(() => {
  saveLibrary(JSON.stringify(library)).catch((e) => reportError(`Couldn't save changes: ${e}`));
}, 200);

function notify() {
  for (const listener of listeners) listener();
}

function commit() {
  persist();
  notify();
}

/** A saved library, brought up to date. Version 2 gave folders a kind. */
function upgrade(saved) {
  const upgraded = { ...emptyLibrary(), ...saved, prefs: { ...emptyLibrary().prefs, ...saved.prefs } };
  if ((saved.version ?? 1) < 2) splitSharedFolders(upgraded, uid);
  upgraded.version = LIBRARY_VERSION;
  return upgraded;
}

export async function init({ onError }) {
  reportError = onError;
  try {
    const json = await loadLibrary();
    if (json) {
      const saved = JSON.parse(json);
      library = upgrade(saved);
      if (saved.version !== LIBRARY_VERSION) persist();
    }
  } catch (e) {
    reportError(`Couldn't read your library: ${e}`);
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The whole library as JSON, as it is saved and backed up. */
export const snapshot = () => JSON.stringify(library);

/** Whether there's anything worth keeping. */
export const isEmpty = () => !library.links.length && !library.folders.length && !library.pages.length;

/**
 * Replaces the whole library, e.g. with a backup. Throws, changing nothing, if
 * `json` isn't a Rush library. Saved straight away rather than after the usual pause.
 */
export function replaceLibrary(json) {
  const saved = JSON.parse(json);
  if (!saved || !Array.isArray(saved.links) || !Array.isArray(saved.folders)) {
    throw new Error("That backup isn't a Rush library");
  }
  library = upgrade(saved);
  currentSection = Section.ALL;
  persist.cancel();
  notify();
  return saveLibrary(snapshot());
}

/** Re-renders without changing anything, e.g. so relative times stay fresh. */
export const refresh = notify;

/* ---------------------------------------------------------------- queries */

export const allLinks = () => library.links;
/** The folders of one kind: LINK_FOLDERS, or a saved-page list ("later", "bookmarks"). */
export const folders = (kind) => library.folders.filter((f) => kindOf(f) === kind);
export const allFolders = () => library.folders;
export const folderKind = kindOf;
export const prefs = () => library.prefs;
export const getLink = (id) => library.links.find((l) => l.id === id) ?? null;
export const getFolder = (id) => library.folders.find((f) => f.id === id) ?? null;
export const linksInFolder = (folderId) => library.links.filter((l) => l.folderId === folderId);
export const findByUrl = (url, exceptId) => library.links.find((l) => l.url === url && l.id !== exceptId) ?? null;
export const allPages = () => library.pages;
export const getPage = (id) => library.pages.find((p) => p.id === id) ?? null;
/** A list's pages, newest first. */
export const pagesIn = (list) => byNewest(library.pages.filter((p) => p.list === list));
export const pagesInFolder = (folderId) => byNewest(library.pages.filter((p) => p.folderId === folderId));
export const unreadCount = () => library.pages.filter((p) => p.list === Section.LATER && !p.readAt).length;
export const isCollapsed = (groupKey) => !!library.prefs.collapsed[groupKey];

export const section = () => currentSection;

/** The saved-page list a section shows: Later, Bookmarks, or one of their folders. Null for link sections. */
export function savedList(s = currentSection) {
  if (Section.isSaved(s)) return s;
  const folder = getFolder(Section.folderId(s));
  return folder && kindOf(folder) !== LINK_FOLDERS ? kindOf(folder) : null;
}

/** The kind of folder that belongs in a section, e.g. for New folder. */
export const folderKindFor = (s = currentSection) => savedList(s) ?? LINK_FOLDERS;

/** Lanes need folders to lay out side by side, so they only apply in All links when there are some. */
export const lanesAvailable = () => currentSection === Section.ALL && folders(LINK_FOLDERS).length > 0;
export const VIEWS = ["grid", "list", "lanes"];
/** The view actually shown: the saved preference, with lanes falling back to the grid where they don't apply. */
export const view = () => (library.prefs.view === "lanes" && !lanesAvailable() ? "grid" : library.prefs.view);

/** Sidebar order, used for ⌘1–9. */
export const sectionOrder = () => {
  const folderSections = (kind) => folders(kind).map((f) => Section.folder(f.id));
  return [
    Section.ALL, Section.PINNED, Section.RECENT,
    Section.LATER, ...folderSections(Section.LATER),
    Section.BOOKMARKS, ...folderSections(Section.BOOKMARKS),
    ...folderSections(LINK_FOLDERS),
  ];
};

export function sectionTitle(s = currentSection) {
  if (s === Section.PINNED) return "Pinned";
  if (s === Section.RECENT) return "Recently opened";
  if (Section.isSaved(s)) return LISTS[s].label;
  const folderId = Section.folderId(s);
  if (folderId) return getFolder(folderId)?.name ?? "Folder";
  return "All links";
}

export function linksIn(s = currentSection) {
  const { sort } = library.prefs;
  if (s === Section.PINNED) return sortLinks(library.links.filter((l) => l.pinned), sort);
  if (Section.isSaved(s)) return [];
  if (s === Section.RECENT) {
    return sortLinks(library.links.filter((l) => l.lastOpenedAt), "recent").slice(0, RECENT_LIMIT);
  }
  const folderId = Section.folderId(s);
  if (folderId) return sortLinks(linksInFolder(folderId), sort);
  return sortLinks(library.links, sort);
}

/**
 * Splits links into one group per folder (in sidebar order), then Unfiled. Empty groups are dropped,
 * unless `keepEmptyFolders`, which keeps empty folders (never an empty Unfiled) so they can take drops.
 */
export function groupByFolder(links, { keepEmptyFolders = false } = {}) {
  const groups = folders(LINK_FOLDERS).map((folder) => ({
    key: folder.id,
    folder,
    links: links.filter((l) => l.folderId === folder.id),
  }));
  groups.push({ key: UNFILED, folder: null, links: links.filter((l) => !getFolder(l.folderId)) });
  return groups.filter((g) => g.links.length || (keepEmptyFolders && g.folder));
}

/* ---------------------------------------------------------------- navigation */

export function setSection(s) {
  const folderId = Section.folderId(s);
  currentSection = folderId && !getFolder(folderId) ? Section.ALL : s;
  notify();
}

/* ---------------------------------------------------------------- links */

const nextOrder = () => Math.max(0, ...library.links.map((l) => l.order ?? 0)) + 1;

export function addLink(fields) {
  const link = {
    id: uid(),
    createdAt: Date.now(),
    order: nextOrder(),
    pinned: false,
    openCount: 0,
    lastOpenedAt: null,
    folderId: null,
    ...fields,
  };
  library.links.push(link);
  commit();
  return link;
}

export function updateLink(id, changes) {
  const link = getLink(id);
  if (!link) return null;
  Object.assign(link, changes);
  commit();
  return link;
}

/** Fills in what a metadata lookup found, keeping a name the person typed. */
export function applySiteDetails(id, { name, icon, color, description }) {
  const link = getLink(id);
  if (!link) return;
  updateLink(id, {
    icon: icon ?? link.icon,
    color: color ?? link.color,
    description: description || link.description,
    name: link.nameTouched ? link.name : name,
  });
}

/** Removes a link and returns a function that puts it back. */
export function deleteLink(id) {
  const index = library.links.findIndex((l) => l.id === id);
  if (index < 0) return () => {};
  const [link] = library.links.splice(index, 1);
  commit();
  return () => {
    library.links.splice(index, 0, link);
    commit();
  };
}

export const setPinned = (id, pinned) => updateLink(id, { pinned });
export const moveLink = (id, folderId) => updateLink(id, { folderId: folderId || null });

/** Records an open without re-rendering, so the launch animation can play. */
export function recordOpen(id) {
  const link = getLink(id);
  if (!link) return;
  link.lastOpenedAt = Date.now();
  link.openCount = (link.openCount ?? 0) + 1;
  persist();
}

/** Moves a link next to another in manual order, optionally joining that link's folder. */
export function placeLink(id, targetId, { after, joinFolder }) {
  const link = getLink(id);
  const target = getLink(targetId);
  if (!link || !target || link === target) return;
  const ordered = sortLinks(library.links, "manual").filter((l) => l !== link);
  ordered.splice(ordered.indexOf(target) + (after ? 1 : 0), 0, link);
  ordered.forEach((l, i) => (l.order = i));
  if (joinFolder) link.folderId = target.folderId ?? null;
  commit();
}

/* ---------------------------------------------------------------- saved pages */

/**
 * Saves to Later or Bookmarks. Returns { page, isNew }. A capture can carry
 * `newFolder: { name, color }` to file it in a folder made for it (or the one of that name already in the list).
 */
export function savePage({ newFolder, ...capture }) {
  if (newFolder?.name?.trim()) {
    const name = newFolder.name.trim();
    const folder = findFolderNamed(library.folders, capture.list, name) ?? addFolder({ name, color: newFolder.color, kind: capture.list });
    capture.folderId = folder.id;
  } else if (capture.folderId && kindOf(getFolder(capture.folderId)) !== capture.list) {
    capture.folderId = null;
  }
  const result = savePageInto(library.pages, capture, { id: uid() });
  commit();
  return result;
}

export function updatePage(id, changes) {
  const page = getPage(id);
  if (page) Object.assign(page, changes);
  commit();
}

export const setRead = (id, read) => updatePage(id, { readAt: read ? Date.now() : null });

export const movePageToFolder = (id, folderId) => updatePage(id, { folderId: folderId || null });

/** Moves a page to the other list, where it starts unread, into that list's folder of the same name if there is one. */
export function movePage(id, list) {
  const folder = getFolder(getPage(id)?.folderId);
  const match = folder && findFolderNamed(library.folders, list, folder.name);
  updatePage(id, { list, readAt: null, savedAt: Date.now(), folderId: match?.id ?? null });
}

/** Removes a page and returns a function that puts it back. */
export function deletePage(id) {
  const index = library.pages.findIndex((p) => p.id === id);
  if (index < 0) return () => {};
  const [page] = library.pages.splice(index, 1);
  commit();
  return () => {
    library.pages.splice(index, 0, page);
    commit();
  };
}

/* ---------------------------------------------------------------- folders */

export function addFolder({ name, color, kind = LINK_FOLDERS }) {
  const folder = { id: uid(), name, color, kind };
  library.folders.push(folder);
  commit();
  return folder;
}

export function updateFolder(id, changes) {
  const folder = getFolder(id);
  if (folder) Object.assign(folder, changes);
  commit();
}

/** Deletes a folder (what was in it becomes unfiled). Returns how many things that unfiled, and a function that undoes it. */
export function deleteFolder(id) {
  const index = library.folders.findIndex((f) => f.id === id);
  if (index < 0) return { restore: () => {}, unfiled: 0 };
  const [folder] = library.folders.splice(index, 1);
  const unfiled = linksInFolder(id);
  const unfiledPages = library.pages.filter((p) => p.folderId === id);
  unfiled.forEach((l) => (l.folderId = null));
  unfiledPages.forEach((p) => (p.folderId = null));
  if (Section.folderId(currentSection) === id) currentSection = Section.ALL;
  commit();
  return {
    unfiled: unfiled.length + unfiledPages.length,
    restore() {
      library.folders.splice(index, 0, folder);
      unfiled.forEach((l) => (l.folderId = id));
      unfiledPages.forEach((p) => (p.folderId = id));
      commit();
    },
  };
}

/** Moves a folder to where another of its kind is, in the sidebar and the lanes. */
export function placeFolder(id, targetId) {
  const from = library.folders.findIndex((f) => f.id === id);
  const to = library.folders.findIndex((f) => f.id === targetId);
  if (from < 0 || to < 0 || from === to || kindOf(library.folders[from]) !== kindOf(library.folders[to])) return;
  const [folder] = library.folders.splice(from, 1);
  library.folders.splice(to, 0, folder);
  commit();
}

/** Moves a folder `step` places earlier (negative) or later among its kind; ±Infinity moves it to the top or bottom. */
export function shiftFolder(id, step) {
  const siblings = folders(kindOf(getFolder(id)));
  const from = siblings.findIndex((f) => f.id === id);
  const to = Math.max(0, Math.min(siblings.length - 1, from + step));
  if (from >= 0 && to !== from) placeFolder(id, siblings[to].id);
}

/* ---------------------------------------------------------------- preferences */

export function setPref(key, value) {
  library.prefs[key] = value;
  commit();
}

/** Changes the weekly Later reminder. Turning it on starts from now, so a slot already past doesn't fire. */
export function setReminder(changes) {
  const current = { ...DEFAULT_REMINDER, ...library.prefs.reminder };
  const turnedOn = changes.enabled && !current.enabled;
  library.prefs.reminder = { ...current, ...changes, ...(turnedOn && { enabledAt: Date.now() }) };
  commit();
}

export const reminder = () => ({ ...DEFAULT_REMINDER, ...library.prefs.reminder });

export function toggleCollapsed(groupKey) {
  library.prefs.collapsed[groupKey] = !library.prefs.collapsed[groupKey];
  commit();
}
