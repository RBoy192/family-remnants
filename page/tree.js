{
const pristine = document.documentElement.cloneNode(true);
const DATA = JSON.parse(document.getElementById('family-data').textContent);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
const NM = window.__NAMES || {}, LS = NM.ls, SS = NM.ss;
/* side labels: the tree's own (state.sa / state.sb, set by its owner) win over the page defaults */
const sideName = k => { const v = k === 's' ? state.sa : state.sb; return v ? v + "'s side" : (k === 's' ? NM.a : NM.b); };
const MNAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };
const baseHash = hash(document.getElementById('family-data').textContent);

let state = JSON.parse(JSON.stringify(DATA)), dirty = 0, undoStack = [];
try { const d = JSON.parse(localStorage.getItem(LS) || 'null'); if (d && d.base === baseHash && d.data) { state = d.data; dirty = d.dirty || 1; } else if (d && d.data && d.srv) window.__frStale = { ...d, key: LS }; /* older copy: the website merges it into this one */ } catch (e) {}
/* for the website's auto-sync (site/share.js): read the tree, and mark it saved once it is */
window.__tree = { get state() { return state; }, saved() { dirty = 0; }, get view() { return { page: ui.page, root: ui.root, sel: ui.sel || null }; },
  /* someone else saved: take the merged tree, keep where the viewer is, and rebase undo/redo onto it (fix rewrites old snapshots) */
  replace(d, fix) { liveReplace(d, fix); } };
/* Website add-ons (public/site/map.js etc.) live outside this script. They reach the tree through window.__fr,
   add whole pages (__fr.pages[name] = { view() -> html, after(), leave() }, opened with data-page="name")
   and sections at the top of the details pane's stories (__fr.docs.push({ own(doc) -> true to list it there
   instead of under "Stories and documents", html(id) -> html })). */
window.__fr = { pages: {}, docs: [], emptyHTML: (m, b, a, g) => emptyHTML(m, b, a, g), errorHTML: (m, a) => errorHTML(m, a), esAct: (a, g) => esAct(a, g),
  get state() { return state; }, get ui() { return ui; }, get P() { return P; }, get SC() { return SC; }, get RO() { return RO; }, get OWN() { return OWN; }, ownOK: id => !roFor(id),
  render: a => render(a), commit: (m, b, q) => commit(m, b, q), snapshot: () => snapshot(), openDrawer: (...a) => openDrawer(...a), showPane: () => showPane(), sidebar: () => sidebar(),
  openG: (h, w) => openG(h, w), closeG: () => closeG(), toast: m => toast(m), label: p => label(p), esc: s => esc(s), tone: p => tone(p),
  openStory: id => openStory(id), fileUrl: d => fileUrl(d), fileImg: d => fileImg(d), fileSpace: () => fileSpace(), mbTxt: n => mbTxt(n), spaceBar: () => spaceBar(), findPeople: t => findPeople(t), whyHit: id => hitWhy.get(id) || '',
  privOn: () => privOn(), privData: () => privData(), lineSty: c => lineSty(c), lineInk: c => lineInk(c),
  openSettings: (t, sel) => { openSettings(t); if (sel && window.__frGo) window.__frGo(sel); }, closeSettings: () => closeSettings(), hideCtx: () => hideCtx(), showCtx: (id, x, y) => showCtx(id, x, y), quick: { ids: () => jumpIds(), has: id => jumpIds().includes(id), can: id => P.has(id) && ownCtx(id, 'jump'), toggle: id => quickToggle(id) }, ctxSub: (w, o, f) => ctxSub(w, o, f), closeDrawer: () => closeDrawer(),
  /* tree view tools (public/site/views.js): saved views, focus mode, generation colours */
  get expanded() { return expanded; }, setExpanded: a => { expanded = a; }, get VIEW() { return VIEW; },
  setVIEW: v => { for (const k of ['u', 'v', 'h']) if (v && Number.isFinite(+v[k])) VIEW[k] = Math.min(100, Math.max(0, Math.round(+v[k]))); try { localStorage.setItem(VK, JSON.stringify(VIEW)); } catch (x) {} showView(); syncLook(); },
  select: (id, m) => select(id, m), centerFocus: (a, c) => centerFocus(a, c), panTo: id => panToNode(id, id),
  /* phone edge scrub (public/site/phone-sys.js): jump the camera between generation rows */
  genCount: () => { try { genRail(); } catch (e) {} return grRows.length; },
  genNow: () => { const s = $('stage'); if (!s) return -1; try { genRail(); } catch (e) {} const y = (aimY(s) - cam.y) / cam.z; let b = -1, d = 1e9; grRows.forEach((r, i) => { const k = Math.abs(r - y); if (k < d) { d = k; b = i; } }); return b; },
  genGo: (n, an) => { const s = $('stage'); try { genRail(); } catch (e) {} if (!s || grRows[n] == null) return; cam.y = aimY(s) - grRows[n] * cam.z; applyCam(!!an); }, get dview() { return dview; }, redrawTree: () => redrawTree(), parents: id => parents(id), children: id => children(id), partners: id => partners(id).map(([q]) => q), dirUp: () => dirUp(),
  /* tree bar (public/site/treebar.js): one-tap in-laws toggle (same setting as Settings > Blood relatives only) and Print this view */
  get blood() { return bloodOnly(); }, get every() { return everyOn; }, get everyone() { return everyOn; }, setEvery: on => { on = !!on; if (on === everyOn) return; if (on) everyCam = { x: cam.x, y: cam.y, z: cam.z }; everyOn = on; redrawTree(); if (on) fitAll(); else if (everyCam) { cam.x = everyCam.x; cam.y = everyCam.y; cam.z = everyCam.z; everyCam = null; applyCam(true); } window.dispatchEvent(new CustomEvent('fr-everyone', { detail: { on: everyOn } })); }, setBlood: on => { look().blood = on ? 1 : 0; saveLook(); if ($('bloodC')) $('bloodC').checked = !!on; redrawTree(); }, sceneSVG: () => withPriv(sceneSVG),
  /* record tools (public/site/records.js): data checks, place cleanup, per-person history, document scanner */
  dParts: s => dParts(s), normDate: s => normDate(s), dQual: s => dQual(s), gedDate: s => gedDate(s), skel: s => skel(s), get XF() { return XF; }, famOf: (a, b) => famOf(a, b), roFor: id => roFor(id), siblings: id => siblings(id), clearMarked: () => clearLine(),
  /* Missing info and mistakes page: Missing info on the left (records.js adds the checks on the right) */
  gapsHTML: () => gapsView2(true), dupPairs: () => dupPairs(),
  /* lines of descent (public/site/descent.js): light up every route from an ancestor down to one person */
  showPaths: paths => { paths = paths.filter(p => p.length && p.every(x => P.has(x))); if (!paths.length) return; const all = [...new Set(paths.flat())];
    closeG(); hlPath = paths[0]; hlPaths = paths; gapOne = null; dupPair = null; hlSet = new Set(all);
    ui.root = paths[0][0]; ui.sel = paths[0][paths[0].length - 1]; ui.page = 'tree'; expanded = all.slice();
    render(false); expanded = all.slice(); if (SC && $('world')) drawGrow(SC, computeScene());
    hlBar(); setTimeout(() => fitIds(all), 120); } };
/* search highlights, present mode, kids view (public/site/modes.js) */
Object.assign(window.__fr, { kinName: (a, b) => kinName(a, b), kinExact: (a, b) => kinExact(a, b), givenOf: p => givenOf(p), famNameOf: p => famNameOf(p), relTo: id => relTo(id), fitAll: () => fitAll(), applyCam: a => applyCam(a), isLiving: p => isLiving(p), sideName: k => sideName(k) }); Object.defineProperty(window.__fr, 'cam', { get: () => cam });
{ const r0 = render, d0 = docsHTML, X = window.__fr;
  render = function (animate) {
    for (const k in X.pages) if (k !== ui.page && X.pages[k].leave) X.pages[k].leave();
    const pg = X.pages[ui.page]; if (!pg) return r0.apply(this, arguments);
    sidebar(); const v = $('view'); try { v.innerHTML = pg.view(); v.classList.remove('fill', 'tpg'); if (pg.after) pg.after(); } catch (err) { console.error(err); v.innerHTML = errorHTML(); v.classList.remove('fill', 'tpg'); }
  };
  docsHTML = function (id) {
    const p = P.get(id), all = p.docs; if (!X.docs.length) return d0(id);
    if (all) p.docs = all.filter(d => !X.docs.some(m => m.own && m.own(d)));
    let h; try { h = d0(id); } finally { if (all) p.docs = all; }
    return X.docs.map(m => m.html ? m.html(id) : '').join('') + h;
  }; }
/* each change remembers what it changed (records.js turns the state before and after into a short list of fields),
   so a person's own history can show and undo one edit. __fr.onLog(entry, before) runs as the change is logged. */
{ const c0 = commit, u0 = doUndo, r0 = redo, l0 = logChange, h0 = hlBar, X = window.__fr; let pre = null;
  commit = function (m, before) { pre = typeof before === 'string' ? before : null; try { return c0.apply(this, arguments); } finally { pre = null; } };
  doUndo = function () { pre = snapshot(); try { return u0.apply(this, arguments); } finally { pre = null; } };
  redo = function () { pre = snapshot(); try { return r0.apply(this, arguments); } finally { pre = null; } };
  logChange = function () { l0.apply(this, arguments); if (pre && X.onLog && state.log && state.log.length) { try { X.onLog(state.log[state.log.length - 1], pre); } catch (e) {} } };
  /* a marked group of people on the tree (data checks), with its own bar above the tree */
  let mark = null;
  hlBar = function () { const st = $('stage'); if (mark && hlSet && !hlPath && !dupPair && !gapOne && st) { let b = $('hlbar'); if (!b) { b = document.createElement('div'); b.id = 'hlbar'; b.className = 'hlbar'; st.appendChild(b); } b.innerHTML = mark; return; } mark = null; return h0.apply(this, arguments); };
  X.showMarked = function (ids, bar) {
    ids = ids.filter(x => P.has(x)); if (!ids.length) return;
    closeG(); hlPath = null; dupPair = null; gapOne = null; mark = bar || ''; hlSet = new Set(ids); dupKeep = new Set(ids.flatMap(dupFam));
    ui.root = ids[0]; ui.sel = ids[0]; ui.page = 'tree'; expanded = ids.slice();
    render(false); expanded = ids.slice(); if (SC && $('world')) drawGrow(SC, computeScene());
    hlBar(); setTimeout(() => fitIds([...dupKeep]), 120);
  }; }
function liveReplace(d, fix) {
  state = d;
  if (fix) { undoStack = undoStack.map(fix); redoStack = redoStack.map(r => ({ ...r, s: fix(r.s) })); }
  index();
  if (!P.has(ui.root)) ui.root = P.has(state.start) ? state.start : (state.people[0] || {}).id || null;
  const gone = ui.sel && !P.has(ui.sel);
  render(false);
  if (!dview) return;
  if (!P.has(dview.id) || gone) { closeDrawer(); return; }
  /* refresh the details pane only when it is just showing facts (not an add/remove form, not mid-typing) */
  const body = $('dbody'), a = document.activeElement;
  if (dview.mode === 'view' && !(a && body.contains(a) && a.matches('input,textarea,select,[contenteditable]'))) {
    const top = body.scrollTop; showNow(dview.id); body.scrollTop = top;
  }
}
let SCV = 0; const SCACHE = new Map();
/* any saved setting can change how cards are sized or placed, so it clears the remembered layouts */
try { const si = Storage.prototype.setItem, ri = Storage.prototype.removeItem; Storage.prototype.setItem = function (k, v) { if (this === localStorage && !/-(view-v2|draft-v1|lastlight)$/.test(k)) sceneBump(); return si.call(this, k, v); }; Storage.prototype.removeItem = function (k) { if (this === localStorage) sceneBump(); return ri.call(this, k); }; } catch (e) {}
try { document.fonts.addEventListener('loadingdone', e => { if ([...(e.fontfaces || [])].some(ff => /Source Serif|Inter/i.test(ff.family))) sceneBump(); }); document.fonts.ready.then(() => sceneBump()); } catch (e) {}
let P, kidsOf, famsOf;
function index() {
  if (typeof sceneBump === 'function') sceneBump(); sIdx = null; sMemo = null;
  for (const p of state.people) { if (p.b) p.b = normDate(p.b); if (p.dd) p.dd = normDate(p.dd); }
  P = new Map(state.people.map(p => [p.id, p]));
  kidsOf = new Map(); famsOf = new Map();
  for (const p of state.people) for (const k of ['f', 'm']) if (p[k]) { if (!kidsOf.has(p[k])) kidsOf.set(p[k], []); kidsOf.get(p[k]).push(p.id); }
  /* brothers and sisters run oldest to youngest (left to right); undated ones keep their place after the dated ones */
  for (const l of kidsOf.values()) if (l.length > 1) { const k = l.map((id, i) => { const B = sibDate(P.get(id)); return [id, B ? B.k : Infinity, i]; }); k.sort((x, y) => x[1] === y[1] ? x[2] - y[2] : x[1] < y[1] ? -1 : 1); l.splice(0, l.length, ...k.map(x => x[0])); }
  for (const f of state.fams) for (const id of f.p) { if (!famsOf.has(id)) famsOf.set(id, []); famsOf.get(id).push(f); }
}
index();
const label = p => p ? (p.u ? 'Name not recorded' : p.c ? 'Children' : dispName(p)) : '';
const first = p => (p && !p.u && !p.c && givenOf(p).split(' ')[0]) || label(p).split(' ')[0];
let pMemo = null;
const partners = id => { if (pMemo) { const c = pMemo.get(id); if (c) return c.slice(); } const out = new Map(); for (const f of famsOf.get(id) || []) for (const q of f.p) if (q !== id && P.has(q)) out.set(q, !!f.x); for (const c of kidsOf.get(id) || []) { const k = P.get(c); for (const q of [k.f, k.m]) if (q && q !== id && P.has(q) && !out.has(q)) out.set(q, false); } const r = [...out]; if (pMemo) pMemo.set(id, r.slice()); return r; };
const children = id => [...new Set(kidsOf.get(id) || [])];
const parents = id => { const p = P.get(id); return [p.f, p.m].filter(x => x && P.has(x)); };
const siblings = id => { const p = P.get(id); const s = new Set(); for (const q of parents(id)) for (const c of children(q)) if (c !== id) s.add(c); return [...s]; };
const desc = id => { const s = new Set(), st = [id]; while (st.length) for (const c of children(st.pop())) if (!s.has(c)) { s.add(c); st.push(c); } return s.size; };
const tone = p => p.sd === 's' ? 'var(--sblue)' : p.sd === 'z' ? 'var(--zochre)' : 'var(--fern)';
const tint = p => `color-mix(in srgb, ${tone(p)} 16%, var(--card))`;
const initials = p => p.u ? '?' : label(p).split(/\s+/).slice(0, 2).map(w => w[0]).join('');
const yearOf = p => (p.b || '').match(/\d{4}/)?.[0] || '';
const findByName = (n, nick) => state.people.find(p => p.n === n && (!nick || p.k === nick) && (children(p.id).length || parents(p.id).length));

// UI state
let ui = { page: 'tree', root: null, sel: null, branch: null };
try { const ss = JSON.parse(sessionStorage.getItem(SS) || 'null'), sv = window.__SITE && window.__SITE.view; if (ss) Object.assign(ui, ss); else if (sv && typeof sv === 'object') { if (P.has(sv.root)) ui.root = sv.root; if (P.has(sv.sel)) ui.sel = sv.sel; if (typeof sv.page === 'string' && /^[a-z]{2,12}$/.test(sv.page) && document.querySelector(`[data-page="${sv.page}"]`)) ui.page = sv.page; } sessionStorage.removeItem(SS); } catch (e) {}
const kids0 = children(state.start).filter(c => parents(c).includes(state.wife));
if (!ui.root || !P.has(ui.root)) ui.root = state.start;
/* Quick access: people pinned to the side menu, saved with the tree (state.jump); until someone changes it, the two people the tree starts from */
const jumpIds = () => (Array.isArray(state.jump) ? state.jump : [state.start, state.wife]).filter((x, i, a) => P.has(x) && a.indexOf(x) === i);

/* Branch quick links: the relatives shown under "Branches" come from the BRANCH_LINKS dashboard variable (JSON: {"s":[[name,label,nickname?],...],"z":[...],"d":default name}), so no real names live in the public code. Empty when the variable is not set. */
const BRL = (() => { try { const v = JSON.parse(NM.br || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } })();
const brList = (a) => (Array.isArray(a) ? a : []).filter(e => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string");
/* Tolerant name match for Branches: exact name first, then names that start with (or contain) the listed name, ignoring case. */
const brFind = (n, nick) => {
  /* ignore case, accents, spaces, hyphens, apostrophes and a separate "Al" word, so a listed name split into two words still finds the same name written as one word, and a name without "Al-" finds one with it */
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bal[\s-]+/g, '').replace(/[^a-z0-9\u0600-\u06ff]/g, '');
  const q = norm(n); if (!q) return undefined;
  const ok = p => (children(p.id).length || parents(p.id).length), nm = p => norm(p.n);
  const pool = state.people.filter(ok), withNick = nick ? pool.filter(p => p.k === nick) : [];
  for (const L of nick ? [withNick, pool] : [pool]) {
    const hit = L.find(p => nm(p) === q) || L.find(p => nm(p).startsWith(q)) || L.find(p => nm(p).includes(q));
    if (hit) return hit;
  }
  return undefined;
};
const BR = { s: brList(BRL.s), z: brList(BRL.z) }, BRD = typeof BRL.d === "string" ? BRL.d : null;
if (!ui.branch && BRD) ui.branch = brFind(BRD)?.id;

function sidebar() {
  const named = state.people.filter(p => !p.u && !p.c).length;
  $('count').textContent = `${named} ${named === 1 ? 'person' : 'people'}, ${state.title || NM.count}`;
  document.querySelectorAll('.grp.br h2').forEach((h, i) => { h.textContent = sideName(i ? 'z' : 's'); });
  const gaps = gapList().length;
  $('gapct').textContent = gaps; $('gapct').style.display = gaps ? '' : 'none'; renderDays();
  const rootIds = jumpIds(); $('roots').parentElement.style.display = rootIds.length ? '' : 'none';
  $('roots').innerHTML = rootIds.map(id => { const p = P.get(id); return `<button class="nav${ui.page === 'tree' && ui.root === id ? ' on' : ''}" data-root="${id}" data-qj="1" type="button"><span class="dot" style="background:${tone(p)}"></span><span class="qjn">${esc(label(p))}</span><span class="qjx" role="button" tabindex="0" data-qjx="${id}" aria-label="Remove ${esc(label(p))} from Quick access" title="Remove from Quick access">×</span></button>`; }).join('');
  for (const [k, el] of [['s', 'brs'], ['z', 'brz']]) $(el).innerHTML = BR[k].map(([n, t, nk]) => { const p = brFind(n, nk); if (!p) return ''; return `<button class="nav${ui.page === 'homes' && ui.branch === p.id ? ' on' : ''}" data-branch="${p.id}" type="button"><span class="dot" style="background:${tone(p)}"></span><span>${esc(t)}</span><span class="ct">${desc(p.id)}</span></button>`; }).join('');
  document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === ui.page && !(ui.page === 'tree' && rootIds.includes(ui.root) && false)));
  document.querySelector('.grp.br').hidden = !$('brs').innerHTML.trim() && !$('brz').innerHTML.trim();
  const s = $('save');
  s.classList.toggle('dirty', dirty > 0);
  $('saveT').textContent = dirty ? `${dirty} unsaved change${dirty > 1 ? 's' : ''}` : 'All changes saved';
  $('saveP').textContent = dirty ? NM.saveDirty : NM.save;
  $('saveB').hidden = !dirty; if ($('mSave')) $('mSave').hidden = !dirty;
}

// ---------- hourglass tree: ancestors above, descendants below ----------
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof look === 'function' && !!look().rm);
function primaryPartner(id) {
  const ps = partners(id).filter(([q]) => P.has(q) && !P.get(q).c);
  if (!ps.length) return null;
  const score = ([q, ex]) => children(id).filter(c => parents(c).includes(q)).length * 10 + (ex ? 0 : 5) + (P.get(q).u ? 0 : 1);
  return ps.sort((a, b) => score(b) - score(a))[0][0];
}
const ancAt = (r, d, k) => { let id = r; for (let i = d - 1; i >= 0; i--) { if (!id) return null; const p = P.get(id); id = (k >> i) & 1 ? p.m : p.f; } return id && P.has(id) ? id : null; };
const BH = d => d === 0 ? 82 : Math.abs(d) === 1 ? 78 : Math.abs(d) === 2 ? 64 : 58;
const BWmax = d => d === 0 ? 250 : Math.abs(d) === 1 ? 220 : Math.abs(d) === 2 ? 190 : Math.abs(d) === 3 ? 150 : 120;
const UPN = ['', 'Parents', 'Grandparents', 'Great-grandparents', 'Great-great-grandparents'];
const DOWNN = ['', 'Children', 'Grandchildren'];

function buildLayout(focus, availW) {
  const pp = primaryPartner(focus);
  const roots = pp ? [focus, pp] : [focus];
  const up = pp ? 3 : 4;
  let maxUp = 0;
  for (let d = 1; d <= up; d++) for (const r of roots) for (let k = 0; k < 2 ** d; k++) if (ancAt(r, d, k) || (d > 1 && ancAt(r, d - 1, k >> 1))) maxUp = Math.max(maxUp, d);
  if (!maxUp) maxUp = 1;
  // descendants
  const kidsF = children(focus).map(c => P.get(c)).sort((a, b) => (parents(b.id).includes(pp) - parents(a.id).includes(pp)) || (yearOf(a) || 9999) - (yearOf(b) || 9999));
  const units = kidsF.map(k => { const kp = primaryPartner(k.id); const gk = children(k.id).map(c => P.get(c)); const own = 170 + (kp ? 162 : 0); const gw = gk.length ? gk.length * 140 + (gk.length - 1) * 10 : 0; return { k, kp, gk, w: Math.max(own, gw) }; });
  const descW = units.reduce((s, u) => s + u.w, 0) + Math.max(0, units.length - 1) * 30;
  const W = Math.max(availW, 960, descW + 60);
  const nodes = [], lines = [], labels = [];
  let y = 0; const rowY = {};
  const depths = []; for (let d = maxUp; d >= 1; d--) depths.push(-d); depths.push(0); if (units.length) depths.push(1); if (units.some(u => u.gk.length)) depths.push(2);
  for (const d of depths) { rowY[d] = y + 38; y += 38 + BH(d) + 40; }
  const H = y;
  const fW = BWmax(0), gap = 28;
  const fx = pp ? W / 2 - gap / 2 - fW : W / 2 - fW / 2;
  const at = new Map();
  const add = (n) => { nodes.push(n); if (n.id && !at.has(n.id)) at.set(n.id, n); return n; };
  const fN = add({ key: 'f', id: focus, x: fx, y: rowY[0], w: fW, h: BH(0), d: 0 });
  const pN = pp ? add({ key: 'p', id: pp, x: W / 2 + gap / 2, y: rowY[0], w: fW, h: BH(0), d: 0 }) : null;
  if (pN) lines.push({ k: 'm', d: `M${fN.x + fN.w} ${fN.y + fN.h / 2}H${pN.x}`, ex: partners(focus).find(([q]) => q === pp)?.[1] });
  // siblings beside each person in the middle row
  const sibRow = (who, node, dir) => {
    const sibs = siblings(who).filter(s => s !== pp && s !== focus).map(s => P.get(s)).sort((a, b) => (yearOf(a) || 9999) - (yearOf(b) || 9999));
    if (!sibs.length) return;
    const sw = 168, sh = BH(1), sg = 14, my = node.y - 20, ncx = node.x + node.w / 2;
    const list = dir < 0 ? sibs.slice().reverse() : sibs;
    let d = '';
    list.forEach((s, i) => {
      const x = dir < 0 ? node.x - (i + 1) * (sw + sg) : node.x + node.w + sg + i * (sw + sg) + (dir > 0 && node === fN && pN ? 0 : 0);
      const sn = add({ key: `s${who}-${s.id}`, id: s.id, x, y: node.y + (node.h - sh) / 2, w: sw, h: sh, d: 0, sib: 1 });
      d += `M${x + sw / 2} ${sn.y}V${my}H${ncx}`;
    });
    lines.push({ k: 'sib' + who, d });
  };
  if (pN) { sibRow(focus, fN, -1); sibRow(pp, pN, 1); }
  else sibRow(focus, fN, -1);
  // ancestors per half
  roots.forEach((r, hi) => {
    const x0 = pp ? (hi ? W / 2 + 10 : 0) : 0, hw = pp ? W / 2 - 10 : W;
    const rowNodes = { 0: [hi ? pN : fN] };
    for (let d = 1; d <= maxUp; d++) {
      rowNodes[d] = [];
      const n = 2 ** d, cw = hw / n, bw = Math.min(BWmax(-d), cw - 8);
      for (let k = 0; k < n; k++) {
        const id = ancAt(r, d, k), child = d === 1 ? rowNodes[0][0] : rowNodes[d - 1][k >> 1];
        const pc = x0 + ((k >> 1) * 2 + 1) * cw, x = k % 2 ? pc + 7 : pc - 7 - bw, yy = rowY[-d];
        let node = null;
        if (id) node = add({ key: `a${hi}-${d}-${k}`, id, x, y: yy, w: bw, h: BH(-d), d: -d });
        else if (child && child.id && !P.get(child.id).c && d <= maxUp) node = add({ key: `a${hi}-${d}-${k}`, add: child.id, role: k % 2 ? 'm' : 'f', x, y: yy, w: bw, h: BH(-d), d: -d });
        rowNodes[d][k] = node;
      }
      for (let k = 0; k < n; k += 2) {
        const c = d === 1 ? rowNodes[0][0] : rowNodes[d - 1][k >> 1], a = rowNodes[d][k], b = rowNodes[d][k + 1];
        if (!c || !c.id || (!a && !b)) continue;
        const cx = c.x + c.w / 2, cy = c.y, my = cy - 20;
        const xs = [a, b].filter(Boolean).map(q => q.x + q.w / 2), ty = (a || b).y + (a || b).h;
        lines.push({ k: `u${c.key}`, d: `M${cx} ${cy}V${my}M${Math.min(...xs, cx)} ${my}H${Math.max(...xs, cx)}` + xs.map(x => `M${x} ${my}V${ty}`).join(''), dash: [a, b].some(q => q && q.add) });
      }
    }
  });
  // descendants
  if (units.length) {
    const cx0 = pp ? W / 2 : fN.x + fN.w / 2;
    let x = cx0 - descW / 2;
    const kidTops = [];
    for (const u of units) {
      const ux = x + (u.w - (170 + (u.kp ? 162 : 0))) / 2;
      const kn = add({ key: 'k' + u.k.id, id: u.k.id, x: ux, y: rowY[1], w: 170, h: BH(1), d: 1 });
      kidTops.push({ x: kn.x + kn.w / 2, other: parents(u.k.id).includes(pp) || !pp });
      if (u.kp) { const kpn = add({ key: 'kp' + u.kp, id: u.kp, x: ux + 182, y: rowY[1], w: 150, h: BH(1), d: 1, inlaw: 1 }); lines.push({ k: 'km' + u.k.id, d: `M${kn.x + kn.w} ${kn.y + kn.h / 2}H${kpn.x}` }); }
      if (u.gk.length) {
        const gw = u.gk.length * 140 + (u.gk.length - 1) * 10; let gx = x + (u.w - gw) / 2; const gxs = [];
        for (const g of u.gk) { add({ key: 'g' + g.id, id: g.id, x: gx, y: rowY[2], w: 140, h: BH(2), d: 2 }); gxs.push(gx + 70); gx += 150; }
        const sx = u.kp ? kn.x + kn.w + 6 : kn.x + kn.w / 2, sy = u.kp ? kn.y + kn.h / 2 : kn.y + kn.h, my = rowY[2] - 20;
        lines.push({ k: 'gd' + u.k.id, d: `M${sx} ${sy}V${my}M${Math.min(...gxs, sx)} ${my}H${Math.max(...gxs, sx)}` + gxs.map(g => `M${g} ${my}V${rowY[2]}`).join('') });
      }
      x += u.w + 30;
    }
    const sx = pN ? W / 2 : cx0, sy = pN ? fN.y + fN.h / 2 : fN.y + fN.h, my = rowY[1] - 20;
    lines.push({ k: 'kd', d: `M${sx} ${sy}V${my}M${Math.min(...kidTops.map(t => t.x), sx)} ${my}H${Math.max(...kidTops.map(t => t.x), sx)}` + kidTops.map(t => `M${t.x} ${my}V${rowY[1]}`).join('') });
  }
  for (const d of depths) {
    const t = d < 0 ? UPN[-d] : d > 0 ? DOWNN[d] : (pp ? `${first(P.get(focus))} & ${first(P.get(pp))}` : first(P.get(focus)));
    labels.push({ d, y: rowY[d] - 32, t });
  }
  return { nodes, lines, labels, W, H, at, focus, pp, rowY };
}

/* family customs (public/site/customs.js): the tree's own words for someone who has died, honorifics after names,
   faith or heritage on cards, faith milestones on the timeline. Without that file everything reads as before. */
function DW() { const c = window.__frCu; return (c && c.dw()) || 'Passed away'; }
function HON(p) { const c = window.__frCu, h = c && c.hon(p); return h ? ` <span class="hon">${esc(h)}</span>` : ''; }
/* Bookplate cards: a person with a saved picture (a photo tagged with them, else the first photo in their own stories) gets a picture panel on the left of the card */
let PICX = null;
function picFor(id) {
  if (!PICX) {
    const face = {}, own = {};
    for (const q of state.people) for (const d of q.docs || []) {
      if (!fileImg(d) || d.gs || d.sr || d.vm) continue;
      if (!own[q.id]) own[q.id] = d;
      for (const t of Array.isArray(d.tg) ? d.tg : []) if (t && t.p && !face[t.p]) face[t.p] = { d, t };
    }
    PICX = { face, own };
  }
  let x = PICX.face[id], u;
  if (x) { u = fileUrl(x.d); if (u) return { url: u, t: x.t }; }
  x = PICX.own[id]; if (x) { u = fileUrl(x); if (u) return { url: u, t: null }; }
  return null;
}
function picHTML(id) {
  const x = picFor(id); if (!x) return '';
  const t = x.t;
  if (t && t.w > 0 && t.h > 0) return `<span class="pic"><img alt="" draggable="false" src="${esc(x.url)}" style="left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:${Math.round(Math.min(1, Math.max(0, t.x + t.w / 2)) * 100)}% ${Math.round(Math.min(1, Math.max(0, t.y + t.h / 2)) * 100)}%"></span>`;
  return `<span class="pic"><img alt="" draggable="false" src="${esc(x.url)}" style="left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 25%"></span>`;
}
function boxHTML(n) {
  const st = `left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px`;
  if (n.add) return `<button type="button" class="box add" data-k="${n.key}" data-addfor="${n.add}" data-role="${n.role}" style="${st}"><span aria-hidden="true">+</span>Add ${n.role === 'm' ? 'mother' : 'father'}</button>`;
  const p = P.get(n.id), ad = Math.abs(n.d);
  if (p.u && !p.c) { const ks = children(n.id).map(k => P.get(k)), role = ks.some(k => k.m === n.id) ? 'mother' : ks.some(k => k.f === n.id) ? 'father' : 'name'; return `<button type="button" class="box add" data-k="${n.key}" data-id="${n.id}" data-fill="${n.id}" style="${st}" title="Add ${role}"><span aria-hidden="true">+</span>Add ${role}</button>`; }
  const cl = cardLines(p, n), lines = cl.map(t => `<span class="ln">${t}</span>`).join('');
  return `<button type="button" class="box d${n.sib ? 1 : ad}${cl.length > 1 ? ' l2' : ''}${n.w < 110 ? ' narrow' : ''}${n.d === 0 && !n.sib ? ' focus' : ''}${n.sib ? ' sib' : ''}${p.s === 'F' ? ' sf' : p.s === 'M' ? ' sm' : ''}${ui.sel === n.id ? ' on' : ''}${picFor(n.id) ? ' hpic' : ''}" data-k="${n.key}" data-id="${n.id}" style="${st};--sc:${tone(p)}" title="${esc(label(p))}">${picHTML(n.id)}<span class="sd" style="background:${tone(p)}"></span><span class="nm"${p.u ? ' style="font-style:italic;font-weight:400;color:var(--mute)"' : ''}>${esc(cardName(p))}${HON(p)}${p.d ? '<svg class="rip" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="' + esc(DW()) + '"><path d="M7 20V10a5 5 0 0 1 10 0v10"/><path d="M4.5 20h15"/></svg>' : ''}</span>${lines}</button>`;
}

let lastL = null, O = { x: 0, y: 0 }, cam = { x: 0, y: 0, z: 1 }, camInit = false;
/* a name the owner typed for the tree (state.tt marks it) replaces the "<person>'s family tree" heading; owners click the heading to rename */
const customTitle = () => (state.tt && state.title ? state.title : '');
const ttAttr = () => (window.__SITE && window.__SITE.mode === 'owner' ? ' class="renh" tabindex="0" title="Click to rename this tree"' : '');
function treeView() {
  const rp = P.get(ui.root), pp = primaryPartner(ui.root);
  const who = pp ? `${first(rp)} & ${first(P.get(pp))}` : first(rp);
  return `<div class="head"><div><div class="crumb">Family tree</div><h1 id="treeTitle"${ttAttr()}>${esc(customTitle() || (who === 'Your' ? 'Your family tree' : who + "'s family tree"))}</h1><div class="trail" id="trail">${trailHTML()}</div></div>
  <div class="chips tcol"><span class="modesp" aria-hidden="true"></span><button class="btn" type="button" data-reset="1" title="Back to where the tree starts"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>Reset view</button></div></div>
  <div class="stage" id="stage" aria-label="Family tree. Drag to move around, click a name to centre on it.">
    <div class="world" id="world"></div>
    <div class="stitle" aria-hidden="true"><h2>Our Family Tree</h2><div class="tag">Tracing the generations of our family</div></div>
    <div class="zoom"><button class="zb" type="button" data-zoom="-1" aria-label="Zoom out">−</button><button class="zb" type="button" data-zoom="0" aria-label="Centre on selected person"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg></button><button class="zb" type="button" data-zoom="1" aria-label="Zoom in">+</button><button class="zb" type="button" data-fit="1" aria-label="Fit whole tree on screen" title="Fit whole tree on screen">⤢</button></div>${legendHTML()}
    <div class="hint">Drag to move around</div>
  </div>`;
}
function applyCam(animate) {
  const w = $('world'); if (!w) return;
  const now = performance.now(), from = camNow(now);
  /* a long jump (Back to me from the far end of a big tree) must not glide: the browser would slide the whole world's layer across thousands of pixels, which on phones leaves the tree area blank until it lands. Jump straight there with a short fade instead. */
  if (animate && !RM()) { const st = $('stage'), far = Math.max(st ? st.clientWidth : 400, st ? st.clientHeight : 600) * 1.6; if (Math.hypot(cam.x - from.x, cam.y - from.y) > far) { animate = false; w.getAnimations().forEach(a => a.cancel()); w.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); } }
  camGo = animate && !RM() ? { a: from, b: { x: cam.x, y: cam.y, z: cam.z }, t0: now } : null;
  w.style.transition = animate && !RM() ? 'transform .8s cubic-bezier(.22,.8,.24,1)' : 'none';
  w.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
  /* GPU layer only while moving; once still, drop it so the browser re-draws text at the current zoom (crisp, not a stretched bitmap) */
  w.classList.add('cammove'); clearTimeout(applyCam.t); applyCam.t = setTimeout(() => w.classList.remove('cammove'), animate && !RM() ? 950 : 200);
}
/* where the camera is right now, part way through a glide (same .8s cubic-bezier(.22,.8,.24,1) as the CSS transition above) */
let camGo = null;
const camEase = (() => { const B = (t, a, b) => 3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t; return p => { let lo = 0, hi = 1, t = p; for (let k = 0; k < 22; k++) { t = (lo + hi) / 2; if (B(t, .22, .24) < p) lo = t; else hi = t; } return B(t, .8, 1); }; })();
function camNow(t = performance.now()) { if (!camGo) return cam; const k = (t - camGo.t0) / 800; if (k >= 1) { camGo = null; return cam; } const e = camEase(Math.max(0, k)), a = camGo.a, b = camGo.b; return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e }; }
function visW() { const s = $('stage'), r = s.getBoundingClientRect(), d = $('drawer'); const right = d.classList.contains('open') && innerWidth > 900 ? Math.min(r.right, innerWidth - d.getBoundingClientRect().width) : r.right; return Math.max(200, right - r.left); }
/* parts of the stage covered by its own title band (top) and generation rail (left); centring leaves them out */
function aimPad(s) { try { genRail(); } catch (e) {} const r = s.getBoundingClientRect(), t = s.querySelector('.stitle'), g = s.querySelector('.grail'), on = e => e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; return { top: on(t) ? Math.max(0, Math.min(r.height / 3, t.getBoundingClientRect().bottom - r.top)) : 0, left: on(g) ? Math.max(0, Math.min(r.width / 4, g.getBoundingClientRect().right - r.left)) : 0 }; }
function aimX(s) { return (aimPad(s).left + visW()) / 2; }
function focusPoint(L, off, couple) { const f = L.at.get(L.focus); if (!f) return null; const cx = couple && L.pp ? L.W / 2 : f.x + f.w / 2; return { x: off.x + cx, y: off.y + f.y + f.h / 2 }; }
function centerFocus(animate, couple) {
  const s = $('stage'); if (!s || !lastL) return;
  /* aim at the boxes as actually drawn (SC is already flipped for bottom-up), so the couple's middle lands on the middle of the open tree area */
  const it = SC && SC.items.get(lastL.focus), jt = couple && lastL.pp && SC && SC.items.get(lastL.pp);
  let p;
  if (it) { const bs = jt ? [it, jt] : [it]; p = { x: (Math.min(...bs.map(b => b.x)) + Math.max(...bs.map(b => b.x + b.w))) / 2, y: (Math.min(...bs.map(b => b.y)) + Math.max(...bs.map(b => b.y + b.h))) / 2 }; }
  else { const p0 = focusPoint(lastL, O, couple); if (!p0) return; p = dirUp() ? { x: p0.x, y: -p0.y } : p0; }
  cam.x = aimX(s) - p.x * cam.z; cam.y = aimY(s) - p.y * cam.z;
  applyCam(animate);
}
function paintTree(fromId, animate) {
  const world = $('world'), stage = $('stage'); if (!world) return;
  const L = buildLayout(ui.root, Math.max(1100, stage.clientWidth - 80));
  const prevSC = SC, prevL = lastL, prevO = { ...O }, first0 = !camInit;
  if (first0) { const mid = L.nodes.filter(n => n.d === 0), w = Math.max(...mid.map(n => n.x + n.w)) - Math.min(...mid.map(n => n.x)); cam.z = Math.min(1, Math.max(wide() ? .5 : .9, (visW() - 40) / Math.max(w, 600))); cam.x = 0; cam.y = 0; }
  const pa = fromId && prevSC ? prevSC.items.get(fromId) : null, pb = fromId ? L.at.get(fromId) : null;
  if (pa && pb) O = { x: pa.x - pb.x, y: (dirUp() ? -pa.y - pa.h : pa.y) - pb.y };
  else if (!animate && prevL && prevL.at.get(ui.root) && L.at.get(ui.root)) { const a = prevL.at.get(ui.root), b = L.at.get(ui.root); O = { x: prevO.x + a.x - b.x, y: prevO.y + a.y - b.y }; }
  else { const fp = focusPoint(L, { x: 0, y: 0 }, first0); O = { x: (aimX(stage) - cam.x) / cam.z - fp.x, y: (aimY(stage) - cam.y) / cam.z - fp.y }; }
  camInit = true; lastL = L;
  if (animate || !prevSC) expanded = [];
  const sc = computeScene();
  const motion = animate && !RM() && !!prevSC;
  let ghosts = '';
  if (motion) for (const it of prevSC.items.values()) if (it !== pa) ghosts += boxHTML(it).replace('class="box', 'class="box ghost').replace(/ data-id="[^"]*"/, '').replace(/ data-addfor="[^"]*"/, '');
  world.innerHTML = ghosts + sceneHTML(sc); SC = sc;
  $('treeTitle').textContent = (L.pp ? `${first(P.get(L.focus))} & ${first(P.get(L.pp))}` : first(P.get(L.focus))) + "'s family tree"; if ($('treeTitle').textContent === "Your's family tree") $('treeTitle').textContent = 'Your family tree'; if (customTitle()) $('treeTitle').textContent = customTitle();
  document.querySelectorAll('.chip[data-root]').forEach(c => c.classList.toggle('on', c.dataset.root === ui.root));
  if (first0) centerFocus(false, true); else if (animate) centerFocus(true, false); else applyCam(false);
  if (!motion) return;
  world.querySelectorAll('.ghost').forEach(g => { const a = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' }); a.onfinish = () => g.remove(); });
  world.querySelectorAll('.box:not(.ghost)').forEach(el => { if (pa && el.dataset.k === fromId) return; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 220, easing: 'ease-out', fill: 'backwards' }); });
  const svg = world.querySelector('svg.links:not(.ghost)'); if (svg) svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 260, fill: 'backwards' });
}
function focusOn(id, fromId) {
  if (ui.page !== 'tree') { ui.root = id; ui.page = 'tree'; render(true); return; }
  if (id === ui.root) { centerFocus(true); return; }
  ui.root = id; sidebar(); paintTree(fromId || id, true);
}
function zoomBy(dir) {
  const s = $('stage'); if (!s) return;
  if (dir === 0) { centerFocus(true); return; }
  const z2 = Math.min(1.5, Math.max(.05, cam.z * (dir > 0 ? 1.2 : 1 / 1.2)));
  const cx = visW() / 2, cy = s.clientHeight / 2;
  cam.x = cx - (cx - cam.x) * (z2 / cam.z); cam.y = cy - (cy - cam.y) * (z2 / cam.z); cam.z = z2; applyCam(true);
}
// drag to pan, wheel to pan, ctrl+wheel to zoom
let drag = null;
document.addEventListener('pointerdown', e => { const s = e.target.closest('#stage'); if (!s || e.target.closest('.box,.nmenu,.zb,.homeb,.qa,.mm,.legend,.hlbar,.dupcmp,.vt-pill')) return; drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; s.setPointerCapture?.(e.pointerId); s.classList.add('grab'); });
document.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; cam.x = drag.cx + dx; cam.y = drag.cy + dy; applyCam(false); });
document.addEventListener('pointerup', () => { if (drag) { lastMoved = drag.moved; $('stage')?.classList.remove('grab'); drag = null; } });
document.addEventListener('wheel', e => { const s = e.target.closest && e.target.closest('#stage'); if (!s) return; if (e.target.closest('.fr-rc,.rc-in')) return; /* Recent changes list scrolls itself, the tree must not zoom */ e.preventDefault();
  if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) { /* scrolling zooms in and out around the pointer */ const r = s.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; const z2 = Math.min(1.5, Math.max(.05, cam.z * Math.exp(-e.deltaY * .002))); cam.x = px - (px - cam.x) * (z2 / cam.z); cam.y = py - (py - cam.y) * (z2 / cam.z); cam.z = z2; }
  else { cam.x -= e.deltaX; }
  applyCam(false); }, { passive: false });

function homesView() {
  const id = ui.branch, p = P.get(id); if (!p) return `<div class="empty-state">Choose a household from the left.</div>`;
  const ps = partners(id).map(([q]) => P.get(q)).filter(Boolean);
  const kids = children(id).map(c => P.get(c)).sort((a, b) => desc(b.id) - desc(a.id));
  const title = [p, ...ps.slice(0, 1)].map(label).join(' & ');
  let h = `<div class="crumb"><button type="button" data-page="homes">Households</button> / ${esc(title)}</div><div class="head"><div><h1>${esc(title)}</h1><p>${kids.length} children, ${desc(id)} descendants${yearOf(p) ? `. ${esc(first(p))} born ${yearOf(p)}` : ''}.</p></div><button class="btn pri" type="button" data-showtree="${id}">Show on tree</button></div>`;
  if (!kids.length) return h + emptyHTML('This household has no children recorded yet. Add the first child to start the family.', 'Add a child', 'add');
  h += `<table class="hh"><thead><tr><th>Child</th><th>Partner</th><th class="hide">Their children</th><th class="num">Descendants</th></tr></thead><tbody>`;
  kids.forEach((k, i) => {
    const pr = partners(k.id).map(([q]) => `<span data-qa-id="${q}">${esc(label(P.get(q)))}</span>` + (stNote(k.id, q) ? ', ' + stNote(k.id, q) : '')).join('; ');
    const kk = children(k.id).map(c => `<span data-qa-id="${c}">${esc(first(P.get(c)))}</span>`).join(', ');
    h += `<tr data-id="${k.id}" class="${ui.sel === k.id ? 'on' : ''}" style="animation-delay:${i * 25}ms"><td class="n">${esc(label(k))}</td><td>${pr || '<span style="color:var(--mute)">None recorded</span>'}</td><td class="hide" style="color:var(--mute)">${kk || 'None recorded'}</td><td class="num">${desc(k.id)}</td></tr>`;
  });
  return h + `</tbody></table>`;
}
function gapList() {
  const out = [];
  for (const p of state.people) if (p.u && !isPh(p.id)) {
    const kid = (kidsOf.get(p.id) || [])[0]; const pt = partners(p.id)[0];
    const ctx = kid ? `${P.get(kid).s === 'F' || true ? '' : ''}Parent of ${label(P.get(kid))}` : pt ? `Partner of ${label(P.get(pt[0]))}` : 'Relative';
    out.push({ id: p.id, ctx });
  }
  return out;
}
function gapsView() {
  const g = gapList();
  let h = `<div class="crumb">Gaps to fill</div><div class="head"><div><h1>Gaps to fill</h1><p>${g.length} people in the tree have no name recorded. Fill in what you know; family can help with the rest.</p></div></div>`;
  if (!g.length) return h + `<div class="empty-state">Every person in the tree has a name. Nice work.</div>`;
  h += `<div class="gl">` + g.slice(0, 120).map((x, i) => `<div class="gi" style="animation-delay:${Math.min(i, 20) * 20}ms"><div><b>Name not recorded</b><p>${esc(x.ctx)}</p></div><button class="btn" type="button" data-edit="${x.id}">Add name</button></div>`).join('') + `</div>`;
  return h;
}

// empty and error states: one plain sentence and one button (data-es handled below; add-ons call window.__fr.emptyHTML / errorHTML)
function emptyHTML(msg, btn, act, arg) { return `<div class="empty-state"><p>${msg}</p>${btn ? `<button class="btn pri" type="button" data-es="${act}"${arg ? ` data-esa="${esc(arg)}"` : ''}>${btn}</button>` : ''}</div>`; }
function errorHTML(msg, again) { return `<div class="empty-state err-state" role="alert"><h2>Something went wrong</h2><p>${msg || 'This page could not be shown. Your tree is safe and nothing was lost.'}</p><button class="btn pri" type="button" data-es="${again || 'retry'}">Try again</button> <button class="btn" type="button" data-es="home">Back to the family tree</button></div>`; }
function esPerson() { return ui.sel && P.has(ui.sel) ? ui.sel : ui.root && P.has(ui.root) ? ui.root : state.start; }
function esAct(act, arg) {
  const id = esPerson();
  if (act === 'edit') openDrawer(id, 'edit'); else if (act === 'add') openDrawer(id, 'view'); else if (act === 'story') openStory(id);
  else if (act === 'search') { const vis = e => e && e.offsetWidth > 0, b = ['kpB', 'mFind'].map($).find(vis); if (b) b.click(); else $('q').focus(); }
  else if (act === 'share') { const b = $('shareB'); if (b) b.click(); }
  else if (act === 'tree') { ui.page = 'tree'; render(true); }
  else if (act === 'home') { ui.page = 'tree'; render(true); }
  else if (act === 'hfirst') { const b = document.querySelector('.hpick [data-hsel]'); if (b) b.click(); }
  else if (act === 'retry') render(false);
  else if (act === 'page') { const b = document.querySelector(`.side [data-page="${arg}"]`); if (b) b.click(); }
}

// render (no fades)
function render(animate = false) {
  PICX = null;
  sidebar();
  const v = $('view');
  try { v.innerHTML = ui.page === 'tree' ? treeView() : ui.page === 'homes' ? homesView2() : ui.page === 'stats' ? statsView() : ui.page === 'fan' ? fanView() : ui.page === 'time' ? timeView() : ui.page === 'all' ? allView2() : ui.page === 'files' ? filesView() : gapsView2(); }
  catch (err) { console.error(err); v.innerHTML = errorHTML(); v.classList.remove('fill', 'tpg'); return; }
  $('view').classList.toggle('fill', ui.page === 'tree' || ui.page === 'fan'); $('view').classList.toggle('tpg', ui.page === 'tree'); if (ui.page === 'fan') fanAfter();
  if (ui.page === 'tree') { if (animate) { lastL = null; } paintTree(null, animate); }
}
function introAnim() { if (RM()) return; const w = $('world'); if (!w || !lastL) return; const f = lastL.at.get(ui.root); const fx = O.x + f.x + f.w / 2, fy = O.y + f.y + f.h / 2;
  w.querySelectorAll('.box').forEach(el => { const n = lastL.nodes.find(q => q.key === el.dataset.k); if (!n || n.id === ui.root) return; const ox = fx - (O.x + n.x + n.w / 2), oy = (dirUp() ? -1 : 1) * (fy - (O.y + n.y + n.h / 2)); el.animate([{ transform: `translate(${ox}px,${oy}px) scale(.6)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 820, delay: 80 + Math.abs(n.d) * 60, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'backwards' }); });
  const s = w.querySelector('svg.links'); if (s) { s.classList.add('wait'); setTimeout(() => s.classList.remove('wait'), 700); } }
let rt, rw = 0; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { const w = $('main').clientWidth; if (ui.page === 'tree' && w !== rw) { rw = w; paintTree(null, false); } }, 140); }).observe($('main'));

// drawer
let dview = null;
function openDrawer(id, mode = 'view', extra, noCenter) {
  let focusName = false; if (mode === 'edit' && !RO) { mode = 'view'; focusName = true; }
  if (OWN !== null && ((mode === 'add' && !(ownAdds(id) || []).includes(extra)) || (mode === 'remove' && !ownCanRemove(id)) || (mode === 'edit' && roFor(id)))) { ownNo(); if (mode !== 'edit') return; mode = 'view'; }
  const body = $('dbody'), dr = $('drawer'), was = dr.classList.contains('open'); body.dataset.pid = id; body.classList.toggle('fr-pro', roFor(id));
  const fill = () => {
    body.innerHTML = mode === 'edit' ? editForm(id) : mode === 'add' ? addForm(id, extra) : mode === 'remove' ? removeView(id) : detail(id);
    nameHelp(body, mode, id);
    $('dmode').textContent = mode === 'edit' ? 'Edit details' : mode === 'add' ? 'Add a relative' : mode === 'remove' ? 'Remove person' : 'Details';
    $('dback').hidden = mode === 'view';
    body.classList.remove('swap');
    const f = focusName && headName(); if (f) focusEnd(f); else { const t = body.querySelector('input[type=text]'); if (t && mode !== 'view') t.focus(); }
    placeHelp(body);
  };
  dview = { id, mode, extra };
  if (was) { body.classList.add('swap'); setTimeout(fill, 150); } else fill();
  if (autoHide ? peek : (!wide() || kept)) { dr.classList.add('open'); dr.setAttribute('aria-hidden', 'false'); } 
}
/* add forms make the card as soon as a name is typed (after a short pause, or on leaving the box); the pane then shows the new person, so more typing edits them */
let addT = 0;
function showNow(id, focusName) {
  const body = $('dbody'); dview = { id, mode: 'view' }; body.classList.remove('swap'); body.innerHTML = detail(id); nameHelp(body, 'view', id); placeHelp(body); $('dmode').textContent = 'Details'; $('dback').hidden = true;
  document.querySelectorAll('.box[data-id],tr[data-id]').forEach(e => e.classList.toggle('on', e.dataset.id === id));
  if (focusName) { const i = headName(); if (i) focusEnd(i); }
}
function autoAdd(f) { clearTimeout(addT); if (!f || !f.isConnected || f.dataset.cancelling || f.dataset.done) return; const n = f.querySelector('[name=n]'); if (!n || !n.value.trim()) return; f.dataset.done = '1'; f.requestSubmit(); }
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('form[data-autoadd]'); if (!f || e.target.name !== 'n') return; clearTimeout(addT); /* no idle timer: adding while still typing replaced the form mid-name; adds happen on Enter or on leaving the form */ });
/* while they fill in other boxes of the form, wait until they leave the form */
document.addEventListener('focusout', e => { const f = e.target.closest && e.target.closest('form[data-autoadd]'); if (f) setTimeout(() => { if (!f.contains(document.activeElement) && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#plist'))) autoAdd(f); }, 0); });
document.addEventListener('keydown', e => { const f = e.target.closest && e.target.closest('form[data-autoadd]'); if (f && e.key === 'Enter' && e.target.tagName === 'INPUT' && !(e.target.closest('.pwrap') && $('plist'))) { e.preventDefault(); if (e.target.name === 'n') autoAdd(f); } });
$('dback').addEventListener('pointerdown', () => { const f = document.querySelector('#dbody form[data-autoadd]'); if (f) { f.dataset.cancelling = '1'; clearTimeout(addT); } });
$('dback').addEventListener('click', () => { if (dview) openDrawer(dview.id, 'view'); });
document.addEventListener('pointerdown', e => { const c = e.target.closest && e.target.closest('form[data-autoadd] [data-cancel]'); if (c) { c.closest('form').dataset.cancelling = '1'; clearTimeout(addT); } }, true);
/* pin or unpin a person (context menu, phone People sheet, details sheet); returns true when they are pinned afterwards */
function quickToggle(id) { if (!P.has(id) || !ownCtx(id, 'jump')) return jumpIds().includes(id); const before = snapshot(), ids = jumpIds(), on = ids.includes(id); state.jump = on ? ids.filter(x => x !== id) : [...ids, id]; commit(`${label(P.get(id))} ${on ? 'removed from' : 'added to'} Quick access`, before); return !on; }
/* the × beside a Quick access name takes it off the list */
function qjRemove(id) { const before = snapshot(), ids = jumpIds(); if (!ids.includes(id)) return; state.jump = ids.filter(x => x !== id); commit(`${label(P.get(id))} removed from Quick access`, before); }
/* Drag any person's name onto the Quick access group in the left panel to add them (mouse/pen; the panel is hidden on phones). Works from tree cards, every chart layout (ring, ladder, starburst, circular/rectangular), households, fan chart, timeline, lists, search results, gaps, files, kids view and recent changes. Add-ons can mark their own names with data-qa-id="<person id>". It only listens: the hold-and-drag link line (linkdrag.js) and pan gestures run as usual, and dropping on the panel is not on a card, so no link question opens. */
(function () {
  let qd = null, over = false, ghost = null;
  const SRC = '#world .box[data-id]:not(.ghost):not(.add), #chV [data-pid], #chV .ch-n[data-id], [data-fan], [data-go], [data-ftree], [data-otdgo], [data-kdgo], [data-kdme], [data-dupdet], [data-patb][data-id], .rcr[data-id], tr[data-id] > td.n, .chip[data-branch], [data-qa-id]';
  const idOf = el => el.dataset.qaId || el.dataset.pid || el.dataset.fan || el.dataset.go || el.dataset.ftree || el.dataset.otdgo || el.dataset.kdgo || el.dataset.kdme || el.dataset.dupdet || el.dataset.id || el.dataset.branch || (el.matches('td.n') && el.parentElement.dataset.id) || '';
  const grp = () => $('roots') && $('roots').parentElement, cls = (c, on) => document.documentElement.classList.toggle(c, on);
  const end = () => { qd = null; over = false; cls('qa-drag', false); const g = grp(); if (g) g.classList.remove('qa-over'); if (ghost) { ghost.remove(); ghost = null; } };
  const hit = (x, y) => { const g = grp(); if (!g) return false; const r = g.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  document.addEventListener('pointerdown', e => {
    end(); if (!e.isPrimary || e.pointerType === 'touch' || (e.pointerType === 'mouse' && e.button !== 0) || RO || OWN !== null) return;
    const t = e.target; if (!t.closest || t.closest('#roots, .nmenu, .ctx, input, textarea, select, [contenteditable="true"]')) return;
    const b = t.closest(SRC); if (!b) return;
    const id = idOf(b); if (!id || !P.has(id) || isPh(id) || P.get(id).c) return;
    qd = { id, x: e.clientX, y: e.clientY, on: false, box: b.matches('#world .box') };
  }, true);
  document.addEventListener('pointermove', e => {
    if (!qd || !e.isPrimary) return;
    if (!qd.on) {
      if (Math.hypot(e.clientX - qd.x, e.clientY - qd.y) <= 5) return; qd.on = true; cls('qa-drag', true);
      try { if (typeof fanDrag !== 'undefined') { fanDrag = null; fanPts.clear(); } } catch (x) {}
      ghost = document.createElement('div'); ghost.className = 'qa-ghost'; ghost.textContent = label(P.get(qd.id)); document.body.appendChild(ghost);
    }
    if (ghost) { ghost.style.left = e.clientX + 14 + 'px'; ghost.style.top = e.clientY + 14 + 'px'; }
    over = hit(e.clientX, e.clientY); const g = grp(); if (g) g.classList.toggle('qa-over', over);
  }, true);
  document.addEventListener('pointerup', e => {
    if (!qd) return; const q = qd, drop = q.on && hit(e.clientX, e.clientY); end();
    if (q.on && (drop || !q.box)) { const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', eat, true); setTimeout(() => document.removeEventListener('click', eat, true), 400); }
    if (!drop || !P.has(q.id)) return;
    const ids = jumpIds(); if (ids.includes(q.id)) { toast(`${label(P.get(q.id))} is already in Quick access`); return; }
    const before = snapshot(); state.jump = [...ids, q.id]; commit(`${label(P.get(q.id))} added to Quick access`, before);
  }, true);
  document.addEventListener('dragstart', e => { if (qd) e.preventDefault(); }, true);
  document.addEventListener('pointercancel', end, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') end(); }, true);
})();
document.addEventListener('click', e => { const x = e.target.closest && e.target.closest('[data-qjx]'); if (!x) return; e.preventDefault(); e.stopImmediatePropagation(); qjRemove(x.dataset.qjx); }, true);
document.addEventListener('keydown', e => { const x = e.target.closest && e.target.closest('[data-qjx]'); if (x && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopImmediatePropagation(); qjRemove(x.dataset.qjx); } }, true);
/* right-click only does something on a person's card; text boxes keep the usual menu for copy and paste */
document.addEventListener('contextmenu', e => { const t = e.target; if (!t || !t.closest) return; if (t.closest('.box[data-id]:not(.ghost),[data-ghost],.fan [data-fan]') || t.closest('input,textarea,select,[contenteditable=""],[contenteditable=true]')) return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
/* auto-save the details pane, tidy dates, calendar picker */
let autoT = 0;
function autoSave(f) { clearTimeout(autoT); if (f && f.isConnected) f.requestSubmit(); }
document.addEventListener('change', e => {
  const el = e.target; if (!el || !el.closest) return;
  if (el.classList.contains('dpi')) { const t = el.closest('.dwrap').querySelector('input[data-date]'); if (el.value) { t.value = normDate(el.value); t.dispatchEvent(new Event('change', { bubbles: true })); } return; }
  if (el.dataset.date) el.value = normDate(el.value);
  const f = el.closest('form[data-auto]'); if (f) autoSave(f);
});
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('form[data-auto]'); if (!f || e.target.type === 'checkbox' || e.target.tagName === 'SELECT') return; clearTimeout(autoT); autoT = setTimeout(() => autoSave(f), 1500); });
/* the name at the top of the details pane is the name box: typing saves like the other fields, Enter or leaving it saves now, Esc puts it back */
function headName() { const h = $('dhd'); return h && h.querySelector('.dnm[contenteditable]'); }
function focusEnd(el) { el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
function nameSync(el) { if (!el.isConnected) return null; const f = $('dbody').querySelector(`form[data-auto][data-id="${el.dataset.id}"]`), i = f && f.querySelector('input[name=n]'); if (!i) return null; i.value = el.textContent.replace(/\s+/g, ' ').trim(); return f; }
/* after a save while they are still typing, refresh the picture and relation line but leave the name alone */
function headRefresh(h, id) {
  if (!h.contains(document.activeElement)) { h.innerHTML = detailHead(id); return; }
  const t = document.createElement('div'); t.innerHTML = detailHead(id);
  for (const s of ['.avatar', '.drel']) { const a = h.querySelector(s), b = t.querySelector(s); if (a && b) a.replaceWith(b); }
  const n = h.querySelector('.dnm'); if (n) n.dataset.nm = P.get(id).n || '';
}
const isHN = el => el && el.classList && el.classList.contains('dnm') && el.isContentEditable;
/* a different surname setting can show another name; typing always starts from the saved one */
document.addEventListener('focusin', e => { const el = e.target; if (isHN(el) && el.textContent !== el.dataset.nm) { el.textContent = el.dataset.nm; focusEnd(el); } });
document.addEventListener('input', e => { const el = e.target; if (!isHN(el)) return; if (!el.textContent) el.innerHTML = ''; const f = nameSync(el); clearTimeout(autoT); if (f && f.querySelector('input[name=n]').value) autoT = setTimeout(() => autoSave(f), 1500); });
document.addEventListener('focusout', e => {
  const el = e.target; if (!isHN(el)) return; const f = nameSync(el); if (!f) return; clearTimeout(autoT);
  const i = f.querySelector('input[name=n]'); if (!i.value) i.value = el.dataset.nm;   // left empty: keep the saved name
  if (i.value) autoSave(f);
  const h = $('dhd'); if (h && h.contains(el) && P.has(f.dataset.id)) h.innerHTML = detailHead(f.dataset.id);
});
document.addEventListener('keydown', e => {
  const el = e.target; if (!isHN(el)) return; const k = (e.key || '').toLowerCase();
  if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); clearTimeout(autoT); el.textContent = el.dataset.nm; nameSync(el); el.blur(); }
  else if ((e.ctrlKey || e.metaKey) && 'biu'.includes(k) && k) e.preventDefault();
}, true);
document.addEventListener('paste', e => { const el = e.target.closest && e.target.closest('.dnm[contenteditable]'); if (!el) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); });
document.addEventListener('drop', e => { if (e.target.closest && e.target.closest('.dnm[contenteditable]')) e.preventDefault(); });
document.addEventListener('keydown', e => { const el = e.target; if (e.key === 'Enter' && el.tagName === 'INPUT' && el.closest && el.closest('form[data-auto]') && !(el.closest('.pwrap') && $('plist') && $('plist').querySelector('[aria-selected=true]'))) { e.preventDefault(); el.blur(); } });
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.dpk'); if (!b) return; e.preventDefault();
  const w = b.closest('.dwrap'), t = w.querySelector('input[data-date]'), d = w.querySelector('.dpi');
  d.value = isoOf(t.value) || '';
  try { d.showPicker(); } catch (x) { d.focus(); d.click(); }
});
/* place boxes suggest real towns as you type ("aja" → Ajax, Ontario, Canada) */
let placeT = 0, placeReq = 0;
function placeHelp(body) {
  body.querySelectorAll('input[name=pl],input[name=dp],input[name=bp],input[name^=mp_]').forEach(inp => {
    if (inp.closest('.pwrap')) return;
    const w = document.createElement('span'); w.className = 'pwrap'; inp.before(w); w.appendChild(inp);
    inp.setAttribute('autocomplete', 'off'); inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-expanded', 'false');
  });
}
function closePlaces() { const l = $('plist'); if (l) { const i = l.parentElement.querySelector('input'); if (i) i.setAttribute('aria-expanded', 'false'); l.remove(); } }
function showPlaces(inp, items) {
  closePlaces(); if (!items.length || document.activeElement !== inp) return;
  const l = document.createElement('div'); l.id = 'plist'; l.className = 'plist'; l.setAttribute('role', 'listbox');
  l.innerHTML = items.map((t, i) => `<button type="button" role="option" data-place="${esc(t)}" aria-selected="false">${esc(t)}</button>`).join('');
  inp.parentElement.appendChild(l); inp.setAttribute('aria-expanded', 'true');
}
function pickPlace(inp, t) { inp.value = t; closePlaces(); inp.dispatchEvent(new Event('change', { bubbles: true })); }
document.addEventListener('input', e => {
  const inp = e.target; if (!inp.closest || !inp.closest('.pwrap')) return;
  const q = inp.value.trim(); clearTimeout(placeT); if (q.length < 2) { closePlaces(); return; }
  placeT = setTimeout(async () => {
    const n = ++placeReq;
    try { const r = await fetch('/api/places?q=' + encodeURIComponent(q), { credentials: 'same-origin' }); if (!r.ok) return; const j = await r.json(); if (n === placeReq) showPlaces(inp, j.places || []); } catch (x) {}
  }, 220);
});
document.addEventListener('mousedown', e => { const b = e.target.closest && e.target.closest('[data-place]'); if (!b) { if (!(e.target.closest && e.target.closest('.pwrap'))) closePlaces(); return; } e.preventDefault(); pickPlace(b.closest('.pwrap').querySelector('input'), b.dataset.place); });
document.addEventListener('keydown', e => {
  const l = $('plist'); if (!l || !e.target.closest || !e.target.closest('.pwrap')) return;
  const bs = [...l.querySelectorAll('[data-place]')], i = bs.findIndex(b => b.getAttribute('aria-selected') === 'true');
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); const k = e.key === 'ArrowDown' ? (i + 1) % bs.length : (i <= 0 ? bs.length - 1 : i - 1); bs.forEach((b, x) => b.setAttribute('aria-selected', String(x === k))); }
  else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); e.stopPropagation(); pickPlace(e.target, bs[i].dataset.place); }
  else if (e.key === 'Escape') { e.stopPropagation(); closePlaces(); }
}, true);
document.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('.pwrap')) setTimeout(() => { if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest('.pwrap')) closePlaces(); }, 150); });
/* name boxes suggest names already in the tree; when adding a relative whose name matches someone already here, offer to link that person instead of making a copy */
function nameHelp(body, mode, id) {
  const ni = body.querySelector('form.ed input[name=n]'); if (!ni) return;
  let dl = $('nameList'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'nameList'; document.body.appendChild(dl); }
  dl.innerHTML = [...new Set(state.people.filter(p => !p.u && !p.c && p.n).map(p => p.n))].sort().map(n => `<option value="${esc(n)}"></option>`).join('');
  ni.setAttribute('list', 'nameList'); ni.setAttribute('autocomplete', 'off');
  if (mode !== 'add') return;
  const box = document.createElement('div'); ni.closest('label').after(box);
  const upd = () => {
    const t = ni.value.trim().toLowerCase();
    const ms = t ? state.people.filter(p => !p.u && !p.c && p.id !== id && (p.n || '').toLowerCase() === t) : [];
    box.innerHTML = ms.length ? `<p style="margin:0 0 4px;font-size:12.5px;color:var(--mute)">Already in the tree:</p>` + ms.map((p, i) => `<label class="chk"><input type="radio" name="link" value="${p.id}"${i ? '' : ' checked'}> Link ${esc(label(p))}${yearOf(p) ? ' (' + yearOf(p) + ')' : ''}, ${esc(relTo(p.id))}</label>`).join('') + `<label class="chk"><input type="radio" name="link" value=""> Add as a new person</label>` : '';
  };
  ni.addEventListener('input', upd); ni.addEventListener('change', upd);
}
function closeDrawer() {
  ui.sel = null; document.querySelectorAll('.box.on,tr.on').forEach(e => e.classList.remove('on')); dview = null;
  if (wide() && kept && !autoHide) { showEmpty(); return; }
  peek = false; $('drawer').classList.remove('open'); $('drawer').setAttribute('aria-hidden', 'true'); syncDock();
}
// on wide screens the details pane is docked on the right: kept open beside the tree, or hidden to the right with a tab to bring it back (remembered on this device)
/* wide screen or phone: kept from the last resize, since reading innerWidth can force a layout */
let wideV = innerWidth > 900; addEventListener('resize', () => { wideV = innerWidth > 900; });
/* One saved-settings object ("family-archive-settings") for plain on/off choices of the tree page. The old separate keys are still read (first read moves the value over), so nothing is lost. */
const STG = (() => { const K = 'family-archive-settings'; let o = null; const load = () => { if (!o) { try { o = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { o = {}; } } return o; };
  return { get(k, legacy) { const a = load(); if (k in a) return a[k]; try { const v = localStorage.getItem(legacy); if (v != null) { a[k] = v; return v; } } catch (e) {} return null; }, set(k, v) { load()[k] = v; try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) {} } };
})();
window.__frSettings = STG;
const PK = 'family-archive-details', wide = () => wideV;
let kept = true; try { kept = localStorage.getItem(PK) !== 'hidden'; } catch (e) {}
const AK = 'family-archive-autohide';
let autoHide = false, peek = false, lastMoved = false; try { autoHide = STG.get('autohide', AK) === '1'; } catch (e) {}
function showEmpty() { $('dbody').innerHTML = `<div class="empty-state" style="margin-top:16px">Click anyone in the tree to see their details here.</div>`; $('dmode').textContent = 'Details'; }
function setKept(v) { kept = v; try { localStorage.setItem(PK, v ? 'kept' : 'hidden'); } catch (e) {} syncDock(); }
function syncDock() {
  const dr = $('drawer'), on = autoHide ? peek : wide() ? kept : dr.classList.contains('open');
  if (on && !dr.classList.contains('open') && !dview) showEmpty();
  dr.classList.toggle('open', on); dr.setAttribute('aria-hidden', String(!on));
  document.querySelector('.app').classList.toggle('docked', wide() && on);
}
addEventListener('resize', syncDock);
// double-click a name to open its details; with auto-hide on, clicking around the tree tucks the pane away again
document.addEventListener('dblclick', e => { const b = e.target.closest && e.target.closest('.box[data-id]'); if (!b) return; peek = true; if (!autoHide && wide() && !kept) setKept(true); else syncDock(); });
document.addEventListener('click', e => { if (!autoHide || !peek || !e.target.closest || !e.target.closest('#stage') || e.target.closest('.zb')) return; if (!e.target.closest('.box') && lastMoved) return; peek = false; syncDock(); }, true);
let sideAuto = false; try { sideAuto = STG.get('sideautohide', 'family-archive-side-autohide') === '1'; } catch (e) {}
document.addEventListener('click', e => { if (!sideAuto || !e.target.closest || !e.target.closest('#stage') || e.target.closest('.zb')) return; if (!e.target.closest('.box') && lastMoved) return; document.querySelector('.app').classList.add('sidecut'); }, true);
$('ahS').addEventListener('change', e => { sideAuto = e.target.checked; try { STG.set('sideautohide', sideAuto ? '1' : '0'); } catch (x) {} });
$('ahC').addEventListener('change', e => { autoHide = e.target.checked; try { STG.set('autohide', autoHide ? '1' : '0'); } catch (x) {} peek = false; syncDock(); });
/* pins: a pinned panel stays open while clicking around the tree; unpinned, it tucks away (the same as the auto-hide settings) */
function syncPins() { $('dpin')?.setAttribute('aria-pressed', String(!autoHide)); $('spin')?.setAttribute('aria-pressed', String(!sideAuto)); }
$('dpin').addEventListener('click', () => { $('ahC').click(); if (!autoHide && wide()) setKept(true); syncPins(); });
$('spin').addEventListener('click', () => { $('ahS').click(); if (!sideAuto) setSide(false); syncPins(); });
$('ahC').addEventListener('change', syncPins); $('ahS').addEventListener('change', syncPins); syncPins();
// the archive sidebar on the left can be hidden too, with a tab on the left edge to bring it back (remembered on this device)
const SK = 'family-archive-sidebar';
function setSide(cut) { try { localStorage.setItem(SK, cut ? 'hidden' : 'shown'); } catch (e) {} document.querySelector('.app').classList.toggle('sidecut', cut); }
function relTo(id) {
  const S = state.start, Z = state.wife, p = P.get(id), g = (f, m, o) => p.s === 'F' ? f : p.s === 'M' ? m : o;
  if (id === S || id === Z) { const o = P.get(id === S ? Z : S); return o ? `${first(o)}'s ${g('wife', 'husband', 'partner')}` : 'Started this tree'; }
  for (const r of [S, Z].filter(x => P.has(x))) { if (siblings(r).includes(id)) return `${first(P.get(r))}'s ${g('sister', 'brother', 'sibling')}`;
    for (let d = 1; d <= 6; d++) for (let k = 0; k < 2 ** d; k++) if (ancAt(r, d, k) === id) { const fem = k % 2 === 1, base = d === 1 ? (fem ? 'mother' : 'father') : d === 2 ? (fem ? 'grandmother' : 'grandfather') : 'great-'.repeat(d - 2) + (fem ? 'grandmother' : 'grandfather'); return `${first(P.get(r))}'s ${base}` + (d >= 2 ? ` (${(k >> (d - 1)) & 1 ? 'mother' : 'father'}'s side)` : ''); } }
  if (children(S).includes(id)) return `${first(P.get(S))}${P.has(Z) ? ' and ' + first(P.get(Z)) : ''}'s ${g('daughter', 'son', 'child')}`;
  return p.sd === 's' ? `On ${first(P.get(S))}'s side` : p.sd === 'z' && P.has(Z) ? `On ${first(P.get(Z))}'s side` : 'Family';
}
function detail(id) {
  const p = P.get(id), ro = roFor(id);
  const li = (ids, note, kind) => ids.length ? ids.map(x => { const [q, ex] = Array.isArray(x) ? x : [x, false]; const r = P.get(q); return relRow(id, q, kind, `<button type="button" data-go="${q}"><span>${esc(label(r))}${ex ? ` <small>${ex === true ? 'separated' : esc(ex)}</small>` : ''}</span><small>${yearOf(r)}</small></button>`); }).join('') : `<p style="color:var(--mute);margin:4px 0">${note}</p>`;
  const fact = (k, v) => `<dt>${k}</dt><dd>${v ? esc(v) : '<span class="empty">Not added</span>'}</dd>`;
  const head = `<div id="dhd">${detailHead(id)}</div>`;
  const facts = ro ? `<dl class="facts">${p.k ? fact('Known as', p.k) : ''}${fact('Born', p.b)}${fact('Birth place', p.pl)}${p.dd ? fact('Died', p.dd) : p.d ? fact('Status', DW()) : ''}${p.dp ? fact('Death place', p.dp) : ''}${p.ns ? fact('Also written', p.ns) : ''}${calcFacts(id)}${fact('Notes', p.nt)}${moreFacts(p)}</dl>`
    : `<dl class="facts" id="dcalc">${calcFacts(id)}</dl>${autoForm(id)}`;
  return `${head}${facts}
  <div class="acts"><button class="btn" type="button" data-relate="${id}">How are we related?</button>${ui.root !== id ? `<button class="btn" type="button" data-root="${id}">Start tree here</button>` : ''}</div>
  ${p.c || (ownAdds(id) && !ownAdds(id).length) ? '' : `<div class="addrel"><h3>Add a relative</h3><div class="ar">${[['parent', 'Parent'], ['sibling', 'Sibling'], ['spouse', 'Spouse'], ['child', 'Child']].filter(([k]) => k !== 'parent' || parents(id).length < 2).filter(([k]) => !ownAdds(id) || ownAdds(id).includes(k)).map(([k, t]) => `<button class="btn" type="button" data-addfor="${id}" data-role="${k}">+ ${t}</button>`).join('')}</div></div>`}
  ${docsHTML(id)}<div class="rel"><h3>Parents</h3>${li(parents(id).map(q => [q, parentWord(id, q)]), 'Not recorded', 'parent')}${parents(id).length < 2 && OWN === null ? `<button type="button" data-addfor="${id}" data-role="${P.get(id).f ? 'm' : 'f'}" style="color:var(--fern);font-family:Inter,sans-serif;font-size:13.5px">+ Add ${P.get(id).f ? 'mother' : 'father'}</button>` : ''}
  ${birthOrderHTML(id)}
  ${partners(id).length ? `<h3>${partners(id).length > 1 ? 'Partners' : 'Partner'}</h3>${li(partners(id).map(([q]) => [q, ro ? stNote(id, q) : '']), '', 'partner')}` : ''}
  ${children(id).length ? `<h3>Children</h3>${li(children(id).map(q => [q, childWord(q, id)]), '', 'child')}` : ''}
  ${siblings(id).length ? `<h3>Siblings</h3>${li(siblings(id).map(q => [q, twinsOf(id).includes(q) ? 'twin' : false]), '', 'sibling')}` : ''}${friendsHTML(id)}</div>
  ${id === state.start || id === state.wife || !ownCanRemove(id) ? '' : P.get(id).u && sibAnchor(id) ? `<div class="dzone"><p style="margin:0;color:var(--mute);font-size:13px">This empty box keeps ${esc(kidNames(id))} linked as siblings. Type their name at the top when you know it.</p></div>` : `<div class="dzone"><button class="btn danger" type="button" data-remove="${id}">Remove from tree</button></div>`}`;
}
function detailHead(id) { const p = P.get(id);
  /* outside view links the name itself is editable; title and suffix stay as they are (they have their own boxes) */
  const nm = roFor(id) ? esc(fullTitle(p)) : `${p.ti ? esc(p.ti) + ' ' : ''}<span class="dnm" contenteditable="true" spellcheck="false" role="textbox" aria-label="Full name" title="Click to change the name" data-ph="Add a name" data-id="${id}" data-nm="${esc(p.u ? '' : p.n || '')}">${p.u ? '' : esc(label(p))}</span>${p.sx ? ' ' + esc(p.sx) : ''}${HON(p)}`;
  return `<div class="avatar" style="background:${tint(p)};color:${tone(p)}">${esc(initials(p))}</div>
  <h2 class="dname">${nm}</h2>${nameExtra(p)}<p class="drel">${esc(relTo(id))}${p.pt ? ' · ' + esc(p.pt) : ''}</p>`; }
function calcFacts(id) { const p = P.get(id), fact = (k, v) => `<dt>${k}</dt><dd>${esc(v)}</dd>`, ab = [p.b, p.dd].some(x => x && dQual(x).q) ? 'about ' : ''; return `${ageTxt(p) ? fact(p.dd ? 'Lived to' : 'Age', ab + (p.dd ? parseInt(ageTxt(p)) + ' years' : ageTxt(p))) : ''}${parentAges(id) ? fact('Parents age at birth', parentAges(id)) : ''}`; }
/* the details pane is the edit form: changes save by themselves (no Edit or Save buttons) */
function autoForm(id) { return editForm(id).replace('data-form="edit"', 'data-form="edit" data-auto="1"').replace(/<label>Full name<input type="text" name="n" value="([^"]*)"[^>]*><\/label>/, '<input type="hidden" name="n" value="$1">').replace(/<div class="acts"><button class="btn pri" type="submit">Save changes<\/button>[\s\S]*?<\/div><\/form>$/, '</form>'); }
function removeView(id) {
  const p = P.get(id), n = esc(label(p)), k = children(id).length, pr = partners(id).length;
  const links = [parents(id).length && 'parents', pr && (pr > 1 ? 'partners' : 'partner'), k && (k > 1 ? `${k} children` : 'child')].filter(Boolean);
  return `<h2 class="dname">Remove ${n}?</h2>
  <p class="drel" style="margin-bottom:18px">${n} will be taken out of the tree.${links.length ? ` Their ${links.join(', ').replace(/, ([^,]*)$/, ' and $1')} stay in the tree, just no longer linked to ${esc(first(p))}.` : ''} ${sibAnchor(id) ? ` ${esc(first(p))} is the only link between ${esc(kidNames(id))}, so a dashed “Add ${children(id).some(k => P.get(k).m === id) ? 'mother' : 'father'}” box takes their place to keep them together as siblings.` : ''} Others see this only after you save for everyone, and you can undo it straight away.</p>
  <div class="acts"><button class="btn danger solid" type="button" data-confirmremove="${id}">Remove ${esc(first(p))}</button><button class="btn" type="button" data-cancel="${id}">Cancel</button></div>`;
}
const fld = (n, l, v, ph = '') => `<label>${l}<input type="text" name="${n}" value="${esc(v || '')}" placeholder="${esc(ph)}"></label>`;
const dfld = (n, l, v, ph = '') => `<label>${l}<span class="dwrap"><input type="text" name="${n}" value="${esc(v || '')}" placeholder="${esc(ph)}" autocomplete="off" data-date="1"><button type="button" class="dpk" aria-label="Pick ${esc(l.toLowerCase())} from a calendar" title="Pick from a calendar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg></button><input type="date" class="dpi" tabindex="-1" aria-hidden="true"></span></label>`;
const RO = !!(window.__SITE && window.__SITE.mode === 'view');
/* relatives invited with the "own details" role: they may change only themselves, their husband or wife and their children,
   and add a husband, wife or child. The site enforces the same rule on every save (src/own-merge.js); this only hides the rest. */
const OWN = window.__SITE && window.__SITE.mode === 'own' ? String(window.__SITE.me || '') : null;
function ownSet() { if (OWN === null) return null; const s = new Set([OWN]); if (P.has(OWN)) { partners(OWN).forEach(([q]) => s.add(q)); children(OWN).forEach(q => s.add(q)); } return s; }
function roFor(id) { if (RO) return true; const s = ownSet(); return !!s && !s.has(id); }
function ownAdds(id) { if (OWN === null) return null; if (id === OWN) return ['spouse', 'child']; return P.has(OWN) && partners(OWN).some(([q]) => q === id) ? ['child'] : []; }
function ownCanRemove(id) { if (OWN === null) return true; const s = ownSet(); if (id === OWN || !s.has(id) || !P.has(id)) return false; const p = P.get(id); return [p.f, p.m, ...partners(id).map(([q]) => q), ...children(id)].filter(x => x && P.has(x)).every(q => s.has(q)); }
function ownCtx(id, k) { if (OWN === null) return true; if (['details', 'down', 'up', 'root', 'relate', 'share'].includes(k)) return true; if (k === 'jump') return false; if (k === 'remove') return ownCanRemove(id); if (k === 'edit') return !isPh(id) && !roFor(id); if (k === 'dead' || k === 'story') return !roFor(id); return (ownAdds(id) || []).includes(k); }
function ownNo() { toast('You can change only your own details, your husband or wife, and your children', false); }
function editForm(id) {
  const p = P.get(id);
  return `<form class="ed" data-form="edit" data-id="${id}" novalidate>
  ${fld('n', 'Full name', p.u ? '' : p.n, 'Name as the family knows it')}${fld('k', 'Known as', p.k, 'Nickname, optional')}${fld('ns', 'Other spellings', p.ns, 'Other ways the name is written, separated by commas')}<label>Sex<select name="s"><option value=""${!p.s ? ' selected' : ''}>Not set</option><option value="F"${p.s === 'F' ? ' selected' : ''}>Female</option><option value="M"${p.s === 'M' ? ' selected' : ''}>Male</option></select></label>
  ${dfld('b', 'Birth date', p.b, 'For example 4 May 2022, or just 1929')}${fld('pl', 'Birth place', p.pl, 'Town, province or state, country')}
  ${dfld('dd', 'Death date', p.dd, 'Optional, for example 2 March 1990')}${fld('dp', 'Death place', p.dp, 'Optional')}
  ${linkSel(p)}<label>Notes<textarea name="nt" placeholder="Stories, work, where they lived">${esc(p.nt || '')}</textarea></label>
  ${moreFields(p)}
  <label class="chk"><input type="checkbox" name="d"${p.d ? ' checked' : ''}> ${esc(DW())}</label>
  <div class="err" id="ferr"></div>
  <div class="acts"><button class="btn pri" type="submit">Save changes</button><button class="btn" type="button" data-cancel="${id}">Cancel</button></div></form>`;
}
function addForm(childId, role) {
  const c = P.get(childId), nm = `<b style="color:var(--ink)">${esc(label(c))}</b>`;
  const sel = (n, l, opts, v) => `<label>${l}<select name="${n}">${opts.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  let extra = '', intro = '', btn = '';
  if (role === 'parent') {
    const opts = [!c.f && ['f', 'Father'], !c.m && ['m', 'Mother']].filter(Boolean);
    if (!opts.length) return `<p style="margin:0 0 14px;color:var(--mute)">Both parents of ${nm} are already recorded.</p><div class="acts"><button class="btn" type="button" data-cancel="${childId}">Back</button></div>`;
    if (opts.length === 1) role = opts[0][0]; else { extra = sel('role', 'Who are you adding?', opts, 'f'); intro = `Adding a parent of ${nm}.`; btn = 'parent'; }
  }
  if (role === 'f' || role === 'm') { intro = `Adding ${role === 'm' ? 'the mother' : 'the father'} of ${nm}.`; btn = role === 'm' ? 'mother' : 'father'; extra += ltSel('parent'); }
  else if (role === 'sibling') { intro = `Adding a sibling of ${nm}. ` + (parents(childId).length ? 'They will share the same parents.' : 'Their parents are not recorded yet, so a blank parent is added to link them. You can name that parent later.'); extra = sel('s', 'Sibling', [['M', 'Brother'], ['F', 'Sister']], 'M'); btn = 'sibling'; }
  else if (role === 'spouse') { intro = `Adding a husband, wife or partner of ${nm}.`; extra = sel('s', 'Husband, wife or partner', [['F', 'Wife'], ['M', 'Husband'], ['', 'Partner']], c.s === 'F' ? 'M' : 'F') + sel('st', 'Relationship', mstList().filter(([k]) => k !== 'unk'), 'mar'); extra += children(childId).filter(k => P.has(k) && !(P.get(k).f && P.get(k).m)).map(k => `<label class="chk"><input type="checkbox" name="kid" value="${k}" checked> Also parent of ${esc(label(P.get(k)))}</label>`).join(''); btn = 'spouse'; }
  else if (role === 'child') {
    intro = `Adding a son or daughter of ${nm}.`; btn = 'child';
    const ps = partners(childId).filter(([q]) => P.has(q) && !P.get(q).c);
    extra = sel('s', 'Son or daughter', [['M', 'Son'], ['F', 'Daughter']], 'M') + ltSel('child') + (ps.length ? sel('o', 'Other parent', [...ps.map(([q]) => [q, label(P.get(q))]), ['', 'Not recorded']], primaryPartner(childId) || '') : '');
  }
  return `<p style="margin:0 0 14px;color:var(--mute)">${intro}</p>
  <form class="ed" data-form="add" data-autoadd="1" data-child="${childId}" data-role="${role}" novalidate>${fld('n', 'Full name', '', 'Name as the family knows it')}${role === 'child' ? surChips() : ''}${extra}${dfld('b', 'Birth date', '', 'Optional')}${fld('pl', 'Birth place', '', 'Optional')}
  <label class="chk"><input type="checkbox" name="d"> ${esc(DW())}</label><div class="err" id="ferr"></div>
  <div class="acts"><button class="btn pri" type="submit" hidden>Add ${btn}</button><button class="btn" type="button" data-cancel="${childId}">Cancel</button></div><p class="xnote" style="margin:0">The card appears as soon as you type a name.</p></form>`;
}

// persistence
function snapshot() { return JSON.stringify(state); }
/* a parent box that is the only thing joining siblings is kept as an empty box, so they stay linked */
function sibAnchor(id) { const ks = children(id); if (ks.length < 2) return false; const o = ks.map(k => { const kp = P.get(k); return kp.f === id ? kp.m : kp.f; }); return !(o[0] && o.every(x => x === o[0])); }
/* an unnamed parent record with children is drawn as a dashed "Add father/mother" placeholder, not a person card */
function isPh(id) { const p = P.get(id); return !!(p && p.u && !p.c && children(id).length); }
function kidNames(id) { const a = children(id).map(k => first(P.get(k))); return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a.join(''); }
function removePerson(id, cd) {
  const p = P.get(id); if (!p || id === state.start || id === state.wife) return;
  const before = snapshot(), name = label(p);
  const done = (m, b) => { if (!cd) return commit(m, b); commit(m, b, true); undoToast(m, { before: b, id, name }); }; /* cd: deleted with the Delete key, so the toast counts down with Undo */
  if (sibAnchor(id)) { /* the person is deleted; a dashed "Add mother/father" placeholder takes their place so the children stay linked as siblings */
    if (p.u) { openDrawer(id, 'edit'); return; }
    const who = kidNames(id), kid = children(id)[0];
    for (const k of Object.keys(p)) if (!['id', 's', 'sd'].includes(k)) delete p[k]; p.n = ''; p.u = 1;
    for (const f of state.fams) f.k = f.k.filter(x => x !== id);
    for (const q of state.people) for (const k of ['fr', 'tw']) if (Array.isArray(q[k])) { q[k] = q[k].filter(x => x !== id); if (!q[k].length) delete q[k]; }
    state.fams = state.fams.filter(f => f.p.length && (f.k.length || f.p.length > 1));
    const wasSel = ui.sel === id; if (ui.root === id) ui.root = kid; if (ui.sel === id) ui.sel = null; if (ui.branch === id) ui.branch = null;
    expanded = expanded.filter(e => e !== id);
    closeDrawer(); done(`Removed ${name}. ${who} stay linked as siblings`, before); if (wasSel && kid && !cd) select(kid, true); return; }
  state.people = state.people.filter(q => q.id !== id);
  for (const q of state.people) { if (q.f === id) delete q.f; if (q.m === id) delete q.m; }
  for (const f of state.fams) { f.p = f.p.filter(x => x !== id); f.k = f.k.filter(x => x !== id); }
  state.fams = state.fams.filter(f => f.p.length && (f.k.length || f.p.length > 1));
  if (ui.root === id) ui.root = state.start;
  if (ui.branch === id) ui.branch = null;
  expanded = expanded.filter(e => e !== id);
  closeDrawer();
  done(`Removed ${name}`, before);
  if (!ui.branch || !P.has(ui.branch)) ui.branch = BRD ? brFind(BRD)?.id : undefined;
}
/* unlinking a relationship from the details pane: both people stay, only the link between them goes (confirm first, then undo from the toast) */
function relRow(a, b, kind, inner) { if (roFor(a) || !kind || (OWN !== null && !(kind === 'partner' || kind === 'child' || (kind === 'parent' && ownSet().has(b))))) return inner; return `<div class="rrow">${inner}${kind === 'partner' ? stPick(a, b) : ''}<button type="button" class="rx" data-unlink="${kind}" data-a="${a}" data-b="${b}" aria-label="Unlink ${esc(label(P.get(b)))}" title="Unlink (keeps both people in the tree)"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>`; }
function sharedKids(a, b) { return children(a).filter(k => parents(k).includes(b)); }
function unlinkOp(kind, a, b) {
  const pa = P.get(a), pb = P.get(b); if (!pa || !pb) return false;
  const cut = (kid, par) => { const k = P.get(kid); if (k.f === par) { delete k.f; delete k.ft; } if (k.m === par) { delete k.m; delete k.mt; } for (const f of state.fams) if (f.p.includes(par)) f.k = f.k.filter(x => x !== kid); };
  if (kind === 'parent') cut(a, b); else if (kind === 'child') cut(b, a);
  else if (kind === 'sibling') { const sh = parents(a).filter(q => parents(b).includes(q)); sh.forEach(q => cut(b, q)); }
  else if (kind === 'partner') { if (sharedKids(a, b).length) return false; for (const f of state.fams) if (f.p.includes(a) && f.p.includes(b)) f.p = f.p.filter(x => x !== b); }
  else if (kind === 'friend') { for (const [x, y] of [[pa, b], [pb, a]]) { x.fr = (x.fr || []).filter(z => z !== y); if (!x.fr.length) delete x.fr; } }
  else return false;
  state.fams = state.fams.filter(f => f.p.length && (f.k.length || f.p.length > 1)); index();
  /* twins who are no longer brother and sister stop being twins */
  for (const x of [a, b]) for (const y of twinsOf(x)) if (!siblings(x).includes(y)) for (const [m, n] of [[x, y], [y, x]]) { const o = P.get(m); o.tw = (o.tw || []).filter(z => z !== n); if (!o.tw.length) delete o.tw; }
  /* an empty "Name not recorded" box left joined to nobody is dropped (one that still links anyone stays, rule 22) */
  const gone = state.people.filter(q => q.u && !q.n && q.id !== state.start && q.id !== state.wife && !children(q.id).length && !parents(q.id).length && !partners(q.id).length && !friendsOf(q.id).length).map(q => q.id);
  if (gone.length) { state.people = state.people.filter(q => !gone.includes(q.id)); for (const f of state.fams) f.p = f.p.filter(x => !gone.includes(x)); state.fams = state.fams.filter(f => f.p.length && (f.k.length || f.p.length > 1)); index(); }
  return true;
}
function linkedSet() { const seen = new Set(), st = [state.start, state.wife].filter(x => x && P.has(x)), fr = new Map();
  for (const q of state.people) for (const x of q.fr || []) { if (!fr.has(x)) fr.set(x, []); fr.get(x).push(q.id); }
  st.forEach(x => seen.add(x));
  while (st.length) { const x = st.pop(); for (const y of [...parents(x), ...children(x), ...partners(x).map(r => r[0]), ...friendsOf(x), ...twinsOf(x), ...(fr.get(x) || [])]) if (P.has(y) && !seen.has(y)) { seen.add(y); st.push(y); } }
  return seen; }
const nameList = ids => { const a = ids.slice(0, 3).map(x => label(P.get(x))); if (ids.length > 3) a.push(`${ids.length - 3} more`); return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a.join(''); };
/* what unlinking would do, worked out on a copy that is put straight back */
function unlinkPreview(kind, a, b) {
  const pa = P.get(a), pb = P.get(b), na = esc(pa.u ? 'this unnamed person' : first(pa)), nb = esc(pb.u ? 'The unnamed person' : label(pb)), g = (p, f, m, o) => p.s === 'F' ? f : p.s === 'M' ? m : o;
  if (kind === 'partner' && sharedKids(a, b).length) return { text: `${nb} and ${na} have children together (${esc(nameList(sharedKids(a, b)))}), so they stay linked through them. To unlink them, first unlink those children from one of them.`, ok: false };
  const before = snapshot(), r0 = linkedSet(), s0 = new Set([...siblings(a), ...siblings(b), a, b].flatMap(x => siblings(x).map(y => [x, y].sort().join(' '))));
  let ok = false, lost = [], split = [], dropped = false;
  try { ok = unlinkOp(kind, a, b); if (ok) { const r1 = linkedSet(); lost = [...r0].filter(x => !r1.has(x) && P.has(x)); dropped = !P.has(b) || !P.has(a); const s1 = new Set([...s0].filter(k => { const [x, y] = k.split(' '); return P.has(x) && P.has(y) && siblings(x).includes(y); })); split = [...s0].filter(k => !s1.has(k)); } }
  finally { state = JSON.parse(before); index(); }
  if (!ok) return { text: 'This link can’t be removed here.', ok: false };
  const sh = kind === 'sibling' ? parents(a).filter(q => parents(b).includes(q)) : [];
  let t = kind === 'parent' ? `${nb} stays in the tree but is no longer recorded as ${na}’s ${g(pb, 'mother', 'father', 'parent')}.`
    : kind === 'child' ? `${nb} stays in the tree but is no longer recorded as ${na}’s ${g(pb, 'daughter', 'son', 'child')}.`
    : kind === 'partner' ? `${nb} and ${na} stay in the tree but are no longer recorded as partners.`
    : kind === 'friend' ? `${nb} and ${na} stay in the tree but are no longer listed as friends.`
    : `${nb} is no longer recorded as a child of ${sh.length > 1 ? `${na}’s parents` : `${na}’s ${g(P.get(sh[0]), 'mother', 'father', 'parent')}`}, so they stop being siblings. ${na} keeps ${g(pa, 'her', 'his', 'their')} parents.`;
  const pairs = split.map(k => k.split(' ')).filter(([x, y]) => !([x, y].includes(a) && [x, y].includes(b)));
  if (pairs.length) { const ppl = [...new Set(pairs.flat())].filter(x => P.has(x)); t += ` <b>Also:</b> ${esc(nameList(ppl))} will no longer ${ppl.length > 2 ? 'all ' : ''}be siblings.`; }
  if (dropped) t += ` The empty box is then taken away, as it links nobody else.`;
  if (lost.length) t += ` <b>Heads up:</b> ${esc(nameList(lost))} will then have no link to the rest of the tree. They stay in the list of people, so you can link them again later.`;
  return { text: t, ok: true };
}
function askUnlink(btn) {
  const row = btn.closest('.rrow'), body = row && row.closest('.rel'); if (!row) return;
  body.querySelectorAll('.rrow.ask').forEach(r => { r.classList.remove('ask'); r.querySelector('.rask')?.remove(); });
  const { unlink: kind, a, b } = btn.dataset, pv = unlinkPreview(kind, a, b);
  row.classList.add('ask');
  row.insertAdjacentHTML('beforeend', `<div class="rask" role="group" aria-label="Unlink ${esc(label(P.get(b)))}"><p>${pv.text}</p><div class="acts">${pv.ok ? `<button class="btn danger solid" type="button" data-dounlink="${kind}" data-a="${a}" data-b="${b}">Unlink</button>` : ''}<button class="btn" type="button" data-nounlink="1">${pv.ok ? 'Cancel' : 'OK'}</button></div></div>`);
  (row.querySelector('[data-dounlink]') || row.querySelector('[data-nounlink]')).focus();
}
function doUnlink(kind, a, b) {
  if (!P.has(a) || !P.has(b)) return; const na = label(P.get(a)), nb = label(P.get(b)), before = snapshot();
  if (!unlinkOp(kind, a, b)) { state = JSON.parse(before); index(); return; }
  const w = { parent: 'parent', child: 'child', partner: 'partner', sibling: 'sibling', friend: 'friend' }[kind];
  commit(`Unlinked ${nb} as ${na}’s ${w}`, before);
  if (P.has(a)) openDrawer(a, 'view', undefined, true);
}
function commit(msg, before, quiet) {
  undoStack.push(before); undoMsgs.push({ m: msg, t: Date.now() }); redoStack = []; if (undoStack.length > 30) { undoStack.shift(); undoMsgs.shift(); }
  dirty++; index(); logChange(msg);
  try { localStorage.setItem(LS, JSON.stringify({ base: baseHash, data: state, dirty })); } catch (e) {}
  if (!quiet) toast(msg, true); render(false);
}
let tt, qT = 0;
/* edits saved as you type are quiet; once typing pauses, a toast offers Undo for the last one so every change can be taken back */
function quietUndo(m) { clearTimeout(qT); qT = setTimeout(() => { if (cdTok || !undoStack.length) return; toast(m, true); }, 1500); }
/* Delete key: the selected person goes at once; the toast counts down 8 seconds with Undo (hovering pauses it). The delete is a normal change, saved and synced straight away, so closing the page keeps it. */
const IS_MAC = /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent || '');
let cdTok = null, cdIv = 0; const HOVER = matchMedia('(hover:hover)');
function cdStop() { clearInterval(cdIv); cdIv = 0; cdTok = null; $('toast').classList.remove('cd'); $('tsec')?.remove(); $('tcd')?.remove(); }
function undoToast(msg, tok) {
  toast(msg, true); clearTimeout(tt); cdTok = tok; const el = $('toast'), T = 8000; let left = T, last = Date.now();
  el.classList.add('cd'); $('toastU').insertAdjacentHTML('beforebegin', '<span class="tsec" id="tsec" aria-hidden="true"></span>'); el.insertAdjacentHTML('beforeend', '<span class="tcd" id="tcd" aria-hidden="true"><i></i></span>');
  $('toastU').setAttribute('aria-label', `Undo: bring back ${tok.name}`);
  const tick = () => { const n = Date.now(); if (!(HOVER.matches && el.matches(':hover'))) left -= n - last; last = n; if (left <= 0) { cdStop(); el.classList.remove('show'); return; } $('tcd').firstChild.style.transform = `scaleX(${left / T})`; $('tsec').textContent = Math.ceil(left / 1000) + 's'; };
  tick(); cdIv = setInterval(tick, 100);
}
function cdUndo() {
  const k = cdTok; cdStop(); if (!k) return;
  if (undoStack[undoStack.length - 1] !== k.before) { toast('Something else changed since. Use History to go back', false); return; }
  doUndo(); if (k.keep) { ui.root = k.keep.root; ui.branch = k.keep.branch; expanded = k.keep.exp; }
  ui.sel = k.id; render(false); if (k.keep && k.keep.dv) openDrawer(k.id); else if (dview && P.has(dview.id)) openDrawer(dview.id); else closeDrawer();
  toast(`Brought back ${k.name}`, false);
}
function quickDelete(id) {
  const p = P.get(id); if (RO || !p) return;
  if (!ownCanRemove(id)) { ownNo(); return; }
  if (id === state.start || id === state.wife) { toast(`${label(p)} can’t be removed. The tree starts from them`, false); return; }
  if (p.u && sibAnchor(id)) { toast('This empty box keeps siblings linked, so it stays', false); return; }
  if (window.__frPrefs && window.__frPrefs.confirmDel && window.__frPrefs.confirmDel()) { openDrawer(id, 'remove'); return; } /* Settings > General > Deleting */
  const keep = { root: ui.root, branch: ui.branch, exp: expanded.slice(), dv: !!(dview && dview.id === id) };
  removePerson(id, true); if (cdTok && cdTok.id === id) cdTok.keep = keep;
}
function toast(msg, undo) { cdStop(); $('toastU').removeAttribute('aria-label'); $('toastT').textContent = msg; $('toastU').hidden = !undo; $('toast').classList.add('show'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('show'), undo ? 7000 : 4200); /* a toast with Undo stays longer */ }
$('toastU').addEventListener('click', () => {
  if (cdTok) { cdUndo(); return; }
  const b = undoStack.pop(); if (!b) return; redoStack.push({ s: snapshot(), m: (undoMsgs.pop() || {}).m || 'Change' });
  state = JSON.parse(b); dirty = Math.max(0, dirty - 1); index();
  try { if (dirty) localStorage.setItem(LS, JSON.stringify({ base: baseHash, data: state, dirty })); else localStorage.removeItem(LS); } catch (e) {}
  toast('Change undone', false); render(false); if (dview && P.has(dview.id)) openDrawer(dview.id); else closeDrawer();
});

async function regenerate() {
  const json = JSON.stringify(state).replace(/</g, '\\u003c');
  let src = null;
  try { const r = await fetch(location.href.split('#')[0], { cache: 'no-store' }); const t = await r.text(); if (t.includes('id="family-data"') && t.includes('data-keep')) src = t; } catch (e) {}
  if (!src) {
    const doc = pristine.cloneNode(true);
    doc.querySelectorAll('script:not([data-keep]):not(#family-data),link:not([data-keep]),style:not([data-keep])').forEach(n => n.remove());
    src = '<!DOCTYPE html>\n' + doc.outerHTML;
  }
  return src.replace(/(<script type="application\/json" id="family-data">)[\s\S]*?(<\/script>)/, (m, a, b) => a + json + b);
}
$('saveB').addEventListener('click', async () => {
  const b = $('saveB'); b.disabled = true; b.textContent = 'Saving…';
  const art = await Promise.race([window.claude?.use?.('artifact'), new Promise(r => setTimeout(() => r(null), 8000))]).catch(() => null);
  if (!art) { b.disabled = false; b.textContent = 'Save for everyone'; toast('Saving for everyone only works on the published page. Your edits are kept in this browser.', false); return; }
  try {
    const html = await regenerate();
    try { sessionStorage.setItem(SS, JSON.stringify({ page: ui.page, root: ui.root, sel: ui.sel, branch: ui.branch })); } catch (e) {}
    try { localStorage.removeItem(LS); } catch (e) {}
    await art.publish(html);
  } catch (e) {
    const code = String(e && (e.code || e.message || e));
    try { localStorage.setItem(LS, JSON.stringify({ base: baseHash, data: state, dirty })); } catch (x) {}
    b.disabled = false; b.textContent = 'Save for everyone';
    toast(/conflict/i.test(code) ? 'Someone saved a newer version first. Reloading theirs.' : /not_writer|not_granted/i.test(code) ? 'You can view this archive but not save to it. Ask the owner for edit access.' : 'Saving failed. Your edits are still here; try again.', false);
  }
});

// how far the tree reaches from the selected person: generations up and down, and steps sideways (1 siblings, 2 first cousins, ...), saved on this device
const VK = 'family-archive-view-v2';
let VIEW = { u: 2, v: 1, h: 1 }; try { const sv = JSON.parse(localStorage.getItem(VK) || '{}'); if (sv && sv.u == null && sv.v != null) sv.u = sv.v; /* older saves had no separate up: it followed down */ Object.assign(VIEW, sv); } catch (e) {}
const VN = ['', 'parents and children', 'grandparents and grandchildren', 'great-grandparents and great-grandchildren', 'four generations each way'], HN = ['', 'siblings', 'first cousins', 'second cousins', 'third cousins'];
function showView() { if ($('ahC')) $('ahC').checked = autoHide; if ($('ahS')) $('ahS').checked = sideAuto; if ($('svuV')) { for (const [i, n] of [['svuV', VU()], ['svdV', VIEW.v], ['shdV', VIEW.h]]) if (document.activeElement !== $(i)) $(i).value = n; } if (!$('vdV')) return; $('vdV').textContent = VIEW.v; $('hdV').textContent = VIEW.h; $('vdN').textContent = !VIEW.v ? 'No children shown' : 'Down to ' + (['', 'children', 'grandchildren', 'great-grandchildren'][VIEW.v] || VIEW.v + ' generations'); if ($('vuN')) $('vuN').textContent = !VU() ? 'No parents shown' : 'Up to ' + (['', 'parents', 'grandparents', 'great-grandparents'][VU()] || VU() + ' generations'); if ($('vuV')) $('vuV').textContent = VU(); $('hdN').textContent = !VIEW.h ? 'No siblings shown' : 'Up to ' + (HN[VIEW.h] || VIEW.h + ' steps sideways'); if (VIEW.v > 2 || VU() > 2 || VIEW.h > 2) $('hdN').textContent += '. Everyone in reach is shown, with dim boxes where a parent is missing'; }
/* Visibility: type a number (0-100) into the box; Enter or leaving the box applies it. Reset goes back to 1 each way (up follows down). */
document.addEventListener('change', e => { const i = e.target; if (!i.dataset || !i.dataset.vin) return; const n = parseInt(i.value, 10), k = i.dataset.vin; if (!Number.isFinite(n)) { i.value = k === 'vu' ? VU() : VIEW[k === 'vd' ? 'v' : 'h']; return; } const c = Math.min(100, Math.max(0, n)); i.value = c; if (k === 'vu') { VIEW.u = c; try { localStorage.setItem(VK, JSON.stringify(VIEW)); } catch (x) {} showView(); syncLook(); redrawTree(); } else { const f = k === 'vd' ? 'v' : 'h'; if (c !== VIEW[f]) stepView(f, c - VIEW[f]); } });
document.addEventListener('keydown', e => { const i = e.target; if (!i.dataset || !i.dataset.vin) return; if (e.key === 'Enter') { e.preventDefault(); i.blur(); } else if (e.key === 'Escape') { e.stopPropagation(); i.value = ''; i.dispatchEvent(new Event('change', { bubbles: true })); i.blur(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); i.value = Math.min(100, Math.max(0, (parseInt(i.value, 10) || 0) + (e.key === 'ArrowUp' ? 1 : -1))); i.dispatchEvent(new Event('change', { bubbles: true })); } }, true);
document.addEventListener('focusin', e => { const i = e.target; if (i.dataset && i.dataset.vin) setTimeout(() => i.select(), 0); });
document.addEventListener('click', e => { if (!e.target.closest || !e.target.closest('#visR')) return; VIEW.u = 2; VIEW.v = 1; VIEW.h = 1; try { localStorage.setItem(VK, JSON.stringify(VIEW)); } catch (x) {} showView(); syncLook(); redrawTree(); });
function stepView(k, dir) {
  VIEW[k] = Math.min(100, Math.max(0, VIEW[k] + dir)); /* 0 hides that direction: no parents, no children, or no siblings */
  try { localStorage.setItem(VK, JSON.stringify(VIEW)); } catch (e) {}
  showView();
  if (ui.page === 'tree' && SC && $('world')) { const prev = SC; drawGrow(prev, computeScene()); }
}
try { showView(); } catch (e) {} /* show the saved Visibility numbers straight away, not 1 1 1 until a button is pressed */
// settings
const TK = 'family-archive-theme';
function getTheme() { try { return localStorage.getItem(TK) || 'light'; } catch (e) { return 'system'; } }
const SUN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
function effectiveTheme() { const v = getTheme(); if (v === 'split') return 'light'; if (v !== 'system') return v; const dt = document.documentElement.dataset.theme; if (dt === 'light' || dt === 'dark') return dt; return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
function applyTheme() { const v = getTheme(); const h = document.documentElement; h.classList.toggle('th-light', v === 'light' || v === 'split'); h.classList.toggle('th-dark', v === 'dark'); h.classList.toggle('th-split', v === 'split'); document.querySelectorAll('.seg [data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === v))); const dark = effectiveTheme() === 'dark'; if ($('modeI')) { $('modeI').innerHTML = dark ? SUN : MOON; $('modeT').textContent = dark ? 'Light mode' : 'Dark mode'; } document.querySelectorAll('.modet').forEach(mq => { mq.innerHTML = dark ? SUN : MOON; mq.title = dark ? 'Light mode' : 'Dark mode'; mq.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); }); }
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) {}
// cross-fade the colours for about 250ms when the person switches light/dark or picks a theme (not on first load, not with reduced motion)
let thFading = false;
function themeFade(fn) { if (thFading || RM() || document.hidden) return fn(); thFading = true; const done = () => { thFading = false; }; if (document.startViewTransition) { try { document.startViewTransition(fn).finished.then(done, done); return; } catch (e) {} } const h = document.documentElement; h.classList.add('thfade'); void h.offsetWidth; try { fn(); } finally { setTimeout(() => { h.classList.remove('thfade'); done(); }, 300); } }
function setTheme(v) { themeFade(() => { try { localStorage.setItem(TK, v); if (v === 'light' || v === 'split') localStorage.setItem('family-archive-lastlight', v); } catch (e) {} applyTheme(); }); }
function lastLight() { try { return localStorage.getItem('family-archive-lastlight') === 'split' ? 'split' : 'light'; } catch (e) { return 'light'; } }
/* chosen light and dark themes (Settings > Themes): saved as family-archive-light / family-archive-dark, shared with the account pages */
const PALK = { l: 'family-archive-light', d: 'family-archive-dark' }, PALDEF = { l: 'classic', d: 'navy' };
const PALOLD = { sage: 'moss', linen: 'clay', gallery: 'harbour', forest: 'moss', walnut: 'clay', graphite: 'harbour' };
function getPal(m) { try { const v = localStorage.getItem(PALK[m]); return PALOLD[v] || v || PALDEF[m]; } catch (e) { return PALDEF[m]; } }
function applyPal() { const h = document.documentElement; [...h.classList].forEach(c => { if (/^p[ld]-/.test(c)) h.classList.remove(c); }); ['l', 'd'].forEach(m => { const v = getPal(m); if (v !== PALDEF[m]) h.classList.add('p' + m + '-' + v); }); document.querySelectorAll('[data-pal]').forEach(b => { const [m, v] = b.dataset.pal.split(':'); b.setAttribute('aria-pressed', String(getPal(m) === v)); }); }
function setPal(m, v) { themeFade(() => setPal0(m, v)); }
function setPal0(m, v) { try { if (v === PALDEF[m]) localStorage.removeItem(PALK[m]); else localStorage.setItem(PALK[m], v); } catch (e) {} applyPal(); if (getTheme() !== 'split' && (effectiveTheme() === 'dark') !== (m === 'd')) setTheme(m === 'd' ? 'dark' : 'light'); }
document.addEventListener('click', e => { const b = e.target.closest('[data-pal]'); if (!b) return; const [m, v] = b.dataset.pal.split(':'); setPal(m, v); });
try { addEventListener('storage', e => { if (e.key === PALK.l || e.key === PALK.d) applyPal(); }); } catch (e) {}
applyPal();
function openSettings(tab) { if (tab === 'lines') tab = 'look'; $('scrim').classList.add('open'); $('modal').classList.add('open'); $('modal').setAttribute('aria-hidden', 'false'); applyTheme(); showView(); lineRows(); setTab(tab || setTabCur, false); setMove(setPos.x, setPos.y); setTimeout(() => $('sett-' + setTabCur)?.focus(), 50); }
function closeSettings() { $('scrim').classList.remove('open'); $('modal').classList.remove('open'); $('modal').setAttribute('aria-hidden', 'true'); }
$('scrim').addEventListener('click', closeSettings);

// the closest person on screen to the people the tree starts from gets an arrow pointing the way back to them
function homeArrow(items) {
  const homes = [state.start, state.wife].filter(x => x && P.has(x));
  if (!homes.length || homes.some(h => items.has(h))) return null;
  const dist = new Map(homes.map(h => [h, 0])); let fr = homes.slice();
  while (fr.length) { const nx = []; for (const x of fr) { const p = P.get(x); for (const y of [p.f, p.m, ...children(x), ...partners(x).map(([q]) => q)]) if (y && P.has(y) && !dist.has(y)) { dist.set(y, dist.get(x) + 1); nx.push(y); } } fr = nx; }
  let best = null; for (const i of items.values()) if (i.id && dist.has(i.id) && (!best || dist.get(i.id) < dist.get(best.id))) best = i;
  if (!best) return null;
  const p = P.get(best.id), d0 = dist.get(best.id), step = q => q && dist.get(q) === d0 - 1;
  let next = [p.f, p.m].find(step), dir = 'up';
  if (!next) { next = children(best.id).find(step); dir = 'down'; }
  if (!next) { next = partners(best.id).map(([q]) => q).find(step); dir = 'side'; }
  return next ? { item: best, next, dir } : null;
}
function homeHTML(h) {
  if (!h) return '';
  const i = h.item, who = [state.start, state.wife].filter(x => x && P.has(x)).map(x => first(P.get(x))).join(' & ');
  const x = h.dir === 'side' ? i.x + i.w + 8 : i.x + i.w / 2, y = h.dir === 'up' ? i.y - 32 : h.dir === 'down' ? i.y + i.h + 6 : i.y + i.h / 2 - 13;
  return `<button type="button" class="homeb${h.dir === 'side' ? ' side' : ''}" data-go="${h.next}" style="left:${x}px;top:${y}px" title="Follow the tree back to ${esc(who)}">${h.dir === 'up' ? '↑' : h.dir === 'down' ? '↓' : '→'} Toward ${esc(who)}</button>`;
}
// create a new tree: a fresh copy of this page holding just the people named, offered as a download
function openNew() { $('scrim').classList.add('open'); $('nmodal').classList.add('open'); $('nmodal').setAttribute('aria-hidden', 'false'); $('newErr').textContent = ''; setTimeout(() => $('newF').querySelector('input').focus(), 50); }
function closeNew() { $('nmodal').classList.remove('open'); $('nmodal').setAttribute('aria-hidden', 'true'); if (!$('modal').classList.contains('open')) $('scrim').classList.remove('open'); }
$('newF').addEventListener('submit', async e => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target)), a = (v.a || '').trim(), b = (v.b || '').trim(), btn = e.target.querySelector('[type=submit]');
  if (!a) { $('newErr').textContent = 'Add your name to start the tree.'; return; }
  btn.disabled = true;
  try {
    const dl = await Promise.race([window.claude?.use?.('downloads'), new Promise(r => setTimeout(() => r(null), 8000))]).catch(() => null);
    if (!dl) { $('newErr').textContent = 'Downloading only works on the published page.'; return; }
    const people = [{ id: 'START', n: a, s: '', sd: 's' }], fams = [];
    if (b) { people.push({ id: 'WIFE', n: b, s: '', sd: 'z' }); fams.push({ p: ['START', 'WIFE'], k: [] }); }
    const json = JSON.stringify({ v: 1, people, fams, start: 'START', wife: b ? 'WIFE' : '', title: b ? `${a} and ${b}'s family` : `${a}'s family` }).replace(/</g, '\\u003c');
    const html = (await regenerate()).replace(/(<script type="application\/json" id="family-data">)[\s\S]*?(<\/script>)/, (m, x, y) => x + json + y);
    await dl.save({ filename: 'family-tree.html', data: html });
    closeNew(); e.target.reset(); toast('Your new tree has downloaded. Open it, or give it to Claude to publish as your own archive.', false);
  } catch (err) { $('newErr').textContent = 'The download did not finish. Try again.'; }
  finally { btn.disabled = false; }
});
$('newX').addEventListener('click', closeNew); $('newC').addEventListener('click', closeNew); $('scrim').addEventListener('click', closeNew);
// import and export: GEDCOM (read and written by Ancestry, FamilySearch, MyHeritage, Gramps and others) and a one-file backup of this archive
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function gedDate(s) {
  const Q = dQual(s), g = x => gedDate1(x), ok = x => x && !/^\(/.test(g(x));
  if ((Q.q === 'abt' || Q.q === 'bef' || Q.q === 'aft') && ok(Q.a)) return { abt: 'ABT', bef: 'BEF', aft: 'AFT' }[Q.q] + ' ' + g(Q.a);
  if (Q.q === 'bet' && ok(Q.a) && ok(Q.b)) return `BET ${g(Q.a)} AND ${g(Q.b)}`;
  if (Q.q === 'dec') return `BET ${Q.y0} AND ${Q.y1}`;
  if (Q.q === 'sea') { const y = +Q.a, k = Q.s === 'fall' ? 'autumn' : Q.s; return { spring: `BET MAR ${y} AND MAY ${y}`, summer: `BET JUN ${y} AND AUG ${y}`, autumn: `BET SEP ${y} AND NOV ${y}`, winter: `BET DEC ${y} AND FEB ${y + 1}` }[k]; }
  return gedDate1(s);
}
function gedDate1(s) {
  const t = String(s || '').trim(); if (!t) return '';
  const m = t.match(/^(?:(\d{1,2})\s+)?([A-Za-z]+)?\s*(\d{4})$/);
  if (m) { const mi = m[2] ? MON.findIndex(x => m[2].toUpperCase().startsWith(x)) : -1; if (!m[2] || mi >= 0) return [m[1], mi >= 0 ? MON[mi] : '', m[3]].filter(Boolean).join(' '); }
  return `(${t.replace(/[()]/g, '')})`;
}
function plainDate(s) {
  let t = String(s || '').trim(); const cv = window.__frCal && window.__frCal.fromGed(t); if (cv) return cv;
  t = t.replace(/^INT (.+?) \((.+)\)$/i, '$2').replace(/^(?:ABT|EST|CAL)\.? /i, 'About ').replace(/^BEF\.? /i, 'Before ').replace(/^AFT\.? /i, 'After ').replace(/^(?:BET|FROM) (.+) (?:AND|TO) (.+)$/i, 'Between $1 and $2').replace(/^TO /i, 'Before ').replace(/^FROM /i, 'After ');
  t = t.replace(/^\((.*)\)$/, '$1'); const full = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return t.replace(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/gi, w => full[MON.indexOf(w.toUpperCase())]);
}
function toGedcom(v7) {
  const L = v7 ? ['0 HEAD', '1 GEDC', '2 VERS 7.0', '1 SOUR FAMILY_ARCHIVE', '2 NAME Family archive'] : ['0 HEAD', '1 SOUR FAMILY_ARCHIVE', '2 NAME Family archive', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8'];
  const xid = new Map(state.people.map((p, i) => [p.id, '@I' + (i + 1) + '@']));
  const fams = new Map(), fk = ps => ps.filter(x => x && P.has(x)).sort().join('|');
  for (const f of state.fams) { const k = fk(f.p); if (!k) continue; if (!fams.has(k)) fams.set(k, { p: k.split('|'), k: new Set(), x: !!f.x }); const g = fams.get(k); if (!g.src) g.src = f; for (const c of f.k) if (P.has(c)) g.k.add(c); if (f.x) g.x = true; }
  for (const p of state.people) { const k = fk([p.f, p.m]); if (!k) continue; if (!fams.has(k)) fams.set(k, { p: k.split('|'), k: new Set(), x: false }); fams.get(k).k.add(p.id); }
  const famList = [...fams.values()], fid = new Map(famList.map((f, i) => [f, '@F' + (i + 1) + '@']));
  const line = (lv, tag, v) => { const parts = String(v ?? '').split(/\r?\n/); L.push(`${lv} ${tag}${parts[0] ? ' ' + parts[0] : ''}`); for (const c of parts.slice(1)) L.push(`${lv + 1} CONT${c ? ' ' + c : ''}`); };
  for (const p of state.people) {
    L.push(`0 ${xid.get(p.id)} INDI`);
    const nm = p.u || p.c ? '' : p.n || '', w = nm.split(/\s+/).filter(Boolean);
    line(1, 'NAME', gedName(p));
    if (nm) { if (p.ti) line(2, 'NPFX', p.ti); const gv = givenOf(p), fm = famNameOf(p); if (gv) line(2, 'GIVN', gv); if (fm) line(2, 'SURN', fm); if (p.sx) line(2, 'NSFX', p.sx); }
    if (p.k) line(2, 'NICK', p.k);
    if (nm && p.pat) line(2, '_PATR', p.pat);
    if (nm && p.lq) line(2, '_LAQB', p.lq); if (nm && p.ku) line(2, '_KUNY', p.ku); if (nm && p.ni) line(2, '_NISB', p.ni);
    if (nm && p.os && v7) { line(2, 'TRAN', p.os); line(3, 'LANG', 'und-' + (scriptOf(p.os) || 'Zyyy')); }
    if (nm && p.os && !v7) { line(1, 'NAME', p.os); line(2, 'TYPE', 'Original script'); }
    if (p.cl) { line(1, 'NATI', p.cl); line(2, 'TYPE', 'Clan or tribe'); }
    line(1, 'SEX', p.s === 'M' ? 'M' : p.s === 'F' ? 'F' : 'U');
    if (p.b || p.pl) { L.push('1 BIRT'); if (p.b) line(2, 'DATE', gedDate(p.b)); if (p.pl) line(2, 'PLAC', p.pl); }
    if (p.d || p.dd) { L.push(p.dd || p.dp ? '1 DEAT' : '1 DEAT Y'); if (p.dd) line(2, 'DATE', gedDate(p.dd)); if (p.dp) line(2, 'PLAC', p.dp); }
    /* burial and grave (public/site/graves.js): cemetery, section/row/plot, inscription and notes go in the burial's NOTE, the pin in PLAC.MAP */
    if (p.bd || p.bp || p.gv) { const g = p.gv && typeof p.gv === 'object' ? p.gv : {}, ll = Array.isArray(g.ll) && g.ll.length === 2 ? g.ll.map(Number) : null; L.push('1 BURI');
      if (p.bd) line(2, 'DATE', gedDate(p.bd)); if (p.bp || g.cm || ll) line(2, 'PLAC', p.bp || g.cm || '');
      if (ll && isFinite(ll[0]) && isFinite(ll[1])) { L.push('3 MAP'); L.push(`4 LATI ${ll[0] < 0 ? 'S' : 'N'}${Math.abs(ll[0]).toFixed(6)}`); L.push(`4 LONG ${ll[1] < 0 ? 'W' : 'E'}${Math.abs(ll[1]).toFixed(6)}`); }
      const nt = [['Cemetery', g.cm], ['Section', g.sec], ['Row', g.row], ['Plot', g.plot], ['Notes', g.nt], ['Inscription', g.ins]].filter(([, v]) => v).map(([k, v]) => k + ': ' + v).join('\n');
      if (nt) line(2, 'NOTE', nt); }
    if (p.nt) line(1, 'NOTE', p.nt);
    for (const f of famList) { if (f.p.includes(p.id)) L.push(`1 FAMS ${fid.get(f)}`); if (f.k.has(p.id)) L.push(`1 FAMC ${fid.get(f)}`); }
  }
  for (const f of famList) {
    L.push(`0 ${fid.get(f)} FAM`);
    const [a, b] = f.p, pa = P.get(a), pb = b && P.get(b);
    const hus = pb && pa.s === 'F' ? b : a, wif = hus === a ? b : a;
    if (hus) L.push(`1 HUSB ${xid.get(hus)}`); if (wif) L.push(`1 WIFE ${xid.get(wif)}`);
    for (const c of f.k) L.push(`1 CHIL ${xid.get(c)}`);
    const sf = f.src, sk = famSt(sf);
    if (sf && (sf.md || sf.mp)) { L.push('1 MARR'); if (sf.md) line(2, 'DATE', gedDate(sf.md)); if (sf.mp) line(2, 'PLAC', sf.mp); }
    if (sk === 'eng') L.push('1 ENGA Y');
    if (sk === 'ann') { L.push(sf.xd ? '1 ANUL' : '1 ANUL Y'); if (sf.xd) line(2, 'DATE', gedDate(sf.xd)); }
    else if (f.x) { L.push(sf && sf.xd ? '1 DIV' : '1 DIV Y'); if (sf && sf.xd) line(2, 'DATE', gedDate(sf.xd)); }
    if (sk !== 'mar') line(1, '_STAT', stName(sk));
  }
  L.push('0 TRLR');
  return L.join('\n') + '\n';
}
function fromGedcom(text) {
  const recs = [], ind = new Map();
  let cur = null, ctx = [];
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const m = raw.match(/^\s*(\d+)\s+(@[^@]+@\s+)?(\w+)(?:\s(.*))?$/); if (!m) continue;
    const lv = +m[1], xref = m[2] ? m[2].trim() : null, tag = m[3].toUpperCase(), val = m[4] || '';
    ctx[lv] = tag; ctx.length = lv + 1;
    if (lv === 0) { cur = xref && (tag === 'INDI' || tag === 'FAM') ? { xref, tag, p: {}, f: { k: [] } } : null; if (cur) recs.push(cur); continue; }
    if (!cur) continue;
    const path = ctx.slice(1).join('.');
    if (cur.tag === 'INDI') {
      const p = cur.p;
      if (path === 'NAME') { cur.ni = (cur.ni || 0) + 1; if (p.n == null) { p.n = val.replace(/\//g, ' ').replace(/\s+/g, ' ').trim(); p._raw = val; } else if (!p._tr && scriptOf(val) !== scriptOf(p.n)) p._tr = val; }
      else if (cur.ni === 1 && (path === 'NAME.TRAN' || path === 'NAME.ROMN') && !p._tr) p._tr = val;
      else if (cur.ni === 1 && path === 'NAME.NPFX') p.ti = val.trim();
      else if (cur.ni === 1 && path === 'NAME.NSFX') p.sx = val.trim();
      else if (cur.ni === 1 && path === 'NAME._PATR') p.pat = val.trim();
      else if (cur.ni === 1 && path === 'NAME._LAQB') p.lq = val.trim(); else if (cur.ni === 1 && path === 'NAME._KUNY') p.ku = val.trim(); else if (cur.ni === 1 && path === 'NAME._NISB') p.ni = val.trim();
      else if (path === 'NATI' && !p.cl) p.cl = val.trim();
      else if (path === 'NAME.NICK' || path === 'NICK') p.k = val.trim();
      else if (path === 'SEX') p.s = val.trim().toUpperCase().startsWith('F') ? 'F' : val.trim().toUpperCase().startsWith('M') ? 'M' : '';
      else if (path === 'BIRT.DATE') p.b = plainDate(val);
      else if (path === 'BIRT.PLAC') p.pl = val.trim();
      else if (tag === 'DEAT' && lv === 1) p.d = 1;
      else if (path === 'DEAT.DATE') { p.d = 1; p.dd = plainDate(val); }
      else if (path === 'DEAT.PLAC') { p.d = 1; p.dp = val.trim(); }
      else if (path === 'BURI.DATE') p.bd = plainDate(val);
      else if (path === 'BURI.PLAC') p.bp = val.trim();
      else if (path === 'BURI.PLAC.MAP.LATI' || path === 'BURI.PLAC.MAP.LONG') { const m = val.trim().match(/^([NSEW])?\s*(-?\d+(?:\.\d+)?)/i); if (m) { const v = +m[2] * (/[SW]/i.test(m[1] || '') ? -1 : 1); (p._ll = p._ll || [])[path.endsWith('LATI') ? 0 : 1] = v; } }
      else if (path === 'BURI.NOTE') p._gn = val;
      else if (path === 'BURI.NOTE.CONT') p._gn = (p._gn || '') + '\n' + val;
      else if (path === 'BURI.NOTE.CONC') p._gn = (p._gn || '') + val;
      else if (path === 'NOTE') p.nt = val;
      else if (path === 'NOTE.CONT') p.nt = (p.nt || '') + '\n' + val;
      else if (path === 'NOTE.CONC') p.nt = (p.nt || '') + val;
    } else {
      const f = cur.f;
      if (path === 'HUSB') f.h = val.trim(); else if (path === 'WIFE') f.w = val.trim(); else if (path === 'CHIL') f.k.push(val.trim()); else if (path === 'DIV') f.dv = 1; else if (path === 'DIV.DATE') { f.dv = 1; f.xd = plainDate(val); } else if (path === 'ANUL') f.an = 1; else if (path === 'ANUL.DATE') { f.an = 1; f.xd = plainDate(val); } else if (path === 'ENGA') f.en = 1; else if (path === 'MARR.DATE') f.md = plainDate(val); else if (path === 'MARR.PLAC') f.mp = val.trim(); else if (path === '_STAT') f.stt = val.trim().toLowerCase();
    }
  }
  const people = [], idOf = x => 'G' + x.replace(/[^A-Za-z0-9]/g, '');
  for (const r of recs) if (r.tag === 'INDI') { const p = r.p, o = { id: idOf(r.xref), n: p.n || '', s: p.s || '', sd: '' }; if (!o.n) o.u = 1; for (const k of ['k', 'b', 'pl', 'nt', 'dd', 'dp', 'ti', 'sx', 'pat', 'lq', 'ku', 'ni', 'cl', 'bd', 'bp']) if (p[k]) o[k] = p[k].trim(); if (o.n) gedNameIn(o, p._raw, p._tr); if (p.d) o.d = 1; const g = gedGrave(p._gn, p._ll); if (g) o.gv = g; if (o.bd || o.bp || o.gv) o.d = 1; people.push(o); ind.set(r.xref, o); }
  const fams = [];
  for (const r of recs) if (r.tag === 'FAM') {
    const f = r.f, h = ind.get(f.h), w = ind.get(f.w), ks = f.k.map(k => ind.get(k)).filter(Boolean);
    for (const k of ks) { if (h) k.f = h.id; if (w) k.m = w.id; }
    const ps = [h, w].filter(Boolean).map(q => q.id); if (!ps.length) continue;
    const o = { p: ps, k: ks.map(k => k.id) }; for (const k of ['md', 'mp', 'xd']) if (f[k]) o[k] = String(f[k]).trim(); const named = f.stt && mstList().find(([, t]) => t.toLowerCase() === f.stt || t.toLowerCase().startsWith(f.stt)); const st = named ? named[0] : f.an ? 'ann' : f.dv ? 'div' : f.en ? 'eng' : ''; if (st) setSt(o, st); fams.push(o);
  }
  if (!people.length) throw new Error('No people found in that file.');
  const start = people.find(p => !p.u) || people[0], sp = fams.find(f => f.p.includes(start.id) && f.p.length > 1);
  return { v: 1, people, fams, start: start.id, wife: sp ? sp.p.find(x => x !== start.id) : '', title: start.n ? `${start.n}'s family` : 'Imported family' };
}
/* a burial NOTE written as "Cemetery: ...", "Section: ...", "Inscription: ..." lines (as toGedcom writes it) back into p.gv; other text becomes the grave's notes */
function gedGrave(note, ll) {
  const g = {}, K = { cemetery: 'cm', section: 'sec', row: 'row', plot: 'plot', notes: 'nt', inscription: 'ins' }; let cur = null;
  for (const ln of String(note || '').split('\n')) { const m = ln.match(/^(Cemetery|Section|Row|Plot|Notes|Inscription):\s?(.*)$/i); if (m) { cur = K[m[1].toLowerCase()]; g[cur] = m[2]; } else if (cur) g[cur] += '\n' + ln; else { cur = 'nt'; g.nt = (g.nt ? g.nt + '\n' : '') + ln; } }
  for (const k in g) { g[k] = String(g[k]).trim(); if (!g[k]) delete g[k]; }
  if (ll && isFinite(ll[0]) && isFinite(ll[1]) && Math.abs(ll[0]) <= 90 && Math.abs(ll[1]) <= 180) g.ll = [+ll[0], +ll[1]];
  return Object.keys(g).length ? g : null;
}
function checkData(d) {
  if (!d || !Array.isArray(d.people) || !Array.isArray(d.fams) || !d.people.every(p => p && typeof p.id === 'string')) throw new Error('That file is not a family archive backup.');
  if (!d.people.some(p => p.id === d.start)) d.start = d.people[0]?.id;
  if (!d.start) throw new Error('No people found in that file.');
  return d;
}
// spreadsheet (CSV) export and import, and a plain-text family directory
const CSVH = ['ID', 'Name', 'Known as', 'Sex', 'Born', 'Birth place', 'Deceased', 'Father ID', 'Mother ID', 'Spouse IDs', 'Separated from IDs', 'Father', 'Mother', 'Spouses', 'Notes', 'Title', 'Family name', 'Naming custom', 'Original script', 'Patronymic or lineage', 'Clan or tribe'];
const csvCell = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function toCSV() {
  const rows = [CSVH];
  for (const p of state.people) {
    const ps = partners(p.id), nm = q => q && P.has(q) ? label(P.get(q)) : '';
    rows.push([p.id, p.u || p.c ? '' : p.n, p.k, p.s === 'M' ? 'Male' : p.s === 'F' ? 'Female' : '', p.b, p.pl, p.d ? 'Yes' : '', p.f, p.m, ps.filter(([, x]) => !x).map(([q]) => q).join('; '), ps.filter(([, x]) => x).map(([q]) => q).join('; '), nm(p.f), nm(p.m), ps.map(([q]) => nm(q)).join('; '), p.nt, p.ti, p.sn, p.nc === 'ff' ? 'Family name first' : p.nc === 'ns' ? 'No fixed family name' : '', p.os, p.pat, p.cl]);
  }
  return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
function fromCSV(text) {
  const rows = parseCSV(text); if (rows.length < 2) throw new Error('That spreadsheet has no people in it.');
  const h = rows[0].map(x => x.trim().toLowerCase()), col = n => h.indexOf(n.toLowerCase());
  if (col('Name') < 0) throw new Error('The spreadsheet needs a Name column. Export one from here to see the layout.');
  const get = (r, n) => { const i = col(n); return i < 0 ? '' : (r[i] || '').trim(); };
  const people = [], ids = new Set(), fams = [], famOf = new Map();
  rows.slice(1).forEach((r, n) => {
    let id = get(r, 'ID').replace(/[^A-Za-z0-9_-]/g, '') || 'C' + (n + 1); while (ids.has(id)) id += 'x'; ids.add(id);
    const sx = get(r, 'Sex').toUpperCase(), o = { id, n: get(r, 'Name'), s: sx.startsWith('M') ? 'M' : sx.startsWith('F') ? 'F' : '', sd: '' };
    if (!o.n) o.u = 1;
    for (const [k, c] of [['k', 'Known as'], ['b', 'Born'], ['pl', 'Birth place'], ['nt', 'Notes'], ['ti', 'Title'], ['sn', 'Family name'], ['os', 'Original script'], ['pat', 'Patronymic or lineage'], ['cl', 'Clan or tribe']]) { const v = get(r, c); if (v) o[k] = v; }
    { const nc = get(r, 'Naming custom').toLowerCase(); if (/first/.test(nc)) o.nc = 'ff'; else if (/no fixed|none/.test(nc)) o.nc = 'ns'; }
    if (/^(y|yes|true|1|deceased)/i.test(get(r, 'Deceased'))) o.d = 1;
    o._f = get(r, 'Father ID'); o._m = get(r, 'Mother ID'); o._sp = get(r, 'Spouse IDs'); o._sx = get(r, 'Separated from IDs');
    people.push(o);
  });
  const has = new Set(people.map(p => p.id)), key = (a, b) => [a, b].filter(Boolean).sort().join('|');
  const fam = (a, b) => { const k = key(a, b); if (!famOf.has(k)) { const f = { p: k.split('|'), k: [] }; famOf.set(k, f); fams.push(f); } return famOf.get(k); };
  for (const p of people) {
    if (has.has(p._f)) p.f = p._f; if (has.has(p._m)) p.m = p._m;
    if (p.f || p.m) fam(p.f, p.m).k.push(p.id);
    for (const [list, x] of [[p._sp, 0], [p._sx, 1]]) for (const q of list.split(/[;,]/).map(s => s.trim()).filter(s => has.has(s) && s !== p.id)) { const f = fam(p.id, q); if (x) f.x = 1; }
    delete p._f; delete p._m; delete p._sp; delete p._sx;
  }
  const start = people.find(p => !p.u) || people[0], sp = fams.find(f => f.p.includes(start.id) && f.p.length > 1);
  return { v: 1, people, fams, start: start.id, wife: sp ? sp.p.find(x => x !== start.id) : '', title: start.n ? `${start.n}'s family` : 'Imported family' };
}
function toText() {
  const nm = q => label(P.get(q)), list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const named = state.people.filter(p => !p.u && !p.c).sort((a, b) => a.n.localeCompare(b.n));
  const out = [`${(state.title || 'Family archive').toUpperCase()}`, `${named.length} people`, ''];
  for (const p of named) {
    out.push(p.n + (p.k ? ` (known as ${p.k})` : '') + (p.d ? ', passed away' : ''));
    if (p.b || p.pl) out.push(`  Born ${[p.b, p.pl].filter(Boolean).join(', ')}`);
    if (parents(p.id).length) out.push(`  Parents: ${list(parents(p.id).map(nm))}`);
    if (partners(p.id).length) out.push(`  ${partners(p.id).length > 1 ? 'Partners' : 'Partner'}: ${list(partners(p.id).map(([q]) => nm(q) + (stNote(p.id, q) ? ` (${stNote(p.id, q)})` : '')))}`);
    if (children(p.id).length) out.push(`  Children: ${list(children(p.id).map(nm))}`);
    if (p.nt) out.push(`  Notes: ${p.nt.replace(/\n/g, ' ')}`);
    out.push('');
  }
  return out.join('\n');
}
// downloads only accept certain file types, so GEDCOM files come inside a .zip (open it to get the .ged file)
function zipOne(name, text) {
  const enc = new TextEncoder(), data = enc.encode(text), fn = enc.encode(name);
  let crc = -1; for (const b of data) { crc ^= b; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1)); } crc = (crc ^ -1) >>> 0;
  const lh = new DataView(new ArrayBuffer(30)), ch = new DataView(new ArrayBuffer(46)), end = new DataView(new ArrayBuffer(22));
  [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [12, 0x21, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, fn.length, 2]].forEach(([o, v, n]) => n === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true));
  [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [14, 0x21, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, fn.length, 2]].forEach(([o, v, n]) => n === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true));
  [[0, 0x06054b50, 4], [8, 1, 2], [10, 1, 2], [12, 46 + fn.length, 4], [16, 30 + fn.length + data.length, 4]].forEach(([o, v, n]) => n === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true));
  return new Blob([lh, fn, data, ch, fn, end], { type: 'application/zip' });
}
// a picture of the tree as it is on screen now, in the current light or dark colours
function sceneSVG() {
  if (ui.page !== 'tree' || !SC || !SC.items.size) return null;
  const cs = getComputedStyle(document.documentElement), cv = n => { const v = cs.getPropertyValue(n).trim(); if (!/\(/.test(v)) return v; const e = document.createElement('i'); e.style.color = `var(${n})`; document.body.appendChild(e); const r = getComputedStyle(e).color; e.remove(); return r; }; /* light-dark() and color-mix() colours (themes, colour-blind modes) turned into plain colours for the picture */
  const col = v => String(v).replace(/var\((--[\w-]+)\)/g, (m, n) => cv(n));
  const its = [...SC.items.values()], pad = 40, top = 70;
  const x0 = Math.min(...its.map(i => i.x)) - pad, y0 = Math.min(...its.map(i => i.y)) - top, x1 = Math.max(...its.map(i => i.x + i.w)) + pad, y1 = Math.max(...its.map(i => i.y + i.h)) + pad;
  const W = Math.round(x1 - x0), H = Math.round(y1 - y0), fit = (s, w, px) => { const n = Math.max(4, Math.floor(w / (px * 0.55))); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const who = [state.start, state.wife].filter(x => x && P.has(x)).map(x => first(P.get(x))).join(' & ');
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x0} ${y0} ${W} ${H}"><rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="${cv('--paper')}"/>`;
  s += `<text x="${x0 + W / 2}" y="${y0 + 38}" text-anchor="middle" font-family="Source Serif 4, Georgia, serif" font-size="24" font-weight="600" fill="${cv('--ink')}">${esc(who ? who + "'s family tree" : 'Our Family Tree')}</text>`;
  for (const l of SC.lines) { const k = lineSty(l.cls); if (k) { s += `<path d="${l.d}" fill="none" stroke="${k.c}" stroke-width="${k.w}"${k.d ? ` stroke-dasharray="${k.d}" stroke-linecap="${k.cap}"` : ''}${k.o < 1 ? ` opacity="${k.o}"` : ''}/>`; continue; } s += `<path d="${l.d}" fill="none" stroke="${lineInk(l.cls)}" stroke-width="${/sep|mar/.test(l.cls || '') ? 2 : /nb/.test(l.cls || '') ? 2.8 : /ph/.test(l.cls || '') ? 1.1 : 1.3}"${/sep/.test(l.cls || '') ? ' stroke-dasharray="11 3 2 3"' : /nb/.test(l.cls || '') ? ' stroke-dasharray="0.1 5" stroke-linecap="round"' : /ph/.test(l.cls || '') ? ' stroke-dasharray="3 3" opacity=".75"' : /dash/.test(l.cls || '') ? ' stroke-dasharray="4 4"' : ''}/>`; }
  for (const i of its) {
    if (!i.id) { s += `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="6" fill="none" stroke="${cv('--frame')}" stroke-dasharray="4 4"/>`; continue; }
    const p = P.get(i.id), big = i.d === 0 && !i.sib && (i.id === ui.root);
    s += `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="6" fill="${i.id === ui.sel ? cv('--sel') : cv('--card')}" stroke="${i.id === ui.sel ? cv('--fern') : cv('--frame')}"/><rect x="${i.x}" y="${i.y + 10}" width="3" height="${i.h - 20}" fill="${col(tone(p))}"/>`;
    s += `<text x="${i.x + 12}" y="${i.y + 26}" font-family="Source Serif 4, Georgia, serif" font-size="${big ? 17 : 14}" font-weight="600" fill="${p.u ? cv('--mute') : cv('--ink')}">${esc(fit(label(p), i.w - 20, big ? 17 : 14))}</text>`;
    const sub = p.b ? 'Born ' + p.b : p.d ? DW() : '';
    if (sub) s += `<text x="${i.x + 12}" y="${i.y + 46}" font-family="Inter, system-ui, sans-serif" font-size="11.5" fill="${cv('--mute')}">${esc(fit(sub, i.w - 20, 11.5))}</text>`;
  }
  return { svg: s + '</svg>', W, H, who };
}
async function svgToPng(svg, W, H) {
  const img = new Image();
  await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  const c = document.createElement('canvas'), k = Math.min(2, 8000 / Math.max(W, H)); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const g = c.getContext('2d'); g.scale(k, k); g.drawImage(img, 0, 0, W, H);
  return await new Promise(r => c.toBlob(r, 'image/png'));
}
async function exportPicture() {
  const r = withPriv(sceneSVG); if (!r) { $('xErr').textContent = 'Open the family tree first: the picture shows the tree as it is on screen.'; return; }
  let png = null; try { png = await svgToPng(r.svg, r.W, r.H); } catch (e) {}
  if (png) saveFile('family-tree.png', png); else saveFile('family-tree.svg', r.svg);
}
function exportPrint() {
  const r = withPriv(sceneSVG); if (!r) { $('xErr').textContent = 'Open the family tree first: the printout shows the tree as it is on screen.'; return; }
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(r.who ? r.who + "'s family tree" : 'Family tree')}</title><style>@page{size:landscape;margin:10mm}html,body{margin:0;background:#fff}svg{display:block;width:100%;height:auto;max-height:100vh}</style></head><body>${r.svg}<script>addEventListener('load',()=>setTimeout(()=>print(),300))<\/script></body></html>`;
  saveFile('family-tree-print.html', html);
}
// add someone else's tree into this one: people with the same name (and the same birth year, when both have one) are treated as the same person
function mergeData(d, pick) {
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const byName = new Map(); for (const p of state.people) if (!p.u && !p.c) { const k = norm(p.n); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(p); }
  const map = new Map(), stamp = Date.now().toString(36), fresh = []; let matched = 0;
  for (const q of d.people) {
    let hit = null;
    if (pick) { const t = pick[q.id] && P.get(pick[q.id]); if (t && ![...map.values()].includes(t.id)) hit = t; } /* match check (site/importx.js): only the people picked there are joined */
    else if (!q.u && !q.c) { const yq = yearOf(q), c = (byName.get(norm(q.n)) || []).filter(p => !yq || !yearOf(p) || yearOf(p) === yq); if (c.length === 1 && ![...map.values()].includes(c[0].id)) hit = c[0]; }
    if (hit) { matched++; map.set(q.id, hit.id); for (const k of ['k', 'b', 'pl', 'nt', 'dd', 'dp', 'ns', 'ti', 'sx', 'bs', 'job', 'co', 'it', 'bd', 'bp', 'cd', 'em', 'ph', 'adr', 'ws']) if (q[k] && !hit[k] && !(k === 'ns' && q[k] === hit.n)) hit[k] = q[k]; if (pick && q.n && q.n.trim().toLowerCase() !== String(hit.n || '').trim().toLowerCase()) { const al = String(hit.ns || '').split(',').map(s => s.trim()).filter(Boolean); if (!al.some(s => s.toLowerCase() === q.n.trim().toLowerCase())) hit.ns = [...al, q.n.trim()].join(', '); } if (q.d) hit.d = 1; if (!hit.s && q.s) hit.s = q.s;
      /* photos, sources and life events from the file are added to a linked person, never replacing what is there (site/importx.js) */
      for (const x of q.docs || []) if (!(hit.docs || []).some(e => (x.fk && e.fk === x.fk) || (x.u && e.u === x.u) || e.id === x.id)) (hit.docs = hit.docs || []).push(x);
      for (const x of q.src || []) if ((hit.src || []).length < 40 && !(hit.src || []).some(e => e.f === x.f && e.fl === x.fl && e.ti === x.ti && e.wh === x.wh)) (hit.src = hit.src || []).push(x);
      if (q.evx && !String(hit.nt || '').includes(q.evx)) hit.nt = [hit.nt, q.evx].filter(Boolean).join('\n\n'); }
    else { const id = 'M' + stamp + String(q.id).replace(/[^A-Za-z0-9]/g, ''), o = { ...q, id }; delete o.f; delete o.m; map.set(q.id, id); if (o.evx) { o.nt = [o.nt, o.evx].filter(Boolean).join('\n\n'); delete o.evx; } state.people.push(o); fresh.push(o); }
  }
  index();
  for (const q of d.people) { const t = P.get(map.get(q.id)); for (const k of ['f', 'm']) if (q[k] && map.has(q[k]) && !t[k]) t[k] = map.get(q[k]); }
  for (const q of d.people) if (Array.isArray(q.fr)) { const t = P.get(map.get(q.id)); for (const x of q.fr) { const o = P.get(map.get(x)); if (!t || !o || t === o) continue; t.fr = (t.fr || []).filter(y => y !== x && P.has(y)); if (!t.fr.includes(o.id)) t.fr.push(o.id); } }
  for (const f of d.fams) {
    const ps = f.p.map(x => map.get(x)).filter(Boolean); if (!ps.length) continue;
    let ex = state.fams.find(g => g.p.length === ps.length && ps.every(x => g.p.includes(x)));
    if (!ex) { ex = { p: ps, k: [] }; if (f.x) ex.x = 1; state.fams.push(ex); }
    for (const k of f.k) { const m = map.get(k); if (m && !ex.k.includes(m)) ex.k.push(m); }
  }
  index();
  for (let pass = 0; pass < 6; pass++) for (const o of fresh) if (!o.sd || o.sd === '') { const n = [...parents(o.id), ...children(o.id), ...partners(o.id).map(([q]) => q)].map(x => P.get(x)).find(x => x && (x.sd === 's' || x.sd === 'z')); if (n) o.sd = n.sd; }
  return { matched, added: fresh.length };
}
let pendingImport = null;
function openX() { pendingImport = null; $('impS').hidden = true; $('xErr').textContent = ''; $('scrim').classList.add('open'); $('xmodal').classList.add('open'); $('xmodal').setAttribute('aria-hidden', 'false'); }
function closeX() { $('xmodal').classList.remove('open'); $('xmodal').setAttribute('aria-hidden', 'true'); if (!$('modal').classList.contains('open') && !$('nmodal').classList.contains('open')) $('scrim').classList.remove('open'); }
async function saveFile(filename, data) {
  const dl = await Promise.race([window.claude?.use?.('downloads'), new Promise(r => setTimeout(() => r(null), 8000))]).catch(() => null);
  if (!dl) { $('xErr').textContent = 'Downloading only works on the published page.'; return; }
  try { await dl.save({ filename, data }); toast(`Downloaded ${filename}`, false); } catch (e) { $('xErr').textContent = 'The download did not finish. Try again.'; }
}
$('expG').addEventListener('click', () => saveFile('family-archive-gedcom.zip', zipOne('family-archive.ged', withPriv(() => toGedcom()))));
$('expG7').addEventListener('click', () => saveFile('family-archive-gedcom7.zip', zipOne('family-archive-gedcom7.ged', withPriv(() => toGedcom(true)))));
/* the delete-account page shows this window inside its own pop-up (?export=1): only the export choices, no import */
if (window.parent !== window && /[?&]export=1(&|$)/.test(location.search)) { document.documentElement.classList.add('expo'); setTimeout(openX, 300); }
$('expP').addEventListener('click', () => { $('xErr').textContent = ''; exportPicture(); });
$('expR').addEventListener('click', () => { $('xErr').textContent = ''; exportPrint(); });
$('impAdd').addEventListener('click', () => {
  if (!pendingImport) return;
  const before = snapshot(), r = mergeData(JSON.parse(JSON.stringify(pendingImport)), window.__frImp ? window.__frImp.picks() : undefined); pendingImport = null;
  closeX(); commit(`Added ${r.added} new ${r.added === 1 ? 'person' : 'people'} and matched ${r.matched} already here`, before);
});
$('expJ').addEventListener('click', () => saveFile('family-archive-backup.json', JSON.stringify(state, null, 1)));
$('expC').addEventListener('click', () => saveFile('family-archive.csv', withPriv(toCSV)));
$('expT').addEventListener('click', () => saveFile('family-archive.txt', withPriv(toText)));
$('impB').addEventListener('click', () => $('impF').click());
$('impF').addEventListener('change', async () => {
  const file = $('impF').files[0]; $('impF').value = ''; if (!file) return;
  $('xErr').textContent = ''; $('impS').hidden = true;
  try {
    const text = await file.text(), x = window.__frImp ? await window.__frImp.read(file) : null;
    const ged = /^﻿?\s*0\s+HEAD/.test(text) || /\.ged(com)?$/i.test(file.name);
    const d = checkData(x ? x : /^﻿?\s*[{[]/.test(text) ? JSON.parse(text.replace(/^﻿/, '')) : ged ? fromGedcom(text) : fromCSV(text));
    pendingImport = d;
    const keep = snapshot(); let mc = null; try { mc = mergeData(JSON.parse(JSON.stringify(d))); } catch (x) {} state = JSON.parse(keep); index();
    $('impT').innerHTML = window.__frImp ? window.__frImp.preview(d, file.name) : importPreview(d, file.name); void `${file.name}: ${d.people.filter(p => !p.u && !p.c).length} named people and ${d.fams.length} families.${mc ? ` ${mc.matched} of them are already in this tree and ${mc.added} would be new.` : ''} Add keeps this tree and adds the new people; Replace swaps in the whole file. Nobody else sees the change until you press Save for everyone, and you can undo it.`;
    $('impS').hidden = false;
  } catch (e) { $('xErr').textContent = e && e.message && !/JSON/.test(e.message) ? e.message : 'That file could not be read. Choose a GEDCOM (.ged) file or a backup from this archive.'; }
});
$('impGo').addEventListener('click', () => {
  if (!pendingImport) return;
  const before = snapshot(); state = JSON.parse(JSON.stringify(pendingImport)); pendingImport = null;
  index(); ui.root = state.start; ui.sel = null; expanded = []; camInit = false;
  closeX(); closeDrawer(); commit('Imported the tree', before); render(true);
});
$('xX').addEventListener('click', closeX); $('scrim').addEventListener('click', closeX);
// events
document.addEventListener('click', e => {
  const t = e.target.closest('button,tr[data-id]'); if (!t) return;
  if (t.dataset.es) { esAct(t.dataset.es, t.dataset.esa); return; }
  if (t.dataset.page) { if (ui.page !== t.dataset.page) { ui.page = t.dataset.page; render(false); } return; }
  if (t.dataset.reset) { ui.sel = null; ui.root = state.start; expanded = []; camInit = false; peek = false; closeDrawer(); render(true); return; }
  /* Quick access: a fresh tree from that person (like Reset view), with them selected */
  if (t.dataset.qj && ui.page === 'fan') { const id = t.dataset.root; ui.sel = id; fanGo(id, true); if (dview) openDrawer(id); return; }
  if (t.dataset.qj) { const id = t.dataset.root; ui.page = 'tree'; ui.root = id; ui.sel = id; expanded = []; camInit = false; trail = []; hlSet = null; hlPath = null; render(true); document.querySelectorAll('.box[data-id],tr[data-id]').forEach(e => e.classList.toggle('on', e.dataset.id === id)); if (dview) openDrawer(id, 'view', undefined, true); return; }
  if (t.id === 'newB') { openNew(); return; }
  if (t.id === 'xB') { openX(); return; }
  if (t.dataset.root) { focusOn(t.dataset.root, t.dataset.root); if (dview) openDrawer(t.dataset.root); return; }
  if (t.dataset.branch) { ui.branch = t.dataset.branch; ui.page = 'homes'; render(false); return; }
  if (t.dataset.ftree && P.has(t.dataset.ftree)) { const id = t.dataset.ftree; ui.root = id; ui.sel = id; ui.page = 'tree'; expanded = []; camInit = false; trail = []; hlSet = null; hlPath = null; render(true); return; }
  if (t.dataset.showtree) { ui.root = t.dataset.showtree; ui.page = 'tree'; render(true); return; }
  if (t.dataset.addfor) { openDrawer(t.dataset.addfor, 'add', t.dataset.role); return; }
  if (t.dataset.edit) { ui.sel = t.dataset.edit; openDrawer(t.dataset.edit, 'edit'); return; }
  if (t.dataset.remove) { openDrawer(t.dataset.remove, 'remove'); return; }
  if (t.dataset.confirmremove) { removePerson(t.dataset.confirmremove); return; }
  if (t.dataset.cancel) { openDrawer(t.dataset.cancel, 'view'); return; }
  if (t.dataset.unlink) { askUnlink(t); return; }
  if (t.dataset.dounlink) { doUnlink(t.dataset.dounlink, t.dataset.a, t.dataset.b); return; }
  if (t.dataset.nounlink) { const r = t.closest('.rrow'); r?.classList.remove('ask'); t.closest('.rask')?.remove(); r?.querySelector('.rx')?.focus(); return; }
  if (t.dataset.go) { select(t.dataset.go, true); return; }
  if (t.dataset.id && t.classList.contains('box')) { shiftPick = e.shiftKey; try { select(t.dataset.id, true, t.dataset.k, true); } finally { shiftPick = false; } return; }
  if (t.dataset.id && t.tagName === 'TR') { select(t.dataset.id, false); return; }
  if (t.dataset.vd || t.dataset.hd) { stepView(t.dataset.vd ? 'v' : 'h', +(t.dataset.vd || t.dataset.hd)); return; }
  if (t.id === 'modeB' || t.id === 'modeG' || t.id === 'mMode') { setTheme(effectiveTheme() === 'dark' ? lastLight() : 'dark'); return; }
  if (t.id === 'setB') { openSettings(); return; }
  if (t.dataset.zoom !== undefined) { zoomBy(+t.dataset.zoom); return; }
  if (t.dataset.theme) { setTheme(t.dataset.theme); return; }
  if (t.id === 'setX' || t.classList.contains('scrim')) { closeSettings(); return; }
  if (t.id === 'dclose') { if (autoHide) { peek = false; syncDock(); } else if (wide()) setKept(false); else closeDrawer(); return; }
  if (t.id === 'dtab') { if (autoHide) { peek = true; syncDock(); } else setKept(true); return; }
  if (t.id === 'sclose' || t.id === 'stab') { setSide(t.id === 'sclose'); return; }
});
// ---------- scene: base tree + clicked-open relatives, laid out so spouses sit together and lines only join parents to their own children ----------
let SC = null, expanded = [];
/* Shift+click keeps every branch already open, whatever the view distance (person asked Dec 10). held.ids are the boxes kept; it lapses as soon as `expanded` is replaced (a normal click, Reset view, a jump) */
let held = null, shiftPick = false;
let everyOn = false, everyCam = null; /* "Everyone" pill (treebar.js): every card open, visibility limits and in-law hiding off while on */
const heldIds = () => held && held.arr === expanded ? held.ids : null;
const keepHeld = a => { if (held && held.arr === expanded) held.arr = a; return a; };
let XG = 14; const XH = 72;
/* Add menu room: when a clicked card has no free spot beside it, the layout keeps this much extra gap between it and its non-spouse neighbour on that side (nmShow) */
let NMG = null;
const nmx = (l, r) => NMG && l && r && ((NMG.side === 'L' && r.id === NMG.id) || (NMG.side === 'R' && l.id === NMG.id)) ? NMG.w : 0;
function rowWorldY(d) {
  const ks = Object.keys(lastL.rowY).map(Number); if (lastL.rowY[d] != null) return O.y + lastL.rowY[d];
  const mx = Math.max(...ks), mn = Math.min(...ks), step = 38 + 72 + 40;
  return d > mx ? O.y + lastL.rowY[mx] + (d - mx) * step : O.y + lastL.rowY[mn] - (mn - d) * step;
}
const rowMid = d => rowWorldY(d) + BH(d) / 2;
const isPartner = (a, b) => partners(a).some(([q]) => q === b);
function baseItems() {
  const items = new Map();
  for (const n of lastL.nodes) { const key = n.id || `+${n.role}:${n.add}`; if (!items.has(key)) items.set(key, { ...n, key, x: O.x + n.x, y: O.y + n.y }); }
  /* every box is the same size whatever its distance from the starting person; only the starting person's own box is larger. fitNames still widens long names */
  for (const i of items.values()) { if (!i.id || (i.d === 0 && !i.sib)) continue; const nh = i.d === -1 && !i.sib ? BH(-1) : XH; i.y += (i.h - nh) / 2; i.h = nh; i.x += (i.w - 170) / 2; i.w = 170; }
  return items;
}
// open each clicked person's relatives once that person is on the tree, whatever order they were clicked in; remembers which click brought each box in
function expandAll(items, list) {
  const src = new Map(), todo = list.slice();
  for (let go = true; go && todo.length;) {
    go = false;
    for (const e of todo.slice()) {
      if (!items.has(e)) continue;
      const before = new Set(items.keys());
      addRelatives(items, e);
      for (const k of items.keys()) if (!before.has(k)) src.set(k, e);
      todo.splice(todo.indexOf(e), 1); go = true;
    }
  }
  return src;
}
/* with the view distance set past 2, everyone within reach of the selected person is opened automatically, and a dim placeholder stands in for each missing parent so it can be filled in */
let bulk = false;
function phFor(items, i) { const p = P.get(i.id); if (!p || p.c || p.u) return; for (const r of ['f', 'm']) { const k = `+${r}:${i.id}`; if (!p[r] && !items.has(k)) items.set(k, { key: k, add: i.id, role: r, d: i.d - 1, w: 150, h: XH, x: i.x + i.w / 2 + (r === 'm' ? 7 : -157), y: rowMid(i.d - 1) - XH / 2, sib: 1, xn: 1 }); } }
function fillView(items, cid) {
  if (VIEW.v <= 2 && VU() <= 2 && VIEW.h <= 2) { /* short view: if the selected person or their husband or wife has no parents recorded, both parents get a placeholder */ for (const id of [cid, ...partners(cid).map(([q]) => q)]) { const i = items.get(id); if (i && i.id && !parents(id).length) phFor(items, i); } return; }
  const c = items.get(cid); if (!c || !c.id) return;
  const near = kinFilter([cid]), done = new Set(), inReach = i => i.id && i.d - c.d <= VIEW.v && c.d - i.d <= VU() && near(i.id);
  bulk = true;
  try {
    for (let round = 0; round < 60 && items.size < 400; round++) {
      const todo = [...items.values()].filter(i => inReach(i) && !done.has(i.id)); if (!todo.length) break;
      for (const i of todo) { done.add(i.id); if (items.size < 400) addRelatives(items, i.id); }
    }
  } finally { bulk = false; }
  for (const i of [...items.values()]) {
    if (!inReach(i) || i.d - 1 < c.d - VU() || P.get(i.id).c) continue;
    const p = P.get(i.id);
    for (const r of ['f', 'm']) { const k = `+${r}:${i.id}`; if (!p[r] && !items.has(k)) items.set(k, { key: k, add: i.id, role: r, d: i.d - 1, w: 150, h: XH, x: i.x + i.w / 2 + (r === 'm' ? 7 : -157), y: rowMid(i.d - 1) - XH / 2, sib: 1, xn: 1 }); }
  }
}
/* boxes grow wide enough to show the whole name: each box is drawn once out of sight, and any name that would be cut short widens its box */
/* a card's extra width depends only on what it shows and the page's look, so each answer is kept until the look or the fonts change */
const fitMemo = new Map(); let fitEnv = '';
try { document.fonts.addEventListener('loadingdone', () => fitMemo.clear()); } catch (e) {}
function fitNames(items) {
  const w = $('world'); if (!w) return;
  const env = document.documentElement.className + '|' + JSON.stringify(look()) + '|' + ($('lookCSS') ? $('lookCSS').textContent.length : 0) + '|' + document.fonts.status;
  if (env !== fitEnv) { fitEnv = env; fitMemo.clear(); }
  const its = [...items.values()].filter(i => i.id); if (!its.length) return;
  const keyOf = i => boxHTML(i).replace(/<img[^>]*>/, '<img>').replace(/left:[^;]*;top:[^;]*;/, '').replace(' on"', '"');
  const need = [], keys = its.map(i => { const k = keyOf(i); if (!fitMemo.has(k)) need.push([i, k]); return k; });
  if (need.length) {
    const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none';
    host.innerHTML = need.map(([i]) => boxHTML(i)).join(''); w.appendChild(host);
    const els = host.querySelectorAll('.box');
    need.forEach(([i, k], n) => { const el = els[n]; if (!el) return; let ex = Math.max(0, ...[...el.querySelectorAll('.nm, .ln')].map(x => x.scrollWidth - x.clientWidth)); const nm = ECHO && el.querySelector('.nm'); if (nm) { el.style.width = (i.w + ex) + 'px'; const lh = parseFloat(getComputedStyle(nm).lineHeight) || 15; while (nm.scrollHeight > lh * 2.6 && ex < 240) { ex += 10; el.style.width = (i.w + ex) + 'px'; } }   /* widen only when the name truly needs a third line (letters can stick out of a line by a pixel or two, which is not a third line) */ fitMemo.set(k, ex); });   /* a compact box first lets a long name take two lines, and only widens when it needs a third */
    host.remove();
    if (fitMemo.size > 5000) fitMemo.clear();
  }
  its.forEach((i, n) => { const extra = fitMemo.get(keys[n]) || 0; if (extra > 0) i.w += Math.ceil(extra) + 6; });
}
/* how married siblings are seated: 0 = as always, 1 = couples face their child's in-laws, 2 = also a couple with family showing takes an end. The tree is laid out the usual way first; when that leaves big gaps or crossed lines, the other seatings are tried and the tightest one is kept, so a view can only get better */
let seatMode = 0;
function sceneStats(sc) {
  const its = [...sc.items.values()], rows = new Map(); for (const i of its) { const k = Math.round(i.y); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(i); }
  let gap = 0, cross = 0, thru = 0, over = 0;
  for (const r of rows.values()) { r.sort((a, b) => a.x - b.x); for (let i = 0; i + 1 < r.length; i++) { const g = r[i + 1].x - r[i].x - r[i].w; if (g > 40) gap += g - 40; } }
  const H = [], V = [];
  sc.lines.forEach((l, n) => { let x = 0, y = 0; for (const [, c, a, b] of String(l.d).matchAll(/([MHV])\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/g)) { if (c === 'M') { x = +a; y = +b; } else if (c === 'H') { H.push([Math.min(x, +a), Math.max(x, +a), y, n]); x = +a; } else { V.push([x, Math.min(y, +a), Math.max(y, +a), n]); y = +a; } } });
  for (const [x0, x1, y, n] of H) for (const [x, y0, y1, k] of V) if (n !== k && x0 + 1 < x && x < x1 - 1 && y0 + 1 < y && y < y1 - 1) cross++;
  for (const i of its) {
    for (const [x, y0, y1] of V) if (i.x + 1 < x && x < i.x + i.w - 1 && y0 < i.y + i.h - 1 && i.y + 1 < y1 && (y0 < i.y - 1 || y1 > i.y + i.h + 1) && y0 < i.y + i.h / 2 && i.y + i.h / 2 < y1) thru++;
    for (const [x0, x1, y] of H) if (i.y + 1 < y && y < i.y + i.h - 1 && x0 < i.x + i.w / 2 && i.x + i.w / 2 < x1) thru++;
    for (const j of its) if (i !== j && i.key < j.key && i.x < j.x + j.w - 1 && j.x < i.x + i.w - 1 && i.y < j.y + j.h - 1 && j.y < i.y + i.h - 1) over++;
  }
  return { gap, cross, thru, over, W: its.length ? Math.max(...its.map(i => i.x + i.w)) - Math.min(...its.map(i => i.x)) : 0 };
}
function sceneCost(sc) { const t = sceneStats(sc); return t.gap + 400 * t.cross; }
/* Compact chart (Settings > Tree > Large families; person asked Dec 10 after we studied Family Echo): small boxes, one small even gap, every family on one row, each ancestor straight above their own child with their other children branching outwards, and each gap between rows only as tall as its lines need */
let ECHO = false;
const EW = 120, EH = 54, EG = 12;
function echoW(bw) { return Math.round(EW * (bw || look().bw || 170) / 170); }   /* Box width in Settings scales the compact boxes too (Usual = 120px) */
function echoSize(items) { const w = echoW(); for (const i of items.values()) { i.x += (i.w - w) / 2; i.w = w; i.h = EH; } }
function bwText(v) { v = +v || 170; const w = cmpOn() ? echoW(v) : v; return (v === 170 ? 'Usual, ' : '') + w + ' px'; }
function echoPar(items, k) { if (!k.id) return []; const p = P.get(k.id); return [(p.f && items.get(p.f)) || items.get(`+f:${k.id}`), (p.m && items.get(p.m)) || items.get(`+m:${k.id}`)].filter(q => q && q.d === k.d - 1); }
/* from the selected person up, the parent on the inside stands straight above their child and the other parent stands beside them on the outside, so the line of ancestors runs straight up. Anyone else on an ancestors' row moves out past them */
function echoSpine(items, c) {
  if (!c) return;
  const all = [...items.values()], cx = c.x + c.w / 2, G = EG;
  let cur = [c, ...all.filter(q => q.d === c.d && q.id && c.id && q !== c && isPartner(q.id, c.id))];
  /* which side the second parent stands on: away from the selected person's husband or wife (a partner's parents the other way); higher up, everyone follows their child */
  const pt0 = cur[1], side = new Map(cur.map(q => [q, q === c ? (pt0 && pt0.x < c.x ? 1 : -1) : (q.x < c.x ? -1 : 1)]));
  for (let r = c.d; cur.length; r--) {
    const row = all.filter(q => q.d === r - 1); if (!row.length) break;
    const placed = [], done = new Set(), orig = new Map(row.map(q => [q, q.x]));
    for (const s of [...new Set(cur)].sort((a, b) => Math.abs(a.x + a.w / 2 - cx) - Math.abs(b.x + b.w / 2 - cx))) {
      const ps = echoPar(items, s).filter(q => !done.has(q)).sort((a, b) => a.x - b.x); if (!ps.length) continue;
      const sx = s.x + s.w / 2, o = side.get(s) || (sx < cx - .5 ? -1 : 1);
      let xs;
      if (ps.length === 1) xs = [sx - ps[0].w / 2];
      else if (o < 0) { const rx = sx - ps[1].w / 2; xs = [rx - G - ps[0].w, rx]; }
      else { const lx = sx - ps[0].w / 2; xs = [lx, lx + ps[0].w + G]; }
      const lo = xs[0], hi = xs[xs.length - 1] + ps[ps.length - 1].w; let dx = 0;
      for (let t = 0; t < 60; t++) { const hit = placed.find(b => b.x < hi + dx + G && lo + dx < b.x + b.w + G); if (!hit) break; dx = o < 0 ? Math.min(dx - 1, hit.x - G - hi) : Math.max(dx + 1, hit.x + hit.w + G - lo); }
      ps.forEach((q, n) => { q.x = xs[n] + dx; placed.push(q); done.add(q); side.set(q, r === c.d && ps.length === 2 ? (n ? 1 : -1) : o); });   /* a couple's own parents then spread apart, the left one's family to the left and the right one's to the right */
    }
    if (placed.length) {
      let L = Math.min(...placed.map(b => b.x)), R = Math.max(...placed.map(b => b.x + b.w));
      const rest = row.filter(q => !done.has(q));
      for (const q of rest.filter(q => orig.get(q) + q.w / 2 < cx).sort((a, b) => orig.get(b) - orig.get(a))) { q.x = Math.min(orig.get(q), L - G - q.w); L = q.x; }
      for (const q of rest.filter(q => orig.get(q) + q.w / 2 >= cx).sort((a, b) => orig.get(a) - orig.get(b))) { q.x = Math.max(orig.get(q), R + G); R = q.x + q.w; }
    }
    cur = placed;
  }
}
/* how tall each gap between rows must be: the family lines are drawn once with the rows far apart, and each gap is then made just tall enough for the lines that run in it */
function echoRows(items, shift) {
  const all = [...items.values()], ds = [...new Set(all.map(i => i.d))].sort((a, b) => a - b); if (!ds.length) return;
  const BIG = 4000, top0 = Math.min(...all.filter(i => i.d === ds[0]).map(i => i.y)), old = new Map(), rows = ds.map(d => all.filter(i => i.d === d));
  const off = new Map();   /* a zig-zag's lower siblings keep their half step below the rest of their row */
  rows.forEach((row, n) => { const t = Math.min(...row.map(i => i.y)); old.set(ds[n], t); for (const i of row) { off.set(i, i.y - t); i.y = top0 + n * BIG + off.get(i); } });
  let L = []; items.__raw = 1; try { L = sceneLines(items); } finally { delete items.__raw; }
  const need = new Map();
  for (const l of L) for (const m of String(l.d).matchAll(/M(-?[\d.]+) (-?[\d.]+)H/g)) { const y = +m[2], n = Math.ceil((y - top0) / BIG - 1e-9), dep = top0 + n * BIG - y; if (dep > 0 && dep < BIG / 2) need.set(n, Math.max(need.get(n) || 0, dep)); }
  let y = top0;
  rows.forEach((row, n) => { if (n) y += Math.max(34, (need.get(n) || 0) + 12); for (const i of row) i.y = y + off.get(i); shift.set(ds[n], (shift.get(ds[n]) || 0) + y - old.get(ds[n])); y += Math.max(...row.map(i => off.get(i) + i.h)); });
}
/* remembered layouts: the same data, settings and view always lay out the same, so a finished layout is kept (the last 40) and handed back at once; any data edit (index), setting write (localStorage) or font load clears them */
function sceneBump() { SCV++; SCACHE.clear(); }
function sceneKey() {
  if (hlSet || dupKeep || gapOne || dupPair || hlPath || NMG || !lastL) return null;
  const h = heldIds();
  return [SCV, ui.page, ui.sel, ui.root, VIEW.u, VIEW.v, VIEW.h, everyOn ? 1 : 0, wide() ? 1 : 0, expanded.join(','), h ? [...h].sort().join(',') : '-'].join('|');
}
function cloneScene(sc) {
  const items = steadyCopy(sc.items, 0, 0), re = q => (q && q.key && items.get(q.key)) || q;
  return { ...sc, items, lines: sc.lines.slice(), home: sc.home ? { ...sc.home, item: re(sc.home.item) } : sc.home, labels: (sc.labels || []).map(l => ({ ...l })) };
}
function computeScene() {
  const k = sceneKey(), hit = k && SCACHE.get(k);
  if (hit) { SCACHE.delete(k); SCACHE.set(k, hit); ECHO = cmpOn(); document.documentElement.classList.toggle('org-echo', ECHO); return cloneScene(hit); }
  const sc = computeSceneRaw();
  if (k && sceneKey() === k) { SCACHE.set(k, cloneScene(sc)); if (SCACHE.size > 40) SCACHE.delete(SCACHE.keys().next().value); }
  return sc;
}
function computeSceneRaw() {
  pMemo = new Map();
  ECHO = cmpOn(); XG = ECHO ? EG : 14; document.documentElement.classList.toggle('org-echo', ECHO);
  try {
    SQUEEZE = false;   /* the candidate layouts are compared as packed; only the one kept is then tightened (settle), which keeps a click quick */
    seatMode = 0; stagTry = false; nestOn = false; zzOn = 0; let best = computeScene0(), seat = 0;
    const L0 = lastL;
    if (best.items.size <= 160) {
      let bc = sceneCost(best);
      if (bc > 200) for (const m of [1, 2]) { seatMode = m; const s = computeScene0(), c = sceneCost(s); if (c < bc - 150) { best = s; bc = c; seat = m; } }
    }
    /* zig-zag: lay the tree out again with big families on two levels, and keep that only when it is narrower and no line crosses a box or another line more than before */
    if (orgMode() !== 'row' && best.items.size <= 400) {
      const a = sceneStats(best); let got = 0;
      for (const lvl of [2, 1]) {   /* every family first; if that would cross a line, then the big families only */
        zzOn = lvl; seatMode = seat; const s = computeScene0();
        if (![...s.items.values()].some(i => i.zzr)) break;
        const t = sceneStats(s); if (!t.thru && !t.over && t.cross <= a.cross && (lvl === 2 || t.W <= a.W - 60)) { best = s; got = lvl; break; }
      }
      zzOn = got;
    }
    SQUEEZE = SETTLE; seatMode = seat; zzOn = zzOn || 0; best = computeScene0();
    lastL = L0;
    return best;
  } finally { seatMode = 0; stagTry = false; nestOn = false; zzOn = false; pMemo = null; XG = 14; SQUEEZE = SETTLE; }
}
function computeScene0() {
  const items = baseItems();
  expandAll(items, expanded);
  const HI = everyOn ? new Set(P.keys()) : heldIds();
  if (HI) { /* bring back every held box: open held people whose held relatives are missing, until nothing new appears */
    const opened = new Set();
    for (let go = true, n = 0; go && n < 40; n++) { go = false; for (const i of [...items.values()]) { if (!i.id || !HI.has(i.id) || opened.has(i.id)) continue; const rel = [...parents(i.id), ...children(i.id), ...siblings(i.id), ...partners(i.id).map(([q]) => q)]; if (rel.some(r => HI.has(r) && !items.has(r))) { opened.add(i.id); addRelatives(items, i.id); go = true; } } }
  }
  fillView(items, items.has(ui.sel) ? ui.sel : ui.root);
  sizeBoxes(items);
  fitNames(items);
  for (const i of items.values()) delete i.fresh;
  for (const d of [...new Set([...items.values()].map(i => i.d))].sort((a, b) => a - b)) { aimKids(items, d); relaxRow(items, d); }
  // only two generations above and below the selected person (or the centre couple when nobody is selected)
  const c = items.get(ui.sel) || items.get(ui.root), cd = c ? c.d : 0;
  // keep the selected person (and their partner) plus relatives up to 2 generations up or down and up to 3 steps sideways (siblings, cousins, second cousins); partners of anyone kept stay beside them
  const cid = c && c.id ? c.id : ui.root, near = kinFilter([cid]);
  /* a spouse brings only their own parents, siblings, and children into view, not their wider family */
  const inner = new Set(); for (const [q] of partners(cid)) if (P.has(q)) { inner.add(q); for (const x of [...parents(q), ...(VIEW.h ? siblings(q) : []), ...children(q)]) inner.add(x); }
  /* a 0 in Visibility is a hard limit (person asked Dec 11): 0 up hides every box above the selected person, 0 down every box below, 0 sideways their own and their partner's brothers and sisters, even boxes kept open with Shift+click */
  const zSib = new Set(); if (!VIEW.h) for (const x of [cid, ...partners(cid).map(([q]) => q)]) for (const y of siblings(x)) zSib.add(y);
  const zCut = i => !everyOn && ((!VU() && i.d < cd) || (!VIEW.v && i.d > cd) || (!VIEW.h && zSib.has(i.id || i.add)));
  const keep = new Set();
  for (const [k, i] of items) { if (HI && HI.has(k)) { if (!zCut(i)) keep.add(k); continue; } if (hlSet && i.id && (hlSet.has(i.id) || (dupKeep && dupKeep.has(i.id)))) { keep.add(k); continue; } if (i.d - cd > VIEW.v || cd - i.d > VU()) continue; if (near(i.id || i.add) || inner.has(i.id || i.add)) keep.add(k); }
  /* a husband or wife who is not a blood relative shows only beside the selected person or someone clicked open, at any view distance (person asked Dec 10) */
  const spOk = new Set([cid, ...expanded]);
  for (const [k, i] of items) if (!keep.has(k) && i.id && i.d - cd <= VIEW.v && cd - i.d <= VU() && partners(i.id).some(([q]) => keep.has(q) && spOk.has(q))) keep.add(k);
  if (bloodOnly() && !everyOn) bloodKeep(items, keep, cid, HI);
  for (const k of [...items.keys()]) if (!keep.has(k)) items.delete(k);
  const shift = stackKids(items, c);   /* siblings stay on one row (person asked Dec 10); on a crowded row, those with no family of their own showing stand in two columns under their parents instead (person chose this Dec 10) */
  alignUp(items, c);
  packTree(items, c);
  snapStacks(items);
  if (ECHO) { echoSpine(items, c); echoRows(items, shift); }
  /* close any gap no rule needs; kept only when no line ends up crossing a box or another line more than before */
  let keptL = null;
  if (SQUEEZE && items.size > 2) {
    const snap = new Map([...items.values()].map(i => [i, [i.x, i.y]])), sh0 = new Map(shift), st = () => { items.__raw = 1; try { const lines = sceneLines(items); return [sceneStats({ items, lines }), lines]; } finally { delete items.__raw; } }, [a, la] = st(), cx0 = c ? c.x : 0;
    const s1 = settle(items, c), s2 = squeeze(items, c);
    if (s1 || s2) {
      if (c) { const dx = cx0 - c.x; for (const i of items.values()) i.x += dx; }
      if (ECHO) echoRows(items, shift);
      const [b, lb] = st();
      if (b.thru > a.thru || b.over > a.over || b.cross > a.cross) { for (const [i, [x, y]] of snap) { i.x = x; i.y = y; } shift.clear(); for (const [k, v] of sh0) shift.set(k, v); keptL = la; } else keptL = lb;
    } else keptL = la;
  }
  const nItems = items.size;
  addFriends(items, c);
  const all = [...items.values()], lx = all.length ? Math.min(...all.map(i => i.x)) : O.x, rx = all.length ? Math.max(...all.map(i => i.x + i.w)) : O.x + lastL.W;
  const up = dirUp(); if (up) for (const i of items.values()) i.y = -i.y - i.h;
  return { items, lines: keptL && !up && items.size === nItems ? keptL : sceneLines(items), home: flipHome(homeArrow(items)), labels: lastL.labels.filter(l => everyOn || (l.d - cd <= VIEW.v && cd - l.d <= VU())).map(l => ({ ...l, x: lx, w: rx - lx, y: up ? -(O.y + l.y + (shift.get(l.d) || 0)) - 136 : O.y + l.y + (shift.get(l.d) || 0) })) };
}
// children sit centred under their own parents (in the rows below the centre couple, and anyone opened by a click), so each family's line drops straight down
function aimKids(items, d) {
  const fams = new Map();
  for (const i of items.values()) {
    if (i.d !== d || !i.id || !(d >= 1 || i.xn)) continue;
    const p = P.get(i.id), pb = [(p.f && items.get(p.f)) || items.get(`+f:${i.id}`), (p.m && items.get(p.m)) || items.get(`+m:${i.id}`)].filter(q => q && q.d === d - 1);
    if (!pb.length) continue;
    const k = pb.map(q => q.key).sort().join('|'); if (!fams.has(k)) fams.set(k, { pb, ks: [] }); fams.get(k).ks.push(i);
  }
  for (const { pb, ks } of fams.values()) {
    const ax = pb.reduce((s, q) => s + q.x + q.w / 2, 0) / pb.length;
    ks.sort((a, b) => a.x - b.x);
    let x = ax - (ks.reduce((s, k) => s + k.w, 0) + (ks.length - 1) * XG) / 2;
    for (const k of ks) { k.x = x; x += k.w + XG; }
  }
}
function ancDepths(id, max) { const m = new Map([[id, 0]]); let fr = [id]; for (let d = 1; d <= max; d++) { const nx = []; for (const x of fr) { const p = P.get(x); if (!p) continue; for (const y of [p.f, p.m]) if (y && P.has(y) && !m.has(y)) { m.set(y, d); nx.push(y); } } fr = nx; } return m; }
// is this person within 2 generations and 3 sideways steps of any centre? (a sibling is 1 step, a cousin 2, a second cousin 3)
function kinFilter(centres) {
  const D = Math.max(VIEW.v, VU(), VIEW.h) + 1, As = centres.map(c => ancDepths(c, D)), memo = new Map();
  return id => {
    if (!id || !P.has(id)) return false; if (memo.has(id)) return memo.get(id);
    const T = ancDepths(id, D); let ok = false;
    outer: for (const S of As) for (const [a, down] of T) { const up = S.get(a); if (up == null) continue; if (down - up <= VIEW.v && up - down <= VU() && (down === 0 || up === 0 || up <= VIEW.h)) { /* sideways steps count up from the selected person: siblings 1, aunts, uncles and first cousins 2 */ ok = true; break outer; } }
    memo.set(id, ok); return ok;
  };
}
// siblings share the same recorded parents
function sibKey(i) { if (!i.id) return i.key; const p = P.get(i.id); return [p.f, p.m].filter(Boolean).sort().join('|') || i.key; }
// order one block of a row: each sibling group stays together, and a couple meets where their two groups touch
function orderBlock(ms0, items) {
  const cm = new Map();
  for (const m of ms0.slice().sort((a, b) => a.x - b.x)) { const k = sibKey(m); if (!cm.has(k)) cm.set(k, []); cm.get(k).push(m); }
  const cls = [...cm.values()].map(ms => ({ ms, x: ms.reduce((s, m) => s + m.x, 0) / ms.length }));
  const linkOf = (A, B) => { for (const a of A.ms) for (const b of B.ms) if (a.id && b.id && isPartner(a.id, b.id)) return [a, b]; return null; };
  const rest = cls.slice().sort((a, b) => a.x - b.x), chain = [];
  while (rest.length) {
    const seed = rest.shift(), seq = [seed];
    const nbrs = rest.filter(c => linkOf(seed, c));
    if (nbrs.length >= 2) { rest.splice(rest.indexOf(nbrs[0]), 1); seq.unshift(nbrs[0]); }
    let last = seq[seq.length - 1];
    for (;;) { const nx = rest.find(c => linkOf(last, c)); if (!nx) break; rest.splice(rest.indexOf(nx), 1); seq.push(nx); last = nx; }
    chain.push(...seq);
  }
  /* oldest to youngest, left to right: when a lone in-law is linked to the youngest (or eldest) of a sibling group, they sit on the right (or left) of that group, not on the side their own family happens to be */
  { const bk = m => { const B = m.id ? sibDate(P.get(m.id)) : null; return B ? B.k : Infinity; };
    for (let i = 0; i + 1 < chain.length; i++) {
      const [X, Y] = [chain[i], chain[i + 1]], one = X.ms.length === 1 && sibKey(X.ms[0]) === X.ms[0].key ? X : Y.ms.length === 1 && sibKey(Y.ms[0]) === Y.ms[0].key ? Y : null;
      if (!one || (one === X ? Y : X).ms.length < 2) continue;
      const G = one === X ? Y : X, l = linkOf(X, Y); if (!l) continue;
      const b = one === X ? l[1] : l[0], ks = G.ms.filter(q => q !== b).map(bk), kb = bk(b);
      const wantRight = ks.every(k => k < kb), wantLeft = ks.every(k => k > kb);
      const onRight = one === Y;
      if (!((wantRight && !onRight) || (wantLeft && onRight))) continue;
      if (i > 0 && i + 2 < chain.length) continue;   // would break a longer chain
      if ((i > 0 && one === X) || (i + 2 < chain.length && one === Y)) continue;
      chain[i] = Y; chain[i + 1] = X;
    } }
  for (let i = 0; i + 1 < chain.length; i++) {
    const l = linkOf(chain[i], chain[i + 1]); if (!l) continue;
    const [a, b] = l, A = chain[i].ms, B = chain[i + 1].ms;
    const prevL = i > 0 ? linkOf(chain[i - 1], chain[i]) : null;
    if (A[A.length - 1] !== a && !(prevL && prevL[1] === a)) { A.splice(A.indexOf(a), 1); A.push(a); }
    if (B[0] !== b) { B.splice(B.indexOf(b), 1); B.unshift(b); }
  }
  const out = chain.flatMap(c => c.ms);
  // husbands and wives always sit side by side, even when that puts an in-law among their partner's siblings
  const nb = (m, dir) => out[out.indexOf(m) + dir];
  const tiedTo = m => [nb(m, -1), nb(m, 1)].filter(q => q && q.id && isPartner(m.id, q.id));
  const sibsIn = m => sibKey(m) === m.key ? [] : out.filter(q => q !== m && sibKey(q) === sibKey(m));
  const wed = m => m.id && out.some(q => q !== m && q.id && isPartner(m.id, q.id));
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const a of out.slice()) for (const b of out.slice()) {
      if (!a.id || !b.id || a === b || !isPartner(a.id, b.id) || tiedTo(a).includes(b)) continue;
      const ta = tiedTo(a).length, tb = tiedTo(b).length;
      if (ta && tb) continue;                       // both already sit beside another partner
      const [stay, mover] = ta ? [a, b] : tb ? [b, a] : sibsIn(b).length <= sibsIn(a).length ? [a, b] : [b, a];
      if (tiedTo(stay).length >= 2) continue;
      const followers = sibsIn(mover).filter(q => !wed(q));   // unmarried siblings come along
      for (const q of [mover, ...followers]) out.splice(out.indexOf(q), 1);
      if (!tiedTo(stay).length && sibKey(stay) !== stay.key) {   /* the one staying slides to an open end of their siblings run, so the in-law's family lines don't cross into theirs */
        const sk = sibKey(stay); let lo = out.indexOf(stay), hi = lo;
        while (lo > 0 && sibKey(out[lo - 1]) === sk) lo--;
        while (hi < out.length - 1 && sibKey(out[hi + 1]) === sk) hi++;
        const openR = !(out[hi + 1] && out[hi].id && out[hi + 1].id && isPartner(out[hi].id, out[hi + 1].id));
        const openL = !(out[lo - 1] && out[lo].id && out[lo - 1].id && isPartner(out[lo].id, out[lo - 1].id));
        const s = out.indexOf(stay), runX = out.slice(lo, hi + 1).reduce((t, q) => t + q.x, 0) / (hi - lo + 1), wantR0 = mover.x >= runX;
        /* oldest to youngest, left to right: the eldest of the run takes the left end, the youngest the right end, whatever side the in-law's own family is on */
        const bk = q => { const B = q.id ? sibDate(P.get(q.id)) : null; return B ? B.k : Infinity; }, runK = out.slice(lo, hi + 1).filter(q => q !== stay).map(bk), myK = bk(stay);
        const wantR = runK.length && runK.every(k => k < myK) ? true : runK.length && runK.every(k => k > myK) ? false : wantR0;   /* the in-law joins on the side their own family is on, so the two families' lines don't cross */
        if (openR && (wantR || !openL)) { if (s !== hi) { out.splice(s, 1); out.splice(hi, 0, stay); } }
        else if (openL && s !== lo) { out.splice(s, 1); out.splice(lo, 0, stay); }
      }
      const i = out.indexOf(stay), L = out[i - 1], R = out[i + 1];
      const taken = q => q && q.id && isPartner(stay.id, q.id), sib = q => q && sibKey(stay) !== stay.key && sibKey(q) === sibKey(stay);
      if (taken(R) || (!taken(L) && sib(R) && !sib(L))) out.splice(i, 0, ...followers, mover); else out.splice(i + 1, 0, mover, ...followers);
      changed = true;
    }
    if (!changed) break;
  }
  if (items && seatMode) seatEnds(out, ms0, items, nb, tiedTo, sibsIn);
  return out;
}
/* which end of their siblings run a married sibling takes, with their husband or wife just outside it.
   1. A couple whose child married into a family that is also on this row sits at the end facing that family, so the two in-law families meet in the middle instead of leaving a wide gap under them.
   2. When three or more are married and one couple has to sit inside the run, it is a couple whose husband or wife has no family showing; one whose parents are on the tree, or whose child married into a family on this row, gets an end. */
function seatEnds(out, ms0, items, nb, tiedTo, sibsIn) {
  const face = (a, b) => { const xs = [];
    for (const k of children(a.id)) { const ki = items.get(k); if (!ki || ki.d !== a.d + 1 || !parents(k).includes(b.id)) continue;
      for (const [q] of partners(k)) { const qi = items.get(q); if (!qi || qi.d !== ki.d) continue; for (const g of parents(q)) { const gi = items.get(g); if (gi && gi.d === a.d && !ms0.includes(gi)) xs.push(gi.x + gi.w / 2); } } }
    return xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null; };
  const upOn = m => [P.get(m.id).f, P.get(m.id).m].some(g => g && items.get(g) && items.get(g).d === m.d - 1) || items.has(`+f:${m.id}`) || items.has(`+m:${m.id}`);
  const inlaw = s => { if (!s.id || sibKey(s) === s.key) return null; for (const q of [nb(s, -1), nb(s, 1)]) if (q && q.id && isPartner(s.id, q.id) && !sibsIn(q).length && tiedTo(q).length === 1 && tiedTo(s).length === 1) return q; return null; };
  const score = s => { const m = inlaw(s); return m ? (face(s, m) != null ? 2 : 0) + (upOn(m) ? 1 : 0) : -1; };
  const span = s => { const sk = sibKey(s), ix = out.map((q, i) => sibKey(q) === sk ? i : -1).filter(i => i >= 0); return [ix[0], ix[ix.length - 1]]; };
  const slot = (s, m) => [Math.min(out.indexOf(s), out.indexOf(m)), Math.max(out.indexOf(s), out.indexOf(m))];
  const put = (i, a, b) => { out[i] = a; out[i + 1] = b; };
  const done = new Set();
  for (let guard = 0; guard < 8; guard++) {
    let moved = false;
    for (const s of out.slice()) {
      const m = inlaw(s); if (!m || done.has(s)) continue;
      const [lo, hi] = span(s), si = out.indexOf(s), mi = out.indexOf(m);
      const end = (si === lo && mi === lo - 1) ? 'L' : (si === hi && mi === hi + 1) ? 'R' : null;
      if (!end && seatMode === 2) {
        /* inside the run: trade places with an end couple that matters less */
        if (si <= lo || si >= hi) continue;
        const ends = [[out[lo], 'L'], [out[hi], 'R']].map(([e, side]) => { const em = inlaw(e); return em && out.indexOf(em) === (side === 'L' ? lo - 1 : hi + 1) ? { e, em, side } : null; }).filter(Boolean);
        const worst = ends.sort((a, b) => score(a.e) - score(b.e))[0];
        if (!worst || score(worst.e) >= score(s)) continue;
        const [i0] = slot(s, m), { e, em, side } = worst;
        if (side === 'L') put(lo - 1, m, s); else put(hi, s, m);
        put(i0, e, em);
        moved = true; break;
      }
      if (!end) continue;
      const fx = face(s, m); if (fx == null) continue;
      const run = out.filter(q => sibKey(q) === sibKey(s)), cx = run.reduce((t, q) => t + q.x + q.w / 2, 0) / run.length, want = fx >= cx ? 'R' : 'L';
      if (want === end) { done.add(s); continue; }
      if (lo === hi) { put(Math.min(si, mi), want === 'L' ? m : s, want === 'L' ? s : m); done.add(s); moved = true; break; }
      const o = want === 'L' ? out[lo] : out[hi], om = inlaw(o);
      if (om && out.indexOf(om) === (want === 'L' ? lo - 1 : hi + 1)) {
        if (face(o, om) != null) { done.add(s); continue; }
        /* the other end holds a couple with no reason to be there: the two couples swap ends */
        if (want === 'L') { put(lo - 1, m, s); put(hi, o, om); } else { put(hi, s, m); put(lo - 1, om, o); }
      } else {
        const outside = want === 'L' ? out[lo - 1] : out[hi + 1];
        if (outside && outside.id && o.id && isPartner(outside.id, o.id)) { done.add(s); continue; }
        out.splice(out.indexOf(m), 1); out.splice(out.indexOf(s), 1);
        const [l2, h2] = span(o);
        if (want === 'L') out.splice(l2, 0, m, s); else out.splice(h2 + 1, 0, s, m);
      }
      done.add(s); moved = true; break;
    }
    if (!moved) break;
  }
}
/* a crowded row (more than STACK_ROW boxes): siblings who have no husband, wife or children showing stand in two columns under their own parents, two to a line, instead of side by side. The family is then only as wide as two boxes, so a big family of cousins takes far less room. Anyone with a family of their own showing, and the selected person, keep the family on one row. Rows underneath move down to make room. */
const STACK_ROW = 8;
/* a two-column stack that ended up a little to one side of its parents slides across, where there is room, so the line down its middle carries straight on from the parents' line */
function snapStacks(items) {
  const all = [...items.values()], seen = new Set();
  for (const k of all) {
    if (!k.gw || seen.has(k.gw[0])) continue; seen.add(k.gw[0]);
    const [a, b] = k.gw, ms = [a, b, ...all.filter(q => q.gw && q.gw[0] === a)], p = P.get(a.id);
    const pb = [(p.f && items.get(p.f)) || items.get(`+f:${a.id}`), (p.m && items.get(p.m)) || items.get(`+m:${a.id}`)].filter(q => q && q.d === a.d - 1); if (!pb.length) continue;
    const row = all.filter(q => q.d === pb[0].d && !q.ln).sort((x, y) => x.x - y.x), next = pb.length === 2 && Math.abs(row.indexOf(pb[0]) - row.indexOf(pb[1])) === 1;
    const l = pb.length === 2 && pb[1].x < pb[0].x ? pb[1] : pb[0], r = pb.length === 2 ? (l === pb[0] ? pb[1] : pb[0]) : l;
    const ox = next ? (l.x + l.w + r.x) / 2 : ((pb.find(q => q.id) || pb[0]).x + (pb.find(q => q.id) || pb[0]).w / 2), dx = ox - (a.x + a.w + b.x) / 2;
    if (Math.abs(dx) < .5 || Math.abs(dx) > 60) continue;
    const clear = ms.every(m => all.every(q => ms.includes(q) || q.d !== m.d || q.y >= m.y + m.h || m.y >= q.y + q.h || q.x >= m.x + dx + m.w + 12 || m.x + dx >= q.x + q.w + 12));
    if (clear) for (const m of ms) m.x += dx;
  }
}
/* how families are arranged (Settings > Tree > Large families): 'echo' Compact chart is the default (person, Dec 11); 'zigzag' puts every second sibling of a family of 3 or more half a step lower; 'row' keeps every family on one row */
const ORG_DEFAULT = 'row';
function orgMode() { return look().org === 'zigzag' ? 'zigzag' : ORG_DEFAULT; }   /* Zig-zag or One row; Compact chart is its own on/off switch (person, Dec 20) */
function cmpOn() { const L = look(); if (L.cmp != null) return !!L.cmp; return !(L.org === 'row' || L.org === 'zigzag'); }   /* before the switch existed, 'echo' (the default) meant compact, row and zigzag meant not */   /* old saved 'stack' / 'stagger' choices fall back to the default (person dropped two columns, Dec 10) */
let stagTry = false, stagUsed = false, stagPar = 1, nestOn = false, nestFloor = true, zzOn = false;
function stackKids(items, c) {
  const shift = new Map(), rows = [...new Set([...items.values()].map(i => i.d))].sort((a, b) => a - b), mode = orgMode(), cd = c ? c.d : 0;
  let acc = 0, sid = 0, floor = -Infinity;
  const NEST = 'n' + Math.random().toString(36).slice(2, 6);
  const pIn = q => { if (!q.id) return []; const p = P.get(q.id); return [(p.f && items.get(p.f)) || items.get(`+f:${q.id}`), (p.m && items.get(p.m)) || items.get(`+m:${q.id}`)].filter(z => z && z.d === q.d - 1); };
  for (const d of rows) {
    const row = [...items.values()].filter(i => i.d === d && !i.sb).sort((a, b) => a.x - b.x);
    if (acc) for (const i of row) i.y += acc;
    if (row.length && floor > -Infinity) { const t0 = Math.min(...row.map(i => i.y)); if (t0 < floor) { for (const i of row) i.y += floor - t0; acc += floor - t0; } }   /* rows under a nested stack start below it */
    shift.set(d, acc);
    const crowd = row.length > STACK_ROW;   /* zig-zag is for every family of 3 or more (person asked Dec 10: "make all siblings zigzag"; two columns and stacks dropped, person asked); level 1 is the fallback for crowded rows only */
    if (mode === 'row' || !zzOn || (!crowd && zzOn !== 2)) continue;
    const fams = new Map();
    for (const i of row) { const k = sibKey(i); if (k === i.key) continue; if (!fams.has(k)) fams.set(k, []); fams.get(k).push(i); }
    const lh = Math.max(...row.map(i => i.h)) + 16, top = Math.min(...row.map(i => i.y)), LG = lh + 34;
    const vip = s => s === c || s.id === ui.root || s.id === lastL.pp || !!(c && c.id && s.id && isPartner(c.id, s.id));
    const spOf = s => row.filter(q => q !== s && q.id && s.id && isPartner(s.id, q.id));
    const shown = q => children(q.id).some(k => items.has(k));
    const hasUp = q => { const p = P.get(q.id); return [p.f, p.m].some(g => g && items.has(g)) || items.has(`+f:${q.id}`) || items.has(`+m:${q.id}`); };
    /* a husband or wife who can stand in a stack: married only to this person, with none of their own family on the tree */
    const plain = q => !vip(q) && spOf(q).length === 1 && !hasUp(q) && !row.some(z => z !== q && sibKey(z) !== z.key && sibKey(z) === sibKey(q));
    const unitOf = s => { const sp = spOf(s); return !sp.length ? [s] : sp.length === 1 && plain(sp[0]) ? [s, sp[0]] : null; };
    let lines = 0; const stag = [];
    for (const sibs of fams.values()) {
      const pk = q => { const p = P.get(q.id); return [(p.f && items.get(p.f)) || items.get(`+f:${q.id}`), (p.m && items.get(p.m)) || items.get(`+m:${q.id}`)].filter(z => z && z.d === d - 1).map(z => z.key).sort().join('|'); };
      if (new Set(sibs.map(pk)).size > 1) continue;   /* only siblings joined to the same boxes above, so they share one line */
      {
        /* zig-zag (person asked Dec 10; families of only 2 stay side by side, person asked): in a big family that does not stack, every second sibling (with their husband or wife) sits half a step lower, tucked between the two beside them, so the row is about half as wide. Each lower one's line rises between the upper cards, and an upper one's line down to their children passes between the lower cards. */
        const us = []; let okF = sibs.length >= 3 && !sibs.some(q => q.ln || q.gw || q.sb);
        if (okF) for (const q of sibs.slice().sort((a, b) => a.x - b.x)) { const sp = spOf(q); if (sp.length > 1) { okF = false; break; } const m = sp[0]; if (m && (spOf(m).length > 1 || m.sb)) { okF = false; break; } us.push({ s: q, sp: m, k: shown(q) || !!(m && shown(m)), ext: !!(m && (pIn(m).length || row.some(z => z !== m && sibKey(z) !== z.key && sibKey(z) === sibKey(m)))) }); }
        /* a husband or wife whose own family is showing keeps the couple on the upper level, at an end of the family */
        let par = 0; if (okF) { const ex = us.map((u, i) => u.ext ? i : -1).filter(i => i >= 0); if (ex.some(i => i && i !== us.length - 1)) okF = false; else if (ex.length) { const ps = new Set(ex.map(i => i % 2)); if (ps.size > 1) okF = false; else par = [...ps][0]; } }
        const mem = us.flatMap(u => u.sp ? [u.s, u.sp] : [u.s]), ix = mem.map(q => row.indexOf(q)).sort((a, b) => a - b);
        if (okF && ix[0] >= 0 && ix[ix.length - 1] - ix[0] + 1 === mem.length) {
          const hh = Math.max(...mem.map(q => q.h)), LV = hh + 44, G2 = 20, M2 = 12, pl = []; let prevC = -1e9;
          for (const [i, u] of us.entries()) {
            const lv = (i + par) % 2, spL = !!(u.sp && u.sp.x < u.s.x), uw = u.s.w + (u.sp ? XG + u.sp.w : 0), so = spL ? u.sp.w + XG : 0, sc = so + u.s.w / 2, jx = u.sp ? (spL ? u.sp.w + XG / 2 : u.s.w + XG / 2) : u.s.w / 2;
            const ok = x => { for (const q of pl) {
              if (q.lv === lv && x < q.x1 + G2 && q.x0 < x + uw + G2) return false;
              if (lv && !q.lv && x + sc > q.x0 - M2 && x + sc < q.x1 + M2) return false;
              if (!lv && q.lv && q.dx > x - M2 && q.dx < x + uw + M2) return false;
              if (!lv && u.k && q.lv && x + jx > q.x0 - M2 && x + jx < q.x1 + M2) return false;
              if (lv && !q.lv && q.kx != null && q.kx > x - M2 && q.kx < x + uw + M2) return false; }
              return x + sc > prevC + 20; };
            let x = pl.length ? Math.min(...pl.slice(-2).map(q => q.x0)) : 0, g = 0; while (!ok(x) && g++ < 4000) x += 2;
            pl.push({ lv, x0: x, x1: x + uw, dx: x + sc, kx: u.k ? x + jx : null, u, so, spL }); prevC = x + sc;
          }
          const left = Math.min(...mem.map(q => q.x)), end0 = Math.max(...mem.map(q => q.x + q.w)), nw = Math.max(...pl.map(q => q.x1));
          {
            sid++; const an = pl[0].spL ? pl[0].u.sp : pl[0].u.s, L = [], d0 = pl[0].dx, d1 = pl[pl.length - 1].dx;
            const S = { k: NEST + 'z' + sid, L, zz: 1, ak: an.key, arx: 0, ary: 0, w: nw, ax: (d0 + d1) / 2, ay: -26, b0: d0, b1: d1, c0: pl[0].dx, sk: new Set(pl.map(q => q.u.s.key)) };
            for (const [i, q] of pl.entries()) {
              const y = q.lv ? LV : 0, { s: s2, sp } = q.u, sx = q.x0 + q.so;
              s2.x = left + sx; s2.y = top + y; L.push(['v', q.dx, -20, y]);
              if (sp) { sp.x = left + (q.spL ? q.x0 : sx + s2.w + XG); sp.y = top + y; const a = q.spL ? sp : s2, b = q.spL ? s2 : sp; L.push(['j', a.x - left + a.w, y + s2.h / 2, b.x - left, s2.id, sp.id]); }
              for (const it of sp ? [s2, sp] : [s2]) { it.stk = sid; it.sb = S; it.wr = 0; it.gw = null; if (i) { it.ln = q.lv ? 2 : 1; it.ra = an; it.zzr = 1; } }
            }
            floor = Math.max(floor, top + LV + hh + 60);
            const freed = end0 - (left + nw); if (freed > 0) for (const i of row) if (!mem.includes(i) && i.x >= end0 - 1) i.x -= freed;
            continue;
          }
        }
      }
    }
    acc += lines * lh;
  }
  return shift;
}
/* staggered rows: thin stand-ins keep a clear path for every line that has to pass a level it does not belong to (a lower family's line coming down from its parents, an upper couple's line going down to its children), and keep the lower level clear of a stack's extra lines. They take part in the packing and are removed afterwards. */
function addRisers(items) {
  const its = [...items.values()], out = [];
  if (!its.some(i => i.lane)) return out;
  const pOf = i => { if (!i.id) return []; const p = P.get(i.id); return [(p.f && items.get(p.f)) || items.get(`+f:${i.id}`), (p.m && items.get(p.m)) || items.get(`+m:${i.id}`)].filter(q => q && q.d === i.d - 1 && !q.ln); };
  const mid = xs => xs.reduce((s, q) => s + q.x + q.w / 2, 0) / xs.length, RW = 6;
  for (const d of new Set(its.filter(i => i.lane).map(i => i.d))) {
    const row = its.filter(i => i.d === d), s1 = new Set(), s2 = new Set(), st = new Map();
    for (const k of row) if (k.lane && k.id) { const ps = pOf(k); if (!ps.length) continue; const key = ps.map(q => q.key).sort().join('|'); if (s1.has(key)) continue; s1.add(key); out.push({ key: `~r1:${d}:${key}`, rz: ps, d, lane: 0, w: RW, h: RW, x: mid(ps) - RW / 2, y: k.y }); }
    for (const k of its) if (k.id && k.d === d + 1) { const ps = pOf(k).filter(q => !q.lane); if (!ps.length || ps.length !== pOf(k).length) continue; const key = ps.map(q => q.key).sort().join('|'); if (s2.has(key)) continue; s2.add(key); out.push({ key: `~r2:${d}:${key}`, rz: ps, d, lane: 1, w: RW, h: RW, x: mid(ps) - RW / 2, y: ps[0].y }); }
    for (const q of row) if (q.stk) { if (!st.has(q.stk)) st.set(q.stk, []); st.get(q.stk).push(q); }
    for (const [k, ms] of st) { if (!ms.some(q => q.ln)) continue; const mains = ms.filter(q => !q.ln), lo = Math.min(...ms.map(q => q.x)) - 12, hi = Math.max(...ms.map(q => q.x + q.w)); out.push({ key: `~r3:${d}:${k}`, rz: mains, rzo: lo + (hi - lo) / 2 - mid(mains), d, lane: 1, w: hi - lo, h: RW, x: lo, y: ms[0].y }); }
  }
  for (const r of out) items.set(r.key, r);
  return out;
}
/* close every gap that no rule needs (person, Dec 12: "big unnecessary spacing ... fix this once and for all"). After the tree is laid out, look for a cut that runs down through the rows: on each row, everything right of the cut slides left together. A cut is allowed only where no family's line gets longer, no parent passes the edge of their own children, no two families' lines come closer than they may, and no boxes on a row come closer than their usual gap. Slide by as much as every row allows, and repeat until no gap can close. Whatever still shows as a gap is one the rules need */
let SQUEEZE = true;
function squeeze(items, c) {
  const all = [...items.values()]; if (!SQUEEZE || all.length < 3) return false;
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
  const minGap = (a, b) => { const l = a.ms.reduce((m, i) => i.x + i.w > m.x + m.w ? i : m), r = b.ms.reduce((m, i) => i.x < m.x ? i : m), s = sibKey(l); return (s !== l.key && s === sibKey(r) ? XG + (ECHO ? 0 : 6) : GAP) + nmx(l, r); };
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
  let any = false;
  for (let pass = 0; pass < 200; pass++) {
    let best = null;
    for (const us of U.values()) for (let n = 1; n < us.length; n++) {
      const g = us[n].lo - us[n - 1].hi; if (g - minGap(us[n - 1], us[n]) < 8) continue;
      const t = attempt(us[n]); if (t && t.lim >= 4 && (!best || t.lim > best.lim)) best = t;
    }
    if (!best) break;
    const dx = Math.floor(best.lim);
    for (const [r, us] of U) for (let n = best.cut.get(r); n < us.length; n++) { const u = us[n]; u.lo -= dx; u.hi -= dx; for (const i of u.ms) i.x -= dx; }
    any = true;
  }
  return any;
}
/* Tightest layout (person, Dec 12: "big unnecessary spacing again ... fix this once and for all"). Once the tree is laid out, every card keeps its row and its place in the row, and the whole tree is solved again in one go for the positions that make the lines as short and straight as possible and the rows as tight as possible. The rules are hard limits the solver can never break: cards keep their usual gaps, a couple or a zig-zag moves as one, two families' lines on the same row keep apart (so no new crossings), and in Compact chart each ancestor stays straight above their own child. A gap that is left is one these rules need. Solved with the network simplex method (Gansner et al., the method Graphviz uses for the same job) */
let SETTLE = true;
function netSimplex(N, T, H, L, W, rank, maxIt) {
  const M = T.length, out = Array.from({ length: N }, () => []), inn = Array.from({ length: N }, () => []);
  for (let e = 0; e < M; e++) { out[T[e]].push(e); inn[H[e]].push(e); }
  const inT = new Uint8Array(N), tE = new Uint8Array(M), cut = new Float64Array(M), par = new Int32Array(N).fill(-1), low = new Int32Array(N), lim = new Int32Array(N);
  const tOut = Array.from({ length: N }, () => []), tIn = Array.from({ length: N }, () => []), tree = [], tnodes = [];
  const slack = e => rank[H[e]] - rank[T[e]] - L[e];
  const addE = e => { tE[e] = 1; tree.push(e); tOut[T[e]].push(e); tIn[H[e]].push(e); };
  const grow = () => { const st = tnodes.slice(); while (st.length) { const v = st.pop(); for (const e of out[v]) { const w = H[e]; if (!inT[w] && slack(e) === 0) { inT[w] = 1; tnodes.push(w); addE(e); st.push(w); } } for (const e of inn[v]) { const w = T[e]; if (!inT[w] && slack(e) === 0) { inT[w] = 1; tnodes.push(w); addE(e); st.push(w); } } } };
  inT[0] = 1; tnodes.push(0); grow();
  while (tnodes.length < N) {
    let best = -1, bs = Infinity;
    for (const v of tnodes) { for (const e of out[v]) if (!inT[H[e]]) { const s = slack(e); if (s < bs) { bs = s; best = e; } } for (const e of inn[v]) if (!inT[T[e]]) { const s = slack(e); if (s < bs) { bs = s; best = e; } } }
    if (best < 0) return false;
    const d = inT[T[best]] ? bs : -bs; for (const v of tnodes) rank[v] += d; grow();
  }
  const inSub = (v, x) => low[v] <= lim[x] && lim[x] <= lim[v];
  const range = (v, pe, lo) => { par[v] = pe; low[v] = lo; let l = lo; for (const e of tOut[v]) if (e !== pe) l = range(H[e], e, l); for (const e of tIn[v]) if (e !== pe) l = range(T[e], e, l); lim[v] = l; return l + 1; };
  const xVal = (e, v, dir) => { const o = T[e] === v ? H[e] : T[e]; let f, rv; if (!inSub(v, o)) { f = 1; rv = W[e]; } else { f = 0; rv = (tE[e] ? cut[e] : 0) - W[e]; } let d = dir > 0 ? (H[e] === v ? 1 : -1) : (T[e] === v ? 1 : -1); if (f) d = -d; return d < 0 ? -rv : rv; };
  const xCut = f => { const v = par[T[f]] === f ? T[f] : H[f], dir = v === T[f] ? 1 : -1; let s = 0; for (const e of out[v]) s += xVal(e, v, dir); for (const e of inn[v]) s += xVal(e, v, dir); cut[f] = s; };
  const dCut = (v, pe) => { for (const e of tOut[v]) if (e !== pe) dCut(H[e], e); for (const e of tIn[v]) if (e !== pe) dCut(T[e], e); if (pe >= 0) xCut(pe); };
  range(0, -1, 1); dCut(0, -1);
  let Enter, Slack, Lo, Li;
  const dOut = v => { for (const e of out[v]) { if (!tE[e]) { if (!(Lo <= lim[H[e]] && lim[H[e]] <= Li)) { const s = slack(e); if (s < Slack || Enter < 0) { Enter = e; Slack = s; } } } else if (lim[H[e]] < lim[v]) dOut(H[e]); } for (const e of tIn[v]) { if (Slack <= 0) break; if (lim[T[e]] < lim[v]) dOut(T[e]); } };
  const dIn = v => { for (const e of inn[v]) { if (!tE[e]) { if (!(Lo <= lim[T[e]] && lim[T[e]] <= Li)) { const s = slack(e); if (s < Slack || Enter < 0) { Enter = e; Slack = s; } } } else if (lim[T[e]] < lim[v]) dIn(T[e]); } for (const e of tOut[v]) { if (Slack <= 0) break; if (lim[H[e]] < lim[v]) dIn(H[e]); } };
  const upd = (v, w, cv, dir) => { while (!inSub(v, w)) { const e = par[v], d = v === T[e] ? dir : !dir; cut[e] += d ? cv : -cv; v = lim[T[e]] > lim[H[e]] ? T[e] : H[e]; } return v; };
  let si = 0;
  for (let it = 0; it < maxIt; it++) {
    let e = -1, cnt = 0;
    for (let k = 0; k < tree.length && cnt < 30; k++) { const f = tree[(si + k) % tree.length]; if (cut[f] < -1e-9) { if (e < 0 || cut[f] < cut[e]) e = f; cnt++; } }
    if (e < 0) break; si = (tree.indexOf(e) + 1) % tree.length;
    const t = T[e], h = H[e], cv = lim[t] < lim[h] ? t : h;
    Enter = -1; Slack = Infinity; Lo = low[cv]; Li = lim[cv];
    if (cv === t) dIn(cv); else dOut(cv);
    if (Enter < 0) break;
    const f = Enter, delta = slack(f);
    if (delta > 0) { const sg = cv === t ? -delta : delta; for (let x = 0; x < N; x++) if (Lo <= lim[x] && lim[x] <= Li) rank[x] += sg; }
    const c0 = cut[e], lca = upd(T[f], H[f], c0, 1); upd(H[f], T[f], c0, 0);
    cut[f] = -c0; cut[e] = 0;
    tE[e] = 0; tOut[T[e]].splice(tOut[T[e]].indexOf(e), 1); tIn[H[e]].splice(tIn[H[e]].indexOf(e), 1);
    tE[f] = 1; tOut[T[f]].push(f); tIn[H[f]].push(f); tree[tree.indexOf(e)] = f;
    range(lca, par[lca], low[lca]);
  }
  return true;
}
function settle(items, c) {
  const all = [...items.values()]; if (!SETTLE || all.length < 3) return false;
  const rk = i => i.d + (i.lane ? .5 : 0), SEP = 14, cx = i => i.x + i.w / 2, GAP = ECHO ? XG : 18;
  const pOf = i => { if (!i.id) return []; const p = P.get(i.id); return [(p.f && items.get(p.f)) || items.get(`+f:${i.id}`), (p.m && items.get(p.m)) || items.get(`+m:${i.id}`)].filter(q => q && q.d === i.d - 1); };
  const fm = new Map();
  for (const k of all) { if (!k.id || k.sbd) continue; const ps = pOf(k); if (!ps.length) continue; const key = ps.map(q => q.key).join('|'); if (!fm.has(key)) fm.set(key, { ps, ks: [] }); fm.get(key).ks.push(k); }
  const F = [...fm.values()];
  /* what must move as one: a couple (or a child's two parents) side by side, a zig-zag or stack, a box riding with another, boxes of one row that overlap, and in Compact chart each ancestor with the parents straight above them */
  const par = new Map(all.map(i => [i, i])), find = i => { while (par.get(i) !== i) { const n = par.get(par.get(i)); par.set(i, n); i = n; } return i; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) { par.set(a, b); return true; } return false; };
  const grp = new Map(), tie = (k, i) => { if (grp.has(k)) join(i, grp.get(k)); else grp.set(k, i); };
  for (const i of all) { if (i.sb) tie(i.sb, i); if (i.stk) tie('s' + i.stk, i); if (i.ra && items.get(i.ra.key) === i.ra) join(i, i.ra); }
  const coP = new Set(); for (const f of F) if (f.ps.length === 2) coP.add(f.ps[0].key + '|' + f.ps[1].key).add(f.ps[1].key + '|' + f.ps[0].key);
  const rows = new Map(); for (const i of all) { const r = rk(i); if (!rows.has(r)) rows.set(r, []); rows.get(r).push(i); }
  for (const row of rows.values()) { row.sort((a, b) => a.x - b.x); for (let n = 0; n + 1 < row.length; n++) { const a = row[n], b = row[n + 1]; if (Math.abs(a.y - b.y) < 1 && b.x - a.x - a.w < XG + 4 && ((a.id && b.id && isPartner(a.id, b.id)) || coP.has(a.key + '|' + b.key))) join(a, b); } }
  if (ECHO && c) { /* the line of ancestors runs straight up */
    const sp = [c, ...all.filter(q => q.d === c.d && q.id && c.id && q !== c && isPartner(q.id, c.id))], seen = new Set();
    while (sp.length) { const s = sp.pop(); if (seen.has(s)) continue; seen.add(s); for (const p of pOf(s)) { join(p, s); sp.push(p); } }
  }
  const unitsOf = () => { const g = new Map(); for (const i of all) { const k = find(i); if (!g.has(k)) g.set(k, []); g.get(k).push(i); } return g; };
  for (let again = true, n = 0; again && n < 50; n++) {   /* units that overlap on any row become one */
    again = false;
    for (const row of rows.values()) {
      const ex = new Map(); for (const i of row) { const k = find(i), e = ex.get(k); if (e) { e[0] = Math.min(e[0], i.x); e[1] = Math.max(e[1], i.x + i.w); } else ex.set(k, [i.x, i.x + i.w]); }
      const s = [...ex].sort((a, b) => a[1][0] - b[1][0]); let hiK = null, hi = -Infinity;
      for (const [k, [lo, h]] of s) { if (hiK && lo < hi - .5) { if (join(k, hiK)) again = true; hi = Math.max(hi, h); hiK = find(k); } else { hiK = k; hi = h; } }
    }
  }
  const ug = [...unitsOf().values()], N0 = ug.length, uIx = new Map(); ug.forEach((ms, n) => { for (const i of ms) uIx.set(i, n); });
  const base = ug.map(ms => Math.min(...ms.map(i => i.x))), r0 = base.map(Math.round);
  const pos = i => r0[uIx.get(i)] + (i.x - base[uIx.get(i)]);   /* where a box stands, measured from its unit's rounded left edge */
  const T = [], Hd = [], Ln = [], Wt = []; let N = N0; const rank = r0.slice();
  const edge = (t, h, want, w) => { if (t === h) return; const now = rank[h] - rank[t]; T.push(t); Hd.push(h); Ln.push(Math.min(Math.round(want), now)); Wt.push(w); };
  /* each row keeps its order and its gaps; a little pull closes every gap */
  const minGap = (l, r) => { const s = sibKey(l); return (s !== l.key && s === sibKey(r) ? XG + (ECHO ? 0 : 6) : GAP) + nmx(l, r); };
  for (const row of rows.values()) {
    const ex = new Map(); for (const i of row) { const u = uIx.get(i), e = ex.get(u); if (!e) ex.set(u, { lo: i, hi: i }); else { if (i.x < e.lo.x) e.lo = i; if (i.x + i.w > e.hi.x + e.hi.w) e.hi = i; } }
    const s = [...ex].sort((a, b) => a[1].lo.x - b[1].lo.x);
    for (let n = 0; n + 1 < s.length; n++) { const [u, A] = s[n], [v, B] = s[n + 1]; edge(u, v, (pos(A.hi) + A.hi.w - r0[u]) + minGap(A.hi, B.lo) - (pos(B.lo) - r0[v]), 1); }
  }
  /* each family's line: the parents' drop and every child want to line up (median), the main thing that keeps parents straight over their own children */
  const WK = 4;
  const pts = F.map(f => {
    const pu = [...new Set(f.ps.map(p => uIx.get(p)))], one = pu.length === 1;
    const drops = one ? [[pu[0], f.ps.reduce((s, p) => s + pos(p) + p.w / 2, 0) / f.ps.length - r0[pu[0]]]] : f.ps.map(p => [uIx.get(p), pos(p) + p.w / 2 - r0[uIx.get(p)]]);
    const ks = f.ks.map(k => [uIx.get(k), pos(k) + k.w / 2 - r0[uIx.get(k)]]);
    for (const [ku, ko] of ks) for (const [pu1, po] of drops) { if (ku === pu1) continue; const n = N++; rank.push(Math.floor(Math.min(r0[pu1] + po, r0[ku] + ko)) - 1); edge(n, pu1, -po, one ? WK : WK / 2); edge(n, ku, -ko, one ? WK : WK / 2); }
    const all2 = [...drops, ...ks], at = ([u, o]) => r0[u] + o;
    return { r: rk(f.ks[0]), all: all2, lo: Math.min(...all2.map(at)), hi: Math.max(...all2.map(at)), ends: [drops, ks.reduce((m, k) => at(k) > at(m) ? k : m), ks.reduce((m, k) => at(k) < at(m) ? k : m)], at };
  });
  /* two families' lines on one row of children keep apart, as they were */
  const byR = new Map(); pts.forEach(p => { if (!byR.has(p.r)) byR.set(p.r, []); byR.get(p.r).push(p); });
  for (const ps of byR.values()) for (const A of ps) for (const B of ps) {
    if (A === B || A.hi >= B.lo) continue;
    if (ps.some(C => C !== A && C !== B && A.hi < C.lo && C.hi < B.lo)) continue;   /* a family in between already keeps them apart */
    for (const a of [...A.ends[0], A.ends[1]]) for (const b of [...B.ends[0], B.ends[2]]) { const room = Math.min(SEP, B.lo - A.hi); edge(a[0], b[0], room + a[1] - b[1], 0); }
  }
  /* solve each separate part of the tree on its own */
  const adj = Array.from({ length: N }, () => []); T.forEach((t, e) => { adj[t].push(Hd[e]); adj[Hd[e]].push(t); });
  const comp = new Int32Array(N).fill(-1); let nc = 0;
  for (let s = 0; s < N; s++) if (comp[s] < 0) { const st = [s]; comp[s] = nc; while (st.length) { const v = st.pop(); for (const w of adj[v]) if (comp[w] < 0) { comp[w] = nc; st.push(w); } } nc++; }
  const out = rank.slice(); let ok = true;
  for (let k = 0; k < nc && ok; k++) {
    const ns = []; for (let v = 0; v < N; v++) if (comp[v] === k) ns.push(v); if (ns.length < 2) continue;
    const loc = new Map(ns.map((v, i) => [v, i])), es = []; T.forEach((t, e) => { if (comp[t] === k) es.push(e); });
    const rr = ns.map(v => rank[v]);
    ok = netSimplex(ns.length, es.map(e => loc.get(T[e])), es.map(e => loc.get(Hd[e])), es.map(e => Ln[e]), es.map(e => Wt[e]), rr, 4000);
    const us = ns.filter(v => v < N0), keep = c && us.includes(uIx.get(c)) ? [uIx.get(c)] : us;   /* the selected person stays put; any other part keeps its middle */
    const sh = keep.reduce((s, v) => s + rank[v] - rr[loc.get(v)], 0) / keep.length;
    ns.forEach((v, i) => { out[v] = rr[i] + sh; });
  }
  if (!ok) return false;
  let moved = false;
  ug.forEach((ms, u) => { const dx = out[u] - r0[u] + (r0[u] - base[u]); if (Math.abs(dx) > .01) { moved = true; for (const i of ms) i.x += dx; } });
  return moved;
}
function packTree(items, c) { const rz = addRisers(items); try { packTree0(items, c); } finally { for (const r of rz) items.delete(r.key); } }
// parents always sit above their own children, never over a son- or daughter-in-law: working up from the selected row, each row above is re-centred over the children below it
function alignUp(items, c) {
  const all = [...items.values()]; if (!all.length) return;
  const top = Math.min(...all.map(i => i.d));
  for (let d = c ? c.d : 0; d > top; d--) {
    const want = new Map();
    for (const k of all) {
      if (k.d !== d || !k.id) continue;
      const p = P.get(k.id);
      for (const q of [(p.f && items.get(p.f)) || items.get(`+f:${k.id}`), (p.m && items.get(p.m)) || items.get(`+m:${k.id}`)]) if (q && q.d === d - 1) { if (!want.has(q)) want.set(q, []); want.get(q).push(k.x + k.w / 2); }
    }
    if (!want.size || all.some(i => i.d === d - 1 && (i.ln || i.sb))) continue;   /* a row that already wraps, or holds a nested stack, keeps its own layout */
    for (const [q, xs] of want) q.x = xs.reduce((s, x) => s + x, 0) / xs.length - q.w / 2;
    relaxRow(items, d - 1);
  }
}
/* hard rule: no family's line runs through another family's bar. Where two neighbouring families would tangle, everything from the second family rightward moves over just enough to keep them apart */
function untangle(items) {
  const all = [...items.values()], M = 14;
  const pOf = i => { if (!i.id) return []; const p = P.get(i.id); return [(p.f && items.get(p.f)) || items.get(`+f:${i.id}`), (p.m && items.get(p.m)) || items.get(`+m:${i.id}`)].filter(q => q && q.d === i.d - 1 && !q.ln); };
  const ds = [...new Set(all.map(i => i.d))].sort((a, b) => a - b);
  /* a pair of families is pushed apart at most twice, and never by a huge jump: when brothers' children sit in a different order from their parents, pushing cannot fix it and only spreads the tree out */
  const tries = new Map(), BIG = 900;
  for (let pass = 0, moved = true; moved && pass < 6; pass++) {
    moved = false;
    for (const d of ds) for (let guard = 0; guard < 20; guard++) {
      const fs = new Map();
      for (const k of all) { if (k.d !== d + 1 || k.sbd) continue; const ps = pOf(k); if (!ps.length) continue; const key = ps.map(q => q.key).sort().join('|'); if (!fs.has(key)) fs.set(key, { ps, ks: [] }); fs.get(key).ks.push(k); }
      const F = [...fs.values()].map(f => {
        const cs = f.ks.filter(k => !k.ln).map(k => k.x + k.w / 2), wk = f.ks.filter(k => k.ln), drop = f.ps.reduce((s, q) => s + q.x + q.w / 2, 0) / f.ps.length;
        let lo = cs.length ? Math.min(...cs) : drop, hi = cs.length ? Math.max(...cs) : drop;
        if (wk.length && wk.some(k => k.wr)) hi = Math.max(hi, ...f.ks.map(k => k.x + k.w + 10)); else if (wk.length && !wk.some(k => k.gw)) lo = Math.min(lo, ...f.ks.map(k => k.x - 10));
        return { ...f, drop, lo, hi, kx: Math.min(...f.ks.map(k => k.x)) };
      }).sort((a, b) => a.kx - b.kx);
      let hit = false;
      for (let i = 0; i + 1 < F.length && !hit; i++) {
        const A = F[i], B = F.slice(i + 1).find(f => (f.ks[0].lane || 0) === (A.ks[0].lane || 0)); if (!B) continue;   /* families on different levels of a staggered row may overlap */
        if (A.drop >= B.drop || A.ks.some(a => B.ks.some(b => a.id && b.id && isPartner(a.id, b.id)))) continue;
        const need = Math.max(A.drop, A.hi) + M - Math.min(B.drop, B.lo); if (need <= .5 || need > BIG) continue;
        const pk = A.ps.map(q => q.key).join('|') + '/' + B.ps.map(q => q.key).join('|'), tn = tries.get(pk) || 0; if (tn >= 2) continue; tries.set(pk, tn + 1);
        const inl = B.ks.flatMap(k => all.filter(q => q.d === k.d && !q.ln && q.id && k.id && q.x < k.x && isPartner(k.id, q.id) && k.x - (q.x + q.w) < XG + 2)), cutP = Math.min(...B.ps.map(q => q.x)) - 1, cutK = Math.min(B.kx, ...inl.map(q => q.x)) - 1;   /* a husband or wife sitting just left of their partner moves with them */
        if (A.ps.some(q => q.x >= cutP) || A.ks.some(k => k.x >= cutK)) continue;
        const goes = it => it.d <= d ? it.x >= cutP : it.x >= cutK, stk = new Map(); for (const it of all) if (it.stk && !it.ln && (!stk.has(it.stk) || it.x < stk.get(it.stk).x)) stk.set(it.stk, it);
        for (const it of all) if (it.stk ? goes(stk.get(it.stk) || it) : goes(it)) it.x += need;   /* a stack moves as one */
        hit = moved = true;
      }
      if (!hit) break;
    }
  }
}
/* pack the whole tree as tight as it will go each time it is drawn: every family block slides toward the selected person until it meets its neighbour, while parents stay centred over their own children */
function packTree0(items, c) {
  const all = [...items.values()].sort((a, b) => a.x - b.x); if (all.length < 2) return;
  const rk = i => i.d + (i.lane ? .5 : 0);   /* a staggered row is packed as two rows, one for each level */
  const cd = c ? c.d : 0, cx0 = c ? c.x : 0, GAP = ECHO ? XG : 18;
  const pOf = i => { if (!i.id) return []; const p = P.get(i.id); return [(p.f && items.get(p.f)) || items.get(`+f:${i.id}`), (p.m && items.get(p.m)) || items.get(`+m:${i.id}`)].filter(q => q && q.d === i.d - 1 && (!q.ln || q.zzr)); };
  const rows = new Map(); for (const i of all) if (!i.ln) { if (!rows.has(rk(i))) rows.set(rk(i), []); rows.get(rk(i)).push(i); }
  const blockOf = new Map(), R = new Map();
  for (const [d, row] of rows) {
    const par = new Map(row.map(i => [i, i])), find = i => par.get(i) === i ? i : find(par.get(i)), join = (a, b) => { const x = find(a), y = find(b); if (x !== y) par.set(x, y); };
    const bySk = new Map(); for (const i of row) { const k = sibKey(i); if (k === i.key) continue; if (bySk.has(k)) join(i, bySk.get(k)); else bySk.set(k, i); }
    for (const a of row) for (const b of row) if (a !== b && a.id && b.id && isPartner(a.id, b.id)) join(a, b);
    const g = new Map(); for (const i of row) { const r = find(i); if (!g.has(r)) g.set(r, []); g.get(r).push(i); }
    /* each couple (or single person) is its own block, so siblings can spread out over their own children; grp only sets the smaller gap between members of one family */
    const bs = []; for (const ms of g.values()) { const G = {}; let u = null, gi = 0; ms.forEach((m, j) => { if (j && m.id && ms[j - 1].id && isPartner(m.id, ms[j - 1].id)) { const e = u.hi + XG; u.ms.push(m); u.offs.push(e); u.hi = e + m.w; } else { u = { ms: [m], offs: [0], lo: 0, hi: m.w, riders: [], grp: G, gi: gi++ }; bs.push(u); } }); }
    bs.sort((a, b) => a.ms[0].x - b.ms[0].x); bs.forEach((b, i) => { b.rank = i; });
    bs.forEach(b => b.ms.forEach(m => blockOf.set(m, b)));
    R.set(d, bs);
  }
  /* wrapped siblings (and their spouses) ride along with their family on the main line */
  const mainSib = s => all.find(q => !q.ln && rk(q) === rk(s) && sibKey(s) !== s.key && sibKey(q) === sibKey(s));
  for (const w of all) if (w.ln) {
    let a = w.ra || (w.gw && w.gw.find(g => Math.abs(g.x - w.x) < 1)) || mainSib(w);   /* a box in a two-column stack rides with the one at the top of its own column */
    if (!a) { const sp = all.find(q => q !== w && q.ln && q.d === w.d && q.id && w.id && isPartner(q.id, w.id)); if (sp) a = mainSib(sp); }
    const b = a && blockOf.get(a); if (!b) continue;
    const off = b.offs[b.ms.indexOf(a)] + w.x - a.x; b.riders.push([w, off]); b.lo = Math.min(b.lo, off); b.hi = Math.max(b.hi, off + w.w);
  }
  for (const b of [...R.values()].flat()) { const m = b.ms[0]; if (m.sb && m.sb.ak === m.key) b.hi = Math.max(b.hi, m.sb.w - m.sb.arx + 4); }   /* a nested stack's lines out to the right keep its neighbours clear */
  const mid = xs => xs.reduce((s, q) => s + q.x + q.w / 2, 0) / xs.length;
  /* a family (siblings with their husbands and wives) moves as one along its row and keeps the order it was given, with married siblings at its ends, so no other family lands in the middle of it */
  const famSort = (bs, kf) => { const gm = new Map(); for (const b of bs) { const g = gm.get(b.grp) || [0, 0]; g[0] += kf(b); g[1]++; gm.set(b.grp, g); } const gk = b => { const g = gm.get(b.grp); return g[0] / g[1]; }; return bs.slice().sort((a, b) => gk(a) - gk(b) || a.rank - b.rank); };
  const kidsOf = new Map(); for (const i of all) if (!i.ln) for (const q of pOf(i)) { if (!kidsOf.has(q)) kidsOf.set(q, []); kidsOf.get(q).push(i); }
  /* who each block hangs from and who hangs from it never changes while the tree is packed, so it is worked out once per block */
  const wantTies = new Map(), tiesOf = b => { let t = wantTies.get(b); if (t) return t;
    const ups = new Map(); for (const m of b.ms) { const ps = pOf(m); if (!ps.length) continue; const k = ps.map(q => q.key).sort().join('|'); if (!ups.has(k)) ups.set(k, { ps, ks: [] }); ups.get(k).ks.push(m); }
    const downs = new Map(); for (const m of b.ms) for (const k of kidsOf.get(m) || []) { const ps = pOf(k), key = ps.map(q => q.key).sort().join('|'); if (!downs.has(key)) downs.set(key, { ps: ps.filter(q => blockOf.get(q) === b), ks: new Set() }); downs.get(key).ks.add(k); }
    if (b.ms[0].rz) { t = { ups: [{ ps: b.ms[0].rz, ks: b.ms, off: b.ms[0].rzo || 0 }], downs: [], rigid: 1 }; wantTies.set(b, t); return t; }
    t = { ups: [...ups.values()], downs: [...downs.values()].map(({ ps, ks }) => ({ ps, ks: [...ks] })) };
    /* a zig-zag family hangs from its parents by the middle of its line, not by its first card */
    const zo = q => q.sb && q.sb.zz && q.sb.ak === blockOf.get(q)?.ms[0]?.key ? q.sb.c0 - q.sb.ax : 0;
    for (const u of t.ups) if (u.ks.length === 1 && u.ks[0].sb && u.ks[0].sb.zz) u.off = -zo(u.ks[0]);
    for (const dn of t.downs) if (dn.ks.length === 1 && dn.ks[0].sb && dn.ks[0].sb.zz) dn.off = zo(dn.ks[0]);
    wantTies.set(b, t); return t; };
  const want = (b, wU, wD, grav, alone) => {
    let s = 0, n = 0; const T = tiesOf(b);
    if (T.rigid) return [mid(T.ups[0].ps) + T.ups[0].off - mid(T.ups[0].ks), 1e4];   /* a stand-in stays exactly on its line */
    if (wU) for (const { ps, ks, off } of T.ups) { s += wU * (mid(ps) - (off || 0) - mid(ks)); n += wU; }
    if (wD) for (const { ps, ks, off } of T.downs) if (ps.length) { s += wD * (mid(ks) - (off || 0) - mid(ps)); n += wD; }
    const tied = n;
    if (c && (grav || (alone && !n))) { grav = grav || 1; s += grav * (c.x + c.w / 2 - (b.ms[0].x + (b.lo + b.hi) / 2)); n += grav; }
    return [n ? s / n : 0, tied || .05];
  };
  /* one row: blocks keep their order, each goes where it wants, and any that would overlap share the difference */
  const place = (d, sh) => {
    const cl = [], bs = R.get(d), key = bs.map((b, i) => b.ms[0].x + (b.ms[0].sb ? b.ms[0].w / 2 : (b.lo + b.hi) / 2) + (sh[i][1] > .05 ? sh[i][0] : 0));   /* a nested stack is placed by its first box, not by the middle of everything hanging below it */
    const kb = new Map(bs.map((b, i) => [b, i])), ord = famSort(bs, b => key[kb.get(b)]).map(b => kb.get(b)); R.set(d, ord.map(i => bs[i])); sh = ord.map(i => sh[i]);
    const gapOf = (a, b) => (a.grp === b.grp ? XG + (ECHO ? 0 : 6) : GAP) + (NMG ? nmx(a.ms.reduce((m, i) => i.x + i.w > m.x + m.w ? i : m), b.ms.reduce((m, i) => i.x < m.x ? i : m)) : 0);
    R.get(d).forEach((b, i) => {
      const [dx, wt] = sh[i], L = b.ms[0].x + b.lo + dx;
      cl.push({ bs: [b], offs: [0], W: b.hi - b.lo, sum: L * wt, n: wt, left: L });
      while (cl.length > 1) {
        const A = cl[cl.length - 2], B = cl[cl.length - 1], gp = gapOf(A.bs[A.bs.length - 1], B.bs[0]); if (A.left + A.W + gp <= B.left) break;
        const s = A.W + gp; B.bs.forEach((bb, j) => { A.bs.push(bb); A.offs.push(B.offs[j] + s); });
        A.sum += B.sum - s * B.n; A.n += B.n; A.W += gp + B.W; A.left = A.sum / A.n; cl.pop();
      }
    });
    for (const k of cl) k.bs.forEach((b, j) => { const base = k.left + k.offs[j] - b.lo; b.ms.forEach((m, mi) => { m.x = base + b.offs[mi]; }); for (const [w, off] of b.riders) w.x = base + off; });
  };
  /* keep two families' lines apart: when a married couple's families meet on one row, slide that row only within the range where neither parent line drops through the other family's bar */
  const clampX = (b, mode, r) => {
    const fs = new Map(), M = 12;
    if (mode === 'k') { for (const m of b.ms) { const ps = pOf(m); if (!ps.length) continue; const k = ps.map(q => q.key).sort().join('|'); if (!fs.has(k)) fs.set(k, { drop: mid(ps), xs: [] }); fs.get(k).xs.push(m.x + m.w / 2); } }
    else for (const m of b.ms) for (const kd of kidsOf.get(m) || []) { const ps = pOf(kd); if (!ps.every(q => blockOf.get(q) === b)) continue; const k = ps.map(q => q.key).sort().join('|') + '>' + R.get(rk(kd)).indexOf(blockOf.get(kd)); if (!fs.has(k)) fs.set(k, { drop: mid(ps), xs: [], kb: blockOf.get(kd) }); const f = fs.get(k); if (!f.xs.includes(kd.x + kd.w / 2)) f.xs.push(kd.x + kd.w / 2); }
    const F = [...fs.values()].map(f => ({ ...f, lo: Math.min(...f.xs), hi: Math.max(...f.xs) })).sort((a, b) => a.lo - b.lo);
    let lo = -Infinity, hi = Infinity;
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      const A = F[i], B = F[j]; if (A.kb !== B.kb || A.drop >= B.drop) continue;
      if (mode === 'k') { hi = Math.min(hi, B.drop - A.hi - M); lo = Math.max(lo, A.drop + M - B.lo); }
      else { lo = Math.max(lo, A.hi + M - B.drop); hi = Math.min(hi, B.lo - M - A.drop); }
    }
    return lo <= hi ? [Math.min(Math.max(r[0], lo), hi), r[1]] : r;
  };
  const ds = [...R.keys()].sort((a, b) => a - b);
  for (const d of ds) place(d, R.get(d).map(() => [0, 1]));
  /* put each row's families in the same order as the people they hang from, so children sit under their own parents instead of across the tree: below the selected row (and on it) families follow their parents, above it parents follow their children */
  const reorder = (d, up) => {
    const bs = R.get(d); if (!bs || bs.length < 2) return;
    const bc = b => b.ms[0].x + (b.lo + b.hi) / 2, key = new Map();
    for (const b of bs) { const xs = []; for (const m of b.ms) { if (up) { for (const q of pOf(m)) xs.push(q.x + q.w / 2); } else for (const k of kidsOf.get(m) || []) xs.push(k.x + k.w / 2); } key.set(b, xs.length ? xs.reduce((a, v) => a + v, 0) / xs.length : null); }
    if ([...key.values()].every(v => v == null)) return;
    /* a family with nothing to follow keeps its spot next to the family it sat beside */
    bs.forEach((b, i) => { if (key.get(b) != null) return; let j = i - 1; while (j >= 0 && key.get(bs[j]) == null) j--; key.set(b, j >= 0 ? key.get(bs[j]) + .001 * (i - j) : -1e9 + i); });
    const ord = famSort(bs, b => key.get(b)); if (ord.every((b, i) => b === bs[i])) return;
    let x = Math.min(...bs.map(b => b.ms[0].x + b.lo));
    for (const b of ord) { const dx = x - (b.ms[0].x + b.lo); b.ms.forEach(m => { m.x += dx; }); b.riders.forEach(r => { r[0].x += dx; }); x += b.hi - b.lo + (b.grp === (ord[ord.indexOf(b) + 1] || {}).grp ? XG + (ECHO ? 0 : 6) : GAP); }
    R.set(d, ord);
  };
  for (let k = 0; k < 3; k++) { for (const d of ds) if (d >= cd) reorder(d, 1); for (const d of ds.slice().reverse()) if (d < cd) reorder(d, 0); }
  for (const d of ds) if (d >= cd) reorder(d, 1);
  for (let it = 0; it < 40; it++) for (const d of it % 2 ? ds.slice().reverse() : ds) place(d, R.get(d).map(b => want(b, d > cd ? 3 : 1, d < cd ? 3 : 1, 0.5)));
  /* finish exactly: above the selected row parents sit over their children, below it children sit under their parents */
  for (const d of ds.filter(d => d <= cd).reverse()) place(d, R.get(d).map(b => d < cd ? clampX(b, 'p', want(b, 0, 1, 0, 1)) : want(b, 1, 1, 0, 1)));
  for (const d of ds.filter(d => d > cd)) place(d, R.get(d).map(b => clampX(b, 'k', want(b, 1, 0, 0, 1))));
  /* a married sibling sits at the end of their own family's run, with their husband or wife just outside it: a couple turned the wrong way round, with the in-law among the siblings, is turned back */
  const splitCost = d => { const row = all.filter(i => rk(i) === d && !i.ln).sort((a, b) => a.x - b.x), at = new Map(); row.forEach((q, k) => { const s = sibKey(q); if (s === q.key) return; if (!at.has(s)) at.set(s, []); at.get(s).push(k); }); let n = 0; for (const ks of at.values()) n += ks[ks.length - 1] - ks[0] + 1 - ks.length; return n; };
  for (const d of ds) for (const b of R.get(d)) {
    if (b.ms.length < 2 || b.ms.some(m => m.sb)) continue;
    const before = splitCost(d); if (!before) continue;
    const lo = Math.min(...b.ms.map(m => m.x)), hi = Math.max(...b.ms.map(m => m.x + m.w)), flip = () => b.ms.forEach(m => { m.x = lo + hi - m.x - m.w; });
    flip(); if (splitCost(d) >= before) flip();
  }
  untangle(items);
  if (c) { const dx = cx0 - c.x; for (const i of all) i.x += dx; }
}
// close wide empty columns left behind when relatives are hidden, keeping the selected person still, so the tree stays snug
function compactCols(items, c) {
  const its = [...items.values()]; if (its.length < 2) return;
  const iv = its.map(i => [i.x, i.x + i.w]).sort((a, b) => a[0] - b[0]), MAXG = 56, cuts = [];
  let end = iv[0][1];
  for (const [a, b] of iv.slice(1)) { if (a - end > MAXG) cuts.push([end, a - end - MAXG]); end = Math.max(end, b); }
  if (!cuts.length) return;
  const cx = c ? c.x : 0;
  for (const i of its) { let s = 0; for (const [at, by] of cuts) { if (at >= cx && i.x >= at) s -= by; else if (at < cx && i.x < at) s += by; } i.x += s; }
}
// when the selected person is in a couple, each spouse's parents sit directly above that spouse
function pinParents(items, c) {
  if (!c || !c.id) return;
  const row = d => [...items.values()].filter(i => i.d === d).sort((a, b) => a.x - b.x);
  const mid = row(c.d), ci = mid.indexOf(c), up = row(c.d - 1); if (!up.length) return;
  const couple = [mid[ci - 1], c, mid[ci + 1]].filter(q => q && q.id && (q === c || isPartner(c.id, q.id)));
  let groups = [];
  for (const X of couple) {
    const p = P.get(X.id), ps = [(p.f && items.get(p.f)) || items.get(`+f:${X.id}`), (p.m && items.get(p.m)) || items.get(`+m:${X.id}`)].filter(q => q && q.d === c.d - 1);
    if (!ps.length) continue;
    let lo = Math.min(...ps.map(q => up.indexOf(q))), hi = Math.max(...ps.map(q => up.indexOf(q)));
    const tied = k => up[k] && up[k].id && up.slice(lo, hi + 1).some(q => q.id && isPartner(q.id, up[k].id));
    for (let grew = true; grew;) { grew = false; if (tied(lo - 1)) { lo--; grew = true; } if (tied(hi + 1)) { hi++; grew = true; } }
    groups.push({ lo, hi, dx: X.x + X.w / 2 - ps.reduce((s, q) => s + q.x + q.w / 2, 0) / ps.length });
  }
  if (!groups.length) return;
  groups.sort((a, b) => a.lo - b.lo);
  groups = groups.reduce((o, g) => { const l = o[o.length - 1]; if (l && g.lo <= l.hi) { l.hi = Math.max(l.hi, g.hi); l.dx = (l.dx + g.dx) / 2; } else o.push(g); return o; }, []);
  const GAP = ECHO ? XG : 18;
  for (let i = 0; i + 1 < groups.length; i++) {   // two families that would overlap split the difference
    const a = groups[i], b = groups[i + 1]; let between = 0; for (let k = a.hi + 1; k < b.lo; k++) between += up[k].w + GAP;
    const ov = up[a.hi].x + up[a.hi].w + a.dx + GAP + between - (up[b.lo].x + b.dx);
    if (ov > 0) { a.dx -= ov / 2; b.dx += ov / 2; }
  }
  const inG = k => groups.some(g => k >= g.lo && k <= g.hi);
  for (const g of groups) for (let k = g.lo; k <= g.hi; k++) up[k].x += g.dx;
  const f = groups[0].lo, l = groups[groups.length - 1].hi;
  for (let k = f + 1; k < up.length; k++) { if (inG(k)) continue; const pe = up[k - 1].x + up[k - 1].w + GAP; up[k].x = k < l ? pe : Math.max(up[k].x, pe); }
  for (let k = f - 1; k >= 0; k--) up[k].x = Math.min(up[k].x, up[k + 1].x - GAP - up[k].w);
}
function relaxRow(items, d) {
  const row = [...items.values()].filter(i => i.d === d).sort((a, b) => a.x - b.x); if (row.length < 2) return;
  const par = new Map(row.map(i => [i.key, i.key])); const find = k => par.get(k) === k ? k : find(par.get(k));
  const join = (a, b) => par.set(find(a.key), find(b.key));
  // siblings (same parents on the row above) always stay together as one group
  const parentKey = i => { if (!i.id) return null; const p = P.get(i.id); const pb = [(p.f && items.get(p.f)) || items.get(`+f:${i.id}`), (p.m && items.get(p.m)) || items.get(`+m:${i.id}`)].filter(q => q && q.d === d - 1); return pb.length ? pb.map(q => q.key).sort().join('|') : null; };
  const byParents = new Map();
  for (const i of row) { const k = sibKey(i); if (k === i.key) continue; if (byParents.has(k)) join(i, byParents.get(k)); else byParents.set(k, i); }
  // spouses stay beside each other
  for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
    const a = row[i], b = row[j]; if (!a.id || !b.id || !isPartner(a.id, b.id)) continue;
    join(a, b);
  }
  const groups = new Map(); for (const i of row) { const r = find(i.key); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); }
  const blocks = [...groups.values()].map(ms0 => {
    // new spouses go right beside their own partner (on the outer side when the partner is first in line)
    const spouseOf = () => null;
    const ms = orderBlock(ms0, items);
    for (const m of ms0) { const p = spouseOf(m); if (!p) continue; const i = ms.indexOf(p); if (i === 0 && ms.length > 1) ms.splice(0, 0, m); else ms.splice(i + 1, 0, m); }
    const xs = ms.map(m => m.x); let lastX = -Infinity; ms.forEach((m, i) => { if (spouseOf(m)) { const p = spouseOf(m); m.x = ms.indexOf(m) < ms.indexOf(p) ? p.x - m.w - XG : p.x + p.w + XG; } });
    const offs = []; let prevEnd = -Infinity;
    ms.forEach((m, i) => { if (!i) { offs.push(0); prevEnd = m.w; return; } const pv = ms[i - 1], sp = m.id && pv.id && isPartner(m.id, pv.id); const o = prevEnd + (sp ? XG : XG + (ECHO ? 0 : 6)); /* a family (siblings and their spouses) always packs close together */ offs.push(o); prevEnd = o + m.w; });
    return { ms, offs, W: prevEnd, dl: ms.reduce((s, m, i) => s + m.x - offs[i], 0) / ms.length };
  });
  blocks.sort((a, b) => (a.dl + a.W / 2) - (b.dl + b.W / 2));
  const GAP = ECHO ? XG : 18, cl = [], setLeft = c => { c.left = c.bs.reduce((s, b, i) => s + b.dl - c.offs[i], 0) / c.bs.length; };
  for (const b of blocks) {
    const c = { bs: [b], offs: [0], W: b.W }; setLeft(c); cl.push(c);
    while (cl.length > 1) { const A = cl[cl.length - 2], B = cl[cl.length - 1]; if (A.left + A.W + GAP <= B.left) break; const sh = A.W + GAP; B.bs.forEach((bb, i) => { A.bs.push(bb); A.offs.push(B.offs[i] + sh); }); A.W += GAP + B.W; cl.pop(); setLeft(A); }
  }
  for (const c of cl) c.bs.forEach((b, i) => { const L0 = c.left + c.offs[i]; b.ms.forEach((m, j) => { m.x = L0 + b.offs[j]; }); });
}
function addRelatives(items, e) {
  const X = items.get(e); if (!X || P.get(e).c) return;
  const d = X.d;
  const mk = (id, dd, w, x) => { const it = { key: id, id, d: dd, w, h: XH, x, y: rowMid(dd) - XH / 2, sib: 1, xn: 1, fresh: 1 }; items.set(id, it); return it; };
  const byYear = (a, b) => (yearOf(P.get(a)) || 9999) - (yearOf(P.get(b)) || 9999);
  // spouse(s): directly beside them
  let px = X.x + X.w + XG;
  for (const [q] of partners(e)) if (!items.has(q)) { mk(q, d, 170, px); px += 170 + XG; }
  if (!bulk) relaxRow(items, d);
  // children: under their own parents
  const kids = children(e).filter(c => !items.has(c)).sort(byYear);
  if (kids.length) {
    const byOther = new Map(); for (const k of kids) { const o = parents(k).find(p => p !== e) || ''; if (!byOther.has(o)) byOther.set(o, []); byOther.get(o).push(k); }
    for (const [o, ks] of byOther) {
      const ob = o && items.get(o); let ax = X.x + X.w / 2;
      if (ob && ob.d === d) { const l = ob.x < X.x ? ob : X, r = l === X ? ob : X; ax = (l.x + l.w + r.x) / 2; }
      const tot = ks.length * 150 + (ks.length - 1) * XG; let x = ax - tot / 2;
      for (const k of ks) { mk(k, d + 1, 150, x); x += 150 + XG; }
    }
    if (!bulk) relaxRow(items, d + 1);
  }
  // parents: above them
  const ps = [P.get(e).f, P.get(e).m].filter(p => p && P.has(p)), miss = ps.filter(p => !items.has(p));
  if (miss.length) {
    const shownP = ps.find(p => items.has(p) && items.get(p).d === d - 1);
    if (shownP) { const sp = items.get(shownP); mk(miss[0], d - 1, 170, sp.x + sp.w + XG); }
    else { const tot = miss.length * 170 + (miss.length - 1) * XG; let x = X.x + X.w / 2 - tot / 2; for (const p of miss) { mk(p, d - 1, 170, x); x += 170 + XG; } }
    if (!bulk) relaxRow(items, d - 1);
  }
  // siblings: alongside, away from the spouse
  const sibs = siblings(e).filter(s => !items.has(s)).sort(byYear);
  if (sibs.length) {
    const sp = [...items.values()].find(i => i.d === d && i.id && isPartner(e, i.id));
    const left = !(sp && sp.x < X.x);
    if (left) { let x = X.x - XG - 168; for (const s of sibs.slice().reverse()) { mk(s, d, 168, x); x -= 168 + XG; } }
    else { let x = X.x + X.w + XG; for (const s of sibs) { mk(s, d, 168, x); x += 168 + XG; } }
    if (!bulk) relaxRow(items, d);
  }
}
function sceneLines(items) {
  if (dirUp() && !items.__raw) { const m = new Map(); for (const [k, i] of items) m.set(k, { ...i, y: -i.y - i.h }); m.__raw = 1; return sceneLines(m).map(l => ({ ...l, d: flipD(l.d) })); }
  const rk = i => `${i.d}:${i.ln || 0}:${i.lane || 0}`;   /* each wrapped line of a row counts as its own line */
  const rows = new Map(); for (const i of items.values()) { if (!rows.has(rk(i))) rows.set(rk(i), []); rows.get(rk(i)).push(i); }
  for (const r of rows.values()) r.sort((a, b) => a.x - b.x);
  const adjacent = (a, b) => { if (rk(a) !== rk(b)) return false; const r = rows.get(rk(a)), ia = r.indexOf(a), ib = r.indexOf(b); return Math.abs(ia - ib) === 1; };
  const out = [];
  for (const r of rows.values()) for (let i = 0; i + 1 < r.length; i++) {
    const a = r[i], b = r[i + 1];
    if (a.id && b.id && !a.sb && !b.sb && isPartner(a.id, b.id)) { out.push({ d: `M${a.x + a.w} ${a.y + a.h / 2}H${b.x}`, cls: stCls(stOf(a.id, b.id)) }); }
  }
  const fam = new Map();
  for (const c of items.values()) {
    if (!c.id || c.sbd) continue; const p = P.get(c.id);
    const fb = (p.f && items.get(p.f)) || items.get(`+f:${c.id}`), mb = (p.m && items.get(p.m)) || items.get(`+m:${c.id}`);
    const pb = [fb, mb].filter(b => b && b.d === c.d - 1); if (!pb.length) continue;
    const k = pb.map(b => b.key).join('|'); if (!fam.has(k)) fam.set(k, { pb, kids: [] }); fam.get(k).kids.push(c);
  }
  /* siblings whose parents are out of view still get a bar joining them, so no relation is left without a line */
  const linked = new Set([...fam.values()].flatMap(f => f.kids)), sg = new Map();
  for (const c of items.values()) { if (!c.id || c.sbd || linked.has(c)) continue; const k = sibKey(c); if (k === c.key) continue; const kk = 's' + c.d + '#' + k; if (!sg.has(kk)) sg.set(kk, []); sg.get(kk).push(c); }
  for (const [kk, ks] of sg) if (ks.length > 1) fam.set(kk, { pb: [], kids: ks });
  const bars = [];
  /* a box on a wrapped line of its own family; a husband or wife standing in their partner's zig-zag is on that family's upper level, so their line drops straight in (no detour past the box and back) */
  const wl = k => k.ln && !k.sb;
  for (const { pb, kids } of fam.values()) {
    let ox, oy;
    if (!pb.length) { const mk = kids.filter(k => !wl(k)); ox = mk.reduce((s, k) => s + k.x + k.w / 2, 0) / Math.max(1, mk.length); oy = null; }
    else if (pb.length === 2 && adjacent(pb[0], pb[1])) { const l = pb[0].x < pb[1].x ? pb[0] : pb[1], r = l === pb[0] ? pb[1] : pb[0]; ox = (l.x + l.w + r.x) / 2; oy = Math.max(l.y + l.h / 2, r.y + r.h / 2); }
    else { const b = pb.find(q => q.id) || pb[0]; ox = b.x + b.w / 2; oy = b.y + b.h; }
    if (kids[0].sb && kids.every(k => k.sb === kids[0].sb && !(k.sb.sk && !k.sb.sk.has(k.key)))) {   /* a husband or wife standing in their partner's zig-zag gets their own family's ordinary line, straight down to them */
     const S = kids[0].sb, an = items.get(S.ak); if (an) { const ax = an.x - S.arx + S.ax; bars.push({ pb, ox, oy, kids, nest: S, ax, ay: an.y - S.ary + S.ay, top: an.y, lo: S.zz ? Math.min(ox, an.x - S.arx + S.b0) : Math.min(ox, ax), hi: S.zz ? Math.max(ox, an.x - S.arx + S.b1) : Math.max(ox, ax), cls: pb.some(b => b.add || (b.id && P.get(b.id)?.u)) ? 'dash ph' : pb.length ? 'kid' : 'sib' }); continue; } }
    const xs = kids.filter(k => !wl(k)).map(k => k.x + k.w / 2);   /* the main bar reaches only boxes on the main line; wrapped lines get their own short bar */
    const gk = kids.find(k => k.gw), gx = gk ? (gk.gw[0].x + gk.gw[0].w + gk.gw[1].x) / 2 : kids.some(wl) ? (kids.some(k => k.wr) ? Math.max(...kids.map(k => k.x + k.w)) + 10 : Math.min(...kids.map(k => k.x)) - 10) : null;
    bars.push({ pb, ox, oy, kids, gx, top: Math.min(...kids.map(k => k.y)), lo: Math.min(ox, ...xs, gx ?? Infinity), hi: Math.max(ox, ...xs, gx ?? -Infinity), cls: pb.some(b => b.add || (b.id && P.get(b.id)?.u)) ? 'dash ph' : pb.length ? 'kid' : 'sib' });
  }
  // families whose bars would overlap each get their own height, so no two families share a line
  const lanes = new Map();
  for (const b of bars.sort((a, c) => (a.hi - a.lo) - (c.hi - c.lo))) {   /* narrower families take the lower heights, so a wider family's line passes over them */
    const lk = b.kids[0].d + (b.kids[0].lane ? .5 : 0), ls = lanes.get(lk) || []; lanes.set(lk, ls);
    let lv = ls.findIndex(L => L.every(([l, h]) => h + 10 < b.lo || b.hi + 10 < l)); if (lv < 0) { lv = ls.length; ls.push([]); } ls[lv].push([b.lo, b.hi]);
    const by = b.top - 20 - lv * 10;
    if (b.nest && b.nest.zz) { const an = items.get(b.nest.ak), tx = an.x - b.nest.arx, y0 = an.y - 20; out.push({ d: (b.oy == null ? '' : `M${b.ox} ${b.oy}V${by}`) + `M${b.lo} ${by}H${b.hi}` + (by < y0 ? b.nest.L.filter(l => l[0] === 'v').map(l => `M${l[1] + tx} ${by}V${y0}`).join('') : ''), cls: b.cls }); continue; }   /* a zig-zag family's bar takes its own height like any other family's, and its lines carry on down to each card */
    if (b.nest) { out.push({ d: (b.oy == null ? '' : `M${b.ox} ${b.oy}V${by}`) + `M${b.lo} ${by}H${b.hi}M${b.ax} ${by}V${b.ay}`, cls: b.cls }); continue; }
    let path = (b.oy == null ? '' : `M${b.ox} ${b.oy}V${by}`) + `M${b.lo} ${by}H${b.hi}` + b.kids.filter(k => !wl(k) && !(b.pb.length && nbKid(k))).map(k => `M${k.x + k.w / 2} ${by}V${k.y}`).join('') + (b.pb.length ? twinJoin(b.kids.filter(k => !wl(k)), by) : '');
    const nbs = b.pb.length ? b.kids.filter(k => !wl(k) && nbKid(k)) : []; if (nbs.length) out.push({ d: nbs.map(k => `M${k.x + k.w / 2} ${by}V${k.y}`).join(''), cls: 'kid dash nb' });
    const kw = b.kids.filter(wl);
    if (kw.length) {   /* wrapped lines: drop down the gap beside the first box, then run along just above each wrapped line */
      path += `M${b.gx} ${by}V${Math.max(...kw.map(k => k.y)) - 8}`;
      for (const ln of new Set(kw.map(k => k.ln))) { const ks = kw.filter(k => k.ln === ln), sy = Math.min(...ks.map(k => k.y)) - 8; path += `M${Math.min(b.gx, ...ks.map(k => k.x + k.w / 2))} ${sy}H${Math.max(b.gx, ...ks.map(k => k.x + k.w / 2))}` + ks.map(k => `M${k.x + k.w / 2} ${sy}V${k.y}`).join(''); }
    }
    out.push({ d: path, cls: b.cls });
  }
  /* every nested stack's own lines: the family line down the left of each stack, the lines out to each family's children, and the lines between husbands and wives */
  const seen = new Set();
  for (const i of items.values()) {
    const S = i.sb; if (!S || seen.has(S.k)) continue; seen.add(S.k); const an = items.get(S.ak); if (!an) continue;
    const tx = an.x - S.arx, ty = an.y - S.ary; let d = '';
    for (const l of S.L) { if (l[0] === 'v') d += `M${l[1] + tx} ${l[2] + ty}V${l[3] + ty}`; else if (l[0] === 'h') d += `M${l[1] + tx} ${l[2] + ty}H${l[3] + tx}`; else out.push({ d: `M${l[1] + tx} ${l[2] + ty}H${l[3] + tx}`, cls: stCls(stOf(l[4], l[5])) }); }
    out.push({ d, cls: 'kid' });
  }
  return out.concat(friendLines(items));
}
function sceneHTML(sc) {
  setTimeout(hlBar, 0);
  return `<svg class="links" style="left:0;top:0" width="1" height="1" aria-hidden="true">${sc.lines.map(l => `<path class="${l.cls || ''}" d="${l.d}"/>`).join('')}</svg>` + hlSVG(sc)
    + homeHTML(sc.home)
    + [...sc.items.values()].map(i => hlBox(boxHTML(i), i)).join('');
}
/* keep the tree still and move the camera instead (person asked Dec 11): boxes already on screen keep their spots when someone is opened, closed or picked; only boxes that must make room move. Falls back to the packed layout, slid as one piece to line up with what was there, when holding still would cross lines, cover a box or spread the tree too wide */
const STEADY_PX = 60;
function steady(prev, sc) {
  try {
    if (!prev || !sc || prev === sc || !sc.items.size || !look) return sc;
    const its = [...sc.items.values()], surv = its.filter(i => prev.items.has(i.key));
    if (!surv.length) return sc;
    /* 1. one shift for the whole new layout: the one that leaves the most boxes exactly where they were */
    const vc = new Map(); let best = null;
    for (const i of surv) { const o = prev.items.get(i.key), k = Math.round(o.x - i.x) + ',' + Math.round(o.y - i.y), n = (vc.get(k) || 0) + 1; vc.set(k, n); if (!best || n > best[1]) best = [k, n]; }
    const [sx, sy] = best[0].split(',').map(Number);
    const rigid = () => { if (!sx && !sy) return sc; return steadyOut(sc, steadyCopy(sc.items, sx, sy), sx, sy); };
    if (NMG && NMG.go) { NMG.go = false; return rigid(); }   /* the Add menu asked for room: take the new layout as packed (shifted to keep most boxes still) instead of holding the old gaps */
    if (surv.every(i => { const o = prev.items.get(i.key); return Math.abs(o.x - i.x - sx) < .5 && Math.abs(o.y - i.y - sy) < .5; })) return rigid();
    const m0 = steadyCopy(sc.items, sx, sy);
    const A0 = [...m0.values()], old = i => prev.items.get(i.key);
    /* 2. rows (one per generation) slide up or down as wholes: each toward where its boxes were, never closer to the next row than the new layout needs */
    const ds = [...new Set(A0.map(i => i.d))], rowOf0 = new Map(ds.map(d => [d, A0.filter(i => i.d === d)]));
    const top = d => Math.min(...rowOf0.get(d).map(i => i.y));
    ds.sort((a, b) => top(a) - top(b));
    const rdy = ds.map(d => { const v = rowOf0.get(d).filter(old).map(i => old(i).y - i.y).sort((a, b) => a - b); return v.length ? { t: v[Math.floor(v.length / 2)], w: v.length } : null; });
    const fillT = arr => arr.map((r, n) => { if (r) return r; for (let k = 1; k < arr.length; k++) { const a = arr[n - k], b = arr[n + k]; if (a || b) return { t: (a || b).t, w: 1e-3 }; } return { t: 0, w: 1e-3 }; });
    const dy = pav(fillT(rdy));
    ds.forEach((d, n) => { for (const i of rowOf0.get(d)) i.y += dy[n]; });
    /* 3. along each row, every couple or family that moves together keeps the spacing it needs and sits as close as it can to where it was; newcomers come along with the relatives they hang from. First try keeping the order the boxes had on screen, then the new layout's order */
    const a0 = sceneStats(sc), fits = o => { const b = sceneStats(o); return b.over <= a0.over && b.thru <= a0.thru && b.cross <= a0.cross && b.W <= a0.W + STEADY_PX && b.gap <= a0.gap + STEADY_PX; };   /* holding still may never cost more than a sliver of room (person, Dec 12: no big gaps, even after clicks) */
    for (const byOld of [true, false]) {
      const m = steadyCopy(m0, 0, 0);
      const A = [...m.values()], par = new Map(A.map(i => [i, i])), find = i => { while (par.get(i) !== i) i = par.get(i); return i; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
      const bySb = new Map(); for (const i of A) { if (i.sb) { const s = bySb.get(i.sb); if (s) join(i, s); else bySb.set(i.sb, i); } }
      const rowOf = new Map(); for (const i of A) { if (!rowOf.has(i.d)) rowOf.set(i.d, []); rowOf.get(i.d).push(i); }
      for (const r of rowOf.values()) { r.sort((a, b) => a.x - b.x); for (let n = 0; n + 1 < r.length; n++) { const a = r[n], b = r[n + 1]; if (a.id && b.id && isPartner(a.id, b.id)) join(a, b); } }
      for (const i of A) if (i.ln || i.zzr || i.ra) { const s = A.find(q => q !== i && q.d === i.d && !q.ln && (q === i.ra || (q.sb && q.sb === i.sb))); if (s) join(i, s); }
      const U = new Map(); for (const i of A) { const r = find(i); if (!U.has(r)) U.set(r, { ms: [], d: i.d }); U.get(r).ms.push(i); }
      const units = [...U.values()]; for (const u of units) { u.lo = Math.min(...u.ms.map(i => i.x)); u.hi = Math.max(...u.ms.map(i => i.x + i.w)); const sv = u.ms.filter(old); if (sv.length) { u.t = sv.reduce((s, i) => s + old(i).x - i.x, 0) / sv.length; u.w = sv.length; } }
      const uOf = new Map(); for (const u of units) for (const i of u.ms) uOf.set(i.id || i.key, u);
      const nb = u => { const out = new Set(); for (const i of u.ms) if (i.id && P.has(i.id)) for (const q of [...parents(i.id), ...children(i.id), ...partners(i.id).map(([x]) => x), ...siblings(i.id)]) { const v = uOf.get(q); if (v && v !== u) out.add(v); } for (const i of u.ms) if (i.add) { const v = uOf.get(i.add); if (v && v !== u) out.add(v); } return out; };
      let fr = units.filter(u => u.t != null);
      while (fr.length) { const nx = new Map(); for (const u of fr) for (const v of nb(u)) if (v.t == null) { const a = nx.get(v) || []; a.push(u.t); nx.set(v, a); } for (const [v, a] of nx) { v.t = a.reduce((s, x) => s + x, 0) / a.length; v.w = .5; } fr = [...nx.keys()]; }
      for (const u of units) if (u.t == null) { u.t = 0; u.w = .5; }
      const byD = new Map(); for (const u of units) { if (!byD.has(u.d)) byD.set(u.d, []); byD.get(u.d).push(u); }
      for (const row of byD.values()) {
        row.sort((a, b) => a.lo - b.lo); row.forEach((u, n) => { u.nr = n; });
        row.sort(byOld ? (a, b) => (a.lo + a.t) - (b.lo + b.t) || a.lo - b.lo : (a, b) => a.lo - b.lo);
        /* the space each pair of neighbours needs: what the new layout gives them, or less if they stood closer before */
        const gap = row.map((u, n) => { if (!n) return 0; const p = row[n - 1], g = u.nr === p.nr + 1 ? u.lo - p.hi : Math.max(ECHO ? XG : 18, 18); const a = p.ms.filter(old), b = u.ms.filter(old); if (!a.length || !b.length) return g; const og = Math.min(...b.map(i => old(i).x)) - Math.max(...a.map(i => old(i).x + i.w)); return og > 0 ? Math.min(g, Math.max(og, ECHO ? XG : 14)) : g; });
        let cum = 0; const off = row.map((u, n) => { if (n) cum += row[n - 1].hi - row[n - 1].lo + gap[n]; return cum; });
        const z = pav(row.map((u, n) => ({ t: u.lo + u.t - off[n], w: u.w })));
        row.forEach((u, n) => { const dx = z[n] + off[n] - u.lo; for (const i of u.ms) i.x += dx; });
      }
      const out = steadyTight(steadyOut(sc, m, sx, sy, ds, dy));
      if (fits(out)) return out;
    }
    return rigid();
  } catch (e) { console.warn('steady', e); return sc; }
}
/* holding boxes still must never leave a hole no rule needs (person, Dec 12): close every such gap, moving the side away from the selected person, and keep that only when no line ends up crossing a box or another line more than before */
function steadyTight(o) {
  const c = o.items.get(ui.sel) || o.items.get(ui.root), sv = new Map([...o.items.values()].map(i => [i, i.x])), cx0 = c ? c.x : 0, xg = XG; XG = ECHO ? EG : 14;
  let moved; try { moved = squeeze(o.items, c); } finally { XG = xg; }
  if (!moved) return o;
  if (c) { const dx = cx0 - c.x; for (const i of o.items.values()) i.x += dx; }
  const t = steadyOut(o, o.items, 0, 0), a = sceneStats(o), b = sceneStats(t);
  if (b.over > a.over || b.thru > a.thru || b.cross > a.cross) { for (const [i, x] of sv) i.x = x; return o; }
  return t;
}
/* copies of the boxes, moved by dx, dy, with links between boxes pointing at the copies */
function steadyCopy(items, dx, dy) {
  const m = new Map(); for (const [k, i] of items) m.set(k, { ...i, x: i.x + dx, y: i.y + dy });
  const re = q => (q && q.key && m.get(q.key)) || q;
  for (const i of m.values()) { if (i.gw) i.gw = i.gw.map(re); if (i.ra) i.ra = re(i.ra); }
  return m;
}
/* weighted pool-adjacent-violators: values that never go down from one to the next, each as close as it can be to its target */
function pav(xs) {
  const st = [];
  for (const { t, w } of xs) { st.push({ v: t, w, n: 1 }); while (st.length > 1 && st[st.length - 2].v > st[st.length - 1].v) { const b = st.pop(), a = st.pop(), W = a.w + b.w; st.push({ v: (a.v * a.w + b.v * b.w) / W, w: W, n: a.n + b.n }); } }
  const out = []; for (const s of st) for (let k = 0; k < s.n; k++) out.push(s.v); return out;
}
function steadyOut(sc, m, sx, sy, ds, dy) {
  const xg = XG; XG = ECHO ? EG : 14; let lines; try { lines = sceneLines(m); } finally { XG = xg; }
  const h = sc.home ? { ...sc.home, item: m.get(sc.home.item.key) || sc.home.item } : sc.home;
  const rdy = d => { if (!ds) return 0; const n = ds.indexOf(d); return n < 0 ? 0 : dy[n]; };
  return { ...sc, items: m, lines, home: h, labels: (sc.labels || []).map(l => ({ ...l, x: l.x + sx, y: l.y + sy + rdy(l.d) })) };
}
// cards snap to their new spots (nothing glides); only newly opened cards and lines fade in
function drawGrow(prev, sc) {
  sc = steady(prev, sc);
  const world = $('world'); const oldPaths = new Set(prev.lines.map(l => l.d));
  world.innerHTML = sceneHTML(sc); SC = sc;
  if (RM() || LIVEADJ) return;
  world.querySelectorAll('.box').forEach(el => { if (!prev.items.has(el.dataset.k)) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out', fill: 'backwards' }); });
  const svg = world.querySelector('svg.links');
  if (svg) svg.querySelectorAll('path').forEach(p => { if (!oldPaths.has(p.getAttribute('d'))) p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out', fill: 'backwards' }); });
}
// steps between two people through parent, child and spouse links (a sibling is 2, a cousin 4)
function hops(a, b, max = 4) {
  if (a === b) return 0;
  let fr = [a]; const seen = new Set([a]);
  for (let d = 1; d <= max; d++) {
    const nx = [];
    for (const x of fr) { const p = P.get(x); for (const y of [p.f, p.m, ...children(x), ...partners(x).map(([q]) => q)]) { if (!y || seen.has(y)) continue; if (y === b) return d; seen.add(y); nx.push(y); } }
    fr = nx;
  }
  return Infinity;
}
function growNear(id) {
  const near = kinFilter([id, ...partners(id).map(([q]) => q)].filter(x => P.has(x)));
  const src = expandAll(baseItems(), expanded), keepE = new Set(expanded.filter(e => near(e))), need = [id, ...keepE];
  while (need.length) { const s = src.get(need.pop()); if (s && !keepE.has(s)) { keepE.add(s); need.push(s); } }
  return expanded.filter(e => keepE.has(e) && e !== id);
}
/* work out, ahead of time, the layout a plain click on this card will need (kept in SCACHE); nothing on screen changes */
function prefetchClick(id) {
  if (!SC || ui.page !== 'tree' || !P.has(id) || id === ui.sel || openDownNow || openUpNow || everyOn || NMG || !SC.items.has(id) || !sceneKey()) return;
  const e0 = expanded, s0 = ui.sel, l0 = lastL;
  try { ui.sel = id; expanded = growNear(id); expanded.push(id); computeScene(); } catch (x) { /* a failed guess costs nothing */ } finally { expanded = e0; ui.sel = s0; lastL = l0; }
}
const whenIdle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 600 }) : setTimeout(f, 30));
let pfBox = null, pfT = 0;
document.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
  const b = e.target.closest && e.target.closest('.box[data-id]'); if (b === pfBox) return;
  clearTimeout(pfT); pfBox = b; if (!b) return;
  pfT = setTimeout(() => whenIdle(() => { if (pfBox === b && b.isConnected) prefetchClick(b.dataset.id); }), 100);
});
/* phones have no hover: after a tap, get ready for the two cards nearest the middle that still have closed relatives */
let pfPhone = 0;
function prefetchPhone() {
  clearTimeout(pfPhone); if (matchMedia('(hover:hover)').matches) return;
  pfPhone = setTimeout(() => whenIdle(() => {
    if (!SC || ui.page !== 'tree') return;
    const s = $('stage'); if (!s) return; const cx = (aimX(s) - cam.x) / cam.z, cy = (aimY(s) - cam.y) / cam.z;
    const hid = id => [...parents(id), ...children(id), ...siblings(id), ...partners(id).map(([q]) => q)].some(r => P.has(r) && !SC.items.has(r));
    const list = [...SC.items.values()].filter(i => i.id && i.id !== ui.sel && hid(i.id)).sort((a, b) => Math.hypot(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy) - Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy)).slice(0, 2);
    let n = 0; const next = () => { const i = list[n++]; if (i) { prefetchClick(i.id); whenIdle(next); } }; next();
  }), 700);
}
function growAround(id, keepAll) {
  if (!SC) return;
  const prev = SC, before = expanded.join(',');
  if (keepAll) { /* Shift+click: nothing already open folds away */
    const ids = new Set([...(heldIds() || []), ...prev.items.keys()]);
    expanded = expanded.filter(e => e !== id); held = { arr: expanded, ids };
  } else { // close branches opened for people more than 2 steps away, but keep any that brought the clicked person (or a kept branch) onto the tree
    expanded = growNear(id);
  }
  expanded.push(id);
  if (openDownNow) { /* every descendant, and their husbands and wives, opens and is held like a Shift+click */
    const seen = new Set([id]), q = [id], held2 = held && held.arr === expanded ? held.ids : (held = { arr: expanded, ids: new Set(prev.items.keys()) }).ids;
    held2.add(id);
    while (q.length) { const x = q.shift(); for (const c of children(x)) if (P.has(c) && !seen.has(c)) { seen.add(c); q.push(c); } }
    for (const x of seen) { held2.add(x); if (!expanded.includes(x)) expanded.push(x); for (const [pq] of partners(x)) if (P.has(pq)) held2.add(pq); }
  }
  if (openUpNow) { /* every ancestor, and their husbands and wives, opens and is held like a Shift+click */
    const seen = new Set([id]), q = [id], held2 = held && held.arr === expanded ? held.ids : (held = { arr: expanded, ids: new Set(prev.items.keys()) }).ids;
    held2.add(id);
    while (q.length) { const x = q.shift(); for (const c of parents(x)) if (P.has(c) && !seen.has(c)) { seen.add(c); q.push(c); } }
    for (const x of seen) { held2.add(x); if (!expanded.includes(x)) expanded.push(x); for (const [pq] of partners(x)) if (P.has(pq)) held2.add(pq); }
  }
  const sc = computeScene();
  const same = sc.items.size === prev.items.size && [...sc.items.values()].every(i => { const o = prev.items.get(i.key); return o && Math.abs(o.x - i.x) < .5 && Math.abs(o.y - i.y) < .5; });
  if (same) { SC = sc; return; }
  drawGrow(prev, sc);
}

function panToNode(key, id) {
  const s = $('stage'); if (!s || !lastL) return;
  const n = SC && ((key && SC.items.get(key)) || SC.items.get(id)); if (!n) return;
  cam.x = aimX(s) - (n.x + n.w / 2) * cam.z;
  cam.y = aimY(s) - (n.y + n.h / 2) * cam.z;
  applyCam(true);
}
/* clicking the selected name again folds away the relatives that click opened */
let lastPick = { id: null, t: 0 };
function foldAround(id) {
  if (!SC) return;
  const rest = expanded.filter(e => e !== id), test = baseItems(); expandAll(test, rest);
  if (!test.has(id)) return;
  const HI = heldIds(); if (HI) { /* boxes this person's click brought in stop being held */ const src = expandAll(baseItems(), expanded), gone = new Set([id]); for (let go = true; go;) { go = false; for (const [k, s] of src) if (gone.has(s) && !gone.has(k)) { gone.add(k); go = true; } } gone.delete(id); for (const k of gone) if (!test.has(k)) HI.delete(k); held.arr = rest; }
  const prev = SC; expanded = rest; drawGrow(prev, computeScene());
}
/* Shift+click on a card must not start a text selection */
document.addEventListener('mousedown', e => { if (e.shiftKey && e.target.closest && e.target.closest('.box[data-id]')) e.preventDefault(); });
function select(id, move, key, tap) {
  if (isPh(id)) { hideQA(); showPane(); openDrawer(id, 'edit'); return; }
  /* on the fan chart, picking someone (search, relatives, timeline...) puts them in the middle of the fan instead of leaving for the tree */
  if (ui.page === 'fan' && P.has(id)) { ui.sel = id; fanGo(id, true); if (dview || wide()) { showPane(); openDrawer(id); } return; }
  const again = ui.sel === id && lastPick.id === id && Date.now() - lastPick.t > 550; lastPick = { id, t: Date.now() };
  /* phones: tapping a name on the tree only selects it; tapping the selected name again slides the details up */
  const shut = !wide() && tap && !$('drawer').classList.contains('open'), reveal = shut && ui.sel === id;
  NMG = null; afterPick(id); nmHide();
  ui.sel = id;
  document.querySelectorAll('.box[data-id],tr[data-id]').forEach(e => e.classList.toggle('on', e.dataset.id === id));
  if (!shut || reveal) openDrawer(id, 'view', undefined, true);
  if (move && ui.page === 'tree') {
    if (SC && SC.items.has(id)) { if (reveal) panToNode(id, id); else if (again && !shiftPick && expanded.includes(id)) foldAround(id); else growAround(id, shiftPick); panToNode(id, id); }   // already on the tree: just glide the view to it
    else focusOn(id, null);                                                 // not drawn yet (search, details links): build its branch
    if (tap && !shut) nmShow(id);
    prefetchPhone();
  }
}
document.addEventListener('submit', e => {
  const f = e.target.closest('form.ed'); if (!f || f.id === 'newF' || f.dataset.own) return; e.preventDefault();
  const v = Object.fromEntries(new FormData(f)); const name = (v.n || '').trim();
  if (!name) { $('ferr').textContent = 'Add a name so the family can recognise this person.'; const ni = f.querySelector('[name=n]'); if (ni.type === 'hidden') { const h = headName(); if (h) focusEnd(h); } else ni.focus(); return; }
  const before = snapshot();
  if (f.dataset.form === 'edit') {
    const p = P.get(f.dataset.id);
    p.n = name; delete p.u; delete p.c;
    if ('s' in v) p.s = v.s;
    for (const k of ['k', 'ns', 'b', 'pl', 'nt', 'dd', 'dp', ...xKeys()]) { if (!(k in v) && xKeys().includes(k)) continue; const x = (v[k] || '').trim(); if (x) p[k] = x; else delete p[k]; }
    if (v.d || p.dd) p.d = 1; else delete p.d;
    for (const r of ['ft', 'mt']) if (r in v) { if (v[r]) p[r] = v[r]; else delete p[r]; }
    saveMore(p, v, f);
    if (f.dataset.auto) { if (snapshot() === before) return; commit(`Saved ${name}`, before, true); quietUndo(`Saved ${name}`); const h = $('dhd'), c = $('dcalc'); if (h) headRefresh(h, p.id); if (c) c.innerHTML = calcFacts(p.id); $('ferr').textContent = ''; return; }
    commit(`Saved ${name}`, before); openDrawer(p.id);
  } else {
    const c = P.get(f.dataset.child); let role = f.dataset.role; if (role === 'parent') role = v.role || 'f';
    const nid = () => 'N' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    /* linking someone already in the tree uses that person instead of making a copy */
    const ex = v.link && v.link !== c.id && P.get(v.link), linked = !!ex, put = p => { if (!linked) { const sd = window.__frPrefs && window.__frPrefs.side ? window.__frPrefs.side() : ''; if (sd) p.sd = sd; state.people.push(p); } };
    const id = linked ? ex.id : nid();
    const np = linked ? ex : { id, n: name, sd: c.sd };
    if (!linked) { for (const k of ['b', 'pl']) { const x = (v[k] || '').trim(); if (x) np[k] = x; } if (v.d) np.d = 1; }
    const famWith = (a, b) => state.fams.find(x => x.p.includes(a) && (b ? x.p.includes(b) : x.p.length === 1));
    const addKid = (a, b, kid) => { let fam = a && b ? famWith(a, b) : famWith(a || b); if (!fam) { fam = { p: [a, b].filter(Boolean), k: [] }; state.fams.push(fam); } if (!fam.k.includes(kid)) fam.k.push(kid); };
    if (role === 'f' || role === 'm') {
      if (!linked) { np.s = role === 'm' ? 'F' : 'M'; np.sd = c.sd === 'b' ? (role === 'f' ? 's' : 'z') : c.sd; }
      put(np); c[role] = id; if (v.lt) c[role + 't'] = v.lt; else if (v.role || role) delete c[role + 't'];
      const other = role === 'm' ? c.f : c.m;
      if (other) { const fam = state.fams.find(x => x.p.includes(other) && x.p.includes(id)) || state.fams.find(x => x.p.includes(other) && x.p.length === 1); if (fam) { if (!fam.p.includes(id)) fam.p.push(id); if (!fam.k.includes(c.id)) fam.k.push(c.id); } else state.fams.push({ p: [other, id], k: [c.id] }); }
      else addKid(id, null, c.id);
    } else if (role === 'sibling') {
      if (!linked) np.s = v.s || '';
      let fa = c.f && P.has(c.f) ? c.f : null; const mo = c.m && P.has(c.m) ? c.m : null;
      if (!fa && !mo) { const ph = { id: nid() + 'P', n: '', s: 'M', u: 1, sd: c.sd === 'b' ? 's' : c.sd }; state.people.push(ph); c.f = ph.id; fa = ph.id; addKid(fa, null, c.id); }
      if (fa && !np.f) np.f = fa; if (mo && !np.m) np.m = mo;
      put(np); addKid(fa, mo, id);
    } else if (role === 'spouse') {
      if (!linked) np.s = v.s || ''; put(np);
      let fam = linked && state.fams.find(x => x.p.includes(c.id) && x.p.includes(id)); if (!fam) { fam = { p: [c.id, id], k: [] }; state.fams.push(fam); } if (v.x) fam.x = 1; if (v.st) setSt(fam, v.st);
      for (const k of new FormData(f).getAll('kid')) { const kp = P.get(k); if (!kp) continue; const r = kp.f === c.id ? 'm' : 'f'; if (kp[r]) continue; kp[r] = id; for (const x of state.fams) if (x !== fam && x.p.length === 1 && x.p[0] === c.id) x.k = x.k.filter(z => z !== k); if (!fam.k.includes(k)) fam.k.push(k); }
      state.fams = state.fams.filter(x => x.p.length > 1 || x.k.length);
    } else if (role === 'child') {
      if (!linked) { np.s = v.s || ''; if (c.id === state.start || c.id === state.wife) np.sd = 'b'; }
      const o = v.o && P.has(v.o) ? v.o : null, oP = o && P.get(o);
      const cIsMom = c.s === 'F' || (c.s !== 'M' && oP && oP.s === 'M');
      if (cIsMom) { np.m = c.id; if (o) np.f = o; } else { np.f = c.id; if (o) np.m = o; }
      if (v.lt) np[cIsMom ? 'mt' : 'ft'] = v.lt;
      put(np); addKid(c.id, o, id);
    }
    const typing = f.dataset.autoadd && document.activeElement && document.activeElement.name === 'n' && f.contains(document.activeElement);
    commit(`Added ${name}`, before); ui.sel = id;
    if (f.dataset.autoadd) showNow(id, typing); else openDrawer(id);
  }
});
/* the search box: results are drawn 80 ms after the last key on big trees, and Enter draws them first */
let qTimer = 0;
const hitWhyHTML = w => w ? `<small style="display:block;font-family:Inter,sans-serif;font-size:11.5px;color:var(--mute)">${w.split(' · ').map(x => `<span>${esc(x)}</span>`).join(' · ')}</small>` : '';
function drawHits() {
  qTimer = 0; const t = $('q').value.trim(), h = $('hits');
  const r = t ? findPeople(t).slice(0, 8) : [];
  h.innerHTML = r.length ? r.map((p, i) => `<button type="button" data-go="${p.id}" class="${i ? '' : 'on'}"><span class="serif">${esc(p.n)}${hitWhyHTML(hitWhy.get(p.id))}</span><small>${yearOf(p) || (p.sd === 's' ? NM.a : p.sd === 'z' ? NM.b : '')}</small></button>`).join('') : (t ? `<p style="margin:0;padding:10px;color:var(--mute)">No one by that name yet.</p>` : '');
  h.classList.toggle('open', !!t);
}
$('q').addEventListener('input', () => { clearTimeout(qTimer); if (state.people.length < 300) drawHits(); else qTimer = setTimeout(drawHits, 80); });
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { if (qTimer) { clearTimeout(qTimer); drawHits(); } const b = $('hits').querySelector('button'); if (b) b.click(); } });
$('hits').addEventListener('click', () => { $('hits').classList.remove('open'); $('q').value = ''; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('hits').classList.remove('open'); if ($('gmodal').classList.contains('open')) return; if ($('modal').classList.contains('open')) closeSettings(); else closeDrawer(); } });
/* Esc with nothing else open (no card selected, no dialog, menu or typing) opens Settings; while Settings is open the handler above closes it */
let escBusy = false;
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  const shown = x => { const c = getComputedStyle(x); return c.display !== 'none' && c.visibility !== 'hidden' && c.opacity !== '0' && x.getAttribute('aria-hidden') !== 'true' && x.getClientRects().length > 0; };
  const dlg = !!document.querySelector('.modal.open,.scrim.open,#hits.open') || [...document.querySelectorAll('[role="dialog"]:not(.tourc),#ctx,#nmenu,.kp-box,dialog[open]')].some(shown);
  escBusy = !!(typing || dlg || ui.sel || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey);
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !escBusy && !e.defaultPrevented) { e.preventDefault(); openSettings(); } });

/* ===== added features: menu, quick add, trail, relationships, keys, history, tour, phone, mini-map, fit, gliding lines, life dates, this month, stories, duplicates, statistics, fan chart, change log ===== */
function yr(s) { return (String(s || '').match(/\d{4}/) || [])[0] || ''; }
function ageTxt(p) {
  const B = dParts(p.b); if (!B) return '';
  let E; if (p.dd) { E = dParts(p.dd); if (!E) return ''; } else if (p.d) return ''; else { const n = new Date(); E = { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; }
  let a = E.y - B.y;
  /* only count this year once the birthday has actually come */
  if (B.m != null && E.m != null && (E.m < B.m || (E.m === B.m && B.d && E.d && E.d < B.d))) a--;
  return a >= 0 && a < 130 ? (p.dd ? `${a} years` : `${a}`) : '';
}
/* dates: one tidy style ("4 May 2022", "May 2022" or "2022"), whatever way they are typed */
function dParts(s) {
  const Q = dQual(s); if (!Q.q) return dParts1(s);
  if (Q.q === 'dec') return { y: Math.round((Q.y0 + Q.y1) / 2), m: null, d: 0, q: 'dec' };
  const D = dParts1(Q.a); if (!D) return null; D.q = Q.q;
  if (Q.q === 'bet') { const E = dParts1(Q.b); if (E && E.y > D.y) return { y: Math.round((D.y + E.y) / 2), m: null, d: 0, q: 'bet' }; }
  return D;
}
function dParts1(s) {
  const t = String(s || ''), y = +yr(t); if (!y) return null;
  const m = t.match(/(?:^|\s)(\d{1,2})?\s*([A-Za-z]{3,})\s+\d{4}/); if (!m) return { y, m: null, d: 0 };
  const mi = MNAMES.findIndex(x => x.toLowerCase().startsWith(m[2].toLowerCase().slice(0, 3)));
  return mi < 0 ? { y, m: null, d: 0 } : { y, m: mi, d: m[1] ? +m[1] : 0 };
}
/* approximate dates: "About 1920", "Before 1900", "After 4 May 1950", "Between 1910 and 1920", "Spring 1950", "1950s", "Early 1950s".
   They are kept as that text, so yr() still finds the year for sorting; dQual() splits them up again for ages, checks and GEDCOM. */
function dPlain(v) { return /^(?:(?:\d{1,2} )?(?:January|February|March|April|May|June|July|August|September|October|November|December) )?\d{4}$/.test(v); }
function normDate(s) {
  const t = String(s || '').trim().replace(/\s+/g, ' '); if (!t) return '';
  const one = normDate1(t); if (dPlain(one)) return one;
  const n = x => { const v = normDate1(String(x || '').trim().replace(/^(of|in) /i, '')); return dPlain(v) ? v : ''; };
  const cap = w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  let m, a, b;
  if ((m = t.match(/^(.+?) ?\?$/)) && (a = n(m[1]))) return 'About ' + a;
  if ((m = t.match(/^(?:c\.?|ca\.?|circa|about|abt\.?|around|approx\.?|approximately|roughly|est\.?|estimated|cal\.?|~) ?(.+)$/i)) && (a = n(m[1]))) return 'About ' + a;
  if ((m = t.match(/^(?:before|bef\.?|pre-?|earlier than|<) ?(.+)$/i)) && (a = n(m[1]))) return 'Before ' + a;
  if ((m = t.match(/^(?:after|aft\.?|post-?|later than|>) ?(.+)$/i)) && (a = n(m[1]))) return 'After ' + a;
  if ((m = t.match(/^(?:between|bet\.?|btw\.?|from)? ?(.+?) ?(?: and | to | until |&|–|—|-) ?(.+)$/i)) && (a = n(m[1])) && (b = n(m[2])) && +yr(a) <= +yr(b)) { if (a === b) return a;
    const sea = { 'March,May,0': 'Spring', 'June,August,0': 'Summer', 'September,November,0': 'Autumn', 'December,February,1': 'Winter' }[a.split(' ')[0] + ',' + b.split(' ')[0] + ',' + (+yr(b) - +yr(a))];
    if (sea && /^[A-Z][a-z]+ \d{4}$/.test(a) && /^[A-Z][a-z]+ \d{4}$/.test(b)) return sea + ' ' + yr(a);
    if (/^\d{3}0$/.test(a) && b === String(+a + 9)) return a + 's';
    return 'Between ' + a + ' and ' + b; }
  if ((m = t.match(/^(?:early |late |mid-? )?(spring|summer|autumn|fall|winter),? (?:of )?(\d{4})$/i))) return cap(m[1]) + ' ' + m[2];
  if ((m = t.match(/^(?:the )?(?:(early|mid|late)-? ?(?:in )?(?:the )?)?(\d{3}0) ?'?s$/i))) return (m[1] ? cap(m[1]) + ' ' : '') + m[2] + 's';
  return one;
}
function dQual(s) {
  const t = String(s || '').trim(); let m;
  if ((m = t.match(/^Between (.+) and (.+)$/i))) return { q: 'bet', a: m[1], b: m[2] };
  if ((m = t.match(/^(About|Before|After) (.+)$/i))) return { q: { about: 'abt', before: 'bef', after: 'aft' }[m[1].toLowerCase()], a: m[2] };
  if ((m = t.match(/^(Spring|Summer|Autumn|Fall|Winter) (\d{4})$/i))) return { q: 'sea', a: m[2], s: m[1].toLowerCase() };
  if ((m = t.match(/^(?:(Early|Mid|Late) )?(\d{3}0)s$/i))) { const e = (m[1] || '').toLowerCase(), y = +m[2]; return { q: 'dec', a: m[2], e, y0: y + (e === 'mid' ? 4 : e === 'late' ? 7 : 0), y1: y + (e === 'early' ? 3 : e === 'mid' ? 6 : 9) }; }
  return { q: '', a: t };
}
function normDate1(s) {
  const t = String(s || '').trim().replace(/\s+/g, ' '); if (!t) return '';
  const mon = w => { const x = w.toLowerCase().replace(/\.$/, ''); return x.length >= 3 ? MNAMES.findIndex(n => n.toLowerCase().startsWith(x)) : -1; };
  const yy = y => y.length === 2 ? (+y <= new Date().getFullYear() % 100 ? 2000 + +y : 1900 + +y) : +y;
  const days = (m, y) => new Date(y, m + 1, 0).getDate();
  const out = (d, m, y) => { if (y < 1 || y > 2100) return t; if (m == null) return String(y); if (d && (d < 1 || d > days(m, y))) return t; return (d ? d + ' ' : '') + MNAMES[m] + ' ' + y; };
  let m;
  if ((m = t.match(/^(\d{4})[-\/.](\d{1,2})(?:[-\/.](\d{1,2}))?$/))) { const mo = +m[2] - 1; return mo >= 0 && mo < 12 ? out(m[3] ? +m[3] : 0, mo, +m[1]) : t; }
  if ((m = t.match(/^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{4}|\d{2})$/))) { let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; return mo >= 1 && mo <= 12 ? out(d, mo - 1, yy(m[3])) : t; }
  if ((m = t.match(/^(\d{1,2})[-\/.](\d{4})$/))) { const mo = +m[1] - 1; return mo >= 0 && mo < 12 ? out(0, mo, +m[2]) : t; }
  const w = t.replace(/,/g, ' ').replace(/(\d+)(st|nd|rd|th)\b/gi, '$1').replace(/\b(of|the)\b/gi, ' ').replace(/[-\/]/g, ' ').replace(/\s+/g, ' ').trim();
  if ((m = w.match(/^(\d{1,2}) ([A-Za-z]+\.?) (\d{4}|\d{2})$/)) && mon(m[2]) >= 0) return out(+m[1], mon(m[2]), yy(m[3]));
  if ((m = w.match(/^([A-Za-z]+\.?) (\d{1,2}) (\d{4}|\d{2})$/)) && mon(m[1]) >= 0) return out(+m[2], mon(m[1]), yy(m[3]));
  if ((m = w.match(/^([A-Za-z]+\.?) (\d{4})$/)) && mon(m[1]) >= 0) return out(0, mon(m[1]), +m[2]);
  if ((m = w.match(/^(\d{4}) ([A-Za-z]+\.?)(?: (\d{1,2}))?$/)) && mon(m[2]) >= 0) return out(m[3] ? +m[3] : 0, mon(m[2]), +m[1]);
  if (/^\d{4}$/.test(w)) return w;
  if ((m = w.match(/^(?:c\.?|ca\.?|circa|about|abt\.?|around|approx\.?|approximately) ?(\d{4})$/i))) return 'About ' + m[1];
  return t;
}
function isoOf(s) { const D = dParts(normDate(s)); return D && D.m != null && D.d ? `${String(D.y).padStart(4, '0')}-${String(D.m + 1).padStart(2, '0')}-${String(D.d).padStart(2, '0')}` : ''; }
/* what tree cards show: chosen in Settings > What cards show, saved on this device in family-archive-look (card) */
var CARDF = [['b', 'Date of birth', 1], ['a', 'Age', 1], ['dd', 'Date of death', 0], ['pl', 'Birth place', 0], ['dp', 'Death place', 0], ['k', 'Known as', 0], ['job', 'Job', 0], ['os', 'Name in original script', 0], ['cl', 'Clan or tribe', 0]];
/* what the tree shows for dates, names and living people: chosen in Settings, kept by public/site/prefs.js (window.__frPrefs) */
function dsp(s, p, w) { const X = window.__frPrefs; return X && X.date ? X.date(s, p, w) : s; }
function agHide(p) { const X = window.__frPrefs; return !!(X && X.hideAge && X.hideAge(p)); }
function cardName(p) { const X = window.__frPrefs, l = label(p); return X && X.cardName ? X.cardName(p, l) : l; }
function cardOn(k) { const c = look().card || {}, f = CARDF.find(x => x[0] === k); return k in c ? !!c[k] : !!(f && f[2]); }
function cardLines(p, n) {
  const near = n.sib || Math.abs(n.d) <= 1, pb = dsp(p.b, p, 'b'), pdd = dsp(p.dd, p, 'dd'), B = cardOn('b') && pb, D = cardOn('dd') && pdd, a = cardOn('a') && !agHide(p) ? ageTxt(p) : '', yrs = a ? parseInt(a) : null, out = [];
  let t = '';
  if (B && D) t = `${esc(pb)} – ${esc(pdd)}${a ? ', ' + yrs + ' years' : ''}`;
  else if (B) t = p.dd || p.d ? `Born ${esc(pb)}${a ? ' · died aged ' + yrs : ''}` : a ? `${esc(pb)} · age ${yrs}` : `Born ${esc(pb)}`;
  else if (D) t = `Died ${esc(pdd)}${a ? ', aged ' + yrs : ''}`;
  else if (a) t = p.dd ? `Died aged ${yrs}` : `Age ${yrs}`;
  else if (cardOn('b') && near && !p.b) t = '<i>Birth date not added</i>';
  if (cardOn('os') && p.os) out.push(`<bdi dir="auto" lang="und-${scriptOf(p.os) || 'Zyyy'}" data-i18n-skip>${esc(p.os)}</bdi>`); /* original-script name first, so it shows in every layout */
  if (t) out.push(t);
  const more = [cardOn('cl') && p.cl ? `<span data-i18n-skip>${esc(p.cl)}</span>` : '', cardOn('k') && p.k ? `“${esc(p.k)}”` : '', cardOn('pl') && p.pl ? esc(p.pl) : '', cardOn('dp') && p.dp ? 'died in ' + esc(p.dp) : '', cardOn('job') && p.job ? esc(p.job) : ''].filter(Boolean);
  /* faith and heritage (Tools > Family customs); the compact chart has room for one detail line, so they join it there */
  const cu = window.__frCu ? window.__frCu.card(p).map(esc) : [];
  if (cu.length && ECHO && out.length) out[0] += ' · ' + cu.join(' · '); else more.push(...cu);
  if (more.length) out.push(more.join(' · '));
  return out;
}
function lifeLine(p) { const pb = dsp(p.b, p, 'b'), pdd = dsp(p.dd, p, 'dd'); if (p.dd) { const a = agHide(p) ? '' : ageTxt(p); return `${pb ? esc(pb) : '?'} – ${esc(pdd)}${a ? ', ' + a : ''}`; } return pb ? (!p.d && !agHide(p) && ageTxt(p) ? esc(pb) + ' · age ' + ageTxt(p) : 'Born ' + esc(pb)) : '<i>Birth date not added</i>'; }
function showPane() { peek = true; if (wide() && !kept && !autoHide) setKept(true); else syncDock(); }
function byYr(a, b) { return (+yr(P.get(a).b) || 9999) - (+yr(P.get(b).b) || 9999); }

/* generic dialog */
function openG(html, big) { $('gBody').innerHTML = html; $('gmodal').classList.toggle('wide', !!big); $('gmodal').classList.remove('xwide'); $('scrim').classList.add('open'); $('gmodal').classList.add('open'); $('gmodal').setAttribute('aria-hidden', 'false'); }
function closeG() { $('gmodal').classList.remove('open'); $('gmodal').setAttribute('aria-hidden', 'true'); if (!document.querySelector('.modal.open')) $('scrim').classList.remove('open'); document.querySelectorAll('#world .box.hl').forEach(b => b.classList.remove('hl')); }
$('scrim').addEventListener('click', closeG);

/* change log and undo history */
let undoMsgs = [], redoStack = [];
function logChange(m) { let by = ''; try { by = localStorage.getItem('family-archive-name') || ''; if (!by) { const c = document.cookie.match(/(?:^|;\s*)fr_name=([^;]*)/); if (c) by = decodeURIComponent(c[1]); } } catch (e) {} state.log = state.log || []; state.log.push({ t: new Date().toISOString(), m, by }); if (state.log.length > 500) state.log.splice(0, state.log.length - 500); }
function persist() { try { if (dirty) localStorage.setItem(LS, JSON.stringify({ base: baseHash, data: state, dirty })); else localStorage.removeItem(LS); } catch (e) {} }
function doUndo() { const b = undoStack.pop(); if (!b) return false; const m = (undoMsgs.pop() || {}).m || 'Change', log = state.log; redoStack.push({ s: snapshot(), m }); state = JSON.parse(b); if (log) { state.log = log; logChange(`Undid: ${m}`); } dirty = Math.max(0, dirty - 1); index(); persist(); return true; } // the change log only grows, so an undo shows up in it too
function refreshAfter(msg) { toast(msg, false); render(false); if (dview && P.has(dview.id)) openDrawer(dview.id); else closeDrawer(); }
function undoOnce() { if (doUndo()) refreshAfter('Change undone'); }
function redo() { const r = redoStack.pop(); if (!r) return; undoStack.push(snapshot()); undoMsgs.push({ m: r.m, t: Date.now() }); const log = state.log; state = JSON.parse(r.s); if (log) { state.log = log; logChange(`Redid: ${r.m}`); } dirty++; index(); persist(); refreshAfter('Change redone'); }
function undoTo(i) { let n = 0; while (undoStack.length > i && doUndo()) n++; if (n) refreshAfter(n > 1 ? `${n} changes undone` : 'Change undone'); }
function ago(t) { const s = Math.round((Date.now() - new Date(t).getTime()) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString(); }
function historyHTML() {
  const rows = undoMsgs.map((u, i) => ({ ...u, i })).reverse(), log = (state.log || []).slice(-80).reverse();
  const T = window.__fr.timeline;
  return `<h2>History</h2>${T ? '<div id="tlBox"></div><h3 class="gh">Steps on this visit</h3>' : ''}<p>Changes made on this visit. Going back keeps the later steps under Redo until you make a new change.</p>
  ${redoStack.length ? `<div class="acts"><button class="btn" type="button" data-redo="1">Redo: ${esc(redoStack[redoStack.length - 1].m)}</button></div>` : ''}
  ${rows.length ? `<div class="hlist">${rows.map(r => `<div class="hrow"><div><b>${esc(r.m)}</b><small>${ago(r.t)}</small></div><button class="btn" type="button" data-undoto="${r.i}">Go back to before this</button></div>`).join('')}</div>` : '<div class="empty-state">No changes yet on this visit.</div>'}
  ${srvOn() ? `<h3 class="gh">Earlier versions</h3><p style="font-size:12.5px">Every save is kept on the website (the newest 300). Going back to one is saved as a new change, so nothing is lost: you can undo it, or come back here and pick a newer version.</p><div id="srvV"><div class="empty-state">Loading earlier versions…</div></div>` : ''}
  ${T ? '' : oldLogHTML(log)}`;
}
function oldLogHTML(log) {
  return `${srvOn() ? '<details class="hlog"><summary class="gh">Change log</summary>' : '<h3 class="gh">Change log</h3>'}<p style="font-size:12.5px">Saved with the tree, so everyone sees it. Set your name in Settings so family know who made a change.</p>
  ${log.length ? `<div class="hlist">${log.map(l => `<div class="hrow"><div><b>${esc(l.m)}</b><small>${esc(l.by || 'Someone')} · ${ago(l.t)}</small></div></div>`).join('')}</div>` : '<div class="empty-state">Nothing in the log yet.</div>'}${srvOn() ? '</details>' : ''}`;
}
/* earlier versions kept by the website: list them on the History page and go back to any one */
let srvList = [];
function srvOn() { const S = window.__SITE; return !!(S && S.base && (S.mode === 'owner' || S.mode === 'edit')); }
function openHist() { openG(historyHTML(), true); loadSrv(); const T = window.__fr.timeline; if (T) T.mount(); }
async function loadSrv() {
  if (!srvOn()) return;
  let list = null; try { const r = await fetch(window.__SITE.base + '/api/versions', { credentials: 'same-origin' }); if (r.ok) list = (await r.json()).versions; } catch (e) {}
  const box = $('srvV'); if (!box) return;
  if (!list) { box.innerHTML = '<div class="empty-state">Earlier versions couldn\u2019t be loaded. Check your connection and open History again.</div>'; return; }
  // a run of saves with the same note by the same person (typing in one card) shows as one row: its newest save
  const rows = []; for (const v of list) { const last = rows[rows.length - 1]; if (last && last.note === v.note && last.by === v.by) last.n++; else rows.push({ ...v, n: 1 }); }
  srvList = rows;
  box.innerHTML = rows.length ? `<div class="hlist">${rows.map((r, i) => `<div class="hrow"><div><b>${esc(r.note || 'Saved')}</b><small>${esc(r.by || 'Someone')} · ${esc(when(r.t))}${r.n > 1 ? ` · ${r.n} saves` : ''}</small></div>${i === 0 ? '<span class="hnow">Now</span>' : `<button class="btn" type="button" data-srvask="${r.v}">Go back to this</button>`}</div>`).join('')}</div>` : '<div class="empty-state">No earlier versions yet.</div>';
}
function srvAsk(v) {
  const r = srvList.find(x => x.v === v); if (!r) return;
  openG(`<h2>Go back to this version?</h2><p>The tree goes back to how it was on ${esc(when(r.t))}, after \u201c${esc(r.note || 'Saved')}\u201d by ${esc(r.by || 'someone')}. Changes made since then come out of the tree.</p><p>Nothing is lost: going back is saved as a new change, so you can undo it straight away, or open History again and pick a newer version. Everyone with the tree open gets this version too.</p><div class="err" id="srvErr"></div><div class="acts"><button class="btn pri" type="button" data-srvgo="${r.v}">Go back</button><button class="btn" type="button" data-histlist="1">Cancel</button></div>`, true);
}
async function srvGo(v, btn) {
  const r = srvList.find(x => x.v === v); if (btn) btn.disabled = true;
  let d = null; try { const res = await fetch(window.__SITE.base + '/api/versions/' + v, { credentials: 'same-origin' }); if (res.ok) d = (await res.json()).data; } catch (e) {}
  if (!d || !Array.isArray(d.people) || !Array.isArray(d.fams)) { const e = $('srvErr'); if (e) e.textContent = 'That version couldn\u2019t be loaded. Try again.'; if (btn) btn.disabled = false; return; }
  const before = snapshot(), log = state.log, snaps = state.snaps;
  state = d; if (log) state.log = log; else delete state.log; if (snaps) state.snaps = snaps; else delete state.snaps; // the log and saved versions keep their newest entries
  index(); if (!P.has(ui.root)) ui.root = state.start; if (ui.sel && !P.has(ui.sel)) ui.sel = null; expanded = keepHeld(expanded.filter(x => P.has(x))); trail = trail.filter(x => P.has(x)); hlSet = null; hlPath = null;
  closeG(); if (dview && !P.has(dview.id)) closeDrawer(); else if (dview) openDrawer(dview.id);
  commit(r ? `Went back to the version from ${when(r.t)}${r.note ? ` (after \u201c${r.note.slice(0, 60)}\u201d)` : ''}` : 'Went back to an earlier version', before);
}

/* right-click menu */
/* floating Add… list beside a clicked name: Father / Mother / Sibling / Spouse fade in one after another, with no card behind them, in free background space (never over a card) */
let nmT = 0;
function nmHide(fast) { clearTimeout(nmT); const m = $('nmenu'); if (!m) return; if (fast) { m.remove(); return; } m.id = ''; m.classList.add('nmout'); setTimeout(() => m.remove(), 120); }
function nmShow(id) {
  nmHide(true); if (window.Capacitor) return; const p = P.get(id);   /* off on the Android app only; the Windows app and the website show it */ if (!p || p.c || isPh(id) || ui.page !== 'tree' || (typeof RO !== 'undefined' && RO)) return;
  const rows = [['f', 'Father', 'parent', !p.f], ['m', 'Mother', 'parent', !p.m], ['sibling', 'Sibling', 'sibling', true], ['spouse', 'Spouse', 'spouse', true], ['child', 'Child', 'child', true]].filter(r => r[3] && ownCtx(id, r[2]));
  if (!rows.length) return;
  nmT = setTimeout(() => {
    const it = SC && SC.items.get(id), w = $('world'); if (!it || !w || ui.sel !== id) return;
    const m = document.createElement('div'); m.id = 'nmenu'; m.className = 'nmenu'; m.setAttribute('role', 'menu');
    m.innerHTML = `<div class="nmh" style="--i:0">Add</div>` + rows.map((r, i) => `<button type="button" role="menuitem" data-nm="${r[0]}" style="--i:${i + 1}">${r[1]}</button>`).join('');
    m.style.visibility = 'hidden'; w.appendChild(m);
    const W = m.offsetWidth, H = m.offsetHeight, g = 14, segs = [];
    for (const l of SC.lines || []) String(l.d || '').replace(/([MHV])\s*([-\d.e]+)(?:\s+([-\d.e]+))?/g, (a, c, u, v) => { segs.push([c, +u, v == null ? null : +v]); return a; });
    const lines = []; { let x = 0, y = 0; for (const [c, a, b] of segs) { if (c === 'M') { x = a; y = b; } else if (c === 'H') { lines.push({ x: Math.min(x, a), y, w: Math.abs(a - x), h: 0 }); x = a; } else { lines.push({ x, y: Math.min(y, a), w: 0, h: Math.abs(a - y) }); y = a; } } }
    /* every card actually on screen (real, placeholder "Add…" boxes, hover previews), measured from the page so widened boxes count too, in the menu's own coordinates */
    m.style.left = '0px'; m.style.top = '0px'; const o = m.getBoundingClientRect(), z = o.width / (W || 1) || 1;
    const cards = [...w.querySelectorAll('.box, #qa > *, #qaM > *')].filter(e => e !== m && !m.contains(e)).map(e => { const r = e.getBoundingClientRect(); return { x: (r.left - o.left) / z, y: (r.top - o.top) / z, w: r.width / z, h: r.height / z }; }).filter(r => r.w > 0 && r.h > 0);
    const hit = (r, x, y, mg) => x < r.x + r.w + mg && x + W > r.x - mg && y < r.y + r.h + mg && y + H > r.y - mg;
    const area = (r, x, y) => Math.max(0, Math.min(x + W, r.x + r.w) - Math.max(x, r.x)) * Math.max(0, Math.min(y + H, r.y + r.h) - Math.max(y, r.y));
    /* the spot beside the card first (right, then left); only when neither is clear does the tree make room (below), else the nearest clear patch */
    const spot = (it, cards, only) => {
      const cs = [], cx = it.x + it.w / 2 - W / 2, cy = it.y + it.h / 2 - H / 2;
      const sc = ([x, y]) => cards.reduce((t, r) => t + (hit(r, x, y, 8) ? 1e6 + area(r, x, y) : 0), 0) + lines.filter(r => hit(r, x, y, 3)).length * 1e3 + Math.hypot(x - cx, y - cy) / 100;
      const beside = []; for (const y of [cy, it.y, it.y + it.h - H, it.y - 14, it.y + it.h - H + 14]) beside.push([it.x + it.w + g, y], [it.x - g - W, y]); beside.splice(0, beside.length, ...beside.filter(p => sc(p) < 1e6));   /* centred, or hanging from the card's top or bottom edge when the rows above or below are close */
      if (beside.length) return beside.sort((a, b) => sc(a) - sc(b))[0];
      if (only) return null;
      for (let d = 0; d <= 420; d += 30) for (const dy of [0, -d, d]) for (const dx of [0, -d, d]) {
        cs.push([it.x + it.w + g + (dx > 0 ? dx : 0), cy + dy], [it.x - g - W - (dx > 0 ? dx : 0), cy + dy], [cx + dx, it.y + it.h + g + (dy > 0 ? dy : 0)], [cx + dx, it.y - g - H - (dy > 0 ? dy : 0)]);
      }
      let ok = cs[0], best = Infinity; for (const c of cs) { const v = sc(c); if (v < best) { best = v; ok = c; } }
      return ok;
    };
    let ok = spot(it, cards, true);
    if (!ok && !NMG) {
      /* no room beside the card: ask the layout for a gap between it and the neighbour that is not its spouse, then use that gap */
      const row = [...SC.items.values()].filter(i => i.id && i !== it && !i.ln && (i.d === it.d || Math.abs(i.y - it.y) < it.h / 2)).sort((a, b) => a.x - b.x);
      const rn = row.find(i => i.x >= it.x + it.w - 1), ln = [...row].reverse().find(i => i.x + i.w <= it.x + 1), np = q => q && !isPartner(id, q.id);
      const side = np(rn) ? 'R' : np(ln) ? 'L' : null;
      if (side) {
        NMG = { id, side, w: W + 10, go: true };
        const prev = SC; drawGrow(prev, computeScene()); w.appendChild(m); panToNode(id, id);
        const it2 = SC.items.get(id); ok = it2 && spot(it2, [...SC.items.values()].map(i => ({ x: i.x, y: i.y, w: i.w, h: i.h })), true);
        if (!ok) { NMG = null; const p2 = SC; drawGrow(p2, computeScene()); w.appendChild(m); }
      }
    }
    if (!ok) { const it3 = SC.items.get(id) || it; ok = spot(it3, [...w.querySelectorAll('.box, #qa > *, #qaM > *')].filter(e => e !== m && !m.contains(e)).map(e => { const r = e.getBoundingClientRect(); return { x: (r.left - o.left) / z, y: (r.top - o.top) / z, w: r.width / z, h: r.height / z }; }).filter(r => r.w > 0 && r.h > 0)); }
    m.style.left = ok[0] + 'px'; m.style.top = ok[1] + 'px'; m.style.visibility = '';
  }, 120);
}
document.addEventListener('pointerdown', e => { if ($('nmenu') && !(e.target.closest && e.target.closest('.nmenu'))) nmHide(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') nmHide(); });
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.nmenu [data-nm]'); if (!b) return; e.stopPropagation(); const k = b.dataset.nm, id = ui.sel; nmHide(true); if (!P.has(id)) return; showPane(); openDrawer(id, 'add', k); }, true);
function hideCtx() { $('ctx')?.remove(); }
function showCtx(id, x, y) {
  hideCtx(); const p = P.get(id); if (!p) return;
  const its = isPh(id) ? [['edit', `Add ${children(id).some(k => P.get(k).m === id) ? 'mother' : 'father'}`], ...(sibAnchor(id) ? [] : [['remove', 'Remove from tree']])] : [...(ui.page === 'tree' && !p.c && children(id).length ? [['down', 'Open all the way down']] : []), ...(ui.page === 'tree' && !p.c && parents(id).some(q => P.has(q)) ? [['up', 'Open all the way up']] : []), ...(p.c || (ui.page === 'fan' ? fanRoot : ui.root) === id ? [] : [['root', ui.page === 'fan' ? 'Put in the middle of the fan' : 'Start tree here']]), ...(!p.c && window.__SITE && window.__SITE.mode === 'owner' && window.__shareFrom ? [['share', 'Share from here']] : []), ...(!p.c && parents(id).length < 2 ? [['parent', 'Add parent']] : []), ...(p.c ? [] : [['sibling', 'Add sibling'], ['spouse', 'Add husband or wife'], ['child', 'Add child']]), ['edit', 'Edit details'], ...(p.c ? [] : [['dead', p.d || p.dd ? 'Mark as living' : 'Mark as passed away']]), ['jump', jumpIds().includes(id) ? 'Remove from Quick access' : 'Add to Quick access'], ['story', 'Add a story or document'], ...(id === state.start || id === state.wife ? [] : [['remove', 'Remove from tree']])];
  if (!p.c && state.people.length > 1) { const at = its.findIndex(i => i[0] === 'remove'); its.splice(at < 0 ? its.length : at, 0, ['merge', 'Merge with another entry…']); }
  const m = document.createElement('div'); m.id = 'ctx'; m.className = 'ctx'; m.setAttribute('role', 'menu');
  /* the add actions live in one "Add…" submenu (person asked Dec 12): hover/click on a mouse, tap on a phone (opens inline), arrow keys on a keyboard */
  const AK = ['parent', 'sibling', 'spouse', 'child'], rank = k => k === 'edit' ? 0 : AK.includes(k) ? 1 : 2, shown = its.filter(([k]) => ownCtx(id, k)).sort((a, b) => rank(a[0]) - rank(b[0])), adds = shown.filter(([k]) => AK.includes(k) && !isPh(id));
  const mb = ([k, t]) => `<button type="button" role="menuitem" data-ctx="${k}" data-cid="${id}"${k === 'remove' ? ' class="danger"' : ''}>${t}</button>`;
  let addDone = false;
  if (!isPh(id)) m.dataset.pid = id;
  m.innerHTML = `<div class="ctxh">${esc(label(p))}</div>` + shown.map(it => { if (!adds.includes(it)) return mb(it); if (addDone) return ''; addDone = true; return `<div class="ctxsubw sw-add" data-grp="add"><button type="button" role="menuitem" class="ctxsubb" aria-haspopup="menu" aria-expanded="false" data-sub="add">Add…<span class="ctxch" aria-hidden="true">›</span></button><div class="ctxsub" role="menu">${adds.map(mb).join('')}</div></div>`; }).join('');
  document.body.appendChild(m);
  const r = m.getBoundingClientRect(), uz = UIZ(); m.style.left = Math.min(x, innerWidth - r.width - 8) / uz + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) / uz + 'px';
  ctxRegroup(m); new MutationObserver(() => ctxRegroup(m)).observe(m, { childList: true });
  const r2 = m.getBoundingClientRect(); m.style.top = Math.max(8, Math.min(parseFloat(m.style.top), (innerHeight - r2.height - 8) / uz)) + 'px';
  m.querySelector('button')?.focus({ preventScroll: true });
}
/* Dec 13 (person: "consolidate some of these into submenus"): View / Share / More submenus. Items other scripts add later (focus on a branch, lines of descent, start my own tree, ask them) are folded in by the observer on the menu. Edit details and Add a story stay on top. */
const CTX_GROUPS = [
  ['view', 'View', b => ['down', 'up', 'root', ...(matchMedia('(max-width:900px)').matches ? [] : ['jump'])].includes(b.dataset.ctx) || 'vtfocus' in b.dataset || 'ldopen' in b.dataset, b => b.dataset.ctx === 'down' ? 0 : b.dataset.ctx === 'up' ? 1 : b.dataset.ctx === 'root' ? 2 : 'vtfocus' in b.dataset ? 3 : 'ldopen' in b.dataset ? 4 : 5],
  ['share', 'Share', b => b.dataset.ctx === 'share' || b.classList.contains('fr-fork') || b.classList.contains('fr-ask'), b => b.dataset.ctx === 'share' ? 0 : 1],
  ['more', 'More', b => ['story', 'dead', 'merge', 'remove'].includes(b.dataset.ctx), b => ['story', 'dead', 'merge', 'remove'].indexOf(b.dataset.ctx)]
];
function ctxRegroup(m) {
  if (!m || !m.isConnected) return;
  const vis = b => getComputedStyle(b).display !== 'none';
  CTX_GROUPS.forEach(([key, label, test, rk], gi) => {
    let w = m.querySelector(`:scope > .ctxsubw[data-grp="${key}"]`);
    const items = [...m.querySelectorAll(`:scope > button, :scope > .ctxsubw[data-grp="${key}"] > .ctxsub > button`)].filter(test).sort((a, b) => rk(a) - rk(b));
    if (!w) {
      if (items.filter(vis).length < 2) return;
      w = document.createElement('div'); w.className = 'ctxsubw'; w.dataset.grp = key;
      w.innerHTML = `<button type="button" role="menuitem" class="ctxsubb" aria-haspopup="menu" aria-expanded="false" data-sub="${key}">${label}<span class="ctxch" aria-hidden="true">›</span></button><div class="ctxsub" role="menu"></div>`;
      const later = CTX_GROUPS.slice(gi + 1).map(g => m.querySelector(`:scope > .ctxsubw[data-grp="${g[0]}"]`)).find(Boolean);
      m.insertBefore(w, later || null);
    }
    const sub = w.querySelector('.ctxsub');
    if (sub.children.length !== items.length || items.some((b, i) => sub.children[i] !== b)) items.forEach(b => sub.appendChild(b));
    w.hidden = !items.some(vis);
  });
}
/* "Add…" submenu: open/close, keep on screen, keyboard (Up/Down/Home/End move, Right/Enter open, Left/Escape close) */
function ctxSub(w, open, focusFirst) {
  const m = $('ctx'); if (!m || !w) return; const b = w.querySelector('.ctxsubb'), s = w.querySelector('.ctxsub');
  if (open) m.querySelectorAll('.ctxsubw.open').forEach(o => { if (o !== w) ctxSub(o, false); });
  w.classList.toggle('open', !!open); b.setAttribute('aria-expanded', open ? 'true' : 'false'); s.classList.remove('flip');
  if (open) {
    const uz = UIZ(); let r = s.getBoundingClientRect();
    if (getComputedStyle(s).position === 'absolute') { if (r.right > innerWidth - 8) { s.classList.add('flip'); r = s.getBoundingClientRect(); } if (r.bottom > innerHeight - 8) s.style.top = Math.min(-4, innerHeight - 8 - r.bottom - 4) + 'px'; else s.style.top = ''; }
    else { const mr = m.getBoundingClientRect(); if (mr.bottom > innerHeight - 8) m.style.top = Math.max(8, parseFloat(m.style.top) - (mr.bottom - innerHeight + 8) / uz) + 'px'; }
    if (focusFirst) s.querySelector('button')?.focus();
  }
}
document.addEventListener('mouseover', e => { const w = e.target.closest && e.target.closest('#ctx .ctxsubw'); if (!w || !matchMedia('(hover:hover) and (pointer:fine) and (min-width:701px)').matches) return; if (!w.classList.contains('open')) ctxSub(w, true); });
document.addEventListener('mouseover', e => { const m = $('ctx'); if (!m || !m.contains(e.target) || !matchMedia('(hover:hover) and (pointer:fine) and (min-width:701px)').matches) return; const w = e.target.closest('.ctxsubw'); m.querySelectorAll('.ctxsubw.open').forEach(o => { if (o !== w) ctxSub(o, false); }); });
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#ctx .ctxsubb'); if (!b) return; const w = b.parentNode, op = !w.classList.contains('open'); ctxSub(w, op, op && e.detail === 0); });
document.addEventListener('keydown', e => {
  const m = $('ctx'); if (!m || e.altKey || e.ctrlKey || e.metaKey) return;
  const K = e.key, a = document.activeElement, inSub = a && a.closest && a.closest('.ctxsub'), w = a && a.closest && a.closest('.ctxsubw');
  const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (K === 'Escape') { take(); if (inSub) { ctxSub(w, false); w.querySelector('.ctxsubb').focus(); } else hideCtx(); return; }
  if (K === 'Tab') { hideCtx(); return; }
  const lvl0 = inSub ? [...inSub.querySelectorAll(':scope > button')] : [...m.querySelectorAll(':scope > button, :scope > .ctxsubw > .ctxsubb')];
  const lvl = lvl0.filter(b => b.getClientRects().length);
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'ArrowRight', 'ArrowLeft'].includes(K)) return;
  take(); const i = lvl.indexOf(a);
  if (K === 'ArrowDown') lvl[(i + 1) % lvl.length]?.focus(); else if (K === 'ArrowUp') lvl[(i - 1 + lvl.length) % lvl.length]?.focus();
  else if (K === 'Home') lvl[0]?.focus(); else if (K === 'End') lvl[lvl.length - 1]?.focus();
  else if (K === 'ArrowRight' && a && a.classList.contains('ctxsubb')) ctxSub(a.parentNode, true, true);
  else if (K === 'ArrowLeft' && inSub) { ctxSub(w, false); w.querySelector('.ctxsubb').focus(); }
}, true);
/* "Open all the way down": like Shift+click on a card, but every descendant (with husbands and wives) is opened at once */
let openDownNow = false, openUpNow = false;
function openDown(id) {
  if (!P.has(id) || ui.page !== 'tree') return;
  const sp = shiftPick; shiftPick = true; openDownNow = true;
  try { select(id, true); } finally { shiftPick = sp; openDownNow = false; }
}
/* "Open all the way up": the same, for every ancestor (with their husbands and wives) above the person */
function openUp(id) {
  if (!P.has(id) || ui.page !== 'tree') return;
  const sp = shiftPick; shiftPick = true; openUpNow = true;
  try { select(id, true); } finally { shiftPick = sp; openUpNow = false; }
}
function qPick(id, el) { hideCtx(); const p = P.get(id); if (!p) return; const m = document.createElement('div'); m.id = 'ctx'; m.className = 'ctx'; m.setAttribute('role', 'menu'); m.innerHTML = `<div class="ctxh">${esc(label(p))}</div>` + [['sibling', 'Add sibling'], ['spouse', 'Add husband or wife']].map(([k, t]) => `<button type="button" role="menuitem" data-ctx="${k}" data-cid="${id}">${t}</button>`).join(''); document.body.appendChild(m); const b = el.getBoundingClientRect(), r = m.getBoundingClientRect(), uz = UIZ(); m.style.left = Math.max(8, Math.min(b.left, innerWidth - r.width - 8)) / uz + 'px'; m.style.top = Math.min(b.bottom + 4, innerHeight - r.height - 8) + 'px'; m.querySelector('button')?.focus(); }
function ctxAct(k, id) {
  hideCtx(); if (!P.has(id)) return;
  if (!ownCtx(id, k)) { ownNo(); return; }
  if (k === 'root' && ui.page === 'fan') { fanGo(id); return; }
  if (k === 'root') { focusOn(id, id); if (dview) openDrawer(id); return; }
  if (k === 'share') { window.__shareFrom && window.__shareFrom(id); return; }
  if (k === 'down') { openDown(id); return; }
  if (k === 'up') { openUp(id); return; }
  if (k === 'relate') { startRelate(id); return; }
  if (k === 'jump') { quickToggle(id); return; }
  if (k === 'story') { openStory(id); return; }
  if (k === 'merge') { mergeDialog(id, null); if (!wide()) mClose(); return; }
  if (k === 'dead') { const p = P.get(id), before = snapshot(), was = p.d || p.dd; if (was) { delete p.d; delete p.dd; delete p.dp; } else p.d = 1; commit(`${label(p)} marked as ${was ? 'living' : 'passed away'}`, before); if (dview && dview.id === id) openDrawer(id); return; }
  showPane();
  if (k === 'details') { ui.sel = id; openDrawer(id); document.querySelectorAll('.box[data-id]').forEach(e => e.classList.toggle('on', e.dataset.id === id)); fanMark(); }
  else if (k === 'edit') openDrawer(id, 'edit');
  else if (k === 'remove') openDrawer(id, 'remove');
  else openDrawer(id, 'add', k);
}
document.addEventListener('contextmenu', e => { const b = e.target.closest && e.target.closest('.box[data-id]'); if (!b) return; e.preventDefault(); showCtx(b.dataset.id, e.clientX, e.clientY); });

/* quick-add buttons around the box under the pointer */
let qaFor = null, qaT = 0;
function hideQA() { qaFor = null; $('qa')?.remove(); $('qa2')?.remove(); }
function showQA(id) {
  if (qaFor === id && $('qa')) return; hideQA();
  const it = SC && SC.items.get(id), w = $('world'); if (!it || !w || !P.has(id) || P.get(id).c || isPh(id) || matchMedia('(hover: none)').matches) return;
  qaFor = id; const d = document.createElement('div'); d.id = 'qa';
  const Q = qaPlan(it, id);
  d.innerHTML = `<svg class="qghl" width="1" height="1" aria-hidden="true"><path d="${Q.S}"/></svg><svg class="qphl" width="1" height="1" aria-hidden="true"><path class="ph" d="${Q.L}"/></svg>` + Q.B;
  w.appendChild(d);
}
document.addEventListener('mouseover', e => {
  if (!e.target.closest) return;
  const b = e.target.closest('#world .box[data-id]'); if (b) { clearTimeout(qaT); showQA(b.dataset.id); return; }
  if (e.target.closest('.qa, .qph')) { clearTimeout(qaT); return; }
  if (qaFor) { clearTimeout(qaT); qaT = setTimeout(hideQA, 400); }
});

/* breadcrumb trail and relationship picking */
let trail = [], relA = null;
function trailHTML() { return trail.length > 1 ? trail.filter(x => P.has(x)).map((x, i, a) => `<button type="button" data-crumb="${x}"${i === a.length - 1 ? ' aria-current="true"' : ''}>${esc(first(P.get(x)))}</button>`).join('<span aria-hidden="true">›</span>') : ''; }
function afterPick(id) {
  if (ui.page === 'tree') { const i = trail.indexOf(id); if (i >= 0) trail = trail.slice(0, i + 1); else trail.push(id); if (trail.length > 8) trail = trail.slice(-8); if ($('trail')) $('trail').innerHTML = trailHTML(); }
  if (relA && id !== relA) { const a = relA; relA = null; setTimeout(() => showRelation(a, id), 700); }
}
function ancMap(id) { const m = new Map([[id, 0]]); let fr = [id]; for (let d = 1; d <= 40 && fr.length; d++) { const nx = []; for (const x of fr) for (const y of parents(x)) if (!m.has(y)) { m.set(y, d); nx.push(y); } fr = nx; } return m; }
function bloodLink(a, b) { const A = ancMap(a), B = ancMap(b); let best = null; for (const [x, up] of A) if (B.has(x)) { const down = B.get(x); if (!best || up + down < best.up + best.down) best = { x, up, down }; } return best; }
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'], TIMES = ['', 'once', 'twice', 'three times', 'four times', 'five times'];
function kinName(a, b) {
  const pb = P.get(b), g = (f, m, o) => pb.s === 'F' ? f : pb.s === 'M' ? m : o, L = bloodLink(a, b);
  if (!L) return '';
  const { up, down } = L, great = n => 'great-'.repeat(Math.max(0, n));
  if (!up && !down) return 'self';
  if (down === 0) return up === 1 ? (parentWord(a, b) || g('mother', 'father', 'parent')) : great(up - 2) + 'grand' + g('mother', 'father', 'parent');
  if (up === 0) return down === 1 ? (childWord(b, a) || g('daughter', 'son', 'child')) : great(down - 2) + 'grand' + g('daughter', 'son', 'child');
  if (up === 1 && down === 1) { const pa = parents(a), pbs = parents(b), sh = pa.filter(x => pbs.includes(x)).length; return (sh === 1 && pa.length === 2 && pbs.length === 2 ? 'half-' : '') + g('sister', 'brother', 'sibling'); }
  if (up === 1) return great(down - 2) + g('niece', 'nephew', 'niece or nephew');
  if (down === 1) return great(up - 2) + g('aunt', 'uncle', 'aunt or uncle');
  const deg = Math.min(up, down) - 1, rem = Math.abs(up - down);
  return `${ORD[deg] || deg + 'th'} cousin${rem ? ' ' + (TIMES[rem] || rem + ' times') + ' removed' : ''}`;
}
function relSentence(a, b) {
  const A = P.get(a), B = P.get(b), an = label(A), bn = label(B), g = (f, m, o) => B.s === 'F' ? f : B.s === 'M' ? m : o;
  if (a === b) return 'That is the same person.';
  const k = kinExact(a, b) || kinName(a, b); if (k) return `${bn} is ${an}'s ${k}.`;
  const inLaw = r => /^(mother|father|parent|sister|brother|sibling|son|daughter|child)$/.test(r) ? r + '-in-law' : r + ' by marriage';
  for (const [s] of partners(a)) { if (s === b) return `${bn} is ${an}'s ${g('wife', 'husband', 'spouse')}.`; const r = kinName(s, b), rx = r && inLawExact(s, b); if (rx) return `${bn} is ${an}'s ${rx}.`; if (r) return `${bn} is ${an}'s ${inLaw(r)} (through ${first(P.get(s))}).`; }
  for (const [s] of partners(b)) { const rx = spouseOfKinExact(a, s, b); if (rx) return `${bn} is ${an}'s ${rx}.`; const r = kinExact(a, s) || kinName(a, s); if (r) return `${bn} is the ${g('wife', 'husband', 'spouse')} of ${an}'s ${r}, ${label(P.get(s))}.`; }
  for (const [s] of partners(a)) for (const [t] of partners(b)) { const r = kinName(s, t); if (r) { const S = P.get(s), sw = S.s === 'F' ? 'wife' : S.s === 'M' ? 'husband' : 'spouse', sib = /^(half-)?(sister|brother|sibling)$/.test(r); return `${bn} is the ${g('wife', 'husband', 'spouse')} of ${label(P.get(t))}, the ${r} of ${an}'s ${sw} ${first(S)}.${sib ? ` Often called ${an}'s ${g('sister', 'brother', 'sibling')}-in-law.` : ''}`; } }
  const path = relPath(a, b); return path ? `${bn} and ${an} are connected through marriages, shown below.` : `This tree doesn't record a link between ${an} and ${bn} yet.`;
}
function relPath(a, b) {
  const prev = new Map([[a, null]]); let fr = [a];
  while (fr.length && !prev.has(b)) { const nx = []; for (const x of fr) for (const y of [...siblings(x), ...partners(x).map(([q]) => q), ...parents(x), ...children(x)]) if (P.has(y) && !prev.has(y)) { prev.set(y, x); nx.push(y); } fr = nx; }
  if (!prev.has(b)) return null; const out = []; for (let x = b; x; x = prev.get(x)) out.unshift(x); return out;
}
function startRelate(id) { relA = id; closeG(); toast(`Now click the person to compare with ${first(P.get(id))}.`, false); }
function showRelation(a, b) {
  const path = relPath(a, b);
  openG(`<h2>How are they related?</h2><p class="relans">${esc(relSentence(a, b))}</p>${path ? `<div class="rpath">${path.map(x => `<button type="button" data-go="${x}">${esc(label(P.get(x)))}</button>`).join('<span aria-hidden="true">›</span>')}</div>` : ''}<div class="acts" style="margin-top:14px">${path && path.length > 1 ? `<button class="btn pri" type="button" data-hline="${a}|${b}">Light up this line on the tree</button>` : ''}<button class="btn" type="button" data-gclose="1">Close</button></div>`);
  if (path) document.querySelectorAll('#world .box[data-id]').forEach(el => el.classList.toggle('hl', path.includes(el.dataset.id)));
}

/* keyboard */
document.addEventListener('keydown', e => {
  const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  if (e.key === 'Escape') { hideCtx(); if ($('gmodal').classList.contains('open')) closeG(); return; }
  if (typing) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) redo(); else undoOnce(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.key === 'Delete' || (e.key === 'Backspace' && IS_MAC)) && ui.page === 'tree' && !document.querySelector('.modal.open') && ui.sel && P.has(ui.sel)) { e.preventDefault(); hideCtx(); quickDelete(ui.sel); return; }
  if ((window.__frKeys ? window.__frKeys.is('search', e) : k === 'f')) { e.preventDefault(); $('q').focus(); return; }
  if (ui.page !== 'tree' || document.querySelector('.modal.open')) return;
  const id = ui.sel && P.has(ui.sel) ? ui.sel : ui.root; if (!P.has(id)) return;
  let to = null;
  if (/^Arrow(Up|Down|Left|Right)$/.test(e.key)) to = kbTo(id, e.key);
  else if (e.key === 'Enter') { showPane(); openDrawer(id); return; }
  if (to) { e.preventDefault(); select(to, true); }
});

/* arrow keys walk the tree as it is drawn: up/down to the nearest parent or child on screen (flipped when ancestors are drawn below), left/right to the next box on the same row (brother, sister, husband, wife, cousin); off-screen relatives are the fallback */
let kbLast = null;
function kbTo(id, key) { const back = { ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp', ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[key];
  if (kbLast && kbLast.to === id && kbLast.key === back && P.has(kbLast.from)) { const f = kbLast.from; kbLast = null; return f; } /* the opposite key goes straight back, even after the tree moved */
  const to = kbTo0(id, key); kbLast = to ? { from: id, to, key } : null; return to;
}
function kbTo0(id, key) {
  const items = SC ? [...SC.items.values()].filter(i => i.id && P.has(i.id) && !i.add && !isPh(i.id) && !P.get(i.id).c) : [];
  const me = items.find(i => i.key === id) || items.find(i => i.id === id), cx = i => i.x + i.w / 2, cy = i => i.y + i.h / 2;
  const up = dirUp() ? key === 'ArrowDown' : key === 'ArrowUp', down = dirUp() ? key === 'ArrowUp' : key === 'ArrowDown';
  const near = ids => { if (!me) return null; const on = items.filter(i => ids.includes(i.id)).sort((a, b) => Math.abs(cx(a) - cx(me)) - Math.abs(cx(b) - cx(me))); return on.length ? on[0].id : null; };
  if (up) { const ps = parents(id); return near(ps) || ps[0] || null; }
  if (down) { const ks = children(id).sort(byYr); return near(ks) || ks[0] || null; }
  const dx = key === 'ArrowRight' ? 1 : -1;
  if (me) { const row = items.filter(i => i.id !== id && (me.d != null ? i.d === me.d : Math.abs(cy(i) - cy(me)) < me.h) && (cx(i) - cx(me)) * dx > 1).sort((a, b) => Math.abs(cx(a) - cx(me)) + 2 * Math.abs(cy(a) - cy(me)) - Math.abs(cx(b) - cx(me)) - 2 * Math.abs(cy(b) - cy(me))); if (row.length) return row[0].id; }
  const ring = [id, ...siblings(id)].sort(byYr), n = ring.indexOf(id) + dx; return ring[n] || partners(id).map(([q]) => q)[0] || null;
}

/* search result glows when the tree reaches it */
function pulse(id) { const el = document.querySelector(`#world .box[data-id="${CSS.escape(id)}"]`); if (!el) return; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 1900); }

/* first-visit tour */
const TOUR = [['Welcome to the family archive', 'Click any name to open their relatives. Click the same name again to fold them away.'], ['Details and quick actions', 'Double-click a name for its details. Right-click a name for quick actions, or hover over it for + buttons to add relatives.'], ['Moving around', 'Scroll to zoom and drag to move. The fit button next to the zoom buttons shows the whole tree.'], ['Make it yours', 'Pin the side panels, and choose how far the tree reaches, in Settings. Press Save for everyone when you are done.']];
function tour(i) { if (window.__frTour) { $('tourC')?.remove(); return window.__frTour.open(); } $('tourC')?.remove(); if (i >= TOUR.length) { try { localStorage.setItem('family-archive-tour', '1'); } catch (e) {} return; } const c = document.createElement('div'); c.id = 'tourC'; c.className = 'tourc'; c.setAttribute('role', 'dialog'); c.innerHTML = `<small>${i + 1} of ${TOUR.length}</small><h3>${TOUR[i][0]}</h3><p>${TOUR[i][1]}</p><div class="acts"><button class="btn pri" type="button" data-tour="${i + 1}">${i + 1 < TOUR.length ? 'Next' : 'Done'}</button><button class="btn ghost" type="button" data-tour="99">Skip</button></div>`; document.body.appendChild(c); }
/* the chaptered tour (public/site/tour.js) decides for itself: chapter menu on a first visit, a What's new note for people who saw the old tour */
try { setTimeout(() => { if (window.__frTour) window.__frTour.auto(); else if (!localStorage.getItem('family-archive-tour')) tour(0); }, 1400); } catch (e) {}

/* phones: pinch to zoom, swipe the details sheet down to close */
const pts = new Map(); let pinch = null;
document.addEventListener('pointerdown', e => { if (!e.target.closest || !e.target.closest('#stage')) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { drag = null; const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: cam.z, cx: cam.x, cy: cam.y, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; } }, true);
document.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!pinch || pts.size < 2 || !$('stage')) return; drag = null;
  const [a, b] = [...pts.values()], r = $('stage').getBoundingClientRect(), z2 = Math.min(1.5, Math.max(.05, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)), px = pinch.mx - r.left, py = pinch.my - r.top;
  cam.x = px - (px - pinch.cx) * (z2 / pinch.z); cam.y = py - (py - pinch.cy) * (z2 / pinch.z); cam.z = z2; applyCam(false);
});
const endPt = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
document.addEventListener('pointerup', endPt); document.addEventListener('pointercancel', endPt);
let sheet = null;
$('drawer').querySelector('.dhead').addEventListener('pointerdown', e => { if (wide() || e.target.closest('button')) return; sheet = { y: e.clientY }; });
document.addEventListener('pointermove', e => { if (!sheet) return; const dy = Math.max(0, e.clientY - sheet.y); $('drawer').style.transform = dy ? `translateY(${dy}px)` : ''; });
document.addEventListener('pointerup', e => { if (!sheet) return; const dy = e.clientY - sheet.y; sheet = null; $('drawer').style.transform = ''; if (dy > 90) { if ($('drawer').classList.contains('full')) $('drawer').classList.remove('full'); else closeDrawer(); } else if (dy < -50) $('drawer').classList.add('full'); });
/* phone menu */
const mApp = document.querySelector('.app'), mClose = () => mApp.classList.remove('mopen');
$('mMenu').addEventListener('click', () => mApp.classList.add('mopen'));
$('mscrim').addEventListener('click', mClose);
$('mFind').addEventListener('click', () => { mApp.classList.add('mopen'); setTimeout(() => $('q').focus(), 280); });
$('mSave').addEventListener('click', () => $('saveB').click());
document.querySelector('.side').addEventListener('click', e => { if (wide() || !e.target.closest) return; if (e.target.closest('[data-page],[data-root],[data-branch],[data-go],#setB,#newB,#xB,#histB,#dupB,#saveB,#verB,#bookB,#bulkB')) setTimeout(mClose, 60); });
addEventListener('keydown', e => { if (e.key === 'Escape') mClose(); });

/* mini-map and fit to screen */
let mmKey = '', mmGeo = null;
function bounds(its) { return { x0: Math.min(...its.map(i => i.x)), y0: Math.min(...its.map(i => i.y)), x1: Math.max(...its.map(i => i.x + i.w)), y1: Math.max(...its.map(i => i.y + i.h)) }; }
function drawMM() {
  const st = $('stage'); if (!st || !SC || ui.page !== 'tree') return;
  let mm = $('mm'); if (!mm) { mm = document.createElement('div'); mm.id = 'mm'; mm.className = 'mm'; mm.title = 'Mini-map: click to move there'; st.appendChild(mm); mm.addEventListener('click', mmClick); }
  const its = [...SC.items.values()]; if (!its.length) { mm.innerHTML = ''; return; }
  const B = bounds(its), s = Math.min(150 / Math.max(1, B.x1 - B.x0), 96 / Math.max(1, B.y1 - B.y0)); mmGeo = { ...B, s };
  const vx = (-cam.x / cam.z - B.x0) * s + 5, vy = (-cam.y / cam.z - B.y0) * s + 5, vw = visW() / cam.z * s, vh = st.clientHeight / cam.z * s;
  mm.innerHTML = `<svg width="160" height="106" aria-hidden="true">${its.map(i => `<rect x="${((i.x - B.x0) * s + 5).toFixed(1)}" y="${((i.y - B.y0) * s + 5).toFixed(1)}" width="${Math.max(1.5, i.w * s).toFixed(1)}" height="${Math.max(1.5, i.h * s).toFixed(1)}" rx="1"${i.id && i.id === ui.sel ? ' class="on"' : ''}/>`).join('')}<rect class="vp" x="${vx.toFixed(1)}" y="${vy.toFixed(1)}" width="${vw.toFixed(1)}" height="${vh.toFixed(1)}" rx="2"/></svg>`;
}
function mmClick(e) { if (!mmGeo) return; const r = $('mm').getBoundingClientRect(), uz = UIZ(), X = ((e.clientX - r.left) / uz - 5) / mmGeo.s + mmGeo.x0, Y = ((e.clientY - r.top) / uz - 5) / mmGeo.s + mmGeo.y0; cam.x = visW() / 2 - X * cam.z; cam.y = $('stage').clientHeight / 2 - Y * cam.z; applyCam(true); }
function fitAll() { const st = $('stage'); if (!st || !SC || !SC.items.size) return; const B = bounds([...SC.items.values()]), W = visW(), H = st.clientHeight, z = Math.min(1.5, Math.max(.05, Math.min((W - 60) / (B.x1 - B.x0), (H - 130) / (B.y1 - B.y0)))); cam.z = z; cam.x = W / 2 - (B.x0 + B.x1) / 2 * z; cam.y = 70 + (H - 70) / 2 - (B.y0 + B.y1) / 2 * z; applyCam(true); }

/* lines: fade (default) or glide along with the boxes */
let lineMode = 'fade'; try { lineMode = STG.get('lines', 'family-archive-lines') || 'fade'; } catch (e) {}
/* where the selected person sits up and down: on phones, in the middle of the part of the tree the details sheet leaves visible */
function aimY(s) { const h = s.clientHeight, pt = aimPad(s).top; if (wide()) return (pt + h) / 2; const dr = $('drawer'), top = s.getBoundingClientRect().top, vis = dr.classList.contains('open') ? Math.max(150, Math.min(h, innerHeight * (dr.classList.contains('full') ? .1 : .48) - top)) : h; return (Math.min(pt, vis / 3) + vis) / 2; }
function legendMin() { try { const v = localStorage.getItem('family-archive-legend'); return v ? v === 'min' : innerWidth < 700; } catch (e) { return false; } }
function legendHTML() { const sw = (c, t) => `<li><svg width="34" height="12" aria-hidden="true"><rect x="13" y="0" width="4" height="12" rx="2" fill="${c}"/></svg>${t}</li>`; const row = (c, t, dash, w, op, k) => `<li><svg width="34" height="8" aria-hidden="true"><path class="lg-${k || ''}" d="M2 4H32" stroke="${c}" stroke-width="${w || 1.6}"${dash ? ` stroke-dasharray="${dash}" stroke-linecap="${dash === '0.1 5' ? 'round' : 'butt'}"` : ''}${op ? ` opacity="${op}"` : ''}/></svg>${t}</li>`; return `<div class="legend${legendMin() ? ' min' : ''}" id="legend"><button type="button" data-legend="1" aria-label="Show or hide the key"><span aria-hidden="true" style="display:inline-block;transition:transform .2s">▾</span>Key</button><ul>${row('var(--fern)', 'Married', 0, 2.2, 0, 'mar')}${row('light-dark(#b07a72,#d29c93)', 'Separated', '11 3 2 3', 2, 0, 'sep')}${stUsed('divd') ? row('light-dark(#9a5a52,#d08a80)', 'Divorced or annulled', '14 6', 2, 0, 'divd') : ''}${stUsed('wid') ? row('light-dark(#7d8597,#a3abbd)', 'Widowed', 0, 2, 0, 'wid') : ''}${stUsed('unm') ? row('var(--fern)', 'Engaged or partners', '7 4', 2, 0, 'unm') : ''}${row('light-dark(#9b7b56,#c9a882)', 'Parents and children', 0, 0, 0, 'kid')}${row('light-dark(#8f86b8,#aaa2cf)', 'Siblings, parents not shown', 0, 0, 0, 'sib')}${row('light-dark(#9b7b56,#c9a882)', 'Step, adoptive or foster', '0.1 5', 2.8, 0, 'nb')}${row('var(--frame)', 'Missing parent (click to add)', '3 3', 1.1, .75, 'ph')}${sw('light-dark(#eeb3cc,#c98aa6)', 'Female (pink side bar)')}${sw('light-dark(#a9c6ea,#7f9fc7)', 'Male (blue side bar)')}<li><svg width="34" height="12" aria-hidden="true"><path d="M13 11V4a4 4 0 0 1 8 0v7z" fill="var(--mute)" opacity=".7"/></svg>Passed away</li></ul></div>`; }
function lineSty(cls) { const svg = document.querySelector('#world svg.links'); if (!svg) return null; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('class', cls || ''); svg.appendChild(p); const cs = getComputedStyle(p), d = (cs.strokeDasharray || 'none').replace(/px/g, '').trim(), o = { c: cs.stroke, w: parseFloat(cs.strokeWidth) || 1.3, d: d === 'none' ? '' : d, cap: cs.strokeLinecap || 'butt', o: parseFloat(cs.opacity) || 1 }; p.remove(); return o; }
function lineInk(cls) { const svg = document.querySelector('#world svg.links'); if (!svg) return getComputedStyle(document.documentElement).getPropertyValue('--frame'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('class', cls || ''); svg.appendChild(p); const c = getComputedStyle(p).stroke; p.remove(); return c; }
function syncLines() { document.querySelectorAll('[data-lines]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lines === lineMode))); }
syncLines();
try { $('whoI').value = localStorage.getItem('family-archive-name') || ''; } catch (e) {}
$('whoI').addEventListener('input', e => { try { localStorage.setItem('family-archive-name', e.target.value.trim()); } catch (x) {} });

/* this month: birthdays and remembrance days */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function dm(s) { const m = String(s || '').match(/^\s*(\d{1,2})\s+([A-Za-z]+)/); if (!m) return null; const mi = MONTHS.findIndex(x => x.startsWith(m[2].toLowerCase().slice(0, 3))); return mi < 0 ? null : { d: +m[1], m: mi }; }
function renderDays() {
  const el = $('bdays'); if (!el) return;
  const now = new Date(), mo = now.getMonth(), y = now.getFullYear(), rows = [];
  for (const p of state.people) {
    if (p.u || p.c) continue;
    const b = dm(p.b), d = dm(p.dd);
    if (b && b.m === mo && !p.d && !p.dd) rows.push([b.d, p, yr(p.b) ? `Turns ${y - +yr(p.b)}` : 'Birthday']);
    if (d && d.m === mo) rows.push([d.d, p, yr(p.dd) ? `Remembered, ${y - +yr(p.dd)} years` : 'Remembered']);
  }
  daysExtra(rows, mo, y);
  rows.sort((a, b) => a[0] - b[0]);
  el.innerHTML = rows.length ? rows.slice(0, 8).map(([d, p, t]) => `<button class="nav" type="button" data-go="${p.id}"><span class="dnum">${d}</span><span>${esc(label(p))}<small style="display:block;color:var(--mute);font-size:11.5px">${t}</small></span></button>`).join('') : `<p style="margin:2px 8px;font-size:12.5px;color:var(--mute)">No birthdays recorded for ${MONTHS[mo][0].toUpperCase() + MONTHS[mo].slice(1)}. Add full birth dates to see them here.</p>`;
}

/* stories and documents
   On the website, files live in online storage (20 MB per account): a story keeps
   { fk: id, fn: name, fs: size, ft: type } and the file opens from <base>/api/files/<fk>.
   Elsewhere (this page on its own) small files stay inside the tree as data: URLs (fd). */
function fileSpace() { const S = window.__SITE; return S && S.files && S.base ? S.files : null; }
function fileUrl(d) {
  /* photo privacy (Tools > Family customs, public/site/customs.js): a hidden photo shows as a plain placeholder everywhere */
  const cu = window.__frCu; if (cu && d && cu.hide(d)) return cu.ph;
  if (d.fk) { const S = window.__SITE; return /^[a-f0-9]{32}$/.test(d.fk) && S && S.base && S.mode !== 'view' ? S.base + '/api/files/' + d.fk : ''; }
  return /^data:[\w\/+.-]+;base64,[A-Za-z0-9+/=]+$/.test(d.fd || '') ? d.fd : '';
}
function fileSize(d) { return d.fk ? (+d.fs || 0) : d.fd ? Math.round((d.fd.length - d.fd.indexOf(',') - 1) * .75) : 0; }
function fileImg(d) { return !!fileUrl(d) && (d.fk ? /^image\/(png|jpeg|gif|webp)$/.test(d.ft || '') : /^data:image\/(png|jpe?g|gif|webp);base64,/.test(d.fd || '')); }
function mbTxt(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(n >= 10737418240 ? 0 : 1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; }
function spaceBar() {
  const f = fileSpace(); if (!f) return '';
  const pct = Math.min(100, f.used / f.cap * 100), left = Math.max(0, f.cap - f.used);
  return `<div class="spc${pct >= 90 ? ' full' : ''}" role="meter" aria-label="Space used for files" aria-valuemin="0" aria-valuemax="${f.cap}" aria-valuenow="${f.used}"><div class="spcT"><span>Space used: <b>${mbTxt(f.used)}</b> of ${mbTxt(f.cap)}</span><span>${mbTxt(left)} left${(f.cap <= 20971520 && window.FRPlus && /^https?:/.test(location.protocol) && !(window.__SITE && __SITE.offline)) ? ' · <a href="/plus" target="_blank" rel="noopener">Get 10 GB</a>' : ''}</span></div><div class="spcB"><i style="width:${pct.toFixed(1)}%"></i></div></div>`;
}
function docsHTML(id) {
  const ds = P.get(id).docs || [], okFile = d => !!fileUrl(d);
  return `<div class="rel docs"><h3>Stories and documents</h3>${ds.map(d => `<details class="doc"><summary>${esc(d.t || 'Untitled')}</summary>${d.x ? `<p>${esc(d.x).replace(/\n/g, '<br>')}</p>` : ''}<div class="dl">${d.u && /^https?:\/\//i.test(d.u) ? `<a href="${esc(d.u)}" target="_blank" rel="noopener">Open link</a>` : ''}${okFile(d) ? `<a href="${esc(fileUrl(d))}" download="${esc(d.fn || 'file')}">Download ${esc(d.fn || 'file')}</a>` : ''}<button type="button" class="lnk" data-deldoc="${id}|${d.id}">Remove</button></div></details>`).join('')}<button type="button" class="lnk add" data-story="${id}">+ Add a story or document</button></div>`;
}
function openStory(id) {
  hideCtx();
  openG(`<h2>Add a story or document</h2><p>For ${esc(label(P.get(id)))}. ${fileSpace() ? 'Files go in your online storage. Only you and people with an edit link can open them.' : 'Stories and small files are saved with the tree, so everyone can see them.'}</p><form class="ed" id="storyF" data-own="1" data-id="${id}" novalidate><label><span class="lcnt">Title<small id="storyTN" aria-live="polite">0/${DOC_TITLE_MAX}</small></span><input type="text" name="t" maxlength="${DOC_TITLE_MAX}" placeholder="For example: Moving to a new city"></label><label>Story or notes<textarea name="x" placeholder="Write what you remember"></textarea></label><label>Link (optional)<input type="text" name="u" placeholder="A web address, such as a shared photo album"></label><label>File (optional, up to ${fileSpace() ? mbTxt(Math.min(fileSpace().max, Math.max(0, fileSpace().cap - fileSpace().used))) : '300 KB'})<input type="file" name="f"></label>${spaceBar()}<div class="err" id="storyErr"></div><div class="acts"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-gclose="1">Cancel</button></div></form>`);
}
document.addEventListener('submit', async e => {
  const f = e.target; if (f.id !== 'storyF') return; e.preventDefault();
  const id = f.dataset.id, p = P.get(id); if (!p) return;
  const v = Object.fromEntries(new FormData(f)), file = f.querySelector('[name=f]').files[0];
  const t = (v.t || '').trim().slice(0, DOC_TITLE_MAX), x = (v.x || '').trim(), u = (v.u || '').trim();
  if (!t && !x && !u && !file) { $('storyErr').textContent = 'Add a title, a story, a link or a file.'; return; }
  if (u && !/^https?:\/\//i.test(u)) { $('storyErr').textContent = 'Links start with http:// or https://'; return; }
  let fd = '', fn = '', fk = '', fs = 0, ft = '';
  const F = file && fileSpace();
  if (F) {
    const err = t => { $('storyErr').textContent = t; };
    if (file.size > F.max) return err(`That file is over ${mbTxt(F.max)}. Share it by link instead.`);
    if (F.used + file.size > F.cap) return err(`There isn't enough space left (${mbTxt(F.used)} of ${mbTxt(F.cap)} used). Remove a file you don't need, or share this one by link.`);
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      const r = await fetch(window.__SITE.base + '/api/files', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': file.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) }, body: file });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.error || 'upload'), { j });
      fk = j.id; fs = j.size; ft = j.type; fn = file.name; F.used = j.used;
    } catch (x) {
      btn.disabled = false; btn.textContent = 'Save';
      const c = x.message;
      return err(c === 'quota' ? `There isn't enough space left (${mbTxt(x.j.used)} of ${mbTxt(x.j.cap)} used). Remove a file you don't need, or share this one by link.` : c === 'too_big' ? `That file is over ${mbTxt(F.max)}. Share it by link instead.` : c === 'need_name' ? 'Reload the page and give your name first.' : 'The file did not upload. Check your connection and try again.');
    }
  } else if (file) { if (file.size > 300 * 1024) { $('storyErr').textContent = 'That file is over 300 KB. Share it by link instead.'; return; } fd = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(file); }); fn = file.name; }
  const before = snapshot();
  p.docs = p.docs || []; p.docs.push({ id: 'D' + Date.now().toString(36), t: t || fn || 'Story', ...(x ? { x } : {}), ...(u ? { u } : {}), ...(fk ? { fk, fn, fs, ft } : fd ? { fd, fn } : {}) });
  closeG(); commit(`Added a story for ${label(p)}`, before); showPane(); openDrawer(id);
});
function delDoc(v) { const [id, did] = v.split('|'), p = P.get(id); if (!p || !p.docs) return; const before = snapshot(), gone = p.docs.find(d => d.id === did), F = fileSpace();
  if (F && gone && gone.fk && !state.people.some(q => (q.docs || []).some(d => d !== gone && d.fk === gone.fk))) F.used = Math.max(0, F.used - (+gone.fs || 0)); p.docs = p.docs.filter(d => d.id !== did); if (!p.docs.length) delete p.docs; commit(`Removed a story from ${label(p)}`, before); openDrawer(id); }

/* duplicate finder (Dec 24): candidates come from name keys (exact, word order, transliteration skeleton), not all pairs, then each pair is scored on name closeness, birth/death year, shared parents, shared spouse and birthplace. Never merges by itself. */
const NDK = 'family-archive-notdup';
function getIgn() { let a = []; try { a = JSON.parse(localStorage.getItem(NDK) || '[]'); } catch (e) {} return a.concat(Array.isArray(state.nd) ? state.nd : []); }
function notDup(a, b) {
  const k = a < b ? a + '|' + b : b + '|' + a, before = snapshot();
  try { const ig = JSON.parse(localStorage.getItem(NDK) || '[]'); ig.push(k); localStorage.setItem(NDK, JSON.stringify(ig)); } catch (x) {}
  state.nd = [...new Set([...(Array.isArray(state.nd) ? state.nd : []), k])]; commit('Marked two people as different', before, true);
}
const DUP_PART = new Set(['al', 'el', 'bin', 'ibn', 'bint', 'de', 'van', 'von', 'der']);
function dupToks(s) { return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(t => t && !DUP_PART.has(t)); }
function dupSkel(t) {
  if (/[^a-z]/.test(t) || t.length < 2) return t;
  t = t.replace(/ph/g, 'f').replace(/[kgstd]h/g, m => m[0]).replace(/ck/g, 'k').replace(/[qc]/g, 'k').replace(/x/g, 'ks').replace(/([aeiouy])h$/, '$1');
  return (t[0] + t.slice(1).replace(/[aeiouy]/g, '')).replace(/(.)\1+/g, '$1');
}
function dupLev(a, b) { if (a === b) return 0; const m = a.length, n = b.length; if (Math.abs(m - n) > 1) return 2; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
function dupVariants(p) { return [p.n, ...String(p.ns || '').split(',')].map(dupToks).filter(t => t.length).map(t => ({ t, k: t.join(' '), s: [...t].sort().join(' '), sk: t.map(dupSkel) })); }
/* how close two names are: [points, reason] or null */
function dupName(A, B) {
  let best = null; const up = (n, r) => { if (!best || n > best[0]) best = [n, r]; };
  for (const a of A) for (const b of B) {
    if (a.k === b.k) up(50, 'Same name');
    else if (a.s === b.s) up(46, 'Same name, different order');
    else if (a.sk.join(' ') === b.sk.join(' ')) up(40, 'Spelling variant');
    else if (a.t.length === b.t.length && a.t.every((x, i) => x === b.t[i] || a.sk[i] === b.sk[i] || (x.length > 3 && dupLev(x, b.t[i]) <= 1))) up(34, 'Spelling variant');
    else if (a.t.length > 1 && b.t.length > 1 && a.sk[0] === b.sk[0] && a.sk[a.sk.length - 1] === b.sk[b.sk.length - 1]) up(30, 'Middle name differs');
  }
  return best;
}
function dupPairs() {
  const ign = new Set(getIgn()), vs = new Map(), blocks = new Map(), seen = new Set(), out = [];
  for (const p of state.people) {
    if (p.u || p.c || !p.n) continue; const v = dupVariants(p); if (!v.length) continue; vs.set(p.id, v);
    for (const x of v) for (const k of [x.sk.length > 1 ? 'f' + x.sk[0] + '|' + x.sk[x.sk.length - 1] : 'o' + x.sk[0], 't' + [...x.sk].sort().join(' ')]) { let g = blocks.get(k); if (!g) blocks.set(k, g = new Set()); g.add(p.id); }
  }
  for (const [k, g] of blocks) {
    if (g.size < 2 || g.size > (k[0] === 'o' ? 30 : 80)) continue; const ids = [...g];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = P.get(ids[i]), b = P.get(ids[j]), pk = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id; if (seen.has(pk)) continue; seen.add(pk);
      if (ign.has(a.id + '|' + b.id) || ign.has(b.id + '|' + a.id) || (a.s && b.s && a.s !== b.s)) continue;
      const nm = dupName(vs.get(a.id), vs.get(b.id)); if (!nm) continue;
      const ya = +yr(a.b), yb = +yr(b.b), da = +yr(a.dd), db = +yr(b.dd), why = [nm[1]]; let sc = nm[0];
      if (ya && yb) { const d = Math.abs(ya - yb); if (d > 3) continue; if (d === 0) { sc += 25; why.push('Same birth year'); } else if (d <= 2) { sc += 12; why.push('Birth years close'); } }
      if (da && db) { const d = Math.abs(da - db); if (d > 3) continue; if (d === 0) { sc += 10; why.push('Same death year'); } }
      const sp = (a.f && a.f === b.f ? 1 : 0) + (a.m && a.m === b.m ? 1 : 0);
      if (sp) { if (ya && yb && ya !== yb) sc -= 30; else { sc += 12 * sp; why.push(sp > 1 ? 'Same parents' : 'Same parent'); } }
      const pa = new Set(partners(a.id).map(x => x[0])); if (partners(b.id).some(x => pa.has(x[0]))) { sc += 20; why.push('Same spouse'); }
      if (a.pl && b.pl && dupToks(a.pl).join(' ') === dupToks(b.pl).join(' ')) { sc += 6; why.push('Same birthplace'); }
      if (sc < 45 || mgClash(a.id, b.id)) continue;
      out.push({ a, b, sc: Math.min(100, sc), why });
    }
  }
  return out.sort((x, y) => y.sc - x.sc).slice(0, 100);
}
function whoLine(p) { const ps = parents(p.id).map(x => first(P.get(x))), sp = partners(p.id).map(([q]) => first(P.get(q))), k = children(p.id).length; return [ps.length ? 'child of ' + ps.join(' & ') : '', sp.length ? 'married to ' + sp.join(', ') : '', k ? k + (k > 1 ? ' children' : ' child') : '', yr(p.b) ? 'born ' + yr(p.b) : ''].filter(Boolean).join(', ') || 'no relatives linked'; }
function dupsHTML() {
  const ps = dupPairs();
  return `<h2>Possible duplicates</h2><p>People whose names match or are spelled differently, scored by birth year, parents and spouse. Merge only if they are the same person: you check both side by side first, and you can undo it. Two people with the same name who are family (like a grandson named after a grandfather) are skipped.</p><div class="dupany"><button class="btn" type="button" data-mgopen="|" data-mgfrom="dups">Merge any two entries…</button></div>${ps.length ? `<div class="hlist">${ps.map(({ a, b, sc, why }) => { const links = q => children(q.id).length + parents(q.id).length + partners(q.id).length, [keep, drop] = links(a) >= links(b) ? [a, b] : [b, a], band = sc >= 85 ? 'High' : sc >= 65 ? 'Likely' : 'Possible'; return `<div class="hrow dup"><div><span class="dupc ${band.toLowerCase()}">${band}</span><b>${esc(label(a))}</b>${a.n !== b.n ? ` <b class="dupb">${esc(label(b))}</b>` : ''}<small>${esc(whoLine(a))}</small><small>${esc(whoLine(b))}</small><span class="dupw">${why.map(w => `<span>${w}</span>`).join('')}</span></div><div class="acts" style="margin:0"><button class="btn" type="button" data-dupshow="${a.id}|${b.id}">Show on tree</button><button class="btn pri" type="button" data-mgopen="${keep.id}|${drop.id}" data-mgfrom="dups">Same person: merge</button><button class="btn" type="button" data-dupskip="${a.id}|${b.id}">Not the same</button></div></div>`; }).join('')}</div>` : '<div class="empty-state">No likely duplicates found.</div>'}`;
}

/* statistics */
function statsView() {
  const ppl = state.people.filter(p => !p.c), named = ppl.filter(p => !p.u && !p.pt), now = new Date(), NY = now.getFullYear();
  const SN = { s: sideName('s'), z: sideName('z') }, onSide = (p, k) => p.sd === k || p.sd === 'b';
  const card = (n, t) => `<div class="stat"><b>${n}</b><span>${t}</span></div>`, who = p => `<button type="button" data-qa-id="${p.id}" data-showtree="${p.id}">${esc(label(p))}</button>`;
  const none = t => `<p class="snone">${t}</p>`, pct = (a, b) => Math.round(100 * a / Math.max(1, b));
  /* generations: walk out from the starting person (partners share a row, parents one up, children one down) */
  const lv = new Map(), st = P.has(state.start) ? state.start : (named[0] || {}).id, qq = st ? [st] : [];
  if (st) lv.set(st, 0);
  while (qq.length) { const id = qq.shift(), l = lv.get(id), go = (x, d) => { if (x && P.has(x) && !lv.has(x)) { lv.set(x, l + d); qq.push(x); } };
    parents(id).forEach(x => go(x, -1)); children(id).forEach(x => go(x, 1)); [...partners(id).keys()].forEach(x => go(x, 0)); }
  const gl = new Map(); for (const p of named) if (lv.has(p.id)) { const l = lv.get(p.id); gl.set(l, (gl.get(l) || 0) + 1); }
  const lvls = [...gl.keys()], gens = lvls.length ? Math.max(...lvls) - Math.min(...lvls) + 1 : 0, bigG = [...gl].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const sn = st ? label(P.get(st)) : '', gName = l => l === 0 ? (/^your\b/i.test(sn) ? 'your generation' : `${sn}'s generation`) : l === -1 ? 'parents’ generation' : l === -2 ? 'grandparents’ generation' : l < -2 ? `${'great-'.repeat(-l - 2)}grandparents’ generation` : l === 1 ? 'children’s generation' : l === 2 ? 'grandchildren’s generation' : `${'great-'.repeat(l - 2)}grandchildren’s generation`;
  /* first names per side */
  const names = k => { const m = new Map(); for (const p of named) if (onSide(p, k)) { const w = (p.n || '').trim().split(/\s+/)[0]; if (w) { const key = w[0].toUpperCase() + w.slice(1).toLowerCase(); m.set(key, (m.get(key) || 0) + 1); } } return [...m].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6); };
  const nameCard = k => { const t = names(k), c = k === 's' ? 'var(--cvs,light-dark(#3b62a0,#6b9ae0))' : 'var(--cvz,light-dark(#a66a22,#c98a3c))';
    return `<div class="scard"><h3>Most common first names, ${esc(SN[k])}</h3>${t.length ? t.map(([w, n]) => `<div class="bar" title="${esc(w)}: ${n} people"><span>${esc(w)}</span><b class="trk"><i style="width:${Math.round(100 * n / t[0][1])}%;background:${c}"></i></b><small>${n}</small></div>`).join('') : none('No first name is shared by two people yet.')}</div>`; };
  /* birthdays by month */
  const bm = Array(12).fill(0); let bmN = 0; for (const p of named) { const d = dParts(p.b); if (d && d.m != null) { bm[d.m]++; bmN++; } }
  const bmax = Math.max(1, ...bm), monthCard = `<div class="scard wide"><h3>Birthdays by month</h3>${bmN ? `<div class="mchart" role="img" aria-label="Birthdays by month: ${bm.map((n, i) => MNAMES[i] + ' ' + n).join(', ')}">${bm.map((n, i) => `<div class="mcol" title="${MNAMES[i]}: ${n} ${n === 1 ? 'birthday' : 'birthdays'}"><small>${n || ''}</small><i style="height:${n ? Math.max(4, Math.round(84 * n / bmax)) : 0}px"></i><span>${MNAMES[i].slice(0, 3)}</span></div>`).join('')}</div><p class="snote">From the ${bmN} ${bmN === 1 ? 'person' : 'people'} with a birth month recorded.</p>` : none('Add full birth dates (like 4 May 2022) to see this.')}</div>`;
  /* birth places: first part = town, last part = country */
  const towns = new Map(), lands = new Map(); let plN = 0;
  for (const p of named) { const parts = String(p.pl || '').split(',').map(s => s.trim()).filter(Boolean); if (!parts.length) continue; plN++; const tw = parts[0], ct = parts.length > 1 ? parts[parts.length - 1] : ''; towns.set(tw, (towns.get(tw) || 0) + 1); if (ct) lands.set(ct, (lands.get(ct) || 0) + 1); }
  const topL = m => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5), pList = (t, m) => { const r = topL(m); return r.length ? `<h4>${t}</h4><ol class="slist">${r.map(([w, n]) => `<li><span>${esc(w)}</span><small>${n}</small></li>`).join('')}</ol>` : ''; };
  const placeCard = `<div class="scard"><h3>Where people were born</h3>${plN ? pList('Towns and cities', towns) + pList('Countries', lands) + `<p class="snote">${plN} of ${named.length} people have a birth place.</p>` : none('Add birth places (town, country) to see this.')}</div>`;
  /* largest families */
  const kidsN = f => f.k.filter(x => P.has(x) && !P.get(x).c), couple = f => { const ps = f.p.filter(x => P.has(x)), nm = ps.filter(x => !P.get(x).u); return nm.length === ps.length ? nm.map(x => label(P.get(x))).join(' & ') : nm.length ? label(P.get(nm[0])) + ' & partner' : 'Parents of ' + label(P.get(kidsN(f)[0])); };
  const fams = state.fams.filter(f => kidsN(f).length && f.p.some(x => P.has(x))).map(f => [f, kidsN(f).length]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const famCard = `<div class="scard w2"><h3>Largest families</h3>${fams.length ? `<ol class="slist">${fams.map(([f, n]) => `<li><span><button type="button" data-showtree="${f.p.find(x => P.has(x))}">${esc(couple(f))}</button></span><small>${n} ${n === 1 ? 'child' : 'children'}</small></li>`).join('')}</ol>` : none('None yet.')}</div>`;
  /* marriages: age at marriage, and length (until separation, a death, or today) */
  const ages = [], lens = [];
  for (const f of state.fams) { if (!f.md || f.p.length < 2) continue; const M = dParts(f.md); if (!M) continue; const ps = f.p.map(x => P.get(x)).filter(Boolean);
    for (const q of ps) { const B = dParts(q.b); if (B && M.y - B.y >= 12 && M.y - B.y < 90) ages.push(M.y - B.y); }
    const ends = [f.xd, ...ps.map(q => q.dd)].map(dParts).filter(Boolean).map(d => d.y), gone = f.x || famSt(f) === 'wid' || ps.some(q => q.d || q.dd), endY = ends.length ? Math.min(...ends) : gone ? 0 : NY;
    if (endY && endY >= M.y) lens.push({ f, y: endY - M.y, on: !ends.length && !gone }); }
  lens.sort((a, b) => b.y - a.y); const avg = a => a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : 0;
  const marCard = `<div class="scard w2"><h3>Marriages</h3>${stCounts()}${ages.length ? `<p class="sbig">${avg(ages)} <small>average age at marriage, from ${ages.length} ${ages.length === 1 ? 'person' : 'people'}</small></p>` : ''}${lens.length ? `<h4>Longest marriages</h4><ol class="slist">${lens.slice(0, 3).map(r => `<li><span><button type="button" data-showtree="${r.f.p[0]}">${esc(couple(r.f))}</button></span><small>${r.y} years${r.on ? ' so far' : ''}</small></li>`).join('')}</ol>` : ''}${ages.length || lens.length ? (lens.length < 3 ? '<p class="snote">Only a few marriage dates are recorded so far. Add them in a couple’s details to fill this in.</p>' : '') : none('Add marriage dates in a couple’s details to see ages at marriage and the longest marriages.')}</div>`;
  /* lifespans (people who passed away with birth and death years) */
  const life = named.map(p => { const B = dParts(p.b), D = dParts(p.dd); if (!B || !D) return null; let a = D.y - B.y; if (B.m != null && D.m != null && (D.m < B.m || (D.m === B.m && B.d && D.d && D.d < B.d))) a--; return a >= 0 && a < 130 ? { p, a } : null; }).filter(Boolean).sort((x, y) => y.a - x.a);
  const longest = k => life.find(r => onSide(r.p, k));
  const lifeCard = `<div class="scard"><h3>Lifespans</h3>${life.length ? `<p class="sbig">${avg(life.map(r => r.a))} <small>years on average, from ${life.length} ${life.length === 1 ? 'person' : 'people'} with birth and death dates</small></p><h4>Longest-lived</h4><ul class="slist">${['s', 'z'].map(k => { const r = longest(k); return `<li><span>${r ? who(r.p) : '<em>none recorded</em>'}<small class="sside">${esc(SN[k])}</small></span><small>${r ? r.a + ' years' : ''}</small></li>`; }).join('')}</ul>` : none('Add birth and death dates for people who have passed away to see this.')}</div>`;
  /* special links */
  const twinSets = new Set(); for (const p of named) { const t = twinsOf(p.id); if (t.length) twinSets.add([p.id, ...t].sort().join('|')); }
  const lk = { step: 0, adopt: 0, foster: 0 }; for (const p of ppl) for (const r of ['ft', 'mt']) if (p[r] && lk[p[r]] != null && p[r[0]] && P.has(p[r[0]])) lk[p[r]]++;
  const linkCard = `<div class="scard"><h3>Twins and other links</h3><ul class="slist">${[[twinSets.size, twinSets.size === 1 ? 'set of twins' : 'sets of twins'], [lk.step, 'step-parent links'], [lk.adopt, 'adoptive links'], [lk.foster, 'foster links']].map(([n, t]) => `<li><span>${t}</span><small>${n}</small></li>`).join('')}</ul></div>`;
  /* how complete: birth dates only */
  const hasB = named.filter(p => yr(p.b)).length, cp = pct(hasB, named.length);
  const doneCard = `<div class="scard"><h3>Birth dates recorded</h3><p class="sbig">${cp}% <small>${hasB} of ${named.length} people</small></p><div class="meter" role="meter" aria-valuenow="${cp}" aria-valuemin="0" aria-valuemax="100" aria-label="Share of people with a birth date"><i style="width:${cp}%"></i></div></div>`;
  const genCard = `<div class="scard"><h3>Generations</h3>${gens ? `<p class="sbig">${gens} <small>generations recorded</small></p>${bigG ? `<p class="snote">Biggest: ${esc(gName(bigG[0]))}, with ${bigG[1]} ${bigG[1] === 1 ? 'person' : 'people'}.</p>` : ''}` : none('None yet.')}</div>`;
  return `<div class="crumb">Statistics</div><div class="head"><div><h1>Family in numbers</h1><p>Worked out from everyone recorded so far.</p></div></div>
  <div class="stats">${card(named.length, 'people named')}${card(ppl.length - named.length, 'still without a name')}${card(gens, 'generations recorded')}${card(state.fams.filter(f => f.p.length === 2).length, 'couples')}${card(ppl.filter(p => p.d || p.dd).length, 'remembered (passed away)')}${card(cp + '%', 'have a birth date')}${card(ppl.filter(p => p.sd === 's').length, `on ${esc(SN.s)}`)}${card(ppl.filter(p => p.sd === 'z').length, `on ${esc(SN.z)}`)}</div>
  <div class="stats2">${nameCard('s')}${nameCard('z')}${monthCard}${placeCard}${genCard}${famCard}${marCard}${lifeCard}${linkCard}${doneCard}</div>`;
}

/* fan chart */
let fanRoot = null, fanH = 480, fanCam = null, fanHist = [], fanTap = null, fanDrag = null, fanMoved = false;
const fanPts = new Map();
function fanView() {
  const root = fanRoot && P.has(fanRoot) ? fanRoot : (ui.sel && P.has(ui.sel) ? ui.sel : ui.root); fanRoot = root;
  const lite = document.documentElement.classList.contains('fr-lite'), G = 5, pt = (r, a) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; let s = '';
  for (let k = 1; k <= G; k++) {
    const n = 2 ** k, r0 = 62 + (k - 1) * 78, r1 = r0 + 74, span = Math.PI / n, fs = [13, 12, 11, 10, 9][k - 1], max = [22, 16, 12, 10, 9][k - 1];
    for (let j = 0; j < n; j++) {
      const a0 = Math.PI + j * span + .004, a1 = a0 + span - .008, id = ancAt(root, k, j), child = k === 1 ? root : ancAt(root, k - 1, j >> 1);
      const d = `M${pt(r1, a0)}A${r1} ${r1} 0 0 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0} ${r0} 0 0 0 ${pt(r0, a0)}Z`;
      const am = (a0 + a1) / 2, rm = (r0 + r1) / 2, deg = am * 180 / Math.PI, rot = k <= 2 ? deg + 90 : (deg < 270 ? deg + 180 : deg), tx = `transform="translate(${pt(rm, am).replace(' ', ',')}) rotate(${rot.toFixed(1)})"`;
      if (id && P.has(id) && P.get(id).u) s += `<g class="fs empty" data-fill="${id}" tabindex="0" role="button" aria-label="Add ${j % 2 ? 'mother' : 'father'}"><title>Add ${j % 2 ? 'mother' : 'father'}</title><path d="${d}"/><text ${tx} font-size="${fs + 2}">+</text></g>`;
      else if (id && P.has(id)) { const p = P.get(id), nm = k <= 2 ? label(p) : first(p), t = nm.length > max ? nm.slice(0, max - 1) + '…' : nm; s += `<g class="fs${p.s === 'F' ? ' sf' : p.s === 'M' ? ' sm' : ''}${id === ui.sel ? ' on' : ''}" data-fan="${id}" tabindex="0" role="button" aria-label="${esc(label(p))}"><title>${esc(label(p))}${yr(p.b) && !lite ? ', born ' + yr(p.b) : ''}</title><path d="${d}"/><text ${tx} font-size="${fs}">${esc(t)}</text></g>`; }
      else if (child && P.has(child) && !P.get(child).c) s += `<g class="fs empty" data-addfor="${child}" data-role="${j % 2 ? 'm' : 'f'}" tabindex="0" role="button" aria-label="Add ${j % 2 ? 'mother' : 'father'} of ${esc(label(P.get(child)))}"><title>Add ${j % 2 ? 'mother' : 'father'} of ${esc(label(P.get(child)))}</title><path d="${d}"/><text ${tx} font-size="${fs + 2}">+</text></g>`;
      else s += `<path class="fs none" d="${d}"/>`;
    }
  }
  const rp = P.get(root);
  /* siblings of the centre person, oldest first */
  const yy = id => +yearOf(P.get(id)) || 9999, sb = rp.c ? [] : siblings(root).filter(x => P.has(x) && !P.get(x).c && !P.get(x).u).sort((a, b) => yy(a) - yy(b));
  const cards = sb, per = 6, cw = 140, ch = 36, gap = 10, rr = 8;
  const pill = (x, y) => `M${x + rr} ${y}h${cw - 2 * rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}v${ch - 2 * rr}a${rr} ${rr} 0 0 1 -${rr} ${rr}h-${cw - 2 * rr}a${rr} ${rr} 0 0 1 -${rr} -${rr}v-${ch - 2 * rr}a${rr} ${rr} 0 0 1 ${rr} -${rr}Z`;
  fanH = 516;
  /* down arrow under the centre person: steps down to their children (one = go there, several = pick, none = add one) */
  if (!rp.c) { const kn = children(root).filter(x => P.has(x)).length, tip = kn === 1 ? `Go down to ${label(P.get(children(root).find(x => P.has(x))))}` : kn ? `Go down to ${first(rp)}'s children` : `Add a child of ${first(rp)}`;
    s += `<g class="fdown${kn ? '' : ' none'}" data-fandown="${root}" tabindex="0" role="button" aria-label="${esc(tip)}"><title>${esc(tip)}</title><circle cx="0" cy="22" r="13"/>${kn ? '<path d="M-4 21l4 4 4-4M0 16v9"/>' : '<path d="M-4 21h8M0 17v8"/>'}</g>`; }
  /* spouses, then siblings: each a row of cards with a heading; the add card fades in below its row on mouse over */
  const group = (ids, head, none, role, addTxt, addAria, y0, sep) => {
    const rows = Math.ceil(ids.length / per), ay = y0 + 34 + rows * (ch + gap);
    let g = `<g class="fansibs"><rect class="fanhit" x="-470" y="${y0}" width="940" height="${ay + ch + 14 - y0}"/><text class="fansub" x="0" y="${y0 + 18}" font-size="12">${ids.length ? head : none}</text>`;
    ids.forEach((id, i) => {
      const r = Math.floor(i / per), inRow = Math.min(per, ids.length - r * per), c = i - r * per, x = -(inRow * cw + (inRow - 1) * gap) / 2 + c * (cw + gap), y = y0 + 34 + r * (ch + gap), tx = `x="${x + cw / 2}" y="${y + ch / 2 + 1}"`;
      const q = P.get(id), nm = label(q), t = nm.length > 18 ? nm.slice(0, 17) + '…' : nm;
      g += `<g class="fs sib${q.s === 'F' ? ' sf' : q.s === 'M' ? ' sm' : ''}${id === ui.sel ? ' on' : ''}" data-fan="${id}" tabindex="0" role="button" aria-label="${esc(nm)}"><title>${esc(nm)}${sep && sep.has(id) && stNote(root, id) ? ', ' + stNote(root, id) : ''}${yr(q.b) && !lite ? ', born ' + yr(q.b) : ''}</title><path d="${pill(x, y)}"/><text ${tx} font-size="12">${esc(t)}</text></g>`;
    });
    g += `<g class="fs empty sibadd" data-addfor="${root}" data-role="${role}" tabindex="0" role="button" aria-label="${esc(addAria)}"><title>${esc(addAria)}</title><path d="${pill(-cw / 2, ay)}"/><text x="0" y="${ay + ch / 2 + 1}" font-size="12">${addTxt}</text></g></g>`;
    s += g; return ay + ch + 10;
  };
  if (!rp.c) {
    const pm = new Map(partners(root).filter(([q]) => P.has(q) && !P.get(q).c && !P.get(q).u)), sp = [...pm.keys()];
    let y = group(sp, sp.length > 1 ? 'Spouses' : 'Spouse', 'No spouse recorded', 'spouse', '+ Husband or wife', `Add a husband or wife of ${label(rp)}`, 46, pm);
    y = group(cards, 'Siblings', 'No siblings recorded', 'sibling', '+ Sibling', `Add a sibling of ${label(rp)}`, y + 6);
    fanH = 480 + y + 6;
  }
  s += `<g class="fs root${rp.s === 'F' ? ' sf' : rp.s === 'M' ? ' sm' : ''}${root === ui.sel ? ' on' : ''}" data-fan="${root}" tabindex="0" role="button" aria-label="${esc(label(rp))}"><title>${esc(label(rp))}</title><path d="M-58 0A58 58 0 0 1 58 0Z"/><text x="0" y="-22" font-size="13" text-anchor="middle">${esc(first(rp))}</text></g>`;
  return `<div class="crumb">Fan chart</div><div class="head"><div><h1>${esc(label(rp))}'s ancestors</h1><p class="fanhelp">Click someone to see and change their details. Double-click to put them in the middle. Right-click for more. Drag to move around, scroll to zoom. Click a dashed space to add a missing parent or sibling.</p></div><div class="acts" style="margin:0">${fanHist.length ? '<button class="btn" type="button" data-fanback="1">Back</button>' : ''}<button class="btn pri" type="button" data-showtree="${root}">Show on tree</button></div></div><div class="stage fanstage" id="fanStage" aria-label="Fan chart. Drag to move around, scroll or pinch to zoom."><div class="world" id="fanWorld"${fanCam ? ` style="transform:translate(${fanCam.x}px,${fanCam.y}px) scale(${fanCam.z})"` : ''}><svg class="fan" width="940" height="${fanH}" viewBox="-470 -470 940 ${fanH}" role="img" aria-label="Fan chart of ${esc(label(rp))}'s ancestors">${s}</svg></div><div class="zoom"><button class="zb" type="button" data-fz="-1" aria-label="Zoom out">−</button><button class="zb" type="button" data-fz="1" aria-label="Zoom in">+</button><button class="zb" type="button" data-fz="0" aria-label="Fit the fan on screen" title="Fit the fan on screen">⤢</button></div></div>`;
}
/* fan chart: click opens details, double-click (or double-tap) puts that person in the middle; drag, scroll or pinch to move around */
function fanSet(anim) { const w = $('fanWorld'); if (!w || !fanCam) return; w.style.transition = anim && !RM() ? 'transform .25s cubic-bezier(.2,.7,.2,1)' : 'none'; w.style.transform = `translate(${fanCam.x}px,${fanCam.y}px) scale(${fanCam.z})`; }
function fanFit(anim) { const st = $('fanStage'); if (!st) return; const W = st.clientWidth, H = st.clientHeight; if (!W || !H) return; const z = Math.max(.2, Math.min(3, Math.min((W - 40) / 940, (H - 90) / fanH))); fanCam = { z, x: (W - 940 * z) / 2, y: (H - fanH * z) / 2, auto: true }; fanSet(anim); }
function fanAfter() { if (!fanCam) fanFit(false); else fanSet(false); }
function fanZoomAt(z2, px, py) { if (!fanCam) return; z2 = Math.min(6, Math.max(.2, z2)); fanCam.x = px - (px - fanCam.x) * (z2 / fanCam.z); fanCam.y = py - (py - fanCam.y) * (z2 / fanCam.z); fanCam.z = z2; fanCam.auto = false; }
function fanZoom(dir) { const st = $('fanStage'); if (!st) return; if (dir === 0) { fanFit(true); return; } fanZoomAt(fanCam.z * (dir > 0 ? 1.25 : 1 / 1.25), st.clientWidth / 2, st.clientHeight / 2); fanSet(true); }
function fanMark() { document.querySelectorAll('.fan [data-fan]').forEach(g => { const on = g.dataset.fan === ui.sel; g.classList.toggle('on', on); if (on && !g.classList.contains('root')) g.parentNode.insertBefore(g, g.parentNode.querySelector('.root')); }); }
function fanDown(id, el) {
  const kids = children(id).filter(x => P.has(x)).sort((a, b) => (+yearOf(P.get(a)) || 9999) - (+yearOf(P.get(b)) || 9999));
  if (kids.length === 1) { fanGo(kids[0]); return; }
  if (!kids.length) { showPane(); openDrawer(id, 'add', 'child'); return; }
  hideCtx(); const m = document.createElement('div'); m.id = 'ctx'; m.className = 'ctx'; m.setAttribute('role', 'menu');
  m.innerHTML = `<div class="ctxh">Go down to</div>` + kids.map(k => `<button type="button" role="menuitem" data-fango="${k}">${esc(label(P.get(k)))}</button>`).join('') + `<button type="button" role="menuitem" data-ctx="child" data-cid="${id}">+ Add child</button>`;
  document.body.appendChild(m); const b = el.getBoundingClientRect(), r = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(b.left + b.width / 2 - r.width / 2, innerWidth - r.width - 8)) / UIZ() + 'px'; m.style.top = Math.max(8, Math.min(b.bottom + 6, innerHeight - r.height - 8)) / UIZ() + 'px'; m.querySelector('button')?.focus();
}
function fanGo(id, fresh) { if (!P.has(id)) return; if (id === fanRoot) { if (fresh) render(false); fanFit(true); return; } fanHist.push(fanRoot); if (fanHist.length > 50) fanHist.shift(); fanRoot = id; fanCam = null; render(false); }
function fanClick(id) {
  const now = Date.now(); if (fanTap && fanTap.id === id && now - fanTap.t < 450) { fanTap = null; fanGo(id); return; } fanTap = { id, t: now };
  /* phones: the first tap picks the person, a second tap opens their details (like the tree) */
  const open = $('drawer').classList.contains('open'); if (!wide() && ui.sel !== id && !open) { ui.sel = id; fanMark(); return; }
  ui.sel = id; showPane(); openDrawer(id); fanMark(); if (!wide()) setTimeout(fanPeek, 320);
}
/* keep the picked person in view above the phone's details sheet */
function fanPeek() { const st = $('fanStage'), g = document.querySelector('.fan .fs.on'), dr = $('drawer'); if (!st || !g || !fanCam || !dr.classList.contains('open')) return; const r = g.getBoundingClientRect(), sr = st.getBoundingClientRect(), bottom = Math.min(sr.bottom, dr.getBoundingClientRect().top) - 24, cy = (r.top + r.bottom) / 2; if (cy > bottom) { fanCam.y -= cy - bottom + 20; fanCam.auto = false; fanSet(true); } }
document.addEventListener('click', e => { if (!fanMoved) return; fanMoved = false; if (e.target.closest && e.target.closest('#fanStage')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
document.addEventListener('keydown', e => { const g = e.target.closest && e.target.closest('.fan [data-fan],.fan [data-addfor],.fan [data-fill],.fan [data-fandown]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
document.addEventListener('contextmenu', e => { const g = e.target.closest && e.target.closest('.fan [data-fan]'); if (!g) return; e.preventDefault(); showCtx(g.dataset.fan, e.clientX, e.clientY); });
document.addEventListener('wheel', e => { const st = e.target.closest && e.target.closest('#fanStage'); if (!st || !fanCam) return; e.preventDefault(); const r = st.getBoundingClientRect(); if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) fanZoomAt(fanCam.z * Math.exp(-e.deltaY * .002), e.clientX - r.left, e.clientY - r.top); else { fanCam.x -= e.deltaX; fanCam.auto = false; } fanSet(false); }, { passive: false });
document.addEventListener('pointerdown', e => {
  const st = e.target.closest && e.target.closest('#fanStage'); fanMoved = false; if (!st || !fanCam || e.target.closest('.zoom') || e.button > 0) return;
  fanPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fanPts.size === 1) fanDrag = { x: e.clientX, y: e.clientY, cx: fanCam.x, cy: fanCam.y, moved: false };
  else { const [a, b] = [...fanPts.values()], r = st.getBoundingClientRect(); fanDrag = { pinch: true, moved: true, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: fanCam.z, cx: fanCam.x, cy: fanCam.y, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top }; }
});
document.addEventListener('pointermove', e => {
  if (!fanDrag || !fanPts.has(e.pointerId)) return; fanPts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const st = $('fanStage'); if (!st) return;
  if (fanDrag.pinch) { if (fanPts.size < 2) return; const [a, b] = [...fanPts.values()], d = fanDrag; fanCam.x = d.cx; fanCam.y = d.cy; fanCam.z = d.z; fanZoomAt(d.z * Math.hypot(a.x - b.x, a.y - b.y) / d.d, d.mx, d.my); fanSet(false); return; }
  const dx = e.clientX - fanDrag.x, dy = e.clientY - fanDrag.y; if (!fanDrag.moved && Math.abs(dx) + Math.abs(dy) <= 4) return;
  fanDrag.moved = true; st.classList.add('grab'); fanCam.x = fanDrag.cx + dx; fanCam.y = fanDrag.cy + dy; fanCam.auto = false; fanSet(false);
});
const fanUp = e => { if (!fanPts.delete(e.pointerId)) return; if (fanDrag && fanDrag.moved) fanMoved = true; if (!fanPts.size) { fanDrag = null; $('fanStage')?.classList.remove('grab'); } else if (fanDrag && fanDrag.pinch) fanDrag = null; };
document.addEventListener('pointerup', fanUp); document.addEventListener('pointercancel', fanUp);
new ResizeObserver(() => { if (ui.page === 'fan' && (!fanCam || fanCam.auto)) fanFit(false); }).observe($('main'));

/* one listener for the new buttons */
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return;
  if (!t.closest('.ctx')) hideCtx();
  const q = s => t.closest(s); let b;
  if ((b = q('[data-ctx]'))) { ctxAct(b.dataset.ctx, b.dataset.cid); return; }
  if ((b = q('[data-qpick]'))) { qPick(b.dataset.qpick, b); return; }
  if (q('[data-addfor]')) showPane();
  if ((b = q('[data-crumb]'))) { select(b.dataset.crumb, true); return; }
  if ((b = q('[data-relate]'))) { startRelate(b.dataset.relate); return; }
  if ((b = q('[data-story]'))) { openStory(b.dataset.story); return; }
  if ((b = q('[data-deldoc]'))) { delDoc(b.dataset.deldoc); return; }
  if (q('[data-gclose]') || q('#gX')) { closeG(); return; }
  if (q('#gBody [data-go]')) closeG();
  if ((b = q('[data-undoto]'))) { undoTo(+b.dataset.undoto); openHist(); return; }
  if (q('[data-redo]')) { redo(); openHist(); return; }
  if (q('#histB') || q('[data-histlist]')) { openHist(); return; }
  if ((b = q('[data-srvask]'))) { srvAsk(+b.dataset.srvask); return; }
  if ((b = q('[data-srvgo]'))) { srvGo(+b.dataset.srvgo, b); return; }
  if (q('#dupB')) { openG(dupsHTML(), true); return; }
  if ((b = q('[data-merge]'))) { const [a, c] = b.dataset.merge.split('|'); doMerge(a, c); openG(dupsHTML(), true); return; }
  if ((b = q('[data-dupskip]'))) { { const [x, y] = b.dataset.dupskip.split('|'); notDup(x, y); } openG(dupsHTML(), true); return; }
  if ((b = q('.fan [data-addfor]'))) { openDrawer(b.dataset.addfor, 'add', b.dataset.role); return; }
  if ((b = q('[data-fandown]'))) { fanDown(b.dataset.fandown, b); return; }
  if ((b = q('[data-fango]'))) { hideCtx(); fanGo(b.dataset.fango); return; }
  if ((b = q('[data-fan]'))) { fanClick(b.dataset.fan); return; }
  if ((b = q('[data-fz]'))) { fanZoom(+b.dataset.fz); return; }
  if (q('[data-fanback]')) { fanRoot = fanHist.pop() || null; fanCam = null; render(false); return; }
  if (q('[data-fit]')) { fitAll(); return; }
  if (q('[data-legend]')) { const L = $('legend'), m = !L.classList.contains('min'); L.classList.toggle('min', m); try { localStorage.setItem('family-archive-legend', m ? 'min' : 'open'); } catch (x) {} return; }
  if ((b = q('[data-tour]'))) { tour(+b.dataset.tour); return; }
  if (q('#tourB')) { closeSettings(); tour(0); return; }
  if ((b = q('[data-lines]'))) { lineMode = b.dataset.lines; try { STG.set('lines', lineMode); } catch (x) {} syncLines(); return; }
  if (q('[data-reset]')) { trail = []; }
  if ((b = q('#hits [data-go]'))) { const id = b.dataset.go; setTimeout(() => pulse(id), 850); }
});
document.addEventListener('click', e => { const f = e.target.closest && e.target.closest('[data-fill]'); if (!f || !P.has(f.dataset.fill)) return; e.stopPropagation(); e.preventDefault(); hideQA(); showPane(); openDrawer(f.dataset.fill, 'edit'); }, true);

/* ===== second batch: timeline, other spellings, missing info, highlight a line, ages, step and adoptive links, family book, privacy in exports, saved versions, import check ===== */
var hlPaths = null; /* lines of descent (public/site/descent.js): several routes lit at once; only counts while hlPaths[0] is hlPath */
var gapOne = null, dupPair = null, dupKeep = null, hlSet = null, hlPath = null, hitWhy = new Map(), gapK = 'name', tlSide = 'all';
const MAXV = 5;
/* step, adoptive and foster links: stored on the child as ft (to the father) and mt (to the mother) */
const LT = { step: ['stepfather', 'stepmother', 'stepparent'], adopt: ['adoptive father', 'adoptive mother', 'adoptive parent'], foster: ['foster father', 'foster mother', 'foster parent'] };
function linkT(kid, par) { const k = P.get(kid); if (!k) return ''; return k.f === par ? k.ft || '' : k.m === par ? k.mt || '' : ''; }
function nbKid(i) { const p = i && i.id && P.get(i.id); return !!(p && (p.ft || p.mt)); }
function parentWord(kid, par) { const t = linkT(kid, par), q = P.get(par); if (!t || !LT[t] || !q) return ''; return q.s === 'F' ? LT[t][1] : q.s === 'M' ? LT[t][0] : LT[t][2]; }
function childWord(kid, par) { const t = linkT(kid, par), k = P.get(kid); if (!t || !k) return ''; const base = k.s === 'F' ? 'daughter' : k.s === 'M' ? 'son' : 'child'; return t === 'step' ? 'step' + base : t === 'adopt' ? 'adopted ' + base : 'foster ' + base; }
function linkSel(p) {
  const W = { f: ['Birth father', 'Stepfather', 'Adoptive father', 'Foster father'], m: ['Birth mother', 'Stepmother', 'Adoptive mother', 'Foster mother'] };
  return ['f', 'm'].filter(r => p[r] && P.has(p[r]) && !P.get(p[r]).c).map(r => { const Q = P.get(p[r]), t = p[r + 't'] || '', who = Q.u ? (r === 'f' ? 'The father' : 'The mother') : first(Q); return `<label>${esc(who)} is ${esc(p.u ? 'their' : first(p) + "'s")}<select name="${r}t">${[['', W[r][0]], ['step', W[r][1]], ['adopt', W[r][2]], ['foster', W[r][3]]].map(([k, l]) => `<option value="${k}"${k === t ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`; }).join('');
}
function ltSel(kind) { const o = kind === 'child' ? [['', 'Birth child'], ['step', 'Stepchild'], ['adopt', 'Adopted'], ['foster', 'Foster child']] : [['', 'Birth parent'], ['step', 'Step-parent'], ['adopt', 'Adoptive parent'], ['foster', 'Foster parent']]; return `<label>${kind === 'child' ? 'Their child by' : 'Type of parent'}<select name="lt">${o.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>`; }
/* ages */
function parentAges(id) { const p = P.get(id), b = +yr(p.b); if (!b) return ''; return parents(id).map(q => { const Q = P.get(q), a = b - (+yr(Q.b) || b); return Q.u || !yr(Q.b) || a < 10 || a > 80 ? '' : `${first(Q)} ${a}`; }).filter(Boolean).join(', '); }
/* search: nicknames, other spellings and names that sound alike */
/* search: one box that forgives spelling and understands short phrases. Everything runs on this device. The words of every person are indexed once (index() clears it),
   then each query is scored against that: accents and case ignored, other spellings, Arabic/Cyrillic/Greek/Hebrew names matched with Latin spellings, one or two typos tolerated.
   Phrases ("cousins born after 1990", "born in <place>", "married 1975", "children of <person>", "alive", "passed away", "over 80") narrow the list; hitWhy holds a short reason per person ("A · B" parts). */
function skel(s) { const w = String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '').replace(/ph/g, 'f').replace(/q/g, 'k').replace(/ou|oo/g, 'u'); if (!w) return ''; return (w[0] + w.slice(1).replace(/[aeiouy]/g, '')).replace(/(.)\1+/g, '$1').replace(/(.)h$/, '$1'); }
var sIdx = null, sMemo = null;
const S_TL = {}; for (const e of 'ا a|ب b|ت t|ث th|ج j|ح h|خ kh|د d|ذ dh|ر r|ز z|س s|ش sh|ص s|ض d|ط t|ظ z|ع a|غ gh|ف f|ق q|ك k|ل l|م m|ن n|ه h|و w|ي y|ء  |ئ y|ؤ w|پ p|چ ch|ژ zh|گ g|а a|б b|в v|г g|д d|е e|ж zh|з z|и i|к k|л l|м m|н n|о o|п p|р r|с s|т t|у u|ф f|х kh|ц ts|ч ch|ш sh|щ shch|ы y|э e|ю yu|я ya|ъ  |ь  |є ye|і i|ї yi|ґ g|α a|β v|γ g|δ d|ε e|ζ z|η i|θ th|ι i|κ k|λ l|μ m|ν n|ξ x|ο o|π p|ρ r|σ s|ς s|τ t|υ y|φ f|χ ch|ψ ps|ω o|א a|ב b|ג g|ד d|ה h|ו v|ז z|ח h|ט t|י y|כ k|ך k|ל l|מ m|ם m|נ n|ן n|ס s|ע a|פ p|ף p|צ ts|ץ ts|ק k|ר r|ש sh|ת t'.split('|')) S_TL[e[0]] = e.slice(2).trim();
function sFold(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640\u05b0-\u05c7]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى|ی/g, 'ي').replace(/ة|ھ/g, 'ه').replace(/ک/g, 'ك').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/đ/g, 'd').replace(/ł/g, 'l').replace(/ı/g, 'i').replace(/þ/g, 'th').replace(/['’`ʻʼ‘.]/g, '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(d) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))); }
/* "Abd Allah" / "عبد الله" are one name in many spellings: glue the Abd prefix (and a following al/el/ul) to the next word so "عبدالله", "Abdullah", "Abd al-Rahman" and "Abdulrahman" meet */
const sGlue = t => String(t || '').replace(/(^|[\s\u2010-\u2015-])(عبد|abd[a-z]{0,3})(?:[\s-]+(al|el|ul))?[\s-]+(?=[^\s-])/gi, '$1$2$3');
const sLat = w => /[^\u0000-\u024f]/.test(w) ? [...w].map(c => S_TL[c] !== undefined ? S_TL[c] : c).join('') : w;
const sWord = raw => { const w = sFold(raw).replace(/[^\p{L}\p{N}]/gu, ''); if (!w) return null; const l = sLat(w); return { w, l, s: skel(l) }; };
const sTerms = t => sFold(t).split(/[\s\u2010-\u2015-]+/).map(sWord).filter(Boolean);
/* true when a and b are within m edits (a swap of two letters counts as one) */
function sNear(a, b, m) {
  const la = a.length, lb = b.length; if (Math.abs(la - lb) > m) return false;
  let p2 = null, p1 = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const c = [i]; let mn = i;
    for (let j = 1; j <= lb; j++) { let v = Math.min(p1[j] + 1, c[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c[j] = v; if (v < mn) mn = v; }
    if (mn > m) return false; p2 = p1; p1 = c;
  }
  return p1[lb] <= m;
}
function sBuild() {
  const all = [], byId = new Map(), my = new Map(), Y = s => +yr(s) || 0;
  for (const f of state.fams) if (f.md && Y(f.md)) for (const id of f.p) { if (!my.has(id)) my.set(id, []); my.get(id).push(Y(f.md)); }
  for (const p of state.people) {
    if (p.u || p.c) continue;
    const toks = [], seen = new Set(), add = (txt, lab, fz) => { txt = String(txt || ''); const gl = sGlue(txt); if (gl !== txt) txt += ' ' + gl; for (const raw of txt.split(/[\s\u2010-\u2015-]+/)) { const k = sWord(raw); if (!k || seen.has(k.w)) continue; seen.add(k.w); k.lab = lab; k.fz = fz; toks.push(k); } };
    add(p.n, '', 'Similar spelling'); add(p.k, 'Known as ' + p.k, 'Similar to ' + p.k); add(p.mn, '', 'Similar spelling');
    for (const a of String(p.ns || '').split(',').map(x => x.trim()).filter(Boolean)) add(a, 'Also written ' + a, 'Similar to ' + a);
    add(p.os, 'Original script: ' + p.os, 'Similar to ' + p.os); add(p.pat, 'Lineage: ' + p.pat, 'Similar to ' + p.pat); add(p.cl, 'Clan or tribe: ' + p.cl, 'Similar to ' + p.cl);
    add(p.lq, 'Laqab: ' + p.lq, 'Similar to ' + p.lq); add(p.ku, 'Kunya: ' + p.ku, 'Similar to ' + p.ku); add(p.ni, 'Nisba: ' + p.ni, 'Similar to ' + p.ni);
    const r = { p, toks, bY: Y(p.b), dY: Y(p.dd), dead: !!(p.d || p.dd), pl: sFold(p.pl), dp: sFold(p.dp), my: my.get(p.id) || [] };
    all.push(r); byId.set(p.id, r);
  }
  return (sIdx = { all, byId });
}
/* how well one typed word matches one name word: 0 none, 6/5 same or starts like it, 4.5 same in Latin letters, 3 inside, 2 sounds alike, 1.5 a typo away */
function sTok(q, k) {
  if (k.w.startsWith(q.w)) return k.w === q.w ? 6 : 5;
  if (q.l && k.l.startsWith(q.l)) return 4.5;
  if (k.w.includes(q.w)) return 3;
  if (q.s.length >= 3 && k.s.startsWith(q.s)) return 2;
  const n = q.l.length; if (n >= 4) { const m = n >= 8 ? 2 : 1; if (sNear(q.l, k.l, m) || (k.l.length > n && sNear(q.l, k.l.slice(0, n), m))) return 1.5; }
  return 0;
}
/* people (index records) whose name words match every typed word, best first; spelling guesses only join when there are few sure matches */
function sRank(terms, recs) {
  const strong = [], weak = [];
  for (const r of recs) {
    let tot = 0, min = 9, why = '';
    for (const q of terms) { let best = 0, bt = null; for (const k of r.toks) { const s = sTok(q, k); if (s > best) { best = s; bt = k; } } if (!best) { min = 0; break; } tot += best; if (best < min) min = best; if (!why && bt) why = best >= 3 ? bt.lab : bt.fz; }
    if (min >= 3) strong.push({ r, tot, why }); else if (min) weak.push({ r, tot, why });
  }
  const by = (a, b) => b.tot - a.tot;
  return strong.sort(by).concat(strong.length < 6 ? weak.sort(by) : []);
}
const S_REL = [['children|child|kids', 'child'], ['sons?', 'child', 'M'], ['daughters?', 'child', 'F'], ['siblings?', 'sib'], ['brothers?', 'sib', 'M'], ['sisters?', 'sib', 'F'], ['parents?', 'par'], ['fathers?|dads?', 'par', 'M'], ['mothers?|moms?|mums?', 'par', 'F'],
  ['grandchildren|grandchild', 'gch'], ['grandsons?', 'gch', 'M'], ['granddaughters?', 'gch', 'F'], ['grandparents?', 'gpar'], ['grandfathers?|grandpas?', 'gpar', 'M'], ['grandmothers?|grandmas?', 'gpar', 'F'], ['cousins?', 'cus'],
  ['aunts and uncles|aunties', 'au'], ['aunts?', 'au', 'F'], ['uncles?', 'au', 'M'], ['nieces?', 'nn', 'F'], ['nephews?', 'nn', 'M'], ['partners?|spouses?', 'sp'], ['wife|wives', 'sp', 'F'], ['husbands?', 'sp', 'M'], ['descendants?', 'dsc'], ['ancestors?', 'anc']];
const S_REL_RE = new RegExp('\\b(' + S_REL.map(r => r[0]).sort((a, b) => b.length - a.length).join('|') + ')\\b(?: of (.+))?');
const S_REL_SAY = { child: ['Daughter', 'Son', 'Child'], sib: ['Sister', 'Brother', 'Sibling'], par: ['Mother', 'Father', 'Parent'], gch: ['Granddaughter', 'Grandson', 'Grandchild'], gpar: ['Grandmother', 'Grandfather', 'Grandparent'], cus: ['Cousin', 'Cousin', 'Cousin'], au: ['Aunt', 'Uncle', 'Aunt or uncle'], nn: ['Niece', 'Nephew', 'Niece or nephew'], sp: ['Wife', 'Husband', 'Partner'], dsc: ['Descendant', 'Descendant', 'Descendant'], anc: ['Ancestor', 'Ancestor', 'Ancestor'] };
function sKin(kind, a) {
  const fl = x => x.flatMap(i => i), up = id => parents(id), dn = id => children(id), out = new Set();
  const walk = (f, depth) => { let cur = [a]; for (let d = 0; d < depth && cur.length; d++) { cur = [...new Set(fl(cur.map(f)))]; for (const x of cur) out.add(x); } };
  if (kind === 'child') dn(a).forEach(x => out.add(x)); else if (kind === 'sib') siblings(a).forEach(x => out.add(x)); else if (kind === 'par') up(a).forEach(x => out.add(x));
  else if (kind === 'gch') fl(dn(a).map(dn)).forEach(x => out.add(x)); else if (kind === 'gpar') fl(up(a).map(up)).forEach(x => out.add(x));
  else if (kind === 'au') fl(up(a).map(siblings)).forEach(x => out.add(x)); else if (kind === 'nn') fl(siblings(a).map(dn)).forEach(x => out.add(x));
  else if (kind === 'cus') { fl(fl(up(a).map(siblings)).map(dn)).forEach(x => out.add(x)); }
  else if (kind === 'sp') partners(a).forEach(([x]) => out.add(x)); else if (kind === 'dsc') walk(dn, 14); else if (kind === 'anc') walk(up, 14);
  out.delete(a); return out;
}
/* a typed phrase as filters, or null when it is just a name. Words that are not part of a filter stay as name words. */
function sParse(t) {
  let s = ' ' + sFold(t).replace(/[,;?!()]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const tests = [], now = new Date().getFullYear(), take = (re, fn) => { let hit = false; s = s.replace(re, (...m) => { hit = true; fn(m); return ' '; }); return hit; };
  const num = (get, say, cmp) => tests.push({ f: r => { const y = get(r); return y > 0 && cmp(y); }, say: r => say + ' ' + get(r) });
  const cmpOf = (w, y) => /after/.test(w) ? v => v > y : /since|from/.test(w) ? v => v >= y : /before|until|prior/.test(w) ? v => v < y : v => v === y;
  let m;
  take(/ married (in |around |about |after |before |since |until )?(\d{4}) /, x => { const w = x[1] || 'in', y = +x[2], c = cmpOf(w, y); tests.push({ f: r => r.my.some(c), say: r => 'Married ' + (r.my.find(c) || '') }); });
  take(/ (?:died|death|passed away|passed) (in|after|before|since|until|around|about)? ?(\d{4}) /, x => num(r => r.dY, 'Died', cmpOf(x[1] || 'in', +x[2])));
  take(/ born (?:in |during )?(?:the )?(\d{4})s /, x => { const y = +x[1]; num(r => r.bY, 'Born', v => v >= y && v < y + 10); });
  take(/ born (?:between|from) (\d{4}) (?:and|to) (\d{4}) /, x => { const a = Math.min(+x[1], +x[2]), b = Math.max(+x[1], +x[2]); num(r => r.bY, 'Born', v => v >= a && v <= b); });
  take(/ born (after|since|from|before|until|prior to|in|around|about|circa)? ?(\d{4}) /, x => num(r => r.bY, 'Born', cmpOf(x[1] || 'in', +x[2])));
  take(/ (after|since|before|until) (\d{4}) /, x => num(r => r.bY, 'Born', cmpOf(x[1], +x[2])));
  take(/ (?:aged? )?(over|under|above|below|older than|younger than) (\d{1,3}) (?:years? old )?/, x => { const n = +x[2], up = /over|above|older/.test(x[1]); const age = r => !r.bY ? -1 : (r.dY || (r.dead ? 0 : now)) - r.bY; tests.push({ f: r => { const a = age(r); return a >= 0 && (r.dY || !r.dead) && (up ? a > n : a < n); }, say: r => 'Age ' + age(r) }); });
  take(/ (?:still )?(alive|living) /, () => tests.push({ f: r => !r.dead }));
  take(/ (passed away|passed on|deceased|dead|died|late) /, () => tests.push({ f: r => r.dead }));
  take(/ (women|girls|females?|ladies) /, () => tests.push({ f: r => r.p.s === 'F' })); take(/ (men|boys|males?) /, () => tests.push({ f: r => r.p.s === 'M' }));
  if ((m = / (born|from|died|lived|living) in (.+?) *$/.exec(s))) { const pl = sFold(m[2]).replace(/[^\p{L}\p{N} ]/gu, '').trim(), w = m[1], dead = w === 'died'; if (pl) { s = s.slice(0, m.index) + ' '; tests.push({ f: r => (dead ? r.dp : r.pl).includes(pl) || (w === 'from' && r.dp.includes(pl)), say: r => dead ? 'Died in ' + r.p.dp : 'Born in ' + r.p.pl }); } }
  let rel = null; if ((m = S_REL_RE.exec(s))) { const row = S_REL.find(r => new RegExp('^(?:' + r[0] + ')$').test(m[1])); rel = { kind: row[1], sex: row[2] || '', of: (m[2] || '').trim() }; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); }
  if (!tests.length && !rel) return null;
  const rest = s.replace(/\b(people|persons?|everyone|everybody|who|that|are|were|was|is|the|all|my|of|in|and|with|show|find|me|list|a|born|died)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return { tests, rel, rest };
}
function sPhrase(t) {
  const q = sParse(t); if (!q) return null; if (!sIdx) sBuild();
  let pool = sIdx.all, anchor = null;
  if (q.rel) {
    const r0 = q.rel.of ? (sRank(sTerms(q.rel.of), sIdx.all)[0] || {}).r : sIdx.byId.get([ui.sel, ui.root, state.start].find(x => x && P.has(x)));
    if (!r0) return null; anchor = r0.p;
    const set = sKin(q.rel.kind, anchor.id); pool = pool.filter(r => set.has(r.p.id) && (!q.rel.sex || r.p.s === q.rel.sex));
  }
  pool = pool.filter(r => q.tests.every(x => x.f(r)));
  const terms = q.rest ? sTerms(q.rest) : [];
  let rows = terms.length ? sRank(terms, pool) : pool.map(r => ({ r, tot: 0, why: '' })).sort((a, b) => (a.r.bY || 9999) - (b.r.bY || 9999));
  hitWhy = new Map();
  for (const h of rows) {
    const p = h.r.p, say = q.rel ? S_REL_SAY[q.rel.kind][p.s === 'F' ? 0 : p.s === 'M' ? 1 : 2] + ' of ' + first(anchor) : '';
    const bits = [say, ...q.tests.map(x => x.say && x.say(h.r))].filter(Boolean); if (h.why) bits.push(h.why);
    if (bits.length) hitWhy.set(p.id, bits.slice(0, 3).join(' · '));
  }
  return rows.map(h => h.r.p);
}
function findPeople(t) {
  t = String(t || '').trim(); const key = t + '|' + (ui.sel || ui.root || '');
  if (sMemo && sMemo.k === key) { hitWhy = sMemo.w; return sMemo.o; }
  if (!sIdx) sBuild();
  let out = null; try { out = sPhrase(t); } catch (e) { out = null; }
  if (!out) { hitWhy = new Map(); const terms = sTerms(t); out = terms.length ? sRank(terms, sIdx.all).map(h => { if (h.why) hitWhy.set(h.r.p.id, h.why); return h.r.p; }) : []; }
  sMemo = { k: key, o: out, w: hitWhy }; return out;
}
/* missing info */
function gapCats() {
  const ppl = state.people.filter(p => !p.c), named = ppl.filter(p => !p.u), ed = t => p => [[t, `data-edit="${p.id}"`]];
  return [
    ['name', 'No name', ppl.filter(p => p.u && !isPh(p.id)), ed('Add name')],
    ['born', 'No birth year', named.filter(p => !yr(p.b)), ed('Add birth date')],
    ['place', 'No birth place', named.filter(p => !p.pl), ed('Add birth place')],
    ['par', 'No parents recorded', named.filter(p => !p.f && !p.m), p => [['Add father', `data-addfor="${p.id}" data-role="f"`], ['Add mother', `data-addfor="${p.id}" data-role="m"`]]],
    ['one', 'One parent missing', named.filter(p => !p.f !== !p.m), p => [[p.f ? 'Add mother' : 'Add father', `data-addfor="${p.id}" data-role="${p.f ? 'm' : 'f'}"`]]],
    ['sex', 'Sex not set', named.filter(p => !p.s), ed('Set sex')]
  ];
}
/* bare: just the Missing info half, for the Missing info and mistakes page (records.js puts the checks beside it) */
function gapsView2(bare) {
  const cats = gapCats(), cur = cats.find(c => c[0] === gapK) || cats[0], list = cur[2], ctxU = new Map(gapList().map(g => [g.id, g.ctx]));
  let h = (bare ? `<h2 class="tu-h">Missing info</h2><p class="tu-sub">What the archive still needs. Pick a list, then fill in what you know; family can help with the rest.</p>` : `<div class="crumb">Missing info</div><div class="head"><div><h1>Missing info</h1><p>What the archive still needs. Pick a list, then fill in what you know; family can help with the rest.</p></div></div>`) + `<div class="chips gchips">${cats.map(c => `<button class="chip${c === cur ? ' on' : ''}" type="button" data-gapk="${c[0]}">${c[1]}<b>${c[2].length}</b></button>`).join('')}</div>`;
  if (!list.length) return h + `<div class="empty-state">Nothing missing in this list. Nice work.</div>`;
  const ctx = p => p.u ? ctxU.get(p.id) || 'Relative' : [relTo(p.id), yr(p.b) ? 'born ' + yr(p.b) : ''].filter(Boolean).join(', ');
  const fam = p => {
    const nm = id => { const q = P.get(id); return q && !q.u && !q.c ? label(q) : ''; };
    const ps = [nm(p.f), nm(p.m)].filter(Boolean), ks = children(p.id).map(nm).filter(Boolean), out = [];
    if (ps.length) out.push((p.s === 'M' ? 'Son' : p.s === 'F' ? 'Daughter' : 'Child') + ' of ' + ps.join(' and '));
    if (ks.length) out.push((p.s === 'M' ? 'Father' : p.s === 'F' ? 'Mother' : 'Parent') + ' of ' + ks.slice(0, 3).join(', ') + (ks.length > 3 ? ` +${ks.length - 3} more` : ''));
    return out.join(' · ');
  };
  h += `<div class="gl">` + list.slice(0, 150).map(p => `<div class="gi"><div>${p.u ? '<b>Name not recorded</b>' : `<button type="button" class="gname" data-go="${p.id}">${esc(label(p))}</button>`}<p>${esc(ctx(p))}</p>${fam(p) ? `<p class="gfam">${esc(fam(p))}</p>` : ''}</div><button class="btn gshow" type="button" data-gapshow="${p.id}">Show on tree</button>${cur[3](p).map(([t, a]) => `<button class="btn" type="button" ${a}>${t}</button>`).join('')}</div>`).join('') + `</div>`;
  return h + (list.length > 150 ? `<p style="color:var(--mute);font-size:13px">And ${list.length - 150} more. Fill some in and the list moves up.</p>` : '');
}
/* timeline */
function timeView() {
  const now = new Date().getFullYear(), named = state.people.filter(p => !p.u && !p.c), S = P.get(state.start), Z = P.get(state.wife);
  const ppl = named.filter(p => yr(p.b) && (tlSide === 'all' || p.sd === tlSide || p.sd === 'b')).sort((a, b) => +yr(a.b) - +yr(b.b));
  const sides = [['all', 'Everyone'], ...(S ? [['s', first(S) + "'s side"]] : []), ...(Z ? [['z', first(Z) + "'s side"]] : [])];
  let h = `<div class="crumb">Timeline</div><div class="head"><div><h1>Timeline</h1><p>Each bar is a life, from birth to death or to today. Click a name for their details.</p></div><div class="chips">${sides.map(([k, t]) => `<button class="chip${tlSide === k ? ' on' : ''}" type="button" data-tlside="${k}">${esc(t)}</button>`).join('')}</div></div>`;
  const dated = named.filter(p => yr(p.b)).length;
  h += `<p class="tlnote">${dated} of ${named.length} people have a birth year. <button type="button" data-gapk="born">See who is missing one</button> to fill the timeline in.</p>`;
  if (!ppl.length) return h + emptyHTML('The timeline draws each life as a bar, from birth to today. Add a birth year to someone to start it.', 'Add a birth year', 'edit');
  const y0 = Math.floor(+yr(ppl[0].b) / 10) * 10, y1 = Math.max(now, ...ppl.map(p => +yr(p.dd) || 0)), span = Math.max(10, y1 - y0), X = y => (y - y0) / span * 100, step = wide() ? (span > 160 ? 25 : span > 80 ? 10 : 5) : (span > 80 ? 40 : 20);
  let grid = ''; for (let y = y0; y <= y1; y += step) grid += `<span style="left:${X(y).toFixed(2)}%">${y}</span>`;
  grid += `<span class="now" style="left:${X(now).toFixed(2)}%"><b>Today</b></span>`;
  const rows = ppl.map(p => {
    const b = +yr(p.b), e = p.dd ? +yr(p.dd) || null : p.d ? null : now, end = e || Math.min(now, b + 70), age = e ? e - b : 0;
    const tip = `${label(p)}: born ${p.b}${p.dd ? ', died ' + p.dd : p.d ? ', passed away (year not recorded)' : ''}${age && age < 130 ? (p.dd ? `, lived to ${age}` : `, age ${age}`) : ''}`;
    return `<div class="tlr"><button type="button" class="tln" data-go="${p.id}" title="${esc(tip)}">${esc(label(p))}<small>${b}${p.dd ? '–' + (yr(p.dd) || '?') : p.d ? '–?' : ''}</small></button><div class="tlt">${tlMarks(p, X)}<i class="tlb${p.s === 'F' ? ' sf' : p.s === 'M' ? ' sm' : ''}${e ? '' : ' unk'}${!p.d && !p.dd ? ' live' : ''}" style="left:${X(b).toFixed(2)}%;width:${Math.max(.6, X(end) - X(b)).toFixed(2)}%" title="${esc(tip)}"></i></div></div>`;
  }).join('');
  return h + `<div class="tl"><div class="tlgrid" aria-hidden="true">${grid}</div>${rows}</div>`;
}
/* light up the line between two people on the tree */
function hlBox(h, i) { return hlSet && i.id && hlSet.has(i.id) ? h.replace('class="box ', dupPair || gapOne ? 'class="box dupx ' : 'class="box hlx ') : h; }
function hlSVG(sc) {
  if (!hlSet || !hlPath) return ''; let d = '';
  for (const hp of hlPaths && hlPaths[0] === hlPath ? hlPaths : [hlPath]) for (let k = 0; k + 1 < hp.length; k++) {
    const A = sc.items.get(hp[k]), B = sc.items.get(hp[k + 1]); if (!A || !B) continue;
    const ax = A.x + A.w / 2, bx = B.x + B.w / 2;
    if (A.d === B.d && Math.abs(A.y - B.y) < 2 && isPartner(A.id, B.id)) { const L = A.x < B.x ? A : B, R = L === A ? B : A; d += `M${L.x + L.w} ${L.y + L.h / 2}H${R.x}`; }
    else if (A.d === B.d) { const by = Math.min(A.y, B.y) - 20; d += `M${ax} ${A.y}V${by}H${bx}V${B.y}`; }
    else { const U = A.d < B.d ? A : B, C = U === A ? B : A, my = C.y - 20; d += `M${U.x + U.w / 2} ${U.y + U.h}V${my}H${C.x + C.w / 2}V${C.y}`; }
  }
  return d ? `<svg class="links hlsvg" style="left:0;top:0" width="1" height="1" aria-hidden="true"><path d="${d}"/></svg>` : '';
}
function hlBar() {
  const st = $('stage'); let b = $('hlbar'); if (!st) return;
  let c = $('dupcmp'); if (c && !(dupPair && hlSet)) c.remove();
  if (dupPair && hlSet) { if (b) b.remove(); if (!c) { c = document.createElement('div'); c.id = 'dupcmp'; c.className = 'dupcmp'; st.appendChild(c); } c.innerHTML = dupCmpHTML(); return; }
  if (gapOne && hlSet) {
    if (!b) { b = document.createElement('div'); b.id = 'hlbar'; b.className = 'hlbar'; st.appendChild(b); }
    const G = P.get(gapOne), cat = gapCats().find(c => c[0] === gapK), fix = G && cat && cat[2].includes(G) ? cat[3](G) : [];
    b.innerHTML = `<span>Missing info: <b>${esc(G ? (G.u ? 'Name not recorded' : label(G)) : '')}</b></span>${fix.map(([t, a]) => `<button class="btn pri" type="button" ${a}>${t}</button>`).join('')}<button class="btn" type="button" data-gapback="1">Back to list</button><button class="btn" type="button" data-hlclear="1">Clear</button>`;
    return;
  }
  if (!hlSet || !hlPath) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'hlbar'; b.className = 'hlbar'; st.appendChild(b); }
  const A = P.get(hlPath[0]), B = P.get(hlPath[hlPath.length - 1]);
  if (hlPaths && hlPaths[0] === hlPath) { const n = hlPaths.length; b.innerHTML = `<span><span>Lines of descent</span> <b>${esc(A ? first(A) : '')}</b> → <b>${esc(B ? first(B) : '')}</b></span><span class="hlnum">${n === 1 ? '1 route' : n + ' routes'}</span><button class="btn" type="button" data-hlclear="1">Clear</button>`; return; }
  b.innerHTML = `<span>Line from <b>${esc(A ? first(A) : '')}</b> to <b>${esc(B ? first(B) : '')}</b></span><button class="btn" type="button" data-hlclear="1">Clear</button>`;
}
function fitIds(ids) { const st = $('stage'); if (!st || !SC) return; const its = ids.map(x => SC.items.get(x)).filter(Boolean); if (!its.length) return; const B = bounds(its), W = visW(), H = st.clientHeight, z = Math.min(1.1, Math.max(.2, Math.min((W - 80) / Math.max(1, B.x1 - B.x0), (H - 160) / Math.max(1, B.y1 - B.y0)))); cam.z = z; cam.x = W / 2 - (B.x0 + B.x1) / 2 * z; cam.y = 70 + (H - 70) / 2 - (B.y0 + B.y1) / 2 * z; applyCam(true); }
function showLine(a, b) {
  const path = relChain(a, b); if (!path) return;
  closeG(); hlPath = path; gapOne = null; hlSet = new Set(path);
  ui.root = a; ui.sel = b; ui.page = 'tree'; expanded = path.slice();
  render(false); expanded = path.slice(); if (SC && $('world')) drawGrow(SC, computeScene());
  hlBar(); setTimeout(() => fitIds(path), 120);
}
function clearLine() { hlSet = null; hlPath = null; gapOne = null; dupPair = null; dupKeep = null; if (ui.page === 'tree' && SC && $('world')) drawGrow(SC, computeScene()); hlBar(); }
/* duplicates: show a possible pair on the tree and compare them side by side */
function dupFam(id) { return [id, ...parents(id), ...partners(id).map(([q]) => q), ...children(id), ...siblings(id)].filter(x => P.has(x)); }
function showDup(a, b) {
  const path = relPath(a, b) || [a, b];
  closeG(); hlPath = null; gapOne = null; dupPair = [a, b]; hlSet = new Set([a, b]); dupKeep = new Set([...path, ...dupFam(a), ...dupFam(b)]);
  ui.root = a; ui.sel = a; ui.page = 'tree'; const ex = [...new Set([...path, a, b])]; expanded = ex.slice();
  render(false); expanded = ex.slice(); if (SC && $('world')) drawGrow(SC, computeScene());
  hlBar(); setTimeout(dupFit, 120);
}
function dupFit() { const st = $('stage'), c = $('dupcmp'); if (!st || !SC || !dupKeep) return; const its = [...dupKeep].map(x => SC.items.get(x)).filter(Boolean); if (!its.length) return; const B = bounds(its), W = visW(), top = 70, H = (c ? c.offsetTop : st.clientHeight) - top - 16, z = Math.min(1.1, Math.max(.2, Math.min((W - 60) / Math.max(1, B.x1 - B.x0), (H - 20) / Math.max(1, B.y1 - B.y0)))); cam.z = z; cam.x = W / 2 - (B.x0 + B.x1) / 2 * z; cam.y = top + H / 2 - (B.y0 + B.y1) / 2 * z; applyCam(true); }
function dupCmpHTML() {
  const [A, B] = dupPair.map(x => P.get(x)); if (!A || !B) return '';
  const nm = ids => ids.map(x => P.get(x)).filter(Boolean).map(q => esc(label(q))).join(', ') || '<i>none</i>';
  const rows = [['Born', p => p.b ? esc(p.b) : '<i>not added</i>'], ['Place', p => p.pl ? esc(p.pl) : '<i>not added</i>'], ['Died', p => p.dd ? esc(p.dd) : p.d ? 'Passed away' : '<i>no</i>'],
    ['Parents', p => nm(parents(p.id))], ['Married to', p => nm(partners(p.id).map(([q]) => q))], ['Children', p => nm(children(p.id))], ['Siblings', p => nm(siblings(p.id))]];
  const links = q => children(q.id).length + parents(q.id).length + partners(q.id).length, [keep, drop] = links(A) >= links(B) ? [A, B] : [B, A];
  return `<div class="dch"><b>Are these the same person?</b><button class="dcx" type="button" data-hlclear="1" aria-label="Close">×</button></div>
  <table><thead><tr><th></th><th><button type="button" data-dupdet="${A.id}">${esc(label(A))}</button></th><th><button type="button" data-dupdet="${B.id}">${esc(label(B))}</button></th></tr></thead>
  <tbody>${rows.map(([t, f]) => { const x = f(A), y = f(B); return `<tr${x !== y ? ' class="df"' : ''}><th>${t}</th><td>${x}</td><td>${y}</td></tr>`; }).join('')}</tbody></table>
  <div class="acts"><button class="btn pri" type="button" data-dupmerge="${keep.id}|${drop.id}">Same person: merge</button><button class="btn" type="button" data-dupnot="${A.id}|${B.id}">Not the same</button><button class="btn" type="button" data-hlclear="1">Clear</button></div>`;
}
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; const q = s => t.closest(s); let b;
  if ((b = q('[data-dupshow]'))) { const [x, y] = b.dataset.dupshow.split('|'); if (P.has(x) && P.has(y)) showDup(x, y); return; }
  if ((b = q('[data-dupdet]'))) { openDrawer(b.dataset.dupdet); return; }
  if ((b = q('[data-dupmerge]'))) { const [x, y] = b.dataset.dupmerge.split('|'); clearLine(); mergeDialog(x, y, 'dups'); return; }
  if ((b = q('[data-dupnot]'))) { { const [x, y] = b.dataset.dupnot.split('|'); notDup(x, y); } clearLine(); openG(dupsHTML(), true); return; }
});
/* missing info: show one person on the tree, with their close family, outlined like compared duplicates */
function showGap(id) {
  closeG(); hlPath = null; dupPair = null; gapOne = id; hlSet = new Set([id]); dupKeep = new Set(dupFam(id));
  ui.root = id; ui.sel = id; ui.page = 'tree'; expanded = [id];
  render(false); expanded = [id]; if (SC && $('world')) drawGrow(SC, computeScene());
  hlBar(); setTimeout(() => fitIds([...dupKeep]), 120);
}
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; let b;
  if ((b = t.closest('[data-gapshow]'))) { if (P.has(b.dataset.gapshow)) showGap(b.dataset.gapshow); return; }
  if (t.closest('[data-gapback]')) { clearLine(); ui.page = 'gaps'; render(false); return; }
});
/* "Show on tree": the person is centred, the rest of the tree dims, and a thick pulsing fern-green ring with a bouncing "Here" tag sits on their card
   (the ring is its own element because box cards are clipped). Lasts 12 seconds, or until the next click or key press. */
{ let locIds = null, locT = 0, locI = 0, lastLoc = 0;
  const q1 = id => document.querySelector('#world .box[data-id="' + CSS.escape(id) + '"]');
  const locApply = () => {
    const w = document.getElementById('world'); if (!w) return;
    document.querySelectorAll('#world .box.locate').forEach(el => { if (!locIds || !locIds.has(el.dataset.id)) el.classList.remove('locate'); });
    document.querySelectorAll('#world .locring').forEach(e => { if (!locIds || !locIds.has(e.dataset.for)) e.remove(); });
    w.classList.toggle('loc-on', !!locIds); if (!locIds) return;
    let first = true;
    locIds.forEach(id => {
      const el = q1(id); if (!el) return; el.classList.add('locate');
      let r = w.querySelector('.locring[data-for="' + CSS.escape(id) + '"]');
      if (!r) { r = document.createElement('div'); r.className = 'locring'; r.id = first ? 'locring' : ''; r.dataset.for = id; r.innerHTML = first ? '<b>Here</b>' : ''; w.appendChild(r); }
      r.style.left = (el.offsetLeft - 6) + 'px'; r.style.top = (el.offsetTop - 6) + 'px'; r.style.width = (el.offsetWidth + 12) + 'px'; r.style.height = (el.offsetHeight + 12) + 'px';
      first = false;
    });
  };
  const locClear = () => { locIds = null; clearTimeout(locT); clearInterval(locI); locApply(); };
  window.__fr = window.__fr || {};
  window.__fr.locate = function (ids) {
    ids = [].concat(ids).filter(x => x && P.has(x)); if (!ids.length) return;
    lastLoc = Date.now(); clearTimeout(locT); clearInterval(locI); locIds = new Set(ids); locApply();
    locI = setInterval(locApply, 200);
    setTimeout(() => { if (locIds) { if (window.innerWidth <= 720) { try { closeDrawer(); } catch (e) {} } try { panToNode(ids[0], ids[0]); } catch (e) {} } }, 700);
    locT = setTimeout(locClear, 12000);
  };
  const dg = drawGrow; drawGrow = function () { const r = dg.apply(this, arguments); if (locIds) setTimeout(locApply, 0); return r; };
  const sg = showGap; showGap = function (id) { const r = sg.apply(this, arguments); window.__fr.locate(id); return r; };
  const sd = showDup; showDup = function (a, b) { const r = sd.apply(this, arguments); window.__fr.locate([a, b]); return r; };
  const sm = window.__fr.showMarked; if (sm) window.__fr.showMarked = function (ids) { const r = sm.apply(this, arguments); window.__fr.locate(ids); return r; };
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-showtree]'); if (b) setTimeout(() => window.__fr.locate(b.dataset.showtree), 60); }, false);
  const off = () => { if (locIds && Date.now() - lastLoc > 900) locClear(); };
  document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true);
}
/* privacy: exports can leave out the details of living people */
function privOn() { try { return localStorage.getItem('family-archive-private') === '1'; } catch (e) { return false; } }
function isLiving(p) { if (p.d || p.dd || p.u || p.c) return false; const y = +yr(p.b); return !y || new Date().getFullYear() - y < 100; }
function privData() { const s = JSON.parse(JSON.stringify(state)); for (const p of s.people) if (isLiving(p)) { for (const k of ['b', 'pl', 'nt', 'docs', 'ns', 'em', 'ph', 'adr', 'ws', 'bio', 'cx', 'gv']) delete p[k]; } delete s.log; delete s.snaps; return s; }
function withPriv(fn) { if (!privOn()) return fn(); const real = state; state = privData(); index(); try { return fn(); } finally { state = real; index(); } }
function syncPriv() { document.querySelectorAll('#privC,#bookPriv').forEach(c => { c.checked = privOn(); }); }
document.addEventListener('change', e => { if (e.target && (e.target.id === 'privC' || e.target.id === 'bookPriv')) { try { localStorage.setItem('family-archive-private', e.target.checked ? '1' : '0'); } catch (x) {} syncPriv(); } });
syncPriv();
/* saved versions of the whole tree */
function verPack() { return JSON.stringify({ people: state.people.map(p => p.docs ? { ...p, docs: p.docs.map(d => { const o = { ...d }; delete o.fd; return o; }) } : p), fams: state.fams, start: state.start, wife: state.wife, title: state.title }); }
function addVersion(nm) { let by = ''; try { by = localStorage.getItem('family-archive-name') || ''; } catch (e) {} state.snaps = state.snaps || []; state.snaps.push({ id: 'V' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nm, t: new Date().toISOString(), by, n: state.people.filter(p => !p.u && !p.c).length, d: verPack() }); while (state.snaps.length > MAXV) state.snaps.shift(); }
function when(t) { try { return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return t; } }
function verHTML() {
  const vs = (state.snaps || []).slice().reverse();
  return `<h2>Saved versions</h2><p>Save a copy of the whole tree to come back to later, for example before a big round of changes. Versions are kept with the tree, so everyone can see and restore them once you save for everyone. The newest ${MAXV} are kept.</p>
  <form class="ed" id="verF" data-own="1" novalidate><label>Name this version<input type="text" name="nm" maxlength="80" placeholder="For example: Before the big round of edits"></label><div class="err" id="verErr"></div><div class="acts" style="margin-top:2px"><button class="btn pri" type="submit">Save this version</button></div></form>
  <h3 class="gh">Versions</h3>${vs.length ? `<div class="hlist">${vs.map(v => `<div class="hrow"><div><b>${esc(v.nm)}</b><small>${v.n} people · ${esc(v.by || 'Someone')} · ${esc(when(v.t))}</small></div><button class="btn" type="button" data-verask="${v.id}">Go back to this</button><button class="btn ghost" type="button" data-verdel="${v.id}" aria-label="Delete ${esc(v.nm)}">Delete</button></div>`).join('')}</div>` : '<div class="empty-state">No saved versions yet.</div>'}`;
}
function verAsk(id) { const v = (state.snaps || []).find(x => x.id === id); if (!v) return; openG(`<h2>Go back to “${esc(v.nm)}”?</h2><p>The tree goes back to how it was on ${esc(when(v.t))}, with ${v.n} people. Changes since then are taken out. The tree as it is now is saved first as a version of its own, and you can undo this straight away.</p><div class="acts"><button class="btn pri" type="button" data-verto="${v.id}">Go back</button><button class="btn" type="button" data-verlist="1">Cancel</button></div>`, true); }
function restoreVersion(id) {
  const v = (state.snaps || []).find(x => x.id === id); if (!v) return;
  const before = snapshot(), d = JSON.parse(v.d), files = new Map();
  addVersion(`Before going back to “${v.nm}”`);
  for (const p of state.people) for (const x of p.docs || []) if (x.fd) files.set(x.id, x);
  for (const p of d.people) for (const x of p.docs || []) { const f = files.get(x.id); if (f) { x.fd = f.fd; x.fn = f.fn; } }
  state.people = d.people; state.fams = d.fams; if (d.start) state.start = d.start; if (d.wife != null) state.wife = d.wife; if (d.title) state.title = d.title;
  index(); if (!P.has(ui.root)) ui.root = state.start; if (ui.sel && !P.has(ui.sel)) ui.sel = null; expanded = keepHeld(expanded.filter(x => P.has(x))); trail = trail.filter(x => P.has(x)); hlSet = null; hlPath = null;
  closeG(); if (dview && !P.has(dview.id)) closeDrawer(); commit(`Went back to the saved version “${v.nm}”`, before);
}
/* import check: what a file would add, match and change */
function importPreview(d, fname) {
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const byName = new Map(); for (const p of state.people) if (!p.u && !p.c) { const k = norm(p.n); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(p); }
  const used = new Set(), fresh = [], same = [], diff = []; let fill = 0, blank = 0;
  const F = [['b', 'born'], ['pl', 'birth place'], ['k', 'known as'], ['dd', 'died'], ['dp', 'death place']];
  for (const q of d.people) {
    if (q.u || q.c) { blank++; continue; }
    const yq = yearOf(q), c = (byName.get(norm(q.n)) || []).filter(p => !yq || !yearOf(p) || yearOf(p) === yq);
    if (c.length === 1 && !used.has(c[0].id)) { const p = c[0]; used.add(p.id); fill += ['k', 'b', 'pl', 'nt'].filter(k => q[k] && !p[k]).length; const ds = F.filter(([k]) => q[k] && p[k] && String(q[k]).trim() !== String(p[k]).trim()).map(([k, t]) => `${t} ${p[k]} here, ${q[k]} in the file`); if (ds.length) diff.push([p, ds]); else same.push(p); }
    else fresh.push(q);
  }
  const lost = state.people.filter(p => !p.u && !p.c && !used.has(p.id)).length, names = a => a.slice(0, 80).map(q => esc(q.n) + (yearOf(q) ? ` (${yearOf(q)})` : '')).join(', ') + (a.length > 80 ? `, and ${a.length - 80} more` : '');
  return `<p style="margin:0 0 4px"><b>${esc(fname)}</b>: ${d.people.filter(p => !p.u && !p.c).length} named people and ${d.fams.length} families.</p>
  <ul class="imp"><li><b>${fresh.length}</b> new ${fresh.length === 1 ? 'person' : 'people'} would be added${blank ? `, plus ${blank} empty ${blank === 1 ? 'box' : 'boxes'}` : ''}.</li><li><b>${same.length + diff.length}</b> already in this tree${fill ? `; the file fills in ${fill} blank ${fill === 1 ? 'detail' : 'details'} for them` : ''}.</li>${diff.length ? `<li><b>${diff.length}</b> ${diff.length === 1 ? 'has' : 'have'} different details in the file. Adding keeps what this tree says.</li>` : ''}</ul>
  ${diff.length ? `<details class="impd" open><summary>Different details (${diff.length})</summary><ul>${diff.slice(0, 40).map(([p, ds]) => `<li><b>${esc(p.n)}</b>: ${esc(ds.join('; '))}</li>`).join('')}</ul></details>` : ''}
  ${fresh.length ? `<details class="impd"><summary>New people (${fresh.length})</summary><p>${names(fresh)}</p></details>` : ''}
  ${same.length ? `<details class="impd"><summary>Already here and matching (${same.length})</summary><p>${names(same)}</p></details>` : ''}
  <p class="impn">Add keeps this tree and adds the new people. Replace swaps in the whole file${lost ? `, which takes out ${lost} ${lost === 1 ? 'person' : 'people'} who ${lost === 1 ? 'is' : 'are'} not in it` : ''}. Nobody else sees the change until you press Save for everyone, and you can undo it.</p>`;
}
/* family book: a printable page per person */
function openBook() {
  const id = ui.sel && P.has(ui.sel) && !P.get(ui.sel).c ? ui.sel : ui.root, p = P.get(id), S = P.get(state.start), Z = P.get(state.wife);
  const opt = (v, t, on) => `<label class="chk"><input type="radio" name="sc" value="${v}"${on ? ' checked' : ''}> ${t}</label>`;
  openG(`<h2>Make a family book</h2><p>A printable book with a cover, a contents list and a page for each person: their dates, places, notes, stories, any photo in their documents, and their close relatives. You see a preview first. It downloads as a page that opens the print window, where you can print it or choose Save as PDF.</p>
  <form class="ed bk" id="bookF" data-own="1" novalidate><fieldset><legend>Who is in it</legend>${opt('all', 'Everyone in the archive', true)}${S ? opt('s', esc(first(S)) + "'s side") : ''}${Z ? opt('z', esc(first(Z)) + "'s side") : ''}${opt('desc', esc(label(p)) + ', their descendants and their husbands and wives')}${opt('anc', esc(label(p)) + ' and their ancestors')}</fieldset>
  <label class="chk"><input type="checkbox" name="st" checked> Include stories</label><label class="chk"><input type="checkbox" id="bookPriv"> Hide details of living people</label>
  <input type="hidden" name="pid" value="${id}"><div class="err" id="bookErr"></div><div class="acts"><button class="btn pri" type="submit">Preview the book</button><button class="btn" type="button" data-gclose="1">Cancel</button></div></form>`, true);
  syncPriv();
}
function bookIds(sc, id) {
  let ids;
  if (sc === 'desc') { ids = [id]; const seen = new Set([id]), st = [id]; while (st.length) { const x = st.shift(); for (const [q] of partners(x)) if (!seen.has(q)) { seen.add(q); ids.push(q); } for (const c of children(x).sort(byYr)) if (!seen.has(c)) { seen.add(c); ids.push(c); st.push(c); } } }
  else if (sc === 'anc') { const m = ancMap(id); ids = [...m.keys()].sort((a, b) => m.get(a) - m.get(b) || byYr(a, b)); }
  else ids = state.people.filter(p => sc === 'all' || p.sd === sc || p.sd === 'b').map(p => p.id).sort((a, b) => label(P.get(a)).localeCompare(label(P.get(b))));
  return ids.filter(x => P.has(x) && !P.get(x).u && !P.get(x).c);
}
/* the book follows the site language: its words go through the same dictionary as the app, and right-to-left languages print right to left */
function bookLang() { const de = document.documentElement; return { lang: de.lang || 'en', rtl: de.classList.contains('i18n-rtl') || de.dir === 'rtl' }; }
function bookTr(html) {
  const T = window.__i18n && window.__i18n.t; if (!T) return html;
  const d = new DOMParser().parseFromString(html, 'text/html'), w = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT), L = [];
  while (w.nextNode()) L.push(w.currentNode);
  for (const n of L) { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.data); if (!m[2]) continue; const o = T(m[2]); if (o && o !== m[2]) n.data = m[1] + o + m[3]; }
  return '<!DOCTYPE html>' + d.documentElement.outerHTML;
}
function bookHTML(ids, st, title) {
  const num = new Map(ids.map((x, i) => [x, i + 1])), BL = bookLang(), when0 = new Date().toLocaleDateString(BL.lang === 'en' ? undefined : BL.lang, { day: 'numeric', month: 'long', year: 'numeric' });
  const ref = q => { const Q = P.get(q); if (!Q || Q.c) return ''; return (Q.u ? '<i>Name not recorded</i>' : esc(Q.n)) + (num.has(q) ? ` <span class="ref">${num.get(q)}</span>` : ''); };
  const rel = (t, a) => a.length ? `<div class="rl"><h4>${t}</h4><p>${a.join(', ')}</p></div>` : '';
  const pages = ids.map((x, i) => {
    const p = P.get(x), img = (p.docs || []).find(d => fileImg(d) && !d.gs && !d.sr), a = ageTxt(p);
    const facts = [['Known as', p.k], ['Also written', p.ns], ['Born', [p.b, p.pl].filter(Boolean).join(', ')], ['Died', [p.dd, p.dp].filter(Boolean).join(', ') || (p.d ? DW() : '')], [p.dd ? 'Lived to' : 'Age', a ? parseInt(a) + (p.dd ? ' years' : '') : ''], ['Parents age at birth', parentAges(x)]].filter(f => f[1]);
    const stories = st ? (p.docs || []).filter(d => (d.t || d.x) && !d.gs && !d.sr).map(d => `<div class="st"><h4>${esc(d.t || 'Story')}</h4>${d.x ? `<p>${esc(d.x).replace(/\n/g, '<br>')}</p>` : ''}</div>`).join('') : '';
    return `<section class="pg"><div class="no">${i + 1}</div>${img ? `<img src="${esc(fileUrl(img))}" alt="">` : ''}<h2>${esc(p.n)}</h2><p class="rt">${esc(relTo(x))}</p>${facts.length ? `<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}${p.nt ? `<p class="nt">${esc(p.nt).replace(/\n/g, '<br>')}</p>` : ''}${stories}
    <div class="rels">${rel('Parents', parents(x).map(q => ref(q) + (parentWord(x, q) ? ` (${parentWord(x, q)})` : '')))}${rel(partners(x).length > 1 ? 'Husbands and wives' : 'Husband or wife', partners(x).map(([q]) => ref(q) + (stNote(x, q) ? ` (${stNote(x, q)})` : '')))}${rel('Children', children(x).sort(byYr).map(q => ref(q) + (childWord(q, x) ? ` (${childWord(q, x)})` : '')))}${rel('Siblings', siblings(x).sort(byYr).map(ref))}</div></section>`;
  }).join('');
  const T = x => window.__i18n && window.__i18n.t ? window.__i18n.t(x) : x;
  const RTL = BL.rtl ? 'html[dir=rtl] .no{right:auto;left:0}html[dir=rtl] .pg img{float:left;margin:34px 14px 10px 0}html[dir=rtl] .st{border-left:0;border-right:2px solid #d8cdb9;padding-left:0;padding-right:12px}html[dir=rtl] .toc ol{padding-left:0;padding-right:22px}html[dir=rtl] .rt{font-style:normal}' : '';
  const out = `<!DOCTYPE html><html lang="${esc(BL.lang)}" dir="${BL.rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${esc(T(title))}</title><style>
@page{size:A4;margin:18mm 16mm}
html,body{margin:0;background:#fff;color:#2b2722;font:11.5pt/1.5 Georgia,"Source Serif 4","Noto Naskh Arabic","Amiri","Geeza Pro","Segoe UI",Tahoma,serif}
section{break-after:page;page-break-after:always;position:relative}
.cover{height:240mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.cover h1{font-size:34pt;font-weight:600;margin:18px 0 6px;line-height:1.15}
.cover .sub{font-size:14pt;color:#6b6257;margin:0}.cover .sm{font-size:10.5pt;color:#8a8175;margin-top:40px}
.orn{width:120px;height:1px;background:#b9a98e;position:relative}.orn:after{content:"";position:absolute;left:50%;top:-4px;width:8px;height:8px;margin-left:-4px;transform:rotate(45deg);border:1px solid #b9a98e;background:#fff}
.toc h2,.pg h2{font-size:22pt;font-weight:600;margin:0 0 2px}
.toc ol{columns:2;column-gap:28px;padding-left:22px;font-size:10.5pt;margin-top:14px}.toc li{break-inside:avoid}.toc span{color:#8a8175}
.no{position:absolute;right:0;top:0;font:600 10pt Georgia,serif;color:#8a8175;border:1px solid #d8cdb9;border-radius:50%;width:26px;height:26px;display:flex;align-items:center;justify-content:center}
.pg img{float:right;max-width:52mm;max-height:62mm;margin:34px 0 10px 14px;border-radius:4px;border:1px solid #e3dccf}
.rt{color:#6b6257;margin:0 0 14px;font-style:italic}
dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:0 0 14px}dt{color:#8a8175;font-size:10pt}dd{margin:0}
.nt{margin:0 0 14px;white-space:normal}
.st{border-left:2px solid #d8cdb9;padding-left:12px;margin:0 0 12px}.st h4{margin:0 0 2px;font-size:11.5pt}.st p{margin:0}
.rels{clear:both;border-top:1px solid #e3dccf;padding-top:10px;margin-top:10px}.rl h4{margin:8px 0 0;font-size:9.5pt;color:#8a8175;font-weight:400;text-transform:uppercase;letter-spacing:.06em}.rl p{margin:2px 0 0}
.ref{font-size:8pt;color:#8a8175;border:1px solid #d8cdb9;border-radius:8px;padding:0 4px;vertical-align:1px}
.how{font-size:9.5pt;color:#8a8175;margin-top:16px}
@media (max-width:520px){.toc ol{columns:1}}
@media screen{body{max-width:190mm;margin:0 auto;padding:16mm 12mm}section{border-bottom:1px dashed #d8cdb9;padding-bottom:20mm;margin-bottom:16mm}}
${RTL}</style></head><body>
<section class="cover"><div class="orn"></div><h1>${esc(title)}</h1><p class="sub">A family book</p><div class="orn" style="margin-top:22px"></div><p class="sm"><span>${ids.length} ${ids.length === 1 ? 'person' : 'people'}</span> · <span>made ${esc(when0)}</span></p></section>
<section class="toc"><h2>Contents</h2><p class="how">Each person has a numbered page. The small numbers beside a relative's name point to their page.</p><ol>${ids.map(x => `<li>${esc(P.get(x).n)}${yr(P.get(x).b) ? ` <span>${yr(P.get(x).b)}</span>` : ''}</li>`).join('')}</ol></section>
${pages}<script>addEventListener('load',()=>setTimeout(()=>print(),400))<\/script></body></html>`;
  return BL.lang === 'en' ? out : bookTr(out);
}
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'verF') { e.preventDefault(); const nm = (new FormData(f).get('nm') || '').trim(); if (!nm) { $('verErr').textContent = 'Give this version a name, so the family know what it is.'; return; } const before = snapshot(); addVersion(nm); commit(`Saved a version: ${nm}`, before); openG(verHTML(), true); return; }
  if (f.id !== 'bookF') return; e.preventDefault();
  const v = Object.fromEntries(new FormData(f)), id = P.has(v.pid) ? v.pid : ui.root, btn = f.querySelector('[type=submit]');
  const scope = v.sc || 'all', S = P.get(state.start), Z = P.get(state.wife), p = P.get(id);
  const title = scope === 's' && S ? `${first(S)}'s side of the family` : scope === 'z' && Z ? `${first(Z)}'s side of the family` : scope === 'desc' ? `${label(p)} and their descendants` : scope === 'anc' ? `The ancestors of ${label(p)}` : (state.title || 'Our family');
  const html = withPriv(() => { const ids = bookIds(scope, id); return ids.length ? bookHTML(ids, !!v.st, title) : ''; });
  if (!html) { $('bookErr').textContent = 'Nobody with a name is in that choice yet.'; return; }
  bookPreview(html, title); return;
  btn.disabled = true;
  try {
    const dl = await Promise.race([window.claude?.use?.('downloads'), new Promise(r => setTimeout(() => r(null), 8000))]).catch(() => null);
    if (!dl) { $('bookErr').textContent = 'Downloading only works on the published page.'; return; }
    await dl.save({ filename: 'family-book.html', data: html });
    closeG(); toast('The family book has downloaded. Open it to print it or save it as a PDF.', false);
  } catch (x) { $('bookErr').textContent = 'The download did not finish. Try again.'; }
  finally { btn.disabled = false; }
});
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-reset]')) { hlSet = null; hlPath = null; gapOne = null; } }, true);
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; const q = s => t.closest(s); let b;
  if ((b = q('[data-gapk]'))) { gapK = b.dataset.gapk; ui.page = 'gaps'; render(false); $('view').scrollTop = 0; return; }
  if ((b = q('[data-tlside]'))) { tlSide = b.dataset.tlside; render(false); return; }
  if ((b = q('[data-hline]'))) { const [x, y] = b.dataset.hline.split('|'); if (P.has(x) && P.has(y)) showLine(x, y); return; }
  if (q('[data-hlclear]')) { clearLine(); return; }
  if (q('#verB') || q('[data-verlist]')) { openG(verHTML(), true); return; }
  if ((b = q('[data-verask]'))) { verAsk(b.dataset.verask); return; }
  if ((b = q('[data-verto]'))) { restoreVersion(b.dataset.verto); return; }
  if ((b = q('[data-verdel]'))) { const v = (state.snaps || []).find(x => x.id === b.dataset.verdel); if (v) openG(`<h2>Delete \u201c${esc(v.nm)}\u201d?</h2><p>This saved version from ${esc(when(v.t))}, with ${v.n} ${v.n === 1 ? 'person' : 'people'}, will be removed for everyone. The tree itself doesn\u2019t change. You can undo this straight away if you change your mind.</p><div class="acts"><button class="btn danger solid" type="button" data-verdelgo="${v.id}">Delete version</button><button class="btn" type="button" data-verlist="1">Cancel</button></div>`, true); return; }
  if ((b = q('[data-verdelgo]'))) { const v = (state.snaps || []).find(x => x.id === b.dataset.verdelgo); if (v) { const before = snapshot(); state.snaps = state.snaps.filter(x => x !== v); if (!state.snaps.length) delete state.snaps; commit(`Deleted the saved version ${v.nm}`, before); } openG(verHTML(), true); return; }
  if (q('#bookB')) { openBook(); return; }
});
/* households: a picker for the main couples on both sides, then every generation of their descendants under its own heading */
function homesView2() {
  const S = P.get(state.start), Z = P.get(state.wife);
  const groups = [['s', S], ['z', Z]].map(([k, who]) => [who ? first(who) + "'s side" : '', BR[k].map(([n, t, nk]) => { const p = brFind(n, nk); return p ? [p.id, t] : null; }).filter(Boolean)]).filter(g => g[1].length);
  if (!P.has(ui.branch) && groups.length) ui.branch = groups[0][1][0][0];
  const picker = `<div class="hpick">${groups.map(([t, list]) => `<div class="hpg"><span>${esc(t)}</span><div class="chips">${list.map(([id, l]) => `<button class="chip${ui.branch === id ? ' on' : ''}" type="button" data-branch="${id}">${esc(l)}</button>`).join('')}</div></div>`).join('')}</div>`;
  const id = ui.branch, p = P.get(id); if (!p) return `<div class="crumb">Households</div><div class="head"><div><h1>Households</h1></div></div>${picker}${groups.length ? '' : emptyHTML('A household is a couple and their children. Add a husband or wife to someone to start the first one.', 'Add a husband or wife', 'add')}`;
  const ps = partners(id).map(([q]) => P.get(q)).filter(Boolean), title = [p, ...ps.slice(0, 1)].map(label).join(' & ');
  const gens = [], seen = new Set([id]); let fr = [id];
  while (fr.length && gens.length < 12) { const nx = []; for (const x of fr) for (const c of children(x).sort(byYr)) if (!seen.has(c) && P.has(c) && !P.get(c).c) { seen.add(c); nx.push(c); } if (nx.length) gens.push(nx); fr = nx; }
  const total = gens.reduce((s, g) => s + g.length, 0), GN = ['Children', 'Grandchildren', 'Great-grandchildren'];
  const gname = i => GN[i] || 'great-'.repeat(i - 1).replace(/^g/, 'G') + 'grandchildren';
  let h = `<div class="crumb">Households</div><div class="head"><div><h1>${esc(title)}</h1><p>${gens[0] ? gens[0].length : 0} children and ${total} descendants${gens.length ? ` across ${gens.length} generation${gens.length > 1 ? 's' : ''}` : ''}.</p></div><button class="btn pri" type="button" data-showtree="${id}">Show on tree</button></div>${picker}`;
  if (!gens.length) return h + emptyHTML('This household has no children recorded yet. Add the first child to start the family.', 'Add a child', 'add');
  gens.forEach((g, i) => {
    h += `<h2 class="hgen">${gname(i)}<small>${g.length}</small></h2><table class="hh"><thead><tr><th>Name</th>${i ? '<th class="hide">Child of</th>' : ''}<th>Husband or wife</th><th class="num">Descendants</th></tr></thead><tbody>`;
    for (const k of g) {
      const K = P.get(k), pr = partners(k).map(([q]) => `<span data-qa-id="${q}">${esc(label(P.get(q)))}</span>` + (stNote(k, q) ? ', ' + stNote(k, q) : '')).join('; ');
      h += `<tr data-id="${k}" class="${ui.sel === k ? 'on' : ''}"><td class="n">${esc(label(K))}${yr(K.b) ? ` <small style="color:var(--mute);font:12px Inter,sans-serif">${yr(K.b)}</small>` : ''}</td>${i ? `<td class="hide" style="color:var(--mute)">${(parents(k).map(q => `<span data-qa-id="${q}">${esc(first(P.get(q)))}</span>`).join(' & ') || 'Not recorded')}</td>` : ''}<td>${pr || '<span style="color:var(--mute)">None recorded</span>'}</td><td class="num">${desc(k)}</td></tr>`;
    }
    h += `</tbody></table>`;
  });
  return h;
}
/* households: pick any number of families, each starting from its oldest couple, shown side by side in columns, with a sub-column for each child's branch */
var hSel = null; try { hSel = JSON.parse(localStorage.getItem('family-archive-homes') || 'null'); } catch (e) {}
function coupleKids(cp) { return children(cp[0]).filter(k => cp.length < 2 || parents(k).includes(cp[1])).filter(k => P.has(k) && !P.get(k).c).sort(byYr); }
function coupleName(cp) { const ns = cp.map(x => P.get(x)).filter(q => q && !q.u && !q.c).map(label); if (ns.length) return ns.join(' & '); const k = coupleKids(cp)[0]; return k ? 'Parents of ' + label(P.get(k)) : 'Unnamed couple'; }
function topCouplesOf(root) {
  if (!P.has(root)) return []; const A = ancMap(root), seen = new Set(), out = [];
  for (const [a, up] of A) { if (seen.has(a) || parents(a).length) continue; const mate = partners(a).map(([q]) => q).find(q => A.has(q) && !parents(q).length); const cp = mate ? [a, mate] : [a]; cp.forEach(x => seen.add(x)); if (coupleKids(cp).length) out.push({ cp, up: Math.max(up, mate ? A.get(mate) : 0) }); }
  return out.sort((x, y) => y.up - x.up || byYr(x.cp[0], y.cp[0])).map(o => o.cp);
}
function homeGroups() {
  const S = P.get(state.start), Z = P.get(state.wife), used = new Set(), groups = [];
  for (const who of [S, Z]) { if (!who) continue; const cps = topCouplesOf(who.id); cps.forEach(cp => cp.forEach(x => used.add(x))); if (cps.length) groups.push([first(who) + "'s side", cps]); }
  const other = [];
  for (const p of state.people) { if (used.has(p.id) || p.c || parents(p.id).length) continue; const mate = partners(p.id).map(([q]) => q).find(q => !used.has(q) && !parents(q).length); const cp = mate ? [p.id, mate] : [p.id]; cp.forEach(x => used.add(x)); const n = coupleKids(cp).reduce((s, k) => s + 1 + desc(k), 0); if (n >= 2 && !cp.every(x => P.get(x).u)) other.push([cp, n]); }
  other.sort((a, b) => b[1] - a[1]);
  return { groups, other: other.map(o => o[0]) };
}
function homesView3() {
  const { groups, other } = homeGroups(), key = cp => cp.join('+'), all = [...groups.flatMap(g => g[1]), ...other], byKey = new Map(all.map(cp => [key(cp), cp]));
  if (!Array.isArray(hSel)) hSel = groups.length ? [key(groups[0][1][0])] : [];
  const sel = hSel.filter(k => byKey.has(k)).map(k => byKey.get(k));
  const chip = cp => `<button class="chip${hSel.includes(key(cp)) ? ' on' : ''}" type="button" data-hsel="${key(cp)}" aria-pressed="${hSel.includes(key(cp))}">${esc(coupleName(cp))}</button>`;
  let h = `<div class="crumb">Households</div><div class="head"><div><h1>Households</h1><p>Each family starts from its oldest couple. Pick as many as you like to see them side by side.</p></div>${sel.length ? '<button class="btn" type="button" data-hclear="1">Clear selection</button>' : ''}</div>
  <div class="hpick">${groups.map(([t, cps]) => `<div class="hpg"><span>${esc(t)}, oldest first</span><div class="chips">${cps.map(chip).join('')}</div></div>`).join('')}</div>
  ${other.length ? `<details class="hmore"><summary>Other families (${other.length})</summary><div class="chips">${other.map(chip).join('')}</div></details>` : ''}`;
  if (!sel.length) return h + (groups.length ? emptyHTML('A household is a couple and their children. Pick a family above to see it.', 'Show the first household', 'hfirst') : emptyHTML('A household is a couple and their children. Add a husband or wife to someone to start the first one.', 'Add a husband or wife', 'add'));
  const GN = ['Children', 'Grandchildren', 'Great-grandchildren'], gname = i => GN[i] || 'great-'.repeat(i - 1).replace(/^g/, 'G') + 'grandchildren';
  const who = (k, kids) => { const K = P.get(k), pr = partners(k).map(([q]) => label(P.get(q)) + (stNote(k, q) ? ` (${stNote(k, q)})` : '')).join(', '); return `<button type="button" class="hp${ui.sel === k ? ' on' : ''}" data-go="${k}"><b>${esc(label(K))}${yr(K.b) ? ` <small>${yr(K.b)}</small>` : ''}</b>${pr ? `<span>m. ${esc(pr)}</span>` : ''}${kids ? `<span>Child of ${esc(parents(k).map(q => first(P.get(q))).join(' & '))}</span>` : ''}</button>`; };
  h += `<div class="hcols">` + sel.map(cp => {
    const kids = coupleKids(cp), tot = kids.reduce((s, k) => s + 1 + desc(k), 0);
    const subs = kids.map(k => {
      const gens = []; let fr = [k]; const seen = new Set([k]);
      while (fr.length && gens.length < 10) { const nx = []; for (const x of fr) for (const c of children(x).sort(byYr)) if (!seen.has(c) && P.has(c) && !P.get(c).c) { seen.add(c); nx.push(c); } if (nx.length) gens.push(nx); fr = nx; }
      return `<div class="hsub">${who(k, false)}${gens.map((g, i) => `<h4>${gname(i + 1)} <small>${g.length}</small></h4>${g.map(x => who(x, true)).join('')}`).join('')}</div>`;
    }).join('');
    return `<section class="hcol"><header><div><h2>${esc(coupleName(cp))}</h2><p>${kids.length} ${kids.length === 1 ? 'child' : 'children'} · ${tot} descendants</p></div><div class="acts" style="margin:0"><button class="btn" type="button" data-showtree="${cp[0]}">Show on tree</button><button class="btn ghost" type="button" data-hsel="${key(cp)}" aria-label="Remove this column">✕</button></div></header><h3 class="hk">Children</h3><div class="hsubs">${subs}</div></section>`;
  }).join('') + `</div>`;
  return h;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-hsel],[data-hclear]'); if (!b) return;
  if (!Array.isArray(hSel)) hSel = [];
  if (b.dataset.hclear) hSel = []; else { const k = b.dataset.hsel, i = hSel.indexOf(k); if (i >= 0) hSel.splice(i, 1); else hSel.push(k); }
  try { localStorage.setItem('family-archive-homes', JSON.stringify(hSel)); } catch (x) {}
  const sc = $('view').scrollTop, hx = document.querySelector('.hmore')?.open; render(false); $('view').scrollTop = sc; if (hx && document.querySelector('.hmore')) document.querySelector('.hmore').open = true;
});
/* ===== third batch: more details (names, life, contact, custom fields, marriages, twins, friends and pets), look settings, line styles, tree direction, separate up and down distances, blood relatives only, all families, file library ===== */
var LOOK = null, filesSort = 'date';
function look() { if (!LOOK) { LOOK = { bw: 170, tz: 1, dead: 'normal', sur: 'cur', ord: 'as', dir: 'down', blood: 0, lines: {} }; try { Object.assign(LOOK, JSON.parse(localStorage.getItem('family-archive-look') || '{}')); } catch (e) {} } return LOOK; }
function saveLook() { try { localStorage.setItem('family-archive-look', JSON.stringify(look())); } catch (e) {} }
function dirUp() { return look().dir === 'up'; }
function bloodOnly() { return !!look().blood; }
function VU() { return VIEW.u == null ? VIEW.v : VIEW.u; }
/* names: birth surname shown in place of the current one when chosen in Settings */
/* names from every culture (Dec 11): family name p.sn (when it is not the last word), naming custom p.nc ('' given name first, 'ff' family name first, 'ns' no fixed family name),
   name in original script p.os, patronymic or lineage p.pat, clan or tribe p.cl. Settings > Tree > Name order = look().ord (as written | gf given first | ff family first). */
function nameParts(p) {
  const w = String(p.n || '').trim().split(/\s+/).filter(Boolean), no = { w, i: -1, len: 0, extra: '' };
  if (!w.length || p.nc === 'ns') return no;
  if (p.sn) { const s = String(p.sn).trim().split(/\s+/).filter(Boolean), lw = w.map(x => x.toLowerCase()), ls = s.map(x => x.toLowerCase());
    if (s.length) { for (let i = 0; i + ls.length <= lw.length; i++) if (ls.every((x, j) => lw[i + j] === x)) return { w, i, len: ls.length, extra: '' }; return { w, i: -1, len: 0, extra: s.join(' ') }; } }
  if (w.length < 2) return no;
  return p.nc === 'ff' ? { w, i: 0, len: 1, extra: '' } : { w, i: w.length - 1, len: 1, extra: '' };
}
function givenOf(p) { const { w, i, len } = nameParts(p); return (i >= 0 ? [...w.slice(0, i), ...w.slice(i + len)] : w).join(' '); }
function famNameOf(p) { const { w, i, len, extra } = nameParts(p); return i >= 0 ? w.slice(i, i + len).join(' ') : extra; }
function dispName(p) {
  const { w, i, len, extra } = nameParts(p), o = look().ord || 'as', giv = givenOf(p);
  let fam = i >= 0 ? w.slice(i, i + len).join(' ') : extra;
  if (look().sur === 'birth' && p.bs && p.nc !== 'ns') fam = p.bs;
  if (!fam) return giv || String(p.n || '');
  if (o === 'ff') return giv ? fam + ' ' + giv : fam;
  if (o === 'gf') return giv ? giv + ' ' + fam : fam;
  if (i >= 0) { const ww = [...w]; ww.splice(i, len, fam); return ww.join(' '); }
  return fam === extra ? giv : (giv ? giv + ' ' + fam : fam);
}
/* the writing system of a name, for lang="und-Xxxx" (right fonts) and GEDCOM 7 TRAN */
function scriptOf(s) { const t = String(s || '');
  return /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(t) ? 'Arab' : /[֐-׿]/.test(t) ? 'Hebr' : /[ऀ-ॿ]/.test(t) ? 'Deva' : /[ঀ-৿]/.test(t) ? 'Beng' : /[਀-੿]/.test(t) ? 'Guru' : /[઀-૿]/.test(t) ? 'Gujr' : /[஀-௿]/.test(t) ? 'Taml' : /[ఀ-౿]/.test(t) ? 'Telu' : /[ಀ-೿]/.test(t) ? 'Knda' : /[ഀ-ൿ]/.test(t) ? 'Mlym' : /[඀-෿]/.test(t) ? 'Sinh' : /[฀-๿]/.test(t) ? 'Thai' : /[က-႟]/.test(t) ? 'Mymr' : /[ሀ-፿]/.test(t) ? 'Ethi' : /[가-힯ᄀ-ᇿ]/.test(t) ? 'Kore' : /[぀-ヿ]/.test(t) ? 'Jpan' : /[一-鿿㐀-䶿]/.test(t) ? 'Hani' : /[Ѐ-ӿ]/.test(t) ? 'Cyrl' : /[Ͱ-Ͽ]/.test(t) ? 'Grek' : /[԰-֏]/.test(t) ? 'Armn' : /[Ⴀ-ჿ]/.test(t) ? 'Geor' : ''; }
function nameExtra(p) { if (!p || p.u || p.c) return ''; const os = p.os ? `<p class="dos" data-i18n-skip><bdi dir="auto" lang="und-${scriptOf(p.os) || 'Zyyy'}">${esc(p.os)}</bdi></p>` : '', x = [p.pat, p.lq, p.ku, p.ni, p.cl].filter(Boolean).map(esc).join(' · '); return os + (x ? `<p class="dnx" data-i18n-skip>${x}</p>` : ''); }
var NCS = [['', 'Given name first, family name last'], ['ff', 'Family name first'], ['ns', 'No fixed family name']];
function ncName(k) { const m = NCS.find(x => x[0] === (k || '')); return m && k ? m[1] : ''; }
function ncSel(p) { return `<label>Naming custom<select name="nc">${NCS.map(([v, t]) => `<option value="${v}"${(p.nc || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label><p class="xnote" style="margin:-4px 0 10px">Family name first: as in Chinese, Korean, Japanese, Vietnamese or Hungarian names. No fixed family name: a single name, or a name made of father's and grandfather's names.</p>`; }
/* patronymic: filled from the father's line on request (ibn/bint chains up to three generations, or one-word forms) */
var PATS = [['ar', 'ibn / bint'], ['ms', 'bin / binti'], ['en', 'son of / daughter of'], ['he', 'ben / bat'], ['ru', '-ovich / -ovna'], ['is', '-son / -dóttir']];
function patFld(p) { return fld('pat', 'Patronymic or lineage', p.pat, 'For example ibn … ibn …') + (p.f && P.has(p.f) && !P.get(p.f).u ? `<div class="patb"><span>Fill from the father's line:</span>${PATS.map(([k, t]) => `<button type="button" class="lnk" data-patb="${k}" data-id="${p.id}">${t}</button>`).join('')}</div>` : ''); }
function patBuild(id, k) {
  const p = P.get(id); if (!p) return ''; const fem = p.s === 'F', chain = []; let x = p;
  while (x && x.f && P.has(x.f) && chain.length < 3) { const fa = P.get(x.f); if (fa.u || fa.c) break; chain.push(fa); x = fa; }
  if (!chain.length) return '';
  const g = q => givenOf(q).split(' ')[0] || first(q);
  if (k === 'ru') { const n = g(chain[0]), b = n.replace(/[aeiouy]$/i, ''); return /a$/i.test(n) ? b + (fem ? 'ichna' : 'ich') : b + (/[iy]$/i.test(n) ? (fem ? 'evna' : 'evich') : (fem ? 'ovna' : 'ovich')); }
  if (k === 'is') { const n = g(chain[0]); return n + (/s$/i.test(n) ? '' : 's') + (fem ? 'dóttir' : 'son'); }
  const W = { ar: ['ibn', 'bint'], ms: ['bin', 'binti'], en: ['son of', 'daughter of'], he: ['ben', 'bat'] }[k]; if (!W) return '';
  return chain.slice(0, k === 'ms' || k === 'he' ? 1 : 3).map((q, i) => (i === 0 && fem ? W[1] : W[0]) + ' ' + g(q)).join(' ');
}
function fireInput(i) { i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-patb]'); if (!b) return; e.preventDefault(); const f = b.closest('form'), i = f && f.querySelector('[name=pat]'); if (!i) return; const v = patBuild(b.dataset.id, b.dataset.patb); if (!v) { toast('No father recorded yet', false); return; } i.value = v; fireInput(i); });
/* a new child's surname: father's, mother's or both, in either order (nothing is added unless asked) */
function surChips() { return `<div class="patb" data-surc="1"><span>Add a surname:</span><button type="button" class="lnk" data-surp="f">Father's</button><button type="button" class="lnk" data-surp="m">Mother's</button><button type="button" class="lnk" data-surp="fm">Both, father's first</button><button type="button" class="lnk" data-surp="mf">Both, mother's first</button></div>`; }
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-surp]'); if (!b) return; e.preventDefault();
  const f = b.closest('form'), i = f && f.querySelector('[name=n]'), c = f && P.get(f.dataset.child); if (!i || !c) return;
  const o = f.querySelector('[name=o]'), oP = o && o.value && P.get(o.value), cIsMom = c.s === 'F' || (c.s !== 'M' && oP && oP.s === 'M');
  const fa = cIsMom ? oP : c, mo = cIsMom ? c : oP, fs = fa ? famNameOf(fa) : '', ms = mo ? (mo.bs || famNameOf(mo)) : '';
  const k = b.dataset.surp, want = k === 'f' ? [fs] : k === 'm' ? [ms] : k === 'fm' ? [fs, ms] : [ms, fs];
  if (/f/.test(k) && !fs) { toast('No surname recorded for the father', false); return; }
  if (/m/.test(k) && !ms) { toast('No surname recorded for the mother', false); return; }
  let base = i.value.trim(); const prev = i.dataset.sadd; if (prev && base.endsWith(' ' + prev)) base = base.slice(0, -prev.length - 1).trim(); else if (prev && base === prev) base = '';
  const add = want.join(' '); i.dataset.sadd = add; i.value = (base ? base + ' ' : '') + add; fireInput(i); i.focus();
});
/* GEDCOM name: the family name between slashes wherever it sits ("/Family/ Given" for family-name-first) */
function gedName(p) { if (p.u || p.c) return '//'; const { w, i, len, extra } = nameParts(p); if (!w.length) return '//'; if (i >= 0) return [...w.slice(0, i), '/' + w.slice(i, i + len).join(' ') + '/', ...w.slice(i + len)].join(' '); return w.join(' ') + ' /' + (extra || '') + '/'; }
/* reading a GEDCOM name back: family name position, and the original-script name when the main one is not in Latin letters */
function gedNameIn(o, raw, tr) {
  const m = String(raw || '').match(/\/([^/]*)\//), sur = m ? m[1].trim().replace(/\s+/g, ' ') : '';
  if (sur) { const before = raw.slice(0, m.index).trim(), after = raw.slice(m.index + m[0].length).trim(); if (!before && after) { o.nc = 'ff'; if (/\s/.test(sur)) o.sn = sur; } else if (after || /\s/.test(sur)) o.sn = sur; }
  if (tr && scriptOf(o.n) && !scriptOf(tr)) { o.os = o.n; o.n = tr.replace(/\//g, ' ').replace(/\s+/g, ' ').trim(); delete o.sn; delete o.nc; }
  else if (tr && scriptOf(tr) && !o.os) o.os = tr.replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
}
/* exact kin words: father's side and mother's side, older and younger. Many languages have a separate word for each
   (for example Arabic, Urdu, Hindi, Chinese, Korean, Turkish); i18n dictionaries translate each English phrase to that word */
function kinExact(a, b) {
  if (a === b || !P.has(a) || !P.has(b)) return '';
  const L = bloodLink(a, b); if (!L) return '';
  const c = bloodChain(a, b); if (!c || c.length !== L.up + L.down + 1) return '';
  const S = id => (P.get(id) || {}).s, M = id => S(id) === 'M', sx = id => S(id) === 'M' || S(id) === 'F';
  const pr = id => M(id) ? 'father' : 'mother', ch = id => M(id) ? 'son' : 'daughter', sb = id => M(id) ? 'brother' : 'sister';
  const g = (m, f) => M(b) ? m : f, Y = id => +yr(P.get(id).b) || 0, { up, down } = L;
  if (!sx(b)) return '';
  if (up === 2 && down === 0) return sx(c[1]) ? `${g('grandfather', 'grandmother')} (${pr(c[1])}'s ${g('father', 'mother')})` : '';
  if (up === 0 && down === 2) return sx(c[1]) ? `${g('grandson', 'granddaughter')} (${ch(c[1])}'s ${g('son', 'daughter')})` : '';
  if (up === 1 && down === 1) { const pa = parents(a), pb = parents(b); if (pa.length < 2 || pb.length < 2 || pa.some(x => !pb.includes(x)) || twinsOf(a).includes(b)) return ''; const ya = Y(a), yb = Y(b); return ya && yb && ya !== yb ? (yb < ya ? 'older ' : 'younger ') + g('brother', 'sister') : ''; }
  if (up === 2 && down === 1) { if (!sx(c[1])) return ''; let t = ''; if (M(c[1]) && M(b)) { const yp = Y(c[1]), yb = Y(b); t = yp && yb && yp !== yb ? (yb < yp ? 'older ' : 'younger ') : ''; } return `${g('uncle', 'aunt')} (${pr(c[1])}'s ${t}${g('brother', 'sister')})`; }
  if (up === 1 && down === 2) return sx(c[2]) ? `${g('nephew', 'niece')} (${sb(c[2])}'s ${g('son', 'daughter')})` : '';
  if (up === 2 && down === 2) return sx(c[1]) && sx(c[3]) ? `cousin (${pr(c[1])}'s ${sb(c[3])}'s ${g('son', 'daughter')})` : '';
  return '';
}
/* in-laws with the same detail: a = me, s = my partner, b = their parent or sibling */
function inLawExact(s, b) { const S = P.get(s), B = P.get(b); if (!S || !B || !/^[MF]$/.test(S.s || '') || !/^[MF]$/.test(B.s || '')) return ''; const sp = S.s === 'M' ? 'husband' : 'wife', m = B.s === 'M';
  if (parents(s).includes(b)) return `${m ? 'father' : 'mother'}-in-law (${sp}'s ${m ? 'father' : 'mother'})`;
  if (siblings(s).includes(b)) return `${m ? 'brother' : 'sister'}-in-law (${sp}'s ${m ? 'brother' : 'sister'})`; return ''; }
/* b is the partner of s, who is my child or sibling */
function spouseOfKinExact(a, s, b) { const S = P.get(s), B = P.get(b); if (!S || !B || !/^[MF]$/.test(S.s || '') || !/^[MF]$/.test(B.s || '') || S.s === B.s) return ''; const m = S.s === 'M';
  if (parents(s).includes(a)) return m ? "daughter-in-law (son's wife)" : "son-in-law (daughter's husband)";
  if (siblings(a).includes(s)) return m ? "sister-in-law (brother's wife)" : "brother-in-law (sister's husband)"; return ''; }
function fullTitle(p) { return [p.ti, label(p), p.sx].filter(Boolean).join(' '); }
/* extra person fields */
var XF = [
  ['Names', [['ti', 'Title', 'For example Dr, Syed, Haji'], ['mn', 'Middle name', ''], ['sx', 'Suffix', 'For example Jr'], ['sn', 'Family name', 'Only if it is not the last word of the name'], ['nc', 'Naming custom', ''], ['os', 'Name in original script', 'For example in Arabic, Urdu, Chinese or Hindi letters'], ['pat', 'Patronymic or lineage', ''], ['cl', 'Clan, tribe or house', ''], ['bs', 'Birth surname', 'Surname at birth, if it changed'], ['lq', 'Laqab (epithet)', 'For example al-Rashid, Salah al-Din'], ['ku', 'Kunya (Abu / Umm name)', 'For example Abu Ahmad, Umm Khalid'], ['ni', 'Nisba (place or family)', 'For example al-Baghdadi, al-Tamimi']]],
  ['Life', [['job', 'Job', ''], ['co', 'Company or workplace', ''], ['it', 'Interests', 'Hobbies, causes, what they love'], ['bio', 'Short bio', ''], ['bd', 'Burial date', ''], ['bp', 'Burial place', ''], ['cd', 'Cause of death', '']]],
  ['Contact', [['em', 'Email', ''], ['ph', 'Phone', ''], ['adr', 'Address', ''], ['ws', 'Website', '']]]
];
function xKeys() { return XF.flatMap(g => g[1].map(f => f[0])); }
function famOf(a, b) { return state.fams.find(f => f.p.includes(a) && f.p.includes(b)); }
/* marriage status of a couple: fam.st (absent = married). Old trees only have x=1 (separated), so that still reads as separated.
   Separated, divorced and annulled also set x=1, so everything that treats x as 'the couple split up' keeps working. */
function mstList() { return [['mar', 'Married'], ['civ', 'Civil partnership'], ['rel', 'Religious marriage only'], ['cus', 'Customary marriage'], ['eng', 'Engaged'], ['par', 'Partners, not married'], ['sep', 'Separated'], ['div', 'Divorced'], ['ann', 'Annulled'], ['wid', 'Widowed'], ['unk', 'Not known']]; }
function famSt(f) { if (!f) return 'mar'; if (f.st && mstList().some(m => m[0] === f.st)) return f.st; return f.x ? 'sep' : 'mar'; }
function stOf(a, b) { return famSt(famOf(a, b)); }
function stEnded(k) { return k === 'sep' || k === 'div' || k === 'ann'; }
function stName(k) { return (mstList().find(m => m[0] === k) || mstList()[0])[1]; }
function stNote(a, b) { const k = stOf(a, b); return k === 'mar' || k === 'unk' ? '' : k === 'par' ? 'partners' : stName(k).toLowerCase(); }
function stCls(k) { return k === 'eng' || k === 'par' ? 'cpl unm' : k === 'sep' ? 'cpl sep' : k === 'div' || k === 'ann' ? 'cpl divd' : k === 'wid' ? 'cpl wid' : 'mar'; }
function setSt(fm, k) { if (!k || k === 'mar') delete fm.st; else fm.st = k; if (stEnded(k)) fm.x = 1; else delete fm.x; }
function stUsed(cls) { return state.fams.some(f => f.p.filter(x => P.has(x)).length > 1 && stCls(famSt(f)).split(' ').includes(cls)); }
function stPick(a, b) { const k = stOf(a, b); return `<select class="mst" data-mst="1" data-a="${a}" data-b="${b}" aria-label="Marriage status with ${esc(label(P.get(b)))}" title="Marriage status">${mstList().map(([v, t]) => `<option value="${v}"${v === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`; }
function stCounts() { const n = {}; for (const f of state.fams) { if (f.p.filter(x => P.has(x) && !P.get(x).u && !P.get(x).c).length < 2) continue; const k = famSt(f); n[k] = (n[k] || 0) + 1; } const parts = mstList().filter(([k]) => n[k]).map(([k, t]) => `${n[k]} ${k === 'par' ? 'partners, not married' : t.toLowerCase()}`); return parts.length > 1 || (parts.length && !n.mar) ? `<p class="snote">${parts.join(' · ')}</p>` : ''; }
document.addEventListener('change', e => { const s = e.target; if (!s || !s.dataset || !s.dataset.mst) return; const a = s.dataset.a, b = s.dataset.b; if (!P.has(a) || !P.has(b)) return; const before = snapshot(); let fm = famOf(a, b); if (!fm) { fm = { p: [a, b], k: [] }; state.fams.push(fm); } setSt(fm, s.value); if (snapshot() === before) return; commit(`${label(P.get(a))} and ${label(P.get(b))}: ${stName(s.value)}`, before); if (P.has(a)) openDrawer(a, 'view', undefined, true); });
/* birth order: brothers and sisters from eldest to youngest by birth date (anyone without a birth date is left out) */
function sibDate(p) { const B = p && !p.u && p.b ? dParts(p.b) : null; return B ? { y: B.y, m: B.m, d: B.d, k: B.y * 372 + (B.m == null ? 0 : B.m) * 31 + (B.d || 0) } : null; }
function sibTogether(a, b) { return (P.get(a.id).tw || []).includes(b.id) || (P.get(b.id).tw || []).includes(a.id) || (a.B.m != null && a.B.d && a.B.k === b.B.k); }
function sibGap(a, b) {
  if (sibTogether(a, b)) return 'born together';
  const A = a.B, Z = b.B;
  if (A.m != null && Z.m != null) {
    if (A.d && Z.d) { const dd = Math.round((Date.UTC(Z.y, Z.m, Z.d) - Date.UTC(A.y, A.m, A.d)) / 864e5); if (dd < 45) return dd + (dd === 1 ? ' day' : ' days'); }
    const mo = (Z.y - A.y) * 12 + Z.m - A.m; if (mo < 1) return 'same month'; if (mo < 24) return mo + ' months';
    const y = Math.round(mo / 12); return y + ' yrs';
  }
  const y = Z.y - A.y; return y === 0 ? 'same year' : y + (y === 1 ? ' yr' : ' yrs');
}
function sibOrder(id) {
  const p = P.get(id); if (!p || p.u) return null;
  const all = [id, ...siblings(id)].filter(q => P.has(q) && !P.get(q).u);
  const list = all.map(q => ({ id: q, B: sibDate(P.get(q)) })).filter(x => x.B);
  if (list.length < 2 || !list.some(x => x.id === id)) return null;
  list.sort((a, b) => a.B.k - b.B.k);
  list.forEach((x, i) => { x.r = i && sibTogether(list[i - 1], x) ? list[i - 1].r : i + 1; });
  const me = list.find(x => x.id === id), n = list.length, twin = list.some(x => x !== me && x.r === me.r);
  const ord = v => { const t = v % 100, s = ['th', 'st', 'nd', 'rd'][t >= 11 && t <= 13 ? 0 : v % 10 < 4 ? v % 10 : 0]; return v + s; };
  return { list, me, n, twin, text: ord(me.r) + ' of ' + n, tag: me.r === 1 ? 'eldest' : me.r === n && !twin ? 'youngest' : '', skipped: all.length - n, ord };
}
function boChip(id) { const o = sibOrder(id); return o ? `<span class="bo" title="${o.text} children, by birth date${o.twin ? ' (a twin)' : ''}">${o.me.r}</span>` : ''; }
function birthOrderHTML(id) {
  const o = sibOrder(id); if (!o) return '';
  const rows = o.list.map((x, i) => `<button type="button" data-go="${x.id}"${x.id === id ? ' class="bo-me" aria-current="true"' : ''}><span>${esc(label(P.get(x.id)))}</span><small>${i ? esc(sibGap(o.list[i - 1], x)) + ' after' : 'eldest'}</small></button>`).join('');
  return `<h3>Birth order</h3><p style="margin:4px 0 6px">${o.text} children${o.tag ? ' · ' + o.tag : ''}${o.twin ? ' · twin' : ''}</p>${rows}${o.skipped ? `<p style="color:var(--mute);margin:4px 0;font-size:13px">${o.skipped} without a birth date left out.</p>` : ''}`;
}
function twinsOf(id) { const p = P.get(id); return (p && p.tw || []).filter(x => P.has(x)); }
function friendsOf(id) { const p = P.get(id); return (p && p.fr || []).filter(x => P.has(x)); }
function moreFields(p) {
  const sec = (t, body, open) => `<details class="xsec"${open ? ' open' : ''}><summary>${t}</summary>${body}</details>`;
  let h = XF.map(([t, fs]) => sec(t, fs.map(([k, l, ph]) => k === 'nc' ? ncSel(p) : k === 'pat' ? patFld(p) : k === 'os' ? fld(k, l, p[k], ph).replace('<input ', '<input dir="auto" ') : k === 'bio' ? `<label>${l}<textarea name="bio" placeholder="A few lines about their life">${esc(p.bio || '')}</textarea></label>` : fld(k, l, p[k], ph)).join(''), fs.some(f => p[f[0]]))).join('');
  const cf = (state.cf || []).filter(Boolean);
  h += sec('Custom fields', (cf.length ? cf.map((n, i) => fld('cx' + i, esc(n), (p.cx || {})[n], '')).join('') : `<p class="xnote">No custom fields yet.</p>`) + `<button type="button" class="lnk" data-cfedit="1">Name your own fields</button>`, cf.some(n => (p.cx || {})[n]));
  const ms = partners(p.id).filter(([q]) => P.has(q) && !P.get(q).c);
  if (ms.length) h += sec('Marriages', `<p class="xnote">To set married, divorced, widowed and so on, use the box beside their name under Partner.</p>` + ms.map(([q]) => { const f = famOf(p.id, q) || {}; return `<fieldset class="xmar"><legend>With ${esc(label(P.get(q)))}</legend>${fld('md_' + q, 'Married on', f.md, 'For example 12 June 1985')}${fld('mp_' + q, 'Where', f.mp, '')}${fld('xd_' + q, 'Separated or divorced on', f.xd, 'Leave empty if still together')}</fieldset>`; }).join(''), ms.some(([q]) => { const f = famOf(p.id, q); return f && (f.md || f.mp || f.xd); }));
  const sibs = siblings(p.id).filter(x => P.has(x) && !P.get(x).u);
  if (sibs.length) h += sec('Twins or triplets', `<p class="xnote">Tick siblings born at the same time. Their lines join on the tree.</p>` + sibs.map(x => `<label class="chk"><input type="checkbox" name="tw" value="${x}"${twinsOf(p.id).includes(x) ? ' checked' : ''}> ${esc(label(P.get(x)))}</label>`).join(''), twinsOf(p.id).length);
  return h;
}
function saveMore(p, v, f) {
  const fd = new FormData(f), cf = (state.cf || []).filter(Boolean);
  if (cf.length) { const cx = {}; cf.forEach((n, i) => { const x = (v['cx' + i] || '').trim(); if (x) cx[n] = x; }); for (const [k, x] of Object.entries(p.cx || {})) if (!cf.includes(k)) cx[k] = x; if (Object.keys(cx).length) p.cx = cx; else delete p.cx; }
  for (const [q] of partners(p.id)) { if (!('md_' + q in v)) continue; let fm = famOf(p.id, q); const md = (v['md_' + q] || '').trim(), mp = (v['mp_' + q] || '').trim(), xd = (v['xd_' + q] || '').trim(); if (!fm && (md || mp || xd)) { fm = { p: [p.id, q], k: [] }; state.fams.push(fm); } if (!fm) continue; for (const [k, x] of [['md', md], ['mp', mp], ['xd', xd]]) { if (x) fm[k] = x; else delete fm[k]; } if (xd && !stEnded(famSt(fm)) && famSt(fm) !== 'wid') setSt(fm, 'sep'); }
  document.querySelectorAll('select[data-mst]').forEach(sl => { sl.value = stOf(sl.dataset.a, sl.dataset.b); });
  if (f.querySelector('[name=tw]')) { const tw = fd.getAll('tw').filter(x => P.has(x)), old = twinsOf(p.id); for (const x of old) if (!tw.includes(x)) { const o = P.get(x); o.tw = (o.tw || []).filter(y => y !== p.id); if (!o.tw.length) delete o.tw; } for (const x of tw) { const o = P.get(x); o.tw = [...new Set([...(o.tw || []), p.id])]; } if (tw.length) p.tw = tw; else delete p.tw; }
  if (!f.querySelector('[name=frn]')) return; /* friends and pets are no longer edited here (Dec 11); keep any saved links */
  const keepF = fd.getAll('frk'), old = friendsOf(p.id);
  for (const x of old) if (!keepF.includes(x)) { const o = P.get(x); o.fr = (o.fr || []).filter(y => y !== p.id); if (!o.fr.length) delete o.fr; }
  let fr = old.filter(x => keepF.includes(x));
  const nn = (v.frn || '').trim();
  if (nn) { let o = state.people.find(q => !q.u && !q.c && q.id !== p.id && (q.n || '').toLowerCase() === nn.toLowerCase()); if (!o) { o = { id: 'N' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: nn, sd: p.sd }; const pt = (v.frp || '').trim(); if (pt) o.pt = pt; state.people.push(o); P.set(o.id, o); } fr.push(o.id); o.fr = [...new Set([...(o.fr || []), p.id])]; }
  fr = [...new Set(fr)]; if (fr.length) p.fr = fr; else delete p.fr;
}
function moreFacts(p) {
  const fact = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  let h = XF.map(([, fs]) => fs.map(([k, l]) => k === 'nc' ? fact(l, ncName(p.nc)) : k === 'os' && p.os ? `<dt>${l}</dt><dd dir="auto" data-i18n-skip>${esc(p.os)}</dd>` : k === 'ws' && p.ws && /^https?:\/\//i.test(p.ws) ? `<dt>${l}</dt><dd><a href="${esc(p.ws)}" target="_blank" rel="noopener">${esc(p.ws)}</a></dd>` : k === 'em' && p.em ? `<dt>${l}</dt><dd><a href="mailto:${esc(p.em)}">${esc(p.em)}</a></dd>` : fact(l, p[k])).join('')).join('');
  for (const [n, x] of Object.entries(p.cx || {})) h += fact(n, x);
  for (const [q] of partners(p.id)) { const f = famOf(p.id, q); if (f && (f.md || f.mp)) h += fact('Married', `${first(P.get(q))}${f.md ? ', ' + f.md : ''}${f.mp ? ', ' + f.mp : ''}`); if (f && famSt(f) !== 'mar' && famSt(f) !== 'unk') h += fact('Status', `${stName(famSt(f))}, ${first(P.get(q))}`); if (f && f.xd) h += fact(stEnded(famSt(f)) ? stName(famSt(f)) : 'Separated', `${first(P.get(q))}, ${f.xd}`); }
  if (twinsOf(p.id).length) h += fact(twinsOf(p.id).length > 1 ? 'Born with' : 'Twin of', twinsOf(p.id).map(x => label(P.get(x))).join(', '));
  return h;
}
function friendsHTML(id) { const fr = []; /* friends and pets hidden (Dec 11) */ return fr.length ? `<h3>Friends and pets</h3>` + fr.map(x => { const r = P.get(x); return relRow(id, x, 'friend', `<button type="button" data-go="${x}"><span>${esc(label(r))}${r.pt ? ` <small>${esc(r.pt)}</small>` : ''}</span><small>${yearOf(r)}</small></button>`); }).join('') : ''; }
/* custom field names, kept with the tree so everyone sees the same fields */
function cfDialog() { const cf = state.cf || []; openG(`<h2>Your own fields</h2><p>Up to nine extra fields for everyone, such as Village or Profession. Leave a box empty to remove that field.</p><form class="ed" id="cfF" data-own="1" novalidate>${Array.from({ length: 9 }, (_, i) => `<label>Field ${i + 1}<input type="text" name="c${i}" value="${esc(cf[i] || '')}"></label>`).join('')}<div class="acts"><button class="btn pri" type="submit">Save fields</button><button class="btn" type="button" data-gclose="1">Cancel</button></div></form>`); }
/* twins: a short join between their lines, just under the family bar */
function twinJoin(kids, by) { let s = ''; const seen = new Set(); for (const k of kids) { if (!k.id) continue; for (const x of twinsOf(k.id)) { const o = kids.find(q => q.id === x); if (!o || seen.has(o.id + '|' + k.id)) continue; seen.add(k.id + '|' + o.id); const a = Math.min(k.x + k.w / 2, o.x + o.w / 2), b = Math.max(k.x + k.w / 2, o.x + o.w / 2); s += `M${a} ${by + 12}H${b}`; } } return s; }
/* friends and pets of the selected person come into view beside them, joined by their own line */
function addFriends(items, c) {
  return; /* friends and pets no longer come into view on the tree (Dec 11) */
  if (!c || !c.id) return; const fr = friendsOf(c.id); if (!fr.length) return;
  let e = c.x + c.w; for (const [q] of partners(c.id)) { const o = items.get(q); if (o && o.d === c.d && o.x > c.x) e = Math.max(e, o.x + o.w); }
  const add = fr.filter(f => { if (items.has(f)) { items.get(f).fo = c.id; return false; } return true; }); if (!add.length) return;
  /* make room just right of the couple: everything further right moves over, so families stay together */
  const dx = add.length * 194; for (const i of items.values()) if (i.x >= e - 1) i.x += dx;
  add.forEach((f, k) => items.set(f, { key: f, id: f, d: c.d, w: 170, h: XH, x: e + 24 + k * 194, y: c.y + (c.h - XH) / 2, sib: 1, xn: 1, fo: c.id }));
}
function friendLines(items) { const out = []; for (const i of items.values()) { if (!i.fo) continue; const o = items.get(i.fo); if (!o || o.d !== i.d) continue; const yy = Math.min(o.y, i.y) - 7; out.push({ d: `M${o.x + o.w / 2 + (i.x > o.x ? 18 : -18)} ${o.y}V${yy}H${i.x + i.w / 2}V${i.y}`, cls: 'frl' }); } return out; }
/* blood relatives only: ancestors of the selected person and everyone descended from them, plus their husbands and wives */
function bloodSet(id) { const A = new Set([id]), st = [id]; while (st.length) { const x = st.pop(); for (const q of parents(x)) if (!A.has(q)) { A.add(q); st.push(q); } } const B = new Set(A), dq = [...A]; while (dq.length) { const x = dq.pop(); for (const k of children(x)) if (!B.has(k)) { B.add(k); dq.push(k); } } return B; }
function bloodKeep(items, keep, cid, HI) { const B = bloodSet(cid); for (const k of [...keep]) { if (HI && HI.has(k)) continue; /* Shift+click keeps what was open */ const i = items.get(k); const id = i && (i.id || i.add); if (!id) continue; if (!(B.has(id) || partners(id).some(([q]) => B.has(q)))) keep.delete(k); } }
/* box width setting */
function sizeBoxes(items) { if (ECHO) return echoSize(items); const w = look().bw; if (!w || w === 170) return; for (const i of items.values()) { if (!i.id || (i.d === 0 && !i.sib && !i.xn)) continue; i.x += (i.w - w) / 2; i.w = w; } }
/* tree direction: bottom to top mirrors the tree, so ancestors sit below */
function flipD(d, K = 0) { return String(d || '').replace(/([MHV])\s*([-\d.e]+)(?:\s+([-\d.e]+))?/g, (m, c, a, b) => c === 'M' ? `M${a} ${K - +b}` : c === 'V' ? `V${K - +a}` : `H${a}`); }
function flipHome(h) { if (h && dirUp()) h.dir = h.dir === 'up' ? 'down' : h.dir === 'down' ? 'up' : h.dir; return h; }
/* line styles chosen in Settings */
var LTYPES = [['mar', 'Married', 'var(--fern)'], ['sep', 'Separated', '#b07a72'], ['divd', 'Divorced or annulled', '#9a5a52'], ['wid', 'Widowed', '#7d8597'], ['unm', 'Engaged or partners', '#3f6b4f'], ['kid', 'Parents and children', '#9b7b56'], ['sib', 'Siblings, parents not shown', '#8f86b8'], ['nb', 'Step, adoptive or foster', '#9b7b56'], ['ph', 'Missing parent', '#a8a29a']];
var LDASH = { solid: 'none', dashed: '6 4', dotted: '0.1 5', dashdot: '11 3 2 3' };
/* Settings that apply while you drag or tap them (person, Dec 20). Box width and Text size redraw the tree on every move of the slider (once per frame, without the slide animation); Surnames and Name order only rewrite the names on the cards, so nothing moves. */
let LIVEADJ = false, liveRaf = 0, liveSlow = false, liveTo = 0;
function liveLook(t) {
  const L = look(); if (t.id === 'bwR') { L.bw = +t.value; if ($('bwV')) $('bwV').textContent = bwText(t.value); } else { L.tz = +t.value / 100; if ($('tzV')) $('tzV').textContent = t.value + '%'; }
  saveLook(); lookCSS();
  if (liveRaf || ui.page !== 'tree') return;
  /* once per frame; if a redraw took longer than a few frames (big tree, slow device) wait until the slider pauses 120ms, so dragging stays smooth and the tree redraws once when you let go. The number under the slider always follows live. */
  const go = () => { liveRaf = 0; const t0 = performance.now(); LIVEADJ = true; try { redrawTree(); } finally { LIVEADJ = false; } liveSlow = performance.now() - t0 > 50; };
  if (liveSlow) { clearTimeout(liveTo); liveRaf = 1; liveTo = setTimeout(go, 120); } else liveRaf = requestAnimationFrame(go);
}
function nmInner(p) { return esc(label(p)) + HON(p) + (p.d ? '<svg class="rip" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="' + esc(DW()) + '"><path d="M7 20V10a5 5 0 0 1 10 0v10"/><path d="M4.5 20h15"/></svg>' : ''); }
function namesOnly() {
  if (ui.page !== 'tree' || !SC || !$('world')) { render(false); return; }
  document.querySelectorAll('#world .box[data-id]').forEach(el => { const p = P.get(el.dataset.id), nm = el.querySelector('.nm'); if (!p || !nm || p.u || p.c) return; nm.innerHTML = nmInner(p); el.title = label(p); });
}
/* General > Check for updates: the apps compare their version with the server's; the website looks for newer copies of its own files */
async function checkForUpdates() {
  const m = $('updMsg'), b = $('updChk'); if (!m) return; b.disabled = true; m.textContent = 'Checking…';
  const done = (t, go) => { m.textContent = t; if (go) { const g = document.createElement('button'); g.type = 'button'; g.className = 'btn'; g.id = 'updGo'; g.textContent = 'Reload now'; g.style.marginLeft = '8px'; m.appendChild(g); } b.disabled = false; };
  try {
    if (window.__frCheckUpdate) { const r = await window.__frCheckUpdate(); if (r === 'new') { done('A newer version of the app is ready.'); } else if (r === 'current') done('You have the latest version.'); else done('Could not reach the server. Check your connection and try again.'); return; }
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (x) {}
    let newer = false;
    for (const u of ['/site/share.js', '/site/share.css', '/site/phone.js']) {
      const fresh = await fetch(u, { cache: 'no-store' }); if (!fresh.ok) throw 0;
      const kept = await fetch(u, { cache: 'force-cache' }); if (kept.ok && (await fresh.text()) !== (await kept.text())) { newer = true; break; }
    }
    done(newer ? 'A newer version of Family Remnants is ready.' : 'You have the latest version.', newer);
  } catch (e) { done('Could not reach the server. Check your connection and try again.'); }
}
function lookCSS() {
  const L = look(); let css = `#world .box .nm{font-size:${(15 * L.tz).toFixed(1)}px}#world .box.focus .nm{font-size:${(18 * L.tz).toFixed(1)}px}#world .box .ln{font-size:${(12 * L.tz).toFixed(1)}px}html.org-echo #world .box .nm,html.org-echo #world .box.focus .nm{font-size:${(12.5 * L.tz).toFixed(1)}px}html.org-echo #world .box .ln{font-size:${(9.5 * L.tz).toFixed(1)}px}`;
  if (L.dead === 'faded') css += `#world .box:has(.rip):not(.on){opacity:.68}#world .box:has(.rip) .nm{color:var(--mute)}`;
  if (L.dead === 'italic') css += `#world .box:has(.rip) .nm{font-style:italic}`;
  for (const [k] of LTYPES) { const o = (L.lines || {})[k]; if (!o) continue; const sel = `#world svg.links path.${k},.legend path.lg-${k}`; css += `${sel}{${o.c ? `stroke:${o.c}!important;` : ''}${o.w ? `stroke-width:${o.w}!important;` : ''}${o.s ? `stroke-dasharray:${LDASH[o.s]}!important;stroke-linecap:${/(^|\s)0\.1(\s|$)/.test(LDASH[o.s] || '') ? 'round' : 'butt'}!important;` : ''}}`; }
  let st = $('lookCSS'); if (!st) { st = document.createElement('style'); st.id = 'lookCSS'; st.setAttribute('data-keep', ''); document.head.appendChild(st); } st.textContent = css;
}
/* line styles sit in Settings > Lines (they used to be in their own dialog) */
function lineRows() {
  const box = $('lsIn'); if (!box) return; const L = look().lines || {};
  const sig = JSON.stringify(L); if (lineRows.sig === sig && box.firstChild) return; lineRows.sig = sig;   /* same line styles as last time: keep the rows already drawn */
  box.innerHTML = LTYPES.map(([k, t, c]) => { const o = L[k] || {}; return `<div class="lsr"><span>${t}</span><input type="color" data-lsk="${k}" data-lsp="c" value="${o.c || (c.startsWith('#') ? c : '#3f6b4f')}" aria-label="${t} colour">${stylePick(k, t, o)}</div>`; }).join('');
}
function lineDialog() { openSettings('look'); }
/* the Settings box can be dragged by its heading; it stays where it was put until the page reloads, and is pulled back if the window shrinks past it */
var setPos = { x: 0, y: 0 };
function setMove(x, y) {
  const m = $('modal'); if (!m) return; const z = typeof UIZ === 'function' ? UIZ() : 1;
  m.style.setProperty('--mx', x / z + 'px'); m.style.setProperty('--my', y / z + 'px');
  const r = m.getBoundingClientRect(), W = innerWidth, H = innerHeight, keep = Math.min(160, W / 2);
  let dx = 0, dy = 0;
  if (r.right < keep) dx = keep - r.right; else if (r.left > W - keep) dx = W - keep - r.left;
  if (r.top < 0) dy = -r.top; else if (r.top > H - 110) dy = H - 110 - r.top;
  x += dx; y += dy; setPos = { x, y };
  m.style.setProperty('--mx', x / z + 'px'); m.style.setProperty('--my', y / z + 'px');
}
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('#setH'); if (!h || e.button > 0) return;
  const m = $('modal'), sx = e.clientX - setPos.x, sy = e.clientY - setPos.y; m.classList.add('drag'); e.preventDefault();
  const mv = ev => setMove(ev.clientX - sx, ev.clientY - sy);
  const up = () => { m.classList.remove('drag'); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
addEventListener('resize', () => { if ($('modal') && $('modal').classList.contains('open')) setMove(setPos.x, setPos.y); });
/* Settings tabs: Appearance (with line styles), Tree, Accessibility, General. The last one chosen opens next time, until the page reloads. */
var setTabCur = 'look';
function setTab(k, focus) {
  const tab = $('sett-' + k); if (!tab) return; const prev = setTabCur; setTabCur = k;
  /* only the tab leaving and the tab arriving change; the other panels stay hidden and untouched (no style work for them) */
  const set = (b, on) => { if (!b) return; const was = b.getAttribute('aria-selected'); if (was === String(on)) return; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; const p = $(b.getAttribute('aria-controls')); if (p && p.hidden === on) p.hidden = !on; };
  if (!setTab.init) { setTab.init = 1; document.querySelectorAll('#modal [data-settab]').forEach(b => set(b, b === tab)); }
  else if (prev !== k) set($('sett-' + prev), false);
  set(tab, true);
  if (focus) tab.focus();
  const bar = tab.parentElement, r = tab.getBoundingClientRect(), br = bar && bar.getBoundingClientRect();
  if (!br || r.left < br.left || r.right > br.right || r.top < br.top || r.bottom > br.bottom) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.dispatchEvent(new CustomEvent('fr-settab', { detail: k }));
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#modal [data-settab]'); if (b) setTab(b.dataset.settab, false); });
document.addEventListener('keydown', e => {
  const b = e.target.closest && e.target.closest('#modal [data-settab]'); if (!b) return;
  const all = [...document.querySelectorAll('#modal [data-settab]')].filter(x => !x.hidden), i = all.indexOf(b);
  const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key]; if (j == null) return;
  e.preventDefault(); setTab(all[(j + all.length) % all.length].dataset.settab, true);
});
/* the little pictures above Zig-zag and One row: a parent over five children, drawn small or tight when Compact chart is on */
function lprev(mode, cmp) {
  const w = cmp ? 11 : 15, h = cmp ? 8 : 12, g = cmp ? 3 : 6, n = 5, tot = n * w + (n - 1) * g, x0 = (100 - tot) / 2, pw = cmp ? 11 : 15, ph = h, py = 3;
  const dy = mode === 'zigzag' ? (cmp ? 9 : 14) : 0, ky = py + ph + (cmp ? 8 : 10), bar = ky - 4;
  let r = `<rect x="${50 - pw / 2}" y="${py}" width="${pw}" height="${ph}" rx="2" fill="currentColor" opacity=".55"/><path d="M50 ${py + ph}V${bar}M${x0 + w / 2} ${bar}H${x0 + tot - w / 2}" fill="none" stroke="currentColor" stroke-width="1.2"/>`;
  for (let i = 0; i < n; i++) { const x = x0 + i * (w + g), y = ky + (i % 2 ? dy : 0); r += `<path d="M${x + w / 2} ${bar}V${y}" stroke="currentColor" stroke-width="1.2" fill="none"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/>`; }
  return `<svg viewBox="0 0 100 ${ky + dy + h + 3}" role="presentation">${r}</svg>`;
}
function syncLook() {
  const L = look();
  document.querySelectorAll('[data-ldir]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ldir === L.dir)));
  document.querySelectorAll('[data-lorg]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lorg === orgMode())));
  if ($('cmpC')) $('cmpC').checked = cmpOn();
  document.querySelectorAll('[data-lpv]').forEach(e => { e.innerHTML = lprev(e.dataset.lpv, cmpOn()); });
  document.querySelectorAll('[data-ldead]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ldead === L.dead)));
  document.querySelectorAll('[data-lord]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lord === (L.ord || 'as'))));
  document.querySelectorAll('[data-lsur]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lsur === L.sur)));
  if ($('bloodC')) $('bloodC').checked = !!L.blood;
  document.querySelectorAll('[data-cardf]').forEach(c => { c.checked = cardOn(c.dataset.cardf); });
  if ($('bwR')) { $('bwR').value = L.bw; $('bwV').textContent = bwText(L.bw); }
  if ($('tzR')) { $('tzR').value = Math.round(L.tz * 100); $('tzV').textContent = Math.round(L.tz * 100) + '%'; }
  if ($('vuV')) { $('vuV').textContent = VU(); $('vdV').textContent = VIEW.v; }
}
function redrawTree() { if (ui.page === 'tree' && SC && $('world')) { const prev = SC; drawGrow(prev, computeScene()); } }
/* marriages in "This month" and on the timeline */
function daysExtra(rows, mo, y) { const seen = new Set(); for (const f of state.fams) { if (!f.md || f.p.length < 2 || f.x) continue; const d = dm(f.md); if (!d || d.m !== mo) continue; const [a, b] = f.p.map(x => P.get(x)); if (!a || !b || seen.has(f)) continue; seen.add(f); rows.push([d.d, a, `Wedding anniversary with ${first(b)}${yr(f.md) ? ', ' + (y - +yr(f.md)) + ' years' : ''}`]); } }
function tlMarks(p, X) { let s = ''; for (const [q] of partners(p.id)) { const f = famOf(p.id, q); if (!f) continue; if (yr(f.md)) s += `<i class="tlm" style="left:${X(+yr(f.md)).toFixed(2)}%" title="${esc(`Married ${label(P.get(q))}, ${f.md}`)}"></i>`; if (yr(f.xd)) s += `<i class="tlm x" style="left:${X(+yr(f.xd)).toFixed(2)}%" title="${esc(`${{ div: 'Divorced from', ann: 'Marriage annulled with' }[famSt(f)] || 'Separated from'} ${label(P.get(q))}, ${f.xd}`)}"></i>`; } if (window.__frCu) s += window.__frCu.tl(p, X); if (window.__frGv) s += window.__frGv.tl(p, X); return s; }
/* all families: every group of people not joined to the others */
function familyGroups() {
  const par = new Map(), find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }, join = (a, b) => { if (!par.has(a) || !par.has(b)) return; const x = find(a), y = find(b); if (x !== y) par.set(x, y); };
  for (const p of state.people) par.set(p.id, p.id);
  for (const p of state.people) { if (p.f) join(p.id, p.f); if (p.m) join(p.id, p.m); }
  for (const f of state.fams) { const ids = [...f.p, ...f.k]; for (const x of ids) join(ids[0], x); }
  const g = new Map(); for (const p of state.people) { if (p.c) continue; const r = find(p.id); if (!g.has(r)) g.set(r, []); g.get(r).push(p); }
  const frIds = new Set(); for (const p of state.people) for (const x of p.fr || []) frIds.add(x);
  return [...g.values()].filter(ms => ms.some(p => !p.u) && !ms.every(p => frIds.has(p.id))).sort((a, b) => b.length - a.length);
}
function allView() {
  const gs = familyGroups(), named = ms => ms.filter(p => !p.u);
  const top = ms => { const n = named(ms); const roots = n.filter(p => !parents(p.id).length); roots.sort((a, b) => desc(b.id) - desc(a.id)); return roots[0] || n[0]; };
  let h = `<div class="crumb">All families</div><div class="head"><div><h1>All families</h1><p>Every family in this archive that is not joined to the others, biggest first. Open one to see it on the tree.</p></div></div><div class="fams">`;
  h += gs.map((ms, i) => { const t = top(ms), yrs = named(ms).map(p => +yr(p.b)).filter(Boolean), hasHome = ms.some(p => p.id === state.start || p.id === state.wife), sp = partners(t.id)[0]; return `<section class="famc${hasHome ? ' home' : ''}"><div><h2>${esc(label(t))}${sp ? ' & ' + esc(label(P.get(sp[0]))) : ''}</h2><p>${named(ms).length} ${named(ms).length === 1 ? 'person' : 'people'}${yrs.length ? ` · born ${Math.min(...yrs)}–${Math.max(...yrs)}` : ''}${hasHome ? ' · the main tree' : ''}</p><p class="famn">${named(ms).slice(0, 8).map(p => esc(first(p))).join(', ')}${named(ms).length > 8 ? '…' : ''}</p></div><button class="btn" type="button" data-showtree="${t.id}">Open in tree</button></section>`; }).join('');
  return h + `</div>`;
}
/* file library: every story, link and file in one list */
function allDocs() { const out = []; for (const p of state.people) for (const d of p.docs || []) { const ok = !!fileUrl(d); const ty = ok ? 'File' + (d.fn && /\.(\w+)$/.test(d.fn) ? ' (' + d.fn.match(/\.(\w+)$/)[1].toLowerCase() + ')' : '') : d.u ? 'Link' : 'Story'; const t = parseInt(String(d.id || '').slice(1), 36); out.push({ p, d, ok, ty, sz: ok ? fileSize(d) : (d.x || '').length, t: t > 1e12 && t < 4e12 ? t : 0 }); } return out; }
const DOC_TITLE_MAX = 80; // the worker cuts longer titles too
document.addEventListener('input', e => { const t = e.target; if (t && t.name === 't' && t.closest && t.closest('#storyF')) { const n = $('storyTN'); if (n) { n.textContent = t.value.length + '/' + DOC_TITLE_MAX; n.classList.toggle('full', t.value.length >= DOC_TITLE_MAX); } } });
function canDelFiles() { const S = window.__SITE; return !S || S.mode !== 'view'; }
/* delete from the Files page: ask once in the row, then remove it (Undo in the toast brings it back).
   A stored file stops counting against the space straight away; storage deletes it 30 days later,
   so Undo and going back to an older version still find it. */
/* rename from the Files page: click the title, type, Enter or click away saves (change log + undo), Esc cancels */
function renameDoc(el) {
  if (el.querySelector('input')) return;
  const [pid, did] = el.dataset.ftl.split('|'), p = P.get(pid), d = p && (p.docs || []).find(x => x.id === did); if (!d || roFor(pid)) return;
  const old = d.t || '', inp = document.createElement('input'); inp.type = 'text'; inp.className = 'ftin'; inp.value = old; inp.maxLength = DOC_TITLE_MAX; inp.setAttribute('aria-label', 'File name');
  el.textContent = ''; el.appendChild(inp); inp.focus(); inp.select();
  let done = false;
  const end = save => {
    if (done) return; done = true;
    const v = inp.value.trim().slice(0, DOC_TITLE_MAX);
    if (save && v && v !== old) { const before = snapshot(); d.t = v; commit(`Renamed “${old || d.fn || 'Untitled'}” to “${v}” for ${label(p)}`, before); }
    else el.textContent = old || 'Untitled';
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } });
  inp.addEventListener('blur', () => end(true));
}
document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-ftl]'); if (b) renameDoc(b); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.dataset && e.target.dataset.ftl) { e.preventDefault(); renameDoc(e.target); } });
function askDelFile(b) {
  const cell = b.closest('.fla'); if (!cell) return; const v = b.dataset.fdel, [pid, did] = v.split('|'), d = ((P.get(pid) || {}).docs || []).find(x => x.id === did); if (!d) return;
  cell.dataset.keep = cell.innerHTML;
  cell.innerHTML = `<span class="fask">Delete${d.fk || d.fd ? ' this file' : ''}?</span><button type="button" class="fyes" data-fyes="${esc(v)}">Delete</button><button type="button" class="fno" data-fno="1">Cancel</button>`;
  cell.querySelector('.fyes').focus();
}
function delFile(v) {
  const [id, did] = v.split('|'), p = P.get(id); if (!p || !p.docs) return;
  const d = p.docs.find(x => x.id === did); if (!d) return;
  const before = snapshot(), F = fileSpace();
  if (F && d.fk && !state.people.some(q => (q.docs || []).some(x => x !== d && x.fk === d.fk))) F.used = Math.max(0, F.used - (+d.fs || 0));
  p.docs = p.docs.filter(x => x.id !== did); if (!p.docs.length) delete p.docs;
  commit(`Deleted “${d.t || d.fn || 'Untitled'}” from ${label(p)}`, before);
}
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; let b;
  if ((b = t.closest('[data-fdel]'))) { askDelFile(b); return; }
  if ((b = t.closest('[data-fyes]'))) { delFile(b.dataset.fyes); return; }
  if ((b = t.closest('[data-fno]'))) { const c = b.closest('.fla'); if (c && c.dataset.keep != null) c.innerHTML = c.dataset.keep; return; }
});
const DROPTXT = (window.matchMedia&&matchMedia("(max-width:900px), (hover:none) and (pointer:coarse)").matches) ? 'Drop a file here' : 'Drop a file here, or paste one with <b>Ctrl+V</b>';
function filesView() {
  const ds = allDocs(), k = filesSort, srt = { date: (a, b) => b.t - a.t, name: (a, b) => (a.d.t || '').localeCompare(b.d.t || ''), type: (a, b) => a.ty.localeCompare(b.ty), size: (a, b) => b.sz - a.sz, person: (a, b) => label(a.p).localeCompare(label(b.p)) }[k];
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';
  let h = `<div class="crumb">Files</div><div class="head"><div><h1>Files</h1><p>Every story, link and file added to anyone in the tree.</p><div class="flib-top">${spaceBar()}</div></div><div class="chips">${[['date', 'Newest'], ['name', 'Name'], ['type', 'Type'], ['size', 'Size'], ['person', 'Person']].map(([v, t]) => `<button class="chip${k === v ? ' on' : ''}" type="button" data-fsort="${v}">${t}</button>`).join('')}</div></div><div class="fdrop" id="fDrop">${DROPTXT}</div>`;
  if (!ds.length) return h + emptyHTML('Files keeps every story, photo and document in one place. Add the first one to someone in your tree.', 'Add a story or file', 'story');
  return h + `<div class="flib">` + ds.sort(srt).map(x => `<div class="flr"><div class="flt">${fileImg(x.d) ? `<img class="fth" src="${esc(fileUrl(x.d))}" alt="" loading="lazy" decoding="async">` : ''}<div class="flm"><b${canDelFiles() && !roFor(x.p.id) ? ` class="ftl" tabindex="0" role="button" title="Click to rename" data-ftl="${x.p.id}|${esc(x.d.id)}"` : ''}>${esc(x.d.t || 'Untitled')}</b><span>${esc(x.ty)}${x.ok ? ' · ' + kb(x.sz) : ''}${x.t ? ' · added ' + new Date(x.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span></div></div><button type="button" class="lnk" data-ftree="${x.p.id}">${esc(label(x.p))}</button><span class="fla">${x.ok ? `<a href="${esc(fileUrl(x.d))}" download="${esc(x.d.fn || 'file')}">Download</a>` : x.d.u && /^https?:\/\//i.test(x.d.u) ? `<a href="${esc(x.d.u)}" target="_blank" rel="noopener">Open</a>` : ''}${canDelFiles() ? `<button type="button" class="fdel" data-fdel="${x.p.id}|${esc(x.d.id)}" aria-label="Delete ${esc(x.d.t || 'Untitled')}">Delete</button>` : ''}</span></div>`).join('') + `</div>`;
}
document.addEventListener('submit', e => {
  const f = e.target; if (f.id !== 'cfF') return; e.preventDefault();
  const v = Object.fromEntries(new FormData(f)), cf = Array.from({ length: 9 }, (_, i) => (v['c' + i] || '').trim()).filter(Boolean);
  const before = snapshot(); if (cf.length) state.cf = [...new Set(cf)]; else delete state.cf; closeG(); commit('Saved your own fields', before); if (dview && dview.mode === 'edit') openDrawer(dview.id, 'edit');
});
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; const q = s => t.closest(s); let b;
  if (q('[data-cfedit]')) { cfDialog(); return; }
  if ((b = q('[data-fsort]'))) { filesSort = b.dataset.fsort; render(false); return; }
  if ((b = q('[data-vu]'))) { VIEW.u = Math.min(100, Math.max(0, VU() + +b.dataset.vu)); try { localStorage.setItem(VK, JSON.stringify(VIEW)); } catch (x) {} showView(); syncLook(); redrawTree(); return; }
  if ((b = q('[data-lorg]'))) { look().org = b.dataset.lorg; saveLook(); syncLook(); if (ui.page === 'tree') render(true); return; }
  if (q('#updChk')) { checkForUpdates(); return; }
  if (q('#updGo')) { try { location.reload(); } catch (x) {} return; }
  if ((b = q('[data-ldir]'))) { look().dir = b.dataset.ldir; saveLook(); syncLook(); if (ui.page === 'tree') render(true); return; }
  if ((b = q('[data-ldead]'))) { look().dead = b.dataset.ldead; saveLook(); syncLook(); lookCSS(); return; }
  if ((b = q('[data-lord]'))) { look().ord = b.dataset.lord; saveLook(); syncLook(); namesOnly(); return; }
  if ((b = q('[data-lsur]'))) { look().sur = b.dataset.lsur; saveLook(); syncLook(); namesOnly(); return; }
  if (q('#cfB')) { cfDialog(); return; }
  if (q('[data-lsreset]')) { look().lines = {}; saveLook(); lookCSS(); lineRows(); return; }
});
document.addEventListener('change', e => {
  const t = e.target; if (!t) return;
  if (t.dataset && t.dataset.cardf) { const L = look(); L.card = Object.assign({}, L.card, { [t.dataset.cardf]: t.checked ? 1 : 0 }); saveLook(); redrawTree(); return; }
  if (t.id === 'bloodC') { look().blood = t.checked ? 1 : 0; saveLook(); redrawTree(); return; }
  if (t.dataset && t.dataset.lsk) { const L = look(); L.lines = L.lines || {}; const o = L.lines[t.dataset.lsk] = L.lines[t.dataset.lsk] || {}; if (t.value) o[t.dataset.lsp] = t.value; else delete o[t.dataset.lsp]; saveLook(); lookCSS(); return; }
  if (t.id === 'cmpC') { look().cmp = t.checked ? 1 : 0; saveLook(); syncLook(); if ($('bwV') && $('bwR')) $('bwV').textContent = bwText($('bwR').value); if (ui.page === 'tree') render(true); return; }
  if (t.id === 'bwR' || t.id === 'tzR') { liveLook(t); }   /* already applied while the slider moved; this just makes sure the final value is kept */
});
document.addEventListener('input', e => { const t = e.target; if (t && (t.id === 'bwR' || t.id === 'tzR')) liveLook(t); });   /* the number under Box width and Text size follows the slider while it moves */
document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.lsk && t.type === 'color') { const L = look(); L.lines = L.lines || {}; (L.lines[t.dataset.lsk] = L.lines[t.dataset.lsk] || {}).c = t.value; saveLook(); lookCSS(); } });
lookCSS(); syncLook();
/* UI size (Settings > UI size), saved on this device in family-archive-look.uiz. The head script sets html.uiz and --uiz before the page draws; at 50% a small bar offers the way back. */
var UIZS = [0.5, 0.75, 1, 1.25, 1.5];
/* 25% and 150% were options once: 25% now shows as 50%, 150% as 125% */
function UIZ0() { let z = +look().uiz; if (z === 0.25) z = 0.5; return UIZS.includes(z) ? z : 1; }
/* Large print (Settings > Accessibility) makes everything 30% bigger on top of the chosen UI size */
function UIZ() { return look().lp ? Math.round(UIZ0() * 130) / 100 : UIZ0(); }
window.__uiz = UIZ;
function applyUIZ() {
  const z = UIZ(), z0 = UIZ0(), r = document.documentElement;
  r.classList.toggle('a11ylp', !!look().lp); r.classList.toggle('uiz', z !== 1); if (z !== 1) r.style.setProperty('--uiz', z); else r.style.removeProperty('--uiz');
  document.querySelectorAll('[data-uiz]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.uiz === z0)));
  let c = $('uizR');
  if (z0 < 0.75) { if (!c) { c = document.createElement('div'); c.id = 'uizR'; c.className = 'uizr'; c.setAttribute('role', 'status'); c.innerHTML = '<span></span><button type="button" data-uiz="1">Back to 100%</button>'; document.body.appendChild(c); } c.firstChild.textContent = 'UI size ' + Math.round(z0 * 100) + '%'; }
  else if (c) c.remove();
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-uiz]'); if (!b) return; const L = look(), z = +b.dataset.uiz; if (z === 1) delete L.uiz; else L.uiz = z; saveLook(); applyUIZ(); });
applyUIZ();

/* ===== fourth batch: family book preview, nuclear families page with live filter, hover hints toward hidden relatives ===== */
var bookPend = null, afQ = '';
/* family book preview: the same pages, drawn inside the dialog before anything downloads */
function bookPreview(html, title) {
  bookPend = { html, title };
  const n = (html.match(/<section class="pg">/g) || []).length;
  openG(`<h2>Preview: ${esc(title)}</h2><p>${n} ${n === 1 ? 'page' : 'pages'} for people, plus a cover and a contents page. This is how the book will print.</p><div class="bkpv" id="bkPv"></div><div class="err" id="bookErr"></div><div class="acts"><button class="btn pri" type="button" data-bkdl="1">Download the book</button><button class="btn" type="button" data-bkback="1">Change choices</button><button class="btn" type="button" data-gclose="1">Cancel</button></div>`, true);
  const host = $('bkPv'); if (!host) return;
  const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '', body = (html.match(/<body>([\s\S]*?)<script/) || [])[1] || '';
  const sr = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  const rtl = /<html[^>]*dir="rtl"/.test(html);
  sr.innerHTML = `<style>${css.replace(/@page\{[^}]*\}/, '').replace(/html\[dir=rtl\]/g, '.doc[dir=rtl]').replace('html,body{', '.doc{').replace('@media screen{body{', '@media screen{.doc{')}
.doc{max-width:none!important;margin:0!important;padding:18px 0!important;background:transparent;font-size:10.5pt}
section{background:#fff;max-width:150mm;margin:0 auto 16px!important;padding:12mm 13mm!important;border:0!important;box-shadow:0 1px 3px rgba(40,30,20,.18),0 6px 18px rgba(40,30,20,.08);border-radius:2px;box-sizing:border-box}
section .no{right:13mm;top:12mm}
.doc[dir=rtl] section .no{right:auto;left:13mm}
.cover{height:170mm!important}</style><div class="doc"${rtl ? ' dir="rtl"' : ''}>${body}</div>`;
}
// the downloaded book opens away from the website, so pictures from online storage go inside it
async function inlineFiles(html) {
  const S = window.__SITE; if (!S || !S.base) return html;
  const pre = S.base + '/api/files/', urls = [...new Set(html.match(new RegExp('src="' + pre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-f0-9]{32}"', 'g')) || [])];
  for (const m of urls) {
    const u = m.slice(5, -1);
    try { const b = await (await fetch(u, { credentials: 'same-origin' })).blob(); const d = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(b); }); if (d) html = html.split(m).join('src="' + d + '"'); } catch (e) {}
  }
  return html;
}
async function bookDownload() {
  if (!bookPend) return; const btn = document.querySelector('[data-bkdl]'); if (btn) btn.disabled = true;
  try {
    const dl = await Promise.race([window.claude?.use?.('downloads'), new Promise(r => setTimeout(() => r(null), 8000))]).catch(() => null);
    if (!dl) { $('bookErr').textContent = 'Downloading only works on the published page.'; return; }
    await dl.save({ filename: 'family-book.html', data: await inlineFiles(bookPend.html) });
    closeG(); bookPend = null; toast('The family book has downloaded. Open it to print it or save it as a PDF.', false);
  } catch (x) { $('bookErr').textContent = 'The download did not finish. Try again.'; }
  finally { if (btn) btn.disabled = false; }
}
/* all families: each couple (or single parent) with their own children, filtered as you type */
function nucFams() {
  const out = [], by = x => +yr(P.get(x).b) || 9999;
  for (const f of state.fams) {
    const ps = f.p.filter(x => P.has(x) && !P.get(x).c), ks = (f.k || []).filter(x => P.has(x) && !P.get(x).c && !P.get(x).u).sort(byYr);
    if (!ps.some(x => !P.get(x).u) || (ps.length < 2 && !ks.length)) continue;
    out.push({ f, ps, ks, y: Math.min(...ps.map(by)) });
  }
  return out.sort((a, b) => a.y - b.y || label(P.get(a.ps[0])).localeCompare(label(P.get(b.ps[0]))));
}
function afMatch(q) {
  const ws = q.trim().split(/[\s,&]+/).filter(w => w.length > 0); if (!ws.length) return null;
  const keep = hitWhy, sets = ws.map(w => new Set(findPeople(w).map(p => p.id))); hitWhy = keep; return sets;
}
function afShow(fm, sets) { if (!sets) return true; const ids = [...fm.ps, ...fm.ks]; return sets.every(s => ids.some(x => s.has(x))); }
function allView2() {
  const fs = nucFams(), sets = afMatch(afQ), nm = x => { const p = P.get(x); return p.u ? '<i>Name not recorded</i>' : esc(label(p)); };
  let shown = 0;
  const cards = fs.map(fm => {
    const ok = afShow(fm, sets); if (ok) shown++;
    const pn = fm.ps.filter(x => !P.get(x).u)[0] || fm.ps[0], f = fm.f, md = f.md ? 'Married ' + esc(f.md) : '', st = famSt(f) === 'mar' || famSt(f) === 'unk' ? '' : stName(famSt(f)) + (stEnded(famSt(f)) && f.xd ? ' ' + esc(f.xd) : '');
    const sub = [md, st, fm.ks.length ? `${fm.ks.length} ${fm.ks.length === 1 ? 'child' : 'children'}` : 'No children recorded'].filter(Boolean).join(' · ');
    const kids = fm.ks.map(x => `<button type="button" class="afk" data-showtree="${x}">${esc(first(P.get(x)))}${yr(P.get(x).b) ? ` <small>${yr(P.get(x).b)}</small>` : ''}</button>`).join('');
    return `<section class="famc afc" data-fam="${fm.ps.join('|')}"${ok ? '' : ' hidden'}><div><h2>${fm.ps.map(nm).join(' & ')}</h2><p>${sub}</p>${kids ? `<div class="afks">${kids}</div>` : ''}</div><button class="btn" type="button" data-showtree="${pn}">Open in tree</button></section>`;
  }).join('');
  return `<div class="crumb">All families</div><div class="head"><div><h1>All families</h1><p>Every couple or single parent with their own children, oldest first.</p></div></div>
  <div class="afbar"><input type="search" id="afQ" value="${esc(afQ)}" placeholder="Type a name to filter" aria-label="Filter families by name" autocomplete="off"><span id="afN">${afQ.trim() ? `${shown} of ${fs.length}` : `${fs.length} families`}</span></div>
  <div class="fams" id="afL">${cards}</div><div class="empty-state" id="afE"${shown ? ' hidden' : ''}>No family has that name in it.</div>`;
}
function afFilter() {
  const fs = nucFams(), sets = afMatch(afQ), byKey = new Map(fs.map(fm => [fm.ps.join('|'), fm])); let shown = 0;
  document.querySelectorAll('#afL .afc').forEach(el => { const fm = byKey.get(el.dataset.fam), ok = fm ? afShow(fm, sets) : false; el.hidden = !ok; if (ok) shown++; });
  if ($('afN')) $('afN').textContent = afQ.trim() ? `${shown} of ${fs.length}` : `${fs.length} families`;
  if ($('afE')) $('afE').hidden = !!shown;
}
/* hover hints: long fading lines toward relatives hidden by the view distance */
function hidHint(it, id, fr, fl) {
  const on = new Set(); for (const o of SC.items.values()) if (o.id) on.add(o.id);
  const real = x => P.has(x) && !P.get(x).u && !P.get(x).c && !on.has(x);
  const hp = parents(id).filter(real), hk = children(id).filter(real), hs = siblings(id).filter(real), hm = partners(id).map(a => a[0]).filter(real);
  if (!hp.length && !hk.length && !hs.length && !hm.length) return '';
  const up = dirUp(), K = 2 * (it.y + it.h / 2), Y = y => up ? K - y : y;
  const cx = it.x + it.w / 2, top = it.y, bot = it.y + it.h, my = it.y + it.h / 2;
  let defs = '', ps = '', n = 0;
  const fade = (x1, y1, x2, y2) => { const g = 'hh' + (n++); defs += `<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${Y(y1)}" x2="${x2}" y2="${Y(y2)}"><stop offset="0" stop-color="currentColor" stop-opacity="1"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>`; ps += `<path d="M${x1} ${Y(y1)}L${x2} ${Y(y2)}" stroke="url(#${g})"/>`; };
  const solid = (x1, y1, x2, y2) => { ps += `<path d="M${x1} ${Y(y1)}L${x2} ${Y(y2)}" stroke="currentColor" stroke-opacity=".9"/>`; };
  const pa = parents(id).length, px = pa < 2 ? it.x + it.w - 26 : cx;
  if (hp.length) fade(px, top, px, top - 230);
  if (hs.length) { solid(cx, top, cx, top - 24); fade(cx, top - 24, cx + 280, top - 24); fade(cx, top - 24, cx - 280, top - 24); }
  if (hk.length) {
    const m = Math.min(hk.length, 6), xs = []; for (let i = 0; i < m; i++) xs.push(cx + (i % 2 ? -1 : 1) * (100 + 70 * Math.floor(i / 2)));
    const lo = Math.min(cx, ...xs), hi = Math.max(cx, ...xs), by = bot + 26;
    solid(cx, bot, cx, by); solid(lo, by, hi, by); for (const x of xs) fade(x, by, x, by + 190);
  }
  if (hm.length) { const right = !fr; if (right) fade(it.x + it.w, my, it.x + it.w + 240, my); else fade(it.x, my, it.x - 240, my); }
  return `<svg class="hidh" width="1" height="1" aria-hidden="true"><defs>${defs}</defs>${ps}</svg>`;
}
document.addEventListener('input', e => { const t = e.target; if (t && t.id === 'afQ') { afQ = t.value; afFilter(); } });
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return;
  if (t.closest('[data-bkdl]')) { bookDownload(); return; }
  if (t.closest('[data-bkback]')) { bookPend = null; closeG(); openBook(); return; }
});

/* hover previews never cover a card already on the tree: a preview box that would touch one is left out */
function qaClash(it, x, y, w, h) { if (!SC) return false; if (dirUp()) y = 2 * (it.y + it.h / 2) - y - h; const M = 8; for (const o of SC.items.values()) { if (o === it || o.key === it.key) continue; if (x < o.x + o.w + M && x + w > o.x - M && y < o.y + o.h + M && y + h > o.y - M) return true; } return false; }
/* ===== one planner for everything that shows on hover. Add boxes go first, in this order: Add child, Add father or mother, Spouse or sibling. Then previews of hidden relatives (parents above, husband or wife and siblings beside, children below; click one to bring them onto the tree). Each piece tries the spots nearest the person first and takes the first one that is clear of every card, every hover box already placed and every hover line. An Add box with no room nearby becomes a small + button on the card's edge. ===== */
function qaPlan(it, id) {
  const R = { L: '', S: '', B: '' }, me = P.get(id);
  const bh = 54, g = 14, aw = 128, sw = 158, cw = 22, cx = it.x + it.w / 2, my0 = it.y + it.h / 2, top = it.y, bot = it.y + it.h;
  const py = top - 25, by = bot + 25, upY = top - bh - 50, dnY = bot + 50, sideY = my0 - bh / 2;
  const flip = dirUp(), K = 2 * my0, fy = (y, h) => flip ? K - y - h : y;
  /* the planner works top-down; with the tree drawn upward, cards are mirrored in and everything is mirrored back out at the end */
  const cards = []; for (const o of SC.items.values()) { if (o === it || o.key === it.key) continue; cards.push({ x: o.x, y: fy(o.y, o.h), w: o.w, h: o.h }); }
  const meR = { x: it.x, y: it.y, w: it.w, h: it.h }, taken = [], lns = [], els = [];
  const over = (r, x, y, w, h, m) => x < r.x + r.w + m && x + w > r.x - m && y < r.y + r.h + m && y + h > r.y - m;
  const free = (x, y, w, h = bh) => !over(meR, x, y, w, h, 8) && !cards.some(r => over(r, x, y, w, h, 8)) && !taken.some(r => over(r, x, y, w, h, 8)) && !lns.some(r => over(r, x, y, w, h, 3)) && !tl.some(r => over(r, x, y, w, h, 3));
  const segs = d => { const out = []; let x = 0, y = 0; String(d || '').replace(/([MHV])\s*([-\d.e]+)(?:\s+([-\d.e]+))?/g, (m, c, a, b) => { if (c === 'M') { x = +a; y = +b; } else if (c === 'H') { out.push({ x: Math.min(x, +a), y, w: Math.abs(+a - x), h: 0 }); x = +a; } else { out.push({ x, y: Math.min(y, +a), w: 0, h: Math.abs(+a - y) }); y = +a; } return m; }); return out; };
  /* a line may touch the boxes it joins, never pass through a card or another hover box */
  const lineFree = d => segs(d).every(s => { const x = s.x + .5, y = s.y + .5, w = Math.max(s.w - 1, 0), h = Math.max(s.h - 1, 0); return !over(meR, x, y, w, h, 0) && !cards.some(r => over(r, x, y, w, h, 2)) && !taken.some(r => over(r, x, y, w, h, 0)); });
  /* the tree's own lines: hover boxes never cover them either */
  const tl = []; for (const l of SC.lines || []) for (const sg of segs(flip ? flipD(l.d, K) : l.d)) tl.push(sg);
  const line = (d, solid) => { if (!d) return; if (solid) R.S += d; else R.L += d; for (const s of segs(d)) lns.push(s); };
  const take = (x, y, w, h, html) => { const r = { x, y, w, h }; taken.push(r); els.push({ x, y, w, h, html }); return r; };
  const pick = cs => { for (const c of cs) if (free(c.x, c.y, c.w, c.h || bh) && lineFree(c.d)) return c; return null; };
  const attrs = role => role === 'pick' ? `data-qpick="${id}" title="Add a sibling, husband or wife"` : `data-addfor="${id}" data-role="${role}"`;
  const addBox = (c, role, t) => { take(c.x, c.y, c.w, bh, (x, y) => `<button type="button" class="box add qph" ${attrs(role)} style="left:${x}px;top:${y}px;width:${c.w}px;height:${bh}px"><span aria-hidden="true">+</span>${t}</button>`); line(c.d); return c; };
  const chip = (x, y, role, t) => take(x, y, cw, cw, (X, Y) => `<button type="button" class="qa qph qchip" ${role === 'pick' ? `data-qpick="${id}"` : `data-addfor="${id}" data-role="${role}"`} style="left:${X}px;top:${Y}px" title="${t}" aria-label="${t}">+</button>`);
  const SH = [0, 30, -30, 60, -60, 90, -90], WIDE = []; for (let s = 120; s <= 300; s += 30) WIDE.push(s, -s);
  /* hidden relatives: on record, but not on the tree right now */
  const on = new Set(); for (const o of SC.items.values()) if (o.id) on.add(o.id);
  const real = x => P.has(x) && !P.get(x).u && !P.get(x).c && !on.has(x);
  const hp = me.u ? [] : parents(id).filter(real), hk = me.u ? [] : children(id).filter(real).sort(byYr), hs = me.u ? [] : siblings(id).filter(real).sort(byYr), hm = me.u ? [] : partners(id).map(a => a[0]).filter(real);
  const GW = q => Math.min(250, Math.max(150, Math.ceil(label(P.get(q)).length * 7.6) + 30));
  const word = (q, a, b) => P.get(q).s === 'F' ? b : P.get(q).s === 'M' ? a : '';
  const ghost = (q, x, y, w, rel, h = bh) => { const p = P.get(q), yy = yearOf(p); take(x, y, w, h, (X, Y) => `<button type="button" class="box qph qgh${p.s === 'F' ? ' sf' : p.s === 'M' ? ' sm' : ''}" data-ghost="${q}" style="left:${X}px;top:${Y}px;width:${w}px;height:${h}px" title="Show ${esc(label(p))} on the tree"><b>${esc(label(p))}</b><small>${[rel, yy].filter(Boolean).join(' · ') || '&nbsp;'}</small></button>`); };
  const more = (n, x, y, w, h = bh) => take(x, y, w, h, (X, Y) => `<span class="qph qgm" style="left:${X}px;top:${Y}px;width:${w}px;height:${h}px">+${n} more</span>`);
  const room = dr => { let m = 1e9; for (const r of cards) if (r.y < bot && r.y + r.h > top) { if (dr > 0 && r.x >= it.x + it.w - 2) m = Math.min(m, r.x - (it.x + it.w)); if (dr < 0 && r.x + r.w <= it.x + 2) m = Math.min(m, it.x - (r.x + r.w)); } return m; };
  const dirs = room(1) >= room(-1) ? [1, -1] : [-1, 1];

  /* hover add-boxes (Add child, Add father/mother/parent, Spouse or sibling) were removed Dec 10 at the person's request:
     relatives are added from the right-click menu and the details pane. Only previews of hidden relatives remain. */
  const kid = null, upD = (mx, yb) => Math.abs(mx - cx) < 1 ? `M${cx} ${yb}V${top}` : `M${mx} ${yb}V${py}H${cx}V${top}`;
  /* hidden husband or wife: right beside the person on the roomier side */
  let sideDir = 0, sideEdge = 0;
  for (const dr of dirs) {
    if (!hm.length) break;
    let e = dr > 0 ? it.x + it.w + 24 : it.x - 24; const parts = [];
    for (const q of hm.slice(0, 2)) { const w = GW(q), x = dr > 0 ? e : e - w; parts.push({ q, x, w }); e = dr > 0 ? e + w + 18 : e - w - 18; }
    if (parts.every(p => free(p.x, top, p.w, it.h))) { for (const p of parts) { ghost(p.q, p.x, top, p.w, word(p.q, 'Husband', 'Wife'), it.h); line(`M${dr > 0 ? it.x + it.w : it.x} ${my0}H${dr > 0 ? p.x : p.x + p.w}`, 1); } sideDir = dr; sideEdge = e; break; }
  }

  /* 4. previews of hidden relatives, only where they fit */
  if (hp.length) {
    const ws = hp.map(GW), tw = ws.reduce((a, b) => a + b, 0) + g * (ws.length - 1), my = upY + bh / 2;
    const c = pick([0, 30, -30, 60, -60].map(s => { const x0 = cx - tw / 2 + s, mid = ws.length > 1 ? x0 + ws[0] + g / 2 : x0 + ws[0] / 2; return { x: x0, y: upY, w: tw, d: (ws.length > 1 ? `M${mid} ${my}` : `M${mid} ${upY + bh}`) + upD(mid, my).replace(/^M[-\d.e]+ [-\d.e]+/, '') }; }));
    if (c) { let x = c.x; line((ws.length > 1 ? `M${c.x + ws[0]} ${my}H${c.x + ws[0] + g}` : '') + c.d, 1); hp.forEach((q, i) => { ghost(q, x, upY, ws[i], word(q, 'Father', 'Mother')); x += ws[i] + g; }); }
  }
  if (hs.length) {
    const dr = sideDir || dirs[0]; let e = sideDir ? sideEdge : dr > 0 ? it.x + it.w + 24 : it.x - 24; const cs = [];
    for (const q of hs.slice(0, 3)) { const w = GW(q), x = dr > 0 ? e : e - w, bar = `M${cx} ${top}V${py}H${x + w / 2}V${top}`; if (!free(x, top, w, it.h) || !lineFree(bar)) break; ghost(q, x, top, w, word(q, 'Brother', 'Sister'), it.h); cs.push(x + w / 2); e = dr > 0 ? e + w + 18 : e - w - 18; }
    if (cs.length) { const far = dr > 0 ? Math.max(...cs) : Math.min(...cs); line(`M${cx} ${top}V${py}H${far}` + cs.map(c => `M${c} ${py}V${top}`).join(''), 1); const left = hs.length - cs.length, x = dr > 0 ? e : e - 84; if (left > 0 && free(x, top, 84, it.h)) more(left, x, top, 84, it.h); }
  }
  if (hk.length) {
    let rE = kid && kid.y === dnY ? kid.x + aw : null, lE = kid && kid.y === dnY ? kid.x : null; const cs = []; let n = 0;
    const tryAt = (x, w) => { const c = x + w / 2; return free(x, dnY, w) && lineFree(`M${cx} ${bot}V${by}H${c}V${dnY}`) ? c : null; };
    for (const q of hk) {
      if (n >= 4) break; const w = GW(q); let x = null;
      if (rE == null) { if (tryAt(cx - w / 2, w) != null) { x = cx - w / 2; lE = x; rE = x + w; } }
      else for (const cand of rE - cx <= cx - lE ? [rE + g, lE - g - w] : [lE - g - w, rE + g]) if (tryAt(cand, w) != null) { x = cand; if (x >= rE) rE = x + w; else lE = x; break; }
      if (x == null) break; ghost(q, x, dnY, w, word(q, 'Son', 'Daughter')); cs.push(x + w / 2); n++;
    }
    if (cs.length) { line(`M${cx} ${bot}V${by}M${Math.min(cx, ...cs)} ${by}H${Math.max(cx, ...cs)}` + cs.map(c => `M${c} ${by}V${dnY}`).join(''), 1); const left = hk.length - n; if (left > 0) { if (free(rE + g, dnY, 84)) more(left, rE + g, dnY, 84); else if (free(lE - g - 84, dnY, 84)) more(left, lE - g - 84, dnY, 84); } }
  }

  for (const e of els) R.B += e.html(e.x, fy(e.y, e.h));
  if (flip) { R.L = flipD(R.L, K); R.S = flipD(R.S, K); }
  return R;
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ghost]'); if (!b) return; e.stopPropagation(); const id = b.dataset.ghost; hideQA(); if (!P.has(id)) return;
  /* Shift+click on a preview: open the relative it belongs to first, keeping everything already open, then open the person */
  if (e.shiftKey && SC && ui.page === 'tree' && !SC.items.has(id)) { const a = [...parents(id), ...children(id), ...siblings(id), ...partners(id).map(([q]) => q)].find(r => SC.items.has(r)); if (a) growAround(a, true); }
  shiftPick = e.shiftKey; try { select(id, true); } finally { shiftPick = false; } }, true);

/* ===== line style pictures: the style menu shows each line as it looks, with more styles to pick from ===== */
Object.assign(LDASH, { long: '14 6', short: '3 3', dashdotdot: '10 3 2 3 2 3', sparse: '0.1 9', longshort: '14 4 5 4', fine: '0.1 3.5', pairs: '7 3 7 11', grow: '1 3 3 3 6 3 11 5' });
var LSTY = [['', 'As usual'], ['solid', 'Solid'], ['dashed', 'Dashed'], ['long', 'Long dashes'], ['pairs', 'Paired dashes'], ['grow', 'Growing dashes'], ['fine', 'Fine dots'], ['sparse', 'Wide dots'], ['dashdot', 'Dash and dot'], ['dashdotdot', 'Dash, dot, dot'], ['longshort', 'Long and short']];
var LUSUAL = { mar: ['none', 2.2], sep: ['11 3 2 3', 2], divd: ['14 6', 2], wid: ['none', 2], unm: ['7 4', 2], kid: ['none', 1.6], sib: ['none', 1.6], nb: ['0.1 5', 2.8], ph: ['3 3', 1.1], frl: ['6 3', 1.6] };
function lsDash(k, v) { return v ? LDASH[v] : (LUSUAL[k] || ['none'])[0]; }
function lsSvg(k, v, w) { const d = lsDash(k, v), r = /(^|\s)0\.1(\s|$)/.test(d); return `<svg width="88" height="12" viewBox="0 0 88 12" aria-hidden="true"><path d="M5 6H83" fill="none" stroke="currentColor" stroke-width="${w || (LUSUAL[k] || [0, 1.6])[1]}" stroke-dasharray="${d}" stroke-linecap="${r ? 'round' : 'butt'}"/></svg>`; }
function stylePick(k, t, o) {
  const cur = o.s || '', nm = (LSTY.find(s => s[0] === cur) || LSTY[0])[1], col = `color:${o.c || (LTYPES.find(x => x[0] === k) || [0, 0, 'currentColor'])[2]}`;
  return `<button type="button" class="lsb" data-lspk="${k}" data-lspw="${k}" style="${col}" aria-label="${t} style: ${nm}" title="${nm}" aria-expanded="false">${lsSvg(k, cur, o.w)}<i aria-hidden="true">▾</i></button>`;
}
function styleGrid(k) {
  const o = (look().lines || {})[k] || {}, cur = o.s || '', col = `color:${o.c || (LTYPES.find(x => x[0] === k) || [0, 0, 'currentColor'])[2]}`;
  const cw = o.w || '';
  return `<div class="lsg" data-lsgk="${k}" data-lspw="${k}" style="${col}"><div class="lsh">Thickness</div>${[['', 'Normal'], ['1', 'Thin'], ['2.4', 'Thick'], ['3.4', 'Bold']].map(([v, n]) => `<button type="button" class="lso lsw${v === cw ? ' on' : ''}" data-lsw="${v}" data-lswk="${k}" title="${n}" aria-label="${n} line" aria-pressed="${v === cw}">${lsSvg(k, cur, v)}<small>${n.toLowerCase()}</small></button>`).join('')}<div class="lsh">Style</div>${LSTY.map(([v, n]) => `<button type="button" class="lso${v === cur ? ' on' : ''}" data-lsv="${v}" data-lsvk="${k}" title="${n}" aria-label="${n}" aria-pressed="${v === cur}">${lsSvg(k, v, o.w)}${v ? '' : '<small>usual</small>'}</button>`).join('')}</div>`;
}
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; let b;
  if ((b = t.closest('[data-lspk]'))) {
    const k = b.dataset.lspk, row = b.closest('.lsr'), open = row.querySelector('.lsg');
    document.querySelectorAll('.lsr .lsg').forEach(g => g.remove()); document.querySelectorAll('.lsb[aria-expanded=true]').forEach(x => x.setAttribute('aria-expanded', 'false'));
    if (!open) { row.insertAdjacentHTML('beforeend', styleGrid(k)); b.setAttribute('aria-expanded', 'true'); }
    return;
  }
  if ((b = t.closest('[data-lsv]'))) {
    const k = b.dataset.lsvk, v = b.dataset.lsv, L = look(); L.lines = L.lines || {}; const o = L.lines[k] = L.lines[k] || {};
    if (v) o.s = v; else delete o.s; if (!Object.keys(o).length) delete L.lines[k]; saveLook(); lookCSS();
    const row = b.closest('.lsr'), btn = row.querySelector('.lsb'); btn.outerHTML = stylePick(k, row.querySelector('span').textContent, o).replace('aria-expanded="false"', 'aria-expanded="true"'); row.querySelector('.lsg').outerHTML = styleGrid(k);
    return;
  }
});
document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.lsk && t.dataset.lsp === 'c') document.querySelectorAll(`[data-lspw="${t.dataset.lsk}"]`).forEach(el => el.style.color = t.value); });
document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.lsk && t.dataset.lsp === 'w') { const k = t.dataset.lsk; document.querySelectorAll(`[data-lspw="${k}"] path`).forEach(p => p.setAttribute('stroke-width', t.value || (LUSUAL[k] || [0, 1.6])[1])); } });

/* ===== line thickness inside the line style grid ===== */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-lsw]'); if (!b) return;
  const k = b.dataset.lswk, v = b.dataset.lsw, L = look(); L.lines = L.lines || {}; const o = L.lines[k] = L.lines[k] || {};
  if (v) o.w = v; else delete o.w; if (!Object.keys(o).length) delete L.lines[k]; saveLook(); lookCSS();
  const row = b.closest('.lsr'); row.querySelector('.lsb').outerHTML = stylePick(k, row.querySelector('span').textContent, o).replace('aria-expanded="false"', 'aria-expanded="true"'); row.querySelector('.lsg').outerHTML = styleGrid(k);
});

/* ===== shortcuts Ctrl+S (save for everyone) and Ctrl+P (import or export), and generation numbers down the left of the tree ===== */
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return; const k = (e.key || '').toLowerCase();
  if (k === 's') { e.preventDefault(); const b = $('saveB'); if (b && !b.hidden && !b.disabled) b.click(); else toast('Everything is already saved.', false); }
  else if (k === 'p') { e.preventDefault(); closeG(); openX(); }
}, true);
var grKey = '', camW = { s: null, at: 0, m: 'none' };
/* the tree's current camera transform; asks the browser (which costs a style pass) only while a camera glide may still be running */
function worldMatrix(w) { const s = w.style.transform + '|' + w.style.transition, now = performance.now(); if (s !== camW.s) { camW.s = s; camW.at = now; } else if (now - camW.at > 1200) return camW.m; return (camW.m = getComputedStyle(w).transform); }
var grSC = null, grN = 0, grRows = [], grSt = null, grH = 0, grRO = null, grYa = [];
/* roughly how long ago each generation was born: the middle (median) birth year of the people shown on that row.
   A row with no birth years is estimated from the nearest row that has some, about 30 years a generation, and marked ≈ */
function grYears(ys) {
  const NOW = new Date().getFullYear(), med = new Map(), ds = [...ys.keys()].sort((a, b) => a - b);
  for (const d of ds) { const a = ys.get(d).sort((x, y) => x - y), m = a.length >> 1; if (a.length) med.set(d, a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)); }
  const have = [...med.keys()];
  return ds.map(d => {
    let y = med.get(d), est = false;
    if (y == null) { if (!have.length) return null; const r = have.reduce((a, b) => Math.abs(b - d) < Math.abs(a - d) || (Math.abs(b - d) === Math.abs(a - d) && b < a) ? b : a); y = med.get(r) + (d - r) * 30; est = true; }
    const n = Math.round((NOW - y) / 5) * 5; /* rounded to the nearest 5 years */ return n >= 5 ? { n, est } : null;
  });
}
function genRail() {
  const st = $('stage'), w = $('world');
  if (!st || !w || !SC || ui.page !== 'tree') { grKey = ''; return; }
  let r = $('genRail'); if (!r || r.parentNode !== st) { r = document.createElement('div'); r.id = 'genRail'; r.className = 'grail'; r.setAttribute('aria-hidden', 'true'); st.appendChild(r); grKey = ''; }
  /* the stage's height is read once and then kept up to date by a ResizeObserver, so this per-frame check never forces a layout */
  if (grSt !== st) { grSt = st; grH = st.clientHeight; try { if (grRO) grRO.disconnect(); grRO = new ResizeObserver(() => { grH = st.clientHeight; }); grRO.observe(st); } catch (e) {} }
  /* each generation's row line is worked out once per drawing of the tree */
  if (grSC !== SC) { grSC = SC; grN++; const rows = new Map(), ys = new Map(); for (const i of SC.items.values()) { if (i.d == null || i.fo) continue; const c = Math.round(i.y + i.h / 2), o = rows.get(i.d) || new Map(); o.set(c, (o.get(c) || 0) + (i.ln ? 0.01 : 1)); rows.set(i.d, o);
      if (!ys.has(i.d)) ys.set(i.d, []); const p = i.id && P.get(i.id), b = p && !p.u && p.b ? dParts(p.b) : null; if (b && b.y) ys.get(i.d).push(b.y); }
    /* view links hide birth dates, so the server sends each person's generation (p.g) and a rounded middle birth year per generation (state.gy):
       a row takes the figure of the generation most of its people belong to; anything it can't match keeps the estimate from the dated rows */
    const gyr = state && state.gy; if (gyr) for (const [d, a] of ys) { const cnt = new Map(); for (const i of SC.items.values()) { if (i.d !== d || i.fo) continue; const p = i.id && P.get(i.id); if (p && !p.u && p.g != null) cnt.set(p.g, (cnt.get(p.g) || 0) + 1); }
      const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]; if (top && gyr[top[0]] != null) { a.length = 0; a.push(+gyr[top[0]]); } }
    grYa = grYears(ys);
    const mainY = o => [...o.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; grRows = [...rows.keys()].sort((a, b) => a - b).map(d => mainY(rows.get(d))); }
  const c = camNow(), z = c.z, ty = c.y, H = grH;
  const key = grN + '|' + z.toFixed(4) + '|' + ty.toFixed(1) + '|' + H;
  if (key === grKey) return; grKey = key;
  /* the years line only shows while the rows are far enough apart on screen for it */
  let gap = Infinity; for (let n = 1; n < grRows.length; n++) gap = Math.min(gap, Math.abs(grRows[n] - grRows[n - 1]) * z);
  r.classList.toggle('tight', gap < 64);
  const ya = n => { const a = gap >= 40 && grYa[n]; return a ? `<span class="ya${a.est ? ' est' : ''}">${a.est ? '≈' : '~'}${a.n} yrs ago</span>` : ''; };
  r.innerHTML = grRows.map((my, n) => { const y = ty + my * z; return y < -20 || y > H + 20 ? '' : `<div class="gl${ya(n) ? ' y' : ''}" style="top:${y.toFixed(1)}px"><small>Gen</small><b>${n + 1}</b>${ya(n)}</div>`; }).join('');
}
(function grLoop() { try { genRail(); } catch (x) {} requestAnimationFrame(grLoop); })();

/* ===== accessibility: colour-blind safe colours, symbols for women and men, high contrast, strong focus, names read aloud, less motion ===== */
/* colour-blind modes: each swaps women/men colours and the line colours for ones that stay apart for that kind of colour blindness
   (Okabe-Ito blue/orange for the -opias, Paul Tol's sets for the milder -anomalies) */
var A11Y_COL = {
  dan: { f: '#ee6677', m: '#4477aa', mar: '#4477aa', sep: '#aa3377', kid: '#8c7a5b', sib: '#ccbb44', nb: '#8c7a5b', frl: '#66ccee' },
  pan: { f: '#ee7733', m: '#0077bb', mar: '#0077bb', sep: '#cc3311', kid: '#8c7a5b', sib: '#ee3377', nb: '#8c7a5b', frl: '#33bbee' },
  pro: { f: '#e69f00', m: '#0072b2', mar: '#0072b2', sep: '#d55e00', kid: '#8c7a5b', sib: '#cc79a7', nb: '#8c7a5b', frl: '#009e73' },
  deu: { f: '#e69f00', m: '#0072b2', mar: '#0072b2', sep: '#d55e00', kid: '#8c7a5b', sib: '#cc79a7', nb: '#8c7a5b', frl: '#56b4e9' }
};
var A11Y_OLD = { rg: 'deu', by: 'none', mono: 'none' };
function a11yCSS() {
  const L = look(); if (A11Y_OLD[L.cv]) { L.cv = A11Y_OLD[L.cv]; saveLook(); } const cv = L.cv || 'none', c = A11Y_COL[cv]; let css = '';
  if (c) {
    css += `html .box.sf .sd,html #qa .qgh.sf::before,html .tlb.sf{background:${c.f}!important}html .box.sm .sd,html #qa .qgh.sm::before,html .tlb.sm{background:${c.m}!important}.fan .fs.sf:not(:hover) path{fill:color-mix(in srgb,${c.f} 22%,var(--card))!important}.fan .fs.sm:not(:hover) path{fill:color-mix(in srgb,${c.m} 22%,var(--card))!important}`;
    for (const k of ['mar', 'sep', 'divd', 'wid', 'unm', 'kid', 'sib', 'nb', 'frl']) css += `#world svg.links path.${k},.legend path.lg-${k}{stroke:${k === 'mar' || k === 'unm' ? 'var(--cva)' : c[k] || { divd: c.sep, wid: '#888888' }[k]}!important}`;
    css += `.tlm.x{border-color:${c.sep}!important}svg.hidh,.qghl path{color:${c.kid}!important}.qghl path{stroke:${c.kid}!important}#hidDots{fill:${c.kid}!important}`;
  }
  if (L.sx) css += `#world .box.sf:not(.add)::after,#world .box.sm:not(.add)::after,#qa .qgh.sf::after,#qa .qgh.sm::after{position:absolute;right:7px;top:5px;font:600 12px/1 system-ui,sans-serif;color:var(--mute)}#world .box.sf:not(.add)::after,#qa .qgh.sf::after{content:"♀"}#world .box.sm:not(.add)::after,#qa .qgh.sm::after{content:"♂"}`;
  if (L.hc) css += `:root.a11yhc.a11yhc{--mute:light-dark(#3d434b,#d3dbd8);--line:light-dark(#9aa1a9,#6d7a77);--frame:light-dark(#6e624b,#a59c84)}.a11yhc #world .box{border-width:1.5px;border-color:var(--frame)}.a11yhc #world svg.links path{stroke-width:2.2px}.a11yhc .box.add{opacity:.9!important}`;
  if (L.fo) css += `:focus-visible{outline:3px solid light-dark(#1d5fd1,#7fb0ff)!important;outline-offset:2px!important}#world .box.on{outline:3px solid light-dark(#1d5fd1,#7fb0ff);outline-offset:3px}`;
  if (L.rm) css += `*,*::before,*::after{animation-duration:.001s!important;animation-delay:0s!important;transition-duration:.001s!important}`;
  document.documentElement.classList.toggle('a11yhc', !!L.hc);
  const hcl = document.documentElement.classList; ['cv', 'cv-dan', 'cv-pan', 'cv-pro', 'cv-deu'].forEach(k => hcl.toggle(k, !!c && (k === 'cv' || k === 'cv-' + cv)));
  let st = $('a11yCSS'); if (!st) { st = document.createElement('style'); st.id = 'a11yCSS'; st.setAttribute('data-keep', ''); const lc = $('lookCSS'); if (lc) document.head.insertBefore(st, lc); else document.head.appendChild(st); } st.textContent = css;
}
function a11ySync() {
  const L = look();
  document.querySelectorAll('[data-acv]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.acv === (A11Y_OLD[L.cv] || L.cv || 'none'))));
  for (const [id, k] of [['a11yL', 'lp'], ['a11yS', 'sx'], ['a11yH', 'hc'], ['a11yF', 'fo'], ['a11yR', 'sp'], ['a11yM', 'rm']]) if ($(id)) $(id).checked = !!L[k];
}
/* tell screen readers, and say aloud when chosen, who is selected */
function a11ySay(id) {
  const p = P.get(id); if (!p || p.c) return;
  const kids = children(id).length, t = `${p.u ? 'Name not recorded' : label(p)}. ${relTo(id)}.${yearOf(p) ? ' Born ' + yearOf(p) + '.' : ''}${p.d ? ' ' + DW() + '.' : ''} ${kids ? kids + (kids === 1 ? ' child.' : ' children.') : ''}`.replace(/\s+/g, ' ').trim();
  let lv = $('a11yLive'); if (!lv) { lv = document.createElement('div'); lv.id = 'a11yLive'; lv.className = 'srOnly'; lv.setAttribute('aria-live', 'polite'); document.body.appendChild(lv); }
  lv.textContent = t;
  if (look().sp && window.speechSynthesis) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = .95; speechSynthesis.speak(u); } catch (x) {} }
}
var _a11ySel = select; select = function (id) { const r = _a11ySel.apply(this, arguments); try { a11ySay(id); } catch (x) {} return r; };
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-acv]'); if (!b) return; look().cv = b.dataset.acv; saveLook(); a11ySync(); a11yCSS(); });
document.addEventListener('change', e => {
  const t = e.target, m = { a11yL: 'lp', a11yS: 'sx', a11yH: 'hc', a11yF: 'fo', a11yR: 'sp', a11yM: 'rm' }[t && t.id]; if (!m) return;
  look()[m] = t.checked ? 1 : 0; if (m === 'lp' && !t.checked) delete look().lp; saveLook(); a11yCSS(); if (m === 'lp') applyUIZ();
  if (m === 'sp' && t.checked && window.speechSynthesis) { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance('Names will be read aloud when you select someone.')); } catch (x) {} }
});
a11yCSS(); a11ySync();

/* ===== hover previews fade out across the outer 15% of the tree area ===== */
function qaMask() {
  const d = $('qa'), st = $('stage'), w = $('world'); if (!d || !st || !w) return;
  let o = $('qaM'); if (!o || o.parentNode !== st) { o = document.createElement('div'); o.id = 'qaM'; o.innerHTML = '<div id="qaIn"></div>'; st.appendChild(o); }
  const inn = $('qaIn'); inn.style.transform = getComputedStyle(w).transform; inn.appendChild(d);
  /* only previews of people already in the family fade; Add father, mother, child, spouse or sibling boxes and their dashed lines move to a layer with no fade */
  let u = $('qaU'); if (!u || u.parentNode !== st) { u = document.createElement('div'); u.id = 'qaU'; u.innerHTML = '<div id="qaUIn"></div>'; st.appendChild(u); }
  /* runs again on every mouse move over the same card: only a fresh set of boxes replaces the layer, so the ones already showing stay */
  const uin = $('qaUIn'); uin.style.transform = inn.style.transform; const mv = d.querySelectorAll('.qph:not(.qgh):not(.qgm), svg.qphl');
  if (mv.length || !$('qa2')) { $('qa2')?.remove(); const d2 = document.createElement('div'); d2.id = 'qa2'; mv.forEach(el => d2.appendChild(el)); uin.appendChild(d2); }
  qaRadial();
}
var _qaShow = showQA; showQA = function (id) { const same = qaFor === id && $('qa'); const r = _qaShow.apply(this, arguments); if (!same) { try { qaMask(); } catch (x) {} } return r; };
(function qaFollow() { try { const inn = $('qaIn'), w = $('world'); if (inn && w && inn.firstChild) { const t = worldMatrix(w); if (inn.style.transform !== t) { inn.style.transform = t; qaRadial(); } const u2 = $('qaUIn'); if (u2 && u2.style.transform !== t) u2.style.transform = t; } } catch (x) {} requestAnimationFrame(qaFollow); })();
document.addEventListener('contextmenu', e => { const b = e.target.closest && e.target.closest('[data-ghost]'); if (!b) return; e.preventDefault(); showCtx(b.dataset.ghost, e.clientX, e.clientY); });

/* hover previews: parents (and the column above and below the person) stay clear, beside them only the nearest box shows, fading out by its middle */
function qaRadial() {
  const o = $('qaM'), d = $('qa'), st = $('stage'), w = $('world'); if (!o || !d || !st || !w || !SC) return;
  const it = SC.items.get(qaFor); if (!it) return;
  const m = getComputedStyle(w).transform, M = m && m !== 'none' ? m.match(/-?[\d.e]+/g).map(Number) : [1, 0, 0, 1, 0, 0], z = M[0];
  const sr = st.getBoundingClientRect(), bx0 = M[4] + it.x * z, bx1 = M[4] + (it.x + it.w) * z, by0 = M[5] + it.y * z, by1 = M[5] + (it.y + it.h) * z, cx = (bx0 + bx1) / 2, F = 120 * z;
  let S = (bx1 - bx0) / 2 + 10 * z, near = null;
  d.querySelectorAll('.qph,.qgm').forEach(el => {
    const r = el.getBoundingClientRect(), x0 = r.left - sr.left, x1 = r.right - sr.left, y0 = r.top - sr.top, y1 = r.bottom - sr.top, my = (y0 + y1) / 2;
    if (y1 <= by0 + 1) S = Math.max(S, Math.abs(x0 - cx), Math.abs(x1 - cx));
    else if (my > by0 && my < by1 && !el.classList.contains('qgm')) { const dist = x1 <= bx0 ? bx0 - x1 : x0 >= bx1 ? x0 - bx1 : 0; if (dist > 0 && (!near || dist < near.dist)) near = { dist, x0, x1, left: x1 <= bx0 }; }
  });
  const f = v => v.toFixed(1) + 'px';
  const ease = (a, b) => [1, .82, .55, .3, .12, 0].map((v, i) => `rgba(0,0,0,${v}) ${f(a + (b - a) * i / 5)}`);
  const col = `linear-gradient(90deg,${ease(cx - S, cx - S - F).reverse().join(',')},${ease(cx + S, cx + S + F).join(',')})`;
  let imgs = [col], sizes = ['100% 100%'], pos = ['0 0'];
  if (near) {
    const e = near.left ? near.x1 : near.x0, mid = (near.x0 + near.x1) / 2;
    const pe = near.left ? bx0 : bx1;
    imgs.push(near.left ? `linear-gradient(90deg,${ease(pe, mid).reverse().join(',')},#000 ${f(cx)},transparent ${f(cx)})` : `linear-gradient(90deg,transparent ${f(cx)},#000 ${f(cx)},${ease(pe, mid).join(',')})`);
    const t = by0 - 32 * z; sizes.push(`100% ${f(by1 - t + 2)}`); pos.push(`0 ${f(t)}`);
  }
  for (const p of ['webkitMask', 'mask']) { o.style[p + 'Image'] = imgs.join(','); o.style[p + 'Size'] = sizes.join(','); o.style[p + 'Position'] = pos.join(','); o.style[p + 'Repeat'] = 'no-repeat'; }
  o.style.webkitMaskComposite = 'source-over'; o.style.maskComposite = 'add';
}

/* ===== dot trails: people with relatives not open on the tree get fading dots pointing toward them (parents, children, husband or wife) ===== */
var dotSC = null;
function hidDots() {
  const w = $('world'); if (!w || !SC || ui.page !== 'tree') return;
  if (dotSC === SC && $('hidDots')) return; dotSC = SC;
  $('hidDots')?.remove();
  const on = new Set(); for (const o of SC.items.values()) if (o.id) on.add(o.id);
  const real = x => P.has(x) && !P.get(x).u && !P.get(x).c && !on.has(x), up = dirUp();
  const op = [.85, .62, .42, .25, .12], gap = 5;
  let s = '', n = 0;
  const trail = (x, y, dx, dy) => { op.forEach((a, i) => { s += `<circle cx="${(x + dx * gap * (i + 1)).toFixed(1)}" cy="${(y + dy * gap * (i + 1)).toFixed(1)}" r="1.05" fill-opacity="${a}"/>`; }); n++; };
  for (const it of SC.items.values()) {
    if (!it.id || it.add || n > 1500) continue; const p = P.get(it.id); if (!p || p.u || p.c) continue;
    const cx = it.x + it.w / 2, top = it.y, bot = it.y + it.h, my = it.y + it.h / 2;
    if (parents(it.id).some(real)) up ? trail(cx, bot, 0, 1) : trail(cx, top, 0, -1);
    if (children(it.id).some(real)) up ? trail(cx, top, 0, -1) : trail(cx, bot, 0, 1);
    if (partners(it.id).some(([q]) => real(q))) { const r = ![...SC.items.values()].some(o => o !== it && o.id && Math.abs(o.y + o.h / 2 - my) < it.h / 2 && o.x >= it.x + it.w - 2 && o.x - (it.x + it.w) < 40); r ? trail(it.x + it.w, my, 1, 0) : trail(it.x, my, -1, 0); }
  }
  if (!s) return;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); g.id = 'hidDots'; g.setAttribute('width', '1'); g.setAttribute('height', '1'); g.setAttribute('aria-hidden', 'true'); g.innerHTML = s; w.prepend(g);
}
(function dotLoop() { try { hidDots(); } catch (x) {} requestAnimationFrame(dotLoop); })();

/* ===== relationship finder (pick any two people, see how they are related and light up the line between them) and "On this day" on the tree page ===== */
var rfA = null, rfB = null;
/* the line between two people: through their nearest shared ancestor when they are blood relatives, through a husband or wife when they are related by marriage, otherwise the shortest chain of links */
function upChain(from, to) { const prev = new Map([[from, null]]); let fr = [from]; while (fr.length && !prev.has(to)) { const nx = []; for (const x of fr) for (const y of parents(x)) if (!prev.has(y)) { prev.set(y, x); nx.push(y); } fr = nx; } if (!prev.has(to)) return null; const out = []; for (let x = to; x; x = prev.get(x)) out.push(x); return out.reverse(); }
function bloodChain(a, b) { const L = bloodLink(a, b); if (!L) return null; const u = upChain(a, L.x), d = upChain(b, L.x); return u && d ? [...u, ...d.reverse().slice(1)] : null; }
function relChain(a, b) {
  if (a === b) return [a];
  const c = bloodChain(a, b); if (c) return c;
  for (const [s] of partners(a)) { const r = s === b ? [b] : bloodChain(s, b); if (r) return [a, ...r]; }
  for (const [s] of partners(b)) { const r = bloodChain(a, s); if (r) return [...r, b]; }
  for (const [s] of partners(a)) for (const [t] of partners(b)) { const r = bloodChain(s, t); if (r) return [a, ...r, b]; }
  return relPath(a, b);
}
function rfName(id) { const p = P.get(id); return p ? label(p) : ''; }
function rfSlot(k) {
  const id = k === 'a' ? rfA : rfB;
  return `<div class="rfs"><label for="rfq${k}">${k === 'a' ? 'First person' : 'Second person'}</label><input id="rfq${k}" type="search" autocomplete="off" spellcheck="false" placeholder="Type a name" value="${id ? esc(rfName(id)) : ''}" data-rfq="${k}" role="combobox" aria-expanded="false" aria-controls="rfh${k}"><div class="rfh" id="rfh${k}" role="listbox"></div></div>`;
}
function relFinder(a, b) {
  rfA = a && P.has(a) ? a : null; rfB = b && P.has(b) ? b : null;
  openG(`<h2>How are they related?</h2><p class="rfi">Pick any two people in the tree.</p>
  <div class="rfp">${rfSlot('a')}<button type="button" class="rfsw" data-rfswap="1" aria-label="Swap the two people" title="Swap"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M17 4l3 3-3 3M20 17H4M7 14l-3 3 3 3"/></svg></button>${rfSlot('b')}</div>
  <div id="rfOut" aria-live="polite"></div>`);
  rfShow();
  setTimeout(() => { const i = $(rfA && !rfB ? 'rfqb' : 'rfqa'); if (i && !(rfA && rfB)) i.focus(); }, 40);
}
function rfShow() {
  const o = $('rfOut'); if (!o) return;
  document.querySelectorAll('#world .box.hl').forEach(el => el.classList.remove('hl'));
  if (!rfA || !rfB) { o.innerHTML = `<p class="rfnone">${rfA || rfB ? 'Now pick the second person.' : 'Start typing a name in each box.'}</p><div class="acts rfacts">${rfA && !rfB ? `<button class="btn" type="button" data-rftree="1">Click them on the tree instead</button>` : ''}<button class="btn" type="button" data-gclose="1">Close</button></div>`; return; }
  const a = rfA, b = rfB, path = relChain(a, b), L = a !== b && bloodLink(a, b), back = a !== b ? relSentence(b, a) : '';
  const steps = path ? path.length - 1 : 0, anc = L && L.up && L.down ? P.get(L.x) : null;
  o.innerHTML = `<p class="relans">${esc(relSentence(a, b))}</p>${back && !/^This tree doesn't|connected through marriages/.test(back) ? `<p class="rfback">${esc(back)}</p>` : ''}
  ${path && steps ? `<p class="rfmeta">${steps} step${steps > 1 ? 's' : ''} apart${anc ? ` · nearest shared ancestor ${esc(label(anc))}` : ''}</p><div class="rpath">${path.map(x => `<button type="button" data-go="${x}">${esc(rfName(x))}</button>`).join('<span aria-hidden="true">›</span>')}</div>` : ''}
  <div class="acts rfacts">${path && steps ? `<button class="btn pri" type="button" data-hline="${a}|${b}">Light up this line on the tree</button>` : ''}<button class="btn" type="button" data-gclose="1">Close</button></div>`;
  if (path) document.querySelectorAll('#world .box[data-id]').forEach(el => el.classList.toggle('hl', path.includes(el.dataset.id)));
}
function rfHits(k) {
  const i = $('rfq' + k), h = $('rfh' + k); if (!i || !h) return;
  const t = i.value.trim(), r = t ? findPeople(t).slice(0, 8) : [];
  h.innerHTML = r.map((p, n) => `<button type="button" role="option" data-rfpick="${k}|${p.id}"${n ? '' : ' class="on"'}><span>${esc(label(p))}</span><small>${esc(yearOf(p) || '')}</small></button>`).join('') || (t ? '<p>No one by that name.</p>' : '');
  h.classList.toggle('open', !!t); i.setAttribute('aria-expanded', t ? 'true' : 'false');
}
function rfPick(k, id) {
  if (k === 'a') rfA = id; else rfB = id;
  const i = $('rfq' + k), h = $('rfh' + k); if (i) { i.value = rfName(id); i.setAttribute('aria-expanded', 'false'); } if (h) { h.innerHTML = ''; h.classList.remove('open'); }
  rfShow();
  if (k === 'a' && !rfB) { const j = $('rfqb'); if (j) j.focus(); }
}
document.addEventListener('input', e => { const k = e.target && e.target.dataset && e.target.dataset.rfq; if (!k) return; if (k === 'a') rfA = null; else rfB = null; rfHits(k); if (!e.target.value.trim()) rfShow(); });
document.addEventListener('keydown', e => {
  const k = e.target && e.target.dataset && e.target.dataset.rfq; if (!k) return;
  const h = $('rfh' + k), bs = h ? [...h.querySelectorAll('[data-rfpick]')] : [], at = bs.findIndex(b => b.classList.contains('on'));
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && bs.length) { e.preventDefault(); const n = (at + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.classList.toggle('on', i === n)); return; }
  if (e.key === 'Enter' && bs.length) { e.preventDefault(); const [kk, id] = (bs[Math.max(0, at)]).dataset.rfpick.split('|'); rfPick(kk, id); }
});
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; const q = s => t.closest(s); let b;
  if ((b = q('[data-rfpick]'))) { const [k, id] = b.dataset.rfpick.split('|'); if (P.has(id)) rfPick(k, id); return; }
  if (q('[data-rfswap]')) { const x = rfA; rfA = rfB; rfB = x; ['a', 'b'].forEach(k => { const i = $('rfq' + k), id = k === 'a' ? rfA : rfB; if (i) i.value = id ? rfName(id) : ''; }); rfShow(); return; }
  if (q('[data-rftree]')) { const a = rfA; closeG(); relA = a; toast(`Now click the person to compare with ${first(P.get(a))}.`, false); return; }
  if (q('#relB')) { relFinder(ui.sel && P.has(ui.sel) && ui.sel !== state.start ? state.start : null, ui.sel && P.has(ui.sel) && ui.sel !== state.start ? ui.sel : null); if (!wide()) mClose(); return; }
  if (!q('.rfs')) document.querySelectorAll('.rfh.open').forEach(h => { h.classList.remove('open'); h.innerHTML = ''; });
});
/* "How are we related?" on a card now opens the finder: the person who started the tree first, the card second */
startRelate = function (id) { const s = state.start; if (P.has(s) && s !== id) relFinder(s, id); else relFinder(id, null); };
/* clicking the second person on the tree (the old way) lands in the same finder */
showRelation = function (a, b) { relFinder(a, b); };

/* ---- On this day: under the tree's title, who was born, married or passed away on today's date ---- */
var OTD_KEY = 'family-archive-otd';
function otdToday() { const n = new Date(); return n.getFullYear() + '-' + (n.getMonth() + 1) + '-' + n.getDate(); }
function otdRows() {
  const n = new Date(), d = n.getDate(), m = n.getMonth(), y = n.getFullYear(), leap = new Date(y, 1, 29).getMonth() === 1;
  const hit = s => { const x = dm(s); return !!x && x.m === m && (x.d === d || (!leap && m === 1 && d === 28 && x.d === 29)); };
  const ago = s => { const v = yr(s); return v ? y - +v : null; }, rows = [];
  for (const p of state.people) {
    if (p.u || p.c) continue;
    if (hit(p.b)) { const a = ago(p.b), dead = p.d || p.dd; rows.push({ k: 'b', id: p.id, y: yr(p.b), t: `${a !== null && !dead && a > 0 ? `turns ${a} today` : a !== null && dead ? `born ${yr(p.b)}, ${a} years ago` : 'birthday'}` }); }
    if (hit(p.dd)) { const a = ago(p.dd); rows.push({ k: 'd', id: p.id, y: yr(p.dd), t: `passed away${a ? ` ${a} year${a > 1 ? 's' : ''} ago` : a === 0 ? ' this day' : ' on this day'}` }); }
  }
  for (const f of state.fams) {
    if (!f.md || (f.p || []).length < 2 || !hit(f.md)) continue; const [A, B] = f.p.map(x => P.get(x)); if (!A || !B) continue; const a = ago(f.md);
    rows.push({ k: 'm', id: A.id, id2: B.id, y: yr(f.md), t: `married${a ? ` ${a} year${a > 1 ? 's' : ''} ago` : ''}` });
  }
  return rows.sort((r, s) => (+r.y || 9999) - (+s.y || 9999));
}
function otdWho(r) { return `<a href="#" class="otdp" data-otdgo="${r.id}">${r.k === 'm' ? `${esc(first(P.get(r.id)))} &amp; ${esc(first(P.get(r.id2)))}` : esc(label(P.get(r.id)))}</a>`; }
function otdIcon(k) { return k === 'b' ? '<svg class="otdi" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16M5 21v-7h14v7M9 14v-3M15 14v-3M12 14v-4M12 7a1.5 1.5 0 0 0 0-3c0 1-1.5 1.5 0 3z"/></svg>' : k === 'm' ? '<svg class="otdi" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="14" r="5"/><circle cx="15" cy="14" r="5"/></svg>' : '<svg class="otdi" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 21V10a5 5 0 0 1 10 0v11M5 21h14M10 13h4M12 11v5"/></svg>'; }
function otdHTML() {
  let off = ''; try { off = localStorage.getItem(OTD_KEY) || ''; } catch (e) {}
  if (off === otdToday()) return '';
  const rows = otdRows(); if (!rows.length) return '';
  const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }), shown = rows.slice(0, 2);
  return `<div class="otd" role="note" aria-label="On this day"><button type="button" class="otdk" data-otdall="1" title="See everything on ${esc(day)}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>On this day<span class="otdn">${rows.length}</span></button><span class="otdl">${shown.map(r => `<span class="otdr">${otdWho(r)} ${esc(r.t)}</span>`).join('<span class="otds" aria-hidden="true">·</span>')}</span>${rows.length > 2 ? `<button type="button" class="otdm" data-otdall="1">+${rows.length - 2} more</button>` : ''}<button type="button" class="otdx" data-otdx="1" aria-label="Hide until tomorrow" title="Hide until tomorrow">×</button></div>`;
}
function otdAll() {
  const rows = otdRows(), day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const word = { b: 'Born', m: 'Married', d: DW() };
  openG(`<h2>On this day, ${esc(day)}</h2>${rows.length ? `<div class="otdlist">${rows.map(r => `<div class="otdrow">${otdIcon(r.k)}<span class="otdy">${esc(r.y || '')}</span><span>${otdWho(r)}<small>${esc(word[r.k])}${r.y ? ' in ' + esc(r.y) : ''}${r.k === 'b' && r.t !== 'birthday' && !/^born/.test(r.t) ? ' · ' + esc(r.t) : r.k !== 'b' && /ago/.test(r.t) ? ' · ' + esc(r.t.replace(/^(passed away|married) /, '')) : ''}</small></span></div>`).join('')}</div>` : '<p>Nothing recorded for today.</p>'}<div class="acts" style="margin-top:14px"><button class="btn" type="button" data-gclose="1">Close</button></div>`);
}
function treeGo(id) {
  if (!P.has(id)) return; closeG();
  ui.page = 'tree'; ui.root = id; ui.sel = id; expanded = []; camInit = false; trail = []; hlSet = null; hlPath = null; render(true);
  document.querySelectorAll('.box[data-id],tr[data-id]').forEach(e => e.classList.toggle('on', e.dataset.id === id));
  showPane(); openDrawer(id, 'view', undefined, true);
}
window.__tree.go = treeGo;
var treeView0 = treeView;
treeView = function () { const h = treeView0(), o = otdHTML(); return o ? h.replace('<div class="trail" id="trail">', o + '<div class="trail" id="trail">') : h; };
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; const q = s => t.closest(s); let b;
  if ((b = q('[data-otdgo]'))) { e.preventDefault(); treeGo(b.dataset.otdgo); return; }
  if (q('[data-otdall]')) { otdAll(); return; }
  if (q('[data-otdx]')) { try { localStorage.setItem(OTD_KEY, otdToday()); } catch (x) {} const el = q('.otd'); if (el) el.remove(); toast('On this day is hidden until tomorrow.', false); return; }
});

/* ===== merge helper: compare two entries for the same person side by side, pick what to keep, then combine them =====
   Opened from Find duplicates ("Same person: merge", "Merge any two people"), the compare card on the tree, and the right-click menu.
   Nothing is ever merged without this check: two people can share a name (a grandson named after his grandfather).
   The entry that goes away is remembered in state.mg {oldId: keptId}, so comments, "Share from here" and "Ask a relative"
   links made for it still find the person. Undo puts everything back, aliases included. */
var mgA = null, mgB = null, mgSel = {}, mgFrom = null;
function mgFields() {
  const xl = {}; for (const g of XF) for (const [k, t] of g[1]) xl[k] = t;
  const dateOf = p => p.dd ? p.dd : p.d ? 'Passed away, no date' : '';
  return [
    ['Names', [['n', 'Name'], ['k', 'Known as'], ['ti', xl.ti], ['mn', xl.mn], ['sx', xl.sx], ['bs', xl.bs]]],
    ['About', [['s', 'Sex', p => p.s === 'F' ? 'Female' : p.s === 'M' ? 'Male' : ''], ['sd', 'Side', p => p.sd === 's' || p.sd === 'z' ? sideName(p.sd) : p.sd === 'b' ? 'Both sides' : ''], ['f', 'Father', p => p.f && P.has(p.f) ? label(P.get(p.f)) + mgLt(p.ft) : ''], ['m', 'Mother', p => p.m && P.has(p.m) ? label(P.get(p.m)) + mgLt(p.mt) : '']]],
    ['Life', [['b', 'Born'], ['pl', 'Birthplace'], ['dd', 'Died', dateOf], ['dp', 'Place of death'], ['bd', xl.bd], ['bp', xl.bp], ['cd', xl.cd], ['job', xl.job], ['co', xl.co], ['it', xl.it], ['pt', xl.pt]]],
    ['Writing', [['bio', xl.bio, null, 1], ['nt', 'Notes', null, 1]]],
    ['Contact', [['em', xl.em], ['ph', xl.ph], ['adr', xl.adr], ['ws', xl.ws]]],
    ['Your own fields', [...new Set([...(state.cf || []), ...Object.keys((P.get(mgA) || {}).cx || {}), ...Object.keys((P.get(mgB) || {}).cx || {})])].filter(Boolean).map(c => ['cx:' + c, c])]
  ];
}
function mgLt(t) { return t === 'step' ? ' (step)' : t === 'adopt' ? ' (adoptive)' : t === 'foster' ? ' (foster)' : ''; }
function sideName(k) { const s = P.get(state.start), z = P.get(state.wife), nm = p => first(p) === 'Your' ? 'Your side' : first(p) + '’s side'; return k === 's' ? (s ? nm(s) : 'First side') : (z ? nm(z) : 'Second side'); }
function mgVal(p, k) { if (k.startsWith('cx:')) return ((p.cx || {})[k.slice(3)] || '').toString().trim(); if (k === 'dd') return p.dd || (p.d ? '~' : ''); const v = p[k]; return v == null ? '' : String(v).trim(); }
function mgShow(p, k, fmt) { const v = fmt ? fmt(p) : mgVal(p, k); return v; }
/* links between the two that make a merge impossible */
function mgClash(a, b) {
  if (a === b) return 'That is the same entry twice. Pick two different entries.';
  if (parents(a).includes(b) || parents(b).includes(a)) return 'One of them is recorded as the other’s parent, so they can’t be the same person.';
  if (isPartner(a, b)) return 'They are recorded as husband and wife (or partners), so they can’t be the same person.';
  const anc = (x, y) => { const seen = new Set(), st = [x]; while (st.length) for (const q of parents(st.pop())) { if (q === y) return true; if (!seen.has(q)) { seen.add(q); st.push(q); } } return false; };
  if (anc(a, b) || anc(b, a)) return 'One of them is the other’s ancestor in the tree, so they can’t be the same person.';
  const A = P.get(a), B = P.get(b); if (A.c || B.c) return 'A group box can’t be merged.';
  return '';
}
function mgLinks(id) { return children(id).length + parents(id).length + partners(id).length + ((P.get(id).docs || []).length); }
function mgSlot(k) {
  const id = k === 'a' ? mgA : mgB;
  return `<div class="rfs"><label for="mgq${k}">${k === 'a' ? 'First entry' : 'Second entry'}</label><input id="mgq${k}" type="search" autocomplete="off" spellcheck="false" placeholder="Type a name" value="${id ? esc(label(P.get(id))) : ''}" data-mgq="${k}" role="combobox" aria-expanded="false" aria-controls="mgh${k}"><div class="rfh" id="mgh${k}" role="listbox"></div></div>`;
}
function mergeDialog(a, b, from) {
  mgA = a && P.has(a) ? a : null; mgB = b && P.has(b) ? b : null; mgFrom = from || null; mgSel = {};
  /* the entry with more family linked (or the person the tree starts from) is listed first and stays */
  if (mgA && mgB && (mgB === state.start || mgB === state.wife || (mgLinks(mgB) > mgLinks(mgA) && mgA !== state.start && mgA !== state.wife))) { const x = mgA; mgA = mgB; mgB = x; }
  openG(`<h2>Merge two entries</h2><p class="mgi">Use this when one person has been added twice. Check them side by side first: people in a family often share a name.</p>
  <div class="rfp mgp">${mgSlot('a')}<span class="mgplus" aria-hidden="true">+</span>${mgSlot('b')}</div><div id="mgOut"></div>`, true);
  $('gmodal').classList.add('xwide');
  mgPaint();
  setTimeout(() => { if (mgA && mgB) return; const i = $(mgA ? 'mgqb' : 'mgqa'); if (i) i.focus(); }, 40);
}
function mgPaint() {
  const o = $('mgOut'); if (!o) return;
  if (!mgA || !mgB) { o.innerHTML = `<p class="rfnone">${mgA || mgB ? 'Now pick the second entry.' : 'Type a name in each box.'}</p><div class="acts"><button class="btn" type="button" data-mgback="1">${mgFrom === 'dups' ? 'Back' : 'Cancel'}</button></div>`; return; }
  const clash = mgClash(mgA, mgB);
  if (clash) { o.innerHTML = `<p class="mgwarn">${esc(clash)}</p><div class="acts"><button class="btn" type="button" data-mgback="1">${mgFrom === 'dups' ? 'Back' : 'Cancel'}</button></div>`; return; }
  const A = P.get(mgA), B = P.get(mgB), nm = ids => ids.filter(x => P.has(x)).map(x => esc(label(P.get(x)))).join(', ');
  let nPick = 0, rows = '';
  for (const [g, fs] of mgFields()) {
    let body = '';
    for (const [k, t, fmt, both] of fs) {
      let x = mgVal(A, k), y = mgVal(B, k); if (!x && !y) continue;
      if (k === 'dd') { if (x === '~' && y) x = ''; if (y === '~' && x) y = ''; }
      const sx = mgShow(A, k, fmt), sy = mgShow(B, k, fmt);
      if (x === y || !x || !y) { const v = x ? sx : sy; body += `<tr class="mgs"><th scope="row">${esc(t)}</th><td colspan="2"><span class="mgone">${esc(v)}</span><small>${x && y ? 'same in both' : x ? 'only in the first' : 'only in the second'}</small></td></tr>`; continue; }
      nPick++; const s = mgSel[k] || (mgSel[k] = 'a');
      const cell = (side, v) => `<td><button type="button" class="mgc${s === side || s === 'both' ? ' on' : ''}" data-mgpick="${k}|${side}" aria-pressed="${s === side || s === 'both'}"><span class="mgr" aria-hidden="true"></span><span class="mgv">${esc(v)}</span></button></td>`;
      body += `<tr class="mgd"><th scope="row">${esc(t)}${both ? `<button type="button" class="mgboth${s === 'both' ? ' on' : ''}" data-mgpick="${k}|both" aria-pressed="${s === 'both'}">Keep both</button>` : ''}</th>${cell('a', sx)}${cell('b', sy)}</tr>`;
    }
    if (body) rows += `<tr class="mgg"><th colspan="3">${esc(g)}</th></tr>` + body;
  }
  const fam = id => ({ sp: partners(id).map(([q]) => q), kids: children(id), sib: siblings(id) });
  const fa = fam(mgA), fb = fam(mgB), un = (x, y) => [...new Set([...x, ...y])].filter(q => q !== mgA && q !== mgB);
  const keepSet = [['Married to', un(fa.sp, fb.sp)], ['Children', un(fa.kids, fb.kids)], ['Siblings', un(fa.sib, fb.sib)], ['Twins', un(A.tw || [], B.tw || [])]].filter(r => r[1].length);
  const nDocs = (A.docs || []).length + (B.docs || []).length, nTags = state.people.reduce((n, q) => n + (q.docs || []).reduce((m, d) => m + (Array.isArray(d.tg) ? d.tg.filter(t => t.p === mgB).length : 0), 0), 0);
  const names = [...new Set([A.n, B.n, ...String(A.ns || '').split(','), ...String(B.ns || '').split(',')].map(s => (s || '').trim()).filter(Boolean))];
  const head = p => `<button type="button" class="mgh" data-dupdet="${p.id}"><b>${esc(label(p))}</b><small>${esc(whoLine(p))}</small></button>`;
  o.innerHTML = `${nPick ? `<p class="mgtip">${nPick} detail${nPick > 1 ? 's differ' : ' differs'}. Click the one to keep.</p>` : `<p class="mgtip">No details clash, so nothing needs picking.</p>`}
  <div class="mgwrap"><table class="mgt"><colgroup><col class="mgk"><col><col></colgroup>
  <thead><tr><th></th><th>${head(A)}${nPick ? `<button type="button" class="mgall" data-mgall="a">Use all from this one</button>` : ''}</th><th>${head(B)}${nPick ? `<button type="button" class="mgall" data-mgall="b">Use all from this one</button>` : ''}</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="3" class="mgnone">Neither entry has any details yet.</td></tr>'}</tbody></table></div>
  <div class="mgkeep"><b>Kept from both</b><ul>${keepSet.map(([t, ids]) => `<li><span>${t}</span>${nm(ids)}</li>`).join('')}${names.length > 1 ? `<li><span>Other spellings</span>${esc(names.filter(n => n !== mgPickName(A, B)).join(', '))}</li>` : ''}${nDocs ? `<li><span>Stories and files</span>${nDocs}${nTags ? ` · ${nTags} photo tag${nTags > 1 ? 's' : ''} moved` : ''}</li>` : nTags ? `<li><span>Photo tags</span>${nTags} moved</li>` : ''}<li><span>Comments and links</span>anything made for either entry now opens the merged one</li></ul></div>
  ${mgParentWarn(A, B)}
  <div class="acts mgacts"><button class="btn pri" type="button" data-mgdo="1">Merge into one person</button><button class="btn" type="button" data-mgnot="1">Not the same person</button><button class="btn" type="button" data-mgback="1">${mgFrom === 'dups' ? 'Back' : 'Cancel'}</button></div>
  <p class="mgfoot">You can undo this afterwards, or go back to an earlier version from History.</p>`;
}
function mgPickName(A, B) { const s = mgSel.n; return (s === 'b' ? B.n : A.n) || A.n || B.n || ''; }
function mgParentWarn(A, B) {
  const out = [];
  for (const [k, w] of [['f', 'father'], ['m', 'mother']]) { const x = A[k], y = B[k]; if (x && y && x !== y && P.has(x) && P.has(y)) { const lose = P.get((mgSel[k] || 'a') === 'a' ? y : x); out.push(`${esc(label(lose))} will no longer be listed as their ${w}.`); } }
  return out.length ? `<p class="mgwarn">${out.join(' ')} They stay in the tree.</p>` : '';
}
/* combine b into a. pick: {field: 'a'|'b'|'both'}; fields not in pick are filled from b where a has none. */
function mergeInto(a, b, pick) {
  const A = P.get(a), B = P.get(b); pick = pick || {};
  const skip = new Set(['id', 'docs', 'tw', 'fr', 'cx', 'ns', 'd', 'u', 'c', 'ft', 'mt', 'dd']);
  const nA = A.n, nB = B.n, oA = Object.assign({}, A);
  for (const k of Object.keys(B)) { if (skip.has(k)) continue; const s = pick[k]; if (s === 'b' && B[k] != null && B[k] !== '') A[k] = B[k]; else if (s === 'both' && A[k] && B[k]) A[k] = String(A[k]).trim() + '\n\n' + String(B[k]).trim(); else if ((A[k] == null || A[k] === '') && B[k] != null && B[k] !== '') A[k] = B[k]; }
  /* parent link type goes with the parent picked */
  for (const [k, t] of [['f', 'ft'], ['m', 'mt']]) { const fromB = B[k] && (pick[k] === 'b' || !oA[k]); if (fromB) { if (B[t]) A[t] = B[t]; else delete A[t]; } else if (oA[k] === B[k] && !A[t] && B[t]) A[t] = B[t]; }
  if (pick.dd === 'b' || (!A.dd && B.dd)) { if (B.dd) A.dd = B.dd; }
  if (B.d || B.dd) A.d = 1;
  if (B.cx) { A.cx = A.cx || {}; for (const [c, v] of Object.entries(B.cx)) if (pick['cx:' + c] === 'b' || !A.cx[c]) A.cx[c] = v; }
  const ns = [...new Set([...String(A.ns || '').split(','), ...String(B.ns || '').split(','), nA, nB].map(s => (s || '').trim()).filter(s => s && s !== A.n))];
  if (ns.length) A.ns = ns.join(', '); else delete A.ns;
  if (B.docs) A.docs = [...(A.docs || []), ...B.docs];
  for (const k of ['tw', 'fr']) { const u = [...new Set([...(A[k] || []), ...(B[k] || [])])].filter(x => x !== a && x !== b); if (u.length) A[k] = u; else delete A[k]; }
  if (A.u && !B.u) delete A.u;
  for (const q of state.people) {
    if (q.f === b) q.f = a; if (q.m === b) q.m = a;
    for (const k of ['tw', 'fr']) if (Array.isArray(q[k]) && q[k].includes(b)) { q[k] = [...new Set(q[k].map(x => x === b ? a : x))].filter(x => x !== q.id); if (!q[k].length) delete q[k]; }
    for (const d of q.docs || []) if (Array.isArray(d.tg)) { const seen = new Set(); d.tg = d.tg.map(t => t.p === b ? Object.assign({}, t, { p: a }) : t).filter(t => !seen.has(t.p) && seen.add(t.p)); }
  }
  for (const f of state.fams) { f.p = [...new Set(f.p.map(x => x === b ? a : x))]; f.k = [...new Set(f.k.map(x => x === b ? a : x))].filter(x => !f.p.includes(x)); }
  const seen = new Map(); state.fams = state.fams.filter(f => { const key = f.p.slice().sort().join('|'); if (seen.has(key)) { const g = seen.get(key); for (const k of f.k) if (!g.k.includes(k)) g.k.push(k); for (const k of ['md', 'mp', 'xd']) if (f[k] && !g[k]) g[k] = f[k]; if (f.x) g.x = 1; if (f.st && !g.st) g.st = f.st; return false; } seen.set(key, f); return true; });
  state.people = state.people.filter(q => q.id !== b);
  if (Array.isArray(state.jump)) state.jump = [...new Set(state.jump.map(x => x === b ? a : x))];
  const mg = state.mg && typeof state.mg === 'object' ? state.mg : {}; for (const k of Object.keys(mg)) if (mg[k] === b) mg[k] = a; mg[b] = a; state.mg = mg;
  if (state.start === b) state.start = a; if (state.wife === b) state.wife = a; if (ui.root === b) ui.root = a; if (ui.sel === b) ui.sel = a;
  expanded = expanded.map(x => x === b ? a : x); trail = trail.map(x => x === b ? a : x);
  if (typeof fanRoot !== 'undefined' && fanRoot === b) fanRoot = a;
}
function doMerge(a, b, pick) { if (!P.has(a) || !P.has(b) || mgClash(a, b)) return; const before = snapshot(), n = label(P.get(a)); mergeInto(a, b, pick); index(); commit(`Merged two entries for ${n}`, before); }
/* alias lookup for ids that were merged away (used by add-ons such as comments) */
function mgResolve(id) { const m = state.mg || {}; let n = 0; while (id && m[id] && !P.has(id) && n++ < 50) id = m[id]; return id; }
function mgHits(k) {
  const i = $('mgq' + k), h = $('mgh' + k); if (!i || !h) return;
  const t = i.value.trim(), other = k === 'a' ? mgB : mgA, r = t ? findPeople(t).filter(p => !p.c && p.id !== other).slice(0, 8) : [];
  h.innerHTML = r.map((p, n) => `<button type="button" role="option" data-mgpk="${k}|${p.id}"${n ? '' : ' class="on"'}><span>${esc(label(p))}</span><small>${esc(yearOf(p) || '')}</small></button>`).join('') || (t ? '<p>No one by that name.</p>' : '');
  h.classList.toggle('open', !!t); i.setAttribute('aria-expanded', t ? 'true' : 'false');
}
function mgPk(k, id) {
  if (k === 'a') mgA = id; else mgB = id; mgSel = {};
  const i = $('mgq' + k), h = $('mgh' + k); if (i) { i.value = label(P.get(id)); i.setAttribute('aria-expanded', 'false'); } if (h) { h.innerHTML = ''; h.classList.remove('open'); }
  mgPaint(); if (k === 'a' && !mgB) { const j = $('mgqb'); if (j) j.focus(); }
}
function mgBack() { if (mgFrom === 'dups') openG(dupsHTML(), true); else closeG(); }
document.addEventListener('input', e => { const k = e.target && e.target.dataset && e.target.dataset.mgq; if (!k) return; if (k === 'a') mgA = null; else mgB = null; mgHits(k); if (!e.target.value.trim()) mgPaint(); });
document.addEventListener('keydown', e => {
  const k = e.target && e.target.dataset && e.target.dataset.mgq; if (!k) return;
  const h = $('mgh' + k), bs = h ? [...h.querySelectorAll('[data-mgpk]')] : [], at = bs.findIndex(b => b.classList.contains('on'));
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && bs.length) { e.preventDefault(); const n = (at + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.classList.toggle('on', i === n)); return; }
  if (e.key === 'Enter' && bs.length) { e.preventDefault(); const [kk, id] = bs[Math.max(0, at)].dataset.mgpk.split('|'); mgPk(kk, id); }
});
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return; const q = s => t.closest(s); let b;
  if ((b = q('[data-mgpk]'))) { const [k, id] = b.dataset.mgpk.split('|'); if (P.has(id)) mgPk(k, id); return; }
  if ((b = q('[data-mgpick]'))) { const [k, s] = b.dataset.mgpick.split('|'); mgSel[k] = s === 'both' && mgSel[k] === 'both' ? 'a' : s; const w = $('gmodal'), st = w.scrollTop; mgPaint(); w.scrollTop = st; return; }
  if ((b = q('[data-mgall]'))) { const s = b.dataset.mgall, A = P.get(mgA), B = P.get(mgB); for (const [, fs] of mgFields()) for (const [k] of fs) { const x = mgVal(A, k), y = mgVal(B, k); if (x && y && x !== y) mgSel[k] = s; } const w = $('gmodal'), st = w.scrollTop; mgPaint(); w.scrollTop = st; return; }
  if (q('[data-mgdo]')) { if (!mgA || !mgB || mgClash(mgA, mgB)) return; const a = mgA, from = mgFrom; doMerge(mgA, mgB, Object.assign({}, mgSel)); mgA = mgB = null; if (from === 'dups') openG(dupsHTML(), true); else { closeG(); if (P.has(a)) { ui.sel = a; openDrawer(a); } } return; }
  if (q('[data-mgnot]')) { if (mgA && mgB) notDup(mgA, mgB); toast('Marked as different people. They won’t be suggested as duplicates again.', false); mgBack(); return; }
  if (q('[data-mgback]')) { mgBack(); return; }
  if ((b = q('[data-mgopen]'))) { const [x, y] = b.dataset.mgopen.split('|'); mergeDialog(x || null, y || null, b.dataset.mgfrom || null); return; }
});
try { $('moreD').open = STG.get('more', 'family-archive-more') === 'open'; } catch (e) {}
$('moreD').addEventListener('toggle', () => { try { STG.set('more', $('moreD').open ? 'open' : 'shut'); } catch (e) {} });

applyTheme();
try { document.querySelector('.app').classList.toggle('sidecut', localStorage.getItem(SK) === 'hidden'); } catch (e) {}
syncDock();
render(true);
if (ui.sel && P.has(ui.sel)) openDrawer(ui.sel);
if (dirty) toast(`You have ${dirty} unsaved change${dirty > 1 ? 's' : ''} from before.`, false);
/* resizable side panes: drag the edge, double-click it to go back to the usual width */
(() => {
  const WK = 'family-archive-widths', D = { sw: 280, dw: 380 }, LIM = { sw: [200, 480], dw: [300, 760] }, root = document.documentElement;
  let W = { ...D }; try { Object.assign(W, JSON.parse(localStorage.getItem(WK) || '{}')); } catch (e) {}
  const clamp = (k, v) => Math.round(Math.min(LIM[k][1], Math.max(LIM[k][0], +v || D[k])));
  const apply = () => { for (const k of ['sw', 'dw']) root.style.setProperty('--' + k, clamp(k, W[k]) + 'px'); };
  apply();
  const handle = (k, host, label) => {
    const h = document.createElement('div'); h.className = 'rsz'; h.setAttribute('role', 'separator'); h.setAttribute('aria-orientation', 'vertical'); h.setAttribute('aria-label', label); h.title = 'Drag to resize. Double-click to reset.';
    if (k === 'sw') h.id = 'sRsz';
    host.appendChild(h);
    h.addEventListener('pointerdown', e => {
      e.preventDefault(); h.setPointerCapture(e.pointerId); h.classList.add('on'); root.classList.add('rsz-drag');
      const x0 = e.clientX, w0 = clamp(k, W[k]);
      const uz = UIZ(), move = ev => { W[k] = clamp(k, k === 'sw' ? w0 + (ev.clientX - x0) / uz : w0 - (ev.clientX - x0) / uz); apply(); };
      const up = () => { h.releasePointerCapture(e.pointerId); h.classList.remove('on'); root.classList.remove('rsz-drag'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); try { localStorage.setItem(WK, JSON.stringify(W)); } catch (x) {} };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
    h.addEventListener('dblclick', () => { W[k] = D[k]; apply(); try { localStorage.setItem(WK, JSON.stringify(W)); } catch (x) {} });
  };
  const app = document.querySelector('.app');
  if (app) handle('sw', app, 'Resize the left menu');
  if ($('drawer')) handle('dw', $('drawer'), 'Resize the details pane');
})();
/* browser Back and Forward step through the pages you opened and the people you picked */
let navApplying = false;
const navNow = () => ({ fr: 1, page: ui.page, root: ui.root, sel: ui.sel || null, branch: ui.branch || null, exp: expanded.slice() });
const navKey = s => [s.page, s.root, s.sel || '', s.branch || ''].join('|');
function navMark() {
  if (navApplying) return;
  const s = navNow(), h = history.state;
  try { if (h && h.fr && navKey(h) !== navKey(s)) history.pushState(s, ''); else history.replaceState(s, ''); } catch (e) {}
}
document.addEventListener('click', () => setTimeout(navMark, 0));
document.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === 'Escape' || e.key.startsWith('Arrow')) setTimeout(navMark, 0); });
addEventListener('popstate', e => {
  const s = e.state; if (!s || !s.fr) return;
  navApplying = true;
  try {
    hideCtx(); hideQA();
    ui.page = s.page || 'tree'; ui.branch = s.branch || null;
    if (P.has(s.root)) ui.root = s.root;
    ui.sel = P.has(s.sel) ? s.sel : null;
    expanded = (s.exp || []).filter(x => P.has(x));
    render(false);
    document.querySelectorAll('.box[data-id],tr[data-id]').forEach(el => el.classList.toggle('on', el.dataset.id === ui.sel));
    if (ui.page === 'tree') { if (ui.sel && SC && SC.items.has(ui.sel)) panToNode(ui.sel, ui.sel); else centerFocus(true); }
    if (ui.sel && (dview || (wide() && $('drawer').classList.contains('open')))) openDrawer(ui.sel, 'view', undefined, true);
    else if (!ui.sel && dview) { const keep = ui.sel; closeDrawer(); ui.sel = keep; }
  } finally { navApplying = false; }
});
/* owners rename the tree: click its name under the logo in the side panel. The name is state.title and syncs like any other edit */
if (window.__SITE && window.__SITE.mode === 'owner') {
  const shownName = () => (state.title && state.title !== 'Family tree' ? state.title : NM.shown);
  /* once, for the site owner's own tree: copy the title and side names the dashboard supplied into the tree itself (an ordinary, undoable save) */
  try { const sd = NM.seed; if (sd && window.__SITE && window.__SITE.mode === 'owner') {
    const before = snapshot();
    if (sd.t && !state.tt) { state.title = sd.t; state.tt = 1; } if (sd.a && !state.sa) state.sa = sd.a; if (sd.b && !state.sb) state.sb = sd.b;
    if (snapshot() !== before) commit('Saved the tree name and side names into the tree', before, true);
  } } catch (e) {}
  const cnt = $('count'); cnt.classList.add('renm'); cnt.title = 'Rename this tree'; cnt.tabIndex = 0; cnt.setAttribute('role', 'button');
  const renAsk = () => {
    openG(`<h2>Rename this tree</h2><p>The new name shows on My trees and on this page.</p><form class="ed" id="renF" data-own="1" novalidate><label>Tree name<input type="text" name="t" maxlength="80" autocomplete="off" value="${esc(shownName())}"></label><div class="err" id="renErr"></div><div class="acts" style="margin-top:2px"><button class="btn pri" type="submit">Rename</button><button class="btn" type="button" data-renx="1">Cancel</button></div></form>`);
    const i = document.querySelector('#renF input'); if (i) { i.focus(); i.select(); }
  };
  cnt.addEventListener('click', renAsk);
  /* the heading itself is the text box: click it, type, Enter or click away saves, Esc cancels (like the name in the details pane) */
  const ttEl = e => e.target && e.target.closest && e.target.closest('#treeTitle.renh');
  const ttSave = h => {
    h.contentEditable = 'false'; h.removeAttribute('role'); h.removeAttribute('spellcheck');
    const t = String(h.textContent || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
    const was = h.dataset.was; delete h.dataset.was;
    if (!t || t === was) { h.textContent = was; return; }
    h.textContent = t; const before = snapshot(); state.title = t; state.tt = 1; commit(`Renamed the tree to “${t}”`, before);
  };
  document.addEventListener('click', e => { const h = ttEl(e); if (!h || h.isContentEditable) return; h.dataset.was = h.textContent; h.contentEditable = 'true'; h.spellcheck = false; h.setAttribute('role', 'textbox'); h.focus(); const r = document.createRange(); r.selectNodeContents(h); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); });
  document.addEventListener('keydown', e => { const h = ttEl(e); if (!h) return; if (!h.isContentEditable) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); h.click(); } return; } if (e.key === 'Enter') { e.preventDefault(); h.blur(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); h.textContent = h.dataset.was; h.blur(); } }, true);
  document.addEventListener('focusout', e => { const h = ttEl(e); if (h && h.isContentEditable) ttSave(h); });
  document.addEventListener('paste', e => { const h = ttEl(e); if (!h || !h.isContentEditable) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); });
  cnt.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); renAsk(); } });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-renx]')) closeG(); });
  document.addEventListener('submit', e => {
    const f = e.target; if (!f || f.id !== 'renF') return; e.preventDefault();
    const t = String(new FormData(f).get('t') || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
    if (!t) { $('renErr').textContent = 'Give the tree a name.'; return; }
    closeG(); if (t === shownName()) return;
    const before = snapshot(); state.title = t; state.tt = 1; commit(`Renamed the tree to “${t}”`, before); const th = $('treeTitle'); if (th) th.textContent = t;
  });
}
/* Reset buttons at the foot of each Settings section: put just that section back to how it came (person, Dec 21) */
(function () {
  const redo = () => { saveLook(); syncLook(); lookCSS(); if (ui.page === 'tree') render(true); };
  const R = {
    theme() { themeFade(() => { setPal0('l', PALDEF.l); setPal0('d', PALDEF.d); try { localStorage.setItem(TK, 'light'); localStorage.setItem('family-archive-lastlight', 'light'); } catch (e) {} applyPal(); applyTheme(); }); },
    uiz() { delete look().uiz; saveLook(); applyUIZ(); },
    lmove() { lineMode = 'fade'; try { STG.set('lines', lineMode); } catch (x) {} syncLines(); },
    layout() { const L = look(); L.dir = 'down'; delete L.org; delete L.cmp; L.blood = 0; redo(); },
    cards() { delete look().card; saveLook(); syncLook(); redrawTree(); },
    boxes() { const L = look(); L.bw = 170; L.tz = 1; const g = $('genC'); if (g && !g.checked) { g.checked = true; g.dispatchEvent(new Event('change', { bubbles: true })); } redo(); },
    dead() { look().dead = 'normal'; saveLook(); syncLook(); lookCSS(); },
    sur() { look().sur = 'cur'; saveLook(); syncLook(); namesOnly(); },
    ord() { look().ord = 'as'; saveLook(); syncLook(); namesOnly(); },
    a11y() { const L = look(); for (const k of ['lp', 'cv', 'sx', 'hc', 'fo', 'sp', 'rm']) delete L[k]; saveLook(); a11ySync(); a11yCSS(); applyUIZ(); },
    panes() { autoHide = false; sideAuto = false; peek = false; try { STG.set('autohide', '0'); STG.set('sideautohide', '0'); } catch (x) {} document.querySelector('.app').classList.remove('sidecut'); syncDock(); showView(); },
    who() { try { localStorage.removeItem('family-archive-name'); } catch (x) {} if ($('whoI')) $('whoI').value = ''; }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#modal [data-rs]'); if (!b || !R[b.dataset.rs]) return;
    R[b.dataset.rs](); b.textContent = 'Done'; setTimeout(() => { b.textContent = 'Reset'; }, 1200);
  });
})();
setTimeout(navMark, 0);
}
