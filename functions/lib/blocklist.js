// Cheap rule-based filter that runs BEFORE a channel message is stored (no AI call, no cost).
// It only catches obvious abusive words; everything subtler is left to the AI check that runs
// after the message is posted (lib/moderation.js) and to the report button.
//
// The word list is a short starter list in blocklist-words.json (kept out of the .js files so
// the Thai-message translation test does not treat the words as user-facing text). Edit that file
// to tune it. Words are matched on the text with spaces, punctuation and zero-width characters
// removed, so "f u c k" is caught. Keep every entry long or distinctive enough not to sit inside
// an ordinary word: a short Thai entry can appear inside a common word and block honest messages.
const WORDS = require("./blocklist-words.json");

const strip = (s) =>
  String(s)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");

const NEEDLES = WORDS.map(strip).filter(Boolean);

function hasBlockedWord(text) {
  const t = strip(text);
  return NEEDLES.some((w) => t.includes(w));
}

module.exports = { hasBlockedWord };
