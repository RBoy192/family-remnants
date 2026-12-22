// Checks the language picker's region table (REGION in public/site/i18n.js and in src/front-i18n.js).
//   node tools/lang-regions-check.mjs   exit 1 if the two tables differ, a region index is out of range,
//                                       or a language in LANGS / FRONT_LANGS has no region (it would show under "Other").
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FRONT_LANGS, REGION_TABLE } from "../src/front-i18n.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(ROOT, "public/site/i18n.js"), "utf8");
const grab = (re) => { const m = re.exec(src); if (!m) throw new Error("not found: " + re); return m[1]; };
const appRegion = new Function("return (" + grab(/var REGION = (\{[\s\S]*?\n  \});/) + ")")();
const nRegions = new Function("return " + grab(/var REGIONS = (\[[^\]]*\]);/))().length;
const appCodes = new Function("var LANGS = " + grab(/var LANGS = (\[[\s\S]*?\n  \]);/) + "; return LANGS.map(function (l) { return l[0]; })")();
const frontCodes = FRONT_LANGS.map((l) => l[1]);

const problems = [];
const same = JSON.stringify(Object.entries(appRegion).sort()) === JSON.stringify(Object.entries(REGION_TABLE).sort());
if (!same) problems.push("REGION in public/site/i18n.js and src/front-i18n.js differ");
for (const [c, r] of Object.entries(appRegion)) if (!Number.isInteger(r) || r < 0 || r >= nRegions) problems.push(`bad region index for ${c}: ${r}`);
for (const c of appCodes) if (!(c in appRegion)) problems.push(`app picker: ${c} has no region`);
for (const c of frontCodes) if (!(c in REGION_TABLE)) problems.push(`front picker: ${c} has no region`);
for (const c of Object.keys(appRegion)) if (!appCodes.includes(c)) problems.push(`REGION has ${c} but LANGS does not`);
if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
console.log(`OK  ${appCodes.length} languages, all tagged, both tables match`);
