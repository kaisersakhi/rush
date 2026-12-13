import * as store from "../store.js";
import * as actions from "./actions.js";
import { showLinkMenu, showPageMenu } from "./context-menus.js";
import { isDialogOpen } from "./dialogs.js";
import { focusedLinkElement, focusedPageElement, moveFocus } from "./focus.js";
import { openFolderEditor } from "./folder-editor.js";
import { openLinkEditor } from "./link-editor.js";
import { isMenuOpen } from "./menu.js";
import { openPalette } from "./palette.js";
import { openBackup } from "./backup.js";
import { openHelp } from "./help.js";
import { hasForeignModifier, hasModifier } from "../lib/platform.js";

/** Cycles grid → list → lanes, skipping lanes where they don't apply. */
function toggleView() {
  const views = store.lanesAvailable() ? store.VIEWS : store.VIEWS.filter((v) => v !== "lanes");
  store.setPref("view", views[(views.indexOf(store.view()) + 1) % views.length]);
}

/** Work anywhere, unless a dialog is open. Checked in order. */
const GLOBAL = [
  { key: "k", mod: true, run: () => openPalette() },
  { key: "f", mod: true, run: () => openPalette() },
  { key: "n", mod: true, shift: true, run: () => openFolderEditor() },
  { key: "n", mod: true, run: () => openLinkEditor() },
  { key: "\\", mod: true, run: toggleView },
  { key: ",", mod: true, run: () => openBackup() },
  { key: "?", shift: true, run: () => openHelp() },
];

/** Act on the focused tile or row. */
const ON_LINK = [
  { key: "enter", run: (link) => actions.openLink(link) },
  { key: "e", mod: true, run: (link) => openLinkEditor({ link }) },
  { key: "d", mod: true, run: (link) => actions.togglePin(link) },
  { key: "backspace", mod: true, run: (link) => actions.deleteLink(link) },
  { key: "contextmenu", run: (link, el) => showLinkMenuAt(link, el) },
  { key: "f10", shift: true, run: (link, el) => showLinkMenuAt(link, el) },
];

/** Act on the focused saved-page row. */
const ON_PAGE = [
  { key: "enter", run: (page) => actions.openPage(page) },
  { key: "backspace", mod: true, run: (page) => actions.deletePage(page) },
  { key: "contextmenu", run: (page, el) => showPageMenu(page, menuPoint(el)) },
  { key: "f10", shift: true, run: (page, el) => showPageMenu(page, menuPoint(el)) },
];

const matches = (e, { key, mod = false, shift = false }) =>
  e.key.toLowerCase() === key && hasModifier(e) === mod && e.shiftKey === shift && !hasForeignModifier(e) && !e.altKey;

function menuPoint(el) {
  const { left, bottom } = el.getBoundingClientRect();
  return { x: left + 12, y: bottom - 8 };
}

const showLinkMenuAt = (link, el) => showLinkMenu(link, menuPoint(el));

const isTyping = (e) => !!e.target.closest?.("input, textarea, select");
const isPrintable = (e) => e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey;

function handleKeydown(e) {
  if (isDialogOpen()) return;

  const global = GLOBAL.find((shortcut) => matches(e, shortcut));
  if (global) {
    e.preventDefault();
    return global.run();
  }
  if (hasModifier(e) && /^[1-9]$/.test(e.key)) {
    e.preventDefault();
    const section = store.sectionOrder()[Number(e.key) - 1];
    if (section) store.setSection(section);
    return;
  }
  if (isTyping(e) || isMenuOpen()) return;

  if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    return moveFocus(e.key);
  }
  const element = focusedLinkElement();
  const link = element && store.getLink(element.dataset.linkId);
  const onLink = link && ON_LINK.find((shortcut) => matches(e, shortcut));
  if (onLink) {
    e.preventDefault();
    return onLink.run(link, element);
  }
  const pageEl = focusedPageElement();
  const page = pageEl && store.getPage(pageEl.dataset.pageId);
  const onPage = page && ON_PAGE.find((shortcut) => matches(e, shortcut));
  if (onPage) {
    e.preventDefault();
    return onPage.run(page, pageEl);
  }
  if (isPrintable(e)) {
    e.preventDefault();
    openPalette(e.key);
  }
}

export function installKeyboard() {
  document.addEventListener("keydown", handleKeydown);
}
