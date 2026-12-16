/* Phone extras, second batch (loaded after phone.js by siteTag in src/worker.js; styles in phone2.css).
 * Everything here only acts at max-width 900px and does nothing on wider screens:
 *  - 55  Story scroll: one generation per screen, swipe up through the ancestors (opened from the View menu)
 *  - 57  Live banner at the top while the tree saves, uploads a file, is offline or fails to save
 *  - 60  Floating "Back to me" button once yourself has scrolled out of view on the tree
 *  - 61  One-thumb zoom: double-tap, keep the finger down and drag (down = closer, up = further)
 *  - 64  Less motion: follows the phone's own setting and Settings > Accessibility > Less motion, with a switch in the View menu
 * It reuses the page's own hooks (window.__fr, the sync pill, the real Settings checkbox), so nothing is duplicated. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPhone2 || !window.matchMedia) return;
  window.__frPhone2 = true;
  var mq = window.matchMedia("(max-width:900px)");
  var OSRM = window.matchMedia("(prefers-reduced-motion:reduce)");
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var html = document.documentElement;
  var app = document.querySelector(".app");
  var SITE = window.__SITE || {};
  var SV = function (d, w) { return '<svg width="' + (w || 20) + '" height="' + (w || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var IC = {
    story: SV('<rect x="7" y="3" width="10" height="7" rx="1.5"/><rect x="7" y="14" width="10" height="7" rx="1.5"/><path d="M12 10v4"/>', 18),
    motion: SV('<path d="M3 12c3-6 6 6 9 0s6 6 9 0"/>', 18),
    me: SV('<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.9 3.1-6 7-6s7 2.1 7 6"/>', 20),
    x: SV('<path d="M6 6l12 12M18 6L6 18"/>', 20),
    up: SV('<path d="M6 14l6-6 6 6"/>', 18),
    check: SV('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16)
  };
  function onTree() { return F.ui && F.ui.page === "tree"; }
  function target() {
    var id = F.ui && F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : (F.ui && F.ui.root);
    return id && F.P.has(id) ? id : null;
  }
  function look() { try { return JSON.parse(localStorage.getItem("family-archive-look") || "{}") || {}; } catch (e) { return {}; } }
  function goTo(id) {
    if (!F.P.has(id)) return;
    var go = document.createElement("button"); go.type = "button"; go.dataset.go = id; go.hidden = true;
    document.body.appendChild(go); go.click(); go.remove();
  }

  /* ============ 64 · Less motion ============ */
  function rmOn() { return OSRM.matches || !!look().rm; }
  function paintRM() { html.classList.toggle("pt-rm", rmOn()); }
  function setRM(on) {
    var c = $("a11yM"); /* the real Settings checkbox: its own handler saves the choice and applies it everywhere */
    if (!c) return;
    c.checked = !!on;
    c.dispatchEvent(new Event("change", { bubbles: true }));
    paintRM();
  }
  if (OSRM.addEventListener) OSRM.addEventListener("change", paintRM); else if (OSRM.addListener) OSRM.addListener(paintRM);
  window.addEventListener("storage", paintRM);
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "a11yM") setTimeout(paintRM, 0); }, true);
  paintRM();

  /* ============ View menu: Story scroll and Less motion rows ============ */
  document.addEventListener("click", function (e) {
    if (!mq.matches || !e.target.closest || !e.target.closest("#pvB")) return;
    var m = $("pvM"); if (!m || m.querySelector("[data-p2]")) return;
    var h = '<button type="button" role="menuitem" data-p2="story">' + IC.story + "<span>" + esc(T("Story scroll")) + "</span></button>"
      + '<button type="button" role="menuitemcheckbox" data-p2="rm" aria-checked="' + rmOn() + '"' + (OSRM.matches ? " disabled" : "") + ">" + IC.motion + "<span>" + esc(T("Less motion")) + '</span><i class="p2-sw" aria-hidden="true"></i></button>';
    m.insertAdjacentHTML("beforeend", h);
  }, true);
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#pvM [data-p2]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.p2 === "rm") { setRM(!rmOn()); b.setAttribute("aria-checked", String(rmOn())); return; }
    var m = $("pvM"); if (m) m.remove();
    var pb = $("pvB"); if (pb) pb.setAttribute("aria-expanded", "false");
    openStory();
  }, true);

  /* ============ 60 · Back to me ============ */
  var meId = null;
  function me() {
    if (SITE.mode === "own" && SITE.me && F.P.has(String(SITE.me))) return String(SITE.me);
    if (!meId || !F.P.has(meId)) meId = F.ui && F.ui.root && F.P.has(F.ui.root) ? F.ui.root : null;
    return meId;
  }
  var back = document.createElement("button");
  back.type = "button"; back.className = "p2-me"; back.hidden = true;
  back.innerHTML = IC.me + "<span>" + esc(T("Back to me")) + "</span>";
  document.body.appendChild(back);
  back.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  back.addEventListener("click", function (e) {
    e.stopPropagation();
    var id = me(); if (!id) return;
    try { navigator.vibrate && !rmOn() && navigator.vibrate(8); } catch (x) {}
    goTo(id);
  });
  function meCheck() {
    var show = false, id = me();
    if (mq.matches && id && onTree() && !$("p2Story") && !document.querySelector(".ctx,.pt-sheet,.scrim.open,#modal.open,.modal.open,.fr-modal") && !(app && app.classList.contains("mopen")) && !html.classList.contains("fr-pm")) {
      var st = $("stage"), el = document.querySelector('#world .box[data-id="' + String(id).replace(/"/g, "") + '"]');
      if (st) {
        var s = st.getBoundingClientRect();
        if (!el) show = true;
        else {
          var r = el.getBoundingClientRect(), w = Math.max(0, Math.min(r.right, s.right) - Math.max(r.left, s.left)), h = Math.max(0, Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top));
          show = w * h < r.width * r.height * .35;
        }
      }
    }
    back.hidden = !show;
  }
  var loop = 0, until = 0;
  function kick() { until = performance.now() + 1500; if (!loop) loop = requestAnimationFrame(tick); }
  function tick() { loop = 0; meCheck(); if (performance.now() < until) loop = requestAnimationFrame(tick); }
  var watched = null;
  function watchWorld() { var w = $("world"); if (!w || w === watched) return; watched = w; new MutationObserver(kick).observe(w, { attributes: true, attributeFilter: ["style", "class"], childList: true }); }
  new MutationObserver(function () { watchWorld(); kick(); hookPill(); }).observe($("view"), { childList: true, subtree: true });
  document.addEventListener("click", function () { setTimeout(kick, 40); }, true);
  window.addEventListener("resize", kick);
  watchWorld(); kick();

  /* ============ 61 · One-thumb zoom ============ */
  var last = null, arm = null, zl = document.createElement("div");
  zl.className = "p2-zl"; zl.setAttribute("aria-hidden", "true"); zl.hidden = true; document.body.appendChild(zl);
  var NOZ = ".box,.zb,.homeb,.qa,.mm,.legend,.hlbar,.dupcmp,.p2-me,.vis-fl,.fr-sync,.tb-pill,.vt-pill,.sh-pill,button,a,input";
  var synth = false;
  window.addEventListener("pointerdown", function (e) {
    if (synth) return;
    if (!mq.matches || e.pointerType === "mouse" || !e.isPrimary) { arm = null; return; }
    var st = e.target.closest && e.target.closest("#stage");
    if (!st || e.target.closest(NOZ) || !onTree()) { last = null; arm = null; return; }
    var t = performance.now();
    if (last && t - last.t < 340 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 36) {
      var c = F.cam, r = st.getBoundingClientRect();
      arm = { y: e.clientY, px: e.clientX - r.left, py: e.clientY - r.top, z: c.z, cx: c.x, cy: c.y, on: false, id: e.pointerId };
      last = null;
    } else { last = { t: t, x: e.clientX, y: e.clientY }; arm = null; }
  }, true);
  window.addEventListener("pointermove", function (e) {
    if (!arm || e.pointerId !== arm.id) return;
    var dy = e.clientY - arm.y;
    if (!arm.on) { if (Math.abs(dy) < 8) return; arm.on = true; arm.y += dy > 0 ? 8 : -8; dy = e.clientY - arm.y;
      /* tell the double-tap zoom (phone-nav.js) this gesture is not a tap: a non-primary pointerdown clears its pending tap */
      synth = true; try { document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", isPrimary: false, pointerId: 9999 })); } catch (x) {} synth = false; }
    e.stopImmediatePropagation(); e.preventDefault();
    var c = F.cam, z2 = Math.min(1.5, Math.max(.05, arm.z * Math.exp(dy * .006)));
    c.x = arm.px - (arm.px - arm.cx) * (z2 / arm.z); c.y = arm.py - (arm.py - arm.cy) * (z2 / arm.z); c.z = z2;
    F.applyCam(false);
    zl.textContent = Math.round(z2 * 100) + "%"; zl.hidden = false;
    clearTimeout(zl._t);
  }, true);
  function endZoom(e) {
    if (!arm || (e && e.pointerId !== arm.id)) return;
    var was = arm.on; arm = null;
    if (was) {
      var eat = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener("click", eat, true);
      setTimeout(function () { document.removeEventListener("click", eat, true); }, 350);
      zl._t = setTimeout(function () { zl.hidden = true; }, 600);
      kick();
    }
  }
  window.addEventListener("pointerup", endZoom, true);
  window.addEventListener("pointercancel", endZoom, true);

  /* ============ 57 · Live banner ============ */
  var live = document.createElement("div");
  live.className = "p2-live"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); live.hidden = true;
  document.body.appendChild(live);
  var uploads = 0, upName = "", tone = "ok", shown = false, hideT = 0, showT = 0, pill = null, pillObs = null;
  function pillText() { return pill ? (pill.firstChild && pill.firstChild.nextSibling ? pill.textContent : pill.textContent).replace(/Reload$/, "").trim() : ""; }
  function paintLive() {
    clearTimeout(hideT); clearTimeout(showT);
    var kind = uploads ? "busy" : tone, txt = uploads ? T("Uploading…") : pillText();
    if (!mq.matches) { live.hidden = true; shown = false; return; }
    if (kind === "ok") {
      if (!shown) { live.hidden = true; return; }
      render("ok", T("Synced"), upName);
      hideT = setTimeout(function () { live.hidden = true; shown = false; }, 1600);
      return;
    }
    var go = function () { shown = true; render(kind, txt, uploads ? upName : ""); };
    if (kind === "busy" && !shown) showT = setTimeout(go, 350); else go();
  }
  function render(kind, txt, sub) {
    live.className = "p2-live " + kind;
    var reload = kind === "bad" && pill && pill.querySelector("button");
    live.innerHTML = '<span class="p2-ico" aria-hidden="true">' + (kind === "ok" ? IC.check : "") + '</span><span class="p2-tx"><b>' + esc(txt) + "</b>" + (sub ? '<small data-i18n-skip>' + esc(sub) + "</small>" : "") + "</span>"
      + (reload ? '<button type="button" class="p2-rl">' + esc(T("Reload")) + "</button>" : "") + (kind === "busy" ? '<span class="p2-bar" aria-hidden="true"></span>' : "");
    live.hidden = false;
  }
  live.addEventListener("click", function (e) { if (e.target.closest(".p2-rl") && pill) { var b = pill.querySelector("button"); if (b) b.click(); } });
  function readPill() {
    var c = pill ? pill.className : "";
    tone = /\bbusy\b/.test(c) ? "busy" : /\bbad\b/.test(c) ? "bad" : /\boff\b/.test(c) ? "off" : "ok";
    paintLive();
  }
  function hookPill() {
    var p = document.querySelector("#stage .fr-sync");
    if (p === pill) return;
    if (pillObs) pillObs.disconnect();
    pill = p; if (!p) return;
    pillObs = new MutationObserver(readPill);
    pillObs.observe(p, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
    readPill();
  }
  hookPill();
  window.addEventListener("offline", function () { setTimeout(readPill, 50); });
  window.addEventListener("online", function () { setTimeout(readPill, 50); });
  /* file uploads go through fetch POST <tree>/api/files: count them so the banner shows while one is on its way */
  if (window.fetch && !window.fetch.__p2) {
    var f0 = window.fetch;
    var wrapped = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "", m = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (m !== "POST" || !/\/api\/files(\?|$)/.test(url)) return f0.apply(this, arguments);
      var nm = ""; try { var h = init && init.headers; var raw = h && (h["x-file-name"] || (h.get && h.get("x-file-name"))); if (raw) nm = decodeURIComponent(raw); } catch (x) {}
      uploads++; upName = nm; paintLive();
      var done = function () { uploads = Math.max(0, uploads - 1); if (!uploads) upName = ""; paintLive(); };
      var p = f0.apply(this, arguments); p.then(done, done); return p;
    };
    wrapped.__p2 = true; window.fetch = wrapped;
  }

  /* ============ 55 · Story scroll ============ */
  function year(s) { var m = /(\d{4})/.exec(String(s || "")); return m ? m[1] : ""; }
  function initials(nm) { return nm.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase(); }
  function levels(id) {
    var out = [[id]], seen = {}; seen[id] = 1;
    for (var d = 1; d < 14; d++) {
      var nx = [];
      out[d - 1].forEach(function (x) { F.parents(x).forEach(function (q) { if (!seen[q]) { seen[q] = 1; nx.push(q); } }); });
      if (!nx.length) break; out.push(nx);
    }
    return out;
  }
  function title(d, id) {
    if (d === 0) return F.label(F.P.get(id));
    if (d === 1) return T("Parents");
    if (d === 2) return T("Grandparents");
    if (d === 3) return T("Great-grandparents");
    if (d === 4) return T("Great-great-grandparents");
    return T("Great × " + (d - 2) + " grandparents");
  }
  function card(id) {
    var p = F.P.get(id), nm = F.label(p), b = year(p.b), dd = year(p.dd), yr = b || dd ? b + (dd ? " – " + dd : b && !p.d ? "" : "") : "";
    var sx = p.s === "F" ? " f" : p.s === "M" ? " m" : "";
    return '<button type="button" class="p2-c' + sx + '" data-id="' + esc(id) + '"><span class="p2-av" aria-hidden="true">' + esc(initials(nm)) + '</span><span class="p2-nm">' + esc(nm) + "</span>"
      + (yr ? '<small data-i18n-skip>' + esc(yr) + "</small>" : "") + (p.pl ? '<small class="p2-pl" data-i18n-skip>' + esc(p.pl) + "</small>" : "") + "</button>";
  }
  function closeStory() { var s = $("p2Story"); if (s) s.remove(); html.classList.remove("p2-reading"); kick(); }
  function openStory() {
    var id = target(); if (!id) return;
    closeStory();
    var lv = levels(id), rm = rmOn();
    var s = document.createElement("div");
    s.id = "p2Story"; s.className = "p2-story"; s.setAttribute("role", "dialog"); s.setAttribute("aria-label", T("Story scroll"));
    var secs = lv.map(function (ids, d) {
      return '<section class="p2-sec" data-d="' + d + '"><h2 class="p2-h">' + esc(title(d, id)) + '</h2><div class="p2-cards' + (ids.length > 2 ? " many" : "") + '">' + ids.map(card).join("") + "</div>"
        + (d < lv.length - 1 ? '<div class="p2-more" aria-hidden="true">' + IC.up + "<span>" + esc(T("Earlier generations")) + "</span></div>" : "") + "</section>";
    }).join("");
    if (lv.length === 1) secs += '<section class="p2-sec"><h2 class="p2-h">' + esc(T("Parents")) + '</h2><p class="p2-none">' + esc(T("Not recorded")) + "</p></section>";
    s.innerHTML = '<button type="button" class="p2-x" aria-label="' + esc(T("Close")) + '">' + IC.x + '</button><div class="p2-rail" aria-hidden="true">' + lv.map(function () { return "<i></i>"; }).join("") + '</div><div class="p2-scroll" tabindex="-1">' + secs + "</div>";
    document.body.appendChild(s); html.classList.add("p2-reading");
    var sc = s.querySelector(".p2-scroll"), dots = s.querySelectorAll(".p2-rail i"), secEls = s.querySelectorAll(".p2-sec");
    function dot() { var h = sc.clientHeight, i = Math.min(dots.length - 1, Math.max(0, Math.round(sc.scrollTop / Math.max(1, h)))); for (var k = 0; k < dots.length; k++) dots[k].classList.toggle("on", k === i); }
    sc.addEventListener("scroll", dot, { passive: true }); dot();
    s.querySelector(".p2-x").addEventListener("click", closeStory);
    s.addEventListener("click", function (e) {
      var c = e.target.closest(".p2-c"); if (!c) return;
      var pid = c.dataset.id; closeStory(); setTimeout(function () { goTo(pid); }, 40);
    });
    sc.focus({ preventScroll: true });
    if (rm) sc.style.scrollBehavior = "auto";
    void secEls;
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("p2Story")) closeStory(); });
  /* edge swipe right (phone.js "back") should also close the story: close it on the same gesture */
  var sx = null;
  document.addEventListener("touchstart", function (e) { sx = e.touches.length === 1 && $("p2Story") ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  document.addEventListener("touchend", function (e) {
    if (!sx) return; var s = sx; sx = null; var t = e.changedTouches[0];
    if (s.x < 26 && t.clientX - s.x > 70 && Math.abs(t.clientY - s.y) < 60) closeStory();
  }, { passive: true });

  if (mq.addEventListener) mq.addEventListener("change", function () { if (!mq.matches) closeStory(); kick(); paintLive(); }); else mq.addListener(function () { kick(); });
})();
