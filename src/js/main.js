import * as store from "./store.js";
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

/** Keep the browser's own menu (Reload, Inspect…) out of the app, except in text fields. */
function suppressDefaultContextMenu() {
  document.addEventListener("contextmenu", (e) => {
    if (!e.defaultPrevented && !e.target.closest("input, textarea")) e.preventDefault();
  });
}

hydrateIcons();
installDialogs();
installMenu();
installSidebar();
installCollection();
installPalette();
installKeyboard();
installDragDrop();
installQuickAdd();
suppressDefaultContextMenu();

await store.init({ onError: showToast });
store.subscribe(render);
render();
document.body.classList.add("ready");
backfillColors();
