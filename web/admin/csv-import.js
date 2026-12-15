// CSV -> the neutral import format of importLearningData (functions/lib/sync.js).
// Pure: no DOM and no imports, so functions/test/csv-import.test.js can load it
// in Node (same approach as web/dashboard/simulator.js).
//
// One row per learner + course + period, the shape a gradebook exported from an
// LMS usually has. Learners are named by email (the Backend matches it against
// student accounts) or by learnerId (Firebase uid). Columns, in any order,
// header names case-insensitive (aliases in COLUMNS):
//
//   email | learnerId, course, period, grade, attendance_rate,
//   assignments_required, assignments_submitted
//
// A blank cell means "no data of that kind for this row": a row with only a
// grade becomes one grade record. Grades may be numbers (0-4.0) or letters on
// the approved scale (A, B+, ..., F). Attendance may end in "%". Other columns
// (names and so on) are ignored and never sent.
//
// Structural problems (no header, no learner/course/period column, no data
// column) stop the conversion. Bad cells do NOT: the raw text is passed on so
// the Backend rejects the round as malformed, records it and notifies Admins
// (FR-19), and the line is reported in `warnings` so Admin sees it first.
// Messages are i18n keys plus params; the page translates them.

// Same scale as web/dashboard/simulator.js GRADE_SCALE (kept separate so both
// modules stay import-free).
const LETTER_POINTS = { "A": 4, "B+": 3.5, "B": 3, "C+": 2.5, "C": 2, "D+": 1.5, "D": 1, "F": 0 };

const COLUMNS = {
  email: ["email", "emailaddress", "studentemail", "อีเมล"],
  learnerId: ["learnerid", "uid"],
  course: ["course", "coursecode", "courseid", "รหัสวิชา", "วิชา"],
  period: ["period", "term", "semester", "ภาคเรียน"],
  grade: ["grade", "เกรด"],
  rate: ["attendancerate", "attendance", "การเข้าเรียน"],
  required: ["assignmentsrequired", "required", "งานทั้งหมด"],
  submitted: ["assignmentssubmitted", "submitted", "งานที่ส่ง"],
};

export const MAX_WARNINGS = 20;

export const SAMPLE_CSV = [
  "email,course,period,grade,attendance_rate,assignments_required,assignments_submitted",
  "student1@example.test,MATH101,2568-1,B+,,,",
  "student1@example.test,MATH101,2568-2,C+,,,",
  "student1@example.test,MATH101,2568-3,C,62,10,9",
  "student2@example.test,MATH101,2568-3,3.4,95%,10,10",
  "",
].join("\n");

// RFC 4180-ish: quoted fields, "" inside quotes, CRLF/LF, a UTF-8 BOM (Excel).
// Returns rows of trimmed cells with their 1-based line number; blank rows dropped.
export function parseCsv(text) {
  const src = String(text ?? "").replace(/^﻿/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const endCell = () => { row.push(cell.trim()); cell = ""; };
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== "")) rows.push({ line: rowLine, cells: row });
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else { if (ch === "\n") line++; cell += ch; }
    } else if (ch === '"' && cell.trim() === "") { cell = ""; quoted = true; }
    else if (ch === ",") endCell();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      endRow();
      line++;
      rowLine = line;
    } else cell += ch;
  }
  endRow();
  return rows;
}

const norm = (h) => h.toLowerCase().replace(/[\s_\-()%.]/g, "");
const NUMBER = /^-?\d+(\.\d+)?$/;

function columnIndex(header) {
  const names = header.map(norm);
  const idx = {};
  for (const [field, aliases] of Object.entries(COLUMNS)) {
    const i = names.findIndex((n) => aliases.includes(n));
    if (i >= 0) idx[field] = i;
  }
  return idx;
}

// Each parser returns { value } or { value: raw, bad: true }.
function parseGrade(raw) {
  const letter = raw.toUpperCase().replace(/\s/g, "");
  if (letter in LETTER_POINTS) return { value: LETTER_POINTS[letter] };
  if (NUMBER.test(raw)) return { value: Number(raw) };
  return { value: raw, bad: true };
}
function parseRate(raw) {
  const s = raw.replace(/\s*%$/, "");
  return NUMBER.test(s) ? { value: Number(s) } : { value: raw, bad: true };
}
const parseNumber = (raw) => (NUMBER.test(raw) ? { value: Number(raw) } : { value: raw, bad: true });

// -> { ok: true, payload, rowCount, counts, warnings, warningCount }
//  | { ok: false, error: { key, params } }
export function csvToPayload(text, { source = "csv-upload" } = {}) {
  const rows = parseCsv(text);
  if (rows.length === 0) return { ok: false, error: { key: "csv.empty", params: {} } };
  const [head, ...body] = rows;
  const col = columnIndex(head.cells);
  if (col.email === undefined && col.learnerId === undefined) return { ok: false, error: { key: "csv.needLearner", params: {} } };
  if (col.course === undefined || col.period === undefined) return { ok: false, error: { key: "csv.needCoursePeriod", params: {} } };
  if (col.grade === undefined && col.rate === undefined && col.required === undefined && col.submitted === undefined) {
    return { ok: false, error: { key: "csv.needData", params: {} } };
  }
  if (body.length === 0) return { ok: false, error: { key: "csv.noRows", params: {} } };

  const payload = { source, grades: [], attendance: [], assignments: [] };
  const warnings = [];
  let warningCount = 0;
  const warn = (line, key, params = {}) => {
    warningCount++;
    if (warnings.length < MAX_WARNINGS) warnings.push({ line, key, params });
  };
  const at = (cells, field) => (col[field] === undefined ? "" : cells[col[field]] ?? "");

  for (const { line, cells } of body) {
    const base = {};
    const id = at(cells, "learnerId");
    const email = at(cells, "email");
    if (id) base.learnerId = id;
    else if (email) base.email = email;
    else warn(line, "csv.wNoLearner");
    base.course = at(cells, "course");
    base.period = at(cells, "period");
    if (!base.course || !base.period) warn(line, "csv.wNoCoursePeriod");

    let any = false;
    const grade = at(cells, "grade");
    if (grade) {
      const g = parseGrade(grade);
      if (g.bad) warn(line, "csv.wBadGrade", { value: grade });
      payload.grades.push({ ...base, grade: g.value });
      any = true;
    }
    const rate = at(cells, "rate");
    if (rate) {
      const r = parseRate(rate);
      if (r.bad) warn(line, "csv.wBadRate", { value: rate });
      payload.attendance.push({ ...base, rate: r.value });
      any = true;
    }
    const required = at(cells, "required");
    const submitted = at(cells, "submitted");
    if (required || submitted) {
      const q = parseNumber(required);
      const s = parseNumber(submitted);
      if (q.bad || s.bad) warn(line, "csv.wBadAssignments", { required, submitted });
      payload.assignments.push({ ...base, required: q.value, submitted: s.value });
      any = true;
    }
    if (!any) warn(line, "csv.wNoData");
  }

  return {
    ok: true,
    payload,
    rowCount: body.length,
    counts: { grades: payload.grades.length, attendance: payload.attendance.length, assignments: payload.assignments.length },
    warnings,
    warningCount,
  };
}
