/* Reload memory: after a refresh the page comes back as it was left, in the same tab.
 * Keeps in sessionStorage (this tab only, gone when the tab closes): the open page (Tree, Map, Timeline, Files...),
 * the tree's starting person and selected person, the side pane, the Settings dialog and its tab, and which
 * side-menu slide-outs (Tools, Extras, account) are open. The chart layout already lives in charts.js. */
(function () {
  "use strict";
  var KEY = "family-archive-reopen-v1:" + location.pathname;
  var restoring = true, last = "";
  function fr() { return window.__fr; }
  function menus() { return Array.prototype.slice.call(document.querySelectorAll(".side details")); }
  function snap() {
    var F = fr(); if (!F || !F.ui) return null;
    var u = F.ui, m = document.getElementById("modal"), tab = document.querySelector('#modal [data-settab][aria-selected="true"]');
    return {
      page: u.page, root: u.root, sel: u.sel, branch: u.branch,
      pane: !!(u.sel && document.querySelector(".drawer.open")),
      set: m && m.classList.contains("open") ? (tab ? tab.dataset.settab : "look") : null,
      menus: menus().map(function (d) { return d.open ? 1 : 0; })
    };
  }
  function save() {
    if (restoring) return;
    var s = snap(); if (!s) return;
    var j = JSON.stringify(s); if (j === last) return; last = j;
    try { sessionStorage.setItem(KEY, j); } catch (e) {}
  }
  var t; function soon() { clearTimeout(t); t = setTimeout(save, 150); }
  ["click", "keyup", "toggle", "change", "transitionend"].forEach(function (ev) { document.addEventListener(ev, soon, true); });
  window.addEventListener("pagehide", save); document.addEventListener("visibilitychange", function () { if (document.hidden) save(); });
  setInterval(save, 1500);

  function restore(s) {
    var F = fr(), u = F.ui, P = F.P;
    if (s.root && P.has(s.root)) u.root = s.root;
    if (s.branch && P.has(s.branch)) u.branch = s.branch;
    if (s.sel && P.has(s.sel)) u.sel = s.sel; else u.sel = null;
    var btn = s.page && document.querySelector('[data-page="' + s.page + '"]');
    if (s.page && (btn || F.pages[s.page] || /^(tree|homes|stats|fan|time|all|files|gaps)$/.test(s.page))) {
      if (u.page !== s.page) { u.page = s.page; F.render(false); }
    }
    if (s.menus) { var ms = menus(); s.menus.forEach(function (o, i) { if (ms[i] && o && !ms[i].open) ms[i].open = true; }); }
    if (s.pane && u.sel) { try { F.openDrawer(u.sel, "view", undefined, true); F.showPane(); } catch (e) {} }
    if (s.set) { try { F.openSettings(s.set); } catch (e) {} }
  }
  function boot(n) {
    var F = fr(), ok = F && F.ui && F.P && F.P.size && document.querySelector(".side details");
    if (!ok) { if (n < 40) setTimeout(function () { boot(n + 1); }, 150); else restoring = false; return; }
    var s = null; try { s = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) {}
    setTimeout(function () {
      try { if (s) restore(s); } catch (e) {}
      restoring = false; last = ""; setTimeout(save, 600);
    }, 500);
  }
  if (document.readyState === "complete") boot(0); else window.addEventListener("load", function () { boot(0); });
})();
