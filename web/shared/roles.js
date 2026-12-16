// Which pages each role may open (ACL.md). Pure data and functions with no DOM
// and no imports, so functions/test/roles.test.js can check the table in Node.
//
// This is a convenience for the UI only: the Backend decides every real
// permission. Roles are never cached: every page asks getMyProfile when it loads.
//
// Order matters: it is the FR-29 home-page order (admin, then lecturer, then
// everyone else), and the order of the menu links.
export const PAGES = [
  // labelKey is a key in i18n.js (the UI translates it; this file stays DOM- and import-free)
  { key: "admin", href: "../admin/", labelKey: "nav.admin", roles: ["admin"] },
  { key: "review-queue", href: "../review-queue/", labelKey: "nav.review-queue", roles: ["lecturer", "admin"] },
  { key: "dashboard", href: "../dashboard/", labelKey: "nav.dashboard", roles: ["student", "advisor"] },
  { key: "chat", href: "../chat/", labelKey: "nav.chat", roles: ["student"] },
  { key: "quiz", href: "../quiz/", labelKey: "nav.quiz", roles: ["student"] },
];

const list = (roles) => (Array.isArray(roles) ? roles : []);

export const pagesFor = (roles) => PAGES.filter((p) => p.roles.some((r) => list(roles).includes(r)));

export const canEnter = (key, roles) => pagesFor(roles).some((p) => p.key === key);

// null when the account holds no role that opens any page.
export const homePage = (roles) => pagesFor(roles)[0] ?? null;
