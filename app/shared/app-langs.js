// Language packs for the offline apps (desktop program and Android app). Loaded right after app-offline.js, before i18n.js.
//
// The apps carry no translation dictionaries (public/site/i18n/<code>.json, about 300-500 KB each) so the install stays small. Each language is a
// "language pack" the person adds on demand and can delete again:
//   - a pack is downloaded from the website (SERVER/site/i18n/<code>.json) and kept on the device in IndexedDB, so it works offline afterwards;
//   - public/site/i18n.js asks window.__frPacks for the dictionary (load), puts a download mark on each language in the picker (mark), and asks
//     for the pack before switching to a language that isn't on the device yet (need / get);
//   - Settings > Appearance > Language packs lists every language with its size, Download, Delete and "Update available" (when the website's
//     dictionary version, public/site/i18n/packs.json written by tools/stamp.mjs, is newer than the one the pack was downloaded with);
//   - deleting the language in use falls back to English.
// The website never loads this file: it loads languages exactly as before.
(function () {
  "use strict";
  var IDX = "fr-app-packs", MAN = "fr-app-packs-man", DB = "fr-lang-packs";
  var SERVER = (function () { try { return localStorage.getItem("fr-app-server") || "https://familyremnants.com"; } catch (e) { return "https://familyremnants.com"; } })();
  var idx = {};   // code -> { v, bytes }   what is on the device (kept in localStorage so the picker knows at once; the dictionaries are in IndexedDB)
  var man = null; // { v, sizes: { code: bytes } }   the website's current dictionary version and file sizes
  try { idx = JSON.parse(localStorage.getItem(IDX) || "{}") || {}; man = JSON.parse(localStorage.getItem(MAN) || "null"); } catch (e) {}
  var busy = {};  // code -> { p: Promise, pct: number }
  var failed = {}; // code -> true after a failed download (row shows Retry)
  var checking = false, checkFailed = false, confirming = null;

  // ---- IndexedDB ----
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, no) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("p"); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction("p", mode), res = fn(t.objectStore("p"));
        t.oncomplete = function () { ok(res && res.result); };
        t.onerror = t.onabort = function () { no(t.error); };
      });
    });
  }
  function saveIdx() { try { localStorage.setItem(IDX, JSON.stringify(idx)); } catch (e) {} }

  // ---- numbers and names ----
  function kb(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB"; }
  function size(code) { return (idx[code] && idx[code].bytes) || (man && man.sizes && man.sizes[code]) || 0; }
  function stale(code) { return !!(idx[code] && man && man.v && String(idx[code].v) !== String(man.v)); }
  function langs() { return (window.__i18n && window.__i18n.langs) || []; }
  function name(code) { var l = langs().filter(function (x) { return x[0] === code; })[0]; return l ? l[1] : code; }
  function tt(s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; }
  function online() { return navigator.onLine !== false; }

  // ---- the website's current version and sizes ----
  function check() {
    if (checking) return Promise.resolve();
    checking = true; checkFailed = false; refresh();
    return fetch(SERVER + "/site/i18n/packs.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      if (!j || !j.v || !j.sizes) throw new Error("bad");
      man = j; try { localStorage.setItem(MAN, JSON.stringify(j)); } catch (e) {}
    }).catch(function () { checkFailed = true; }).then(function () { checking = false; refresh(); });
  }

  // ---- download / delete ----
  function download(code) {
    if (busy[code]) return busy[code].p;
    failed[code] = false;
    var st = { pct: 0 };
    st.p = (online() ? Promise.resolve() : Promise.reject(new Error("offline"))).then(function () {
      // the version to ask for: the one the website announced, else the app's own
      var v = (man && man.v) || (window.__i18n && window.__i18n.v) || "0";
      return fetch(SERVER + "/site/i18n/" + encodeURIComponent(code) + ".json?v=" + encodeURIComponent(v), { cache: "no-store" });
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      var total = +r.headers.get("content-length") || size(code), got = 0, parts = [];
      if (!r.body || !r.body.getReader) return r.text();
      var rd = r.body.getReader();
      return (function pump() {
        return rd.read().then(function (x) {
          if (x.done) { var all = new Uint8Array(got), at = 0; parts.forEach(function (p) { all.set(p, at); at += p.length; }); return new TextDecoder().decode(all); }
          parts.push(x.value); got += x.value.length;
          if (total) { var pc = Math.min(99, Math.floor(got * 100 / total)); if (pc !== st.pct) { st.pct = pc; refresh(); } }
          return pump();
        });
      })();
    }).then(function (text) {
      var d = JSON.parse(text);
      if (!d || typeof d !== "object" || !d.s) throw new Error("bad");
      var v = (man && man.v) || (window.__i18n && window.__i18n.v) || "0";
      return tx("readwrite", function (s) { return s.put({ d: d, v: v, bytes: text.length }, code); }).then(function () {
        idx[code] = { v: v, bytes: new Blob([text]).size }; saveIdx();
        return d;
      });
    }).then(function (d) {
      delete busy[code]; refresh();
      // a newer pack of the language in use: read it in now
      if (window.__i18n && window.__i18n.lang === code && window.__i18n.reload) { try { localStorage.removeItem("family-archive-i18n"); } catch (e) {} window.__i18n.reload(); }
      return d;
    }, function (e) {
      delete busy[code]; failed[code] = true; refresh();
      note(e && e.message === "offline" || !online() ? "Connect to the internet to download this language." : "Couldn't download this language. Check your connection and try again.");
      throw e;
    });
    busy[code] = st; refresh();
    return st.p;
  }
  function remove(code) {
    confirming = null;
    var cur = window.__i18n && window.__i18n.lang === code;
    var go = cur && window.__i18n.set ? window.__i18n.set("en") : Promise.resolve();
    return Promise.resolve(go).then(function () {
      try { var c = JSON.parse(localStorage.getItem("family-archive-i18n") || "null"); if (c && c.lang === code) localStorage.removeItem("family-archive-i18n"); } catch (e) {}
      return tx("readwrite", function (s) { return s.delete(code); }).catch(function () {});
    }).then(function () {
      // a deleted pack also leaves "Your language": un-star it (the pin list is shared with the language picker)
      try { var pk = "family-archive-lang-pins", a = JSON.parse(localStorage.getItem(pk) || "null"); if (Array.isArray(a)) localStorage.setItem(pk, JSON.stringify(a.filter(function (x) { return x !== code; }))); } catch (e) {}
      delete idx[code]; saveIdx(); delete failed[code]; refresh(); if (cur) note("Switched to English."); });
  }

  // a short message at the bottom of the screen
  var noteEl = null, noteT = 0;
  function note(msg) {
    if (!noteEl) {
      noteEl = document.createElement("div"); noteEl.className = "fr-packnote"; noteEl.setAttribute("role", "status");
      document.body.appendChild(noteEl);
    }
    noteEl.textContent = msg; noteEl.hidden = false;
    clearTimeout(noteT); noteT = setTimeout(function () { noteEl.hidden = true; }, 5000);
    if (window.__i18n && window.__i18n.scan) window.__i18n.scan(noteEl);
  }

  // ---- the hooks public/site/i18n.js calls ----
  window.__frPacks = {
    // the dictionary of a language on the device
    load: function (code) {
      if (!idx[code]) return Promise.reject(new Error("nopack"));
      return tx("readonly", function (s) { return s.get(code); }).then(function (r) { if (!r || !r.d) { delete idx[code]; saveIdx(); throw new Error("nopack"); } return r.d; });
    },
    need: function (code) { return code !== "en" && !idx[code]; },
    // is the pack on the device (the picker keeps these under "Your language", each with a Delete)
    has: function (code) { return !!idx[code]; },
    // delete it from the device (picker Delete; the language in use falls back to English)
    del: function (code) { return remove(code).catch(function () {}); },
    // download it (picker, with a mark on the language button)
    get: function (code) { return download(code); },
    // the mark on a language button in the picker: size to download, progress, or an update arrow
    mark: function (b, code) { if (code === "en") return; var s = document.createElement("i"); s.className = "fr-pk"; s.setAttribute("data-i18n-skip", ""); b.appendChild(s); paint(b, code); }
  };
  function paint(b, code) {
    var s = b.querySelector(".fr-pk"); if (!s) return;
    var txt = "";
    if (busy[code]) txt = busy[code].pct ? busy[code].pct + "%" : "…";
    else if (failed[code]) txt = "↻";
    else if (!idx[code]) txt = "↓ " + (size(code) ? kb(size(code)) : "");
    else if (stale(code)) txt = "↑";
    s.textContent = txt; b.classList.toggle("fr-pk-off", !idx[code] && !busy[code]);
  }

  // ---- Settings > Appearance > Language packs ----
  var CSS = ".fr-pk{display:block;font-style:normal;font-size:11px;opacity:.75;line-height:1.2;min-height:13px}" +
    ".fr-langgrid button.fr-pk-off span{opacity:.85}" +
    ".fr-packnote{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10100;max-width:min(92vw,460px);padding:10px 16px;border-radius:10px;background:var(--ink,#1f2328);color:var(--card,#fff);font-size:14px;box-shadow:0 6px 24px rgba(0,0,0,.3);text-align:center}.fr-packnote[hidden]{display:none}" +
    ".fr-packs p{margin:0 0 10px;font-size:13px;line-height:1.45;color:var(--mute,var(--muted,#6b6f76))}" +
    ".fr-packs .fr-pkbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}.fr-packs .fr-pkbar span{flex:1 1 auto;font-size:13px;color:var(--mute,var(--muted,#6b6f76))}" +
    ".fr-packs .fr-pklist{display:flex;flex-direction:column;border:1px solid var(--line,#ddd);border-radius:10px;overflow:hidden;max-height:340px;overflow-y:auto}" +
    ".fr-packs .fr-pkrow{display:flex;align-items:center;gap:10px;padding:8px 12px;border-top:1px solid var(--line,#ddd);min-height:46px}.fr-packs .fr-pkrow:first-child{border-top:0}" +
    ".fr-packs .fr-pkname{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;line-height:1.25;font-size:14px}.fr-packs .fr-pkname small{font-size:11.5px;opacity:.7}" +
    ".fr-packs .fr-pkst{font-size:12px;color:var(--mute,var(--muted,#6b6f76));text-align:end;white-space:nowrap}.fr-packs .fr-pkst.up{color:var(--fern,#2f5d3a);font-weight:600}" +
    ".fr-packs .fr-pkrow button{min-width:96px}.fr-packs button{font:inherit;font-size:13px;padding:6px 12px;border:1px solid var(--line,#ccc);border-radius:8px;background:var(--card,#fff);color:inherit;cursor:pointer;white-space:nowrap}" +
    ".fr-packs button:disabled{opacity:.5;cursor:default}.fr-packs button.pri{background:var(--fern,#2f5d3a);color:var(--fernink,var(--fern-ink,#fff));border-color:transparent}.fr-packs button.dng{border-color:#b3412f;color:#b3412f}";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  var panel = null;
  function build() {
    if (!panel) return;
    var list = langs().filter(function (l) { return l[0] !== "en"; });
    var inst = list.filter(function (l) { return idx[l[0]]; }), rest = list.filter(function (l) { return !idx[l[0]]; });
    var scroll = panel.querySelector(".fr-pklist"), top = scroll ? scroll.scrollTop : 0;
    panel.textContent = "";
    var hd = el("div", "sth", "Language packs"); hd.style.marginTop = "0"; panel.appendChild(hd);
    panel.appendChild(el("p", "", "Languages are kept on this device so the app works without a connection. Download the ones you use and delete the rest to free space."));
    var used = inst.reduce(function (a, l) { return a + size(l[0]); }, 0), ups = inst.filter(function (l) { return stale(l[0]); });
    var bar = el("div", "fr-pkbar");
    bar.appendChild(el("span", "", "Languages on this device: " + kb(used)));
    var cb = el("button", "", checking ? "Checking…" : "Check for updates"); cb.type = "button"; cb.disabled = checking || !online();
    cb.addEventListener("click", check); bar.appendChild(cb);
    if (ups.length) { var ua = el("button", "pri", "Update all"); ua.type = "button"; ua.addEventListener("click", function () { ups.forEach(function (l) { download(l[0]).catch(function () {}); }); }); bar.appendChild(ua); }
    panel.appendChild(bar);
    if (checkFailed) panel.appendChild(el("p", "", "Couldn't reach the website to check for updates."));
    else if (man && !checking && !ups.length && inst.length) panel.appendChild(el("p", "", "Everything is up to date."));
    var box = el("div", "fr-pklist");
    var en = el("div", "fr-pkrow"), en1 = el("div", "fr-pkname"); en1.setAttribute("data-i18n-skip", ""); en1.appendChild(el("span", "", "English"));
    en.appendChild(en1); en.appendChild(el("span", "fr-pkst", "Built in")); box.appendChild(en);
    inst.concat(rest).forEach(function (l) { box.appendChild(row(l)); });
    panel.appendChild(box); box.scrollTop = top;
    if (window.__i18n && window.__i18n.scan) window.__i18n.scan(panel);
  }
  function row(l) {
    var code = l[0], r = el("div", "fr-pkrow"), n = el("div", "fr-pkname"), b = busy[code];
    n.setAttribute("data-i18n-skip", ""); n.setAttribute("lang", code);
    n.appendChild(el("span", "", l[1])); if (l[1] !== l[2]) n.appendChild(el("small", "", l[2]));
    r.appendChild(n);
    var st = el("span", "fr-pkst", ""), word = function (t) { st.appendChild(el("span", "", t)); }, num = function (t) { var x = el("span", "", t); x.setAttribute("data-i18n-skip", ""); st.appendChild(document.createTextNode(" ")); st.appendChild(x); };
    if (b) { word("Downloading…"); if (b.pct) num(b.pct + "%"); }
    else if (idx[code] && stale(code)) { word("Update available"); st.className += " up"; }
    else if (idx[code]) { word("Installed"); num("· " + kb(size(code))); }
    else if (size(code)) num(kb(size(code))); else word("Not downloaded");
    r.appendChild(st);
    function btn(text, cls, fn) { var x = el("button", cls || "", text); x.type = "button"; x.addEventListener("click", fn); r.appendChild(x); return x; }
    if (b) btn("Downloading…", "", function () {}).disabled = true;
    else if (!idx[code]) btn(failed[code] ? "Retry" : "Download", "pri", function () { download(code).catch(function () {}); });
    else {
      if (stale(code)) btn("Update", "pri", function () { download(code).catch(function () {}); });
      if (confirming === code) {
        btn("Confirm delete", "dng", function () { remove(code); });
        btn("Cancel", "", function () { confirming = null; build(); });
      } else btn("Delete", "", function () { confirming = code; build(); setTimeout(function () { if (confirming === code) { confirming = null; build(); } }, 6000); });
    }
    return r;
  }
  function refresh() {
    [].forEach.call(document.querySelectorAll(".fr-langgrid button[data-lang]"), function (b) { paint(b, b.dataset.lang); });
    build();
    // the pickers move languages in and out of "Your language" (public/site/i18n.js listens for this)
    try { window.dispatchEvent(new Event("fr-packs")); } catch (e) {}
  }
  window.addEventListener("fr-lang", function () { refresh(); });
  window.addEventListener("online", function () { check(); });

  // put the panel under the Language picker in Settings once Settings is on the page
  function mount() {
    if (panel && panel.isConnected) return true;
    var pick = document.getElementById("langS"); if (!pick) return false;
    var sec = pick.closest("section") || pick.parentNode;
    panel = el("section", "fr-packs"); panel.id = "frPacks";
    sec.parentNode.insertBefore(panel, sec.nextSibling);
    build();
    if (online()) check();
    return true;
  }
  function boot() {
    var st = document.createElement("style"); st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
    if (!mount()) {
      var mo = new MutationObserver(function () { if (mount()) mo.disconnect(); });
      mo.observe(document.documentElement, { childList: true, subtree: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
