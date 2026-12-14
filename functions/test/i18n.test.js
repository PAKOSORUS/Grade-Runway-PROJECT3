// The Thai and English dictionaries in web/shared/i18n.js must stay in step:
// same keys, no empty values, same {params}. i18n.js is a browser ES module with
// no imports and no DOM access at load, so load it through a data: URL.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "..", "web", "shared", "i18n.js"), "utf8");
const load = () => import("data:text/javascript;charset=utf-8," + encodeURIComponent(src + `\n// ${Math.random()}`));
const params = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("th and en have exactly the same keys", async () => {
  const { DICT } = await load();
  assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.th).sort());
});

test("no translation is empty", async () => {
  const { DICT } = await load();
  for (const lang of Object.keys(DICT)) {
    for (const [key, value] of Object.entries(DICT[lang])) {
      assert.equal(typeof value, "string", `${lang}.${key}`);
      assert.ok(value.trim().length > 0, `${lang}.${key} is empty`);
    }
  }
});

test("each key uses the same {params} in both languages", async () => {
  const { DICT } = await load();
  for (const key of Object.keys(DICT.th)) assert.deepEqual(params(DICT.en[key]), params(DICT.th[key]), key);
});

test("t() defaults to English, switches with setLang, fills params, and shows a missing key as itself", async () => {
  const { t, setLang, getLang } = await load();
  assert.equal(getLang(), "en"); // no localStorage in Node: default
  assert.equal(t("auth.logout"), "Sign out");
  setLang("th");
  assert.equal(t("auth.logout"), "ออกจากระบบ");
  assert.equal(t("guard.denied", { page: "X" }), "ไม่มีสิทธิ์เข้าหน้านี้ กำลังพาไปหน้าXของคุณ…");
  assert.equal(t("no.such.key"), "no.such.key");
  setLang("fr"); // unknown code is ignored
  assert.equal(getLang(), "th");
  setLang("en");
});

test("setLang tells listeners once per change and only the two codes are stored", async () => {
  const { setLang, onLangChange, getLang } = await load();
  const seen = [];
  const off = onLangChange((l) => seen.push(l));
  setLang("th");
  setLang("th");
  setLang("en");
  off();
  setLang("th");
  assert.deepEqual(seen, ["th", "en"]);
  assert.equal(getLang(), "th");
  setLang("en");
});

test("every page label key used by roles.js exists in both dictionaries", async () => {
  const { DICT } = await load();
  const roles = fs.readFileSync(path.join(__dirname, "..", "..", "web", "shared", "roles.js"), "utf8");
  const keys = [...roles.matchAll(/labelKey: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length >= 3);
  for (const k of keys) {
    assert.ok(DICT.th[k] && DICT.en[k], k);
  }
});
