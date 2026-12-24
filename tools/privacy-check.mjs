// Privacy check for pull requests and pushes to main. Prints COUNTS and file:line places only, never the text it matched.
//   node tools/privacy-check.mjs                scan what the change adds (BASE_SHA..HEAD): added lines, commit messages, PR title/body
//   node tools/privacy-check.mjs --all          scan every tracked file (markers + secret names + emails; no hash matching, too slow)
//   node tools/privacy-check.mjs --hash "Full Name"   print a salted-hash entry to paste into tools/privacy-hashes.json (never commit the name)
//
// What it looks for
//   1. Names: the list lives OUTSIDE the repo, in the repository secret PRIVACY_NAMES (one name per line, full names or single words),
//      and optionally as salted scrypt hashes in tools/privacy-hashes.json (hashes only; see --hash). Whole words / whole phrases only,
//      ignoring case and accents, never a fragment of a longer word.
//   2. Leftover redaction markers such as a bracketed "removed" tag (an old history rewrite damaged ordinary words this way).
//   3. Email addresses, except obvious placeholders (example.*, noreply, the project's own tools).
// Without the secret (forks, first setup) the names part is skipped with a notice and the rest still runs.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";

const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28 });
const norm = (s) => s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
const WORD = /[\p{L}\p{N}]+/gu;
const MARKER = new RegExp("\\[(?:personal|name|names|private|family|data)[ _-]*(?:removed|redacted)\\]|\\[(?:removed|redacted)\\]|personal-" + "removed", "i");
const EMAIL = /[\w.+%-]+@([\w-]+\.)+[a-z]{2,}/gi;
const EMAIL_OK = /(^|\.)(example\.(com|org|net)|localhost|users\.noreply\.github\.com|noreply\.github\.com|anthropic\.com|github\.com|test|invalid)$|\.(png|jpe?g|gif|webp|svg|css|js|mjs|json|html|woff2?)$|^(noreply|no-reply|donotreply|someone|asdf|user|you|name|me|test)@/i;
const hashOf = (phrase, salt) => crypto.scryptSync(phrase, salt, 12, { N: 4096, r: 8, p: 1 }).toString("hex");

const hashes = (() => { try { return JSON.parse(fs.readFileSync("tools/privacy-hashes.json", "utf8")); } catch { return { salt: "", hashes: [] }; } })();

if (process.argv[2] === "--hash") {
  const words = (norm(process.argv[3] || "").match(WORD) || []);
  if (!words.length) { console.error('usage: --hash "Full Name"'); process.exit(2); }
  const salt = hashes.salt || crypto.randomBytes(8).toString("hex");
  console.log(JSON.stringify({ salt, add: hashOf(words.join(" "), salt) }) + "\n(if tools/privacy-hashes.json has no salt yet, use this salt; keep the same salt for every entry)");
  process.exit(0);
}

// ---- what to scan: [{ where, lines: [[lineNo, text]] }] ----
const all = process.argv.includes("--all");
const chunks = [];
if (all) {
  for (const f of git("ls-files", "-z", "--", ".", ":!:package-lock.json", ":!:app/**/package-lock.json").split("\0").filter(Boolean)) {
    let t; try { t = fs.readFileSync(f); } catch { continue; }
    if (t.includes(0)) continue;
    chunks.push({ where: f, lines: t.toString("utf8").split("\n").map((x, i) => [i + 1, x]) });
  }
} else {
  const head = process.env.HEAD_SHA || "HEAD";
  let base = process.env.BASE_SHA || "";
  if (!base || /^0+$/.test(base)) base = head + "~1";
  const diff = git("diff", "-U0", "--no-color", "--no-ext-diff", `${base}`, head, "--", ".", ":!:package-lock.json", ":!:app/**/package-lock.json");
  let file = null, cur = null, n = 0;
  for (const l of diff.split("\n")) {
    if (l.startsWith("+++ ")) { file = l.slice(6); cur = { where: file, lines: [] }; chunks.push(cur); }
    else if (l.startsWith("@@")) n = +(/\+(\d+)/.exec(l)?.[1] || 0) - 1;
    else if (l.startsWith("+") && cur) { n++; cur.lines.push([n, l.slice(1)]); }
    else if (!l.startsWith("-")) { if (cur) n++; }
  }
  const msgs = git("log", "--format=%H%x00%B%x01", `${base}..${head}`).split("\x01").map((s) => s.trim()).filter(Boolean);
  for (const m of msgs) { const [sha, body] = m.split("\0"); chunks.push({ where: `commit ${sha.slice(0, 7)}`, lines: body.split("\n").map((x, i) => [i + 1, x]) }); }
  // The PR's own "Requested by" credit line names the requester on purpose; leave those two lines out.
  const prText = [process.env.PR_TITLE || "", (process.env.PR_BODY || "").split("\n").filter((l) => !/claude-projects-attribution|^_Requested by /.test(l)).join("\n")].join("\n");
  if (prText.trim()) chunks.push({ where: "pull request text", lines: prText.split("\n").map((x, i) => [i + 1, x]) });
}

// ---- name matchers ----
const secret = (process.env.PRIVACY_NAMES || "").split(/[\n,;]/).map((s) => norm(s).trim().replace(/\s+/g, " ")).filter(Boolean);
const tooShort = secret.filter((s) => s.length < 3).length;
const names = [...new Set(secret.filter((s) => s.length >= 3))];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[^\\p{L}\\p{N}]+");
const nameRe = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "u") : null;
const hashSet = new Set(hashes.hashes || []);
const hashCache = new Map();
const NMAX = 3, CAP = 20000;
let hashSkipped = false;
function hashHit(text) {
  if (!hashSet.size || all) return false;
  const w = norm(text).match(WORD) || [];
  for (let i = 0; i < w.length; i++) for (let k = 1; k <= NMAX && i + k <= w.length; k++) {
    const ph = w.slice(i, i + k).join(" ");
    if (ph.length < 3 || /^\d+$/.test(ph)) continue;
    let r = hashCache.get(ph);
    if (r === undefined) {
      if (hashCache.size >= CAP) { hashSkipped = true; continue; }
      r = hashSet.has(hashOf(ph, hashes.salt)); hashCache.set(ph, r);
    }
    if (r) return true;
  }
  return false;
}

const found = { names: [], markers: [], emails: [] };
for (const c of chunks) for (const [no, text] of c.lines) {
  if (text.length > 20000) continue; // minified blobs: names never sit only there
  const at = `${c.where}:${no}`;
  if (MARKER.test(text)) found.markers.push(at);
  for (const m of text.matchAll(EMAIL)) if (!EMAIL_OK.test(m[0].split("@")[1]) && !EMAIL_OK.test(m[0])) { found.emails.push(at); break; }
  const t = norm(text);
  if ((nameRe && nameRe.test(t)) || hashHit(text)) found.names.push(at);
}

const have = names.length || hashSet.size;
console.log(`Privacy check (${all ? "whole repository" : "this change"}): ${chunks.reduce((a, c) => a + c.lines.length, 0)} lines looked at`);
if (!names.length) console.log(process.env.GITHUB_ACTIONS ? "::notice title=Name list not available::The PRIVACY_NAMES secret is not available here (forks and PRs from forks never get it), so the secret-name check was skipped. Markers, emails and name hashes still ran." : "Name list (PRIVACY_NAMES) not set: secret-name check skipped.");
if (tooShort) console.log(`${tooShort} entr${tooShort > 1 ? "ies" : "y"} in PRIVACY_NAMES shorter than 3 characters ignored.`);
if (hashSkipped) console.log("Hash matching stopped early on a very large change (cap reached).");
if (!have && process.env.GITHUB_ACTIONS && process.env.GITHUB_EVENT_NAME !== "pull_request") console.log("::warning title=No name list::No PRIVACY_NAMES secret and no hashes: names are not being checked on this push.");
let bad = 0;
for (const [k, label] of [["names", "name from the private list"], ["markers", "redaction marker"], ["emails", "email address"]]) {
  const v = found[k]; if (!v.length) continue; bad += v.length;
  console.log(`::error title=Privacy check::${v.length} line(s) with a ${label}`);
  console.log(`FOUND ${v.length} ${label}(s) at: ${[...new Set(v)].slice(0, 20).join(", ")}${v.length > 20 ? ", …" : ""}`);
}
console.log(bad ? `FAILED: ${bad} problem line(s). The matched text is not printed on purpose; open those lines and remove or replace the data.` : "OK: nothing found.");
process.exit(bad ? 1 : 0);
