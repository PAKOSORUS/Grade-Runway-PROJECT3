// Loads the pure ES modules that the pages and the Backend share, so there is one
// definition of each (the simulator's rules, the AI prompts and parsers).
// Source of truth: web/. Firebase deploys only functions/, so scripts/copy-shared.js
// copies them into lib/shared/*.mjs on predeploy (git-ignored). In the repo (tests,
// emulator) the web/ file is used directly, so a stale copy can never be picked up.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const FILES = {
  simulator: path.join("dashboard", "simulator.js"),
  ai: path.join("shared", "ai.js"),
};
const cache = new Map();

function load(name) {
  if (!FILES[name]) throw new Error(`unknown shared module ${name}`);
  if (!cache.has(name)) {
    const inRepo = path.join(__dirname, "..", "..", "web", FILES[name]);
    const copy = path.join(__dirname, "shared", `${name}.mjs`);
    cache.set(name, import(pathToFileURL(fs.existsSync(inRepo) ? inRepo : copy).href));
  }
  return cache.get(name);
}

module.exports = { load, FILES };
