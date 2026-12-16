// Course chat channels (community chat): one room per active course in courseCatalog.
// A message is visible to the room the moment it is sent (no approval step). Safety comes after:
//   1. before storing: a cheap word filter (lib/blocklist.js) and a send-rate limit
//   2. after storing: the AI check in lib/moderation.js (Firestore trigger in index.js)
//   3. the report button: REPORTS_TO_HIDE different students hide a message at once
//   4. lecturers/admins review everything flagged or reported (needsReview) and hide or restore it
// The older approval flow (lib/chat.js, chatMessages, review queue) is untouched and independent.
//
// Data (collection channelMessages; no client can read or write it, everything goes through here):
//   courseId (courseCatalog id), senderId, senderName, content, status (visible|hidden), sentAt,
//   hiddenAt, reportCount, needsReview, moderation { state: pending|clear|flagged|skipped, category, by, at }
//   channelMessages/{id}/reports/{reporterUid}: one document per reporter (so nobody counts twice)
//   chatRate/{uid}: { windowStart (ms), count }
// Nothing returned to a student ever carries a sender id; the sender name only when the policy
// systemPolicy/current.showSenderName is true (same switch as the approved-message room).
const { HttpsError } = require("firebase-functions/v2/https");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { requireRole } = require("./access");
const { denied, invalid, missing, conflict } = require("./errors");
const { hasBlockedWord } = require("./blocklist");

const REVIEWERS = ["lecturer", "admin"];
const SELF_REVIEW = "ตรวจข้อความที่ตัวเองส่งไม่ได้";
const MAX_CONTENT = 1000;
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 50;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 20;
const REPORTS_TO_HIDE = 3;
const REVIEW_LIST_MAX = 100;

const messages = (db) => db.collection("channelMessages");
const iso = (ts) => (ts ? ts.toDate().toISOString() : null);
// Firestore timestamps have microsecond precision; an ISO string would round it down and the same
// message would come back on the next poll. The cursor keeps seconds and nanoseconds exactly.
const cursorOf = (ts) => `${ts.seconds}:${ts.nanoseconds}`;
function parseCursor(v) {
  const m = typeof v === "string" ? /^(\d{1,12}):(\d{1,9})$/.exec(v) : null;
  return m ? new Timestamp(Number(m[1]), Number(m[2])) : null;
}
// Allowance for clock difference between this server and Firestore when asking "hidden since".
const SINCE_SLACK_MS = 10_000;

function cleanId(v, message) {
  if (typeof v !== "string" || !v.trim()) throw invalid(message);
  return v.trim();
}

function cleanContent(content) {
  if (typeof content !== "string" || !content.trim()) throw invalid("ต้องระบุข้อความ");
  if (content.length > MAX_CONTENT) throw invalid(`ข้อความยาวเกิน ${MAX_CONTENT} ตัวอักษร`);
  return content.trim();
}

function cleanLimit(v) {
  const limit = v ?? DEFAULT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw invalid(`limit ต้องเป็นจำนวนเต็ม 1-${MAX_LIMIT}`);
  return limit;
}

async function readCourse(db, courseId) {
  const snap = await db.collection("courseCatalog").doc(courseId).get();
  if (!snap.exists) throw missing("ไม่พบห้องแชทของรายวิชานี้");
  return snap.data();
}

async function showSenderName(db) {
  const policy = await db.collection("systemPolicy").doc("current").get();
  return policy.exists && policy.data().showSenderName === true;
}

// Student: every active course is a room; the rooms of courses the student picked in the
// Runway Simulator come first. Only a yes/no "mine" leaves this function, never grades.
async function listChannels(db, auth) {
  const { uid } = await requireRole(db, auth, ["student"]);
  const [catalog, mineSnap] = await Promise.all([
    db.collection("courseCatalog").where("status", "==", "active").get(),
    db.collection("selfReportedCourses").where("learnerId", "==", uid).get(),
  ]);
  const mine = new Set(mineSnap.docs.map((d) => d.data().catalogCourseId).filter(Boolean));
  return catalog.docs
    .map((d) => ({ courseId: d.id, code: d.data().code, name: d.data().name, mine: mine.has(d.id) }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || a.code.localeCompare(b.code));
}

// Student: post to a course room. The message is visible immediately; the AI check runs after.
async function sendChannelMessage(db, auth, data, { now = new Date() } = {}) {
  const ctx = await requireRole(db, auth, ["student"]);
  const courseId = cleanId(data?.courseId, "ต้องระบุ courseId");
  const content = cleanContent(data?.content);
  if (hasBlockedWord(content)) throw invalid("ข้อความมีคำที่ไม่เหมาะสม กรุณาแก้ไขก่อนส่ง");
  const course = await readCourse(db, courseId);
  if (course.status !== "active") throw conflict("ห้องแชทของรายวิชานี้ปิดอยู่");

  const ref = messages(db).doc();
  const rateRef = db.collection("chatRate").doc(ctx.uid);
  await db.runTransaction(async (tx) => {
    const rate = await tx.get(rateRef);
    const nowMs = now.getTime();
    const r = rate.exists ? rate.data() : null;
    const fresh = !r || nowMs - r.windowStart >= RATE_WINDOW_MS;
    if (!fresh && r.count >= RATE_MAX) {
      throw new HttpsError("resource-exhausted", "ส่งข้อความเร็วเกินไป กรุณารอสักครู่", { reason: "rate-limited" });
    }
    tx.set(rateRef, fresh ? { windowStart: nowMs, count: 1 } : { windowStart: r.windowStart, count: r.count + 1 });
    tx.create(ref, {
      courseId,
      senderId: ctx.uid,
      senderName: ctx.user.name,
      content,
      status: "visible",
      sentAt: FieldValue.serverTimestamp(),
      hiddenAt: null,
      reportCount: 0,
      needsReview: false,
      moderation: { state: "pending" },
    });
  });
  return { messageId: ref.id };
}

// Student: the visible messages of a room, oldest first.
//   first load      { courseId }                -> the latest `limit` messages
//   polling         { courseId, after, since }  -> messages newer than `after`, plus the ids hidden
//                                                  since `since`, so the page can drop them
// `after` is the `cursor` of the newest message the page has (exact, so nothing is repeated or
// skipped); `since` is the serverTime the previous reply carried. An unusable `after` is treated as
// a first load. serverTime goes back in every reply.
async function listChannelMessages(db, auth, data) {
  const { uid } = await requireRole(db, auth, ["student"]);
  const courseId = cleanId(data?.courseId, "ต้องระบุ courseId");
  const limit = cleanLimit(data?.limit);
  await readCourse(db, courseId);
  const names = await showSenderName(db);
  const serverTime = new Date().toISOString();

  const base = messages(db).where("courseId", "==", courseId).where("status", "==", "visible");
  const shape = (d) => {
    const m = d.data();
    return {
      id: d.id,
      content: m.content,
      sentAt: iso(m.sentAt),
      cursor: cursorOf(m.sentAt),
      mine: m.senderId === uid,
      ...(names ? { senderName: m.senderName } : {}),
    };
  };

  const after = parseCursor(data?.after);
  if (!after) {
    const snap = await base.orderBy("sentAt", "desc").limit(limit).get();
    return { messages: snap.docs.map(shape).reverse(), hiddenIds: [], serverTime };
  }

  const sinceMs = data?.since ? Date.parse(data.since) : NaN;
  const [fresh, hidden] = await Promise.all([
    base.where("sentAt", ">", after).orderBy("sentAt", "asc").limit(limit).get(),
    Number.isFinite(sinceMs)
      ? messages(db).where("courseId", "==", courseId).where("hiddenAt", ">", Timestamp.fromMillis(sinceMs - SINCE_SLACK_MS)).get()
      : Promise.resolve({ docs: [] }),
  ]);
  return {
    messages: fresh.docs.map(shape),
    hiddenIds: hidden.docs.filter((d) => d.data().status === "hidden").map((d) => d.id),
    serverTime,
  };
}

// Student: report someone else's message. Each student counts once per message. Reaching
// REPORTS_TO_HIDE reports hides the message immediately and sends it to the reviewers.
async function reportChannelMessage(db, auth, data) {
  const ctx = await requireRole(db, auth, ["student"]);
  const messageId = cleanId(data?.messageId, "ต้องระบุ messageId");
  const ref = messages(db).doc(messageId);
  const reportRef = ref.collection("reports").doc(ctx.uid);
  return db.runTransaction(async (tx) => {
    const [snap, already] = await Promise.all([tx.get(ref), tx.get(reportRef)]);
    if (!snap.exists) throw missing("ไม่พบข้อความ");
    const m = snap.data();
    if (m.senderId === ctx.uid) throw denied("รายงานข้อความของตัวเองไม่ได้");
    if (m.status !== "visible") throw conflict("ข้อความนี้ไม่แสดงในห้องแล้ว");
    if (already.exists) return { reported: true, hidden: false, alreadyReported: true };
    const count = (m.reportCount ?? 0) + 1;
    const hide = count >= REPORTS_TO_HIDE;
    tx.create(reportRef, { at: FieldValue.serverTimestamp() });
    tx.update(ref, {
      reportCount: count,
      needsReview: true,
      ...(hide ? { status: "hidden", hiddenAt: FieldValue.serverTimestamp() } : {}),
    });
    tx.create(db.collection("auditEvents").doc(), {
      type: hide ? "channel_report_hide" : "channel_report",
      messageId,
      actorId: ctx.uid,
      at: FieldValue.serverTimestamp(),
    });
    return { reported: true, hidden: hide, alreadyReported: false };
  });
}

// Reviewer: messages waiting for a human (flagged by the AI or reported), newest first.
// Reviewers may see the sender name; nobody gets the sender id.
async function listChannelModeration(db, auth) {
  const ctx = await requireRole(db, auth, REVIEWERS);
  const snap = await messages(db).where("needsReview", "==", true).orderBy("sentAt", "desc").limit(REVIEW_LIST_MAX).get();
  const ids = [...new Set(snap.docs.map((d) => d.data().courseId))];
  const courses = new Map();
  if (ids.length > 0) {
    for (const c of await db.getAll(...ids.map((id) => db.collection("courseCatalog").doc(id)))) {
      if (c.exists) courses.set(c.id, c.data());
    }
  }
  return snap.docs.map((d) => {
    const m = d.data();
    const course = courses.get(m.courseId);
    return {
      id: d.id,
      courseId: m.courseId,
      courseCode: course ? course.code : null,
      courseName: course ? course.name : null,
      senderName: m.senderName,
      content: m.content,
      status: m.status,
      sentAt: iso(m.sentAt),
      reportCount: m.reportCount ?? 0,
      category: m.moderation?.category ?? null,
      flaggedBy: m.moderation?.state === "flagged" ? "ai" : null,
      ownMessage: m.senderId === ctx.uid,
    };
  });
}

// Reviewer: close one item. hide = keep it out of the room; restore = (put it back and) keep it
// in the room. Either way it leaves the review list and the decision is audited in the same
// transaction. Reports are reset on restore so the same message needs fresh reporters to be hidden again.
async function reviewChannelMessage(db, auth, data) {
  const ctx = await requireRole(db, auth, REVIEWERS);
  const messageId = cleanId(data?.messageId, "ต้องระบุ messageId");
  if (data?.action !== "hide" && data?.action !== "restore") throw invalid("action ต้องเป็น hide หรือ restore");
  const ref = messages(db).doc(messageId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw missing("ไม่พบข้อความ");
    const m = snap.data();
    if (m.senderId === ctx.uid) throw denied(SELF_REVIEW);
    const hide = data.action === "hide";
    tx.update(ref, {
      status: hide ? "hidden" : "visible",
      needsReview: false,
      ...(hide ? (m.status === "hidden" ? {} : { hiddenAt: FieldValue.serverTimestamp() }) : { reportCount: 0 }),
      reviewedBy: ctx.uid,
      reviewedAt: FieldValue.serverTimestamp(),
    });
    tx.create(db.collection("auditEvents").doc(), {
      type: "channel_review",
      messageId,
      actorId: ctx.uid,
      action: data.action,
      at: FieldValue.serverTimestamp(),
    });
  });
  return { messageId, status: data.action === "hide" ? "hidden" : "visible" };
}

module.exports = {
  listChannels,
  sendChannelMessage,
  listChannelMessages,
  reportChannelMessage,
  listChannelModeration,
  reviewChannelMessage,
  MAX_CONTENT,
  RATE_MAX,
  REPORTS_TO_HIDE,
};
