/** Markup shared by the grid, the list, the palette and the editor preview. */

import { html } from "../lib/html.js";
import { timeAgo } from "../lib/util.js";
import { linkColor } from "../domain/colors.js";
import { environmentById } from "../domain/environments.js";
import { displayName } from "../domain/links.js";
import { pageTitle } from "../domain/pages.js";
import { isStale, waitingFor } from "../domain/later.js";
import { host, prettyUrl } from "../domain/url.js";
import * as store from "../store.js";
import { icon } from "./icons.js";
import { isRunning, isStarting } from "./servers.js";

/** The site's icon on a plate, or its first letter when there is no icon. */
export function linkIcon(link, className) {
  if (link.icon) {
    return html`<span class="${className}"><img src="${link.icon}" alt="" draggable="false" /></span>`;
  }
  const letter = displayName(link).match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? "?";
  return html`<span class="${className} mono" style="--c:${linkColor(link)}">${letter}</span>`;
}

export function environmentBadge(envId) {
  const env = environmentById(envId);
  return env ? html`<span class="env" style="--e:${env.color}">${env.short}</span>` : "";
}

export const folderDot = (color) => html`<span class="fdot" style="--f:${color}"></span>`;

export const folderSwatch = (color) => html`<span class="nav-swatch" style="--f:${color}"></span>`;

/** Up and down buttons that reorder a folder among its kind. Shift-click goes all the way. */
export function folderMoveButtons(folder) {
  const siblings = store.folders(store.folderKind(folder));
  const position = siblings.indexOf(folder);
  const button = (step, glyph, label, disabled) =>
    html`<button type="button" class="icon-btn" data-move-folder="${folder.id}" data-step="${step}" title="${label} (⇧-click: all the way)" aria-label="${label}: ${folder.name}" ${disabled && html`disabled`}>${icon(glyph)}</button>`;
  return html`<span class="move-btns">
    ${button(-1, "up", "Move up", position <= 0)}${button(1, "down", "Move down", position >= siblings.length - 1)}
  </span>`;
}

/** Dev-server links: a dot that is green while Rush's server runs, and pulses while it starts. */
function serverMark(link) {
  if (!link.server) return "";
  const state = isStarting(link.id) ? "starting" : isRunning(link.id) ? "running" : "stopped";
  const label = { starting: "Server starting", running: "Server running", stopped: "Starts a local server" }[state];
  return html`<span class="server-dot ${state}" title="${label}" aria-label="${label}"></span>`;
}

const pinMark = (link) => (link.pinned ? html`<span class="pinned" aria-label="Pinned">${icon("pinned")}</span>` : "");

/** Grid tile. With `preview`, it is inert (used inside the link editor). */
export function tile(link, { preview = false } = {}) {
  const interactive = preview ? "" : html` tabindex="0" draggable="true" data-link-id="${link.id}"`;
  return html`<div class="tile" role="link"${interactive} style="--c:${linkColor(link)}" title="${link.url}">
    <div class="tile-band">
      ${linkIcon(link, "tile-icon")}
      <div class="tile-flags">${serverMark(link)}${pinMark(link)}${environmentBadge(link.env)}</div>
      <span class="tile-go">${icon("launch")}</span>
    </div>
    <div class="tile-body">
      <div class="tile-name">${displayName(link)}</div>
      <div class="tile-host">${prettyUrl(link.url)}</div>
    </div>
  </div>`;
}

/** List row. `showFolder` adds a folder column for views that mix folders. */
export function row(link, { showFolder }) {
  const folder = store.getFolder(link.folderId);
  return html`<div class="row" role="link" tabindex="0" draggable="true" data-link-id="${link.id}" style="--c:${linkColor(link)}" title="${link.url}">
    ${linkIcon(link, "row-icon")}
    <div class="row-main">
      <span class="row-name">${displayName(link)}${pinMark(link)}${serverMark(link)}</span>
      <span class="row-host">${prettyUrl(link.url)}</span>
    </div>
    <div class="row-env">${environmentBadge(link.env)}</div>
    ${showFolder && html`<div class="row-folder">${folder && [folderDot(folder.color), folder.name]}</div>`}
    <div class="row-time">${timeAgo(link.lastOpenedAt)}</div>
  </div>`;
}

/**
 * A saved page's row. Later rows carry a button to mark them done or not done.
 * `showFolder` adds a folder column, for the lists that mix folders.
 */
export function pageRow(page, { showFolder = false } = {}) {
  const read = !!page.readAt;
  const folder = showFolder && store.getFolder(page.folderId);
  const toggleLabel = read ? "Mark as not done" : "Mark as done";
  return html`<div class="row page-row ${read && "read"}" role="link" tabindex="0" draggable="true" data-page-id="${page.id}" style="--c:${linkColor(page)}" title="${page.url}">
    ${linkIcon({ ...page, name: pageTitle(page) }, "row-icon")}
    <div class="row-main">
      <span class="row-name">${pageTitle(page)}</span>
      <span class="row-host">${host(page.url)}</span>
    </div>
    ${showFolder && html`<div class="row-folder">${folder && [folderDot(folder.color), folder.name]}</div>`}
    ${isStale(page)
      ? html`<div class="row-time stale" title="Saved ${timeAgo(page.savedAt).toLowerCase()}">Waiting ${waitingFor(page.savedAt)}</div>`
      : html`<div class="row-time">${timeAgo(page.savedAt)}</div>`}
    ${page.list === "later" &&
    html`<button type="button" class="icon-btn page-toggle" data-toggle-read title="${toggleLabel}" aria-label="${toggleLabel}">${icon(read ? "undo" : "check")}</button>`}
  </div>`;
}
