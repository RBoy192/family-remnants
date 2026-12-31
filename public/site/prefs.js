/* Everyday preferences for familyremnants.com, the apps and /start (loaded by siteTag in src/worker.js, before the other add-ons).
 * Ten settings, kept on this device (localStorage "family-archive-prefs"), each with its own Reset in Settings:
 *   1 Start-up view        General     usual / me / last person viewed / a saved view         (startApply)
 *   2 Date format          Tree        8 November 1987, 8 Nov 1987, 08/11/1987, 11/08/1987, 1987-11-08  (date)
 *   3 Name on cards        Tree        full / first name only / with nickname                    (cardName)
 *   4 Sound and vibration  General     vibration on/off (wraps navigator.vibrate), tap sounds
 *   5 Deleting             General     Delete key: Undo countdown (usual) or ask first          (confirmDel)
 *   6 New people           General     family name to start with, side                          (side, prefill)
 *   7 Living people        General     show everything / year only / hide birth dates + exports default   (date, hideAge)
 *   8 Lite mode            Appearance  html.lite + key "family-archive-lite": no shadows, fades or card photos
 *   9 Notifications        General     owners: off / pop-up / pop-up and email for notes, suggestions, edits (server: src/notify.js)
 *  10 Backup reminder      General     a gentle nudge about once a month to download a backup
 * The tree page (page/tree.js, built into public/site/tree.js) asks window.__frPrefs for the pieces it draws: dsp(), agHide(),
 * cardName(), quickDelete() and the new-person side. Everything else (the Settings sections, the start-up jump, the nudges)
 * is added from here, so both index.html files stay in step.
 */
(function () {
  "use strict";
  if (window.__frPrefs) return;
  var KEY = "family-archive-prefs", LITE = "family-archive-lite";
  var S = window.__SITE || {};
  var DEF = { sv: "default", sview: "", df: "long", nm: "full", vib: 1, tap: 0, cdel: "undo", sur: "", side: "", lv: "show", lvx: 0, bk: 1 };
  var P = load();
  function load() {
    var o = {};
    try { o = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { o = {}; }
    var r = {};
    for (var k in DEF) r[k] = k in o && typeof o[k] === typeof DEF[k] ? o[k] : DEF[k];
    if (r.sv === "tree") r.sv = "default"; /* "Straight to the tree" and "As usual" are now the same thing */
    return r;
  }
  function save() {
    var o = {};
    for (var k in DEF) if (P[k] !== DEF[k]) o[k] = P[k];
    try { if (Object.keys(o).length) localStorage.setItem(KEY, JSON.stringify(o)); else localStorage.removeItem(KEY); } catch (e) {}
  }
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var F = function () { return window.__fr || null; };
  var BASE = S.base || location.pathname || "local";

  /* ---------- 8. Lite mode (the same switch the speed work uses: key family-archive-lite, class lite on <html>) ---------- */
  function liteOn() { try { return localStorage.getItem(LITE) === "1"; } catch (e) { return false; } }
  function liteAuto() { try { return localStorage.getItem(LITE + "-auto") === "1"; } catch (e) { return false; } }
  function setLite(on, auto) {
    try {
      if (on) localStorage.setItem(LITE, "1"); else localStorage.removeItem(LITE);
      // a choice made in Settings is final: the slow-device check below never overrides it
      if (auto) localStorage.setItem(LITE + "-auto", "1"); else { localStorage.setItem(LITE + "-set", "1"); localStorage.removeItem(LITE + "-auto"); }
    } catch (e) {}
    document.documentElement.classList.toggle("lite", !!on);
  }
  /* Slow-device check, once per device and only if nobody has chosen yet: little memory, two or fewer cores, Save-Data,
     or a quick sum that takes far longer than on a normal phone. A weak device starts in Lite mode; Settings can turn it off. */
  function slowDevice() {
    try {
      var n = navigator, c = n.connection || {};
      if (n.deviceMemory && n.deviceMemory <= 2) return true;
      if (n.hardwareConcurrency && n.hardwareConcurrency <= 2) return true;
      if (c.saveData) return true;
      var t = performance.now(), x = 0; for (var i = 0; i < 3e6; i++) x += Math.sqrt(i);
      return performance.now() - t > 150 && x > 0;
    } catch (e) { return false; }
  }
  try { if (!localStorage.getItem(LITE + "-set") && !localStorage.getItem(LITE + "-checked")) { localStorage.setItem(LITE + "-checked", "1"); if (slowDevice()) setLite(true, true); } } catch (e) {}
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "prefsCSS";
  css.textContent = [
    "html.lite *,html.lite *::before,html.lite *::after{box-shadow:none!important;text-shadow:none!important;transition:none!important;animation:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;filter:none!important;will-change:auto!important;scroll-behavior:auto!important}",
    "html.lite .box .pic{display:none!important}",
    "html.lite .box.on{outline:2px solid var(--fern)!important;outline-offset:-2px}",
    "html.lite #modal,html.lite #gmodal{border:1px solid var(--line)}",
    /* Settings sections added here */
    "#modal .pfx{display:grid;gap:6px;margin-top:8px}#modal .pfx label.pfl{display:grid;gap:4px;font-size:13px;color:var(--mute)}",
    "#modal .pfx input[type=text],#modal .pfx select{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:9px;padding:8px 10px;min-height:38px}",
    "#modal .seg.pf2{grid-template-columns:repeat(2,minmax(0,1fr))}#modal .seg.pf3{grid-template-columns:repeat(3,minmax(0,1fr))}",
    "#modal .seg.pf2 button,#modal .seg.pf3 button{height:auto;min-height:40px;padding:6px 8px;line-height:1.25}",
    "#modal .pfn{font-size:12.5px;color:var(--mute);margin:6px 0 0}",
    "#modal .pfk{display:grid;gap:4px;margin-top:8px}#modal .pfk>div{font-size:13px;color:var(--mute)}",
    /* the nudges (backup reminder, waiting suggestions) */
    ".fr-pfb{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9000;max-width:min(520px,calc(100vw - 24px));background:var(--card,#fff);color:var(--ink,#1b1d1a);border:1px solid var(--line,#d9d2c0);border-left:4px solid var(--fern,#2f5a46);border-radius:12px;box-shadow:0 8px 28px rgb(0 0 0/.18);padding:12px 14px;font:14px/1.4 Inter,system-ui,sans-serif}",
    ".fr-pfb p{margin:0 0 9px}.fr-pfb .r{display:flex;flex-wrap:wrap;gap:8px}",
    ".fr-pfb button{font:inherit;font-size:13px;border-radius:9px;border:1px solid var(--line,#d9d2c0);background:none;color:inherit;padding:6px 12px;cursor:pointer}",
    ".fr-pfb button.go{background:var(--fern,#2f5a46);border-color:var(--fern,#2f5a46);color:#fff}"
  ].join("\n");
  (document.head || document.documentElement).appendChild(css);
  if (liteOn()) document.documentElement.classList.add("lite");

  /* ---------- 4. Vibration and tap sounds ---------- */
  try {
    if (navigator.vibrate) {
      var vib0 = navigator.vibrate.bind(navigator);
      navigator.vibrate = function (p) { return P.vib === 0 ? false : vib0(p); };
    }
  } catch (e) {}
  var ac = null;
  function tick() {
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      ac = ac || new C(); if (ac.state === "suspended") ac.resume();
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = "sine"; o.frequency.value = 760;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.08);
    } catch (e) {}
  }
  document.addEventListener("click", function (e) {
    if (P.tap && e.isTrusted && e.target && e.target.closest && e.target.closest("button,.btn,[role=button],[role=tab],[role=menuitem],.box,a[href],label")) tick();
  }, true);

  /* ---------- 2 and 7. Dates ---------- */
  var MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DRE = /(?:(\d{1,2}) )?(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/g;
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function fmtOne(d, m, y, f) {
    d = +d || 0;
    switch (f) {
      case "short": return (d ? d + " " : "") + MN[m].slice(0, 3) + " " + y;
      case "dmy": return (d ? two(d) + "/" : "") + two(m + 1) + "/" + y;
      case "mdy": return two(m + 1) + "/" + (d ? two(d) + "/" : "") + y;
      case "iso": return y + "-" + two(m + 1) + (d ? "-" + two(d) : "");
    }
    return (d ? d + " " : "") + MN[m] + " " + y;
  }
  function sample(f) { return fmtOne(8, 10, 1987, f); }
  function living(p) { var X = F(); try { return !!(p && X && X.isLiving && X.isLiving(p)); } catch (e) { return false; } }
  function date(s, p, w) {
    if (!s) return s;
    s = String(s);
    if (w === "b" && P.lv !== "show" && living(p)) return P.lv === "hide" ? "" : (s.match(/\d{4}/) || [""])[0];
    if (P.df === "long") return s;
    return s.replace(DRE, function (all, d, mn, y) { return fmtOne(d, MN.indexOf(mn), y, P.df); });
  }
  function hideAge(p) { return P.lv === "hide" && living(p); }

  /* ---------- 3. Names on cards ---------- */
  function cardName(p, l) {
    if (P.nm === "full" || !p || p.u || p.c) return l;
    var X = F(); if (!X) return l;
    var g = "";
    try { g = String(X.givenOf(p) || "").split(" ")[0]; } catch (e) {}
    if (!g) return l;
    if (P.nm === "first") return g;
    if (!p.k) return l;
    var at = l.indexOf(g); if (at < 0) return l + " \u201c" + p.k + "\u201d";
    return l.slice(0, at + g.length) + " \u201c" + p.k + "\u201d" + l.slice(at + g.length);
  }

  function redraw() { var X = F(); if (!X) return; try { X.redrawTree(); } catch (e) {} try { if (X.ui && X.ui.page && X.ui.page !== "tree") X.render(false); } catch (e) {} }

  window.__frPrefs = {
    date: date, hideAge: hideAge, cardName: cardName,
    confirmDel: function () { return P.cdel === "confirm"; },
    side: function () { return P.side; },
    /* the Side menu tick list (Settings > General), for Easy mode: sideHide() reads the hidden keys, sideHide(list) replaces them */
    sideHide: function (a) { if (Array.isArray(a)) { shSet(a); shApply(); rebuild("sm"); } return shGet(); },
    get: function () { return JSON.parse(JSON.stringify(P)); }
  };

  /* ---------- the rest waits for the page ---------- */
  function ready(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }

  /* ---------- 1. Start-up view ---------- */
  var LASTK = "family-archive-lastp:" + BASE;
  function rememberLast() {
    var X = F(); if (!X || !X.ui || !X.ui.sel || !X.P.has(X.ui.sel)) return;
    try { localStorage.setItem(LASTK, X.ui.sel); } catch (e) {}
  }
  function savedViews() { try { var v = JSON.parse(localStorage.getItem("family-archive-views:" + BASE) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function meId() {
    var X = F(); if (!X) return null;
    if (S.me && X.P.has(S.me)) return S.me;
    var nm = ""; try { nm = (localStorage.getItem("family-archive-name") || "").trim().toLowerCase(); } catch (e) {}
    if (nm) { var hit = null; X.state.people.forEach(function (p) { if (!hit && !p.u && !p.c && String(p.n || "").trim().toLowerCase() === nm) hit = p.id; }); if (hit) return hit; }
    return null;
  }
  function showPerson(id, v) {
    var X = F(), ui = X.ui;
    ui.page = "tree"; ui.root = id; ui.sel = id;
    if (v) { if (v.v) X.setVIEW(v.v); X.setExpanded((v.exp || []).filter(function (x) { return X.P.has(x); })); }
    X.render(false);
    try { X.panTo(id); } catch (e) {}
  }
  function startApply() {
    var X = F(); if (!X || !X.ui || P.sv === "tree" || P.sv === "default") return;
    if (S.mode === "view" || S.mode === "edit") return; /* a link starts where its owner chose */
    try { var nav = performance.getEntriesByType("navigation")[0]; if (nav && (nav.type === "reload" || nav.type === "back_forward")) return; } catch (e) {}
    if (P.sv === "default") return; /* the family tree is the default opening spot */
    var id = null, v = null;
    if (P.sv === "me") id = meId();
    else if (P.sv === "last") { try { id = localStorage.getItem(LASTK); } catch (e) {} }
    else if (P.sv === "view") {
      var list = savedViews(); v = list.filter(function (x) { return x.n === P.sview; })[0];
      if (v) id = v.sel && X.P.has(v.sel) ? v.sel : v.root;
    }
    if (!id || !X.P.has(id)) return;
    showPerson(id, v && X.P.has(v.root) ? Object.assign({}, v, {}) : null);
    if (v && X.P.has(v.root)) { X.ui.root = v.root; X.ui.sel = v.sel && X.P.has(v.sel) ? v.sel : null; X.render(false); try { X.panTo(X.ui.sel || X.ui.root); } catch (e) {} }
  }

  /* ---------- 6. A family name to start with ---------- */
  document.addEventListener("focusin", function (e) {
    var i = e.target;
    if (!P.sur || !i || i.name !== "n" || !i.form || i.form.dataset.form !== "add" || i.value) return;
    i.value = " " + P.sur;
    try { i.setSelectionRange(0, 0); } catch (x) {}
  });
  document.addEventListener("focusout", function (e) {
    var i = e.target;
    if (P.sur && i && i.name === "n" && i.form && i.form.dataset.form === "add" && i.value.trim() === P.sur) i.value = "";
  });

  /* ---------- nudges ---------- */
  function nudge(id, text, buttons) {
    var old = $(id); if (old) old.remove();
    var d = document.createElement("div");
    d.className = "fr-pfb"; d.id = id; d.setAttribute("role", "status");
    var p = document.createElement("p"); p.textContent = T(text); d.appendChild(p);
    var r = document.createElement("div"); r.className = "r"; d.appendChild(r);
    buttons.forEach(function (b) {
      var x = document.createElement("button"); x.type = "button"; x.textContent = T(b[0]); if (b[2]) x.className = "go";
      x.addEventListener("click", function () { d.remove(); try { b[1](); } catch (e) {} });
      r.appendChild(x);
    });
    document.body.appendChild(d);
  }

  /* 10. Backup reminder */
  var BKK = "family-archive-bk:" + BASE, DAY = 86400000;
  function bkGet() { try { return JSON.parse(localStorage.getItem(BKK) || "{}") || {}; } catch (e) { return {}; } }
  function bkSet(o) { try { localStorage.setItem(BKK, JSON.stringify(o)); } catch (e) {} }
  function bkMark() { var o = bkGet(); o.last = Date.now(); delete o.snooze; bkSet(o); }
  /* every way to take a copy out of the site: [button id in the page, label, how to use it] */
  var BKF = [
    ["expJ", "Full backup", "Keeps everything exactly, including notes and stories. Keep it somewhere safe. To restore it later, open More > Import or export > Choose a file."],
    ["expG", "GEDCOM", "The standard family-tree file. Opens in Ancestry, FamilySearch, MyHeritage and Gramps. It downloads as a .zip: open it and use the .ged file inside."],
    ["expG7", "GEDCOM 7", "The newer GEDCOM version. Choose this one only if a site asks for GEDCOM 7, otherwise use GEDCOM."],
    ["expC", "Spreadsheet", "One row per person. Opens in Excel or Google Sheets, good for sorting and sharing a list."],
    ["expT", "Text list", "A plain, easy-to-read list of everyone. Opens in any notes app, or print it."],
    ["expP", "Picture", "An image of the tree as it looks on screen now. Good for sending in a message."],
    ["expR", "Print or PDF", "The tree on screen, ready to print. In the print window choose Save as PDF to keep a PDF."],
    ["bookB", "Family book", "A printable book with a page for each person. Pick who is in it, preview it, then print or choose Save as PDF."]
  ];
  function backupNow() { var b = $("expJ"); if (b) b.click(); bkMark(); }
  function bkCheck() {
    if (!P.bk || S.mode === "view" || S.offline) return;
    var o = bkGet(), now = Date.now();
    if (!o.last) { o.last = now; bkSet(o); return; } /* the first month starts when it is turned on */
    if (now - o.last < 30 * DAY || (o.snooze && now < o.snooze)) return;
    nudge("pfBk", "It has been about a month since you saved a backup to this device. A copy takes a few seconds.", [
      ["Download a backup", backupNow, 1],
      ["Remind me in a week", function () { var q = bkGet(); q.snooze = Date.now() + 7 * DAY; bkSet(q); }],
      ["Turn off", function () { P.bk = 0; save(); }]
    ]);
  }
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("#expJ") || t.closest('a[download][href*="/api/backups/"]')) bkMark();
  }, true);

  /* 9. Notifications: a pop-up when notes or suggestions are waiting (owners) */
  function owner() { return !!(S.user && (S.mode === "owner" || S.coOwner || S.role === "owner") && S.base); }
  function nf() { var n = S.user && S.user.notify; return { c: (n && n.c) || "app", r: (n && n.r) || "app", e: (n && n.e) || "off" }; }
  function getJ(path) { return fetch(S.base + path, { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function noteCheck() {
    if (!owner()) return;
    var n = nf(), last = 0, K = "family-archive-notified:" + BASE;
    try { last = +localStorage.getItem(K) || 0; } catch (e) {}
    if (Date.now() - last < 6 * 3600000) return;
    Promise.all([n.r !== "off" ? getJ("/api/requests") : null, n.c !== "off" ? getJ("/api/comments") : null]).then(function (a) {
      var rq = a[0] && Array.isArray(a[0].requests) ? a[0].requests.filter(function (q) { return q.status === "open"; }).length : 0;
      var cm = a[1] && Array.isArray(a[1].comments) ? a[1].comments.filter(function (c) { return !c.done; }).length : 0;
      if (!rq && !cm) return;
      try { localStorage.setItem(K, String(Date.now())); } catch (e) {}
      var btn = [];
      if (rq && $("rqB")) btn.push(["See suggestions", function () { $("rqB").click(); }, 1]);
      if (cm && $("cmB")) btn.push([rq ? "See comments" : "See comments", function () { $("cmB").click(); }, !rq]);
      btn.push(["Not now", function () {}]);
      nudge("pfNote", rq && cm ? "Suggested changes waiting for you: " + rq + ". Open comments: " + cm : rq ? "Suggested changes waiting for you: " + rq : "Open comments waiting for you: " + cm, btn);
    });
  }

  /* ---------- the Settings sections ---------- */
  function seg(k, cls, opts, cur, label) {
    return '<div class="seg ' + cls + '" role="group" aria-label="' + esc(T(label)) + '">' + opts.map(function (o) {
      return '<button type="button" data-pp="' + k + ":" + esc(o[0]) + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + (o[2] ? esc(o[1]) : esc(T(o[1]))) + "</button>";
    }).join("") + "</div>";
  }
  function chk(id, title, small, on) {
    return '<label class="stp" style="cursor:pointer"><div>' + esc(T(title)) + (small ? "<small>" + esc(T(small)) + "</small>" : "") + '</div><input type="checkbox" id="' + id + '" class="stc"' + (on ? " checked" : "") + "></label>";
  }
  var NORESET = ["df", "nm", "cdel", "sv", "nw", "lv", "snd", "lite", "bk", "hp", "fb"]; /* sections that hold one segmented choice need no Reset */
  function sec(k, title, note, body) {
    return '<section data-pfs="' + k + '"><div class="sth' + (NORESET.indexOf(k) < 0 ? " sthr" : "") + '">' + esc(T(title)) + (NORESET.indexOf(k) < 0 ? '<button type="button" class="rsb" data-pr="' + k + '" aria-label="' + esc(T("Reset to default")) + '">' + esc(T("Reset")) + "</button>" : "") + "</div>" + (note ? '<p class="pfn" style="margin:0 0 8px">' + esc(T(note)) + "</p>" : "") + body + "</section>";
  }
  /* Help bubbles (public/site/help.js keeps the same key): off flag and which ones were seen */
  function hpOff() { try { return !!JSON.parse(localStorage.getItem("family-archive-help") || "{}").off; } catch (e) { return false; } }
  function hpSave(o) { try { localStorage.setItem("family-archive-help", JSON.stringify(o)); } catch (e) {} if (window.__frHelp) { if (o.seen && !Object.keys(o.seen).length && !o.off) window.__frHelp.reset(); else window.__frHelp.setOn(!o.off); } }
  function hpGet() { try { var o = JSON.parse(localStorage.getItem("family-archive-help") || "{}") || {}; return { off: o.off ? 1 : 0, seen: o.seen || {} }; } catch (e) { return { off: 0, seen: {} }; } }
  function sideNames() { var X = F(), a = "First side", b = "Second side"; try { a = X.sideName("s"); b = X.sideName("z"); } catch (e) {} return [a, b]; }
  function views() { return savedViews().map(function (v) { return v.n; }); }


  /* ---------- Side menu: show or hide items (key family-archive-sidehide, a list of keys) ---------- */
  var SH = "family-archive-sidehide";
  var SIDE_GROUPS = [["g:rooted", ".side .grp.rooted", "Quick access"], ["g:days", ".side .grp.days", "This month"], ["g:br", ".side .grp.br", "Family sides"], ["g:reach", ".side .grp.reach", "Visibility"]];
  var SIDE_BOXES = [["d:extrasD", "#extrasD", "More to explore menu"], ["d:moreD", "#moreD", "More menu"]];
  function shGet() { try { var a = JSON.parse(localStorage.getItem(SH) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return typeof x === "string"; }) : []; } catch (e) { return []; } }
  function shSet(a) { try { if (a.length) localStorage.setItem(SH, JSON.stringify(a)); else localStorage.removeItem(SH); } catch (e) {} }
  function shSel(k) {
    var t = k.charAt(0), v = k.slice(2).replace(/[^\w-]/g, "");
    if (t === "p") return '.side .nav[data-page="' + v + '"]';
    if (t === "i" || t === "d") return ".side #" + v;
    for (var i = 0; i < SIDE_GROUPS.length; i++) if (SIDE_GROUPS[i][0] === k) return SIDE_GROUPS[i][1];
    return "";
  }
  function shApply() {
    var el = $("frSideHide"); if (!el) { el = document.createElement("style"); el.id = "frSideHide"; document.head.appendChild(el); }
    el.textContent = shGet().map(shSel).filter(Boolean).map(function (s) { return s + "{display:none!important}"; }).join("\n");
  }
  function shItems() {
    var out = [], seen = {};
    function add(k, label) { if (k && label && !seen[k]) { seen[k] = 1; out.push([k, label]); } }
    var txt = function (b) { var c = b.cloneNode(true); c.querySelectorAll("svg,span,small").forEach(function (x) { x.remove(); }); return (c.textContent || "").replace(/[›\s]+$/, "").replace(/\s+/g, " ").trim(); };
    document.querySelectorAll(".side button.nav").forEach(function (b) { if (b.classList.contains("fr-hide") || b.closest("[hidden]")) return; var k = shKey(b); if (k) add(k, txt(b)); });
    SIDE_BOXES.forEach(function (x) { var bx = $(x[1].slice(1)); if (bx && !bx.classList.contains("fr-gone")) add(x[0], x[2]); });
    SIDE_GROUPS.forEach(function (g) { if (document.querySelector(g[1])) add(g[0], g[2]); });
    return out;
  }
  shApply();

  /* ---------- Going to a setting: scroll the section into view and blink it, so people see where to look.
     window.__frGo(selector) is for any code that routes to a place on the site; F.openSettings(tab, selector) calls it for you. ---------- */
  (function () {
    var st = document.createElement("style");
    st.textContent = "@keyframes frBlink{0%,100%{background:transparent;box-shadow:0 0 0 0 transparent}20%,60%{background:color-mix(in srgb,var(--fern) 18%,transparent);box-shadow:0 0 0 6px color-mix(in srgb,var(--fern) 18%,transparent)}40%,80%{background:transparent;box-shadow:0 0 0 0 transparent}}" +
      ".frblink{border-radius:8px;animation:frBlink 1.2s ease-in-out}@media (prefers-reduced-motion:reduce){.frblink{animation:none;background:color-mix(in srgb,var(--fern) 18%,transparent);box-shadow:0 0 0 6px color-mix(in srgb,var(--fern) 18%,transparent)}}";
    document.head.appendChild(st);
    /* The route sequence: open the place scrolled to the top, wait 0.2s, scroll down in plain sight, then blink the heading twice.
       window.__frGo(target, tries, late, still): still = true for things that must not scroll (cards on the tree). */
    function scroller(el) { for (var n = el.parentElement; n && n !== document.body; n = n.parentElement) { var o = getComputedStyle(n).overflowY; if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight + 4) return n; } return null; }
    function blink(el) {
      var hd = el.querySelector && el.querySelector(".sth, h2, h3, summary") || el;
      hd.classList.remove("frblink"); void hd.offsetWidth; hd.classList.add("frblink");
      setTimeout(function () { hd.classList.remove("frblink"); }, 1400);
    }
    function glide(box, to, done) {
      var from = box.scrollTop, d = to - from, reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce || Math.abs(d) < 4) { box.scrollTop = to; done(); return; }
      var t0 = 0, dur = Math.min(1100, 500 + Math.abs(d) * 0.6);
      (function step(t) {
        if (!t0) t0 = t; var k = Math.min(1, (t - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        box.scrollTop = from + d * e; if (k < 1) requestAnimationFrame(step); else done();
      })(performance.now());
    }
    window.__frGo = function (sel, tries, late, still) {
      var el = typeof sel === "string" ? document.querySelector(sel) : sel;
      if (el && !late) {
        var bx0 = !still && scroller(el); if (bx0) bx0.scrollTop = 0;
        /* Settings rebuilds some sections as it opens, so wait 0.2s and look the section up again */
        setTimeout(function () { window.__frGo(sel, tries || 0, 1, still); }, 200); return;
      }
      if (!el || !el.getClientRects().length) { if ((tries || 0) < 12) setTimeout(function () { window.__frGo(sel, (tries || 0) + 1, late, still); }, 60); return; }
      var box = !still && scroller(el);
      if (box) {
        var br = box.getBoundingClientRect(), er = el.getBoundingClientRect();
        glide(box, Math.max(0, box.scrollTop + (er.top - br.top) - Math.min(80, br.height * .15)), function () { blink(el); });
      } else blink(el);
    };
  })();

  /* ---------- Side menu: a ⋯ button fades in at the end of a row on hover; its menu unpins (hides) the row ---------- */
  var NOHIDE = { setB: 1, modeB: 1, newB: 1, bookB: 1, saveB: 1 };
  function shKey(el) {
    if (!el) return "";
    if (el.matches("summary") && el.parentNode && (el.parentNode.id === "extrasD" || el.parentNode.id === "moreD")) return "d:" + el.parentNode.id;
    if (el.matches(".nav") && !el.matches("summary") && !el.closest("#acctD, .fr-acct") && !NOHIDE[el.id]) {
      var pg = el.getAttribute("data-page"); if (pg) return "p:" + pg;
      if (el.id && /^[\w-]+$/.test(el.id)) return "i:" + el.id;
      return "";
    }
    if (el.matches(".grp h2")) { var g = el.closest(".grp"); for (var i = 0; i < SIDE_GROUPS.length; i++) if (g && g.matches(SIDE_GROUPS[i][1].replace(".side ", ""))) return SIDE_GROUPS[i][0]; }
    return "";
  }
  function shDots() {
    var side = document.querySelector(".side"); if (!side || !window.matchMedia || !matchMedia("(hover:hover)").matches) return;
    var st = document.createElement("style");
    st.textContent = "#frDots{position:fixed;z-index:60;width:26px;height:26px;border:0;border-radius:7px;background:none;box-shadow:none;padding:0;color:var(--mute);display:grid;place-items:center;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .12s ease}" +
      "#frDots.on{opacity:1;pointer-events:auto}#frDots:hover,#frDots:focus-visible{color:var(--ink)}" +
      "#frDm{position:fixed;z-index:61;min-width:210px;padding:6px;border-radius:10px;background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--line),0 8px 24px rgb(0 0 0/.18);font-size:14px}" +
      "#frDm[hidden]{display:none}#frDm button{display:flex;gap:8px;align-items:center;width:100%;min-height:36px;padding:0 10px;border:0;border-radius:7px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}#frDm button:hover{background:var(--panel)}" +
      "#frDm small{display:block;padding:4px 10px 6px;color:var(--mute);font-size:12px}";
    document.head.appendChild(st);
    var btn = document.createElement("button"); btn.id = "frDots"; btn.type = "button"; btn.setAttribute("aria-label", T("Options for this menu item")); btn.setAttribute("aria-haspopup", "menu");
    btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
    var menu = document.createElement("div"); menu.id = "frDm"; menu.hidden = true; menu.setAttribute("role", "menu");
    document.body.appendChild(btn); document.body.appendChild(menu);
    var cur = null, hideT = 0;
    function place(el) {
      var r = el.getBoundingClientRect(), x = r.right - 32, b = el.querySelector("button,.chev");
      if (b && b !== el) { var br = b.getBoundingClientRect(); if (br.width && br.left > r.left + 40) x = br.left - 30; }
      else if (el.matches("summary")) { var ch = el.querySelector(".chev"); if (ch) x = ch.getBoundingClientRect().left - 30; }
      btn.style.left = Math.max(r.left, x) + "px"; btn.style.top = (r.top + (r.height - 26) / 2) + "px";
    }
    function show(el) { clearTimeout(hideT); cur = el; place(el); btn.classList.add("on"); }
    function hide() { clearTimeout(hideT); hideT = setTimeout(function () { if (menu.hidden) btn.classList.remove("on"); }, 160); }
    function close() { menu.hidden = true; btn.classList.remove("on"); }
    side.addEventListener("mouseover", function (e) {
      var el = e.target.closest && e.target.closest(".nav, .grp h2");
      if (el && shKey(el)) show(el);
    });
    side.addEventListener("mouseout", function (e) { if (!(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("#frDots"))) hide(); });
    btn.addEventListener("mouseenter", function () { clearTimeout(hideT); });
    btn.addEventListener("mouseleave", hide);
    side.addEventListener("scroll", close, true);
    document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest("#frDots, #frDm")) close(); }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { close(); } });
    btn.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      if (!menu.hidden) { close(); return; }
      var k = shKey(cur); if (!k) return;
      menu.innerHTML = '<button type="button" role="menuitem" data-a="unpin"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6"/><path d="M4 4l16 16"/></svg>' + esc(T("Unpin from side menu")) + '</button>' +
        '<button type="button" role="menuitem" data-a="set">' + esc(T("Side menu settings")) + '</button>';
      var r = btn.getBoundingClientRect(); menu.hidden = false;
      menu.style.top = Math.min(r.bottom + 4, innerHeight - menu.offsetHeight - 8) + "px"; menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 8) + "px";
      menu.dataset.k = k;
    });
    menu.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return; var k = menu.dataset.k;
      if (b.dataset.a === "unpin") { var h = shGet(); if (h.indexOf(k) < 0) h.push(k); shSet(h); shApply(); close(); }
      else { close(); var sb = $("setB"); var F0 = F(); if (F0 && F0.openSettings) F0.openSettings("gen", '#modal [data-pfs="sm"]'); else { if (sb) sb.click(); setTimeout(function () { var t = $("sett-gen"); if (t) t.click(); window.__frGo('#modal [data-pfs="sm"]'); }, 60); } }
    });
  }

  var BUILD = {
    sv: function () {
      var vs = views(), o = '<select id="pfSV" aria-label="' + esc(T("Saved view")) + '"' + (P.sv === "view" ? "" : " hidden") + ">" + (vs.length ? "" : '<option value="">' + esc(T("No saved views yet")) + "</option>") +
        vs.map(function (n) { return '<option value="' + esc(n) + '"' + (n === P.sview ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select>";
      return sec("sv", "Start-up view", "Where the tree opens each time you come back. Links from other people still start where their owner chose.",
        seg("sv", "pf2", [["default", "Family tree"], ["me", "On me"], ["last", "Last person I viewed"], ["view", "A saved view"]], P.sv, "Start-up view") +
        '<div class="pfx">' + o + '</div><p class="pfn">' + esc(T("“On me” uses the name you give under Your name, or the person your invite is for.")) + "</p>" +
        "");
    },
    df: function () {
      return sec("df", "Date format", "How dates look on cards and lines. What you type stays exactly as you wrote it.",
        seg("df", "pf2", [["long", sample("long"), 1], ["short", sample("short"), 1], ["dmy", sample("dmy"), 1], ["mdy", sample("mdy"), 1], ["iso", sample("iso"), 1]], P.df, "Date format"));
    },
    nm: function () {
      return sec("nm", "Name on cards", "How names read on the tree’s boxes. The full name is always in the details pane.",
        seg("nm", "pf3", [["full", "Full name"], ["first", "First name only"], ["nick", "With nickname"]], P.nm, "Name on cards") +
        '<p class="pfn">' + esc(T("The nickname comes from the Known as field. People without one show their full name.")) + "</p>");
    },
    snd: function () {
      return sec("snd", "Sound and vibration", "",
        chk("pfVib", "Vibration", "Short buzzes on phones and tablets, for example when you hold a card.", P.vib !== 0) +
        chk("pfTap", "Tap sounds", "A soft click when you press a button.", !!P.tap));
    },
    cdel: function () {
      return sec("cdel", "Deleting people", "What the Delete key does with the selected person.",
        seg("cdel", "pf2", [["undo", "Delete at once, with Undo"], ["confirm", "Ask me first"]], P.cdel, "Deleting people"));
    },
    nw: function () {
      var sn = sideNames();
      return sec("nw", "New people", "What a new relative starts with, so you type less.",
        '<div class="pfx"><label class="pfl">' + esc(T("Family name to start with")) + '<input type="text" id="pfSur" maxlength="60" autocomplete="off" placeholder="' + esc(T("Leave empty for none")) + '" value="' + esc(P.sur) + '"></label></div>' +
        '<div class="sth" style="margin-top:12px;font-size:13px">' + esc(T("Side")) + "</div>" +
        seg("side", "pf2", [["", "Same as the relative"], ["s", sn[0], 1], ["z", sn[1], 1], ["b", "Both sides"]], P.side, "Side for new people"));
    },
    lv: function () {
      return sec("lv", "Living people", "Protect birth dates of people who may still be alive. Editing a person still shows their real date to anyone allowed to edit.",
        seg("lv", "pf3", [["show", "Show everything"], ["year", "Year only"], ["hide", "Hide birth dates"]], P.lv, "Living people") +
        '<p class="pfn">' + esc(T("Hiding also hides ages, since an age gives the date away.")) + "</p>" +
        chk("pfLvx", "Hide living people’s details in exports", "Ticks “Hide details of living people” each time you export or print.", !!P.lvx));
    },
    hp: function () {
      return sec("hp", "Help bubbles", "A short tip the first time you open each screen.",
        chk("pfHp", "Show help bubbles", "", !hpOff()) +
        '<div class="acts" style="margin:8px 0 0"><button class="btn" type="button" data-hpreset="1">' + esc(T("Show all the tips again")) + "</button></div>");
    },
    sm: function () {
      var hid = shGet(), items = shItems(); if (!items.length) return "";
      return sec("sm", "Side menu", "Tick what you want to see in the side menu on the left. Hidden things stay available from the search bar (Ctrl or Cmd + K).",
        items.map(function (it, i) { return chk("pfSm" + i, it[1], "", hid.indexOf(it[0]) < 0).replace("<input ", '<input data-smk="' + esc(it[0]) + '" '); }).join("") +
        '<div class="acts" style="margin:8px 0 0"><button class="btn" type="button" data-small="1">' + esc(T("Unpin everything")) + "</button></div>" +
        '<p class="pfn">' + esc(T("Settings stays in the account menu (or press Esc), and the search box stays.")) + "</p>");
    },
    fb: function () {
      if (window.__SITE && window.__SITE.offline) return "";
      return sec("fb", "Send feedback", "Tell us what to improve, what is broken or what you like. Nothing from your tree is sent.",
        '<div class="acts" style="margin:8px 0 0"><button class="btn" type="button" data-fr-feedback="1">' + esc(T("Send feedback")) + "</button></div>");
    },
    lite: function () {
      return sec("lite", "Faster, simpler look", "",
        chk("pfLite", "Faster, simpler look", (liteAuto() ? "For older phones and slow computers. Turns off shadows, fades and photos on cards, and holds back the extra tools until you open a menu, so the tree draws and moves faster. It was turned on for you because this device looks slow." : "For older phones and slow computers. Turns off shadows, fades and photos on cards, and holds back the extra tools until you open a menu, so the tree draws and moves faster."), liteOn()));
    },
    nf: function () {
      if (!owner()) return "";
      var n = nf(), o = [["off", "Off"], ["app", "Pop-up"], ["email", "Pop-up and email"]];
      return sec("nf", "Notifications", "Choose what tells you something is waiting. This follows your account on every device. Email needs a working address on your account.",
        '<div class="pfk"><div>' + esc(T("Notes and comments")) + "</div>" + seg("nfc", "pf3", o, n.c, "Notes and comments") + "</div>" +
        '<div class="pfk"><div>' + esc(T("Suggested changes")) + "</div>" + seg("nfr", "pf3", o, n.r, "Suggested changes") + "</div>" +
        '<div class="pfk"><div>' + esc(T("Edits by other people")) + "</div>" + seg("nfe", "pf2", [["off", "Off"], ["email", "Email me"]], n.e === "app" ? "off" : n.e, "Edits by other people") + "</div>" +
        '<p class="pfn" id="pfNf">' + esc(T("Emails are sent at most once every 15 minutes for notes and suggestions, and once every 6 hours for edits.")) + "</p>");
    },
    bk: function () {
      if (S.mode === "view") return "";
      var o = bkGet(), when = o.last ? new Date(o.last).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
      return sec("bk", "Backup reminder", "A gentle nudge about once a month to download a copy of the tree to this device.",
        chk("pfBk", "Remind me to download a backup", P.bk && when ? T("Last backup on this device: ") + when : "", !!P.bk) +
        '<div class="pfk"><div>' + esc(T("Download a copy now")) + "</div>" + BKF.map(function (f) {
          return '<div class="pfbf" style="display:grid;gap:3px;margin:4px 0"><button class="btn" type="button" data-pfbk="' + f[0] + '">' + esc(T(f[1])) + '</button><p class="pfn" style="margin:0">' + esc(T(f[2])) + "</p></div>";
        }).join("") + "</div>");
    }
  };
  var WHERE = { gen: ["sv", "cdel", "nw", "lv", "snd", "nf", "bk", "hp", "sm", "fb"], tree: ["df", "nm"], look: ["lite"] };

  function build() {
    Object.keys(WHERE).forEach(function (tab) {
      var panel = $("setp-" + tab); if (!panel) return;
      WHERE[tab].forEach(function (k) {
        var old = panel.querySelector('[data-pfs="' + k + '"]');
        var html = BUILD[k]();
        if (old) { if (!html) old.remove(); else { var t = document.createElement("div"); t.innerHTML = html; old.replaceWith(t.firstChild); } }
        else if (html) panel.insertAdjacentHTML("beforeend", html);
      });
    });
  }
  function rebuild(k) {
    var cur = document.querySelector('#modal [data-pfs="' + k + '"]'); if (!cur || !BUILD[k]) return;
    /* Settings open: skip the swap when the section would come out the same (no new nodes, no re-layout) */
    var html = BUILD[k](); if (RB[k] === html && cur.isConnected) return; RB[k] = html;
    var t = document.createElement("div"); t.innerHTML = html; if (t.firstChild) cur.replaceWith(t.firstChild);
  }
  var RB = {};

  function setKey(k, v) {
    var X = F();
    if (k === "sv") { P.sv = v; if (v === "view" && !P.sview) P.sview = views()[0] || ""; save(); rebuild("sv"); }
    else if (k === "df") { P.df = v; save(); rebuild("df"); redraw(); }
    else if (k === "nm") { P.nm = v; save(); rebuild("nm"); redraw(); }
    else if (k === "cdel") { P.cdel = v; save(); rebuild("cdel"); }
    else if (k === "side") { P.side = v; save(); rebuild("nw"); }
    else if (k === "lv") { P.lv = v; save(); rebuild("lv"); redraw(); try { if (X && X.ui && X.ui.sel) X.render(false); } catch (e) {} }
    else if (k === "nfc" || k === "nfr" || k === "nfe") {
      var n = nf(); n[k.slice(2)] = v; S.user.notify = n;
      fetch("/api/me/notify", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(n) })
        .then(function (r) { var m = $("pfNf"); if (m && !r.ok) m.textContent = T("That did not save. Try again."); });
      rebuild("nf");
    }
  }
  var RESET = {
    sv: function () { P.sv = DEF.sv; P.sview = ""; },
    df: function () { P.df = DEF.df; redraw(); },
    nm: function () { P.nm = DEF.nm; redraw(); },
    snd: function () { P.vib = DEF.vib; P.tap = DEF.tap; },
    cdel: function () { P.cdel = DEF.cdel; },
    nw: function () { P.sur = ""; P.side = ""; },
    lv: function () { P.lv = DEF.lv; P.lvx = 0; try { localStorage.removeItem("family-archive-private"); } catch (e) {} redraw(); },
    lite: function () { setLite(false); },
    nf: function () { setKey("nfc", "app"); setKey("nfr", "app"); setKey("nfe", "off"); },
    bk: function () { P.bk = DEF.bk; },
    sm: function () { shSet([]); shApply(); }
  };

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest("#modal [data-pp]");
    if (b) { var s = b.dataset.pp, i = s.indexOf(":"); setKey(s.slice(0, i), s.slice(i + 1)); return; }
    b = t.closest("#modal [data-pr]");
    if (b) {
      var k = b.dataset.pr; if (RESET[k]) { RESET[k](); save(); if (k === "nf") return; var panelKey = k; rebuild(panelKey); }
      var nb = $("modal") && $("modal").querySelector('[data-pr="' + k + '"]'); if (nb) { nb.textContent = T("Done"); setTimeout(function () { nb.textContent = T("Reset"); }, 1200); }
      return;
    }
    b = t.closest("[data-pfbk]");
    if (b) {
      var id = b.getAttribute("data-pfbk"), el = $(id); if (!el) return;
      if (id === "bookB") { var x = $("setX"); if (x) x.click(); el.click(); return; }
      el.click(); if (id === "expJ") bkMark(); return;
    }
    if (t.closest("#modal [data-hpreset]")) { hpSave({ off: 0, seen: {} }); rebuild("hp"); var hb = document.querySelector('#modal [data-hpreset]'); if (hb) hb.textContent = T("Done. Tips will show again."); }
    if (t.closest("#modal [data-small]")) { shSet(shItems().map(function (x) { return x[0]; })); shApply(); rebuild("sm"); }
  });
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.id) return;
    if (t.id === "pfVib") { P.vib = t.checked ? 1 : 0; save(); try { if (t.checked && navigator.vibrate) navigator.vibrate(30); } catch (x) {} }
    else if (t.id === "pfTap") { P.tap = t.checked ? 1 : 0; save(); if (t.checked) tick(); }
    else if (t.id === "pfLite") { setLite(t.checked); }
    else if (t.id === "pfHp") { var o = hpGet(); o.off = t.checked ? 0 : 1; hpSave(o); }
    else if (t.id === "pfLvx") {
      P.lvx = t.checked ? 1 : 0; save();
      try { localStorage.setItem("family-archive-private", t.checked ? "1" : "0"); } catch (x) {}
      document.querySelectorAll("#privC,#bookPriv").forEach(function (c) { c.checked = !!t.checked; });
    }
    else if (t.id === "pfBk") { P.bk = t.checked ? 1 : 0; save(); if (t.checked) { var o = bkGet(); if (!o.last) { o.last = Date.now(); bkSet(o); } } rebuild("bk"); }
    else if (t.dataset && t.dataset.smk) { var h = shGet(), k = t.dataset.smk, i = h.indexOf(k); if (t.checked && i >= 0) h.splice(i, 1); else if (!t.checked && i < 0) h.push(k); shSet(h); shApply(); }
    else if (t.id === "pfSV") { P.sview = t.value; save(); }
  });
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "pfSur") { P.sur = e.target.value.replace(/\s+/g, " ").trim().slice(0, 60); save(); }
  });

  ready(function () {
    build(); shDots();
    /* the sections show the live saved views and side names each time Settings opens */
    var m = $("modal");
    if (m && window.MutationObserver) new MutationObserver(function () { if (m.classList.contains("open")) { rebuild("sv"); rebuild("nw"); rebuild("bk"); rebuild("hp"); rebuild("sm"); } }).observe(m, { attributes: true, attributeFilter: ["class"] });
    if (P.lvx) try { localStorage.setItem("family-archive-private", "1"); } catch (e) {}
    /* an old tab keeps "lite" in step with another tab */
    window.addEventListener("storage", function (e) { if (e.key === LITE) document.documentElement.classList.toggle("lite", liteOn()); });
    var go = function () { if (!F()) return; startApply(); redraw(); setTimeout(bkCheck, 6000); setTimeout(noteCheck, 3500); };
    if (document.readyState === "complete") setTimeout(go, 0); else window.addEventListener("load", function () { setTimeout(go, 0); });
    document.addEventListener("click", function () { setTimeout(rememberLast, 80); }, true);
    document.addEventListener("keyup", function () { setTimeout(rememberLast, 80); }, true);
    window.addEventListener("pagehide", rememberLast);
  });
})();
