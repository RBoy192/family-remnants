/* Chart styles for familyremnants.com tree pages (loaded by siteTag in src/worker.js, after years.js):
 * the family drawn the way biologists draw a tree of life, in three styles picked from the tree's top bar ("Chart style"):
 *   Ladder    - one ancestor couple on the left, rounded right-angle branches, everyone born from them in a column on the right.
 *   Ring      - the ancestors in the middle, each generation a ring further out, the youngest on the rim.
 *   Starburst - no top or bottom: every family branches off in its own direction (equal-angle unrooted tree).
 * It draws from the family data (window.__fr: P, state, parents, children, partners, label, givenOf, fileUrl), starting from one
 * ancestor of the selected person and showing the descendants down to "Generations". Faces come from tagged photos (or a person's
 * first photo) and fall back to an initial. Branches taper with each generation, couples are drawn as two joined circles, hovering
 * a person lights the line back to the first ancestor, and name labels are nudged apart so they don't sit on each other.
 * Direction: Descendants (forward), Ancestors (backward) or Both sides of a couple (husband's ancestry opens one way, wife's the other).
 * The chart keeps the Boxes tools: right-click or long-press a person for the add / edit / delete menu, double-click for details,
 * hover a line for the X that disconnects, press-and-drag one person onto another to link them (linkdrag.js), search highlights.
 * It sits over the tree window and changes no layout code; closing it (X or Esc) gives the normal boxes back.
 * Colours: blue for one side of the family, ochre for the other, a shade per branch. Settings in localStorage "family-archive-chart".
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || !F.children) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var KEY = "family-archive-chart", NS = "http://www.w3.org/2000/svg";
  var STY = [["rect", "Ladder"], ["circ", "Ring"], ["star", "Starburst"]];
  var cfg = { on: 0, style: "rect", gens: 2, from: "", partner: "", dir: "both", side: "both" };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || "null"); if (sv) { if (/^(rect|circ|star)$/.test(sv.style)) cfg.style = sv.style; if ((sv.gens >= 2 && sv.gens <= 8) || sv.gens === 99) cfg.gens = sv.gens | 0; if (sv.dv === 2 && /^(down|up|both|all)$/.test(sv.dir)) cfg.dir = sv.dir; } } catch (e) {}
  /* a refresh in the same tab reopens the chart exactly as it was: on/off, style, Show, Side, generations and From */
  var SKEY = KEY + "-tab:" + location.pathname;
  try { var ss = JSON.parse(sessionStorage.getItem(SKEY) || "null"); if (ss && ss.on) { if (/^(rect|circ|star)$/.test(ss.style)) cfg.style = ss.style; if ((ss.gens >= 2 && ss.gens <= 8) || ss.gens === 99) cfg.gens = ss.gens | 0; if (/^(down|up|both|all)$/.test(ss.dir)) cfg.dir = ss.dir; if (/^(both|a|b)$/.test(ss.side)) cfg.side = ss.side; cfg.from = String(ss.from || ""); cfg.partner = String(ss.partner || ""); cfg.on = 1; } } catch (e) {}
  function saveTab() { try { sessionStorage.setItem(SKEY, JSON.stringify({ on: cfg.on ? 1 : 0, style: cfg.style, gens: cfg.gens, dir: cfg.dir, side: cfg.side, from: cfg.from, partner: cfg.partner })); } catch (e) {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ style: cfg.style, gens: cfg.gens, dir: cfg.dir, dv: 2 })); } catch (e) {} }
  var REL = false, CAP = 800, vb = null, nodes = [], byId = {}, pick = "", busy = false, drawId = 0, uid = 0, imgs = {}, MODE = "down", lastKey = "", lastSig = "", viewCache = {}, GH;

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "chartsCSS";
  css.textContent = [
    ".ch-top{position:absolute;right:16px;top:16px;z-index:10;display:inline-flex;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--card);box-shadow:0 2px 8px rgb(16 24 40/.08)}",
    ".ch-top button{height:32px;padding:0 9px;border:0;background:none;color:var(--ink);font:500 12.5px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}",
    ".ch-top button+button{border-left:1px solid var(--line)}.ch-top button:hover{background:var(--sel)}.ch-top button[aria-pressed=true]{background:var(--fern);color:var(--fernink)}.ch-top button:focus-visible{outline:2px solid var(--fern);outline-offset:-2px}",
    "@media(max-width:900px){.ch-top{right:10px;top:10px}.ch-top button{padding:0 8px}}",

    "#chV{position:absolute;inset:0;z-index:9;background:radial-gradient(120% 90% at 50% 40%,var(--card),var(--paper,var(--bg)) 70%);overflow:hidden;touch-action:none;cursor:grab;text-rendering:optimizeLegibility}#chV.dr{cursor:grabbing}",
    "#chV svg.ch-svg{position:absolute;inset:0;width:100%;height:100%;display:block}",
    "#chV svg.ch-svg>g.ch-main{opacity:0}#chV.rd svg.ch-svg>g.ch-main{opacity:1;transition:opacity .35s ease}",
    ".ch-nm{font:600 12.5px 'Source Serif 4',Georgia,serif;fill:var(--ink);letter-spacing:.005em}.ch-yr{font:500 10px Inter,system-ui,sans-serif;fill:var(--mute);font-variant-numeric:tabular-nums}",
    ".ch-cap{fill:var(--card);fill-opacity:.94;stroke-width:1.6;pointer-events:all}",
    ".ch-in{font:600 11.5px 'Source Serif 4',Georgia,serif;fill:var(--ink)}.ch-pill{fill:var(--card);fill-opacity:.9;stroke:var(--line);stroke-width:1}",
    ".ch-tm{font:italic 500 12px 'Source Serif 4',Georgia,serif;fill:var(--mute)}.ch-gl{stroke:var(--line);stroke-dasharray:2 6;opacity:.9;pointer-events:none}",
    ".ch-e{transition:opacity .18s}.ch-n{cursor:pointer;transition:opacity .18s}.ch-lb{transition:opacity .18s;pointer-events:none}",
    "svg.hl .ch-e:not(.on){opacity:.12}svg.hl .ch-n:not(.on),svg.hl .ch-lb:not(.on){opacity:.35}",
    ".ch-n:hover .ch-rg{stroke-width:3.4}.ch-n .ch-sl{opacity:0}.ch-n.sel .ch-sl{opacity:1}.ch-n:focus{outline:none}.ch-n:focus-visible .ch-sl{opacity:1}",
    ".ch-init{font:600 12px 'Source Serif 4',Georgia,serif;text-anchor:middle;dominant-baseline:central;pointer-events:none}",
    ".ch-bar{position:absolute;left:12px;top:58px;z-index:3;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 10px;max-width:calc(100% - 24px);padding:6px 8px;border:1px solid var(--frame,var(--line));border-radius:16px;background:color-mix(in srgb,var(--card) 92%,transparent);backdrop-filter:blur(8px);box-shadow:0 4px 18px rgb(16 24 40/.12);cursor:default}",
    ".ch-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}",
    ".ch-seg button{height:32px;padding:0 13px;border:0;background:var(--card);color:var(--ink);font:500 13px Inter,system-ui,sans-serif;cursor:pointer}",
    ".ch-seg button+button{border-left:1px solid var(--line)}.ch-seg button[aria-pressed=true]{background:var(--fern);color:var(--fernink)}",
    ".ch-seg button:focus-visible,.ch-x:focus-visible,.ch-zb button:focus-visible{outline:2px solid var(--fern);outline-offset:-2px}",
    ".ch-bar label{display:inline-flex;align-items:center;gap:6px;font:500 12.5px Inter,system-ui,sans-serif;color:var(--mute)}",
    ".ch-bar input[type=search]{height:32px;width:190px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit;padding:0 8px}.ch-bar select{height:32px;max-width:200px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit;padding:0 6px}",
    ".ch-sum{font:12.5px Inter,system-ui,sans-serif;color:var(--mute)}",
    ".ch-x{width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:8px;background:none;color:var(--ink);cursor:pointer}.ch-x:hover{background:var(--sel)}",
    ".ch-zb{position:absolute;right:14px;top:50%;transform:translateY(-50%);z-index:3;display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--card);box-shadow:0 2px 10px rgb(16 24 40/.1)}",
    ".ch-zb button{width:34px;height:34px;border:0;background:none;color:var(--ink);font:500 18px Inter,system-ui,sans-serif;cursor:pointer;display:grid;place-items:center}.ch-zb button+button{border-top:1px solid var(--line)}.ch-zb button:hover{background:var(--sel)}",
    ".legend.ch-key{left:14px;right:auto;width:max-content;bottom:14px;z-index:3;max-height:calc(100% - 150px);overflow:auto;min-width:190px;font:12px Inter,system-ui,sans-serif}.ch-key h6{margin:7px 0 2px;font:700 10.5px Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);opacity:.85}.ch-key li{color:var(--ink);line-height:1.35}.ch-key li small{color:var(--mute);font-size:11.5px}.legend.ch-key.min{min-width:0;width:max-content}.ch-key li svg{width:34px}",
    ".ch-leg{position:absolute;left:14px;bottom:14px;z-index:3;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:color-mix(in srgb,var(--card) 92%,transparent);font:12px Inter,system-ui,sans-serif;line-height:1.8;color:var(--ink);cursor:default}",
    ".ch-leg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px}",
    ".ch-card{position:absolute;right:14px;bottom:14px;z-index:4;width:260px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card);box-shadow:0 8px 24px rgb(16 24 40/.18);cursor:default;display:grid;grid-template-columns:auto 1fr;gap:2px 12px}",
    ".ch-card .ph{grid-row:1/3;width:52px;height:52px;border-radius:50%;background:var(--panel) center/cover;border:2px solid var(--line);display:grid;place-items:center;font:600 20px 'Source Serif 4',Georgia,serif;color:var(--mute)}",
    ".ch-card b{display:block;font:600 16px 'Source Serif 4',Georgia,serif;align-self:end}.ch-card small{color:var(--mute);font-size:12.5px}",
    ".ch-card .acts{grid-column:1/3;display:flex;gap:8px;margin-top:10px}.ch-card .btn{height:30px;padding:0 11px;font-size:13px}",
    ".ch-empty{position:absolute;inset:0;display:grid;place-items:center;color:var(--mute);font:14px Inter,system-ui,sans-serif;text-align:center;padding:30px}",
    ".ch-card .acts{flex-wrap:wrap}.ch-card{width:290px}",
    ".ch-hit{fill:none;stroke:transparent;stroke-width:16;pointer-events:stroke;cursor:pointer}",
    ".ch-sv{position:absolute;z-index:6;width:34px;height:34px;margin:-17px 0 0 -17px;padding:0;border:0;background:none;color:transparent;font-size:0;cursor:pointer}.ch-sv[hidden]{display:none}",
    ".ch-sv::before{content:'';position:absolute;left:50%;top:50%;width:20px;height:1.5px;border-radius:99px;background:var(--svc,var(--ink));transform:translate(-50%,-50%) rotate(var(--sva,-52deg));transition:width .12s}.ch-sv:hover::before,.ch-sv:focus-visible::before{width:26px}",
    ".ch-n.ld-armed .ch-rg{stroke-width:5}.ch-n.ld-armed .ch-sl,.ch-n.ld-target .ch-sl{opacity:1}.ch-n.ld-target .ch-sl{stroke-width:5}.ch-n.ld-bad{opacity:.4}",
    "svg.sh .ch-n:not(.hit),svg.sh .ch-lb:not(.hit){opacity:.2}svg.sh .ch-e{opacity:.2}.ch-n.hit .ch-sl{opacity:1}.ch-n.hit .ch-rg{stroke-width:4.4}",
    ".ch-ev{height:32px;padding:0 12px;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--ink);font:500 13px Inter,system-ui,sans-serif;cursor:pointer}.ch-ev[aria-pressed=true]{background:var(--fern);color:var(--fernink);border-color:var(--fern)}",
    ".ch-rs{width:32px;height:32px;display:grid;place-items:center;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);cursor:pointer;padding:0}.ch-rs:hover{background:var(--sel)}",
    "@media(max-width:600px){.ch-bar{top:54px;left:8px;max-width:calc(100% - 16px);padding:5px;gap:6px}.ch-bar select{max-width:150px;font-size:13px}.ch-bar label{font-size:0;gap:0}.ch-leg{display:none}.ch-zb{top:auto;bottom:14px;transform:none}.ch-card{left:10px;right:10px;width:auto;bottom:10px}.ch-bar select{max-width:118px}.ch-bar input[type=search]{width:130px}.ch-sum{display:none}}",
    "@media(prefers-reduced-motion:reduce){#chV.rd svg.ch-svg>g.ch-main,.ch-e,.ch-n,.ch-lb{transition:none}}",
    "#chLoc{position:absolute;z-index:12;pointer-events:none;border:4px solid var(--fern);animation:locpulse 1.2s ease-in-out infinite}#chLoc b{position:absolute;left:50%;bottom:calc(100% + 8px);transform:translate(-50%,0);animation:locbob .8s ease-in-out infinite;background:var(--fern);color:#fff;font:600 13px/1 Inter,system-ui,sans-serif;padding:7px 12px;border-radius:999px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.3)}#chLoc b::after{content:\"\";position:absolute;left:50%;top:100%;margin-left:-7px;border:7px solid transparent;border-top-color:var(--fern);border-bottom:0}@media(prefers-reduced-motion:reduce){#chLoc,#chLoc b{animation:none}}",
    "@media print{#chV{display:none}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- the family as a tree ---------- */
  function yr(p) { var m = String((p && p.b) || "").match(/\d{4}/); return m ? +m[0] : 0; }
  function NM(p) { var X = window.__frPrefs, l = F.label(p); try { return X && X.cardName ? X.cardName(p, l) : l; } catch (e) { return l; } } /* names as the "Name on cards" setting shows them */
  function given(p) { try { return F.givenOf(p) || F.label(p); } catch (e) { return F.label(p); } }
  function initial(p) { return (F.label(p) || "?").replace(/^[^A-Za-z0-9À-￿]+/, "").charAt(0).toUpperCase() || "?"; }
  function upChain(id) { var out = [], seen = {}, cur = id; for (var i = 0; i < 9 && cur && !seen[cur]; i++) { seen[cur] = 1; out.push(cur); cur = F.parents(cur)[0]; } return out; }
  function ancestorOptions(id) {
    var out = [], seen = {};
    (function up(ids, d) { ids.forEach(function (x) { if (seen[x] || d > 8) return; seen[x] = 1; var p = F.P.get(x); if (p && !p.u && F.children(x).length) out.push({ id: x, d: d }); up(F.parents(x), d + 1); }); })([id], 0);
    return out;
  }
  function defaultFrom(id) { var ch = upChain(id), i = Math.min(3, ch.length - 1); while (i > 0 && (F.P.get(ch[i]) || {}).u) i--; return ch[i]; }
  function build(rootId, gens) {
    var seen = {}, count = { n: 0 }, cap = CAP;
    function mk(id, d, parent) {
      var p = F.P.get(id); seen[id] = 1; count.n++;
      var n = { id: id, p: p, d: d, kids: [], partner: null, parent: parent };
      var ps = F.partners(id).filter(function (q) { return F.P.has(q) && !(F.P.get(q) || {}).u; });
      if (d < gens && count.n < cap) {
        var ks = F.children(id).filter(function (k) { return !seen[k] && F.P.has(k); });
        ks.sort(function (a, b) { return (yr(F.P.get(a)) || 9999) - (yr(F.P.get(b)) || 9999); });
        ks.forEach(function (k) { if (seen[k] || count.n >= cap) return; var kp = F.P.get(k); if (kp.u && !F.children(k).length) return; n.kids.push(mk(k, d + 1, n)); });
      }
      var best = null;
      for (var i = 0; i < ps.length; i++) { var q = ps[i]; if (n.kids.some(function (k) { return k.p.f === q || k.p.m === q; })) { best = q; break; } }
      n.partner = best || (n.kids.length ? ps[0] : null) || null;
      if (n.partner) seen[n.partner] = 1;
      n.leaf = !n.kids.length;
      return n;
    }
    var root = mk(rootId, 0, null), li = 0;
    (function prep(n) {
      if (n.leaf) { n.li = li++; n.h = 0; n.nl = 1; return; }
      n.kids.forEach(prep); n.h = 1 + Math.max.apply(null, n.kids.map(function (k) { return k.h; }));
      n.nl = n.kids.reduce(function (a, k) { return a + k.nl; }, 0); n.li = n.kids.reduce(function (a, k) { return a + k.li; }, 0) / n.kids.length;
    })(root);
    root.total = li; root.count = count.n;
    return root;
  }
  function mkUp(id, d, parent, gens, count) {
    var p = F.P.get(id), n = { id: id, p: p, d: d, kids: [], partner: null, parent: parent }; count.n++;
    if (d < gens && count.n < CAP) F.parents(id).forEach(function (q) { if (!q || !F.P.has(q) || count.n >= CAP || (F.P.get(q) || {}).u) return; n.kids.push(mkUp(q, d + 1, n, gens, count)); });
    n.leaf = !n.kids.length; return n;
  }
  function prepSide(n, side, c) {
    n.side = side;
    if (n.leaf) { n.li = c.i++; n.h = 0; n.nl = 1; return; }
    n.kids.forEach(function (k) { prepSide(k, side, c); });
    n.h = 1 + Math.max.apply(null, n.kids.map(function (k) { return k.h; }));
    n.nl = n.kids.reduce(function (a, k) { return a + k.nl; }, 0); n.li = n.kids.reduce(function (a, k) { return a + k.li; }, 0) / n.kids.length;
  }
  function buildAllTree(root, seeds, gens) {
    var seen = {}, count = { n: 1 }, q = [], c = { i: 0 }; seen[root.id] = 1; if (root.partner) { seen[root.partner] = 1; count.n = 2; }
    function add(n, x, rel, side) { if (!x || seen[x] || !F.P.has(x) || count.n >= CAP) return; seen[x] = 1; count.n++; var k = { id: x, p: F.P.get(x), d: n.d + 1, g: (n.g || 0) + (rel === "p" ? -1 : rel === "c" ? 1 : 0), kids: [], partner: null, parent: n, rel: rel, s0: side }; n.kids.push(k); q.push(k); }
    function expand(n, pid, side) {
      /* side may be a function (single root, Ladder): first parent left, second right, partners and children right */
      var sf = typeof side === "function" ? side : function () { return side; }, pl = F.parents(pid).filter(function (x) { return x && F.P.has(x); });
      if (typeof side === "function" && pl.length > 1 && (F.P.get(pl[0]) || {}).s === "F" && (F.P.get(pl[1]) || {}).s === "M") pl.reverse();
      F.parents(pid).forEach(function (x) { if (!x || !F.P.has(x)) return; var sd = sf("p", pl.indexOf(x)); if ((F.P.get(x) || {}).u) { seen[x] = 1; F.children(x).forEach(function (y) { add(n, y, "b", sd); }); } else add(n, x, "p", sd); });
      F.partners(pid).forEach(function (x) { if (x && F.P.has(x) && !(F.P.get(x) || {}).u) add(n, x, "s", sf("s", 0)); });
      F.children(pid).slice().sort(function (a, b) { return (yr(F.P.get(a)) || 9999) - (yr(F.P.get(b)) || 9999); }).forEach(function (x) { if (x && F.P.has(x) && !(F.P.get(x) || {}).u) add(n, x, "c", sf("c", 0)); });
    }
    if (root.split) { var sp = splitParents(root.id); sp.forEach(function (x, i) { add(root, x, "p", i ? "R" : "L"); }); F.children(root.id).forEach(function (y) { if ((F.P.get(y) || {}).u) return; add(root, y, "c", "R"); }); }
    seeds.forEach(function (sd) { expand(sd[0], sd[1], sd[2]); });
    for (var i = 0; i < q.length && count.n < CAP; i++) { var n = q[i]; if (n.d < gens) expand(n, n.id, n.s0); }
    if (root.both && !root.partner && !root.kids.length) { root.both = false; delete root.nlS; }
    q.forEach(function (n) { n.leaf = !n.kids.length; });
    if (root.both) {
      var cl = { i: 0 }, cr = { i: 0 }; root.kids.forEach(function (k) { prepSide(k, k.s0, k.s0 === "L" ? cl : cr); });
      root.nlS.L = cl.i; root.nlS.R = cr.i; root.leaf = !root.kids.length;
      root.h = root.leaf ? 0 : 1 + Math.max.apply(null, root.kids.map(function (k) { return k.h; })); root.nl = cl.i + cr.i; root.total = Math.max(cl.i, cr.i, 1);
    } else { root.leaf = !root.kids.length; prepSide(root, undefined, c); root.total = c.i; }
    /* for the Ring: a generation per person, and the couple's own children get a zone between the two sides */
    root.gen = true; root.g = 0;
    var zc = { L: { i: 0 }, R: { i: 0 }, K: { i: 0 } };
    function zli(n, z, c) { n.zone = z; if (!n.kids.length) { n.zli = c.i++; return; } n.kids.forEach(function (k) { zli(k, z, c); }); n.zli = n.kids.reduce(function (a, k) { return a + k.zli; }, 0) / n.kids.length; }
    if (root.both) root.kids.forEach(function (k) { var z = k.rel === "c" ? "K" : k.s0; zli(k, z, zc[z]); }); else root.kids.forEach(function (k) { zli(k, "R", zc.R); });
    root.zn = { L: zc.L.i, R: zc.R.i, K: zc.K.i };
    root.count = count.n; return root;
  }
  function buildAll(id, gens, split) {
    var root = { id: id, p: F.P.get(id), d: 0, g: 0, kids: [], partner: null, parent: null, rel: "" };
    if (!split) return buildAllTree(root, [[root, id, ""]], gens);
    root.both = true; root.nlS = { L: 0, R: 0 };
    return buildAllTree(root, [[root, id, function (kind, i) { return kind === "p" && i === 0 ? "L" : "R"; }]], gens);
  }
  /* a person with no partner: father's family on one side (left), mother's on the other (right) */
  function splitParents(id) {
    var ps = F.parents(id).filter(function (q) { return q && F.P.has(q) && !(F.P.get(q) || {}).u; });
    if (ps.length > 1 && (F.P.get(ps[0]) || {}).s === "F" && (F.P.get(ps[1]) || {}).s !== "F") ps = [ps[1], ps[0]];
    return ps.slice(0, 2);
  }
  function canSplit(id) { return splitParents(id).length === 2; }
  function buildUpSplit(id, gens) {
    var count = { n: 1 }, cl = { i: 0 }, cr = { i: 0 }, root = { id: id, p: F.P.get(id), d: 0, kids: [], partner: null, parent: null, both: true, nlS: { L: 0, R: 0 } };
    splitParents(id).forEach(function (q, i) { var k = mkUp(q, 1, root, gens, count); root.kids.push(k); prepSide(k, i ? "R" : "L", i ? cr : cl); });
    root.nlS.L = cl.i; root.nlS.R = cr.i; root.leaf = !root.kids.length;
    root.h = root.leaf ? 0 : 1 + Math.max.apply(null, root.kids.map(function (k) { return k.h; }));
    root.nl = cl.i + cr.i; root.total = Math.max(cl.i, cr.i, 1); root.count = count.n; return root;
  }
  function buildAllSplit(id, gens) { var root = { id: id, p: F.P.get(id), d: 0, g: 0, kids: [], partner: null, parent: null, both: true, split: true, nlS: { L: 0, R: 0 }, rel: "" }; return buildAllTree(root, [], gens); }
  function buildAllCouple(a, b, gens) { var root = { id: a, p: F.P.get(a), d: 0, g: 0, kids: [], partner: b, parent: null, both: true, nlS: { L: 0, R: 0 }, rel: "" }; return buildAllTree(root, [[root, a, "L"], [root, b, "R"]], gens); }
  function buildUp(id, gens) { var count = { n: 0 }, root = mkUp(id, 0, null, gens, count), c = { i: 0 }; prepSide(root, undefined, c); root.total = c.i; root.count = count.n; return root; }
  function buildBoth(a, b, gens) {
    var count = { n: 0 }, A = mkUp(a, 0, null, gens, count), B = mkUp(b, 0, null, gens, count), cl = { i: 0 }, cr = { i: 0 };
    var root = { id: a, p: F.P.get(a), d: 0, kids: [], partner: b, parent: null, both: true, nlS: { L: 0, R: 0 } };
    A.kids.forEach(function (k) { k.parent = root; root.kids.push(k); prepSide(k, "L", cl); });
    B.kids.forEach(function (k) { k.parent = root; root.kids.push(k); prepSide(k, "R", cr); });
    root.nlS.L = cl.i; root.nlS.R = cr.i; root.leaf = !root.kids.length;
    root.h = root.leaf ? 0 : 1 + Math.max.apply(null, root.kids.map(function (k) { return k.h; }));
    root.nl = cl.i + cr.i; root.total = Math.max(cl.i, cr.i, 1); root.count = count.n; return root;
  }
  var BLUE = ["var(--sblue)", "color-mix(in oklab,var(--sblue) 55%,#3aa6b0)", "color-mix(in oklab,var(--sblue) 55%,#8a7fd0)"];
  var OCHRE = ["var(--zochre)", "color-mix(in oklab,var(--zochre) 55%,#d0653a)", "color-mix(in oklab,var(--zochre) 55%,#a9b040)"];
  function colour(root) {
    var bi = 0, oi = 0;
    (function walk(n, inh, depth) {
      var sd = n.p && n.p.sd, c = inh;
      if (depth > 0 && (depth === 1 || n.kids.length)) { if (sd === "s") c = BLUE[(depth === 1 ? 0 : bi++) % 3]; else if (sd === "z") c = OCHRE[(depth === 1 ? 0 : oi++) % 3]; }
      if (depth > 0 && !n.kids.length) c = sd === "s" ? (inh && /sblue/.test(inh) ? inh : BLUE[0]) : sd === "z" ? (inh && /zochre/.test(inh) ? inh : OCHRE[0]) : inh;
      n.c = c || "var(--mute)";
      n.kids.forEach(function (k) { walk(k, n.c, depth + 1); });
    })(root, "var(--frame)", 0);
  }

  /* ---------- faces ---------- */
  var PH = { face: {}, own: {} };
  function photoIndex() {
    var face = {}, own = {};
    (F.state.people || []).forEach(function (q) {
      (q.docs || []).forEach(function (d) {
        if (!F.fileImg(d) || d.gs || d.sr || d.vm) return;
        if (!own[q.id]) own[q.id] = d;
        (Array.isArray(d.tg) ? d.tg : []).forEach(function (t) { if (t && t.p && !face[t.p]) face[t.p] = { d: d, t: t }; });
      });
    });
    return { face: face, own: own };
  }
  function faceFor(id) {
    var x = PH.face[id], url;
    if (x) { url = F.fileUrl(x.d); if (url) return { url: url, t: x.t }; }
    x = PH.own[id]; if (x) { url = F.fileUrl(x); if (url) return { url: url, t: null }; }
    return null;
  }
  function hasFace(id) { return !!faceFor(id); } /* a pill carries a photo thumbnail only when the person has a photo; otherwise it is just the name */
  function loadImg(url) {
    if (imgs[url]) return imgs[url];
    return (imgs[url] = new Promise(function (res) { var im = new Image(); im.onload = function () { res({ w: im.naturalWidth || 1, h: im.naturalHeight || 1 }); }; im.onerror = function () { res(null); }; im.src = url; }));
  }
  function fillFace(slot, x, y, r, f, mine) {
    loadImg(f.url).then(function (sz) {
      if (!sz || mine !== drawId || !slot.isConnected) return;
      var W = sz.w, H = sz.h, sx, sy, sw, sh;
      if (f.t && f.t.w > 0 && f.t.h > 0) { sx = f.t.x * W; sy = f.t.y * H; sw = f.t.w * W; sh = f.t.h * H; }
      else { var m = Math.min(W, H); sw = sh = m; sx = (W - m) / 2; sy = (H - m) / 4; }
      var k = 2 * r / Math.max(sw, sh);
      el("image", { href: f.url, x: x - (sx + sw / 2) * k, y: y - (sy + sh / 2) * k, width: W * k, height: H * k, preserveAspectRatio: "none" }, slot);
      var tx = slot.querySelector(".ch-init"); if (tx) tx.remove();
    });
  }

  /* ---------- drawing helpers ---------- */
  function el(t, a, p, tx) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (tx != null) e.textContent = tx; if (p) p.appendChild(e); return e; }
  function flat(n, out) { out.push(n); n.kids.forEach(function (k) { flat(k, out); }); return out; }
  function nodeName(n) { return n.leaf && !n.partner ? NM(n.p) : n.partner ? given(n.p) + " & " + given(F.P.get(n.partner)) : NM(n.p); }
  function wOf(d) { return Math.max(1.8, 5.4 - d * 1.05); }
  var S, GM, GL, GE, GN, DEFS, LB = [];
  function avatar(g, x, y, r, id, p, c, filled) {
    var a = el("g", { "data-pid": id }, g), cid = "chc" + (++uid);
    el("circle", { cx: x, cy: y, r: r + 2.2, fill: "var(--card)", filter: "url(#chSh)" }, a);
    el("circle", { cx: x, cy: y, r: r, fill: filled ? c : "var(--card)" }, a);
    el("clipPath", { id: cid }, DEFS).appendChild(el("circle", { cx: x, cy: y, r: r }));
    var slot = el("g", { "clip-path": "url(#" + cid + ")" }, a);
    el("text", { x: x, y: y + 1, "class": "ch-init", style: "font-size:" + Math.round(r * .95) + "px", fill: filled ? "var(--fernink)" : c }, slot, initial(p));
    var f = faceFor(id); if (f) fillFace(slot, x, y, r, f, drawId);
    el("circle", { "class": "ch-rg", cx: x, cy: y, r: r, fill: "none", stroke: c, "stroke-width": 2.6 }, a);
    return a;
  }
  function drawNode(n, x, y, ax, ay) {
    var gg = el("g", { "class": "ch-n", "data-id": n.id, tabindex: "0", role: "button", "aria-label": F.label(n.p) }, GN);
    el("title", {}, gg, F.label(n.p) + (n.partner ? " & " + F.label(F.P.get(n.partner)) : ""));
    var r = n.leaf ? 13 : n.d === 0 ? 15 : 12; n.r = r;
    el("circle", { "class": "ch-sl", cx: x, cy: y, r: (n.partner && !n.leaf ? r * 1.95 : r) + (n.partner && !n.leaf ? 14 : 8), fill: "none", stroke: "var(--fern)", "stroke-width": 2.5 }, gg);
    if (n.partner && !n.leaf) { ax = ax == null ? 1 : ax; ay = ay || 0; avatar(gg, x - ax * r * .95, y - ay * r * .95, r, n.id, n.p, n.c, true); avatar(gg, x + ax * r * .95, y + ay * r * .95, r, n.partner, F.P.get(n.partner), n.c, true); n.r = r * 1.95; }
    else avatar(gg, x, y, r, n.id, n.p, n.c, !n.leaf);
    n.gx = gg; return gg;
  }
  function childOf(n) { if (REL) { var pa0 = n.parent; if (!pa0) return ""; return n.rel === "p" ? (pa0.both ? (n.side === "L" || !pa0.partner ? pa0.id : pa0.partner) : pa0.id) : n.rel === "c" ? n.id : ""; } if (MODE === "down") return n.id; var pa = n.parent; if (!pa) return ""; return pa.both ? (n.side === "L" || !pa.partner ? pa.id : pa.partner) : pa.id; }
  function edge(d, n, w, extra) {
    var a = { d: d, fill: "none", stroke: n.c, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round", "class": "ch-e", "data-to": n.id, "data-from": n.parent ? n.parent.id : "" };
    for (var k in extra || {}) a[k] = extra[k];
    var e = el("path", a, GE), ch = a["data-arc"] ? "" : childOf(n);
    if (ch) el("path", { d: d, "class": "ch-hit", "data-sv": ch, "data-col": n.c, "data-w": w }, GH);
    return e;
  }
  function label(n, x, y, anchor, o) {
    o = o || {};
    var g = el("g", { "class": "ch-lb", "data-to": n.id }, GL);
    var t = el("text", { x: x, y: y, "class": o.cls || "ch-nm", "text-anchor": anchor || "middle", "dominant-baseline": "central" }, g);
    t.appendChild(document.createTextNode(o.text || nodeName(n)));
    if (n.leaf) { var y1 = yr(n.p); if (y1) el("tspan", { "class": "ch-yr", dx: 6 }, t, String(y1)); }
    if (o.rot != null) t.setAttribute("transform", "rotate(" + o.rot + " " + x + " " + y + ")");
    LB.push({ g: g, t: t, x: x, y: y, dx: o.dx || 0, dy: o.dy || 0, pill: !!o.pill, rot: o.rot != null });
  }
  function hit(a, b) { return a.x < b.x + b.width + 3 && a.x + a.width + 3 > b.x && a.y < b.y + b.height + 1 && a.y + a.height + 1 > b.y; }
  function settle() { /* nudge unrotated labels off each other, then give inner names a soft pill */
    var placed = [];
    LB.forEach(function (L) {
      if (L.rot) return;
      var b = L.t.getBBox(), tries = 0, box = { x: b.x, y: b.y, width: b.width, height: b.height }, mx = 0, my = 0;
      while ((L.dx || L.dy) && tries < 14 && placed.some(function (p) { return hit(box, p); })) { mx += L.dx * 7; my += L.dy * 7; box = { x: b.x + mx, y: b.y + my, width: b.width, height: b.height }; tries++; }
      if (mx || my) { L.t.setAttribute("x", L.x + mx); L.t.setAttribute("y", L.y + my); [].forEach.call(L.t.querySelectorAll("tspan"), function () { }); }
      placed.push(box);
      if (L.pill) { var px = 6, py = 3, h = box.height + 2 * py - 2, rc = el("rect", { x: box.x - px, y: box.y + 1 - py + 1, width: box.width + 2 * px, height: h, rx: h / 2, "class": "ch-pill" }); L.g.insertBefore(rc, L.t); }
    });
  }
  function medianYear(arr) { var ys = arr.map(function (n) { return yr(n.p); }).filter(Boolean).sort(function (a, b) { return a - b; }); return ys.length ? ys[Math.floor(ys.length / 2)] : 0; }

  /* ---------- the three styles ---------- */
  /* Ladder: the two parents of a person sit as separate circles, so join each couple with the site's marriage line (status picks the style) */
  var MCLS = { eng: "cpl unm", par: "cpl unm", sep: "cpl sep", div: "cpl divd", ann: "cpl divd", wid: "cpl wid" };
  function mStatus(a, b) {
    var fs = (F.state && F.state.fams) || [], f = null;
    for (var i = 0; i < fs.length; i++) if (fs[i].p && fs[i].p.indexOf(a) >= 0 && fs[i].p.indexOf(b) >= 0) { f = fs[i]; break; }
    var k = f && f.st ? f.st : f && f.x ? "sep" : "mar"; return MCLS[k] || "mar";
  }
  function coupleLines(all, X, Y, hOf) {
    all.forEach(function (n) {
      if (MODE === "down" || n.kids.length < 2) return;
      for (var i = 0; i < n.kids.length; i++) for (var j = i + 1; j < n.kids.length; j++) {
        var a = n.kids[i], b = n.kids[j];
        if (REL && (a.rel !== "p" || b.rel !== "p")) continue;
        if (a.side !== b.side || Math.abs(X(a) - X(b)) > 1 || F.partners(a.id).indexOf(b.id) < 0) continue;
        var ya = Y(a), yb = Y(b), top = Math.min(ya, yb), bot = Math.max(ya, yb), ta = ya <= yb ? a : b, tb = ya <= yb ? b : a;
        var y0 = top + hOf(ta) / 2, y1 = bot - hOf(tb) / 2; if (y1 - y0 < 2) continue;
        if (all.some(function (m) { return m !== a && m !== b && Math.abs(X(m) - X(a)) < 1 && Y(m) > top && Y(m) < bot; })) continue;
        var cls = mStatus(a.id, b.id), st = null; try { st = F.lineSty && F.lineSty(cls); } catch (e) { }
        var at = { d: "M" + X(a) + " " + y0 + "V" + y1, fill: "none", stroke: st ? st.c : "var(--fern)", "stroke-width": Math.max(2.4, st ? st.w : 2.4), "stroke-linecap": st && st.d ? st.cap : "round", "class": "ch-mar" };
        if (st && st.d) at["stroke-dasharray"] = st.d;
        var el0 = el("path", at, GE); el("title", {}, el0, F.label(a.p) + " & " + F.label(b.p));
      }
    });
  }
  /* Ladder: every person is a pill with the avatar at the left and the full name; a couple is two pills joined in one frame */
  function pillOf(g, x, y, w, p, id, c, filled, lead) {
    var r = 12, ax = x - w / 2 + 6 + r, a = el("g", { "data-pid": id }, g), f = faceFor(id), tx0 = x - w / 2 + 14;
    if (f) {
      var cid = "chc" + (++uid);
      el("circle", { cx: ax, cy: y, r: r, fill: "var(--card)", stroke: c, "stroke-width": 1.6 }, a);
      el("clipPath", { id: cid }, DEFS).appendChild(el("circle", { cx: ax, cy: y, r: r }));
      fillFace(el("g", { "clip-path": "url(#" + cid + ")" }, a), ax, y, r, f, drawId); tx0 = ax + r + 8;
    }
    var t = el("text", { x: tx0, y: y, "class": "ch-nm", "text-anchor": "start", "dominant-baseline": "central" }, g);
    t.appendChild(document.createTextNode(NM(p)));
    var y1 = lead ? yr(p) : 0; if (y1) el("tspan", { "class": "ch-yr", dx: 6 }, t, String(y1));
  }
  function drawRect(root) {
    var all = flat(root, []), ph = window.innerWidth < 600;
    /* column = generation: Everyone mode uses the person's real generation (g) so siblings and cousins sit with their own age group; ancestors run outward, then each side's descendants follow */
    var TC = function (n) { return n.d || 0; };
    if (REL) {
      var A = { L: 0, R: 0, "": 0 }; all.forEach(function (n) { if (n.g < 0) A[n.side || ""] = Math.max(A[n.side || ""], -n.g); });
      TC = function (n) { var g = n.g || 0; return g < 0 ? -g : g > 0 ? A[n.side || ""] + g : 0; };
    }
    if (REL) { /* rows of the Everyone chart: smaller branches first keeps the connectors from cutting across each other */
      var cmp = function (a, b) { return (a.nl || 1) - (b.nl || 1); };
      var rl = function (n, c) { if (!n.kids.length) { n.li = c.i++; return; } n.kids = n.kids.slice().sort(cmp); n.kids.forEach(function (k) { rl(k, c); }); n.li = n.kids.reduce(function (t, k) { return t + k.li; }, 0) / n.kids.length; };
      if (root.both) { var cl = { i: 0 }, cr = { i: 0 }; root.kids = root.kids.slice().sort(cmp); root.kids.forEach(function (k) { rl(k, k.side === "L" ? cl : cr); }); root.nlS.L = cl.i; root.nlS.R = cr.i; } else { var c0 = { i: 0 }; rl(root, c0); root.total = c0.i; }
    }
    var both = !!root.both, sp = 44, y0 = 90, rr = 12, ROW = 30, GAPX = ph ? 44 : 70, SK = function (n) { return n.side === "L" ? "L" : "R"; };
    /* measure every name once */
    var mt = el("text", { "class": "ch-nm", visibility: "hidden" }, S), TW = function (str) { mt.textContent = str; return mt.getComputedTextLength(); };
    all.forEach(function (n) {
      n.rows = [{ p: n.p, id: n.id }]; n.sbs = n === root && both && !!n.partner && !!F.P.get(n.partner);
      if (n.sbs || (n.partner && !n.leaf)) n.rows.push({ p: F.P.get(n.partner), id: n.partner });
      var rw = n.rows.map(function (r) { return (hasFace(r.id) ? 6 + 24 + 8 : 14) + TW(NM(r.p)) + (n.leaf && yr(r.p) ? 6 + 28 : 0) + 14; });
      if (n.sbs) { n.rw = rw; n.w = rw[0] + rw[1] + 44; n.h = ROW; } /* the couple at the centre: each partner beside their own family, linked by the marriage line between them */
      else { n.w = Math.max.apply(null, rw); n.h = ROW * n.rows.length; }
    });
    mt.remove();
    var hOf = function (n) { return n.h; };
    var NL = both ? Math.max(root.nlS.L, root.nlS.R, 1) : root.total, yc = y0 + (NL - 1) * sp / 2;
    var dr = function (n) { return n.side === "L" ? -1 : 1; };
    var Y = function (n) { return !both ? y0 + n.li * sp : n === root ? yc : yc + (n.li - (root.nlS[n.side] - 1) / 2) * sp; };
    { /* keep the pills of one column a little apart: nudge them down where they bunch up */
      var Y0 = Y, YM = {}, byc = {};
      all.forEach(function (n) { var k = TC(n) === 0 ? "0" : SK(n) + "|" + TC(n); (byc[k] = byc[k] || []).push({ n: n, y: Y0(n) }); });
      Object.keys(byc).forEach(function (k) { var a = byc[k].sort(function (u, v) { return u.y - v.y; }), prev = -1e9, ph0 = 0;
        a.forEach(function (o) { o.y = Math.max(o.y, prev + (ph0 + o.n.h) / 2 + 14); prev = o.y; ph0 = o.n.h; YM[o.n.id + "|" + (o.n.side || "")] = o.y; }); });
      Y = function (n) { var v = YM[n.id + "|" + (n.side || "")]; return v == null ? Y0(n) : v; };
    }
    /* Everyone: a family is one join line, shared by the parents and all their children, set in the gap between their two columns */
    var FAMS = [], FAMK = {}, GL = {}, GW = { L: {}, R: {} };
    if (REL) {
      var NB = {}; all.forEach(function (n) { NB[n.id] = n; if (n.partner && n.rows.length > 1) NB[n.partner] = n; });
      all.forEach(function (c) { c.rows.forEach(function (r) {
        var ps = [], sp0 = {}; F.parents(r.id).forEach(function (q) { var pn = NB[q]; if (pn && pn !== c && !sp0[pn.id]) { sp0[pn.id] = 1; ps.push(pn); } });
        if (!ps.length) return;
        var key = ps.map(function (q) { return q.id; }).sort().join("+"), fm = FAMK[key];
        if (!fm) { fm = FAMK[key] = { parents: ps, kids: [], rid: {}, id: "F" + FAMS.length }; FAMS.push(fm); }
        if (fm.kids.indexOf(c) < 0) { fm.kids.push(c); fm.rid[c.id] = r.id; }
      }); });
      var JP = {}; /* partners who are parents together are already joined by their family line */
      FAMS.forEach(function (fm) { for (var i = 0; i < fm.parents.length; i++) for (var j = i + 1; j < fm.parents.length; j++) { JP[fm.parents[i].id + "|" + fm.parents[j].id] = JP[fm.parents[j].id + "|" + fm.parents[i].id] = 1; } });
      all.forEach(function (n) { var bs = n.kids.filter(function (k) { return k.rel === "b"; }); if (!bs.length) return; var fm = { parents: [], kids: [n].concat(bs), rid: {}, id: "F" + FAMS.length }; fm.kids.forEach(function (m) { fm.rid[m.id] = m.id; }); FAMS.push(fm); });
      FAMS.forEach(function (fm) {
        var pn = fm.parents[0], kn = fm.kids[0], sd = (pn && pn.side) || kn.side || "R", cc = TC(kn), pc = pn ? TC(pn) : cc + 1;
        fm.side = sd === "L" ? "L" : "R"; fm.cm = Math.max(0, pc > cc ? cc : cc - 1);
        var ys = fm.parents.concat(fm.kids).map(Y); fm.y0 = Math.min.apply(null, ys); fm.y1 = Math.max.apply(null, ys);
        var gk = fm.side + "|" + fm.cm; (GL[gk] = GL[gk] || []).push(fm);
      });
      Object.keys(GL).forEach(function (gk) { var a = GL[gk].sort(function (u, v) { return u.y0 - v.y0 || u.y1 - v.y1; }), ends = [];
        a.forEach(function (fm) { var l = 0; while (ends[l] != null && ends[l] > fm.y0 - 8) l++; ends[l] = fm.y1; fm.lane = l; });
        GL[gk].lanes = ends.length; var q = gk.split("|"); GW[q[0]][+q[1] + 1] = Math.max(GAPX, 14 * (ends.length + 1)); });
    }
    /* column positions: widest pill of each column plus a gap; the middle column is shared by both sides */
    var CW = { L: {}, R: {} }, mx = { L: 0, R: 0 }, w0 = 0;
    all.forEach(function (n) { var c = TC(n), k = SK(n); if (c === 0) w0 = Math.max(w0, n.w); else { CW[k][c] = Math.max(CW[k][c] || 0, n.w); mx[k] = Math.max(mx[k], c); } });
    var POS = { L: [0], R: [0] };
    ["L", "R"].forEach(function (k) { for (var c = 1; c <= mx[k]; c++) POS[k][c] = POS[k][c - 1] + (c === 1 ? w0 : CW[k][c - 1] || 0) / 2 + (GW[k][c] || GAPX) + (CW[k][c] || 0) / 2; });
    var xc = (both ? (ph ? 30 : 50) + (POS.L[mx.L] || 0) + (mx.L ? CW.L[mx.L] / 2 : w0 / 2) : (ph ? 30 : 50) + w0 / 2);
    var X = function (n) { return xc + dr(n) * POS[SK(n)][TC(n)]; };
    var laneX = function (fm) { var k = fm.side, c = fm.cm, L = GL[k + "|" + c].lanes, gw = GW[k][c + 1] || GAPX, w = c === 0 ? w0 : CW[k][c] || 0; return xc + (k === "L" ? -1 : 1) * (POS[k][c] + w / 2 + (fm.lane + 1) * gw / (L + 1)); };
    var maxY = 0; all.forEach(function (n) { maxY = Math.max(maxY, Y(n)); });
    var cols = {}; all.forEach(function (n) { var k = (n.side || "") + TC(n); (cols[k] = cols[k] || []).push(n); });
    /* a column with no birth years of its own borrows the same generation from the other side, else steps 30 years from its nearest dated column */
    var cy = {}; Object.keys(cols).forEach(function (h) { cy[h] = medianYear(cols[h]); });
    var cyAt = function (h) { var c = +h.replace(/^\D*/, ""), sd = h.charAt(0) === "L" || h.charAt(0) === "R" ? h.charAt(0) : "";
      if (cy[h]) return cy[h];
      var o = sd ? (sd === "L" ? "R" : "L") + c : "";
      if (o && cy[o]) return cy[o];
      for (var d = 1; d < 12; d++) for (var sg = -1; sg <= 1; sg += 2) { var k = sd + (c + sg * d); if (cy[k]) return cy[k] - sg * d * 30; }
      return 0; };
    Object.keys(cols).forEach(function (h) { var x = X(cols[h][0]), y = cyAt(h);
      el("line", { x1: x, y1: y0 - 36, x2: x, y2: maxY + 40, "class": "ch-gl" }, GM);
      if (y) el("text", { x: x, y: y0 - 50, "class": "ch-tm", "text-anchor": "middle" }, GM, "c. " + y); });
    /* connectors: right angles, the upright part in the gap between two columns, ending on the edge of a pill */
    /* all the lines of one family share one upright, kept next to the older person (the parent), so they never cut across another family's lines */
    var CR = {}, LN = {}, nl = {}; /* right-hand edge of each column, and one lane per parent for lines that stay inside a column */
    all.forEach(function (n) { var ck = TC(n) === 0 ? "0" : SK(n) + "|" + TC(n); CR[ck] = Math.max(CR[ck] == null ? -1e9 : CR[ck], X(n) + n.w / 2); });
    all.forEach(function (n) { var ck = TC(n) === 0 ? "0" : SK(n) + "|" + TC(n); n.kids.forEach(function (k) { if (X(k) === X(n) && LN[n.id] == null) { nl[ck] = (nl[ck] || 0) + 1; LN[n.id] = nl[ck] - 1; } }); });
    var gm = {}, own = function (n, k) { return REL ? ((n.g || 0) <= (k.g || 0) ? n : k) : MODE === "down" ? n : k; };
    all.forEach(function (n) { n.kids.forEach(function (k) { if (X(k) === X(n)) return; var o = own(n, k), t = o === n ? k : n, key = o.id + "|" + TC(t), g = Math.abs(X(k) - X(n)) - n.w / 2 - k.w / 2; gm[key] = Math.min(gm[key] == null ? 1e9 : gm[key], g); }); });
    all.forEach(function (n) { n.kids.forEach(function (k) {
      if (REL && (k.rel === "p" || k.rel === "c" || k.rel === "b" || (k.rel === "s" && JP[n.id + "|" + k.id]))) return;
      var xa = X(n), ya = Y(n), xb = X(k), yb = Y(k), d1 = xb > xa ? 1 : xb < xa ? -1 : 0, xaE, xbE, xm, d;
      if (d1) { var ow = own(n, k), ot = ow === n ? k : n, sg = X(ot) > X(ow) ? 1 : -1; xaE = xa + d1 * n.w / 2; xbE = xb - d1 * k.w / 2; xm = X(ow) + sg * ow.w / 2 + sg * Math.max(10, gm[ow.id + "|" + TC(ot)] || 20) / 2; }
      else { var ck0 = TC(n) === 0 ? "0" : SK(n) + "|" + TC(n); xaE = xa + n.w / 2; xbE = xb + k.w / 2; xm = CR[ck0] + 22 + 9 * (LN[n.id] || 0); }
      var h1 = xm >= xaE ? 1 : -1, h2 = xbE >= xm ? 1 : -1, rs = yb >= ya ? 1 : -1, r2 = Math.max(0, Math.min(rr, Math.abs(yb - ya) / 2, Math.abs(xm - xaE) - 1, Math.abs(xbE - xm) - 1));
      if (Math.abs(yb - ya) < 1) d = "M" + xaE + " " + ya + " H" + xbE;
      else d = "M" + xaE + " " + ya + " H" + (xm - h1 * r2) + " Q" + xm + " " + ya + " " + xm + " " + (ya + rs * r2) + " V" + (yb - rs * r2) + " Q" + xm + " " + yb + " " + (xm + h2 * r2) + " " + yb + " H" + xbE;
      edge(d, k, wOf(k.d));
    }); });
    FAMS.forEach(function (fm) {
      var xl = laneX(fm), mem = fm.parents.concat(fm.kids), wd = wOf(Math.min.apply(null, mem.map(function (m) { return m.d || 0; }))), legs = [], ye = [];
      mem.forEach(function (m) {
        var x0 = X(m), dx = xl >= x0 ? 1 : -1, xE = x0 + dx * m.w / 2, y = Y(m), pts = [[xE, y]], cy = y, px = xE;
        /* a leg that has to pass other columns slips through the space between their pills instead of crossing one */
        var obs = {}; all.forEach(function (q) { if (q === m) return; var qx = X(q), q0 = qx - q.w / 2, q1 = qx + q.w / 2; if (q1 > Math.min(xE, xl) && q0 < Math.max(xE, xl)) (obs[Math.round(qx)] = obs[Math.round(qx)] || []).push(q); });
        Object.keys(obs).map(Number).sort(function (u, v) { return dx * (u - v); }).forEach(function (k) {
          var col = obs[k], hit = function (yy) { return col.some(function (q) { return Math.abs(Y(q) - yy) < q.h / 2 + 5; }); };
          if (!hit(cy)) return;
          var cand = []; col.forEach(function (q) { cand.push(Y(q) - q.h / 2 - 8, Y(q) + q.h / 2 + 8); });
          cand = cand.filter(function (yy) { return !hit(yy); }).sort(function (u, v) { return Math.abs(u - cy) - Math.abs(v - cy); });
          if (!cand.length) return;
          var near = Math.min.apply(null, col.map(function (q) { return dx > 0 ? X(q) - q.w / 2 : -(X(q) + q.w / 2); })); near = dx > 0 ? near : -near;
          var jx = Math.abs(px - near) > 40 ? near - dx * 14 : (px + near) / 2; pts.push([jx, cy], [jx, cand[0]]); cy = cand[0]; px = jx;
        });
        pts.push([xl, cy]); ye.push(cy);
        var d = "M" + pts.map(function (q) { return q[0] + " " + q[1]; }).join(" L");
        legs.push({ m: m, d: d });
      });
      var ya0 = Math.min.apply(null, mem.map(Y).concat(ye)), yb0 = Math.max.apply(null, mem.map(Y).concat(ye));
      legs.forEach(function (lg) { var m = lg.m, kid = fm.kids.indexOf(m) >= 0, w = wOf(m.d || 0);
        el("path", { d: lg.d, fill: "none", stroke: m.c, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round", "class": "ch-e", "data-to": m.id, "data-from": fm.id }, GE);
        if (kid) el("path", { d: lg.d, "class": "ch-hit", "data-sv": fm.rid[m.id] || m.id, "data-col": m.c, "data-w": w }, GH); });
      if (yb0 - ya0 > .5) el("path", { d: "M" + xl + " " + ya0 + " V" + yb0, fill: "none", stroke: (fm.parents[0] || fm.kids[0]).c, "stroke-width": wd, "stroke-linecap": "round", "class": "ch-e", "data-to": (fm.parents[0] || fm.kids[0]).id, "data-from": fm.id }, GE);
    });
    coupleLines(all, X, Y, hOf);
    all.forEach(function (n) {
      var x = X(n), y = Y(n), h = n.h, w = n.w, g = el("g", { "class": "ch-n", "data-id": n.id, tabindex: "0", role: "button", "aria-label": F.label(n.p) }, GN);
      el("title", {}, g, n.rows.map(function (r) { return F.label(r.p); }).join(" & "));
      el("rect", { "class": "ch-sl", x: x - w / 2 - 5, y: y - h / 2 - 5, width: w + 10, height: h + 10, rx: 20, fill: "none", stroke: "var(--fern)", "stroke-width": 2.5 }, g);
      if (n.sbs) {
        var xl = x - w / 2, st = null; try { st = F.lineSty && F.lineSty(mStatus(n.id, n.partner)); } catch (e) { }
        n.rows.forEach(function (r, i) { var pw = n.rw[i], px = i ? x + w / 2 - pw : xl;
          el("rect", { "class": "ch-rg", x: px, y: y - h / 2, width: pw, height: h, rx: 15, fill: "color-mix(in srgb, " + n.c + " 10%, var(--card))", stroke: n.c, "stroke-width": 2.4, filter: "url(#chSh)" }, g);
          pillOf(g, px + pw / 2, y, pw, r.p, r.id, n.c, true, false); });
        el("line", { x1: xl + n.rw[0], x2: x + w / 2 - n.rw[1], y1: y, y2: y, stroke: st ? st.c : n.c, "stroke-width": Math.max(2.4, st ? st.w : 2.4), "stroke-dasharray": st && st.d ? st.d : "", "stroke-linecap": "butt" }, g);
      } else {
        el("rect", { "class": "ch-rg", x: x - w / 2, y: y - h / 2, width: w, height: h, rx: n.rows.length > 1 ? 16 : 15, fill: "color-mix(in srgb, " + n.c + " 10%, var(--card))", stroke: n.c, "stroke-width": 2.4, filter: "url(#chSh)" }, g);
        n.rows.forEach(function (r, i) { pillOf(g, x, y - h / 2 + ROW * i + ROW / 2, w, r.p, r.id, n.c, !n.leaf || n.d === 0, n.leaf); });
        if (n.rows.length > 1) { var st = null; try { st = F.lineSty && F.lineSty(mStatus(n.id, n.partner)); } catch (e) { } el("line", { x1: x - w / 2 + 10, x2: x + w / 2 - 10, y1: y, y2: y, stroke: st ? st.c : n.c, "stroke-width": Math.max(2, st ? st.w : 2), "stroke-dasharray": st && st.d ? st.d : "", "stroke-linecap": "round" }, g); }
      }
      n.r = h / 2; n.gx = g;
    });
  }
  /* ---------- Ring packer (Everyone): one ring per generation, but the rings, the gaps and every person's slice of the circle are only as big as the names need.
     Start tight, find what touches (circles, name labels, lines), then widen only the slots or ring gaps that are in the way; finally try to squeeze back. ---------- */
  function rkText(txt, cls, y1) { var t = el("text", { "class": cls, x: 0, y: 0, visibility: "hidden" }, S); t.appendChild(document.createTextNode(txt)); if (y1) el("tspan", { "class": "ch-yr", dx: 6 }, t, String(y1)); var w = 0; try { var bb = t.getBBox(); w = bb.width; rkText.h = bb.height; } catch (e) { w = txt.length * 7; rkText.h = 18; } S.removeChild(t); return w; }
  var RM = 3;
  function rkCB(a, b) { var dx = a.x - b.x, dy = a.y - b.y, px = dx * b.ux + dy * b.uy, py = -dx * b.uy + dy * b.ux, qx = Math.max(-b.hl, Math.min(b.hl, px)), qy = Math.max(-b.hh, Math.min(b.hh, py)); return Math.hypot(px - qx, py - qy) < a.r + RM; }
  function rkBB(a, b) {
    var ax = [a.ux, a.uy, -a.uy, a.ux, b.ux, b.uy, -b.uy, b.ux], dx = b.x - a.x, dy = b.y - a.y;
    for (var i = 0; i < 8; i += 2) { var X = ax[i], Y = ax[i + 1], ra = a.hl * Math.abs(a.ux * X + a.uy * Y) + a.hh * Math.abs(-a.uy * X + a.ux * Y), rb = b.hl * Math.abs(b.ux * X + b.uy * Y) + b.hh * Math.abs(-b.uy * X + b.ux * Y); if (Math.abs(dx * X + dy * Y) >= ra + rb + RM) return false; }
    return true;
  }
  function rkHit(a, b) { var d = Math.hypot(a.x - b.x, a.y - b.y); if (d >= a.br + b.br + RM) return false; return a.c ? (b.c ? d < a.r + b.r + RM : rkCB(a, b)) : b.c ? rkCB(b, a) : rkBB(a, b); }
  function rkSeg(e, a) {
    var vx = e.x2 - e.x1, vy = e.y2 - e.y1, l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((a.x - e.x1) * vx + (a.y - e.y1) * vy) / l2)), dd = Math.hypot(e.x1 + vx * t - a.x, e.y1 + vy * t - a.y);
    if (dd >= a.br + 4) return false;
    if (a.c) return dd < a.r + 3;
    var ax = (e.x1 - a.x) * a.ux + (e.y1 - a.y) * a.uy, ay = -(e.x1 - a.x) * a.uy + (e.y1 - a.y) * a.ux, bx = (e.x2 - a.x) * a.ux + (e.y2 - a.y) * a.uy, by = -(e.x2 - a.x) * a.uy + (e.y2 - a.y) * a.ux;
    var hl = a.hl + 2, hh = a.hh + 2, t0 = 0, t1 = 1, dx = bx - ax, dy = by - ay, P = [-dx, dx, -dy, dy], Q = [ax + hl, hl - ax, ay + hh, hh - ay];
    for (var i = 0; i < 4; i++) { if (P[i] === 0) { if (Q[i] < 0) return false; } else { var r = Q[i] / P[i]; if (P[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } }
    return true;
  }
  function ringPack(root, all) {
    var T0 = Date.now(), TAU = Math.PI * 2, CELL = 140, both = !!root.both, KMIN = .3;
    all.forEach(function (n, i) {
      n.ix = i; n.hr = n.leaf ? 13 : n.d === 0 ? 15 : 12; n.hz = n.partner && !n.leaf ? n.hr * 1.95 : n.hr; n.ro = 0;
      if (n.leaf && n !== root) { n.lw = rkText(nodeName(n), "ch-nm", yr(n.p)) + 4; n.tw = n.lw; } else { n.pw = rkText(nodeName(n), "ch-in") + 16; n.ph = rkText.h + 6; n.tw = n.pw - 16 + 6; }
      n.sd = 1; n.cap = 2 * n.hz + 19 + n.tw; n.Le = n.hr + 15 + n.tw; n.th = 2 * (n.partner && !n.leaf ? n.hz : n.hr) + 6;
      n.fc = hasFace(n.id); n.a0 = n.fc ? n.hr + 5 : 8; n.Le = (n.fc ? n.hr + 15 : 10) + n.tw; n.tl = n.fc ? n.hz + 5 : 8; n.tr = n.fc ? n.hz + 14 + n.tw : n.tw + 10; n.cap = n.tl + n.tr;
      if (n !== root && n.partner && !n.leaf && F.P.get(n.partner)) { /* a couple: two joined pills side by side across the spoke, each with its own name */
        n.cpl = [{ id: n.id, p: n.p }, { id: n.partner, p: F.P.get(n.partner) }]; n.tw = Math.max.apply(null, n.cpl.map(function (q) { return rkText(NM(q.p), "ch-nm"); })) + 4;
        n.hz = 32; n.th = 63; n.fc = n.cpl.some(function (q) { return hasFace(q.id); }); n.a0 = n.fc ? n.hr + 5 : 8; n.Le = (n.fc ? n.hr + 15 : 10) + n.tw; n.tl = n.a0; n.tr = n.Le; n.cap = n.tl + n.tr;
      }
    });
    { /* the middle person or couple: pills side by side (first partner left, other right); a family's lines start at that partner's own pill */
      var PHt = 30, rp = [{ id: root.id, p: root.p }]; if (root.partner && F.P.get(root.partner)) rp.push({ id: root.partner, p: F.P.get(root.partner) });
      rp.forEach(function (q) { q.w = (hasFace(q.id) ? PHt + 4 : 14) + rkText(NM(q.p), "ch-nm") + 14; });
      root.parts = rp; root.hr = PHt / 2; root.hz = (rp.reduce(function (a, q) { return a + q.w; }, 0) + (rp.length > 1 ? 6 : 0)) / 2; root.r = root.hr;
    }
    var RLO = Math.max(40, root.hz + 50);
    function rootStart(k) { var P0 = root.parts; if (P0.length < 2 || !both || k.zone === "K") return [0, 0]; var i = k.zone === "L" ? 0 : 1, x = -root.hz; for (var j = 0; j < i; j++) x += P0[j].w + 6; return [x + P0[i].w / 2, 0]; }
    var gs = {}; all.forEach(function (n) { if (n !== root) gs[n.g] = 1; });
    var gl = Object.keys(gs).map(Number).sort(function (a, b) { return b - a; }), ri = {}; gl.forEach(function (g, i) { ri[g] = i; }); /* ring 0 = innermost (youngest) */
    var GAPMAX = 210, gap = gl.map(function () { return 46; }), pad = new Float64Array(all.length), K0 = 0, m = gl.length, INF = 1e9;
    /* who gets a slice of their own: leaves, and anyone with a partner/sibling on their ring or parents above; order = parents' wedge(s), then themselves, then the rest */
    function split(n) { var pk = [], rest = []; n.kids.forEach(function (k) { (k.g < n.g ? pk : rest).push(k); }); return { pk: pk, rest: rest }; }
    all.forEach(function (n) { if (n === root) return; var sp = split(n); n.hs = (!n.kids.length || sp.pk.length || sp.rest.some(function (k) { return k.g === n.g; })) ? 1 : 0; });
    var Tr = {}; /* rings whose people are drawn as sideways pills (sparse outer rings) rather than pills laid along the radius */
    function setOr() { all.forEach(function (n) { if (n !== root) n.or = "R"; }); } /* every pill lies along its spoke, reading outward from the centre */
    function initGaps() { /* ring gap about as long as the radial names that must fit between two rings (85th percentile); sideways pills need only their own thickness */
      for (var k = 1; k < m; k++) { var ls = all.filter(function (n) { return n !== root && n.or === "R" && ri[n.g] === k - 1; }).map(function (n) { return n.Le; }).sort(function (a, b) { return a - b; }); gap[k] = ls.length ? Math.min(GAPMAX, 46 + ls[Math.floor(ls.length * .85)]) : 58; }
    }
    setOr(); initGaps();
    var R = [], off = 70, sK = 0, ext = { L: 0, R: 0, K: 0 };
    function radii(o) { var r = o; R = []; for (var k = 0; k < m; k++) { if (k) r += gap[k]; R.push(r); } }
    function ldirOf(n) { if (n.ld) return n.ld; var par = n.parent; return par && par !== root && ri[par.g] > ri[n.g] ? -1 : 1; }
    /* Contour packing: every person's footprint (circle, name strip, line) is recorded per ring as an interval of angle; a branch is slid along until it just clears
       the branches before it on EVERY ring. Branches of different generations can then share the same angle, which is where the space saving comes from. */
    function emptyC() { return { l: new Float64Array(m).fill(INF), r: new Float64Array(m).fill(-INF) }; }
    function addIv(c, k, a, b) { if (a < c.l[k]) c.l[k] = a; if (b > c.r[k]) c.r[k] = b; }
    function hwa(n, k, px) { return (px + pad[n.ix] + K0) / R[k]; }
    function sgnU(n) { return both && n.zone === "R" ? -1 : 1; }
    function bodyC(n, c) {
      var k = ri[n.g], w = hwa(n, k, n.hz + 1.5);
      if (n.or === "T") { var sg = n.sd * sgnU(n), a0 = -n.tl, b0 = n.tr, lo = sg > 0 ? a0 : -b0, hi = sg > 0 ? b0 : -a0; addIv(c, k, lo / R[k] - (pad[n.ix] + K0) / R[k], hi / R[k] + (pad[n.ix] + K0) / R[k]); return; }
      var hw = (n.th / 2 + 1.5 + pad[n.ix] + K0), lo = R[k] - n.a0 - 13, hi = R[k] + n.Le + 13; addIv(c, k, -hw / R[k], hw / R[k]);
      for (var j = 0; j < m; j++) if (j !== k && R[j] >= lo && R[j] <= hi) addIv(c, j, -hw / R[j], hw / R[j]);
    }
    function mergeC(cum, c, s) { for (var k = 0; k < m; k++) if (c.l[k] < INF) { if (c.l[k] + s < cum.l[k]) cum.l[k] = c.l[k] + s; if (c.r[k] + s > cum.r[k]) cum.r[k] = c.r[k] + s; } }
    function seq(items) { /* slide items (in order) along the circle; returns merged contour; sets it.s (shift) and it.p (position) */
      var cum = emptyC(), prev = null;
      items.forEach(function (it) {
        var s = 0; if (prev !== null) { s = -INF; for (var k = 0; k < m; k++) if (it.c.l[k] < INF && cum.r[k] > -INF) s = Math.max(s, cum.r[k] + 2.5 / R[k] - it.c.l[k]); if (s === -INF) s = prev - it.pos + 1e-4; s = Math.max(s, prev - it.pos + 1e-4); }
        it.s = s; it.p = s + it.pos; prev = it.p; mergeC(cum, it.c, s);
      });
      return cum;
    }
    function pack(n) {
      var sp = split(n), items = [], own = n.hs;
      function child(k) { var c = pack(k); items.push({ c: c, pos: k.pos, k: k }); }
      function self() { var c = emptyC(); bodyC(n, c); items.push({ c: c, pos: 0, own: 1 }); }
      if (sp.pk.length > 1) { child(sp.pk[0]); if (own) self(); sp.pk.slice(1).forEach(child); } else { sp.pk.forEach(child); if (own) self(); }
      sp.rest.forEach(child);
      var cum = seq(items), ps = [], mine = null;
      items.forEach(function (it) { if (it.own) mine = it.p; else { it.k.dx = it.s; ps.push(it.p); } });
      n.pos = own ? mine : ps.reduce(function (a, b) { return a + b; }, 0) / (ps.length || 1);
      var k0 = ri[n.g]; if (!own) { var cb = emptyC(); bodyC(n, cb); mergeC(cum, cb, n.pos); }
      var par = n.parent; if (par && par !== root && n.g > par.g) addIv(cum, ri[par.g], n.pos - 3.5 / R[ri[par.g]], n.pos + 3.5 / R[ri[par.g]]); /* the line down from the parent's ring */
      return cum;
    }
    function zones() { /* returns the angle each zone needs; sets .fx (frame offset) on every person */
      var z = { L: [], R: [], K: [] }; root.kids.forEach(function (k) { z[k.zone].push({ c: pack(k), pos: k.pos, k: k }); });
      var out = {}; ["L", "R", "K"].forEach(function (key) {
        var cum = seq(z[key]), lo = INF, hi = -INF; for (var k = 0; k < m; k++) if (cum.l[k] < INF) { lo = Math.min(lo, cum.l[k]); hi = Math.max(hi, cum.r[k]); }
        if (lo === INF) { lo = 0; hi = 0; } out[key] = hi - lo; z[key].forEach(function (it) { it.k.dx = it.s - lo; });
      });
      return out;
    }
    function total(o) { radii(o); ext = zones(); var mJ = 14 / R[0]; return both ? ext.L + ext.R + (ext.K ? Math.max(ext.K, KMIN) : 0) + 3 * mJ : ext.R; }
    function place() {
      var lo = RLO, hi = 9000; if (total(lo) <= TAU) hi = lo; else { for (var i = 0; i < 36; i++) { var mid = (lo + hi) / 2; if (total(mid) <= TAU) hi = mid; else lo = mid; } }
      off = hi; total(off); var mJ = 14 / R[0], sc;
      if (both) { sK = ext.K ? Math.max(ext.K, KMIN) : 0; sc = (TAU - sK - 3 * mJ) / ((ext.L + ext.R) || 1); } else { sK = 0; sc = TAU / (ext.R || 1); }
      var fK = ext.K ? sK / ext.K : 1;
      root.kids.forEach(function walk2(k0) { (function walk(n, fx) {
        var z = n.zone, u = fx + n.pos;
        n.ang = !both ? -Math.PI / 2 + u * sc : z === "L" ? Math.PI / 2 + sK / 2 + mJ + u * sc : z === "R" ? Math.PI / 2 - sK / 2 - mJ - u * sc : Math.PI / 2 - sK / 2 + u * fK;
        n.kids.forEach(function (k) { walk(k, fx + k.dx); });
      })(k0, k0.dx); });
      root.ang = 0;
      all.forEach(function (n) { if (n === root) { n.rad = 0; n.x = n.y = 0; return; } n.rad = R[ri[n.g]] + (n.ro || 0); n.x = n.rad * Math.cos(n.ang); n.y = n.rad * Math.sin(n.ang); });
    }
    /* how each line runs: up to a parent = out along the person's own spoke, then round the parent's ring; down to children = round this ring, then in along each child's spoke */
    function endOf(k) { return k.or === "R" && k.parent && k.parent.rad > k.rad + 1 ? [(k.rad + k.Le) * Math.cos(k.ang), (k.rad + k.Le) * Math.sin(k.ang)] : [k.x, k.y]; }
    function startOf(n) { return n.or === "R" ? [(n.rad + n.Le) * Math.cos(n.ang), (n.rad + n.Le) * Math.sin(n.ang)] : [n.x, n.y]; }
    var AO = 20; /* lines round a ring run just inside it, so people sitting on the same ring are never crossed */
    function routes(n) {
      var o = { arc: null, up: [], sp: [], ar: n.rad - AO }, ks = [];
      n.kids.forEach(function (k) { if (n !== root && k.g < n.g) o.up.push(k); else ks.push(k); });
      if (ks.length) {
        var as = ks.map(function (k) { return k.ang; }); if (n.hs && n !== root) as.push(n.ang);
        var mn = Math.min.apply(null, as), mx = Math.max.apply(null, as); if (n.rad > 0 && mx > mn) o.arc = { r: o.ar, t0: mn, t1: mx };
        ks.forEach(function (k) { o.sp.push(k); });
      }
      return o;
    }
    function grid() { return { m: {}, add: function (v, x0, y0, x1, y1) { for (var cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (var cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) { var k = cx + "," + cy; (this.m[k] || (this.m[k] = [])).push(v); } }, q: function (x0, y0, x1, y1, f) { for (var cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (var cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) { var a = this.m[cx + "," + cy]; if (a) for (var j = 0; j < a.length; j++) f(a[j]); } } }; }
    function pillSpots(n) {
      var ux = Math.cos(n.ang || 0), uy = Math.sin(n.ang || 0), D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], out = [];
      D.sort(function (a, b) { return (b[0] * ux + b[1] * uy) * (Math.abs(b[0]) + Math.abs(b[1]) > 1 ? 1.2 : 1) - (a[0] * ux + a[1] * uy) * (Math.abs(a[0]) + Math.abs(a[1]) > 1 ? 1.2 : 1); });
      [4, 10, 20, 36, 60].forEach(function (g) { D.forEach(function (d) { out.push([d[0] * (n.hz + n.pw / 2 + g), d[1] * (n.hr + n.ph / 2 + g)]); }); });
      return out;
    }
    function detect(wantPairs) {
      var bodies = [], segs = [], GB = grid(), GS = grid(), pairs = [], bad = 0;
      function addSeg(s) { segs.push(s); GS.add(s, Math.min(s.x1, s.x2) - 4, Math.min(s.y1, s.y2) - 4, Math.max(s.x1, s.x2) + 4, Math.max(s.y1, s.y2) + 4); }
      function arcSegs(r, t0, t1, own) { var m = Math.max(1, Math.ceil(Math.abs(t1 - t0) * r / 30)); for (var j = 0; j < m; j++) { var u0 = t0 + (t1 - t0) * j / m, u1 = t0 + (t1 - t0) * (j + 1) / m; addSeg({ x1: r * Math.cos(u0), y1: r * Math.sin(u0), x2: r * Math.cos(u1), y2: r * Math.sin(u1), own: own, c: own.c, r: r }); } }
      all.forEach(function (n) {
        var s;
        if (n.or === "T") { var tx = -Math.sin(n.ang) * n.sd, ty = Math.cos(n.ang) * n.sd, hl = (n.tl + n.tr) / 2, co = (n.tr - n.tl) / 2; s = { x: n.x + tx * co, y: n.y + ty * co, ux: tx, uy: ty, hl: hl, hh: n.hr + 3, br: Math.hypot(hl, n.hr + 3), o: n }; }
        else if (n.or === "R") { var a0 = -n.a0, b0 = n.Le, rc = n.rad + (a0 + b0) / 2, hl2 = (b0 - a0) / 2; s = { x: rc * Math.cos(n.ang), y: rc * Math.sin(n.ang), ux: Math.cos(n.ang), uy: Math.sin(n.ang), hl: hl2, hh: n.th / 2, br: Math.hypot(hl2, n.th / 2), o: n }; }
        else s = n.hz === n.hr ? { c: 1, x: n.x, y: n.y, r: n.hr, br: n.hr, o: n } : { x: n.x, y: n.y, ux: 1, uy: 0, hl: n.hz, hh: n.hr, br: Math.hypot(n.hz, n.hr), o: n };
        n.sh = s; bodies.push(s); GB.add(s, s.x - s.br, s.y - s.br, s.x + s.br, s.y + s.br);
      });
      all.forEach(function (n) {
        if (!n.kids.length) return; var rt = routes(n), own = { skip: [n].concat(n.kids), c: n }, c0 = Math.cos(n.ang), s0 = Math.sin(n.ang);
        if (rt.arc) { arcSegs(rt.arc.r, rt.arc.t0, rt.arc.t1, own); addSeg({ x1: n.x, y1: n.y, x2: rt.ar * c0, y2: rt.ar * s0, own: { skip: [n], c: n }, c: n, sp: 1 }); }
        rt.sp.forEach(function (k) { var o2 = { skip: [n, k], c: k }, r1 = rt.arc ? rt.ar : n.rad; var e2 = endOf(k), st1 = n === root ? rootStart(k) : [r1 * Math.cos(k.ang), r1 * Math.sin(k.ang)]; addSeg({ x1: st1[0], y1: st1[1], x2: e2[0], y2: e2[1], own: o2, c: k, sp: 1 }); });
        rt.up.forEach(function (k) { var o2 = { skip: [n, k], c: k }, ar = k.rad - AO, st0 = startOf(n); addSeg({ x1: st0[0], y1: st0[1], x2: ar * c0, y2: ar * s0, own: o2, c: k, sp: 1 }); arcSegs(ar, n.ang, k.ang, o2); addSeg({ x1: ar * Math.cos(k.ang), y1: ar * Math.sin(k.ang), x2: k.x, y2: k.y, own: o2, c: k, sp: 1 }); });
      });
      function pair(a, b, kd, r) { bad++; if (wantPairs && a !== b) pairs.push([a, b, kd, r]); }
      bodies.forEach(function (a) { GB.q(a.x - a.br - RM, a.y - a.br - RM, a.x + a.br + RM, a.y + a.br + RM, function (b) { if (b.o.ix <= a.o.ix) return; if (rkHit(a, b)) pair(a.o, b.o, 'bb'); }); });
      segs.forEach(function (e) {
        GB.q(Math.min(e.x1, e.x2) - 30, Math.min(e.y1, e.y2) - 30, Math.max(e.x1, e.x2) + 30, Math.max(e.y1, e.y2) + 30, function (a) {
          var o = a.o; if (e.own.skip.indexOf(o) >= 0) return; if (rkSeg(e, a)) pair(o, e.c, e.sp ? 'bs' : 'ba', e.r);
        });
      });
      var placed = [], GL2 = grid();
      function blocker(b) {
        var found = null;
        GB.q(b.x - b.br - RM, b.y - b.br - RM, b.x + b.br + RM, b.y + b.br + RM, function (a) { if (!found && a.o !== b.o && rkHit(b, a)) found = a.o; });
        if (found) return found;
        GS.q(b.x - b.br - 4, b.y - b.br - 4, b.x + b.br + 4, b.y + b.br + 4, function (e) { if (!found && rkSeg(e, b)) found = e.c; });
        if (found) return found;
        GL2.q(b.x - b.br - RM, b.y - b.br - RM, b.x + b.br + RM, b.y + b.br + RM, function (a) { if (!found && a.o !== b.o && rkHit(b, a)) found = a.o; });
        return found;
      }
      function put(b) { placed.push(b); GL2.add(b, b.x - b.br, b.y - b.br, b.x + b.br, b.y + b.br); }
      all.forEach(function (n) {
        if (n === root || n.or === "T" || n.or === "R") { n.lab = null; }
        else if (n.leaf && n !== root) {
          var ux = Math.cos(n.ang), uy = Math.sin(n.ang), pref = ldirOf(n), first = null, ok = null, bl = null;
          [pref, -pref].forEach(function (dir) {
            if (ok) return; var d = n.hr + 12 + n.lw / 2, b = { x: n.x + ux * dir * d, y: n.y + uy * dir * d, ux: ux * dir, uy: uy * dir, hl: n.lw / 2, hh: 9.5, br: Math.hypot(n.lw / 2, 9.5), o: n, lab: 1, dir: dir };
            if (!first) first = b; var f = blocker(b); if (!f) ok = b; else if (!bl) bl = f;
          });
          if (ok) { put(ok); n.lab = ok; n.ld = ok.dir; } else { put(first); n.lab = first; pair(n, bl, 'll'); }
        } else {
          var C = pillSpots(n), okp = null, blp = null;
          for (var c = 0; c < C.length && !okp; c++) { var b = { x: n.x + C[c][0], y: n.y + C[c][1], ux: 1, uy: 0, hl: n.pw / 2, hh: n.ph / 2, br: Math.hypot(n.pw / 2, n.ph / 2), o: n, lab: 1 }, f = blocker(b); if (!f) okp = b; else if (!blp) blp = f; }
          if (okp) { put(okp); n.lab = okp; } else { var b0 = { x: n.x + C[0][0], y: n.y + C[0][1], ux: 1, uy: 0, hl: n.pw / 2, hh: n.ph / 2, br: Math.hypot(n.pw / 2, n.ph / 2), o: n, lab: 1 }; put(b0); n.lab = b0; pair(n, blp, 'pl'); }
        }
      });
      return { bad: bad, pairs: pairs };
    }
    function bump(a, b, amt, stamp) { [a, b].forEach(function (z) { if (z && z !== root && z.st !== stamp) { z.st = stamp; pad[z.ix] = Math.min(pad[z.ix] + amt, 300); } }); }
    place();
    function ringLoad(k) { var ld = 0; all.forEach(function (n) { if (n !== root && ri[n.g] === k) ld += n.cap + 8; }); return ld / (TAU * R[k]); }
    for (var oi = 0; oi < 4; oi++) { /* sideways pills where the ring has room for them, radial pills where it is crowded */
      var ch = false;
      if (!ch) break; setOr(); initGaps(); place();
    }
    var res = detect(true), it = 0, rc = {};
    while (res.bad && it < 600 && Date.now() - T0 < 7000) {
      it++; var amt = it < 40 ? 3 : it < 150 ? 6 : 12;
      res.pairs.forEach(function (pr) {
        var o = pr[0];
        if (pr[2] === 'ba' && o !== root && Math.abs(o.rad - pr[3]) < 40 + o.ro && o.ro < 100) { o.ro += 30; return; } /* someone sits on another family's ring line: float them out a little */
        bump(pr[0], pr[1], amt, it);
        if (pr[0] !== root && pr[1] !== root && ri[pr[0].g] !== ri[pr[1].g]) { var ka = ri[pr[0].g], kb = ri[pr[1].g], key = Math.min(ka, kb) + ">" + Math.max(ka, kb); rc[key] = (rc[key] || 0) + 1; if (rc[key] > 14 + it / 8) { rc[key] = 0; gap[Math.max(ka, kb)] += 6; } }
      });
      place(); res = detect(true);
    }
    { /* squeeze: shave padding, ring gaps and slack while nothing new touches */
      var base = res.bad, snap = function () { return { gap: gap.slice(), pad: Float64Array.from(pad) }; }, back = function (s) { gap = s.gap; pad = s.pad; };
      for (var round = 0; round < 8 && Date.now() - T0 < 9500; round++) {
        var moved = false;
        [.5, .75, .9].forEach(function (f) { var sp = snap(); for (var i = 0; i < pad.length; i++) pad[i] *= f; place(); if (detect(false).bad > base) back(sp); else moved = true; });
        for (var k = 1; k < gap.length; k++) { var sv = snap(); gap[k] = Math.max(30, gap[k] - 8); if (gap[k] === sv.gap[k]) continue; place(); if (detect(false).bad > base) back(sv); else moved = true; }
        if (!moved) break;
      }
      place(); res = detect(false);
    }
    return { bad: res.bad, it: it, ms: Date.now() - T0, R: R.slice(), off: off, sK: sK, routes: routes, AO: AO, endOf: endOf, startOf: startOf, rootStart: rootStart };
  }
  function drawRingGen(root) {
    var all = flat(root, []), pk = ringPack(root, all), P = function (r, a) { return [r * Math.cos(a), r * Math.sin(a)]; };
    window.__ringCheck = { bad: pk.bad, iters: pk.it, ms: pk.ms, people: all.length, outer: pk.R[pk.R.length - 1] };
    var arcD = function (r, t0, t1) { var b = P(r, t1); return "A" + r + " " + r + " 0 " + (Math.abs(t1 - t0) > Math.PI ? 1 : 0) + " " + (t1 > t0 ? 1 : 0) + " " + b[0] + " " + b[1]; };
    pk.R.forEach(function (r) { el("circle", { cx: 0, cy: 0, r: r, fill: "none", "class": "ch-gl" }, GM); });
    all.forEach(function (n) {
      if (!n.kids.length) return; var rt = pk.routes(n), ca = Math.cos(n.ang), sa = Math.sin(n.ang);
      if (rt.arc) { var a = P(rt.arc.r, rt.arc.t0); edge("M" + a[0] + " " + a[1] + " " + arcD(rt.arc.r, rt.arc.t0, rt.arc.t1), n, wOf(n.d + 1), { "data-arc": 1 }); edge("M" + n.x + " " + n.y + " L" + rt.ar * ca + " " + rt.ar * sa, n, wOf(n.d + 1), { "data-arc": 1 }); }
      rt.sp.forEach(function (c) { var r1 = rt.arc ? rt.ar : n.rad, p1 = n === root ? pk.rootStart(c) : P(r1, c.ang), e2 = pk.endOf(c); edge("M" + p1[0] + " " + p1[1] + " L" + e2[0] + " " + e2[1], c, wOf(c.d)); });
      rt.up.forEach(function (c) { var ar = c.rad - pk.AO, p2 = P(ar, n.ang), p3 = P(ar, c.ang), s0 = pk.startOf(n); edge("M" + s0[0] + " " + s0[1] + " L" + p2[0] + " " + p2[1] + " " + arcD(ar, n.ang, c.ang) + " L" + c.x + " " + c.y, c, wOf(c.d)); });
    });
    all.forEach(function (n) {
      if (n === root) { drawPills(n); return; }
      drawRingPills(n); return;
    });
  }
  function drawRingPills(n) {
    /* every person is a capsule with just their name (a photo thumbnail only where there is a photo); laid along the spoke, or sideways on sparse rings; a couple is two capsules side by side */
    var parts = n.cpl || [{ id: n.id, p: n.p }], T = n.or === "T", a = n.ang, ux = Math.cos(a), uy = Math.sin(a), tx = -uy * n.sd, ty = ux * n.sd;
    var ax = T ? tx : ux, ay = T ? ty : uy, deg = Math.atan2(ay, ax) * 180 / Math.PI, flip = ax < 0, left = T ? n.tl : n.a0, right = T ? n.tr : n.Le, H = 30, px = -ay, py = ax;
    var gg = el("g", { "class": "ch-n", "data-id": n.id, tabindex: "0", role: "button", "aria-label": F.label(n.p) }, GN), th = parts.length > 1 ? 63 : H;
    el("title", {}, gg, parts.map(function (q) { return F.label(q.p); }).join(" & "));
    n.r = n.hr;
    el("rect", { "class": "ch-sl", x: -(left + 6), y: -th / 2 - 6, width: left + right + 12, height: th + 12, rx: 16, fill: "none", stroke: "var(--fern)", "stroke-width": 2.5, transform: "translate(" + n.x + " " + n.y + ") rotate(" + deg + ")" }, gg);
    parts.forEach(function (q, i) {
      var off = parts.length > 1 ? (i ? 1 : -1) * (H / 2 + 1.5) : 0, cx = n.x + px * off, cy = n.y + py * off, g1 = el("g", { "data-pid": q.id }, gg);
      el("rect", { "class": "ch-cap ch-rg", x: -left, y: -H / 2, width: left + right, height: H, rx: H / 2, transform: "translate(" + cx + " " + cy + ") rotate(" + deg + ")", stroke: n.c }, g1);
      var f = faceFor(q.id), d0 = 2;
      if (f) {
        var r = n.hr, cid = "chc" + (++uid); el("circle", { cx: cx, cy: cy, r: r, fill: "var(--card)", stroke: n.c, "stroke-width": 1.6 }, g1);
        el("clipPath", { id: cid }, DEFS).appendChild(el("circle", { cx: cx, cy: cy, r: r }));
        fillFace(el("g", { "clip-path": "url(#" + cid + ")" }, g1), cx, cy, r, f, drawId); d0 = n.hr + 8;
      }
      var qx = cx + ax * d0, qy = cy + ay * d0, t = el("text", { x: qx, y: qy, "class": "ch-nm", "text-anchor": flip ? "end" : "start", "dominant-baseline": "central", transform: "rotate(" + (flip ? deg + 180 : deg) + " " + qx + " " + qy + ")" }, g1);
      t.appendChild(document.createTextNode(NM(q.p)));
      if (n.leaf && !n.cpl) { var y1 = yr(q.p); if (y1) el("tspan", { "class": "ch-yr", dx: 6 }, t, String(y1)); }
    });
    n.gx = gg;
  }
  function drawRing(root) {
    /* Ring: one ring per generation (ancestors outward, descendants likewise), packed by ringPack. The other directions are mapped onto the same engine. */
    if (!root.gen) {
      var all0 = flat(root, []), down = MODE === "down"; root.gen = true; root.g = 0;
      all0.forEach(function (n) { if (n === root) return; n.g = down ? n.d : -n.d; n.zone = root.both ? (n.side === "L" ? "L" : "R") : "R"; });
    }
    drawRingGen(root);
  }
  /* Starburst: a true radial tree. Every person's subtree owns an angular wedge sized by its head-count, a child always sits inside its parent's wedge
     (so branches never cross), each person sits as far out as their wedge needs, and the radii grow until nothing touches: circles, names and branch lines are all tested. */
  function nr(n) { var r = n.leaf ? 13 : n.d === 0 ? 15 : 12; return n.partner && !n.leaf ? r * 1.95 : r; }
  function starAngles(root, all) {
    (function lc(n) { n.lc = n.kids.length ? n.kids.reduce(function (s, k) { return s + lc(k); }, 0) : 1; return n.lc; })(root);
    function put(kids, a0, a1) {
      var tot = kids.reduce(function (s, c) { return s + c.lc; }, 0) || 1, a = a0;
      kids.forEach(function (c) { var w = (a1 - a0) * c.lc / tot; c.wa = w; c.a = a + w / 2; c.u0 = a; c.u1 = a + w; put(c.kids, a, a + w); a += w; });
    }
    root.a = 0; root.wa = Math.PI * 2;
    if (root.both) {
      /* the couple's own children get a wedge of their own straight below the couple, so they stay close instead of being pushed out past everyone else's branches */
      var ck = root.kids.filter(function (k) { return k.rel === "c"; }), W = ck.length ? Math.min(Math.PI / 2.5, .5 * ck.length + .2) : 0, rk = root.kids.filter(function (k) { return k.rel !== "c"; });
      put(rk.filter(function (k) { return k.side === "L"; }).reverse(), Math.PI / 2 + W / 2, Math.PI * 1.5); put(rk.filter(function (k) { return k.side !== "L"; }), -Math.PI / 2, Math.PI / 2 - W / 2);
      if (ck.length) put(ck, Math.PI / 2 - W / 2, Math.PI / 2 + W / 2);
    }
    else put(root.kids, -Math.PI / 2, Math.PI * 1.5);
    /* wide name pills need far more room across the top and bottom than at the sides, so bend the angles: fewer people face straight up or down */
    var hz = 0, k = 0; all.forEach(function (n) { if (n.parent) { hz += n.hz; k++; } }); hz = hz / Math.max(1, k); var MM = 720, G = [0], TP = Math.PI * 2;
    for (var i = 1; i <= MM; i++) { var am = (i - .5) * TP / MM; G.push(G[i - 1] + 1 / (hz * Math.abs(Math.sin(am)) + 15 * Math.abs(Math.cos(am)))); }
    for (var q = 0; q <= MM; q++) G[q] = G[q] / G[MM] * TP;
    function g(u) { var f = Math.floor(u / TP), v = u - f * TP, lo = 0, hi = MM; while (hi - lo > 1) { var m = (lo + hi) >> 1; if (G[m] <= v) lo = m; else hi = m; } return f * TP + (lo + (v - G[lo]) / ((G[hi] - G[lo]) || 1)) * TP / MM; }
    all.forEach(function (n) { if (n.parent) { n.a = g((n.u0 + n.u1) / 2); n.wa = g(n.u1) - g(n.u0); } });
  }
  function starSolve(all, root) {
    /* Start every person just past their parent, then push whoever is in the way further out along their own ray (with their whole branch) until nothing touches. */
    var M = 3, N = all.length, CELL = 150, GAP0 = 26;
    all.forEach(function (n, i) { n.ix = i; n.pre = i; });
    (function post(n) { var m = n.ix; n.kids.forEach(function (k) { m = Math.max(m, post(k)); }); n.post = m; return m; })(root); /* all[] is preorder: subtree = ix..post */
    function anc(a, b) { return a.ix < b.ix && b.ix <= a.post; }
    var base = new Float64Array(N), bump = new Float64Array(N), extra = new Float64Array(N);
    function ext(n, a) { return n.hz * Math.abs(Math.cos(a)) + n.hr * Math.abs(Math.sin(a)); } /* half the box's depth along a ray at angle a */
    function tang(n, a) { return n.hz * Math.abs(Math.sin(a)) + n.hr * Math.abs(Math.cos(a)); }
    all.forEach(function (n) { if (n.parent) base[n.ix] = Math.max(ext(n, n.a) + ext(n.parent, n.a) + GAP0, (2 * tang(n, n.a) + 6) / n.wa * 0.6); });
    function pos() { /* rad = parent's rad + own gap + pushes */
      all.forEach(function (n) { var p = n.parent; extra[n.ix] = (p ? extra[p.ix] : 0) + bump[n.ix]; n.rad = (p ? p.rad : 0) + (p ? base[n.ix] : 0) + bump[n.ix]; n.x = n.rad * Math.cos(n.a); n.y = n.rad * Math.sin(n.a); });
    }
    function cbox(a, b) { var dx = a.x - b.x, dy = a.y - b.y, px = dx * b.ux + dy * b.uy, py = -dx * b.uy + dy * b.ux, qx = Math.max(-b.hl, Math.min(b.hl, px)), qy = Math.max(-b.hh, Math.min(b.hh, py)); return Math.hypot(px - qx, py - qy) < a.r + M; }
    function bbox(a, b) {
      var ax = [a.ux, a.uy, -a.uy, a.ux, b.ux, b.uy, -b.uy, b.ux], dx = b.x - a.x, dy = b.y - a.y;
      for (var i = 0; i < 8; i += 2) { var X = ax[i], Y = ax[i + 1], ra = a.hl * Math.abs(a.ux * X + a.uy * Y) + a.hh * Math.abs(-a.uy * X + a.ux * Y), rb = b.hl * Math.abs(b.ux * X + b.uy * Y) + b.hh * Math.abs(-b.uy * X + b.ux * Y); if (Math.abs(dx * X + dy * Y) >= ra + rb + M) return false; }
      return true;
    }
    function shp(a, b) { var d = Math.hypot(a.x - b.x, a.y - b.y); if (d >= a.br + b.br + M) return false; return a.c ? (b.c ? d < a.r + b.r + M : cbox(a, b)) : b.c ? cbox(b, a) : bbox(a, b); }
    function sgs(e, a) {
      var vx = e.x2 - e.x1, vy = e.y2 - e.y1, l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((a.x - e.x1) * vx + (a.y - e.y1) * vy) / l2)), dd = Math.hypot(e.x1 + vx * t - a.x, e.y1 + vy * t - a.y);
      if (dd >= a.br + 4) return false;
      if (a.c) return dd < a.r + 4;
      var ax = (e.x1 - a.x) * a.ux + (e.y1 - a.y) * a.uy, ay = -(e.x1 - a.x) * a.uy + (e.y1 - a.y) * a.ux, bx = (e.x2 - a.x) * a.ux + (e.y2 - a.y) * a.uy, by = -(e.x2 - a.x) * a.uy + (e.y2 - a.y) * a.ux;
      var hl = a.hl + 3, hh = a.hh + 3, t0 = 0, t1 = 1, dx = bx - ax, dy = by - ay, P = [-dx, dx, -dy, dy], Q = [ax + hl, hl - ax, ay + hh, hh - ay];
      for (var i = 0; i < 4; i++) { if (P[i] === 0) { if (Q[i] < 0) return false; } else { var r = Q[i] / P[i]; if (P[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } }
      return true;
    }
    function grid() { return { m: {}, add: function (i, x0, y0, x1, y1) { for (var cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (var cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) { var k = cx + "," + cy; (this.m[k] || (this.m[k] = [])).push(i); } }, q: function (x0, y0, x1, y1, f) { for (var cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (var cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) { var a = this.m[cx + "," + cy]; if (a) for (var j = 0; j < a.length; j++) f(a[j]); } } }; }
    var info = { bad: 0, it: 0 }, t0 = Date.now(), best = null;
    for (var it = 0; it < 2500; it++) {
      pos();
      var fx = [], sg = [], gF = grid(), gS = grid(), pills = {}, want = {}, bad = 0;
      all.forEach(function (n) {
        var s0 = n.hz === n.hr ? { c: 1, x: n.x, y: n.y, r: n.hr, br: n.hr, o: n.ix, body: 1 } : { x: n.x, y: n.y, ux: 1, uy: 0, hl: n.hz, hh: n.hr, br: Math.hypot(n.hz, n.hr), o: n.ix, body: 1 };
        fx.push(s0);
        if (n.parent) sg.push({ x1: n.parent.x + (n.so || 0), y1: n.parent.y, x2: n.x, y2: n.y, a: n.parent.ix, b: n.ix, c: n.ix });
      });
      fx.forEach(function (s, i) { gF.add(i, s.x - s.br, s.y - s.br, s.x + s.br, s.y + s.br); });
      sg.forEach(function (e, i) { gS.add(i, Math.min(e.x1, e.x2) - 4, Math.min(e.y1, e.y2) - 4, Math.max(e.x1, e.x2) + 4, Math.max(e.y1, e.y2) + 4); });
      function push(i) { want[i] = 1; bad++; }
      function who(i, j) { var A = all[i], B = all[j]; if (anc(A, B)) return j; if (anc(B, A)) return i; return A.rad > B.rad ? i : B.rad > A.rad ? j : Math.max(i, j); }
      var seen = new Int32Array(fx.length * 1 + 1).fill(-1);
      fx.forEach(function (a, i) { gF.q(a.x - a.br - M, a.y - a.br - M, a.x + a.br + M, a.y + a.br + M, function (j) { if (j <= i || fx[j].o === a.o) return; if (shp(a, fx[j])) push(who(a.o, fx[j].o)); }); });
      sg.forEach(function (e, k) { var x0 = Math.min(e.x1, e.x2), x1 = Math.max(e.x1, e.x2), y0 = Math.min(e.y1, e.y2), y1 = Math.max(e.y1, e.y2); var done = {};
        gF.q(x0 - 120, y0 - 120, x1 + 120, y1 + 120, function (j) { if (done[j]) return; done[j] = 1; var a = fx[j]; if (a.body && (a.o === e.a || a.o === e.b)) return; if (sgs(e, a)) { var o = a.o; push(anc(all[o], all[e.c]) ? e.c : o); } }); });
      info.bad = bad; info.it = it; best = pills;
      if (!bad) break;
      if (Date.now() - t0 > 9000) break;
      var stp = it < 8 ? 24 : it < 25 ? 48 : 90; Object.keys(want).forEach(function (i) { bump[i] = Math.min(bump[i] + stp, 4000); });
    }
    if (!info.bad) { try { compact(best); } catch (e) {} }
    return { bad: info.bad, pills: best || {}, it: info.it };
    function compact(pl) { /* the push-out left some people further out than they need to be: pull each branch back in as far as it goes without touching anything */
      var R = new Float64Array(N), sh = [], by = []; all.forEach(function (n) { R[n.ix] = n.rad; by.push([]); });
      var seg = [];
      all.forEach(function (n) {
        var o = n.ix, add = function (s, dx, dy) { s.rx = dx; s.ry = dy; by[o].push(s); sh.push(s); };
        add(n.hz === n.hr ? { c: 1, r: n.hr, br: n.hr, o: o, body: 1 } : { ux: 1, uy: 0, hl: n.hz, hh: n.hr, br: Math.hypot(n.hz, n.hr), o: o, body: 1 }, 0, 0);
      });
      function place(i) { var n = all[i], x = R[i] * Math.cos(n.a), y = R[i] * Math.sin(n.a); n.x = x; n.y = y; by[i].forEach(function (s) { s.x = x + s.rx; s.y = y + s.ry; }); }
      function fixEdge(k) { var n = all[k], p = n.parent, e = E[k]; e.x1 = p.x + (n.so || 0); e.y1 = p.y; e.x2 = n.x; e.y2 = n.y; }
      var E = [], GA = {}, GB = {}, K = function (cx, cy) { return (cx + 2048) * 4096 + cy + 2048; };
      function gadd(G, id, r, x0, y0, x1, y1) { r.cl = []; for (var cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (var cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) { var k = K(cx, cy); (G[k] || (G[k] = [])).push(id); r.cl.push(k); } }
      function grem(G, id, r) { r.cl.forEach(function (k) { var a = G[k], q = a.indexOf(id); if (q >= 0) { a[q] = a[a.length - 1]; a.pop(); } }); r.cl = []; }
      function gq(G, x0, y0, x1, y1, f) { for (var cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (var cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) { var a = G[K(cx, cy)]; if (a) for (var j = 0; j < a.length; j++) f(a[j]); } }
      function shapeIn(j) { var s = sh[j]; gadd(GA, j, s, s.x - s.br - M, s.y - s.br - M, s.x + s.br + M, s.y + s.br + M); }
      function edgeIn(k) { var e = E[k]; gadd(GB, k, e, Math.min(e.x1, e.x2) - 5, Math.min(e.y1, e.y2) - 5, Math.max(e.x1, e.x2) + 5, Math.max(e.y1, e.y2) + 5); }
      for (var z = 0; z < N; z++) place(z);
      sh.forEach(function (s, j) { s.id = j; });
      for (var k0 = 1; k0 < N; k0++) { E[k0] = { a: all[k0].parent.ix, b: k0, c: k0 }; fixEdge(k0); edgeIn(k0); }
      sh.forEach(function (s, j) { shapeIn(j); });
      function ok(lo, hi) { /* subtree lo..hi has moved (and is out of both grids): does it touch anything? */
        var mine = [], hit = false;
        for (var i = lo; i <= hi && !hit; i++) by[i].forEach(function (a) { mine.push(a); });
        mine.forEach(function (a) {
          if (hit) return;
          gq(GA, a.x - a.br - M, a.y - a.br - M, a.x + a.br + M, a.y + a.br + M, function (j) { if (!hit && shp(a, sh[j])) hit = true; });
          if (!hit) gq(GB, a.x - a.br - 5, a.y - a.br - 5, a.x + a.br + 5, a.y + a.br + 5, function (k) { var e = E[k]; if (hit) return; if (a.body && (a.o === e.a || a.o === e.b)) return; if (sgs(e, a)) hit = true; });
        });
        for (var q = 0; q < mine.length && !hit; q++) for (var q2 = q + 1; q2 < mine.length && !hit; q2++) if (mine[q].o !== mine[q2].o && shp(mine[q], mine[q2])) hit = true;
        for (var k = Math.max(lo, 1); k <= hi && !hit; k++) { var e = E[k]; fixEdge(k); var x0 = Math.min(e.x1, e.x2) - M, y0 = Math.min(e.y1, e.y2) - M, x1 = Math.max(e.x1, e.x2) + M, y1 = Math.max(e.y1, e.y2) + M;
          gq(GA, x0 - 100, y0 - 100, x1 + 100, y1 + 100, function (j) { var a = sh[j]; if (!hit && !(a.body && (a.o === e.a || a.o === e.b)) && sgs(e, a)) hit = true; });
          for (var q3 = 0; q3 < mine.length && !hit; q3++) { var a3 = mine[q3]; if (!(a3.body && (a3.o === e.a || a3.o === e.b)) && sgs(e, a3)) hit = true; } }
        return !hit;
      }
      var tc = Date.now();
      for (var sw = 0; sw < 8 && Date.now() - tc < 400; sw++) {
        var moved = 0;
        for (var i = 1; i < N && Date.now() - tc < 400; i++) {
          var n = all[i], g = R[i] - R[n.parent.ix], gm = ext(n, n.a) + ext(n.parent, n.a) + 14; if (g <= gm + 1) continue;
          var ids = [], eds = []; for (var q = i; q <= n.post; q++) { by[q].forEach(function (s) { ids.push(s.id); grem(GA, s.id, s); }); eds.push(q); grem(GB, q, E[q]); }
          var tries = [gm, g - (g - gm) * .75, g - (g - gm) * .5, g - (g - gm) * .3, g - (g - gm) * .15], done = false, sf = 0;
          for (var t = 0; t < 5 && !done; t++) { var d = tries[t] - g; for (var q1 = i; q1 <= n.post; q1++) { R[q1] += d; place(q1); } if (ok(i, n.post)) { done = true; moved++; } else { for (var q2 = i; q2 <= n.post; q2++) { R[q2] -= d; place(q2); } } }
          for (var q4 = i; q4 <= n.post; q4++) fixEdge(q4);
          ids.forEach(function (id) { shapeIn(id); }); eds.forEach(function (k) { edgeIn(k); });
        }
        if (!moved) break;
      }
      all.forEach(function (n) { n.rad = R[n.ix]; n.x = R[n.ix] * Math.cos(n.a); n.y = R[n.ix] * Math.sin(n.a); });
    }
  }
  function drawStar(root) {
    var all = flat(root, []);
    function tw(txt, cls, yr1) { var t = el("text", { "class": cls, x: 0, y: 0, visibility: "hidden" }, S); t.appendChild(document.createTextNode(txt)); if (yr1) el("tspan", { "class": "ch-yr", dx: 6 }, t, String(yr1)); var w = 0; try { var bb = t.getBBox(); w = bb.width; tw.h = bb.height; } catch (e) { w = txt.length * 7; tw.h = 18; } S.removeChild(t); return w; }
    var PH = 30; /* every person is one pill: avatar at the left, full name after it; a couple is two pills joined */
    all.forEach(function (n) {
      var parts = [{ id: n.id, p: n.p }]; if (n.partner && F.P.get(n.partner)) parts.push({ id: n.partner, p: F.P.get(n.partner) });
      parts.forEach(function (q, i) { q.w = (hasFace(q.id) ? PH + 4 : 14) + tw(NM(q.p), "ch-nm", n.leaf && i === 0 ? yr(q.p) : 0) + 14; });
      n.parts = parts; n.hr = PH / 2; n.hz = (parts.reduce(function (a, q) { return a + q.w; }, 0) + (parts.length > 1 ? 6 : 0)) / 2;
    });
    /* a family line starts at the pill of the partner whose family it is (his parents from his pill, hers from hers), not at the middle of the couple */
    all.forEach(function (n) { n.kids.forEach(function (k) { k.so = 0; if (n.parts.length < 2) return; var pid = REL ? (k.rel === "p" ? childOf(k) : "") : MODE === "down" ? "" : childOf(k); if (!pid) return; var x = -n.hz, i, c = null; for (i = 0; i < n.parts.length; i++) { if (n.parts[i].id === pid) { c = x + n.parts[i].w / 2; break; } x += n.parts[i].w + 6; } if (c !== null) k.so = c; }); });
    starAngles(root, all);
    var t0s = Date.now(), sol = starSolve(all, root); window.__starCheck = { bad: sol.bad, iters: sol.it, ms: Date.now() - t0s, people: all.length };
    all.forEach(function (n) { n.kids.forEach(function (k) {
      var id = "chg" + (++uid);
      var sx = n.x + (k.so || 0), lg = el("linearGradient", { id: id, gradientUnits: "userSpaceOnUse", x1: sx, y1: n.y, x2: k.x, y2: k.y }, DEFS);
      el("stop", { offset: 0, style: "stop-color:" + n.c }, lg); el("stop", { offset: 1, style: "stop-color:" + k.c }, lg);
      edge("M" + sx + " " + n.y + " L" + k.x + " " + k.y, k, wOf(k.d), { stroke: "url(#" + id + ")" });
    }); });
    all.forEach(function (n) { drawPills(n); });
  }
  function drawPills(n) {
    var gg = el("g", { "class": "ch-n", "data-id": n.id, tabindex: "0", role: "button", "aria-label": F.label(n.p) }, GN), H = n.hr * 2, x0 = n.x - n.hz;
    el("title", {}, gg, n.parts.map(function (q) { return F.label(q.p); }).join(" & "));
    n.r = n.hr;
    el("rect", { "class": "ch-sl", x: x0 - 6, y: n.y - n.hr - 6, width: n.hz * 2 + 12, height: H + 12, rx: H / 2 + 6, fill: "none", stroke: "var(--fern)", "stroke-width": 2.5 }, gg);
    n.parts.forEach(function (q, i) {
      var w = q.w, cy = n.y;
      var a = el("g", { "data-pid": q.id }, gg);
      el("rect", { x: x0, y: cy - H / 2, width: w, height: H, rx: H / 2, fill: "var(--card)", filter: "url(#chSh)" }, a);
      el("rect", { "class": "ch-rg", x: x0, y: cy - H / 2, width: w, height: H, rx: H / 2, fill: "none", stroke: n.c, "stroke-width": 2 }, a);
      var f = faceFor(q.id), tx0 = x0 + 14;
      if (f) {
        var r = H / 2 - 4, cx = x0 + H / 2, cid = "chc" + (++uid);
        el("circle", { cx: cx, cy: cy, r: r, fill: "var(--card)", stroke: n.c, "stroke-width": 1.2 }, a);
        el("clipPath", { id: cid }, DEFS).appendChild(el("circle", { cx: cx, cy: cy, r: r }));
        fillFace(el("g", { "clip-path": "url(#" + cid + ")" }, a), cx, cy, r, f, drawId); tx0 = x0 + H + 1;
      }
      var t = el("text", { x: tx0, y: cy, "class": "ch-nm", "dominant-baseline": "central" }, a); t.appendChild(document.createTextNode(NM(q.p)));
      if (n.leaf && i === 0) { var y1 = yr(q.p); if (y1) el("tspan", { "class": "ch-yr", dx: 6 }, t, String(y1)); }
      if (n.parts.length > 1 && i === 0) el("line", { x1: x0 + w - 1, x2: x0 + w + 7, y1: cy, y2: cy, stroke: n.c, "stroke-width": 3, "stroke-linecap": "round" }, gg);
      x0 += w + 6;
    });
    n.gx = gg;
  }

  /* ---------- the overlay ---------- */
  function pairs() {
    var sel = F.ui.sel || F.ui.root, out = [], seen = {}, st = F.state;
    function add(a, b, tag) { if (!a || !b || a === b || !F.P.has(a) || !F.P.has(b)) return; var k = a + "|" + b; if (seen[k] || seen[b + "|" + a]) return; seen[k] = 1; out.push({ key: k, a: a, b: b, label: F.label(F.P.get(a)) + " & " + F.label(F.P.get(b)) + (tag ? " (" + T(tag) + ")" : "") }); }
    add(st.start, st.wife, "main couple"); F.partners(sel).forEach(function (q) { add(sel, q); }); var pr = F.parents(sel); add(pr[0], pr[1]);
    return out;
  }
  function fromOptions(dir) {
    var sel = F.ui.sel || F.ui.root, out = [], seen = {};
    if (dir === "both") return pairs();
    if (dir === "up" || dir === "all") { [sel].concat(F.partners(sel), F.children(sel), [F.state.start, F.state.wife]).forEach(function (id) { if (!id || seen[id] || !F.P.has(id) || F.P.get(id).u) return; seen[id] = 1; out.push({ key: id, a: id, label: F.label(F.P.get(id)) }); }); return out; }
    out = ancestorOptions(sel).map(function (o) { return { key: o.id, a: o.id, d: o.d, label: F.label(F.P.get(o.id)) + (o.d ? " (" + o.d + " " + T(o.d === 1 ? "generation up" : "generations up") + ")" : "") }; });
    if (!out.length) out = [{ key: sel, a: sel, d: 0, label: F.label(F.P.get(sel)) }];
    return out;
  }
  var PL = {};
  function peopleList() { /* everyone in the tree, by name; a repeated name gets a birth year or number so each entry is its own */
    var out = [], seen = {}; PL = {};
    (F.state.people || []).forEach(function (q) { if (!q || q.u || !F.P.has(q.id)) return; var l = F.label(q), v = l; if (seen[l]) { var y = yr(q); v = l + " (" + (y ? "b. " + y : "#" + (seen[l] + 1)) + ")"; if (PL[v]) v = l + " #" + (seen[l] + 1); } seen[l] = (seen[l] || 0) + 1; PL[v] = q.id; out.push({ v: v, l: l }); });
    out.sort(function (a, b) { return a.l.localeCompare(b.l); }); return out;
  }
  function opt(v, t, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + ">" + esc(t) + "</option>"; }
  function barHTML(opts, dir, o) {
    var h = '<label>' + esc(T("Show")) + ' <select id="chDir" aria-label="' + esc(T("Which way the chart builds")) + '">' + (cfg.style === "circ" ? "" : opt("down", T("Descendants"), cfg.dir)) + opt("up", T("Ancestors"), cfg.dir) + opt("both", T("Both sides of a couple"), cfg.dir) + opt("all", T("Everyone (all relations)"), cfg.dir) + "</select></label>";
    h += "<label>" + esc(T(dir === "both" ? "Couple" : "Person")) + ' <input id="chFromQ" type="search" list="chDL" autocomplete="off" spellcheck="false" value="' + esc(F.label(F.P.get(o.a))) + '" placeholder="' + esc(T("Search anyone…")) + '" aria-label="' + esc(T("Centre the chart on this person")) + '" title="' + esc(T("Type a name, or pick from the list, to centre the chart on that person")) + '"></label><datalist id="chDL">' + peopleList().map(function (x) { return '<option value="' + esc(x.v) + '"></option>'; }).join("") + "</datalist>";
    if (dir === "both") h += "<label>" + esc(T("Side")) + ' <select id="chSide" aria-label="' + esc(T("Which side of the couple")) + '">' + opt("both", T("Both sides"), cfg.side) + opt("a", given(F.P.get(o.a)) + " " + T("only"), cfg.side) + opt("b", given(F.P.get(o.b)) + " " + T("only"), cfg.side) + "</select></label>";
    h += '<label>' + esc(T("Generations")) + ' <select id="chGen" aria-label="' + esc(T("Generations shown")) + '">';
    for (var g = 2; g <= 8; g++) h += opt(String(g), String(g), String(cfg.gens));
    h += opt("99", T("All"), String(cfg.gens));
    h += '</select></label><button type="button" class="ch-ev" data-chall="1" aria-pressed="' + (cfg.dir === "all" && cfg.gens === 99) + '" title="' + esc(T("Show everyone: every relation, all generations")) + '">' + esc(T("Everyone")) + '</button><button type="button" class="ch-rs" data-chr="1" aria-label="' + esc(T("Reset view")) + '" title="' + esc(T("Reset view: the main couple, both sides")) + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button><span class="ch-sum" id="chSum"></span><button type="button" class="ch-x" id="chX" aria-label="' + esc(T("Close")) + '" title="' + esc(T("Close")) + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    return h;
  }
  function sig() { var S = F.state, pe = S.people || []; return pe.length + ":" + (S.log || []).length + ":" + JSON.stringify(S.fams || []).length + ":" + pe.reduce(function (a, p) { return a + (p.n || "").length + (p.f ? 1 : 0) + (p.m ? 1 : 0) + (p.b || "").length; }, 0); }
  function apply() { if (vb) { var s = $("chS"); if (s) s.setAttribute("viewBox", vb.x + " " + vb.y + " " + vb.w + " " + vb.h); } }
  function fit() {
    var s = $("chS"); if (!s) return; var g = s.querySelector(".ch-main"); if (!g) return; var b; try { b = g.getBBox(); } catch (e) { return; }
    if (!b.width) return;
    var box = s.getBoundingClientRect(), W = box.width || 800, H = box.height || 600, pad = 50, bot = 20, bar = $("chBar"), top = (bar ? bar.offsetTop + bar.offsetHeight : 90) + 22;
    var sc = Math.min((W - 2 * pad) / b.width, (H - top - bot) / b.height); sc = Math.min(sc, 1.6);
    var w, h, cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    if (W < 600 && sc < .55 && cfg.style === "rect") { sc = .55; w = W / sc; h = H / sc; vb = { x: b.x - pad / sc, y: b.y - top / sc, w: w, h: h }; }
    else { w = W / sc; h = H / sc; vb = { x: cx - w / 2, y: cy - (top + (H - top - bot) / 2) / sc, w: w, h: h }; }
    apply();
  }
  function zoom(f, fx, fy) {
    if (!vb) return; fx = fx == null ? .5 : fx; fy = fy == null ? .5 : fy;
    var mx = vb.x + fx * vb.w, my = vb.y + fy * vb.h; vb.w *= f; vb.h *= f; vb.x = mx - fx * vb.w; vb.y = my - fy * vb.h; apply();
  }
  function mate(id) { var w = F.state.wife, st = F.state.start; if (id === st && w && F.P.has(w) && !F.P.get(w).u) return w; var ps = F.partners(id).filter(function (q) { return F.P.has(q) && !(F.P.get(q) || {}).u; }); return ps[0] || ""; }
  /* ---------- the Key: same look and collapse as the Boxes Key (shared "family-archive-legend"); rows follow what this layout draws ---------- */
  var KMAP = { "mar": "mar", "cpl unm": "unm", "cpl sep": "sep", "cpl divd": "divd", "cpl wid": "wid" };
  var KLINE = { mar: ["var(--fern)", "Married", 0, 2.2], sep: ["light-dark(#b07a72,#d29c93)", "Separated", "11 3 2 3", 2], divd: ["light-dark(#9a5a52,#d08a80)", "Divorced or annulled", "14 6", 2], wid: ["light-dark(#7d8597,#a3abbd)", "Widowed", 0, 2], unm: ["var(--fern)", "Engaged or partners", "7 4", 2] };
  function keyMin() { try { var v = localStorage.getItem("family-archive-legend"); return v ? v === "min" : true; } catch (e) { return true; } }
  function keyHTML(root, all) {
    var st = cfg.style, split = root.both && !root.partner, couple = root.both && !!root.partner;
    function li(svg, t) { return "<li>" + svg + t + "</li>"; }
    function note(t) { return li("", "<small>" + esc(T(t)) + "</small>"); }
    function ln(c, t, dash, w, k) { return li('<svg width="34" height="8" aria-hidden="true"><path class="lg-' + (k || "") + '" d="M2 4H32" stroke="' + c + '" stroke-width="' + (w || 2) + '"' + (dash ? ' stroke-dasharray="' + dash + '" stroke-linecap="butt"' : ' stroke-linecap="round"') + "/></svg>", esc(T(t))); }
    function dot(c, t) { return li('<svg width="34" height="12" aria-hidden="true"><circle cx="17" cy="6" r="5" fill="' + c + '"/></svg>', esc(t)); }
    function circ(fill, t, two) { return li('<svg width="34" height="16" aria-hidden="true">' + (two ? '<circle cx="12" cy="8" r="5.5" fill="var(--sblue)" stroke="var(--sblue)" stroke-width="1.6"/><circle cx="22" cy="8" r="5.5" fill="var(--sblue)" stroke="var(--card)" stroke-width="1.6"/>' : '<circle cx="17" cy="8" r="5.5" fill="' + (fill ? "var(--sblue)" : "var(--card)") + '" stroke="var(--sblue)" stroke-width="1.8"/>') + "</svg>", esc(T(t))); }
    var stA = F.state && F.state.start && F.P.get(F.state.start), stB = F.state && F.state.wife && F.P.get(F.state.wife);
    var h = "<h6>" + esc(T("Families")) + "</h6>";
    h += dot("var(--sblue)", (stA ? given(stA) : T("Husband")) + "'s side");
    h += dot("var(--zochre)", (stB ? given(stB) : T("Wife")) + "'s side");
    if (couple) h += li("", "<small>" + esc(T("Left") + ": " + given(root.p) + "'s family · " + T("Right") + ": " + given(F.P.get(root.partner)) + "'s family") + "</small>");
    else if (split) h += note("Left: father's family · Right: mother's family");
    h += "<h6>" + esc(T("Lines")) + "</h6>";
    h += ln("var(--sblue)", MODE === "down" ? "Parent to child" : "Child to parent", 0, 3.2, "kid");
    if (st === "rect") {
      var used = {};
      all.forEach(function (n) { if (MODE === "down" || n.kids.length < 2) return; for (var i = 0; i < n.kids.length; i++) for (var j = i + 1; j < n.kids.length; j++) { var a = n.kids[i], b = n.kids[j]; if (REL && (a.rel !== "p" || b.rel !== "p")) continue; if (F.partners(a.id).indexOf(b.id) < 0) continue; used[KMAP[mStatus(a.id, b.id)] || "mar"] = 1; } });
      ["mar", "sep", "divd", "wid", "unm"].forEach(function (k) { if (used[k]) { var r = KLINE[k]; h += ln(r[0], r[1], r[2], r[3], k); } });
    }
    h += note("Hover a branch and click the slash to disconnect");
    h += "<h6>" + esc(T("Circles")) + "</h6>";
    h += circ(false, "Person, end of a line");
    h += circ(true, "Person with more relatives shown");
    if (all.some(function (n) { return n.partner && !n.leaf; })) h += circ(true, "Couple", true);
    if (st === "rect") h += note("Italic years: typical birth year of each column");
    else if (st === "circ") h += note("Dotted rings: one generation each");
    return '<div class="legend ch-key' + (keyMin() ? " min" : "") + '" id="chKey"><button type="button" data-chkey="1" aria-label="' + esc(T("Show or hide the key")) + '"><span aria-hidden="true" style="display:inline-block;transition:transform .2s">▾</span>' + esc(T("Key")) + "</button><ul>" + h + "</ul></div>";
  }
  var fontsOk = false;
  function ensureFonts() { /* names are measured to size every pill, so the web fonts (and the alphabets this tree uses) must be loaded first; draw again once they are */
    if (fontsOk || !document.fonts || !document.fonts.load) return;
    var txt = (F.state.people || []).map(function (q) { return q && F.label(q); }).join(" ") + " 0123456789";
    Promise.all([document.fonts.load("600 12.5px 'Source Serif 4'", txt), document.fonts.load("500 10px Inter", "0123456789")]).then(function () { fontsOk = true; if (cfg.on && $("chV")) draw(true); }, function () { fontsOk = true; });
  }
  function draw(keep) {
    var v = $("chV"); if (!v) return;
    ensureFonts();
    if (cfg.style === "circ" && cfg.dir === "down") { cfg.dir = "both"; cfg.from = ""; cfg.partner = ""; save(); } /* Ring has no Descendants view */
    if (vb && lastKey) viewCache[lastKey] = vb;
    var dir = cfg.dir, sel = F.ui.sel || F.ui.root; if (dir === "both" && !pairs().length) dir = "up";
    var opts = fromOptions(dir), cur = dir === "both" ? cfg.from + "|" + cfg.partner : cfg.from, o = null;
    opts.forEach(function (x) { if (x.key === cur) o = x; });
    if (!o && cfg.from && F.P.has(cfg.from) && (dir !== "both" || (cfg.partner && F.P.has(cfg.partner)))) o = { key: cur, a: cfg.from, b: dir === "both" ? cfg.partner : undefined, label: F.label(F.P.get(cfg.from)) };
    if (!o && dir === "both") { var fp = cfg.from && F.P.has(cfg.from) ? cfg.from : (F.ui.sel || F.ui.root), fm = fp && mate(fp); if (fm) { o = { key: fp + "|" + fm, a: fp, b: fm, label: F.label(F.P.get(fp)) + " & " + F.label(F.P.get(fm)) }; opts.unshift(o); } else if (fp) { dir = "up"; opts = fromOptions("up"); opts.forEach(function (x) { if (x.key === fp) o = x; }); if (!o) { o = { key: fp, a: fp, label: F.label(F.P.get(fp)) }; opts.unshift(o); } } }
    if (!o) { if (dir === "down") { var d0 = defaultFrom(sel); opts.forEach(function (x) { if (x.key === d0) o = x; }); if (!o) { o = { key: d0, a: d0, d: 0, label: F.label(F.P.get(d0)) }; opts.unshift(o); } } else o = opts[0]; }
    cfg.from = o.a; cfg.partner = o.b || "";
    PH = photoIndex(); drawId++; LB = []; uid = 0;
    var root = dir === "down" ? build(o.a, cfg.gens) : dir === "up" ? (canSplit(o.a) ? buildUpSplit(o.a, cfg.gens) : buildUp(o.a, cfg.gens)) : dir === "all" ? (mate(o.a) ? buildAllCouple(o.a, mate(o.a), cfg.gens) : cfg.style === "rect" ? buildAll(o.a, cfg.gens, true) : canSplit(o.a) ? buildAllSplit(o.a, cfg.gens) : buildAll(o.a, cfg.gens)) : cfg.side === "a" ? buildUp(o.a, cfg.gens) : cfg.side === "b" ? buildUp(o.b, cfg.gens) : buildBoth(o.a, o.b, cfg.gens);
    REL = dir === "all"; MODE = root.both ? "both" : dir === "down" ? "down" : dir === "all" ? "all" : "up"; colour(root);
    saveTab();
    var key = [cfg.style, MODE, dir, cfg.side, o.key, cfg.gens].join("|");
    var ae = document.activeElement, keepQ = ae && ae.id === "chFromQ" ? { v: ae.value, s: ae.selectionStart, e: ae.selectionEnd } : null;
    v.classList.remove("rd");
    v.innerHTML = '<svg class="ch-svg" id="chS" preserveAspectRatio="xMidYMid meet" shape-rendering="geometricPrecision" role="img" aria-label="' + esc(T("Family chart")) + '"></svg><div class="ch-bar" id="chBar">' + barHTML(opts, dir, o) + '</div><div class="ch-zb"><button type="button" data-chz="in" aria-label="' + esc(T("Zoom in")) + '">+</button><button type="button" data-chz="out" aria-label="' + esc(T("Zoom out")) + '">−</button><button type="button" data-chz="fit" aria-label="' + esc(T("Fit to window")) + '" title="' + esc(T("Fit to window")) + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div>';
    S = $("chS"); var box = S.getBoundingClientRect(); S.setAttribute("viewBox", "0 0 " + (box.width || 800) + " " + (box.height || 600));
    DEFS = el("defs", {}, S);
    var sh = el("filter", { id: "chSh", x: "-40%", y: "-40%", width: "180%", height: "180%" }, DEFS);
    el("feDropShadow", { dx: 0, dy: 1.2, stdDeviation: 1.6, "flood-color": "#000", "flood-opacity": .28 }, sh);
    GM = el("g", { "class": "ch-main" }, S); GE = el("g", {}, GM); GH = el("g", {}, GM); GN = el("g", {}, GM); GL = el("g", {}, GM);
    if (root.leaf && !root.partner || (root.both && root.leaf)) v.insertAdjacentHTML("beforeend", '<div class="ch-empty">' + esc(T(MODE === "down" ? "This person has no descendants recorded yet." : "No parents are recorded for this person yet.")) + "</div>");
    else ({ rect: drawRect, circ: drawRing, star: drawStar })[cfg.style](root);
    nodes = flat(root, []); byId = {}; nodes.forEach(function (n) { byId[n.id] = n; });
    settle();
    if (pick && byId[pick] && byId[pick].gx) byId[pick].gx.classList.add("sel");
    $("chSum").textContent = root.count + " " + T("people") + (root.count >= CAP ? " (" + T("limit reached") + ")" : "");
    if (keep && viewCache[key]) { vb = { x: viewCache[key].x, y: viewCache[key].y, w: viewCache[key].w, h: viewCache[key].h }; apply(); } else fit();
    if (keepQ && $("chFromQ")) { var qi = $("chFromQ"); qi.value = keepQ.v; try { qi.focus({ preventScroll: true }); qi.setSelectionRange(keepQ.s, keepQ.e); } catch (e) {} }
    if (!(vb && isFinite(vb.x + vb.y + vb.w + vb.h) && vb.w > 0)) requestAnimationFrame(function () { if (cfg.on) fit(); });
    v.insertAdjacentHTML("beforeend", keyHTML(root, nodes));
    lastKey = key; lastSig = sig(); var q = $("q"); if (q && q.value) markSearch(q.value);
    requestAnimationFrame(function () { v.classList.add("rd"); });
  }
  /* start the tree from someone else (Person picker, search, "Start tree here"): redraw with that person, or their couple, in the middle */
  var lastFocus = "", selfAct = 0;
  function mine() { selfAct = Date.now(); }
  function recentre(id) {
    if (!F.P.has(id)) return; var m = mate(id);
    if (cfg.dir === "both") { if (m) { cfg.from = id; cfg.partner = m; cfg.side = "both"; } else { cfg.dir = "up"; cfg.from = id; cfg.partner = ""; } }
    else if (cfg.dir === "down") cfg.from = F.children(id).length ? id : "";
    else { cfg.from = id; cfg.partner = ""; }
    pick = ""; draw();
  }
  function follow() { var f = F.ui.sel || F.ui.root || ""; if (f && lastFocus && f !== lastFocus && Date.now() - selfAct > 20000) recentre(f); lastFocus = f; }
  function open(keep) {
    var stage = $("stage"); if (!stage || F.ui.page !== "tree") return;
    cfg.on = 1; lastFocus = F.ui.sel || F.ui.root || "";
    var v = $("chV"); if (!v) { v = document.createElement("div"); v.id = "chV"; v.setAttribute("data-keep", ""); stage.appendChild(v); }
    if (!keep) pick = ""; draw(keep); syncTop();
  }
  function close() { cfg.on = 0; saveTab(); var v = $("chV"); if (v) v.remove(); syncTop(); }
  function card(id, nid) {
    var v = $("chV"), old = v.querySelector(".ch-card"); if (old) old.remove(); nid = nid || id; pick = nid;
    [].forEach.call(v.querySelectorAll(".ch-n"), function (g) { g.classList.toggle("sel", g.getAttribute("data-id") === nid); });
    if (!id) return; var p = F.P.get(id); if (!p) return; var n = byId[nid], by = yr(p), dy = String(p.d || "").match(/\d{4}/), f = faceFor(id), can = F.ownOK && F.ownOK(id) && !F.RO;
    var ph = f && !f.t ? ' style="background-image:url(&quot;' + esc(f.url) + '&quot;)"' : "";
    var h = '<div class="ch-card" id="chCard"><div class="ph"' + ph + ">" + (f && !f.t ? "" : esc(initial(p))) + "</div><b>" + esc(F.label(p)) + "</b><small>" + ((by || dy) ? (by || "?") + (dy ? " – " + dy[0] : "") : "&nbsp;") + (n && n.partner && n.id === id ? " · " + esc(T("with")) + " " + esc(given(F.P.get(n.partner))) : "") + "</small>";
    h += '<div class="acts"><button type="button" class="btn" data-chd="' + esc(id) + '">' + esc(T("Open details")) + "</button>" + (can ? '<button type="button" class="btn" data-che="' + esc(id) + '">' + esc(T("Edit")) + "</button>" : "") + '<button type="button" class="btn" data-chmore="' + esc(id) + '">' + esc(T("Add or remove…")) + '</button><button type="button" class="btn" data-cht="' + esc(id) + '">' + esc(T("Show on tree")) + "</button></div></div>";
    v.insertAdjacentHTML("beforeend", h);
  }
  function lineage(id, on) {
    var s = $("chS"); if (!s) return; [].forEach.call(s.querySelectorAll(".on"), function (e) { e.classList.remove("on"); }); s.classList.toggle("hl", !!on); if (!on) return;
    var n = byId[id], seen = {}; while (n) { seen[n.id] = 1; n = n.parent; }
    [].forEach.call(s.querySelectorAll("[data-to],[data-id]"), function (e) { var k = e.getAttribute("data-to") || e.getAttribute("data-id"); if (seen[k]) e.classList.add("on"); });
  }
  var TOP = [["boxes", "Boxes"], ["rect", "Ladder"], ["circ", "Ring"], ["star", "Starburst"]];
  function syncTop() {
    var t = $("chTop"); if (!t) return;
    [].forEach.call(t.querySelectorAll("button"), function (b) { var k = b.getAttribute("data-chm"); b.setAttribute("aria-pressed", String(cfg.on ? k === cfg.style : k === "boxes")); });
  }
  function addButton() {
    if (F.ui.page !== "tree" || $("chTop")) return;
    var stage = $("stage"); if (!stage) return;
    var t = document.createElement("div"); t.className = "ch-top"; t.id = "chTop"; t.setAttribute("role", "group"); t.setAttribute("aria-label", T("Tree display style")); t.setAttribute("data-keep", "");
    t.innerHTML = TOP.map(function (x) { return '<button type="button" data-chm="' + x[0] + '" aria-pressed="false" title="' + esc(x[0] === "boxes" ? T("Normal family tree") : T("Draw the family as a") + " " + x[1]) + '">' + esc(T(x[1])) + "</button>"; }).join("");
    t.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    t.addEventListener("wheel", function (e) { e.stopPropagation(); }, { passive: true });
    stage.appendChild(t); syncTop();
  }
  var raf = 0;
  function soon() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (busy) return; busy = true; try { addButton(); if (cfg.on && F.ui.page !== "tree") close(); else if (cfg.on && $("stage") && !$("chV")) open(true); else if (cfg.on && $("chV")) { follow(); if (sig() !== lastSig) draw(true); } } finally { busy = false; } }); }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t.id === "view" || t.id === "stage" || t.id === "chV" || (t.closest && t.closest("#view") && !t.closest("#chV"))) { soon(); return; } }
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- pan, zoom, clicks ---------- */
  var drag = null, pin = {};
  document.addEventListener("pointerdown", function (e) { /* the tree page captures the pointer on #stage; let the chart's own parts get their clicks and right-clicks */
    if (!e.target.closest || !e.target.closest("#chV")) return; var st = $("stage"); if (!st) return;
    try { st.releasePointerCapture(e.pointerId); } catch (x) {} st.classList.remove("grab");
  });
  document.addEventListener("pointerdown", function (e) {
    var v = $("chV"); if (!v || !e.target.closest || !e.target.closest("#chV") || e.target.closest(".ch-bar,.ch-card,.ch-key,.ch-zb,.ch-n,.ch-sv") || !vb) return;
    pin[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pin);
    if (ids.length === 2) { var a = pin[ids[0]], b = pin[ids[1]]; drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y), moved: 1 }; return; }
    drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y, moved: 0 }; v.classList.add("dr");
  });
  document.addEventListener("pointermove", function (e) {
    if (!drag || !vb) return; var s = $("chS"); if (!s) return; var r = s.getBoundingClientRect();
    if (pin[e.pointerId]) pin[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pin);
    if (drag.pinch && ids.length === 2) { var a = pin[ids[0]], b = pin[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 0) { zoom(drag.pinch / d, ((a.x + b.x) / 2 - r.left) / r.width, ((a.y + b.y) / 2 - r.top) / r.height); drag.pinch = d; } return; }
    if (drag.pinch) return; var k = vb.w / r.width, dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = 1;
    vb.x = drag.vx - dx * k; vb.y = drag.vy - dy * k; apply();
  });
  function up(e) { delete pin[e.pointerId]; var v = $("chV"); if (v) v.classList.remove("dr"); if (drag && !drag.moved && !drag.pinch && v) card(""); if (!Object.keys(pin).length) drag = null; }
  document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  document.addEventListener("wheel", function (e) {
    var s = $("chS"); if (!s || !e.target.closest || !e.target.closest("#chV") || !vb) return; e.preventDefault();
    var r = s.getBoundingClientRect(); zoom(Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0015)), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }, { passive: false });
  document.addEventListener("mouseover", function (e) { var n = e.target.closest && e.target.closest("#chV .ch-n"); if (n) lineage(n.getAttribute("data-id"), true); });
  document.addEventListener("mouseout", function (e) { var n = e.target.closest && e.target.closest("#chV .ch-n"); if (n && !(e.relatedTarget && n.contains(e.relatedTarget))) lineage("", false); });
  document.addEventListener("focusin", function (e) { var n = e.target.closest && e.target.closest("#chV .ch-n"); if (n) lineage(n.getAttribute("data-id"), true); });
  document.addEventListener("focusout", function (e) { if (e.target.closest && e.target.closest("#chV .ch-n")) lineage("", false); });
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var kb = t.closest("[data-chkey]"); if (kb) { var K = $("chKey"), m0 = !K.classList.contains("min"); K.classList.toggle("min", m0); try { localStorage.setItem("family-archive-legend", m0 ? "min" : "open"); } catch (x) {} return; }
    var m = t.closest("[data-chm]"); if (m) { var k = m.getAttribute("data-chm"); if (k === "boxes") close(); else { cfg.style = k; save(); if (cfg.on) { draw(); syncTop(); } else open(); } return; }
    if (!t.closest("#chV")) return;
    if (t.closest("#chX")) { close(); return; }
    var z = t.closest("[data-chz]"); if (z) { var k = z.getAttribute("data-chz"); if (k === "fit") fit(); else zoom(k === "in" ? .8 : 1.25); return; }
    var d = t.closest("[data-chd]"); if (d) { mine(); F.openDrawer(d.getAttribute("data-chd")); return; }
    var w = t.closest("[data-cht]"); if (w) { var id = w.getAttribute("data-cht"); close(); F.select(id, true); return; }
    var sv = t.closest(".ch-sv"); if (sv) { var cid = sv.getAttribute("data-sv"), rr = sv.getBoundingClientRect(); svHide(); if (cid && F.P.has(cid)) { var kk = { k: "c", a: cid, t: T("Disconnect") + " " + F.label(F.P.get(cid)) + " " + T("from") + " " + ((F.P.get(cid) || {}).s === "M" ? T("his") : (F.P.get(cid) || {}).s === "F" ? T("her") : T("their")) + " " + T("parents") }; if (F.severAsk) F.severAsk(kk, rr.left + rr.width / 2, rr.top + rr.height / 2); else if (F.severLink) F.severLink(kk); } return; }
    var ev = t.closest("[data-chall]"); if (ev) { everyone(); return; }
    var rs = t.closest("[data-chr]"); if (rs) { resetChart(); return; }
    var ed = t.closest("[data-che]"); if (ed) { mine(); F.openDrawer(ed.getAttribute("data-che"), "edit"); return; }
    var mo = t.closest("[data-chmore]"); if (mo) { mine(); var r = mo.getBoundingClientRect(); F.showCtx(mo.getAttribute("data-chmore"), r.left, r.top); return; }
    var hp = t.closest(".ch-hit"); if (hp) { svShow(hp, e, true); return; }
    if (Date.now() - lpDone < 800) return;
    var n = t.closest(".ch-n"); if (n) { var pe = t.closest("[data-pid]"); card(pe ? pe.getAttribute("data-pid") : n.getAttribute("data-id"), n.getAttribute("data-id")); }
  });
  /* the Boxes tools inside the chart: right-click / long-press menu, double-click for details */
  var lp = null, lpDone = 0;
  function pidOf(t) { var pe = t.closest("[data-pid]"), n = t.closest(".ch-n"); return pe ? pe.getAttribute("data-pid") : n ? n.getAttribute("data-id") : ""; }
  window.addEventListener("contextmenu", function (e) { /* window + capture: the page blocks the browser menu on everything but boxes, at document level */
    var n = e.target.closest && e.target.closest("#chV .ch-n"); if (!n) return; e.preventDefault(); e.stopPropagation();
    if (Date.now() - lpDone < 800) return; mine(); F.showCtx(pidOf(e.target), e.clientX, e.clientY);
  }, true);
  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" || !e.isPrimary || !e.target.closest) return; var n = e.target.closest("#chV .ch-n"); if (!n) return;
    var id = pidOf(e.target), x = e.clientX, y = e.clientY; if (lp && lp.t) clearTimeout(lp.t);
    lp = { x: x, y: y, t: setTimeout(function () {
      lp.t = 0; lpDone = Date.now(); mine(); if (document.querySelector(".ld-svg")) return; F.showCtx(id, x, y);
      var eat = function (ev) { if (ev.target.closest && ev.target.closest(".ctx")) return; ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener("click", eat, true); setTimeout(function () { document.removeEventListener("click", eat, true); }, 700);
    }, 550) };
  });
  document.addEventListener("pointermove", function (e) { if (lp && lp.t && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) { clearTimeout(lp.t); lp.t = 0; } });
  function lpEnd() { if (lp && lp.t) { clearTimeout(lp.t); lp.t = 0; } }
  document.addEventListener("pointerup", lpEnd); document.addEventListener("pointercancel", lpEnd);
  /* hover a line: X to disconnect that person from their parents */
  var svT = 0;
  function svHide() { clearTimeout(svT); var b = $("chSv"); if (b) b.hidden = true; }
  function svShow(h, e, pin) {
    var id = h.getAttribute("data-sv"), v = $("chV"); if (!v || !id || !F.severLink || F.RO || !F.ownOK(id) || !F.P.has(id)) return;
    var b = $("chSv"); if (!b) { b = document.createElement("button"); b.type = "button"; b.id = "chSv"; b.className = "ch-sv"; b.textContent = ""; v.appendChild(b); }
    var sv = $("chS"), m = sv.getScreenCTM(), L = h.getTotalLength(), q0 = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), best = null, bd = 1e12;
    for (var s = 0; s <= 90; s++) { var q = h.getPointAtLength(L * s / 90), dd = (q.x - q0.x) * (q.x - q0.x) + (q.y - q0.y) * (q.y - q0.y); if (dd < bd) { bd = dd; best = { x: q.x, y: q.y, l: L * s / 90 }; } }
    var r = v.getBoundingClientRect(); b.style.left = (best.x * m.a + m.e - r.left) + "px"; b.style.top = (best.y * m.d + m.f - r.top) + "px"; b.hidden = false;
    var qa = h.getPointAtLength(Math.max(0, Math.min(L, best.l - 3))), qb = h.getPointAtLength(Math.max(0, Math.min(L, best.l + 3))), ta = Math.atan2((qb.y - qa.y) * m.d, (qb.x - qa.x) * m.a) * 180 / Math.PI;
    b.style.setProperty("--sva", (ta + 62) + "deg"); b.style.setProperty("--svc", h.getAttribute("data-col") || "var(--ink)"); b.style.setProperty("--svw", Math.max(2, Math.min(4, +h.getAttribute("data-w") || 2.4)) + "px"); b.setAttribute("data-sv", id);
    var sx0 = F.P.get(id).s; b.title = T("Disconnect") + " " + F.label(F.P.get(id)) + " " + T("from") + " " + (sx0 === "M" ? T("his") : sx0 === "F" ? T("her") : T("their")) + " " + T("parents"); b.setAttribute("aria-label", b.title);
    clearTimeout(svT); if (pin) svT = setTimeout(svHide, 4000);
  }
  document.addEventListener("mouseover", function (e) {
    var t = e.target; if (!t.closest) return; var h = t.closest("#chV .ch-hit"); if (h) { svShow(h, e, false); return; }
    if (t.closest("#chSv")) clearTimeout(svT);
  });
  document.addEventListener("mouseout", function (e) { var t = e.target; if (t.closest && t.closest("#chV .ch-hit,#chSv")) { clearTimeout(svT); svT = setTimeout(svHide, 450); } });
  /* Reset view: the main couple, husband's side one way and wife's the other */
  var before = null;
  function everyone() { /* the Everyone pill for the charts: every relation, all generations; press again to go back */
    if (cfg.dir === "all" && cfg.gens === 99) { if (before) { cfg.dir = before.dir; cfg.gens = before.gens; cfg.from = before.from; cfg.partner = before.partner; } else { cfg.gens = 2; } }
    else { before = { dir: cfg.dir, gens: cfg.gens, from: cfg.from, partner: cfg.partner }; var keep = cfg.dir === "both" ? cfg.from : cfg.from; cfg.dir = "all"; cfg.gens = 99; cfg.from = keep; cfg.partner = ""; }
    save(); draw();
  }
  F.chartEveryone = function () { if (!cfg.on) open(); everyone(); };
  function resetChart() {
    var st = F.state, a = st.start, b = st.wife; if (!F.P.has(a)) return; if (!b || !F.P.has(b)) b = (F.partners(a) || [])[0] || "";
    cfg.dir = b ? "both" : "up"; cfg.from = a; cfg.partner = b || ""; cfg.side = "both"; cfg.gens = 2; save(); draw();
  }
  document.addEventListener("click", function (e) { if (cfg.on && e.target.closest && e.target.closest("[data-reset]")) setTimeout(resetChart, 60); }, true);
  /* "Here" ring + tag around a person's pill when searched for or shown on the tree (an overlay that follows pan/zoom) */
  var locId = "", locEnd = 0, locRaf = 0;
  function locNode(id) { for (var i = 0; i < nodes.length; i++) { var n = nodes[i]; if (n.id === id || n.partner === id) return n; } return null; }
  function locStep() {
    locRaf = 0; var v = $("chV"), r = $("chLoc");
    if (!locId || !v || Date.now() > locEnd) { if (r) r.remove(); locId = ""; return; }
    var n = locNode(locId), g = n && v.querySelector('.ch-n[data-id="' + (window.CSS && CSS.escape ? CSS.escape(n.id) : n.id) + '"]'), pe = g && g.querySelector('[data-pid="' + (window.CSS && CSS.escape ? CSS.escape(locId) : locId) + '"]'), rg = (pe && (pe.matches(".ch-rg") ? pe : pe.querySelector(".ch-rg"))) || (g && g.querySelector(".ch-rg"));
    if (!rg) { if (r) r.style.display = "none"; locRaf = requestAnimationFrame(locStep); return; }
    if (!r) { r = document.createElement("div"); r.id = "chLoc"; r.innerHTML = "<b>Here</b>"; v.appendChild(r); }
    var a = rg.getBoundingClientRect(), b = v.getBoundingClientRect(), o = 5, h = a.height + 2 * o, rx = +rg.getAttribute("rx") || 0, sc = a.height / (+rg.getAttribute("height") || a.height);
    r.style.display = ""; r.style.left = (a.left - b.left - o) + "px"; r.style.top = (a.top - b.top - o) + "px"; r.style.width = (a.width + 2 * o) + "px"; r.style.height = h + "px";
    r.style.borderRadius = (rx * sc + o) + "px"; locRaf = requestAnimationFrame(locStep);
  }
  function chLocate(id) { if (!cfg.on || !id) return; locId = id; locEnd = Date.now() + 12000; if (!locRaf) locRaf = requestAnimationFrame(locStep); }
  var _loc = F.locate; F.locate = function (ids) { var r = _loc && _loc.apply(this, arguments); if (cfg.on) { ids = [].concat(ids).filter(Boolean); if (ids[0]) { var go = function () { chLocate(ids[0]); }; setTimeout(go, 750); go(); } } return r; };
  document.addEventListener("pointerdown", function (e) { if (locId && !(e.target.closest && e.target.closest("#chLoc"))) locEnd = 0; }, true);
  /* search highlights, as on the boxes */
  function markSearch(q) {
    var s = $("chS"); if (!s) return; q = (q || "").trim(); var ids = {}, hits = {}, any = 0;
    if (q.length > 1) { try { (F.findPeople(q) || []).forEach(function (p) { ids[p.id] = 1; }); } catch (x) {} }
    var who = "";
    nodes.forEach(function (n) { if (ids[n.id] || (n.partner && ids[n.partner])) { hits[n.id] = 1; any++; if (!who) who = ids[n.id] ? n.id : n.partner; } });
    s.classList.toggle("sh", !!any);
    if (any) chLocate(who); else if (locId) locEnd = 0;
    [].forEach.call(s.querySelectorAll(".ch-n"), function (g) { g.classList.toggle("hit", !!hits[g.getAttribute("data-id")]); });
    [].forEach.call(s.querySelectorAll(".ch-lb"), function (g) { g.classList.toggle("hit", !!hits[g.getAttribute("data-to")]); });
  }
  document.addEventListener("input", function (e) { if (cfg.on && e.target.id === "q") markSearch(e.target.value); });
  document.addEventListener("dblclick", function (e) {
    var t = e.target; if (!t.closest || !t.closest("#chV")) return;
    if (t.closest(".ch-n")) { mine(); F.openDrawer(pidOf(t)); return; }
    if (!t.closest(".ch-bar,.ch-card,.ch-zb")) fit();
  });
  var pkT = 0;
  function pickFrom(inp, force) {
    var v = inp.value.trim(), id = PL[v]; if (!id) { var lo = v.toLowerCase(); for (var k in PL) if (k.toLowerCase() === lo) { id = PL[k]; break; } }
    if (!id) return false; if (!force && (id === cfg.from || id === cfg.partner)) return true;
    mine(); recentre(id); return true;
  }
  document.addEventListener("input", function (e) {
    var t = e.target; if (!cfg.on || !t || t.id !== "chFromQ") return;
    clearTimeout(pkT);
    /* a click on a list entry arrives as insertReplacementText (or no inputType): redraw at once; typing waits 250ms for an exact match */
    if (!e.inputType || e.inputType === "insertReplacementText") { pickFrom(t); return; }
    pkT = setTimeout(function () { var q = $("chFromQ"); if (q) pickFrom(q); }, 250);
  });
  document.addEventListener("change", function (e) {
    if (e.target.id === "chFromQ") { var v = e.target.value.trim(), id = PL[v]; if (!id) { var lo = v.toLowerCase(); for (var k in PL) if (k.toLowerCase() === lo) { id = PL[k]; break; } } if (id) { mine(); recentre(id); } else e.target.value = F.label(F.P.get(cfg.from)); }
    else if (e.target.id === "chDir") { var keepId = cfg.from && F.P.has(cfg.from) ? cfg.from : ""; cfg.dir = e.target.value; cfg.from = keepId; cfg.partner = keepId && cfg.dir === "both" ? (mate(keepId) || "") : ""; if (cfg.dir === "both") cfg.side = "both"; mine(); save(); draw(); } /* the searched person stays whatever Show is picked */
    else if (e.target.id === "chSide") { cfg.side = e.target.value; draw(); }
    else if (e.target.id === "chGen") { cfg.gens = +e.target.value; save(); draw(); }
  });
  document.addEventListener("keydown", function (e) {
    if (!cfg.on) return; var n = e.target && e.target.closest && e.target.closest(".ch-n");
    if (e.key === "Escape" && !document.querySelector(".modal.open")) { close(); return; }
    if (n && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); card(n.getAttribute("data-id")); }
  });
  window.addEventListener("resize", function () { if (cfg.on) fit(); });
  F.chartStyle = function () { return cfg.on ? cfg.style : ""; };
  F.chartOpen = function (style) { if (style) { cfg.style = style; save(); } if (cfg.on) { draw(); syncTop(); } else open(); };
  soon();
})();
