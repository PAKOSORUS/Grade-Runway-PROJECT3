// Self-reported courses for the Runway Simulator.
//
// Students pick a course from the central catalog (lib/catalog.js) and enter
// only the grade (or "no grade yet"). Name and credits always come from the
// catalog, never from the caller; a row stores just catalogCourseId + grade.
// Every row is marked source "self-reported" and is UNVERIFIED: it feeds the
// simulator only and must never be read by lib/risk.js (test/courses.test.js
// checks this for selfReportedCourses and courseCatalog).
//
// Student role only, own rows only. One row per catalog course per student.
// Inactive catalog courses cannot be newly picked, but existing rows keep
// working and their grade stays editable. Clients never touch the collection
// (firestore.rules: default deny). Each change writes an append-only
// auditEvents record in the same transaction.
const { FieldValue } = require("firebase-admin/firestore");
const { requireRole } = require("./access");
const { denied, invalid, missing, conflict } = require("./errors");
const { COLLECTION: CATALOG } = require("./catalog");

const COLLECTION = "selfReportedCourses";
const SOURCE = "self-reported";
// Approved grade scale 0-4.0 (A=4, B+=3.5, B=3, C+=2.5, C=2, D+=1.5, D=1, F=0).
const GRADE_POINTS = [4, 3.5, 3, 2.5, 2, 1.5, 1, 0];
const MAX_COURSES = 50; // per student

const iso = (ts) => (ts ? ts.toDate().toISOString() : null);

// null / undefined = no grade yet.
function cleanGrade(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !GRADE_POINTS.includes(v)) {
    throw invalid(`เกรดต้องเป็นหนึ่งใน ${GRADE_POINTS.join(", ")} หรือยังไม่มีเกรด`);
  }
  return v;
}

const snapshotOf = (d) => ({ catalogCourseId: d.catalogCourseId ?? null, grade: d.grade ?? null });

function auditEvent(db, tx, event) {
  tx.create(db.collection("auditEvents").doc(), { ...event, at: FieldValue.serverTimestamp() });
}

const requireStudent = (db, auth) => requireRole(db, auth, ["student"]);

// Rows without a catalogCourseId (old free-text rows) or whose catalog course
// is gone are skipped.
async function listMyCourses(db, auth) {
  const { uid } = await requireStudent(db, auth);
  const snap = await db.collection(COLLECTION).where("learnerId", "==", uid).get();
  const rows = snap.docs.filter((d) => typeof d.data().catalogCourseId === "string" && d.data().catalogCourseId);
  const catalog = await Promise.all(rows.map((d) => db.collection(CATALOG).doc(d.data().catalogCourseId).get()));
  const out = [];
  rows.forEach((d, i) => {
    const c = catalog[i];
    if (!c.exists) return;
    const x = d.data();
    const cd = c.data();
    out.push({
      courseId: d.id,
      catalogCourseId: c.id,
      code: cd.code,
      name: cd.name,
      credits: cd.credits,
      grade: x.grade ?? null,
      catalogActive: cd.status === "active",
      source: x.source,
      updatedAt: iso(x.updatedAt),
    });
  });
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

// No courseId = new row. With courseId = change the grade (and optionally the
// catalog course) of one of the caller's own rows. learnerId and source are
// never taken from the caller; name/credits sent by the caller are ignored.
async function saveMyCourse(db, auth, data) {
  const { uid } = await requireStudent(db, auth);
  const courseId = data?.courseId;
  if (courseId !== undefined && (typeof courseId !== "string" || !courseId)) throw invalid("รหัสแถวรายวิชาไม่ถูกต้อง");
  const catalogCourseId = data?.catalogCourseId;
  if (typeof catalogCourseId !== "string" || !catalogCourseId.trim() || catalogCourseId.includes("/")) {
    throw invalid("ต้องเลือกรายวิชา");
  }
  const grade = cleanGrade(data?.grade);
  const col = db.collection(COLLECTION);
  const catRef = db.collection(CATALOG).doc(catalogCourseId);

  return db.runTransaction(async (tx) => {
    const mine = await tx.get(col.where("learnerId", "==", uid));
    const cat = await tx.get(catRef);
    const ref = courseId === undefined ? col.doc() : col.doc(courseId);
    let old = null;
    if (courseId !== undefined) {
      const snap = await tx.get(ref);
      if (!snap.exists) throw missing("ไม่พบรายวิชา");
      if (snap.data().learnerId !== uid) throw denied();
      old = snap.data();
    }
    if (mine.docs.some((d) => d.id !== ref.id && d.data().catalogCourseId === catalogCourseId)) {
      throw conflict("เลือกรายวิชานี้ไปแล้ว");
    }
    // The target course must exist and be active unless the row already points at it (grade-only edit).
    if (!old || old.catalogCourseId !== catalogCourseId) {
      if (!cat.exists) throw missing("ไม่พบรายวิชาในรายการกลาง");
      if (cat.data().status !== "active") throw conflict("รายวิชานี้ถูกปิดใช้งาน");
    }
    if (old === null) {
      if (mine.size >= MAX_COURSES) throw conflict(`บันทึกรายวิชาได้ไม่เกิน ${MAX_COURSES} วิชา`);
      tx.create(ref, {
        learnerId: uid,
        catalogCourseId,
        grade,
        source: SOURCE,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      auditEvent(db, tx, { type: "course_save", action: "created", actorId: uid, courseId: ref.id, before: null, after: { catalogCourseId, grade } });
    } else {
      tx.update(ref, { catalogCourseId, grade, updatedAt: FieldValue.serverTimestamp() });
      auditEvent(db, tx, {
        type: "course_save", action: "updated", actorId: uid, courseId: ref.id,
        before: snapshotOf(old), after: { catalogCourseId, grade },
      });
    }
    return { courseId: ref.id };
  });
}

async function deleteMyCourse(db, auth, data) {
  const { uid } = await requireStudent(db, auth);
  const courseId = data?.courseId;
  if (typeof courseId !== "string" || !courseId) throw invalid("ต้องระบุรหัสวิชา");
  const ref = db.collection(COLLECTION).doc(courseId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw missing("ไม่พบรายวิชา");
    if (snap.data().learnerId !== uid) throw denied();
    tx.delete(ref);
    auditEvent(db, tx, {
      type: "course_delete", action: "deleted", actorId: uid, courseId,
      before: snapshotOf(snap.data()), after: null,
    });
    return { result: "deleted" };
  });
}

module.exports = { COLLECTION, GRADE_POINTS, listMyCourses, saveMyCourse, deleteMyCourse };
