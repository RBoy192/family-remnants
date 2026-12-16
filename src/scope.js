// "Who is included": a share link or invite can be limited to some of the people in the tree.
// The owner picks the people (links.scope / members.scope hold the list of ids as JSON). The site then
//   - sends the page only those people (scopeData), everywhere tree data goes out: the page itself, live
//     updates, "Start my own tree here", files, comments, history;
//   - when an editor saves, puts what they changed back into the FULL tree (scopeMerge): people who were not
//     shown to them are never lost, changed or leaked, and links to those people are put back.
// No scope (null) means everyone, the way links always worked.

export const SCOPE_MAX = 5000;
const LOG_MAX = 500, LOG_NEW_MAX = 30;
const TOP_KEEP = ["v", "title", "cu"];

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const arr = (x) => (Array.isArray(x) ? x : []);

// stored text -> list of ids, or null for everyone
export function parseScope(text) {
  if (!text) return null;
  try {
    const j = JSON.parse(text);
    const ids = Array.isArray(j) ? j : j && Array.isArray(j.ids) ? j.ids : null;
    return ids ? ids.map(String) : null;
  } catch { return null; }
}

// what the owner sent -> text to store (null = everyone). Only people that exist; at least one.
// Returns undefined when it can't be used.
export function cleanScope(input, data) {
  if (input == null || input === false) return null;
  const ids = Array.isArray(input) ? input : isObj(input) && Array.isArray(input.ids) ? input.ids : null;
  if (!ids) return undefined;
  const have = new Set(arr(data && data.people).filter((p) => p && typeof p.id === "string" && !p.c).map((p) => p.id));
  const out = [...new Set(ids.slice(0, SCOPE_MAX + 50).map(String).filter((x) => have.has(x)))].slice(0, SCOPE_MAX);
  if (!out.length) return undefined;
  // picking every person is the same as sharing everyone: later additions to the tree then show up too
  if (out.length >= have.size) return null;
  return JSON.stringify(out);
}

// everyone the scope lets through: the picked people, plus the helpers the page needs to draw them
// (an unnamed placeholder parent that joins two picked brothers or sisters, and "Children" placeholders of picked parents)
export function effective(data, ids) {
  const P = new Map(arr(data && data.people).filter((p) => p && typeof p.id === "string").map((p) => [p.id, p]));
  const keep = new Set(arr(ids).filter((id) => P.has(id) && !P.get(id).c));
  const kidCount = new Map();
  for (const id of keep) { const p = P.get(id); for (const k of ["f", "m"]) if (p[k]) kidCount.set(p[k], (kidCount.get(p[k]) || 0) + 1); }
  for (const [id, n] of kidCount) if (n >= 2 && P.has(id) && P.get(id).u) keep.add(id);
  for (const p of P.values()) if (p.c && (keep.has(p.f) || keep.has(p.m))) keep.add(p.id);
  return keep;
}

const ktId = (e) => (Array.isArray(e) ? e[1] : e);

function famView(f, keep) {
  if (!f || !Array.isArray(f.p)) return null;
  const p = f.p.filter((x) => keep.has(x)), k = arr(f.k).filter((x) => keep.has(x));
  if (!p.length || (p.length < 2 && !k.length)) return null;
  return { p, k };
}
const famKey = (p) => p.map(String).sort().join("|");

// the tree as the link sees it: full details of the people let through, nothing about anyone else
export function scopeData(data, ids, startHint) {
  const keep = effective(data, ids);
  const people = [];
  for (const p0 of arr(data.people)) {
    if (!p0 || !keep.has(p0.id)) continue;
    const p = JSON.parse(JSON.stringify(p0));
    for (const k of ["f", "m"]) if (p[k] && !keep.has(p[k])) delete p[k];
    for (const k of ["tw", "fr"]) if (Array.isArray(p[k])) { p[k] = p[k].filter((x) => keep.has(x)); if (!p[k].length) delete p[k]; }
    if (Array.isArray(p.kt)) { p.kt = p.kt.filter((e) => keep.has(ktId(e))); if (!p.kt.length) delete p.kt; }
    people.push(p);
  }
  const fams = [];
  for (const f0 of arr(data.fams)) {
    const v = famView(f0, keep);
    if (!v) continue;
    const f = JSON.parse(JSON.stringify(f0));
    f.p = v.p; f.k = v.k;
    fams.push(f);
  }
  const out = {};
  for (const k of TOP_KEEP) if (data[k] !== undefined) out[k] = data[k];
  out.people = people; out.fams = fams;
  const real = people.filter((p) => !p.c);
  let start = startHint && keep.has(startHint) ? startHint : keep.has(data.start) ? data.start : (real[0] || {}).id || "";
  let wife = start === data.start && keep.has(data.wife) ? data.wife : "";
  if (!wife) for (const f of fams) if (f.p.length === 2 && f.p.includes(start)) { wife = f.p.find((x) => x !== start); break; }
  out.start = start; out.wife = wife || "";
  const jump = arr(data.jump).filter((x) => keep.has(x));
  out.jump = jump.length ? jump : [start];
  if (isObj(data.mg)) { const mg = {}; for (const [a, b] of Object.entries(data.mg)) if (keep.has(String(b))) mg[a] = b; if (Object.keys(mg).length) out.mg = mg; }
  out.log = [];
  return out;
}

// Puts what a scoped editor sent back into the full tree.
//   stored = the tree as the site holds it, inc = what the editor's page sent (the scoped copy, edited),
//   ids = the link's list. Returns { data, added, trimmed } or null when it isn't a tree.
//   added = ids of people the editor created (they join the link's list); trimmed = something sent was not allowed.
export function scopeMerge(stored, inc, ids) {
  if (!isObj(stored) || !Array.isArray(stored.people) || !Array.isArray(stored.fams)) return null;
  if (!isObj(inc) || !Array.isArray(inc.people) || !Array.isArray(inc.fams)) return null;
  const keep = effective(stored, ids);
  const S = new Map(stored.people.filter((p) => p && typeof p.id === "string").map((p) => [p.id, p]));
  const I = new Map();
  for (const p of inc.people) if (isObj(p) && typeof p.id === "string" && !I.has(p.id)) I.set(p.id, p);
  let trimmed = false;

  // people the editor made up: any id the site doesn't already hold
  const fresh = new Set();
  for (const id of I.keys()) { if (!S.has(id)) fresh.add(id); else if (!keep.has(id)) trimmed = true; }
  const seen = new Set([...keep, ...fresh]); // ids the editor was allowed to point at
  const hidden = (x) => S.has(x) && !keep.has(x);
  const dropped = new Set();
  for (const id of keep) if (!I.has(id) && !S.get(id).c && !S.get(id).u) dropped.add(id); // placeholders follow their people instead

  const cleanRefs = (q) => {
    for (const k of ["f", "m"]) if (q[k] && (hidden(q[k]) || !seen.has(q[k]))) { delete q[k]; trimmed = true; }
    for (const k of ["tw", "fr"]) if (Array.isArray(q[k])) { const n = q[k].filter((x) => seen.has(x)); if (n.length !== q[k].length) trimmed = true; if (n.length) q[k] = n; else delete q[k]; }
    if (Array.isArray(q.kt)) { const n = q.kt.filter((e) => seen.has(ktId(e))); if (n.length !== q.kt.length) trimmed = true; if (n.length) q.kt = n; else delete q.kt; }
    return q;
  };
  const people = [];
  for (const p of stored.people) {
    if (!p || typeof p.id !== "string") { people.push(p); continue; }
    if (!keep.has(p.id)) {
      // outside people stay exactly as they are, minus links to someone the editor took out
      let q = p;
      if (dropped.size) {
        q = { ...p };
        for (const k of ["f", "m"]) if (dropped.has(q[k])) delete q[k];
        for (const k of ["tw", "fr"]) if (Array.isArray(q[k])) { q[k] = q[k].filter((x) => !dropped.has(x)); if (!q[k].length) delete q[k]; }
        if (Array.isArray(q.kt)) { q.kt = q.kt.filter((e) => !dropped.has(ktId(e))); if (!q.kt.length) delete q.kt; }
      }
      people.push(q); continue;
    }
    const n = I.get(p.id);
    if (!n) {
      if (p.c || p.u) people.push(p); // a placeholder that wasn't sent back stays: it carries no details
      continue; // otherwise the editor removed this person from the tree
    }
    const m = cleanRefs({ ...n, id: p.id });
    // links to people they were not shown are put back
    for (const k of ["f", "m"]) if (!m[k] && p[k] && hidden(p[k])) m[k] = p[k];
    for (const k of ["tw", "fr"]) { const extra = arr(p[k]).filter(hidden); if (extra.length) m[k] = [...new Set([...arr(m[k]), ...extra])]; }
    const kx = arr(p.kt).filter((e) => hidden(ktId(e)));
    if (kx.length) m.kt = [...arr(m.kt), ...kx];
    people.push(m);
  }
  for (const id of fresh) people.push(cleanRefs({ ...I.get(id) }));

  // families, matched by who is in them as the editor saw it
  const byKey = new Map(), used = new Set();
  for (const f of stored.fams) { const v = famView(f, keep); if (v) { const key = famKey(v.p); if (!byKey.has(key)) byKey.set(key, f); } }
  const clean = (ids2, was) => ids2.filter((x) => !dropped.has(x) && (seen.has(x) || (was && was.includes(x) && hidden(x))));
  const fams = [], matched = new Set();
  for (const g of inc.fams) {
    if (!isObj(g) || !Array.isArray(g.p)) continue;
    const key = famKey(g.p), was = byKey.get(key);
    if (was && !matched.has(was)) {
      matched.add(was);
      const out = { ...g };
      const gp = g.p.filter((x) => seen.has(x)), gk = arr(g.k).filter((x) => seen.has(x));
      out.p = [...was.p.filter((x) => (hidden(x) ? !dropped.has(x) : gp.includes(x))), ...gp.filter((x) => !was.p.includes(x))].filter((x) => !dropped.has(x));
      out.k = [...arr(was.k).filter((x) => (hidden(x) ? !dropped.has(x) : gk.includes(x))), ...gk.filter((x) => !arr(was.k).includes(x))].filter((x) => !dropped.has(x));
      if (!out.k.length && !Array.isArray(was.k)) delete out.k;
      if (out.p.length) fams.push(out);
      continue;
    }
    if (was || used.has(key)) { trimmed = true; continue; }
    used.add(key);
    const out = { ...g };
    out.p = clean(g.p, null); out.k = clean(arr(g.k), null);
    if (out.p.length !== g.p.length || out.k.length !== arr(g.k).length) trimmed = true;
    if (!out.p.length) continue;
    if (!out.k.length && !Array.isArray(g.k)) delete out.k;
    fams.push(out);
  }
  for (const f of stored.fams) {
    if (!f || !Array.isArray(f.p)) { fams.push(f); continue; }
    if (matched.has(f)) continue;
    if (famView(f, keep)) {
      // the editor ended this family: only what belongs to people they were not shown stays
      const p = f.p.filter(hidden), k = arr(f.k).filter(hidden);
      if (p.length) fams.push({ ...f, p, k });
      continue;
    }
    // a family they never saw: unchanged, except for anyone they took out
    fams.push(dropped.size ? { ...f, p: f.p.filter((x) => !dropped.has(x)), k: arr(f.k).filter((x) => !dropped.has(x)) } : f);
  }

  const out = { ...stored, people, fams };
  // new change-log lines (they were never shown the old ones)
  const log = arr(stored.log), have = new Set(log.map((e) => e && e.t + "|" + e.m));
  const add = arr(inc.log).filter((e) => isObj(e) && !have.has(e.t + "|" + e.m)).slice(-LOG_NEW_MAX);
  if (add.length || stored.log !== undefined) out.log = log.concat(add).slice(-LOG_MAX);
  return { data: out, added: [...fresh], trimmed };
}
