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
    // login page
    "login.title": "Grade Runway — เข้าสู่ระบบ",
    "login.mode": "โหมด emulator: ข้อมูลและบัญชีทดสอบในเครื่องเท่านั้น",
    "login.loading": "กำลังโหลด…",
    "login.hero": "วางแผนทางสู่การสำเร็จการศึกษา",
    "login.point1": "ดูสถานการณ์การเรียนและความเสี่ยงได้ตั้งแต่เนิ่น ๆ",
    "login.point2": "ลองจำลองเกรดใน Runway Simulator",
    "login.point3": "แบ่งปันเคล็ดลับการเรียน โดยผ่านการตรวจก่อนเผยแพร่",
    "login.email": "อีเมล",
    "login.password": "รหัสผ่าน",
    "login.name": "ชื่อ",
    "login.emailPh": "name@school.example",
    "login.passwordPh": "อย่างน้อย 6 ตัวอักษร",
    "login.namePh": "ชื่อ-นามสกุล",
    "login.showPassword": "แสดงรหัสผ่าน",
    "login.hidePassword": "ซ่อนรหัสผ่าน",
    "login.submit": "เข้าสู่ระบบ",
    "login.signup": "สมัครบัญชี",
    "login.forgot": "ลืมรหัสผ่าน? ติดต่อผู้ดูแลระบบ",
    "login.signupNote": "สมัครเองจะได้บทบาทนักศึกษาเท่านั้น บทบาทอื่นต้องให้ผู้ดูแลระบบกำหนด",
    "login.backendTitle": "ระบบหลังบ้านยังไม่เปิดใช้งาน",
    "login.backendText": "ระบบหลังบ้านยังไม่เปิดใช้งาน ลองใหม่ภายหลัง",
    "login.finishTitle": "ลงทะเบียนให้เสร็จ",
    "login.finishNote": "บัญชีล็อกอินนี้ยังไม่ได้ลงทะเบียนในระบบ กรอกชื่อแล้วกดลงทะเบียน (จะได้บทบาทนักศึกษา)",
    "login.finishSubmit": "ลงทะเบียน",
    "login.noConfig": "ไม่พบ web/review-queue/firebase-config.js — ทำตาม README ของ review-queue (หรือเปิดด้วย #emulator เพื่อใช้ emulator)",
    "login.err.exists": "อีเมลนี้มีบัญชีอยู่แล้ว ให้เข้าสู่ระบบแทน",
    "login.err.weak": "รหัสผ่านสั้นเกินไป (อย่างน้อย 6 ตัวอักษร)",
    "login.err.email": "รูปแบบอีเมลไม่ถูกต้อง",
    "login.checking": "กำลังตรวจสอบบัญชี…",
    "login.registering": "กำลังลงทะเบียน…",
    "login.signingUp": "กำลังสมัคร…",
    "login.failed": "เข้าสู่ระบบไม่สำเร็จ ตรวจอีเมลและรหัสผ่าน",
    "login.failedWith": "เข้าสู่ระบบไม่สำเร็จ: {message}",
    "login.disabled": "บัญชีถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ",
    "login.partial": "สร้างบัญชีล็อกอินแล้ว แต่ลงทะเบียนในระบบไม่สำเร็จ กรอกชื่อแล้วลองอีกครั้ง",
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
    "login.title": "Grade Runway — Sign in",
    "login.mode": "Emulator mode: test data and accounts on this machine only",
    "login.loading": "Loading…",
    "login.hero": "Plan your way to graduation",
    "login.point1": "See your learning status and risks early",
    "login.point2": "Try what-if grades in the Runway simulator",
    "login.point3": "Share study tips, reviewed before they're published",
    "login.email": "Email",
    "login.password": "Password",
    "login.name": "Name",
    "login.emailPh": "name@school.example",
    "login.passwordPh": "At least 6 characters",
    "login.namePh": "Full name",
    "login.showPassword": "Show password",
    "login.hidePassword": "Hide password",
    "login.submit": "Sign in",
    "login.signup": "Register",
    "login.forgot": "Forgot your password? Contact your administrator.",
    "login.signupNote": "Self-registered accounts get the student role only. Other roles are set by an administrator.",
    "login.backendTitle": "The backend is not available yet",
    "login.backendText": "The backend is not available yet. Please try again later.",
    "login.finishTitle": "Finish registration",
    "login.finishNote": "This login has not been registered in the system yet. Enter your name and register (you will get the student role).",
    "login.finishSubmit": "Register",
    "login.noConfig": "web/review-queue/firebase-config.js not found. Follow the review-queue README (or open with #emulator to use the emulator).",
    "login.err.exists": "This email already has an account. Sign in instead.",
    "login.err.weak": "The password is too short (at least 6 characters).",
    "login.err.email": "The email address is not valid.",
    "login.checking": "Checking your account…",
    "login.registering": "Registering…",
    "login.signingUp": "Signing up…",
    "login.failed": "Sign-in failed. Check your email and password.",
    "login.failedWith": "Sign-in failed: {message}",
    "login.disabled": "This account has been disabled. Please contact the administrator.",
    "login.partial": "Your login was created but registration in the system failed. Enter your name and try again.",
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
