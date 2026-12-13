/**
 * Nudges for the Later queue: the count on the Dock icon, and the weekly
 * reminder notification with its settings sheet.
 */

import { $, html, render } from "../lib/html.js";
import { plural } from "../lib/util.js";
import { WEEKDAYS, reminderDue } from "../domain/later.js";
import { pageTitle } from "../domain/pages.js";
import * as backend from "../backend.js";
import * as store from "../store.js";
import { showToast } from "./toast.js";

const CHECK_EVERY_MS = 5 * 60_000;
const dialog = $("#reminder");

/* ---------------------------------------------------------------- Dock count */

let shownCount = null;

function updateBadge() {
  const count = store.unreadCount();
  if (count === shownCount) return;
  shownCount = count;
  backend.setBadgeCount(count).catch(() => {});
}

/* ---------------------------------------------------------------- reminder */

const hourLabel = (hour) => new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** "Mondays at 9:00 AM", or null when off. */
export function reminderSummary() {
  const { enabled, day, hour } = store.reminder();
  return enabled ? `${WEEKDAYS[day]}s at ${hourLabel(hour)}` : null;
}

function checkReminder() {
  const reminder = store.reminder();
  if (!reminderDue(reminder)) return;
  store.setReminder({ lastAt: Date.now() });
  const waiting = store.pagesIn(store.Section.LATER).filter((p) => !p.readAt);
  if (!waiting.length) return;
  const oldest = waiting.at(-1);
  const since = new Date(oldest.savedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  backend
    .notify(`${plural(waiting.length, "thing")} waiting in Later`, `The oldest, from ${since}: ${pageTitle(oldest)}`)
    .catch(() => {});
}

function template() {
  const { enabled, day, hour } = store.reminder();
  return html`<form class="sheet-form">
    <div class="fields">
      <h2 class="sheet-title">Weekly reminder</h2>
      <p class="hint">Once a week, a notification tells you what's waiting in Later. It only comes when there's something there.</p>
      <label class="check">
        <input name="enabled" type="checkbox" ${enabled && html`checked`} />
        <span>Remind me every week</span>
      </label>
      <div class="field-row">
        <label class="field">
          <span class="field-label">Day</span>
          <select name="day">${WEEKDAYS.map((name, i) => html`<option value="${i}" ${i === day && html`selected`}>${name}</option>`)}</select>
        </label>
        <label class="field">
          <span class="field-label">Time</span>
          <select name="hour">${Array.from({ length: 24 }, (_, h) => html`<option value="${h}" ${h === hour && html`selected`}>${hourLabel(h)}</option>`)}</select>
        </label>
      </div>
    </div>
    <footer class="sheet-foot">
      <span class="grow"></span>
      <button type="button" class="ghost" data-cancel>Cancel</button>
      <button type="submit" class="primary">Save</button>
    </footer>
  </form>`;
}

export function openReminder() {
  render(dialog, template());
  const form = $("form", dialog);
  $("[data-cancel]", form).onclick = () => dialog.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    const { enabled, day, hour } = form.elements;
    store.setReminder({ enabled: enabled.checked, day: Number(day.value), hour: Number(hour.value) });
    dialog.close();
    const summary = reminderSummary();
    showToast(summary ? `Reminder set for ${summary}` : "Weekly reminder turned off");
  };
  dialog.showModal();
}

export function installLater() {
  store.subscribe(updateBadge);
  updateBadge();
  checkReminder();
  setInterval(checkReminder, CHECK_EVERY_MS);
}
