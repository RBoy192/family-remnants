/* Phone moving-around add-ons (loaded by siteTag in src/worker.js after phone.js; styles at the end of phone.css).
 * Everything here runs only at max-width 900px and does nothing on wider screens:
 *  - double-tap zoom: double-tap a card (or the paper) to zoom in on it, double-tap again to go back
 *  - mini-map chip in the top corner of the tree: a live picture of the whole tree, tap it to open a bigger one and tap or drag to jump
 *  - breadcrumb strip under the title ("You > Dad > Grandpa"), tap any step to go back to it
 *  - relatives strip on top of the details sheet: swipe left / right (or tap) for brothers and sisters, tap or swipe up for parents
 *  - pull down from the title bar (or the top of a page) to check for changes from relatives
 *  - landscape: the tree goes wide, the bars hide, a small button brings them back, details become a side pane
 * It reuses the page's own handlers (F.select, clicks on the real crumbs and buttons), so nothing is duplicated.
 * Gestures keep clear of pinch (two fingers are ignored) and of phone.js's edge swipe back (starts inside the left 30px are ignored). */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPhoneNav || !window.matchMedia) return;
  window.__frPhoneNav = true;
  var mq = window.matchMedia("(max-width:900px)");
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var html = document.documentElement;
  var RM = window.matchMedia("(prefers-reduced-motion:reduce)");
  var app = document.querySelector(".app");
  var SV = function (d, w) { return '<svg width="' + (w || 18) + '" height="' + (w || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var IC = {
    map: SV('<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7z"/><path d="M9 4v13M15 7v13"/>'),
    close: SV('<path d="M6 6l12 12M18 6L6 18"/>', 16),
    left: SV('<path d="M15 6l-6 6 6 6"/>', 16),
    right: SV('<path d="M9 6l6 6-6 6"/>', 16),
    up: SV('<path d="M12 19V6M6 11l6-6 6 6"/>', 16),
    bars: SV('<path d="M4 8h16M4 16h16"/>', 20)
  };
  function onTree() { return F.ui && F.ui.page === "tree"; }
  function on() { return mq.matches; }
  function stage() { return $("stage"); }
  function drawerOpen() { var d = $("drawer"); return !!(d && d.classList.contains("open")); }
  function menuOpen() { return !!(app && app.classList.contains("mopen")); }
  function overlayOpen() { return !!document.querySelector(".ctx,.scrim.open,.fr-modal,.kp-scrim,#modal.open,.modal.open,#ptPeople,.pt-sheet"); }
  function year(p) { var m = /(\d{4})/.exec(String(p && p.b || "")); return m ? +m[1] : 0; }
  function real(id) { var p = F.P.get(id); return p && !p.u && !p.c ? p : null; }

  /* the open part of the stage: above the details sheet when it is up */
  function area() {
    var s = stage(); if (!s) return null;
    var r = s.getBoundingClientRect(), d = $("drawer"), bottom = r.bottom;
    if (d && d.classList.contains("open")) {
      /* where the sheet ends up (its layout box), not where it is part way through sliding in */
      var cs = getComputedStyle(d);
      if (d.offsetWidth > innerWidth * .7) bottom = Math.min(bottom, Math.max(r.top + 120, innerHeight - (parseFloat(cs.bottom) || 0) - d.offsetHeight));
      else if (d.offsetWidth) return { r: r, x: (r.left + innerWidth - d.offsetWidth) / 2 - r.left, y: r.height / 2 };
    }
    return { r: r, x: r.width / 2, y: (r.top + bottom) / 2 - r.top };
  }
  var camAt = function (px, py, wx, wy, z) { var c = F.cam; c.z = z; c.x = px - wx * z; c.y = py - wy * z; F.applyCam(!RM.matches); };

  /* ---------------- double-tap zoom ---------------- */
  var tap = null, last = null, memo = null, fingers = 0;
  var NOT = ".zb,.legend,.vis-fl,.pt-plus,.pt-mini,.pt-miniP,.homeb,.hlbar,.dupcmp,.qa,.mm,.fr-sync,.fr-live,button:not(.box),input,a";
  document.addEventListener("touchstart", function (e) { fingers = e.touches.length; if (fingers > 1) { tap = null; last = null; } }, { passive: true, capture: true });
  document.addEventListener("touchend", function (e) { fingers = e.touches.length; }, { passive: true, capture: true });
  /* the second tap is judged by where and when it lands, not by what it lands on: the first tap opens the details sheet,
     which can already be sliding up under the finger when the second one arrives */
  document.addEventListener("pointerdown", function (e) {
    tap = null;
    if (!on() || e.pointerType === "mouse" || !e.isPrimary || fingers > 1 || !onTree()) return;
    var now = performance.now();
    if (last && now - last.t < 340 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40) { tap = { x: e.clientX, y: e.clientY, t: now, second: last }; return; }
    last = null;
    var t = e.target; if (!t.closest || !t.closest("#stage") || t.closest(NOT)) return;
    var b = t.closest(".box[data-id]:not(.ghost)");
    tap = { x: e.clientX, y: e.clientY, t: now, id: b ? b.dataset.id : null };
  }, true);
  document.addEventListener("pointerup", function (e) {
    var d = tap; tap = null;
    if (!d || fingers > 1 || !e.isPrimary) return;
    var now = performance.now();
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || now - d.t > 380) { last = null; return; }
    if (d.second) {
      var first = d.second; last = null;
      var eat = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener("click", eat, true);
      setTimeout(function () { document.removeEventListener("click", eat, true); }, 450);
      zoomTap(first);
    } else last = { x: d.x, y: d.y, t: now, id: d.id };
  }, true);
  function zoomTap(d) {
    var a = area(), c = F.cam; if (!a) return;
    if (memo && c.z > memo.z * 1.18) { c.x = memo.x; c.y = memo.y; c.z = memo.z; memo = null; F.applyCam(!RM.matches); buzz(10); return; }
    memo = { x: c.x, y: c.y, z: c.z };
    var it = d.id && F.SC && F.SC.items.get(d.id);
    if (it) camAt(a.x, a.y, it.x + it.w / 2, it.y + it.h / 2, Math.min(1.5, Math.max(c.z * 1.7, 1.15)));
    else {
      var px = d.x - a.r.left, py = d.y - a.r.top, z2 = Math.min(1.5, Math.max(c.z * 1.8, .8));
      camAt(px, py, (px - c.x) / c.z, (py - c.y) / c.z, z2);
    }
    buzz(10);
  }
  function buzz(p) { try { if (navigator.vibrate && !RM.matches && on()) navigator.vibrate(p); } catch (e) {} }

  /* ---------------- mini-map chip ---------------- */
  var mini = null, cv = null, panel = false, panelT = 0, drawQ = 0;
  function ensureMini() {
    var s = stage();
    if (!on() || !onTree() || !s) { if (mini) { mini.remove(); mini = null; } return; }
    if (mini && mini.parentNode === s) return;
    mini = document.createElement("div");
    mini.className = "pt-mini"; mini.setAttribute("role", "group");
    mini.innerHTML = '<button type="button" class="pt-mini-b" aria-label="' + esc(T("Map of the whole tree")) + '" aria-expanded="false"><canvas width="1" height="1" aria-hidden="true"></canvas><span class="pt-mini-i">' + IC.map + "</span></button>"
      + '<button type="button" class="pt-mini-x" aria-label="' + esc(T("Close")) + '" hidden>' + IC.close + "</button>";
    s.appendChild(mini); cv = mini.querySelector("canvas");
    mini.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    mini.querySelector(".pt-mini-x").addEventListener("click", function () { setPanel(false); });
    var down = false;
    function jump(e, anim) {
      var it = geo; if (!it) return;
      var r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      var wx = (mx - it.ox) / it.k + it.minx, wy = (my - it.oy) / it.k + it.miny, a = area(); if (!a) return;
      var c = F.cam; c.x = a.x - wx * c.z; c.y = a.y - wy * c.z; F.applyCam(!!anim && !RM.matches); queueDraw();
    }
    cv.addEventListener("pointerdown", function (e) {
      if (!panel) return; e.preventDefault(); down = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {}
      jump(e, true); clearTimeout(panelT);
    });
    cv.addEventListener("pointermove", function (e) { if (down && panel) jump(e, false); });
    var up = function () { if (!down) return; down = false; armClose(); };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    mini.querySelector(".pt-mini-b").addEventListener("click", function (e) { if (!panel) { e.preventDefault(); setPanel(true); } });
    queueDraw();
  }
  function armClose() { clearTimeout(panelT); panelT = setTimeout(function () { setPanel(false); }, 5000); }
  function setPanel(v) {
    panel = !!v; if (!mini) return;
    mini.classList.toggle("open", panel);
    mini.querySelector(".pt-mini-b").setAttribute("aria-expanded", panel ? "true" : "false");
    mini.querySelector(".pt-mini-x").hidden = !panel;
    clearTimeout(panelT); if (panel) armClose();
    queueDraw();
  }
  var geo = null;
  function queueDraw() { if (!drawQ) drawQ = requestAnimationFrame(draw); }
  function draw() {
    drawQ = 0;
    var s = stage(); if (!mini || !cv || !s || !on()) return;
    var items = F.SC && F.SC.items; if (!items || !items.size) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var cw = cv.clientWidth || 64, ch = cv.clientHeight || 46;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    var g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    items.forEach(function (i) { if (i.x < minx) minx = i.x; if (i.y < miny) miny = i.y; if (i.x + i.w > maxx) maxx = i.x + i.w; if (i.y + i.h > maxy) maxy = i.y + i.h; });
    var c = F.cam, vx = -c.x / c.z, vy = -c.y / c.z, vw = s.clientWidth / c.z, vh = s.clientHeight / c.z;
    /* the picture also covers where you are looking, so the frame is never off the edge */
    var ux = Math.min(minx, vx), uy = Math.min(miny, vy), ux2 = Math.max(maxx, vx + vw), uy2 = Math.max(maxy, vy + vh);
    var pad = 5, bw = Math.max(1, ux2 - ux), bh = Math.max(1, uy2 - uy), k = Math.min((cw - pad * 2) / bw, (ch - pad * 2) / bh);
    var ox = (cw - bw * k) / 2, oy = (ch - bh * k) / 2;
    geo = { k: k, ox: ox - 0, oy: oy - 0, minx: ux, miny: uy };
    geo.ox = ox; geo.oy = oy;
    var cs = getComputedStyle(html), col = { s: cs.getPropertyValue("--sblue").trim() || "#3d5a80", z: cs.getPropertyValue("--zochre").trim() || "#9b6a2f", b: cs.getPropertyValue("--fern").trim() || "#2f5a46" };
    var sel = F.ui && F.ui.sel;
    items.forEach(function (i) {
      var p = i.id && F.P.get(i.id), x = ox + (i.x - ux) * k, y = oy + (i.y - uy) * k;
      g.fillStyle = p && p.sd === "s" ? col.s : p && p.sd === "z" ? col.z : col.b;
      g.globalAlpha = i.id && i.id === sel ? 1 : .72;
      g.fillRect(x, y, Math.max(2, i.w * k), Math.max(2, i.h * k));
    });
    g.globalAlpha = 1;
    if (sel && items.get(sel)) { var si = items.get(sel); g.strokeStyle = cs.getPropertyValue("--ink").trim() || "#000"; g.lineWidth = 1.5; g.strokeRect(ox + (si.x - ux) * k - 1.5, oy + (si.y - uy) * k - 1.5, si.w * k + 3, si.h * k + 3); }
    g.strokeStyle = cs.getPropertyValue("--fern").trim() || "#2f5a46"; g.lineWidth = 2; g.fillStyle = "rgba(127,127,127,.12)";
    var fx = ox + (vx - ux) * k, fy = oy + (vy - uy) * k;
    g.fillRect(fx, fy, vw * k, vh * k); g.strokeRect(fx, fy, vw * k, vh * k);
  }

  /* ---------------- breadcrumb strip ---------------- */
  var crumbs = null, crumbSig = "";
  function ensureCrumbs() {
    var v = $("view"), tr = $("trail");
    if (!on() || !onTree() || !v || !tr) { if (crumbs) { crumbs.remove(); crumbs = null; crumbSig = ""; } return; }
    var head = v.querySelector(".head"), st = stage();
    if (!head || !st) return;
    if (!crumbs || crumbs.parentNode !== head.parentNode) {
      if (crumbs) crumbs.remove();
      crumbs = document.createElement("nav"); crumbs.className = "pt-crumbs"; crumbs.setAttribute("aria-label", T("Path"));
      crumbs.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-pc]"); if (!b) return;
        var real = document.querySelector('#trail [data-crumb="' + String(b.dataset.pc).replace(/"/g, "") + '"]'); if (real) { buzz(8); real.click(); }
      });
      head.parentNode.insertBefore(crumbs, st); crumbSig = "";
    }
    var list = [].slice.call(tr.querySelectorAll("[data-crumb]"));
    var sig = list.map(function (b) { return b.dataset.crumb + ":" + b.textContent; }).join("|");
    crumbs.hidden = list.length < 2;
    html.classList.toggle("pt-crumbs-on", list.length >= 2);
    if (sig === crumbSig) return; crumbSig = sig;
    var h = "";
    list.forEach(function (b, i) {
      var nm = b.textContent.trim(); if (nm === "Your") nm = T("You");
      if (i) h += '<span class="pt-cs" aria-hidden="true">›</span>';
      h += '<button type="button" data-pc="' + esc(b.dataset.crumb) + '"' + (i === list.length - 1 ? ' aria-current="true"' : "") + " data-i18n-skip>" + esc(nm) + "</button>";
    });
    crumbs.innerHTML = h;
    crumbs.scrollLeft = crumbs.scrollWidth;
  }

  /* ---------------- relatives strip + swipe in the details sheet ---------------- */
  var slide = 0;
  function order(id) {
    var arr = F.siblings(id).filter(real); arr.push(id);
    arr.sort(function (a, b) { var ya = year(F.P.get(a)) || 9999, yb = year(F.P.get(b)) || 9999; return ya - yb || F.label(F.P.get(a)).localeCompare(F.label(F.P.get(b))); });
    return arr;
  }
  function firstName(id) { var p = F.P.get(id); return p ? (F.givenOf ? F.givenOf(p) : F.label(p).split(" ")[0]) : ""; }
  function relatives(id) {
    var arr = order(id), i = arr.indexOf(id);
    return { prev: i > 0 ? arr[i - 1] : null, next: i >= 0 && i < arr.length - 1 ? arr[i + 1] : null, n: arr.length, i: i, up: F.parents(id).filter(real) };
  }
  function relBar() {
    var body = $("dbody"); if (!body) return;
    var old = body.querySelector(".pt-rel");
    if (!on() || !drawerOpen() || body.querySelector("form.ed:not([data-auto])") || !body.querySelector("#dhd")) { if (old) old.remove(); return; }
    var id = body.dataset.pid; if (!id || !real(id)) { if (old) old.remove(); return; }
    var r = relatives(id);
    var sig = [id, r.prev, r.next, r.up.join(",")].join("|");
    if (old && old.dataset.sig === sig) return;
    if (old) old.remove();
    if (!r.prev && !r.next && !r.up.length) return;
    var el = document.createElement("div"); el.className = "pt-rel"; el.dataset.sig = sig;
    var h = '<div class="pt-rr">'
      + '<button type="button" class="pt-rb" data-rid="' + esc(r.prev || "") + '"' + (r.prev ? "" : " disabled") + ' aria-label="' + esc(T("Previous brother or sister")) + '">' + IC.left + "<span data-i18n-skip>" + esc(r.prev ? firstName(r.prev) : "") + "</span></button>"
      + '<span class="pt-rn" data-i18n-skip>' + (r.n > 1 ? (r.i + 1) + " / " + r.n : "") + "</span>"
      + '<button type="button" class="pt-rb nx" data-rid="' + esc(r.next || "") + '"' + (r.next ? "" : " disabled") + ' aria-label="' + esc(T("Next brother or sister")) + '"><span data-i18n-skip>' + esc(r.next ? firstName(r.next) : "") + "</span>" + IC.right + "</button></div>";
    if (r.up.length) h += '<div class="pt-rr up">' + r.up.slice(0, 2).map(function (q) { return '<button type="button" class="pt-rb pu" data-rid="' + esc(q) + '" aria-label="' + esc(T("Parent")) + '">' + IC.up + "<span data-i18n-skip>" + esc(firstName(q)) + "</span></button>"; }).join("") + "</div>";
    el.innerHTML = h;
    body.insertBefore(el, body.firstChild);
    if (slide) { body.classList.remove("pt-sl", "pt-sr", "pt-su"); void body.offsetWidth; body.classList.add(slide < 0 ? "pt-sl" : slide > 0 ? "pt-sr" : "pt-su"); slide = 0; }
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-rid]"); if (!b || !b.dataset.rid) return;
      goTo(b.dataset.rid, b.classList.contains("pu") ? 2 : b.classList.contains("nx") ? 1 : -1);
    });
  }
  function goTo(id, dir) {
    if (!real(id)) return;
    buzz(8); slide = dir === 2 ? 2 : dir > 0 ? 1 : -1;
    F.select(id, true);
  }
  var sw = null;
  document.addEventListener("touchstart", function (e) {
    sw = null;
    if (!on() || e.touches.length !== 1 || !drawerOpen()) return;
    var t = e.touches[0], el = e.target; if (!el.closest) return;
    var body = el.closest("#dbody"); if (!body || t.clientX < 30) return;
    if (el.closest("input,textarea,select,[contenteditable],.pt-noswipe,form.ed:not([data-auto]),a[download]")) return;
    var node = el, wide = false;
    while (node && node !== body) { if (node.scrollWidth > node.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(node).overflowX)) { wide = true; break; } node = node.parentNode; }
    if (wide) return;
    sw = { x: t.clientX, y: t.clientY, t: Date.now(), strip: !!el.closest(".pt-rel"), id: body.dataset.pid };
  }, { passive: true });
  document.addEventListener("touchend", function (e) {
    var s = sw; sw = null; if (!s || !e.changedTouches.length) return;
    var t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, dt = Date.now() - s.t;
    if (dt > 800 || !s.id || !real(s.id) || !drawerOpen()) return;
    var r = relatives(s.id);
    if (Math.abs(dx) > 80 && Math.abs(dy) < 46 && Math.abs(dx) > Math.abs(dy) * 2) {
      var to = dx < 0 ? r.next : r.prev; if (to) goTo(to, dx < 0 ? 1 : -1); else buzz([8, 30, 8]);
    } else if (s.strip && dy < -50 && Math.abs(dx) < 40 && r.up[0]) goTo(r.up[0], 2);
  }, { passive: true });

  /* ---------------- pull down to check for changes ---------------- */
  var ptr = null, ind = null;
  function indicator() {
    if (ind) return ind;
    ind = document.createElement("div"); ind.className = "pt-ptr"; ind.setAttribute("role", "status"); ind.setAttribute("aria-live", "polite");
    ind.innerHTML = '<span class="pt-ptr-s" aria-hidden="true"></span><b></b>'; document.body.appendChild(ind); return ind;
  }
  function scroller(el, stop) {
    while (el && el !== stop && el !== document.body) {
      var cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) return el;
      el = el.parentNode;
    }
    return null;
  }
  document.addEventListener("touchstart", function (e) {
    ptr = null;
    if (!on() || e.touches.length !== 1 || overlayOpen() || menuOpen() || drawerOpen()) return;
    var el = e.target; if (!el.closest) return;
    var zone = el.closest("#view .head, #view:not(.fill)");
    if (!zone || el.closest("input,textarea,select,[contenteditable],.stage")) return;
    var t = e.touches[0]; if (t.clientX < 30) return;
    var sc = scroller(el, $("view"));
    if (sc && sc.scrollTop > 0) return;
    var v = $("view"); if (v && v.scrollTop > 0) return;
    ptr = { x: t.clientX, y: t.clientY, on: false, dy: 0 };
  }, { passive: true });
  document.addEventListener("touchmove", function (e) {
    if (!ptr) return;
    var t = e.touches[0], dx = t.clientX - ptr.x, dy = t.clientY - ptr.y;
    if (!ptr.on) {
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) { ptr = null; return; }
      if (dy < -10) { ptr = null; return; }
      if (dy < 12) return;
      ptr.on = true; indicator();
    }
    if (e.cancelable) e.preventDefault();
    ptr.dy = Math.max(0, dy);
    var pull = Math.min(84, ptr.dy * .5), i = indicator();
    i.classList.remove("go", "busy", "done"); i.classList.add("pull");
    i.style.transform = "translate(-50%," + (pull - 40) + "px)"; i.style.opacity = String(Math.min(1, pull / 40));
    i.querySelector("b").textContent = pull >= 56 ? T("Release to refresh") : T("Pull to refresh");
    i.classList.toggle("go", pull >= 56);
  }, { passive: false });
  function endPtr() {
    var p = ptr; ptr = null; if (!p || !p.on || !ind) return;
    if (p.dy * .5 >= 56) refresh(); else hideInd();
  }
  document.addEventListener("touchend", endPtr, { passive: true });
  document.addEventListener("touchcancel", function () { ptr = null; hideInd(); }, { passive: true });
  function hideInd() { if (!ind) return; ind.classList.remove("pull", "go", "busy", "done"); ind.style.transform = ""; ind.style.opacity = ""; }
  function refresh() {
    var i = indicator(); buzz(12);
    i.classList.remove("pull", "go", "done"); i.classList.add("busy"); i.style.transform = "translate(-50%,16px)"; i.style.opacity = "1";
    i.querySelector("b").textContent = T("Checking…");
    /* the same nudge the page gives itself when the tab comes back: it asks the website for anything new and merges it */
    try { document.dispatchEvent(new Event("visibilitychange")); } catch (e) {}
    setTimeout(function () {
      var off = navigator.onLine === false;
      i.classList.remove("busy"); i.classList.add("done"); i.querySelector("b").textContent = T(off ? "You're offline" : "Up to date");
      setTimeout(hideInd, 1100);
    }, 1100);
  }

  /* ---------------- landscape ---------------- */
  var lq = window.matchMedia("(orientation:landscape) and (max-height:520px)");
  var barsB = document.createElement("button");
  barsB.type = "button"; barsB.className = "pt-bars"; barsB.hidden = true; barsB.innerHTML = IC.bars;
  barsB.setAttribute("aria-label", T("Show menus")); barsB.setAttribute("aria-expanded", "false");
  document.body.appendChild(barsB);
  var barsT = 0;
  function bars(v) {
    html.classList.toggle("pt-bars-on", !!v); barsB.setAttribute("aria-expanded", v ? "true" : "false");
    clearTimeout(barsT); if (v) barsT = setTimeout(function () { bars(false); }, 7000);
  }
  barsB.addEventListener("click", function () { bars(!html.classList.contains("pt-bars-on")); });
  document.addEventListener("pointerdown", function (e) {
    if (!html.classList.contains("pt-bars-on")) return;
    if (e.target.closest && e.target.closest(".mbar,.ptab,.view .head,.pt-bars")) { clearTimeout(barsT); barsT = setTimeout(function () { bars(false); }, 7000); return; }
    bars(false);
  }, true);
  var wasLand = false;
  function land() {
    var v = on() && lq.matches;
    html.classList.toggle("pt-land", v); barsB.hidden = !v;
    /* the Key opens by default at this width; in landscape it would cover half the tree, so it starts folded unless it was opened on purpose */
    if (v) { var L = $("legend"); try { if (L && !localStorage.getItem("family-archive-legend")) L.classList.add("min"); } catch (e) {} }
    if (!v) bars(false);
    if (v !== wasLand) {
      wasLand = v;
      /* turn the tree to fit the new shape once the browser has finished resizing */
      setTimeout(function () {
        if (!onTree() || !stage()) return;
        var b = document.querySelector(v ? "#stage .zb[data-fit]" : '#stage .zb[data-zoom="0"]'); if (b) b.click();
      }, 420);
    }
  }
  if (lq.addEventListener) lq.addEventListener("change", land); else lq.addListener(land);
  window.addEventListener("orientationchange", function () { setTimeout(land, 250); });
  window.addEventListener("resize", function () { queueDraw(); });

  /* ---------------- keep everything in step ---------------- */
  var watched = null, kq = 0;
  function tick() { kq = 0; ensureMini(); ensureCrumbs(); relBar(); queueDraw(); if (html.classList.contains("pt-land")) land(); }
  function kick() { if (!kq) kq = requestAnimationFrame(tick); }
  function watchWorld() {
    var w = $("world"); if (!w || w === watched) return; watched = w;
    new MutationObserver(function () { queueDraw(); }).observe(w, { attributes: true, attributeFilter: ["style"] });
  }
  new MutationObserver(function () { watchWorld(); kick(); }).observe($("view"), { childList: true, subtree: true });
  var dbody = $("dbody");
  if (dbody) new MutationObserver(function () { kick(); }).observe(dbody, { childList: true });
  var dr = $("drawer"); if (dr) new MutationObserver(function () { kick(); }).observe(dr, { attributes: true, attributeFilter: ["class"] });
  var tr0 = $("trail"); void tr0;
  document.addEventListener("click", function () { setTimeout(kick, 60); }, true);
  function sync() { html.classList.toggle("pt-nav", on()); if (!on()) { if (mini) { mini.remove(); mini = null; } if (crumbs) { crumbs.remove(); crumbs = null; crumbSig = ""; } html.classList.remove("pt-crumbs-on", "pt-land", "pt-bars-on"); barsB.hidden = true; var o = document.querySelector(".pt-rel"); if (o) o.remove(); } land(); kick(); }
  if (mq.addEventListener) mq.addEventListener("change", sync); else mq.addListener(sync);
  watchWorld(); sync();
  window.__frPhoneNav = { go: goTo, refresh: refresh, map: setPanel, relatives: relatives };
})();
