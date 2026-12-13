/** Finding, focusing and moving between link tiles/rows and saved-page rows in the main area. */

import { $, $$ } from "../lib/html.js";

const content = () => $("#content");

export const linkElement = (id) => content().querySelector(`[data-link-id="${CSS.escape(id)}"]`);

const ITEMS = "[data-link-id], [data-page-id]";

export const pageElement = (id) => content().querySelector(`[data-page-id="${CSS.escape(id)}"]`);

/** The tile or row under keyboard focus, if any. */
export const focusedLinkElement = () => document.activeElement?.closest?.("#content [data-link-id]") ?? null;

/** The saved-page row under keyboard focus, if any. */
export const focusedPageElement = () => document.activeElement?.closest?.("#content [data-page-id]") ?? null;

export function focusLink(id, { arrived = false } = {}) {
  const el = linkElement(id);
  if (!el) return;
  el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  el.focus({ preventScroll: true });
  if (arrived) el.classList.add("arrived");
}

/** Arrow-key navigation that follows the visual grid, across folder groups. */
export function moveFocus(key) {
  const items = $$(ITEMS, content());
  if (!items.length) return;
  const current = focusedLinkElement() ?? focusedPageElement();
  if (!current) return items[0].focus();

  const index = items.indexOf(current);
  const next =
    key === "ArrowRight" ? items[index + 1]
    : key === "ArrowLeft" ? items[index - 1]
    : nearestVertically(items, current, key === "ArrowDown" ? 1 : -1);

  next?.focus();
  next?.scrollIntoView({ block: "nearest" });
}

function nearestVertically(items, from, direction) {
  const origin = from.getBoundingClientRect();
  const originX = origin.left + origin.width / 2;
  let best = null;
  let bestScore = Infinity;
  for (const el of items) {
    const box = el.getBoundingClientRect();
    const dy = (box.top - origin.top) * direction;
    if (dy <= 4) continue;
    const score = dy * 4 + Math.abs(box.left + box.width / 2 - originX);
    if (score < bestScore) [best, bestScore] = [el, score];
  }
  return best;
}
