// Builds app/www: the offline copy of the tree page that the desktop program (Tauri) and the Android app (Capacitor) both load.
// It is the same page the website serves at /start (public/index.html, built from page/ by tools/build-page.mjs, + the add-on scripts in public/site), with the
// website-only parts left out. Nothing here changes the website itself.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// the tree page and its script are built from page/ (public/index.html and public/site/tree.js are not kept in git)
await (await import("../../tools/build-page.mjs")).buildPage();
const out = path.join(root, "app/www");
const pub = path.join(root, "public");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 1. every file the page needs, as it is on the website (sw.js and the install button script stay out)
const SKIP = new Set(["sw.js", "index.html", "site/install.js", "site.webmanifest"]);
// the apps stay small: no front-page translations (website only), no app dictionaries (downloaded on demand as language packs), and only 4 of the 25 reading models (scan.js fetches the others on demand)
const KEEP_OCR = /^site\/vendor\/tesseract\/lang\/(eng|ara|fas|urd)\.traineddata\.gz$/;
function skipped(rel) {
  if (rel === "site/i18n/front") return true;
  // language dictionaries are not bundled: the app downloads each one on demand (Settings > Appearance > Language packs, app/shared/app-langs.js)
  if (/^site\/i18n\/[\w-]+\.json$/.test(rel)) return true;
  return rel.startsWith("site/vendor/tesseract/lang/") && !KEEP_OCR.test(rel);
}
function copy(dir) {
  for (const e of fs.readdirSync(path.join(pub, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, e.name);
    if (SKIP.has(rel) || skipped(rel)) continue;
    if (e.isDirectory()) { fs.mkdirSync(path.join(out, rel), { recursive: true }); copy(rel); }
    else fs.copyFileSync(path.join(pub, rel), path.join(out, rel));
  }
}
copy("");

// 2. the add-on list comes from the worker itself, so a new add-on on the website is picked up here too
const worker = fs.readFileSync(path.join(root, "src/worker.js"), "utf8");
const fn = worker.slice(worker.indexOf("function siteTag(site)"));
const body = fn.slice(0, fn.indexOf("\n}\n"));
const tags = [...body.matchAll(/<script src="\/site\/([\w.-]+)"( defer)?><\/script>|<link rel="stylesheet" href="\/site\/([\w.-]+)">/g)];
const list = tags.map((m) => m[1] ? `<script src="/site/${m[1]}"${m[2] || ""}></script>` : `<link rel="stylesheet" href="/site/${m[3]}">`)
  .filter((t) => !t.includes("install.js"));
if (list.length < 30) throw new Error("could not read the add-on list from src/worker.js (" + list.length + ")");
// add-ons the tree doesn't need to draw itself load after it (public/site/late.js), as on the website
const late = JSON.parse(fs.readFileSync(path.join(pub, "site/late-list.json"), "utf8"));
const lateFound = [];
for (let n = list.length - 1; n >= 0; n--) { const m = /<script src="\/site\/([\w.-]+)" defer><\/script>/.exec(list[n]); if (m && late.includes(m[1])) { lateFound.unshift(m[1]); list.splice(n, 1); } }
list.push("<script>window.__LATE=" + JSON.stringify(late.filter((f) => lateFound.includes(f))) + ';</script><script src="/site/late.js" defer></script>');
// offline.js first: it sets window.__SITE for the offline app before any add-on reads it
let html = fs.readFileSync(path.join(pub, "index.html"), "utf8");
// the blank tree the page starts from: its fingerprint lets app-sync.js put a tree back as a local draft
const starter = /<script type="application\/json" id="family-data">([\s\S]*?)<\/script>/.exec(html);
if (!starter) throw new Error("no family-data in public/index.html");
let starterHash = 0; for (let i = 0; i < starter[1].length; i++) starterHash = (starterHash * 31 + starter[1].charCodeAt(i)) | 0;
const iq = JSON.parse(fs.readFileSync(path.join(pub, "site/interview-q.json"), "utf8"));
const head = [
  '<link rel="icon" href="/favicon-32.png">',
  '<link rel="stylesheet" href="/fonts/fonts.css">',
  "<script>window.__SITE=" + JSON.stringify({ mode: "local", version: 0, base: "", offline: true, ocrRemote: "https://familyremnants.com/site/vendor/tesseract/lang", user: { email: "", name: "This device" }, starterHash: String(starterHash), build: Number(process.env.APP_BUILD) || 0, iq }).replace(/</g, "\\u003c") + ";</script>",
  '<script src="/app-offline.js"></script>',
  '<script src="/app-langs.js"></script>',
  ...list,
  '<script src="/app-sync.js" defer></script>',
].join("\n");

// the Google Fonts links are replaced by the fonts bundled in /fonts
html = html.replace(/<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, "");
html = html.replace(/<head>/, "<head>\n" + head);
// signed in to sync: the page starts from the website's copy of the tree (kept by app-offline.js) instead of the blank one
html = html.replace(/(<script type="application\/json" id="family-data">[\s\S]*?<\/script>)/, '$1<script>(function(){var t=window.__frTreeText;if(t)document.getElementById("family-data").textContent=t})()</script>');
fs.writeFileSync(path.join(out, "index.html"), html);
for (const f of ["app-offline.js", "app-langs.js", "app-sync.js"]) fs.copyFileSync(path.join(root, "app/shared", f), path.join(out, f));
console.log("app/www built:", list.length, "add-on tags");
fs.cpSync(path.join(root, "public/fonts"), path.join(out, "fonts"), { recursive: true });
