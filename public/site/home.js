/* Home screen (loaded by siteTag in src/worker.js).
 * One calm page with four big actions (Your tree, Search, Add someone, Share) and the last three people looked at.
 * It opens when the tree opens if Settings > General > Start-up view is "As usual" (prefs.js calls __frHome.start()),
 * and is always one click away: the "Home" item at the top of the left menu, .
 * It never opens over a link someone shared, a reload, the back button or the first-run setup.
 * Recently viewed people are kept on this device only (localStorage "fr-recent:<tree>"). Pages added here use the
 * same pieces as the rest of the site: __fr.pages.home, __fr.emptyHTML / errorHTML (see page/tree.js). */
(function () {
  "use strict";
  var F = window.__fr, S = window.__SITE || {};
  if (!F || window.__frHome) return;
  var KEY = "fr-recent:" + (S.base || "start");
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };

  function list() { try { var a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function note() {
    var id = F.ui && F.ui.page === "tree" && F.ui.sel; if (!id || !F.P.has(id)) return;
    var p = F.P.get(id); if (!p || p.u || p.c) return;
    var a = list(); if (a[0] === id) return;
    a = [id].concat(a.filter(function (x) { return x !== id; })).slice(0, 8);
    try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {}
  }
  function recent() {
    return list().filter(function (id) { var p = F.P.get(id); return p && !p.u && !p.c; }).slice(0, 3);
  }
  function life(p) {
    var b = String(p.b || "").match(/\d{4}/), d = String(p.dd || "").match(/\d{4}/);
    return b || d ? (b ? b[0] : "?") + (d ? "–" + d[0] : p.d ? "–?" : "") : "";
  }
  var IC = {
    tree: '<path d="M12 3v6M12 9H6v5M12 9h6v5"/><rect x="9" y="3" width="6" height="4" rx="1" fill="none"/><rect x="3" y="14" width="6" height="5" rx="1"/><rect x="15" y="14" width="6" height="5" rx="1"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2"/>',
    add: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-4M8.2 13l7.6 4"/>'
  };
  function big(act, ic, title, sub) {
    return '<button type="button" class="hm-b" data-es="' + act + '"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[ic] + "</svg><b>" + esc(T(title)) + "</b><small>" + esc(T(sub)) + "</small></button>";
  }
  function view() {
    var named = F.state.people.filter(function (p) { return !p.u && !p.c; }).length, rec = recent();
    var canAdd = !F.RO, canShare = !!document.getElementById("shareB");
    var h = '<div class="hm"><div class="head"><div><h1>' + esc(T("Home")) + "</h1><p>" + esc(T("What would you like to do?")) + "</p></div></div>" +
      '<div class="hm-g">' + big("tree", "tree", "Your tree", named + (named === 1 ? " person" : " people")) + big("search", "search", "Search", "Find someone by name") +
      (canAdd ? big("add", "add", "Add someone", "A parent, partner, child or sibling") : "") + (canShare ? big("share", "share", "Share", "Invite family to look or help") : "") + "</div>" +
      '<h2 class="hm-h">' + esc(T("Recently viewed")) + "</h2>";
    h += rec.length
      ? '<div class="hm-r">' + rec.map(function (id) { var p = F.P.get(id), l = life(p); return '<button type="button" class="hm-p" data-go="' + esc(id) + '"><span class="dot" style="background:' + F.tone(p) + '"></span><span class="hm-n">' + esc(F.label(p)) + "</span>" + (l ? "<small>" + esc(l) + "</small>" : "") + "</button>"; }).join("") + "</div>"
      : '<p class="hm-none">' + esc(T("People you open on the tree show up here, so you can find your way back.")) + "</p>";
    return h + "</div>";
  }
  F.pages.home = { view: view };

  var css = document.createElement("style");
  css.textContent = ".hm{max-width:760px}.hm-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:8px 0 28px}" +
    ".hm-b{display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;padding:22px 20px;min-height:132px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font:inherit;cursor:pointer;transition:border-color .15s,transform .15s}" +
    ".hm-b svg{color:var(--fern)}.hm-b b{font:600 20px/1.2 'Source Serif 4',Georgia,serif}.hm-b small{color:var(--mute);font-size:13.5px;line-height:1.4}" +
    ".hm-b:hover{border-color:var(--fern)}.hm-b:focus-visible,.hm-p:focus-visible{outline:2px solid var(--fern);outline-offset:2px}" +
    ".hm-h{font:600 13px/1 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:0 0 10px}" +
    ".hm-r{display:flex;flex-direction:column;gap:8px}.hm-p{display:flex;align-items:center;gap:10px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;text-align:left;cursor:pointer}" +
    ".hm-p:hover{border-color:var(--fern)}.hm-n{font:600 17px 'Source Serif 4',Georgia,serif;flex:1}.hm-p small{color:var(--mute)}.hm-none{color:var(--mute);margin:0}" +
    "@media(max-width:560px){.hm-g{gap:10px}.hm-b{min-height:0;padding:14px;gap:4px}.hm-b b{font-size:17px}.hm-b small{font-size:12.5px}}";
  document.head.appendChild(css);

  /* the Home item at the top of the left menu */
  var nav = document.querySelector(".side .grp.pages");
  if (nav && !nav.querySelector('[data-page="home"]')) {
    var b = document.createElement("button");
    b.className = "nav"; b.type = "button"; b.dataset.page = "home";
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/></svg>' + esc(T("Home"));
    nav.insertBefore(b, nav.firstChild);
  }
  document.addEventListener("click", function () { setTimeout(note, 80); }, true);
  document.addEventListener("keyup", function () { setTimeout(note, 80); }, true);
  window.addEventListener("pagehide", note);

  window.__frHome = {
    /* opens the Home screen when the tree opens, unless the person would lose their place or is in first-run setup */
    start: function () {
      if (window.__frOnboard && window.__frOnboard.active) return;
      if (F.state.people.filter(function (p) { return !p.u && !p.c; }).length < 2) return;
      F.ui.page = "home"; F.render(false);
    },
    open: function () { F.ui.page = "home"; F.render(false); }
  };
})();
