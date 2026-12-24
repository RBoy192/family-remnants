/* Command palette, for familyremnants.com tree pages (loaded by siteTag in src/worker.js):
 * Ctrl+K (Windows, Linux) or Cmd+K (Mac, iPad with a keyboard) opens one box where you type a person's name or the name of any
 * page, tool or setting and press Enter. Arrow keys move, Esc closes. With nothing typed it offers what you used last.
 * The shortcut label follows the device (Cmd K on a Mac, Ctrl K elsewhere). A "Quick find" row under the sidebar search opens it
 * too, so touch screens can use it.
 * Pages and tools are not listed by hand: it reads the buttons in the left pane, so new add-ons show up by themselves.
 * People open the same way a search result does (F.select). No layout code changes.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPalette) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var MAC = /Mac|iP(hone|ad|od)/.test(navigator.platform || "") || /Mac OS X|iPhone|iPad/.test(navigator.userAgent || "");
  var KEYS = MAC ? ["⌘", "K"] : ["Ctrl", "K"];
  var RK = "family-archive-palette-recent";
  var st = { open: false, q: "", items: [], at: 0, from: null };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "paletteCSS";
  css.textContent = [
    ".kp-scrim{position:fixed;inset:0;z-index:210;background:rgb(10 14 20/.45);display:flex;justify-content:center;align-items:flex-start;padding:min(14vh,120px) 16px 16px}",
    ".kp-box{zoom:var(--uiz,1);width:min(620px,100%);max-height:min(560px,calc(100vh / var(--uiz,1) - 120px));display:flex;flex-direction:column;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 24px 70px rgb(10 14 20/.35);overflow:hidden;font-family:Inter,system-ui,sans-serif}",
    ".kp-top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line)}",
    ".kp-top svg{flex:none;color:var(--mute)}",
    ".kp-in{flex:1;min-width:0;border:0;outline:0;background:none;color:var(--ink);font:500 16px/1.3 Inter,system-ui,sans-serif;height:32px}",
    ".kp-in::placeholder{color:var(--mute)}",
    ".kp-k{flex:none;display:inline-flex;gap:3px}",
    "kbd.kp-kb{display:inline-block;min-width:20px;padding:2px 6px;border:1px solid var(--line);border-bottom-width:2px;border-radius:6px;background:var(--panel);color:var(--mute);font:600 11.5px/1.2 Inter,system-ui,sans-serif;text-align:center}",
    ".kp-list{overflow:auto;padding:6px;overscroll-behavior:contain}",
    ".kp-h{margin:8px 10px 4px;font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}",
    ".kp-it{display:flex;align-items:center;gap:10px;width:100%;min-height:42px;padding:6px 10px;border:0;border-radius:9px;background:none;color:var(--ink);font:inherit;text-align:start;cursor:pointer}",
    ".kp-it .kp-ic{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:7px;background:var(--panel);color:var(--mute)}",
    ".kp-it .kp-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}",
    ".kp-it .kp-n{font:500 15px/1.25 Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".kp-it.kp-p .kp-n{font-family:'Source Serif 4',Georgia,serif;font-size:16.5px}",
    ".kp-it .kp-s{color:var(--mute);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".kp-it .kp-r{flex:none;color:var(--mute);font-size:12px}",
    ".kp-it mark{background:none;color:var(--fern);font-weight:700}",
    ".kp-it[aria-selected=true]{background:var(--sel)}",
    ".kp-it[aria-selected=true] .kp-ic{background:var(--fern);color:var(--fernink)}",
    ".kp-none{padding:22px 14px;text-align:center;color:var(--mute);font-size:14px}",
    ".kp-foot{display:flex;flex-wrap:wrap;gap:6px 16px;padding:8px 14px;border-top:1px solid var(--line);background:var(--panel);color:var(--mute);font-size:12px}",
    ".kp-foot span{display:inline-flex;align-items:center;gap:5px}",
    ".kp-open{display:flex;align-items:center;gap:8px;width:calc(100% - 28px);margin:8px 14px 0;min-height:36px;padding:0 10px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--mute);font:500 13px Inter,system-ui,sans-serif;cursor:pointer;text-align:start}",
    ".kp-open:hover{border-color:color-mix(in srgb,var(--fern) 45%,var(--line));color:var(--ink)}",
    ".kp-open:focus-visible,.kp-it:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    ".kp-open span{flex:1}",
    "@media(max-width:600px){.kp-scrim{padding-top:8vh}.kp-foot .kp-hide{display:none}}",
    /* phones: the family sides get their colours (blue / ochre), like the cards on the tree */
    "@media(max-width:900px){.kp-h.kp-s-s,.kp-h.kp-s-z{display:flex;align-items:center;gap:7px}.kp-h.kp-s-s::before,.kp-h.kp-s-z::before{content:'';width:9px;height:9px;border-radius:3px;background:var(--sblue)}.kp-h.kp-s-z::before{background:var(--zochre)}.kp-h.kp-s-s{color:var(--sblue)}.kp-h.kp-s-z{color:var(--zochre)}.kp-it[data-side=s]{box-shadow:inset 3px 0 0 var(--sblue)}.kp-it[data-side=z]{box-shadow:inset 3px 0 0 var(--zochre)}.kp-it[data-side=s] .kp-ic{color:var(--sblue)}.kp-it[data-side=z] .kp-ic{color:var(--zochre)}.kp-it[data-side=s][aria-selected=true] .kp-ic{background:var(--sblue);color:var(--bg)}.kp-it[data-side=z][aria-selected=true] .kp-ic{background:var(--zochre);color:var(--bg)}}",
    "@media print{.kp-scrim,.kp-open{display:none}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- icons ---------- */
  var SV = function (d) { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var IC = {
    person: SV('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
    page: SV('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    gear: SV('<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2.1 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.7a7 7 0 0 0 2.1-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>'),
    search: SV('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    bolt: SV('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>')
  };

  /* ---------- what can be found ---------- */
  function people(q) {
    if (!q) return [];
    var out = [];
    try { out = F.findPeople(q).filter(function (p) { return p && !p.c && !p.u; }).slice(0, 8); } catch (e) {}
    return out.map(function (p) {
      var yrs = lifeYears(p), rel = "";
      try { rel = (F.whyHit && F.whyHit(p.id)) || F.relTo(p.id) || ""; } catch (e) {}
      return { kind: "p", key: "p:" + p.id, id: p.id, label: F.label(p), sub: rel, right: yrs, icon: IC.person, side: p.sd === "s" || p.sd === "z" ? p.sd : "b" };
    });
  }
  function lifeYears(p) {
    var b = String(p.b || "").match(/\d{4}/), d = String(p.dd || "").match(/\d{4}/);
    return b || d ? (b ? b[0] : "?") + (d ? "–" + d[0] : p.d ? "–?" : "") : "";
  }
  /* pages and tools = the buttons in the left pane, read when the palette opens */
  function pageItems() {
    var seen = {}, out = [], side = document.querySelector(".side");
    if (!side) return out;
    side.querySelectorAll("button").forEach(function (b) {
      if (b.closest("[hidden]") || b.classList.contains("kp-open") || b.id === "sclose" || b.id === "spin" || b.id === "q") return;
      if (!(b.classList.contains("nav") || b.dataset.page || /^(?:[a-z]+B)$/.test(b.id || ""))) return;
      if (b.dataset.settab || b.closest("#hits")) return;
      var label = (b.getAttribute("aria-label") || b.textContent || "").replace(/\s+/g, " ").trim();
      if (!label || label.length > 48 || seen[label.toLowerCase()]) return;
      seen[label.toLowerCase()] = 1;
      out.push({ kind: "c", key: "c:" + label, label: label, icon: IC.page, run: function () { b.click(); if (window.__frGo) window.__frGo(b); } });
    });
    return out;
  }
  function setItems() {
    var tabs = [["look", "Appearance"], ["tree", "Tree"], ["a11y", "Accessibility"], ["gen", "General"]];
    var out = tabs.map(function (t) {
      return { kind: "c", key: "c:Settings: " + t[1], label: T("Settings") + ": " + T(t[1]), icon: IC.gear, run: function () { F.openSettings(t[0], "#sett-" + t[0]); } };
    });
    var lp = $("a11yL");
    if (lp) out.push({ kind: "c", key: "c:Large print", label: T(lp.checked ? "Turn large print off" : "Turn large print on"), sub: T("Settings > Accessibility"), icon: IC.bolt, run: function () { lp.checked = !lp.checked; lp.dispatchEvent(new Event("change", { bubbles: true })); } });
    var hc = $("a11yH");
    if (hc) out.push({ kind: "c", key: "c:High contrast", label: T(hc.checked ? "Turn high contrast off" : "Turn high contrast on"), sub: T("Settings > Accessibility"), icon: IC.bolt, run: function () { hc.checked = !hc.checked; hc.dispatchEvent(new Event("change", { bubbles: true })); } });
    var mg = $("modeB");
    if (mg) out.push({ kind: "c", key: "c:Light or dark", label: T("Switch between light and dark"), icon: IC.bolt, run: function () { mg.click(); } });
    return out;
  }
  function commands() { return pageItems().concat(setItems()); }

  /* ---------- matching ---------- */
  function score(label, q) {
    var l = label.toLowerCase();
    if (l === q) return 100;
    if (l.indexOf(q) === 0) return 90;
    var i = l.indexOf(" " + q); if (i >= 0) return 80 - Math.min(i, 20) / 4;
    i = l.indexOf(q); if (i >= 0) return 60 - Math.min(i, 30) / 4;
    /* every typed word appears somewhere */
    var ws = q.split(/\s+/).filter(Boolean);
    if (ws.length > 1 && ws.every(function (w) { return l.indexOf(w) >= 0; })) return 45;
    /* letters in order ("lns" finds "Lines of descent") */
    var j = 0; for (var k = 0; k < l.length && j < q.length; k++) if (l[k] === q[j]) j++;
    return j === q.length && q.length >= 4 ? 20 : 0;
  }
  /* phones: results grouped by side of the family, and the last few searches */
  var PH = window.matchMedia ? window.matchMedia("(max-width:900px)") : { matches: false };
  var QK = "family-archive-palette-queries";
  function recentQ() { try { var r = JSON.parse(localStorage.getItem(QK) || "[]"); return Array.isArray(r) ? r.filter(function (x) { return typeof x === "string" && x; }).slice(0, 5) : []; } catch (e) { return []; } }
  function rememberQ(q) { q = String(q || "").trim(); if (q.length < 2) return; try { var r = recentQ().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); }); r.unshift(q); localStorage.setItem(QK, JSON.stringify(r.slice(0, 5))); } catch (e) {} }
  function sideName(k) {
    var S = F.state && F.P.get(F.state.start), Z = F.state && F.P.get(F.state.wife), p = k === "s" ? S : Z;
    var f = p && !p.u ? (F.givenOf ? F.givenOf(p) : F.label(p).split(" ")[0]) : "";
    if (k === "s") return !f || f === "Your" ? T("Your side") : f + "\u2019s side";
    return f ? f + "\u2019s side" : T("Partner's side");
  }
  function bySide(ppl) {
    var g = { s: [], z: [], b: [] }; ppl.forEach(function (x) { g[x.side || "b"].push(x); });
    var kinds = ["s", "z", "b"].filter(function (k) { return g[k].length; });
    if (kinds.length < 2) return [[T("People"), ppl]];
    return kinds.map(function (k) { return [k === "b" ? T("Both sides") : sideName(k), g[k], k]; });
  }
  function recent() { try { var r = JSON.parse(localStorage.getItem(RK) || "[]"); return Array.isArray(r) ? r.filter(function (x) { return typeof x === "string"; }).slice(0, 6) : []; } catch (e) { return []; } }
  function remember(key) {
    try { var r = recent().filter(function (x) { return x !== key; }); r.unshift(key); localStorage.setItem(RK, JSON.stringify(r.slice(0, 6))); } catch (e) {}
  }
  function build() {
    var q = st.q.trim().toLowerCase(), cmds = commands(), groups = [];
    if (!q) {
      var rk = recent(), rec = [];
      rk.forEach(function (k) {
        if (k.indexOf("p:") === 0) { var p = F.P.get(k.slice(2)); if (p && !p.c && !p.u) rec.push({ kind: "p", key: k, id: p.id, label: F.label(p), sub: "", right: lifeYears(p), icon: IC.person }); }
        else { var c = cmds.filter(function (x) { return x.key === k; })[0]; if (c) rec.push(c); }
      });
      var rq = PH.matches ? recentQ() : [];
      if (rq.length) groups.push([T("Recent searches"), rq.map(function (x) { return { kind: "q", key: "q:" + x, label: x, icon: IC.search }; }).concat([{ kind: "qc", key: "qc", label: T("Clear recent searches"), icon: IC.bolt }])]);
      if (rec.length) groups.push([T("Recent"), rec]);
      var first = cmds.filter(function (c) { return c.icon === IC.page; }).slice(0, 8);
      groups.push([T("Pages and tools"), first]);
      groups.push([T("Settings"), cmds.filter(function (c) { return c.icon !== IC.page; }).slice(0, 5)]);
    } else {
      var ppl = people(q);
      var hits = cmds.map(function (c) { return { c: c, s: score(c.label, q) }; }).filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s; }).slice(0, 8).map(function (x) { return x.c; });
      /* a clear command match goes first; otherwise people do */
      var top = hits.length && score(hits[0].label, q) >= 80;
      var pg = ppl.length ? (PH.matches ? bySide(ppl) : [[T("People"), ppl]]) : [];
      if (top) { groups.push([T("Pages and tools"), hits]); pg.forEach(function (g) { groups.push(g); }); }
      else { pg.forEach(function (g) { groups.push(g); }); if (hits.length) groups.push([T("Pages and tools"), hits]); }
    }
    st.groups = groups.filter(function (g) { return g[1].length; });
    st.items = []; st.groups.forEach(function (g) { g[1].forEach(function (x) { st.items.push(x); }); });
    if (st.at >= st.items.length) st.at = Math.max(0, st.items.length - 1);
  }
  function mark(label, q) {
    if (!q) return esc(label);
    var i = label.toLowerCase().indexOf(q.trim().toLowerCase());
    return i < 0 ? esc(label) : esc(label.slice(0, i)) + "<mark>" + esc(label.slice(i, i + q.trim().length)) + "</mark>" + esc(label.slice(i + q.trim().length));
  }

  /* ---------- the box ---------- */
  function kbd(keys) { return keys.map(function (k) { return '<kbd class="kp-kb">' + esc(k) + "</kbd>"; }).join(""); }
  function listHTML() {
    if (!st.items.length) return '<div class="kp-none" role="status">' + esc(T("Nothing matches. Try part of a name, or a word like timeline, map or settings.")) + "</div>";
    var h = "", n = 0;
    st.groups.forEach(function (g) {
      h += '<div class="kp-h' + (g[2] ? " kp-s-" + g[2] : "") + '" role="presentation">' + esc(g[0]) + "</div>";
      g[1].forEach(function (it) {
        h += '<button type="button" class="kp-it' + (it.kind === "p" ? " kp-p" : "") + '" role="option" id="kp-o' + n + '" data-kpi="' + n + '"' + (it.side ? ' data-side="' + it.side + '"' : "") + ' aria-selected="' + (n === st.at) + '" tabindex="-1">'
          + '<span class="kp-ic">' + it.icon + "</span><span class=\"kp-t\"><span class=\"kp-n\"" + (it.kind === "p" ? " data-i18n-skip" : "") + ">" + mark(it.label, st.q) + "</span>"
          + (it.sub ? '<span class="kp-s"' + (it.kind === "p" ? " data-i18n-skip" : "") + ">" + esc(it.sub) + "</span>" : "") + "</span>"
          + (it.right ? '<span class="kp-r" data-i18n-skip>' + esc(it.right) + "</span>" : "") + "</button>";
        n++;
      });
    });
    return h;
  }
  function paint(keepScroll) {
    var l = $("kpList"); if (!l) return;
    var top = l.scrollTop; build(); l.innerHTML = listHTML();
    var inp = $("kpIn"); if (inp) inp.setAttribute("aria-activedescendant", st.items.length ? "kp-o" + st.at : "");
    if (keepScroll) l.scrollTop = top;
    var cur = $("kp-o" + st.at); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }
  function open() {
    if (st.open) { var i = $("kpIn"); if (i) i.focus(); return; }
    /* if the only thing open is the side menu on a phone, it can stay: the palette sits above it */
    st = { open: true, q: "", items: [], at: 0, from: document.activeElement };
    var d = document.createElement("div");
    d.className = "kp-scrim"; d.id = "kpScrim";
    d.innerHTML = '<div class="kp-box" role="dialog" aria-modal="true" aria-label="' + esc(T("Quick find and commands")) + '">'
      + '<div class="kp-top">' + SV('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')
      + '<input id="kpIn" class="kp-in" type="text" role="combobox" aria-expanded="true" aria-controls="kpList" aria-autocomplete="list" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="' + esc(T("Find a person, page, tool or setting")) + '" aria-label="' + esc(T("Find a person, page, tool or setting")) + '">'
      + '<span class="kp-k nokeys-h" aria-hidden="true">' + kbd(["Esc"]) + "</span></div>"
      + '<div class="kp-list" id="kpList" role="listbox" aria-label="' + esc(T("Results")) + '"></div>'
      + '<div class="kp-foot nokeys-h" aria-hidden="true"><span>' + kbd(["↑", "↓"]) + " " + esc(T("Move")) + "</span><span>" + kbd(["↵"]) + " " + esc(T("Open")) + '</span><span class="kp-hide">' + kbd(KEYS) + " " + esc(T("Open this any time")) + "</span></div></div>";
    document.body.appendChild(d);
    paint();
    var inp = $("kpIn"); inp.focus();
  }
  function close(restore) {
    var d = $("kpScrim"); if (d) d.remove();
    var from = st.from; st.open = false;
    if (restore !== false && from && from.focus && document.contains(from)) { try { from.focus({ preventScroll: true }); } catch (e) {} }
  }
  function run(it) {
    if (!it) return;
    if (it.kind === "qc") { try { localStorage.removeItem(QK); } catch (e) {} paint(); return; }
    if (it.kind === "q") { st.q = it.label; st.at = 0; var qi = $("kpIn"); if (qi) { qi.value = it.label; qi.focus(); } paint(); return; }
    if (PH.matches) rememberQ(st.q);
    remember(it.key);
    close(false);
    /* let the box leave before the page changes underneath */
    setTimeout(function () {
      if (it.kind === "p") {
        if (!F.P.has(it.id)) return;
        var go = document.createElement("button"); go.type = "button"; go.dataset.go = it.id; go.hidden = true;
        document.body.appendChild(go);
        try { go.click(); } finally { go.remove(); }
        try { F.openDrawer && F.openDrawer(it.id); } catch (e) {}
        if (window.__frGo) window.__frGo('#world .box[data-id="' + (window.CSS && CSS.escape ? CSS.escape(it.id) : it.id) + '"]:not(.ghost)', 0, 0, true);
      } else if (it.run) it.run();
    }, 0);
  }

  /* ---------- events ---------- */
  document.addEventListener("keydown", function (e) {
    var k = (e.key || "").toLowerCase();
    if ((MAC ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey && k === "k") {
      /* Cmd+K on a Mac, Ctrl+K elsewhere (Ctrl+K on a Mac is the text "kill line" key, so it is left alone) */
      e.preventDefault(); e.stopPropagation();
      if (st.open) close(); else open();
      return;
    }
    if (!st.open) return;
    if (k === "escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    var n = st.items.length;
    if (k === "arrowdown" || (e.ctrlKey && k === "n")) { e.preventDefault(); if (n) { st.at = (st.at + 1) % n; paint(true); mv(); } }
    else if (k === "arrowup" || (e.ctrlKey && k === "p")) { e.preventDefault(); if (n) { st.at = (st.at - 1 + n) % n; paint(true); mv(); } }
    else if (k === "home" && e.target && e.target.id !== "kpIn") { e.preventDefault(); st.at = 0; paint(true); }
    else if (k === "enter" && e.target && (e.target.id === "kpIn" || e.target.classList.contains("kp-it"))) { e.preventDefault(); run(st.items[st.at]); }
    else if (k === "tab") { e.preventDefault(); var i = $("kpIn"); if (i) i.focus(); }
  }, true);
  function mv() { var i = $("kpIn"); if (i) i.setAttribute("aria-activedescendant", "kp-o" + st.at); }
  document.addEventListener("input", function (e) {
    if (!st.open || !e.target || e.target.id !== "kpIn") return;
    st.q = e.target.value; st.at = 0; paint();
  });
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b;
    if (t.closest(".kp-open")) { e.preventDefault(); e.stopPropagation(); open(); return; }
    if (!st.open) return;
    if ((b = t.closest("[data-kpi]"))) { e.preventDefault(); run(st.items[+b.dataset.kpi]); return; }
    if (t.id === "kpScrim") close();
  }, true);
  document.addEventListener("mousemove", function (e) {
    if (!st.open || !e.target || !e.target.closest) return;
    var b = e.target.closest("[data-kpi]"); if (!b || +b.dataset.kpi === st.at) return;
    var old = $("kp-o" + st.at); if (old) old.setAttribute("aria-selected", "false");
    st.at = +b.dataset.kpi; b.setAttribute("aria-selected", "true"); mv();
  });

  /* ---------- the "Quick find" row under the sidebar search ---------- */
  function addRow() {
    if (document.querySelector(".kp-open")) return;
    var s = document.querySelector(".side .search"); if (!s || !s.parentNode) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "kp-open"; b.id = "kpB";
    b.setAttribute("aria-keyshortcuts", MAC ? "Meta+K" : "Control+K");
    b.innerHTML = SV('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>') + "<span>" + esc(T("Quick find")) + "</span>" + kbd(KEYS);
    s.parentNode.insertBefore(b, s.nextSibling);
  }
  addRow();
  new MutationObserver(function () { if (!document.querySelector(".kp-open")) addRow(); }).observe(document.body, { childList: true, subtree: true });
  window.__frPalette = { open: open, close: close, keys: KEYS.join(" ") };
})();
