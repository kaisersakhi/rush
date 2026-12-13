/**
 * Tiny templating: `html` escapes every interpolated value unless it is
 * itself `html` (or `raw`) output, so templates are safe by default.
 */

class SafeHtml {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Marks trusted markup (e.g. our own SVG icons) as safe to insert unescaped. */
export const raw = (markup) => new SafeHtml(markup);

/** null, undefined and false render as nothing; 0 renders as "0", so write `count > 0 && …`, not `count && …`. */
function serialize(value) {
  if (value == null || value === false) return "";
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(serialize).join("");
  return escapeHtml(value);
}

export function html(strings, ...values) {
  return new SafeHtml(strings.reduce((out, s, i) => out + serialize(values[i - 1]) + s));
}

/** Replaces an element's contents with markup from `html` (or an array of it). */
export function render(element, content) {
  element.innerHTML = serialize(content);
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
