/**
 * Backups to S3-compatible storage: the settings sheet, the restore picker,
 * the status line in the sidebar, and the timer that backs up after changes.
 * Rust does the uploading and skips it when the library hasn't changed.
 */

import { $, html, render } from "../lib/html.js";
import { plural, timeAgo } from "../lib/util.js";
import * as backend from "../backend.js";
import * as store from "../store.js";
import { icon } from "./icons.js";
import { showToast } from "./toast.js";

/**
 * Back up this long after the first change since the last backup. Later changes
 * don't push it back, so a long session still gets backed up every 10 minutes,
 * and with 20 copies kept, history reaches back at least a few hours of editing.
 */
const AFTER_CHANGE_MS = 10 * 60_000;
/** Also try now and then, so a failed backup is retried. */
const RETRY_EVERY_MS = 15 * 60_000;
const FIRST_CHECK_MS = 8_000;

const PROVIDERS = {
  r2: { label: "Cloudflare R2", endpoint: "https://<account-id>.r2.cloudflarestorage.com", region: "auto", pathStyle: true },
  aws: { label: "Amazon S3", endpoint: "https://s3.us-east-1.amazonaws.com", region: "us-east-1", pathStyle: false },
  b2: { label: "Backblaze B2", endpoint: "https://s3.us-west-004.backblazeb2.com", region: "us-west-004", pathStyle: true },
  wasabi: { label: "Wasabi", endpoint: "https://s3.us-east-1.wasabisys.com", region: "us-east-1", pathStyle: true },
  other: { label: "MinIO or another S3 service", endpoint: "https://s3.example.com", region: "", pathStyle: true },
};

const dialog = $("#backup");
const indicator = $("[data-open-backup]");

/** { config, lastBackupAt } once set up, else null. */
let status = null;
let lastError = null;
let running = null;
let runAgain = false;

/* ---------------------------------------------------------------- backing up */

const scheduleBackup = (() => {
  let timer = null;
  return () => {
    if (!status || timer) return;
    timer = setTimeout(() => {
      timer = null;
      backUp().catch(() => {});
    }, AFTER_CHANGE_MS);
  };
})();

/** Backs up if anything changed. `force` uploads even when nothing did. */
async function backUp({ force = false } = {}) {
  if (!status) return null;
  if (running) {
    runAgain = true;
    return running;
  }
  running = (async () => {
    try {
      const outcome = await backend.backupNow(store.snapshot(), force);
      status.lastBackupAt = outcome.lastBackupAt;
      lastError = null;
      return outcome;
    } catch (e) {
      lastError = String(e);
      throw e;
    } finally {
      running = null;
      renderIndicator();
      if (runAgain) {
        runAgain = false;
        backUp().catch(() => {});
      }
    }
  })();
  return running;
}

/* ---------------------------------------------------------------- sidebar status */

function renderIndicator() {
  const state = !status ? "off" : lastError ? "error" : "ok";
  const label = !status
    ? "Set up backups"
    : lastError
      ? "Backup failed"
      : status.lastBackupAt
        ? `Backed up ${timeAgo(status.lastBackupAt).toLowerCase()}`
        : "Not backed up yet";
  indicator.dataset.state = state;
  indicator.title = lastError ?? "Backups";
  render(indicator, html`${icon("cloud")}<span>${label}</span>`);
}

/* ---------------------------------------------------------------- the sheet */

const formatSize = (bytes) => (bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`);
const formatDate = (ms) =>
  new Date(ms).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function setupTemplate(config, error) {
  const provider = PROVIDERS[config.provider] ? config.provider : "r2";
  const preset = PROVIDERS[provider];
  const editing = !!status;
  return html`<form class="sheet-form" autocomplete="off">
    <div class="fields">
      <h2 class="sheet-title">Back up to S3-compatible storage</h2>
      <p class="hint">Rush uploads a copy of your library after you change something and keeps the latest 20 copies. Your secret key is kept in the system keychain.</p>
      <label class="field">
        <span class="field-label">Service</span>
        <select name="provider">
          ${Object.entries(PROVIDERS).map(([id, p]) => html`<option value="${id}" ${id === provider && html`selected`}>${p.label}</option>`)}
        </select>
      </label>
      <label class="field">
        <span class="field-label">Endpoint</span>
        <input name="endpoint" type="text" spellcheck="false" placeholder="${preset.endpoint}" value="${config.endpoint ?? ""}" required />
      </label>
      <div class="field-row">
        <label class="field">
          <span class="field-label">Bucket</span>
          <input name="bucket" type="text" spellcheck="false" placeholder="my-backups" value="${config.bucket ?? ""}" required />
        </label>
        <label class="field">
          <span class="field-label">Region</span>
          <input name="region" type="text" spellcheck="false" placeholder="${preset.region || "auto"}" value="${config.region ?? preset.region}" />
        </label>
      </div>
      <label class="field">
        <span class="field-label">Folder in the bucket</span>
        <input name="prefix" type="text" spellcheck="false" placeholder="Leave blank for the top level" value="${config.prefix ?? "rush"}" />
      </label>
      <div class="field-row">
        <label class="field">
          <span class="field-label">Access key ID</span>
          <input name="accessKeyId" type="text" spellcheck="false" value="${config.accessKeyId ?? ""}" required />
        </label>
        <label class="field">
          <span class="field-label">Secret access key</span>
          <input name="secret" type="password" spellcheck="false" placeholder="${editing ? "Saved in your keychain" : ""}" ${!editing && html`required`} />
        </label>
      </div>
      <label class="check">
        <input name="pathStyle" type="checkbox" ${(config.pathStyle ?? preset.pathStyle) && html`checked`} />
        <span>Path-style addresses <span class="hint">(endpoint/bucket rather than bucket.endpoint)</span></span>
      </label>
      <p class="status error" data-error aria-live="polite">${error}</p>
    </div>
    <footer class="sheet-foot">
      <span class="grow"></span>
      <button type="button" class="ghost" data-back>${editing ? "Back" : "Cancel"}</button>
      <button type="submit" class="primary" data-submit>Connect</button>
    </footer>
  </form>`;
}

function statusTemplate() {
  const { config, lastBackupAt } = status;
  let where = config.endpoint;
  try {
    where = new URL(config.endpoint).host;
  } catch {}
  return html`<div class="sheet-form">
    <div class="fields">
      <h2 class="sheet-title">Backups</h2>
      <div class="backup-card ${lastError && "failed"}">
        <span class="backup-glyph">${icon("cloud")}</span>
        <div class="backup-where">
          <strong>${config.bucket}${config.prefix && html`<span class="hint"> / ${config.prefix}</span>`}</strong>
          <span class="hint">${where}</span>
        </div>
        <div class="backup-when">
          ${lastBackupAt ? html`Last backup ${timeAgo(lastBackupAt).toLowerCase()}` : "No backup yet"}
        </div>
      </div>
      ${lastError && html`<p class="status error">${lastError}</p>`}
      <p class="hint">Rush backs up 10 minutes after you change something, and when it starts, if anything changed. It keeps the latest 20 copies and deletes older ones.</p>
    </div>
    <footer class="sheet-foot">
      <button type="button" class="ghost danger" data-disconnect>Disconnect</button>
      <span class="grow"></span>
      <button type="button" class="ghost" data-edit>Edit</button>
      <button type="button" class="ghost" data-show-restore>Restore…</button>
      <button type="button" class="primary" data-backup-now>Back up now</button>
    </footer>
  </div>`;
}

function restoreTemplate(backups, { found }) {
  const counts = `${plural(store.allLinks().length, "link")} and ${plural(store.allPages().length, "saved page")}`;
  return html`<form class="sheet-form">
    <div class="fields">
      <h2 class="sheet-title">${found ? `Found ${plural(backups.length, "backup")}` : "Restore a backup"}</h2>
      <p class="hint">${found
        ? "This bucket already has backups of a Rush library. Restore one to bring your links, folders and saved pages here."
        : "Pick a copy to replace your library with."}</p>
      <div class="backup-list" role="radiogroup">
        ${backups.map(
          (b, i) => html`<label class="backup-item">
            <input type="radio" name="key" value="${b.key}" ${i === 0 && html`checked`} />
            <span class="backup-date">${formatDate(b.savedAt)}</span>
            <span class="hint">${timeAgo(b.savedAt)} · ${formatSize(b.size)}</span>
          </label>`
        )}
      </div>
      ${!store.isEmpty() &&
      html`<p class="hint">Your library here (${counts}) is backed up first, so you can come back to it.</p>`}
      <p class="status error" data-error aria-live="polite"></p>
    </div>
    <footer class="sheet-foot">
      <span class="grow"></span>
      <button type="button" class="ghost" data-back>${found ? "Not now" : "Back"}</button>
      <button type="submit" class="primary" data-submit>Restore</button>
    </footer>
  </form>`;
}

/* ---------------------------------------------------------------- sheet behaviour */

function showStatus() {
  render(dialog, statusTemplate());
}

function showSetup(error = "", config = status?.config ?? {}) {
  render(dialog, setupTemplate(config, error));
  const form = $("form", dialog);
  const elements = form.elements;

  elements.provider.onchange = () => {
    const preset = PROVIDERS[elements.provider.value];
    elements.endpoint.placeholder = preset.endpoint;
    elements.region.placeholder = preset.region || "auto";
    elements.region.value = preset.region;
    elements.pathStyle.checked = preset.pathStyle;
  };
  $("[data-back]", form).onclick = () => (status ? showStatus() : dialog.close());

  form.onsubmit = async (e) => {
    e.preventDefault();
    const config = {
      provider: elements.provider.value,
      endpoint: elements.endpoint.value.trim(),
      region: elements.region.value.trim(),
      bucket: elements.bucket.value.trim(),
      prefix: elements.prefix.value.trim(),
      accessKeyId: elements.accessKeyId.value.trim(),
      pathStyle: elements.pathStyle.checked,
    };
    const submit = $("[data-submit]", form);
    submit.disabled = true;
    submit.textContent = "Connecting…";
    try {
      const backups = await backend.backupConnect(config, elements.secret.value);
      status = { config, lastBackupAt: null };
      lastError = null;
      renderIndicator();
      if (backups.length) return showRestore(backups, { found: true });
      await backUp({ force: true });
      showStatus();
      showToast("Connected. Your library is backed up");
    } catch (err) {
      showSetup(String(err), { ...config });
    }
  };
  elements.endpoint.focus();
}

function showRestore(backups, { found = false } = {}) {
  if (!backups.length) {
    showToast("There are no backups to restore yet");
    return showStatus();
  }
  render(dialog, restoreTemplate(backups, { found }));
  const form = $("form", dialog);
  $("[data-back]", form).onclick = async () => {
    showStatus();
    // Not restoring after connecting: start backing up this library instead.
    if (found) backUp({ force: true }).catch(() => {});
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const backup = backups.find((b) => b.key === form.elements.key.value);
    const submit = $("[data-submit]", form);
    submit.disabled = true;
    submit.textContent = "Restoring…";
    try {
      if (!store.isEmpty()) await backUp({ force: true });
      store.replaceLibrary(await backend.backupDownload(backup.key));
      dialog.close();
      showToast(`Restored the backup from ${formatDate(backup.savedAt)}`);
    } catch (err) {
      submit.disabled = false;
      submit.textContent = "Restore";
      $("[data-error]", form).textContent = `Couldn't restore: ${err}`;
    }
  };
}

async function onStatusClick(e) {
  if (e.target.closest("[data-edit]")) return showSetup();
  if (e.target.closest("[data-disconnect]")) {
    await backend.backupDisconnect();
    status = null;
    lastError = null;
    renderIndicator();
    dialog.close();
    return showToast("Backups turned off. Copies already in the bucket stay there");
  }
  const button = e.target.closest("[data-backup-now], [data-show-restore]");
  if (!button) return;
  button.disabled = true;
  try {
    if (button.matches("[data-show-restore]")) return showRestore(await backend.backupList());
    const outcome = await backUp({ force: true });
    showStatus();
    showToast(outcome?.deleted ? `Backed up, and removed ${plural(outcome.deleted, "old copy")}` : "Backed up");
  } catch (err) {
    showStatus();
    showToast(`Backup failed: ${err}`);
  }
}

export function openBackup() {
  if (status) showStatus();
  else showSetup();
  dialog.showModal();
}

export async function installBackup() {
  dialog.addEventListener("click", (e) => {
    if (!$("form", dialog)) onStatusClick(e);
  });
  indicator.addEventListener("click", openBackup);

  try {
    status = await backend.backupStatus();
  } catch (e) {
    lastError = String(e);
  }
  renderIndicator();
  store.subscribe(scheduleBackup);
  setTimeout(() => backUp().catch(() => {}), FIRST_CHECK_MS);
  setInterval(() => backUp().catch(() => {}), RETRY_EVERY_MS);
  setInterval(renderIndicator, 60_000);
}
