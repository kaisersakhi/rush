/**
 * Folders come in three kinds, each with its own set: launcher links, Later
 * pages and Bookmarks. A folder's kind is fixed; things only go in folders of their kind.
 */

export const LINK_FOLDERS = "links";

/** Folders saved before kinds existed held links. */
export const kindOf = (folder) => folder?.kind ?? LINK_FOLDERS;

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The folder of `kind` called `name` (ignoring case), if there is one. */
export const findFolderNamed = (folders, kind, name) =>
  folders.find((f) => kindOf(f) === kind && sameName(f.name, name)) ?? null;

/**
 * Libraries from before kinds shared one set of folders between links and saved
 * pages. This gives each folder a kind and moves its pages into a Later or
 * Bookmarks folder of the same name and colour, placed right after it. A shared
 * folder that held only pages doesn't stay behind as an empty links folder.
 * Changes `library` in place; `newId` makes ids for the new folders.
 */
export function splitSharedFolders(library, newId) {
  const folders = [];
  for (const folder of library.folders) {
    if (folder.kind) {
      folders.push(folder);
      continue;
    }
    const pages = library.pages.filter((p) => p.folderId === folder.id);
    const hasLinks = library.links.some((l) => l.folderId === folder.id);
    if (hasLinks || !pages.length) folders.push({ ...folder, kind: LINK_FOLDERS });
    for (const list of ["later", "bookmarks"]) {
      const inList = pages.filter((p) => p.list === list);
      if (!inList.length) continue;
      const copy = { id: newId(), name: folder.name, color: folder.color, kind: list };
      folders.push(copy);
      for (const page of inList) page.folderId = copy.id;
    }
  }
  library.folders = folders;
  return library;
}
