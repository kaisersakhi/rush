/** Looks up a site and turns the raw metadata into what a link stores. */

import { fetchMetadata } from "../backend.js";
import { nameFromMetadata } from "../domain/links.js";

const SAMPLE_SIZE = 24;

/**
 * The colour that best represents an icon: an average that favours saturated
 * pixels and mostly ignores transparent, near-black and near-white ones.
 */
export function dominantColor(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        resolve(averageColor(img));
      } catch {
        resolve(null);
      }
    };
    img.src = src;
  });
}

function averageColor(img) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SAMPLE_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const pixels = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;

  let r = 0, g = 0, b = 0, total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    if (alpha < 0.5) continue;
    const max = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
    const min = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
    const saturation = (max - min) / 255;
    const extreme = max < 28 || min > 232 ? 0.15 : 1;
    const weight = alpha * (0.08 + saturation ** 2 * 5) * extreme;
    r += pixels[i] * weight;
    g += pixels[i + 1] * weight;
    b += pixels[i + 2] * weight;
    total += weight;
  }
  if (!total) return null;
  const hex = (sum) => Math.round(sum / total).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/**
 * @returns {Promise<{name, icon, color, description, reachable, status}>}
 */
export async function fetchSiteDetails(url) {
  const meta = await fetchMetadata(url);
  const iconColor = meta.icon ? await dominantColor(meta.icon) : null;
  return {
    name: nameFromMetadata(meta),
    icon: meta.icon ?? null,
    color: iconColor ?? meta.theme_color ?? null,
    description: meta.description ?? "",
    reachable: meta.reachable,
    status: meta.status,
  };
}

/** What a saved page shows: its own title rather than the site's name. */
export async function fetchPageDetails(url) {
  const meta = await fetchMetadata(url);
  const iconColor = meta.icon ? await dominantColor(meta.icon) : null;
  return { title: meta.title ?? "", icon: meta.icon ?? null, color: iconColor ?? meta.theme_color ?? null };
}
