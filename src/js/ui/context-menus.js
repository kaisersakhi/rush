import { SORT_OPTIONS } from "../domain/links.js";
import { LISTS } from "../domain/pages.js";
import { plural } from "../lib/util.js";
import * as store from "../store.js";
import * as actions from "./actions.js";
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
    ...store.folders().map((folder) => ({
      label: folder.name,
      swatch: folder.color,
      checked: link.folderId === folder.id,
      run: () => store.moveLink(link.id, folder.id),
    })),
    { label: "Unfiled", checked: !store.getFolder(link.folderId), run: () => store.moveLink(link.id, null) },
    { label: "New folder…", icon: "plus", run: () => openFolderEditor({ onCreate: (f) => store.moveLink(link.id, f.id) }) },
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
    { label: "Add to launcher…", icon: "plus", run: () => openLinkEditor({ url: page.url, folderId: page.folderId }) },
    SEPARATOR,
    { heading: "Folder" },
    ...store.folders().map((folder) => ({
      label: folder.name,
      swatch: folder.color,
      checked: page.folderId === folder.id,
      run: () => actions.movePageToFolder(page, folder.id),
    })),
    { label: "Unfiled", checked: !store.getFolder(page.folderId), run: () => actions.movePageToFolder(page, null) },
    { label: "New folder…", icon: "plus", run: () => openFolderEditor({ onCreate: (f) => actions.movePageToFolder(page, f.id) }) },
    SEPARATOR,
    { label: "Delete", icon: "trash", shortcut: "⌘⌫", danger: true, run: () => actions.deletePage(page) },
  ].filter(Boolean));
}

export function showFolderMenu(folder, point) {
  const links = store.linksIn(store.Section.folder(folder.id));
  showMenu(point, [
    {
      label: links.length ? `Open all ${plural(links.length, "link")}` : "Open all",
      icon: "open",
      disabled: !links.length,
      run: () => actions.openAll(links),
    },
    { label: "Add link here…", icon: "plus", run: () => openLinkEditor({ folderId: folder.id }) },
    SEPARATOR,
    { label: "Rename…", icon: "edit", run: () => openFolderEditor({ folder }) },
    { label: "Delete folder", icon: "trash", danger: true, run: () => actions.deleteFolder(folder) },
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
