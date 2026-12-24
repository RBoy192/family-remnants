/* Easy mode (Settings > Appearance, and offered once on phones): one switch for a simpler site.
 * It builds on what Settings already has instead of adding a second set of controls:
 *   - turns on Large print and High contrast (Settings > Accessibility: #a11yL, #a11yH), so text, buttons and menus get bigger and firmer
 *   - hides the advanced items in the side menu through the same tick list as Settings > General > Side menu (window.__frPrefs.sideHide)
 *   - html.easy (CSS below): bigger tap targets, and the Present, Saved views and Years buttons leave the tree bar
 *   - a few side menu labels say it in plainer words
 * Turning it off puts back what the person had before (their own Large print, contrast and side menu ticks), kept in
 * "family-archive-easy-prev". Key "family-archive-easy" = "1" while on (this device only, like UI size). The on-phones offer is
 * asked once ("family-archive-easy-asked"). New text here stays English until the next translation batch.
 */
(function () {
  "use strict";
  if (window.__frEasy) return;
  var KEY = "family-archive-easy", PREV = "family-archive-easy-prev", ASKED = "family-archive-easy-asked";
  var R = document.documentElement;
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var $ = function (id) { return document.getElementById(id); };
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var put = function (k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  var isOn = function () { return get(KEY) === "1"; };

  /* what Easy mode hides from the side menu (keys of the Side menu list in prefs.js). Share, Households, Timeline, Files, Import or export, Print and History stay. */
  var HIDE = ["p:gaps", "p:stats", "p:fan", "d:extrasD", "p:map", "p:interview", "p:research", "p:all", "i:relB", "i:ldB", "i:pasteB", "i:scanB", "i:lockB", "i:vaultB", "i:verB", "i:dupB", "i:bulkB", "i:cuB", "i:bkB", "g:reach"];
  /* plainer words for a few side menu items: [element id, easy label] */
  var WORDS = [["xB", "Save or bring in a tree"], ["repB", "Print"], ["histB", "Undo and earlier versions"]];

  var css = document.createElement("style");
  css.id = "frEasyCSS";
  css.textContent =
    "html.easy .side .nav,html.easy .side summary.nav{min-height:48px}" +
    "html.easy .btn,html.easy .seg button,html.easy .zb,html.easy .tb-pill,html.easy .ctx button,html.easy .fr-box .btn{min-height:48px}" +
    "html.easy .zb{min-width:48px}" +
    "html.easy input[type=text],html.easy input[type=search],html.easy input[type=email],html.easy input[type=password],html.easy select,html.easy textarea{min-height:46px}" +
    "html.easy .tb-pill{height:48px;border-radius:24px}html.easy #tbIn{top:16px}html.easy #tbEv{top:74px}html.easy #apBtn{height:48px;border-radius:24px;top:132px;font-size:15px;padding:0 18px 0 14px}" +
    "@media(max-width:900px){html.easy #tbIn{top:10px}html.easy #tbEv{top:68px}}" +
    "html.easy #stage:has(#tbPr) .hint{left:320px}" +
    "html.easy #pmB,html.easy #vtB,html.easy #tsB,html.easy #frShE{display:none!important}" +
    ".fr-easyq{position:fixed;left:12px;right:12px;bottom:84px;z-index:96;max-width:440px;margin:0 auto;background:var(--card);color:var(--ink);border:1px solid var(--frame,var(--line));border-radius:16px;padding:16px;box-shadow:0 10px 34px rgba(0,0,0,.22);font:16px/1.4 Inter,system-ui,sans-serif}" +
    ".fr-easyq b{display:block;font:600 19px/1.3 'Source Serif 4',Georgia,serif;margin-bottom:6px}" +
    ".fr-easyq p{margin:0 0 12px;color:var(--mute)}" +
    ".fr-easyq .acts{display:flex;gap:10px;flex-wrap:wrap}" +
    ".fr-easyq .btn{min-height:48px;font-size:16px;flex:1 1 auto}";
  document.head.appendChild(css);
  if (isOn()) R.classList.add("easy");

  function setCk(id, on) {
    var el = $(id); if (!el || el.checked === on) return;
    el.checked = on; el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function words(on) {
    var en = !R.lang || /^en/i.test(R.lang);
    WORDS.forEach(function (w) {
      var b = $(w[0]); if (!b) return;
      var tn = null; for (var i = b.childNodes.length - 1; i >= 0; i--) if (b.childNodes[i].nodeType === 3 && b.childNodes[i].nodeValue.trim()) { tn = b.childNodes[i]; break; }
      if (!tn) return;
      if (on && en && !b.dataset.easyOld) { b.dataset.easyOld = tn.nodeValue; tn.nodeValue = T(w[1]); }
      else if (!on && b.dataset.easyOld) { tn.nodeValue = b.dataset.easyOld; delete b.dataset.easyOld; }
    });
  }
  function set(on) {
    var P = window.__frPrefs;
    if (on) {
      var prev = { lp: $("a11yL") && $("a11yL").checked ? 1 : 0, hc: $("a11yH") && $("a11yH").checked ? 1 : 0, hide: P && P.sideHide ? P.sideHide() : [] };
      put(PREV, JSON.stringify(prev)); put(KEY, "1");
      setCk("a11yL", true); setCk("a11yH", true);
      if (P && P.sideHide) { var h = P.sideHide(); HIDE.forEach(function (k) { if (h.indexOf(k) < 0) h.push(k); }); P.sideHide(h); }
      R.classList.add("easy");
    } else {
      var p = {}; try { p = JSON.parse(get(PREV) || "{}") || {}; } catch (e) { p = {}; }
      put(KEY, null); put(PREV, null); R.classList.remove("easy");
      setCk("a11yL", !!p.lp); setCk("a11yH", !!p.hc);
      if (P && P.sideHide) P.sideHide(Array.isArray(p.hide) ? p.hide : []);
    }
    words(on);
    var ck = $("pfEasy"); if (ck && ck.checked !== on) ck.checked = on;
  }
  window.__frEasy = { on: isOn, set: set };

  /* ---------- the Settings switch (top of Appearance) ---------- */
  function section() {
    return '<section data-pfs="easy"><div class="sth">' + esc(T("Make it simpler")) + "</div>" +
      '<label class="stp" style="cursor:pointer"><div>' + esc(T("Easy mode")) + "<small>" +
      esc(T("Bigger buttons and text, higher contrast, and only the everyday tools in the side menu. Turn it off to put back what you had. You can still find everything with the search box (Ctrl or Cmd + K).")) +
      '</small></div><input type="checkbox" id="pfEasy" class="stc"' + (isOn() ? " checked" : "") + "></label></section>";
  }
  function build() {
    var panel = $("setp-look"); if (!panel || panel.querySelector('[data-pfs="easy"]')) return;
    panel.insertAdjacentHTML("afterbegin", section());
  }
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "pfEasy") set(e.target.checked); });

  /* ---------- offered once on phones ---------- */
  function offer() {
    if (get(KEY) !== null || get(ASKED) || document.querySelector(".fr-easyq")) return;
    var m = $("modal"); if (m && m.classList.contains("open")) return setTimeout(offer, 4000);
    if (document.querySelector(".tourc, .fr-modal.open, .pt-tips, #toast.show")) return setTimeout(offer, 4000);
    var card = document.createElement("div");
    card.className = "fr-easyq"; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", T("Easy mode"));
    card.innerHTML = "<b>" + esc(T("Want it simpler?")) + "</b><p>" + esc(T("Easy mode uses bigger buttons and text and hides the advanced tools. You can change it any time in Settings.")) +
      '</p><div class="acts"><button type="button" class="btn pri" data-e="on">' + esc(T("Turn on Easy mode")) + '</button><button type="button" class="btn" data-e="no">' + esc(T("No thanks")) + "</button></div>";
    card.addEventListener("click", function (e) {
      var b = e.target.closest("[data-e]"); if (!b) return;
      put(ASKED, "1"); card.remove(); if (b.dataset.e === "on") set(true);
    });
    document.body.appendChild(card);
  }

  function ready(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  ready(function () {
    build(); words(isOn());
    /* a tick in Settings > General > Side menu or a label that was rebuilt: keep the plain words */
    if (isOn() && window.MutationObserver) { var s = document.querySelector(".side"); if (s) new MutationObserver(function () { words(true); }).observe(s, { childList: true, subtree: true }); }
    var phone = window.matchMedia && matchMedia("(max-width:700px) and (pointer:coarse)").matches;
    if (phone && document.querySelector(".side") && window.__SITE && window.__SITE.mode !== "view") setTimeout(offer, 9000);
  });
})();
