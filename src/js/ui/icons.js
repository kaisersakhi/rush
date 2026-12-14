import { $$, raw } from "../lib/html.js";

const PATHS = {
  search: '<circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3 3"/>',
  plus: '<path d="M8 3.25v9.5M3.25 8h9.5"/>',
  grid: '<rect x="2.75" y="2.75" width="4.25" height="4.25" rx="1.2"/><rect x="9" y="2.75" width="4.25" height="4.25" rx="1.2"/><rect x="2.75" y="9" width="4.25" height="4.25" rx="1.2"/><rect x="9" y="9" width="4.25" height="4.25" rx="1.2"/>',
  list: '<path d="M5.75 4h7.5M5.75 8h7.5M5.75 12h7.5"/><circle cx="3" cy="4" r=".6" fill="currentColor"/><circle cx="3" cy="8" r=".6" fill="currentColor"/><circle cx="3" cy="12" r=".6" fill="currentColor"/>',
  lanes: '<rect x="2.75" y="2.75" width="3" height="10.5" rx="1"/><rect x="6.5" y="2.75" width="3" height="7" rx="1"/><rect x="10.25" y="2.75" width="3" height="8.75" rx="1"/>',
  stack: '<path d="m8 2.5 5.5 2.75L8 8 2.5 5.25 8 2.5Z"/><path d="m2.5 8.25 5.5 2.75 5.5-2.75"/><path d="m2.5 11 5.5 2.75L13.5 11"/>',
  pin: '<path d="M10.2 2.5 13.5 5.8l-2.1.9-2.2 2.2.1 2.6-1 1-2.2-2.2-3 3M5.3 8.2 7.8 10.7M6.9 4.8l2.2-2.2"/><path d="m9.1 2.6 4.3 4.3"/>',
  pinned: '<path d="M9.6 2.4a.9.9 0 0 1 1.3 0l2.7 2.7a.9.9 0 0 1 0 1.3l-1.9 1.9-.2 2.4a.9.9 0 0 1-.3.6l-.6.6-5.6-5.6.6-.6a.9.9 0 0 1 .6-.3l2.4-.2 1-1Z" fill="currentColor" stroke="none"/><path d="m5.7 10.3-3 3"/>',
  clock: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/>',
  chevron: '<path d="m6 4 4 4-4 4"/>',
  sort: '<path d="M4.5 3v10M2.5 11l2 2 2-2M11.5 13V3M9.5 5l2-2 2 2"/>',
  open: '<path d="M9.5 2.75h3.75V6.5M13 3 7.5 8.5"/><path d="M12 9.5v2.75c0 .55-.45 1-1 1H3.75c-.55 0-1-.45-1-1V5c0-.55.45-1 1-1H6.5"/>',
  edit: '<path d="M10.5 3.25 12.75 5.5 6 12.25H3.75V10l6.75-6.75Z"/>',
  copy: '<rect x="5.5" y="5.5" width="7.75" height="7.75" rx="1.5"/><path d="M10.5 3.25v-.5c0-.55-.45-1-1-1H3.75c-.55 0-1 .45-1 1V9.5c0 .55.45 1 1 1h.5"/>',
  refresh: '<path d="M13 8a5 5 0 1 1-1.5-3.55"/><path d="M13 2.75v2.5h-2.5"/>',
  trash: '<path d="M3 4.5h10M6.25 4.5V3.25h3.5V4.5M4.5 4.5l.6 8.1c.05.5.45.9 1 .9h3.8c.55 0 .95-.4 1-.9l.6-8.1"/>',
  folder: '<path d="M2.75 4.75c0-.55.45-1 1-1h2.6l1.4 1.5h4.5c.55 0 1 .45 1 1v5.5c0 .55-.45 1-1 1h-8.5c-.55 0-1-.45-1-1v-7Z"/>',
  check: '<path d="m3.5 8.5 3 3 6-7"/>',
  later: '<path d="M2.75 8.75h3l1 1.75h2.5l1-1.75h3"/><path d="M4.25 3.25h7.5l1.5 5.5v3c0 .55-.45 1-1 1H3.75c-.55 0-1-.45-1-1v-3l1.5-5.5Z"/>',
  bookmark: '<path d="M4.5 3.25c0-.55.45-1 1-1h5c.55 0 1 .45 1 1v10l-3.5-2.5-3.5 2.5v-10Z"/>',
  undo: '<path d="M5.75 4 3 6.75 5.75 9.5"/><path d="M3.25 6.75h6a3.5 3.5 0 0 1 0 7H7"/>',
  cloud: '<path d="M4.75 12.25a2.75 2.75 0 0 1-.4-5.47 4 4 0 0 1 7.7-.78 2.9 2.9 0 0 1-.3 6.25h-7Z"/>',
  help: '<circle cx="8" cy="8" r="5.5"/><path d="M6.4 6.4a1.65 1.65 0 1 1 2.3 1.5c-.45.2-.7.55-.7 1v.35"/><circle cx="8" cy="11.1" r=".55" fill="currentColor" stroke="none"/>',
  restore: '<path d="M3 8a5 5 0 1 0 1.5-3.55"/><path d="M3 2.75v2.5h2.5"/><path d="M8 5.25V8l1.75 1.25"/>',
  bell: '<path d="M4.25 10.75V7.5a3.75 3.75 0 0 1 7.5 0v3.25l1 1.5H3.25l1-1.5Z"/><path d="M6.75 13.5a1.4 1.4 0 0 0 2.5 0"/>',
  play: '<path d="M5 3.5v9l7-4.5-7-4.5Z"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1.5"/>',
  terminal: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="m5 6.5 2 1.5-2 1.5M8.5 10H11"/>',
  launch: '<path d="M5.5 10.5 11 5M6.5 5H11v4.5"/>',
  up: '<path d="M8 12.75v-9.5M4 7.25l4-4 4 4"/>',
  down: '<path d="M8 3.25v9.5M4 8.75l4 4 4-4"/>',
};

export function icon(name) {
  return raw(
    `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`
  );
}

/** Fills elements in the static page marked with `data-icon="name"`. */
export function hydrateIcons(root = document) {
  for (const el of $$("[data-icon]", root)) {
    el.insertAdjacentHTML("afterbegin", String(icon(el.dataset.icon)));
    el.removeAttribute("data-icon");
  }
}
