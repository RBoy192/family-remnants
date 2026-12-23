// Builds the tree page from its single source in page/:
//   page/tree.html  the page (styles, markup, the tree's data block)
//   page/tree.js    the tree's script
// and writes
//   public/site/tree.js   the script, minified, served from /site/ with a one-year cache under ?v=<its fingerprint>
//   public/index.html     the starter tree (/start, every tree that is not the family's, the apps)
//   family/index.html     the family tree (names stay as __FAMILY_TITLE__ etc. for src/worker.js to fill in from the dashboard)
// None of these three is committed. Runs on every deploy (wrangler.jsonc "build"), in app/tools/build-www.mjs and by hand:
//   node tools/build-page.mjs            minified (what ships)
//   NO_MIN=1 node tools/build-page.mjs   readable script, for debugging
// Tests can call buildPage({ js }) with a changed script (tools/gap-check hooks the layout code that way).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { minify } from "terser";
import { root, treeId } from "./ids.mjs";

const json = (o) => JSON.stringify(o).replace(/</g, "\\u003c");
// What differs between the two pages. The family page keeps runtime tokens (worker.js familyPage): __FAMILY_TITLE__, __SIDE_A_LABEL__, __SIDE_B_LABEL__ in the markup, __JS_* inside the names script.
const VARIANTS = {
  starter: {
    out: "public/index.html",
    names: { count: "your family", shown: "Family tree", a: "Your side", b: "Partner's side", ls: "family-remnants-blank-draft-v1", ss: "family-remnants-blank-ui-v1", br: "",
      save: "Your tree is kept in this browser. Use Import or export to save a copy.", saveDirty: "Kept in this browser only. Use Import or export to save a copy." },
    html: { __FAMILY_TITLE__: "your family", __SIDE_A_LABEL__: "Your side", __SIDE_B_LABEL__: "Partner's side",
      __V_SAVE_NOTE__: "Your tree is kept in this browser. Use Import or export to save a copy.", __V_DATA_TITLE__: "Your family tree",
      __V_STARTER_STYLE__: "<style data-keep>#saveB{display:none!important}</style>" },
  },
  family: {
    out: "family/index.html",
    names: { count: "__JS_FAMILY_TITLE__", shown: "__JS_FAMILY_TITLE__", a: "__JS_SIDE_A__'s side", b: "__JS_SIDE_B__'s side", ls: "family-archive-draft-v1", ss: "family-archive-ui-v1", br: "__JS_BRANCH_LINKS__",
      save: "Edits you make here are saved for everyone who opens this page.", saveDirty: "Only you can see these until you save them for everyone." },
    html: { __V_SAVE_NOTE__: "Edits you make here are saved for everyone who opens this page.", __V_DATA_TITLE__: "Family tree", __V_STARTER_STYLE__: "" },
  },
};

export async function buildPage({ js, minified = !process.env.NO_MIN, write = true, outDir = root } = {}) {
  js = js ?? fs.readFileSync(path.join(root, "page/tree.js"), "utf8");
  let code = js;
  if (minified) {
    // Everything inside the script is private to it (add-ons reach it only through window.__tree and window.__fr, which are
    // property names and stay), so the names inside can be shortened. strings, template text and property names are untouched.
    const r = await minify(js, { ecma: 2020, compress: { passes: 1 }, mangle: { toplevel: true }, format: { comments: false } });
    if (!r.code) throw new Error("minify failed");
    code = r.code;
  }
  const siteDir = path.join(outDir, "public/site");
  fs.mkdirSync(siteDir, { recursive: true });
  fs.writeFileSync(path.join(siteDir, "tree.js"), code);
  const v = write && outDir === root ? treeId() : (await import("node:crypto")).createHash("sha1").update(code).digest("hex").slice(0, 10);
  const tpl = fs.readFileSync(path.join(root, "page/tree.html"), "utf8");
  const pages = {};
  for (const [name, o] of Object.entries(VARIANTS)) {
    let h = tpl.replace("__V_NAMES_SCRIPT__", "<script data-keep>window.__NAMES=" + json(o.names) + ";</script>").replace("__TREE_V__", v);
    for (const [k, val] of Object.entries(o.html)) h = h.split(k).join(val);
    pages[name] = h;
    fs.mkdirSync(path.dirname(path.join(outDir, o.out)), { recursive: true });
    fs.writeFileSync(path.join(outDir, o.out), h);
  }
  return { code, v, pages };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await buildPage();
  console.log("page built: tree.js", Math.round(r.code.length / 1024) + " KB, id", r.v);
}
