// CSV -> import payload (web/admin/csv-import.js). Pure functions, no emulator
// needed. Browser ES module with no imports, loaded through a data: URL like
// simulator.test.js does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "web", "admin", "csv-import.js"), "utf8");
const load = () => import("data:text/javascript;charset=utf-8," + encodeURIComponent(src));
const HEAD = "email,course,period,grade,attendance_rate,assignments_required,assignments_submitted";

test("parses quotes, escaped quotes, CRLF, a BOM and skips blank rows", async () => {
  const { parseCsv } = await load();
  const rows = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""", z \r\n\r\n,,\n1,2,3');
  assert.deepEqual(rows, [
    { line: 1, cells: ["a", "b", "c"] },
    { line: 2, cells: ["x, y", 'say "hi"', "z"] },
    { line: 5, cells: ["1", "2", "3"] },
  ]);
});

test("the sample file converts cleanly and matches functions/scripts/sample-learning-data.csv", async () => {
  const { csvToPayload, SAMPLE_CSV } = await load();
  const onDisk = fs.readFileSync(path.join(__dirname, "..", "scripts", "sample-learning-data.csv"), "utf8");
  assert.equal(onDisk.replace(/\r\n/g, "\n"), SAMPLE_CSV);
  const r = csvToPayload(SAMPLE_CSV);
  assert.equal(r.ok, true);
  assert.equal(r.rowCount, 4);
  assert.deepEqual(r.counts, { grades: 4, attendance: 2, assignments: 2 });
  assert.equal(r.warningCount, 0);
  assert.equal(r.payload.source, "csv-upload");
});

test("one row becomes one record per filled kind; letters, % and the learner column are mapped", async () => {
  const { csvToPayload } = await load();
  const r = csvToPayload([HEAD, "a@x.test,M1,2568-1,B+,90%,10,8", "b@x.test,M1,2568-1,3.25,,,"].join("\n"), { source: "s" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.payload, {
    source: "s",
    grades: [
      { email: "a@x.test", course: "M1", period: "2568-1", grade: 3.5 },
      { email: "b@x.test", course: "M1", period: "2568-1", grade: 3.25 },
    ],
    attendance: [{ email: "a@x.test", course: "M1", period: "2568-1", rate: 90 }],
    assignments: [{ email: "a@x.test", course: "M1", period: "2568-1", required: 10, submitted: 8 }],
  });
});

test("header names are case-insensitive, accept aliases, any order, and extra columns are not sent", async () => {
  const { csvToPayload } = await load();
  const r = csvToPayload("Name,Term,Course Code,Student Email,Grade\nSomchai,2568-1,M1,A@X.test,f");
  assert.equal(r.ok, true);
  assert.deepEqual(r.payload.grades, [{ email: "A@X.test", course: "M1", period: "2568-1", grade: 0 }]);
  assert.equal(JSON.stringify(r.payload).includes("Somchai"), false);
});

test("learnerId wins over email when both columns are filled", async () => {
  const { csvToPayload } = await load();
  const r = csvToPayload("learnerId,email,course,period,grade\nstu-1,a@x.test,M1,2568-1,3\n,b@x.test,M1,2568-1,2");
  assert.deepEqual(r.payload.grades.map((g) => g.learnerId ?? g.email), ["stu-1", "b@x.test"]);
  assert.equal("email" in r.payload.grades[0], false);
});

test("structural problems stop the conversion with a message key", async () => {
  const { csvToPayload } = await load();
  const key = (text) => csvToPayload(text).error?.key;
  assert.equal(key(""), "csv.empty");
  assert.equal(key("course,period,grade\nM1,1,3"), "csv.needLearner");
  assert.equal(key("email,grade\na@x.test,3"), "csv.needCoursePeriod");
  assert.equal(key("email,course,period,name\na@x.test,M1,1,x"), "csv.needData");
  assert.equal(key(HEAD), "csv.noRows");
});

test("bad cells are passed through for the Backend to reject, and reported with the CSV line", async () => {
  const { csvToPayload } = await load();
  const r = csvToPayload([HEAD, "a@x.test,M1,2568-1,excellent,ninety,10,", ",M1,2568-1,3,,,", "a@x.test,M1,2568-2,,,,"].join("\n"));
  assert.equal(r.ok, true);
  assert.equal(r.payload.grades[0].grade, "excellent");
  assert.equal(r.payload.attendance[0].rate, "ninety");
  assert.deepEqual(r.payload.assignments[0], { email: "a@x.test", course: "M1", period: "2568-1", required: 10, submitted: "" });
  assert.deepEqual(r.warnings.map((w) => [w.line, w.key]), [
    [2, "csv.wBadGrade"], [2, "csv.wBadRate"], [2, "csv.wBadAssignments"], [3, "csv.wNoLearner"], [4, "csv.wNoData"],
  ]);
  assert.equal(r.warningCount, 5);
});

test("warnings are capped but still counted", async () => {
  const { csvToPayload, MAX_WARNINGS } = await load();
  const rows = Array.from({ length: MAX_WARNINGS + 5 }, (_, i) => `a@x.test,M1,2568-${i},bad,,,`);
  const r = csvToPayload([HEAD, ...rows].join("\n"));
  assert.equal(r.warnings.length, MAX_WARNINGS);
  assert.equal(r.warningCount, MAX_WARNINGS + 5);
});
