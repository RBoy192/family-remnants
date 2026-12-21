// Writes src/build-id.js: a short fingerprint of everything in public/site (the add-on scripts, styles and
// dictionaries; the 50 MB OCR bundle is left out). The worker puts it on every /site/ address
// (/site/share.js?v=<id>) and serves those with a one-year cache, so a browser downloads each file once
// and a new deploy changes the address. Runs on every deploy (wrangler.jsonc "build"), also by hand: node tools/stamp.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public/site");
const h = crypto.createHash("sha1");
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = path.join(d, e.name), rel = path.relative(dir, p).split(path.sep).join("/");
    if (rel === "vendor/tesseract") continue;
    if (e.isDirectory()) walk(p);
    else { h.update(rel + "\0"); h.update(fs.readFileSync(p)); }
  }
})(dir);
const id = h.digest("hex").slice(0, 10);
const file = path.join(root, "src/build-id.js");
const text = `// Written by tools/stamp.mjs on every deploy; do not edit.\nexport const BUILD = "${id}";\n`;
if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) fs.writeFileSync(file, text);
console.log("build id", id);
