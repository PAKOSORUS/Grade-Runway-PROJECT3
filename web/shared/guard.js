// Page guard and menu (ACL.md). Every page calls enterPage() once the user is
// signed in. It asks the Backend for the caller's roles (getMyProfile) on EVERY
// load, never from localStorage/sessionStorage, so a role changed in the
// database shows up after a refresh. A page the roles do not open shows a
// message and sends the user to their own page. Hiding things here is only a
// convenience: the Backend still decides every permission.
import { PAGES, canEnter, homePage, pagesFor } from "./roles.js";
import { goToLogin, emulatorHash } from "./nav.js";
import { t, onLangChange } from "./i18n.js";

const REDIRECT_DELAY_MS = 1500;

// Line icons for the sidebar (DESIGN.md §7). Static markup, no user data.
const ICONS = {
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>',
  "review-queue": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 13l2 2 4-4"/></svg>',
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15a8 8 0 1 1 16 0"/><path d="M12 15l4-4"/><path d="M3 19h18"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11h7M8.5 14h4"/></svg>',
  quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8"/><path d="M12 17h.01"/></svg>',
  group: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></svg>',
};

// Names of the roles (i18n keys role.<name>), shown under the user's e-mail in the header.
const ROLE_KEYS = ["admin", "lecturer", "advisor", "student"];
const roleLabel = (r) => (ROLE_KEYS.includes(r) ? t(`role.${r}`) : r);

// Roles and page of the last renderNav, so a language switch can redraw the menu.
let shown = null;

function iconSpan(key) {
  const span = document.createElement("span");
  span.className = "nav-icon";
  span.innerHTML = ICONS[key] ?? ICONS.dashboard;
  return span;
}

function closeDrawer() {
  document.body.classList.remove("nav-open");
  const toggle = document.getElementById("navToggle");
  if (toggle) toggle.setAttribute("aria-expanded", "false");
}

// The ☰ button only shows on narrow screens (theme.css); wired once per page.
function wireDrawer() {
  const toggle = document.getElementById("navToggle");
  if (!toggle || toggle.dataset.wired) return;
  toggle.dataset.wired = "1";
  toggle.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = document.body.classList.toggle("nav-open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", (e) => {
    if (!document.body.classList.contains("nav-open")) return;
    const nav = document.getElementById("nav");
    if (nav && !nav.contains(e.target)) closeDrawer();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });
}

// "หน้าหลัก / <page>" above the page heading (DESIGN.md §8.6). Safe to call twice.
function renderBreadcrumb(roles, currentKey) {
  const h1 = document.querySelector("main > h1");
  if (!h1) return;
  document.querySelector("main > .breadcrumb")?.remove();
  const current = PAGES.find((p) => p.key === currentKey);
  const home = homePage(roles);
  if (!current || !home) return;

  const crumb = document.createElement("nav");
  crumb.className = "breadcrumb";
  crumb.setAttribute("aria-label", t("crumb.label"));
  const homeLink = document.createElement("a");
  homeLink.href = home.href + emulatorHash();
  homeLink.textContent = t("crumb.home");
  const sep = document.createElement("span");
  sep.className = "breadcrumb-sep";
  sep.setAttribute("aria-hidden", "true");
  sep.textContent = "/";
  const here = document.createElement("span");
  here.className = "breadcrumb-current";
  here.setAttribute("aria-current", "page");
  here.textContent = t(current.labelKey);
  crumb.append(homeLink, sep, here);
  h1.before(crumb);
}

// Sidebar with one link per page the roles may open; the current page is not a link.
export function renderNav(roles, currentKey) {
  shown = { roles, currentKey };
  renderBreadcrumb(roles, currentKey);
  const nav = document.getElementById("nav");
  if (!nav) return;
  nav.replaceChildren();
  nav.setAttribute("aria-label", t("nav.menu"));

  const group = document.createElement("div");
  group.className = "nav-group";
  const title = document.createElement("div");
  title.className = "nav-group-title";
  title.innerHTML = ICONS.group;
  title.append(t("nav.menu"));
  group.appendChild(title);

  for (const p of pagesFor(roles)) {
    const item = document.createElement(p.key === currentKey ? "span" : "a");
    item.className = "nav-item";
    if (p.key === currentKey) item.setAttribute("aria-current", "page");
    else item.href = p.href + emulatorHash();
    item.append(iconSpan(p.key));
    const label = document.createElement("span");
    label.textContent = t(p.labelKey);
    item.appendChild(label);
    group.appendChild(item);
  }
  nav.appendChild(group);

  const hasItems = pagesFor(roles).length > 0;
  nav.hidden = !hasItems;
  document.body.classList.toggle("has-nav", hasItems);
  const toggle = document.getElementById("navToggle");
  if (toggle) toggle.hidden = !hasItems;
  wireDrawer();

  const roleEl = document.getElementById("whoRole");
  if (roleEl) {
    const list = Array.isArray(roles) ? roles : [];
    roleEl.textContent = list.map(roleLabel).join(" · ");
  }
}

onLangChange(() => {
  if (shown) renderNav(shown.roles, shown.currentKey);
});

function hideNav() {
  const nav = document.getElementById("nav");
  if (nav) nav.hidden = true;
  document.body.classList.remove("has-nav", "nav-open");
  const toggle = document.getElementById("navToggle");
  if (toggle) toggle.hidden = true;
}

// Returns the caller's roles when this page is open to them, otherwise null
// (and the page must not load any data). `showMessage(text, kind)` is the
// page's own status line.
export async function enterPage({ page, getProfile, showMessage }) {
  hideNav();
  let roles;
  try {
    roles = (await getProfile()).roles;
  } catch (err) {
    const code = err && err.code;
    // no account yet, or a disabled one: the login page explains and offers the next step
    if (code === "functions/not-found" || code === "functions/permission-denied") {
      goToLogin();
      return null;
    }
    console.error(err);
    showMessage(t("guard.checkFailed", { message: (err && err.message) || err }), "error");
    return null;
  }

  if (canEnter(page, roles)) {
    renderNav(roles, page);
    return roles;
  }

  const home = homePage(roles);
  if (!home) {
    showMessage(t("guard.noRole"), "error");
    return null;
  }
  showMessage(t("guard.denied", { page: t(home.labelKey) }), "error");
  setTimeout(() => location.replace(home.href + emulatorHash()), REDIRECT_DELAY_MS);
  return null;
}

export { PAGES };
