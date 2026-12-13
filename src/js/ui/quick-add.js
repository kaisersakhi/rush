/** Adding a link without the button: paste an address, or drop one in from a browser. */

import { $ } from "../lib/html.js";
import { looksLikeUrl, normalizeUrl } from "../domain/url.js";
import { isDialogOpen } from "./dialogs.js";
import { isInternalDrag } from "./drag-drop.js";
import { openLinkEditor } from "./link-editor.js";
import { showToast } from "./toast.js";

const hint = $("#drop-hint");
let enterDepth = 0;

const carriesText = (e) => ["text/uri-list", "text/plain"].some((t) => e.dataTransfer.types.includes(t));

/** The first address in dropped data; uri-lists may contain comment lines. */
function droppedAddress(dataTransfer) {
  const text = dataTransfer.getData("text/uri-list") || dataTransfer.getData("text/plain");
  return text.split(/\r?\n/).find((line) => line && !line.startsWith("#"));
}

function hideHint() {
  enterDepth = 0;
  hint.hidden = true;
}

export function installQuickAdd() {
  document.addEventListener("paste", (e) => {
    if (e.target.closest("input, textarea") || isDialogOpen()) return;
    const text = e.clipboardData.getData("text/plain");
    if (looksLikeUrl(text)) {
      e.preventDefault();
      openLinkEditor({ url: normalizeUrl(text) });
    } else if (text.trim()) {
      showToast("That isn't a web address. Paste something like app.example.com");
    }
  });

  document.addEventListener("dragenter", (e) => {
    if (isInternalDrag() || !carriesText(e)) return;
    enterDepth++;
    hint.hidden = false;
  });

  document.addEventListener("dragleave", () => {
    if (isInternalDrag()) return;
    enterDepth = Math.max(0, enterDepth - 1);
    if (!enterDepth) hint.hidden = true;
  });

  document.addEventListener("dragover", (e) => {
    if (isInternalDrag() || !carriesText(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });

  document.addEventListener("drop", (e) => {
    if (isInternalDrag()) return;
    e.preventDefault();
    hideHint();
    const address = droppedAddress(e.dataTransfer);
    if (looksLikeUrl(address)) openLinkEditor({ url: normalizeUrl(address) });
    else showToast("Drop a link from your browser's address bar or a page");
  });
}
