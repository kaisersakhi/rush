/**
 * Links that start a local dev server. Opening one checks the link's port;
 * if nothing answers, Rush runs the command in its folder, waits for the port,
 * then opens the page. See `devserver.rs` for how commands are run and stopped.
 */

import { $, html, render } from "../lib/html.js";
import * as backend from "../backend.js";
import { displayName } from "../domain/links.js";
import * as store from "../store.js";
import { showToast } from "./toast.js";

const READY_TIMEOUT_MS = 120_000;
const POLL_MS = 500;
const REFRESH_EVERY_MS = 5_000;

let running = new Set();
const starting = new Set();

export const isRunning = (id) => running.has(id);
export const isStarting = (id) => starting.has(id);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function refreshRunning() {
  const ids = new Set(await backend.runningServers().catch(() => []));
  const changed = ids.size !== running.size || [...ids].some((id) => !running.has(id));
  running = ids;
  if (changed) store.refresh();
}

/* ---------------------------------------------------------------- confirmation */

const confirmDialog = $("#confirm-command");

/** Asks before running a command that wasn't typed on this computer. Resolves to true to run it. */
function confirmCommand(link) {
  const { folder, command } = link.server;
  render(
    confirmDialog,
    html`<form method="dialog" class="sheet-form">
      <div class="fields">
        <h2 class="sheet-title">Run this command?</h2>
        <p class="hint">Opening ${displayName(link)} starts its server with the command below. It wasn't typed on this computer, for example because it came from a backup, so check it before it runs. Rush won't ask again for this command.</p>
        <div class="field"><span class="field-label">In folder</span><code class="cmd">${folder}</code></div>
        <div class="field"><span class="field-label">Command</span><code class="cmd">${command}</code></div>
      </div>
      <footer class="sheet-foot">
        <span class="grow"></span>
        <button type="submit" class="ghost" value="cancel">Cancel</button>
        <button type="submit" class="primary" value="run">Run command</button>
      </footer>
    </form>`
  );
  confirmDialog.returnValue = "";
  confirmDialog.showModal();
  $("[value=cancel]", confirmDialog).focus();
  return new Promise((resolve) => {
    confirmDialog.addEventListener("close", () => resolve(confirmDialog.returnValue === "run"), { once: true });
  });
}

/* ---------------------------------------------------------------- output */

const outputDialog = $("#server-output");
let outputTimer;

export function showOutput(link) {
  render(
    outputDialog,
    html`<div class="sheet-form">
      <div class="fields">
        <h2 class="sheet-title">${displayName(link)}: server output</h2>
        <p class="hint">${link.server.command}</p>
        <pre class="output" data-output>Loading…</pre>
      </div>
      <footer class="sheet-foot">
        <span class="grow"></span>
        <button type="button" class="primary" data-close>Done</button>
      </footer>
    </div>`
  );
  const pre = $("[data-output]", outputDialog);
  const update = async () => {
    const text = await backend.serverOutput(link.id).catch((e) => `Couldn't read the output: ${e}`);
    const atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 8;
    pre.textContent = text || "Nothing yet. Output appears here once the server has been started from Rush.";
    if (atBottom) pre.scrollTop = pre.scrollHeight;
  };
  $("[data-close]", outputDialog).onclick = () => outputDialog.close();
  update();
  clearInterval(outputTimer);
  outputTimer = setInterval(update, 1000);
  outputDialog.addEventListener("close", () => clearInterval(outputTimer), { once: true });
  outputDialog.showModal();
}

/* ---------------------------------------------------------------- starting and stopping */

function failed(link, message) {
  showToast(`${displayName(link)}: ${message}`, { label: "Show output", run: () => showOutput(link) });
}

/**
 * Makes sure the link's server is answering, starting it if needed.
 * Resolves to true once the page can be opened.
 */
export async function ensureServer(link) {
  if (await backend.portOpen(link.url)) return true;
  if (starting.has(link.id)) return false;

  const { folder, command } = link.server;
  try {
    let result = await backend.startServer(link.id, folder, command);
    if (result === "untrusted") {
      if (!(await confirmCommand(link))) return false;
      await backend.trustCommand(folder, command);
      result = await backend.startServer(link.id, folder, command);
    }
  } catch (e) {
    failed(link, `couldn't start the server: ${e}`);
    return false;
  }

  starting.add(link.id);
  running.add(link.id);
  store.refresh();
  showToast(`Starting ${displayName(link)}…`);
  try {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await sleep(POLL_MS);
      if (await backend.portOpen(link.url)) return true;
      if (!(await backend.runningServers()).includes(link.id)) {
        failed(link, "the server stopped before it was ready");
        return false;
      }
    }
    failed(link, `nothing answered at ${new URL(link.url).host} after two minutes`);
    return false;
  } finally {
    starting.delete(link.id);
    await refreshRunning();
    store.refresh();
  }
}

export async function stopServer(link) {
  await backend.stopServer(link.id);
  running.delete(link.id);
  store.refresh();
  showToast(`Stopped ${displayName(link)}'s server`);
}

export async function restartServer(link) {
  await backend.stopServer(link.id);
  running.delete(link.id);
  return ensureServer(link);
}

export function installServers() {
  refreshRunning();
  setInterval(refreshRunning, REFRESH_EVERY_MS);
}
