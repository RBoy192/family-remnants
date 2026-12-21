/* Keyboard shortcuts for familyremnants.com and the Windows app (loaded by siteTag in src/worker.js, before the other add-ons).
 * One list of single-key shortcuts that the person can change in Settings > Shortcuts (kept on this device,
 * localStorage "family-archive-keys": { actionId: "key" }). Desktop only: phones, tablets held by touch and the Android app never
 * get the Shortcuts tab and never run the new keys.
 *
 *  - window.__frKeys.is(id, e): true when keydown event e is the key now chosen for action id. The older shortcuts (treebar.js,
 *    modes.js, years.js and the search key in index.html) ask this too, so every one of them can be changed in one place.
 *  - The new actions (UI size, light/dark, reset, add, details, side menu, chart style, zoom, fit) run from the listener below.
 *  - Settings > Shortcuts (#setp-keys, markup in both index.html files) is drawn here: a button per action that waits for the next
 *    key, a Reset per row, Reset all, and a warning on every row that shares its key with another.
 */
(function () {
  "use strict";
  if (window.__frKeys) return;
  var KEY = "family-archive-keys";
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var $ = function (id) { return document.getElementById(id); };

  /* legacy: true = the shortcut already existed and its own file asks __frKeys.is() */
  var ACTS = [
    { id: "search", def: "f", legacy: 1, label: "Search by name" },
    { id: "inlaws", def: "i", legacy: 1, label: "Show or hide in-laws' families" },
    { id: "every", def: "e", legacy: 1, label: "Open every card (Everyone)" },
    { id: "print", def: "p", legacy: 1, label: "Print this view" },
    { id: "present", def: "t", legacy: 1, label: "Present the tree full screen, for a TV" },
    { id: "years", def: "y", legacy: 1, label: "Watch the family grow through the years" },
    { id: "uisize", def: "u", label: "UI size options" },
    { id: "theme", def: "l", label: "Switch between light and dark" },
    { id: "reset", def: "r", label: "Reset the view" },
    { id: "add", def: "a", label: "Add a relative to the selected person" },
    { id: "details", def: "d", label: "Show or hide the details pane" },
    { id: "side", def: "s", label: "Show or hide the side menu" },
    { id: "chart", def: "c", label: "Next chart style (Boxes, Ladder, Ring, Starburst)" },
    { id: "zoomin", def: "+", label: "Zoom in" },
    { id: "zoomout", def: "-", label: "Zoom out" },
    { id: "fit", def: "0", label: "Fit the whole tree" },
    { id: "settings", def: ",", label: "Open Settings" },
    { id: "history", def: "h", label: "History and undo" },
    { id: "map", def: "m", label: "Map of places" },
    { id: "relate", def: "o", label: "How are two people related?" },
    { id: "book", def: "b", label: "Family book" },
    { id: "merge", def: "g", label: "Find and merge duplicate people" }
  ];
  var BY = {}; ACTS.forEach(function (a) { BY[a.id] = a; });
  /* keys that already mean something fixed, so they cannot be given to an action */
  var FIXED = /^(escape|enter|delete|backspace|tab|space|arrowup|arrowdown|arrowleft|arrowright|home|end|pageup|pagedown|\?|\/|[1-9]| )$/;

  function phone() {
    try { if (window.Capacitor) return true; return !!(window.matchMedia && matchMedia("(max-width:900px), (hover:none) and (pointer:coarse)").matches); } catch (e) { return false; }
  }
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  var custom = load();
  function save() { try { if (Object.keys(custom).length) localStorage.setItem(KEY, JSON.stringify(custom)); else localStorage.removeItem(KEY); } catch (e) {} }
  function key(id) { var a = BY[id]; if (!a) return ""; var k = custom[id]; return typeof k === "string" && k.length === 1 ? k : a.def; }
  function norm(k) { k = String(k || ""); if (k === "=") k = "+"; return k.length === 1 ? k.toLowerCase() : k.toLowerCase(); }
  function is(id, e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return false;
    var k = String(e.key || ""), b = key(id);
    if (!b) return false;
    if (b === "+" && (k === "+" || k === "=")) return true;
    return k.toLowerCase() === b;
  }
  function show(id) { var k = key(id); return (k === " " ? "Space" : k.toUpperCase()) + (id === "search" ? "  /" : ""); }
  function clashes(id) { var b = key(id); return ACTS.filter(function (a) { return a.id !== id && key(a.id) === b; }); }

  window.__frKeys = {
    list: function () { return ACTS.slice(); }, key: key, is: is, show: show, on: function () { return !phone(); },
    clashes: clashes, changed: function () { return Object.keys(custom).length; }
  };

  /* ---------- the new actions ---------- */
  function click(sel) { var b = typeof sel === "string" ? document.querySelector(sel) : sel; if (b && !b.disabled) { b.click(); return true; } return false; }
  var RUN = {
    uisize: function (F) {
      if (!F.openSettings) return;
      F.openSettings("look", ".uizs");
      setTimeout(function () { var b = document.querySelector(".uizs [aria-pressed=true]") || document.querySelector(".uizs button"); if (b) b.focus(); }, 120);
    },
    theme: function () { click("#modeB"); },
    reset: function (F) { if (F.ui.page === "tree") click("[data-reset]"); },
    add: function (F) {
      if (F.ui.page !== "tree") return;
      var id = F.ui.sel;
      if (!id || !F.P.has(id)) { F.toast(T("Click a person first, then press the key again to add a relative.")); return; }
      var box = document.querySelector('#world .box[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]:not(.ghost)') || document.querySelector('.ch-n[data-id="' + id + '"]');
      var r = box ? box.getBoundingClientRect() : { left: innerWidth / 2, width: 0, bottom: innerHeight / 2 };
      var nm = $("nmenu"); if (nm) nm.remove();
      F.showCtx(id, r.left + r.width / 2, r.bottom);
      var w = document.querySelector("#ctx .ctxsubw.sw-add");
      if (w) F.ctxSub(w, true, true); else F.hideCtx();
    },
    details: function (F) {
      if (F.ui.page !== "tree") return;
      var dr = $("drawer");
      if (dr && dr.classList.contains("open")) { click("#dclose"); return; }
      var id = F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : F.ui.root;
      if (id && F.P.has(id)) { F.showPane(); F.openDrawer(id); } else click("#dtab");
    },
    side: function () { var app = document.querySelector(".app"); if (!app) return; click(app.classList.contains("sidecut") ? "#stab" : "#sclose"); },
    chart: function (F) {
      if (F.ui.page !== "tree") return;
      var bs = [].slice.call(document.querySelectorAll("#chTop [data-chm]"));
      if (!bs.length) return;
      var i = bs.findIndex(function (b) { return b.getAttribute("aria-pressed") === "true"; });
      bs[(i + 1) % bs.length].click();
    },
    zoomin: function (F) { if (F.ui.page === "tree") click($("chV") ? '[data-chz="in"]' : '[data-zoom="1"]'); },
    zoomout: function (F) { if (F.ui.page === "tree") click($("chV") ? '[data-chz="out"]' : '[data-zoom="-1"]'); },
    settings: function (F) { if (F.openSettings) F.openSettings(); else click("#setB"); },
    history: function (F) { if (F.ui.page === "tree") click("#histB"); },
    map: function (F) { click('.side .nav[data-page="map"]'); },
    relate: function (F) { click("#relB"); },
    book: function (F) { click("#bookB"); },
    merge: function (F) { click("#dupB"); },
    fit: function (F) { if (F.ui.page === "tree") click($("chV") ? '[data-chz="fit"]' : "[data-fit]"); }
  };

  var rec = null; /* the action whose key is being chosen in Settings */
  document.addEventListener("keydown", function (e) {
    if (rec || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || phone()) return;
    var F = window.__fr; if (!F || !F.ui) return;
    var t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    if (typing || document.querySelector(".modal.open,#hits.open,#ctx,.kp-scrim")) return;
    for (var i = 0; i < ACTS.length; i++) {
      var a = ACTS[i];
      if (a.legacy || !is(a.id, e)) continue;
      e.preventDefault();
      try { RUN[a.id](F); } catch (x) {}
      return;
    }
  });

  /* ---------- Settings > Shortcuts ---------- */
  var css = document.createElement("style");
  css.id = "keysCSS"; css.setAttribute("data-keep", "");
  css.textContent = [
    "@media (max-width:900px),(hover:none) and (pointer:coarse){#sett-keys,#setp-keys{display:none!important}}",
    ".kb-list{display:flex;flex-direction:column;gap:2px;margin:6px 0 10px}",
    /* wide screens: the Shortcuts tab is twice as wide and the rows flow down two columns, so it is half as tall */
    "@media(min-width:900px){#modal:has(#setp-keys:not([hidden])){width:min(1200px,calc(100vw - 32px))!important}",
    "html.uiz #modal:has(#setp-keys:not([hidden])){width:min(1200px,calc(100vw / var(--uiz) - 32px))!important}",
    "#modal #setp-keys{column-count:1}",
    "#setp-keys .kb-list{display:block;column-count:2;column-gap:36px}",
    "#setp-keys .kb-row{break-inside:avoid}}",
    ".kb-row{display:flex;align-items:center;gap:10px;padding:7px 2px;border-bottom:1px solid var(--line)}",
    ".kb-row>span{flex:1;min-width:0;font-size:13.5px}",
    ".kb-row small{display:block;color:#a8571c;font-size:12px;margin-top:2px}",
    ".kb-row.dup small{display:block}",
    ".kb-key{min-width:44px;height:30px;padding:0 10px;border:1px solid var(--line);border-bottom-width:2px;border-radius:7px;background:var(--card);color:var(--ink);font:600 13px Inter,system-ui,sans-serif;cursor:pointer}",
    ".kb-key:hover{border-color:var(--fern)}.kb-key:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    ".kb-key.rec{border-color:var(--fern);background:var(--sel,var(--panel));font-weight:500;color:var(--mute)}",
    ".kb-row.dup .kb-key{border-color:#c4711f}",
    ".kb-rs{border:0;background:none;color:var(--mute);font:12.5px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:underline;padding:4px;visibility:hidden}",
    ".kb-row.mod .kb-rs{visibility:visible}",
    ".kb-note{font-size:12.5px;color:var(--mute);margin:0 0 6px}",
    ".kb-warn{font-size:13px;color:#a8571c;margin:4px 0 8px}"
  ].join("\n");
  document.head.appendChild(css);

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function paint() {
    var p = $("setp-keys"); if (!p) return;
    var warn = 0;
    var rows = ACTS.map(function (a) {
      var cl = clashes(a.id), mod = key(a.id) !== a.def; if (cl.length) warn++;
      return '<div class="kb-row' + (cl.length ? " dup" : "") + (mod ? " mod" : "") + '"><span>' + esc(T(a.label)) +
        (cl.length ? "<small>" + esc(T("[personal-removed]e key as") + " " + cl.map(function (c) { return T(c.label); }).join(", ")) + "</small>" : "") + "</span>" +
        '<button type="button" class="kb-key' + (rec === a.id ? " rec" : "") + '" data-kbset="' + a.id + '" aria-label="' + esc(T(a.label) + ": " + show(a.id) + ". " + T("Press to change")) + '" data-i18n-skip>' + (rec === a.id ? esc(T("Press a key…")) : esc(show(a.id))) + "</button>" +
        '<button type="button" class="kb-rs" data-kbrs="' + a.id + '" aria-label="' + esc(T("Back to") + " " + a.def.toUpperCase()) + '">' + esc(T("Reset")) + "</button></div>";
    }).join("");
    p.innerHTML = "<section><p class=\"kb-note\">" + esc(T("Press a key button, then the key you want. Esc cancels. These work on the tree page when you are not typing in a box. Ctrl+Z, Ctrl+Y, Ctrl+S, Ctrl+K, Delete, the arrow keys, 1 to 9 and ? always keep their jobs.")) + "</p>" +
      (warn ? '<div class="kb-warn" role="alert">' + esc(T("Two shortcuts share a key, so pressing it does both. Change one of them.")) + "</div>" : "") +
      '<div class="kb-list">' + rows + "</div>" +
      '<button type="button" class="btn" data-kball="1"' + (Object.keys(custom).length ? "" : " disabled") + ">" + esc(T("Reset all to the default keys")) + "</button></section>";
    if (window.__i18n && window.__i18n.apply) try { window.__i18n.apply(p); } catch (e) {}
  }
  function stopRec(keep) { var was = rec; rec = null; paint(); if (keep && was) { var b = document.querySelector('[data-kbset="' + was + '"]'); if (b) b.focus(); } }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b;
    if ((b = t.closest("#sett-keys"))) { paint(); return; }
    if ((b = t.closest("[data-kbset]"))) { var id = b.dataset.kbset; rec = rec === id ? null : id; paint(); var nb = document.querySelector('[data-kbset="' + id + '"]'); if (nb) nb.focus(); return; }
    if ((b = t.closest("[data-kbrs]"))) { delete custom[b.dataset.kbrs]; save(); rec = null; paint(); return; }
    if (t.closest("[data-kball]")) { custom = {}; save(); rec = null; paint(); return; }
    if (rec && !t.closest("#setp-keys")) stopRec(false);
  });
  /* while a key button waits, the next key goes to it and nowhere else */
  window.addEventListener("keydown", function (e) {
    if (!rec) return;
    if (e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta" || e.key === "CapsLock") return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === "Escape") { stopRec(true); return; }
    var k = e.ctrlKey || e.metaKey || e.altKey ? "" : (e.key === "=" ? "+" : String(e.key || ""));
    if (k.length !== 1 || FIXED.test(k.toLowerCase())) { var id0 = rec; paint(); var bb = document.querySelector('[data-kbset="' + id0 + '"]'); if (bb) { bb.textContent = T("That key is taken. Try another."); bb.classList.add("rec"); } return; }
    var id = rec; k = k.toLowerCase();
    if (k === BY[id].def) delete custom[id]; else custom[id] = k;
    save(); rec = null; paint();
    var nb = document.querySelector('[data-kbset="' + id + '"]'); if (nb) nb.focus();
  }, true);
  window.addEventListener("storage", function (e) { if (e.key === KEY) { custom = load(); paint(); } });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint); else paint();
})();
