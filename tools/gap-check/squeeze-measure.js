/* close every gap that no rule needs (person, Dec 12: "big unnecessary spacing ... fix this once and for all"). After the tree is laid out, look for a cut that runs down through the rows: on each row, everything right of the cut slides left together. A cut is allowed only where no family's line gets longer, no parent passes the edge of their own children, no two families' lines come closer than they may, and no boxes on a row come closer than their usual gap. Slide by as much as every row allows, and repeat until no gap can close. Whatever still shows as a gap is one the rules need */
function squeezeM(items, c) {
  const all = [...items.values()]; if (all.length < 3) return { sum: 0, max: 0 };
  const rk = i => i.d + (i.lane ? .5 : 0), SEP = 14, cx = i => i.x + i.w / 2;
  const pOf = i => { if (!i.id) return []; const p = P.get(i.id); return [(p.f && items.get(p.f)) || items.get(`+f:${i.id}`), (p.m && items.get(p.m)) || items.get(`+m:${i.id}`)].filter(q => q && q.d === i.d - 1); };
  /* each family: its parents and the children hanging from their line */
  const fm = new Map();
  for (const k of all) { if (!k.id || k.sbd) continue; const ps = pOf(k); if (!ps.length) continue; const key = ps.map(q => q.key).join('|'); if (!fm.has(key)) fm.set(key, { ps, ks: [] }); fm.get(key).ks.push(k); }
  const F = [...fm.values()];
  /* boxes that must move as one: a couple (or a child's two parents) side by side, a zig-zag or stack, anyone riding with another box, and boxes of one row whose spans overlap */
  const par = new Map(all.map(i => [i, i])), find = i => { while (par.get(i) !== i) { const n = par.get(par.get(i)); par.set(i, n); i = n; } return i; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
  const grp = new Map(); const tie = (k, i) => { if (k == null) return; if (grp.has(k)) join(i, grp.get(k)); else grp.set(k, i); };
  for (const i of all) { if (i.sb) tie(i.sb, i); if (i.stk) tie('s' + i.stk, i); if (i.ra && items.get(i.ra.key) === i.ra) join(i, i.ra); }
  const coP = new Set(); for (const f of F) if (f.ps.length === 2) coP.add(f.ps[0].key + '|' + f.ps[1].key).add(f.ps[1].key + '|' + f.ps[0].key);
  const rows = new Map(); for (const i of all) { const r = rk(i); if (!rows.has(r)) rows.set(r, []); rows.get(r).push(i); }
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    for (let n = 0; n + 1 < row.length; n++) { const a = row[n], b = row[n + 1]; if (Math.abs(a.y - b.y) < 1 && b.x - a.x - a.w < XG + 4 && ((a.id && b.id && isPartner(a.id, b.id)) || coP.has(a.key + '|' + b.key))) join(a, b); }
  }
  const U = new Map();   /* row -> units, left to right */
  for (const [r, row] of rows) {
    let us = new Map(); for (const i of row) { const k = find(i); if (!us.has(k)) us.set(k, []); us.get(k).push(i); }
    us = [...us.values()].map(ms => ({ ms, lo: Math.min(...ms.map(i => i.x)), hi: Math.max(...ms.map(i => i.x + i.w)) })).sort((a, b) => a.lo - b.lo);
    const out = []; for (const u of us) { const l = out[out.length - 1]; if (l && u.lo < l.hi - .5) { l.ms.push(...u.ms); l.hi = Math.max(l.hi, u.hi); } else out.push(u); }
    out.forEach((u, n) => { u.r = r; u.n = n; }); U.set(r, out);
  }
  const uOf = new Map(); for (const us of U.values()) for (const u of us) for (const i of u.ms) uOf.set(i, u);
  /* the smallest gap two neighbouring units may have: what the layout uses between two families, or between two brothers or sisters */
  const GAP = ECHO ? XG : 18;
  const minGap = (a, b) => { const l = a.ms.reduce((m, i) => i.x + i.w > m.x + m.w ? i : m), r = b.ms.reduce((m, i) => i.x < m.x ? i : m), s = sibKey(l); return s !== l.key && s === sibKey(r) ? XG + (ECHO ? 0 : 6) : GAP; };
  const fu = F.map(f => ({ f, pu: [...new Set(f.ps.map(q => uOf.get(q)))], ku: f.ks.map(k => uOf.get(k)) }));
  const famsOf = new Map(); fu.forEach((g, n) => { for (const u of [...g.pu, ...g.ku]) { if (!famsOf.has(u)) famsOf.set(u, new Set()); famsOf.get(u).add(n); } });
  /* families whose lines share a row of children, for the rule that two families' lines keep apart */
  const byKidRow = new Map(); fu.forEach((g, n) => { const r = rk(g.f.ks[0]); if (!byKidRow.has(r)) byKidRow.set(r, []); byKidRow.get(r).push(n); });
  const rowKeys = [...U.keys()];
  /* try one cut, starting at the gap before unit u0; returns how far everything right of the cut may slide, and the cut on each row */
  const attempt = u0 => {
    const cut = new Map(rowKeys.map(r => [r, Infinity])); const moved = u => u.n >= cut.get(u.r);
    const q = [], add = u => { if (u.n < cut.get(u.r)) { const was = cut.get(u.r); cut.set(u.r, u.n); const us = U.get(u.r); for (let n = u.n; n < Math.min(was, us.length); n++) q.push(us[n]); } };
    add(u0);
    for (let guard = 0; q.length && guard < 20000; guard++) {
      const u = q.pop();
      for (const n of famsOf.get(u) || []) {
        const g = fu[n], d = g.f.ps.reduce((s, p) => s + cx(p), 0) / g.f.ps.length, fr = g.f.ps.filter(p => moved(uOf.get(p))).length / g.f.ps.length;
        /* a child moving left past the side of their parents' line would stretch it, so the parents come too; parents moving left bring every child on their right */
        if (fr < 1 && g.f.ks.some((k, j) => moved(g.ku[j]) && cx(k) <= d + .5)) { for (const pu of g.pu) add(pu); continue; }
        if (fr > 0) g.f.ks.forEach((k, j) => { if (cx(k) >= d - .5 && !moved(g.ku[j])) add(g.ku[j]); });
      }
    }
    if (!moved(u0) || u0.n === 0) return null;
    let lim = Infinity;
    for (const [r, us] of U) { const k = cut.get(r); if (k > 0 && k < us.length) lim = Math.min(lim, us[k].lo - us[k - 1].hi - Math.min(minGap(us[k - 1], us[k]), us[k].lo - us[k - 1].hi)); }
    if (lim <= 1) return null;
    /* parents and children keep their order: a parent line stays over its own children */
    const fp = fu.map(g => {
      const ps = g.f.ps, d = ps.reduce((s, p) => s + cx(p), 0) / ps.length, fr = ps.filter(p => moved(uOf.get(p))).length / ps.length, pts = [[d, fr]];
      g.f.ks.forEach((k, j) => { const m = moved(g.ku[j]) ? 1 : 0, x = cx(k); pts.push([x, m]); if (m > fr && x > d) lim = Math.min(lim, (x - d) / (m - fr)); if (fr > m && x < d) lim = Math.min(lim, (d - x) / (fr - m)); });
      return { pts, lo: Math.min(...pts.map(t => t[0])), hi: Math.max(...pts.map(t => t[0])) };
    });
    /* no line of one family may come into (or closer than it was to) the span of another family's line on the same row of children: that is where lines would cross or run together */
    for (const ns of byKidRow.values()) for (const a of ns) for (const b of ns) {
      if (a === b) continue; const A = fp[a], B = fp[b];
      for (const [x, m] of B.pts) {
        if (x > A.hi) { const room = Math.min(SEP, x - A.hi); for (const [ax, am] of A.pts) if (am < m) lim = Math.min(lim, (x - ax - room) / (m - am)); }
        else if (x < A.lo) { const room = Math.min(SEP, A.lo - x); for (const [ax, am] of A.pts) if (am > m) lim = Math.min(lim, (ax - x - room) / (am - m)); }
      }
    }
    return lim > 1 && Number.isFinite(lim) ? { lim, cut } : null;
  };
  let any = false, sum = 0, mx = 0;
  for (let pass = 0; pass < 200; pass++) {
    let best = null;
    for (const us of U.values()) for (let n = 1; n < us.length; n++) {
      const g = us[n].lo - us[n - 1].hi; if (g - minGap(us[n - 1], us[n]) < 8) continue;
      const t = attempt(us[n]); if (t && t.lim >= 4 && (!best || t.lim > best.lim)) best = t;
    }
    if (!best) break;
    const dx = Math.floor(best.lim);
    for (const [r, us] of U) for (let n = best.cut.get(r); n < us.length; n++) { const u = us[n]; u.lo -= dx; u.hi -= dx; for (const i of u.ms) i.x -= dx; }
    any = true; sum += dx; mx = Math.max(mx, dx);
  }
  return { sum, max: mx };
}
