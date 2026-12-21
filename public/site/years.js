/* Tree through the years, for familyremnants.com tree pages (loaded by siteTag in src/worker.js):
 * a year slider over the tree. Move it (or press Play) and the tree shows the family as it was that year:
 * people born later fade to a faint outline, people who had passed away by then turn grey with the year they died,
 * everyone else shows their age that year, and the line between a husband and wife only shows from the year they married.
 * Approximate dates ("About 1920", "1950s") use their middle year; a missing birth year is estimated from parents,
 * children and husband or wife (about 28 years a generation), and those ages show with "~".
 * Button "Years" in the tree's top bar, or key Y. Works on the tree as drawn (#world): no layout code changes.
 * It reaches the page through window.__fr.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || !F.dParts) return;
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var NOW = new Date().getFullYear(), GEN = 28;
  var on = false, Y = NOW, span = [NOW - 100, NOW], playing = 0, memo = { P: null, m: null };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "yearsCSS";
  css.textContent = [
    "#tsB svg{flex:none}#tsB[aria-pressed=true]{border-color:var(--fern);color:var(--fern);box-shadow:inset 0 0 0 1px var(--fern)}@media(max-width:600px){#tsB{width:40px;padding:0}#tsB span{display:none}}",
    ".ts-bar{position:absolute;left:50%;top:14px;transform:translateX(-50%);z-index:8;display:flex;align-items:center;gap:10px;width:min(640px,calc(100% - 330px));min-width:320px;padding:6px 8px 6px 6px;border:1px solid var(--frame,var(--line));border-radius:14px;background:var(--card);box-shadow:0 6px 18px rgb(16 24 40/.12);font:13px Inter,system-ui,sans-serif;color:var(--ink)}",
    ".ts-bar .ts-play,.ts-bar .ts-x{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--fern);cursor:pointer}",
    ".ts-bar .ts-x{border:0;color:var(--mute);width:30px;height:30px}.ts-bar .ts-x:hover{color:var(--ink);background:var(--panel)}",
    ".ts-bar .ts-play:focus-visible,.ts-bar .ts-x:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    ".ts-bar output{flex:none;min-width:48px;font:600 21px/1 'Source Serif 4',Georgia,serif;font-variant-numeric:tabular-nums;color:var(--ink);text-align:center}",
    ".ts-mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
    ".ts-mid input[type=range]{width:100%;margin:0;accent-color:var(--fern)}",
    ".ts-ends{display:flex;justify-content:space-between;color:var(--mute);font-size:11px;font-variant-numeric:tabular-nums}",
    ".ts-sum{flex:none;max-width:150px;color:var(--mute);font-size:12px;line-height:1.3;text-align:right}",
    "#stage.ts-on .stitle{visibility:hidden}#stage.ts-on .hlbar{top:78px}#stage.ts-on .vt-pill{top:132px}",
    /* the tree that year */
    "#world .box.ts-un{opacity:.13;filter:grayscale(1)}#world .box.ts-un:hover{opacity:.45}",
    "#world .box.ts-dead:not(.on){filter:grayscale(.85);opacity:.62}",
    /* dark: gently desaturated, not dimmed to mud, so names stay readable */
    ":root.th-dark #world .box.ts-dead:not(.on),:root[data-theme=dark]:not(.th-light) #world .box.ts-dead:not(.on){filter:grayscale(.6) brightness(.95);opacity:.8}",
    "#world .box.ts-live svg.rip{display:none}",
    "#world svg.links path.ts-off{visibility:hidden}",
    "#world svg.ts-svg path.ts-gh{opacity:.1}",
    ".ts-tag{position:absolute;z-index:2;transform:translate(-100%,-55%);padding:1px 7px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--ink);font:600 10.5px/15px Inter,system-ui,sans-serif;white-space:nowrap;pointer-events:none;font-variant-numeric:tabular-nums}",
    ".ts-tag.ts-d{color:var(--mute);font-weight:500}",
    "@media(max-width:900px){.ts-bar{left:10px;right:10px;top:54px;width:auto;min-width:0;transform:none;gap:8px}.ts-sum{display:none}.ts-bar output{font-size:18px;min-width:42px}#stage.ts-on .hlbar{top:112px}#stage.ts-on .vt-pill{top:160px}}",
    "@media(prefers-reduced-motion:reduce){#world .box.ts-un,#world .box.ts-dead{transition:none}}",
    "@media print{.ts-bar,.ts-tag{display:none}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- years from the tree ---------- */
  function yOf(s) { if (!s) return 0; var d = null; try { d = F.dParts(s); } catch (e) {} if (d && d.y) return { y: d.y, q: !!d.q }; var m = String(s).match(/\d{4}/); return m ? { y: +m[0], q: true } : 0; }
  /* every person's birth year (estimated when missing), death year and whether it is a guess */
  function years() {
    var P = F.P, st = F.state;
    var sig = (st.log || []).length + ":" + st.people.length;
    if (memo.P === P && memo.st === st && memo.sig === sig && memo.m) return memo.m;
    var m = new Map();
    st.people.forEach(function (p) {
      var b = yOf(p.b), d = yOf(p.dd);
      m.set(p.id, { b: b ? b.y : 0, bq: b ? b.q : false, d: d ? d.y : 0, dead: !!(p.d || p.dd) });
    });
    /* missing birth years: from parents, children, then husband or wife; a few rounds reach further relatives */
    for (var round = 0; round < 6; round++) {
      var changed = false;
      m.forEach(function (r, id) {
        if (r.b) return;
        var g = 0, v;
        F.parents(id).forEach(function (x) { v = m.get(x); if (v && v.b && !v.e2) g = Math.max(g, v.b + GEN); });
        if (!g) { var lo = 0; F.children(id).forEach(function (x) { v = m.get(x); if (v && v.b && !v.e2) lo = lo ? Math.min(lo, v.b) : v.b; }); if (lo) g = lo - GEN; }
        if (!g) F.partners(id).forEach(function (x) { v = m.get(x); if (!g && v && v.b && !v.e2) g = v.b; });
        if (g) { r.b = g; r.bq = true; r.e = true; r.e2 = true; changed = true; }
      });
      m.forEach(function (r) { r.e2 = false; });
      if (!changed) break;
    }
    /* passed away with no date: about 75 years after birth, and never in the future */
    m.forEach(function (r) { if (r.dead && !r.d && r.b) { r.d = Math.min(NOW, r.b + 75); r.dq = true; } });
    var lo = NOW;
    m.forEach(function (r) { if (r.b && !r.e && r.b < lo) lo = r.b; });
    span = [Math.min(NOW - 10, Math.floor(lo / 10) * 10), NOW];
    memo = { P: P, st: st, sig: sig, m: m };
    return m;
  }
  /* the year a couple married: their marriage date, else a year before their first child, else 22 years after the younger was born */
  function wedYear(a, b, m) {
    var f = F.famOf && F.famOf(a, b), w = f && yOf(f.md);
    if (w) return w.y;
    var kids = F.children(a).filter(function (k) { return F.parents(k).indexOf(b) >= 0; }), first = 0;
    kids.forEach(function (k) { var r = m.get(k); if (r && r.b && (!first || r.b < first)) first = r.b; });
    if (first) return first - 1;
    var A = m.get(a), B = m.get(b), yb = Math.max(A && A.b || 0, B && B.b || 0);
    return yb ? yb + 22 : 0;
  }
  function stateOf(id, m) {
    var r = m.get(id); if (!r || !r.b) return r && r.dead && Y >= NOW ? "dead" : "";
    if (Y < r.b) return "un";
    if (r.dead && r.d && Y >= r.d) return "dead";
    return "live";
  }

  /* ---------- the bar and the button ---------- */
  var ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h12M6 22h12"/><path d="M7 2c0 5 10 6 10 10S7 17 7 22M17 2c0 5-10 6-10 10s10 5 10 10"/></svg>';
  var PLAY = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';
  var PAUSE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  function addButton() {
    if (F.ui.page !== "tree" || $("tsB")) return;
    var row = document.querySelector(".chips.tcol"); if (!row) return;
    var b = document.createElement("button");
    b.className = "btn"; b.id = "tsB"; b.type = "button";
    b.title = "Watch the family grow through the years (Y)";
    b.innerHTML = ICON + "<span>Years</span>";
    b.setAttribute("aria-pressed", String(on));
    var pm = $("pmB");
    if (pm) row.insertBefore(b, pm); else row.appendChild(b);
  }
  function barHTML() {
    return '<button type="button" class="ts-play" id="tsPlay" aria-label="Play through the years" title="Play through the years">' + PLAY + '</button>'
      + '<output id="tsOut" for="tsR" data-i18n-skip>' + Y + '</output>'
      + '<div class="ts-mid"><input type="range" id="tsR" min="' + span[0] + '" max="' + span[1] + '" step="1" value="' + Y + '" aria-label="Year shown on the tree"><div class="ts-ends" aria-hidden="true" data-i18n-skip><span>' + span[0] + '</span><span>' + span[1] + '</span></div></div>'
      + '<div class="ts-sum" id="tsSum"></div>'
      + '<button type="button" class="ts-x" id="tsX" aria-label="Close" title="Close">'
      + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  }
  function syncBar() {
    var st = $("stage"); if (!st) return;
    var bar = st.querySelector(".ts-bar");
    st.classList.toggle("ts-on", on && F.ui.page === "tree");
    if (!on || F.ui.page !== "tree") { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "ts-bar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "The tree through the years");
      bar.innerHTML = barHTML();
      bar.addEventListener("pointerdown", function (e) { e.stopPropagation(); }); /* not the start of a drag */
      bar.addEventListener("wheel", function (e) { e.stopPropagation(); }, { passive: true });
      st.appendChild(bar);
    }
    var r = $("tsR"); if (r && +r.value !== Y) r.value = Y;
    var o = $("tsOut"); if (o) o.textContent = String(Y);
  }
  function setOn(v, key) {
    on = !!v;
    if (on) { years(); if (Y < span[0] || Y > span[1]) Y = span[1]; } else stop();
    var b = $("tsB"); if (b) b.setAttribute("aria-pressed", String(on));
    paint();
    if (on && key) { var r = $("tsR"); if (r) r.focus(); }
  }
  function setYear(y) { Y = Math.max(span[0], Math.min(span[1], Math.round(y))); paint(); }
  function play() {
    if (Y >= span[1]) Y = span[0];
    var pb = $("tsPlay"); if (pb) { pb.innerHTML = PAUSE; pb.setAttribute("aria-label", "Pause"); pb.title = T("Pause"); }
    var step = Math.max(1, Math.round((span[1] - span[0]) / 120));
    playing = setInterval(function () {
      if (!on || F.ui.page !== "tree") return stop();
      setYear(Y + step);
      if (Y >= span[1]) stop();
    }, 110);
  }
  function stop() {
    if (playing) clearInterval(playing); playing = 0;
    var pb = $("tsPlay"); if (pb) { pb.innerHTML = PLAY; pb.setAttribute("aria-label", "Play through the years"); pb.title = T("Play through the years"); }
  }

  /* ---------- painting the tree as drawn ---------- */
  var ME = "ts-svg ts-tag";
  function clear(world) {
    world.querySelectorAll(".ts-tag,svg.ts-svg").forEach(function (e) { e.remove(); });
    world.querySelectorAll(".ts-un,.ts-dead,.ts-live").forEach(function (e) { e.classList.remove("ts-un", "ts-dead", "ts-live"); });
    world.querySelectorAll("path.ts-off").forEach(function (e) { e.classList.remove("ts-off"); });
  }
  /* a path's straight pieces: "M x y" then H/V moves (that is all the tree draws); null if it has anything else */
  function segs(d) {
    var out = [], x = 0, y = 0, re = /([MHVL])\s*(-?[\d.]+)(?:[ ,]+(-?[\d.]+))?/g, t;
    while ((t = re.exec(d))) {
      if (t[1] === "M") { x = +t[2]; y = +t[3]; continue; }
      var nx = x, ny = y;
      if (t[1] === "H") nx = +t[2]; else if (t[1] === "V") ny = +t[2]; else { nx = +t[2]; ny = +t[3]; }
      out.push({ x1: x, y1: y, x2: nx, y2: ny });
      x = nx; y = ny;
    }
    return /[^MHVL\d\s.,e-]/.test(d) ? null : out;
  }
  function hits(pt, rects) {
    var out = [];
    for (var i = 0; i < rects.length; i++) { var r = rects[i]; if (pt[0] >= r.x - 2 && pt[0] <= r.x + r.w + 2 && pt[1] >= r.y - 2 && pt[1] <= r.y + r.h + 2) out.push(r); }
    return out;
  }
  function dOf(list) { return list.map(function (s) { return "M" + s.x1 + " " + s.y1 + (s.y1 === s.y2 ? "H" + s.x2 : s.x1 === s.x2 ? "V" + s.y2 : "L" + s.x2 + " " + s.y2); }).join(""); }
  function paintLines(world, rects, m) {
    var svg = world.querySelector("svg.links:not(.hlsvg):not(.ts-svg)"); if (!svg) return;
    var ov = "";
    svg.querySelectorAll("path").forEach(function (p) {
      var d = p.getAttribute("d") || "", S = segs(d); if (!S || !S.length) return;
      var any = false;
      S.forEach(function (s) {
        var h = hits([s.x1, s.y1], rects).concat(hits([s.x2, s.y2], rects));
        s.touch = h.length > 0;
        s.vis = h.every(function (r) { return r.vis; });
        /* the line between a husband and wife: only from the year they married */
        if (s.vis && s.y1 === s.y2 && h.length >= 2) {
          var a = h[0].id, b = h.filter(function (r) { return r.id && r.id !== a; })[0];
          if (a && b) { var w = wedYear(a, b.id, m); if (w && Y < w) s.vis = false; }
        }
        if (!s.vis) any = true;
      });
      if (!any) return;
      /* joining pieces that touch no box: a drop from the parents shows while any child's drop shows; a family bar shrinks to the drops still showing */
      var touching = S.filter(function (s) { return s.touch; }), live = touching.filter(function (s) { return s.vis; });
      S.forEach(function (s) { if (!s.touch && s.x1 === s.x2) s.vis = live.length > 0; });
      S.forEach(function (s) {
        if (s.touch || s.y1 !== s.y2) return;
        var y = s.y1, lo = Math.min(s.x1, s.x2), hi = Math.max(s.x1, s.x2), xs = [];
        S.forEach(function (v) { if (v !== s && v.vis && v.x1 === v.x2 && (Math.abs(v.y1 - y) < 1 || Math.abs(v.y2 - y) < 1) && v.x1 >= lo - 1 && v.x1 <= hi + 1) xs.push(v.x1); });
        if (xs.length < 2) { s.vis = false; return; }
        var a = Math.min.apply(null, xs), b = Math.max.apply(null, xs);
        if (a > lo + 0.5 || b < hi - 0.5) { s.part = [{ x1: lo, y1: y, x2: hi, y2: y }]; s.x1 = a; s.x2 = b; }
      });
      var vis = S.filter(function (s) { return s.vis; }), gh = S.filter(function (s) { return !s.vis; }).concat(S.filter(function (s) { return s.part; }).map(function (s) { return s.part[0]; }));
      var cls = p.getAttribute("class") || "";
      p.classList.add("ts-off");
      if (vis.length) ov += '<path class="' + cls + '" d="' + dOf(vis) + '"/>';
      if (gh.length) ov += '<path class="' + cls + ' ts-gh" d="' + dOf(gh) + '"/>';
    });
    if (ov) {
      var o = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      o.setAttribute("class", "links ts-svg"); o.setAttribute("style", svg.getAttribute("style") || "left:0;top:0");
      o.setAttribute("width", "1"); o.setAttribute("height", "1"); o.setAttribute("aria-hidden", "true");
      o.innerHTML = ov;
      svg.parentNode.insertBefore(o, svg.nextSibling);
    }
  }
  function summary(m) {
    var alive = 0;
    F.state.people.forEach(function (p) { if (p.u || p.c) return; var r = m.get(p.id); if (!r) return; var s = stateOf(p.id, m); if (s === "live" || (!s && !r.dead && Y >= NOW)) alive++; });
    return alive === 1 ? T("1 person alive") : T("{0} people alive").replace("{0}", alive);
  }
  var busy = false;
  function paint() {
    raf = 0;
    addButton();
    syncBar();
    var world = $("world");
    if (!world) return;
    busy = true;
    try {
      clear(world);
      if (!on || F.ui.page !== "tree") return;
      var m = years(), rects = [], tags = "";
      world.querySelectorAll(".box:not(.ghost)").forEach(function (b) {
        var id = b.dataset.id, p = id && F.P.get(id);
        var r = { id: p && !p.u ? id : "", x: parseFloat(b.style.left) || 0, y: parseFloat(b.style.top) || 0, w: parseFloat(b.style.width) || 0, h: parseFloat(b.style.height) || 0, vis: true };
        if (!p || p.u || b.classList.contains("add")) { b.classList.add("ts-un"); r.vis = false; rects.push(r); return; }
        var s = stateOf(id, m), y = m.get(id);
        if (s === "un") { b.classList.add("ts-un"); r.vis = false; }
        else if (s === "dead") { b.classList.add("ts-dead"); if (y.d && Y < NOW) tags += tag(r, T("died {0}").replace("{0}", (y.dq ? "~" : "") + y.d), true); }
        else if (s === "live") { b.classList.add("ts-live"); tags += tag(r, T("age {0}").replace("{0}", (y.bq ? "~" : "") + Math.max(0, Y - y.b)), false); }
        rects.push(r);
      });
      paintLines(world, rects, m);
      if (tags) world.insertAdjacentHTML("beforeend", tags);
      var sm = $("tsSum"); if (sm) sm.textContent = summary(m);
    } finally { busy = false; }
  }
  function tag(r, txt, dead) { return '<span class="ts-tag' + (dead ? " ts-d" : "") + '" aria-hidden="true" data-i18n-skip style="left:' + (r.x + r.w - 6) + 'px;top:' + r.y + 'px">' + F.esc(txt) + "</span>"; }
  var raf = 0;
  function soon() { if (!raf) raf = requestAnimationFrame(paint); }
  new MutationObserver(function (ms) {
    if (busy) return;
    for (var i = 0; i < ms.length; i++) {
      var t = ms[i].target;
      if (t.id === "world" || t.id === "view" || t.id === "stage" || (t.closest && t.closest("#world"))) {
        var mine = true, all = [].slice.call(ms[i].addedNodes).concat([].slice.call(ms[i].removedNodes));
        if (!all.length) mine = false;
        all.forEach(function (n) { if (!(n.nodeType === 1 && /\bts-(tag|svg|bar)\b/.test(n.getAttribute("class") || ""))) mine = false; });
        if (!mine) { soon(); return; }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- controls ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("#tsB")) { setOn(!on); return; }
    if (t.closest("#tsX")) { setOn(false); var b = $("tsB"); if (b) b.focus(); return; }
    if (t.closest("#tsPlay")) { if (playing) stop(); else play(); return; }
  });
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "tsR") { stop(); setYear(+e.target.value); } });
  document.addEventListener("keydown", function (e) {
    var t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.id !== "tsR" || t.isContentEditable);
    if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".modal.open") || F.ui.page !== "tree") return;
    if (e.key === "Escape" && on && !$("ctx")) { setOn(false); return; }
    if ((window.__frKeys ? window.__frKeys.is("years", e) : (e.key === "y" || e.key === "Y")) && (!t || t.id !== "tsR")) { e.preventDefault(); setOn(!on, true); }
  });
  /* a new or edited person changes the years */
  F.yearsMode = function () { return on ? Y : 0; };

  soon();
})();
