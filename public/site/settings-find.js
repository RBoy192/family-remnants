/* Settings: find it, see what you changed, link to it (loaded late by siteTag; works on any page that has the Settings box #modal).
 *   1 Search      a box above the tabs filters every section on every tab; matching rows are outlined
 *   2 Changed     a dot on each section and tab that is not at its default, and "Show only what I changed"
 *   7 Links       #settings, #settings/tree, #settings/tree/direction open Settings there; every section has a small link button
 * Nothing here stores anything. "Changed" is read from the same localStorage keys the settings write (see CH below), so a setting
 * that is added later only needs a row in SLUG and, if it saves somewhere new, a test in CH.
 * Public hooks: window.__frSettingsUi = { open(tab, option), link(tab, option), refresh() }.
 */
(function () {
  "use strict";
  if (window.__frSettingsUi) return;
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var modal, wrap, input, only, status, none, built = false;

  /* ---------- what each section is called in a link, and its synonyms for search ---------- */
  var SLUG = {
    theme: "appearance", uiz: "ui-size", lines: "lines", lmove: "line-motion",
    layout: "direction", cards: "cards", boxes: "boxes", dead: "passed-away", sur: "surnames", ord: "name-order", fields: "own-fields",
    a11y: "reading", keys: "shortcuts", panes: "side-panes", who: "your-name", upd: "updates", tour: "tour",
    sv: "start-up", df: "date-format", nm: "name-on-cards", snd: "sound", cdel: "deleting", nw: "new-people", lv: "living-people",
    sm: "side-menu", lite: "lite-mode", nf: "notifications", bk: "backup-reminder"
  };
  var ALIAS = { "tree-direction": "layout", "large-families": "layout", compact: "layout", "blood-relatives": "layout", dark: "theme", light: "theme", colour: "theme", color: "theme", colours: "theme", theme: "theme", "text-size": "boxes", "box-width": "boxes", "large-print": "a11y", "colour-blind": "a11y", "high-contrast": "a11y", "less-motion": "a11y", accessibility: "a11y", zoom: "uiz", "line-colours": "lines", "date-formats": "df", dates: "df", privacy: "lv", backup: "bk", backups: "bk" };
  var WORDS = {
    theme: "dark mode light mode night colour color palette theme",
    uiz: "zoom bigger smaller menu size scale",
    layout: "direction up down ancestors zig-zag one row compact blood relatives in-laws",
    boxes: "box width text size font generation colours",
    a11y: "large print colour blind contrast keyboard outline screen reader motion symbols",
    lite: "faster slow phone battery shadows",
    sm: "hide menu items sidebar",
    lv: "privacy birth dates hide",
    df: "dates format day month year"
  };
  var TABS = { account: "acct", appearance: "look", look: "look", tree: "tree", accessibility: "a11y", a11y: "a11y", shortcuts: "keys", keys: "keys", general: "gen", gen: "gen", acct: "acct" };

  /* ---------- reading the saved values ---------- */
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function js(k) { try { var o = JSON.parse(ls(k) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  var DEFLOOK = { bw: 170, tz: 1, dead: "normal", sur: "cur", ord: "as", dir: "down" };
  var A11YK = ["lp", "sx", "hc", "fo", "sp", "rm"];
  var CH = {
    theme: function () { var t = ls("family-archive-theme"); return (t && t !== "light") || (ls("family-archive-light") && ls("family-archive-light") !== "classic") || (ls("family-archive-dark") && ls("family-archive-dark") !== "navy"); },
    uiz: function () { var z = js("family-archive-look").uiz; return !!z && +z !== 1; },
    lines: function () { return Object.keys(js("family-archive-look").lines || {}).length > 0; },
    lmove: function () { var m = ls("family-archive-lines"); return !!m && m !== "fade"; },
    layout: function () { var L = js("family-archive-look"); return (L.dir || "down") !== "down" || !!L.org || !!L.cmp || !!L.blood; },
    cards: function () { var c = js("family-archive-look").card; return !!c && (typeof c !== "object" || Object.keys(c).length > 0); },
    boxes: function () { var L = js("family-archive-look"); return (L.bw || 170) !== 170 || (L.tz || 1) !== 1 || ls("family-archive-gencol") === "0"; },
    dead: function () { return (js("family-archive-look").dead || "normal") !== "normal"; },
    sur: function () { return (js("family-archive-look").sur || "cur") !== "cur"; },
    ord: function () { return (js("family-archive-look").ord || "as") !== "as"; },
    a11y: function () { var L = js("family-archive-look"), cv = L.cv; return A11YK.some(function (k) { return !!L[k]; }) || (!!cv && cv !== "none"); },
    panes: function () { return ls("family-archive-autohide") === "1" || ls("family-archive-side-autohide") === "1"; },
    who: function () { return !!(ls("family-archive-name") || "").trim(); },
    sv: function () { var p = js("family-archive-prefs"); return "sv" in p || "sview" in p; },
    df: function () { return "df" in js("family-archive-prefs"); },
    nm: function () { return "nm" in js("family-archive-prefs"); },
    snd: function () { var p = js("family-archive-prefs"); return "vib" in p || "tap" in p; },
    cdel: function () { return "cdel" in js("family-archive-prefs"); },
    nw: function () { var p = js("family-archive-prefs"); return "sur" in p || "side" in p; },
    lv: function () { var p = js("family-archive-prefs"); return "lv" in p || "lvx" in p; },
    bk: function () { return "bk" in js("family-archive-prefs"); },
    lite: function () { return ls("family-archive-lite") === "1" && ls("family-archive-lite-auto") !== "1"; },
    sm: function () { try { var a = JSON.parse(ls("family-archive-sidehide") || "[]"); return Array.isArray(a) && a.length > 0; } catch (e) { return false; } }
  };
  var PANEL_CH = { keys: function () { return Object.keys(js("family-archive-keys")).length > 0; } };

  /* ---------- the sections ---------- */
  function sectionKey(s) {
    var b = s.querySelector("[data-rs]"); if (b) return b.getAttribute("data-rs");
    if (s.dataset.pfs) return s.dataset.pfs;
    if (s.querySelector(".uizs")) return "uiz";
    if (s.querySelector("#lsIn")) return "lines";
    if (s.querySelector("[data-ldead]")) return "dead";
    if (s.querySelector("[data-lsur]")) return "sur";
    if (s.querySelector("[data-lord]")) return "ord";
    if (s.querySelector("#cfB")) return "fields";
    if (s.querySelector("#whoI")) return "who";
    if (s.querySelector("#updChk")) return "upd";
    if (s.querySelector("#tourB")) return "tour";
    if (s.querySelector("#ahC")) return "panes";
    if (s.querySelector("[data-lines]")) return "lmove";
    return "";
  }
  function panels() { return Array.prototype.slice.call(modal.querySelectorAll(".setp")); }
  function sections() { return Array.prototype.slice.call(modal.querySelectorAll(".setp > section")); }
  function norm(s) { s = String(s || "").toLowerCase(); try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {} return s; }
  function textOf(s) {
    var k = sectionKey(s), t = s.textContent || "";
    s.querySelectorAll("[aria-label],[title]").forEach(function (n) { t += " " + (n.getAttribute("aria-label") || "") + " " + (n.getAttribute("title") || ""); });
    return norm(t + " " + (WORDS[k] || ""));
  }
  function headText(s) { var h = s.querySelector(".sth, .sthr, summary, h3"); return h ? (h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.textContent : h.textContent) : ""; }

  /* ---------- changed from default ---------- */
  var busy = false;
  function refresh() {
    if (!modal || busy) return; busy = true;
    try {
      panels().forEach(function (p) {
        var any = false, id = p.id.replace("setp-", "");
        Array.prototype.forEach.call(p.children, function (s) {
          if (s.tagName !== "SECTION") return;
          var k = sectionKey(s), on = !!(k && CH[k] && CH[k]());
          if (on) any = true;
          if (on !== s.hasAttribute("data-chg")) { if (on) s.setAttribute("data-chg", "1"); else s.removeAttribute("data-chg"); }
        });
        if (PANEL_CH[id] && PANEL_CH[id]()) any = true;
        var tab = $("sett-" + id);
        if (tab && any !== tab.hasAttribute("data-chg")) { if (any) tab.setAttribute("data-chg", "1"); else tab.removeAttribute("data-chg"); }
      });
      decorate();
      filter();
    } finally { busy = false; }
  }
  var rt = 0;
  function later() { clearTimeout(rt); rt = setTimeout(refresh, 80); }

  /* a small link button in every section heading (copy the link to that setting) */
  function decorate() {
    sections().forEach(function (s) {
      var h = s.querySelector(".sth, .sthr"); if (!h || h.querySelector(".sflink")) return;
      var k = sectionKey(s), tab = s.parentNode.id.replace("setp-", ""); if (!k || !SLUG[k]) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "sflink"; b.setAttribute("data-sfl", tab + "/" + SLUG[k]);
      b.setAttribute("aria-label", T("Copy link to this setting")); b.title = T("Copy link to this setting");
      b.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg>';
      var rs = h.querySelector(".rsb"); if (rs) h.insertBefore(b, rs); else h.appendChild(b);
      if (!h.classList.contains("sthr")) h.classList.add("sfh");
    });
    panels().forEach(function (p) {
      var id = p.id.replace("setp-", ""), tab = $("sett-" + id), l = p.querySelector(":scope > .sfpl");
      if (!l) { l = document.createElement("div"); l.className = "sfpl"; p.insertBefore(l, p.firstChild); }
      if (tab && l.textContent !== tab.textContent.trim()) l.textContent = tab.textContent.trim();
    });
  }
  function linkFor(path) { return location.origin + location.pathname + location.search + "#settings/" + path; }
  function copy(text, done) {
    function fallback() { var t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e) {} t.remove(); done(); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }

  /* ---------- the search box and the filter ---------- */
  function words() { return norm(input.value).split(/\s+/).filter(Boolean); }
  function filter() {
    if (!input) return;
    var q = words(), ch = only.checked, on = q.length > 0 || ch;
    modal.classList.toggle("sfind", on);
    var shown = 0;
    modal.querySelectorAll(".sfhit").forEach(function (n) { n.classList.remove("sfhit"); });
    panels().forEach(function (p) {
      var vis = 0;
      Array.prototype.forEach.call(p.children, function (s) {
        if (s.tagName !== "SECTION") return;
        var ok = true;
        if (on) {
          var t = textOf(s);
          ok = q.every(function (w) { return t.indexOf(w) >= 0; }) && (!ch || s.hasAttribute("data-chg"));
        }
        s.classList.toggle("sfx", !ok);
        if (ok) vis++;
        if (ok && q.length) {
          var hd = norm(headText(s)), hitHead = q.every(function (w) { return hd.indexOf(w) >= 0; });
          if (hitHead) { var h = s.querySelector(".sth, .sthr"); if (h) h.classList.add("sfhit"); }
          else s.querySelectorAll("label.stp, .cardf label, .thb, .seg button, .thh, .acts .btn, .sth").forEach(function (r) { var rt = norm(r.textContent + " " + (r.getAttribute("aria-label") || "")); if (q.every(function (w) { return rt.indexOf(w) >= 0; })) r.classList.add("sfhit"); });
        }
      });
      p.classList.toggle("sfempty", on && !vis);
      shown += vis;
    });
    var msg = "";
    if (on && !shown) msg = q.length ? T("Nothing matches “{0}”.").replace("{0}", input.value.trim()) : T("Nothing here has been changed from its default.");
    none.textContent = msg; none.hidden = !msg;
    status.textContent = on && shown ? T("Settings found: {0}").replace("{0}", shown) : "";
    var c = $("sfClear"); if (c) c.hidden = !input.value;
  }

  /* ---------- building the bar ---------- */
  function build() {
    modal = $("modal"); if (!modal || built) return; var tabs = modal.querySelector(".setabs"); if (!tabs) return; built = true;
    var st = document.createElement("style");
    st.textContent = [
      "#modal .sfwrap{position:sticky;top:-22px;z-index:3;background:var(--card);margin:-4px 0 18px;padding-top:4px}",
      "#modal .sfwrap .setabs{position:static;margin:0}",
      "#modal .sfbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 8px}",
      "#modal .sfbox{position:relative;flex:1 1 220px;min-width:0}",
      "#modal .sfbox svg{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--mute);pointer-events:none}",
      "#modal .sfbox input{width:100%;font:inherit;font-size:14px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:0 34px 0 32px;height:38px;box-sizing:border-box}",
      "#modal .sfbox input::-webkit-search-cancel-button{display:none}",
      "#modal .sfbox input:focus{outline:none;border-color:var(--fern)}",
      "#modal .sfbox button{position:absolute;right:3px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:0;border-radius:7px;background:none;color:var(--mute);font-size:15px;cursor:pointer}",
      "#modal .sfbox button:hover{background:var(--sel)}",
      "#modal .sfonly{display:flex;align-items:center;gap:7px;font-size:13px;color:var(--mute);cursor:pointer;white-space:nowrap}",
      "#modal .sfonly input{width:18px;height:18px;accent-color:var(--fern);cursor:pointer;margin:0}",
      "#modal .sfonly .sfd{margin:0}",
      "#modal [data-chg]>:is(.sth,.sthr,summary){position:relative}",
      "#modal [data-chg]>:is(.sth,.sthr,summary)::before{content:'';position:absolute;inset-inline-start:-13px;top:50%;margin-top:-3px;width:7px;height:7px;border-radius:50%;background:var(--fern)}",
      "#modal .setabs button[data-chg]::after{content:'';display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--fern);margin-inline-start:6px;vertical-align:2px}",
      "#modal .sfonly .sfd,#modal .sfmark{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--fern)}",
      "#modal .sflink{flex:none;border:0;background:none;color:var(--mute);width:26px;height:26px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;margin-inline-start:4px;position:relative}",
      "#modal .sthr .sflink{margin-inline-end:auto}",
      "#modal .sflink:hover,#modal .sflink:focus-visible{background:var(--sel);color:var(--fern)}",
      "@media(hover:hover){#modal .sflink{opacity:0}#modal section:hover .sflink,#modal .sflink:focus-visible,#modal .sflink[data-msg]{opacity:1}}",
      "#modal .sflink[data-msg]::after{content:attr(data-msg);position:absolute;top:100%;inset-inline-start:0;margin-top:4px;background:var(--ink);color:var(--card);font-size:12px;padding:3px 8px;border-radius:6px;white-space:nowrap;z-index:5}",
      "#modal .sfpl,#modal .sfnone{display:none}",
      "#modal.sfind .sfpl{display:block;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:14px 0 -6px;column-span:all}",
      "#modal.sfind .sfpl:first-child{margin-top:2px}",
      "#modal.sfind .setabs{display:none}",
      "#modal.sfind .setp[hidden]{display:block!important}",
      "#modal.sfind .setp.sfempty[hidden],#modal.sfind .setp.sfempty{display:none!important}",
      "#modal .setp>section.sfx{display:none!important}",
      "#modal .sfhit{box-shadow:0 0 0 2px color-mix(in srgb,var(--fern) 55%,transparent);border-radius:7px}",
      "#modal .sfnone{display:block;color:var(--mute);font-size:13.5px;padding:18px 2px}#modal .sfnone[hidden]{display:none}",
      "@media(max-width:900px){#modal .sfbox input{font-size:16px}}",
      "@media(max-width:600px){#modal .sfwrap{margin-left:-8px;margin-right:-8px;padding-left:8px;padding-right:8px}}"
    ].join("\n");
    document.head.appendChild(st);
    wrap = document.createElement("div"); wrap.className = "sfwrap";
    wrap.innerHTML = '<div class="sfbar"><div class="sfbox"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input type="search" id="sfIn" autocomplete="off" spellcheck="false" placeholder="' + esc(T("Search settings")) + '" aria-label="' + esc(T("Search settings")) + '">' +
      '<button type="button" id="sfClear" hidden aria-label="' + esc(T("Clear search")) + '">✕</button></div>' +
      '<label class="sfonly"><input type="checkbox" id="sfOnly"><span class="sfd" aria-hidden="true"></span><span>' + esc(T("Show only what I changed")) + '</span></label></div>' +
      '<div class="srOnly" id="sfStat" role="status" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></div>';
    tabs.parentNode.insertBefore(wrap, tabs); wrap.appendChild(tabs);
    none = document.createElement("div"); none.className = "sfnone"; none.hidden = true; none.setAttribute("role", "status");
    modal.appendChild(none);
    input = $("sfIn"); only = $("sfOnly"); status = $("sfStat");
    input.addEventListener("input", filter); only.addEventListener("change", filter);
    $("sfClear").addEventListener("click", function () { input.value = ""; filter(); input.focus(); });
    /* Esc clears the search first; only an empty box lets Esc close Settings */
    input.addEventListener("keydown", function (e) { if (e.key === "Escape" && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ""; filter(); } });
    modal.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".sflink"); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      copy(linkFor(b.getAttribute("data-sfl")), function () { b.setAttribute("data-msg", T("Link copied")); setTimeout(function () { b.removeAttribute("data-msg"); }, 1400); });
    });
    modal.addEventListener("click", later); modal.addEventListener("change", later); modal.addEventListener("input", function (e) { if (e.target !== input) later(); });
    try { new MutationObserver(function (m) { if (!busy && m.some(function (r) { return r.type === "childList" && !(r.target.classList && r.target.classList.contains("sfwrap")); })) later(); }).observe(modal, { childList: true, subtree: true }); } catch (e) {}
    /* "/" jumps to the search box while Settings is open */
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || !modal.classList.contains("open")) return;
      var t = e.target; if (t && (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable)) return;
      e.preventDefault(); input.focus(); input.select();
    });
    refresh();
  }

  /* ---------- links: #settings/<tab>/<option> ---------- */
  function resolve(tab, opt) {
    var out = { tab: TABS[tab] || "", sel: "", q: "" };
    if (!opt) return out;
    var key = ALIAS[opt] || "";
    if (!key) for (var k in SLUG) if (SLUG[k] === opt || k === opt) { key = k; break; }
    if (key) {
      var s = sections().filter(function (x) { return sectionKey(x) === key && (!out.tab || x.parentNode.id === "setp-" + out.tab); })[0] || sections().filter(function (x) { return sectionKey(x) === key; })[0];
      if (s) { out.tab = s.parentNode.id.replace("setp-", ""); if (!s.id) s.id = "sfs-" + key; out.sel = "#" + s.id; return out; }
    }
    out.q = opt.replace(/-/g, " ");
    return out;
  }
  /* scroll the Settings box so the section sits just under the sticky search and tabs, then blink its heading */
  function jump(sel, n) {
    var el = document.querySelector(sel); if (!el) return;
    if (!el.getClientRects().length) { if (n < 12) setTimeout(function () { jump(sel, n + 1); }, 60); return; }
    var top = el.getBoundingClientRect().top - modal.getBoundingClientRect().top - (wrap ? wrap.offsetHeight : 0) - 14;
    modal.scrollTop = Math.max(0, modal.scrollTop + top);
    var h = el.querySelector(".sth, .sthr") || el; h.classList.remove("frblink"); void h.offsetWidth; h.classList.add("frblink"); setTimeout(function () { h.classList.remove("frblink"); }, 1400);
  }
  function open(tab, opt, tries) {
    tries = tries || 0;
    var F = window.__fr;
    if (!F || !F.openSettings || !$("modal")) { if (tries < 60) setTimeout(function () { open(tab, opt, tries + 1); }, 100); return; }
    build();
    var r = resolve(String(tab || "").toLowerCase(), String(opt || "").toLowerCase());
    if (input) { input.value = ""; only.checked = false; }
    F.openSettings(r.tab || undefined);
    if (r.sel) setTimeout(function () { jump(r.sel, 0); }, 120);
    else if (r.q && input) { input.value = r.q; filter(); }
  }
  function fromHash() {
    var m = /^#settings(?:\/([\w-]+))?(?:\/([\w-]+))?\/?$/i.exec(location.hash || ""); if (!m) return false;
    try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
    var a = (m[1] || "").toLowerCase(), b = (m[2] || "").toLowerCase();
    if (a && !TABS[a] && !b) { b = a; a = ""; }
    open(a, b); return true;
  }
  addEventListener("hashchange", fromHash);
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#settings"]'); if (!a) return;
    e.preventDefault(); location.hash = a.getAttribute("href");
  });

  window.__frSettingsUi = {
    open: open, refresh: refresh,
    link: function (tab, opt) { return linkFor(tab + (opt ? "/" + opt : "")); }
  };
  function start() {
    if ($("modal")) { build(); new MutationObserver(function (m, o) { if ($("modal") && modal && modal.classList.contains("open")) later(); }).observe($("modal"), { attributes: true, attributeFilter: ["class"] }); }
    fromHash();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
