// Wall poster (Tools > Wall poster): the family tree laid out on a big sheet, in one of ten poster styles.
// Sheets: A3, A2, A1, A0, 18x24 or 24x36 inches, or any custom width and height in cm or inches.
// Print or save as PDF (a page sized to the sheet), or download it as SVG or PNG for a print shop.
// Always light colours, for paper.
// Four styles (heirloom, minimal, medallion, modern) redraw the tree as it is open on screen (window.__fr.SC),
// so they never lay the tree out themselves. The other six (leaf, fan, wheel, bracket, heart, roots) build
// their own chart from the family data around the person the tree is started from (ui.root).
// Every style is our own drawing in the archive's look: no outside artwork, pictures or fonts.
(function () {
  var S = window.__SITE || {}, F = window.__fr;
  if (!F || !F.pages) return;
  var esc = F.esc;
  var SHEETS = [["a3", "A3", 297, 420], ["a2", "A2", 420, 594], ["a1", "A1", 594, 841], ["a0", "A0", 841, 1189], ["in18", "18 × 24 in", 457, 610], ["in24", "24 × 36 in", 610, 914]];
  var INK = { paper: "#f4ecd9", card: "#fbf7ec", ink: "#2a251d", mute: "#6b6253", frame: "#9c8763", gold: "#b8955a", s: "#3d5a80", z: "#b07d2b", b: "#2f5a46", bark: "#6e5137", leaf: "#58775a" };
  var TINT = { s: "#dfe6ef", z: "#f1e3c8", b: "#dde8df" };
  var LINES = { mar: ["#2f5a46", 2], kid: ["#9b7b56", 1.4], sib: ["#8f86b8", 1.4], sep: ["#b07a72", 2, "11 3 2 3"], frl: ["#5e9c94", 1.6, "6 3"], unm: ["#2f5a46", 2, "7 4"], divd: ["#9a5a52", 2, "14 6"], wid: ["#7d8597", 2] };
  var SERIF = "'Source Serif 4', Georgia, 'Times New Roman', serif", SANS = "Inter, 'Helvetica Neue', Arial, sans-serif";
  var STYLES = [
    { id: "heirloom", name: "Heirloom chart", src: "scene", about: "Cards and lines as the tree is open on screen, in a double gilt frame." },
    { id: "leaf", name: "Leaf tree", src: "ped", about: "A tree trunk with the chosen person at its foot and their ancestors on leaves." },
    { id: "fan", name: "Half fan", src: "ped", about: "Ancestors in rings around the chosen person, father's side left, mother's right." },
    { id: "wheel", name: "Descendant wheel", src: "desc", about: "One ancestor in the middle and everyone descended from them in coloured wedges." },
    { id: "bracket", name: "Pedigree bracket", src: "ped", about: "A classic numbered ancestor chart that reads left to right." },
    { id: "minimal", name: "Minimal lines", src: "scene", about: "The tree on screen as names and fine lines only, lots of white space." },
    { id: "medallion", name: "Victorian medallions", src: "scene", about: "The tree on screen in oval portraits frames, with an ornate border and ribbon." },
    { id: "heart", name: "Heart", src: "ped", about: "Two families meeting in a heart: one side's ancestors left, the other's right." },
    { id: "roots", name: "Roots and branches", src: "both", about: "Ancestors as roots below the trunk, children and grandchildren in the branches." },
    { id: "modern", name: "Modern blocks", src: "scene", about: "The tree on screen as bold colour blocks with a solid title band." }
  ];
  var opt = { style: "heirloom", sheet: "a2", ori: "auto", dates: 1, gen: 5, title: "", sub: "", cw: 50, ch: 70, cu: "cm" };
  try {
    var o = JSON.parse(localStorage.getItem("family-archive-poster") || "null");
    if (o) {
      opt.sheet = o.sheet || opt.sheet; opt.ori = o.ori || opt.ori; opt.dates = o.dates === 0 ? 0 : 1;
      if (STYLES.some(function (s) { return s.id === o.style; })) opt.style = o.style;
      if (o.gen >= 2 && o.gen <= 7) opt.gen = o.gen;
      if (o.cw > 0) opt.cw = o.cw; if (o.ch > 0) opt.ch = o.ch; if (o.cu === "in" || o.cu === "cm") opt.cu = o.cu;
    }
  } catch (e) {}
  function keep() { try { localStorage.setItem("family-archive-poster", JSON.stringify({ style: opt.style, sheet: opt.sheet, ori: opt.ori, dates: opt.dates, gen: opt.gen, cw: opt.cw, ch: opt.ch, cu: opt.cu })); } catch (e) {} }

  // ---- Tools menu button, after Import or export ----
  // Shelved Dec 11 2026 (person: "hide the wall poster option, we'll come back to it"). Set to false to bring it back.
  var SHELVED = true;
  var x = document.getElementById("xB") || document.getElementById("verB");
  if (x && !SHELVED && !(S.mode === "view")) {
    var b = document.createElement("button");
    b.className = "nav"; b.type = "button"; b.id = "posterB";
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="1"/><rect x="7" y="6" width="10" height="12" rx=".5"/><path d="M10 10h4M9 14h6"/></svg>Wall poster';
    x.parentNode.insertBefore(b, x.nextSibling);
  }

  // ---- small helpers ----
  function n2(v) { return Math.round(v * 100) / 100; }
  function A(o) { var s = ""; for (var k in o) if (o[k] !== undefined && o[k] !== null && o[k] !== "") s += " " + k + '="' + (typeof o[k] === "number" ? n2(o[k]) : o[k]) + '"'; return s; }
  function T(x, y, txt, o) { o = o || {}; o.x = x; o.y = y; return "<text" + A(o) + ">" + esc(txt) + "</text>"; }
  function names() {
    var st = F.state, a = st.start && F.P.get(st.start), w = st.wife && F.P.get(st.wife);
    var first = function (p) { return F.label(p).split(" ")[0]; };
    return { a: a ? first(a) : "", w: w ? first(w) : "", who: [a, w].filter(Boolean).map(first).join(" & ") };
  }
  function fit(s, w, px, serif) { var n = Math.max(4, Math.floor(w / (px * (serif ? 0.5 : 0.55)))); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function years(p) {
    var b = (String(p.b || "").match(/\d{4}/) || [])[0], d = (String(p.dd || "").match(/\d{4}/) || [])[0];
    if (b && d) return b + " – " + d; if (b) return (p.d ? b + " – " : "Born " + b); if (d) return "Died " + d; return p.d ? "Passed away" : "";
  }
  function yr(p) { var m = String((p && p.b) || "").match(/\d{4}/); return m ? +m[0] : 9999; }
  function sideOf(p) { return p && p.sd === "s" ? "s" : p && p.sd === "z" ? "z" : "b"; }
  function sheetMM() {
    if (opt.sheet === "custom") { var k = opt.cu === "in" ? 25.4 : 10; return { W: Math.max(100, Math.min(3000, opt.cw * k)), H: Math.max(100, Math.min(3000, opt.ch * k)), name: n2(opt.cw) + " × " + n2(opt.ch) + " " + opt.cu, custom: true }; }
    var sh = SHEETS.find(function (s) { return s[0] === opt.sheet; }) || SHEETS[1];
    return { W: sh[2], H: sh[3], name: sh[1] };
  }

  // ---- the family, read from the data (for the styles that draw their own chart) ----
  function graph() {
    var P = F.P, kid = new Map(), sp = new Map();
    var ok = function (id) { var p = id && P.get(id); return !!p && !p.c; };
    var add = function (m, a, v) { if (!m.has(a)) m.set(a, []); if (m.get(a).indexOf(v) < 0) m.get(a).push(v); };
    F.state.people.forEach(function (p) { ["f", "m"].forEach(function (k) { if (p[k] && ok(p[k]) && ok(p.id)) add(kid, p[k], p.id); }); });
    (F.state.fams || []).forEach(function (f) {
      var ps = (f.p || []).filter(ok);
      ps.forEach(function (a) {
        ps.forEach(function (c) { if (a !== c) add(sp, a, c); });
        (f.k || []).forEach(function (c) { var q = P.get(c); if (ok(c) && q && !q.f && !q.m) add(kid, a, c); });
      });
    });
    var order = function (l) { return l.map(function (id, i) { return [id, i]; }).sort(function (a, c) { return (yr(P.get(a[0])) - yr(P.get(c[0]))) || (a[1] - c[1]); }).map(function (a) { return a[0]; }); };
    return {
      kids: function (id) { return order(kid.get(id) || []); },
      couple: function (a, c) { var s = new Set(kid.get(a) || []); return order((c ? (kid.get(c) || []).concat(kid.get(a) || []) : kid.get(a) || []).filter(function (k, i, l) { return l.indexOf(k) === i; })).filter(function (k) { return s.has(k) || !c || (kid.get(c) || []).indexOf(k) >= 0; }); },
      sp: function (id) { return (sp.get(id) || []).slice(); },
      par: function (id) { var p = P.get(id); return [p && ok(p.f) ? p.f : null, p && ok(p.m) ? p.m : null]; }
    };
  }
  function ped(G, id, n) { var g = [[id]]; for (var i = 1; i < n; i++) { var row = []; g[i - 1].forEach(function (c) { var pp = c ? G.par(c) : [null, null]; row.push(pp[0], pp[1]); }); g.push(row); } return g; }
  function rootId() { var r = F.ui.root; return r && F.P.has(r) ? r : F.state.start; }
  function who(id) {
    var p = F.P.get(id), priv = F.privOn() ? (who.priv || (who.priv = new Map(F.privData().people.map(function (q) { return [q.id, q]; })))) : null;
    var q = (priv && priv.get(id)) || p;
    return { p: p, nm: p.u ? "Not recorded" : F.label(p), yrs: opt.dates ? years(q) : "", sd: sideOf(p), u: !!p.u };
  }

  // ---- styles that redraw the on-screen tree ----
  function sceneItems() {
    var SC = F.SC; if (!SC || !SC.items || !SC.items.size) return null;
    var its = [...SC.items.values()].filter(function (i) { return i.id && F.P.has(i.id); });
    return its.length ? its : null;
  }
  function sceneLines(look) {
    var s = "";
    (F.SC.lines || []).forEach(function (l) {
      var c = String(l.cls || ""); if (/\bph\b/.test(c)) return;
      var key = Object.keys(LINES).find(function (n) { return new RegExp("\\b" + n + "\\b").test(c); }), st = LINES[key] || ["#9b8b6e", /cpl/.test(c) ? 2 : 1.3];
      var nb = /\bnb\b/.test(c), dash = st[2] || (nb ? "0.1 5" : /\bdash\b/.test(c) ? "4 4" : "");
      var col = look === "minimal" ? "#8d8579" : look === "modern" ? (key === "mar" ? "#1f2a24" : "#3b3f45") : look === "medallion" ? (key === "mar" ? "#7a5530" : "#8a6b48") : st[0];
      var w = look === "minimal" ? (key === "mar" ? 1.1 : 0.8) : look === "modern" ? (key === "mar" ? 3 : 2) : nb ? 2.8 : st[1];
      s += "<path" + A({ d: l.d, fill: "none", stroke: col, "stroke-width": w, "stroke-dasharray": dash, "stroke-linecap": look === "modern" || nb ? "round" : "", "stroke-linejoin": look === "modern" ? "round" : "" }) + "/>";
    });
    return s;
  }
  function sceneBody(look) {
    var its = sceneItems(); if (!its) return null;
    var x0 = Math.min.apply(null, its.map(function (i) { return i.x; })) - 20, y0 = Math.min.apply(null, its.map(function (i) { return i.y; })) - 20;
    var x1 = Math.max.apply(null, its.map(function (i) { return i.x + i.w; })) + 20, y1 = Math.max.apply(null, its.map(function (i) { return i.y + i.h; })) + 20;
    var s = sceneLines(look);
    its.forEach(function (i) {
      var w = who(i.id), side = INK[w.sd], big = i.id === F.ui.root && i.d === 0, cx = i.x + i.w / 2, cy = i.y + i.h / 2;
      if (look === "minimal") {
        var fs = big ? 15 : 13;
        s += "<rect" + A({ x: i.x + 0.5, y: i.y + 0.5, width: i.w - 1, height: i.h - 1, rx: 1.5, fill: "#faf8f3", stroke: "#cbc3b4", "stroke-width": 0.6 }) + "/>";
        s += T(cx, w.yrs ? cy - 1 : cy + fs * 0.35, fit(w.nm, i.w - 8, fs, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": big ? 600 : 400, fill: w.u ? INK.mute : INK.ink });
        s += "<path" + A({ d: "M" + (cx - 8) + " " + (i.y + i.h - 4) + "h16", stroke: side, "stroke-width": 1.4 }) + "/>";
        if (w.yrs) s += T(cx, cy + 15, fit(w.yrs, i.w - 8, 9.5), { "text-anchor": "middle", "font-family": SERIF, "font-style": "italic", "font-size": 9.5, fill: INK.mute });
      } else if (look === "medallion") {
        var rx = i.w / 2, ry = i.h / 2 + 4, f2 = big ? 14 : 12;
        s += "<ellipse" + A({ cx: cx, cy: cy, rx: rx, ry: ry, fill: INK.card, stroke: "#8a6b48", "stroke-width": 1.4 }) + "/>";
        s += "<ellipse" + A({ cx: cx, cy: cy, rx: rx - 3.5, ry: ry - 3.5, fill: "none", stroke: side, "stroke-width": 0.9, "stroke-opacity": 0.8 }) + "/>";
        s += "<ellipse" + A({ cx: cx, cy: cy, rx: rx - 6, ry: ry - 6, fill: "none", stroke: INK.gold, "stroke-width": 0.4, "stroke-dasharray": "1 2" }) + "/>";
        s += T(cx, w.yrs ? cy - 1 : cy + f2 * 0.35, fit(w.nm, i.w - 26, f2, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": f2, "font-weight": 600, fill: w.u ? INK.mute : INK.ink });
        if (w.yrs) s += T(cx, cy + 12.5, fit(w.yrs, i.w - 34, 9), { "text-anchor": "middle", "font-family": SERIF, "font-style": "italic", "font-size": 9, fill: INK.mute });
      } else if (look === "modern") {
        var f3 = big ? 14.5 : 12.5;
        s += "<rect" + A({ x: i.x, y: i.y, width: i.w, height: i.h, rx: 7, fill: w.u ? "#9a958c" : side }) + "/>";
        if (big) s += "<rect" + A({ x: i.x - 4, y: i.y - 4, width: i.w + 8, height: i.h + 8, rx: 10, fill: "none", stroke: side, "stroke-width": 1.6 }) + "/>";
        s += T(i.x + 12, w.yrs ? cy - 1 : cy + f3 * 0.36, fit(w.nm, i.w - 22, f3), { "font-family": SANS, "font-size": f3, "font-weight": 700, fill: "#fff" });
        if (w.yrs) s += T(i.x + 12, cy + 14, fit(w.yrs.toUpperCase(), i.w - 22, 8.5), { "font-family": SANS, "font-size": 8.5, "letter-spacing": 0.8, fill: "#fff", "fill-opacity": 0.82 });
      } else {
        var f4 = big ? 16 : 13.5;
        s += "<rect" + A({ x: i.x, y: i.y, width: i.w, height: i.h, rx: 3, fill: INK.card, stroke: INK.frame, "stroke-width": 0.9 }) + "/>";
        s += "<rect" + A({ x: i.x + 2.5, y: i.y + 2.5, width: i.w - 5, height: i.h - 5, rx: 2, fill: "none", stroke: INK.gold, "stroke-opacity": 0.45, "stroke-width": 0.4 }) + "/>";
        s += "<rect" + A({ x: i.x, y: i.y + 9, width: 3, height: i.h - 18, fill: side }) + "/>";
        s += T(cx + 1.5, w.yrs ? cy - 2 : cy + f4 * 0.35, fit(w.nm, i.w - 16, f4, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": f4, "font-weight": 600, fill: w.u ? INK.mute : INK.ink });
        if (w.yrs) s += T(cx + 1.5, cy + 14, fit(w.yrs, i.w - 16, 10.5), { "text-anchor": "middle", "font-family": SANS, "font-size": 10.5, "letter-spacing": 0.3, fill: INK.mute });
      }
    });
    return { g: s, x0: x0, y0: y0, x1: x1, y1: y1, n: its.length };
  }

  // ---- shared pieces for the charts we draw ourselves ----
  // a leaf-shaped label (pointed oval) with the name inside, years underneath
  function leafLabel(cx, cy, w, fs, ww, fill) {
    var h = Math.max(ww.yrs ? fs * 3.1 : fs * 2.1, w * 0.36), s = "";
    s += "<path" + A({ d: "M" + (cx - w / 2) + " " + cy + "Q" + cx + " " + (cy - h) + " " + (cx + w / 2) + " " + cy + "Q" + cx + " " + (cy + h) + " " + (cx - w / 2) + " " + cy + "Z", fill: ww.u ? "#a3a58f" : fill, stroke: "#3e5640", "stroke-width": 0.6 }) + "/>";
    s += "<path" + A({ d: "M" + (cx - w / 2 + 3) + " " + cy + "H" + (cx - w * 0.36), stroke: "#e9e2c6", "stroke-width": 0.6, "stroke-opacity": 0.7 }) + "/>";
    s += T(cx + w * 0.03, ww.yrs ? cy - fs * 0.08 : cy + fs * 0.34, fit(ww.nm, w * 0.7, fs, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: "#fbf6e6" });
    if (ww.yrs) s += T(cx + w * 0.03, cy + fs * 0.92, fit(ww.yrs, w * 0.6, fs * 0.7), { "text-anchor": "middle", "font-family": SERIF, "font-style": "italic", "font-size": fs * 0.7, fill: "#e6ead8" });
    return s;
  }
  var LEAFC = { s: "#4f6f66", z: "#7a7f3e", b: "#58775a" };
  function plaque(cx, cy, ids, fs, look) {
    var ws = ids.map(who), nm = ws.map(function (w) { return w.nm; }).join(" & "), yrs = ws.length === 1 ? ws[0].yrs : "";
    if (look === "stack" && ws.length === 2) {
      var w2 = Math.max(150, Math.min(Math.max(ws[0].nm.length, ws[1].nm.length) * fs * 0.52 + 44, 300)), h2 = fs * 4.4, r2 = "";
      r2 += "<rect" + A({ x: cx - w2 / 2, y: cy - h2 / 2, width: w2, height: h2, rx: h2 / 2.4, fill: INK.card, stroke: "#b07a72", "stroke-width": 1.3 }) + "/>";
      r2 += "<rect" + A({ x: cx - w2 / 2 + 3.5, y: cy - h2 / 2 + 3.5, width: w2 - 7, height: h2 - 7, rx: h2 / 2.4 - 3.5, fill: "none", stroke: INK.gold, "stroke-width": 0.5 }) + "/>";
      r2 += T(cx, cy - fs * 0.55, fit(ws[0].nm, w2 - 26, fs, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: INK.ink });
      r2 += T(cx, cy + fs * 0.35, "&", { "text-anchor": "middle", "font-family": SERIF, "font-style": "italic", "font-size": fs * 0.75, fill: "#b07a72" });
      r2 += T(cx, cy + fs * 1.4, fit(ws[1].nm, w2 - 26, fs, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: INK.ink });
      return { s: r2, w: w2, h: h2 };
    }
    var w = Math.max(160, Math.min(nm.length * fs * 0.52 + 40, 420)), h = yrs ? fs * 3.2 : fs * 2.4, s = "";
    s += "<rect" + A({ x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: look === "round" ? h / 2 : 4, fill: INK.card, stroke: INK.frame, "stroke-width": 1.2 }) + "/>";
    s += "<rect" + A({ x: cx - w / 2 + 3, y: cy - h / 2 + 3, width: w - 6, height: h - 6, rx: look === "round" ? h / 2 - 3 : 2.5, fill: "none", stroke: INK.gold, "stroke-width": 0.5 }) + "/>";
    s += T(cx, yrs ? cy - fs * 0.12 : cy + fs * 0.35, fit(nm, w - 24, fs, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: INK.ink });
    if (yrs) s += T(cx, cy + fs * 1.0, yrs, { "text-anchor": "middle", "font-family": SANS, "font-size": fs * 0.6, "letter-spacing": 0.3, fill: INK.mute });
    return { s: s, w: w, h: h };
  }
  function bend(x1, y1, x2, y2, w, col, k) { // a gently curving branch from (x1,y1) to (x2,y2)
    var mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
    return "<path" + A({ d: "M" + n2(x1) + " " + n2(y1) + "Q" + n2(mx - dy * (k || 0.12)) + " " + n2(my + dx * (k || 0.12)) + " " + n2(x2) + " " + n2(y2), fill: "none", stroke: col, "stroke-width": w, "stroke-linecap": "round" }) + "/>";
  }
  function rnd(seed) { var v = seed % 2147483647; if (v <= 0) v += 2147483646; return function () { v = v * 16807 % 2147483647; return (v - 1) / 2147483646; }; }
  function sprig(x, y, ang, len, col, r) { // a small decorative leaf
    var a = ang, ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, nx = -Math.sin(a) * len * 0.32, ny = Math.cos(a) * len * 0.32;
    return "<path" + A({ d: "M" + n2(x) + " " + n2(y) + "Q" + n2((x + ex) / 2 + nx) + " " + n2((y + ey) / 2 + ny) + " " + n2(ex) + " " + n2(ey) + "Q" + n2((x + ex) / 2 - nx) + " " + n2((y + ey) / 2 - ny) + " " + n2(x) + " " + n2(y) + "Z", fill: col, "fill-opacity": r }) + "/>";
  }
  function bounds(pts, pad) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    return { x0: Math.min.apply(null, xs) - pad, y0: Math.min.apply(null, ys) - pad, x1: Math.max.apply(null, xs) + pad, y1: Math.max.apply(null, ys) + pad };
  }
  function cnt(g) { var n = 0; g.forEach(function (r) { r.forEach(function (id) { if (id) n++; }); }); return n; }

  // ---- Leaf tree: chosen person at the foot of the trunk, ancestors on leaves in the crown ----
  function leafBody() {
    var G = graph(), R = rootId(), N = Math.max(3, opt.gen), g = ped(G, R, N);
    while (g.length > 1 && !g[g.length - 1].some(Boolean)) g.pop();
    var span = Math.PI - 0.5, a0 = Math.PI + 0.25, LW = [0, 150, 132, 116, 102, 92, 84], FS = [0, 15, 13.5, 12, 11, 10, 9.4];
    var rad = [0], pos = [[[0, 0]]];
    for (var i = 1; i < g.length; i++) {
      var stag = i >= 4, sp_i = span * Math.min(1, 0.45 + 0.18 * i), b0 = Math.PI * 1.5 - sp_i / 2, need = Math.pow(2, i) * LW[i] * 1.1 / sp_i / (stag ? 2 : 1);
      rad[i] = Math.max((rad[i - 1] || 0) + (i === 1 ? 235 : 125), need);
      pos[i] = g[i].map(function (id, j) { var a = b0 + sp_i * (j + 0.5) / g[i].length, r = rad[i] + (stag ? (j % 2 ? 56 : -8) : 0); return [Math.cos(a) * r, Math.sin(a) * r * 0.92]; });
    }
    var trunkH = 170, s = "", top = "", pts = [[0, trunkH + 40]];
    // trunk with flared roots
    s += "<path" + A({ d: "M-34 " + (trunkH + 20) + "C-22 " + (trunkH - 60) + " -20 60 -14 0L14 0C20 60 22 " + (trunkH - 60) + " 34 " + (trunkH + 20) + "Q50 " + (trunkH + 34) + " 72 " + (trunkH + 40) + "H-72Q-50 " + (trunkH + 34) + " -34 " + (trunkH + 20) + "Z", fill: INK.bark }) + "/>";
    s += "<path" + A({ d: "M-6 " + (trunkH - 20) + "C-8 160 -4 80 -2 20M8 " + (trunkH - 40) + "C10 150 6 90 5 40", stroke: "#8a6a4a", "stroke-width": 1.4, fill: "none" }) + "/>";
    s += "<path" + A({ d: "M-170 " + (trunkH + 40) + "H170", stroke: INK.frame, "stroke-width": 1 }) + "/>";
    var rr = rnd(97);
    for (i = 1; i < g.length; i++) {
      g[i].forEach(function (id, j) {
        if (!id) return;
        var p = pos[i][j], c = i === 1 ? [0, 4] : pos[i - 1][j >> 1], w = Math.max(1.6, 15 - i * 3);
        s += bend(c[0], c[1], p[0], p[1], w, INK.bark, (j % 2 ? -0.1 : 0.1));
        for (var t = 0; t < 3; t++) { var f = 0.3 + 0.22 * t, x = c[0] + (p[0] - c[0]) * f, y = c[1] + (p[1] - c[1]) * f; s += sprig(x, y, -Math.PI / 2 + (rr() - 0.5) * 2.6, 16 + rr() * 10, INK.leaf, 0.35 + rr() * 0.3); }
        top += leafLabel(p[0], p[1], LW[i], FS[i], who(id), LEAFC[who(id).sd]);
        pts.push([p[0] - LW[i] / 2, p[1] - 40], [p[0] + LW[i] / 2, p[1] + 36]);
      });
    }
    var pl = plaque(0, trunkH + 4, [R], 17);
    top += pl.s; pts.push([-pl.w / 2, trunkH + 50], [pl.w / 2, trunkH - 30], [-170, trunkH + 40], [170, trunkH + 40]);
    var bb = bounds(pts, 24);
    return { g: s + top, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, n: cnt(g) };
  }

  // ---- Half fan: rings of ancestors ----
  function arcPath(r, a1, a2) { return "M" + n2(Math.cos(a1) * r) + " " + n2(Math.sin(a1) * r) + "A" + n2(r) + " " + n2(r) + " 0 " + (a2 - a1 > Math.PI ? 1 : 0) + " 1 " + n2(Math.cos(a2) * r) + " " + n2(Math.sin(a2) * r); }
  function sector(r1, r2, a1, a2) { return arcPath(r2, a1, a2) + "L" + n2(Math.cos(a2) * r1) + " " + n2(Math.sin(a2) * r1) + (r1 > 0 ? "A" + n2(r1) + " " + n2(r1) + " 0 " + (a2 - a1 > Math.PI ? 1 : 0) + " 0 " + n2(Math.cos(a1) * r1) + " " + n2(Math.sin(a1) * r1) : "") + "Z"; }
  function ringText(uid, r1, r2, a1, a2, w, fs, col) { // name along the arc if there is room, otherwise across the ring
    var s = "", rm = (r1 + r2) / 2, arc = rm * (a2 - a1), am = (a1 + a2) / 2;
    if (arc > (r2 - r1) * 1.7) {
      var lower = Math.sin(am) > 0.2, rn = rm + (w.yrs ? (lower ? -4 : 4) : (lower ? -4 : 4)), id = uid();
      var p1 = lower ? arcPath(rn, a2, a1).replace(" 0 1 ", " 0 0 ") : arcPath(rn, a1, a2);
      s += "<path" + A({ id: id, d: p1, fill: "none" }) + "/>";
      s += "<text" + A({ "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: col }) + "><textPath" + A({ href: "#" + id, startOffset: "50%", "text-anchor": "middle" }) + ">" + esc(fit(w.nm, arc - 10, fs, true)) + "</textPath></text>";
      if (w.yrs) { var id2 = uid(), ry = lower ? rn + fs * 1.15 : rn - fs * 1.15, p2 = lower ? arcPath(ry, a2, a1).replace(" 0 1 ", " 0 0 ") : arcPath(ry, a1, a2); s += "<path" + A({ id: id2, d: p2, fill: "none" }) + "/>"; s += "<text" + A({ "font-family": SANS, "font-size": fs * 0.68, fill: INK.mute }) + "><textPath" + A({ href: "#" + id2, startOffset: "50%", "text-anchor": "middle" }) + ">" + esc(w.yrs) + "</textPath></text>"; }
    } else {
      var deg = am * 180 / Math.PI, flip = Math.cos(am) < 0, gap = arc / 2, len = r2 - r1 - 12;
      var tr = "rotate(" + n2(flip ? deg + 180 : deg) + ")", tx = flip ? -rm : rm;
      var two = w.yrs && gap > fs * 1.1;
      s += "<g" + A({ transform: tr }) + ">" + T(tx, two ? -1 : fs * 0.35, fit(w.nm, len, fs, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: col });
      if (two) s += T(tx, fs * 0.95, fit(w.yrs, len, fs * 0.72), { "text-anchor": "middle", "font-family": SANS, "font-size": fs * 0.72, fill: INK.mute });
      s += "</g>";
    }
    return s;
  }
  function fanBody(uid) {
    var G = graph(), R = rootId(), N = Math.max(3, opt.gen), g = ped(G, R, N);
    while (g.length > 1 && !g[g.length - 1].some(Boolean)) g.pop();
    var RAD = [84, 178, 272, 412, 552, 682, 802, 912], FS = [0, 15, 13.5, 12.5, 11.5, 10, 8.6, 7.6], s = "", tx = "";
    for (var i = 1; i < g.length; i++) {
      var n = g[i].length;
      g[i].forEach(function (id, j) {
        var a1 = Math.PI + Math.PI * j / n, a2 = Math.PI + Math.PI * (j + 1) / n, w = id ? who(id) : null;
        s += "<path" + A({ d: sector(RAD[i - 1], RAD[i], a1, a2), fill: w ? (j < n / 2 ? TINT.s : TINT.b) : "#efe6d2", "fill-opacity": w ? 1 : 0.6, stroke: INK.frame, "stroke-width": 0.9 }) + "/>";
        if (w) tx += ringText(uid, RAD[i - 1], RAD[i], a1, a2, w, FS[i], w.u ? INK.mute : INK.ink);
      });
    }
    var Rm = RAD[g.length - 1];
    s += "<path" + A({ d: arcPath(Rm + 8, Math.PI, 2 * Math.PI), fill: "none", stroke: INK.gold, "stroke-width": 1 }) + "/>";
    s += "<path" + A({ d: arcPath(Rm + 12, Math.PI, 2 * Math.PI), fill: "none", stroke: INK.gold, "stroke-width": 0.4 }) + "/>";
    s += "<path" + A({ d: "M" + -(Rm + 30) + " 0H" + (Rm + 30), stroke: INK.frame, "stroke-width": 1 }) + "/>";
    var wr = who(R);
    s += "<path" + A({ d: sector(0, RAD[0] - 0.01, Math.PI, 2 * Math.PI), fill: INK.card, stroke: INK.frame, "stroke-width": 0.9 }) + "/>";
    s += "<path" + A({ d: sector(0, RAD[0] - 5, Math.PI, 2 * Math.PI), fill: "none", stroke: INK.gold, "stroke-width": 0.5 }) + "/>";
    tx += T(0, wr.yrs ? -30 : -18, fit(wr.nm, 150, 15, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": 15, "font-weight": 600, fill: INK.ink });
    if (wr.yrs) tx += T(0, -13, wr.yrs, { "text-anchor": "middle", "font-family": SANS, "font-size": 9.5, fill: INK.mute });
    return { g: s + tx, x0: -(Rm + 34), y0: -(Rm + 20), x1: Rm + 34, y1: 14, n: cnt(g) };
  }

  // ---- Descendant wheel: one ancestor in the middle, descendants in coloured wedges ----
  var WEDGE = ["#d9e3d6", "#dfe5ee", "#f0e2c6", "#ecdcd8", "#e3dcec", "#d6e7e6", "#ebe6cf", "#e6d8cc"];
  var WEDGE_E = ["#2f5a46", "#3d5a80", "#9b6a2f", "#9a5a52", "#6b5a8e", "#3f7c78", "#7d7340", "#8a6448"];
  function wheelCentre(G) {
    var R = rootId(), best = R, bestN = -1, depth = Math.max(2, opt.gen);
    var count = function (id, d) { if (d <= 0) return 0; var k = G.kids(id), n = k.length; k.forEach(function (c) { n += count(c, d - 1); }); return n; };
    var walk = [R], seen = new Set();
    for (var up = 0; up <= 3; up++) {
      var next = [];
      walk.forEach(function (id) { if (!id || seen.has(id)) return; seen.add(id); var n = count(id, depth - 1); if (n > bestN + (up ? 2 : 0)) { best = id; bestN = n; } G.par(id).forEach(function (p) { if (p) next.push(p); }); });
      walk = next;
    }
    return best;
  }
  function wheelBody(uid) {
    var G = graph(), C = opt.centre && F.P.has(opt.centre) && opt.centreFor === rootId() ? opt.centre : wheelCentre(G), D = Math.max(2, opt.gen) - 1;
    var tree = (function mk(id, d) { var k = d < D ? G.kids(id).map(function (c) { return mk(c, d + 1); }) : []; var lv = k.length ? k.reduce(function (a, c) { return a + c.lv; }, 0) : 1; return { id: id, k: k, lv: lv, d: d }; })(C, 0);
    var RW = [0, 96, 126, 126, 120, 112, 104], rad = [86];
    for (var i = 1; i <= D; i++) rad[i] = rad[i - 1] + RW[Math.min(i, RW.length - 1)];
    var s = "", tx = "", n = 0, FS = [0, 13.5, 12, 11, 10, 9, 8.4];
    (function lay(t, a1, a2, hue) {
      n++;
      if (t.d > 0) {
        var w = who(t.id), sps = G.sp(t.id).map(who).filter(function (x) { return !x.u; });
        var lab = { nm: w.nm, yrs: sps.length ? "& " + sps.map(function (x) { return x.nm.split(" ")[0]; }).join(", ") : w.yrs, u: w.u };
        s += "<path" + A({ d: sector(rad[t.d - 1], rad[t.d], a1, a2), fill: WEDGE[hue % WEDGE.length], stroke: "#fbf7ec", "stroke-width": 1.4 }) + "/>";
        s += "<path" + A({ d: arcPath(rad[t.d] - 1.5, a1 + 0.004, a2 - 0.004), fill: "none", stroke: WEDGE_E[hue % WEDGE_E.length], "stroke-width": 2 }) + "/>";
        tx += ringText(uid, rad[t.d - 1], rad[t.d], a1, a2, lab, FS[Math.min(t.d, FS.length - 1)], w.u ? INK.mute : INK.ink);
      }
      var a = a1;
      t.k.forEach(function (c, j) { var b = a + (a2 - a1) * c.lv / t.lv; lay(c, a, b, t.d === 0 ? j : hue); a = b; });
    })(tree, -Math.PI / 2, Math.PI * 1.5, 0);
    var Rm = rad[D];
    s = "<circle" + A({ r: Rm + 10, fill: "none", stroke: INK.gold, "stroke-width": 1 }) + "/><circle" + A({ r: Rm + 14, fill: "none", stroke: INK.gold, "stroke-width": 0.4 }) + "/>" + s;
    s += "<circle" + A({ r: rad[0] - 2, fill: INK.card, stroke: INK.frame, "stroke-width": 1.2 }) + "/><circle" + A({ r: rad[0] - 6, fill: "none", stroke: INK.gold, "stroke-width": 0.5 }) + "/>";
    var wc = who(C), sp = G.sp(C).map(who).filter(function (x) { return !x.u; })[0];
    tx += T(0, sp ? -8 : 2, fit(wc.nm, 150, 15, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": 15, "font-weight": 600, fill: INK.ink });
    if (sp) tx += T(0, 12, fit("& " + sp.nm, 150, 12, true), { "text-anchor": "middle", "font-family": SERIF, "font-style": "italic", "font-size": 12, fill: INK.ink });
    if (wc.yrs) tx += T(0, sp ? 30 : 22, wc.yrs, { "text-anchor": "middle", "font-family": SANS, "font-size": 9.5, fill: INK.mute });
    return { g: s + tx, x0: -(Rm + 24), y0: -(Rm + 24), x1: Rm + 24, y1: Rm + 24, n: n, centre: C };
  }

  // ---- Pedigree bracket: numbered ancestor chart, left to right ----
  function bracketBody() {
    var G = graph(), R = rootId(), N = Math.max(3, Math.min(opt.gen, 6)), g = ped(G, R, N);
    while (g.length > 1 && !g[g.length - 1].some(Boolean)) g.pop();
    var L = g.length, rows = Math.pow(2, L - 1), rh = L >= 6 ? 46 : 56, colW = 250, bw = 214, s = "", ln = "";
    var cy = function (gi, j) { return (j + 0.5) * Math.pow(2, L - 1 - gi) * rh; };
    for (var gi = 0; gi < L; gi++) {
      g[gi].forEach(function (id, j) {
        var x = gi * colW, y = cy(gi, j), num = Math.pow(2, gi) + j, child = gi ? g[gi - 1][j >> 1] : 1;
        if (!child) return;
        var bh = Math.min(rh * Math.pow(2, L - 1 - gi) - 10, gi === 0 ? 70 : 52), fs = gi === 0 ? 16 : gi < 3 ? 13.5 : 12;
        if (gi < L - 1 && (g[gi + 1][2 * j] || g[gi + 1][2 * j + 1])) {
          var xm = x + bw + (colW - bw) / 2, ya = cy(gi + 1, 2 * j), yb = cy(gi + 1, 2 * j + 1);
          ln += "<path" + A({ d: "M" + (x + bw) + " " + y + "H" + xm + "M" + xm + " " + ya + "V" + yb + "M" + xm + " " + ya + "H" + (x + colW) + "M" + xm + " " + yb + "H" + (x + colW), fill: "none", stroke: "#8a7656", "stroke-width": 1.1 }) + "/>";
        }
        if (!id) {
          s += "<rect" + A({ x: x, y: y - bh / 2, width: bw, height: bh, rx: 2, fill: "none", stroke: INK.frame, "stroke-width": 0.7, "stroke-dasharray": "3 3" }) + "/>";
          s += T(x + 26, y + 4, j % 2 ? "Mother" : "Father", { "font-family": SERIF, "font-style": "italic", "font-size": 10.5, fill: "#a99a7d" });
          s += T(x + 10, y + 4, String(num), { "text-anchor": "middle", "font-family": SANS, "font-size": 8, fill: "#a99a7d" });
          return;
        }
        var w = who(id);
        s += "<rect" + A({ x: x, y: y - bh / 2, width: bw, height: bh, rx: 2, fill: INK.card, stroke: INK.frame, "stroke-width": 0.9 }) + "/>";
        s += "<rect" + A({ x: x, y: y - bh / 2, width: 20, height: bh, fill: TINT[w.sd] }) + "/><path" + A({ d: "M" + (x + 20) + " " + (y - bh / 2) + "V" + (y + bh / 2), stroke: INK.frame, "stroke-width": 0.6 }) + "/>";
        s += T(x + 10, y + 3, String(num), { "text-anchor": "middle", "font-family": SANS, "font-size": 9, "font-weight": 600, fill: INK[w.sd] });
        s += T(x + 28, w.yrs ? y - 2 : y + fs * 0.35, fit(w.nm, bw - 36, fs, true), { "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: w.u ? INK.mute : INK.ink });
        if (w.yrs) { s += "<path" + A({ d: "M" + (x + 28) + " " + (y + 4) + "H" + (x + bw - 10), stroke: INK.gold, "stroke-width": 0.4 }) + "/>"; s += T(x + 28, y + 15, fit(w.yrs, bw - 36, 10), { "font-family": SANS, "font-size": 10, "letter-spacing": 0.3, fill: INK.mute }); }
      });
    }
    return { g: ln + s, x0: -16, y0: -10, x1: (L - 1) * colW + bw + 16, y1: rows * rh + 10, n: cnt(g) };
  }

  // ---- Heart: two families meeting at the centre ----
  function heartPts(S) { // right half of a heart outline, top cleft to bottom tip
    var pts = [];
    for (var i = 0; i <= 200; i++) { var t = Math.PI * i / 200; pts.push([16 * Math.pow(Math.sin(t), 3) * S, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * S + 2 * S]); }
    var acc = [0]; for (i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts: pts, acc: acc, len: acc[acc.length - 1] };
  }
  function heartPath(S) { var h = heartPts(S), r = h.pts.map(function (p) { return n2(p[0]) + " " + n2(p[1]); }), l = h.pts.slice().reverse().map(function (p) { return n2(-p[0]) + " " + n2(p[1]); }); return "M" + r.join("L") + "L" + l.join("L") + "Z"; }
  function heartBody() {
    var G = graph(), R = rootId(), sp = G.sp(R).filter(function (id) { return !F.P.get(id).u; })[0];
    if (R === F.state.wife && F.P.has(F.state.start)) sp = F.state.start;
    var A0 = sp && F.P.get(R).sd !== "z" ? R : sp || null, B0 = sp ? (A0 === R ? sp : R) : null;
    var couple = !!sp, rings = Math.max(2, opt.gen - (couple ? 1 : 0)), N = rings;
    var sides = couple ? [ped(G, A0, N + 1), ped(G, B0, N + 1)] : (function () { var pp = G.par(R); return [ped(G, pp[0], N), ped(G, pp[1], N)]; })();
    var ring = function (si, r) { return (couple ? sides[si][r] : sides[si][r - 1]) || []; };
    var maxR = 0; for (var r = 1; r <= rings; r++) if (ring(0, r).some(Boolean) || ring(1, r).some(Boolean)) maxR = r;
    if (!maxR) maxR = 1;
    // the heart outline in polar form around its middle, so each ring of ancestors follows the heart's shape
    var h1 = heartPts(1), ys = h1.pts.map(function (p) { return p[1]; }), ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys), cy0 = ymin + (ymax - ymin) * 0.44;
    var pol = h1.pts.map(function (p) { return [Math.atan2(p[1] - cy0, p[0]), Math.hypot(p[0], p[1] - cy0)]; }).sort(function (a, c) { return a[0] - c[0]; });
    var rho = function (t) { for (var i = 1; i < pol.length; i++) if (pol[i][0] >= t) { var q = (t - pol[i - 1][0]) / ((pol[i][0] - pol[i - 1][0]) || 1); return pol[i - 1][1] + (pol[i][1] - pol[i - 1][1]) * q; } return pol[pol.length - 1][1]; };
    var LW = [0, 140, 128, 114, 102, 92, 84], FS = [0, 14, 13, 12, 11, 10, 9.2], d1 = 0.5, d2 = 0.2, nodes = [];
    var pl = plaque(0, 0, couple ? [A0, B0] : [R], 16, couple ? "stack" : "round");
    nodes.push({ ux: 0, uy: 0, hw: pl.w / 2, hh: pl.h / 2, c: 1 });
    for (r = 1; r <= maxR; r++) [0, 1].forEach(function (si) {
      var l = ring(si, r), f = (r + 0.35) / (maxR + 0.5);
      l.forEach(function (id, j) {
        if (!id) return;
        var t = -Math.PI / 2 + d1 + (Math.PI - d1 - d2) * (j + 0.5) / l.length, rr = rho(t) * f, w = who(id), fs = FS[Math.min(r, 6)];
        var sp2 = w.nm.lastIndexOf(" "), ls = w.nm.length > 11 && sp2 > 0 ? [w.nm.slice(0, sp2), w.nm.slice(sp2 + 1)] : [w.nm];
        ls = ls.map(function (q) { return fit(q, LW[Math.min(r, 6)] - 14, fs, true); });
        var mw = Math.max.apply(null, ls.map(function (q) { return q.length; }).concat([w.yrs ? w.yrs.length * 0.75 : 0]));
        nodes.push({ id: id, r: r, si: si, j: j, ux: (si ? 1 : -1) * Math.cos(t) * rr, uy: Math.sin(t) * rr, hw: Math.min(LW[Math.min(r, 6)] / 2, mw * fs * 0.27 + 10), hh: (ls.length * fs * 1.12 + (w.yrs ? fs * 0.95 : 0) + 9) / 2, w: w, fs: fs, ls: ls });
      });
    });
    // grow the heart until no two labels touch
    var S = 14;
    for (var i = 0; i < nodes.length; i++) for (var k = i + 1; k < nodes.length; k++) {
      var A1 = nodes[i], B1 = nodes[k], dx = Math.abs(A1.ux - B1.ux), dy = Math.abs(A1.uy - B1.uy);
      var need = Math.min(dx > 1e-6 ? (A1.hw + B1.hw + 8) / dx : 1e9, dy > 1e-6 ? (A1.hh + B1.hh + 6) / dy : 1e9);
      if (need < 1e8) S = Math.max(S, need);
    }
    var at = {}; nodes.forEach(function (nd) { nd.x = nd.ux * S; nd.y = nd.uy * S; if (nd.id) at[nd.si + ":" + nd.r + ":" + nd.j] = nd; });
    var s = "", top = "", pts = [];
    var outline = function (k) { var p1 = heartPts(S), q = function (p) { return [p[0] * k, (p[1] - cy0 * S) * k]; }, rt = p1.pts.map(q), lt = rt.slice().reverse().map(function (p) { return [-p[0], p[1]]; }); return { d: "M" + rt.concat(lt).map(function (p) { return n2(p[0]) + " " + n2(p[1]); }).join("L") + "Z", pts: rt.concat(lt) }; };
    var kk = 0.55; // shrink the heart to hug the names
    nodes.forEach(function (nd) { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { var px = Math.abs(nd.x + c[0] * nd.hw), py = nd.y + c[1] * nd.hh, t = Math.atan2(py, px); kk = Math.max(kk, Math.hypot(px, py) / (S * rho(t))); }); });
    var o1 = outline(kk + 0.05), o2 = outline(kk + 0.075);
    s += "<path" + A({ d: o1.d, fill: "#f1e4d6", "fill-opacity": 0.55, stroke: "#b07a72", "stroke-width": 1.8 }) + "/>";
    s += "<path" + A({ d: o2.d, fill: "none", stroke: INK.gold, "stroke-width": 0.6 }) + "/>";
    o2.pts.forEach(function (p) { pts.push(p); });
    nodes.forEach(function (nd) {
      if (!nd.id) return;
      var c = nd.r === 1 ? [couple ? (nd.si ? 30 : -30) : 0, 0] : at[nd.si + ":" + (nd.r - 1) + ":" + (nd.j >> 1)];
      if (!c) return; if (c.x !== undefined) c = [c.x, c.y];
      s += bend(c[0], c[1], nd.x, nd.y, 1.3, nd.si ? INK.z : INK.s, nd.si ? -0.1 : 0.1);
    });
    nodes.forEach(function (nd) {
      if (!nd.id) return;
      var w = nd.w, fs = nd.fs, lw = nd.hw * 2, hh = nd.hh * 2, ty = nd.y - nd.hh + 4.5 + fs * 0.85;
      top += "<rect" + A({ x: nd.x - lw / 2, y: nd.y - hh / 2, width: lw, height: hh, rx: Math.min(hh / 2, 11), fill: INK.card, stroke: nd.si ? INK.z : INK.s, "stroke-width": 1 }) + "/>";
      nd.ls.forEach(function (q, qi) { top += T(nd.x, ty + qi * fs * 1.12, q, { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: w.u ? INK.mute : INK.ink }); });
      if (w.yrs) top += T(nd.x, ty + nd.ls.length * fs * 1.12 - fs * 0.1, w.yrs, { "text-anchor": "middle", "font-family": SANS, "font-size": fs * 0.66, fill: INK.mute });
    });
    top += pl.s;
    var cl = o2.pts[0];
    top += "<path" + A({ d: heartPath(0.6).replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, a, c) { return n2(+a + cl[0]) + " " + n2(+c + cl[1] + 6); }), fill: "#b07a72" }) + "/>";
    var bb = bounds(pts, 24);
    return { g: s + top, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, n: nodes.length + (couple ? 1 : 0) };
  }

  // ---- Roots and branches: ancestors below the ground, descendants in the crown ----
  function rootsBody() {
    var G = graph(), R = rootId(), sp = G.sp(R).filter(function (id) { return !F.P.get(id).u; })[0] || null;
    var up = Math.max(2, Math.min(opt.gen - 1, 5)), down = Math.max(1, Math.min(opt.gen - 1, 4)), s = "", top = "", pts = [], n = 1 + (sp ? 1 : 0);
    var pl = plaque(0, 0, sp ? [R, sp] : [R], 17);
    pts.push([-pl.w / 2 - 20, 0], [pl.w / 2 + 20, 0]);
    // crown: descendants laid out by how many grandchildren each has
    var mk = function (id, d) { var k = d < down ? G.kids(id).map(function (c) { return mk(c, d + 1); }) : []; return { id: id, k: k, lv: k.length ? k.reduce(function (a, c) { return a + c.lv; }, 0) : 1, d: d }; };
    var kidsT = (sp ? G.couple(R, sp) : G.kids(R)).map(function (c) { return mk(c, 1); });
    var slot = 150, trunkTop = -170, RH = 150, rr = rnd(31), crown = [];
    s += "<path" + A({ d: "M-30 " + (-pl.h / 2 + 2) + "C-24 -70 -18 " + (trunkTop + 50) + " -12 " + trunkTop + "L12 " + trunkTop + "C18 " + (trunkTop + 50) + " 24 -70 30 " + (-pl.h / 2 + 2) + "Z", fill: INK.bark }) + "/>";
    s += "<path" + A({ d: "M-30 " + (pl.h / 2 - 2) + "C-28 40 -24 56 -18 70L18 70C24 56 28 40 30 " + (pl.h / 2 - 2) + "Z", fill: INK.bark }) + "/>";
    var total = kidsT.reduce(function (a, c) { return a + c.lv; }, 0);
    var place = function (t, xL, xR, from) {
      var cx = (xL + xR) / 2, cy = trunkTop - 50 - (t.d - 1) * RH - (t.k.length ? 0 : 0);
      s += bend(from[0], from[1], cx, cy, Math.max(1.6, 12 - t.d * 3.2), INK.bark, cx < from[0] ? -0.12 : 0.12);
      for (var q = 0; q < 2; q++) { var f = 0.35 + 0.3 * q; s += sprig(from[0] + (cx - from[0]) * f, from[1] + (cy - from[1]) * f, -Math.PI / 2 + (rr() - 0.5) * 2.4, 15 + rr() * 9, INK.leaf, 0.35 + rr() * 0.3); }
      var a = xL; t.k.forEach(function (c) { var b = a + (xR - xL) * c.lv / t.lv; place(c, a, b, [cx, cy - 10]); a = b; });
      var w = who(t.id), lw = slot - 10, fs = t.d === 1 ? 14 : t.d === 2 ? 12.5 : 11.5;
      top += leafLabel(cx, cy, lw, fs, w, LEAFC[w.sd]); pts.push([cx - lw / 2, cy - 36], [cx + lw / 2, cy + 30]); crown.push([cx, cy]); n++;
    };
    var a = -total * slot / 2;
    kidsT.forEach(function (t) { var b = a + t.lv * slot; place(t, a, b, [0, trunkTop + 4]); a = b; });
    if (!kidsT.length) { for (var q = 0; q < 14; q++) s += sprig((rr() - 0.5) * 60, trunkTop + rr() * 20, -Math.PI / 2 + (rr() - 0.5) * 3, 22 + rr() * 14, INK.leaf, 0.5); pts.push([-120, trunkTop - 60], [120, trunkTop]); }
    // ground
    var gw = Math.max(320, total * slot * 0.6);
    s += "<path" + A({ d: "M" + -gw + " 70H" + gw, stroke: "#8a6a4a", "stroke-width": 1.4 }) + "/>";
    for (var gx = -gw + 6; gx < gw; gx += 14) s += "<path" + A({ d: "M" + gx + " 74l-6 7", stroke: "#b49a76", "stroke-width": 0.7 }) + "/>";
    // roots: one pedigree per side
    var sides = sp ? [[R, ped(G, R, up + 1)], [sp, ped(G, sp, up + 1)]] : (function () { var pp = G.par(R); return [[pp[0], ped(G, pp[0], up)], [pp[1], ped(G, pp[1], up)]]; })();
    var RW = 124, RH2 = 120;
    sides.forEach(function (sd, si) {
      var gens = sd[1], first = sp ? 1 : 0, dir = si ? 1 : -1;
      if (!sd[0]) return;
      var L = gens.length - 1; while (L > first && !gens[L].some(Boolean)) L--;
      var deep = gens[L].length, lanesDeep = deep >= 8, pitch = lanesDeep ? RW * 0.56 : RW;
      for (var gi = first; gi <= L; gi++) {
        var row = gens[gi], depth = gi - first, y0r = 70 + 90 + depth * RH2, lanes = gi === L && lanesDeep ? 2 : 1, per = Math.pow(2, L - gi);
        row.forEach(function (id, j) {
          if (!id) return;
          var jj = dir < 0 ? row.length - 1 - j : j, x = dir * (40 + (jj + 0.5) * per * pitch), y = y0r + (lanes === 2 && jj % 2 ? 46 : 0);
          var parentPos = gi === first ? [dir * 20, 66] : sd.pos[gi - 1][j >> 1];
          if (gi > first && !gens[gi - 1][j >> 1]) return;
          sd.pos = sd.pos || []; sd.pos[gi] = sd.pos[gi] || []; sd.pos[gi][j] = [x, y];
          var mx = (parentPos[0] + x) / 2;
          s += "<path" + A({ d: "M" + n2(parentPos[0]) + " " + n2(parentPos[1]) + "C" + n2(parentPos[0]) + " " + n2(parentPos[1] + 50) + " " + n2(mx + (rr() - 0.5) * 30) + " " + n2(y - 60) + " " + n2(x) + " " + n2(y - 16), fill: "none", stroke: INK.bark, "stroke-width": Math.max(1.4, 9 - depth * 2.4), "stroke-linecap": "round" }) + "/>";
          var w = who(id), lw = RW - 10, fs = depth < 1 ? 13 : depth < 2 ? 12 : 11, hh = w.yrs ? 34 : 26;
          top += "<rect" + A({ x: x - lw / 2, y: y - hh / 2, width: lw, height: hh, rx: 9, fill: "#f6eedc", stroke: "#8a6a4a", "stroke-width": 1 }) + "/>";
          top += "<rect" + A({ x: x - lw / 2 + 6, y: y + hh / 2 - 3, width: lw - 12, height: 1.6, fill: INK[w.sd], rx: 0.8 }) + "/>";
          top += T(x, w.yrs ? y - 2 : y + fs * 0.35, fit(w.nm, lw - 14, fs, true), { "text-anchor": "middle", "font-family": SERIF, "font-size": fs, "font-weight": 600, fill: w.u ? INK.mute : INK.ink });
          if (w.yrs) top += T(x, y + 10, fit(w.yrs, lw - 14, 8.6), { "text-anchor": "middle", "font-family": SANS, "font-size": 8.6, fill: INK.mute });
          pts.push([x - lw / 2, y - hh / 2], [x + lw / 2, y + hh / 2 + 6]); n++;
        });
      }
      delete sd.pos;
    });
    // a soft crown of foliage behind the branches, as wide as the roots below
    var rootW = Math.max.apply(null, pts.map(function (p) { return Math.abs(p[0]); }));
    var cxs = crown.map(function (p) { return Math.abs(p[0]); }), cys = crown.map(function (p) { return p[1]; });
    var crx = Math.max(240, (cxs.length ? Math.max.apply(null, cxs) : 0) + 90, rootW * 0.38), cTop = cys.length ? Math.min.apply(null, cys) - 70 : trunkTop - 200;
    var cry = Math.max(150, (trunkTop + 20 - cTop) / 2), ccy = trunkTop + 20 - cry, fol = "";
    for (var q2 = 0; q2 < 22; q2++) { var an = Math.PI * 2 * q2 / 22, rr2 = 0.32 + rr() * 0.12; fol += "<ellipse" + A({ cx: Math.cos(an) * crx * 0.78, cy: ccy + Math.sin(an) * cry * 0.74, rx: crx * rr2, ry: cry * rr2 * 1.1, fill: "#86a07a", "fill-opacity": 0.1 }) + "/>"; }
    fol += "<ellipse" + A({ cx: 0, cy: ccy, rx: crx * 0.8, ry: cry * 0.78, fill: "#86a07a", "fill-opacity": 0.13 }) + "/>";
    var ns = Math.min(260, Math.round(crx * cry / 900));
    for (q2 = 0; q2 < ns; q2++) { var an2 = rr() * Math.PI * 2, rd = Math.sqrt(rr()); fol += sprig(Math.cos(an2) * crx * rd * 0.95, ccy + Math.sin(an2) * cry * rd * 0.95, rr() * Math.PI * 2, 12 + rr() * 12, rr() > 0.5 ? INK.leaf : "#7d9670", 0.25 + rr() * 0.35); }
    s = fol + s;
    pts.push([-crx, ccy - cry], [crx, ccy + cry]);
    top += pl.s;
    pts.push([-gw, 70], [gw, 90]);
    var bb = bounds(pts, 26);
    return { g: s + top, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, n: n };
  }

  // ---- frames, titles and footers for each style ----
  function frame(st, W, H, u, title, sub, n, key, ids) {
    var s = "", m = 12 * u, box;
    var fy = H - m - 8 * u, fsz = 4 * u, date = (function () { var d = new Date(), MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]; return MN[d.getMonth()] + " " + d.getFullYear(); })();
    var ins = ({ medallion: 30, leaf: 24, roots: 24, heart: 24 }[st] || 12) * u;
    var keyRow = function (col, ff) {
      var r = ""; key.forEach(function (e, j) { var xx = m + ins + j * 48 * u; r += "<rect" + A({ x: xx, y: fy - 3.2 * u, width: 1.6 * u, height: 4.4 * u, fill: e[0] }) + "/>" + T(xx + 4 * u, fy, e[1], { "font-family": ff || SERIF, "font-size": fsz, fill: col || INK.mute }); });
      return r + T(W - m - ins, fy, n + " people · " + date, { "text-anchor": "end", "font-family": ff || SERIF, "font-style": ff ? "" : "italic", "font-size": fsz, fill: col || INK.mute });
    };
    var cartouche = function (cy, col, accent) {
      var r = T(W / 2, cy, title, { "text-anchor": "middle", "font-family": SERIF, "font-size": 13 * u, "font-weight": 600, fill: col || INK.ink, "letter-spacing": 0.2 * u });
      var rw = Math.min(W * 0.32, 120 * u), ry = cy + 6.5 * u;
      r += "<path" + A({ d: "M" + (W / 2 - rw) + " " + ry + "H" + (W / 2 - 4 * u) + "M" + (W / 2 + 4 * u) + " " + ry + "H" + (W / 2 + rw), stroke: accent || INK.gold, "stroke-width": 0.4 * u }) + "/>";
      r += "<rect" + A({ x: W / 2 - 1.4 * u, y: ry - 1.4 * u, width: 2.8 * u, height: 2.8 * u, transform: "rotate(45 " + n2(W / 2) + " " + n2(ry) + ")", fill: accent || INK.gold }) + "/>";
      if (sub) r += T(W / 2, ry + 8 * u, sub, { "text-anchor": "middle", "font-family": SERIF, "font-style": "italic", "font-size": 5.6 * u, fill: INK.mute });
      return r;
    };
    var paper = function (c1, c2) { return "<defs><radialGradient" + A({ id: ids("pv"), cx: "50%", cy: "45%", r: "75%" }) + '><stop offset="60%" stop-color="' + c1 + '"/><stop offset="100%" stop-color="' + c2 + '"/></radialGradient></defs><rect' + A({ width: W, height: H, fill: "url(#" + ids("pv") + ")" }) + "/>"; };
    var dbl = function (col1, col2) {
      var r = "<rect" + A({ x: m, y: m, width: W - 2 * m, height: H - 2 * m, fill: "none", stroke: col1, "stroke-width": 1.1 * u }) + "/>", i2 = m + 2.6 * u;
      return r + "<rect" + A({ x: i2, y: i2, width: W - 2 * i2, height: H - 2 * i2, fill: "none", stroke: col2, "stroke-width": 0.35 * u }) + "/>";
    };
    var corners = function (fn) { [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(function (c) { s += fn(c[0], c[1], c[2] * u, c[3] * u); }); };
    var top = m + 38 * u, foot = m + 20 * u;
    if (st === "minimal") {
      s += "<rect" + A({ width: W, height: H, fill: "#faf8f3" }) + "/>";
      s += "<rect" + A({ x: m, y: m, width: W - 2 * m, height: H - 2 * m, fill: "none", stroke: "#cfc8bb", "stroke-width": 0.3 * u }) + "/>";
      var by = H - m - 14 * u;
      s += T(m + 12 * u, by, title.toUpperCase(), { "font-family": SANS, "font-size": 6.4 * u, "font-weight": 500, "letter-spacing": 1.6 * u, fill: INK.ink });
      s += T(m + 12 * u, by + 7 * u, sub || (n + " people · " + date), { "font-family": SERIF, "font-style": "italic", "font-size": 4.4 * u, fill: INK.mute });
      s += T(W - m - 12 * u, by + 7 * u, sub ? n + " people · " + date : "", { "text-anchor": "end", "font-family": SERIF, "font-style": "italic", "font-size": 4.4 * u, fill: INK.mute });
      box = { x: m + 20 * u, y: m + 20 * u, w: W - 2 * m - 40 * u, h: H - 2 * m - 20 * u - 40 * u };
      return { s: s, box: box };
    }
    if (st === "modern") {
      s += "<rect" + A({ width: W, height: H, fill: "#f4f1ea" }) + "/>";
      var bh = 42 * u;
      s += "<rect" + A({ width: W, height: bh, fill: "#1f3a2e" }) + "/><rect" + A({ y: bh, width: W, height: 2.4 * u, fill: INK.z }) + "/>";
      s += T(m + 6 * u, bh * 0.58, title, { "font-family": SANS, "font-size": 14 * u, "font-weight": 700, fill: "#f4f1ea", "letter-spacing": -0.2 * u });
      if (sub) s += T(m + 6 * u, bh * 0.58 + 9 * u, sub.toUpperCase(), { "font-family": SANS, "font-size": 4 * u, "letter-spacing": 1.2 * u, fill: "#cfdcd3" });
      s += "<rect" + A({ y: H - 18 * u, width: W, height: 18 * u, fill: "#e8e2d6" }) + "/>";
      fy = H - 7 * u; s += keyRow("#3b3f45", SANS);
      box = { x: m + 6 * u, y: bh + 14 * u, w: W - 2 * m - 12 * u, h: H - bh - 14 * u - 18 * u - 10 * u };
      return { s: s, box: box };
    }
    if (st === "medallion") {
      s += paper("#f3e6cc", "#e0cca4");
      s += dbl("#7a5530", "#7a5530");
      var i3 = m + 5.5 * u;
      s += "<rect" + A({ x: i3, y: i3, width: W - 2 * i3, height: H - 2 * i3, fill: "none", stroke: INK.gold, "stroke-width": 0.5 * u, "stroke-dasharray": 0.8 * u + " " + 1.2 * u }) + "/>";
      corners(function (X, Y, a, c) {
        var r = "", sc = function (k) { return n2(k); };
        r += "<path" + A({ d: "M" + sc(X + a * 4) + " " + sc(Y + c * 26) + "C" + sc(X + a * 4) + " " + sc(Y + c * 12) + " " + sc(X + a * 10) + " " + sc(Y + c * 6) + " " + sc(X + a * 18) + " " + sc(Y + c * 8) + "C" + sc(X + a * 24) + " " + sc(Y + c * 10) + " " + sc(X + a * 22) + " " + sc(Y + c * 18) + " " + sc(X + a * 16) + " " + sc(Y + c * 17) + "C" + sc(X + a * 12) + " " + sc(Y + c * 16) + " " + sc(X + a * 13) + " " + sc(Y + c * 12) + " " + sc(X + a * 16) + " " + sc(Y + c * 12), fill: "none", stroke: "#7a5530", "stroke-width": 0.5 * Math.abs(a) }) + "/>";
        r += "<path" + A({ d: "M" + sc(X + a * 26) + " " + sc(Y + c * 4) + "C" + sc(X + a * 12) + " " + sc(Y + c * 4) + " " + sc(X + a * 6) + " " + sc(Y + c * 10) + " " + sc(X + a * 8) + " " + sc(Y + c * 18), fill: "none", stroke: "#7a5530", "stroke-width": 0.5 * Math.abs(a) }) + "/>";
        r += "<circle" + A({ cx: X + a * 9, cy: Y + c * 9, r: 1.6 * Math.abs(a), fill: INK.gold }) + "/>";
        return r;
      });
      // ribbon banner
      var rw2 = Math.min(W * 0.72, title.length * 6.4 * u + 50 * u), ry2 = m + 14 * u, rh2 = 15 * u, rx2 = W / 2 - rw2 / 2;
      s += "<path" + A({ d: "M" + (rx2 - 12 * u) + " " + (ry2 + 4 * u) + "h" + 16 * u + "v" + rh2 + "h" + -16 * u + "l" + 5 * u + " " + -rh2 / 2 + "z", fill: "#c9ad7f", stroke: "#7a5530", "stroke-width": 0.4 * u }) + "/>";
      s += "<path" + A({ d: "M" + (rx2 + rw2 + 12 * u) + " " + (ry2 + 4 * u) + "h" + -16 * u + "v" + rh2 + "h" + 16 * u + "l" + -5 * u + " " + -rh2 / 2 + "z", fill: "#c9ad7f", stroke: "#7a5530", "stroke-width": 0.4 * u }) + "/>";
      s += "<path" + A({ d: "M" + rx2 + " " + ry2 + "Q" + W / 2 + " " + (ry2 - 4 * u) + " " + (rx2 + rw2) + " " + ry2 + "v" + rh2 + "Q" + W / 2 + " " + (ry2 + rh2 - 4 * u) + " " + rx2 + " " + (ry2 + rh2) + "z", fill: "#e6d3ae", stroke: "#7a5530", "stroke-width": 0.5 * u }) + "/>";
      s += T(W / 2, ry2 + rh2 * 0.62, title, { "text-anchor": "middle", "font-family": SERIF, "font-size": 9 * u, "font-weight": 600, "font-style": "italic", fill: "#4a3420" });
      if (sub) s += T(W / 2, ry2 + rh2 + 8 * u, sub, { "text-anchor": "middle", "font-family": SERIF, "font-style": "italic", "font-size": 5.2 * u, fill: INK.mute });
      s += keyRow();
      box = { x: m + 16 * u, y: top + 6 * u, w: W - 2 * m - 32 * u, h: H - top - 6 * u - foot - 6 * u };
      return { s: s, box: box };
    }
    if (st === "bracket") {
      s += paper("#f6efdf", "#ebdfc4");
      s += "<rect" + A({ x: m, y: m, width: W - 2 * m, height: H - 2 * m, fill: "none", stroke: INK.ink, "stroke-width": 1.6 * u }) + "/>";
      s += "<rect" + A({ x: m + 2.4 * u, y: m + 2.4 * u, width: W - 2 * m - 4.8 * u, height: H - 2 * m - 4.8 * u, fill: "none", stroke: INK.ink, "stroke-width": 0.3 * u }) + "/>";
      s += T(m + 12 * u, m + 20 * u, title, { "font-family": SERIF, "font-size": 13 * u, "font-weight": 600, fill: INK.ink });
      s += "<path" + A({ d: "M" + (m + 12 * u) + " " + (m + 25 * u) + "H" + (W - m - 12 * u), stroke: INK.ink, "stroke-width": 0.5 * u }) + "/><path" + A({ d: "M" + (m + 12 * u) + " " + (m + 26.4 * u) + "H" + (W - m - 12 * u), stroke: INK.ink, "stroke-width": 0.15 * u }) + "/>";
      s += T(W - m - 12 * u, m + 20 * u, sub || "Chart of ancestors", { "text-anchor": "end", "font-family": SERIF, "font-style": "italic", "font-size": 5.4 * u, fill: INK.mute });
      s += keyRow();
      box = { x: m + 12 * u, y: m + 34 * u, w: W - 2 * m - 24 * u, h: H - m - 34 * u - foot - 4 * u };
      return { s: s, box: box };
    }
    // heirloom, leaf, fan, wheel, heart, roots: cream paper and double frame, centred title
    var tones = { heart: ["#f6ebdf", "#ead6c4"], leaf: ["#f2eedb", "#e1dcbd"], roots: ["#f2eedb", "#e1dcbd"] }[st] || [INK.paper, "#e9dcc0"];
    s += paper(tones[0], tones[1]);
    var c1 = st === "heart" ? "#b07a72" : st === "leaf" || st === "roots" ? "#6f7f5a" : INK.frame, c2 = st === "heart" ? "#d4a59c" : INK.gold;
    if (st === "heart") s += "<rect" + A({ x: m, y: m, width: W - 2 * m, height: H - 2 * m, rx: 8 * u, fill: "none", stroke: c1, "stroke-width": 0.9 * u }) + "/><rect" + A({ x: m + 2.6 * u, y: m + 2.6 * u, width: W - 2 * m - 5.2 * u, height: H - 2 * m - 5.2 * u, rx: 6 * u, fill: "none", stroke: c2, "stroke-width": 0.35 * u }) + "/>";
    else s += dbl(c1, c2);
    corners(function (X, Y, a, c) {
      if (st === "heart") return "<path" + A({ d: heartPath(0.32 * Math.abs(a)).replace(/(-?[\d.]+) (-?[\d.]+)/g, function (q, p1, p2) { return n2(+p1 + X + a * 9) + " " + n2(+p2 + Y + c * 9); }), fill: c1 }) + "/>";
      if (st === "leaf" || st === "roots") return sprig(X + a * 3, Y + c * 3, Math.atan2(c, a) - 0.5, 14 * Math.abs(a), "#6f7f5a", 0.7) + sprig(X + a * 3, Y + c * 3, Math.atan2(c, a) + 0.5, 11 * Math.abs(a), "#6f7f5a", 0.5) + sprig(X + a * 3, Y + c * 3, Math.atan2(c, a), 17 * Math.abs(a), "#58775a", 0.8);
      return "<path" + A({ d: "M" + (X + a * 2.6) + " " + (Y + c * 12) + " Q" + (X + a * 2.6) + " " + (Y + c * 2.6) + " " + (X + a * 12) + " " + (Y + c * 2.6), fill: "none", stroke: INK.gold, "stroke-width": 0.35 * Math.abs(a) }) + "/><rect" + A({ x: X + a * 5.2 - 1.5 * Math.abs(a), y: Y + c * 5.2 - 1.5 * Math.abs(a), width: 3 * Math.abs(a), height: 3 * Math.abs(a), transform: "rotate(45 " + n2(X + a * 5.2) + " " + n2(Y + c * 5.2) + ")", fill: INK.gold }) + "/>";
    });
    s += cartouche(m + 21 * u, st === "heart" ? "#5a2e2a" : null, st === "heart" ? "#b07a72" : st === "leaf" || st === "roots" ? "#6f7f5a" : null);
    s += keyRow();
    box = { x: m + 10 * u, y: top + 6 * u, w: W - 2 * m - 20 * u, h: H - top - 6 * u - foot - 4 * u };
    return { s: s, box: box };
  }

  // the poster as SVG, in millimetres
  var seq = 0;
  function build(styleId, small) {
    var st = STYLES.find(function (q) { return q.id === (styleId || opt.style); }) || STYLES[0];
    var pre = "po" + (++seq) + "-", k2 = 0, uid = function () { return pre + "t" + (++k2); }, ids = function (nm) { return pre + nm; };
    who.priv = null;
    var body;
    try {
      body = st.src === "scene" ? sceneBody(st.id) : st.id === "leaf" ? leafBody() : st.id === "fan" ? fanBody(uid) : st.id === "wheel" ? wheelBody(uid) : st.id === "bracket" ? bracketBody() : st.id === "heart" ? heartBody() : rootsBody();
    } catch (e) { if (window.console) console.warn("poster", st.id, e); body = null; }
    if (!body) return null;
    var tw = body.x1 - body.x0, th = body.y1 - body.y0;
    var sh = small ? { W: 297, H: 420, name: "A3" } : sheetMM();
    var land = sh.custom ? sh.W > sh.H : (opt.ori === "land" || (opt.ori === "auto" && tw / th > 1.05));
    var W = sh.custom ? sh.W : land ? Math.max(sh.W, sh.H) : Math.min(sh.W, sh.H), H = sh.custom ? sh.H : land ? Math.min(sh.W, sh.H) : Math.max(sh.W, sh.H);
    var u = Math.min(W, H) / 297; // 1 on A3, bigger on bigger sheets
    var nm = names(), title = opt.title || (nm.who ? nm.who + "'s family tree" : "Our family tree");
    var key = [nm.a ? [INK.s, nm.a + "'s side"] : null, nm.w ? [INK.z, nm.w + "'s side"] : null].filter(Boolean);
    var fr = frame(st.id, W, H, u, title, opt.sub, body.n, key, ids), bx = fr.box;
    var k = Math.min(bx.w / tw, bx.h / th), ox = bx.x + (bx.w - tw * k) / 2 - body.x0 * k, oy = bx.y + (bx.h - th * k) / 2 - body.y0 * k;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" width="' + n2(W) + 'mm" height="' + n2(H) + 'mm" viewBox="0 0 ' + n2(W) + " " + n2(H) + '">';
    s += fr.s + '<g transform="translate(' + ox.toFixed(3) + " " + oy.toFixed(3) + ") scale(" + k.toFixed(5) + ')">' + body.g + "</g>";
    return { svg: s + "</svg>", W: W, H: H, name: sh.name, land: W > H, n: body.n, style: st, centre: body.centre };
  }

  // ---- the dialog ----
  var thumbs = {};
  function open() {
    if (F.ui.page !== "tree") { F.ui.page = "tree"; F.render(true); }
    var nm = names();
    if (!opt.title) opt.title = nm.who ? nm.who + "'s family tree" : "Our family tree";
    var sel = function (n, v, list) { return '<select name="' + n + '">' + list.map(function (o) { return '<option value="' + o[0] + '"' + (String(o[0]) === String(v) ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>"; };
    var pick = STYLES.map(function (st) {
      return '<button type="button" class="po-sty' + (st.id === opt.style ? " on" : "") + '" data-posty="' + st.id + '" aria-pressed="' + (st.id === opt.style) + '"><span class="po-th" id="poTh-' + st.id + '"></span><span class="po-nm">' + esc(st.name) + "</span></button>";
    }).join("");
    F.openG('<h2>Wall poster</h2><p>Pick a style, then a paper size. Your own family fills it in.</p>' +
      '<div class="po-pick" role="group" aria-label="Poster style">' + pick + '</div><p class="po-about" id="poAbout"></p>' +
      '<form class="ed po-f" id="poF" data-own="1" novalidate><div class="po-row"><label>Paper size' + sel("sheet", opt.sheet, SHEETS.map(function (s) { return [s[0], s[1] + " (" + s[2] + " × " + s[3] + " mm)"]; }).concat([["custom", "Custom size…"]])) + '</label><label id="poOriL">Direction' + sel("ori", opt.ori, [["auto", "Best fit"], ["port", "Portrait (tall)"], ["land", "Landscape (wide)"]]) + "</label></div>" +
      '<div class="po-row po-cust" id="poCust"><label>Width<input type="text" name="cw" inputmode="decimal" maxlength="6" value="' + opt.cw + '"></label><label>Height<input type="text" name="ch" inputmode="decimal" maxlength="6" value="' + opt.ch + '"></label><label>Unit' + sel("cu", opt.cu, [["cm", "Centimetres"], ["in", "Inches"]]) + "</label></div>" +
      '<div class="po-row"><label id="poGenL">Generations' + sel("gen", opt.gen, [[2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"], [7, "7"]]) + "</label>" +
      '<label id="poCenL">Middle of the wheel' + sel("centre", opt.centreFor === rootId() ? opt.centre || "" : "", centreList()) + "</label></div>" +
      '<label>Title<input type="text" name="title" maxlength="80" value="' + esc(opt.title) + '"></label><label>Line under the title (optional)<input type="text" name="sub" maxlength="100" value="' + esc(opt.sub) + '" placeholder="For example: Four generations, 1891 to today"></label>' +
      '<label class="chk"><input type="checkbox" name="dates"' + (opt.dates ? " checked" : "") + "> Show years of birth and death</label></form>" +
      '<div class="po-prev" id="poPrev"></div><p class="po-note" id="poNote"></p><div class="err" id="poErr"></div>' +
      '<div class="acts"><button class="btn pri" type="button" id="poPrint">Print or save as PDF</button><button class="btn" type="button" id="poSvg">Download SVG</button><button class="btn" type="button" id="poPng">Download PNG</button><button class="btn" type="button" data-gclose="1">Close</button></div>', true);
    setTimeout(function () { preview(); drawThumbs(); }, 60);
  }
  function centreList() {
    var G = graph(), out = [["", "Automatic (biggest branch)"]], seen = new Set(), walk = [rootId()];
    for (var up = 0; up <= 3; up++) {
      var next = [];
      walk.forEach(function (id) { if (!id || seen.has(id)) return; seen.add(id); var p = F.P.get(id); if (!p.u) out.push([id, esc(F.label(p))]); G.par(id).forEach(function (q) { if (q) next.push(q); }); });
      walk = next;
    }
    return out;
  }
  function drawThumbs() {
    STYLES.forEach(function (st, i) {
      setTimeout(function () {
        var el = document.getElementById("poTh-" + st.id); if (!el) return;
        var r = build(st.id, true);
        el.innerHTML = r ? r.svg.replace("<svg ", '<svg aria-hidden="true" ') : "";
      }, 20 * i);
    });
  }
  var last = null;
  function syncForm() {
    var st = STYLES.find(function (q) { return q.id === opt.style; }) || STYLES[0];
    var c = document.getElementById("poCust"), ol = document.getElementById("poOriL"), gl = document.getElementById("poGenL"), ab = document.getElementById("poAbout");
    if (c) c.style.display = opt.sheet === "custom" ? "" : "none";
    if (ol) ol.style.display = opt.sheet === "custom" ? "none" : "";
    if (gl) gl.style.display = st.src === "scene" ? "none" : "";
    var cl = document.getElementById("poCenL"); if (cl) cl.style.display = st.id === "wheel" ? "" : "none";
    var R = rootId(), rn = R && F.P.has(R) ? F.label(F.P.get(R)) : "";
    if (ab) ab.textContent = st.about + (st.src === "scene" ? " Open more or fewer relatives first (How much to show, in the side menu) to choose who is on it." : st.src === "desc" ? "" : " Built around " + rn + ", the person the tree is started from.");
    document.querySelectorAll(".po-sty").forEach(function (bt) { var on = bt.getAttribute("data-posty") === opt.style; bt.classList.toggle("on", on); bt.setAttribute("aria-pressed", String(on)); });
  }
  function preview() {
    var box = document.getElementById("poPrev"); if (!box) return;
    syncForm();
    last = build();
    if (!last) { box.innerHTML = '<div class="empty-state">' + (STYLES.find(function (q) { return q.id === opt.style; }).src === "scene" ? "Open the family tree first: this style shows the tree as it is on screen." : "There isn't enough family recorded around this person for this style yet.") + "</div>"; return; }
    box.innerHTML = last.svg.replace("<svg ", '<svg role="img" aria-label="Poster preview" ');
    var n = document.getElementById("poNote"), ab = document.getElementById("poAbout");
    if (last.centre && ab) ab.textContent = last.style.about + " Centred on " + F.label(F.P.get(last.centre)) + ".";
    if (n) n.textContent = last.n + " people on a " + last.name + " sheet, " + (Math.abs(last.W - last.H) < 1 ? "square" : last.land ? "landscape" : "portrait") + ". For a print shop, the SVG or the PDF keeps every line sharp at any size.";
  }
  function readForm(changed) {
    var f = document.getElementById("poF"); if (!f) return;
    var hadC = opt.sheet === "custom";
    opt.sheet = f.sheet.value; opt.ori = f.ori.value; opt.dates = f.dates.checked ? 1 : 0; opt.gen = +f.gen.value || 5;
    opt.centre = f.centre.value; opt.centreFor = rootId();
    var cw = parseFloat(f.cw.value), ch = parseFloat(f.ch.value), cu = f.cu.value === "in" ? "in" : "cm";
    if (cu !== opt.cu && changed === "cu") { // switching units keeps the same physical size
      var r = cu === "in" ? 1 / 2.54 : 2.54; cw = Math.round(cw * r * 10) / 10; ch = Math.round(ch * r * 10) / 10; f.cw.value = cw; f.ch.value = ch;
    }
    opt.cu = cu; if (cw > 0) opt.cw = cw; if (ch > 0) opt.ch = ch;
    var er = document.getElementById("poErr");
    if (er) er.textContent = opt.sheet === "custom" && (opt.cw * (cu === "in" ? 25.4 : 10) < 100 || opt.ch * (cu === "in" ? 25.4 : 10) < 100 || opt.cw * (cu === "in" ? 25.4 : 10) > 3000 || opt.ch * (cu === "in" ? 25.4 : 10) > 3000) ? "Custom sizes can be from 10 cm (4 in) to 300 cm (118 in) on each side." : "";
    opt.title = f.title.value.trim(); opt.sub = f.sub.value.trim(); keep();
    if (!hadC && opt.sheet === "custom") syncForm();
  }
  function fileName(ext) { return (opt.title || "family-tree").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) + "-" + opt.style + "-" + (opt.sheet === "custom" ? n2(opt.cw) + "x" + n2(opt.ch) + opt.cu : opt.sheet) + "." + ext; }
  function download(name, blob) { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); }
  function printIt() {
    var r = last || build(); if (!r) return;
    var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + esc(opt.title || "Family tree") + ' poster</title>' +
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400;1,8..60,600&family=Inter:wght@400;500;700&display=swap" rel="stylesheet">' +
      "<style>@page{size:" + n2(r.W) + "mm " + n2(r.H) + "mm;margin:0}html,body{margin:0;padding:0;background:#fff}svg{display:block;width:" + n2(r.W) + "mm;height:" + n2(r.H) + "mm}" +
      "@media screen{body{background:#555;padding:20px}svg{width:auto;height:auto;max-width:calc(100vw - 40px);max-height:calc(100vh - 40px);margin:auto;box-shadow:0 4px 30px rgba(0,0,0,.5)}}</style></head><body>" + r.svg +
      "<script>addEventListener('load',function(){(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){print()},300)})})<\/script></body></html>";
    var url = URL.createObjectURL(new Blob([html], { type: "text/html" })), w = window.open(url, "_blank");
    if (!w) download(fileName("html"), new Blob([html], { type: "text/html" }));
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  async function png() {
    var r = last || build(); if (!r) return;
    var b = document.getElementById("poPng"); b.disabled = true; b.textContent = "Making the picture…";
    try {
      var px = 150 / 25.4, k = Math.min(px, 8000 / Math.max(r.W, r.H)), cw = Math.round(r.W * k), ch = Math.round(r.H * k);
      var img = new Image();
      await new Promise(function (ok, bad) { img.onload = ok; img.onerror = bad; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(r.svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="' + cw + '" height="' + ch + '"')); });
      var c = document.createElement("canvas"); c.width = cw; c.height = ch; c.getContext("2d").drawImage(img, 0, 0, cw, ch);
      var blob = await new Promise(function (ok) { c.toBlob(ok, "image/png"); });
      if (!blob) throw new Error("png");
      download(fileName("png"), blob);
    } catch (e) { var er = document.getElementById("poErr"); if (er) er.textContent = "The picture was too big for this browser. Download the SVG or save as PDF instead."; }
    b.disabled = false; b.textContent = "Download PNG";
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("#posterB")) { open(); return; }
    var sb = t.closest("[data-posty]");
    if (sb) { opt.style = sb.getAttribute("data-posty"); keep(); preview(); return; }
    if (t.closest("#poPrint")) { printIt(); return; }
    if (t.closest("#poSvg")) { var r = last || build(); if (r) download(fileName("svg"), new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + r.svg], { type: "image/svg+xml" })); return; }
    if (t.closest("#poPng")) { png(); return; }
  });
  var pt = 0, tt = 0;
  var onEdit = function (e) {
    if (!(e.target && e.target.closest && e.target.closest("#poF"))) return;
    var nmA = e.target.name; readForm(nmA); clearTimeout(pt); pt = setTimeout(preview, 200);
    if (nmA === "dates" || nmA === "gen" || nmA === "centre" || nmA === "title" || nmA === "sub") { clearTimeout(tt); tt = setTimeout(drawThumbs, 700); }
  };
  document.addEventListener("input", onEdit); document.addEventListener("change", onEdit);

  var css = document.createElement("style");
  css.textContent = [
    ".po-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
    ".po-cust{grid-template-columns:1fr 1fr 1fr}",
    ".po-pick{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:10px 0 4px}",
    ".po-sty{display:flex;flex-direction:column;align-items:center;gap:5px;padding:7px 6px 6px;border:1.5px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;font-size:12px;line-height:1.2;cursor:pointer;text-align:center}",
    ".po-sty:hover{border-color:color-mix(in srgb,var(--fern) 45%,var(--line))}",
    ".po-sty.on{border-color:var(--fern);box-shadow:0 0 0 2px color-mix(in srgb,var(--fern) 30%,transparent)}",
    ".po-sty:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    ".po-th{display:grid;place-items:center;width:100%;aspect-ratio:1/1;border-radius:6px;background:color-mix(in srgb,var(--ink) 7%,var(--panel));overflow:hidden}",
    ".po-th svg{display:block;max-width:86%;max-height:86%;width:auto;height:auto;box-shadow:0 1px 5px rgba(0,0,0,.25)}",
    ".po-nm{font-weight:500}",
    ".po-about{margin:4px 0 8px;font-size:13px;color:var(--mute)}",
    ".po-prev{display:grid;place-items:center;margin:14px 0 6px;padding:16px;border-radius:10px;background:color-mix(in srgb,var(--ink) 8%,var(--panel));min-height:120px}",
    ".po-prev svg{display:block;width:auto;height:auto;max-width:100%;max-height:46vh;box-shadow:0 2px 14px rgba(0,0,0,.28)}",
    ".po-note{margin:4px 0 0;font-size:12.5px;color:var(--mute)}",
    "@media (max-width:640px){.po-row{grid-template-columns:1fr}.po-cust{grid-template-columns:1fr 1fr}.po-pick{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:4px}.po-sty{flex:0 0 30%;scroll-snap-align:start}}"
  ].join("\n");
  document.head.appendChild(css);
})();
