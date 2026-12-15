// Central course catalog (Admin managed). Runs against the Firestore emulator: npm test.
const test = require("node:test");
const assert = require("node:assert/strict");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const catalog = require("../lib/catalog");
const history = require("../lib/history");

if (getApps().length === 0) initializeApp({ projectId: "demo-grade-runway" });
const db = getFirestore();
const code = (p) => p.then(() => null, (e) => e.code);

const ADMIN = { uid: "adm-1" };
const STUDENT = { uid: "stu-1" };

async function clear(name) {
  const snap = await db.collection(name).get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
}

test.beforeEach(async () => {
  for (const c of ["users", "courseCatalog", "configChangeAudits"]) await clear(c);
  const users = {
    "stu-1": { status: "active", roles: ["student"] },
    "adv-1": { status: "active", roles: ["advisor"] },
    "lec-1": { status: "active", roles: ["lecturer"] },
    "adm-1": { status: "active", roles: ["admin"] },
    "off-adm": { status: "disabled", roles: ["admin"] },
  };
  for (const [id, u] of Object.entries(users)) await db.collection("users").doc(id).set({ name: id, ...u });
});

const audits = async () => (await db.collection("configChangeAudits").get()).docs.map((d) => d.data());

test("admin creates (code normalized, active), edits name/credits, deactivates and reactivates", async () => {
  const { catalogCourseId } = await catalog.saveCatalogCourse(db, ADMIN, { code: " math-101 ", name: " Calculus I ", credits: 3 });
  assert.equal(catalogCourseId, "MATH-101");
  let d = (await db.collection("courseCatalog").doc("MATH-101").get()).data();
  assert.deepEqual([d.code, d.name, d.credits, d.status], ["MATH-101", "Calculus I", 3, "active"]);

  await catalog.saveCatalogCourse(db, ADMIN, { catalogCourseId, name: "Calculus 1", credits: 4 });
  d = (await db.collection("courseCatalog").doc("MATH-101").get()).data();
  assert.deepEqual([d.name, d.credits], ["Calculus 1", 4]);

  await catalog.setCatalogCourseStatus(db, ADMIN, { catalogCourseId, status: "inactive" });
  assert.equal((await db.collection("courseCatalog").doc("MATH-101").get()).data().status, "inactive");
  await catalog.setCatalogCourseStatus(db, ADMIN, { catalogCourseId, status: "active" });
  assert.equal((await db.collection("courseCatalog").doc("MATH-101").get()).data().status, "active");
});

test("duplicate code (any case) is a conflict; the code cannot be changed", async () => {
  await catalog.saveCatalogCourse(db, ADMIN, { code: "CS101", name: "A", credits: 3 });
  assert.equal(await code(catalog.saveCatalogCourse(db, ADMIN, { code: "cs101", name: "B", credits: 2 })), "failed-precondition");
  assert.equal(await code(catalog.saveCatalogCourse(db, ADMIN, { catalogCourseId: "CS101", code: "CS102", name: "A", credits: 3 })), "invalid-argument");
  assert.equal(await code(catalog.saveCatalogCourse(db, ADMIN, { catalogCourseId: "CS101", code: "cs101", name: "A2", credits: 3 })), null);
  assert.equal(await code(catalog.saveCatalogCourse(db, ADMIN, { catalogCourseId: "NOPE", name: "A", credits: 3 })), "not-found");
});

test("validation of code, name and credits", async () => {
  const bad = (data) => code(catalog.saveCatalogCourse(db, ADMIN, data));
  assert.equal(await bad({ code: "", name: "A", credits: 3 }), "invalid-argument");
  assert.equal(await bad({ code: "A B", name: "A", credits: 3 }), "invalid-argument");
  assert.equal(await bad({ code: "A/B", name: "A", credits: 3 }), "invalid-argument");
  assert.equal(await bad({ code: "ก101", name: "A", credits: 3 }), "invalid-argument");
  assert.equal(await bad({ code: "X".repeat(21), name: "A", credits: 3 }), "invalid-argument");
  assert.equal(await bad({ name: "A", credits: 3 }), "invalid-argument");
  assert.equal(await bad({ code: "A1", name: "", credits: 3 }), "invalid-argument");
  assert.equal(await bad({ code: "A1", name: "x".repeat(101), credits: 3 }), "invalid-argument");
  assert.equal(await bad({ code: "A1", name: "A", credits: 0 }), "invalid-argument");
  assert.equal(await bad({ code: "A1", name: "A", credits: 12.5 }), "invalid-argument");
  assert.equal(await bad({ code: "A1", name: "A", credits: "3" }), "invalid-argument");
  assert.equal(await code(catalog.setCatalogCourseStatus(db, ADMIN, { catalogCourseId: "A1", status: "gone" })), "invalid-argument");
  assert.equal(await bad({ code: "X".repeat(20), name: "x".repeat(100), credits: 12 }), null);
  assert.equal(await bad({ code: "A-1", name: "ok", credits: 0.5 }), null);
});

test("at most 2000 courses", async () => {
  const batch = db.batch();
  for (let i = 0; i < 2000; i++) batch.set(db.collection("courseCatalog").doc(`C${i}`), { code: `C${i}`, name: "n", credits: 1, status: "active" });
  await batch.commit();
  assert.equal(await code(catalog.saveCatalogCourse(db, ADMIN, { code: "EXTRA", name: "n", credits: 1 })), "failed-precondition");
});

test("only an active admin may write; student, advisor, lecturer, disabled, unknown and anonymous are denied", async () => {
  await catalog.saveCatalogCourse(db, ADMIN, { code: "CS101", name: "A", credits: 3 });
  for (const uid of ["stu-1", "adv-1", "lec-1", "off-adm", "ghost"]) {
    assert.equal(await code(catalog.saveCatalogCourse(db, { uid }, { code: "NEW1", name: "A", credits: 3 })), "permission-denied", uid);
    assert.equal(await code(catalog.saveCatalogCourse(db, { uid }, { catalogCourseId: "CS101", name: "Z", credits: 1 })), "permission-denied", uid);
    assert.equal(await code(catalog.setCatalogCourseStatus(db, { uid }, { catalogCourseId: "CS101", status: "inactive" })), "permission-denied", uid);
  }
  assert.equal(await code(catalog.saveCatalogCourse(db, null, { code: "NEW1", name: "A", credits: 3 })), "unauthenticated");
  assert.equal(await code(catalog.setCatalogCourseStatus(db, undefined, { catalogCourseId: "CS101", status: "inactive" })), "unauthenticated");
  const d = (await db.collection("courseCatalog").doc("CS101").get()).data();
  assert.deepEqual([d.name, d.status], ["A", "active"]);
  assert.equal((await db.collection("courseCatalog").doc("NEW1").get()).exists, false);
});

test("list: student sees only active courses with the four fields; admin sees all with status; others denied", async () => {
  await catalog.saveCatalogCourse(db, ADMIN, { code: "B2", name: "Second", credits: 2 });
  await catalog.saveCatalogCourse(db, ADMIN, { code: "A1", name: "First", credits: 3 });
  await catalog.saveCatalogCourse(db, ADMIN, { code: "C3", name: "Off", credits: 1 });
  await catalog.setCatalogCourseStatus(db, ADMIN, { catalogCourseId: "C3", status: "inactive" });

  const s = await catalog.listCourseCatalog(db, STUDENT);
  assert.deepEqual(s, [
    { catalogCourseId: "A1", code: "A1", name: "First", credits: 3 },
    { catalogCourseId: "B2", code: "B2", name: "Second", credits: 2 },
  ]);
  const a = await catalog.listCourseCatalog(db, ADMIN);
  assert.deepEqual(a.map((c) => [c.code, c.status]), [["A1", "active"], ["B2", "active"], ["C3", "inactive"]]);
  assert.ok(a.every((c) => "updatedAt" in c));
  for (const uid of ["adv-1", "lec-1", "off-adm", "ghost"]) {
    assert.equal(await code(catalog.listCourseCatalog(db, { uid })), "permission-denied", uid);
  }
  assert.equal(await code(catalog.listCourseCatalog(db, null)), "unauthenticated");
});

test("every change writes a configChangeAudits record (category courseCatalog) with before/after", async () => {
  await catalog.saveCatalogCourse(db, ADMIN, { code: "CS101", name: "A", credits: 3 });
  await catalog.saveCatalogCourse(db, ADMIN, { catalogCourseId: "CS101", name: "B", credits: 4 });
  await catalog.setCatalogCourseStatus(db, ADMIN, { catalogCourseId: "CS101", status: "inactive" });
  await catalog.setCatalogCourseStatus(db, ADMIN, { catalogCourseId: "CS101", status: "active" });
  const rows = (await history.listChangeAudits(db, ADMIN, { category: "courseCatalog" })).reverse();
  assert.deepEqual(rows.map((r) => r.action), ["created", "updated", "deactivated", "activated"]);
  assert.ok(rows.every((r) => r.targetId === "CS101" && r.actorId === "adm-1" && r.category === "courseCatalog"));
  assert.equal(rows[0].before, null);
  assert.equal(rows[0].after.name, "A");
  assert.deepEqual([rows[1].before.name, rows[1].after.name, rows[1].after.credits], ["A", "B", 4]);
  assert.deepEqual([rows[2].before.status, rows[2].after.status], ["active", "inactive"]);
});

test("rejected calls and no-op saves write no audit and change nothing", async () => {
  await catalog.saveCatalogCourse(db, ADMIN, { code: "CS101", name: "A", credits: 3 });
  const before = (await audits()).length;
  await code(catalog.saveCatalogCourse(db, STUDENT, { code: "X1", name: "A", credits: 3 }));
  await code(catalog.saveCatalogCourse(db, ADMIN, { code: "CS101", name: "dup", credits: 3 }));
  await code(catalog.saveCatalogCourse(db, ADMIN, { code: "X1", name: "", credits: 3 }));
  await code(catalog.setCatalogCourseStatus(db, STUDENT, { catalogCourseId: "CS101", status: "inactive" }));
  await catalog.saveCatalogCourse(db, ADMIN, { catalogCourseId: "CS101", name: "A", credits: 3 });
  await catalog.setCatalogCourseStatus(db, ADMIN, { catalogCourseId: "CS101", status: "active" });
  assert.equal((await audits()).length, before);
  assert.equal((await db.collection("courseCatalog").doc("CS101").get()).data().name, "A");
});
