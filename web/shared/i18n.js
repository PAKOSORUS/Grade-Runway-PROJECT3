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
    // dashboard
    "common.mode": "โหมด emulator: ข้อมูลและบัญชีทดสอบในเครื่องเท่านั้น ไม่เชื่อมต่อโปรเจกต์จริง",
    "common.loading": "กำลังโหลด…",
    "common.noConfig": "ไม่พบ web/review-queue/firebase-config.js — ทำตาม README ของ review-queue (หรือเปิดด้วย #emulator เพื่อใช้ emulator)",
    "common.sending": "กำลังส่ง…",
    "dash.title": "Grade Runway — สถานการณ์การเรียน",
    "dash.h1": "สถานการณ์การเรียน",
    "dash.intro": "ผู้เรียนเห็นเฉพาะของตนเอง ครูที่ปรึกษาเห็นเฉพาะผู้เรียนในความดูแล (อ่านอย่างเดียว) ข้อมูลมาจากการซิงก์กับระบบเดิม",
    "dash.pickLearner": "ผู้เรียน",
    "dash.self": "ตัวฉันเอง",
    "dash.whyTitle": "เหตุผลที่เข้าเงื่อนไขเสี่ยง",
    "dash.adviceTitle": "คำแนะนำการเรียน",
    "dash.alertsTitle": "ประวัติการแจ้งเตือน",
    "dash.historyTitle": "ประวัติการประเมินย้อนหลัง",
    "dash.historyNote": "ทุกรอบที่ประเมินจะถูกเก็บไว้ ผลเก่าไม่เปลี่ยนแม้ภายหลังมีการแก้ค่า threshold",
    "dash.trend.improving": "ดีขึ้น",
    "dash.trend.steady": "ทรงตัว",
    "dash.trend.declining": "ลดลง",
    "dash.noData": "ไม่มีข้อมูล",
    "dash.notEnough": "ข้อมูลไม่พอ",
    "dash.period": "ช่วง {period}",
    "dash.declines": "ลดลงต่อเนื่อง {count} ช่วง",
    "dash.basicOnly": "ใช้กฎพื้นฐานเท่านั้น",
    "dash.waiting": "รอข้อมูลจากระบบเดิม ยังไม่มีผลประเมินความเสี่ยง จะแสดงเมื่อซิงก์ข้อมูลสำเร็จครั้งแรก",
    "dash.stale": "ข้อมูลไม่ทันสมัย: ซิงก์ล่าสุดล้มเหลว ระบบใช้ข้อมูลที่ซิงก์สำเร็จเมื่อ {time}",
    "dash.noAssessment": "ยังไม่มีผลประเมิน (รอการประเมินรอบแรกหลังซิงก์)",
    "dash.atRisk": "เข้าเงื่อนไขเสี่ยง",
    "dash.noRiskYet": "ยังไม่พบความเสี่ยง",
    "dash.noRisk": "ไม่พบความเสี่ยง",
    "dash.tile.grade": "ผลการเรียนเฉลี่ย",
    "dash.tile.attendance": "การเข้าเรียน",
    "dash.tile.assignment": "การส่งงาน",
    "dash.tile.trend": "แนวโน้มผลการเรียน",
    "dash.asOf": "ประเมินเมื่อ {assessed} · ใช้ข้อมูลซิงก์ ณ {synced}",
    "dash.noAdvice": "ยังไม่มีคำแนะนำ",
    "dash.basicAdvice": "คำแนะนำจากกฎพื้นฐาน (ข้อมูลย้อนหลังยังไม่พอ)",
    "dash.noAlerts": "ยังไม่มีการแจ้งเตือน",
    "dash.noHistory": "ยังไม่มีประวัติการประเมิน",
    "dash.alerted": " · แจ้งเตือนแล้ว",
    "dash.roundLine": "เกรด {grade} · เข้าเรียน {attendance} · ส่งงาน {assignment} · แนวโน้ม {trend}",
    "dash.roundSynced": "ใช้ข้อมูลซิงก์ ณ {time}",
    "dash.denied": "ไม่มีสิทธิ์ดูข้อมูลของผู้เรียนคนนี้",
    "dash.loadFailed": "โหลดข้อมูลไม่สำเร็จ: {message}",
    "dash.advisorListFailed": "โหลดรายชื่อผู้เรียนที่ดูแลไม่สำเร็จ: {message}",
    "dash.noAccess": "บัญชีนี้ไม่มีสิทธิ์ดูสถานการณ์การเรียน (ต้องเป็นผู้เรียน หรือครูที่ปรึกษาที่มีผู้เรียนในความดูแล)",
    "chat.sendTitle": "ส่งข้อความแนะนำแนวทางการเรียน",
    "chat.sendNote": "ข้อความจะเข้าสถานะรออนุมัติ และผู้อื่นจะเห็นได้หลังอาจารย์หรือผู้ดูแลระบบตรวจและอนุมัติแล้วเท่านั้น ส่งได้เฉพาะนักศึกษาที่ผ่านเกณฑ์ผู้ส่งข้อความ",
    "chat.message": "ข้อความ",
    "chat.send": "ส่งข้อความ",
    "chat.mineTitle": "ข้อความของฉัน",
    "chat.roomTitle": "ห้องรวม",
    "chat.roomNote": "ข้อความที่อาจารย์หรือผู้ดูแลระบบอนุมัติแล้ว",
    "chat.status.pending": "รออนุมัติ",
    "chat.status.approved": "อนุมัติแล้ว",
    "chat.status.rejected": "ถูกปฏิเสธ",
    "chat.noneSent": "ยังไม่มีข้อความที่ส่ง",
    "chat.rejectReason": "เหตุผลที่ปฏิเสธ: {reason}",
    "chat.resubmitOf": "ส่งใหม่จากข้อความที่ถูกปฏิเสธ",
    "chat.resubmitted": "ส่งใหม่แล้ว กำลังรอการอนุมัติ",
    "chat.resubmit": "ส่งใหม่",
    "chat.newMessage": "ข้อความใหม่",
    "chat.sendNew": "ส่งข้อความใหม่",
    "chat.required": "ต้องระบุข้อความ",
    "chat.tooLong": "ข้อความต้องไม่เกิน 2000 ตัวอักษร",
    "chat.sent": "ส่งแล้ว กำลังรอการอนุมัติ",
    "chat.notEligible": "ส่งไม่ได้: บัญชีนี้ยังไม่ผ่านเกณฑ์ผู้ส่งข้อความ (นักศึกษาที่เพิ่งสมัครต้องรอผลประเมินเกณฑ์ก่อน)",
    "chat.roomEmpty": "ยังไม่มีข้อความในห้องรวม",
    "chat.loadFailed": "โหลดข้อความไม่สำเร็จ: {message}",
    "sim.intro": "กรอกวิชาและเกรดที่คาดว่าจะได้ แล้วดูเกรดเฉลี่ยและเกรดที่ต้องได้ในวิชาที่เหลือเพื่อไม่ให้เข้าเงื่อนไขเสี่ยง — กรอกโดยนักศึกษา ยังไม่ได้ยืนยันกับมหาวิทยาลัย",
    "sim.privacy": "ระบบเก็บชื่อวิชา หน่วยกิต และเกรดที่คุณกรอก เห็นได้เฉพาะคุณเอง (ครูที่ปรึกษา อาจารย์ผู้ตรวจ และผู้ดูแลระบบไม่เห็น) ใช้กับตัวจำลองนี้เท่านั้น ไม่ถูกนำไปประเมินความเสี่ยงอย่างเป็นทางการ และคุณแก้หรือลบได้ทุกเมื่อ",
    "sim.name": "ชื่อวิชา",
    "sim.credits": "หน่วยกิต",
    "sim.grade": "เกรด",
    "sim.add": "เพิ่มวิชา",
    "sim.cancel": "ยกเลิกการแก้ไข",
    "sim.mean": "เกรดเฉลี่ย (คิดแบบเดียวกับเกณฑ์ความเสี่ยง)",
    "sim.threshold": "เกณฑ์เสี่ยงเกรด (ตั้งโดยผู้ดูแลระบบ)",
    "sim.remaining": "วิชาที่ยังไม่มีเกรด",
    "sim.weighted": "GPA ถ่วงหน่วยกิต (ตัวเลขเสริม ไม่ใช้ตัดสินความเสี่ยง):",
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
    // dashboard
    "common.mode": "Emulator mode: test data and accounts on this machine only, not connected to the real project",
    "common.loading": "Loading…",
    "common.noConfig": "web/review-queue/firebase-config.js not found. Follow the review-queue README (or open with #emulator to use the emulator).",
    "common.sending": "Sending…",
    "dash.title": "Grade Runway — Learning status",
    "dash.h1": "Learning status",
    "dash.intro": "Learners see only their own data. Advisors see only the learners they look after (read only). Data comes from the sync with the existing system.",
    "dash.pickLearner": "Learner",
    "dash.self": "Myself",
    "dash.whyTitle": "Why you are flagged",
    "dash.adviceTitle": "Study advice",
    "dash.alertsTitle": "Alert history",
    "dash.historyTitle": "Past assessments",
    "dash.historyNote": "Every assessment round is kept. Old results do not change even if a threshold is edited later.",
    "dash.trend.improving": "Improving",
    "dash.trend.steady": "Steady",
    "dash.trend.declining": "Declining",
    "dash.noData": "No data",
    "dash.notEnough": "Not enough data",
    "dash.period": "Period {period}",
    "dash.declines": "Declining for {count} periods in a row",
    "dash.basicOnly": "Basic rules only",
    "dash.waiting": "Waiting for data from the existing system. There is no risk result until the first sync succeeds.",
    "dash.stale": "Data is out of date: the latest sync failed. Showing data from the sync that succeeded on {time}.",
    "dash.noAssessment": "No assessment yet (waiting for the first assessment after a sync)",
    "dash.atRisk": "At risk",
    "dash.noRiskYet": "No risk found",
    "dash.noRisk": "No risk found",
    "dash.tile.grade": "Average grade",
    "dash.tile.attendance": "Attendance",
    "dash.tile.assignment": "Assignment submission",
    "dash.tile.trend": "Grade trend",
    "dash.asOf": "Assessed on {assessed} · using data synced on {synced}",
    "dash.noAdvice": "No advice yet",
    "dash.basicAdvice": "Advice from basic rules (not enough past data)",
    "dash.noAlerts": "No alerts yet",
    "dash.noHistory": "No assessments yet",
    "dash.alerted": " · alert sent",
    "dash.roundLine": "Grade {grade} · attendance {attendance} · submissions {assignment} · trend {trend}",
    "dash.roundSynced": "Using data synced on {time}",
    "dash.denied": "You are not allowed to view this learner's data",
    "dash.loadFailed": "Could not load data: {message}",
    "dash.advisorListFailed": "Could not load the list of learners you look after: {message}",
    "dash.noAccess": "This account cannot view learning status (you must be a learner, or an advisor with learners assigned).",
    "chat.sendTitle": "Send study advice",
    "chat.sendNote": "Your message starts as pending. Others can see it only after a lecturer or administrator reviews and approves it. Only students who meet the sender criteria can send.",
    "chat.message": "Message",
    "chat.send": "Send message",
    "chat.mineTitle": "My messages",
    "chat.roomTitle": "Shared room",
    "chat.roomNote": "Messages approved by a lecturer or administrator",
    "chat.status.pending": "Pending",
    "chat.status.approved": "Approved",
    "chat.status.rejected": "Rejected",
    "chat.noneSent": "You have not sent any messages yet",
    "chat.rejectReason": "Reason for rejection: {reason}",
    "chat.resubmitOf": "Resubmitted from a rejected message",
    "chat.resubmitted": "Resubmitted, waiting for approval",
    "chat.resubmit": "Resubmit",
    "chat.newMessage": "New message",
    "chat.sendNew": "Send new message",
    "chat.required": "Please enter a message",
    "chat.tooLong": "The message must not exceed 2000 characters",
    "chat.sent": "Sent, waiting for approval",
    "chat.notEligible": "Cannot send: this account does not meet the sender criteria yet (new students must wait for the criteria assessment).",
    "chat.roomEmpty": "No messages in the shared room yet",
    "chat.loadFailed": "Could not load messages: {message}",
    "sim.intro": "Enter courses and the grades you expect, then see your average and the grade you need in the remaining courses to stay out of the risk zone. Entered by the student; not confirmed with the university.",
    "sim.privacy": "The system stores the course names, credits and grades you enter. Only you can see them (advisors, reviewers and administrators cannot). They are used only by this simulator, never in the official risk assessment, and you can edit or delete them at any time.",
    "sim.name": "Course name",
    "sim.credits": "Credits",
    "sim.grade": "Grade",
    "sim.add": "Add course",
    "sim.cancel": "Cancel editing",
    "sim.mean": "Average grade (calculated like the risk criteria)",
    "sim.threshold": "Grade risk threshold (set by the administrator)",
    "sim.remaining": "Courses without a grade",
    "sim.weighted": "Credit-weighted GPA (extra figure, not used to decide risk):",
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
