// Fingerprints used to give files a one-year cache under a new address on every change (see tools/stamp.mjs, tools/build-page.mjs).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public/site");
// the add-on files: everything in public/site except the 50 MB OCR bundle and the tree page's own script (it has its own id)
export function buildId() {
  const h = crypto.createHash("sha1");
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name), rel = path.relative(dir, p).split(path.sep).join("/");
      if (rel === "vendor/tesseract" || rel === "tree.js") continue;
      if (e.isDirectory()) walk(p);
      else { h.update(rel + "\0"); h.update(fs.readFileSync(p)); }
    }
  })(dir);
  return h.digest("hex").slice(0, 10);
}
// the tree page's script (public/site/tree.js, written by tools/build-page.mjs)
export function treeId() {
  const f = path.join(dir, "tree.js");
  return fs.existsSync(f) ? crypto.createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 10) : "none";
}
