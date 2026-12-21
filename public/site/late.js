/* Loads the add-ons that aren't needed to draw the tree (the list is window.__LATE, set by the page; see public/site/late-list.json).
 * They are fetched in parallel once the page has loaded, then run one at a time whenever the browser is idle, in the order the page lists them,
 * so the first tree appears sooner on slow devices and the main thread never stalls on 20 scripts at once.
 * If someone touches the menus (or a key is pressed) before they are all in, the rest run straight away.
 * When the last one has run, "fr-late" is fired on window (share.js uses it to place the Extras buttons). */
(function () {
  var L = window.__LATE || [], V = window.__LATE_V || "", n = 0, rush = false, ready = false, done = false, codes = {};
  if (!L.length) return;
  var url = function (f) { return "/site/" + f + (V ? "?v=" + V : ""); };
  var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 40); };
  function finish() { if (done) return; done = true; window.__frLateDone = true; try { window.dispatchEvent(new Event("fr-late")); } catch (e) {} }
  function run(f) {
    var s = document.createElement("script"), c = codes[f];
    if (typeof c === "string") { s.text = c + "\n//# sourceURL=" + url(f); document.head.appendChild(s); s.remove(); } else { s.src = url(f); s.async = false; document.head.appendChild(s); }
  }
  function step() {
    if (n >= L.length) return finish();
    if (typeof codes[L[n]] === "undefined" && !rush) return setTimeout(step, 50);
    try { run(L[n++]); } catch (e) { console.error(e); }
    if (rush && !lite) step(); else if (rush) setTimeout(step, 0); else idle(step, { timeout: 1500 });
  }
  function go() { if (ready) return; ready = true; step(); }
  function rushNow() { if (done) return; rush = true; fetchAll(); if (ready) step(); else go(); }
  var fetched = false;
  function fetchAll() {
    if (fetched) return; fetched = true;
    L.forEach(function (f) {
      fetch(url(f), { credentials: "same-origin", priority: "low" }).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (t) { codes[f] = t; }, function () { codes[f] = null; });
    });
  }
  // nothing starts until the tree is drawn and the page has loaded
  // Lite mode (Settings, or switched on for a slow device): nothing extra is loaded until a menu is opened or a key is pressed
  var lite = document.documentElement.classList.contains("lite");
  var start = function () { if (lite) return; setTimeout(function () { fetchAll(); idle(go, { timeout: 2500 }); }, 300); };
  if (document.readyState === "complete") start(); else window.addEventListener("load", start);
  // a tap on the menus or a key press: do not make anyone wait for an add-on's button
  var once = function () { document.removeEventListener("pointerdown", poke, true); document.removeEventListener("keydown", poke, true); rushNow(); };
  function poke(e) { var t = e.target; if (e.type === "keydown" || (t && t.closest && t.closest(".side, #moreD, #extrasD, header, nav, .tabbar, #phoneTabs, .fr-slide, dialog, [role=dialog]"))) once(); }
  document.addEventListener("pointerdown", poke, true); document.addEventListener("keydown", poke, true);
  // the page was left on an add-on page (kept for the session): load everything at once
  ["family-archive-ui-v1", "family-remnants-blank-ui-v1"].forEach(function (k) { try { var ss = JSON.parse(sessionStorage.getItem(k) || "null"); if (ss && ss.page && ss.page !== "tree") setTimeout(rushNow, 0); } catch (e) {} });
})();
