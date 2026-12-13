import * as store from "./store.js";
import { onCaptured, takeCaptures } from "./backend.js";
import { savePage } from "./ui/actions.js";
import { installCaptureHelp } from "./ui/capture-help.js";
import { installBackup } from "./ui/backup.js";
import { installLater } from "./ui/later.js";
import { installServers } from "./ui/servers.js";
import { installHelp, openHelp } from "./ui/help.js";
import { renderCollection, installCollection } from "./ui/collection.js";
import { installDialogs } from "./ui/dialogs.js";
import { installDragDrop } from "./ui/drag-drop.js";
import { hydrateIcons } from "./ui/icons.js";
import { installKeyboard } from "./ui/keyboard.js";
import { installMenu } from "./ui/menu.js";
import { installPalette } from "./ui/palette.js";
import { installQuickAdd } from "./ui/quick-add.js";
import { installSidebar, renderSidebar } from "./ui/sidebar.js";
import { dominantColor } from "./ui/site-details.js";
import { showToast } from "./ui/toast.js";
import { $, $$ } from "./lib/html.js";
import { isMac, keyLabel } from "./lib/platform.js";

function render() {
  renderSidebar();
  renderCollection();
}

/** Links saved with an icon but no tint colour get one now. */
async function backfillColors() {
  for (const link of store.allLinks()) {
    if (!link.icon || link.color) continue;
    const color = await dominantColor(link.icon);
    if (color) store.updateLink(link.id, { color });
  }
}

/** Saves pages the app received from the browser (shortcut or rush:// link) while the window wasn't looking. */
async function saveCaptures() {
  try {
    for (const capture of await takeCaptures()) savePage(capture);
  } catch (e) {
    showToast(`Couldn't save a page from your browser: ${e}`);
  }
}

/** Keep the browser's own menu (Reload, Inspect…) out of the app, except in text fields. */
function suppressDefaultContextMenu() {
  document.addEventListener("contextmenu", (e) => {
    if (!e.defaultPrevented && !e.target.closest("input, textarea")) e.preventDefault();
  });
}

/** The static page is written with Mac shortcut labels; translate them for Windows/Linux. */
function localizeShortcuts() {
  for (const kbd of $$("kbd")) kbd.textContent = keyLabel(kbd.textContent);
  for (const el of $$("[title*='⌘']")) el.title = el.title.replace(/\(([^)]+)\)/, (_, keys) => `(${keyLabel(keys)})`);
}

document.documentElement.dataset.platform = isMac ? "mac" : "other";
localizeShortcuts();
hydrateIcons();
installDialogs();
installMenu();
installSidebar();
installCollection();
installPalette();
installKeyboard();
installDragDrop();
installQuickAdd();
installCaptureHelp();
installHelp();
$("[data-open-help]").addEventListener("click", () => openHelp());
suppressDefaultContextMenu();

await store.init({ onError: showToast });
store.subscribe(render);
render();
document.body.classList.add("ready");
backfillColors();
onCaptured(saveCaptures);
saveCaptures();
installBackup();
installLater();
installServers();
