// Runway Simulator card (students only). Courses are typed in by the student
// (self-reported, unverified) and kept through the callables listMyCourses,
// saveMyCourse and deleteMyCourse (functions/lib/courses.js). The grade
// threshold is whatever the Backend sends in getLearnerSituation.gradeThreshold
// (set by Admin); nothing is fixed here and the student cannot type one. The
// numbers come from simulator.js. Values from the Backend are only set with
// textContent. Nothing is kept in localStorage/sessionStorage and the page never
// touches Firestore. The grades picked for courses that have none ("expected")
// stay in this page's memory only.
//
// Runway Coach (below the result): on a button press, the typed courses and the
// simulate() figures go to an external AI service (shared/ai.js) which writes a
// study plan. buildCoachInput is the only thing that decides what is sent and the
// page shows that exact object first. The plan is kept in this page's memory only
// (never saved) and is hidden as soon as the courses or expected grades change.
import { GRADE_SCALE, simulate, letterOf } from "./simulator.js";
import { t, onLangChange, getLang } from "../shared/i18n.js";
import { translateBackend } from "../shared/backend-text.js";
import { buildCoachInput, canAskCoach, generateStudyPlan } from "../shared/ai.js";

const $ = (id) => document.getElementById(id);
const MAX_CREDITS = 12;

let call = null;
let bound = false;
let courses = [];
let threshold = null;
let editingId = null;
const expected = new Map(); // courseId -> points chosen in the simulator (never saved)

// Runway Coach state (memory only)
let coachInput = null; // what would be sent now
let coachPlan = null;
let coachPlanKey = "";
let coachAsking = false;
let coachStatus = null; // { key, kind } translated on every render

function el(tag, text, className) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

const fmt = (n) => (n === null || n === undefined ? "-" : n.toFixed(2));
const gradeText = (g) => (g === null || g === undefined ? t("simu.noGrade") : `${letterOf(g)} (${g})`);

function gradeOptions(select, firstLabel) {
  select.replaceChildren();
  const none = el("option", firstLabel);
  none.value = "";
  select.append(none);
  for (const g of GRADE_SCALE) {
    const o = el("option", `${g.label} (${g.points})`);
    o.value = String(g.points);
    select.append(o);
  }
}

function setFormError(text) {
  $("simFormError").textContent = text;
  $("simFormError").hidden = !text;
}

function showUnavailable(on, detail) {
  $("simUnavailable").hidden = !on;
  $("simUnavailable").textContent = on ? `${t("simu.unavailable")}${detail ? ` (${detail})` : ""}` : "";
  $("simBody").hidden = on;
}

function renderResult() {
  const rows = courses.map((c) => ({ ...c, expected: expected.has(c.courseId) ? expected.get(c.courseId) : null }));
  const r = simulate({ courses: rows, threshold });
  $("simMean").textContent = fmt(r.mean);
  $("simWeighted").textContent = fmt(r.weightedGpa);
  $("simThreshold").textContent = r.threshold === null ? t("simu.noThreshold") : fmt(r.threshold);
  $("simRemaining").textContent = String(r.remainingCount);

  const n = r.remainingCount;
  let text;
  let kind = "ok";
  switch (r.verdict) {
    case "no-courses":
      text = t("simu.v.noCourses");
      kind = "warn";
      break;
    case "no-threshold":
      text = t("simu.v.noThreshold");
      kind = "warn";
      break;
    case "safe":
      text = t("simu.v.safe");
      break;
    case "at-risk":
      text = t("simu.v.atRisk");
      kind = "danger";
      break;
    case "safe-regardless":
      text = t("simu.v.safeRegardless", { n });
      break;
    case "can-escape":
      text = t("simu.v.canEscape", { avg: fmt(r.required.average), n }) +
        (r.required.letter ? t("simu.v.canEscapeLetter", { letter: r.required.letter }) : "");
      kind = "warn";
      break;
    case "cannot-escape":
      text = t("simu.v.cannotEscape", { n, avg: fmt(r.required.average) });
      kind = "danger";
      break;
    default:
      text = "";
  }
  const v = $("simVerdict");
  v.textContent = text;
  v.className = `banner ${kind}`;
  v.dataset.verdict = r.verdict;

  coachInput = buildCoachInput({ courses: rows, result: r });
  if (coachPlan && coachPlanKey !== JSON.stringify(coachInput)) {
    coachPlan = null;
    coachStatus = { key: "coach.stale", kind: "" };
  }
  renderCoach();
}

function renderCoach() {
  const ok = canAskCoach(coachInput);
  $("coachSentJson").textContent = JSON.stringify(coachInput, null, 2);
  const ask = $("coachAsk");
  ask.textContent = t(coachPlan ? "coach.askAgain" : "coach.ask");
  ask.disabled = !ok || coachAsking;

  const hint = $("coachHint");
  const hintKey = ok ? null : coachInput && coachInput.threshold === null ? "coach.needThreshold" : "coach.needCourse";
  hint.hidden = hintKey === null;
  hint.textContent = hintKey ? t(hintKey) : "";

  const status = $("coachStatus");
  const shown = coachAsking ? { key: "coach.asking", kind: "" } : coachStatus;
  status.textContent = shown ? t(shown.key) : "";
  status.className = `status${shown && shown.kind ? ` ${shown.kind}` : ""}`;

  const box = $("coachPlan");
  box.hidden = !coachPlan;
  if (!coachPlan) return;
  $("coachSummary").textContent = coachPlan.summary;
  const prio = $("coachPriorities");
  prio.replaceChildren(
    ...coachPlan.priorities.map((p) => {
      const li = el("li");
      li.append(el("strong", p.course), document.createTextNode(` ${p.advice}`));
      return li;
    })
  );
  $("coachHabits").replaceChildren(...coachPlan.weeklyHabits.map((h) => el("li", h)));
  const note = $("coachNote");
  note.hidden = !coachPlan.note;
  note.textContent = coachPlan.note;
}

async function askCoach() {
  if (coachAsking || !canAskCoach(coachInput)) return;
  const input = coachInput;
  const key = JSON.stringify(input);
  coachAsking = true;
  coachPlan = null;
  coachStatus = null;
  renderCoach();
  try {
    const r = await generateStudyPlan(input, { lang: getLang() });
    if (JSON.stringify(coachInput) !== key) {
      // the courses changed while the AI was writing: that plan no longer fits
      coachStatus = { key: "coach.stale", kind: "" };
    } else if (!r.plan) {
      coachStatus = { key: "coach.unusable", kind: "error" };
    } else {
      coachPlan = r.plan;
      coachPlanKey = key;
    }
  } catch (err) {
    console.error(err);
    coachStatus = { key: "coach.failed", kind: "error" };
  } finally {
    coachAsking = false;
    renderCoach();
  }
}

function renderList() {
  const box = $("simCourseList");
  box.replaceChildren();
  if (courses.length === 0) {
    box.append(el("p", t("simu.noneSaved"), "muted"));
    return;
  }
  for (const c of courses) {
    const row = el("div", undefined, "sim-row");
    row.dataset.courseId = c.courseId;
    row.dataset.testid = "sim-course-row";
    row.setAttribute("data-testid", "sim-course-row");

    const head = el("div", undefined, "sim-head");
    head.append(el("strong", c.name), el("span", t("simu.credits", { n: c.credits }), "muted"), el("span", gradeText(c.grade)));
    row.append(head, el("div", t("simu.unverified"), "note sim-badge"));

    if (c.grade === null) {
      const label = el("label", t("simu.expectedGrade"), "field");
      const sel = el("select");
      sel.className = "sim-expected";
      sel.dataset.courseId = c.courseId;
      gradeOptions(sel, t("simu.notChosen"));
      if (expected.has(c.courseId)) sel.value = String(expected.get(c.courseId));
      sel.addEventListener("change", () => {
        if (sel.value === "") expected.delete(c.courseId);
        else expected.set(c.courseId, Number(sel.value));
        renderResult();
      });
      label.append(sel);
      row.append(label);
    }

    const actions = el("div", undefined, "sim-actions");
    const edit = el("button", t("simu.edit"));
    edit.type = "button";
    edit.className = "sim-edit";
    edit.setAttribute("aria-label", t("simu.editAria", { name: c.name }));
    edit.addEventListener("click", () => startEdit(c));
    const del = el("button", t("simu.delete"));
    del.type = "button";
    del.className = "sim-delete";
    del.setAttribute("aria-label", t("simu.deleteAria", { name: c.name }));
    del.addEventListener("click", () => removeCourse(c));
    actions.append(edit, del);
    row.append(actions);
    box.append(row);
  }
}

function resetForm() {
  editingId = null;
  $("simForm").reset();
  $("simSave").textContent = t("simu.add");
  $("simCancel").hidden = true;
  setFormError("");
}

function startEdit(c) {
  editingId = c.courseId;
  $("simName").value = c.name;
  $("simCredits").value = String(c.credits);
  $("simGrade").value = c.grade === null ? "" : String(c.grade);
  $("simSave").textContent = t("simu.saveEdit");
  $("simCancel").hidden = false;
  setFormError("");
  $("simName").focus();
}

async function reload() {
  try {
    const [list, situation] = await Promise.all([call.listMyCourses({}), call.getLearnerSituation({})]);
    courses = list.data;
    threshold = situation.data.gradeThreshold ? situation.data.gradeThreshold.value : null;
    // an expectation only makes sense for a course that exists and still has no grade
    for (const id of [...expected.keys()]) {
      const c = courses.find((x) => x.courseId === id);
      if (!c || c.grade !== null) expected.delete(id);
    }
    showUnavailable(false);
    renderList();
    renderResult();
  } catch (err) {
    console.error(err);
    showUnavailable(true);
  }
}

async function saveCourse(e) {
  e.preventDefault();
  const name = $("simName").value.trim();
  const creditsText = $("simCredits").value.trim();
  const credits = Number(creditsText);
  const gradeText = $("simGrade").value;
  if (!name) return setFormError(t("simu.errName"));
  if (name.length > 100) return setFormError(t("simu.errNameLong"));
  if (creditsText === "" || !Number.isFinite(credits) || credits <= 0 || credits > MAX_CREDITS) {
    return setFormError(t("simu.errCredits", { max: MAX_CREDITS }));
  }
  setFormError("");
  const payload = { name, credits, grade: gradeText === "" ? null : Number(gradeText) };
  if (editingId) payload.courseId = editingId;
  $("simSave").disabled = true;
  try {
    await call.saveMyCourse(payload);
    resetForm();
    await reload();
  } catch (err) {
    console.error(err);
    setFormError(translateBackend((err && err.message) || String(err)));
  } finally {
    $("simSave").disabled = false;
  }
}

async function removeCourse(c) {
  if (!window.confirm(t("simu.confirmDelete", { name: c.name }))) return;
  try {
    await call.deleteMyCourse({ courseId: c.courseId });
    if (editingId === c.courseId) resetForm();
    expected.delete(c.courseId);
    await reload();
  } catch (err) {
    console.error(err);
    setFormError(translateBackend((err && err.message) || String(err)));
  }
}

// Redraw the text that is built here when the language changes (data is not touched).
function relabel() {
  const picked = $("simGrade").value;
  gradeOptions($("simGrade"), t("simu.noGrade"));
  $("simGrade").value = picked;
  $("simSave").textContent = editingId ? t("simu.saveEdit") : t("simu.add");
  if (!$("simBody").hidden) {
    renderList();
    renderResult();
  } else if (!$("simUnavailable").hidden) showUnavailable(true);
}

// Show the card for students only (roles come from the Backend on every load).
export async function loadSimulator(callables, roles) {
  call = callables;
  $("simCard").hidden = true;
  if (!roles.includes("student")) return;
  $("simCard").hidden = false;
  if (!bound) {
    bound = true;
    gradeOptions($("simGrade"), t("simu.noGrade"));
    onLangChange(relabel);
    $("simForm").addEventListener("submit", saveCourse);
    $("simCancel").addEventListener("click", resetForm);
    $("coachAsk").addEventListener("click", askCoach);
  }
  resetForm();
  await reload();
}
