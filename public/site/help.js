/* Plain-language help (loaded late, see public/site/late-list.json).
 *   1  "?" tips      a small ? button beside menu and settings labels whose meaning is not obvious. Click or tap (or Enter) shows one or two plain sentences.
 *                    Add one: put a row in TIPS ([where to look, the English label, the tip]).
 *   2  Help bubbles  a short first-visit note the first time each screen opens (tree, Households, Timeline, Files, Statistics, Fan chart, Missing info
 *                    and mistakes, Map, plus the Share and Settings pop-ups). "Got it" hides that one for good; "Don't show help bubbles again" turns them all off.
 *                    Settings > General > Help bubbles turns them back on and shows every one again.
 * Kept on this device in localStorage family-archive-help: { off: 1 when all bubbles are turned off, seen: { id: 1 } }.
 * English text only for now; the i18n.js watcher translates whatever has a dictionary entry. */
(function () {
  "use strict";
  if (window.__frHelp) return;
  var KEY = "family-archive-help";
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var src = function (n) { var t = n && n.nodeType === 1 && n.childNodes.length ? n.firstChild : n; return window.__i18n && t && t.nodeType === 3 ? window.__i18n.src(t) : (n ? n.textContent : ""); };
  function load() { var o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {} return { off: o.off ? 1 : 0, seen: o.seen && typeof o.seen === "object" ? o.seen : {} }; }
  var H = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(H)); } catch (e) {} }
  window.__frHelp = {
    on: function () { return !H.off; },
    setOn: function (b) { H.off = b ? 0 : 1; save(); if (!b) hideBubble(); },
    reset: function () { H = { off: 0, seen: {} }; save(); },
  };

  /* ---------- styles ---------- */
  var st = document.createElement("style"); st.setAttribute("data-keep", "");
  st.textContent = [
    ".fr-q{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;flex:none;margin-left:6px;border:1px solid var(--line);border-radius:50%;background:var(--card);color:var(--mute);font:600 11px/1 Inter,sans-serif;cursor:pointer;vertical-align:middle;padding:0}",
    ".fr-q:hover,.fr-q:focus-visible{color:var(--fern);border-color:var(--fern);outline:none}",
    ".side .nav .fr-q{margin-left:auto;margin-right:26px}",
    ".side summary.nav .fr-q{margin-left:8px;margin-right:0}",
    ".side .rhd .fr-q{margin-left:6px}",
    ".fr-tip{position:fixed;z-index:3000;max-width:260px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:9px 12px;font:400 13px/1.45 Inter,sans-serif;box-shadow:0 8px 26px rgb(16 24 40/.18)}",
    ".fr-hb{position:absolute;z-index:60;top:12px;left:50%;transform:translateX(-50%);width:min(330px,calc(100% - 24px));background:var(--card);color:var(--ink);border:1px solid var(--line);border-left:3px solid var(--fern);border-radius:12px;padding:11px 14px 10px;font:400 13.5px/1.45 Inter,sans-serif;box-shadow:0 10px 30px rgb(16 24 40/.16)}",
    ".fr-hb b{display:block;font:600 14px Inter,sans-serif;margin-bottom:2px}",
    ".fr-hb p{margin:0 0 8px;color:var(--ink)}",
    ".fr-hb .fr-hr{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}",
    ".fr-hb label{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--mute);cursor:pointer}",
    ".fr-hb button{border:0;border-radius:8px;background:var(--fern);color:var(--fernink);font:600 12.5px Inter,sans-serif;padding:6px 12px;cursor:pointer}",
    ".fr-hb.fr-in{position:static;transform:none;width:auto;margin:0 0 12px}",
    "@media(max-width:900px){.fr-hb:not(.fr-in){position:fixed;top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 74px)}}",
  ].join("\n");
  document.head.appendChild(st);

  /* ---------- 1. "?" tips ---------- */
  // [where, English label, tip]. The label is matched on the element's own text, ignoring a trailing "(on)".
  var TIPS = [
    [".side .rhd span, .side .grp h2", "Visibility", "How far the tree opens from the person you picked: older generations (parents, grandparents), younger ones (children) and siblings and cousins. Raise a number to see more of the family."],
    [".side .grp h2", "Quick access", "People you pinned for one-tap return. Drag a name here to pin it."],
    [".side .nav", "Households", "Groups relatives by the home they share, so you can see who lives together."],
    [".side .nav", "Missing info and mistakes", "Lists what is still empty (like a missing birth year) and things that look wrong (like a child born before a parent)."],
    [".side .nav", "Extra-private tree", "Scrambles your tree on this device so only people with the key can read it. Nobody else can, including this website. If you lose the key, the tree cannot be opened."],
    [".side .nav", "Lock this tree", "Asks for a passphrase, PIN or pattern before this tree opens on this device."],
    [".side .nav", "Comments", "Notes on a person's card, like “this photo is from 1962”. Anyone with access can read them, and they never change the tree."],
    [".side .nav", "Requests", "Fixes that relatives with view-only access suggest, like a corrected date. Each one waits for you to approve or reject it. Approving it changes the tree."],
    [".side .nav", "Backups", "Automatic weekly copies of your tree, kept for you to restore if something goes wrong."],
    [".side .nav", "Find duplicates", "Finds people who may be listed twice and helps you join them into one."],
    [".side summary", "More", "Things you use less often, like importing and exporting your tree."],
    ["#modal .sth", "Help bubbles", "The short tips that show the first time you open a screen."],
    ["#modal .stp div", "Faster, simpler look", "Turns off shadows, fades and photos on cards so the tree draws faster on an older phone or a slow computer."],
    ["#modal .sth", "Side menu", "Choose which items show in the menu on the left. Hidden items can still be found with the search box (Ctrl or Cmd + K)."],
    [".fr-modal b", "Who is included", "Leave it on everyone, or pick just some relatives. People you leave out are never sent to this link at all."],
    [".fr-modal b", "What a Vault tree can't share", "An extra-private tree is scrambled, so links that need the website to read it (invites, co-owners, limited links) are switched off."],
  ];
  var openTip = null;
  function closeTip() { if (openTip) { openTip.remove(); openTip = null; } }
  function showTip(btn) {
    closeTip();
    var d = document.createElement("div"); d.className = "fr-tip"; d.setAttribute("role", "tooltip"); d.textContent = T(btn.getAttribute("data-tip"));
    document.body.appendChild(d); openTip = d;
    var r = btn.getBoundingClientRect(), w = d.offsetWidth, hgt = d.offsetHeight;
    var x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = r.bottom + 8;
    if (y + hgt > innerHeight - 8) y = Math.max(8, r.top - hgt - 8);
    d.style.left = x + "px"; d.style.top = y + "px";
  }
  document.addEventListener("click", function (e) {
    var q = e.target.closest && e.target.closest(".fr-q");
    if (q) { e.preventDefault(); e.stopPropagation(); if (openTip && openTip._for === q) closeTip(); else { showTip(q); openTip._for = q; } return; }
    if (openTip && !(e.target.closest && e.target.closest(".fr-tip"))) closeTip();
  }, true);
  document.addEventListener("keydown", function (e) {
    var q = e.target.closest && e.target.closest(".fr-q");
    if (q && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); q.click(); }
    else if (e.key === "Escape" && openTip) { closeTip(); }
  }, true);
  window.addEventListener("scroll", closeTip, true);
  function addTips() {
    TIPS.forEach(function (t) {
      document.querySelectorAll(t[0]).forEach(function (el) {
        if (el.querySelector(":scope > .fr-q")) return;
        var tx = (src(el) || "").replace(/\s+/g, " ").replace(/\s*\((on)\)\s*$/, "").trim();
        if (tx !== t[1]) return;
        var q = document.createElement("span"); q.className = "fr-q"; q.setAttribute("role", "button"); q.tabIndex = 0;
        q.setAttribute("aria-label", T("What is this?")); q.setAttribute("data-tip", t[2]); q.textContent = "?";
        var chev = el.querySelector(":scope > .chev"); if (chev) el.insertBefore(q, chev); else el.appendChild(q);
      });
    });
  }

  /* ---------- 2. help bubbles ---------- */
  var HELP = {
    tree: ["Your family tree", "Click a card to see that person and add relatives. Drag the background to move around, and use the + and − buttons to zoom."],
    homes: ["Households", "People who live together are grouped here. Handy for seeing who shares a roof, a street or a country."],
    time: ["Timeline", "Everything in your tree in date order: births, marriages and more. Click an entry to open that person."],
    files: ["Files", "Photos and documents attached to people. Open one to see who it belongs to."],
    stats: ["Statistics", "Quick numbers about your family, like how many people, the oldest line and the most common names."],
    fan: ["Fan chart", "A half-circle picture of someone's ancestors. Each ring is one generation further back."],
    gaps: ["Missing info and mistakes", "On the left, what is still empty. On the right, things that look wrong. Fix them one by one."],
    map: ["Map of places", "Pins show where people were born, lived or are buried. Click a pin to see who."],
    share: ["Share with family", "Pick how relatives can join: just look, add their own details, or edit. You can switch a link off any time."],
    settings: ["Settings", "Change how the site looks and works. Use the search box at the top to find an option fast."],
  };
  var bubble = null;
  function hideBubble() { if (bubble) { bubble.remove(); bubble = null; } }
  function bubbleFor(id, host, inline, before) {
    if (H.off || H.seen[id] || !HELP[id] || !host) return;
    hideBubble();
    var b = document.createElement("div"); b.className = "fr-hb" + (inline ? " fr-in" : ""); b.setAttribute("role", "note"); b.dataset.hb = id;
    var t = document.createElement("b"); t.textContent = T(HELP[id][0]);
    var p = document.createElement("p"); p.textContent = T(HELP[id][1]);
    var row = document.createElement("div"); row.className = "fr-hr";
    var lab = document.createElement("label"), cb = document.createElement("input"); cb.type = "checkbox"; lab.appendChild(cb); lab.appendChild(document.createTextNode(T("Don't show help bubbles again")));
    var ok = document.createElement("button"); ok.type = "button"; ok.textContent = T("Got it");
    ok.onclick = function () { H.seen[id] = 1; if (cb.checked) H.off = 1; save(); hideBubble(); };
    row.appendChild(lab); row.appendChild(ok); b.appendChild(t); b.appendChild(p); b.appendChild(row);
    if (inline) host.insertBefore(b, before === undefined ? host.firstChild : before); else host.appendChild(b);
    bubble = b;
  }
  var lastPage = "";
  function pageNow() { var n = document.querySelector(".side .nav.on[data-page]"); return n ? n.dataset.page : ""; }
  function checkPage() {
    var pg = pageNow();
    if (pg === lastPage) return; lastPage = pg;
    hideBubble();
    if (pg && HELP[pg]) setTimeout(function () { if (pageNow() === pg && !(window.__frOnboard && window.__frOnboard.active) && !document.querySelector(".modal.open,.fr-modal.open")) bubbleFor(pg, document.querySelector(".main")); }, 700);
  }
  function checkDialogs() {
    var sh = document.querySelector(".fr-modal.open .fr-mbody");
    if (sh && !sh.querySelector(".fr-hb")) bubbleFor("share", sh, true);
    var sm = document.querySelector("#modal.open"), tabs = sm && (sm.querySelector(".stabs") || sm.querySelector(".setabs"));
    if (tabs && !sm.querySelector(".fr-hb")) bubbleFor("settings", tabs.parentNode, true, tabs.nextSibling);
  }
  var raf = 0;
  function tick() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; addTips(); checkPage(); checkDialogs(); }); }
  function start() {
    addTips(); checkPage();
    [".side", "#modal"].forEach(function (s) { var el = document.querySelector(s); if (el) new MutationObserver(tick).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-hidden"] }); });
    new MutationObserver(tick).observe(document.body, { childList: true }); // pop-ups built later (Share)
    window.addEventListener("fr-late", tick);
  }
  if (document.readyState === "complete") setTimeout(start, 300); else window.addEventListener("load", function () { setTimeout(start, 300); });
})();
