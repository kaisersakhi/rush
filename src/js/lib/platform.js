/** Differences between macOS and Windows/Linux. */

export const isMac = /Mac/.test(navigator.userAgent);

/** Whether the shortcut modifier is held: ⌘ on macOS, Ctrl elsewhere. */
export const hasModifier = (e) => (isMac ? e.metaKey : e.ctrlKey);

/** Whether the other platform's modifier is held (Ctrl on macOS, the Windows/Super key elsewhere). */
export const hasForeignModifier = (e) => (isMac ? e.ctrlKey : e.metaKey);

const KEY_NAMES = { "⌫": "Backspace", "↵": "Enter" };

/**
 * Shortcut labels are written Mac-style ("⇧⌘N"). Elsewhere they read the
 * Windows/Linux way ("Ctrl+Shift+N").
 */
export function keyLabel(label) {
  if (isMac) return label;
  const modifiers = [label.includes("⌘") && "Ctrl", label.includes("⇧") && "Shift"].filter(Boolean);
  const key = label.replace(/[⌘⇧]/g, "");
  return [...modifiers, KEY_NAMES[key] ?? key].join("+");
}
