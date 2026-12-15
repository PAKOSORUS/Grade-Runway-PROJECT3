// Predeploy step for Cloud Functions: copy the shared web modules into functions/lib/shared/.
// Run from the project root by firebase.json (functions.predeploy).
const fs = require("node:fs");
const path = require("node:path");
const { FILES } = require("../functions/lib/shared");

const out = path.join(__dirname, "..", "functions", "lib", "shared");
fs.mkdirSync(out, { recursive: true });
for (const [name, rel] of Object.entries(FILES)) {
  fs.copyFileSync(path.join(__dirname, "..", "web", rel), path.join(out, `${name}.mjs`));
  console.log(`copied web/${rel.replace(/\\/g, "/")} -> functions/lib/shared/${name}.mjs`);
}
