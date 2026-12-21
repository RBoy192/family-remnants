/* Phone gesture tips (loaded by siteTag in src/worker.js after phone-add.js; styles at the end of phone.css).
 * A short, phones-only walk through the gestures: tap and double-tap, the mini-map, press and hold, swipe through relatives,
 * edge swipe back, pull to refresh and landscape. Shown once, after the page's own tour is out of the way (it waits while
 * that tour, a menu or a dialog is open), then never again (localStorage family-archive-phone-tips). Opened again any time
 * from View > Phone gestures. Nothing here changes the tree. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPhoneTips || !window.matchMedia) return;
  var mq = window.matchMedia("(max-width:900px)");
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var html = document.documentElement, KEY = "family-archive-phone-tips";
  var SV = function (d, w) { return '<svg width="' + (w || 28) + '" height="' + (w || 28) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var STEPS = [
    { i: SV('<path d="M9 11V5a2 2 0 0 1 4 0v6"/><path d="M13 9a2 2 0 0 1 4 0v3"/><path d="M9 11 7.5 9.5a2 2 0 0 0-3 2.6L8 17a6 6 0 0 0 5 3h2a5 5 0 0 0 5-5v-3"/>'), t: "Tap, double-tap, pinch", x: "Tap a card to open its details. Double-tap a card to zoom in, and double-tap again to zoom back out. Pinch to zoom, drag to move around." },
    { i: SV('<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7z"/><path d="M9 4v13M15 7v13"/>'), t: "See the whole tree", x: "Open the View button and pick Map of the whole tree. Tap or drag on the little map to jump anywhere. The same menu switches between Boxes, Ladder, Ring and Starburst.", hi: "#pvB" },
    { i: SV('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/>'), t: "Press and hold", x: "Press and hold a card for its menu. The round + below a selected card adds a relative in a few taps.", hi: ".pt-plus" },
    { i: SV('<path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"/>'), t: "Swipe through the family", x: "In the details, swipe left or right to move between brothers and sisters. Swipe up on the grey buttons to go to a parent.", hi: ".pt-rel" },
    { i: SV('<path d="M20 12H5M11 6l-6 6 6 6"/>'), t: "Going back", x: "Swipe in from the left edge of the screen to go back. Tap any name in the path under the title to jump back to it." },
    { i: SV('<path d="M12 4v12M7 11l5 5 5-5"/><path d="M5 20h14"/>'), t: "Pull down, turn sideways", x: "Pull down from the title to check for changes from relatives. Turn your phone sideways for a wide view of the tree." }
  ];
  var at = 0, el = null, hiEl = null;
  function seen() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
  function mark() { try { localStorage.setItem(KEY, "1"); } catch (e) {} }
  function unhi() { if (hiEl) { hiEl.classList.remove("pt-pulse"); hiEl = null; } }
  function show(i) {
    at = i; var s = STEPS[i]; unhi();
    if (!el) { el = document.createElement("div"); el.id = "ptTips"; el.className = "pt-tips"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", T("Phone gestures")); document.body.appendChild(el); }
    var dots = STEPS.map(function (_, k) { return '<i' + (k === i ? ' class="on"' : "") + "></i>"; }).join("");
    el.innerHTML = '<div class="tp-ic">' + s.i + '</div><div class="tp-tx"><small>' + (i + 1) + " / " + STEPS.length + "</small><b>" + esc(T(s.t)) + "</b><p>" + esc(T(s.x)) + '</p></div>'
      + '<div class="tp-dots" aria-hidden="true">' + dots + '</div><div class="tp-acts">' + (i > 0 ? '<button type="button" class="btn ghost" data-tp="back">' + esc(T("Back")) + "</button>" : "") + '<button type="button" class="btn pri" data-tp="next">' + esc(T(i + 1 < STEPS.length ? "Next" : "Done")) + '</button><button type="button" class="btn ghost" data-tp="skip">' + esc(T(i + 1 < STEPS.length ? "Skip" : "Close")) + "</button></div>";
    if (s.hi) { var h = document.querySelector(s.hi); if (h) { h.classList.add("pt-pulse"); hiEl = h; } }
  }
  function end() { unhi(); if (el) { el.remove(); el = null; } mark(); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-tp]"); if (!b || !el || !el.contains(b)) return;
    if (b.dataset.tp === "skip") end(); else if (b.dataset.tp === "back") show(Math.max(0, at - 1)); else if (at + 1 < STEPS.length) show(at + 1); else end();
  });
  function open() { if (!mq.matches) return; var m = $("pvM"); if (m) m.remove(); if (el) return; show(0); }
  /* first visit: wait until nothing else is asking for attention */
  var tries = 0;
  function quiet() { return !document.querySelector(".frt-card,.frt-pick,.frt-dim,.tourc,.ctx,.scrim.open,.fr-modal,.kp-scrim,#modal.open,.pt-sheet,.fro,#ptResume,.app.mopen,#drawer.open"); }
  function auto() {
    if (!mq.matches || seen() || el) return;
    var main = ""; try { main = localStorage.getItem("family-archive-tour2") || localStorage.getItem("family-archive-tour") || ""; } catch (e) {}
    if (F.ui && F.ui.page === "tree" && quiet() && main) { open(); return; }
    if (++tries < 25) setTimeout(auto, 6000);
  }
  setTimeout(auto, 6000);
  /* View > Phone gestures */
  new MutationObserver(function () {
    var m = $("pvM"); if (!m || m.querySelector("[data-pt-tips]")) return;
    var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "menuitem"); b.setAttribute("data-pt-tips", "1");
    b.innerHTML = SV('<path d="M9 11V5a2 2 0 0 1 4 0v6"/><path d="M13 9a2 2 0 0 1 4 0v3"/><path d="M9 11 7.5 9.5a2 2 0 0 0-3 2.6L8 17a6 6 0 0 0 5 3h2a5 5 0 0 0 5-5v-3"/>', 18) + "<span>" + esc(T("Phone gestures")) + "</span>";
    b.addEventListener("click", function (e) { e.stopPropagation(); open(); });
    m.appendChild(b);
  }).observe(document.body, { childList: true });
  window.__frPhoneTips = { open: open };
})();
