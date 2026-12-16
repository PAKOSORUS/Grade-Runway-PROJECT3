// Review queue (prototype): reviewers sign in, lock a pending message, decide
// (approve / reject with reason) or release the lock. All reads and writes go
// through the Backend callables (functions/lib/chat.js); the page never touches
// Firestore. Message text is user-written, so it is only ever set with textContent.
//
// Modes:
//   default          real project (needs deployed functions and firebase-config.js)
//   #emulator        local Auth + Functions emulators, no firebase-config.js needed
//                    (open http://localhost:3000/#emulator; ?emulator=1 also works when not redirected)

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  connectAuthEmulator,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFunctions,
  connectFunctionsEmulator,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

import { goToLogin } from "../shared/nav.js";
import { enterPage } from "../shared/guard.js";
import { t, getLang, onLangChange } from "../shared/i18n.js";
import { translateBackend } from "../shared/backend-text.js";

// Times already on the page are written again in the new language (nothing else is redrawn,
// so typed reasons, ticked radios and lock tokens are kept).
onLangChange(() => {
  document.querySelectorAll("[data-iso]").forEach((e) => { e.textContent = formatTime(e.dataset.iso); });
});

const messageEl = document.getElementById("message");
const listEl = document.getElementById("list");
const whoEl = document.getElementById("who");

// `npx serve` redirects "/?emulator=1" to "/" and drops the query, so the hash form
// (#emulator) is the one that survives; both are accepted.
const useEmulator =
  new URLSearchParams(location.search).get("emulator") === "1" || location.hash === "#emulator";

// Lock tokens live only in this page's memory (never stored), keyed by message id.
const locks = new Map();
const call = {};

// Text that follows the language switch: data-i18n makes i18n-dom.js update it in place.
function tr(e, key, params) {
  e.dataset.i18n = key;
  if (params) e.dataset.i18nParams = JSON.stringify(params);
  e.textContent = t(key, params);
  return e;
}

function showMessage(text, kind) {
  delete messageEl.dataset.i18n;
  delete messageEl.dataset.i18nParams;
  messageEl.textContent = text;
  messageEl.className = kind;
  messageEl.hidden = false;
}

// Same as showMessage but the line is translated again when the language changes.
function showKey(key, kind) {
  showMessage(t(key), kind);
  messageEl.dataset.i18n = key;
}

function formatTime(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString(getLang() === "th" ? "th-TH" : "en-GB", {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(key, onClick, className) {
  const b = tr(el("button", className), key);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function errorText(err) {
  // Callable errors carry the Backend's Thai message; fall back to the code.
  return translateBackend((err && err.message) || String(err));
}

// Input mistakes found in the page itself: shown in place, nothing is re-rendered
// so what the reviewer already typed or picked is kept.
class InputError extends Error {}

async function run(action, errorBox) {
  errorBox.textContent = "";
  try {
    await action();
  } catch (err) {
    if (err instanceof InputError) {
      errorBox.textContent = translateBackend(err.message);
      return;
    }
    console.error(err);
    // The queue may have changed under us (expired lock, taken by someone else).
    // Refresh first, then show the error in the freshly rendered card.
    const id = errorBox.dataset.id;
    const text = errorText(err);
    try {
      await refresh({ keepMessage: true });
    } catch (refreshErr) {
      console.error(refreshErr);
    }
    const fresh = listEl.querySelector(`[data-error-for="${CSS.escape(id)}"]`);
    if (fresh) fresh.textContent = text;
    else showMessage(text, "error");
  }
}

function decisionForm(item, lock, errorBox) {
  const form = el("div", "panel");
  form.appendChild(tr(el("p", "muted"), "rq.lockedUntil", { time: formatTime(lock.expiresAt) }));

  const group = el("fieldset", "negative");
  group.appendChild(tr(el("legend", ""), "rq.analysis"));
  const radios = {};
  for (const [value, key] of [["false", "rq.notNegative"], ["true", "rq.negative"]]) {
    const wrap = el("label", "radio");
    const r = document.createElement("input");
    r.type = "radio";
    r.name = `neg-${item.id}`;
    r.value = value;
    radios[value] = r;
    wrap.append(r, document.createTextNode(" "), tr(el("span"), key));
    group.appendChild(wrap);
  }
  form.appendChild(group);

  // AI suggestion: only ticks a radio. It never approves/rejects, and its errors stay
  // in this box (not run()), so no refresh happens and the reviewer's radio/reason survive.
  const aiBox = el("div", "ai-box");
  const aiNote = el("p", "ai-note");
  aiNote.setAttribute("role", "status");
  const aiButton = tr(el("button", "secondary"), "rq.aiAnalyze");
  aiButton.type = "button";
  aiButton.addEventListener("click", async () => {
    if (aiButton.disabled) return;
    aiButton.disabled = true;
    tr(aiButton, "rq.analyzing");
    aiNote.className = "ai-note";
    aiNote.replaceChildren();
    try {
      // item.content only — never the sender name.
      const result = (await call.analyzeNegative({ content: item.content ?? "", lang: getLang() })).data.negative;
      if (result === null) {
        aiNote.className = "ai-note ai-error";
        aiNote.textContent = t("rq.aiCantClassify");
      } else {
        radios[String(result)].checked = true;
        const answer = el("strong", "", result ? t("rq.negative") : t("rq.notNegative"));
        aiNote.append(document.createTextNode(t("rq.aiSuggestion")), answer);
      }
    } catch (err) {
      aiNote.className = "ai-note ai-error";
      aiNote.textContent = errorText(err);
      console.error(err);
    } finally {
      aiButton.disabled = false;
      tr(aiButton, "rq.aiAnalyze");
    }
  });
  aiBox.append(aiButton, aiNote);
  form.appendChild(aiBox);

  // AI summary for the reviewer to read before deciding. It never touches the radios or
  // the decision buttons, and errors stay in its own box (not run()), so nothing is
  // refreshed and what the reviewer typed or picked is kept. After a successful call the
  // summary and exactly what was sent are saved through saveAiSummary (needs this lock).
  const sumBox = el("div", "ai-box");
  const sumOut = el("div", "ai-summary");
  sumOut.setAttribute("role", "status");
  const sumButton = tr(el("button", "secondary"), "rq.aiSummarize");
  sumButton.type = "button";

  const showSummary = (s, heading) => {
    sumOut.className = "ai-summary";
    sumOut.replaceChildren(el("p", "ai-note", heading), el("p", "ai-note", t("rq.about", { topic: s.topic })));
    if (s.cautions.length > 0) {
      const ul = el("ul", "ai-cautions");
      for (const c of s.cautions) ul.appendChild(el("li", "", c));
      sumOut.append(el("p", "ai-note", t("rq.cautions")), ul);
    } else {
      sumOut.appendChild(el("p", "ai-note", t("rq.cautionsNone")));
    }
    if (item.previous) {
      const a = s.addressedPreviousReason;
      const text = a === true ? t("rq.addressed") : a === false ? t("rq.notAddressed") : t("rq.addressedUnknown");
      sumOut.appendChild(el("p", "ai-note", t("rq.resubmitLine", { text })));
    }
  };
  // a summary saved earlier (e.g. before a reload) is shown again
  if (item.aiSuggestion) showSummary(item.aiSuggestion, t("rq.summarySavedAt", { time: formatTime(item.aiSuggestionAt) }));

  sumButton.addEventListener("click", async () => {
    if (sumButton.disabled) return;
    sumButton.disabled = true;
    tr(sumButton, "rq.analyzing");
    sumOut.className = "ai-summary";
    sumOut.replaceChildren();
    try {
      // item.content and item.previous (content + reason) only — never the sender name.
      const result = (await call.summarizeMessage({ content: item.content ?? "", previous: item.previous, lang: getLang() })).data;
      if (result.summary) showSummary(result.summary, t("rq.summaryHeading"));
      else {
        sumOut.className = "ai-summary ai-error";
        sumOut.textContent = t("rq.summaryFailed");
      }
      let saveError = null;
      try {
        await call.saveAiSummary({
          messageId: item.id,
          token: lock.token,
          summary: result.summary,
          input: result.input,
          output: result.output,
          model: result.model,
        });
      } catch (err) {
        console.error(err);
        saveError = errorText(err);
      }
      sumOut.appendChild(
        saveError
          ? el("p", "ai-note ai-error", t("rq.saveSummaryFailed", { message: saveError }))
          : el("p", "ai-note muted", t("rq.summarySaved"))
      );
    } catch (err) {
      sumOut.className = "ai-summary ai-error";
      sumOut.textContent = errorText(err);
      console.error(err);
    } finally {
      sumButton.disabled = false;
      tr(sumButton, "rq.aiSummarize");
    }
  });
  sumBox.append(sumButton, sumOut);
  form.appendChild(sumBox);

  const reasonLabel = el("label", "field");
  reasonLabel.appendChild(tr(el("span"), "rq.reason"));
  const reason = document.createElement("textarea");
  reason.rows = 2;
  reasonLabel.appendChild(reason);
  form.appendChild(reasonLabel);

  const decide = (outcome) => () =>
    run(async () => {
      const chosen = radios.true.checked ? true : radios.false.checked ? false : null;
      if (chosen === null) throw new InputError(t("rq.pickFirst"));
      if (outcome === "reject" && !reason.value.trim()) throw new InputError(t("rq.reasonRequired"));
      await call.decideMessage({
        messageId: item.id,
        token: lock.token,
        outcome,
        negative: chosen,
        reason: reason.value.trim(),
      });
      locks.delete(item.id);
      await refresh();
    }, errorBox);

  const actions = el("div", "actions");
  actions.append(
    button("rq.approve", decide("approve"), "ok"),
    button("rq.reject", decide("reject"), "danger"),
    button(
      "rq.unlock",
      () =>
        run(async () => {
          await call.releaseLock({ messageId: item.id });
          locks.delete(item.id);
          await refresh();
        }, errorBox),
      "secondary"
    )
  );
  form.appendChild(actions);
  return form;
}

function render(items) {
  listEl.replaceChildren();
  for (const item of items) {
    const card = el("article", "item");

    const head = el("div", "head");
    const sent = el("span", "muted", formatTime(item.sentAt));
    sent.dataset.iso = item.sentAt ?? "";
    head.append(el("strong", "", item.senderName ?? "-"), sent);
    if (item.resubmitOfId) head.appendChild(tr(el("span", "badge pending"), "rq.resubmitFrom", { id: item.resubmitOfId }));
    card.appendChild(head);

    card.appendChild(el("p", "content", item.content ?? ""));
    card.appendChild(el("div", "id", item.id));

    const errorBox = el("div", "inline-error");
    errorBox.setAttribute("role", "alert");
    errorBox.dataset.id = item.id;
    errorBox.dataset.errorFor = item.id;

    const lock = locks.get(item.id);
    if (item.ownMessage) {
      // the caller sent this message: it is listed but cannot be locked or decided
      const own = button("rq.lock", () => {}, "primary");
      own.disabled = true;
      card.append(own, tr(el("p", "muted"), "rq.own"));
    } else if (lock && item.lockedByMe) {
      card.appendChild(decisionForm(item, lock, errorBox));
    } else {
      if (item.lockedByMe) {
        card.appendChild(
          tr(el("p", "muted"), "rq.lockedByMe", { time: formatTime(item.lockExpiresAt) })
        );
      }
      card.appendChild(
        button(
          item.lockedByMe ? "rq.relock" : "rq.lock",
          () =>
            run(async () => {
              const res = await call.lockMessage({ messageId: item.id });
              locks.set(item.id, { token: res.data.token, expiresAt: res.data.expiresAt });
              await refresh();
            }, errorBox),
          "primary"
        )
      );
    }
    card.appendChild(errorBox);
    listEl.appendChild(card);
  }
}

async function refresh({ keepMessage = false } = {}) {
  const res = await call.listReviewQueue({});
  const items = res.data;
  // Drop tokens for messages that are no longer ours (expired or decided elsewhere).
  const mine = new Set(items.filter((i) => i.lockedByMe).map((i) => i.id));
  for (const id of [...locks.keys()]) if (!mine.has(id)) locks.delete(id);

  if (items.length === 0) {
    listEl.replaceChildren();
    showKey("rq.empty", "info");
    return;
  }
  render(items);
  if (!keepMessage) messageEl.hidden = true;
}

async function loadQueue() {
  showKey("common.loading", "info");
  try {
    await refresh();
  } catch (err) {
    listEl.replaceChildren();
    const denied = err && err.code === "functions/permission-denied";
    showMessage(
      denied
        ? t("rq.denied")
        : t("dash.loadFailed", { message: errorText(err) }),
      "error"
    );
    console.error(err);
  }
}

// ---- course chat moderation: messages the AI flagged or students reported ----
const cmMessageEl = document.getElementById("cmMessage");
const cmListEl = document.getElementById("cmList");

function renderModeration(items) {
  cmListEl.replaceChildren();
  cmMessageEl.hidden = items.length > 0;
  if (items.length === 0) {
    cmMessageEl.dataset.i18n = "cm.empty";
    cmMessageEl.className = "info";
    cmMessageEl.textContent = t("cm.empty");
    return;
  }
  for (const item of items) {
    const card = el("article", "item");
    const head = el("div", "head");
    const sent = el("span", "muted", formatTime(item.sentAt));
    sent.dataset.iso = item.sentAt ?? "";
    const course = item.courseCode ? `${item.courseCode} · ${item.courseName ?? ""}` : "-";
    head.append(el("strong", "", course), sent);
    head.appendChild(tr(el("span", `badge ${item.status === "hidden" ? "hidden" : "visible"}`), item.status === "hidden" ? "cm.hidden" : "cm.visible"));
    if (item.reportCount > 0) head.appendChild(tr(el("span", "badge pending"), "cm.reports", { count: item.reportCount }));
    if (item.flaggedBy === "ai") {
      const cat = item.category ?? "other";
      head.appendChild(tr(el("span", "badge rejected"), "cm.flaggedAi", { category: t(`cm.cat.${cat}`) }));
    }
    card.appendChild(head);
    card.appendChild(tr(el("div", "muted"), "cm.sender", { name: item.senderName ?? "-" }));
    card.appendChild(el("p", "content", item.content ?? ""));
    if (item.category === "self_harm") card.appendChild(tr(el("p", "inline-error"), "cm.cat.self_harm"));

    const errorBox = el("div", "inline-error");
    errorBox.setAttribute("role", "alert");
    if (item.ownMessage) {
      card.appendChild(tr(el("p", "muted"), "cm.own"));
    } else {
      const act = (action) => async () => {
        errorBox.textContent = "";
        try {
          await call.reviewChannelMessage({ messageId: item.id, action });
          await loadModeration();
        } catch (err) {
          console.error(err);
          errorBox.textContent = errorText(err);
        }
      };
      const actions = el("div", "actions");
      if (item.status === "hidden") {
        actions.append(button("cm.restore", act("restore"), "ok"));
        actions.append(button("cm.keepHidden", act("hide"), "secondary"));
      } else {
        actions.append(button("cm.hide", act("hide"), "danger"), button("cm.keep", act("restore"), "secondary"));
      }
      card.appendChild(actions);
    }
    card.appendChild(errorBox);
    cmListEl.appendChild(card);
  }
}

async function loadModeration() {
  try {
    renderModeration((await call.listChannelModeration({})).data);
  } catch (err) {
    console.error(err);
    cmListEl.replaceChildren();
    cmMessageEl.hidden = false;
    delete cmMessageEl.dataset.i18n;
    cmMessageEl.className = "error";
    cmMessageEl.textContent = t("dash.loadFailed", { message: errorText(err) });
  }
}

async function main() {
  let config;
  if (useEmulator) {
    // Demo project id: nothing here can reach the real project.
    config = { apiKey: "demo-key", projectId: "demo-grade-runway", appId: "demo" };
  } else {
    try {
      ({ firebaseConfig: config } = await import("./firebase-config.js"));
    } catch {
      showMessage(t("rq.noConfig"), "error");
      return;
    }
  }

  const app = initializeApp(config);
  const auth = getAuth(app);
  const functions = getFunctions(app);
  if (useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    document.getElementById("mode").hidden = false;
  }
  for (const name of ["listReviewQueue", "lockMessage", "decideMessage", "releaseLock", "saveAiSummary", "analyzeNegative", "summarizeMessage", "getMyProfile", "listChannelModeration", "reviewChannelMessage"]) {
    call[name] = httpsCallable(functions, name);
  }

  document.getElementById("logout").addEventListener("click", () => signOut(auth));

  onAuthStateChanged(auth, async (user) => {
    locks.clear();
    listEl.replaceChildren();
    if (!user) {
      goToLogin();
      return;
    }
    whoEl.hidden = false;
    document.getElementById("whoText").textContent = user.email ?? user.uid;
    // roles are read from the Backend on every load (never cached): lecturer or admin
    const roles = await enterPage({ page: "review-queue", getProfile: async () => (await call.getMyProfile({})).data, showMessage });
    if (roles) {
      loadQueue();
      loadModeration();
    }
  });
}

main();
