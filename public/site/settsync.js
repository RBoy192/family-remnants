/* Settings sync: look-and-feel choices follow the account across devices (Settings > Account > Sync settings).
 * Loaded first by siteTag in src/worker.js, before prefs.js, the page's own head script and i18n.js, because the choices it brings
 * in from the account must be in localStorage before any of them read it. The server hands the stored copy over as window.__SITE.settings
 * (src/settings-sync.js), so there is no wait and no reload. Only people who are signed in sync anything.
 *
 * Settings are cut into groups (GROUPS). Each group is pushed and pulled on its own, last change wins per group, and each group has a
 * "this device only" switch kept in this browser (localStorage family-archive-sync.off). UI size and pane sizes start as device-only.
 * Nothing about the tree, names, locks or passphrases is in any group; the server accepts only the keys listed in SYNC_KEYS.
 * Other devices that are open pick changes up on their next visit, or after you come back to the tab (a bar offers a reload).
 */
(function () {
  "use strict";
  if (window.__frSync) return;
  var S = window.__SITE || {};
  if (!S.user || !S.settings) return;
  var P = "family-archive-", SK = P + "sync", LOOK = P + "look", PREFS = P + "prefs";
  var SETS = P + "settings", OBJ = {}; OBJ[LOOK] = 1; OBJ[PREFS] = 1; OBJ[SETS] = 1; /* SETS: the page's one saved-settings object (window.__frSettings) */
  function not(list) { return function (p) { return list.indexOf(p) < 0; }; }
  function is(p0) { return function (p) { return p === p0; }; }
  var all = function () { return true; };
  /* [id, label, hint, [[storage key, picker for objects]], device-only to begin with] */
  var GROUPS = [
    ["theme", "Light or dark, and colours", "Page colour, dark colour and layout.", [[P + "theme"], [P + "light"], [P + "dark"], [P + "lastlight"]]],
    ["lang", "Language", "", [[P + "lang"]]],
    ["lp", "Large print and Easy mode", "", [[LOOK, is("lp")], [P + "easy"], [P + "easy-prev"]]],
    ["tree", "Tree look", "Box width, text size, direction, surnames, passed-away style.", [[LOOK, not(["uiz", "lp", "lines"])]]],
    ["lines", "Line colours and styles", "", [[LOOK, is("lines")], [SETS, is("lines")], [P + "lines"]]],
    ["prefs", "Everyday settings", "Date format, name on cards, start-up view, sound and the rest of General.", [[PREFS, all]]],
    ["lite", "Faster, simpler look", "", [[P + "lite"]]],
    ["keys", "Keyboard shortcuts", "", [[P + "keys"]]],
    ["menu", "Side menu and view choices", "Hidden menu items, generation colours, calendars, chart style.", [[P + "sidehide"], [P + "gencol"], [P + "cals"], [P + "chart"], [P + "cu-show"], [P + "extras"], [P + "more"], [SETS, is("more")]]],
    ["uiz", "UI size", "Often differs between a phone and a computer.", [[LOOK, is("uiz")]], 1],
    ["panes", "Pane sizes", "How wide the side panes are on this screen.", [[P + "widths"], [P + "sidebar"], [P + "legend"], [P + "details"], [SETS, not(["lines", "more"])]], 1]
  ].map(function (g) { return { id: g[0], label: g[1], hint: g[2], keys: g[3], dev: !!g[4] }; });
  var BYID = {}, BYKEY = {};
  GROUPS.forEach(function (g) { BYID[g.id] = g; g.keys.forEach(function (k) { (BYKEY[k[0]] = BYKEY[k[0]] || []).push(g); }); });

  var ls = window.localStorage, rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  function get(k) { try { return ls.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v === null || v === undefined) rawRemove.call(ls, k); else rawSet.call(ls, k, v); } catch (e) {} }
  function parse(k) { try { var o = JSON.parse(get(k) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }

  function loadState() {
    var o = {}; try { o = JSON.parse(get(SK) || "{}") || {}; } catch (e) {}
    return { on: o.on === 0 ? 0 : 1, off: Array.isArray(o.off) ? o.off : GROUPS.filter(function (g) { return g.dev; }).map(function (g) { return g.id; }), t: o.t || {}, snap: o.snap || {}, dirty: o.dirty || {} };
  }
  var st = loadState();
  function saveState() { put(SK, JSON.stringify(st)); }
  function isOff(g) { return !st.on || st.off.indexOf(g.id) >= 0; }

  /* what this device holds for a group, in the shape that goes to the server */
  function snap(g) {
    var v = {};
    g.keys.forEach(function (s) {
      if (OBJ[s[0]]) { var o = parse(s[0]), r = {}; for (var p in o) if (s[1](p)) r[p] = o[p]; v[s[0]] = r; }
      else v[s[0]] = get(s[0]);
    });
    return v;
  }
  function empty(v) { for (var k in v) { var x = v[k]; if (x && typeof x === "object" ? Object.keys(x).length : x !== null) return false; } return true; }
  var applying = false;
  function apply(g, v) {
    applying = true;
    try {
      g.keys.forEach(function (s) {
        var k = s[0]; if (!(k in v)) return;
        if (OBJ[k]) {
          var o = parse(k), r = v[k] && typeof v[k] === "object" ? v[k] : {};
          for (var p in o) if (s[1](p)) delete o[p];
          for (var q in r) if (s[1](q)) o[q] = r[q];
          if (Object.keys(o).length || k === LOOK) put(k, JSON.stringify(o)); else put(k, null);
        } else put(k, typeof v[k] === "string" ? v[k] : null);
      });
    } finally { applying = false; }
  }

  /* ---- boot: take newer groups from the account before anything reads them ---- */
  var R = (S.settings && S.settings.groups) || {}, applied = [];
  if (st.on) GROUPS.forEach(function (g) {
    if (isOff(g)) return;
    var r = R[g.id];
    if (r && r.t > (st.t[g.id] || 0) && !st.dirty[g.id]) {
      var before = JSON.stringify(snap(g));
      apply(g, r.v || {});
      var now = JSON.stringify(snap(g));
      st.t[g.id] = r.t; st.snap[g.id] = now;
      if (now !== before) applied.push(g.id);
    } else if (!r && !(g.id in st.snap)) {
      var s0 = snap(g); st.snap[g.id] = "";
      if (!empty(s0)) st.dirty[g.id] = 1;
    }
  });
  saveState();

  /* ---- changes made here ---- */
  var timer = 0, busy = false;
  function note(k) {
    if (applying || !st.on || !BYKEY[k]) return;
    BYKEY[k].forEach(function (g) {
      if (isOff(g)) return;
      var now = JSON.stringify(snap(g));
      if (now !== st.snap[g.id]) st.dirty[g.id] = 1; else delete st.dirty[g.id];
    });
    saveState(); queue(2500);
  }
  Storage.prototype.setItem = function (k, v) { var r = rawSet.apply(this, arguments); if (this === ls) note(k); return r; };
  Storage.prototype.removeItem = function (k) { var r = rawRemove.apply(this, arguments); if (this === ls) note(k); return r; };
  function queue(ms) { clearTimeout(timer); if (Object.keys(st.dirty).length) timer = setTimeout(push, ms); }
  function push(keep) {
    clearTimeout(timer);
    var ids = Object.keys(st.dirty).filter(function (id) { return BYID[id] && !isOff(BYID[id]); });
    if (!ids.length || busy || !st.on) return;
    var body = { groups: {} }, sent = {};
    ids.forEach(function (id) { var v = snap(BYID[id]); body.groups[id] = { v: v }; sent[id] = JSON.stringify(v); });
    busy = true;
    fetch("/api/me/settings", { method: "POST", credentials: "same-origin", keepalive: !!keep, headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (j) {
        busy = false; var g = (j.settings && j.settings.groups) || {};
        ids.forEach(function (id) {
          if (g[id]) st.t[id] = g[id].t;
          if (JSON.stringify(snap(BYID[id])) === sent[id]) { delete st.dirty[id]; st.snap[id] = sent[id]; }
        });
        saveState(); setStatus(); queue(1500);
      }, function () { busy = false; setStatus(); });
  }
  if (Object.keys(st.dirty).length) setTimeout(function () { push(); }, 1800);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") push(true); else check();
  });
  window.addEventListener("pagehide", function () { push(true); });

  /* ---- coming back to a tab that has been away: has another device changed anything? ---- */
  var lastCheck = Date.now();
  function check() {
    if (!st.on || Date.now() - lastCheck < 60000) return;
    lastCheck = Date.now();
    fetch("/api/me/settings", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var g = j && j.settings && j.settings.groups; if (!g) return;
      var news = GROUPS.filter(function (x) { var r = g[x.id]; return r && r.t > (st.t[x.id] || 0) && !st.dirty[x.id] && !isOff(x) && !same(x, r.v); });
      if (news.length) bar(news);
    }, function () {});
  }
  function same(g, v) {
    var cur = snap(g), a = JSON.stringify(cur), b;
    var copy = {}; g.keys.forEach(function (s) { var k = s[0], x = v && v[k]; copy[k] = OBJ[k] ? (x && typeof x === "object" ? x : {}) : (typeof x === "string" ? x : null); });
    b = JSON.stringify(copy);
    return a === b || sortedStr(cur) === sortedStr(copy);
  }
  function sortedStr(o) { return JSON.stringify(o, function (k, v) { if (v && typeof v === "object" && !Array.isArray(v)) { var r = {}; Object.keys(v).sort().forEach(function (x) { r[x] = v[x]; }); return r; } return v; }); }

  /* ---- small helpers for the page ---- */
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function css() {
    if ($("frSyncCSS")) return;
    var el = document.createElement("style"); el.id = "frSyncCSS"; el.setAttribute("data-keep", "");
    el.textContent = [
      "#frSyncBar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:90;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 24px);padding:9px 12px 9px 16px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 30px rgb(16 24 40/.22);font:500 13.5px Inter,sans-serif}",
      "#frSyncBar button{border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:8px;padding:6px 12px;font:600 13px Inter,sans-serif;cursor:pointer;white-space:nowrap}",
      "#frSyncBar button.pri{background:var(--fern);color:var(--fernink);border-color:var(--fern)}",
      "#modal .fsy-row{display:flex;align-items:flex-start;gap:10px;padding:6px 0;font-size:14px;cursor:pointer}",
      "#modal .fsy-row input{margin-top:3px;flex:none}#modal .fsy-row small{display:block;font-size:12px;color:var(--mute)}",
      "#modal .fsy-list{margin:6px 0 0;border-top:1px solid var(--line);padding-top:6px}",
      "#modal .fsy-st{font-size:12.5px;color:var(--mute);margin:8px 0 0}"
    ].join("\n");
    document.head.appendChild(el);
  }
  function bar(news) {
    css(); var b = $("frSyncBar"); if (b) b.remove();
    b = document.createElement("div"); b.id = "frSyncBar"; b.setAttribute("role", "status");
    b.innerHTML = "<span>" + esc(T("Settings changed on another device.")) + '</span><button type="button" class="pri" data-a="r">' + esc(T("Reload to use them")) + '</button><button type="button" data-a="x">' + esc(T("Not now")) + "</button>";
    b.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("button"); if (!a) return;
      if (a.dataset.a === "r") { news.forEach(function (g) { delete st.t[g.id]; }); saveState(); location.reload(); } else b.remove();
    });
    document.body.appendChild(b);
  }

  /* ---- Settings > Account > Sync settings ---- */
  function status() {
    var n = Object.keys(st.dirty).length;
    if (!st.on) return T("Sync is off on this device.");
    if (busy || n) return T("Saving to your account…");
    return T("Up to date with your account.");
  }
  function setStatus() { var e = $("fsyStat"); if (e) e.textContent = status(); }
  function mount() {
    var p = $("setp-acct"); if (!p || p.querySelector("[data-fsync]")) return;
    css();
    var sec = document.createElement("section"); sec.setAttribute("data-fsync", "1");
    p.appendChild(sec); render(sec);
    sec.addEventListener("change", function (e) {
      var i = e.target; if (!i || !i.dataset) return;
      if (i.id === "fsyOn") {
        st.on = i.checked ? 1 : 0;
        if (st.on) GROUPS.forEach(function (g) { if (!isOff(g)) { var r = R[g.id]; st.snap[g.id] = st.snap[g.id] || ""; st.dirty[g.id] = 1; } });
        saveState(); render(sec); if (st.on) queue(300); return;
      }
      if (i.dataset.fg) {
        var g = BYID[i.dataset.fg], at = st.off.indexOf(g.id);
        if (i.checked && at >= 0) { st.off.splice(at, 1); st.dirty[g.id] = 1; st.snap[g.id] = ""; queue(300); }
        else if (!i.checked && at < 0) { st.off.push(g.id); delete st.dirty[g.id]; }
        saveState(); setStatus();
      }
    });
  }
  function render(sec) {
    var h = '<div class="sth">' + esc(T("Sync settings")) + '</div><p class="pfn" style="margin:0 0 6px">' + esc(T("Keep your look-and-feel choices on every device you sign in on. Uncheck anything that should stay on this device only.")) + "</p>" +
      '<label class="fsy-row"><input type="checkbox" id="fsyOn"' + (st.on ? " checked" : "") + '><span>' + esc(T("Sync my settings with my account")) + "</span></label>";
    if (st.on) h += '<div class="fsy-list" role="group" aria-label="' + esc(T("What to sync")) + '">' + GROUPS.map(function (g) {
      return '<label class="fsy-row"><input type="checkbox" data-fg="' + g.id + '"' + (isOff(g) ? "" : " checked") + "><span>" + esc(T(g.label)) + (g.hint ? "<small>" + esc(T(g.hint)) + "</small>" : "") + "</span></label>";
    }).join("") + "</div>";
    h += '<p class="fsy-st" id="fsyStat" role="status" aria-live="polite">' + esc(status()) + "</p>";
    sec.innerHTML = h;
  }
  function ready(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  ready(function () {
    mount();
    window.addEventListener("fr-late", mount);
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#setB, #setM, [data-settab=acct]")) setTimeout(mount, 0); });
    if (applied.length && window.__fr && window.__fr.toast) setTimeout(function () { try { window.__fr.toast(T("Settings from your account applied.")); } catch (e) {} }, 1500);
  });
  window.__frSync = { groups: GROUPS.map(function (g) { return g.id; }), pushNow: function () { return push(); }, state: function () { return JSON.parse(JSON.stringify(st)); } };
})();
