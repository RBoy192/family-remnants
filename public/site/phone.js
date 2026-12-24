/* Phone version (loaded by siteTag in src/worker.js, after treebar.js; styles in phone.css).
 * Everything here only runs at max-width 900px and does nothing on wider screens:
 *  - a bottom tab bar: Tree, Search, Add, People, Menu
 *  - a "View" button that folds Years, Present and Saved views into one menu
 *  - a round "+" on the selected card that opens the add-a-relative sheet
 *  - long-press on a card opens the card menu (iOS has no right-click); the menu is a bottom sheet with big rows
 *  - the details sheet follows the finger while dragged up
 *  - swipe right from the left edge goes back (close menu / details, last person, or back to the tree)
 *  - phone-friendly field attributes (keyboards, capitals), small vibration on add / delete / undo
 * It reuses the page's own buttons and handlers (click() on the real ones), so nothing is duplicated.
 * Opening on yourself at a readable zoom is a one-line change in paintTree (index.html), not here. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPhone || !window.matchMedia) return;
  window.__frPhone = true;
  var mq = window.matchMedia("(max-width:900px)");
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var app = document.querySelector(".app");
  if (!app) return;
  var html = document.documentElement;
  var SITE = window.__SITE || {};
  var viewOnly = SITE.mode === "view";
  var RM = window.matchMedia("(prefers-reduced-motion:reduce)");
  var SV = function (d, w) { return '<svg width="' + (w || 22) + '" height="' + (w || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var IC = {
    tree: SV('<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>'),
    search: SV('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
    plus: SV('<path d="M12 5v14M5 12h14"/>', 24),
    people: SV('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.6c2.6-.2 4.5 1.6 4.5 4.4"/>'),
    menu: SV('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    view: SV('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', 16),
    reset: SV('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', 18),
    years: SV('<path d="M6 2h12M6 22h12"/><path d="M7 2c0 5 10 6 10 10S7 17 7 22M17 2c0 5-10 6-10 10s10 5 10 10"/>', 18),
    tv: SV('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', 18),
    mark: SV('<path d="M6 3h12v18l-6-4-6 4z"/>', 18),
    check: SV('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18),
    map: SV('<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7z"/><path d="M9 4v13M15 7v13"/>', 18)
  };

  /* ---------------- helpers ---------------- */
  function buzz(p) {
    try { if (navigator.vibrate && !RM.matches && mq.matches) navigator.vibrate(p); } catch (e) {}
  }
  function onTree() { return F.ui && F.ui.page === "tree"; }
  function target() {
    var id = F.ui && F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : (F.ui && F.ui.root);
    return id && F.P.has(id) ? id : null;
  }
  function menuOpen() { return app.classList.contains("mopen"); }
  function drawerOpen() { var d = $("drawer"); return !!(d && d.classList.contains("open")); }
  function modalOpen() { return !!document.querySelector(".scrim.open,.fr-modal,.kp-scrim,#modal.open,.modal.open"); }
  function realBtn(sel) { return document.querySelector(sel); }

  /* ---------------- state classes ---------------- */
  function sync() {
    var on = mq.matches;
    html.classList.toggle("has-ptab", on);
    if (!on) closeSheets();
    paintTabs();
    plusMove();
  }

  /* ---------------- bottom tab bar ---------------- */
  var bar = document.createElement("nav");
  bar.className = "ptab";
  bar.setAttribute("aria-label", T("Menu"));
  function tab(k, label) { return '<button type="button" data-pt="' + k + '">' + IC[k] + "<span>" + esc(T(label)) + "</span></button>"; }
  bar.innerHTML = tab("tree", "Tree") + tab("search", "Search") + '<button type="button" class="pt-add" data-pt="add" aria-label="' + esc(T("Add")) + '"><span class="pt-fab">' + IC.plus + "</span></button>" + tab("people", "People") + tab("menu", "Menu");
  document.body.appendChild(bar);
  bar.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-pt]"); if (!b) return;
    var k = b.dataset.pt; buzz(8);
    closeSheets();
    if (k === "tree") {
      if (menuOpen() && $("mscrim")) $("mscrim").click();
      if (F.ui.page !== "tree") { var n = realBtn('.side [data-page="tree"]'); if (n) n.click(); }
      else { var z = realBtn('.zb[data-zoom="0"]'); if (z) z.click(); }
    } else if (k === "search") {
      if (window.__frPalette) window.__frPalette.open(); else if ($("mFind")) $("mFind").click();
    } else if (k === "add") { e.stopPropagation(); /* the page closes the card menu on any click outside it */ openAdd(); }
    else if (k === "people") { openPeople(); }
    else if (k === "menu") { if (menuOpen()) { if ($("mscrim")) $("mscrim").click(); } else if ($("mMenu")) $("mMenu").click(); }
  });
  function paintTabs() {
    var t = bar.querySelector('[data-pt="tree"]'), m = bar.querySelector('[data-pt="menu"]'), p = bar.querySelector('[data-pt="people"]');
    var add = bar.querySelector(".pt-add");
    var people = !!$("ptPeople");
    t.classList.toggle("on", !menuOpen() && !people && !!onTree());
    m.classList.toggle("on", menuOpen());
    p.classList.toggle("on", people);
    add.hidden = viewOnly;
  }
  new MutationObserver(paintTabs).observe(app, { attributes: true, attributeFilter: ["class"] });
  /* hide the bar while typing so the keyboard does not push it up over the field */
  var TXT = /^(INPUT|TEXTAREA|SELECT)$/, NOTXT = /^(checkbox|radio|range|button|submit|file|color)$/;
  document.addEventListener("focusin", function (e) { var t = e.target; if (t && TXT.test(t.tagName) && !NOTXT.test(t.type || "")) html.classList.add("pt-kb"); });
  document.addEventListener("focusout", function () { setTimeout(function () { var a = document.activeElement; if (!a || !TXT.test(a.tagName) || NOTXT.test(a.type || "")) html.classList.remove("pt-kb"); }, 60); });

  /* ---------------- People sheet ---------------- */
  function closeSheets() {
    var s = $("ptPeople"); if (s) s.remove();
    var sc = $("ptScrim"); if (sc) sc.remove();
    paintTabs();
  }
  function openPeople() {
    var s = document.createElement("div");
    s.id = "ptPeople"; s.className = "pt-sheet"; s.setAttribute("role", "dialog"); s.setAttribute("aria-label", T("People"));
    s.innerHTML = '<div class="pt-grab" aria-hidden="true"></div><div class="pt-head"><b>' + esc(T("People")) + '</b><button type="button" class="pt-x" aria-label="' + esc(T("Close")) + '">' + SV('<path d="M6 6l12 12M18 6L6 18"/>', 18) + "</button></div>"
      + '<input type="search" class="pt-q" id="ptQ" placeholder="' + esc(T("Search by name")) + '" aria-label="' + esc(T("Search people")) + '" autocomplete="off" autocapitalize="off" enterkeyhint="search">'
      + '<div class="pt-quick" id="ptQuick"></div>'
      + '<div class="pt-list" id="ptList"></div>';
    var sc = document.createElement("div"); sc.id = "ptScrim"; sc.className = "pt-scrim";
    sc.addEventListener("click", closeSheets);
    document.body.appendChild(sc);
    document.body.appendChild(s);
    s.querySelector(".pt-x").addEventListener("click", closeSheets);
    $("ptQ").addEventListener("input", paintList);
    $("ptQuick").addEventListener("click", function (e) {
      var x = e.target.closest("button[data-qx]");
      if (x) { quickToggle(x.dataset.qx); return; }
      var c = e.target.closest("button[data-id]"); if (c) goPerson(c.dataset.id);
    });
    $("ptList").addEventListener("click", function (e) {
      var st = e.target.closest("button[data-pin]");
      if (st) { quickToggle(st.dataset.pin); return; }
      var b = e.target.closest("button[data-id]"); if (!b) return;
      goPerson(b.dataset.id);
    });
    paintList(); paintTabs();
  }
  function goPerson(id) {
    {
      closeSheets();
      setTimeout(function () {
        if (!F.P.has(id)) return;
        var go = document.createElement("button"); go.type = "button"; go.dataset.go = id; go.hidden = true;
        document.body.appendChild(go); go.click(); go.remove();
      }, 40);
    }
  }
  /* ---- Quick access on phones: pin / unpin from the People sheet, the card menu and the details sheet ---- */
  var STAR = SV('<path d="M12 3.5l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.4 2.8 1-6L3.3 9.9l6-.9z"/>', 18);
  function quickOk(id) { return !viewOnly && F.quick && F.quick.can(id); }
  function quickToggle(id) {
    if (!F.quick || !F.P.has(id)) return;
    var on = F.quick.toggle(id); buzz(on ? 10 : [6, 40, 6]);
    quickRefresh();
  }
  function quickRefresh() { if ($("ptList")) { paintQuick(); paintList(true); } paintStar(); }
  function paintQuick() {
    var q = $("ptQuick"); if (!q) return;
    var ids = F.quick ? F.quick.ids() : [];
    if (!ids.length) { q.innerHTML = ""; q.hidden = true; return; }
    q.hidden = false;
    q.innerHTML = '<div class="pt-qh">' + esc(T("Quick access")) + '</div><div class="pt-qrow">' + ids.map(function (id) {
      var nm = F.label(F.P.get(id));
      return '<span class="pt-chip"><button type="button" class="pt-cn" data-id="' + esc(id) + '">' + esc(nm) + "</button>"
        + (quickOk(id) ? '<button type="button" class="pt-cx" data-qx="' + esc(id) + '" aria-label="' + esc(T("Remove from Quick access")) + ": " + esc(nm) + '">' + SV('<path d="M6 6l12 12M18 6L6 18"/>', 14) + "</button>" : "") + "</span>";
    }).join("") + "</div>";
  }
  /* a star in the details sheet header pins the person shown there */
  var star = null;
  function starTarget() { var id = F.ui && F.ui.sel; return id && F.P.has(id) && !F.P.get(id).c ? id : null; }
  function paintStar() {
    if (!star) return;
    var id = starTarget(), ok = !!id && quickOk(id), on = ok && F.quick.has(id);
    star.hidden = !ok; star.classList.toggle("on", on); star.setAttribute("aria-pressed", on ? "true" : "false");
    var t = T(on ? "Remove from Quick access" : "Add to Quick access"); star.setAttribute("aria-label", t); star.title = t;
  }
  (function () {
    var pin = $("dpin"); if (!pin || !pin.parentNode) return;
    star = document.createElement("button"); star.type = "button"; star.className = "btn ghost pt-star"; star.id = "ptStar"; star.hidden = true;
    star.innerHTML = STAR; pin.parentNode.insertBefore(star, pin);
    star.addEventListener("click", function () { var id = starTarget(); if (id) quickToggle(id); });
    var d = $("drawer"), mo = new MutationObserver(paintStar);
    if (d) { mo.observe(d, { attributes: true, attributeFilter: ["class", "aria-hidden"] }); var db = $("dbody"); if (db) mo.observe(db, { childList: true }); }
    document.addEventListener("click", function () { setTimeout(paintStar, 60); }, true);
  })();
  function year(p) { var m = /(\d{4})/.exec(String(p.b || "")); return m ? m[1] : ""; }
  function initials(nm) { return nm.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase(); }
  function paintList(keep) {
    if (keep !== true) paintQuick();
    var q = ($("ptQ") || {}).value || "", list = $("ptList"); if (!list) return; var top = list.scrollTop;
    var arr = [];
    try { arr = F.findPeople(q.trim()) || []; } catch (e) { arr = []; }
    arr = arr.filter(function (p) { return p && !p.u && !p.c; }).slice();
    arr.sort(function (a, b) { return F.label(a).localeCompare(F.label(b)); });
    var more = arr.length > 150; arr = arr.slice(0, 150);
    if (!arr.length) { list.innerHTML = '<p class="pt-none">' + esc(T("No one found")) + "</p>"; return; }
    list.innerHTML = arr.map(function (p) {
      var y = year(p), nm = F.label(p);
      var pin = quickOk(p.id) ? '<button type="button" class="pt-pin' + (F.quick.has(p.id) ? " on" : "") + '" data-pin="' + esc(p.id) + '" aria-pressed="' + (F.quick.has(p.id) ? "true" : "false") + '" aria-label="' + esc(T(F.quick.has(p.id) ? "Remove from Quick access" : "Add to Quick access")) + ": " + esc(nm) + '">' + STAR + "</button>" : "";
      return '<div class="pt-row"><button type="button" class="pt-go" data-id="' + esc(p.id) + '"><span class="pt-av" aria-hidden="true">' + esc(initials(nm)) + '</span><span class="pt-nm">' + esc(nm) + "</span>" + (y ? "<small data-i18n-skip>" + y + "</small>" : "") + "</button>" + pin + "</div>";
    }).join("") + (more ? '<p class="pt-none">…</p>' : "");
    list.scrollTop = top;
  }

  /* ---------------- Add a relative (tab bar and the "+" on the card) ---------------- */
  /* the Add button and the round + open the short "quick add" sheet (phone-add.js); "More details" there comes back to this full list */
  function openAdd(id) {
    if (viewOnly) return;
    id = id || target(); if (!id) return;
    if (window.__frQuickAdd) { closeSheets(); window.__frQuickAdd.open(id); return; }
    openAddFull(id);
  }
  function openAddFull(id) {
    if (viewOnly) return;
    id = id || target(); if (!id) return;
    if (F.ui.page !== "tree" && F.ui.page !== "fan") { var n = realBtn('.side [data-page="tree"]'); if (n) n.click(); }
    var r = ($("stage") || document.body).getBoundingClientRect();
    F.showCtx(id, r.left + 8, r.bottom - 8);
    var m = $("ctx"); if (!m) return;
    var w = m.querySelector(".ctxsubw");
    if (!w) { F.hideCtx(); return; }
    m.classList.add("pt-addonly");
    F.ctxSub(w, true, false);
  }

  window.__frAddFull = openAddFull;
  var plus = document.createElement("button");
  plus.type = "button"; plus.className = "pt-plus"; plus.hidden = true;
  plus.setAttribute("aria-label", T("Add")); plus.innerHTML = IC.plus;
  document.body.appendChild(plus);
  plus.addEventListener("click", function (e) { e.stopPropagation(); buzz(8); openAdd(F.ui.sel); });
  plus.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  var loop = 0, until = 0;
  function plusMove() {
    var show = false;
    var sel = F.ui && F.ui.sel;
    if (mq.matches && !viewOnly && onTree() && sel && F.P.has(sel) && !F.P.get(sel).c && !document.querySelector(".ctx") && !menuOpen() && !$("ptPeople")) {
      var el = document.querySelector('#world .box.on[data-id="' + String(sel).replace(/"/g, "") + '"]');
      var st = $("stage");
      if (el && st) {
        var r = el.getBoundingClientRect(), s = st.getBoundingClientRect(), d = $("drawer");
        var cx = r.left + r.width / 2, cy = r.bottom;
        var top = d && d.classList.contains("open") ? d.getBoundingClientRect().top : s.bottom;
        if (cx > s.left + 22 && cx < s.right - 22 && cy > s.top + 10 && cy < Math.min(s.bottom, top) - 8) {
          plus.style.left = Math.round(cx - 22) + "px"; plus.style.top = Math.round(cy - 14) + "px"; show = true;
        }
      }
    }
    plus.hidden = !show;
  }
  function kick() { until = performance.now() + 1300; if (!loop) loop = requestAnimationFrame(tick); }
  function tick() { loop = 0; plusMove(); if (performance.now() < until) loop = requestAnimationFrame(tick); }
  var watched = null;
  function watchWorld() {
    var w = $("world"); if (!w || w === watched) return; watched = w;
    new MutationObserver(kick).observe(w, { attributes: true, attributeFilter: ["style", "class"], childList: true });
  }
  new MutationObserver(function () { watchWorld(); kick(); paintTabs(); foldView(); fields(); }).observe($("view"), { childList: true, subtree: true });
  document.addEventListener("click", function () { setTimeout(kick, 30); }, true);
  window.addEventListener("resize", kick);
  watchWorld();

  /* ---------------- View button (folds Years, Present, Saved views) ---------------- */
  var FOLD = [["#tsB", "Years", "years"], ["#pmB", "Present", "tv"], ["#vtB", "Saved views", "mark"]];
  function foldView() {
    var col = document.querySelector("#view .head .chips.tcol");
    if (!col) return;
    if (!col.querySelector("#pvB")) {
      var b = document.createElement("button");
      b.type = "button"; b.id = "pvB"; b.className = "btn pv-b"; b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false");
      b.innerHTML = IC.view + "<span>" + esc(T("View")) + "</span>";
      col.insertBefore(b, col.firstChild);
    }
    col.classList.add("pv-on");
  }
  function closeView() { var m = $("pvM"); if (m) m.remove(); var b = $("pvB"); if (b) b.setAttribute("aria-expanded", "false"); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#pvB");
    if (!b) { if (!(e.target.closest && e.target.closest("#pvM"))) closeView(); return; }
    if ($("pvM")) { closeView(); return; }
    F.hideCtx();
    var m = document.createElement("div"); m.id = "pvM"; m.className = "ctx pt-view"; m.setAttribute("role", "menu");
    var h = '<div class="ctxh">' + esc(T("View")) + "</div>";
    FOLD.forEach(function (f) {
      if (document.querySelector("#view .chips.tcol " + f[0])) h += '<button type="button" role="menuitem" data-pv="' + esc(f[0]) + '">' + IC[f[2]] + "<span>" + esc(T(f[1])) + "</span></button>";
    });
    var lay = document.querySelectorAll("#chTop [data-chm]");
    if (lay.length) {
      h += '<div class="ctxh pv-sec">' + esc(T("Tree display style")) + "</div>";
      [].forEach.call(lay, function (x) {
        var on = x.getAttribute("aria-pressed") === "true";
        h += '<button type="button" role="menuitemradio" aria-checked="' + on + '" class="pv-lay' + (on ? " on" : "") + '" data-pvl="' + esc(x.getAttribute("data-chm")) + '"><span>' + esc(x.textContent) + "</span>" + (on ? IC.check : "") + "</button>";
      });
    }
    if (document.querySelector(".pt-mini .pt-mini-b")) h += '<button type="button" role="menuitem" data-pvmap="1">' + IC.map + "<span>" + esc(T("Map of the whole tree")) + "</span></button>";
    m.innerHTML = h; document.body.appendChild(m);
    b.setAttribute("aria-expanded", "true");
    m.addEventListener("click", function (ev) {
      var l = ev.target.closest("button[data-pvl]"), mp = ev.target.closest("button[data-pvmap]");
      if (l) { var lb = document.querySelector('#chTop [data-chm="' + l.dataset.pvl + '"]'); closeView(); buzz(8); if (lb) setTimeout(function () { lb.click(); }, 30); return; }
      if (mp) { var mb = document.querySelector(".pt-mini .pt-mini-b"); closeView(); buzz(8); if (mb) setTimeout(function () { mb.click(); }, 30); return; }
      var r = ev.target.closest("button[data-pv]"); if (!r) return;
      var o = document.querySelector("#view .chips.tcol " + r.dataset.pv);
      closeView(); buzz(8);
      if (o) setTimeout(function () { o.click(); }, 30);
    });
    kick();
  }, true);

  /* ---------------- long press on a card ---------------- */
  var lp = null;
  function cancelLP() { if (lp) { clearTimeout(lp.t); lp = null; } }
  document.addEventListener("pointerdown", function (e) {
    if (!mq.matches || e.pointerType === "mouse") return;
    if (!e.isPrimary) { cancelLP(); return; }
    var b = e.target.closest && e.target.closest("#world .box[data-id]:not(.ghost):not(.add)");
    if (!b || !F.P.has(b.dataset.id)) return;
    var x = e.clientX, y = e.clientY, id = b.dataset.id;
    cancelLP();
    lp = { x: x, y: y, t: setTimeout(function () {
      lp = null; buzz(18);
      F.showCtx(id, x, y);
      var eat = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener("click", eat, true);
      setTimeout(function () { document.removeEventListener("click", eat, true); }, 700);
    }, 520) };
  }, true);
  document.addEventListener("pointermove", function (e) { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 9) cancelLP(); }, true);
  document.addEventListener("pointerup", cancelLP, true);
  document.addEventListener("pointercancel", cancelLP, true);

  /* ---------------- details sheet follows the finger when dragged up ---------------- */
  var drag = null, dh = $("drawer") && $("drawer").querySelector(".dhead");
  if (dh) {
    dh.addEventListener("pointerdown", function (e) {
      if (!mq.matches || e.target.closest("button")) return;
      drag = { y: e.clientY, h: $("drawer").getBoundingClientRect().height, moved: false };
    });
    document.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dy = e.clientY - drag.y, d = $("drawer");
      if (dy < -4 && !d.classList.contains("full")) {
        drag.moved = true; d.style.transition = "none";
        d.style.height = Math.min(innerHeight * .9, drag.h - dy) + "px";
      }
    });
    var endDrag = function () {
      if (!drag) return; var d = $("drawer"), m = drag.moved; drag = null;
      if (m) { d.style.transition = ""; d.style.height = ""; }
    };
    document.addEventListener("pointerup", endDrag); document.addEventListener("pointercancel", endDrag);
    /* a tap on the grab handle toggles tall / normal */
    dh.addEventListener("click", function (e) {
      if (!mq.matches || e.target.closest("button")) return;
      if (e.clientY - dh.getBoundingClientRect().top < 22) $("drawer").classList.toggle("full");
    });
  }

  /* ---------------- swipe right from the left edge = back ---------------- */
  var sw = null;
  document.addEventListener("touchstart", function (e) {
    if (!mq.matches || e.touches.length !== 1) { sw = null; return; }
    var t = e.touches[0]; sw = { x: t.clientX, y: t.clientY, edge: t.clientX < 26 };
  }, { passive: true });
  document.addEventListener("touchend", function (e) {
    if (!sw) return; var s = sw; sw = null;
    var t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dy) > 60 || Math.abs(dx) < 70) return;
    if (dx < 0 && menuOpen()) { if ($("mscrim")) $("mscrim").click(); return; }
    if (dx > 0 && s.edge) back();
  }, { passive: true });
  function back() {
    if ($("ptPeople")) { closeSheets(); return; }
    if (document.querySelector(".ctx")) { F.hideCtx(); closeView(); return; }
    if (modalOpen()) return;
    if (menuOpen()) { if ($("mscrim")) $("mscrim").click(); return; }
    if (drawerOpen()) { F.closeDrawer(); return; }
    if (F.ui.page !== "tree") { var n = realBtn('.side [data-page="tree"]'); if (n) n.click(); return; }
    var cr = document.querySelectorAll("#trail [data-crumb]");
    if (cr.length > 1) cr[cr.length - 2].click();
  }

  /* ---------------- phone-friendly fields ---------------- */
  function fields(root) {
    var scope = root || document, list = scope.querySelectorAll("form.ed input[type=text]:not([data-pt-f]), #modal input[type=text]:not([data-pt-f])");
    for (var i = 0; i < list.length; i++) {
      var f = list[i]; f.setAttribute("data-pt-f", "1");
      var lb = f.closest("label"), lab = (lb ? lb.textContent : "") + " " + (f.getAttribute("aria-label") || "") + " " + (f.getAttribute("placeholder") || "");
      if (/e-?mail/i.test(lab)) { f.setAttribute("inputmode", "email"); f.setAttribute("autocapitalize", "off"); }
      else if (/phone|mobile/i.test(lab)) f.setAttribute("inputmode", "tel");
      else if (/web address|website|\burl\b/i.test(lab)) { f.setAttribute("inputmode", "url"); f.setAttribute("autocapitalize", "off"); }
      else if (!f.hasAttribute("autocapitalize")) f.setAttribute("autocapitalize", "words");
      if (!f.hasAttribute("autocorrect")) f.setAttribute("autocorrect", "off");
      if (!f.hasAttribute("enterkeyhint")) f.setAttribute("enterkeyhint", "next");
    }
    var ta = scope.querySelectorAll("form.ed textarea:not([data-pt-f])");
    for (var j = 0; j < ta.length; j++) { ta[j].setAttribute("data-pt-f", "1"); if (!ta[j].hasAttribute("autocapitalize")) ta[j].setAttribute("autocapitalize", "sentences"); }
  }
  var db = $("dbody");
  if (db) new MutationObserver(function () { fields(db); }).observe(db, { childList: true, subtree: true });
  var md = $("modal");
  if (md) new MutationObserver(function () { fields(md); }).observe(md, { childList: true, subtree: true });

  /* ---------------- small vibrations ---------------- */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var c = t.closest("[data-ctx]");
    if (c) { var k = c.dataset.ctx; if (k === "remove") buzz([18, 40, 18]); else if (/^(parent|sibling|spouse|child|edit)$/.test(k)) buzz(12); return; }
    if (t.closest("#toastU")) { buzz([10, 30, 10]); return; }
    if (t.closest(".addrel .ar button, #world .box.add, #world [data-addfor]")) buzz(12);
  }, true);
  document.addEventListener("keydown", function (e) { if ((e.key === "Delete" || e.key === "Backspace") && mq.matches && !TXT.test((e.target || {}).tagName || "")) buzz([18, 40, 18]); });

  /* ---------------- go ---------------- */
  if (mq.addEventListener) mq.addEventListener("change", sync); else mq.addListener(sync);
  foldView(); fields(); sync(); kick();
})();
