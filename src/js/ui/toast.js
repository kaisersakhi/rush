import { $, html, render } from "../lib/html.js";

const DURATION = 3200;
const DURATION_WITH_ACTION = 6000;

const element = $("#toast");
let timer;

/** Shows a short message, optionally with one action button such as Undo. */
export function showToast(message, action) {
  render(element, html`<span>${message}</span>${action && html`<button type="button">${action.label}</button>`}`);
  if (action) {
    $("button", element).onclick = () => {
      hide();
      action.run();
    };
  }
  element.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(hide, action ? DURATION_WITH_ACTION : DURATION);
}

function hide() {
  element.classList.remove("show");
}
