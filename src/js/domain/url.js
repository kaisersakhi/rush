const LOCAL_ADDRESS = /^(localhost|127\.|0\.0\.0\.0)/;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const BARE_HOST = /^(localhost|[\w-]+(\.[\w-]+)+)(:\d+)?(\/|$)/i;

/** Turns typed text into a full http(s) URL, or null if it can't be one. Mirrors `web_url.rs`. */
export function normalizeUrl(input) {
  let text = (input ?? "").trim();
  if (!text) return null;
  if (!HAS_SCHEME.test(text)) text = (LOCAL_ADDRESS.test(text) ? "http://" : "https://") + text;
  try {
    const url = new URL(text);
    return /^https?:$/.test(url.protocol) && url.hostname ? url.href : null;
  } catch {
    return null;
  }
}

/** Stricter than `normalizeUrl`: true only for text a person would recognise as an address. */
export function looksLikeUrl(text) {
  const t = (text ?? "").trim();
  if (!t || /\s/.test(t)) return false;
  return (/^https?:\/\//i.test(t) || BARE_HOST.test(t)) && normalizeUrl(t) !== null;
}

export function host(url) {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Host plus path, without the scheme or a trailing slash. */
export function prettyUrl(url) {
  try {
    const { pathname, search } = new URL(url);
    return host(url) + (pathname + search).replace(/\/$/, "");
  } catch {
    return url;
  }
}
