/**
 * The "Save from your browser" sheet: the global shortcuts (macOS) and the
 * bookmarklets, which open rush://save links so any browser can send a page here.
 */

import { $, html, render } from "../lib/html.js";
import { LISTS } from "../domain/pages.js";
import { isMac } from "../lib/platform.js";
import { icon } from "./icons.js";
import { showToast } from "./toast.js";

const dialog = $("#capture-help");

/** Mirrors the shortcuts registered in `capture.rs`. */
const SHORTCUTS = { later: "⌃⌥⌘L", bookmarks: "⌃⌥⌘B" };

/** `void` stops the browser from replacing the page with the expression's value. */
export const bookmarklet = (list) =>
  `javascript:void(location.href='rush://save?list=${list}&url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title))`;

const bookmarkletRow = (list) => html`<div class="bm-row">
  <a class="bm-chip" href="${bookmarklet(list)}" data-bookmarklet title="Drag me to your bookmarks bar">${icon(list)}Rush: ${LISTS[list].label}</a>
  <button type="button" class="ghost" data-copy="${list}">Copy</button>
</div>`;

const shortcutRow = (list) => html`<div class="bm-row">
  <span class="bm-label">${icon(list)}${LISTS[list].label}</span><kbd>${SHORTCUTS[list]}</kbd>
</div>`;

function template() {
  return html`<div class="sheet-form">
    <div class="fields capture-help">
      <h2 class="sheet-title">Save pages from your browser</h2>
      ${isMac &&
      html`<section>
        <h3 class="field-label">Shortcuts</h3>
        <p class="hint">Press one in any browser to save the tab you're on. A small panel opens with your folders, and the one you used last is already selected. Press Return to save, or Esc to cancel.</p>
        ${shortcutRow("later")}${shortcutRow("bookmarks")}
        <p class="hint">Works in Safari, Chrome, Arc, Brave, Edge and Vivaldi. The first time, macOS asks whether Rush may control your browser. In Firefox, copy the address first (⌘L, then ⌘C), then press the shortcut.</p>
      </section>`}
      <section>
        <h3 class="field-label">Bookmarklets</h3>
        <p class="hint">Drag these to your browser's bookmarks bar, then click one on any page. Pages saved this way arrive unfiled: right-click one in Rush, or drag it onto a folder, to file it. If dragging doesn't work, copy one and paste it as the address of a new bookmark.</p>
        ${bookmarkletRow("later")}${bookmarkletRow("bookmarks")}
        <p class="hint">The first time, your browser asks whether to open Rush. Chrome lets you tick “Always allow”.</p>
      </section>
    </div>
    <footer class="sheet-foot">
      <span class="grow"></span>
      <button type="button" class="primary" data-close>Done</button>
    </footer>
  </div>`;
}

export function openCaptureHelp() {
  render(dialog, template());
  dialog.showModal();
  $("[data-close]", dialog).focus();
}

export function installCaptureHelp() {
  dialog.addEventListener("click", async (e) => {
    if (e.target.closest("[data-close]")) return dialog.close();
    // Clicking would run the bookmarklet inside Rush; it is only for dragging.
    if (e.target.closest("[data-bookmarklet]")) return e.preventDefault();
    const copy = e.target.closest("[data-copy]");
    if (copy) {
      await navigator.clipboard.writeText(bookmarklet(copy.dataset.copy));
      showToast("Bookmarklet copied");
    }
  });
}
