/**
 * The library (links, folders, preferences) and the current section.
 * Every change goes through a function here, which saves and notifies subscribers.
 */

import { loadLibrary, saveLibrary } from "./backend.js";
import { debounce, uid } from "./lib/util.js";
import { sortLinks } from "./domain/links.js";

/* ---------------------------------------------------------------- sections */

const FOLDER_PREFIX = "folder:";

export const Section = {
  ALL: "all",
  PINNED: "pinned",
  RECENT: "recent",
  folder: (id) => FOLDER_PREFIX + id,
  folderId: (section) => (section.startsWith(FOLDER_PREFIX) ? section.slice(FOLDER_PREFIX.length) : null),
};

/** The collapsed-state key for the "Unfiled" group in All links. */
export const UNFILED = "_";

const RECENT_LIMIT = 40;

/* ---------------------------------------------------------------- state */

const emptyLibrary = () => ({
  version: 1,
  folders: [],
  links: [],
  prefs: { view: "grid", sort: "manual", collapsed: {} },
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

export async function init({ onError }) {
  reportError = onError;
  try {
    const json = await loadLibrary();
    if (json) {
      const saved = JSON.parse(json);
      library = { ...emptyLibrary(), ...saved, prefs: { ...emptyLibrary().prefs, ...saved.prefs } };
    }
  } catch (e) {
    reportError(`Couldn't read your library: ${e}`);
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-renders without changing anything, e.g. so relative times stay fresh. */
export const refresh = notify;

/* ---------------------------------------------------------------- queries */

export const allLinks = () => library.links;
export const folders = () => library.folders;
export const prefs = () => library.prefs;
export const getLink = (id) => library.links.find((l) => l.id === id) ?? null;
export const getFolder = (id) => library.folders.find((f) => f.id === id) ?? null;
export const linksInFolder = (folderId) => library.links.filter((l) => l.folderId === folderId);
export const findByUrl = (url, exceptId) => library.links.find((l) => l.url === url && l.id !== exceptId) ?? null;
export const isCollapsed = (groupKey) => !!library.prefs.collapsed[groupKey];

export const section = () => currentSection;

/** Sidebar order, used for ⌘1–9. */
export const sectionOrder = () => [Section.ALL, Section.PINNED, Section.RECENT, ...library.folders.map((f) => Section.folder(f.id))];

export function sectionTitle(s = currentSection) {
  if (s === Section.PINNED) return "Pinned";
  if (s === Section.RECENT) return "Recently opened";
  const folderId = Section.folderId(s);
  if (folderId) return getFolder(folderId)?.name ?? "Folder";
  return "All links";
}

export function linksIn(s = currentSection) {
  const { sort } = library.prefs;
  if (s === Section.PINNED) return sortLinks(library.links.filter((l) => l.pinned), sort);
  if (s === Section.RECENT) {
    return sortLinks(library.links.filter((l) => l.lastOpenedAt), "recent").slice(0, RECENT_LIMIT);
  }
  const folderId = Section.folderId(s);
  if (folderId) return sortLinks(linksInFolder(folderId), sort);
  return sortLinks(library.links, sort);
}

/** Splits links into one group per folder (in sidebar order), then Unfiled. Empty groups are dropped. */
export function groupByFolder(links) {
  const groups = library.folders.map((folder) => ({
    key: folder.id,
    folder,
    links: links.filter((l) => l.folderId === folder.id),
  }));
  groups.push({ key: UNFILED, folder: null, links: links.filter((l) => !getFolder(l.folderId)) });
  return groups.filter((g) => g.links.length);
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

/* ---------------------------------------------------------------- folders */

export function addFolder({ name, color }) {
  const folder = { id: uid(), name, color };
  library.folders.push(folder);
  commit();
  return folder;
}

export function updateFolder(id, changes) {
  const folder = getFolder(id);
  if (folder) Object.assign(folder, changes);
  commit();
}

/** Deletes a folder (its links become unfiled) and returns a function that undoes it. */
export function deleteFolder(id) {
  const index = library.folders.findIndex((f) => f.id === id);
  if (index < 0) return { restore: () => {}, unfiled: 0 };
  const [folder] = library.folders.splice(index, 1);
  const unfiled = linksInFolder(id);
  unfiled.forEach((l) => (l.folderId = null));
  if (Section.folderId(currentSection) === id) currentSection = Section.ALL;
  commit();
  return {
    unfiled: unfiled.length,
    restore() {
      library.folders.splice(index, 0, folder);
      unfiled.forEach((l) => (l.folderId = id));
      commit();
    },
  };
}

/** Moves a folder to where another one is in the sidebar. */
export function placeFolder(id, targetId) {
  const from = library.folders.findIndex((f) => f.id === id);
  const to = library.folders.findIndex((f) => f.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const [folder] = library.folders.splice(from, 1);
  library.folders.splice(to, 0, folder);
  commit();
}

/* ---------------------------------------------------------------- preferences */

export function setPref(key, value) {
  library.prefs[key] = value;
  commit();
}

export function toggleCollapsed(groupKey) {
  library.prefs.collapsed[groupKey] = !library.prefs.collapsed[groupKey];
  commit();
}
