// Writes src/build-id.js: a short fingerprint of everything in public/site (the add-on scripts, styles and
// dictionaries; the 50 MB OCR bundle is left out), plus one for the tree page's own script (public/site/tree.js).
// The worker puts the first on every /site/ address (/site/share.js?v=<id>) and serves those with a one-year cache,
// so a browser downloads each file once and a new deploy changes the address. The tree script has its own id so a
// change to the tree page does not make every add-on download again. Runs on every deploy (wrangler.jsonc "build",
// after tools/build-page.mjs), also by hand: node tools/stamp.mjs
import fs from "node:fs";
import path from "node:path";
import { root, buildId, treeId } from "./ids.mjs";
const id = buildId(), tree = treeId();
const file = path.join(root, "src/build-id.js");
const text = `// Written by tools/stamp.mjs on every deploy; do not edit.\nexport const BUILD = "${id}";\nexport const TREE = "${tree}";\n`;
if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) fs.writeFileSync(file, text);
console.log("build id", id, "tree", tree);
