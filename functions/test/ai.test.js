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

// ---- review quiz (FR-50..53) ----

// Thai text as it comes out of a PDF: hard line breaks in the middle of a word, double spaces, a
// zero-width space and a combining-order variant. Thai has no spaces between words.
const THAI_PDF =
  "การเรียนรู้ของเครื่องคือสาขาหนึ่งของปัญญาประดิษฐ์ที่ให้คอมพิวเตอร์เรียนรู้จาก\nข้อมูลโดยไม่ต้องเขียนกฎทุกข้อด้วยมือ  แบบจำลองจะปรับพารามิเตอร์ให้ค่าความผิดพลาด\nลดลง การเรียนรู้แบบมีผู้สอนใช้ข้อมูลที่มีป้ายกำกับ​ส่วนการเรียนรู้แบบไม่มีผู้สอน\nใช้ข้อมูลที่ไม่มีป้ายกำกับเพื่อหาโครงสร้างที่ซ่อนอยู่ในข้อมูล การแบ่งข้อมูลเป็นชุดฝึกและชุดทดสอบ\nช่วยตรวจว่าแบบจำลองไม่จำข้อมูลฝึกมากเกินไป";

const item = (n, evidence) => ({ q: `คำถามที่ ${n}`, options: ["ก", "ข", "ค", "ง"].map((o) => `${o}${n}`), answer: n % 4, explanation: `เพราะ ${n}`, evidence });
const quizOf = (evidence = "ใช้ข้อมูลที่มีป้ายกำกับ") => ({
  status: "ok",
  questions: [1, 2, 3, 4, 5].map((n) => item(n, evidence)),
  challenge: { scenario: "สถานการณ์", ...item(6, evidence) },
});

test("parseQuiz accepts a well-formed quiz, plain or fenced, and drops evidence from the result", async () => {
  const { parseQuiz } = await load();
  for (const text of [JSON.stringify(quizOf()), "```json\n" + JSON.stringify(quizOf()) + "\n```"]) {
    const q = parseQuiz(text);
    assert.equal(q.questions.length, 5);
    assert.equal(q.challenge.scenario, "สถานการณ์");
    assert.equal(JSON.stringify(q).includes("evidence"), false);
  }
  assert.deepEqual(parseQuiz('{"status":"insufficient"}'), { insufficient: true });
});

test("parseQuiz rejects anything not in the expected shape", async () => {
  const { parseQuiz } = await load();
  const good = quizOf();
  const mut = (f) => { const q = JSON.parse(JSON.stringify(good)); f(q); return JSON.stringify(q); };
  const bad = [
    "not json", "[]", "null", '{"status":"maybe"}',
    mut((q) => q.questions.pop()),
    mut((q) => q.questions.push(q.questions[0])),
    mut((q) => { delete q.challenge; }),
    mut((q) => { delete q.challenge.scenario; }),
    mut((q) => { q.questions[0].options.pop(); }),
    mut((q) => { q.questions[0].options[1] = q.questions[0].options[0]; }),
    mut((q) => { q.questions[0].options[1] = " "; }),
    mut((q) => { q.questions[0].answer = 4; }),
    mut((q) => { q.questions[0].answer = "1"; }),
    mut((q) => { q.questions[0].answer = 1.5; }),
    mut((q) => { q.questions[0].explanation = ""; }),
    mut((q) => { q.questions[0].evidence = ""; }),
    mut((q) => { q.questions[0].q = "ก".repeat(401); }),
  ];
  for (const text of bad) assert.equal(parseQuiz(text), null, text.slice(0, 80));
});

test("parseQuiz checks evidence against the pasted text, ignoring the whitespace that PDF copying adds", async () => {
  const { parseQuiz } = await load();
  // exact, across a hard line break, across a zero-width space, with extra spaces, English case kept
  for (const ev of ["ใช้ข้อมูลที่มีป้ายกำกับ", "เรียนรู้จากข้อมูลโดยไม่ต้องเขียนกฎ", "ป้ายกำกับส่วนการเรียนรู้แบบไม่มีผู้สอน", "ให้ ค่า ความ ผิดพลาด ลดลง", "ชุดฝึก\nและชุดทดสอบ"]) {
    assert.notEqual(parseQuiz(JSON.stringify(quizOf(ev)), THAI_PDF), null, ev);
  }
  // a paraphrase or a passage that is not in the text makes the whole reply unusable
  for (const ev of ["ใช้ข้อมูลที่ติดป้าย", "การเรียนรู้เชิงลึกใช้โครงข่ายประสาทเทียม"]) {
    assert.equal(parseQuiz(JSON.stringify(quizOf(ev)), THAI_PDF), null, ev);
  }
  const mixed = quizOf();
  mixed.questions[3].evidence = "ข้อความที่ไม่มีในเนื้อหา";
  assert.equal(parseQuiz(JSON.stringify(mixed), THAI_PDF), null);
});

test("buildQuizInput sends the course name and the text only", async () => {
  const { buildQuizInput } = await load();
  assert.deepEqual(buildQuizInput(" Calculus I ", "abc"), { course: "Calculus I", content: "abc" });
  assert.deepEqual(buildQuizInput(undefined, 5), { course: "", content: "" });
});

test("shuffleQuiz keeps every option and points the answer at the same text", async () => {
  const { parseQuiz, shuffleQuiz } = await load();
  const q = parseQuiz(JSON.stringify(quizOf()));
  for (const random of [() => 0, () => 0.5, () => 0.99, Math.random]) {
    const s = shuffleQuiz(q, random);
    for (const [a, b] of [...s.questions.map((x, i) => [x, q.questions[i]]), [s.challenge, q.challenge]]) {
      assert.deepEqual([...a.options].sort(), [...b.options].sort());
      assert.equal(a.options[a.answer], b.options[b.answer]);
    }
  }
  assert.notDeepEqual(shuffleQuiz(q, () => 0).questions[0].options, q.questions[0].options);
});

test("quiz prompts tell the model that evidence is one verbatim passage from one line, about 15 words (th and en)", async () => {
  const { QUIZ_PROMPT, QUIZ_PROMPT_EN } = await load();
  assert.match(QUIZ_PROMPT, /ท่อนเดียว/);
  assert.match(QUIZ_PROMPT, /บรรทัดเดียว/);
  assert.match(QUIZ_PROMPT, /ห้ามต่อ/);
  assert.match(QUIZ_PROMPT, /15 คำ/);
  assert.match(QUIZ_PROMPT_EN, /single passage/);
  assert.match(QUIZ_PROMPT_EN, /one single line/);
  assert.match(QUIZ_PROMPT_EN, /never join or stitch/);
  assert.match(QUIZ_PROMPT_EN, /15 words/);
});
