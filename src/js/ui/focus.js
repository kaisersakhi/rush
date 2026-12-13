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

/**
 * Arrow-key navigation that follows the layout, across folder groups. In lanes,
 * left and right jump to the nearest link in the next lane over.
 */
export function moveFocus(key) {
  const items = $$(ITEMS, content());
  if (!items.length) return;
  const current = focusedLinkElement() ?? focusedPageElement();
  if (!current) return items[0].focus();

  const index = items.indexOf(current);
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  const forward = key === "ArrowRight" || key === "ArrowDown";
  const next =
    horizontal && !current.closest(".lane") ? items[index + (forward ? 1 : -1)]
    : nearest(items, current, horizontal ? "x" : "y", forward ? 1 : -1);

  next?.focus();
  next?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** The closest item past `from` along `axis` in `direction`, preferring ones lined up with it. */
function nearest(items, from, axis, direction) {
  const [start, crossStart, crossSize] = axis === "y" ? ["top", "left", "width"] : ["left", "top", "height"];
  const origin = from.getBoundingClientRect();
  const originCross = origin[crossStart] + origin[crossSize] / 2;
  let best = null;
  let bestScore = Infinity;
  for (const el of items) {
    const box = el.getBoundingClientRect();
    const d = (box[start] - origin[start]) * direction;
    if (d <= 4) continue;
    const score = d * 4 + Math.abs(box[crossStart] + box[crossSize] / 2 - originCross);
    if (score < bestScore) [best, bestScore] = [el, score];
  }
  return best;
}
