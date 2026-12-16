// AI review quiz page (students only). The student picks an active course, pastes up to 3000
// characters, and the Backend (callable generateQuiz) asks the AI for 5 questions plus one
// challenge in a single call. Nothing is stored: the quiz, the answers and the score live in
// this page's memory only. The page never touches Firestore. All text is set with textContent.
// Modes (same as the other pages): default = real project, #emulator = local emulators.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, connectAuthEmulator, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

import { goToLogin } from "../shared/nav.js";
import { enterPage } from "../shared/guard.js";
import { t, getLang, onLangChange } from "../shared/i18n.js";
import { translateBackend } from "../shared/backend-text.js";
import { QUIZ_MAX_CONTENT, QUIZ_MIN_CONTENT } from "../shared/ai.js";

const $ = (id) => document.getElementById(id);
const useEmulator =
  new URLSearchParams(location.search).get("emulator") === "1" || location.hash === "#emulator";
const call = {};
const LETTERS = ["A", "B", "C", "D"];
const QUESTIONS = 5;

// In-memory only. picked[i] is the option the student chose for question i (index 5 = challenge).
const state = { quiz: null, picked: [], step: 0, remaining: null, busy: false, status: null };

function showMessage(text, kind) {
  $("message").textContent = text;
  $("message").className = kind;
  $("message").hidden = !text;
}

const errorText = (err) => translateBackend((err && err.message) || String(err));

function el(tag, text, className) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

function setStatus(status) {
  state.status = status;
  const box = $("status");
  box.hidden = !status;
  if (!status) return;
  box.textContent = status.text ?? t(status.key, status.params);
  box.className = status.kind === "error" ? "status error" : "status";
}

function renderSetup() {
  const len = $("content").value.length;
  $("counter").textContent = t("quiz.counter", { n: len, max: QUIZ_MAX_CONTENT });
  $("content").placeholder = t("quiz.contentPlaceholder", { max: QUIZ_MAX_CONTENT });
  $("remaining").textContent = state.remaining === null ? "" : t("quiz.remaining", { n: state.remaining });
  $("generate").disabled = state.busy;
  $("generate").textContent = t(state.busy ? "quiz.generating" : "quiz.generate");
  if (state.status && state.status.key) setStatus(state.status); // re-translate on a language switch
}

// One question card: the 4 options, then the answer with the reasoning once one is picked.
function questionCard(q, index, onAnswered) {
  const frag = document.createDocumentFragment();
  if (q.scenario) {
    frag.append(el("h3", t("quiz.scenario")), el("p", q.scenario, "scenario"));
  }
  frag.append(el("p", q.q, "qtext"));
  const list = el("div", undefined, "opts");
  const feedback = el("div", undefined, "feedback");
  feedback.hidden = true;
  feedback.setAttribute("role", "status");
  const picked = state.picked[index];
  const buttons = q.options.map((text, i) => {
    const b = el("button", undefined, "opt");
    b.type = "button";
    b.setAttribute("aria-label", `${t("quiz.optionLabel", { n: LETTERS[i] })}: ${text}`);
    b.append(el("span", `${LETTERS[i]}.`, "letter"), el("span", text));
    list.append(b);
    return b;
  });
  const reveal = () => {
    const chose = state.picked[index];
    buttons.forEach((b, i) => {
      b.disabled = true;
      if (i === q.answer) b.classList.add("right");
      else if (i === chose) b.classList.add("wrong");
    });
    feedback.hidden = false;
    feedback.replaceChildren(
      el("strong", chose === q.answer ? t("quiz.correct") : t("quiz.wrong", { answer: `${LETTERS[q.answer]}. ${q.options[q.answer]}` })),
      el("strong", t("quiz.explanation")),
      el("span", q.explanation)
    );
  };
  buttons.forEach((b, i) => {
    b.addEventListener("click", () => {
      if (state.picked[index] !== undefined) return;
      state.picked[index] = i;
      reveal();
      onAnswered();
    });
  });
  if (picked !== undefined) reveal();
  frag.append(list, feedback);
  return frag;
}

function actionButton(label, onClick) {
  const b = el("button", label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function renderQuiz() {
  const box = $("quizBox");
  const challengeBox = $("challengeBox");
  const quiz = state.quiz;
  box.hidden = !quiz;
  challengeBox.hidden = !quiz;
  $("setup").hidden = !!quiz;
  if (!quiz) return;

  const inChallenge = state.step >= QUESTIONS;
  const score = quiz.questions.reduce((n, q, i) => n + (state.picked[i] === q.answer ? 1 : 0), 0);

  // the 5 normal questions
  box.replaceChildren();
  if (!inChallenge) {
    const i = state.step;
    const head = el("div", undefined, "qhead");
    head.append(el("span", t("quiz.question", { n: i + 1, total: QUESTIONS })));
    const addNext = () => {
      const next = actionButton(i + 1 < QUESTIONS ? t("quiz.next") : t("quiz.toChallenge"), () => {
        state.step = i + 1;
        renderQuiz();
      });
      next.style.marginTop = "12px";
      box.append(next);
      next.focus();
    };
    box.append(head, questionCard(quiz.questions[i], i, addNext));
    if (state.picked[i] !== undefined) addNext();
  } else {
    box.append(el("p", t("quiz.score", { n: score, total: QUESTIONS }), "score"), el("p", t("quiz.aiBadge"), "note"));
  }

  // the challenge stays locked until the 5 questions are done
  challengeBox.replaceChildren(el("h2", t("quiz.challengeTitle")));
  if (!inChallenge) {
    challengeBox.append(el("p", t("quiz.challengeLocked"), "locked"));
    return;
  }
  const done = state.picked[QUESTIONS] !== undefined;
  challengeBox.append(
    questionCard(quiz.challenge, QUESTIONS, () => {
      renderQuiz();
    })
  );
  const row = el("div", undefined, "row");
  row.append(actionButton(done ? t("quiz.again") : t("quiz.finish"), resetQuiz));
  challengeBox.append(row);
}

function resetQuiz() {
  state.quiz = null;
  state.picked = [];
  state.step = 0;
  setStatus(null);
  renderQuiz();
  renderSetup();
  $("content").focus();
}

function failStatus(err) {
  const code = err?.code;
  const reason = err?.details?.reason;
  if (code === "functions/resource-exhausted") {
    return { key: reason === "call-limited" ? "quiz.callLimited" : "quiz.rateLimited", kind: "error" };
  }
  if (code === "functions/invalid-argument") return { text: errorText(err), kind: "error" };
  return { key: "quiz.failed", kind: "error" };
}

async function generate(event) {
  event.preventDefault();
  if (state.busy) return;
  const content = $("content").value.trim();
  if (content.length < QUIZ_MIN_CONTENT) {
    setStatus({ key: "quiz.tooShort", params: { n: QUIZ_MIN_CONTENT }, kind: "error" });
    return;
  }
  state.busy = true;
  setStatus(null);
  renderSetup();
  try {
    const res = (await call.generateQuiz({ courseId: $("course").value, content, lang: getLang() })).data;
    if (typeof res?.remaining === "number") state.remaining = res.remaining;
    if (res?.status === "ok" && res.quiz) {
      state.quiz = res.quiz;
      state.picked = [];
      state.step = 0;
    } else if (res?.status === "insufficient") {
      setStatus({ key: "quiz.insufficient", kind: "" });
    } else {
      setStatus({ key: "quiz.invalid", kind: "error" });
    }
  } catch (err) {
    console.error(err);
    setStatus(failStatus(err));
  } finally {
    state.busy = false;
    renderSetup();
    renderQuiz();
    if (state.quiz) $("quizBox").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function loadCourses() {
  const rows = (await call.listCourseCatalog({})).data ?? [];
  const select = $("course");
  select.replaceChildren(Object.assign(el("option", t("quiz.coursePlaceholder")), { value: "", disabled: true, selected: true }));
  for (const c of rows) {
    select.append(Object.assign(el("option", `${c.code} — ${c.name}`), { value: c.catalogCourseId }));
  }
  if (rows.length === 0) {
    setStatus({ key: "quiz.noCourses", kind: "" });
    $("generate").disabled = true;
  }
}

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
  for (const name of ["getMyProfile", "listCourseCatalog", "generateQuiz"]) {
    call[name] = httpsCallable(functions, name);
  }
  $("quizForm").addEventListener("submit", generate);
  $("content").addEventListener("input", renderSetup);
  $("logout").addEventListener("click", () => signOut(auth));
  onLangChange(() => {
    renderSetup();
    renderQuiz();
  });

  onAuthStateChanged(auth, async (user) => {
    $("quizApp").hidden = true;
    resetQuiz();
    if (!user) {
      goToLogin();
      return;
    }
    $("who").hidden = false;
    $("whoText").textContent = user.email ?? user.uid;
    // roles are read from the Backend on every load (never cached)
    const roles = await enterPage({ page: "quiz", getProfile: async () => (await call.getMyProfile({})).data, showMessage });
    if (!roles) return;
    showMessage("", "info");
    try {
      await loadCourses();
    } catch (err) {
      console.error(err);
      showMessage(errorText(err), "error");
      return;
    }
    $("quizApp").hidden = false;
    renderSetup();
  });
}

main();
