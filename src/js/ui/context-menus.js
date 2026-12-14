import { SORT_OPTIONS } from "../domain/links.js";
import { LISTS } from "../domain/pages.js";
import { LINK_FOLDERS } from "../domain/folders.js";
import { plural } from "../lib/util.js";
import * as store from "../store.js";
import * as actions from "./actions.js";
import { openCaptureHelp } from "./capture-help.js";
import { openFolderEditor } from "./folder-editor.js";
import { openLinkEditor } from "./link-editor.js";
import { SEPARATOR, showMenu } from "./menu.js";
import { isRunning, restartServer, showOutput, stopServer } from "./servers.js";

export function showLinkMenu(link, point) {
  showMenu(point, [
    { label: "Open in browser", icon: "open", shortcut: "↵", run: () => actions.openLink(link) },
    { label: "Copy address", icon: "copy", run: () => actions.copyAddress(link) },
    SEPARATOR,
    { label: "Edit…", icon: "edit", shortcut: "⌘E", run: () => openLinkEditor({ link }) },
    { label: link.pinned ? "Unpin" : "Pin", icon: "pin", shortcut: "⌘D", run: () => actions.togglePin(link) },
    { label: "Refresh name and icon", icon: "refresh", run: () => actions.refreshLink(link) },
    ...serverItems(link),
    SEPARATOR,
    { heading: "Move to" },
    ...store.folders(LINK_FOLDERS).map((folder) => ({
      label: folder.name,
      swatch: folder.color,
      checked: link.folderId === folder.id,
      run: () => store.moveLink(link.id, folder.id),
    })),
    { label: "Unfiled", checked: !store.getFolder(link.folderId), run: () => store.moveLink(link.id, null) },
    {
      label: "New folder…",
      icon: "plus",
      run: () => openFolderEditor({ kind: LINK_FOLDERS, onCreate: (f) => store.moveLink(link.id, f.id) }),
    },
    SEPARATOR,
    { label: "Delete", icon: "trash", shortcut: "⌘⌫", danger: true, run: () => actions.deleteLink(link) },
  ]);
}

function serverItems(link) {
  if (!link.server) return [];
  const running = isRunning(link.id);
  return [
    SEPARATOR,
    { heading: "Server" },
    running
      ? { label: "Stop server", icon: "stop", run: () => stopServer(link) }
      : { label: "Start server and open", icon: "play", run: () => actions.openLink(link) },
    running && { label: "Restart server", icon: "refresh", run: () => restartServer(link) },
    { label: "Show output", icon: "terminal", run: () => showOutput(link) },
  ].filter(Boolean);
}

export function showPageMenu(page, point) {
  const other = page.list === store.Section.LATER ? store.Section.BOOKMARKS : store.Section.LATER;
  showMenu(point, [
    { label: "Open in browser", icon: "open", shortcut: "↵", run: () => actions.openPage(page) },
    { label: "Copy address", icon: "copy", run: () => actions.copyAddress(page) },
    SEPARATOR,
    page.list === store.Section.LATER && {
      label: page.readAt ? "Mark as not done" : "Mark as done",
      icon: page.readAt ? "undo" : "check",
      run: () => actions.toggleRead(page),
    },
    { label: `Move to ${LISTS[other].label}`, icon: other === store.Section.LATER ? "later" : "bookmark", run: () => actions.movePage(page, other) },
    { label: "Add to launcher…", icon: "plus", run: () => openLinkEditor({ url: page.url, folderId: null }) },
    SEPARATOR,
    { heading: "Folder" },
    ...store.folders(page.list).map((folder) => ({
      label: folder.name,
      swatch: folder.color,
      checked: page.folderId === folder.id,
      run: () => actions.movePageToFolder(page, folder.id),
    })),
    { label: "Unfiled", checked: !store.getFolder(page.folderId), run: () => actions.movePageToFolder(page, null) },
    {
      label: "New folder…",
      icon: "plus",
      run: () => openFolderEditor({ kind: page.list, onCreate: (f) => actions.movePageToFolder(page, f.id) }),
    },
    SEPARATOR,
    { label: "Delete", icon: "trash", shortcut: "⌘⌫", danger: true, run: () => actions.deletePage(page) },
  ].filter(Boolean));
}

export function showFolderMenu(folder, point) {
  const kind = store.folderKind(folder);
  const siblings = store.folders(kind);
  const position = siblings.indexOf(folder);
  const openItems =
    kind === LINK_FOLDERS
      ? openLinksItems(store.linksIn(store.Section.folder(folder.id)), folder)
      : openPagesItems(store.pagesInFolder(folder.id).filter((p) => !p.readAt), kind);
  showMenu(point, [
    ...openItems,
    SEPARATOR,
    { label: "Edit…", icon: "edit", run: () => openFolderEditor({ folder }) },
    { label: "Move to top", disabled: position <= 0, run: () => store.shiftFolder(folder.id, -Infinity) },
    { label: "Move up", icon: "up", disabled: position <= 0, run: () => store.shiftFolder(folder.id, -1) },
    { label: "Move down", icon: "down", disabled: position >= siblings.length - 1, run: () => store.shiftFolder(folder.id, 1) },
    { label: "Move to bottom", disabled: position >= siblings.length - 1, run: () => store.shiftFolder(folder.id, Infinity) },
    SEPARATOR,
    { label: "Delete folder", icon: "trash", danger: true, run: () => actions.deleteFolder(folder) },
  ]);
}

const openLinksItems = (links, folder) => [
  {
    label: links.length ? `Open all ${plural(links.length, "link")}` : "Open all",
    icon: "open",
    disabled: !links.length,
    run: () => actions.openAll(links),
  },
  { label: "Add link here…", icon: "plus", run: () => openLinkEditor({ folderId: folder.id }) },
];

/** Later folders open what's still waiting; Bookmarks folders open everything. */
const openPagesItems = (pages, kind) => [
  {
    label: pages.length ? `Open all ${plural(pages.length, LISTS[kind].item)}` : "Open all",
    icon: "open",
    disabled: !pages.length,
    run: async () => {
      for (const page of pages) await actions.openPage(page);
    },
  },
];

/** Right-clicking Later or Bookmarks in the sidebar. */
export function showListMenu(list, point) {
  showMenu(point, [
    { label: "New folder…", icon: "plus", run: () => openFolderEditor({ kind: list }) },
    { label: "Save from your browser…", icon: list === store.Section.LATER ? "later" : "bookmark", run: () => openCaptureHelp() },
  ]);
}

export function showSortMenu(point) {
  const current = store.prefs().sort;
  showMenu(point, [
    { heading: "Sort by" },
    ...SORT_OPTIONS.map((option) => ({
      label: option.label,
      checked: option.id === current,
      run: () => store.setPref("sort", option.id),
    })),
  ]);
}
