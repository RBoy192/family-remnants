/* Settings extras: three small helpers that sit inside the Settings box (loaded late, see public/site/late-list.json).
 *   9  Live preview     a sticky strip at the bottom of Settings (Appearance, Tree and Accessibility tabs) with two sample cards joined
 *                       by a line. It follows light/dark, colours, text size, box width, passed-away style, line style, name on
 *                       cards and date format, so a change is visible before you close Settings.
 *   8  Recommended      one suggestion at a time at the top of Settings, each with one button that does it and a "Not now" that remembers.
 *                       They are worked out on this device only (screen, zoom, system preferences); nothing is sent anywhere.
 *  10  What changed     public/site/whatsnew.json lists new settings, one entry per line. After an update, returning visitors get a small
 *                       note at the top of Settings and a dot on the Settings button, with "Show me" buttons that jump to each option.
 * Kept on this device in localStorage family-archive-setx: { pv: 1 when the preview is hidden, no: [dismissed suggestions], seen: last
 * what's-new id, zoom: [days a zoomed screen was seen] }. This key is deliberately not part of settings sync.
 */
(function () {
  "use strict";
  if (window.__frSetX) return;
  window.__frSetX = 1;
  var KEY = "family-archive-setx", LOOK = "family-archive-look";
  var S = window.__SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var F = function () { return window.__fr || null; };
  function load() { var o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {} return { pv: o.pv ? 1 : 0, no: Array.isArray(o.no) ? o.no : [], seen: o.seen || "", zoom: Array.isArray(o.zoom) ? o.zoom : [] }; }
  var X = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(X)); } catch (e) {} }
  function look() { try { var o = JSON.parse(localStorage.getItem(LOOK) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  var modal = function () { return $("modal"); };
  function curTab() { var b = document.querySelector("#modal [data-settab][aria-selected=true]"); return b ? b.dataset.settab : ""; }

  /* ---------- styles ---------- */
  function css() {
    if ($("frSetXCSS")) return;
    var el = document.createElement("style"); el.id = "frSetXCSS"; el.setAttribute("data-keep", "");
    el.textContent = [
      "#modal .fsx-rec,#modal .fsx-new{border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:8px 12px;margin:0 0 10px}",
      "#modal .fsx-h{font:600 12.5px Inter,sans-serif;color:var(--mute);margin:0 0 6px;display:flex;align-items:center;gap:8px;justify-content:space-between}",
      "#modal .fsx-h button{border:0;background:none;color:var(--mute);font:500 12.5px Inter,sans-serif;cursor:pointer;padding:2px 4px}",
      "@media(max-width:600px){#modal .fsx-it{flex-wrap:wrap}#modal .fsx-it>span{flex:1 1 100%}}",
      "#modal .fsx-chips{display:flex;flex-wrap:wrap;gap:6px}",
      "#modal .fsx-chips button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:5px 12px;font:500 12.5px Inter,sans-serif;cursor:pointer}",
      "#modal .fsx-it{display:flex;align-items:center;gap:10px;padding:6px 0;font-size:13.5px}",
      "#modal .fsx-it+.fsx-it{border-top:1px solid var(--line)}",
      "#modal .fsx-it>span{flex:1;min-width:0}#modal .fsx-it small{display:block;font-size:12px;color:var(--mute)}",
      "#modal .fsx-it button{flex:none;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:6px 11px;font:600 12.5px Inter,sans-serif;cursor:pointer}",
      "#modal .fsx-it button.pri{background:var(--fern);color:var(--fernink);border-color:var(--fern)}",
      "#modal .fsx-it button.q{border-color:transparent;background:none;color:var(--mute);font-weight:500}",
      "#frPv{position:sticky;bottom:-24px;z-index:2;margin:14px -24px -24px;padding:10px 24px 12px;background:var(--card);border-top:1px solid var(--line);border-radius:0 0 16px 16px}",
      "#frPv[hidden]{display:none}",
      "#frPv .fpv-h{display:flex;align-items:center;justify-content:space-between;font:600 12px Inter,sans-serif;color:var(--mute);margin:0 0 8px}",
      "#frPv .fpv-h button{border:0;background:none;color:var(--mute);font:500 12px Inter,sans-serif;cursor:pointer;padding:2px 4px}",
      "#frPv .fpv-row{display:flex;align-items:center;justify-content:center;gap:0;overflow:hidden}",
      "#frPv .fpv-box{flex:0 1 auto;box-sizing:border-box;max-width:44%;border:1px solid var(--frame);background:var(--card);border-radius:12px;padding:6px 12px;text-align:center;min-width:0}",
      "#frPv .fpv-box.a{border-color:var(--sblue)}#frPv .fpv-box.b{border-color:var(--zochre)}",
      "#frPv .fpv-nm{display:block;font:600 15px/1.25 'Source Serif 4',serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      "#frPv .fpv-ln{display:block;font:12px/1.3 Inter,sans-serif;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      "#frPv svg{flex:none;width:44px;height:12px;overflow:visible}",
      "#frPvShow{display:inline-block;margin:10px 0 0;border:1px solid var(--line);background:var(--panel);color:var(--mute);border-radius:8px;padding:5px 10px;font:500 12px Inter,sans-serif;cursor:pointer}",
      "html.lite #frPv{box-shadow:none}",
      "#setB.fsx-dot{position:relative}#setB.fsx-dot::after{content:'';position:absolute;top:6px;right:8px;width:8px;height:8px;border-radius:50%;background:var(--fern);box-shadow:0 0 0 2px var(--card)}"
    ].join("\n");
    document.head.appendChild(el);
  }

  /* ---------- 9. live preview ---------- */
  var DASH = { solid: "none", dashed: "6 4", dotted: "0.1 5", dashdot: "11 3 2 3" };
  function sampleName() {
    var P = window.__frPrefs && window.__frPrefs.get ? window.__frPrefs.get() : {}, m = P.nm || "full";
    return m === "first" ? "Wren" : m === "nick" ? "Wren \u201cMimi\u201d Hale" : "Wren Hale";
  }
  function sampleDate() { var fp = window.__frPrefs; var s = "8 November 1987"; try { return fp && fp.date ? fp.date(s) : s; } catch (e) { return s; } }
  function pvHTML() {
    var L = look(), tz = +L.tz || 1, bw = +L.bw || 170, ln = (L.lines || {}).mar || {}, dead = L.dead || "normal";
    var dash = DASH[ln.s] || "none", w = ln.w || 2, c = ln.c || "var(--fern)";
    var dst = dead === "faded" ? "opacity:.68;" : "", dn = dead === "faded" ? "color:var(--mute);" : dead === "italic" ? "font-style:italic;" : "";
    var wd = "width:" + Math.min(bw, 230) + "px;";
    return '<div class="fpv-h"><span>' + esc(T("Preview")) + '</span><button type="button" data-fpv="hide">' + esc(T("Hide preview")) + "</button></div>" +
      '<div class="fpv-row" aria-hidden="true" data-i18n-skip>' +
      '<div class="fpv-box a" style="' + wd + '"><span class="fpv-nm" style="font-size:' + (15 * tz).toFixed(1) + 'px">' + esc(sampleName()) + '</span><span class="fpv-ln" style="font-size:' + (12 * tz).toFixed(1) + 'px">' + esc(sampleDate()) + "</span></div>" +
      '<svg viewBox="0 0 44 12"><path d="M0 6H44" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-dasharray="' + dash + '" stroke-linecap="' + (ln.s === "dotted" ? "round" : "butt") + '"/></svg>' +
      '<div class="fpv-box b" style="' + wd + dst + '"><span class="fpv-nm" style="font-size:' + (15 * tz).toFixed(1) + "px;" + dn + '">' + esc(window.__frPrefs && window.__frPrefs.get && window.__frPrefs.get().nm === "first" ? "Kit" : "Kit Hale") + '</span><span class="fpv-ln" style="font-size:' + (12 * tz).toFixed(1) + 'px">1931 \u2013 2009</span></div>' +
      "</div>";
  }
  function pv() {
    var m = modal(); if (!m) return;
    var on = ["look", "tree", "a11y"].indexOf(curTab()) >= 0 && m.classList.contains("open");
    var box = $("frPv"), show = $("frPvShow");
    if (!box) { box = document.createElement("div"); box.id = "frPv"; box.setAttribute("role", "group"); box.setAttribute("aria-label", T("Preview")); m.appendChild(box); }
    if (!show) { show = document.createElement("button"); show.type = "button"; show.id = "frPvShow"; show.setAttribute("data-fpv", "show"); show.textContent = T("Show preview"); m.appendChild(show); }
    box.hidden = !on || !!X.pv; show.hidden = !on || !X.pv;
    if (!box.hidden) box.innerHTML = pvHTML();
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fpv]"); if (!b) return;
    X.pv = b.dataset.fpv === "hide" ? 1 : 0; save(); pv();
  });

  /* ---------- 8. recommended for you ---------- */
  function checked(id) { var e = $(id); return !!(e && e.checked); }
  function flip(id) { var e = $(id); if (e && !e.checked) { e.checked = true; e.dispatchEvent(new Event("change", { bubbles: true })); } }
  function today() { return new Date().toISOString().slice(0, 10); }
  function noteZoom() {
    var z = 1; try { z = (window.visualViewport && window.visualViewport.scale) || 1; } catch (e) {}
    var ratio = window.outerWidth && window.innerWidth ? window.outerWidth / window.innerWidth : 1;
    if ((z >= 1.25 || ratio >= 1.25) && X.zoom.indexOf(today()) < 0) { X.zoom.push(today()); X.zoom = X.zoom.slice(-5); save(); }
  }
  var RULES = [
    { id: "lp", title: "Try Large print", why: "You zoom in a lot. Large print makes every menu bigger and firmer.", btn: "Turn on",
      test: function () { var L = look(); return !L.lp && (X.zoom.length >= 2 || +L.uiz >= 1.25); },
      go: function () { flip("a11yL"); if (!$("a11yL")) { var L = look(); L.lp = 1; try { localStorage.setItem(LOOK, JSON.stringify(L)); } catch (e) {} location.reload(); } } },
    { id: "mo", title: "Use Less motion", why: "Your device asks for less animation. This turns off sliding and fading here too.", btn: "Turn on",
      test: function () { return matchMedia("(prefers-reduced-motion: reduce)").matches && !checked("a11yM"); }, go: function () { flip("a11yM"); } },
    { id: "hc", title: "Use High contrast", why: "Your device asks for stronger contrast. This darkens text, borders and lines.", btn: "Turn on",
      test: function () { return matchMedia("(prefers-contrast: more)").matches && !checked("a11yH"); }, go: function () { flip("a11yH"); } },
    { id: "dk", title: "Follow your device’s dark mode", why: "Your device is in dark mode but this site is set to light.", btn: "Use System",
      test: function () { var t = lsGet("family-archive-theme"); return matchMedia("(prefers-color-scheme: dark)").matches && (t === "light" || t === "split"); },
      go: function () { var b = document.querySelector('#modal [data-theme="system"]'); if (b) b.click(); } },
    { id: "sy", title: "Sync settings across devices", why: "Sync is off, so each device keeps its own choices.", btn: "Turn on",
      test: function () { var s = window.__frSync && window.__frSync.state && window.__frSync.state(); return !!(s && !s.on); },
      go: function () { var i = $("fsyOn"); if (i) { i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); } } }
  ];
  function recs() {
    var m = modal(); if (!m) return;
    var list = RULES.filter(function (r) { var ok = false; try { ok = r.test(); } catch (e) {} return ok && X.no.indexOf(r.id) < 0; }).slice(0, 1);
    var box = $("frRec");
    if (!list.length) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement("div"); box.id = "frRec"; box.className = "fsx-rec"; box.setAttribute("role", "region"); var tabs = m.querySelector(".setabs"); if (tabs) tabs.insertAdjacentElement("afterend", box); else m.appendChild(box); }
    box.setAttribute("aria-label", T("Recommended for you"));
    box.innerHTML = '<div class="fsx-h"><span>' + esc(T("Recommended for you")) + "</span></div>" + list.map(function (r) {
      return '<div class="fsx-it"><span><b>' + esc(T(r.title)) + "</b><small>" + esc(T(r.why)) + '</small></span><button type="button" class="pri" data-frec="' + r.id + '">' + esc(T(r.btn)) + '</button><button type="button" class="q" data-fno="' + r.id + '">' + esc(T("Not now")) + "</button></div>";
    }).join("");
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-frec],[data-fno]"); if (!a) return;
    var id = a.dataset.frec || a.dataset.fno, r = RULES.filter(function (x) { return x.id === id; })[0];
    if (a.dataset.frec && r) { try { r.go(); } catch (x) {} }
    if (X.no.indexOf(id) < 0) X.no.push(id);
    save(); recs(); pv();
  });

  /* ---------- 10. what changed ---------- */
  var NEWS = null;
  function newest() { return NEWS && NEWS[0]; }
  function whatsNew() {
    var m = modal(); if (!m) return;
    var n = newest(), box = $("frNew");
    if (!n || X.seen === n.id) { if (box) box.remove(); var sb = $("setB"); if (sb) sb.classList.remove("fsx-dot"); return; }
    if (!box) { box = document.createElement("div"); box.id = "frNew"; box.className = "fsx-new"; box.setAttribute("role", "region"); var tabs = m.querySelector(".setabs"); if (tabs) tabs.insertAdjacentElement("afterend", box); else m.appendChild(box); }
    box.setAttribute("aria-label", T("What changed"));
    box.innerHTML = '<div class="fsx-h"><span>' + esc(T("What changed")) + " \u00b7 " + esc(n.date || "") + '</span><button type="button" data-fnew="seen">' + esc(T("Got it")) + "</button></div>" +
      '<div class="fsx-chips">' + (n.items || []).map(function (it, i) { return '<button type="button" data-fnew="' + i + '" title="' + esc(T(it.d || "")) + '">' + esc(T(it.t)) + " \u203a</button>"; }).join("") + "</div>";
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fnew]"); if (!b) return;
    var n = newest(); if (!n) return;
    if (b.dataset.fnew === "seen") { X.seen = n.id; save(); whatsNew(); return; }
    var it = (n.items || [])[+b.dataset.fnew]; if (!it) return;
    var f = F(); if (f && f.openSettings) f.openSettings(it.tab || "look", it.sel || null); else { var t = document.querySelector('#modal [data-settab="' + (it.tab || "look") + '"]'); if (t) t.click(); }
  });
  function loadNews(then) {
    var V = window.__LATE_V ? "?v=" + window.__LATE_V : "";
    fetch("/site/whatsnew.json" + V, { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (a) {
      NEWS = Array.isArray(a) ? a.filter(function (x) { return x && x.id; }) : [];
      var n = newest();
      if (n && !X.seen) { /* first visit ever: nothing is "new" to someone who has never seen the old version */
        if (lsGet("family-archive-tour2") || lsGet("family-archive-look") || lsGet("family-archive-prefs") || lsGet("family-archive-name")) { /* a returning visitor */ } else { X.seen = n.id; save(); }
      }
      then();
    }, function () { NEWS = []; then(); });
  }
  function dot() {
    var n = newest(), sb = $("setB"); if (!sb || !n) return;
    sb.classList.toggle("fsx-dot", X.seen !== n.id);
  }

  /* ---------- wiring ---------- */
  var tm = 0;
  function refresh() { clearTimeout(tm); tm = setTimeout(function () { css(); pv(); }, 60); /* only the live preview is switched on: the suggestions (recs) and the what's-new note (whatsNew, dot) stay off so Settings stays calm */ }
  function start() {
    css(); noteZoom();
    var m = modal();
    if (m) {
      new MutationObserver(refresh).observe(m, { attributes: true, attributeFilter: ["class", "aria-hidden"] });
      m.addEventListener("click", refresh); m.addEventListener("input", refresh); m.addEventListener("change", refresh);
      var tabs = m.querySelector(".setabs"); if (tabs) new MutationObserver(refresh).observe(tabs, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] });
    }
    if (window.visualViewport) window.visualViewport.addEventListener("resize", noteZoom);
    window.addEventListener("fr-lang", refresh);
    loadNews(function () {
      refresh();
      var n = newest();
      if (n && X.seen !== n.id && F() && F().toast) setTimeout(function () { try { F().toast(T("New in Settings. Open Settings to see what changed.")); } catch (e) {} }, 2500);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.__frSetX = { refresh: refresh, rules: RULES.map(function (r) { return r.id; }) };
})();
