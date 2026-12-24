// Two simulated clients editing the same tree: checks the three-way merge in public/site/share.js (the <merge-core> block).
//   node tools/merge-test.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
const src = fs.readFileSync(new URL("../public/site/share.js", import.meta.url), "utf8");
const core = src.slice(src.indexOf("// <merge-core>"), src.indexOf("// </merge-core>"));
const pre = src.slice(src.indexOf("  var same = function"), src.indexOf("  function keyOf"));
const keys = src.slice(src.indexOf("  function keyOf"), src.indexOf("  // <merge-core>"));
const api = new Function(pre + keys + core + "; return { merge3, pathGet, pathSet, bothValue, copy: function (x) { return JSON.parse(JSON.stringify(x)); } };")();
const { merge3, pathGet, pathSet, bothValue, copy } = api;

const base = { people: [{ id: "a1", n: "Person One", b: "1950", nt: "Likes boats" }, { id: "a2", n: "Person Two", b: "1952" }], fams: [{ p: ["a1", "a2"], k: [] }], log: [] };
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("ok  " + name); };
const run = (mine, theirs) => { const cs = []; const out = merge3(base, mine, theirs, [], cs); return { out, cs }; };
const edit = (fn) => { const t = copy(base); fn(t); return t; };

ok("different facts of one person merge, no conflict", () => {
  const { out, cs } = run(edit((t) => { t.people[0].b = "1951"; }), edit((t) => { t.people[0].nt = "Likes boats and cats"; }));
  assert.equal(cs.length, 0); assert.equal(out.people[0].b, "1951"); assert.equal(out.people[0].nt, "Likes boats and cats");
});
ok("different people merge", () => {
  const { out, cs } = run(edit((t) => { t.people[0].n = "Renamed One"; }), edit((t) => { t.people[1].n = "Renamed Two"; }));
  assert.equal(cs.length, 0); assert.deepEqual([out.people[0].n, out.people[1].n], ["Renamed One", "Renamed Two"]);
});
ok("new people on both sides are both kept", () => {
  const { out, cs } = run(edit((t) => { t.people.push({ id: "m1", n: "Mine New" }); }), edit((t) => { t.people.push({ id: "t1", n: "Theirs New" }); }));
  assert.equal(cs.length, 0); assert.deepEqual(out.people.map((p) => p.id).sort(), ["a1", "a2", "m1", "t1"]);
});
ok("same fact changed on both sides is reported, mine stays, theirs is kept in the record", () => {
  const { out, cs } = run(edit((t) => { t.people[0].b = "1951"; }), edit((t) => { t.people[0].b = "1949"; }));
  assert.equal(out.people[0].b, "1951"); assert.equal(cs.length, 1);
  assert.deepEqual([cs[0].base, cs[0].mine, cs[0].theirs], ["1950", "1951", "1949"]);
  assert.equal(pathGet(out, cs[0].path).value, "1951");
});
ok("keep theirs / keep both write through the path", () => {
  const { out, cs } = run(edit((t) => { t.people[0].nt = "Mine"; }), edit((t) => { t.people[0].nt = "Theirs"; }));
  const a = copy(out); assert.ok(pathSet(a, cs[0].path, cs[0].theirs)); assert.equal(a.people[0].nt, "Theirs");
  const b = copy(out); assert.ok(pathSet(b, cs[0].path, bothValue("Mine", "Theirs"))); assert.equal(b.people[0].nt, "Mine / Theirs");
  assert.equal(bothValue({ x: 1 }, "t"), undefined);
});
ok("I removed a field they changed: reported, never silent", () => {
  const { out, cs } = run(edit((t) => { delete t.people[0].nt; }), edit((t) => { t.people[0].nt = "Updated"; }));
  assert.equal(cs.length, 1); assert.equal(cs[0].mine, undefined); assert.equal(cs[0].theirs, "Updated"); assert.equal("nt" in out.people[0], false);
});
ok("they deleted a person I edited: my edit keeps the person", () => {
  const { out } = run(edit((t) => { t.people[1].b = "1953"; }), edit((t) => { t.people.splice(1, 1); }));
  assert.equal(out.people.find((p) => p.id === "a2").b, "1953");
});
ok("I deleted a person they edited: the person stays with their edit", () => {
  const { out } = run(edit((t) => { t.people.splice(1, 1); }), edit((t) => { t.people[1].b = "1953"; }));
  assert.equal(out.people.find((p) => p.id === "a2").b, "1953");
});
ok("identical edits are not a conflict", () => {
  const { cs } = run(edit((t) => { t.people[0].b = "1951"; }), edit((t) => { t.people[0].b = "1951"; }));
  assert.equal(cs.length, 0);
});
ok("a person both sides changed in different fields and one in the same: only the same one is reported", () => {
  const { out, cs } = run(edit((t) => { t.people[0].b = "1951"; t.people[0].n = "Mine Name"; }), edit((t) => { t.people[0].b = "1949"; t.people[0].nt = "Theirs note"; }));
  assert.equal(cs.length, 1); assert.equal(out.people[0].n, "Mine Name"); assert.equal(out.people[0].nt, "Theirs note");
});
ok("a draft from an older copy rebases onto the newest one (offline edits survive)", () => {
  const offline = edit((t) => { t.people[0].b = "1951"; t.people.push({ id: "o1", n: "Added offline" }); });
  const newest = edit((t) => { t.people[1].b = "1960"; t.people[0].nt = "Edited meanwhile"; });
  const cs = []; const out = merge3(base, offline, newest, [], cs);
  assert.equal(cs.length, 0); assert.equal(out.people.find((p) => p.id === "o1").n, "Added offline");
  assert.equal(out.people[1].b, "1960"); assert.equal(out.people[0].b, "1951"); assert.equal(out.people[0].nt, "Edited meanwhile");
});
console.log(n + " checks passed");
