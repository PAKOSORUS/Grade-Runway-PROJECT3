// Course chat channels and their post-moderation. Runs against the Firestore emulator: npm test.
// A message is visible the moment it is sent; the AI check (fake fetch here), reports and
// reviewers act afterwards.
const test = require("node:test");
const assert = require("node:assert/strict");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const channels = require("../lib/channels");
const moderation = require("../lib/moderation");

if (getApps().length === 0) initializeApp({ projectId: "demo-grade-runway" });
const db = getFirestore();
const code = (p) => p.then(() => null, (e) => e.code);

const S1 = { uid: "stu-1" };
const S2 = { uid: "stu-2" };
const S3 = { uid: "stu-3" };
const S4 = { uid: "stu-4" };
const L1 = { uid: "lec-1" };
const A1 = { uid: "adm-1" };
const ADV = { uid: "adv-1" };
const T0 = new Date("2026-10-20T10:00:00Z");

async function clear(name) {
  const snap = await db.collection(name).get();
  await Promise.all(snap.docs.map((d) => db.recursiveDelete(d.ref)));
}

test.beforeEach(async () => {
  for (const c of ["users", "channelMessages", "chatRate", "auditEvents", "courseCatalog", "selfReportedCourses", "systemPolicy"]) await clear(c);
  const users = {
    "stu-1": { name: "Student 1", status: "active", roles: ["student"] },
    "stu-2": { name: "Student 2", status: "active", roles: ["student"] },
    "stu-3": { name: "Student 3", status: "active", roles: ["student"] },
    "stu-4": { name: "Student 4", status: "active", roles: ["student"] },
    "lec-1": { name: "Lecturer", status: "active", roles: ["lecturer"] },
    "adm-1": { name: "Admin", status: "active", roles: ["admin"] },
    "adv-1": { name: "Advisor", status: "active", roles: ["advisor"] },
  };
  for (const [id, u] of Object.entries(users)) await db.collection("users").doc(id).set(u);
  const cat = { CS101: ["Programming", 4, "active"], MATH101: ["Calculus I", 3, "active"], OLD100: ["Retired", 2, "inactive"] };
  for (const [id, [name, credits, status]] of Object.entries(cat)) {
    await db.collection("courseCatalog").doc(id).set({ code: id, name, credits, status });
  }
});

const raw = async (id) => (await db.collection("channelMessages").doc(id).get()).data();
const events = async (type) => (await db.collection("auditEvents").get()).docs.map((d) => d.data()).filter((e) => !type || e.type === type);
const post = async (auth = S1, content = "ใครเข้าใจเรื่อง loop บ้าง", courseId = "CS101") =>
  (await channels.sendChannelMessage(db, auth, { courseId, content })).messageId;

// A fake AI service: reply(text) answers every call with that text; calls counts the requests.
function fakeAi(reply) {
  const deps = {
    calls: 0,
    apiKey: () => "test-key",
    fetch: async () => {
      deps.calls += 1;
      if (reply instanceof Error) throw reply;
      return { ok: true, json: async () => ({ choices: [{ message: { content: reply } }] }) };
    },
  };
  return deps;
}

test("listChannels: active courses only, the student's own courses first, no grades or other data", async () => {
  await db.collection("selfReportedCourses").doc("r1").set({ learnerId: "stu-1", catalogCourseId: "MATH101", grade: 3.5, source: "self-reported" });
  await db.collection("selfReportedCourses").doc("r2").set({ learnerId: "stu-2", catalogCourseId: "CS101", grade: 2, source: "self-reported" });
  const list = await channels.listChannels(db, S1);
  assert.deepEqual(list, [
    { courseId: "MATH101", code: "MATH101", name: "Calculus I", mine: true },
    { courseId: "CS101", code: "CS101", name: "Programming", mine: false },
  ]);
  assert.equal(await code(channels.listChannels(db, L1)), "permission-denied");
  assert.equal(await code(channels.listChannels(db, ADV)), "permission-denied");
  assert.equal(await code(channels.listChannels(db, null)), "unauthenticated");
});

test("send: the message is visible at once, with moderation pending; bad input and bad rooms are refused", async () => {
  const id = await post();
  const m = await raw(id);
  assert.equal(m.status, "visible");
  assert.equal(m.courseId, "CS101");
  assert.equal(m.senderId, "stu-1");
  assert.deepEqual(m.moderation, { state: "pending" });
  assert.equal(m.needsReview, false);
  assert.equal(m.reportCount, 0);
  const room = await channels.listChannelMessages(db, S2, { courseId: "CS101" });
  assert.deepEqual(room.messages.map((x) => x.id), [id]);

  assert.equal(await code(channels.sendChannelMessage(db, L1, { courseId: "CS101", content: "x" })), "permission-denied");
  assert.equal(await code(channels.sendChannelMessage(db, null, { courseId: "CS101", content: "x" })), "unauthenticated");
  assert.equal(await code(channels.sendChannelMessage(db, S1, { courseId: "CS101", content: "   " })), "invalid-argument");
  assert.equal(await code(channels.sendChannelMessage(db, S1, { courseId: "CS101", content: "a".repeat(channels.MAX_CONTENT + 1) })), "invalid-argument");
  assert.equal(await code(channels.sendChannelMessage(db, S1, { content: "x" })), "invalid-argument");
  assert.equal(await code(channels.sendChannelMessage(db, S1, { courseId: "NOPE", content: "x" })), "not-found");
  assert.equal(await code(channels.sendChannelMessage(db, S1, { courseId: "OLD100", content: "x" })), "failed-precondition");
});

test("send: the word filter refuses an obvious abusive message and stores nothing", async () => {
  assert.equal(await code(channels.sendChannelMessage(db, S1, { courseId: "CS101", content: "you are a f u c k i n g idiot" })), "invalid-argument");
  assert.equal(await code(channels.sendChannelMessage(db, S1, { courseId: "CS101", content: "ไอ้ สัตว์" })), "invalid-argument");
  assert.equal((await db.collection("channelMessages").get()).size, 0);
  // an ordinary word that merely resembles one is fine
  await post(S1, "สวัสดีครับ ใครมีสรุปบทที่ 3 บ้าง");
});

test("send: at most RATE_MAX messages a minute per student, the window then resets", async () => {
  for (let i = 0; i < channels.RATE_MAX; i++) await channels.sendChannelMessage(db, S1, { courseId: "CS101", content: `m${i}` }, { now: T0 });
  assert.equal(await code(channels.sendChannelMessage(db, S1, { courseId: "CS101", content: "one more" }, { now: new Date(T0.getTime() + 30_000) })), "resource-exhausted");
  // another student is not affected
  await channels.sendChannelMessage(db, S2, { courseId: "CS101", content: "hi" }, { now: new Date(T0.getTime() + 30_000) });
  await channels.sendChannelMessage(db, S1, { courseId: "CS101", content: "later" }, { now: new Date(T0.getTime() + 61_000) });
});

test("room: rooms are separate, oldest first, never carry the sender id; the name only when the policy says so", async () => {
  const a = await post(S1, "first");
  const b = await post(S2, "second");
  await post(S2, "other room", "MATH101");
  const room = await channels.listChannelMessages(db, S1, { courseId: "CS101" });
  assert.deepEqual(room.messages.map((x) => x.id), [a, b]);
  assert.deepEqual(room.messages.map((x) => x.mine), [true, false]);
  for (const x of room.messages) {
    assert.equal("senderId" in x, false);
    assert.equal("senderName" in x, false);
  }
  assert.deepEqual(room.hiddenIds, []);
  await db.collection("systemPolicy").doc("current").set({ showSenderName: true });
  const named = await channels.listChannelMessages(db, S1, { courseId: "CS101" });
  assert.deepEqual(named.messages.map((x) => x.senderName), ["Student 1", "Student 2"]);
  assert.equal(await code(channels.listChannelMessages(db, L1, { courseId: "CS101" })), "permission-denied");
  assert.equal(await code(channels.listChannelMessages(db, S1, { courseId: "NOPE" })), "not-found");
  assert.equal(await code(channels.listChannelMessages(db, S1, { courseId: "CS101", limit: 0 })), "invalid-argument");
  assert.equal(await code(channels.listChannelMessages(db, S1, { courseId: "CS101", limit: 101 })), "invalid-argument");
});

test("room: the first load returns the latest `limit` messages in order", async () => {
  for (let i = 0; i < 5; i++) await post(S1, `m${i}`);
  const room = await channels.listChannelMessages(db, S2, { courseId: "CS101", limit: 3 });
  assert.deepEqual(room.messages.map((x) => x.content), ["m2", "m3", "m4"]);
});

test("polling: only newer messages come back (none repeated), and ids hidden since the last poll are listed", async () => {
  const a = await post(S1, "a");
  const first = await channels.listChannelMessages(db, S2, { courseId: "CS101" });
  const cursor = first.messages.at(-1).cursor;
  const idle = await channels.listChannelMessages(db, S2, { courseId: "CS101", after: cursor, since: first.serverTime });
  assert.deepEqual(idle.messages, []);
  assert.deepEqual(idle.hiddenIds, []);

  const b = await post(S3, "b");
  await post(S3, "elsewhere", "MATH101");
  const next = await channels.listChannelMessages(db, S2, { courseId: "CS101", after: cursor, since: idle.serverTime });
  assert.deepEqual(next.messages.map((x) => x.id), [b]);

  await channels.reviewChannelMessage(db, L1, { messageId: a, action: "hide" });
  const afterHide = await channels.listChannelMessages(db, S2, { courseId: "CS101", after: next.messages[0].cursor, since: next.serverTime });
  assert.deepEqual(afterHide.hiddenIds, [a]);
  const reload = await channels.listChannelMessages(db, S2, { courseId: "CS101" });
  assert.deepEqual(reload.messages.map((x) => x.id), [b]);

  // a garbled cursor is treated as a first load, not an error
  const garbled = await channels.listChannelMessages(db, S2, { courseId: "CS101", after: "nonsense" });
  assert.deepEqual(garbled.messages.map((x) => x.id), [b]);
});

test("report: counts once per student, cannot report own or hidden messages; the third report hides it for review", async () => {
  const id = await post(S1, "dubious");
  assert.equal(await code(channels.reportChannelMessage(db, S1, { messageId: id })), "permission-denied");
  assert.equal(await code(channels.reportChannelMessage(db, L1, { messageId: id })), "permission-denied");
  assert.equal(await code(channels.reportChannelMessage(db, S2, { messageId: "nope" })), "not-found");

  assert.deepEqual(await channels.reportChannelMessage(db, S2, { messageId: id }), { reported: true, hidden: false, alreadyReported: false });
  assert.deepEqual(await channels.reportChannelMessage(db, S2, { messageId: id }), { reported: true, hidden: false, alreadyReported: true });
  let m = await raw(id);
  assert.equal(m.reportCount, 1);
  assert.equal(m.status, "visible");
  assert.equal(m.needsReview, true);

  await channels.reportChannelMessage(db, S3, { messageId: id });
  const third = await channels.reportChannelMessage(db, S4, { messageId: id });
  assert.equal(third.hidden, true);
  m = await raw(id);
  assert.equal(m.status, "hidden");
  assert.equal(m.reportCount, channels.REPORTS_TO_HIDE);
  assert.ok(m.hiddenAt);
  assert.equal(await code(channels.reportChannelMessage(db, S2, { messageId: id })), "failed-precondition");
  assert.equal((await events("channel_report")).length, 2);
  assert.equal((await events("channel_report_hide")).length, 1);
  const room = await channels.listChannelMessages(db, S2, { courseId: "CS101" });
  assert.deepEqual(room.messages, []);
});

test("review: reviewers see reported/flagged items with the sender name, close them with hide or restore, and it is audited", async () => {
  const id = await post(S1, "reported one");
  await channels.reportChannelMessage(db, S2, { messageId: id });
  const list = await channels.listChannelModeration(db, L1);
  assert.equal(list.length, 1);
  assert.deepEqual(
    { id: list[0].id, courseCode: list[0].courseCode, senderName: list[0].senderName, status: list[0].status, reportCount: list[0].reportCount, ownMessage: list[0].ownMessage },
    { id, courseCode: "CS101", senderName: "Student 1", status: "visible", reportCount: 1, ownMessage: false }
  );
  assert.equal("senderId" in list[0], false);

  assert.equal(await code(channels.listChannelModeration(db, S1)), "permission-denied");
  assert.equal(await code(channels.reviewChannelMessage(db, S1, { messageId: id, action: "hide" })), "permission-denied");
  assert.equal(await code(channels.reviewChannelMessage(db, L1, { messageId: id, action: "delete" })), "invalid-argument");
  assert.equal(await code(channels.reviewChannelMessage(db, L1, { messageId: "nope", action: "hide" })), "not-found");

  assert.deepEqual(await channels.reviewChannelMessage(db, A1, { messageId: id, action: "hide" }), { messageId: id, status: "hidden" });
  let m = await raw(id);
  assert.equal(m.status, "hidden");
  assert.equal(m.needsReview, false);
  assert.equal(m.reviewedBy, "adm-1");
  assert.deepEqual(await channels.listChannelModeration(db, L1), []);

  await channels.reviewChannelMessage(db, L1, { messageId: id, action: "restore" });
  m = await raw(id);
  assert.equal(m.status, "visible");
  assert.equal(m.reportCount, 0);
  assert.deepEqual((await events("channel_review")).map((e) => e.action).sort(), ["hide", "restore"]);
  // the same student cannot report it again, fresh reporters are needed
  assert.equal((await channels.reportChannelMessage(db, S2, { messageId: id })).alreadyReported, true);
});

test("review: a reviewer cannot review a message they sent themselves, even when they also hold the student role", async () => {
  await db.collection("users").doc("both-1").set({ name: "Both", status: "active", roles: ["student", "lecturer"] });
  const id = await post({ uid: "both-1" }, "my own words");
  await channels.reportChannelMessage(db, S2, { messageId: id });
  assert.equal(await code(channels.reviewChannelMessage(db, { uid: "both-1" }, { messageId: id, action: "hide" })), "permission-denied");
  const list = await channels.listChannelModeration(db, { uid: "both-1" });
  assert.equal(list[0].ownMessage, true);
});

test("AI check: a clean verdict marks the message clear and leaves it visible", async () => {
  const id = await post();
  const ai = fakeAi('{"flag": false, "category": "ok"}');
  assert.deepEqual(await moderation.moderateChannelMessage(db, id, ai), { state: "clear" });
  const m = await raw(id);
  assert.equal(m.status, "visible");
  assert.equal(m.needsReview, false);
  assert.equal(m.moderation.state, "clear");
  assert.equal(ai.calls, 1);
});

test("AI check: a flagged message is hidden at once, queued for review, and audited; the AI only receives the text", async () => {
  const id = await post(S1, "คำพูดที่ไม่เหมาะสมของใครสักคน");
  let sent = null;
  const ai = fakeAi('Sure! {"flag": true, "category": "harassment"}');
  const spy = ai.fetch;
  ai.fetch = async (url, init) => {
    sent = JSON.parse(init.body);
    return spy(url, init);
  };
  const r = await moderation.moderateChannelMessage(db, id, ai);
  assert.deepEqual(r, { state: "flagged", hidden: true, category: "harassment" });
  const m = await raw(id);
  assert.equal(m.status, "hidden");
  assert.equal(m.needsReview, true);
  assert.equal(m.moderation.category, "harassment");
  assert.ok(m.hiddenAt);
  const [e] = await events("channel_auto_hide");
  assert.equal(e.messageId, id);
  assert.equal(e.actorId, "system");
  // nothing but the message text (and the fixed instructions) went to the AI
  const userTurn = sent.messages.find((x) => x.role === "user");
  assert.equal(userTurn.content, "คำพูดที่ไม่เหมาะสมของใครสักคน");
  const everything = JSON.stringify(sent);
  for (const secret of ["stu-1", "Student 1", "CS101", "Programming"]) assert.equal(everything.includes(secret), false, secret);
  // it now shows in the reviewers' list
  assert.equal((await channels.listChannelModeration(db, L1))[0].category, "harassment");
});

test("AI check: a possible self-harm message is flagged for review but stays visible", async () => {
  const id = await post(S1, "ฉันไม่ไหวแล้วจริง ๆ");
  const r = await moderation.moderateChannelMessage(db, id, fakeAi('{"flag": true, "category": "self_harm"}'));
  assert.deepEqual(r, { state: "flagged", hidden: false, category: "self_harm" });
  const m = await raw(id);
  assert.equal(m.status, "visible");
  assert.equal(m.needsReview, true);
  assert.equal((await events("channel_flag")).length, 1);
});

test("AI check: when the AI fails or answers nonsense the message stays visible and is marked skipped", async () => {
  const a = await post(S1, "ข้อความที่หนึ่ง");
  const b = await post(S1, "ข้อความที่สอง");
  const c = await post(S1, "ข้อความที่สาม");
  assert.equal((await moderation.moderateChannelMessage(db, a, fakeAi(new Error("network down")))).state, "skipped");
  assert.equal((await moderation.moderateChannelMessage(db, b, fakeAi("I cannot help"))).state, "skipped");
  assert.equal((await moderation.moderateChannelMessage(db, c, fakeAi('{"flag": "maybe"}'))).state, "skipped");
  for (const id of [a, b, c]) {
    const m = await raw(id);
    assert.equal(m.status, "visible");
    assert.equal(m.moderation.state, "skipped");
    assert.equal(m.moderation.reason, "ai-unavailable");
    assert.equal(m.needsReview, false);
  }
});

test("AI check: a message with almost no text is not sent to the AI, and a retry never repeats the check", async () => {
  const tiny = await post(S1, "ok");
  const ai = fakeAi('{"flag": false, "category": "ok"}');
  assert.equal((await moderation.moderateChannelMessage(db, tiny, ai)).state, "skipped");
  assert.equal(ai.calls, 0);
  assert.equal((await raw(tiny)).moderation.reason, "short");

  const id = await post();
  await moderation.moderateChannelMessage(db, id, ai);
  assert.equal(ai.calls, 1);
  assert.deepEqual(await moderation.moderateChannelMessage(db, id, ai), { state: "clear" });
  assert.equal(ai.calls, 1);
  assert.deepEqual(await moderation.moderateChannelMessage(db, "missing-id", ai), { state: "missing" });
});

test("AI check: an unknown category becomes other; replies that are not usable JSON parse to null", async () => {
  const id = await post();
  const r = await moderation.moderateChannelMessage(db, id, fakeAi('{"flag": true, "category": "weird"}'));
  assert.equal(r.category, "other");
  assert.deepEqual(moderation.parseModeration('{"flag": false}'), { flag: false, category: "ok" });
  assert.equal(moderation.parseModeration("no json here"), null);
  assert.equal(moderation.parseModeration(undefined), null);
});
