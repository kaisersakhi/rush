import { host } from "./url.js";

export const FOLDER_COLORS = ["#0090FF", "#30A46C", "#E2A336", "#F76B15", "#E5484D", "#8E4EC6", "#12A594", "#D6409F", "#8B8D98"];

/** A colour for the next folder, cycling through the presets. */
export const nextFolderColor = (count) => FOLDER_COLORS[count % FOLDER_COLORS.length];

function hue(text) {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 360;
}

/** A stable colour per host, for links without an icon to take one from. */
export const fallbackColor = (url) => `hsl(${hue(host(url))} 55% 52%)`;

/** The colour a link's tile is tinted with. */
export const linkColor = (link) => link.color || fallbackColor(link.url);
