// AI Gateway (NFR-08, NFR-09): the only path from the app to the external AI service.
// The key is a Secret Manager secret (OPENROUTER_API_KEY) read with .value() by index.js and
// handed in through `deps`; it never reaches a browser, a reply, an audit record or a log.
// Handlers take (db, auth, data, deps) with deps = { fetch, apiKey: () => string, model }
// so tests inject a fake; nothing here reads the environment.
//   askRunwayCoach   student        FR-34  data built here from the caller's own rows, 10 usable plans/day
//   analyzeNegative  lecturer/admin FR-17  message text only
//   summarizeMessage lecturer/admin FR-17  message text (+ rejected original and reason) only
const { HttpsError } = require("firebase-functions/v2/https");
const { requireRole } = require("./access");
const { invalid } = require("./errors");
const { load } = require("./shared");
const { listMyCourses, GRADE_POINTS } = require("./courses");
const { readGradeThreshold } = require("./situation");

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash-lite"; // not a secret
const COACH_DAILY_CAP = 10;
const COACH_TEMPERATURE = 0.9;
const MAX_CONTENT = 2000;
const TIMEOUTS = { negative: 15000, summary: 25000, coach: 40000 };

async function callModel(messages, deps, timeoutMs, temperature = 0) {
  const key = deps.apiKey();
  if (!key) throw new HttpsError("unavailable", "บริการ AI ยังไม่ได้ตั้งค่า");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await deps.fetch(ENDPOINT, {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: deps.model ?? MODEL, temperature, messages }),
    });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const json = await res.json();
    return json?.choices?.[0]?.message?.content;
  } catch {
    // The cause (never the key) stays out of the reply.
    throw new HttpsError("unavailable", "เรียก AI ไม่สำเร็จ ลองใหม่อีกครั้ง");
  } finally {
    clearTimeout(timer);
  }
}

const langOf = (data) => (data && data.lang === "en" ? "en" : "th");
const REVIEWERS = ["lecturer", "admin"];

function cleanText(v, emptyMsg) {
  if (typeof v !== "string" || !v.trim()) throw invalid(emptyMsg);
  if (v.length > MAX_CONTENT) throw invalid(`ข้อความยาวเกิน ${MAX_CONTENT} ตัวอักษร`);
  return v;
}

// Callable: { content, lang } -> { negative: true | false | null }
async function analyzeNegative(db, auth, data, deps) {
  await requireRole(db, auth, REVIEWERS);
  const content = cleanText(data?.content, "ไม่มีเนื้อหาข้อความให้วิเคราะห์");
  const ai = await load("ai");
  const text = await callModel(
    [
      { role: "system", content: ai.promptFor(ai.NEGATIVE_PROMPT, ai.NEGATIVE_PROMPT_EN, langOf(data)) },
      { role: "user", content },
    ],
    deps,
    TIMEOUTS.negative
  );
  return { negative: ai.parseNegative(text) };
}

// Callable: { content, previous?: { content, reason }, lang }
//   -> { summary | null, input, output, model }. input is exactly what was sent; the page
// passes input/output/model on to saveAiSummary (lib/chat.js) unchanged.
async function summarizeMessage(db, auth, data, deps) {
  await requireRole(db, auth, REVIEWERS);
  const content = cleanText(data?.content, "ไม่มีเนื้อหาข้อความให้สรุป");
  const ai = await load("ai");
  const input = ai.buildSummaryInput(content, data?.previous);
  if ("previous" in input) {
    if (input.previous.content.length > MAX_CONTENT || input.previous.reason.length > MAX_CONTENT) {
      throw invalid(`ข้อความยาวเกิน ${MAX_CONTENT} ตัวอักษร`);
    }
  }
  const text = await callModel(
    [
      { role: "system", content: ai.promptFor(ai.SUMMARY_PROMPT, ai.SUMMARY_PROMPT_EN, langOf(data)) },
      { role: "user", content: JSON.stringify(input) },
    ],
    deps,
    TIMEOUTS.summary
  );
  return {
    summary: ai.parseSummary(text, "previous" in input),
    input,
    output: typeof text === "string" ? text : "",
    model: deps.model ?? MODEL,
  };
}

// Calendar day in Asia/Bangkok, YYYY-MM-DD.
const bangkokDay = (date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

const planStale = () =>
  new HttpsError("failed-precondition", "ข้อมูลรายวิชาเปลี่ยนไปแล้ว โปรดตรวจดูแล้วขอแผนใหม่", { reason: "plan-stale" });

// The page may send only { expected: { courseId: points }, lang }: the target grade for
// courses that have no actual grade yet. Courses, credits, grades and the threshold come
// from the caller's own rows, the central catalog and the grade rules, so the page cannot
// put anything else in front of the model.
function cleanExpected(raw) {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) throw invalid("เกรดที่ตั้งเป้าไม่ถูกต้อง");
  const entries = Object.entries(raw);
  if (entries.length > 50) throw invalid("เกรดที่ตั้งเป้าไม่ถูกต้อง");
  for (const [, v] of entries) {
    if (typeof v !== "number" || !GRADE_POINTS.includes(v)) throw invalid("เกรดที่ตั้งเป้าไม่ถูกต้อง");
  }
  return Object.fromEntries(entries);
}

// Callable: { expected?, lang } -> { plan | null, remaining }. Only usable plans count
// against the daily cap. Order: input check, stale check, then the cap.
async function askRunwayCoach(db, auth, data, deps, { now = new Date(), random = Math.random } = {}) {
  const { uid } = await requireRole(db, auth, ["student"]);
  const expected = cleanExpected(data?.expected);
  const lang = langOf(data);
  const [ai, sim] = await Promise.all([load("ai"), load("simulator")]);

  const rows = await listMyCourses(db, auth);
  const byId = new Map(rows.map((r) => [r.courseId, r]));
  for (const id of Object.keys(expected)) {
    const c = byId.get(id);
    if (!c || c.grade !== null) throw planStale();
  }
  const threshold = (await readGradeThreshold(db))?.value ?? null;
  const courses = rows.map((c) => ({
    name: c.name,
    credits: c.credits,
    grade: c.grade,
    expected: Object.hasOwn(expected, c.courseId) ? expected[c.courseId] : null,
  }));
  const input = ai.buildCoachInput({ courses, result: sim.simulate({ courses, threshold }) });
  if (!ai.canAskCoach(input)) throw invalid("ยังไม่มีข้อมูลพอให้โค้ชวางแผน");

  const ref = db.collection("aiUsage").doc(uid);
  const day = bangkokDay(now);
  const used = async () => {
    const s = await ref.get();
    return s.exists && s.data().coachDay === day ? s.data().coachCount || 0 : 0;
  };
  if ((await used()) >= COACH_DAILY_CAP) {
    throw new HttpsError("resource-exhausted", "ขอแผนครบ 10 ครั้งของวันนี้แล้ว ลองใหม่พรุ่งนี้", { reason: "rate-limited" });
  }

  // Each request gets a different study emphasis and a warmer temperature, so asking again gives a
  // genuinely different plan. The emphasis is an instruction only; the data sent stays `input`.
  const angle = Math.min(ai.COACH_ANGLE_COUNT - 1, Math.floor(random() * ai.COACH_ANGLE_COUNT));
  const text = await callModel(
    [
      { role: "system", content: `${ai.promptFor(ai.COACH_PROMPT, ai.COACH_PROMPT_EN, lang)} ${ai.coachAngleLine(angle, lang)}` },
      { role: "user", content: JSON.stringify(input) },
    ],
    deps,
    TIMEOUTS.coach,
    COACH_TEMPERATURE
  );
  const plan = ai.parseCoachPlan(text, input.courses.filter((c) => c.grade === null).map((c) => c.name));
  if (!plan) return { plan: null, remaining: COACH_DAILY_CAP - (await used()) };

  const count = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const n = (s.exists && s.data().coachDay === day ? s.data().coachCount || 0 : 0) + 1;
    tx.set(ref, { coachDay: day, coachCount: n });
    return n;
  });
  return { plan, remaining: Math.max(0, COACH_DAILY_CAP - count) };
}

// callModel is shared with lib/moderation.js (channel moderation) so there is still one place that calls the AI.
module.exports = { askRunwayCoach, analyzeNegative, summarizeMessage, callModel, COACH_DAILY_CAP, MODEL };
