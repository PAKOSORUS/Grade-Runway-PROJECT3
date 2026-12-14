// Runway Simulator card (students only). Courses are typed in by the student
// (self-reported, unverified) and kept through the callables listMyCourses,
// saveMyCourse and deleteMyCourse (functions/lib/courses.js). The grade
// threshold is whatever the Backend sends in getLearnerSituation.gradeThreshold
// (set by Admin); nothing is fixed here and the student cannot type one. The
// numbers come from simulator.js. Values from the Backend are only set with
// textContent. Nothing is kept in localStorage/sessionStorage and the page never
// touches Firestore. The grades picked for courses that have none ("expected")
// stay in this page's memory only.
import { GRADE_SCALE, simulate, letterOf } from "./simulator.js";
import { t, onLangChange } from "../shared/i18n.js";
import { translateBackend } from "../shared/backend-text.js";

const $ = (id) => document.getElementById(id);
const MAX_CREDITS = 12;

let call = null;
let bound = false;
let courses = [];
let threshold = null;
let editingId = null;
const expected = new Map(); // courseId -> points chosen in the simulator (never saved)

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
  }
  resetForm();
  await reload();
}
