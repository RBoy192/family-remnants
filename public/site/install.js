/* "Install app": put Family Remnants on a phone's home screen or a computer's dock, like any other app.
 *
 * Loaded on tree pages and account pages (worker siteTag() and shell()). It:
 *  - registers the offline service worker (/sw.js) on every page, so the installed app opens with no signal;
 *  - keeps the browser's top bar (theme-color) the same colour as the page, in every light and dark theme;
 *  - un-hides any element with [data-install] when this browser can install the site, and opens the right
 *    install step when one is clicked: Chrome, Edge and [personal-removed]sung Internet show their own install box;
 *    iPhone and iPad (any browser), Safari on a Mac and Firefox on Android get a short how-to instead,
 *    because those browsers have no install button a page can press;
 *  - on phones, shows a one-time "Add Family Remnants to your home screen" card to signed-in people from
 *    their second visit to a tree, with Install and Not now. Not now hides it for good on that device.
 * Once installed (or when the page is opened as the installed app) all of it stays hidden.
 * Text is English; i18n.js translates it as it is drawn (keys in public/site/i18n/<code>.json).
 */
(function () {
  "use strict";
  var de = document.documentElement, ua = navigator.userAgent || "";
  var KEY = "family-archive-install"; // {n: tree visits, no: 1 after "Not now", done: 1 once installed}
  var st = {};
  try { st = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  // ---- offline service worker: tree pages already register it (share.js); this covers every other page ----
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }

  // ---- the browser bar takes the page's own background colour ----
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; document.head.appendChild(meta); }
  function rgb(c) { var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || ""); return m && (m[4] === undefined || +m[4] > 0) ? "#" + [m[1], m[2], m[3]].map(function (x) { return (+x).toString(16).padStart(2, "0"); }).join("") : ""; }
  function tint() {
    if (!document.body) return;
    var c = rgb(getComputedStyle(document.body).backgroundColor) || rgb(getComputedStyle(de).backgroundColor);
    if (c && meta.content !== c) meta.content = c;
  }
  var tq = 0;
  function tintSoon() { if (!tq) tq = requestAnimationFrame(function () { tq = 0; tint(); setTimeout(tint, 300); }); }
  function watchTint() {
    tint();
    var mo = new MutationObserver(tintSoon);
    mo.observe(de, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    mo.observe(document.body, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    if (window.matchMedia) { var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", tintSoon); }
  }

  // ---- can this browser install the site, and how? ----
  var standalone = (window.matchMedia && (matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: minimal-ui)").matches || matchMedia("(display-mode: window-controls-overlay)").matches)) || navigator.standalone === true;
  var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var macSafari = !ios && /Macintosh/.test(ua) && /Version\/(1[7-9]|[2-9]\d)/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);
  var androidFox = /Android/.test(ua) && /Firefox/.test(ua);
  var phone = ios || /Android|Mobi/.test(ua);
  var deferred = null; // Chrome/Edge/[personal-removed]sung: the browser's own install box, kept until a button asks for it
  var how = ios ? "ios" : macSafari ? "mac" : androidFox ? "fox" : "";

  function can() { return !standalone && (!!deferred || (!!how && !st.done)); }
  function mark() {
    de.classList.toggle("fr-can-install", can());
    if (can()) maybeNudge();
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); // our own button and card ask instead of the browser's banner
    deferred = e;
    mark();
  });
  window.addEventListener("appinstalled", function () {
    st.done = 1; keep(); deferred = null; closeBox(); mark();
  });

  function install() {
    if (deferred) {
      var d = deferred;
      deferred = null; // a prompt can be shown once
      d.prompt();
      (d.userChoice || Promise.resolve({})).then(function (r) { if (r && r.outcome === "accepted") { st.done = 1; keep(); } mark(); });
      closeBox();
      return;
    }
    if (how) showHow();
  }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest("[data-install]");
    if (!t) return;
    e.preventDefault();
    var acct = t.closest("details"); if (acct && acct.id === "acctD") acct.open = false;
    install();
  });

  // ---- the box: how-to steps, or the phone nudge ----
  var box = null, lastFocus = null;
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  var SHARE_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  function css() {
    if (document.getElementById("frInstCss")) return;
    var s = el("style", { id: "frInstCss" });
    s.textContent = ".fr-ins-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(10,12,20,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px}"
      + "@media (min-width:600px){.fr-ins-bg{align-items:center}}"
      + ".fr-ins{position:relative;width:100%;max-width:420px;background:var(--card,#fff);color:var(--ink,#1f2328);border:1px solid var(--frame,#b9ab8e);border-radius:10px;padding:24px 22px 20px;box-shadow:0 0 0 5px var(--paper,#f7f4ec),0 18px 50px rgba(0,0,0,.3);font:15px/1.5 Inter,system-ui,sans-serif;max-height:calc(100vh - 32px);overflow:auto}"
      + ".fr-ins.nudge{max-width:460px}"
      + ".fr-ins-top{display:flex;gap:14px;align-items:center;margin:0 0 10px}"
      + ".fr-ins-top img{width:52px;height:52px;border-radius:12px;flex:none}"
      + ".fr-ins h2{font:600 1.3rem/1.25 'Source Serif 4',Georgia,serif;margin:0}"
      + ".fr-ins p{margin:0 0 12px;color:var(--mute,var(--muted,#5b636e))}"
      + ".fr-ins ol{margin:4px 0 16px;padding:0;list-style:none;counter-reset:s}"
      + ".fr-ins li{counter-increment:s;position:relative;padding:0 0 10px 36px;min-height:26px}"
      + ".fr-ins li::before{content:counter(s);position:absolute;left:0;top:0;width:26px;height:26px;border-radius:50%;background:var(--fern,#2f5a46);color:var(--fernink,var(--fern-ink,#fff));font-weight:600;font-size:13px;display:grid;place-items:center}"
      + ".fr-ins li svg{vertical-align:-3px;margin:0 4px}.fr-ins-sub{display:block;font-size:13.5px;color:var(--mute,var(--muted,#5b636e))}"
      + ".fr-ins-acts{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}"
      + ".fr-ins-acts button{height:42px;padding:0 18px;border-radius:6px;font:600 15px Inter,system-ui,sans-serif;cursor:pointer;border:1px solid var(--line,#e4e7eb);background:transparent;color:var(--ink,#1f2328)}"
      + ".fr-ins-acts button.pri{border-color:transparent;background:var(--fern,#2f5a46);color:var(--fernink,var(--fern-ink,#fff))}"
      + ".fr-ins-x{position:absolute;top:8px;right:8px;width:36px;height:36px;border:0;background:transparent;color:var(--mute,var(--muted,#5b636e));font-size:22px;line-height:1;cursor:pointer;border-radius:6px}"
      + "[dir=rtl] .fr-ins-x{right:auto;left:8px}[dir=rtl] .fr-ins li{padding:0 36px 10px 0}[dir=rtl] .fr-ins li::before{left:auto;right:0}"
      + "html:not(.fr-can-install) [data-install]{display:none!important}";
    document.head.appendChild(s);
  }
  function closeBox() {
    if (!box) return;
    box.remove(); box = null;
    document.removeEventListener("keydown", onKey, true);
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {}
  }
  function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); closeBox(); } }
  function open(card) {
    closeBox(); css();
    lastFocus = document.activeElement;
    card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true");
    card.insertBefore(el("button", { type: "button", class: "fr-ins-x", "aria-label": "Close", title: "Close", text: "×" }), card.firstChild).onclick = closeBox;
    box = el("div", { class: "fr-ins-bg" }, [card]);
    box.addEventListener("click", function (e) { if (e.target === box) closeBox(); });
    document.body.appendChild(box);
    document.addEventListener("keydown", onKey, true);
    var f = card.querySelector(".pri") || card.querySelector("button"); if (f) f.focus();
  }
  function head(title) {
    var h = el("h2", { id: "frInsH", text: title });
    return el("div", { class: "fr-ins-top" }, [el("img", { src: "/apple-touch-icon.png", alt: "" }), h]);
  }
  function showHow() {
    var steps = how === "ios"
      ? [el("li", {}, [el("span", { text: "Tap the Share button" }), (function () { var i = el("span"); i.innerHTML = SHARE_SVG; return i; })(), el("span", { class: "fr-ins-sub", text: "On newer iPhones and iPads it's inside the ⋯ menu." })]),
         el("li", { text: "Tap Add to Home Screen. You may need to scroll down or tap View More first." }),
         el("li", { text: "Tap Add. Family Remnants is now on your home screen." })]
      : how === "mac"
      ? [el("li", { text: "In the menu bar, choose File, then Add to Dock." }),
         el("li", { text: "Click Add. Family Remnants is now in your Dock." })]
      : [el("li", { text: "Open the browser menu (⋮)." }),
         el("li", { text: "Tap Install or Add to Home screen." })];
    var card = el("div", { class: "fr-ins", "aria-labelledby": "frInsH" }, [
      head("Install Family Remnants"),
      el("p", { text: "Keep your family tree on your home screen. It opens full screen like any other app, and trees you've opened still work with no signal." }),
      el("ol", {}, steps),
      el("div", { class: "fr-ins-acts" }, [el("button", { type: "button", class: "pri", text: "Got it" })])
    ]);
    card.querySelector(".fr-ins-acts .pri").onclick = closeBox;
    open(card);
  }

  // one gentle nudge on phones: signed in, on a tree page, from the second visit, never again after Not now
  var nudged = false;
  function maybeNudge() {
    var S = window.__SITE || {};
    if (nudged || !phone || st.no || !can() || !S.user || !/^\/(t|s)\//.test(location.pathname) || (st.n || 0) < 2) return;
    nudged = true;
    setTimeout(function () {
      if (!can() || box || document.querySelector("dialog[open], .modal.open, .fr-modal")) return;
      var card = el("div", { class: "fr-ins nudge", "aria-labelledby": "frInsH" }, [
        head("Add Family Remnants to your home screen"),
        el("p", { text: "One tap to open your tree, full screen, even with no signal." }),
        el("div", { class: "fr-ins-acts" }, [el("button", { type: "button", class: "no", text: "Not now" }), el("button", { type: "button", class: "pri", text: "Install" })])
      ]);
      card.querySelector(".no").onclick = function () { st.no = 1; keep(); closeBox(); };
      card.querySelector(".pri").onclick = function () { st.no = 1; keep(); install(); };
      open(card);
    }, 4000);
  }

  function start() {
    css();
    watchTint();
    if (standalone) { st.done = 1; keep(); }
    if (/^\/(t|s)\//.test(location.pathname)) { st.n = (st.n || 0) + 1; keep(); }
    mark();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.__frInstall = { can: can, open: install };
})();
