// Learner dashboard / advisor view (prototype): shows the learner's study
// situation (four variables), why they are flagged, advice, and alert history.
// Goes through the Backend callables getLearnerSituation and listMyLearners
// (functions/lib/situation.js, learners.js); the page never touches Firestore.
// A learner sees only themself, an advisor only learners assigned to them, and
// the view is read only. Values from the Backend are only set with textContent.
//
// Modes (same as the Admin page):
//   default    real project: needs deployed functions and ../review-queue/firebase-config.js
//   #emulator  local Auth + Functions emulators (http://localhost:3000/dashboard/#emulator)

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  connectAuthEmulator,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFunctions,
  connectFunctionsEmulator,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

import { goToLogin } from "../shared/nav.js";
import { enterPage } from "../shared/guard.js";
import { loadSimulator } from "./simulator-ui.js";
import { t, getLang, onLangChange } from "../shared/i18n.js";
import { translateBackend } from "../shared/backend-text.js";

const $ = (id) => document.getElementById(id);
const useEmulator =
  new URLSearchParams(location.search).get("emulator") === "1" || location.hash === "#emulator";
const call = {};

const TREND_KEYS = { improving: "dash.trend.improving", steady: "dash.trend.steady", declining: "dash.trend.declining" };
const trendText = (label) => t(TREND_KEYS[label]);

// Last data shown, so a language switch can redraw the page without asking the Backend again.
const last = { situation: null, history: null, mine: null, room: null };

function showMessage(text, kind) {
  $("message").textContent = text;
  $("message").className = kind;
  $("message").hidden = !text;
}

const errorText = (err) => translateBackend((err && err.message) || String(err));

function formatTime(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString(getLang() === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
}

function el(tag, text, className) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

function tile(label, value, sub, flagged) {
  const t = el("div", undefined, flagged ? "tile flag" : "tile");
  t.append(el("div", label, "label"), el("div", value, "value"), el("div", sub, "sub"));
  return t;
}

function setBanner(text, kind) {
  $("banner").textContent = text;
  $("banner").className = `banner ${kind}`;
  $("banner").hidden = !text;
}

function render(s) {
  last.situation = s;
  $("view").hidden = true;
  setBanner("", "ok");

  if (s.dataStatus === "waiting") {
    // FR-23: no result of any kind until the first successful sync
    setBanner(t("dash.waiting"), "warn");
    return;
  }
  if (s.dataStatus === "stale") {
    setBanner(t("dash.stale", { time: formatTime(s.lastSyncAt) }), "warn");
  }
  $("view").hidden = false;

  const a = s.assessment;
  const tiles = $("tiles");
  tiles.replaceChildren();
  if (!a) {
    $("overall").textContent = t("dash.noAssessment");
    $("asOf").textContent = "";
    $("whyCard").hidden = true;
  } else {
    const flagged = new Set(a.findings.map((f) => f.variable));
    const m = a.metrics;
    $("overall").textContent = a.atRisk ? t("dash.atRisk") : t("dash.noRiskYet");
    $("overall").style.color = a.atRisk ? "var(--status-danger-text)" : "var(--status-ok-text)";
    tiles.append(
      tile(t("dash.tile.grade"), m.grade ? String(m.grade.value) : "-", m.grade ? t("dash.period", { period: m.grade.period }) : t("dash.noData"), flagged.has("grade")),
      tile(t("dash.tile.attendance"), m.attendance ? `${m.attendance.value}%` : "-", m.attendance ? t("dash.period", { period: m.attendance.period }) : t("dash.noData"), flagged.has("attendance")),
      tile(t("dash.tile.assignment"), m.assignment ? `${m.assignment.value}%` : "-", m.assignment ? t("dash.period", { period: m.assignment.period }) : t("dash.noData"), flagged.has("assignment")),
      tile(
        t("dash.tile.trend"),
        m.trend ? trendText(m.trend.label) : t("dash.notEnough"),
        m.trend ? t("dash.declines", { count: m.trend.consecutiveDeclines }) : t("dash.basicOnly"),
        flagged.has("trend")
      )
    );
    $("asOf").textContent = t("dash.asOf", { assessed: formatTime(a.assessedAt), synced: formatTime(a.dataAsOf) });

    const list = $("findings");
    list.replaceChildren();
    for (const f of a.findings) list.append(el("li", translateBackend(f.explanation)));
    $("whyCard").hidden = a.findings.length === 0;
  }

  const r = s.recommendation;
  $("advice").textContent = r ? translateBackend(r.text) : t("dash.noAdvice");
  $("adviceNote").textContent = r && r.basic ? t("dash.basicAdvice") : "";

  const alerts = $("alerts");
  alerts.replaceChildren();
  for (const n of s.alerts) {
    const row = el("div", undefined, "alert");
    row.append(el("time", formatTime(n.at)), document.createTextNode(translateBackend(n.reason)));
    alerts.append(row);
  }
  if (s.alerts.length === 0) alerts.append(el("p", t("dash.noAlerts"), "muted"));
}

function renderHistory(rounds) {
  last.history = rounds;
  const box = $("history");
  box.replaceChildren();
  if (rounds.length === 0) {
    box.append(el("p", t("dash.noHistory"), "muted"));
    return;
  }
  for (const r of rounds) {
    const d = el("details", undefined, "round");
    const s = el("summary");
    s.append(
      document.createTextNode(`${formatTime(r.assessedAt)} · `),
      el("span", r.atRisk ? t("dash.atRisk") : t("dash.noRisk"), r.atRisk ? "risk" : "ok"),
      document.createTextNode(r.alert ? t("dash.alerted") : "")
    );
    d.append(s);
    const body = el("div", undefined, "body");
    const m = r.metrics;
    body.append(
      el(
        "p",
        t("dash.roundLine", {
          grade: m.grade ? m.grade.value : "-",
          attendance: m.attendance ? m.attendance.value + "%" : "-",
          assignment: m.assignment ? m.assignment.value + "%" : "-",
          trend: m.trend ? trendText(m.trend.label) : t("dash.notEnough"),
        })
      ),
      el("p", t("dash.roundSynced", { time: formatTime(r.dataAsOf) }), "note")
    );
    if (r.findings.length) {
      const ul = el("ul");
      for (const f of r.findings) ul.append(el("li", translateBackend(f.explanation)));
      body.append(ul);
    }
    if (r.recommendation) body.append(el("p", translateBackend(r.recommendation.text), "advice"));
    d.append(body);
    box.append(d);
  }
}

async function loadLearner(learnerId) {
  showMessage(t("common.loading"), "info");
  try {
    const arg = learnerId ? { learnerId } : {};
    const [situation, history] = await Promise.all([call.getLearnerSituation(arg), call.getLearnerHistory(arg)]);
    render(situation.data);
    renderHistory(history.data);
    showMessage("", "info");
  } catch (err) {
    console.error(err);
    $("view").hidden = true;
    setBanner("", "ok");
    showMessage(
      err && err.code === "functions/permission-denied" ? t("dash.denied") : t("dash.loadFailed", { message: errorText(err) }),
      "error"
    );
  }
}

// A user can be a learner, an advisor, or both: offer every learner they may see,
// decided by the roles read from the Backend on this load (ACL.md).
async function loadAll(roles) {
  showMessage(t("common.loading"), "info");
  const options = [];
  if (roles.includes("student")) options.push({ value: "", label: t("dash.self") });
  if (roles.includes("advisor")) {
    try {
      for (const l of (await call.listMyLearners({})).data) options.push({ value: l.learnerId, label: l.name });
    } catch (err) {
      console.error(err);
      showMessage(t("dash.advisorListFailed", { message: errorText(err) }), "error");
    }
  }
  if (options.length === 0) {
    $("app").hidden = true;
    showMessage(t("dash.noAccess"), "error");
    return;
  }
  const pick = $("pick");
  pick.replaceChildren();
  for (const o of options) {
    const opt = el("option", o.label);
    opt.value = o.value;
    pick.append(opt);
  }
  $("pickCard").hidden = options.length === 1;
  $("app").hidden = false;
  await loadLearner(options[0].value);
}

// ---- advice messages (students only; FR-10, FR-11, FR-15) ----
const statusText = (s) => (["pending", "approved", "rejected"].includes(s) ? t(`chat.status.${s}`) : s);
const NOT_ELIGIBLE = "ไม่ผ่านเกณฑ์ผู้ส่งข้อความ";
// originalIds the user resubmitted in this page session (for the "resubmitted" notice)
const resubmittedIds = new Set();

function setSendStatus(text, kind) {
  $("sendStatus").textContent = text;
  $("sendStatus").className = `status ${kind ?? ""}`;
}

function renderMyMessages(list) {
  last.mine = list;
  const box = $("myMessages");
  box.replaceChildren();
  if (list.length === 0) {
    box.append(el("p", t("chat.noneSent"), "muted"));
    return;
  }
  for (const m of list) {
    const item = el("div", "", "msg");
    const head = el("div");
    head.append(el("span", statusText(m.status), `badge ${m.status}`), el("time", formatTime(m.sentAt)));
    item.append(head, el("div", m.content, "content"));
    if (m.status === "rejected") item.append(el("div", t("chat.rejectReason", { reason: m.reason ?? "-" }), "muted"));
    if (m.resubmitOfId) item.append(el("div", t("chat.resubmitOf"), "muted"));
    // notice for a resubmit made in this session, shown on the new message while it is still pending
    if (m.resubmitOfId && resubmittedIds.has(m.resubmitOfId) && m.status === "pending") {
      item.append(el("div", t("chat.resubmitted"), "status ok"));
    }
    // resubmit: rejected messages only; hidden when a child that is not rejected is in the list
    // (convenience only, the Backend decides)
    const blocked = list.some((c) => c.resubmitOfId === m.id && c.status !== "rejected");
    if (m.status === "rejected" && !blocked) item.append(resubmitControl(m.id));
    box.append(item);
  }
}

function resubmitControl(originalId) {
  const wrap = el("div", undefined, "resubmit");
  const open = el("button", t("chat.resubmit"));
  open.type = "button";
  const form = el("form");
  form.hidden = true;
  const label = el("label", `${t("chat.newMessage")} `, "field wide");
  const text = el("textarea");
  text.rows = 3;
  text.maxLength = 2000;
  text.required = true;
  label.append(text);
  const send = el("button", t("chat.sendNew"));
  send.type = "submit";
  const status = el("div", undefined, "status");
  status.setAttribute("role", "alert");
  form.append(label, el("div", undefined, "row"), status);
  form.children[1].append(send);
  open.addEventListener("click", () => {
    form.hidden = !form.hidden;
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const content = text.value.trim();
    if (!content) {
      status.textContent = t("chat.required");
      status.className = "status error";
      return;
    }
    if (content.length > 2000) {
      status.textContent = t("chat.tooLong");
      status.className = "status error";
      return;
    }
    status.textContent = t("common.sending");
    status.className = "status";
    send.disabled = true;
    try {
      await call.resubmitMessage({ originalId, content });
      // the reload below rebuilds this form, so keep the notice for the new message it creates
      resubmittedIds.add(originalId);
      status.textContent = t("chat.resubmitted");
      status.className = "status ok";
      await loadMyMessages();
    } catch (err) {
      console.error(err);
      send.disabled = false;
      status.textContent =
        err && err.message === NOT_ELIGIBLE
          ? t("chat.notEligible")
          : errorText(err);
      status.className = "status error";
    }
  });
  wrap.append(open, form);
  return wrap;
}

// ---- shared room: approved messages as the Backend returns them (no filtering here) ----
function renderRoom(list) {
  last.room = list;
  const box = $("roomMessages");
  box.replaceChildren();
  if (list.length === 0) {
    box.append(el("p", t("chat.roomEmpty"), "muted"));
    return;
  }
  for (const m of list) {
    const item = el("div", "", "msg");
    const head = el("div");
    // senderName only when the Backend sent it (policy showSenderName); never an id
    if (m.senderName !== undefined && m.senderName !== null) head.append(el("strong", `${m.senderName} · `));
    head.append(el("time", formatTime(m.sentAt)));
    item.append(head, el("div", m.content, "content"));
    box.append(item);
  }
}

async function loadRoom() {
  try {
    renderRoom((await call.listApprovedMessages({})).data);
  } catch (err) {
    console.error(err);
    $("roomMessages").replaceChildren(el("p", t("chat.loadFailed", { message: errorText(err) }), "status error"));
  }
}

async function loadMyMessages() {
  try {
    renderMyMessages((await call.listMyMessages({})).data);
  } catch (err) {
    console.error(err);
    $("myMessages").replaceChildren(el("p", t("chat.loadFailed", { message: errorText(err) }), "status error"));
  }
}

// The form is shown to student accounts only (the Backend refuses everyone else too).
async function loadChat(roles) {
  $("chatApp").hidden = true;
  if (!roles.includes("student")) return;
  $("chatApp").hidden = false;
  setSendStatus("", "");
  await Promise.all([loadMyMessages(), loadRoom()]);
}

async function sendAdvice(e) {
  e.preventDefault();
  const content = $("msgText").value.trim();
  if (!content) {
    setSendStatus(t("chat.required"), "error");
    return;
  }
  setSendStatus(t("common.sending"), "");
  try {
    await call.sendMessage({ content });
    $("msgText").value = "";
    setSendStatus(t("chat.sent"), "ok");
    await loadMyMessages();
  } catch (err) {
    console.error(err);
    setSendStatus(
      err && err.message === NOT_ELIGIBLE
        ? t("chat.notEligible")
        : errorText(err),
      "error"
    );
  }
}

// Redraw what is already on the page when the language changes (no new Backend call).
onLangChange(() => {
  if (last.situation) render(last.situation);
  if (last.history) renderHistory(last.history);
  if (last.mine) renderMyMessages(last.mine);
  if (last.room) renderRoom(last.room);
  const self = $("pick").querySelector('option[value=""]');
  if (self) self.textContent = t("dash.self");
});

async function main() {
  let config;
  if (useEmulator) {
    config = { apiKey: "demo-key", projectId: "demo-grade-runway", appId: "demo" };
  } else {
    try {
      ({ firebaseConfig: config } = await import("../review-queue/firebase-config.js"));
    } catch {
      showMessage(t("common.noConfig"), "error");
      return;
    }
  }
  const app = initializeApp(config);
  const auth = getAuth(app);
  const functions = getFunctions(app);
  if (useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    $("mode").hidden = false;
  }
  for (const name of ["getLearnerSituation", "getLearnerHistory", "listMyLearners", "getMyProfile", "sendMessage", "listMyMessages", "listApprovedMessages", "resubmitMessage", "listMyCourses", "saveMyCourse", "deleteMyCourse", "listCourseCatalog", "askRunwayCoach"]) {
    call[name] = httpsCallable(functions, name);
  }
  $("sendForm").addEventListener("submit", sendAdvice);

  $("logout").addEventListener("click", () => signOut(auth));
  $("pick").addEventListener("change", () => loadLearner($("pick").value));

  onAuthStateChanged(auth, async (user) => {
    $("app").hidden = true;
    $("chatApp").hidden = true;
    $("simCard").hidden = true;
    if (!user) {
      goToLogin();
      return;
    }
    $("who").hidden = false;
    $("whoText").textContent = user.email ?? user.uid;
    // roles are read from the Backend on every load (never cached): student or advisor
    const roles = await enterPage({ page: "dashboard", getProfile: async () => (await call.getMyProfile({})).data, showMessage });
    if (!roles) return;
    loadAll(roles);
    loadChat(roles);
    loadSimulator(call, roles);
  });
}

main();
