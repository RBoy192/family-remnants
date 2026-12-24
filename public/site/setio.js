/* Settings you can carry and take back: save all settings to a file and load them on another device, switch between named
 * profiles, and undo the last settings change. Loaded late (public/site/late-list.json), General tab of Settings.
 *
 * One shared read/write helper for every setting that lives in localStorage (window.__frSettingsIO): the settings are spread over
 * about thirty "family-archive-<name>" keys (look, theme, prefs, lang, lines...). KEYS below is the list; anything not in it
 * (the passcode, drafts, caches, per-tree saved views, "seen" flags) is never exported, saved in a profile or undone.
 *   - Profile = a named copy of the settings keys except name, language and menu open/shut state (key "family-archive-profiles").
 *   - Applying a profile or a file, or undoing, writes the keys and reloads the page (the settings are read once at start-up);
 *     restore.js brings Settings back on the same tab, and the toast (with Undo) shows again after the reload.
 *   - Undo: while Settings is open, writes to those keys (Storage.setItem/removeItem) are grouped (changes within ~1s are one
 *     change) and kept in a stack of 10 in sessionStorage (this tab only). The toast stays about 7 seconds.
 */
(function () {
  "use strict";
  if (window.__frSettingsIO) return;
  var P = "family-archive-", SS = "family-archive-setundo";
  var KEYS = ["prefs", "lite", "lite-auto", "lite-set", "theme", "light", "dark", "lastlight", "look", "lang", "lines", "gencol", "legend", "keys",
    "side-autohide", "autohide", "sidehide", "sidebar", "widths", "details", "view-v2", "chart", "cals", "phone", "phone2", "present-speed", "printview",
    "private", "more", "extras", "name", "settings", "profiles"];
  var JSONK = { settings: 1, prefs: 1, look: 1, keys: 1, sidehide: 1, widths: 1, "view-v2": 1, chart: 1, cals: 1, phone: 1, phone2: 1, printview: 1 };
  var NOPROFILE = { name: 1, lang: 1, legend: 1, more: 1, extras: 1, profiles: 1 };
  var KEEPIFABSENT = { name: 1, lang: 1 };
  var LABEL = { prefs: "Everyday settings", lite: "Faster, simpler look", "lite-auto": "Faster, simpler look", "lite-set": "Faster, simpler look", theme: "Theme", light: "Theme", dark: "Theme", lastlight: "Theme",
    look: "Look and size", lang: "Language", settings: "Side panes", lines: "Line style", gencol: "Generation colours", legend: "Key", keys: "Shortcuts", "side-autohide": "Auto-hide panes", autohide: "Auto-hide panes",
    sidehide: "Side menu", sidebar: "Side pane", widths: "Pane widths", details: "Details pane", "view-v2": "How much to show", chart: "Chart style", cals: "Calendars", phone: "Phone settings",
    phone2: "Phone settings", "present-speed": "Present speed", printview: "Print view", "private": "Living people privacy", more: "Menus", extras: "Menus", name: "Your name", profiles: "Profiles" };
  var EXPORT = KEYS.filter(function (k) { return k !== "profiles"; });
  var PROFILE = KEYS.filter(function (k) { return !NOPROFILE[k]; });
  var MAXP = 12, MAXV = 20000;

  var T = function (x) { return window.__i18n && window.__i18n.t ? window.__i18n.t(x) : x; };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ls = null; try { ls = window.localStorage; } catch (e) {}

  /* ---------- the one read/write helper ---------- */
  function get(k) { try { return ls.getItem(P + k); } catch (e) { return null; } }
  var quiet = 0;
  var rawSet = Storage.prototype.setItem, rawRem = Storage.prototype.removeItem;
  function put(k, v) { quiet++; try { if (v == null) rawRem.call(ls, P + k); else rawSet.call(ls, P + k, v); } catch (e) {} quiet--; }
  function read(list) { var o = {}; (list || EXPORT).forEach(function (k) { var v = get(k); if (v != null) o[k] = v; }); return o; }
  /* write: map holds the wanted values for every key in list (a key missing from map is removed, unless it is in keep); returns what changed {key: old value or null} */
  function write(map, list, keep) {
    var before = {};
    list.forEach(function (k) {
      var old = get(k), want = Object.prototype.hasOwnProperty.call(map, k) ? map[k] : (keep && keep[k] ? old : null);
      if (want !== old) { before[k] = old; put(k, want); }
    });
    return before;
  }
  function labels(keys) { var out = []; keys.forEach(function (k) { var l = LABEL[k] || "Settings"; if (out.indexOf(l) < 0) out.push(l); }); return out; }
  function needsReload(keys) { return keys.some(function (k) { return k !== "profiles"; }); }

  /* ---------- undo stack (this tab) ---------- */
  var store = (function () { try { var o = JSON.parse(sessionStorage.getItem(SS) || "null"); if (o && Array.isArray(o.s)) return o; } catch (e) {} return { s: [], t: null }; })();
  function persist() { try { sessionStorage.setItem(SS, JSON.stringify(store)); } catch (e) {} }
  function push(before, text) {
    if (!Object.keys(before).length) return;
    store.s.push({ b: before, l: labels(Object.keys(before)), x: text || "" });
    if (store.s.length > 10) store.s.shift();
    persist();
  }
  var listeners = [];
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); renderUndo(); renderList(); }

  /* ---------- toast ---------- */
  var tt = 0;
  function toast(text, canUndo) {
    var el = $("frSioToast");
    if (!el) {
      el = document.createElement("div"); el.id = "frSioToast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
      el.innerHTML = '<span id="frSioT"></span><button type="button" id="frSioU" class="frsio-u">Undo</button><button type="button" id="frSioX" class="frsio-x" aria-label="Close">\u2715</button>';
      document.body.appendChild(el);
      el.addEventListener("mouseenter", function () { clearTimeout(tt); });
      el.addEventListener("mouseleave", function () { arm(); });
      $("frSioX").addEventListener("click", hide);
      $("frSioU").addEventListener("click", undo);
    }
    $("frSioT").textContent = text; $("frSioU").hidden = !canUndo;
    el.classList.add("show"); arm();
  }
  function arm() { clearTimeout(tt); tt = setTimeout(hide, 7000); }
  function hide() { var el = $("frSioToast"); if (el) el.classList.remove("show"); clearTimeout(tt); }

  /* ---------- watching ordinary changes made in Settings ---------- */
  var grp = null, gt = 0;
  function modalOpen() { var m = $("modal"); return !!(m && m.classList.contains("open")); }
  function note(raw) {
    if (quiet || raw.indexOf(P) !== 0) return;
    var k = raw.slice(P.length); if (KEYS.indexOf(k) < 0 || !modalOpen()) return;
    if (!grp) grp = {};
    if (!(k in grp)) grp[k] = get(k);
    clearTimeout(gt); gt = setTimeout(flush, 900);
  }
  function flush() {
    clearTimeout(gt); if (!grp) return;
    var g = grp, before = {}; grp = null;
    Object.keys(g).forEach(function (k) { if (get(k) !== g[k]) before[k] = g[k]; });
    var ks = Object.keys(before); if (!ks.length) return;
    push(before);
    var l = labels(ks);
    toast(l.length === 1 ? "Changed: " + T(l[0]) : "Several settings changed", true);
    changed();
  }
  Storage.prototype.setItem = function (k, v) { try { if (this === ls) note(String(k)); } catch (e) {} return rawSet.apply(this, arguments); };
  Storage.prototype.removeItem = function (k) { try { if (this === ls) note(String(k)); } catch (e) {} return rawRem.apply(this, arguments); };
  window.addEventListener("pagehide", flush);

  /* ---------- undo ---------- */
  function undo() {
    flush();
    var e = store.s.pop(); if (!e) return;
    var keys = Object.keys(e.b);
    keys.forEach(function (k) { put(k, e.b[k]); });
    if (needsReload(keys)) { store.t = { m: "Change undone", u: false }; persist(); reload(); return; }
    persist(); toast("Change undone", false); changed();
  }
  function reload() { try { location.reload(); } catch (e) {} }

  /* ---------- profiles ---------- */
  function profiles() {
    try { var a = JSON.parse(get("profiles") || "[]"); if (Array.isArray(a)) return a.filter(function (p) { return p && typeof p.n === "string" && p.s && typeof p.s === "object"; }).slice(0, MAXP); } catch (e) {}
    return [];
  }
  function saveProfiles(a) { if (a.length) put("profiles", JSON.stringify(a)); else put("profiles", null); }
  function cleanName(s) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, 30); }
  function active(p) { return PROFILE.every(function (k) { var v = Object.prototype.hasOwnProperty.call(p.s, k) ? p.s[k] : null; return v === get(k); }); }
  /* change the profiles list and keep it undoable (the list is one more setting key) */
  function editProfiles(fn, text) {
    flush();
    var old = get("profiles"), a = profiles(); fn(a); saveProfiles(a);
    var b = {}; if (get("profiles") !== old) { b.profiles = old; push(b); toast(text, true); }
    changed();
  }
  function saveCurrent(name) {
    name = cleanName(name); if (!name) { msg("Give the profile a name first.", true); var i = $("sioName"); if (i) i.focus(); return; }
    var all = profiles(), at = -1; all.forEach(function (p, i) { if (p.n === name) at = i; });
    if (at < 0 && all.length >= MAXP) { msg("You can keep up to 12 profiles. Delete one first.", true); return; }
    editProfiles(function (a) { var p = { n: name, s: read(PROFILE) }; if (at >= 0) a[at] = p; else a.push(p); }, at >= 0 ? "Profile updated: " + name : "Profile saved: " + name);
    var inp = $("sioName"); if (inp) inp.value = "";
  }
  function applyProfile(name) {
    flush();
    var p = profiles().filter(function (x) { return x.n === name; })[0]; if (!p) return;
    var before = write(p.s, PROFILE, null), ks = Object.keys(before);
    if (!ks.length) { msg("You are already using this profile.", false); return; }
    push(before);
    store.t = { m: 'Profile "' + p.n + '" is on', u: true }; persist(); reload();
  }

  /* ---------- export and import ---------- */
  function exportFile() {
    flush();
    var o = { app: "family-remnants-settings", v: 1, saved: new Date().toISOString(), settings: read(EXPORT), profiles: profiles() };
    var blob = new Blob([JSON.stringify(o, null, 1)], { type: "application/json" });
    var a = document.createElement("a"), d = new Date(), z = function (n) { return (n < 10 ? "0" : "") + n; };
    a.href = URL.createObjectURL(blob); a.download = "family-remnants-settings-" + d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + ".json";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    msg("Saved. Load that file in Settings on another device to bring these settings across.", false);
  }
  function okValue(k, v) {
    if (typeof v !== "string" || v.length > MAXV) return false;
    if (JSONK[k]) { try { var j = JSON.parse(v); return !!j && typeof j === "object"; } catch (e) { return false; } }
    return v.length <= 200;
  }
  function parseFile(text) {
    var o; try { o = JSON.parse(text); } catch (e) { return null; }
    if (!o || typeof o !== "object" || o.app !== "family-remnants-settings" || !o.settings || typeof o.settings !== "object" || Array.isArray(o.settings)) return null;
    var s = {}, n = 0, skip = 0;
    Object.keys(o.settings).forEach(function (k) {
      if (EXPORT.indexOf(k) >= 0 && okValue(k, o.settings[k])) { s[k] = o.settings[k]; n++; } else skip++;
    });
    var ps = [];
    (Array.isArray(o.profiles) ? o.profiles : []).slice(0, MAXP).forEach(function (p) {
      if (!p || typeof p.n !== "string" || !cleanName(p.n) || !p.s || typeof p.s !== "object") return;
      var m = {}; Object.keys(p.s).forEach(function (k) { if (PROFILE.indexOf(k) >= 0 && okValue(k, p.s[k])) m[k] = p.s[k]; });
      ps.push({ n: cleanName(p.n), s: m });
    });
    return { s: s, n: n, skip: skip, p: ps, saved: typeof o.saved === "string" ? o.saved : "" };
  }
  var pending = null;
  function pickFile(f) {
    if (!f) return;
    if (f.size > 500000) { msg("That file is too big to be a settings file.", true); return; }
    var rd = new FileReader();
    rd.onload = function () {
      var r = parseFile(String(rd.result || ""));
      if (!r || (!r.n && !r.p.length)) { pending = null; msg("That is not a settings file from this site.", true); return; }
      pending = r;
      var when = ""; try { if (r.saved) when = new Date(r.saved).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch (e) {}
      var box = $("sioMsg"); if (!box) return;
      box.hidden = false; box.className = "sio-msg";
      box.innerHTML = '<div>' + esc("Settings in this file: " + r.n + ". Profiles: " + r.p.length + ".") + '</div>' + (when ? '<div>' + esc("Saved " + when) + '</div>' : "") +
        '<div>Replace the settings on this device with them? You can undo this.</div><div class="sio-b"><button type="button" class="btn pri" data-sio="yes">Replace settings</button><button type="button" class="btn" data-sio="no">Cancel</button></div>';
    };
    rd.onerror = function () { msg("That file could not be read.", true); };
    rd.readAsText(f);
  }
  function applyImport() {
    var r = pending; pending = null; if (!r) return;
    flush();
    var before = write(r.s, EXPORT, KEEPIFABSENT);
    if (r.p.length) {
      var mine = profiles(), old = get("profiles");
      r.p.forEach(function (p) { var at = -1; mine.forEach(function (m, i) { if (m.n === p.n) at = i; }); if (at >= 0) mine[at] = p; else if (mine.length < MAXP) mine.push(p); });
      saveProfiles(mine); if (get("profiles") !== old) before.profiles = old;
    }
    var ks = Object.keys(before);
    if (!ks.length) { msg("These settings are already in use here.", false); return; }
    push(before);
    if (needsReload(ks)) { store.t = { m: "Settings loaded from the file", u: true }; persist(); reload(); return; }
    toast("Settings loaded from the file", true); changed(); msg("", false);
  }

  /* ---------- the section in Settings > General ---------- */
  var CSS = "#frSioToast{width:max-content;position:fixed;left:50%;bottom:24px;transform:translate(-50%,16px);opacity:0;pointer-events:none;z-index:100000;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 24px);" +
    "background:var(--ink,#222);color:var(--bg,#fff);border-radius:10px;padding:9px 10px 9px 16px;font-size:14px;box-shadow:0 8px 28px rgba(0,0,0,.28);transition:opacity .2s,transform .25s}" +
    "#frSioToast.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}" +
    "#frSioToast button{font:inherit;cursor:pointer;border:0;border-radius:7px;min-height:32px;min-width:32px;padding:0 10px;color:inherit}" +
    "#frSioToast .frsio-u{background:color-mix(in srgb,currentColor 20%,transparent);font-weight:600}#frSioToast .frsio-x{background:none;opacity:.7;padding:0 6px}" +
    "[data-sio-sec] .sio-h{font-size:13px;font-weight:600;margin:14px 0 4px}[data-sio-sec] .sio-n{font-size:12.5px;color:var(--mute);margin:0 0 4px}" +
    "[data-sio-sec] .sio-r{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;padding:6px 0;border-bottom:1px solid var(--line)}" +
    "[data-sio-sec] .sio-r .sio-pn{flex:1 1 120px;min-width:0;overflow-wrap:anywhere;font-size:14px}" +
    "[data-sio-sec] .sio-on{font-size:11.5px;font-weight:600;color:var(--fern,#2f6b4f);border:1px solid currentColor;border-radius:99px;padding:0 8px}" +
    "[data-sio-sec] .btn.sm{height:34px;padding:0 12px;font-size:13px}" +
    "[data-sio-sec] .sio-add{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}[data-sio-sec] .sio-add input{flex:1 1 150px;min-width:0;height:40px;padding:0 10px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:inherit;font:inherit}" +
    "[data-sio-sec] .sio-row{display:flex;flex-wrap:wrap;gap:8px}" +
    "[data-sio-sec] .sio-msg{margin-top:10px;padding:10px 12px;border-radius:9px;border:1px solid var(--line);background:var(--panel);font-size:13px}" +
    "[data-sio-sec] .sio-msg.err{border-color:#b3412f;color:#b3412f}[data-sio-sec] .sio-b{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}" +
    "@media (pointer:coarse){[data-sio-sec] .btn.sm{height:40px}#frSioToast button{min-height:40px;min-width:40px}}";
  function msg(t, err) {
    var b = $("sioMsg"); if (!b) return; pending = null;
    if (!t) { b.className = "sio-msg"; b.textContent = ""; b.hidden = true; return; }
    b.hidden = false; b.className = "sio-msg" + (err ? " err" : ""); b.textContent = t;
  }
  function build() {
    var panel = $("setp-gen"); if (!panel || panel.querySelector("[data-sio-sec]")) return;
    if (!$("frSioCss")) { var st = document.createElement("style"); st.id = "frSioCss"; st.textContent = CSS; document.head.appendChild(st); }
    panel.insertAdjacentHTML("beforeend",
      '<section data-sio-sec="1"><div class="sth">Profiles, backup and undo</div>' +
      '<div class="sio-h">Profiles</div><p class="sio-n">Keep a set of settings under a name, such as Reading or Presenting, and switch between them with one tap. Your name and language are not part of a profile.</p>' +
      '<div id="sioList"></div>' +
      '<div class="sio-add"><input id="sioName" type="text" maxlength="30" autocomplete="off" placeholder="Profile name" aria-label="Profile name"><button type="button" class="btn" data-sio="save">Save current settings</button></div>' +
      '<div class="sio-h">Undo</div><div id="sioUndo"></div>' +
      '<div class="sio-h">Move your settings</div><p class="sio-n">Save every setting to a file, then load it on another device.</p>' +
      '<div class="sio-row"><button type="button" class="btn" data-sio="export">Save settings to a file</button><button type="button" class="btn" data-sio="import">Load settings from a file</button></div>' +
      '<input type="file" id="sioFile" accept=".json,application/json" hidden>' +
      '<div id="sioMsg" class="sio-msg" role="status" hidden></div></section>');
    renderList(); renderUndo();
  }
  function renderList() {
    var el = $("sioList"); if (!el) return;
    var a = profiles();
    if (!a.length) { el.innerHTML = '<p class="sio-n">No profiles yet.</p>'; return; }
    el.innerHTML = a.map(function (p) {
      var n = esc(p.n);
      return '<div class="sio-r"><span class="sio-pn">' + n + "</span>" + (active(p) ? '<span class="sio-on">In use</span>' : "") +
        '<button type="button" class="btn sm" data-sio="apply" data-n="' + n + '" aria-label="' + esc("Switch to profile " + p.n) + '">Switch</button>' +
        '<button type="button" class="btn sm" data-sio="upd" data-n="' + n + '" aria-label="' + esc("Replace profile " + p.n + " with the current settings") + '">Update</button>' +
        '<button type="button" class="btn sm" data-sio="del" data-n="' + n + '" aria-label="' + esc("Delete profile " + p.n) + '">Delete</button></div>';
    }).join("");
  }
  function renderUndo() {
    var el = $("sioUndo"); if (!el) return;
    var e = store.s[store.s.length - 1];
    el.innerHTML = e ? '<p class="sio-n">' + esc("Last change: " + e.l.map(T).join(", ")) + '</p><button type="button" class="btn" data-sio="undo">Undo last change</button>'
      : '<p class="sio-n">Nothing to undo yet. Changes you make in Settings can be undone here or from the pop-up.</p>';
  }

  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-sio]") : null; if (!b || !b.closest("#modal")) return;
    var a = b.getAttribute("data-sio"), n = b.getAttribute("data-n");
    if (a === "save") saveCurrent(($("sioName") || {}).value);
    else if (a === "apply") applyProfile(n);
    else if (a === "upd") { editProfiles(function (l) { l.forEach(function (p) { if (p.n === n) p.s = read(PROFILE); }); }, "Profile updated: " + n); }
    else if (a === "del") { editProfiles(function (l) { for (var i = l.length - 1; i >= 0; i--) if (l[i].n === n) l.splice(i, 1); }, "Profile deleted: " + n); }
    else if (a === "undo") undo();
    else if (a === "export") exportFile();
    else if (a === "import") { var f = $("sioFile"); if (f) { f.value = ""; f.click(); } }
    else if (a === "yes") applyImport();
    else if (a === "no") { pending = null; msg("", false); }
  });
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "sioFile") pickFile(e.target.files && e.target.files[0]); });
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.id === "sioName") { e.preventDefault(); saveCurrent(e.target.value); } });

  window.__frSettingsIO = {
    keys: EXPORT.slice(), read: read, write: function (map, list) { return write(map, list || EXPORT, null); },
    undo: undo, onChange: function (f) { listeners.push(f); }
  };

  function boot() {
    build();
    var m = $("modal");
    if (m && window.MutationObserver) new MutationObserver(function () { if (m.classList.contains("open")) { build(); renderList(); renderUndo(); } }).observe(m, { attributes: true, attributeFilter: ["class"] });
    if (store.t) { var t = store.t; store.t = null; persist(); setTimeout(function () { toast(t.m, t.u); renderUndo(); }, 700); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
