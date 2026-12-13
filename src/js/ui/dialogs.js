import { $$ } from "../lib/html.js";

export const isDialogOpen = () => $$("dialog").some((d) => d.open);

/** Clicking the dimmed area around a modal dialog closes it. */
export function installDialogs() {
  for (const dialog of $$("dialog")) {
    dialog.addEventListener("mousedown", (e) => {
      if (e.target === dialog) dialog.close();
    });
  }
}
