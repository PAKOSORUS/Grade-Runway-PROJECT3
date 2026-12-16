// parseNegative (web/shared/ai.js) turns the model's reply into true/false/null.
// ai.js has no static imports, so load it through a data: URL like roles.test.js does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "web", "shared", "ai.js"), "utf8");
const load = () => import("data:text/javascript;charset=utf-8," + encodeURIComponent(src));

test("parseNegative accepts plain and fenced JSON", async () => {
  const { parseNegative } = await load();
  assert.equal(parseNegative('{"negative": true}'), true);
  assert.equal(parseNegative('{"negative": false}'), false);
  assert.equal(parseNegative("```json\n{\"negative\": true}\n```"), true);
  assert.equal(parseNegative("```\n{\"negative\":false}\n```"), false);
  assert.equal(parseNegative("true"), true);
});

test("parseNegative returns null for anything else", async () => {
  const { parseNegative } = await load();
  for (const bad of ['{"negative": "true"}', '{"negative": null}', "เชิงลบ", "", "{}", "[true]", undefined, 5]) {
    assert.equal(parseNegative(bad), null, String(bad));
  }
});

test("buildSummaryInput sends only content and previous content/reason", async () => {
  const { buildSummaryInput } = await load();
  assert.deepEqual(buildSummaryInput("ใหม่", null), { content: "ใหม่" });
  const leaky = { content: "เดิม", reason: "สุภาพขึ้น", senderName: "สมชาย", senderId: "stu-1" };
  const input = buildSummaryInput("ใหม่", leaky);
  assert.deepEqual(input, { content: "ใหม่", previous: { content: "เดิม", reason: "สุภาพขึ้น" } });
  assert.equal(JSON.stringify(input).includes("สมชาย"), false);
  assert.equal(JSON.stringify(input).includes("stu-1"), false);
});

test("parseSummary accepts the expected shape, fenced or not, and clips long fields", async () => {
  const { parseSummary } = await load();
  const ok = '{"topic":"เรื่องการทบทวน","cautions":["ภาษาแรง"],"addressedPreviousReason":true}';
  assert.deepEqual(parseSummary(ok, true), { topic: "เรื่องการทบทวน", cautions: ["ภาษาแรง"], addressedPreviousReason: true });
  assert.equal(parseSummary("```json\n" + ok + "\n```", true).topic, "เรื่องการทบทวน");
  // without a previous message the "addressed" answer is meaningless and forced to null
  assert.equal(parseSummary(ok, false).addressedPreviousReason, null);
  const long = JSON.stringify({ topic: "ก".repeat(900), cautions: Array(9).fill("ข"), addressedPreviousReason: null });
  const s = parseSummary(long, false);
  assert.equal(s.topic.length, 300);
  assert.equal(s.cautions.length, 5);
});

test("parseSummary returns null for any other shape", async () => {
  const { parseSummary } = await load();
  for (const bad of [
    "", "สรุปว่า...", "[]", '{"topic":""}', '{"topic":"a"}', '{"topic":"a","cautions":"x","addressedPreviousReason":null}',
    '{"topic":"a","cautions":[1],"addressedPreviousReason":null}', '{"topic":"a","cautions":[],"addressedPreviousReason":"yes"}',
    '{"topic":"a","cautions":[]}', undefined,
  ]) {
    assert.equal(parseSummary(bad, true), null, String(bad));
  }
});

// ---- Runway Coach ---------------------------------------------------------

const RESULT = { verdict: "can-escape", mean: 2.5, threshold: 2, required: { average: 1.8, letter: "C" }, remainingCount: 2 };

test("buildCoachInput sends only name, credits, grades and the simulator numbers", async () => {
  const { buildCoachInput } = await load();
  const leaky = [
    { courseId: "c1", learnerId: "stu-1", name: "Calculus", credits: 3, grade: 2.5, expected: 4, email: "a@x.test", createdAt: 1 },
    { courseId: "c2", learnerId: "stu-1", name: "Databases", credits: 3, grade: null, expected: 3 },
    { courseId: "c3", name: "Statistics", credits: 2, grade: null, expected: null },
  ];
  const input = buildCoachInput({ courses: leaky, result: { ...RESULT, learnerId: "stu-1", extra: "x" } });
  assert.deepEqual(input, {
    threshold: 2,
    mean: 2.5,
    verdict: "can-escape",
    requiredAverage: 1.8,
    requiredLetter: "C",
    courses: [
      { name: "Calculus", credits: 3, grade: 2.5, expectedGrade: null }, // an actual grade wins over an expectation
      { name: "Databases", credits: 3, grade: null, expectedGrade: 3 },
      { name: "Statistics", credits: 2, grade: null, expectedGrade: null },
    ],
  });
  const sent = JSON.stringify(input);
  for (const secret of ["stu-1", "a@x.test", "c1", "createdAt"]) assert.equal(sent.includes(secret), false, secret);
});

test("buildCoachInput clips long names, skips malformed rows, and copes with a missing result", async () => {
  const { buildCoachInput } = await load();
  const input = buildCoachInput({
    courses: [{ name: "ก".repeat(300), credits: 3, grade: null }, { name: "  ", credits: 3 }, { name: "No credits" }, null],
    result: { verdict: "no-threshold" },
  });
  assert.equal(input.courses.length, 1);
  assert.equal(input.courses[0].name.length, 100);
  assert.deepEqual([input.threshold, input.mean, input.requiredAverage, input.requiredLetter], [null, null, null, null]);
  assert.deepEqual(buildCoachInput(), { threshold: null, mean: null, verdict: null, requiredAverage: null, requiredLetter: null, courses: [] });
});

test("canAskCoach needs a threshold and at least one course without a grade", async () => {
  const { buildCoachInput, canAskCoach } = await load();
  const ask = (courses, threshold) => canAskCoach(buildCoachInput({ courses, result: { threshold, verdict: "x" } }));
  assert.equal(ask([{ name: "A", credits: 3, grade: null }], 2), true);
  assert.equal(ask([{ name: "A", credits: 3, grade: null, expected: 3 }], 2), true); // a target still needs a plan
  assert.equal(ask([{ name: "A", credits: 3, grade: 3 }], 2), false);
  assert.equal(ask([{ name: "A", credits: 3, grade: null }], null), false);
  assert.equal(ask([], 2), false);
  assert.equal(canAskCoach(null), false);
});

const PLAN = {
  summary: "ต้องเฉลี่ยอย่างน้อย 1.8 ในวิชาที่เหลือ",
  priorities: [
    { course: "Databases", advice: "ทำโจทย์ SQL ทุกสัปดาห์" },
    { course: "Statistics", advice: "ทบทวนสูตรก่อนเรียนคาบถัดไป" },
  ],
  weeklyHabits: ["ทบทวนบทเรียน 30 นาทีหลังเรียน", "ถามอาจารย์เมื่อไม่เข้าใจ"],
  note: "",
};

test("parseCoachPlan accepts the expected shape, fenced or not, and clips long fields", async () => {
  const { parseCoachPlan } = await load();
  const names = ["Databases", "Statistics"];
  assert.deepEqual(parseCoachPlan(JSON.stringify(PLAN), names), PLAN);
  assert.equal(parseCoachPlan("```json\n" + JSON.stringify(PLAN) + "\n```", names).priorities.length, 2);
  assert.equal(parseCoachPlan(JSON.stringify({ ...PLAN, note: null }), names).note, "");
  const { note: _omitted, ...withoutNote } = PLAN;
  assert.equal(parseCoachPlan(JSON.stringify(withoutNote), names).note, "");
  const long = {
    summary: "ก".repeat(900),
    priorities: Array.from({ length: 9 }, (_, i) => ({ course: `Course ${i}`, advice: "ข".repeat(900) })),
    weeklyHabits: Array(9).fill("ค".repeat(900)),
    note: "ง".repeat(900),
  };
  const p = parseCoachPlan(JSON.stringify(long));
  assert.deepEqual([p.summary.length, p.priorities.length, p.priorities[0].advice.length], [700, 5, 300]);
  assert.deepEqual([p.weeklyHabits.length, p.weeklyHabits[0].length, p.note.length], [5, 200, 300]);
});

test("parseCoachPlan keeps well-formed why/steps/hoursPerWeek/watchOut and ignores badly typed ones", async () => {
  const { parseCoachPlan } = await load();
  const names = ["Databases", "Statistics"];
  const rich = {
    ...PLAN,
    priorities: [
      { course: "Databases", advice: "ทำโจทย์ SQL", why: "หน่วยกิตสูง", steps: ["ก", "", 5, "ข"], hoursPerWeek: 4.3 },
      { course: "Statistics", advice: "ทวนสูตร", why: 7, steps: "x", hoursPerWeek: "many" },
    ],
    watchOut: ["อย่าเลื่อนอ่าน", "", 3],
  };
  const p = parseCoachPlan(JSON.stringify(rich), names);
  assert.deepEqual(p.priorities[0], { course: "Databases", advice: "ทำโจทย์ SQL", why: "หน่วยกิตสูง", steps: ["ก", "ข"], hoursPerWeek: 4.5 });
  assert.deepEqual(p.priorities[1], { course: "Statistics", advice: "ทวนสูตร" });
  assert.deepEqual(p.watchOut, ["อย่าเลื่อนอ่าน"]);
  assert.equal("watchOut" in parseCoachPlan(JSON.stringify(PLAN), names), false);
  const long = { ...PLAN, summary: "ก".repeat(900), priorities: [{ course: "Databases", advice: "a", why: "ข".repeat(900), steps: Array(9).fill("ค".repeat(900)), hoursPerWeek: 99 }] };
  const q = parseCoachPlan(JSON.stringify(long), names);
  assert.deepEqual([q.summary.length, q.priorities[0].why.length, q.priorities[0].steps.length, q.priorities[0].steps[0].length], [700, 500, 5, 220]);
  assert.equal("hoursPerWeek" in q.priorities[0], false);
});

test("coachAngleLine picks a different emphasis per index, in either language, and tolerates a bad index", async () => {
  const { coachAngleLine, COACH_ANGLE_COUNT } = await load();
  const th = new Set(), en = new Set();
  for (let i = 0; i < COACH_ANGLE_COUNT; i++) { th.add(coachAngleLine(i, "th")); en.add(coachAngleLine(i, "en")); }
  assert.equal(th.size, COACH_ANGLE_COUNT);
  assert.equal(en.size, COACH_ANGLE_COUNT);
  assert.match(coachAngleLine(0, "en"), /^For this reply/);
  assert.equal(coachAngleLine(-1, "th"), coachAngleLine(0, "th"));
  assert.equal(coachAngleLine(undefined, "th"), coachAngleLine(0, "th"));
});

test("parseCoachPlan drops courses the student does not have, and is null when none is left", async () => {
  const { parseCoachPlan } = await load();
  const plan = { ...PLAN, priorities: [{ course: "Quantum Physics", advice: "x" }, ...PLAN.priorities] };
  const p = parseCoachPlan(JSON.stringify(plan), ["Databases", "Statistics"]);
  assert.deepEqual(p.priorities.map((x) => x.course), ["Databases", "Statistics"]);
  assert.equal(parseCoachPlan(JSON.stringify(plan), ["Calculus"]), null);
  // without a list of allowed names nothing is filtered
  assert.equal(parseCoachPlan(JSON.stringify(plan)).priorities.length, 3);
});

test("parseCoachPlan returns null for any other shape", async () => {
  const { parseCoachPlan } = await load();
  const bad = [
    "", "แผนคือ...", "[]", "{}", undefined,
    JSON.stringify({ ...PLAN, summary: "" }),
    JSON.stringify({ ...PLAN, priorities: "x" }),
    JSON.stringify({ ...PLAN, priorities: [{ course: "Databases" }] }),
    JSON.stringify({ ...PLAN, priorities: [] }),
    JSON.stringify({ ...PLAN, weeklyHabits: "x" }),
    JSON.stringify({ ...PLAN, weeklyHabits: [1] }),
    JSON.stringify({ ...PLAN, note: 5 }),
  ];
  for (const b of bad) assert.equal(parseCoachPlan(b, ["Databases", "Statistics"]), null, String(b));
});

test("ai.js is pure: no network call, no config import", () => {
  assert.equal(/fetch\(|openrouter\.ai|openrouter-config|import\s/i.test(src), false);
});
