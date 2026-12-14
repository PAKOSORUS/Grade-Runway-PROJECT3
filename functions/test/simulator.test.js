// Runway Simulator calculation (web/dashboard/simulator.js). Pure functions, no
// emulator needed. The module is a browser ES module with no imports, so load
// it through a data: URL like roles.test.js does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "web", "dashboard", "simulator.js"), "utf8");
const load = () => import("data:text/javascript;charset=utf-8," + encodeURIComponent(src));
const c = (credits, grade, expected) => ({ name: "x", credits, grade, expected });

test("the scale is the approved 0-4.0 scale, highest first", async () => {
  const { GRADE_SCALE, MAX_POINTS } = await load();
  assert.deepEqual(GRADE_SCALE.map((g) => [g.label, g.points]), [
    ["A", 4], ["B+", 3.5], ["B", 3], ["C+", 2.5], ["C", 2], ["D+", 1.5], ["D", 1], ["F", 0],
  ]);
  assert.equal(MAX_POINTS, 4);
});

test("no courses: nothing to calculate", async () => {
  const { simulate } = await load();
  const r = simulate({ courses: [], threshold: 2 });
  assert.equal(r.verdict, "no-courses");
  assert.equal(r.mean, null);
  assert.equal(r.weightedGpa, null);
  assert.equal(simulate({ threshold: 2 }).verdict, "no-courses");
});

test("no threshold set: shows the numbers and says there is nothing to compare with", async () => {
  const { simulate } = await load();
  for (const t of [null, undefined, NaN]) {
    const r = simulate({ courses: [c(3, 3), c(3, null)], threshold: t });
    assert.equal(r.verdict, "no-threshold");
    assert.equal(r.threshold, null);
    assert.equal(r.mean, 3);
    assert.equal(r.required, null);
  }
});

test("main number is the plain mean (like risk.js); weighted GPA is separate", async () => {
  const { simulate } = await load();
  const r = simulate({ courses: [c(1, 4), c(3, 2)], threshold: 2 });
  assert.equal(r.mean, 3); // (4 + 2) / 2
  assert.equal(r.weightedGpa, 2.5); // (4*1 + 2*3) / 4
});

test("no courses remaining: safe when the mean is at or above the threshold, at-risk below", async () => {
  const { simulate } = await load();
  assert.equal(simulate({ courses: [c(3, 3), c(3, 2)], threshold: 2.5 }).verdict, "safe"); // equal is out of risk
  assert.equal(simulate({ courses: [c(3, 3), c(3, 2)], threshold: 2.6 }).verdict, "at-risk");
  const done = simulate({ courses: [c(3, 3), c(3, 2)], threshold: 2.6 });
  assert.equal(done.remainingCount, 0);
  assert.equal(done.required, null);
});

test("remaining courses: needed average to reach the threshold, with the lowest letter that does it", async () => {
  const { simulate } = await load();
  // known: 2.0 (1 course); 3 courses in total; threshold 2.5 -> remaining must sum to 5.5, mean 2.75 -> B
  const r = simulate({ courses: [c(3, 2), c(3, null), c(3, null)], threshold: 2.5 });
  assert.equal(r.verdict, "can-escape");
  assert.equal(r.remainingCount, 2);
  assert.deepEqual(r.required, { average: 2.75, letter: "B" });
  // exactly on a grade: needs 3.5 -> B+
  const s = simulate({ courses: [c(3, 3.5), c(3, null)], threshold: 3.5 });
  assert.deepEqual(s.required, { average: 3.5, letter: "B+" });
});

test("cannot escape any more: even all A is not enough, and it says so", async () => {
  const { simulate } = await load();
  // known 0 (one F), 2 courses, threshold 3 -> remaining must be 6 -> over 4.0
  const r = simulate({ courses: [c(3, 0), c(3, null)], threshold: 3 });
  assert.equal(r.verdict, "cannot-escape");
  assert.equal(r.required.average, 6);
  assert.equal(r.required.letter, null);
  // exactly reachable with all A is still possible
  assert.equal(simulate({ courses: [c(3, 2), c(3, null)], threshold: 3 }).verdict, "can-escape"); // needs 4.0
  assert.equal(simulate({ courses: [c(3, 2), c(3, null)], threshold: 3 }).required.letter, "A");
  assert.equal(simulate({ courses: [c(3, 2), c(3, null)], threshold: 3.01 }).verdict, "cannot-escape");
});

test("not at risk from the start: even F in every remaining course stays out of risk", async () => {
  const { simulate } = await load();
  const r = simulate({ courses: [c(3, 4), c(3, 4), c(3, null)], threshold: 2 }); // (8 + 0)/3 = 2.67 >= 2
  assert.equal(r.verdict, "safe-regardless");
  assert.equal(r.required, null);
  assert.equal(simulate({ courses: [c(3, null), c(3, null)], threshold: 0 }).verdict, "safe-regardless");
});

test("expected grades picked in the simulator count as known; an actual grade wins over an expectation", async () => {
  const { simulate } = await load();
  const open = simulate({ courses: [c(3, 3), c(3, null, 4)], threshold: 3.2 });
  assert.equal(open.remainingCount, 0);
  assert.equal(open.mean, 3.5);
  assert.equal(open.verdict, "safe");
  assert.equal(simulate({ courses: [c(3, 3), c(3, null, 2)], threshold: 3.2 }).verdict, "at-risk");
  assert.equal(simulate({ courses: [c(3, 3, 0)], threshold: 2 }).mean, 3); // actual grade wins
});

test("expected grade 0 (F) is a real choice, not 'no grade'", async () => {
  const { simulate } = await load();
  const r = simulate({ courses: [c(3, 4), c(3, null, 0)], threshold: 2 });
  assert.equal(r.remainingCount, 0);
  assert.equal(r.mean, 2);
  assert.equal(r.verdict, "safe");
});

test("rows without numeric credits are ignored; the threshold comes from the caller only", async () => {
  const { simulate } = await load();
  const r = simulate({ courses: [{ name: "bad", grade: 4 }, c(3, 3)], threshold: 2 });
  assert.equal(r.courseCount, 1);
  assert.equal(r.threshold, 2);
  assert.equal(/threshold\s*=\s*[0-9]/.test(src), false, "no threshold number may be fixed in simulator.js");
});

test("letterOf and lowestGradeAtLeast follow the scale", async () => {
  const { letterOf, lowestGradeAtLeast } = await load();
  assert.equal(letterOf(3.5), "B+");
  assert.equal(letterOf(2.7), null);
  assert.equal(lowestGradeAtLeast(2.01).label, "C+");
  assert.equal(lowestGradeAtLeast(0).label, "F");
  assert.equal(lowestGradeAtLeast(4.1), null);
});
