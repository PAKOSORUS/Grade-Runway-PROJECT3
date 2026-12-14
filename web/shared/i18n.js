// Language support (Thai default, English optional). Pure module: no DOM access
// and no imports, so functions/test/i18n.test.js can load it in Node (same idea as
// roles.js). The DOM side (data-i18n attributes, the EN | TH switch, <html lang>)
// lives in i18n-dom.js.
//
// Only the language code "th" or "en" is stored (localStorage key below). Never
// store roles or any other data here.
//
// Rules for the dictionaries:
//  - th and en must have exactly the same keys, none empty (i18n.test.js checks it).
//  - Params are written {name} and passed to t(key, { name: ... }).
//  - Text that comes from data (chat messages, course names, user names) is not translated.

export const LANGS = ["th", "en"];
export const DEFAULT_LANG = "th";
export const STORAGE_KEY = "gr.lang";

export const DICT = {
  th: {
    // shell: header, sidebar, breadcrumb
    "nav.admin": "ผู้ดูแลระบบ",
    "nav.review-queue": "ตรวจข้อความ",
    "nav.dashboard": "แดชบอร์ด",
    "nav.menu": "เมนูหลัก",
    "nav.toggle": "เปิด/ปิดเมนู",
    "crumb.home": "หน้าหลัก",
    "crumb.label": "เส้นทางหน้า",
    "role.admin": "ผู้ดูแลระบบ",
    "role.lecturer": "อาจารย์ผู้ตรวจ",
    "role.advisor": "อาจารย์ที่ปรึกษา",
    "role.student": "นักศึกษา",
    "auth.logout": "ออกจากระบบ",
    "lang.label": "เปลี่ยนภาษา",
    // page guard
    "guard.noRole": "บัญชีนี้ยังไม่มีบทบาทที่เข้าหน้าใดได้ กรุณาติดต่อผู้ดูแลระบบ",
    "guard.denied": "ไม่มีสิทธิ์เข้าหน้านี้ กำลังพาไปหน้า{page}ของคุณ…",
    "guard.checkFailed": "ตรวจสิทธิ์ไม่สำเร็จ: {message}",
    // tabs
    "tab.admin.policy": "นโยบาย",
    "tab.admin.threshold": "Threshold",
    "tab.admin.import": "นำเข้าข้อมูล",
    "tab.admin.accounts": "บัญชี",
    "tab.admin.assignments": "ครู-ผู้เรียน",
    "tab.admin.history": "ประวัติ",
    "tab.dashboard.overview": "ภาพรวม",
    "tab.dashboard.simulator": "Runway Simulator",
    "tab.dashboard.chat": "ห้องแชท",
    "tab.login.signin": "เข้าสู่ระบบ",
    "tab.login.signup": "สมัครบัญชี",
  },
  en: {
    "nav.admin": "Administration",
    "nav.review-queue": "Review queue",
    "nav.dashboard": "Dashboard",
    "nav.menu": "Main menu",
    "nav.toggle": "Open/close menu",
    "crumb.home": "Home",
    "crumb.label": "Breadcrumb",
    "role.admin": "Administrator",
    "role.lecturer": "Reviewing lecturer",
    "role.advisor": "Advisor",
    "role.student": "Student",
    "auth.logout": "Sign out",
    "lang.label": "Change language",
    "guard.noRole": "This account has no role that opens any page. Please contact the administrator.",
    "guard.denied": "You cannot open this page. Taking you to your {page} page…",
    "guard.checkFailed": "Could not check permissions: {message}",
    "tab.admin.policy": "Policy",
    "tab.admin.threshold": "Thresholds",
    "tab.admin.import": "Import data",
    "tab.admin.accounts": "Accounts",
    "tab.admin.assignments": "Advisor-learner",
    "tab.admin.history": "History",
    "tab.dashboard.overview": "Overview",
    "tab.dashboard.simulator": "Runway Simulator",
    "tab.dashboard.chat": "Chat room",
    "tab.login.signin": "Sign in",
    "tab.login.signup": "Register",
  },
};

let lang = null; // resolved lazily so importing this file has no side effects
const listeners = new Set();

const valid = (v) => LANGS.includes(v);

function stored() {
  try {
    const v = typeof localStorage === "undefined" ? null : localStorage.getItem(STORAGE_KEY);
    return valid(v) ? v : null;
  } catch {
    return null; // storage blocked: fall back to the default
  }
}

export function getLang() {
  if (lang === null) lang = stored() ?? DEFAULT_LANG;
  return lang;
}

// Switches language, remembers only "th"/"en", and tells every listener.
export function setLang(next) {
  if (!valid(next)) return getLang();
  const changed = next !== getLang();
  lang = next;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
  if (changed) for (const fn of listeners) fn(next);
  return lang;
}

// Returns an unsubscribe function.
export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Translate a key. Falls back to Thai, then to the key itself so a missing
// entry is visible rather than blank.
export function t(key, params) {
  const text = DICT[getLang()][key] ?? DICT[DEFAULT_LANG][key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
}
