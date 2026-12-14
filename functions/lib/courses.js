// Self-reported courses for the Runway Simulator.
//
// Students type in their own courses (name, credits, grade or "no grade yet")
// until real data arrives from the university. Every row is marked
// source "self-reported" and is UNVERIFIED: it feeds the simulator only and
// must never be read by lib/risk.js (test/courses.test.js checks this).
//
// Student role only, own rows only. Clients never touch the collection
// (firestore.rules: default deny). Each change writes an append-only
// auditEvents record in the same transaction.
const { FieldValue } = require("firebase-admin/firestore");
const { requireRole } = require("./access");
const { denied, invalid, missing, conflict } = require("./errors");

const COLLECTION = "selfReportedCourses";
const SOURCE = "self-reported";
// Approved grade scale 0-4.0 (A=4, B+=3.5, B=3, C+=2.5, C=2, D+=1.5, D=1, F=0).
const GRADE_POINTS = [4, 3.5, 3, 2.5, 2, 1.5, 1, 0];
const MAX_NAME = 100;
const MAX_CREDITS = 12; // sanity cap per course
const MAX_COURSES = 50; // per student

const iso = (ts) => (ts ? ts.toDate().toISOString() : null);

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

// null / undefined = no grade yet.
function cleanGrade(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !GRADE_POINTS.includes(v)) {
    throw invalid(`เกรดต้องเป็นหนึ่งใน ${GRADE_POINTS.join(", ")} หรือยังไม่มีเกรด`);
  }
  return v;
}

const present = (id, d) => ({
  courseId: id,
  name: d.name,
  credits: d.credits,
  grade: d.grade ?? null,
  source: d.source,
  updatedAt: iso(d.updatedAt),
});

const snapshotOf = (d) => ({ name: d.name, credits: d.credits, grade: d.grade ?? null });

function auditEvent(db, tx, event) {
  tx.create(db.collection("auditEvents").doc(), { ...event, at: FieldValue.serverTimestamp() });
}

const requireStudent = (db, auth) => requireRole(db, auth, ["student"]);

async function listMyCourses(db, auth) {
  const { uid } = await requireStudent(db, auth);
  const snap = await db.collection(COLLECTION).where("learnerId", "==", uid).get();
  return snap.docs
    .map((d) => present(d.id, d.data()))
    .sort((a, b) => (a.updatedAt ?? "").localeCompare(b.updatedAt ?? "") || a.name.localeCompare(b.name));
}

// No courseId = new course. With courseId = replace name, credits and grade of
// one of the caller's own courses. learnerId and source are never taken from
// the caller.
async function saveMyCourse(db, auth, data) {
  const { uid } = await requireStudent(db, auth);
  const courseId = data?.courseId;
  if (courseId !== undefined && (typeof courseId !== "string" || !courseId)) throw invalid("รหัสวิชาไม่ถูกต้อง");
  const name = cleanName(data?.name);
  const credits = cleanCredits(data?.credits);
  const grade = cleanGrade(data?.grade);
  const col = db.collection(COLLECTION);

  return db.runTransaction(async (tx) => {
    if (courseId === undefined) {
      const mine = await tx.get(col.where("learnerId", "==", uid));
      if (mine.size >= MAX_COURSES) throw conflict(`บันทึกรายวิชาได้ไม่เกิน ${MAX_COURSES} วิชา`);
      const ref = col.doc();
      tx.create(ref, {
        learnerId: uid,
        name,
        credits,
        grade,
        source: SOURCE,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      auditEvent(db, tx, { type: "course_save", action: "created", actorId: uid, courseId: ref.id, before: null, after: { name, credits, grade } });
      return { courseId: ref.id };
    }

    const ref = col.doc(courseId);
    const snap = await tx.get(ref);
    if (!snap.exists) throw missing("ไม่พบรายวิชา");
    if (snap.data().learnerId !== uid) throw denied();
    tx.update(ref, { name, credits, grade, updatedAt: FieldValue.serverTimestamp() });
    auditEvent(db, tx, {
      type: "course_save", action: "updated", actorId: uid, courseId,
      before: snapshotOf(snap.data()), after: { name, credits, grade },
    });
    return { courseId };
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
