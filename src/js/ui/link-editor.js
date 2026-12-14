/**
 * The Add link / Edit link sheet. As the address is typed, the site is looked
 * up and the preview tile fills in with its name, icon and colour.
 */

import { $, html, render } from "../lib/html.js";
import { debounce } from "../lib/util.js";
import { ENVIRONMENTS, guessEnvironment } from "../domain/environments.js";
import { displayName } from "../domain/links.js";
import { host, normalizeUrl } from "../domain/url.js";
import * as store from "../store.js";
import { deleteLink } from "./actions.js";
import { tile } from "./components.js";
import { openFolderEditor } from "./folder-editor.js";
import { LINK_FOLDERS } from "../domain/folders.js";
import { focusLink } from "./focus.js";
import { fetchSiteDetails } from "./site-details.js";
import { hasModifier } from "../lib/platform.js";
import { chooseFolder, trustCommand } from "../backend.js";
import { showToast } from "./toast.js";

const LOOKUP_DELAY_MS = 450;
const NEW_FOLDER = "__new";
const NO_ENVIRONMENT = { id: "", short: "None", color: "transparent" };
const PLACEHOLDER_URL = "https://example.com";

const dialog = $("#link-editor");
let form = null;
let draft = null;

function createDraft(link, { url, folderId }) {
  return {
    link,
    url: link?.url ?? url,
    name: link?.name ?? "",
    nameTouched: link?.nameTouched ?? false,
    folderId: link ? link.folderId : folderId,
    env: link?.env ?? null,
    envTouched: !!link,
    icon: link?.icon ?? null,
    color: link?.color ?? null,
    description: link?.description ?? "",
    pinned: link?.pinned ?? false,
    server: link?.server ?? null, // { folder, command } for a local dev server
    loading: false, // waiting for a lookup of the current address
    lookup: null, // the in-flight lookup; replaced when the address changes
    savedId: null, // set when saved before the lookup finished
  };
}

function template(d) {
  const editing = !!d.link;
  return html`<form method="dialog" class="sheet-form" autocomplete="off">
    <div class="stage"><div class="preview" data-preview></div></div>
    <div class="fields">
      <label class="field">
        <span class="field-label">Address</span>
        <input name="url" type="text" inputmode="url" spellcheck="false" placeholder="app.example.com" value="${d.url}" required />
      </label>
      <p class="status" data-status aria-live="polite"></p>
      <label class="field">
        <span class="field-label">Name</span>
        <input name="name" type="text" placeholder="Filled in from the page" value="${d.name}" />
      </label>
      <label class="field">
        <span class="field-label">Folder</span>
        <select name="folder">
          <option value="">Unfiled</option>
          ${store.folders(LINK_FOLDERS).map((f) => html`<option value="${f.id}" ${f.id === d.folderId && html`selected`}>${f.name}</option>`)}
          <option value="${NEW_FOLDER}">New folder…</option>
        </select>
      </label>
      <fieldset class="field">
        <legend class="field-label">Environment</legend>
        <div class="chips">
          ${[NO_ENVIRONMENT, ...ENVIRONMENTS].map(
            (env) => html`<label class="chip" style="--e:${env.color}">
              <input type="radio" name="env" value="${env.id}" ${env.id === (d.env ?? "") && html`checked`} />
              <span>${env.id && html`<i></i>`}${env.short}</span>
            </label>`
          )}
        </div>
      </fieldset>
      <fieldset class="field server-field">
        <label class="check">
          <input type="checkbox" name="serverOn" ${d.server && html`checked`} />
          <span>Start a local server when I open this</span>
        </label>
        <div class="server-options" ${!d.server && html`hidden`}>
          <label class="field">
            <span class="field-label">Folder</span>
            <span class="input-row">
              <input name="serverFolder" type="text" spellcheck="false" placeholder="~/code/my-app" value="${d.server?.folder ?? ""}" />
              <button type="button" class="ghost" data-choose-folder>Choose…</button>
            </span>
          </label>
          <label class="field">
            <span class="field-label">Command</span>
            <input name="serverCommand" type="text" spellcheck="false" placeholder="bin/rails server, mix phx.server, npm run dev…" value="${d.server?.command ?? ""}" />
          </label>
          <p class="hint">If nothing answers at the address when you open this link, Rush runs the command in that folder, waits for the server, then opens the page. Rush stops the server when you quit it.</p>
        </div>
      </fieldset>
    </div>
    <footer class="sheet-foot">
      ${editing && html`<button type="button" class="ghost danger" data-delete>Delete</button>`}
      <span class="grow"></span>
      <button type="button" class="ghost" data-cancel>Cancel</button>
      <button type="submit" class="primary">${editing ? "Save changes" : "Add link"}</button>
    </footer>
  </form>`;
}

/**
 * Opens the sheet: with `link` to edit it, otherwise to add a new link,
 * optionally starting from `url` and `folderId`.
 */
export function openLinkEditor({ link = null, url = "", folderId } = {}) {
  // In a Later or Bookmarks folder, a new link starts unfiled: those folders don't hold links.
  const sectionFolder = store.savedList() ? null : store.Section.folderId(store.section());
  const defaultFolder = folderId ?? sectionFolder;
  draft = createDraft(link, { url, folderId: defaultFolder });
  render(dialog, template(draft));
  form = $("form", dialog);
  bind(form);
  renderPreview();
  dialog.showModal();

  if (link) form.elements.name.select();
  else form.elements.url.focus();
  if (!link && url) addressChanged();
}

function bind(form) {
  const { url, name, folder } = form.elements;
  url.addEventListener("input", addressChanged);
  name.addEventListener("input", () => {
    draft.name = name.value;
    draft.nameTouched = name.value.trim() !== "";
    renderPreview();
  });
  folder.addEventListener("change", folderChanged);
  form.elements.serverOn.addEventListener("change", (e) => {
    $(".server-options", form).hidden = !e.target.checked;
    if (e.target.checked && !form.elements.serverFolder.value) form.elements.serverFolder.focus();
  });
  $("[data-choose-folder]", form).onclick = async () => {
    const path = await chooseFolder("Choose the project folder");
    if (path) form.elements.serverFolder.value = path;
  };
  $(".chips", form).addEventListener("change", (e) => {
    draft.env = e.target.value || null;
    draft.envTouched = true;
    renderPreview();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    save();
  });
  form.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && hasModifier(e)) {
      e.preventDefault();
      save();
    }
  });
  $("[data-cancel]", form).onclick = () => dialog.close();
  const deleteButton = $("[data-delete]", form);
  if (deleteButton) {
    deleteButton.onclick = () => {
      dialog.close();
      deleteLink(draft.link);
    };
  }
}

/* ---------------------------------------------------------------- address and lookup */

const lookUpSoon = debounce(() => lookUp(draft), LOOKUP_DELAY_MS);

function addressChanged() {
  const d = draft;
  d.url = form.elements.url.value;
  const address = normalizeUrl(d.url);
  const unchanged = d.link && address === d.link.url;

  d.icon = unchanged ? d.link.icon : null;
  d.color = unchanged ? d.link.color : null;
  d.lookup = null;
  d.loading = !!address;
  if (!d.envTouched) {
    d.env = address ? guessEnvironment(address) : null;
    form.elements.env.value = d.env ?? "";
  }

  setStatus(duplicateNote(address), "warn");
  renderPreview();
  if (address) lookUpSoon();
  else lookUpSoon.cancel();
}

async function lookUp(d) {
  const address = normalizeUrl(d.url);
  if (!address) return;
  const request = fetchSiteDetails(address);
  d.lookup = request;
  if (d === draft) setStatus(duplicateNote(address) || `Looking up ${host(address)}…`, "busy");

  let details;
  try {
    details = await request;
  } catch (e) {
    if (d.lookup !== request) return;
    d.lookup = null;
    d.loading = false;
    if (d === draft) {
      setStatus(String(e), "warn");
      renderPreview();
    }
    return;
  }
  if (d.lookup !== request) return; // the address changed while this was running
  d.lookup = null;
  d.loading = false;

  if (d.savedId) return store.applySiteDetails(d.savedId, details);

  Object.assign(d, { icon: details.icon ?? d.icon, color: details.color, description: details.description });
  if (!d.nameTouched) d.name = details.name;
  if (d === draft) {
    form.elements.name.value = d.name;
    setStatus(...lookupNote(address, details));
    renderPreview();
  }
}

function duplicateNote(address) {
  const existing = address && store.findByUrl(address, draft.link?.id);
  if (!existing) return "";
  const folder = store.getFolder(existing.folderId);
  return `Already saved as ${displayName(existing)}${folder ? ` in ${folder.name}` : ""}.`;
}

function lookupNote(address, details) {
  const duplicate = duplicateNote(address);
  if (duplicate) return [duplicate, "warn"];
  if (!details.reachable) {
    return [`Couldn't reach ${host(address)}. You can still add it; it shows a letter until the site answers.`, "warn"];
  }
  if (details.status >= 400 && !details.icon) {
    return [`${host(address)} answered with ${details.status}, so the page details are hidden.`, "warn"];
  }
  return ["", ""];
}

function setStatus(message, kind) {
  const status = $("[data-status]", form);
  status.textContent = message;
  status.dataset.kind = message ? kind : "";
}

function renderPreview() {
  const address = normalizeUrl(draft.url);
  const previewLink = {
    url: address ?? PLACEHOLDER_URL,
    name: draft.name || (address ? "" : "Your link"),
    icon: draft.icon,
    color: draft.color,
    env: draft.env,
    pinned: draft.pinned,
  };
  const container = $("[data-preview]", form);
  render(container, tile(previewLink, { preview: true }));
  container.firstElementChild.classList.toggle("loading", draft.loading);
  container.firstElementChild.classList.toggle("placeholder", !address);
}

/* ---------------------------------------------------------------- folder */

function folderChanged(e) {
  const select = e.target;
  if (select.value !== NEW_FOLDER) {
    draft.folderId = select.value || null;
    return;
  }
  select.value = draft.folderId ?? "";
  openFolderEditor({
    kind: LINK_FOLDERS,
    onCreate(folder) {
      draft.folderId = folder.id;
      select.insertBefore(new Option(folder.name, folder.id, true, true), select.lastElementChild);
    },
  });
}

/* ---------------------------------------------------------------- save */

function save() {
  const d = draft;
  const address = normalizeUrl(form.elements.url.value);
  if (!address) {
    setStatus("Enter a web address, like app.example.com", "warn");
    form.elements.url.focus();
    return;
  }

  const server = serverFields();
  if (server === undefined) return;

  const fields = {
    server,
    url: address,
    name: form.elements.name.value.trim() || d.name || host(address),
    nameTouched: d.nameTouched,
    folderId: d.folderId,
    env: d.env,
    icon: d.icon,
    color: d.color,
    description: d.description,
  };
  const isNew = !d.link;
  const saved = isNew ? store.addLink(fields) : store.updateLink(d.link.id, fields);
  trustTypedCommand(d.link?.server, server);

  // Still looking the site up: let the lookup finish and fill in the saved link.
  if (d.loading) {
    d.savedId = saved.id;
    if (!d.lookup) {
      lookUpSoon.cancel();
      lookUp(d);
    }
  }

  dialog.close();
  if (isNew && !store.linksIn().includes(saved)) {
    store.setSection(saved.folderId ? store.Section.folder(saved.folderId) : store.Section.ALL);
  }
  focusLink(saved.id, { arrived: isNew });
}

/* ---------------------------------------------------------------- local server */

/** { folder, command }, null when off, or undefined (after saying why) when incomplete. */
function serverFields() {
  const { serverOn, serverFolder, serverCommand } = form.elements;
  if (!serverOn.checked) return null;
  const folder = serverFolder.value.trim();
  const command = serverCommand.value.trim();
  if (!folder || !command) {
    setStatus("To start a local server, enter both its folder and its command", "warn");
    (folder ? serverCommand : serverFolder).focus();
    return undefined;
  }
  return { folder, command };
}

/**
 * A command typed or changed here was written on this computer, so it may run
 * without asking. One saved unchanged (say, restored from a backup) still asks first.
 */
function trustTypedCommand(before, after) {
  if (!after || (before && before.folder === after.folder && before.command === after.command)) return;
  trustCommand(after.folder, after.command).catch((e) => showToast(`Couldn't remember this command: ${e}`));
}
