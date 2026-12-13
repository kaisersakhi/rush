/**
 * A context menu. Items are objects:
 *   { label, icon?, shortcut?, run, danger?, disabled?, checked?, swatch? }
 * plus the markers SEPARATOR and { heading }.
 */

import { $, $$, html, render } from "../lib/html.js";
import { folderDot } from "./components.js";
import { icon } from "./icons.js";
import { keyLabel } from "../lib/platform.js";

export const SEPARATOR = "separator";
const EDGE = 8;

const menu = $("#menu");
let actions = [];

function itemMarkup(item) {
  if (item === SEPARATOR) return html`<div class="menu-sep"></div>`;
  if (item.heading) return html`<div class="menu-head">${item.heading}</div>`;
  actions.push(item.run);
  const glyph = item.checked ? icon("check") : item.swatch ? folderDot(item.swatch) : item.icon ? icon(item.icon) : "";
  return html`<button type="button" class="menu-item ${item.danger && "danger"}" data-action="${actions.length - 1}" ${item.disabled && html`disabled`}>
    <span class="menu-ic">${glyph}</span>
    <span class="menu-label">${item.label}</span>
    ${item.shortcut && html`<kbd>${keyLabel(item.shortcut)}</kbd>`}
  </button>`;
}

export function showMenu({ x, y }, items) {
  actions = [];
  render(menu, items.map(itemMarkup));
  menu.style.left = menu.style.top = "0px";
  menu.showPopover();

  const { width, height } = menu.getBoundingClientRect();
  menu.style.left = `${Math.min(x, innerWidth - width - EDGE)}px`;
  menu.style.top = `${y + height > innerHeight - EDGE ? Math.max(EDGE, y - height) : y}px`;
  $(".menu-item:not([disabled])", menu)?.focus();
}

export const isMenuOpen = () => menu.matches(":popover-open");

export function installMenu() {
  menu.addEventListener("click", (e) => {
    const item = e.target.closest(".menu-item");
    if (!item) return;
    menu.hidePopover();
    actions[Number(item.dataset.action)]?.();
  });

  menu.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const items = $$(".menu-item:not([disabled])", menu);
    const current = items.indexOf(document.activeElement);
    items.at((current + step) % items.length)?.focus();
  });
}
