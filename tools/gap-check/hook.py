# Copies a tree page and adds a test hook (window.__H) just before computeScene.
# usage: python3 hook.py page.html out/index.html
import sys, os
src, dst = sys.argv[1], sys.argv[2]
s = open(src).read()
hook = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'squeeze-measure.js')).read() + r'''window.__H = {
  P: () => P, isP: (a, b) => isPartner(a, b), SC: () => SC,
  setup(o) { LOOK = null; const L = look(); L.org = o.org || 'echo'; L.dir = o.dir || 'down'; VIEW.v = o.v; VIEW.u = o.u; VIEW.h = o.h; held = null; },
  scene(o) { this.setup(o); ui.page = 'tree'; ui.root = o.root; ui.sel = o.root; expanded = []; held = null; render(false);
    for (const id of (o.picks || [])) { if (id[0] === '!') openDown(id.slice(1)); else select(id, true); }
    return SC; },
  dump() { const sc = SC; return { items: [...sc.items.values()].map(i => ({ k: i.key, id: i.id || null, add: i.add || null, x: i.x, y: i.y, w: i.w, h: i.h, d: i.d })), lines: sc.lines.map(l => String(l.d)), st: sceneStats(sc) }; },
  sq(o) { SQUEEZE = false; this.scene(o); SQUEEZE = true; const c = SC.items.get(ui.sel); const before = sceneStats(SC); const r = settle(SC.items, c); SC.lines = sceneLines(SC.items); return { r, before, after: sceneStats(SC), cr: this.cr() }; },
  cr(sc) { sc = sc || SC; const H = [], V = []; sc.lines.forEach((l, n) => { let x = 0, y = 0; for (const [, c, a, b] of String(l.d).matchAll(/([MHV])\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/g)) { if (c === 'M') { x = +a; y = +b; } else if (c === 'H') { H.push([Math.min(x, +a), Math.max(x, +a), y, n]); x = +a; } else { V.push([x, Math.min(y, +a), Math.max(y, +a), n]); y = +a; } } });
    const o = []; for (const [x0, x1, y, n] of H) for (const [x, y0, y1, k] of V) if (n !== k && x0 + 1 < x && x < x1 - 1 && y0 + 1 < y && y < y1 - 1) o.push([Math.round(x), Math.round(y), sc.lines[n].d.slice(0, 40), sc.lines[k].d.slice(0, 40)]); return o; },
  walk(o, seed, steps, down) { let r = seed * 9301 + 49297; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    this.scene(o); const path = [o.root];
    for (let s = 0; s < steps; s++) { const ids = [...SC.items.values()].filter(i => i.id && !isPh(i.id) && P.get(i.id) && !P.get(i.id).u).map(i => i.id); if (!ids.length) break;
      if (down && s === steps - 1) { const w = ids.filter(id => children(id).length); if (w.length) { const id = w[Math.floor(rnd() * w.length)]; openDown(id); path.push('!' + id); continue; } }
      const id = ids[Math.floor(rnd() * ids.length)]; select(id, true); path.push(id); }
    return path; },
  met(sc0) { const sc = sc0 || SC, st = sceneStats(sc), its = [...sc.items.values()], rows = new Map(); for (const i of its) { const k = Math.round(i.y); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(i); }
    let maxGap = 0, apart = 0; for (const r of rows.values()) { r.sort((a, b) => a.x - b.x); for (let n = 0; n + 1 < r.length; n++) maxGap = Math.max(maxGap, r[n + 1].x - r[n].x - r[n].w);
      for (let a = 0; a < r.length; a++) for (let b = a + 2; b < r.length; b++) if (r[a].id && r[b].id && !r[a].sb && !r[b].sb && isPartner(r[a].id, r[b].id) && !r.slice(a + 1, b).some(q => q.id && (isPartner(q.id, r[a].id) || isPartner(q.id, r[b].id)))) apart++; }
    const pOf = i => { if (!i.id) return []; const p = P.get(i.id); return [(p.f && sc.items.get(p.f)) || sc.items.get(`+f:${i.id}`), (p.m && sc.items.get(p.m)) || sc.items.get(`+m:${i.id}`)].filter(q => q && q.d === i.d - 1); };
    const fm = new Map(); for (const k of its) { const ps = pOf(k); if (!ps.length) continue; const key = ps.map(q => q.key).join('|'); if (!fm.has(key)) fm.set(key, { ps, ks: [] }); fm.get(key).ks.push(k); }
    let off = 0, offMax = 0, outside = 0, overIn = 0;
    for (const { ps, ks } of fm.values()) { const d = ps.reduce((s, q) => s + q.x + q.w / 2, 0) / ps.length, xs = ks.map(k => k.x + k.w / 2), lo = Math.min(...xs), hi = Math.max(...xs), o = Math.abs(d - (lo + hi) / 2); off += o; offMax = Math.max(offMax, o); if (d < lo - 1 || d > hi + 1) outside++;
      const kr = its.filter(i => i.d === ks[0].d && Math.abs(i.y - ks[0].y) < 2 && !ks.includes(i)); if (kr.some(i => i.x + 2 < d && d < i.x + i.w - 2)) overIn++; }
    const sv = new Map(its.map(i => [i, i.x])), sq = squeezeM(sc.items, sc.items.get(ui.sel) || sc.items.get(ui.root)); for (const [i, x] of sv) i.x = x;
    return { sqSum: Math.round(sq.sum), sqMax: Math.round(sq.max), n: its.length, W: Math.round(st.W), gap: Math.round(st.gap), maxGap: Math.round(maxGap), cross: st.cross, thru: st.thru, over: st.over, apart, off: Math.round(off), offMax: Math.round(offMax), outside, overIn }; },
  settleNow() { const c = SC.items.get(ui.sel); return settle(SC.items, c); },
  lines() { SC.lines = sceneLines(SC.items); },
  fresh() { return this.met(computeScene()); },
  cs() { return computeScene(); },
  fit() { fitAll(); },
  focus(id, z) { const st = $('stage'), n = SC.items.get(id); cam.z = z; cam.x = visW() / 2 - (n.x + n.w / 2) * z; cam.y = st.clientHeight / 2 - (n.y + n.h / 2) * z; applyCam(true); },
  noSq(v) { SQUEEZE = !v; },
  time(o, n) { this.scene(o); const t = performance.now(); for (let k = 0; k < n; k++) computeScene(); return (performance.now() - t) / n; },
};
'''
k = s.index('function computeScene() {')
s = s[:k] + hook + s[k:]
open(dst, 'w').write(s)
