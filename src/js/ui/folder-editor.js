/** The New folder / Rename folder sheet. */

import { $, html, render } from "../lib/html.js";
import { FOLDER_COLORS, nextFolderColor } from "../domain/colors.js";
import { LINK_FOLDERS } from "../domain/folders.js";
import { LISTS } from "../domain/pages.js";
import * as store from "../store.js";

const dialog = $("#folder-editor");
const CUSTOM = "custom";

function newTitle(kind) {
  return kind === LINK_FOLDERS ? "New folder" : `New folder in ${LISTS[kind].label}`;
}

function template(folder, kind, selectedColor) {
  const custom = !FOLDER_COLORS.includes(selectedColor);
  return html`<form method="dialog" class="sheet-form">
    <div class="fields">
      <h2 class="sheet-title">${folder ? "Edit folder" : newTitle(kind)}</h2>
      <label class="field">
        <span class="field-label">Name</span>
        <input name="name" type="text" placeholder="${kind === LINK_FOLDERS ? "Acme, Side projects, Monitoring…" : "Research, Recipes, To watch…"}" value="${folder?.name ?? ""}" required />
      </label>
      <fieldset class="field">
        <legend class="field-label">Colour</legend>
        <div class="swatches">
          ${FOLDER_COLORS.map(
            (color) => html`<label class="swatch" style="--f:${color}">
              <input type="radio" name="color" value="${color}" aria-label="${color}" ${color === selectedColor && html`checked`} />
            </label>`
          )}
          <label class="swatch swatch-custom ${custom && "set"}" style="--f:${custom ? selectedColor : "transparent"}" title="Any colour">
            <input type="radio" name="color" value="${CUSTOM}" tabindex="-1" aria-hidden="true" ${custom && html`checked`} />
            <input type="color" name="custom" value="${custom ? selectedColor : "#6E56CF"}" aria-label="Any colour" />
          </label>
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
 * Opens the folder sheet. Pass `folder` to edit it. A new folder is of `kind`
 * (by default, the kind that belongs in the current section); `onCreate`
 * receives it, and without one the app switches to it.
 */
export function openFolderEditor({ folder = null, kind = store.folderKindFor(), onCreate } = {}) {
  const color = folder?.color ?? nextFolderColor(store.folders(kind).length);
  render(dialog, template(folder, kind, color));
  const form = $("form", dialog);

  const customSwatch = $(".swatch-custom", form);
  form.elements.custom.addEventListener("input", (e) => {
    customSwatch.classList.add("set");
    customSwatch.style.setProperty("--f", e.target.value);
    $(`input[value="${CUSTOM}"]`, customSwatch).checked = true;
  });

  $("[data-cancel]", form).onclick = () => dialog.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    if (!name) return;
    const picked = form.elements.color.value;
    const changes = { name, color: picked === CUSTOM ? form.elements.custom.value : picked };
    dialog.close();

    if (folder) return store.updateFolder(folder.id, changes);
    const created = store.addFolder({ ...changes, kind });
    if (onCreate) onCreate(created);
    else store.setSection(store.Section.folder(created.id));
  };

  dialog.showModal();
  form.elements.name.select();
}
