// Flags English-only text that has no entry in the language dictionaries.
//   node tools/i18n-check.mjs            report; exit 1 if something is missing (CI turns that into a warning comment)
//   node tools/i18n-check.mjs --baseline rewrite tools/i18n-baseline.json (accept today's app-text gaps as known)
//   node tools/i18n-check.mjs --json     machine-readable report on stdout
// Two checks (see project memory languages.md):
//  1. Front page + guides (src/landing.js, guides*.js): every piece from keys() must be in public/site/i18n/front/<code>.json. Strict, zero allowed.
//  2. App text: string literals / markup text in page/tree.*, public/site/*.js, src/worker.js that look like UI words must be an "s" key
//     (or match a "p" pattern) in public/site/i18n/<code>.json. Looks-like-text is a heuristic, so strings already known and judged fine
//     (server-only messages, code words) live in tools/i18n-baseline.json and are not flagged again.
// Left out on purpose: /privacy, /terms (src/legal.js) and the admin page (src/admin-stats.js) stay English.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (...p) => path.join(ROOT, ...p);
const APP_DIR = rel("public/site/i18n"), FRONT_DIR = rel("public/site/i18n/front");
const BASE_FILE = rel("tools/i18n-baseline.json");
const PERSONAL_FILE = rel("tools/i18n-personal.json"); // SHA-256 of personal-name strings: never listed, never stored as text
const personalSet = new Set(fs.existsSync(PERSONAL_FILE) ? JSON.parse(fs.readFileSync(PERSONAL_FILE, "utf8")).sha256 : []);
const isPersonal = (text) => personalSet.has(crypto.createHash("sha256").update(text).digest("hex"));
const args = new Set(process.argv.slice(2));
const norm = (s) => s.replace(/\s+/g, " ").trim();
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const langs = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();

// ---------- 1. front page ----------
async function frontMissing() {
  const { keys } = await import("../src/front-i18n.js");
  const { landingHtml } = await import("../src/landing.js");
  const { guideHtml, GUIDE_PATHS } = await import("../src/guides.js");
  const { EN_ONLY_PATHS } = await import("../src/guides-more.js");
  const parts = { icons: "", themeHead: "", themeBtn: "" };
  const pages = { "/": landingHtml(parts) };
  for (const p of GUIDE_PATHS) if (!EN_ONLY_PATHS.includes(p)) { const h = guideHtml(p, parts); if (h) pages[p] = h; }
  const pieceFrom = new Map(); // piece -> first page
  for (const [p, h] of Object.entries(pages)) for (const k of keys(h)) if (!pieceFrom.has(k)) pieceFrom.set(k, p);
  const out = new Map(); // piece -> {page, langs[]}
  for (const code of langs(FRONT_DIR)) {
    const d = readJson(path.join(FRONT_DIR, code + ".json"));
    for (const [k, page] of pieceFrom) if (!(k in d) || d[k] === "") {
      if (!out.has(k)) out.set(k, { page, langs: [] });
      out.get(k).langs.push(code);
    }
  }
  return [...out].map(([text, v]) => ({ text, where: "front page " + v.page, langs: v.langs }));
}

// ---------- 2. app text ----------
const SOURCES = () => {
  const files = ["page/tree.js", "page/tree.html", "src/worker.js"];
  for (const f of fs.readdirSync(rel("public/site"))) if (f.endsWith(".js") && f !== "i18n.js") files.push("public/site/" + f);
  return files.filter((f) => fs.existsSync(rel(f)));
};

// string literals of a JS file, skipping comments, regex-free approximation; template literals with ${} are skipped
function literals(src) {
  const out = [];
  let i = 0, line = 1;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); const end = e < 0 ? n : e + 2; line += (src.slice(i, end).match(/\n/g) || []).length; i = end; continue; }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1, s = "", dyn = false, start = line;
      while (j < n && src[j] !== c) {
        if (src[j] === "\\") { s += src[j + 1] === "n" ? " " : src[j + 1]; j += 2; continue; }
        if (src[j] === "\n") { if (c !== "`") break; line++; }
        if (c === "`" && src[j] === "$" && src[j + 1] === "{") { dyn = true; let d = 1; j += 2; while (j < n && d) { if (src[j] === "{") d++; else if (src[j] === "}") d--; j++; } s += "\u0000"; continue; }
        s += src[j++];
      }
      if (!dyn) out.push({ text: s, line: start });
      else for (const piece of s.split("\u0000")) out.push({ text: piece, line: start });
      i = j + 1; continue;
    }
    i++;
  }
  return out;
}

// does this literal read like text shown to a person?
function looksLikeText(s) {
  s = norm(s);
  if (s.length < 3 || s.length > 240) return false;
  if (!/^[A-Z][a-z]/.test(s)) return false;                // starts like a sentence or label
  if (!/[a-z]{2}/.test(s)) return false;
  if (/[{}<>;=\\|]|=>|:\/\/|\.js\b|\.css\b|\.json\b|\.png\b|[a-z][A-Z]/.test(s)) return false; // code, markup, urls, camelCase
  if (/^[A-Z][A-Za-z]*$/.test(s) && /[a-z][A-Z]/.test(s)) return false;
  if (/^[A-Z][a-z]+(-[a-z]+)+$/.test(s)) return false;       // css-ish words
  if (/^(GET|POST|PUT|DELETE|Content|Cache|Set-Cookie)\b/.test(s)) return false;
  return true;
}

function htmlTexts(html, keys) {
  return keys(html).map(norm).filter((t) => /\p{L}{2}/u.test(t));
}

async function appMissing() {
  const { keys } = await import("../src/front-i18n.js");
  const all = langs(APP_DIR);
  const dicts = Object.fromEntries(all.map((c) => [c, readJson(path.join(APP_DIR, c + ".json"))]));
  const pats = (d) => Object.keys(d.p || {}).map((p) => new RegExp("^" + p.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\d+\}/g, "[\\s\\S]*") + "$"));
  const sets = {};
  for (const c of all) { const s = new Map(); for (const k of Object.keys(dicts[c].s || {})) s.set(norm(k), 1); sets[c] = { s, p: pats(dicts[c]) }; }
  const has = (c, t) => sets[c].s.has(t) || sets[c].p.some((r) => r.test(t));
  const found = new Map(); // text -> {where, langs}
  const consider = (t, where) => {
    t = norm(t);
    const miss = all.filter((c) => !has(c, t));
    if (!miss.length) return;
    if (!found.has(t)) found.set(t, { where, langs: miss });
  };
  for (const f of SOURCES()) {
    const src = fs.readFileSync(rel(f), "utf8");
    if (f.endsWith(".html")) {
      for (const t of htmlTexts(src.replace(/__[A-Z_]+__/g, "x"), keys)) if (looksLikeText(t) || /^[A-Z]/.test(t) && t.length > 2) consider(t, f);
      continue;
    }
    for (const { text, line } of literals(src)) {
      if (looksLikeText(text)) consider(text, `${f}:${line}`);
      else if (/<[a-z][^>]*>[^<]*[A-Za-z]{3}/.test(text) && !/\$\{/.test(text)) for (const t of htmlTexts(text, keys)) if (looksLikeText(t)) consider(t, `${f}:${line}`);
    }
  }
  return [...found].map(([text, v]) => ({ text, where: v.where, langs: v.langs }));
}

// ---------- run ----------
const front = await frontMissing();
const app = await appMissing();
if (args.has("--baseline")) {
  fs.writeFileSync(BASE_FILE, JSON.stringify({ note: "App strings judged fine to leave out of the dictionaries (server-only text, code words). Regenerate with: node tools/i18n-check.mjs --baseline", known: app.map((a) => a.text).filter((t) => !isPersonal(t)).sort() }, null, 1) + "\n");
  console.log(`baseline written: ${app.length} strings`);
  process.exit(0);
}
const known = new Set(fs.existsSync(BASE_FILE) ? readJson(BASE_FILE).known : []);
const fresh = app.filter((a) => !known.has(a.text) && !isPersonal(a.text));
const report = { front, app: fresh };
if (args.has("--json")) console.log(JSON.stringify(report, null, 1));
else {
  const show = (title, list) => {
    if (!list.length) return console.log(`OK  ${title}: nothing missing`);
    console.log(`MISSING  ${title}: ${list.length}`);
    for (const m of list.slice(0, 60)) console.log(`  - "${m.text.slice(0, 90)}"  (${m.where}; ${m.langs.length === 27 ? "all 27 languages" : m.langs.length + " languages"})`);
    if (list.length > 60) console.log(`  ... and ${list.length - 60} more`);
  };
  show("front page + guides (public/site/i18n/front)", front);
  show("app text (public/site/i18n)", fresh);
}
process.exit(front.length + fresh.length ? 1 : 0);
