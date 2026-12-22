// Writes src/build-id.js: a short fingerprint of everything in public/site (the add-on scripts, styles and
// dictionaries; the 50 MB OCR bundle is left out), plus one for the tree page's own script (public/site/tree.js).
// The worker puts the first on every /site/ address (/site/share.js?v=<id>) and serves those with a one-year cache,
// so a browser downloads each file once and a new deploy changes the address. The tree script has its own id so a
// change to the tree page does not make every add-on download again. Runs on every deploy (wrangler.jsonc "build",
// after tools/build-page.mjs), also by hand: node tools/stamp.mjs
import fs from "node:fs";
import path from "node:path";
import { root, buildId, treeId } from "./ids.mjs";
// public/site/i18n/packs.json: the dictionary version and each language's size. The offline apps read it from the website to list
// their language packs (app/shared/app-langs.js): size shown before a download, "Update available" when the version changes.
// Not kept in git (written here on every deploy, before the build id below is taken).
{
  const dir = path.join(root, "public/site/i18n"), sizes = {};
  for (const f of fs.readdirSync(dir).sort()) if (f.endsWith(".json") && f !== "packs.json") sizes[f.slice(0, -5)] = fs.statSync(path.join(dir, f)).size;
  const v = /var V = "([^"]+)"/.exec(fs.readFileSync(path.join(root, "public/site/i18n.js"), "utf8"));
  if (!v) throw new Error("no dictionary version (var V) in public/site/i18n.js");
  const text = JSON.stringify({ v: v[1], sizes }) + "\n", file = path.join(dir, "packs.json");
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) fs.writeFileSync(file, text);
}
const id = buildId(), tree = treeId();
const file = path.join(root, "src/build-id.js");
const text = `// Written by tools/stamp.mjs on every deploy; do not edit.\nexport const BUILD = "${id}";\nexport const TREE = "${tree}";\n`;
if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) fs.writeFileSync(file, text);
console.log("build id", id, "tree", tree);
