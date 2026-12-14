// Self-reported courses for the Runway Simulator. Runs against the Firestore
// emulator: npm test. The data is student-entered and unverified; it feeds the
// simulator only and never the official risk assessment (lib/risk.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const courses = require("../lib/courses");

if (getApps().length === 0) initializeApp({ projectId: "demo-grade-runway" });
const db = getFirestore();
const code = (p) => p.then(() => null, (e) => e.code);

const S1 = { uid: "stu-1" };
const S2 = { uid: "stu-2" };

async function clear(name) {
  const snap = await db.collection(name).get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
}

test.beforeEach(async () => {
  for (const c of ["users", "selfReportedCourses", "auditEvents"]) await clear(c);
  const users = {
    "stu-1": { name: "Student 1", status: "active", roles: ["student"] },
    "stu-2": { name: "Student 2", status: "active", roles: ["student"] },
    "adv-1": { name: "Advisor", status: "active", roles: ["advisor"] },
    "lec-1": { name: "Lecturer", status: "active", roles: ["lecturer"] },
    "adm-1": { name: "Admin", status: "active", roles: ["admin"] },
    "off-1": { name: "Disabled", status: "disabled", roles: ["student"] },
  };
  for (const [id, u] of Object.entries(users)) await db.collection("users").doc(id).set(u);
});

const events = async () => (await db.collection("auditEvents").get()).docs.map((d) => d.data());

test("student creates, lists, edits and deletes own course; each row is marked self-reported", async () => {
  const { courseId } = await courses.saveMyCourse(db, S1, { name: "MATH101", credits: 3, grade: 3.5 });
  let list = await courses.listMyCourses(db, S1);
  assert.equal(list.length, 1);
  assert.deepEqual(
    { name: list[0].name, credits: list[0].credits, grade: list[0].grade, source: list[0].source, courseId: list[0].courseId },
    { name: "MATH101", credits: 3, grade: 3.5, source: "self-reported", courseId },
  );
  assert.equal((await db.collection("selfReportedCourses").doc(courseId).get()).data().learnerId, "stu-1");

  await courses.saveMyCourse(db, S1, { courseId, name: "MATH101", credits: 3, grade: null });
  list = await courses.listMyCourses(db, S1);
  assert.equal(list[0].grade, null);

  await courses.deleteMyCourse(db, S1, { courseId });
  assert.deepEqual(await courses.listMyCourses(db, S1), []);
});

test("a course may have no grade yet (null or omitted)", async () => {
  await courses.saveMyCourse(db, S1, { name: "A", credits: 2, grade: null });
  await courses.saveMyCourse(db, S1, { name: "B", credits: 2 });
  assert.deepEqual((await courses.listMyCourses(db, S1)).map((c) => c.grade), [null, null]);
});

test("a student sees only own courses", async () => {
  await courses.saveMyCourse(db, S1, { name: "A", credits: 3, grade: 4 });
  await courses.saveMyCourse(db, S2, { name: "B", credits: 3, grade: 2 });
  assert.deepEqual((await courses.listMyCourses(db, S1)).map((c) => c.name), ["A"]);
  assert.deepEqual((await courses.listMyCourses(db, S2)).map((c) => c.name), ["B"]);
});

test("a student cannot edit or delete another student's course", async () => {
  const { courseId } = await courses.saveMyCourse(db, S1, { name: "A", credits: 3, grade: 4 });
  assert.equal(await code(courses.saveMyCourse(db, S2, { courseId, name: "hijack", credits: 1, grade: 0 })), "permission-denied");
  assert.equal(await code(courses.deleteMyCourse(db, S2, { courseId })), "permission-denied");
  const d = (await db.collection("selfReportedCourses").doc(courseId).get()).data();
  assert.equal(d.name, "A");
  assert.equal(d.learnerId, "stu-1");
});

test("learnerId and source cannot be set by the caller", async () => {
  const { courseId } = await courses.saveMyCourse(db, S1, {
    name: "A", credits: 3, grade: 4, learnerId: "stu-2", source: "university",
  });
  const d = (await db.collection("selfReportedCourses").doc(courseId).get()).data();
  assert.equal(d.learnerId, "stu-1");
  assert.equal(d.source, "self-reported");
});

test("editing or deleting a missing course is not-found", async () => {
  assert.equal(await code(courses.saveMyCourse(db, S1, { courseId: "nope", name: "A", credits: 3, grade: 4 })), "not-found");
  assert.equal(await code(courses.deleteMyCourse(db, S1, { courseId: "nope" })), "not-found");
  assert.equal(await code(courses.deleteMyCourse(db, S1, {})), "invalid-argument");
});

test("only active students may call: advisor, lecturer, admin, disabled, anonymous are denied", async () => {
  for (const uid of ["adv-1", "lec-1", "adm-1", "off-1", "ghost"]) {
    assert.equal(await code(courses.listMyCourses(db, { uid })), "permission-denied", `list ${uid}`);
    assert.equal(await code(courses.saveMyCourse(db, { uid }, { name: "A", credits: 3, grade: 4 })), "permission-denied", `save ${uid}`);
    assert.equal(await code(courses.deleteMyCourse(db, { uid }, { courseId: "x" })), "permission-denied", `delete ${uid}`);
  }
  assert.equal(await code(courses.listMyCourses(db, null)), "unauthenticated");
  assert.equal(await code(courses.saveMyCourse(db, undefined, { name: "A", credits: 3, grade: 4 })), "unauthenticated");
});

test("validation: name, credits (> 0, <= 12) and the grade scale", async () => {
  const bad = (data) => code(courses.saveMyCourse(db, S1, data));
  assert.equal(await bad({ name: "", credits: 3, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "   ", credits: 3, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "x".repeat(101), credits: 3, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: 5, credits: 3, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: 0, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: -1, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: 12.5, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: "3", grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: NaN, grade: 4 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: 3, grade: 4.5 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: 3, grade: 2.7 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: 3, grade: -1 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: 3, grade: "A" }), "invalid-argument");
  assert.equal(await code(courses.saveMyCourse(db, S1, { name: "A", credits: 12, grade: 0 })), null);
  for (const g of [4, 3.5, 3, 2.5, 2, 1.5, 1, 0]) {
    assert.equal(await code(courses.saveMyCourse(db, S1, { name: `g${g}`, credits: 1, grade: g })), null, `grade ${g}`);
  }
});

test("at most 50 courses per student; editing at the cap still works; other students are unaffected", async () => {
  for (let i = 0; i < 50; i++) await db.collection("selfReportedCourses").add({ learnerId: "stu-1", name: `c${i}`, credits: 1, grade: null, source: "self-reported" });
  assert.equal(await code(courses.saveMyCourse(db, S1, { name: "one too many", credits: 1, grade: 4 })), "failed-precondition");
  const first = (await db.collection("selfReportedCourses").where("learnerId", "==", "stu-1").limit(1).get()).docs[0];
  assert.equal(await code(courses.saveMyCourse(db, S1, { courseId: first.id, name: "renamed", credits: 1, grade: 4 })), null);
  assert.equal(await code(courses.saveMyCourse(db, S2, { name: "fine", credits: 1, grade: 4 })), null);
});

test("every change writes an append-only audit event with before/after, in the same transaction", async () => {
  const { courseId } = await courses.saveMyCourse(db, S1, { name: "MATH101", credits: 3, grade: null });
  await courses.saveMyCourse(db, S1, { courseId, name: "MATH101", credits: 3, grade: 3 });
  await courses.deleteMyCourse(db, S1, { courseId });
  const ev = (await events()).sort((a, b) => a.at.toMillis() - b.at.toMillis());
  assert.deepEqual(ev.map((e) => [e.type, e.action]), [["course_save", "created"], ["course_save", "updated"], ["course_delete", "deleted"]]);
  assert.ok(ev.every((e) => e.actorId === "stu-1" && e.courseId === courseId));
  assert.equal(ev[0].before, null);
  assert.equal(ev[0].after.grade, null);
  assert.equal(ev[1].before.grade, null);
  assert.equal(ev[1].after.grade, 3);
  assert.equal(ev[2].before.grade, 3);
  assert.equal(ev[2].after, null);
});

test("rejected calls write no audit event and change nothing", async () => {
  const { courseId } = await courses.saveMyCourse(db, S1, { name: "A", credits: 3, grade: 4 });
  const before = (await events()).length;
  await code(courses.saveMyCourse(db, S2, { courseId, name: "x", credits: 1, grade: 0 }));
  await code(courses.deleteMyCourse(db, S2, { courseId }));
  await code(courses.saveMyCourse(db, S1, { name: "", credits: 3, grade: 4 }));
  await code(courses.listMyCourses(db, { uid: "adv-1" }));
  assert.equal((await events()).length, before);
});

test("self-reported courses never feed the official risk assessment", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "lib", "risk.js"), "utf8");
  assert.equal(src.includes("selfReportedCourses"), false);
  assert.equal(src.includes("courses"), false);
});
