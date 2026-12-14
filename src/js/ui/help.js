/** The help sheet: what Rush does and every shortcut, in one place. */

import { $, html, render } from "../lib/html.js";
import { isMac, keyLabel } from "../lib/platform.js";
import { openBackup } from "./backup.js";
import { openCaptureHelp } from "./capture-help.js";

const dialog = $("#help");

const keys = (...combo) => combo.map((k) => html`<kbd>${keyLabel(k)}</kbd>`);

const SHORTCUTS = [
  ["Jump to a link, folder or saved page", keys("⌘K"), "or just start typing"],
  ["Add a link", keys("⌘N"), "or paste an address anywhere"],
  ["New folder", keys("⇧⌘N")],
  ["Go to a section in the sidebar", keys("⌘1"), html`through ${keys("⌘9")}`],
  ["Switch between grid, list and lanes", keys("⌘\\"), "lanes in All links"],
  ["Move between links", keys("←", "→", "↑", "↓")],
  ["Open the selected link or page", keys("↵")],
  ["Edit the selected link", keys("⌘E")],
  ["Pin or unpin it", keys("⌘D")],
  ["Delete it", keys("⌘⌫")],
  ["Backups", keys("⌘,")],
  ["This help", keys("?")],
];

function template() {
  return html`<div class="sheet-form">
    <div class="fields help">
      <h2 class="sheet-title">Using Rush</h2>

      <section>
        <h3>Links</h3>
        <p>Links are the apps and sites you open every day. Add one with <strong>Add link</strong>, by pasting an address anywhere in the window, or by dragging a link in from your browser. Rush fills in the name and icon and guesses the environment (Production, Staging…) from the address. Click a tile to open it in your default browser.</p>
        <p>Group links into <strong>folders</strong> by project, client or team. Drag a link onto a folder or onto Pinned to file it. Right-click a folder to open all its links at once, or to change its name and colour. In the lanes view each folder is a card only as tall as its links; drag a card by its header to reorder your folders.</p>
      </section>

      <section>
        <h3>Local dev servers</h3>
        <p>A link can start the app you're developing. In the link's editor, turn on <strong>Start a local server</strong> and give it the project folder and its command, like <code>bin/rails server</code>, <code>mix phx.server</code> or <code>npm run dev</code>. When you open the link, Rush checks whether anything answers at its address. If not, it runs the command, waits for the server, then opens the page. A green dot means a server Rush started is running. Right-click to stop or restart it, or to see its output. Rush stops the servers it started when you quit.</p>
        <p>A command that wasn't typed on this computer, for example one restored from a backup, asks for your OK before it first runs.</p>
      </section>

      <section>
        <h3>Later and Bookmarks</h3>
        <p><strong>Later</strong> is a queue for anything you want to come back to: an article to read, a product to try, a tab you would otherwise leave open. Mark one done with its ✓ and it moves to the Done group, or keep it by moving it to Bookmarks or adding it to the launcher. Items waiting more than two weeks are marked, and Rush can remind you weekly. <strong>Bookmarks</strong> are pages worth keeping. Each has its own folders, listed under it in the sidebar and separate from your link folders. Right-click Later or Bookmarks to add one.</p>
        <p>${isMac
          ? html`Save the page you're reading without leaving your browser: press <kbd>⌃⌥⌘L</kbd> for Later or <kbd>⌃⌥⌘B</kbd> for Bookmarks, pick a folder, or type a new folder's name to create it, and press <kbd>↵</kbd>. Bookmarklets work in any browser.`
          : "Save the page you're reading with a bookmarklet, without leaving your browser."}</p>
        <button type="button" class="ghost" data-capture-help>Set up saving from your browser</button>
      </section>

      <section>
        <h3>Backups</h3>
        <p>Rush can back up your library to Cloudflare R2, Amazon S3, Backblaze B2, Wasabi, MinIO or any other S3-compatible storage. It uploads a copy after changes and keeps the latest 20 copies. On a new computer, connect the same bucket and Rush offers to restore.</p>
        <button type="button" class="ghost" data-backup>Set up backups</button>
      </section>

      <section>
        <h3>Keyboard</h3>
        <dl class="keys">
          ${SHORTCUTS.map(([what, combo, note]) => html`<dt>${what}${note && html` <span class="hint">${note}</span>`}</dt><dd>${combo}</dd>`)}
        </dl>
      </section>
    </div>
    <footer class="sheet-foot">
      <span class="grow"></span>
      <button type="button" class="primary" data-close>Done</button>
    </footer>
  </div>`;
}

export function openHelp() {
  render(dialog, template());
  dialog.showModal();
  $("[data-close]", dialog).focus();
}

export function installHelp() {
  dialog.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) return dialog.close();
    if (e.target.closest("[data-capture-help]")) {
      dialog.close();
      return openCaptureHelp();
    }
    if (e.target.closest("[data-backup]")) {
      dialog.close();
      return openBackup();
    }
  });
}
