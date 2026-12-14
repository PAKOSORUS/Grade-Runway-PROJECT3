// DOM side of the language support (i18n.js holds the dictionaries).
//
// Markup it understands:
//   data-i18n="key"                  replaces the element's text (data-i18n-params='{"a":1}' fills {a})
//   data-i18n-aria-label="key"       sets aria-label   (also -placeholder, -title, -data-label)
// It adds the EN | TH switch to the page header and keeps <html lang> in step.
// Load it as a module on every page; it runs once and needs no call.
import { LANGS, getLang, setLang, onLangChange, t } from "./i18n.js";

const ATTRS = ["aria-label", "placeholder", "title", "data-label"];

export function applyI18n(root = document) {
  document.documentElement.lang = getLang();
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n, el.dataset.i18nParams ? JSON.parse(el.dataset.i18nParams) : undefined);
  });
  for (const attr of ATTRS) {
    const data = `data-i18n-${attr}`;
    root.querySelectorAll(`[${data}]`).forEach((el) => el.setAttribute(attr, t(el.getAttribute(data))));
  }
}

function mountSwitch() {
  const header = document.querySelector("body > header");
  if (!header || header.querySelector(".lang-switch")) return;
  const box = document.createElement("div");
  box.className = "lang-switch";
  box.setAttribute("role", "group");
  box.setAttribute("data-i18n-aria-label", "lang.label");
  LANGS.slice().reverse().forEach((code, i) => { // shows "EN | TH"
    if (i > 0) {
      const bar = document.createElement("span");
      bar.className = "lang-sep";
      bar.setAttribute("aria-hidden", "true");
      bar.textContent = "|";
      box.append(bar);
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lang-btn";
    btn.dataset.lang = code;
    btn.textContent = code.toUpperCase();
    btn.addEventListener("click", () => setLang(code));
    box.append(btn);
  });
  header.insertBefore(box, document.getElementById("who")); // null (login page) appends
}

function markActive() {
  document.querySelectorAll(".lang-btn").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.lang === getLang()));
  });
}

mountSwitch();
applyI18n();
markActive();
onLangChange(() => {
  applyI18n();
  markActive();
});
