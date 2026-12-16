// AI Gateway (FR-17, FR-34, NFR-09). Runs against the Firestore emulator: npm test.
// OpenRouter is always faked here; nothing calls the real service. The key must never leave
// the Backend and the model must only see what the Backend itself built.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const gw = require("../lib/ai-gateway");

if (getApps().length === 0) initializeApp({ projectId: "demo-grade-runway" });
const db = getFirestore();
const code = (p) => p.then(() => null, (e) => e.code);
const reason = (p) => p.then(() => null, (e) => e.details?.reason ?? null);

const S1 = { uid: "stu-1" };
const S2 = { uid: "stu-2" };
const LEC = { uid: "lec-1" };
const KEY = "sk-secret-value";
const NOW = new Date("2026-12-15T10:00:00Z");

const PLAN = {
  summary: "ok",
  priorities: [{ course: "Programming", advice: "study" }, { course: "Invented", advice: "x" }],
  weeklyHabits: ["a", "b", "c"],
  note: "",
};
const reply = (content) => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) });
// calls collects every request so tests can look at exactly what would have left the Backend.
const mk = (calls, answer = JSON.stringify(PLAN)) => ({
  fetch: async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return typeof answer === "function" ? answer() : reply(answer);
  },
  apiKey: () => KEY,
});

async function clear(name) {
  const snap = await db.collection(name).get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
}

let rowIds;
test.beforeEach(async () => {
  for (const c of ["users", "selfReportedCourses", "courseCatalog", "riskThresholdRules", "aiUsage"]) await clear(c);
  const users = {
    "stu-1": ["student"], "stu-2": ["student"], "lec-1": ["lecturer"], "adm-1": ["admin"], "adv-1": ["advisor"],
  };
  for (const [id, roles] of Object.entries(users)) await db.collection("users").doc(id).set({ name: `Name ${id}`, email: `${id}@x.test`, status: "active", roles });
  await db.collection("users").doc("off-1").set({ status: "disabled", roles: ["lecturer"] });
  await db.collection("courseCatalog").doc("MATH101").set({ code: "MATH101", name: "Calculus I", credits: 3, status: "active" });
  await db.collection("courseCatalog").doc("CS101").set({ code: "CS101", name: "Programming", credits: 4, status: "active" });
  await db.collection("riskThresholdRules").doc("g1").set({ variable: "grade", name: "Grade", threshold: 2 });
  // stu-1: Calculus graded 3, Programming not graded. stu-2: one ungraded course.
  const a = await db.collection("selfReportedCourses").add({ learnerId: "stu-1", catalogCourseId: "MATH101", grade: 3, source: "self-reported" });
  const b = await db.collection("selfReportedCourses").add({ learnerId: "stu-1", catalogCourseId: "CS101", grade: null, source: "self-reported" });
  const c = await db.collection("selfReportedCourses").add({ learnerId: "stu-2", catalogCourseId: "CS101", grade: null, source: "self-reported" });
  rowIds = { graded: a.id, open: b.id, other: c.id };
});

// ---- Runway Coach (FR-34) ----

test("coach: students only", async () => {
  const calls = [];
  assert.equal(await code(gw.askRunwayCoach(db, null, {}, mk(calls))), "unauthenticated");
  for (const who of [LEC, { uid: "adm-1" }, { uid: "adv-1" }]) {
    assert.equal(await code(gw.askRunwayCoach(db, who, {}, mk(calls))), "permission-denied");
  }
  assert.equal(calls.length, 0);
});

test("coach: the model input is built from the caller's own rows, never from the client", async () => {
  const calls = [];
  const r = await gw.askRunwayCoach(
    db, S1,
    {
      expected: { [rowIds.open]: 3 },
      lang: "en",
      // everything below must be ignored
      input: { courses: [{ name: "Evil", credits: 99, grade: 4 }] },
      courses: [{ name: "Evil", credits: 99, grade: 4 }],
      learnerId: "stu-2",
      email: "x@y.z",
    },
    mk(calls),
    { now: NOW }
  );
  assert.deepEqual(r.plan.priorities, [{ course: "Programming", advice: "study" }]); // "Invented" dropped
  assert.equal(r.remaining, 9);
  assert.equal(calls.length, 1);
  const user = JSON.parse(calls[0].body.messages[1].content);
  assert.deepEqual(user, {
    threshold: 2,
    mean: 3,
    verdict: "safe",
    requiredAverage: null,
    requiredLetter: null,
    courses: [
      { name: "Programming", credits: 4, grade: null, expectedGrade: 3 },
      { name: "Calculus I", credits: 3, grade: 3, expectedGrade: null },
    ],
  });
  const wire = JSON.stringify(calls[0].body);
  assert.equal(/Evil|stu-1|stu-2|x@y\.z|Name stu|selfReported|courseId/.test(wire), false);
  assert.match(calls[0].body.messages[0].content, /English/); // lang respected
});

test("coach: every request gets a warmer temperature and an emphasis picked by the Backend, never sent as data", async () => {
  const a = [], b = [];
  await gw.askRunwayCoach(db, S1, { expected: { [rowIds.open]: 3 }, lang: "en" }, mk(a), { now: NOW, random: () => 0 });
  await gw.askRunwayCoach(db, S1, { expected: { [rowIds.open]: 3 }, lang: "en" }, mk(b), { now: NOW, random: () => 0.99 });
  assert.equal(a[0].body.temperature, 0.9);
  assert.notEqual(a[0].body.messages[0].content, b[0].body.messages[0].content);
  assert.match(a[0].body.messages[0].content, /For this reply/);
  assert.equal(a[0].body.messages[1].content, b[0].body.messages[1].content); // the data is identical
});

test("coach: the key goes only to the AI service, never into the reply", async () => {
  const calls = [];
  const r = await gw.askRunwayCoach(db, S1, { expected: {} }, mk(calls), { now: NOW });
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(JSON.stringify(r).includes(KEY), false);
});

test("coach: the grade threshold comes from the rules, so no threshold means nothing to plan", async () => {
  await clear("riskThresholdRules");
  const calls = [];
  assert.equal(await code(gw.askRunwayCoach(db, S1, {}, mk(calls))), "invalid-argument");
  assert.equal(calls.length, 0);
});

test("coach: stale when an id is not the caller's or already has a real grade; checked before the cap and before the AI", async () => {
  const calls = [];
  const deps = mk(calls);
  for (const id of [rowIds.other, rowIds.graded, "nope"]) {
    assert.equal(await reason(gw.askRunwayCoach(db, S1, { expected: { [id]: 3 } }, deps)), "plan-stale", id);
  }
  assert.equal(await code(gw.askRunwayCoach(db, S1, { expected: { [rowIds.other]: 3 } }, deps)), "failed-precondition");
  // already at the cap: a stale request still answers stale, not rate-limited
  await db.collection("aiUsage").doc("stu-1").set({ coachDay: "2026-12-15", coachCount: 10 });
  assert.equal(await reason(gw.askRunwayCoach(db, S1, { expected: { [rowIds.graded]: 3 } }, deps, { now: NOW })), "plan-stale");
  assert.equal(calls.length, 0);
});

test("coach: invalid expected values are rejected before anything else", async () => {
  const deps = mk([]);
  for (const bad of [{ [rowIds.open]: 3.7 }, { [rowIds.open]: "3" }, [1], "x", { [rowIds.open]: null }]) {
    assert.equal(await code(gw.askRunwayCoach(db, S1, { expected: bad }, deps)), "invalid-argument", JSON.stringify(bad));
  }
});

test("coach: 11th usable plan of a Bangkok day is refused; failures do not count; the next Bangkok day resets", async () => {
  const calls = [];
  const bad = mk(calls, () => ({ ok: false, status: 500 }));
  assert.equal(await code(gw.askRunwayCoach(db, S1, {}, bad, { now: NOW })), "unavailable");
  assert.equal((await db.collection("aiUsage").doc("stu-1").get()).exists, false);
  const good = mk(calls);
  for (let i = 0; i < 10; i++) await gw.askRunwayCoach(db, S1, {}, good, { now: NOW });
  const before = calls.length;
  assert.equal(await reason(gw.askRunwayCoach(db, S1, {}, good, { now: NOW })), "rate-limited");
  assert.equal(calls.length, before); // refused without calling the AI
  // 17:30Z is 00:30 the next day in Asia/Bangkok
  assert.equal(await code(gw.askRunwayCoach(db, S1, {}, good, { now: new Date("2026-12-15T17:30:00Z") })), null);
  // another student is unaffected
  assert.equal(await code(gw.askRunwayCoach(db, S2, {}, good, { now: NOW })), null);
});

test("coach: an unusable reply gives plan null and is not counted; a missing key is unavailable", async () => {
  const r = await gw.askRunwayCoach(db, S1, {}, mk([], "hello"), { now: NOW });
  assert.equal(r.plan, null);
  assert.equal(r.remaining, 10);
  assert.equal(await code(gw.askRunwayCoach(db, S1, {}, { fetch: async () => reply(JSON.stringify(PLAN)), apiKey: () => "" }, { now: NOW })), "unavailable");
});

// ---- Reviewer AI (FR-17) ----

test("reviewer AI: lecturer/admin that are active only", async () => {
  const calls = [];
  const deps = mk(calls, '{"negative": true}');
  for (const fn of [gw.analyzeNegative, gw.summarizeMessage]) {
    assert.equal(await code(fn(db, null, { content: "hi" }, deps)), "unauthenticated");
    for (const who of [S1, { uid: "adv-1" }, { uid: "off-1" }, { uid: "ghost" }]) {
      assert.equal(await code(fn(db, who, { content: "hi" }, deps)), "permission-denied", `${fn.name} ${who.uid}`);
    }
  }
  assert.equal(calls.length, 0);
  assert.equal(await code(gw.analyzeNegative(db, LEC, { content: "hi" }, deps)), null);
  assert.equal(await code(gw.analyzeNegative(db, { uid: "adm-1" }, { content: "hi" }, deps)), null);
});

test("analyzeNegative: sends only the message text and returns true / false / null", async () => {
  const calls = [];
  const r = await gw.analyzeNegative(db, LEC, { content: "You will fail", lang: "en", senderId: "stu-1", senderName: "Name stu-1" }, mk(calls, '{"negative": true}'));
  assert.deepEqual(r, { negative: true });
  assert.deepEqual(calls[0].body.messages[1], { role: "user", content: "You will fail" });
  assert.equal(/stu-1|Name/.test(JSON.stringify(calls[0].body)), false);
  assert.deepEqual(await gw.analyzeNegative(db, LEC, { content: "x" }, mk([], "maybe")), { negative: null });
  assert.equal(await code(gw.analyzeNegative(db, LEC, { content: "  " }, mk([]))), "invalid-argument");
  assert.equal(await code(gw.analyzeNegative(db, LEC, { content: "x".repeat(2001) }, mk([]))), "invalid-argument");
});

test("summarizeMessage: sends content (+ previous content and reason) only, returns what was sent", async () => {
  const calls = [];
  const SUM = { topic: "Study tips", cautions: ["none"], addressedPreviousReason: true };
  const deps = mk(calls, JSON.stringify(SUM));
  const r = await gw.summarizeMessage(
    db, LEC,
    { content: "new text", previous: { content: "old text", reason: "rude", senderId: "stu-1", senderName: "Name" }, senderName: "Name stu-1", lang: "th" },
    deps
  );
  assert.deepEqual(r.summary, SUM);
  assert.deepEqual(r.input, { content: "new text", previous: { content: "old text", reason: "rude" } });
  assert.equal(r.output, JSON.stringify(SUM));
  assert.equal(r.model, gw.MODEL);
  assert.deepEqual(JSON.parse(calls[0].body.messages[1].content), r.input);
  assert.equal(JSON.stringify(calls[0].body).includes("Name"), false);
  assert.equal(JSON.stringify(r).includes(KEY), false);

  const calls2 = [];
  const r2 = await gw.summarizeMessage(db, LEC, { content: "plain" }, mk(calls2, JSON.stringify({ ...SUM, addressedPreviousReason: null })));
  assert.deepEqual(r2.input, { content: "plain" });
  assert.equal(r2.summary.addressedPreviousReason, null);
  assert.equal((await gw.summarizeMessage(db, LEC, { content: "plain" }, mk([], "not json"))).summary, null);
  assert.equal(await code(gw.summarizeMessage(db, LEC, { content: "" }, mk([]))), "invalid-argument");
});

test("AI service failures are unavailable and do not leak the key", async () => {
  const boom = { fetch: async () => { throw new Error(`boom ${KEY}`); }, apiKey: () => KEY };
  const err = await gw.analyzeNegative(db, LEC, { content: "x" }, boom).catch((e) => e);
  assert.equal(err.code, "unavailable");
  assert.equal(String(err.message).includes(KEY), false);
});

// ---- wiring ----

test("index.js binds the secret only to the AI callables, caps instances, and never reads process.env for the key", () => {
  const index = fs.readFileSync(path.join(__dirname, "..", "index.js"), "utf8");
  assert.match(index, /defineSecret\("OPENROUTER_API_KEY"\)/);
  assert.match(index, /setGlobalOptions\(\{\s*maxInstances:\s*5\s*\}\)/);
  assert.match(index, /secrets:\s*\[OPENROUTER_API_KEY\]/);
  assert.equal((index.match(/^[^\/\n]*secrets:/gm) || []).length, 1); // only inside wrapAi
  for (const name of ["askRunwayCoach", "analyzeNegative", "summarizeMessage"]) {
    assert.match(index, new RegExp(`exports\\.${name}\\s*=\\s*wrapAi\\(\\s*aiGateway\\.${name}\\s*\\)`));
  }
  assert.equal(/process\.env/.test(index), false);
  assert.equal(/process\.env/.test(fs.readFileSync(path.join(__dirname, "..", "lib", "ai-gateway.js"), "utf8")), false);
});

test("local secret files are git-ignored and clients cannot read aiUsage", () => {
  const root = path.join(__dirname, "..", "..");
  const ignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
  assert.match(ignore, /^functions\/\.secret\.local$/m);
  assert.match(ignore, /^functions\/\.env$/m);
  assert.equal(fs.readFileSync(path.join(root, "firebase", "firestore.rules"), "utf8").includes("aiUsage"), false);
});

test("the Backend and the page use the same simulate() and AI helpers (single source, copied on deploy)", async () => {
  const { load, FILES } = require("../lib/shared");
  const sim = await load("simulator");
  const web = await import(pathToFileURL(path.join(__dirname, "..", "..", "web", FILES.simulator)).href);
  assert.equal(sim.simulate({ courses: [{ credits: 3, grade: 3 }], threshold: 2 }).verdict, web.simulate({ courses: [{ credits: 3, grade: 3 }], threshold: 2 }).verdict);
  for (const [name, rel] of Object.entries(FILES)) assert.ok(fs.existsSync(path.join(__dirname, "..", "..", "web", rel)), name);
  const copy = fs.readFileSync(path.join(__dirname, "..", "..", "scripts", "copy-shared.js"), "utf8");
  assert.match(copy, /FILES/);
  const fb = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "firebase.json"), "utf8"));
  assert.deepEqual(fb.functions[0].predeploy, ["node scripts/copy-shared.js"]);
});

test("web/ no longer holds a key, an OpenRouter call or openrouter-config", () => {
  const webDir = path.join(__dirname, "..", "..", "web");
  const hits = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|html|css|json|md)$/.test(e.name)) {
        // the git-ignored local key file of the old design is never opened here
        if (e.name === "openrouter-config.js") continue;
        if (/openrouter\.ai|openrouter-config|sk-or-/i.test(fs.readFileSync(p, "utf8"))) hits.push(path.relative(webDir, p));
      }
    }
  };
  walk(webDir);
  assert.deepEqual(hits, []);
  assert.equal(fs.existsSync(path.join(webDir, "ai-test")), false);
  assert.equal(fs.existsSync(path.join(webDir, "shared", "openrouter-config.example.js")), false);
});
