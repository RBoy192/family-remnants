// Invited relatives with the "own details" role (members.role = 'own') may change only:
//   - themselves (members.person),
//   - their husbands or wives (anyone in a family with them),
//   - their children,
// and may add new husbands, wives and children. They can remove a partner or child only
// when every link that person has stays inside that small family (nobody else loses a
// parent, partner or child). Everything else in what they send is put back to the tree
// as the site holds it: other people, other families, the tree's title, Quick access,
// custom fields, saved snapshots. New change-log lines are kept (at most 20 per save).
//
// ownMerge(cur, inc, me) -> { data, trimmed } or null when `me` is not in the tree.
// trimmed = something they sent was not allowed and was left out, so the page should
// take the returned copy instead of its own.

const LOG_MAX = 500, LOG_NEW_MAX = 20;
const TOP_SKIP = new Set(["people", "fams", "log"]);

// stable JSON (keys sorted), so a change in key order is never taken as a change
function canon(v) {
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}
const same = (a, b) => canon(a) === canon(b);
// private research notes (p.rn) are never sent to "own details" relatives, so what they send back never has them:
// compare people without them and keep the stored notes as they were
const noRn = (p) => { if (!p || typeof p !== "object" || p.rn === undefined) return p; const { rn, ...rest } = p; return rest; };
const famKey = (f) => (f && Array.isArray(f.p) ? f.p.map(String).sort().join("|") : "");

export function ownScope(cur, me) {
  const C = new Map();
  for (const p of cur.people || []) if (p && typeof p.id === "string") C.set(p.id, p);
  const partners = new Set(), kids = new Set();
  for (const f of cur.fams || []) {
    if (!f || !Array.isArray(f.p) || !f.p.includes(me)) continue;
    for (const q of f.p) if (q !== me && C.has(q)) partners.add(q);
    for (const q of Array.isArray(f.k) ? f.k : []) if (C.has(q)) kids.add(q);
  }
  for (const p of C.values()) if (p.f === me || p.m === me) kids.add(p.id);
  kids.delete(me); for (const q of partners) kids.delete(q);
  return { C, partners, kids, A: new Set([me, ...partners, ...kids]) };
}

export function ownMerge(cur, inc, me) {
  if (!cur || !Array.isArray(cur.people) || !Array.isArray(cur.fams)) return null;
  if (!inc || !Array.isArray(inc.people) || !Array.isArray(inc.fams)) return null;
  const { C, partners, A } = ownScope(cur, me);
  if (!C.has(me)) return null;
  let trimmed = false;

  const I = new Map();
  for (const p of inc.people) if (p && typeof p === "object" && typeof p.id === "string" && !I.has(p.id)) I.set(p.id, p);
  const IF = new Map();
  for (const f of inc.fams) if (f && typeof f === "object" && Array.isArray(f.p)) IF.set(famKey(f), f);

  // new people: allowed when they are a child of theirs (or of a partner), or in a family with them
  const parentOk = new Set([me, ...partners]);
  const fresh = new Set();
  for (const [id, p] of I) {
    if (C.has(id)) continue;
    let ok = parentOk.has(p.f) || parentOk.has(p.m);
    if (!ok) for (const f of IF.values()) if (f.p.includes(me) && (f.p.includes(id) || (Array.isArray(f.k) && f.k.includes(id)))) { ok = true; break; }
    if (ok) fresh.add(id); else trimmed = true;
  }
  const linkOk = new Set([...parentOk, ...fresh]);

  // who they may take out of the tree: a partner or child whose every link stays inside their family
  const linksOf = (id) => {
    const p = C.get(id), out = [p.f, p.m];
    for (const f of cur.fams) if (f && Array.isArray(f.p) && f.p.includes(id)) out.push(...f.p, ...(Array.isArray(f.k) ? f.k : []));
    for (const q of C.values()) if (q.f === id || q.m === id) out.push(q.id);
    return out.filter((x) => x && x !== id && C.has(x));
  };
  const canDrop = (id) => id !== me && A.has(id) && linksOf(id).every((x) => A.has(x));

  // a father or mother link may change only between them, their partners, new people and nobody
  const fixParents = (q, was) => {
    for (const k of ["f", "m"]) {
      const a = (was && was[k]) || "", b = q[k] || "";
      if (a === b) continue;
      const allowed = (!was || (q.id !== me && !partners.has(q.id))) && (!a || linkOk.has(a)) && (!b || linkOk.has(b));
      if (allowed) continue;
      trimmed = true;
      if (a) q[k] = a; else delete q[k];
    }
    return q;
  };

  const dropped = new Set(), people = [];
  for (const p of cur.people) {
    if (!p || typeof p.id !== "string") { people.push(p); continue; }
    const n = I.get(p.id);
    if (!A.has(p.id)) { if (!n || !same(n, noRn(p))) trimmed = true; people.push(p); continue; }
    if (!n) { if (canDrop(p.id)) dropped.add(p.id); else { trimmed = true; people.push(p); } continue; }
    { const q = fixParents({ ...n, id: p.id }, p); delete q.rn; if (p.rn !== undefined) q.rn = p.rn; people.push(q); }
  }
  for (const id of fresh) people.push(fixParents({ ...I.get(id) }, null));

  // a child list may gain only new people or their own children, and lose only their own children
  const fixKids = (g, was) => {
    const before = new Set(was && Array.isArray(was.k) ? was.k : []);
    const k = (Array.isArray(g.k) ? g.k : []).filter((x) => before.has(x) || fresh.has(x) || A.has(x));
    for (const x of before) if (!k.includes(x) && !A.has(x) && !dropped.has(x)) { k.push(x); trimmed = true; }
    if (Array.isArray(g.k) && k.length !== g.k.length) trimmed = true;
    g.k = k.filter((x) => !dropped.has(x));
    if (!g.k.length && !(was && Array.isArray(was.k))) delete g.k;
    return g;
  };

  const fams = [], seen = new Set();
  for (const f of cur.fams) {
    const key = famKey(f), n = IF.get(key);
    seen.add(key);
    if (!f || !Array.isArray(f.p) || !f.p.includes(me)) {
      if (!n || !same(n, f)) {
        // a family that only lost a person they were allowed to remove follows along
        if (f && Array.isArray(f.p) && f.p.some((x) => dropped.has(x))) continue;
        trimmed = true;
      }
      fams.push(f && Array.isArray(f.k) && f.k.some((x) => dropped.has(x)) ? { ...f, k: f.k.filter((x) => !dropped.has(x)) } : f);
      continue;
    }
    if (!n) continue; // they ended this marriage (or took the partner out)
    fams.push(fixKids({ ...n, p: f.p.slice() }, f));
  }
  for (const [key, f] of IF) {
    if (seen.has(key)) continue;
    if (f.p.includes(me) && f.p.every((x) => x === me || A.has(x) || fresh.has(x))) fams.push(fixKids({ ...f }, null));
    else trimmed = true;
  }
  // nobody left pointing at someone who was taken out
  for (const p of people) if (p && p.id) for (const k of ["f", "m"]) if (p[k] && dropped.has(p[k])) delete p[k];

  // the tree's own settings stay as the owner left them
  // (keys kept in the order the site has them, so an unchanged tree saves as exactly the same text)
  const data = {};
  for (const k of Object.keys(cur)) data[k] = cur[k];
  for (const k of new Set([...Object.keys(cur), ...Object.keys(inc)])) if (!TOP_SKIP.has(k) && !same(cur[k], inc[k])) trimmed = true;
  data.people = people;
  data.fams = fams;

  // change log: their new lines go on the end
  const log = Array.isArray(cur.log) ? cur.log.slice() : [];
  const had = new Set(log.map((l) => l && (l.t + "|" + l.m)));
  const add = (Array.isArray(inc.log) ? inc.log : []).filter((l) => l && typeof l === "object" && typeof l.m === "string" && !had.has(l.t + "|" + l.m));
  if (add.length > LOG_NEW_MAX) trimmed = true;
  // d: the fields that change touched (shown in that person's own history); kept only while small
  const small = (d) => Array.isArray(d) && d.length <= 60 && JSON.stringify(d).length <= 8000;
  for (const l of add.slice(-LOG_NEW_MAX)) log.push({ t: String(l.t || ""), m: l.m.slice(0, 300), ...(l.by ? { by: String(l.by).slice(0, 80) } : {}), ...(small(l.d) ? { d: l.d } : {}) });
  if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
  if (log.length || cur.log) data.log = log; else delete data.log;
  return { data, trimmed };
}
