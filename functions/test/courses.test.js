// Self-reported courses for the Runway Simulator. Runs against the Firestore
// emulator: npm test. Students pick a course from the central catalog and enter
// a grade; the data is unverified and feeds the simulator only, never the
// official risk assessment (lib/risk.js).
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
  for (const c of ["users", "selfReportedCourses", "auditEvents", "courseCatalog"]) await clear(c);
  const users = {
    "stu-1": { name: "Student 1", status: "active", roles: ["student"] },
    "stu-2": { name: "Student 2", status: "active", roles: ["student"] },
    "adv-1": { name: "Advisor", status: "active", roles: ["advisor"] },
    "lec-1": { name: "Lecturer", status: "active", roles: ["lecturer"] },
    "adm-1": { name: "Admin", status: "active", roles: ["admin"] },
    "off-1": { name: "Disabled", status: "disabled", roles: ["student"] },
  };
  for (const [id, u] of Object.entries(users)) await db.collection("users").doc(id).set(u);
  const cat = { MATH101: ["Calculus I", 3, "active"], CS101: ["Programming", 4, "active"], OLD100: ["Retired", 2, "inactive"] };
  for (const [id, [name, credits, status]] of Object.entries(cat)) {
    await db.collection("courseCatalog").doc(id).set({ code: id, name, credits, status });
  }
});

const events = async () => (await db.collection("auditEvents").get()).docs.map((d) => d.data());
const pick = (auth, catalogCourseId, grade = null, extra = {}) => courses.saveMyCourse(db, auth, { catalogCourseId, grade, ...extra });

test("student picks, lists, edits the grade and deletes own course; row stores only catalogCourseId + grade", async () => {
  const { courseId } = await pick(S1, "MATH101", 3.5);
  let list = await courses.listMyCourses(db, S1);
  assert.equal(list.length, 1);
  assert.deepEqual(
    { code: list[0].code, name: list[0].name, credits: list[0].credits, grade: list[0].grade, source: list[0].source, courseId, catalogActive: list[0].catalogActive, cid: list[0].catalogCourseId },
    { code: "MATH101", name: "Calculus I", credits: 3, grade: 3.5, source: "self-reported", courseId: list[0].courseId, catalogActive: true, cid: "MATH101" },
  );
  const d = (await db.collection("selfReportedCourses").doc(courseId).get()).data();
  assert.equal(d.learnerId, "stu-1");
  assert.equal("name" in d || "credits" in d, false);

  await pick(S1, "MATH101", null, { courseId });
  list = await courses.listMyCourses(db, S1);
  assert.equal(list[0].grade, null);

  await courses.deleteMyCourse(db, S1, { courseId });
  assert.deepEqual(await courses.listMyCourses(db, S1), []);
});

test("a course may have no grade yet (null or omitted)", async () => {
  await courses.saveMyCourse(db, S1, { catalogCourseId: "MATH101", grade: null });
  await courses.saveMyCourse(db, S1, { catalogCourseId: "CS101" });
  assert.deepEqual((await courses.listMyCourses(db, S1)).map((c) => c.grade), [null, null]);
});

test("a student sees only own courses", async () => {
  await pick(S1, "MATH101", 4);
  await pick(S2, "CS101", 2);
  assert.deepEqual((await courses.listMyCourses(db, S1)).map((c) => c.code), ["MATH101"]);
  assert.deepEqual((await courses.listMyCourses(db, S2)).map((c) => c.code), ["CS101"]);
});

test("an active course can be picked; an inactive or missing one cannot", async () => {
  assert.equal(await code(pick(S1, "OLD100", 3)), "failed-precondition");
  assert.equal(await code(pick(S1, "NOPE", 3)), "not-found");
  assert.equal(await code(courses.saveMyCourse(db, S1, { grade: 3 })), "invalid-argument");
  assert.equal(await code(pick(S1, "a/b", 3)), "invalid-argument");
  assert.deepEqual(await courses.listMyCourses(db, S1), []);
});

test("changing a row to another course needs an active target", async () => {
  const { courseId } = await pick(S1, "MATH101", 3);
  assert.equal(await code(pick(S1, "OLD100", 3, { courseId })), "failed-precondition");
  assert.equal(await code(pick(S1, "CS101", 3, { courseId })), null);
  assert.equal((await courses.listMyCourses(db, S1))[0].code, "CS101");
});

test("the grade of a row whose course was deactivated stays editable and the row still lists with catalogActive false", async () => {
  const { courseId } = await pick(S1, "MATH101", 2);
  await db.collection("courseCatalog").doc("MATH101").update({ status: "inactive" });
  assert.equal(await code(pick(S1, "MATH101", 4, { courseId })), null);
  const list = await courses.listMyCourses(db, S1);
  assert.deepEqual([list[0].grade, list[0].catalogActive, list[0].credits], [4, false, 3]);
});

test("picking the same catalog course twice is a conflict (editing the row itself is fine)", async () => {
  const { courseId } = await pick(S1, "MATH101", 3);
  assert.equal(await code(pick(S1, "MATH101", 2)), "failed-precondition");
  const other = (await pick(S1, "CS101", 2)).courseId;
  assert.equal(await code(pick(S1, "MATH101", 2, { courseId: other })), "failed-precondition");
  assert.equal(await code(pick(S1, "MATH101", 1, { courseId })), null);
  assert.equal(await code(pick(S2, "MATH101", 2)), null);
});

test("name, credits, learnerId and source sent by the caller are ignored", async () => {
  const { courseId } = await pick(S1, "MATH101", 4, { name: "Hacked", credits: 1, learnerId: "stu-2", source: "university", code: "X" });
  const d = (await db.collection("selfReportedCourses").doc(courseId).get()).data();
  assert.equal(d.learnerId, "stu-1");
  assert.equal(d.source, "self-reported");
  assert.equal("name" in d || "credits" in d || "code" in d, false);
  const [c] = await courses.listMyCourses(db, S1);
  assert.deepEqual([c.name, c.credits], ["Calculus I", 3]);
});

test("credits and name follow the catalog immediately", async () => {
  await pick(S1, "MATH101", 3);
  await db.collection("courseCatalog").doc("MATH101").update({ credits: 5, name: "Calculus 1" });
  const [c] = await courses.listMyCourses(db, S1);
  assert.deepEqual([c.credits, c.name], [5, "Calculus 1"]);
});

test("legacy rows without catalogCourseId, or pointing at a missing course, are skipped without crashing", async () => {
  await db.collection("selfReportedCourses").add({ learnerId: "stu-1", name: "Old", credits: 3, grade: 2, source: "self-reported" });
  await db.collection("selfReportedCourses").add({ learnerId: "stu-1", catalogCourseId: "GONE", grade: 2, source: "self-reported" });
  await pick(S1, "CS101", 3);
  assert.deepEqual((await courses.listMyCourses(db, S1)).map((c) => c.code), ["CS101"]);
});

test("a student cannot edit or delete another student's course", async () => {
  const { courseId } = await pick(S1, "MATH101", 4);
  assert.equal(await code(pick(S2, "CS101", 0, { courseId })), "permission-denied");
  assert.equal(await code(courses.deleteMyCourse(db, S2, { courseId })), "permission-denied");
  const d = (await db.collection("selfReportedCourses").doc(courseId).get()).data();
  assert.equal(d.catalogCourseId, "MATH101");
  assert.equal(d.learnerId, "stu-1");
});

test("editing or deleting a missing row is not-found", async () => {
  assert.equal(await code(pick(S1, "MATH101", 4, { courseId: "nope" })), "not-found");
  assert.equal(await code(courses.deleteMyCourse(db, S1, { courseId: "nope" })), "not-found");
  assert.equal(await code(courses.deleteMyCourse(db, S1, {})), "invalid-argument");
});

test("only active students may call: advisor, lecturer, admin, disabled, anonymous are denied", async () => {
  for (const uid of ["adv-1", "lec-1", "adm-1", "off-1", "ghost"]) {
    assert.equal(await code(courses.listMyCourses(db, { uid })), "permission-denied", `list ${uid}`);
    assert.equal(await code(pick({ uid }, "MATH101", 4)), "permission-denied", `save ${uid}`);
    assert.equal(await code(courses.deleteMyCourse(db, { uid }, { courseId: "x" })), "permission-denied", `delete ${uid}`);
  }
  assert.equal(await code(courses.listMyCourses(db, null)), "unauthenticated");
  assert.equal(await code(pick(undefined, "MATH101", 4)), "unauthenticated");
});

test("validation: the grade scale", async () => {
  const bad = (grade) => code(pick(S1, "MATH101", grade));
  for (const g of [4.5, 2.7, -1, "A", NaN]) assert.equal(await bad(g), "invalid-argument", `grade ${g}`);
  for (const g of [4, 3.5, 3, 2.5, 2, 1.5, 1, 0]) {
    const { courseId } = await pick(S1, "MATH101", g).catch(async () => ({ courseId: (await courses.listMyCourses(db, S1))[0].courseId }));
    assert.equal(await code(pick(S1, "MATH101", g, { courseId })), null, `grade ${g}`);
  }
});

test("at most 50 courses per student; editing at the cap still works; other students are unaffected", async () => {
  for (let i = 0; i < 50; i++) await db.collection("selfReportedCourses").add({ learnerId: "stu-1", catalogCourseId: `C${i}`, grade: null, source: "self-reported" });
  assert.equal(await code(pick(S1, "MATH101", 4)), "failed-precondition");
  await db.collection("courseCatalog").doc("C0").set({ code: "C0", name: "c0", credits: 1, status: "active" });
  const first = (await db.collection("selfReportedCourses").where("catalogCourseId", "==", "C0").get()).docs[0];
  assert.equal(await code(pick(S1, "C0", 4, { courseId: first.id })), null);
  assert.equal(await code(pick(S2, "MATH101", 4)), null);
});

test("every change writes an append-only audit event with before/after {catalogCourseId, grade}", async () => {
  const { courseId } = await pick(S1, "MATH101", null);
  await pick(S1, "MATH101", 3, { courseId });
  await courses.deleteMyCourse(db, S1, { courseId });
  const ev = (await events()).sort((a, b) => a.at.toMillis() - b.at.toMillis());
  assert.deepEqual(ev.map((e) => [e.type, e.action]), [["course_save", "created"], ["course_save", "updated"], ["course_delete", "deleted"]]);
  assert.ok(ev.every((e) => e.actorId === "stu-1" && e.courseId === courseId));
  assert.equal(ev[0].before, null);
  assert.deepEqual(ev[0].after, { catalogCourseId: "MATH101", grade: null });
  assert.deepEqual(ev[1].before, { catalogCourseId: "MATH101", grade: null });
  assert.deepEqual(ev[1].after, { catalogCourseId: "MATH101", grade: 3 });
  assert.deepEqual(ev[2].before, { catalogCourseId: "MATH101", grade: 3 });
  assert.equal(ev[2].after, null);
});

test("rejected calls write no audit event and change nothing", async () => {
  const { courseId } = await pick(S1, "MATH101", 4);
  const before = (await events()).length;
  await code(pick(S2, "MATH101", 0, { courseId }));
  await code(courses.deleteMyCourse(db, S2, { courseId }));
  await code(pick(S1, "OLD100", 4));
  await code(pick(S1, "MATH101", 4));
  await code(pick(S1, "CS101", 9));
  await code(courses.listMyCourses(db, { uid: "adv-1" }));
  assert.equal((await events()).length, before);
  assert.equal((await db.collection("selfReportedCourses").get()).size, 1);
});

test("self-reported courses and the course catalog never feed the official risk assessment", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "lib", "risk.js"), "utf8");
  assert.equal(src.includes("selfReportedCourses"), false);
  assert.equal(src.includes("courseCatalog"), false);
  assert.equal(src.includes("catalog"), false);
  assert.equal(src.includes("courses"), false);
});
