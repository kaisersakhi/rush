/** Things a person does to links and folders, with their on-screen feedback. */

import { openUrl } from "../backend.js";
import { displayName } from "../domain/links.js";
import { host } from "../domain/url.js";
import { plural } from "../lib/util.js";
import * as store from "../store.js";
import { linkElement } from "./focus.js";
import { fetchSiteDetails } from "./site-details.js";
import { showToast } from "./toast.js";

const LAUNCH_ANIMATION_MS = 500;

export async function openLink(link) {
  try {
    await openUrl(link.url);
  } catch (e) {
    showToast(`Couldn't open ${displayName(link)}: ${e}`);
    return;
  }
  store.recordOpen(link.id);
  playLaunch(linkElement(link.id));
  // Recently opened reorders after an open; wait for the animation first.
  if (store.section() === store.Section.RECENT) setTimeout(store.refresh, LAUNCH_ANIMATION_MS);
}

function playLaunch(el) {
  if (!el) return;
  el.classList.remove("launching");
  void el.offsetWidth; // restart the animation if it is already running
  el.classList.add("launching");
  el.addEventListener("animationend", () => el.classList.remove("launching"), { once: true });
}

export async function openAll(links) {
  for (const link of links) await openLink(link);
}

export function deleteLink(link) {
  const restore = store.deleteLink(link.id);
  showToast(`Deleted ${displayName(link)}`, { label: "Undo", run: restore });
}

export function togglePin(link) {
  store.setPinned(link.id, !link.pinned);
}

export async function copyAddress(link) {
  await navigator.clipboard.writeText(link.url);
  showToast("Address copied");
}

export async function refreshLink(link) {
  showToast(`Refreshing ${displayName(link)}…`);
  try {
    const details = await fetchSiteDetails(link.url);
    store.applySiteDetails(link.id, details);
    showToast(
      details.reachable
        ? `Refreshed ${displayName(link)}`
        : `${host(link.url)} didn't respond, so only the icon was checked`
    );
  } catch (e) {
    showToast(`Couldn't refresh ${displayName(link)}: ${e}`);
  }
}

export function deleteFolder(folder) {
  const { restore, unfiled } = store.deleteFolder(folder.id);
  const note = unfiled ? `. Its ${plural(unfiled, "link")} ${unfiled === 1 ? "is" : "are"} now unfiled` : "";
  showToast(`Deleted ${folder.name}${note}`, { label: "Undo", run: restore });
}
