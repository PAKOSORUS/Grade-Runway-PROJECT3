// Admin screen (prototype): system policy, accounts, advisor-learner links and
// the change history. Everything goes through the Backend callables
// (functions/lib/policy.js, accounts.js, history.js); the page never touches
// Firestore. Values from the Backend are only ever set with textContent.
//
// Modes:
//   default    real project: needs deployed functions and ../review-queue/firebase-config.js
//   #emulator  local Auth + Functions emulators (http://localhost:3000/admin/#emulator
//              when served with `npx serve web`)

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
import { t, getLang, onLangChange } from "../shared/i18n.js";
import { translateBackend } from "../shared/backend-text.js";
import { csvToPayload, SAMPLE_CSV } from "./csv-import.js";

// Text that follows the language switch: data-i18n makes i18n-dom.js update it in place.
function ti(e, key, params) {
  e.dataset.i18n = key;
  if (params) e.dataset.i18nParams = JSON.stringify(params);
  e.textContent = t(key, params);
  return e;
}

// A time cell keeps its ISO value so it can be written again when the language changes.
function timeCell(td, iso) {
  td.dataset.iso = iso ?? "";
  td.textContent = formatTime(iso);
  return td;
}
onLangChange(() => {
  document.querySelectorAll("[data-iso]").forEach((e) => { e.textContent = formatTime(e.dataset.iso); });
});

const $ = (id) => document.getElementById(id);
const useEmulator =
  new URLSearchParams(location.search).get("emulator") === "1" || location.hash === "#emulator";
const call = {};

function showMessage(text, kind) {
  delete $("message").dataset.i18n;
  $("message").textContent = text;
  $("message").className = kind;
  $("message").hidden = !text;
}

function setStatus(id, text, kind) {
  const e = $(id);
  e.textContent = text;
  e.className = `status ${kind ?? ""}`;
}

const errorText = (err) => translateBackend((err && err.message) || String(err));

// Same as showMessage but the line is translated again when the language changes.
function showKey(key, kind) {
  showMessage(t(key), kind);
  $("message").dataset.i18n = key;
}

function formatTime(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString(getLang() === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "medium" });
}

async function attempt(statusId, action, okText) {
  setStatus(statusId, t("adm.saving"), "");
  try {
    await action();
    setStatus(statusId, okText, "ok");
    return true;
  } catch (err) {
    console.error(err);
    setStatus(statusId, errorText(err), "error");
    return false;
  }
}

// ---- policy ----
const numOrNull = (v) => (v.trim() === "" ? null : Number(v));

function fillPolicy(p) {
  $("showSenderName").value = String(p.showSenderName);
  $("lockDurationMinutes").value = p.lockDurationMinutes ?? "";
  $("syncIntervalMinutes").value = p.syncIntervalMinutes ?? "";
  $("maxMissingImportPercent").value = p.maxMissingImportPercent ?? "";
  if (p.updatedAt) ti($("policyMeta"), "adm.policyMeta", { by: p.updatedBy, time: formatTime(p.updatedAt) });
  else ti($("policyMeta"), "adm.policyNever");
}

async function loadPolicy() {
  fillPolicy((await call.getSystemPolicy({})).data);
}

function policyPatch() {
  // Only values the Admin filled in are sent; an empty box means "leave as is".
  const patch = { showSenderName: $("showSenderName").value === "true" };
  for (const id of ["lockDurationMinutes", "syncIntervalMinutes", "maxMissingImportPercent"]) {
    const v = numOrNull($(id).value);
    if (v !== null) patch[id] = v;
  }
  return patch;
}

// ---- thresholds ----
// Each variable has its own range (the Backend checks the same ranges):
// grade 0-4.0 in steps of 0.5; attendance and assignment are percentages, 0-100;
// trend is a whole number of periods, 1 or more.
function limitThresholdInput(input, variable) {
  input.removeAttribute("min");
  input.removeAttribute("max");
  input.step = "any";
  if (variable === "grade") {
    input.min = "0";
    input.max = "4";
    input.step = "0.5";
  } else if (variable === "attendance" || variable === "assignment") {
    input.min = "0";
    input.max = "100";
  } else if (variable === "trend") {
    input.min = "1";
    input.step = "1";
  }
}

async function loadThresholds() {
  const rules = (await call.listThresholds({})).data;
  const body = $("thresholdBody");
  body.replaceChildren();
  for (const r of rules) {
    const tr = document.createElement("tr");
    for (const [labelKey, text] of [["adm.ruleName", r.name], ["adm.variable", r.variable]]) {
      const td = document.createElement("td");
      td.dataset.i18nDataLabel = labelKey;
      td.dataset.label = t(labelKey);
      td.textContent = text;
      tr.appendChild(td);
    }
    const valueTd = document.createElement("td");
    valueTd.dataset.i18nDataLabel = "adm.thresholdValue";
    valueTd.dataset.label = t("adm.thresholdValue");
    const input = document.createElement("input");
    input.type = "number";
    limitThresholdInput(input, r.variable);
    input.value = r.threshold;
    input.setAttribute("aria-label", t("adm.thresholdOf", { name: r.name }));
    valueTd.appendChild(input);
    tr.appendChild(valueTd);
    const metaTd = document.createElement("td");
    metaTd.dataset.i18nDataLabel = "adm.lastEdit";
    metaTd.dataset.label = t("adm.lastEdit");
    metaTd.textContent = r.updatedAt ? `${r.updatedBy} ${formatTime(r.updatedAt)}` : "-";
    tr.appendChild(metaTd);
    const actionTd = document.createElement("td");
    const save = document.createElement("button");
    save.type = "button";
    save.className = "secondary";
    ti(save, "adm.save");
    save.addEventListener("click", async () => {
      if (!input.reportValidity()) return;
      const ok = await attempt(
        "thresholdStatus",
        () => call.setThreshold({ ruleId: r.ruleId, threshold: input.value.trim() === "" ? undefined : Number(input.value) }),
        t("adm.ruleSaved", { name: r.name })
      );
      await loadThresholds();
      if (ok) await loadHistory();
    });
    actionTd.appendChild(save);
    tr.appendChild(actionTd);
    body.appendChild(tr);
  }
  if (rules.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 5;
    td.className = "muted";
    ti(td, "adm.noRules");
    tr.appendChild(td);
    body.appendChild(tr);
  }
}

// ---- learning data import ----
const OUTCOME_KEYS = { success: "adm.outcome.success", failedWithPrevious: "adm.outcome.failedWithPrevious", failedFirst: "adm.outcome.failedFirst" };

async function loadRuns() {
  const runs = (await call.listSyncRuns({ limit: 10 })).data;
  const body = $("runBody");
  body.replaceChildren();
  for (const r of runs) {
    const row = document.createElement("tr");
    const outcomeTd = document.createElement("td");
    if (OUTCOME_KEYS[r.outcome]) ti(outcomeTd, OUTCOME_KEYS[r.outcome]);
    else outcomeTd.textContent = r.outcome;
    const detailTd = document.createElement("td");
    if (r.outcome === "success") {
      const counts = { grades: r.counts.grades, attendance: r.counts.attendance, assignments: r.counts.assignments, skipped: r.skippedLearnerCount };
      ti(detailTd, r.skippedLearnerCount ? "adm.runCountsSkipped" : "adm.runCounts", counts);
    } else {
      const fail = { reason: r.reason, errors: r.errors.join(" | "), total: r.errorCount };
      ti(detailTd, r.errorCount > r.errors.length ? "adm.runFailMore" : "adm.runFail", fail);
    }
    row.append(timeCell(document.createElement("td"), r.startedAt), outcomeTd, detailTd);
    body.appendChild(row);
  }
  if (runs.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 3;
    td.className = "muted";
    ti(td, "adm.noRuns");
    tr.appendChild(td);
    body.appendChild(tr);
  }
}

// A CSV file is converted in the browser into the neutral JSON format and put in
// the text box, so Admin sees exactly what will be sent before pressing import.
// Problems in single cells are listed but do not block: the Backend then fails
// the round and notifies Admins (FR-19), the same as a bad JSON file.
function showCsvWarnings(r) {
  const list = $("importWarnings");
  list.replaceChildren();
  list.hidden = r.warningCount === 0;
  if (!r.warningCount) return;
  ti(list.appendChild(document.createElement("li")), "adm.csvWarn", { count: r.warningCount });
  for (const w of r.warnings) {
    const li = document.createElement("li");
    li.textContent = t("csv.line", { line: w.line, text: t(w.key, w.params) });
    list.appendChild(li);
  }
  if (r.warningCount > r.warnings.length) {
    ti(list.appendChild(document.createElement("li")), "adm.csvWarnMore", { n: r.warningCount - r.warnings.length });
  }
}

async function loadImportFile(file) {
  $("importWarnings").hidden = true;
  const text = await file.text();
  const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
  if (!isCsv) {
    $("importText").value = text;
    setStatus("importStatus", "", "");
    return;
  }
  const r = csvToPayload(text, { source: `csv:${file.name}` });
  if (!r.ok) {
    $("importText").value = "";
    setStatus("importStatus", t(r.error.key, r.error.params), "error");
    return;
  }
  $("importText").value = JSON.stringify(r.payload, null, 2);
  setStatus("importStatus", t("adm.csvRead", { rows: r.rowCount, ...r.counts }), r.warningCount ? "error" : "ok");
  showCsvWarnings(r);
}

async function runImport() {
  const text = $("importText").value.trim();
  if (!text) throw new Error(t("adm.needJson"));
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(t("adm.badJson"));
  }
  const r = (await call.importLearningData(payload)).data;
  await loadRuns();
  if (!r.ok) {
    const more = r.errorCount > r.errors.length ? t("adm.more", { total: r.errorCount }) : "";
    throw new Error(t("adm.syncFailed", { reason: r.reason, errors: r.errors.join(" | "), more }));
  }
  const a = r.assessment;
  return t("adm.imported", { grades: r.counts.grades, attendance: r.counts.attendance, assignments: r.counts.assignments }) +
    (r.skippedLearnerCount ? t("adm.importedSkipped", { skipped: r.skippedLearnerCount }) : "") +
    (a ? t("adm.importedAssessed", { assessed: a.assessed, atRisk: a.atRisk, notified: a.notified }) : "");
}

// ---- accounts ----
function userPatch() {
  const patch = { uid: $("uUid").value.trim() };
  if ($("uName").value.trim()) patch.name = $("uName").value.trim();
  if ($("uEmail").value.trim()) patch.email = $("uEmail").value.trim();
  if ($("uStatus").value) patch.status = $("uStatus").value;
  const roles = [...document.querySelectorAll('input[name="uRole"]:checked')].map((c) => c.value);
  if (roles.length) patch.roles = roles;
  return patch;
}

// ---- assignments ----
function assignAction(op) {
  const learnerId = $("aLearner").value.trim();
  const advisorId = $("aAdvisor").value.trim();
  const to = $("aTo").value.trim();
  if (!learnerId || !advisorId) throw new Error(t("adm.needUids"));
  if (op === "assign") return call.assignLearner({ learnerId, advisorId });
  if (op === "unassign") return call.unassignLearner({ learnerId, advisorId });
  if (!to) throw new Error(t("adm.needTarget"));
  return call.transferLearner({ learnerId, fromAdvisorId: advisorId, toAdvisorId: to });
}

// ---- existing advisor-learner relationships (OP-32): active and ended ----
const ASSIGN_KEYS = { active: "adm.assign.active", ended: "adm.assign.ended" };

function nameWithId(name, id) {
  return name ? `${name} (${id})` : id;
}

async function loadAssignments() {
  setStatus("assignListStatus", "", "");
  try {
    const rows = (await call.listAssignments({})).data;
    const body = $("assignBody");
    body.replaceChildren();
    for (const r of rows) {
      const tr = document.createElement("tr");
      tr.className = r.status;
      const cells = [nameWithId(r.advisorName, r.advisorId), nameWithId(r.learnerName, r.learnerId)];
      for (const text of cells) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.appendChild(td);
      }
      const statusTd = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = `badge ${r.status}`;
      if (ASSIGN_KEYS[r.status]) ti(badge, ASSIGN_KEYS[r.status]);
      else badge.textContent = r.status;
      statusTd.appendChild(badge);
      tr.appendChild(statusTd);
      const srcTd = document.createElement("td");
      srcTd.textContent = r.source ?? "-";
      tr.append(srcTd, timeCell(document.createElement("td"), r.updatedAt));
      body.appendChild(tr);
    }
    if (rows.length === 0) setStatus("assignListStatus", t("adm.noAssignments"), "");
  } catch (err) {
    console.error(err);
    setStatus("assignListStatus", errorText(err), "error");
  }
}

// ---- course catalog ----
let editingCourse = null; // catalogCourseId being edited, or null when adding

// Status lines of this tab keep their state ({ key } for our own text, { raw } for a Backend
// message, plus kind) so they are written again in the current language when it changes.
const courseStatuses = {};
function setCourseStatus(id, state) {
  courseStatuses[id] = state;
  const e = $(id);
  if (!state) {
    e.textContent = "";
    e.className = "status";
    return;
  }
  e.textContent = state.key ? t(state.key) : translateBackend(state.raw);
  e.className = `status ${state.kind ?? ""}`;
}
onLangChange(() => {
  for (const [id, state] of Object.entries(courseStatuses)) if (state) setCourseStatus(id, state);
});
async function attemptCourse(statusId, action, okKey) {
  setCourseStatus(statusId, { key: "adm.saving" });
  try {
    await action();
    setCourseStatus(statusId, { key: okKey, kind: "ok" });
    return true;
  } catch (err) {
    console.error(err);
    setCourseStatus(statusId, { raw: (err && err.message) || String(err), kind: "error" });
    return false;
  }
}

function resetCourseForm() {
  editingCourse = null;
  $("courseForm").reset();
  $("cCode").readOnly = false;
  $("cCancel").hidden = true;
  ti($("cSave"), "adm.courseAdd");
}

function startCourseEdit(c) {
  editingCourse = c.catalogCourseId;
  $("cCode").value = c.code;
  $("cCode").readOnly = true;
  $("cName").value = c.name;
  $("cCredits").value = c.credits;
  $("cCancel").hidden = false;
  ti($("cSave"), "adm.courseSave");
  setCourseStatus("courseStatus", null);
  $("cName").focus();
}

async function loadCourses() {
  try {
    const rows = (await call.listCourseCatalog({})).data;
    const body = $("courseBody");
    body.replaceChildren();
    for (const c of rows) {
      const tr = document.createElement("tr");
      for (const text of [c.code, c.name, String(c.credits)]) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.appendChild(td);
      }
      ti(tr.appendChild(document.createElement("td")), c.status === "active" ? "adm.courseActive" : "adm.courseInactive");
      const actions = document.createElement("td");
      const edit = ti(document.createElement("button"), "adm.courseEdit");
      edit.type = "button";
      edit.className = "secondary";
      edit.addEventListener("click", () => startCourseEdit(c));
      const toggle = ti(document.createElement("button"), c.status === "active" ? "adm.courseDeactivate" : "adm.courseActivate");
      toggle.type = "button";
      toggle.className = "secondary";
      toggle.addEventListener("click", async () => {
        const ok = await attemptCourse(
          "courseListStatus",
          () => call.setCatalogCourseStatus({ catalogCourseId: c.catalogCourseId, status: c.status === "active" ? "inactive" : "active" }),
          "adm.done"
        );
        if (ok) {
          await loadCourses();
          await loadHistory();
        }
      });
      actions.append(edit, " ", toggle);
      tr.appendChild(actions);
      body.appendChild(tr);
    }
    if (rows.length === 0) setCourseStatus("courseListStatus", { key: "adm.noCourses" });
  } catch (err) {
    console.error(err);
    setCourseStatus("courseListStatus", { raw: (err && err.message) || String(err), kind: "error" });
  }
}

// ---- history ----
const compact = (v) => (v === null || v === undefined ? "-" : JSON.stringify(v));

async function loadHistory() {
  setStatus("historyStatus", "", "");
  const data = { limit: 50 };
  if ($("hCategory").value) data.category = $("hCategory").value;
  try {
    const rows = (await call.listChangeAudits(data)).data;
    const body = $("historyBody");
    body.replaceChildren();
    for (const r of rows) {
      const tr = document.createElement("tr");
      tr.appendChild(timeCell(document.createElement("td"), r.at));
      for (const text of [r.category, r.action, r.targetId, r.actorId]) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.appendChild(td);
      }
      const td = document.createElement("td");
      const pre = document.createElement("pre");
      pre.textContent = `${compact(r.before)}\n→ ${compact(r.after)}`;
      td.appendChild(pre);
      tr.appendChild(td);
      body.appendChild(tr);
    }
    if (rows.length === 0) setStatus("historyStatus", t("adm.noHistory"), "");
  } catch (err) {
    console.error(err);
    setStatus("historyStatus", errorText(err), "error");
  }
}

async function loadAll() {
  showKey("common.loading", "info");
  try {
    await loadPolicy();
  } catch (err) {
    console.error(err);
    $("app").hidden = true;
    showMessage(
      err && err.code === "functions/permission-denied"
        ? t("adm.denied")
        : t("dash.loadFailed", { message: errorText(err) }),
      "error"
    );
    return;
  }
  showMessage("", "info");
  $("app").hidden = false;
  try {
    await loadThresholds();
  } catch (err) {
    console.error(err);
    setStatus("thresholdStatus", errorText(err), "error");
  }
  try {
    await loadRuns();
  } catch (err) {
    console.error(err);
    setStatus("importStatus", errorText(err), "error");
  }
  await loadAssignments();
  await loadCourses();
  await loadHistory();
}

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
  for (const name of [
    "getSystemPolicy", "setSystemPolicy", "upsertUser", "assignLearner",
    "unassignLearner", "transferLearner", "listAssignments", "listChangeAudits", "getMyProfile",
    "listCourseCatalog", "saveCatalogCourse", "setCatalogCourseStatus",
    "listThresholds", "setThreshold", "runRiskAssessment", "importLearningData", "listSyncRuns",
  ]) call[name] = httpsCallable(functions, name);

  $("importFile").addEventListener("change", async () => {
    const f = $("importFile").files[0];
    if (f) await loadImportFile(f);
  });
  $("sampleCsv").href = URL.createObjectURL(new Blob(["\uFEFF" + SAMPLE_CSV], { type: "text/csv;charset=utf-8" }));
  $("importForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus("importStatus", t("adm.importing"), "");
    $("importWarnings").hidden = true;
    try {
      setStatus("importStatus", await runImport(), "ok");
    } catch (err) {
      console.error(err);
      setStatus("importStatus", errorText(err), "error");
    }
  });

  limitThresholdInput($("tValue"), $("tVariable").value);
  $("tVariable").addEventListener("change", () => limitThresholdInput($("tValue"), $("tVariable").value));
  $("thresholdForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await attempt(
      "thresholdStatus",
      () => call.setThreshold({ name: $("tName").value, variable: $("tVariable").value, threshold: Number($("tValue").value) }),
      t("adm.ruleAdded")
    );
    if (ok) {
      $("tName").value = "";
      $("tValue").value = "";
      await loadThresholds();
      await loadHistory();
    }
  });
  $("runAssess").addEventListener("click", async () => {
    setStatus("thresholdStatus", t("adm.assessing"), "");
    try {
      const s = (await call.runRiskAssessment({})).data;
      const failed = s.failed.length ? t("adm.assessedFailed", { failed: s.failed.length }) : "";
      setStatus("thresholdStatus", t("adm.assessed", { assessed: s.assessed, atRisk: s.atRisk, notified: s.notified }) + failed, s.failed.length ? "error" : "ok");
    } catch (err) {
      console.error(err);
      setStatus("thresholdStatus", errorText(err), "error");
    }
  });

  $("logout").addEventListener("click", () => signOut(auth));

  $("policyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await attempt("policyStatus", async () => fillPolicy((await call.setSystemPolicy(policyPatch())).data), t("adm.policySaved"));
    if (ok) await loadHistory();
  });
  $("userForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await attempt("userStatus", () => call.upsertUser(userPatch()), t("adm.accountSaved"));
    if (ok) await loadHistory();
  });
  for (const b of document.querySelectorAll("#assignForm button[data-op]")) {
    b.addEventListener("click", async () => {
      if (b.dataset.op === "unassign" && !window.confirm(t("adm.confirmUnassign"))) return;
      const ok = await attempt("assignStatus", async () => assignAction(b.dataset.op), t("adm.done"));
      if (ok) {
        await loadAssignments();
        await loadHistory();
      }
    });
  }
  $("courseForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = { name: $("cName").value, credits: Number($("cCredits").value) };
    if (editingCourse) payload.catalogCourseId = editingCourse;
    else payload.code = $("cCode").value;
    const ok = await attemptCourse("courseStatus", () => call.saveCatalogCourse(payload), "adm.courseSaved");
    if (ok) {
      resetCourseForm();
      await loadCourses();
      await loadHistory();
    }
  });
  $("cCancel").addEventListener("click", () => { resetCourseForm(); setCourseStatus("courseStatus", null); });
  $("aReload").addEventListener("click", loadAssignments);
  $("hReload").addEventListener("click", loadHistory);
  $("hCategory").addEventListener("change", loadHistory);

  onAuthStateChanged(auth, async (user) => {
    $("app").hidden = true;
    if (!user) {
      goToLogin();
      return;
    }
    $("who").hidden = false;
    $("whoText").textContent = user.email ?? user.uid;
    // roles are read from the Backend on every load (never cached): admin only
    const roles = await enterPage({ page: "admin", getProfile: async () => (await call.getMyProfile({})).data, showMessage });
    if (roles) loadAll();
  });
}

main();
