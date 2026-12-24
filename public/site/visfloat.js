/* Visibility on the phone tree (loaded by siteTag in src/worker.js, after treebar.js).
 * On narrow screens (max-width 900px) the "How much to show" block (older/younger generations, siblings and cousins, Reset) that
 * normally sits at the bottom of the side menu moves onto the tree window, bottom-left, above the zoom bar. It shows
 * as a small "Visibility" chip; a tap opens the steppers, and they fold back after a few seconds of no use or when the
 * tree is tapped. The Synced pill rides above it (var --vis-h). It is the same element as the menu's, so every handler,
 * id and saved setting stays shared; on wide screens, or when the tree isn't showing, it goes back to the side menu.
 * While open it hides the Key box so the two never overlap on a narrow screen. */
(function () {
  "use strict";
  var grp = document.querySelector(".side .grp.reach");
  var more = document.getElementById("moreD");
  if (!grp || !more || !document.getElementById("view") || !window.matchMedia) return;
  var mq = window.matchMedia("(max-width:900px)");
  var AFTER = 5000, timer = 0, open = false;
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };

  var css = document.createElement("style");
  css.setAttribute("data-keep", ""); css.id = "visflCSS";
  css.textContent = [
    ".vis-fl{position:absolute;left:10px;bottom:62px;z-index:7;display:flex;flex-direction:column-reverse;align-items:flex-start;gap:6px;max-width:calc(100% - 20px)}",
    ".vis-fl .vf-chip{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px 0 12px;border:1px solid var(--line);border-radius:17px;background:var(--card);color:var(--ink);font:600 12.5px/1 Inter,sans-serif;box-shadow:0 2px 8px rgb(16 24 40/.08);cursor:pointer}",
    ".vis-fl .vf-chip:hover{border-color:color-mix(in srgb,var(--fern) 45%,var(--line))}.vis-fl .vf-chip:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    ".vis-fl .vf-chip svg{flex:none;color:var(--mute);transition:transform .2s}.vis-fl.open .vf-chip svg{transform:rotate(180deg);color:var(--fern)}",
    ".vis-fl .grp.reach{display:none;width:min(292px,calc(100vw - 40px));margin:0;padding:6px 10px 8px;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 2px 10px rgb(16 24 40/.12)}",
    ".vis-fl.open .grp.reach{display:flex}",
    ".vis-fl .rhd span{display:none}.vis-fl .rhd{justify-content:flex-end;min-height:0}",
    ".vis-fl .rch{padding-left:2px}",
    "#stage:has(.vis-fl){--vis-h:34px}",
    "#stage:has(.vis-fl) .fr-sync{bottom:calc(62px + var(--vis-h,34px) + 8px)}",
    "#stage:has(.vis-fl.open) .legend{visibility:hidden}"
  ].join("\n");
  document.head.appendChild(css);

  var wrap = document.createElement("div");
  wrap.className = "vis-fl";
  var chip = document.createElement("button");
  chip.type = "button"; chip.className = "vf-chip"; chip.setAttribute("aria-expanded", "false");
  chip.setAttribute("aria-label", "Visibility");
  chip.innerHTML = '<span>How much to show</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  wrap.appendChild(chip);
  /* tapping inside must not start a tree drag or the tree's own tap handlers */
  wrap.addEventListener("pointerdown", function (e) { e.stopPropagation(); poke(); });
  wrap.addEventListener("input", poke);
  wrap.addEventListener("focusin", poke);
  chip.addEventListener("click", function () { set(!open); });

  function stage() { return document.getElementById("stage"); }
  function set(on) {
    open = !!on; clearTimeout(timer);
    wrap.classList.toggle("open", open);
    chip.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) poke();
    measure();
  }
  function poke() {
    if (!open) return;
    clearTimeout(timer);
    timer = setTimeout(function () {
      var a = document.activeElement;
      if (a && wrap.contains(a) && a.tagName === "INPUT") { poke(); return; } /* still typing */
      set(false);
    }, AFTER);
  }
  function measure() {
    var st = stage(); if (!st) return;
    st.style.setProperty("--vis-h", wrap.offsetHeight + "px");
  }
  function home() {
    if (grp.parentNode !== more.parentNode || grp.nextSibling !== more) more.parentNode.insertBefore(grp, more);
    if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
  }
  function sync() {
    var st = stage();
    if (!mq.matches || !st) { if (wrap.contains(grp) || wrap.parentNode) { home(); open = false; wrap.classList.remove("open"); } return; }
    if (wrap.parentNode !== st) { st.appendChild(wrap); }
    if (grp.parentNode !== wrap) wrap.appendChild(grp);
    measure();
  }
  /* tapping the tree (not the controls) folds it away */
  document.addEventListener("pointerdown", function (e) {
    if (!open || !e.target || !e.target.closest || e.target.closest(".vis-fl")) return;
    set(false);
  }, true);
  if (mq.addEventListener) mq.addEventListener("change", sync); else if (mq.addListener) mq.addListener(sync);
  var view = document.getElementById("view");
  new MutationObserver(function () {
    var st = stage();
    if (st && mq.matches && wrap.parentNode === st && grp.parentNode === wrap) return;
    if (!st && !wrap.parentNode) return;
    sync();
  }).observe(view, { childList: true, subtree: true });
  sync();
})();
