// Central course catalog for the Runway Simulator (REQ-08 course catalog).
//
// Admin maintains the list; students pick from it. Courses are never deleted,
// only set inactive (inactive courses leave the student dropdown but rows that
// already reference them keep working). The document id is the normalized
// course code, so a duplicate code is impossible inside a transaction.
// lib/risk.js must never read this collection (test/courses.test.js checks).
const { FieldValue } = require("firebase-admin/firestore");
const { requireRole, requireAdmin } = require("./access");
const { recordChange } = require("./audit");
const { invalid, missing, conflict } = require("./errors");

const COLLECTION = "courseCatalog";
const CATEGORY = "courseCatalog";
const STATUSES = ["active", "inactive"];
const MAX_CODE = 20;
const MAX_NAME = 100;
const MAX_CREDITS = 12;
const MAX_COURSES = 2000;
const CODE_PATTERN = /^[A-Z0-9-]+$/;

const iso = (ts) => (ts ? ts.toDate().toISOString() : null);

function normalizeCode(v) {
  if (typeof v !== "string" || !v.trim()) throw invalid("ต้องระบุรหัสวิชา");
  const code = v.trim().toUpperCase();
  if (code.length > MAX_CODE || !CODE_PATTERN.test(code)) {
    throw invalid(`รหัสวิชาต้องยาว 1-${MAX_CODE} ตัวอักษร และใช้ได้เฉพาะ A-Z 0-9 และ -`);
  }
  return code;
}

function cleanName(v) {
  if (typeof v !== "string" || !v.trim()) throw invalid("ต้องระบุชื่อวิชา");
  if (v.trim().length > MAX_NAME) throw invalid(`ชื่อวิชายาวเกิน ${MAX_NAME} ตัวอักษร`);
  return v.trim();
}

function cleanCredits(v) {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0 || v > MAX_CREDITS) {
    throw invalid(`หน่วยกิตต้องเป็นตัวเลขมากกว่า 0 และไม่เกิน ${MAX_CREDITS}`);
  }
  return v;
}

const forAdmin = (id, d) => ({
  catalogCourseId: id,
  code: d.code,
  name: d.name,
  credits: d.credits,
  status: d.status,
  updatedAt: iso(d.updatedAt),
});

const forStudent = (id, d) => ({ catalogCourseId: id, code: d.code, name: d.name, credits: d.credits });

const snapshotOf = (d) => ({ code: d.code, name: d.name, credits: d.credits, status: d.status });

async function listCourseCatalog(db, auth) {
  const { user } = await requireRole(db, auth, ["student", "admin"]);
  const isAdmin = Array.isArray(user.roles) && user.roles.includes("admin");
  const snap = isAdmin
    ? await db.collection(COLLECTION).get()
    : await db.collection(COLLECTION).where("status", "==", "active").get();
  return snap.docs
    .map((d) => (isAdmin ? forAdmin(d.id, d.data()) : forStudent(d.id, d.data())))
    .sort((a, b) => a.code.localeCompare(b.code));
}

// No catalogCourseId = create (status starts active). With catalogCourseId =
// change name and credits only; the code can never change.
async function saveCatalogCourse(db, auth, data) {
  const { uid } = await requireAdmin(db, auth);
  const id = data?.catalogCourseId;
  if (id !== undefined && (typeof id !== "string" || !id)) throw invalid("รหัสอ้างอิงรายวิชาไม่ถูกต้อง");
  const name = cleanName(data?.name);
  const credits = cleanCredits(data?.credits);
  const col = db.collection(COLLECTION);

  if (id === undefined) {
    const code = normalizeCode(data?.code);
    return db.runTransaction(async (tx) => {
      const ref = col.doc(code);
      const existing = await tx.get(ref);
      if (existing.exists) throw conflict("รหัสวิชานี้มีอยู่ในรายการแล้ว");
      const count = await tx.get(col.count());
      if (count.data().count >= MAX_COURSES) throw conflict(`รายการวิชากลางมีได้ไม่เกิน ${MAX_COURSES} วิชา`);
      const doc = { code, name, credits, status: "active" };
      tx.create(ref, { ...doc, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      recordChange(db, tx, { category: CATEGORY, action: "created", targetId: code, actorId: uid, before: null, after: doc });
      return { catalogCourseId: code };
    });
  }

  if (data.code !== undefined && normalizeCode(data.code) !== id) throw invalid("แก้ไขรหัสวิชาไม่ได้");
  return db.runTransaction(async (tx) => {
    const ref = col.doc(id);
    const snap = await tx.get(ref);
    if (!snap.exists) throw missing("ไม่พบรายวิชาในรายการกลาง");
    const before = snapshotOf(snap.data());
    const after = { ...before, name, credits };
    if (before.name === name && before.credits === credits) return { catalogCourseId: id };
    tx.update(ref, { name, credits, updatedAt: FieldValue.serverTimestamp() });
    recordChange(db, tx, { category: CATEGORY, action: "updated", targetId: id, actorId: uid, before, after });
    return { catalogCourseId: id };
  });
}

async function setCatalogCourseStatus(db, auth, data) {
  const { uid } = await requireAdmin(db, auth);
  const id = data?.catalogCourseId;
  if (typeof id !== "string" || !id) throw invalid("ต้องระบุรายวิชา");
  if (!STATUSES.includes(data?.status)) throw invalid("สถานะต้องเป็น active หรือ inactive");
  const ref = db.collection(COLLECTION).doc(id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw missing("ไม่พบรายวิชาในรายการกลาง");
    const before = snapshotOf(snap.data());
    if (before.status === data.status) return { catalogCourseId: id, status: data.status };
    tx.update(ref, { status: data.status, updatedAt: FieldValue.serverTimestamp() });
    recordChange(db, tx, {
      category: CATEGORY,
      action: data.status === "inactive" ? "deactivated" : "activated",
      targetId: id,
      actorId: uid,
      before,
      after: { ...before, status: data.status },
    });
    return { catalogCourseId: id, status: data.status };
  });
}

module.exports = { COLLECTION, CATEGORY, listCourseCatalog, saveCatalogCourse, setCatalogCourseStatus };
