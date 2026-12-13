/** The New folder / Rename folder sheet. */

import { $, html, render } from "../lib/html.js";
import { FOLDER_COLORS } from "../domain/colors.js";
import * as store from "../store.js";

const dialog = $("#folder-editor");

function template(folder, selectedColor) {
  return html`<form method="dialog" class="sheet-form">
    <div class="fields">
      <h2 class="sheet-title">${folder ? "Rename folder" : "New folder"}</h2>
      <label class="field">
        <span class="field-label">Name</span>
        <input name="name" type="text" placeholder="Acme, Side projects, Monitoring…" value="${folder?.name ?? ""}" required />
      </label>
      <fieldset class="field">
        <legend class="field-label">Colour</legend>
        <div class="swatches">
          ${FOLDER_COLORS.map(
            (color) => html`<label class="swatch" style="--f:${color}">
              <input type="radio" name="color" value="${color}" aria-label="${color}" ${color === selectedColor && html`checked`} />
            </label>`
          )}
        </div>
      </fieldset>
    </div>
    <footer class="sheet-foot">
      <span class="grow"></span>
      <button type="button" class="ghost" data-cancel>Cancel</button>
      <button type="submit" class="primary">${folder ? "Save" : "Create folder"}</button>
    </footer>
  </form>`;
}

/**
 * Opens the folder sheet. Pass `folder` to rename it. For a new folder,
 * `onCreate` receives it; without one, the app switches to the new folder.
 */
export function openFolderEditor({ folder = null, onCreate } = {}) {
  const color = folder?.color ?? FOLDER_COLORS[store.folders().length % FOLDER_COLORS.length];
  render(dialog, template(folder, color));
  const form = $("form", dialog);

  $("[data-cancel]", form).onclick = () => dialog.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    if (!name) return;
    const changes = { name, color: form.elements.color.value };
    dialog.close();

    if (folder) return store.updateFolder(folder.id, changes);
    const created = store.addFolder(changes);
    if (onCreate) onCreate(created);
    else store.setSection(store.Section.folder(created.id));
  };

  dialog.showModal();
  form.elements.name.select();
}
