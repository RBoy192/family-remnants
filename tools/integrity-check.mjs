// Basic integrity checks for every pull request (run by .github/workflows/checks.yml, or by hand: node tools/integrity-check.mjs).
//   1. every .json file parses
//   2. tools/build-page.mjs builds the tree page
//   3. the translation-gaps checker still runs (a report is fine, a crash is not)
// ESLint (no-undef over public/site/*.js) and the browser smoke test are separate steps in the workflow.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";

let bad = 0;
const fail = (m) => { bad++; console.log(`::error title=Integrity check::${m}`); };

const files = execFileSync("git", ["ls-files", "-z", "*.json", "*.jsonc"], { encoding: "utf8" }).split("\0").filter((f) => f && f.endsWith(".json") && fs.existsSync(f));
let parsed = 0;
for (const f of files) { try { JSON.parse(fs.readFileSync(f, "utf8")); parsed++; } catch (e) { fail(`${f} is not valid JSON: ${e.message.slice(0, 120)}`); } }
console.log(`JSON: ${parsed}/${files.length} files parse`);

const build = spawnSync("node", ["tools/build-page.mjs"], { encoding: "utf8" });
if (build.status !== 0) fail(`tools/build-page.mjs failed: ${(build.stderr || build.stdout).trim().split("\n").filter((l) => /Error|Cannot|not found/.test(l)).slice(0, 3).join(" | ")}`);
else for (const o of ["public/index.html", "family/index.html", "public/site/tree.js"]) if (!fs.existsSync(o) || fs.statSync(o).size < 1000) fail(`build did not produce ${o}`);
console.log(build.status === 0 ? "Build: ok" : "Build: FAILED");

const gaps = spawnSync("node", ["tools/i18n-check.mjs"], { encoding: "utf8" });
if (gaps.status !== 0 && gaps.status !== 1) fail(`tools/i18n-check.mjs crashed (exit ${gaps.status}): ${gaps.stderr.trim().split("\n").slice(-2).join(" | ")}`);
console.log(`Translation gaps checker: ${gaps.status === 0 ? "ran, nothing missing" : gaps.status === 1 ? "ran (gaps are reported by their own workflow, not blocked here)" : "FAILED"}`);

process.exit(bad ? 1 : 0);
