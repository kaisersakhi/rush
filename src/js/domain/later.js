/** Keeping the Later queue from silently piling up: aging marks and the weekly reminder. */

const DAY = 24 * 60 * 60 * 1000;

/** Waiting longer than this, an item is marked as getting old. */
export const STALE_AFTER_MS = 14 * DAY;

export const isStale = (page, now = Date.now()) => !page.readAt && now - page.savedAt > STALE_AFTER_MS;

/** "2 weeks", "5 weeks", "3 months": how long an item has been waiting. */
export function waitingFor(savedAt, now = Date.now()) {
  const days = Math.floor((now - savedAt) / DAY);
  if (days < 60) return `${Math.floor(days / 7)} weeks`;
  return `${Math.floor(days / 30)} months`;
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const DEFAULT_REMINDER = { enabled: false, day: 1, hour: 9, enabledAt: null, lastAt: null };

/** The latest moment at or before `now` that falls on the reminder's weekday and hour (local time). */
export function lastSlot({ day, hour }, now = Date.now()) {
  const slot = new Date(now);
  slot.setHours(hour, 0, 0, 0);
  slot.setDate(slot.getDate() - ((slot.getDay() - day + 7) % 7));
  if (slot.getTime() > now) slot.setDate(slot.getDate() - 7);
  return slot.getTime();
}

/**
 * Whether to remind now: the latest slot has passed since the reminder was turned on
 * and since the last reminder. A slot missed while Rush wasn't running is caught up
 * once, at the next launch.
 */
export function reminderDue(reminder, now = Date.now()) {
  if (!reminder?.enabled) return false;
  const slot = lastSlot(reminder, now);
  return slot > (reminder.enabledAt ?? now) && slot > (reminder.lastAt ?? 0);
}
