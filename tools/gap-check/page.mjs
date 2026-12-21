// Builds a one-file, test-hooked copy of the tree page from page/ (the minified script, as it ships, with the layout hook added before minifying).
// usage: node page.mjs OUT.html          (builds from the working tree)
//        node page.mjs OUT.html REF      (builds from page/ at a git ref, e.g. origin/main)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "../..");
const [out, ref] = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gap-"));
let js = fs.readFileSync(path.join(root, "page/tree.js"), "utf8");
if (ref) js = execFileSync("git", ["show", ref + ":page/tree.js"], { cwd: root, maxBuffer: 1 << 28 }).toString();
fs.writeFileSync(path.join(tmp, "src.js"), js);
execFileSync("python3", [path.join(here, "hook.py"), path.join(tmp, "src.js"), path.join(tmp, "hooked.js")]);
const { buildPage } = await import(path.join(root, "tools/build-page.mjs"));
const r = await buildPage({ js: fs.readFileSync(path.join(tmp, "hooked.js"), "utf8"), outDir: tmp });
let html = r.pages.family.replace(/<script src="\/site\/tree\.js[^>]*><\/script>/, () => "<script data-keep>" + r.code + "</script>");
html = html.replace(/__JS_FAMILY_TITLE__|__FAMILY_TITLE__/g, "Family tree").replace(/__JS_SIDE_A__/g, "A").replace(/__JS_SIDE_B__/g, "B").replace(/__SIDE_A_LABEL__/g, "A's side").replace(/__SIDE_B_LABEL__/g, "B's side");
fs.writeFileSync(out, html);
