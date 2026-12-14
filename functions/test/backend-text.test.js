// Every Thai message the Backend (functions/lib) or shared/ai.js can produce must have
// an English translation in web/shared/backend-text.js, or an English page would
// show Thai. This reads the source files, so a new Thai message fails this test
// until a row is added.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.join(__dirname, "..", "..");
const THAI = /[\u0E00-\u0E7F]/;

// String literals ("..." , '...' and `...`) on a source line that contain Thai.
function literals(source) {
  const out = [];
  const re = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
  let m;
  while ((m = re.exec(source))) {
    const text = m[1] ?? m[2] ?? m[3];
    if (text !== undefined && THAI.test(text)) out.push(text);
  }
  return out;
}

// A template literal's ${...} becomes a sample value the template can match.
const sample = (s) => s.replace(/\$\{[^}]*\}/g, "7");

async function load() {
  // backend-text.js imports i18n.js, which is an ES module without a package type.
  const dir = path.join(root, "web", "shared");
  return import(pathToFileURL(path.join(dir, "backend-text.js")).href);
}

const sources = [
  ...fs.readdirSync(path.join(root, "functions", "lib")).filter((f) => f.endsWith(".js")).map((f) => path.join(root, "functions", "lib", f)),
  path.join(root, "web", "shared", "ai.js"),
];

test("every Thai backend/AI message has an English translation", async () => {
  const { BACKEND_TEXT, translateBackend } = await load();
  const { setLang } = await import(pathToFileURL(path.join(root, "web", "shared", "i18n.js")).href);
  setLang("en");
  const missing = [];
  for (const file of sources) {
    let inPrompt = false; // the AI prompts in ai.js are sent to the model, never shown
    for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      if (/^\s*(\/\/|\*)/.test(raw)) continue;
      if (/^const \w*PROMPT\w* =/.test(raw)) inPrompt = true;
      const skip = inPrompt;
      if (inPrompt && /;\s*$/.test(raw)) inPrompt = false;
      if (skip) continue;
      // "text " + VALUE + " more" is one message with a variable part
      const line = raw.replace(/["'`]\s*\+\s*[\w.]+\s*\+\s*["'`]/g, "7");
      for (const lit of literals(line)) {
        const s = sample(lit);
        // a literal may be the first half of "<message>: <first error>"
        if (THAI.test(translateBackend(s)) && THAI.test(translateBackend(s + ": 7"))) missing.push(`${path.basename(file)}: ${lit}`);
      }
    }
  }
  assert.deepStrictEqual(missing, [], "add these to BACKEND_TEXT");
  assert.ok(BACKEND_TEXT.length > 80);
});

test("Thai rows and English rows keep the same {placeholders}, English has no Thai", async () => {
  const { BACKEND_TEXT } = await load();
  const names = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  for (const [th, en] of BACKEND_TEXT) {
    assert.strictEqual(names(th), names(en), th);
    assert.ok(!THAI.test(en), en);
    assert.ok(en.trim().length > 0);
  }
});

test("translates risk reasons, advice and errors (also old records)", async () => {
  const { translateBackend } = await load();
  const { setLang } = await import(pathToFileURL(path.join(root, "web", "shared", "i18n.js")).href);
  setLang("en");
  assert.strictEqual(
    translateBackend("เกรดต่ำ: ผลการเรียนล่าสุด (2025-1) เฉลี่ย 1.5 ต่ำกว่าเกณฑ์ 2"),
    "เกรดต่ำ: Latest grades (2025-1) average 1.5, below the threshold 2"
  );
  assert.strictEqual(translateBackend("grades[3]: ต้องมี learnerId"), "grades[3]: learnerId is required");
  assert.strictEqual(
    translateBackend("เพิ่มการเข้าเรียนให้สม่ำเสมอ และแจ้งครูที่ปรึกษาหากมีอุปสรรคที่ทำให้เข้าเรียนไม่ได้\nจัดตารางส่งงานที่ค้างอยู่ เริ่มจากงานที่ใกล้กำหนดก่อน และขอคำแนะนำหากติดขัด").split("\n").length,
    2
  );
  // text that is data stays as written
  assert.strictEqual(translateBackend("ข้อความของผู้ใช้"), "ข้อความของผู้ใช้");
  setLang("th");
  assert.strictEqual(translateBackend("ไม่พบข้อความ"), "ไม่พบข้อความ");
  setLang("en");
  assert.strictEqual(translateBackend("ไม่พบข้อความ"), "Message not found");
});
