/* Settings, made simpler (loaded last by late.js; works on any page that has the Settings box #modal).
 * It re-organises what the other add-ons already put in Settings; it never owns a setting, so every control keeps working the way it did.
 *   1 Basics    the first tab: only the settings most people change (theme, menu size, language, text size, name on cards,
 *               start-up view, sound, notifications, backup reminder). Everything else lives on Look, Tree and Account.
 *   2 Four tabs the six old panels (#setp-acct, look, tree, a11y, keys, gen) stay in the page, because other add-ons write into them,
 *               but the old tab bar is hidden and a new one shows Basics / Look / Tree / Account. Old links and openSettings("gen") still work:
 *               the old key is mapped to the new tab (OLD2VIEW).
 *   3 One line  a plain sentence under every setting heading (HINTS); rows with a short note show it directly.
 *   4 Sections  on Look, Tree and Account each section is a heading that opens one at a time (class ss-open); search shows them all open.
 *   5 Presets   Simple / Standard / Everything press the same buttons a person would (UI size, text size, card details, resets).
 *   6 Search    the search box lives in settings-find.js; here it gets a "Popular" list of common tasks when it is empty.
 *   7 Advanced  rarely used sections (ADV) are hidden until "Show all options" is on; a section that was changed from its default
 *               (data-chg, set by settings-find.js) is never hidden, and a link, a search or "Popular" shows it for the moment.
 *   9 Merged    Large print moves into the UI size section and Less motion into the line-motion section (same controls, fewer places).
 *  10 Reset all a button beside the search box (asks first); every section keeps its own Reset inside its heading row.
 * Kept on this device in localStorage family-archive-setui: { all: 1 when "Show all options" is on, pre: last preset }.
 * Hooks: window.__frSS = { show(view), reveal(elementOrSelector), view() }. Text added here is English until the next translation batch.
 */
(function () {
  "use strict";
  var M = document.getElementById("modal"); if (!M || window.__frSS) return;
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { try { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; } catch (e) { return s; } };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var KEY = "family-archive-setui";
  var U = (function () { var o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { o = {}; } return { all: o.all ? 1 : 0, pre: typeof o.pre === "string" ? o.pre : "" }; })();
  function save() { try { if (U.all || U.pre) localStorage.setItem(KEY, JSON.stringify(U)); else localStorage.removeItem(KEY); } catch (e) {} }

  /* ---------- the tables ---------- */
  var VIEWS = [["basic", "Basics"], ["look", "Look"], ["tree", "Tree"], ["acct", "Account"]];
  var PANELS = ["acct", "look", "tree", "a11y", "keys", "gen"];
  var VIEW_PANELS = { basic: PANELS, look: ["look", "a11y"], tree: ["tree"], acct: ["acct", "gen", "keys"] };
  var OLD2VIEW = { acct: "acct", look: "look", tree: "tree", a11y: "look", keys: "acct", gen: "acct" };
  var VIEW2OLD = { basic: "look", look: "look", tree: "tree", acct: "acct" };
  /* one plain line for each section, by section key (skey below) */
  var HINTS = {
    easy: "One switch for bigger text and fewer things on screen.",
    theme: "Light, dark or like your device, and the page colours.",
    uiz: "Make menus, buttons and panels bigger or smaller. Large print goes bigger and bolder.",
    lang: "The language of menus and buttons.",
    lines: "The colour and style of the lines between relatives.",
    lmove: "How lines move when the tree changes.",
    lite: "Turns off shadows and fades so slower devices run faster.",
    layout: "Which way the tree grows and how big families are laid out.",
    cards: "What each card shows besides the name.",
    boxes: "How wide the boxes are and how big their text is.",
    dead: "How people who have passed away look on the tree.",
    sur: "Show current surnames, or the ones people were born with.",
    ord: "Whether the given name or the family name comes first.",
    fields: "Add up to nine extra details for everyone.",
    df: "How dates are written on cards and lines.",
    nm: "How names read on the tree’s boxes.",
    a11y: "Large print, colours for colour blindness, contrast, keyboard and motion.",
    who: "The name your own view and links start from.",
    "t-account": "Your account, trees, apps and security.",
    upd: "Look for a newer version of the app.",
    sv: "Where the tree opens each time you come back.",
    snd: "Vibration and tap sounds.",
    nf: "Choose what tells you something is waiting.",
    bk: "A monthly nudge to save a copy of your tree.",
    cdel: "What the Delete key does.",
    nw: "What a new relative starts with, so you type less.",
    lv: "Hide birth dates of people who may still be alive.",
    panes: "Hide the side panes while you click around the tree.",
    cal: "Show dates in other calendars beside each date.",
    sm: "Choose which items show in the left menu.",
    hp: "Show a short tip the first time you open each screen.",
    sio: "Export, import and undo your settings.",
    keys: "Choose your own shortcut keys.",
    phone: "Extras for phones and tablets.",
    tour: "See the quick tour again."
  };
  /* rarely used: hidden until "Show all options" (never while changed from the default) */
  var ADV = { lines: 1, lmove: 1, dead: 1, sur: 1, ord: 1, panes: 1, cdel: 1, nw: 1, sm: 1, lite: 1, cal: 1 };
  /* order inside a panel (lower first; unknown sections keep the default 50) */
  var ORDER = { easy: 5, theme: 10, uiz: 20, lang: 30, lite: 40, lmove: 50, lines: 60, phone: 90,
    layout: 10, cards: 20, boxes: 30, nm: 40, df: 50, dead: 60, sur: 70, ord: 80, fields: 90,
    who: 10, "t-account": 20, upd: 90,
    sv: 10, snd: 20, nf: 30, bk: 40, lv: 50, cdel: 60, nw: 70, panes: 80, hp: 85, cal: 90, sm: 100, sio: 110, tour: 120 };
  /* what the Basics tab shows whole */
  var BASIC_ALL = { easy: 1, uiz: 1, lang: 1, nm: 1, sv: 1, snd: 1, nf: 1 };
  var POPULAR = [
    ["Make text bigger", "uiz"], ["Change the theme or use dark mode", "theme"], ["Change the language", "lang"],
    ["Show fewer details on cards", "cards"], ["Hide in-laws", "layout"], ["Stop animations", "a11y"],
    ["Back up my tree", "bk"], ["Make it faster on an old phone", "lite"], ["Change the shortcut keys", "keys"], ["Ask before deleting", "cdel"]
  ];

  /* ---------- styles ---------- */
  var css = [
    /* panels: one column, sections ordered with flex */
    "#modal .setp:not([hidden]){display:flex;flex-direction:column}",
    "#modal .setcols{column-count:1!important}",
    "#modal .setp>section{margin:0!important;padding:0!important;border-bottom:1px solid var(--line);break-inside:auto}",
    "#modal .setp>section:last-child{border-bottom:0}",
    "#modal .setp>.sfpl{order:-1}",
    /* new tab bar replaces the old one */
    "#modal .setabs{display:none!important}",
    "#modal .stabs{display:flex;gap:2px;border-bottom:1px solid var(--line);margin:0;background:var(--card)}",
    "#modal .stabs button{flex:1 1 0;min-width:0;border:0;background:none;padding:10px 6px 11px;margin-bottom:-1px;border-bottom:2px solid transparent;color:var(--mute);font:500 14px Inter,sans-serif;cursor:pointer;white-space:nowrap;border-radius:6px 6px 0 0;transition:color .15s,border-color .15s,background .15s}",
    "#modal .stabs button:hover{color:var(--ink);background:color-mix(in srgb,var(--fern) 6%,transparent)}",
    "#modal .stabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--fern);font-weight:600}",
    "#modal .stabs button:focus-visible{outline:2px solid var(--fern);outline-offset:-2px}",
    "#modal.sfind .stabs{display:none}",
    "#modal .setfoot{display:none!important}",
    /* search extras: Reset all, Popular list */
    "#modal .ssra{flex:none;font:inherit;font-size:13px;color:var(--mute);background:none;border:1px solid var(--line);border-radius:9px;height:38px;padding:0 12px;cursor:pointer;white-space:nowrap}",
    "#modal .ssra:hover{color:var(--ink);border-color:var(--mute)}",
    "#modal .ssq{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;margin:0 0 6px}",
    "#modal .ssq span{flex:1 1 220px}",
    "#modal .ssq .btn{height:32px;font-size:13px}",
    "#modal .sspop{position:absolute;inset-inline:0;top:calc(100% + 4px);z-index:6;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px rgb(0 0 0/.16);padding:6px;max-height:min(320px,50vh);overflow:auto}",
    "#modal .sspop[hidden]{display:none}",
    "#modal .sspop h4{margin:4px 8px 4px;font:600 12px Inter,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:var(--mute)}",
    "#modal .sspop button{display:block;width:100%;text-align:start;border:0;background:none;color:var(--ink);font:inherit;font-size:14px;padding:8px 10px;border-radius:8px;cursor:pointer;min-height:36px}",
    "#modal .sspop button:hover,#modal .sspop button:focus-visible{background:color-mix(in srgb,var(--fern) 10%,transparent);outline:none}",
    /* Basics intro: presets and Popular */
    "#modal .ssintro{display:none;padding:0 0 12px;border-bottom:1px solid var(--line)}",
    "#modal.ss-basic:not(.sfind) .ssintro{display:block}",
    "#modal .ssh{font-size:14px;font-weight:650;color:var(--ink);margin:6px 0 2px}",
    "#modal .sfhint{font-size:12.5px;line-height:1.4;color:var(--mute);margin:0 0 8px}",
    "#modal .sspre{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px}",
    "#modal .sspre button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:8px 8px 9px;cursor:pointer;text-align:start;font:inherit;display:grid;gap:2px;min-width:0}",
    "#modal .sspre button b{font-size:14px;font-weight:600}",
    "#modal .sspre button small{font-size:12px;color:var(--mute);line-height:1.3}",
    "#modal .sspre button:hover{border-color:var(--mute)}",
    "#modal .sspre button[aria-pressed=true]{border-color:var(--fern);box-shadow:inset 0 0 0 1px var(--fern);background:color-mix(in srgb,var(--fern) 8%,var(--card))}",
    "#modal .sspre button:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    "#modal .ssmsg{min-height:0;margin:4px 0 0}#modal .ssmsg:empty{display:none}",
    "#modal .sschips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}",
    "#modal .sschips button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:6px 12px;font:500 13px Inter,sans-serif;cursor:pointer;min-height:32px}",
    "#modal .sschips button:hover{border-color:var(--mute)}",
    "#modal .sschips button:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    "@media(max-width:600px){#modal .sspre button small{display:none}#modal .sspre button{text-align:center}}",
    "#modal.ss-basic .sa>.sfhint{padding-inline-start:0}",
    /* Basics: show only the tagged pieces */
    "#modal.ss-basic:not(.sfind) .setp>section:not([data-bsa]):not(:has([data-bs])){display:none!important}",
    "#modal.ss-basic:not(.sfind) .setp>section:not([data-bsa])>*:not([data-bs]):not(:has([data-bs])){display:none!important}",
    "#modal.ss-basic:not(.sfind) .setp>section>.sth{margin:14px 0 4px!important;padding:0!important;border:0!important}",
    "#modal.ss-basic:not(.sfind) .setp>section{padding-bottom:12px!important}",
    "#modal.ss-basic:not(.sfind) #setp-keys{display:none!important}",
    /* Advanced options hidden */
    "#modal:not(.ss-all):not(.sfind) .setp>section[data-adv]:not([data-chg]):not(.ss-peek){display:none!important}",
    "#modal:not(.ss-all):not(.sfind) #setp-keys:not(.ss-peek){display:none!important}",
    /* collapsed sections (Look, Tree, Account) */
    "#modal:not(.ss-basic):not(.sfind) .setp>section.sa>.sth{margin:0!important;padding:12px 0 8px!important;border:0!important}",
    "#modal:not(.ss-basic):not(.sfind) .setp>section.sa:not(.ss-open){padding-bottom:4px!important}",
    "#modal:not(.ss-basic):not(.sfind) .setp>section.sa:not(.ss-open)>*:not(:first-child):not(.sfhint){display:none!important}",
    "#modal:not(.ss-basic):not(.sfind) .setp>section.sa.ss-open{padding-bottom:14px!important}",
    "#modal:not(.ss-basic):not(.sfind) .setp>section.sa.ss-open>.sfhint{margin-bottom:10px}",
    "#modal .sa>.sfhint{padding-inline-start:18px}",
    "#modal .sa.ss-open>.sth{padding-bottom:4px!important}",
    "#modal .sattl{flex:1 1 auto;min-width:0;display:inline-flex;align-items:center;gap:9px;border:0;background:none;padding:2px 0;margin:0;color:inherit;font:inherit;text-align:start;cursor:pointer;border-radius:6px}",
    "#modal .sattl::before{content:'';width:7px;height:7px;border-inline-end:2px solid var(--mute);border-bottom:2px solid var(--mute);transform:rotate(-45deg);transition:transform .15s;flex:none;margin-inline-start:2px}",
    "#modal .sa.ss-open .sattl::before{transform:rotate(45deg)}",
    "[dir=rtl] #modal .sattl::before{transform:rotate(135deg)}[dir=rtl] #modal .sa.ss-open .sattl::before{transform:rotate(45deg)}",
    "#modal .sattl:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    "#modal .sa>.sth:hover .sattl{color:var(--fern)}",
    "#modal.sfind .sattl,#modal.ss-basic .sattl{cursor:default;pointer-events:none}#modal.sfind .sattl::before,#modal.ss-basic .sattl::before{display:none}",
    "@media(prefers-reduced-motion:reduce){#modal .sattl::before{transition:none}}",
    /* the empty Reading group once Large print has moved */
    "#modal details.sgrp.ss-empty{display:none}",
    /* bottom line: how many are hidden, Show all options */
    "#modal .ssmore{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line);font-size:13px;color:var(--mute)}",
    "#modal .ssmore span{flex:1 1 200px}",
    "#modal .ssmore label{display:inline-flex;align-items:center;gap:8px;color:var(--ink);cursor:pointer;white-space:nowrap}",
    "#modal .ssmore input{width:18px;height:18px;accent-color:var(--fern);margin:0;cursor:pointer}",
    "#modal.sfind .ssmore{display:none}",
    "@media(pointer:coarse),(max-width:600px){#modal .stabs button{min-height:44px}#modal .ssra{height:44px}#modal .sattl{min-height:36px}#modal .ssmore input{width:24px;height:24px}#modal .sspop button{min-height:44px}#modal .sschips button{min-height:40px}}"
  ].join("\n");
  var st = document.createElement("style"); st.id = "frSetSimple"; st.setAttribute("data-keep", ""); st.textContent = css; document.head.appendChild(st);

  /* ---------- section keys ---------- */
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function headOf(s) { var h = s.firstElementChild; return h && h.classList && h.classList.contains("sth") ? h : null; }
  function titleOf(h) { if (!h) return ""; var b = h.querySelector(":scope>.sattl"); if (b) return b.textContent; for (var n = h.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.textContent.trim()) return n.textContent.trim(); return ""; }
  function skey(s) {
    var b = s.querySelector("[data-rs]"); if (b) return b.getAttribute("data-rs");
    if (s.dataset.pfs) return s.dataset.pfs;
    if (s.classList.contains("fr-calset")) return "cal";
    if (s.querySelector(".uizs")) return "uiz";
    if (s.querySelector("#lsIn")) return "lines";
    if (s.querySelector("[data-lines]")) return "lmove";
    if (s.querySelector("[data-ldead]")) return "dead";
    if (s.querySelector("[data-lsur]")) return "sur";
    if (s.querySelector("[data-lord]")) return "ord";
    if (s.querySelector("#cfB")) return "fields";
    if (s.querySelector("#whoI")) return "who";
    if (s.querySelector("#updChk")) return "upd";
    if (s.querySelector("#tourB")) return "tour";
    if (s.querySelector("#ahC")) return "panes";
    if (s.querySelector("#langS")) return "lang";
    if (s.querySelector("[data-sio-sec]") || s.hasAttribute("data-sio-sec")) return "sio";
    if (s.id === "ptSet" || s.classList.contains("pm-set")) return "phone";
    if (s.parentNode && s.parentNode.id === "setp-keys") return "keys";
    var t = slug(titleOf(headOf(s))); return t ? "t-" + t : "";
  }
  function sections() { return [].slice.call(M.querySelectorAll(".setp > section")); }

  /* ---------- the view (which of the four tabs) ---------- */
  var cur = "basic", kpainted = false, openKey = "", mineView = null, wasOpen = M.classList.contains("open"), lastOld = "look", lastView = "basic", emitting = false, busy = false, mo;
  var bar, intro, more, popBox;

  function counts() {
    if (U.all || M.classList.contains("sfind") || cur === "basic") return 0;
    var n = 0;
    sections().forEach(function (s) { if (s.hasAttribute("data-adv") && !s.hasAttribute("data-chg") && !s.classList.contains("ss-peek") && !s.parentNode.hidden) n++; });
    var kp = $("setp-keys"); if (kp && !kp.hidden && !kp.classList.contains("ss-peek")) n++;
    return n;
  }
  function paintMore() {
    if (!more) return;
    var n = counts(), sp = more.querySelector("span"), cb = more.querySelector("input");
    cb.checked = !!U.all;
    var txt = cur === "basic" ? T("This page shows what most people change. Look, Tree and Account hold the rest.") : n ? (n === 1 ? T("1 more option is hidden.") : T("{0} more options are hidden.").replace("{0}", n)) : (U.all ? T("Showing every option.") : "");
    if (sp.textContent !== txt) sp.textContent = txt;
  }
  function apply(v) {
    cur = v; M.setAttribute("data-ssv", v); M.classList.toggle("ss-basic", v === "basic");
    var show = VIEW_PANELS[v];
    PANELS.forEach(function (id) { var p = $("setp-" + id); if (p) p.hidden = show.indexOf(id) < 0; });
    M.querySelectorAll(".ss-peek").forEach(function (n) { n.classList.remove("ss-peek"); });
    if (bar) bar.querySelectorAll("[data-stab]").forEach(function (b) { var on = b.dataset.stab === v; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
    openKey = "";
    decorate();
    if (v === "acct" && U.all) ensureKeys();
  }
  function ensureKeys() { if (!kpainted) { kpainted = true; emit("keys"); } }
  function emit(k) { emitting = true; try { document.dispatchEvent(new CustomEvent("fr-settab", { detail: k })); } catch (e) {} emitting = false; }
  function go(v, focus) {
    mineView = v;
    var old = $("sett-" + VIEW2OLD[v]);
    if (old) old.click();
    if (mineView) { mineView = null; apply(v); }
    if (focus && bar) { var b = bar.querySelector('[data-stab="' + v + '"]'); if (b) b.focus(); }
  }
  document.addEventListener("fr-settab", function (e) {
    if (emitting) return;
    var k = e.detail, v;
    if (mineView) { v = mineView; mineView = null; }
    else if (!wasOpen && M.classList.contains("open")) v = k === lastOld ? lastView : (OLD2VIEW[k] || "look");
    else v = OLD2VIEW[k] || "look";
    lastOld = k; lastView = v; apply(v);
    if (k === "keys") { kpainted = true; var kp = $("setp-keys"); if (kp) kp.classList.add("ss-peek"); }
    if (k === "a11y") { openKey = "a11y"; paintOpen(); }
  });

  /* ---------- decorating the sections ---------- */
  function mark(el) { if (el && !el.hasAttribute("data-bs")) el.setAttribute("data-bs", ""); }
  function wrapTitle(h) {
    var b = h.querySelector(":scope>.sattl"); if (b) return b;
    var n = null; for (var c = h.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.textContent.trim()) { n = c; break; }
    if (!n) return null;
    b = document.createElement("button"); b.type = "button"; b.className = "sattl"; b.setAttribute("aria-expanded", "false");
    h.insertBefore(b, n); b.appendChild(n); return b;
  }
  /* the controls that were scattered over two places now sit together */
  function merge() {
    var u = null; sections().forEach(function (s) { if (!u && s.querySelector(".uizs")) u = s; });
    var lp = $("a11yL"), lpRow = lp && lp.closest("label.stp");
    if (u && lpRow && lpRow.parentNode && !u.contains(lpRow)) {
      var gr = lpRow.closest("details.sgrp"); lpRow.style.marginTop = "6px"; u.appendChild(lpRow);
      if (gr && !gr.querySelector(".stp")) gr.classList.add("ss-empty");
    }
    var lm = null; sections().forEach(function (s) { if (!lm && s.querySelector("[data-lines]")) lm = s; });
    var rm = $("a11yM"), rmRow = rm && rm.closest("label.stp");
    if (lm && rmRow && rmRow.parentNode && !lm.contains(rmRow)) {
      var g2 = rmRow.closest("details.sgrp"); rmRow.style.marginTop = "6px"; lm.appendChild(rmRow);
      if (g2 && !g2.querySelector(".stp")) g2.classList.add("ss-empty");
    }
  }
  function prepare() {
    merge();
    /* the Language section wraps its heading and picker in a div; lift them out so it opens and closes like the others */
    var ls = $("langS"), lsec = ls && ls.closest(".setp>section");
    if (lsec && lsec.firstElementChild && lsec.firstElementChild.tagName === "DIV" && !lsec.firstElementChild.classList.contains("sth") && lsec.firstElementChild.querySelector(":scope>.sth")) {
      var w = lsec.firstElementChild; while (w.firstChild) lsec.insertBefore(w.firstChild, w); w.remove();
    }
    sections().forEach(function (s) {
      if (s.classList.contains("fr-calset") && !headOf(s)) { var d = s.firstElementChild; if (d && d.tagName === "DIV") { d.className = "sth"; d.removeAttribute("style"); } }
    });
    var kp = $("setp-keys"), ks = kp && kp.querySelector(":scope>section");
    if (ks && !headOf(ks) && !ks.querySelector(":scope>.sth")) { var kh = document.createElement("div"); kh.className = "sth"; kh.textContent = T("Shortcut keys"); ks.insertBefore(kh, ks.firstChild); }
  }
  function decorate() {
    if (busy) return; busy = true;
    try {
      prepare();
      sections().forEach(function (s) {
        var k = skey(s), h = headOf(s);
        if (s.dataset.sk !== k) s.dataset.sk = k;
        var o = ORDER[k]; s.style.order = o == null ? 50 : o;
        if (ADV[k]) { if (!s.hasAttribute("data-adv")) s.setAttribute("data-adv", ""); } else if (s.hasAttribute("data-adv")) s.removeAttribute("data-adv");
        var hint = s.querySelector(":scope>.sfhint");
        if (h && HINTS[k] && !hint) { hint = document.createElement("p"); hint.className = "sfhint"; hint.textContent = T(HINTS[k]); h.after(hint); }
        if (h) { var ttl = wrapTitle(h); if (ttl) s.classList.add("sa"); }
        /* Basics */
        if (BASIC_ALL[k]) s.setAttribute("data-bsa", "");
        else if (k === "theme") { mark(h); mark(hint); mark(s.querySelector(".seg")); }
        else if (k === "boxes") { var tz = $("bwR"); mark(tz && tz.closest("label.stp")); tz = $("tzR"); mark(tz && tz.closest("label.stp")); }
        else if (k === "bk") { mark(h); mark(hint); var pb = $("pfBk"); mark(pb && pb.closest("label.stp")); }
      });
      paintOpen(); paintMore();
    } catch (e) { console.error(e); }
    if (mo) mo.takeRecords();
    busy = false;
  }
  function paintOpen() {
    sections().forEach(function (s) {
      var on = s.classList.contains("sa") && !!openKey && s.dataset.sk === openKey;
      if (s.classList.contains("ss-open") !== on) s.classList.toggle("ss-open", on);
      var b = s.querySelector(":scope>.sth>.sattl"); if (b && b.getAttribute("aria-expanded") !== String(on)) b.setAttribute("aria-expanded", String(on));
    });
  }
  function ensureVisible(s) {
    var wrap = M.querySelector(".sfwrap"), off = (wrap ? wrap.offsetHeight : 0) + 8;
    var r = s.getBoundingClientRect(), mr = M.getBoundingClientRect(), top = r.top - mr.top - off, bottom = r.bottom - mr.bottom;
    if (top < 0) M.scrollTop += top; else if (bottom > -8) M.scrollTop += Math.min(bottom + 16, top);
  }
  M.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".sattl"); if (!b || M.classList.contains("sfind")) return;
    var s = b.closest("section"); if (!s) return; e.preventDefault();
    var k = s.dataset.sk; openKey = openKey === k ? "" : k; paintOpen();
    if (openKey) requestAnimationFrame(function () { ensureVisible(s); });
  });

  /* ---------- revealing a place (links, Popular, search results sent from elsewhere) ---------- */
  function reveal(t) {
    var el = typeof t === "string" ? document.querySelector(t) : t; if (!el || !M.contains(el)) return;
    var panel = el.closest(".setp"), s = el.closest(".setp>section"); if (!panel) return;
    var home = OLD2VIEW[panel.id.replace("setp-", "")] || "look";
    if (cur === "basic" && el.getClientRects().length) { /* already there on Basics */ }
    else if (cur !== home || panel.hidden) go(home);
    if (s) { if (s.hasAttribute("data-adv")) s.classList.add("ss-peek"); }
    if (panel.id === "setp-keys") { panel.classList.add("ss-peek"); ensureKeys(); }
    if (s && s.classList.contains("sa") && cur !== "basic") { openKey = s.dataset.sk || skey(s); }
    paintOpen(); paintMore();
  }
  function showKey(k) {
    var s = sections().filter(function (x) { return x.dataset.sk === k; })[0];
    if (!s && k === "keys") s = $("setp-keys");
    if (!s) return;
    reveal(s);
    requestAnimationFrame(function () {
      var wrap = M.querySelector(".sfwrap"), r = s.getBoundingClientRect(), mr = M.getBoundingClientRect();
      M.scrollTop += r.top - mr.top - (wrap ? wrap.offsetHeight : 0) - 12;
      var h = s.querySelector(".sth") || s; h.classList.remove("frblink"); void h.offsetWidth; h.classList.add("frblink"); setTimeout(function () { h.classList.remove("frblink"); }, 1400);
    });
  }
  function chips(into, cls) {
    into.innerHTML = "";
    POPULAR.forEach(function (p) {
      var ok = p[1] === "keys" || sections().some(function (x) { return x.dataset.sk === p[1]; }); if (!ok) return;
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-pop", p[1]); b.textContent = T(p[0]); into.appendChild(b);
    });
  }

  /* ---------- presets ---------- */
  var applying = false;
  function setRange(id, v) { var el = $(id); if (!el) return; el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }
  function setCheck(el, on) { if (el && el.checked !== on) el.click(); }
  function clickSel(sel) { var b = document.querySelector(sel); if (b) b.click(); }
  function cardFields(fn) { M.querySelectorAll("#cardF [data-cardf]").forEach(function (c) { setCheck(c, fn(c.dataset.cardf)); }); }
  var PRESETS = {
    simple: { name: "Simple", note: "Bigger text and only the main details on each card.", run: function () {
      clickSel('[data-uiz="1.25"]'); setRange("tzR", 110); cardFields(function (k) { return k === "b" || k === "dd"; }); setCheck($("genC"), true); U.all = 0;
    } },
    standard: { name: "Standard", note: "The usual sizes and details.", run: function () {
      clickSel('[data-uiz="1"]'); ["cards", "boxes", "a11y"].forEach(function (k) { clickSel('#modal [data-rs="' + k + '"]'); }); U.all = 0;
    } },
    everything: { name: "Everything", note: "Every detail on cards and every option shown.", run: function () {
      cardFields(function () { return true; }); setCheck($("genC"), true); U.all = 1;
    } }
  };
  function applyPreset(k) {
    var p = PRESETS[k]; if (!p) return;
    applying = true; try { p.run(); } catch (e) { console.error(e); }
    applying = false; U.pre = k; save(); M.classList.toggle("ss-all", !!U.all);
    paintPre(T("Applied: ") + T(p.name) + ".");
    setTimeout(function () { decorate(); }, 80);
  }
  function paintPre(msg) {
    if (!intro) return;
    intro.querySelectorAll("[data-pre]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.pre === U.pre)); });
    var m = intro.querySelector(".ssmsg"); if (m && msg != null) m.textContent = msg;
  }
  /* any change made by hand afterwards means the preset no longer describes the settings */
  function touched(e) {
    if (applying || !U.pre || !e.target.closest || e.target.closest(".ssintro,.stabs,.sfwrap,.ssmore,.sattl,.ib,.sflink")) return;
    U.pre = ""; save(); paintPre("");
  }
  M.addEventListener("change", touched); M.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("button.seg button, .seg button, .rsb, [data-uiz], .thb")) touched(e); });

  /* ---------- Reset all ---------- */
  function resetAll() {
    applying = true;
    var sel = "[data-rs],[data-pr],[data-lsreset],[data-kball]:not([disabled])";
    [].slice.call(M.querySelectorAll(".setp")).forEach(function (r) { [].slice.call(r.querySelectorAll(sel)).forEach(function (b) { try { b.click(); } catch (e) {} }); });
    clickSel('[data-uiz="1"]'); setCheck($("pfEasy"), false);
    applying = false; U.all = 0; U.pre = ""; save(); M.classList.remove("ss-all"); paintPre(""); setTimeout(decorate, 80);
  }
  function resetAsk(on) {
    var wrap = M.querySelector(".sfwrap"), q = M.querySelector(".ssq"), btn = $("ssRA"); if (!wrap) return;
    if (!on) { if (q) q.remove(); return; }
    if (q) return;
    q = document.createElement("div"); q.className = "ssq"; q.setAttribute("role", "alert");
    q.innerHTML = "<span>" + esc(T("Put every setting back to its default?")) + '</span><button type="button" class="btn pri" data-ra="yes">' + esc(T("Yes, reset")) + '</button><button type="button" class="btn" data-ra="no">' + esc(T("Cancel")) + "</button>";
    var sfb = wrap.querySelector(".sfbar"); sfb.after(q); q.querySelector(".pri").focus();
    if (btn) btn.blur();
  }

  /* ---------- building the pieces ---------- */
  function build() {
    var wrap = M.querySelector(".sfwrap"), old = M.querySelector(".setabs");
    if (!old) return false;
    if (bar && bar.isConnected) return true;
    bar = document.createElement("div"); bar.className = "stabs"; bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", T("Settings sections"));
    bar.innerHTML = VIEWS.map(function (v) { return '<button type="button" role="tab" data-stab="' + v[0] + '" aria-selected="' + (v[0] === cur) + '" tabindex="' + (v[0] === cur ? 0 : -1) + '">' + esc(T(v[1])) + "</button>"; }).join("");
    if (wrap) wrap.appendChild(bar); else old.after(bar);
    bar.addEventListener("click", function (e) { var b = e.target.closest("[data-stab]"); if (b) go(b.dataset.stab, false); });
    bar.addEventListener("keydown", function (e) {
      var b = e.target.closest && e.target.closest("[data-stab]"); if (!b) return;
      var all = [].slice.call(bar.querySelectorAll("[data-stab]")), i = all.indexOf(b);
      var j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key]; if (j == null) return;
      if (document.dir === "rtl" || (M.closest("[dir=rtl]"))) { if (e.key === "ArrowRight") j = i - 1; else if (e.key === "ArrowLeft") j = i + 1; }
      e.preventDefault(); go(all[(j + all.length) % all.length].dataset.stab, true);
    });
    /* Reset all next to the search box */
    var sfb = wrap && wrap.querySelector(".sfbar");
    if (sfb && !$("ssRA")) { var ra = document.createElement("button"); ra.type = "button"; ra.id = "ssRA"; ra.className = "ssra"; ra.textContent = T("Reset all"); sfb.appendChild(ra); }
    /* the Popular list under the search box */
    var box = wrap && wrap.querySelector(".sfbox");
    if (box && !popBox) {
      popBox = document.createElement("div"); popBox.className = "sspop"; popBox.hidden = true; popBox.setAttribute("role", "group"); popBox.setAttribute("aria-label", T("Popular"));
      box.appendChild(popBox);
      var inp = $("sfIn");
      if (inp) {
        var showPop = function () { if (inp.value) { popBox.hidden = true; return; } popBox.innerHTML = "<h4>" + esc(T("Popular")) + "</h4>"; var tmp = document.createElement("div"); chips(tmp); [].slice.call(tmp.children).forEach(function (b) { popBox.appendChild(b); }); popBox.hidden = false; };
        inp.addEventListener("focus", showPop); inp.addEventListener("input", function () { popBox.hidden = !!inp.value || popBox.hidden; if (!inp.value) showPop(); });
        inp.addEventListener("keydown", function (e) { if (e.key === "ArrowDown" && !popBox.hidden) { var f = popBox.querySelector("button"); if (f) { e.preventDefault(); f.focus(); } } else if (e.key === "Escape" && !popBox.hidden && !inp.value) { popBox.hidden = true; e.stopPropagation(); } }, true);
        document.addEventListener("pointerdown", function (e) { if (!popBox.hidden && !e.target.closest(".sfbox")) popBox.hidden = true; }, true);
        popBox.addEventListener("pointerdown", function (e) { e.preventDefault(); });
        popBox.addEventListener("keydown", function (e) {
          var all = [].slice.call(popBox.querySelectorAll("button")), i = all.indexOf(document.activeElement);
          if (e.key === "ArrowDown") { e.preventDefault(); (all[i + 1] || all[0]).focus(); } else if (e.key === "ArrowUp") { e.preventDefault(); if (i <= 0) inp.focus(); else all[i - 1].focus(); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); popBox.hidden = true; inp.focus(); }
        });
        popBox.addEventListener("click", function (e) { var b = e.target.closest("[data-pop]"); if (b) { popBox.hidden = true; showKey(b.dataset.pop); } });
      }
    }
    /* Basics intro: presets and Popular */
    var first = M.querySelector(".setp");
    intro = document.createElement("div"); intro.className = "ssintro";
    intro.innerHTML = '<div class="ssh">' + esc(T("Quick setup")) + '</div><p class="sfhint" style="margin:0">' + esc(T("Pick one to set many options at once. You can still change each one.")) + "</p>" +
      '<div class="sspre" role="group" aria-label="' + esc(T("Quick setup")) + '">' + Object.keys(PRESETS).map(function (k) { return '<button type="button" data-pre="' + k + '" aria-pressed="' + (U.pre === k) + '"><b>' + esc(T(PRESETS[k].name)) + "</b><small>" + esc(T(PRESETS[k].note)) + "</small></button>"; }).join("") + "</div>" +
      '<p class="sfhint ssmsg" role="status" aria-live="polite"></p>';
    first.parentNode.insertBefore(intro, first);
    intro.addEventListener("click", function (e) { var b = e.target.closest("[data-pre]"); if (b) { applyPreset(b.dataset.pre); return; } b = e.target.closest("[data-pop]"); if (b) showKey(b.dataset.pop); });
    more = document.createElement("div"); more.className = "ssmore";
    more.innerHTML = "<span></span><label><input type=\"checkbox\" id=\"ssAll\"> " + esc(T("Show all options")) + "</label>";
    var panels = M.querySelectorAll(".setp"), lastP = panels[panels.length - 1]; lastP.after(more);
    more.querySelector("input").addEventListener("change", function (e) { U.all = e.target.checked ? 1 : 0; save(); M.classList.toggle("ss-all", !!U.all); if (U.all && !$("setp-keys").hidden) ensureKeys(); paintMore(); });
    M.addEventListener("click", function (e) {
      if (e.target.closest("#ssRA")) { resetAsk(!M.querySelector(".ssq")); return; }
      var b = e.target.closest("[data-ra]"); if (!b) return;
      if (b.dataset.ra === "yes") resetAll(); resetAsk(false);
    });
    M.classList.toggle("ss-all", !!U.all);
    return true;
  }
  function refreshChips() {}

  /* ---------- keep everything in step ---------- */
  var tq = 0;
  function later() { if (tq) return; tq = requestAnimationFrame(function () { tq = 0; if (!bar || !bar.isConnected) build(); decorate(); }); }
  function start() {
    if (!build()) { setTimeout(start, 120); return; }
    apply("basic"); refreshChips();
    mo = new MutationObserver(function (recs) {
      if (busy) return;
      for (var i = 0; i < recs.length; i++) if (recs[i].target === M && recs[i].attributeName === "class") { var on = M.classList.contains("open"); if (on && !wasOpen) refreshChips(); wasOpen = on; }
      /* our own pieces change all the time; only edits to the sections matter (a rebuilt section loses its tags) */
      var real = recs.some(function (r) { return r.type === "childList" && r.target.closest && !r.target.closest(".ssintro,.sspop,.stabs,.ssmore,.sfwrap,.ssq"); });
      if (real) decorate();
    });
    mo.observe(M, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    /* the search box sits in the sticky header; a search result list is a different view, so Reset-all question closes */
    M.addEventListener("input", function (e) { if (e.target && e.target.id === "sfIn") resetAsk(false); });
  }
  /* places other code sends people to (a link, the tour, "Show me") must open the section that holds them */
  function hookGo() {
    if (window.__frGo && !window.__frGo.__ss) {
      var g0 = window.__frGo;
      window.__frGo = function (sel) { try { var el = typeof sel === "string" ? document.querySelector(sel) : sel; if (el && M.contains(el)) reveal(el); } catch (e) {} return g0.apply(this, arguments); };
      window.__frGo.__ss = 1;
      return true;
    }
    return !!(window.__frGo && window.__frGo.__ss);
  }
  var tries = 0; (function poll() { if (!hookGo() && tries++ < 50) setTimeout(poll, 200); })();
  window.__frSS = { show: function (v) { if (VIEW_PANELS[v]) go(v, false); }, reveal: reveal, view: function () { return cur; }, key: showKey };
  start();
})();
