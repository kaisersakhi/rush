/** Saved pages: articles in Read later and references in Bookmarks, kept apart from launcher links. */

import { prettyUrl } from "./url.js";

export const LISTS = {
  later: { label: "Read later", item: "page" },
  bookmarks: { label: "Bookmarks", item: "bookmark" },
};

export const pageTitle = (page) => page.title || prettyUrl(page.url);

/** Newest first. */
export const byNewest = (pages) => [...pages].sort((a, b) => b.savedAt - a.savedAt);

/**
 * Saves a page into `pages`, or brings back the one already saved there with
 * the same address: it moves to the top and, in Read later, becomes unread again.
 * A folder given here files it; without one, a page keeps the folder it had.
 * Returns the page and whether it was new.
 */
export function savePageInto(pages, { url, title, list, folderId }, { now = Date.now(), id } = {}) {
  const existing = pages.find((p) => p.url === url && p.list === list);
  if (existing) {
    Object.assign(existing, {
      savedAt: now,
      readAt: null,
      title: title || existing.title,
      folderId: folderId || existing.folderId || null,
    });
    return { page: existing, isNew: false };
  }
  const page = { id, url, title: title || "", list, folderId: folderId || null, savedAt: now, readAt: null, icon: null, color: null };
  pages.push(page);
  return { page, isNew: true };
}
