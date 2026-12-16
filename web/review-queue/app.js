// Course chat moderation (reviewers): messages the AI flagged or students reported in the course
// chat rooms. Reviewers hide or restore them. All reads and writes go through the Backend callables
// (functions/lib/channels.js); the page never touches Firestore. Message text is user-written,
// so it is only ever set with textContent.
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

// Times already on the page are written again in the new language (nothing else is redrawn).
onLangChange(() => {
  document.querySelectorAll("[data-iso]").forEach((e) => { e.textContent = formatTime(e.dataset.iso); });
});

const messageEl = document.getElementById("message");
const whoEl = document.getElementById("who");

// `npx serve` redirects "/?emulator=1" to "/" and drops the query, so the hash form
// (#emulator) is the one that survives; both are accepted.
const useEmulator =
  new URLSearchParams(location.search).get("emulator") === "1" || location.hash === "#emulator";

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
  for (const name of ["getMyProfile", "listChannelModeration", "reviewChannelMessage"]) {
    call[name] = httpsCallable(functions, name);
  }

  document.getElementById("logout").addEventListener("click", () => signOut(auth));

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      goToLogin();
      return;
    }
    whoEl.hidden = false;
    document.getElementById("whoText").textContent = user.email ?? user.uid;
    // roles are read from the Backend on every load (never cached): lecturer or admin
    const roles = await enterPage({ page: "review-queue", getProfile: async () => (await call.getMyProfile({})).data, showMessage });
    if (roles) {
      messageEl.hidden = true;
      loadModeration();
    }
  });
}

main();
