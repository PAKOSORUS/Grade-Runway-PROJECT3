// Course chat rooms page (students only): one room per active course, messages show at once and
// the Backend checks them afterwards (AI, reports, reviewers). The page never touches Firestore;
// it calls the callables in functions/lib/channels.js and polls every few seconds.
// Modes (same as the other pages): default = real project, #emulator = local emulators.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, connectAuthEmulator, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

import { goToLogin } from "../shared/nav.js";
import { enterPage } from "../shared/guard.js";
import { t, getLang, onLangChange } from "../shared/i18n.js";
import { translateBackend } from "../shared/backend-text.js";

const $ = (id) => document.getElementById(id);
const useEmulator =
  new URLSearchParams(location.search).get("emulator") === "1" || location.hash === "#emulator";
const call = {};
const last = { room: false };

function showMessage(text, kind) {
  $("message").textContent = text;
  $("message").className = kind;
  $("message").hidden = !text;
}

const errorText = (err) => translateBackend((err && err.message) || String(err));

function formatTime(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString(getLang() === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
}

function el(tag, text, className) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

// ---- course chat rooms (students only) ----
// One room per active course. A message is visible to the room as soon as it is sent; the
// Backend checks it afterwards (AI, reports, reviewers) and may hide it. The page never reads
// Firestore: it asks listChannelMessages every few seconds, sending the cursor of the newest
// message it has, so an idle room costs two tiny queries. All message text is set with textContent.
const POLL_MS = 5000;
const chan = {
  rooms: [],
  courseId: null,
  msgs: [], // oldest first, what is on screen
  cursor: null, // cursor of the newest message we have
  since: null, // serverTime of the previous reply (for "hidden since")
  reported: new Set(),
  loading: false,
  timer: null,
};

const roomOf = (id) => chan.rooms.find((r) => r.courseId === id);

function renderRooms() {
  const box = $("chanRooms");
  box.replaceChildren();
  if (chan.rooms.length === 0) {
    box.append(el("p", t("chan.noRooms"), "muted"));
    return;
  }
  for (const r of chan.rooms) {
    const b = el("button", undefined, "chan-item");
    b.type = "button";
    b.setAttribute("aria-current", r.courseId === chan.courseId ? "true" : "false");
    const text = el("span", undefined, "chan-text");
    text.append(el("span", r.name, "chan-title"), el("span", r.code, "chan-code"));
    b.append(el("span", r.name.slice(0, 2).toUpperCase(), "chan-avatar"), text);
    if (r.mine) b.append(el("span", t("chan.mine"), "chan-mine"));
    b.addEventListener("click", () => selectRoom(r.courseId));
    box.append(b);
  }
}

function bubble(m) {
  const item = el("div", undefined, m.mine ? "bubble mine" : "bubble");
  const head = el("div", undefined, "head");
  const who = m.mine ? t("chan.me") : m.senderName ?? t("chan.someone");
  head.append(el("strong", who), el("time", formatTime(m.sentAt)));
  if (!m.mine) {
    const done = chan.reported.has(m.id);
    const rep = el("button", done ? t("chan.reported") : t("chan.report"), "report");
    rep.type = "button";
    rep.disabled = done;
    let armed = false;
    rep.addEventListener("click", async () => {
      if (!armed) {
        armed = true;
        rep.textContent = t("chan.reportConfirm");
        setTimeout(() => {
          if (!rep.disabled) {
            armed = false;
            rep.textContent = t("chan.report");
          }
        }, 4000);
        return;
      }
      rep.disabled = true;
      try {
        const res = (await call.reportChannelMessage({ messageId: m.id })).data;
        chan.reported.add(m.id);
        rep.textContent = t("chan.reported");
        setChanStatus(res.hidden ? t("chan.reportHidden") : t("chan.reportThanks"), "ok");
        if (res.hidden) {
          chan.msgs = chan.msgs.filter((x) => x.id !== m.id);
          renderMessages();
        }
      } catch (err) {
        console.error(err);
        rep.disabled = false;
        armed = false;
        rep.textContent = t("chan.report");
        setChanStatus(errorText(err), "error");
      }
    });
    head.append(rep);
  }
  item.append(head, el("p", m.content, "content"));
  return item;
}

function renderMessages() {
  const box = $("chanMessages");
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.replaceChildren();
  if (chan.msgs.length === 0) box.append(el("p", t("chan.empty"), "chan-empty"));
  for (const m of chan.msgs) box.append(bubble(m));
  if (nearBottom) box.scrollTop = box.scrollHeight;
}

function setChanStatus(text, kind) {
  $("chanStatus").textContent = text;
  $("chanStatus").className = `status chan-notice ${kind ?? ""}`;
  $("chanStatus").hidden = !text;
}

// Fold a Backend reply into what is on screen. A reply for a room we have already left is dropped.
function applyRoomReply(courseId, reply, { replace }) {
  if (courseId !== chan.courseId) return;
  if (replace) chan.msgs = [];
  const gone = new Set(reply.hiddenIds);
  const have = new Set(chan.msgs.map((m) => m.id));
  const kept = chan.msgs.filter((m) => !gone.has(m.id));
  const added = reply.messages.filter((m) => !have.has(m.id));
  chan.msgs = kept.concat(added);
  const newest = chan.msgs.at(-1);
  if (newest) chan.cursor = newest.cursor;
  chan.since = reply.serverTime;
  last.room = true;
  // redraw only when something changed, so a half-done "Report" click or the scroll position is left alone
  if (replace || added.length > 0 || kept.length !== have.size) renderMessages();
}

async function pollRoom({ force = false } = {}) {
  const courseId = chan.courseId;
  if (!courseId || chan.loading) return;
  if (!force && (document.hidden || $("chatApp").hidden || $("chatApp").classList.contains("tab-off"))) return;
  chan.loading = true;
  try {
    const first = chan.cursor === null;
    const reply = (await call.listChannelMessages(first ? { courseId } : { courseId, after: chan.cursor, since: chan.since })).data;
    applyRoomReply(courseId, reply, { replace: first });
    $("chanOffline").hidden = true;
  } catch (err) {
    console.error(err);
    if (courseId === chan.courseId) $("chanOffline").hidden = false;
  } finally {
    chan.loading = false;
  }
}

async function selectRoom(courseId) {
  clearInterval(chan.timer);
  chan.courseId = courseId;
  chan.msgs = [];
  chan.cursor = null;
  chan.since = null;
  chan.loading = false;
  setChanStatus("", "");
  const room = roomOf(courseId);
  $("chanName").textContent = room ? room.name : "";
  $("chanCode").textContent = room ? room.code : "";
  $("chanName").className = "";
  $("chanName").removeAttribute("data-i18n");
  $("chanForm").hidden = false;
  renderRooms();
  renderMessages();
  await pollRoom({ force: true });
  const box = $("chanMessages");
  box.scrollTop = box.scrollHeight;
  chan.timer = setInterval(pollRoom, POLL_MS);
}

async function sendChat(e) {
  e.preventDefault();
  const content = $("chanText").value.trim();
  if (!content || !chan.courseId) return;
  $("chanSend").disabled = true;
  setChanStatus("", "");
  try {
    await call.sendChannelMessage({ courseId: chan.courseId, content });
    $("chanText").value = "";
    $("chanText").style.height = "auto";
    await pollRoom({ force: true });
    $("chanMessages").scrollTop = $("chanMessages").scrollHeight;
  } catch (err) {
    console.error(err);
    setChanStatus(t("chan.sendFailed", { message: errorText(err) }), "error");
  } finally {
    $("chanSend").disabled = false;
    $("chanText").focus();
  }
}

// The form is shown to student accounts only (the Backend refuses everyone else too).
async function loadChat(roles) {
  $("chatApp").hidden = true;
  clearInterval(chan.timer);
  if (!roles.includes("student")) return;
  $("chatApp").hidden = false;
  try {
    chan.rooms = (await call.listChannels({})).data;
  } catch (err) {
    console.error(err);
    $("chanRooms").replaceChildren(el("p", t("chat.loadFailed", { message: errorText(err) }), "status error"));
    return;
  }
  renderRooms();
  if (chan.rooms.length > 0) await selectRoom((chan.rooms.find((r) => r.mine) ?? chan.rooms[0]).courseId);
}

onLangChange(() => {
  if (chan.rooms.length > 0) renderRooms();
  if (last.room) renderMessages();
});

async function main() {
  let config;
  if (useEmulator) {
    config = { apiKey: "demo-key", projectId: "demo-grade-runway", appId: "demo" };
  } else {
    try {
      ({ firebaseConfig: config } = await import("../review-queue/firebase-config.js"));
    } catch {
      showMessage(t("common.noConfig"), "error");
      return;
    }
  }
  const app = initializeApp(config);
  const auth = getAuth(app);
  const functions = getFunctions(app);
  if (useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    $("mode").hidden = false;
  }
  for (const name of ["getMyProfile", "listChannels", "listChannelMessages", "sendChannelMessage", "reportChannelMessage"]) {
    call[name] = httpsCallable(functions, name);
  }
  $("chanForm").addEventListener("submit", sendChat);
  // the box grows with the text (up to the CSS max-height) and shrinks back after sending
  const grow = () => {
    const box = $("chanText");
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 140)}px`;
  };
  $("chanText").addEventListener("input", grow);
  $("chanForm").addEventListener("reset", () => setTimeout(grow));
  // Enter sends, Shift+Enter makes a new line
  $("chanText").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("chanForm").requestSubmit();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pollRoom();
  });
  $("logout").addEventListener("click", () => signOut(auth));

  onAuthStateChanged(auth, async (user) => {
    $("chatApp").hidden = true;
    clearInterval(chan.timer);
    if (!user) {
      goToLogin();
      return;
    }
    $("who").hidden = false;
    $("whoText").textContent = user.email ?? user.uid;
    // roles are read from the Backend on every load (never cached)
    const roles = await enterPage({ page: "chat", getProfile: async () => (await call.getMyProfile({})).data, showMessage });
    if (!roles) return;
    showMessage("", "info");
    loadChat(roles);
  });
}

main();
