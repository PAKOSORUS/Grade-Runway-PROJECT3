// Pill tabs (DESIGN.md §8.7), one script for every page.
//
// Markup: put `data-tab="Label"` on each panel and an empty
// `<div class="pill-tabs" data-tabs></div>` where the bar should go.
//
// The page scripts (app.js) show and hide their own blocks with the `hidden`
// attribute, so this file never touches `hidden` on a panel. It only adds the
// class `tab-off` to panels that are not selected. A tab is offered only while
// its panel is not hidden by a page script (the panel or an ancestor carries
// `hidden`); a MutationObserver keeps the bar in step. With fewer than two
// tabs on offer the whole bar is hidden.

import { t, onLangChange } from "./i18n.js";

const OFF = "tab-off";

// Tab text: the i18n key in data-tab-key when present, else data-tab as written.
const label = (panel) => (panel.dataset.tabKey ? t(panel.dataset.tabKey) : panel.dataset.tab);

function init(bar) {
  const root = bar.closest("main") ?? document;
  // DOM order unless a panel carries data-tab-order (its place on the bar)
  const panels = [...root.querySelectorAll("[data-tab]")]
    .map((p, i) => ({ p, k: Number(p.dataset.tabOrder ?? i) }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.p);
  if (panels.length === 0) return;

  const tabs = panels.map((panel, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pill-tab";
    btn.setAttribute("role", "tab");
    btn.textContent = label(panel);
    btn.id = `pill-tab-${i}`;
    if (!panel.id) panel.id = `pill-panel-${i}`;
    btn.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", btn.id);
    return { btn, panel };
  });
  bar.setAttribute("role", "tablist");
  bar.replaceChildren(...tabs.map((t) => t.btn));

  let selected = 0;
  const available = ({ panel }) => !panel.closest("[hidden]");

  function render() {
    const open = tabs.filter(available);
    if (open.length > 0 && !available(tabs[selected])) selected = tabs.indexOf(open[0]);
    tabs.forEach((t, i) => {
      const isOn = i === selected;
      t.panel.classList.toggle(OFF, !isOn);
      t.btn.setAttribute("aria-selected", String(isOn));
      t.btn.tabIndex = isOn ? 0 : -1;
      const show = available(t);
      if (t.btn.hidden === show) t.btn.hidden = !show;
    });
    const hideBar = open.length < 2;
    if (bar.hidden !== hideBar) bar.hidden = hideBar;
  }

  function select(i) {
    selected = i;
    render();
    tabs[i].btn.focus();
  }

  tabs.forEach((t, i) => t.btn.addEventListener("click", () => select(i)));
  bar.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const open = tabs.filter(available);
    const at = open.indexOf(tabs[selected]);
    const next = open[(at + (e.key === "ArrowRight" ? 1 : open.length - 1)) % open.length];
    if (next) { e.preventDefault(); select(tabs.indexOf(next)); }
  });

  onLangChange(() => tabs.forEach((x) => { x.btn.textContent = label(x.panel); }));
  new MutationObserver(render).observe(root, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  render();
}

document.querySelectorAll("[data-tabs]").forEach(init);
