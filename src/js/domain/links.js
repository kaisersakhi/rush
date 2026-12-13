import { host } from "./url.js";

export const displayName = (link) => link.name || host(link.url);

const TITLE_SEPARATOR = /\s+[|·•–—-]\s+/;
const GENERIC_TITLE = /^(log ?in|sign ?in|sign ?up|home|dashboard|welcome|loading…?|untitled|index|redirecting…?)$/i;
const MAX_SITE_NAME = 40;
const MAX_NAME = 60;

/**
 * Picks a short name from page metadata: the declared site name if there is one,
 * otherwise the most brand-like part of the title ("Sign in · GitHub" → "GitHub").
 */
export function nameFromMetadata({ site_name: siteName, title, url }) {
  if (siteName && siteName.length <= MAX_SITE_NAME) return siteName;
  const parts = (title ?? "").split(TITLE_SEPARATOR).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return host(url);
  const meaningful = parts.filter((p) => !GENERIC_TITLE.test(p));
  return (meaningful.at(-1) ?? parts[0]).slice(0, MAX_NAME);
}

export const SORT_OPTIONS = [
  { id: "manual", label: "Your order" },
  { id: "name", label: "Name" },
  { id: "recent", label: "Last opened" },
  { id: "frequent", label: "Most opened" },
];

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

const COMPARATORS = {
  manual: byOrder,
  name: (a, b) => displayName(a).localeCompare(displayName(b), undefined, { sensitivity: "base" }),
  recent: (a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0),
  frequent: (a, b) => (b.openCount ?? 0) - (a.openCount ?? 0) || byOrder(a, b),
};

export const sortLinks = (links, by = "manual") => [...links].sort(COMPARATORS[by] ?? byOrder);
