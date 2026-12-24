/* Lines of descent, for familyremnants.com tree pages (loaded by siteTag in src/worker.js):
 * pick a person, then one of their ancestors, and see every route from that ancestor down to them. When cousins
 * married, the same ancestor can be reached by more than one route; each route is listed and all of them light up
 * on the tree together (__fr.showPaths, the same amber line as "How are we related?").
 * Opened from Extras > Lines of descent, or right-click a name > Lines of descent.
 * It reaches the page through window.__fr; no layout code changes.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || !F.showPaths) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var MAXR = 60; /* routes listed at most */
  var cur = { to: null, from: null, q: "" };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "descentCSS";
  css.textContent = [
    ".hlbar .hlnum{color:var(--mute)}",
    ".ld-who{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:4px 0 14px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}",
    ".ld-who b{font:600 17px 'Source Serif 4',Georgia,serif}",
    ".ld-who .lab{color:var(--mute);font-size:12.5px}",
    ".ld-who .btn{margin-left:auto;height:30px;padding:0 12px;font-size:13px}",
    ".ld-find{position:relative;margin:0 0 14px}",
    ".ld-find input{width:100%;height:40px;border:1px solid var(--line);border-radius:9px;padding:0 12px;background:var(--card);color:var(--ink);font:inherit}",
    ".ld-res{display:flex;flex-direction:column;gap:2px;margin-top:6px;max-height:220px;overflow:auto}",
    ".ld-res button{display:flex;justify-content:space-between;gap:10px;text-align:left;padding:7px 10px;border:0;border-radius:8px;background:none;color:var(--ink);font:inherit;cursor:pointer}",
    ".ld-res button:hover,.ld-res button:focus-visible{background:var(--sel)}.ld-res small{color:var(--mute)}",
    ".ld-gen{margin:10px 0 0}.ld-gen h4{margin:0 0 6px;font:600 12px Inter,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--mute)}",
    ".ld-chips{display:flex;flex-wrap:wrap;gap:6px}",
    ".ld-chips button{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:4px 12px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);font:500 13px Inter,system-ui,sans-serif;cursor:pointer}",
    ".ld-chips button:hover{border-color:color-mix(in srgb,var(--fern) 45%,var(--line))}",
    ".ld-chips button[aria-pressed=true]{background:var(--fern);border-color:var(--fern);color:var(--fernink)}",
    ".ld-chips .n{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:light-dark(#f5e3b8,#5a4a22);color:light-dark(#7a5a12,#f3d88f);font-size:11px;font-weight:600}",
    ".ld-chips button[aria-pressed=true] .n{background:var(--fernink);color:var(--fern)}",
    ".ld-sd{width:8px;height:8px;border-radius:50%;flex:none}",
    ".ld-only{margin:2px 0 4px;font-size:13px;color:var(--mute)}.ld-only label{display:inline-flex;align-items:center;gap:6px;cursor:pointer}",
    ".ld-routes{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}",
    ".ld-routes h3{margin:0 0 4px;font:600 18px 'Source Serif 4',Georgia,serif}",
    ".ld-routes>p{margin:0 0 10px;color:var(--mute);font-size:13.5px}",
    ".ld-r{display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-top:1px solid var(--line)}",
    ".ld-r:first-of-type{border-top:0}",
    ".ld-r .k{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:light-dark(#fdf0d2,#4a3d1d);color:light-dark(#8a5a00,#f3c76b);font:600 12px Inter,system-ui,sans-serif}",
    ".ld-chain{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 2px;font-size:13.5px;line-height:1.5}",
    ".ld-chain button{border:0;background:none;padding:0 2px;color:var(--ink);font:inherit;cursor:pointer;border-radius:4px}",
    ".ld-chain button:hover{color:var(--fern);text-decoration:underline}",
    ".ld-chain i{display:inline-block;font-style:normal;color:var(--mute);padding:0 3px}.ld-st{white-space:nowrap}.ld-rtl .ld-chain i{transform:scaleX(-1)}",
    ".ld-chain small{color:var(--mute);font-size:12px;margin-left:2px}",
    ".ld-r .btn{flex:none;height:30px;padding:0 10px;font-size:12.5px}",
    ".ld-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}",
    ".ld-empty{color:var(--mute);font-size:14px;margin:6px 0}",
    "@media(max-width:600px){.ld-r{flex-wrap:wrap}.ld-chain{flex-basis:calc(100% - 34px)}.ld-r .btn{margin-left:34px}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- family maths ---------- */
  /* every ancestor of id, with how many routes lead from them down to id and how many generations up they are */
  function ancestors(id) {
    var up = new Map(), stack = [id], seen = new Set([id]);
    while (stack.length) {
      var x = stack.pop();
      F.parents(x).forEach(function (q) { var p = F.P.get(q); if (!p || p.u) return; if (!seen.has(q)) { seen.add(q); stack.push(q); } });
    }
    seen.delete(id);
    var ways = new Map(), gens = new Map(), busy = new Set();
    function w(a) { /* routes from a down to id, through ancestors only */
      if (a === id) return 1;
      if (ways.has(a)) return ways.get(a);
      if (busy.has(a)) return 0; busy.add(a);
      var n = 0; F.children(a).forEach(function (c) { if (c === id || seen.has(c)) n += w(c); });
      busy.delete(a); ways.set(a, n); return n;
    }
    /* generations: nearest route */
    var q = [[id, 0]], g = new Map([[id, 0]]);
    while (q.length) { var it = q.shift(); F.parents(it[0]).forEach(function (p) { if (seen.has(p) && !g.has(p)) { g.set(p, it[1] + 1); q.push([p, it[1] + 1]); } }); }
    seen.forEach(function (a) { up.set(a, { n: w(a), g: g.get(a) || 1 }); });
    return up;
  }
  function routes(from, to) {
    var anc = ancestors(to), out = [], cap = false;
    function go(x, path) {
      if (out.length >= MAXR) { cap = true; return; }
      if (x === to) { out.push(path.slice()); return; }
      F.children(x).forEach(function (c) { if ((c === to || anc.has(c)) && path.indexOf(c) < 0) { path.push(c); go(c, path); path.pop(); } });
    }
    go(from, [from]);
    out.sort(function (a, b) { return a.length - b.length; });
    return { list: out, cap: cap };
  }
  function genWord(n) {
    if (n === 1) return T("Parents");
    if (n === 2) return T("Grandparents");
    if (n === 3) return T("Great-grandparents");
    return T("{0}× great-grandparents").replace("{0}", n - 2);
  }
  function name(id) { var p = F.P.get(id); return p ? F.label(p) : ""; }
  function lifeYears(p) {
    var b = String(p.b || "").match(/\d{4}/), d = String(p.dd || "").match(/\d{4}/);
    return b || d ? (b ? b[0] : "?") + (d ? "–" + d[0] : p.d ? "–?" : "") : "";
  }

  /* ---------- the dialog ---------- */
  function startFor(id) {
    var sel = F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : F.state.start;
    if (!id) return { to: sel, from: null };
    /* right-clicked an ancestor of the selected person (or of where the tree starts): routes from them down to that person */
    var base = [sel, F.state.start].filter(function (x) { return x && F.P.has(x) && x !== id; });
    for (var i = 0; i < base.length; i++) if (ancestors(base[i]).has(id)) return { to: base[i], from: id };
    return { to: id, from: null };
  }
  function open(id) {
    var s = startFor(id);
    cur = { to: s.to, from: s.from, q: "", pick: !s.to, only: false };
    F.openG(html(), true);
    var g = $("gmodal"); if (g) g.classList.add("ld-dlg");
    rtl();
    focusIn();
  }
  /* right-to-left languages: the arrows between names point the way the names run */
  function rtl() { var b = $("ldBox"); if (b && getComputedStyle(b).direction === "rtl") b.classList.add("ld-rtl"); }
  function focusIn() {
    var el = document.querySelector(".ld-find input") || document.querySelector(".ld-chips button[aria-pressed=true]") || document.querySelector(".ld-chips button");
    if (el) try { el.focus({ preventScroll: true }); } catch (e) {}
  }
  function redraw(keepFocus) {
    var box = $("ldBox"); if (!box) return;
    var a = document.activeElement, k = a && (a.dataset.ldfrom || (a.classList.contains("ld-q") ? "q" : ""));
    box.outerHTML = html();
    rtl();
    if (keepFocus && k === "q") { var i = document.querySelector(".ld-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    else if (k) { var b = document.querySelector('[data-ldfrom="' + k + '"]'); if (b) b.focus(); }
    else focusIn();
  }
  function html() {
    var h = '<div id="ldBox"><h2>Lines of descent</h2><p class="sub">Every route from an ancestor down to one person. When cousins married, there can be more than one.</p>';
    var to = cur.to && F.P.get(cur.to);
    if (!to || cur.pick) {
      h += '<div class="ld-find"><input class="ld-q" type="search" placeholder="Type a name" aria-label="Down to which person?" value="' + esc(cur.q) + '" autocomplete="off"><div class="ld-res">';
      var hits = cur.q.trim() ? F.findPeople(cur.q.trim()).slice(0, 30) : [];
      hits.forEach(function (p) { if (p.u || p.c) return; h += '<button type="button" data-ldto="' + esc(p.id) + '"><span data-i18n-skip>' + esc(F.label(p)) + '</span><small data-i18n-skip>' + esc(lifeYears(p)) + "</small></button>"; });
      h += "</div></div>";
      if (to) h += '<div class="ld-acts"><button class="btn" type="button" data-ldcancel="1">Cancel</button></div>';
      return h + "</div>";
    }
    h += '<div class="ld-who"><span class="lab">Down to</span><b data-i18n-skip>' + esc(F.label(to)) + '</b><button class="btn" type="button" data-ldchange="1">Change</button></div>';
    var anc = ancestors(cur.to);
    if (!anc.size) return h + '<p class="ld-empty">No parents are recorded for this person yet, so there are no lines of descent to show.</p></div>';
    var multi = 0; anc.forEach(function (v) { if (v.n > 1) multi++; });
    if (multi) h += '<div class="ld-only"><label><input type="checkbox" data-ldonly="1"' + (cur.only ? " checked" : "") + "> " + '<span>Only ancestors with more than one route</span> <span data-i18n-skip>(' + multi + ")</span></label></div>";
    var byG = new Map();
    anc.forEach(function (v, a) { if (cur.only && v.n < 2) return; if (!byG.has(v.g)) byG.set(v.g, []); byG.get(v.g).push(a); });
    Array.from(byG.keys()).sort(function (a, b) { return a - b; }).forEach(function (g) {
      var ids = byG.get(g).sort(function (a, b) { return name(a).localeCompare(name(b)); });
      h += '<div class="ld-gen"><h4>' + esc(genWord(g)) + '</h4><div class="ld-chips">' + ids.map(function (a) {
        var p = F.P.get(a), n = anc.get(a).n;
        return '<button type="button" data-ldfrom="' + esc(a) + '" aria-pressed="' + (cur.from === a) + '"><span class="ld-sd" style="background:' + F.tone(p) + '"></span><span data-i18n-skip>' + esc(F.label(p)) + "</span>" + (n > 1 ? '<span class="n" title="' + esc(T("{0} routes").replace("{0}", n)) + '" data-i18n-skip>' + n + "</span>" : "") + "</button>";
      }).join("") + "</div></div>";
    });
    if (cur.from && anc.has(cur.from)) h += routesHTML();
    else h += '<p class="ld-empty" style="margin-top:14px">Pick an ancestor to see the routes.</p>';
    return h + "</div>";
  }
  function routesHTML() {
    var R = routes(cur.from, cur.to), A = F.P.get(cur.from), B = F.P.get(cur.to), n = R.list.length;
    var h = '<div class="ld-routes"><h3><span data-i18n-skip>' + esc(F.label(A)) + "</span></h3><p>"
      + (n === 1 ? T("1 route down to {0}.") : T("{0} routes down to {1}.").replace("{0}", n + (R.cap ? "+" : ""))).replace(n === 1 ? "{0}" : "{1}", esc(F.label(B)))
      + (n > 1 ? " " + esc(T("This happens when cousins or other relatives married each other.")) : "") + "</p>";
    R.list.forEach(function (path, i) {
      h += '<div class="ld-r"><span class="k" data-i18n-skip>' + (i + 1) + '</span><div class="ld-chain">' + path.map(function (x, j) {
        var p = F.P.get(x);
        return '<span class="ld-st">' + (j ? "<i aria-hidden=\"true\">→</i>" : "") + '<button type="button" data-lddet="' + esc(x) + '" data-i18n-skip>' + esc(F.label(p)) + "</button></span>";
      }).join("") + '<small>' + esc(T("{0} generations").replace("{0}", path.length - 1)) + '</small></div>'
        + (n > 1 ? '<button class="btn" type="button" data-ldshow="' + i + '">Show this route</button>' : "") + "</div>";
    });
    h += '<div class="ld-acts"><button class="btn pri" type="button" data-ldshow="all">' + (n > 1 ? "Show all routes on the tree" : "Show on the tree") + "</button></div></div>";
    return h;
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("#ldB"))) { e.preventDefault(); open(null); return; }
    if ((b = t.closest("[data-ldopen]"))) { var id = b.dataset.ldopen; F.hideCtx && F.hideCtx(); open(id); return; }
    if (!t.closest("#ldBox")) return;
    if ((b = t.closest("[data-ldto]"))) { cur.to = b.dataset.ldto; cur.from = null; cur.pick = false; cur.q = ""; redraw(); return; }
    if (t.closest("[data-ldchange]")) { cur.pick = true; cur.q = ""; redraw(); return; }
    if (t.closest("[data-ldcancel]")) { cur.pick = false; redraw(); return; }
    if ((b = t.closest("[data-ldfrom]"))) { cur.from = cur.from === b.dataset.ldfrom ? null : b.dataset.ldfrom; redraw(); var r = document.querySelector(".ld-routes"); if (r) r.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    if ((b = t.closest("[data-lddet]"))) { F.closeG(); F.openDrawer(b.dataset.lddet); return; }
    if ((b = t.closest("[data-ldshow]"))) {
      var R = routes(cur.from, cur.to).list, k = b.dataset.ldshow;
      F.showPaths(k === "all" ? R : [R[+k]].filter(Boolean)); return;
    }
  });
  document.addEventListener("change", function (e) { if (e.target && e.target.dataset && e.target.dataset.ldonly) { cur.only = e.target.checked; redraw(); } });
  var qt = 0;
  document.addEventListener("input", function (e) {
    if (!e.target || !e.target.classList || !e.target.classList.contains("ld-q")) return;
    cur.q = e.target.value; clearTimeout(qt); qt = setTimeout(function () { redraw(true); }, 120);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target && e.target.classList && e.target.classList.contains("ld-q")) { var f = document.querySelector("[data-ldto]"); if (f) { e.preventDefault(); f.click(); } }
  });

  /* ---------- where it opens from ---------- */
  var ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="12" cy="20" r="2"/><path d="M11 5.7L7 10.4M13 5.7l4 4.7M7 13.7l4 4.6M17 13.7l-4 4.6"/></svg>';
  function addNav() {
    if ($("ldB")) return;
    var ex = $("extrasD"), box = ex && (ex.querySelector(":scope > .fr-slide") || ex);
    var rel = $("relB");
    if (!box && !rel) return;
    var b = document.createElement("button");
    b.className = "nav"; b.type = "button"; b.id = "ldB";
    b.innerHTML = ICON + "Lines of descent";
    if (rel && rel.parentNode) rel.parentNode.insertBefore(b, rel.nextSibling); else box.appendChild(b);
    if (ex && ex.hidden && !ex.classList.contains("fr-gone")) ex.hidden = false;
  }
  function ctxItem(m) {
    if (m.querySelector("[data-ldopen]")) return;
    var b0 = m.querySelector("[data-cid]"); if (!b0) return;
    var id = b0.dataset.cid, p = F.P.get(id); if (!p || p.c || p.u) return;
    if (!F.parents(id).length && !F.children(id).length) return;
    var b = document.createElement("button");
    b.type = "button"; b.setAttribute("role", "menuitem"); b.dataset.ldopen = id; b.textContent = "Lines of descent";
    var after = m.querySelector("[data-vtfocus]") || m.querySelector('[data-ctx="root"]') || m.querySelector('[data-ctx="up"]') || m.querySelector('[data-ctx="down"]') || m.querySelector('[data-ctx="details"]');
    if (after && after.parentNode === m) m.insertBefore(b, after.nextSibling); else m.appendChild(b);
  }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) {
      var n = ms[i].addedNodes[j]; if (n.nodeType !== 1) continue;
      if (n.id === "ctx") setTimeout(function () { var c = $("ctx"); if (c) ctxItem(c); }, 0);
    }
    if (!$("ldB")) addNav();
  }).observe(document.body, { childList: true, subtree: true });
  addNav();
})();
