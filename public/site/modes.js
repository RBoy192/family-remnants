/* Search highlights, present mode and the kids view for familyremnants.com tree pages (loaded by siteTag in src/worker.js):
 *  - Search highlights: while a name is typed in the side search, the people it matches light up on the tree and the
 *    rest fade back. A small bar says how many are on the tree and steps through them ("Next").
 *  - Present mode: "Present" in the tree head (or T). Full screen, no menus, and a slow tour of the people drawn on the
 *    tree: the whole tree first, then one person at a time with a caption. For showing the family on a TV.
 *    Space pauses, arrow keys / Page Up / Page Down step, Home shows the whole tree, Esc ends. Clicking a card opens or
 *    closes its branch as on the normal tree; the tour pauses on that person (Play carries on).
 *  - Kids view: a "Kids view" page. A child picks who they are, then explores with big picture cards and words a child
 *    uses ("Your grandma", "Your cousin"). Read aloud uses the browser's own voice.
 * Works on the tree as drawn (#world) and on window.__fr, so no layout code changes.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view")) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var SITE = window.__SITE || {};
  var TREE = SITE.base || location.pathname || "local";
  var KK = "family-archive-kids:" + TREE, SPK = "family-archive-present-speed";
  var rd = function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  var wr = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  var RM = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var yr = function (s) { return (String(s || "").match(/\d{4}/) || [])[0] || ""; };
  var real = function (id) { var p = F.P.get(id); return p && !p.u && !p.c ? p : null; };
  var firstName = function (p) { return F.label(p).split(/\s+/)[0]; };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "modesCSS";
  css.textContent = [
    /* search highlights: a warm highlighter, everyone else fades back */
    "html #world .box.sh-hit:not(.on){background:color-mix(in srgb,light-dark(#f2b84b,#d9a24a) 30%,var(--card))!important;outline:3px solid light-dark(#d99a2b,#e6b25a);outline-offset:-3px}",
    "#world .box.sh-hit{animation:shglow .9s ease 1}",
    "@keyframes shglow{0%{filter:brightness(1)}35%{filter:brightness(1.18) saturate(1.3)}100%{filter:none}}",
    "#world.sh-on .box:not(.sh-hit):not(.on):not(.ghost){opacity:.32}#world.sh-on svg.links{opacity:.45}",
    "#world.sh-on .box,#world.sh-on svg.links{transition:opacity .2s}",
    ".sh-pill{position:absolute;left:50%;top:84px;transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:10px;max-width:calc(100% - 32px);padding:5px 5px 5px 14px;border:1px solid light-dark(#d99a2b,#e6b25a);border-radius:20px;background:var(--card);box-shadow:0 6px 18px rgb(16 24 40/.12);font-size:13px;white-space:nowrap}",
    ".sh-pill.low{top:128px}.sh-pill span{color:var(--mute)}.sh-pill b{font-weight:600;color:var(--ink)}",
    ".sh-pill button{height:28px;padding:0 12px;border-radius:14px;border:0;background:var(--fern);color:var(--fernink);cursor:pointer;font-size:12.5px;font-weight:500}",
    ".sh-pill button.ghost{background:none;color:var(--mute);padding:0 8px;font-size:16px;line-height:1}",
    "@media(max-width:900px){.sh-pill{top:58px;font-size:12px}.sh-pill.low{top:100px}}",
    /* present mode */
    "#pmB svg,#kdB svg{flex:none}@media(max-width:600px){#pmB{width:40px;padding:0}#pmB span{display:none}}",
    "html.fr-pm,html.fr-pm body{overflow:hidden}",
    "html.fr-pm #stage{position:fixed!important;inset:0!important;width:auto!important;height:auto!important;margin:0!important;border:0!important;border-radius:0!important;z-index:88!important;cursor:default}",
    "html.fr-pm #stage .hint,html.fr-pm #stage .legend,html.fr-pm #stage .mm,html.fr-pm #stage .homeb,html.fr-pm #stage .fr-sync,html.fr-pm #stage .tb-pill,html.fr-pm #stage .fr-live,html.fr-pm #stage .vt-pill,html.fr-pm #stage .sh-pill,html.fr-pm #qa,html.fr-pm #qa2,html.fr-pm .drawer,html.fr-pm .dtab,html.fr-pm .stab,html.fr-pm .toast,html.fr-pm #ctx{display:none!important}",
    "html.fr-pm #world .box.add,html.fr-pm .sv-x,html.fr-pm .sv-tag,html.fr-pm .ch-sv,html.fr-pm .ld-svg,html.fr-pm .ch-card .acts,html.fr-pm [data-chmore],html.fr-pm .ptab,html.fr-pm .pt-plus,html.fr-pm .pt-sheet,html.fr-pm .pt-scrim,html.fr-pm #pvB,html.fr-pm .pt-view,html.fr-pm .pt-crumbs,html.fr-pm .pt-rel,html.fr-pm .pt-mini,html.fr-pm .p2-me,html.fr-pm .p2-story,html.fr-pm .pt-resume,html.fr-pm .pt-draftnote,html.fr-pm .vis-fl,html.fr-pm .ld-pop{display:none!important}",
    "html.fr-pm.pm-idle,html.fr-pm.pm-idle *{cursor:none!important}",
    "html.fr-pm #stage .zoom{z-index:91}",
    "html.fr-pm #world .box{cursor:pointer}",
    "html.fr-pm #world .box.pm-cur{outline:3px solid var(--fern);outline-offset:-3px;filter:drop-shadow(0 0 14px color-mix(in srgb,var(--fern) 55%,transparent))}",
    "html.fr-pm #world .box:not(.pm-cur){transition:opacity .6s}html.fr-pm #world.pm-one .box:not(.pm-cur):not(.ghost){opacity:.55}",
    ".pm-cap{position:fixed;left:clamp(16px,3vw,48px);bottom:clamp(16px,4vh,48px);z-index:89;display:flex;align-items:center;gap:clamp(14px,1.6vw,26px);max-width:min(760px,calc(100vw - 32px));padding:clamp(14px,1.6vw,24px) clamp(18px,2vw,32px);background:color-mix(in srgb,var(--card) 94%,transparent);border:1px solid var(--frame);border-radius:18px;box-shadow:0 18px 50px rgb(16 24 40/.22);transition:opacity .5s,transform .5s;pointer-events:none}",
    ".pm-cap.off{opacity:0;transform:translateY(12px)}",
    ".pm-cap .pm-ph{flex:none;width:clamp(64px,7vw,120px);height:clamp(64px,7vw,120px);border-radius:50%;display:flex;align-items:center;justify-content:center;font:400 clamp(26px,3vw,46px) 'Source Serif 4',Georgia,serif;background-size:cover;background-position:center;box-shadow:0 0 0 2px var(--frame)}",
    ".pm-cap h2{margin:0;font:600 clamp(26px,3.2vw,52px)/1.1 'Source Serif 4',Georgia,serif;color:var(--ink)}",
    ".pm-cap p{margin:6px 0 0;font-size:clamp(15px,1.4vw,22px);color:var(--mute);line-height:1.35}",
    ".pm-cap p.pm-rel{color:var(--fern);font-weight:500}",
    ".pm-bar{position:fixed;right:clamp(16px,3vw,48px);bottom:clamp(16px,4vh,48px);z-index:90;display:flex;align-items:center;gap:4px;padding:5px;background:color-mix(in srgb,var(--card) 95%,transparent);border:1px solid var(--line);border-radius:999px;box-shadow:0 10px 30px rgb(16 24 40/.18);transition:opacity .4s,transform .4s;font-size:13px}",
    "html.pm-idle .pm-bar{opacity:0;transform:translateY(12px);pointer-events:none}",
    ".pm-bar button{height:36px;min-width:36px;padding:0 12px;border:0;border-radius:18px;background:none;color:var(--ink);cursor:pointer;font:500 13px Inter,system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}",
    ".pm-bar button:hover{background:color-mix(in srgb,var(--fern) 12%,transparent)}.pm-bar button.pri{background:var(--fern);color:var(--fernink)}",
    ".pm-bar .pm-n{padding:0 10px;color:var(--mute);white-space:nowrap;font-variant-numeric:tabular-nums}",
    ".pm-bar .pm-sep{width:1px;height:22px;background:var(--line);margin:0 2px}",
    /* tour buttons sit in one group so they can step aside when a chart layout is showing (the tour frames boxes only) */
    ".pm-tour{display:contents}html.pm-chart .pm-tour,html.pm-chart .pm-visb,html.pm-chart #pmCap,html.pm-chart #stage .zoom{display:none!important}",
    ".pm-bar button[aria-expanded=true]{background:color-mix(in srgb,var(--fern) 14%,transparent);color:var(--fern)}",
    ".pm-vis{position:fixed;right:clamp(16px,3vw,48px);bottom:calc(clamp(16px,4vh,48px) + 58px);z-index:90;width:min(330px,calc(100vw - 32px));padding:10px 14px 12px;background:color-mix(in srgb,var(--card) 96%,transparent);border:1px solid var(--line);border-radius:16px;box-shadow:0 14px 40px rgb(16 24 40/.22)}",
    ".pm-vis[hidden]{display:none}.pm-vis .grp.reach{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;border:0;background:none}",
    ".pm-vis .rhd{display:flex;align-items:center;justify-content:space-between;margin:0 0 2px}",
    "@media(max-width:700px){.pm-bar .pm-t{display:none}.pm-bar{gap:0;left:50%;right:auto;transform:translateX(-50%);top:auto;bottom:12px;max-width:calc(100vw - 16px)}html.pm-idle .pm-bar{transform:translate(-50%,12px)}.pm-vis{right:8px;left:8px;width:auto;bottom:66px}.pm-cap{bottom:70px;left:8px;max-width:calc(100vw - 16px)}html.fr-pm #stage .zoom{bottom:76px}}",
    /* kids view */
    ".kd{max-width:1180px;margin:0 auto;padding:4px 4px 40px;--kr:22px}",
    ".kd-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 18px}",
    ".kd-top h1{flex:1 0 100%;margin:4px 0 6px;padding-inline-end:110px;font:600 30px/1.15 'Source Serif 4',Georgia,serif}",
    ".kd-top .btn{height:44px;border-radius:22px;font-size:14.5px}",
    ".kd-hero{display:grid;grid-template-columns:auto 1fr;gap:clamp(18px,3vw,40px);align-items:center;padding:clamp(18px,3vw,34px);background:color-mix(in srgb,var(--kt) 9%,var(--card));border:2px solid color-mix(in srgb,var(--kt) 45%,transparent);border-radius:calc(var(--kr) + 8px);box-shadow:0 10px 30px rgb(16 24 40/.07)}",
    ".kd-anim{animation:kdin .45s cubic-bezier(.2,.7,.2,1)}@keyframes kdin{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:none}}",
    "@media(prefers-reduced-motion:reduce){.kd-anim{animation:none}}",
    ".kd-ph{width:var(--ks,96px);height:var(--ks,96px);flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--kt) 22%,var(--card));color:var(--kt);font:500 calc(var(--ks,96px) * .38) 'Source Serif 4',Georgia,serif;background-size:cover;background-position:center;background-repeat:no-repeat;box-shadow:0 0 0 4px var(--card),0 0 0 7px color-mix(in srgb,var(--kt) 60%,transparent)}",
    ".kd-hero .kd-ph{--ks:clamp(130px,18vw,200px)}",
    ".kd-rel{display:inline-block;margin:0 0 8px;padding:6px 16px;border-radius:999px;background:var(--kt);color:var(--card);font:600 clamp(16px,1.8vw,20px) Inter,system-ui,sans-serif}",
    ".kd-hero h2{margin:0 0 12px;font:600 clamp(32px,4.6vw,54px)/1.08 'Source Serif 4',Georgia,serif;color:var(--ink);overflow-wrap:anywhere}",
    ".kd-facts{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:10px}",
    ".kd-facts li{display:flex;align-items:center;gap:8px;padding:9px 15px;border-radius:16px;background:var(--card);border:1px solid var(--line);font-size:clamp(15px,1.5vw,18px);line-height:1.3}",
    ".kd-facts li svg{flex:none;color:var(--kt)}",
    ".kd-grp{margin:30px 0 0}.kd-grp h3{margin:0 0 12px;font:600 22px 'Source Serif 4',Georgia,serif;color:var(--ink)}",
    ".kd-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:14px}",
    ".kd-card{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px 12px 16px;border:2px solid color-mix(in srgb,var(--kt) 35%,var(--line));border-radius:var(--kr);background:var(--card);color:var(--ink);cursor:pointer;text-align:center;font:inherit;transition:transform .15s,box-shadow .15s,border-color .15s}",
    ".kd-card:hover{transform:translateY(-3px);box-shadow:0 10px 24px rgb(16 24 40/.12);border-color:var(--kt)}.kd-card:active{transform:scale(.98)}",
    ".kd-card:focus-visible{outline:3px solid var(--fern);outline-offset:3px}",
    ".kd-card b{font:600 20px/1.15 'Source Serif 4',Georgia,serif;overflow-wrap:anywhere}",
    ".kd-card small{display:block;font-size:14px;color:var(--kt);font-weight:600;line-height:1.25}",
    ".kd-card .kd-ph{--ks:92px}",
    ".kd-pick .kd-row{grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}",
    ".kd-pick p.kd-help{font-size:17px;color:var(--mute);margin:0 0 18px;max-width:640px;line-height:1.45}",
    ".kd-find{position:relative;max-width:420px;margin:24px 0 0}",
    ".kd-find input{width:100%;height:52px;border:2px solid var(--line);border-radius:26px;padding:0 20px;background:var(--card);color:var(--ink);font:inherit;font-size:17px}",
    ".kd-find input:focus{border-color:var(--fern);outline:0}",
    ".kd-res{display:flex;flex-direction:column;gap:6px;margin-top:8px}",
    ".kd-res button{display:flex;align-items:center;gap:12px;padding:8px 14px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);cursor:pointer;font:600 17px 'Source Serif 4',Georgia,serif;text-align:left}",
    ".kd-res button .kd-ph{--ks:40px;box-shadow:none}.kd-res button:hover{border-color:var(--fern)}",
    ".kd-empty{color:var(--mute);font-size:16px}",
    "html.kd-fs .side,html.kd-fs .stab,html.kd-fs .dtab,html.kd-fs .drawer{display:none!important}",
    "@media(max-width:700px){.kd-hero{grid-template-columns:1fr;justify-items:center;text-align:center}.kd-facts{justify-content:center}.kd-top h1{font-size:24px;padding-inline-end:0}.kd-top .btn{height:38px;padding:0 14px;font-size:13.5px}.kd-row{grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}.kd-card .kd-ph{--ks:76px}}"
  ].join("\n");
  document.head.appendChild(css);

  var ICON = {
    tv: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    prev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
    next: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>',
    pause: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
    all: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    kids: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>',
    cake: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V12h16v9M2 21h20M7 12V9M12 12V9M17 12V9M7 5.5V6M12 5.5V6M17 5.5V6"/></svg>',
    pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    heart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6.2-8 11-8 11z"/></svg>',
    kidsS: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M2.5 20a5.5 5.5 0 0 1 11 0M13.5 20a4 4 0 0 1 8 0"/></svg>',
    star: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
    leaf: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19l7-7"/></svg>'
  };

  /* ---------- a person's picture: their own photo, else their face in a tagged photo, else initials ---------- */
  function photoStyle(id) {
    var p = F.P.get(id);
    if (!p) return "";
    var d = (p.docs || []).find(function (x) { return F.fileImg(x) && !x.gs && !x.sr && !(Array.isArray(x.tg) && x.tg.length > 1); });
    if (d) return "background-image:url(&quot;" + esc(F.fileUrl(d)) + "&quot;)";
    var hit = null;
    F.state.people.some(function (q) {
      return (q.docs || []).some(function (x) {
        if (!F.fileImg(x) || !Array.isArray(x.tg)) return false;
        var t = x.tg.find(function (t) { return t.p === id; });
        if (t) hit = { u: F.fileUrl(x), t: t };
        return !!t;
      });
    });
    if (!hit) return "";
    var t = hit.t, w = Math.max(t.w, 0.02), h = Math.max(t.h, 0.02);
    var bx = w >= 1 ? 0 : t.x / (1 - w) * 100, by = h >= 1 ? 0 : t.y / (1 - h) * 100;
    return "background-image:url(&quot;" + esc(hit.u) + "&quot;);background-size:" + (100 / w).toFixed(1) + "% " + (100 / h).toFixed(1) + "%;background-position:" + bx.toFixed(1) + "% " + by.toFixed(1) + "%";
  }
  function initials(p) { return F.label(p).split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join(""); }
  function face(id, cls) {
    var p = F.P.get(id), st = photoStyle(id);
    return '<span class="' + (cls || "kd-ph") + '" style="' + st + '" aria-hidden="true">' + (st ? "" : '<span data-i18n-skip>' + esc(initials(p)) + "</span>") + "</span>";
  }

  /* ======================================================================
   * 1. Search highlights
   * ====================================================================== */
  var sh = { t: "", P: null, ids: null, i: -1 };
  function shIds(t) {
    if (sh.t === t && sh.P === F.P && sh.ids) return sh.ids;
    var ids = new Set();
    try { F.findPeople(t).forEach(function (p) { ids.add(p.id); }); } catch (e) {}
    sh = { t: t, P: F.P, ids: ids, i: -1 };
    return ids;
  }
  function shOnTree() {
    var w = $("world"), seen = new Set(), out = [];
    if (!w) return out;
    w.querySelectorAll(".box.sh-hit[data-id]:not(.ghost)").forEach(function (b) { if (!seen.has(b.dataset.id)) { seen.add(b.dataset.id); out.push(b); } });
    out.sort(function (a, b) { return (parseFloat(a.style.top) || 0) - (parseFloat(b.style.top) || 0) || (parseFloat(a.style.left) || 0) - (parseFloat(b.style.left) || 0); });
    return out;
  }
  function paintSearch() {
    var w = $("world"), q = $("q");
    if (!w) return;
    var t = q && F.ui.page === "tree" && !pm.on ? q.value.trim() : "";
    var ids = t ? shIds(t) : null, n = 0;
    w.querySelectorAll(".box[data-id]:not(.ghost)").forEach(function (b) {
      var hit = !!(ids && ids.has(b.dataset.id));
      if (hit) n++;
      if (b.classList.contains("sh-hit") !== hit) b.classList.toggle("sh-hit", hit);
    });
    w.classList.toggle("sh-on", n > 0);
    var st = $("stage"), pill = st && st.querySelector(".sh-pill");
    if (!t || !st) { if (pill) pill.remove(); if (!t) sh.t = ""; return; }
    var total = ids.size, on = shOnTree().length;
    if (!pill) {
      pill = document.createElement("div");
      pill.className = "sh-pill";
      pill.setAttribute("role", "status");
      pill.setAttribute("aria-live", "polite");
      st.appendChild(pill);
    }
    pill.classList.toggle("low", !!st.querySelector(".vt-pill"));
    var key = total + "|" + on;
    if (pill.dataset.k === key) return;
    pill.dataset.k = key;
    var msg = !total ? "No matches" : !on ? (total === 1 ? "1 match, not on the tree right now" : total + " matches, none on the tree right now")
      : on === total ? (on === 1 ? "1 match on the tree" : on + " matches on the tree") : on + " of " + total + " matches on the tree";
    pill.innerHTML = "<span>" + esc(msg) + "</span>" + (on ? '<button type="button" data-shnext="1">Next</button>' : "") +
      '<button type="button" class="ghost" data-shclear="1" aria-label="Clear search" title="Clear search">&times;</button>';
  }
  function shNext() {
    var bs = shOnTree();
    if (!bs.length) return;
    sh.i = (sh.i + 1) % bs.length;
    F.panTo(bs[sh.i].dataset.id);
  }
  function shClear() {
    var q = $("q"), h = $("hits");
    if (q) q.value = "";
    if (h) h.classList.remove("open");
    sh.t = "";
    soon();
  }

  /* ======================================================================
   * 2. Present mode
   * ====================================================================== */
  var pm = { on: false, i: -1, play: true, timer: 0, idle: 0, lock: null, fs: false, list: [] };
  var SPEEDS = [["slow", "Slow", 11000], ["normal", "Normal", 7000], ["fast", "Fast", 4000]];
  function speed() { var s = rd(SPK, "normal"); return SPEEDS.find(function (x) { return x[0] === s; }) || SPEEDS[1]; }
  function addPresentButton() {
    if (F.ui.page !== "tree") return;
    var col = document.querySelector("#view .chips.tcol");
    if (!col || $("pmB")) return;
    var b = document.createElement("button");
    b.className = "btn";
    b.id = "pmB";
    b.type = "button";
    b.title = "Show the tree full screen, one person at a time, for a TV";
    b.innerHTML = ICON.tv + "<span>Present</span>";
    var vt = $("vtB");
    if (vt && vt.parentNode === col) col.insertBefore(b, vt); else col.appendChild(b);
  }
  function pmPeople() {
    var w = $("world"), seen = new Set(), out = [];
    if (!w) return out;
    w.querySelectorAll(".box[data-id]:not(.ghost):not(.add)").forEach(function (b) {
      var id = b.dataset.id;
      if (seen.has(id) || !real(id)) return;
      seen.add(id);
      out.push({ id: id, x: parseFloat(b.style.left) || 0, y: parseFloat(b.style.top) || 0, w: parseFloat(b.style.width) || b.offsetWidth, h: parseFloat(b.style.height) || b.offsetHeight });
    });
    out.sort(function (a, b) { return Math.round(a.y / 20) - Math.round(b.y / 20) || a.x - b.x; });
    return out;
  }
  function pmBounds() {
    var w = $("world"), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    if (!w) return null;
    w.querySelectorAll(".box:not(.ghost)").forEach(function (b) {
      var x = parseFloat(b.style.left) || 0, y = parseFloat(b.style.top) || 0, ww = parseFloat(b.style.width) || b.offsetWidth, hh = parseFloat(b.style.height) || b.offsetHeight;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + ww); y1 = Math.max(y1, y + hh);
    });
    return x0 < Infinity ? { x0: x0, y0: y0, x1: x1, y1: y1 } : null;
  }
  function camTo(cx, cy, z, fy) {
    var st = $("stage"), w = $("world"), cam = F.cam;
    if (!st || !w || !cam) return;
    var W = st.clientWidth, H = st.clientHeight;
    cam.z = z; cam.x = W / 2 - cx * z; cam.y = H * fy - cy * z;
    F.applyCam(true);
    if (!RM()) w.style.transition = "transform 1.6s cubic-bezier(.45,.05,.25,1)";
  }
  function pmShow() {
    var st = $("stage"), w = $("world");
    if (!pm.on || !st || !w) return;
    pm.list = pmPeople();
    if (pm.i >= pm.list.length) pm.i = pm.list.length ? 0 : -1;
    var W = st.clientWidth, H = st.clientHeight, cap = $("pmCap");
    w.querySelectorAll(".pm-cur").forEach(function (b) { b.classList.remove("pm-cur"); });
    if (pm.i < 0) {
      var B = pmBounds();
      w.classList.remove("pm-one");
      if (B) {
        var z = Math.min(1.4, Math.max(0.05, Math.min((W - 80) / Math.max(1, B.x1 - B.x0), (H - 150) / Math.max(1, B.y1 - B.y0))));
        camTo((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, z, 0.52);
      }
      if (cap) cap.classList.add("off");
    } else {
      var it = pm.list[pm.i], p = F.P.get(it.id);
      var z2 = Math.max(0.7, Math.min(1.7, Math.min(W / 1150, H / 700)));
      camTo(it.x + it.w / 2, it.y + it.h / 2, z2, 0.4);
      w.querySelectorAll('.box[data-id="' + CSS.escape(it.id) + '"]:not(.ghost)').forEach(function (b) { b.classList.add("pm-cur"); });
      w.classList.add("pm-one");
      if (cap) {
        cap.classList.add("off");
        clearTimeout(pm.capT);
        pm.capT = setTimeout(function () {
          if (!pm.on) return;
          var b = yr(p.b), d = yr(p.dd), dates = b && (d || p.d) ? b + " – " + (d || "?") : b ? "Born " + b : d ? "Died " + d : "";
          var rel = "";
          try { rel = F.relTo(it.id); } catch (e) {}
          var tone = p.sd === "s" ? "var(--sblue)" : p.sd === "z" ? "var(--zochre)" : "var(--fern)";
          cap.innerHTML = face(it.id, "pm-ph").replace('class="pm-ph" style="', 'class="pm-ph" style="background-color:color-mix(in srgb,' + tone + ' 18%,var(--card));color:' + tone + ";") +
            '<div><h2 data-i18n-skip>' + esc(F.label(p)) + "</h2>" + (rel ? '<p class="pm-rel">' + esc(rel) + "</p>" : "") +
            (dates || p.pl ? "<p>" + (dates ? "<span>" + esc(dates) + "</span>" : "") + (dates && p.pl ? " · " : "") + (p.pl ? '<span data-i18n-skip>' + esc(p.pl) + "</span>" : "") + "</p>" : "") + "</div>";
          cap.classList.remove("off");
        }, RM() ? 0 : 700);
      }
    }
    var n = $("pmN");
    if (n) n.textContent = pm.i < 0 ? "Everyone" : (pm.i + 1) + " of " + pm.list.length;
    var pb = $("pmPlay");
    if (pb) { pb.innerHTML = (pm.play ? ICON.pause : ICON.play) + '<span class="pm-t">' + (pm.play ? "Pause" : "Play") + "</span>"; pb.setAttribute("aria-label", pm.play ? "Pause" : "Play"); }
    pmSchedule();
  }
  function pmSchedule() {
    clearTimeout(pm.timer);
    if (!pm.on || !pm.play) return;
    var ms = speed()[2] * (pm.i < 0 ? 0.8 : 1);
    pm.timer = setTimeout(function () { pmStep(1); }, ms);
  }
  function pmStep(d) {
    var n = pmPeople().length;
    if (!n) { pm.i = -1; pmShow(); return; }
    /* the tour goes: whole tree, everyone in turn, whole tree again */
    var i = pm.i + d;
    if (i >= n) i = -1; else if (i < -1) i = n - 1;
    pm.i = i;
    pmShow();
  }
  function pmGo(id) {
    var l = pmPeople(), at = l.findIndex(function (x) { return x.id === id; });
    if (at < 0) return;
    pm.i = at;
    pmShow();
  }
  function pmWake() {
    document.documentElement.classList.remove("pm-idle");
    clearTimeout(pm.idle);
    pm.idle = setTimeout(function () { var v = $("pmVis"); if (pm.on && pm.play && !(v && !v.hidden)) document.documentElement.classList.add("pm-idle"); }, 3000);
  }
  function pmPlayUI() {
    var pb = $("pmPlay");
    if (pb) { pb.innerHTML = (pm.play ? ICON.pause : ICON.play) + '<span class="pm-t">' + (pm.play ? "Pause" : "Play") + "</span>"; pb.setAttribute("aria-label", pm.play ? "Pause" : "Play"); }
  }
  /* a person who takes hold of the tree (pan, zoom, tap) takes over from the tour */
  function pmPause() {
    if (!pm.play) return;
    pm.play = false; clearTimeout(pm.timer); pmPlayUI();
  }
  /* Present mode is view-only: nothing can be added, removed, edited, linked or cut while it is on. The page's own
     "may this person be edited" test says no, and the menus and details sheet that lead to edits do nothing. */
  var lock = null;
  function pmLock(on) {
    if (on && !lock) {
      lock = { ownOK: F.ownOK, showCtx: F.showCtx, openDrawer: F.openDrawer };
      F.ownOK = function () { return false; };
      F.showCtx = function () {};
      F.openDrawer = function () {};
    } else if (!on && lock) {
      F.ownOK = lock.ownOK; F.showCtx = lock.showCtx; F.openDrawer = lock.openDrawer; lock = null;
    }
  }
  /* the Visibility steppers, copied from the side menu so every button, the typed number and Reset keep using the page's own handlers */
  var VISIDS = [["svuV", "vu"], ["svdV", "vd"], ["shdV", "hd"]];
  function pmVisSync() {
    var pv = $("pmVis"); if (!pv) return;
    VISIDS.forEach(function (x) {
      var src = $(x[0]), dst = pv.querySelector('[data-vin="' + x[1] + '"]');
      if (src && dst && document.activeElement !== dst && dst.value !== src.value) dst.value = src.value;
    });
  }
  function pmVisBuild() {
    var src = document.querySelector(".grp.reach");
    if (!src) return null;
    var pv = document.createElement("div");
    pv.className = "pm-vis"; pv.id = "pmVis"; pv.hidden = true; pv.setAttribute("role", "group"); pv.setAttribute("aria-label", "How much to show");
    var cl = src.cloneNode(true);
    [cl].concat([].slice.call(cl.querySelectorAll("[id]"))).forEach(function (e) { e.removeAttribute("id"); });
    var r = cl.querySelector("#visR, .rhd button"); if (r) r.setAttribute("data-pmvr", "1");
    pv.appendChild(cl);
    /* tapping in the panel must not start a pan or fold the tour bar away */
    pv.addEventListener("pointerdown", function (e) { e.stopPropagation(); pmWake(); });
    pv.addEventListener("wheel", function (e) { e.stopPropagation(); }, { passive: true });
    ["click", "change", "input"].forEach(function (ev) { pv.addEventListener(ev, function () { pmPause(); setTimeout(pmVisSync, 30); setTimeout(pmVisSync, 350); }); });
    document.body.appendChild(pv);
    pmVisSync();
    return pv;
  }
  function pmVisToggle(force) {
    var pv = $("pmVis") || pmVisBuild(); if (!pv) return;
    var on = typeof force === "boolean" ? force : pv.hidden;
    pv.hidden = !on;
    var b = document.querySelector('.pm-bar [data-pm="vis"]'); if (b) b.setAttribute("aria-expanded", String(on));
    if (on) { pmVisSync(); pmPause(); document.documentElement.classList.remove("pm-idle"); }
    pmWake();
  }
  function pmBar() {
    var sp = speed();
    return '<span class="pm-tour"><button type="button" data-pm="prev" aria-label="Previous" title="Previous">' + ICON.prev + '</button>' +
      '<button type="button" class="pri" id="pmPlay" data-pm="play">' + ICON.pause + '<span class="pm-t">Pause</span></button>' +
      '<button type="button" data-pm="next" aria-label="Next" title="Next">' + ICON.next + '</button><span class="pm-n" id="pmN"></span><span class="pm-sep"></span>' +
      '<button type="button" data-pm="all" title="Whole tree">' + ICON.all + '<span class="pm-t">Whole tree</span></button>' +
      '<button type="button" data-pm="speed" title="How long each person stays on screen"><span class="pm-t">Speed:</span> <span>' + sp[1] + '</span></button><span class="pm-sep"></span></span>' +
      '<button type="button" class="pm-visb" data-pm="vis" aria-expanded="false" aria-controls="pmVis" title="Choose how many people show"><span class="pm-t">How much</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/></svg></button><span class="pm-sep pm-visb"></span>' +
      '<button type="button" data-pm="exit" title="Exit">' + ICON.x + '<span class="pm-t">Exit</span></button>';
  }
  function pmStart() {
    if (pm.on || F.ui.page !== "tree" || !$("stage")) return;
    F.hideCtx();
    pm.on = true; pm.i = -1; pm.play = true;
    var de = document.documentElement;
    de.classList.add("fr-pm");
    pmLock(true);
    var bar = document.createElement("div");
    bar.className = "pm-bar"; bar.id = "pmBar"; bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", "Present mode");
    bar.innerHTML = pmBar();
    var cap = document.createElement("div");
    cap.className = "pm-cap off"; cap.id = "pmCap"; cap.setAttribute("aria-live", "polite");
    document.body.appendChild(cap); document.body.appendChild(bar);
    pm.fs = false;
    try {
      if (de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen().then(function () { pm.fs = true; }).catch(function () {});
    } catch (e) {}
    try { if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (l) { pm.lock = l; }).catch(function () {}); } catch (e) {}
    pmWake();
    paintSearch();
    setTimeout(pmShow, 120);
  }
  function pmStop() {
    if (!pm.on) return;
    pm.on = false;
    clearTimeout(pm.timer); clearTimeout(pm.idle); clearTimeout(pm.capT); clearTimeout(pm.clickT);
    var de = document.documentElement;
    de.classList.remove("fr-pm", "pm-idle", "pm-chart");
    pmLock(false);
    ["pmBar", "pmCap", "pmVis"].forEach(function (id) { var e = $(id); if (e) e.remove(); });
    var w = $("world");
    if (w) { w.classList.remove("pm-one"); w.querySelectorAll(".pm-cur").forEach(function (b) { b.classList.remove("pm-cur"); }); }
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) {}
    try { if (pm.lock) pm.lock.release(); } catch (e) {}
    pm.lock = null;
    setTimeout(function () { try { F.centerFocus(true); } catch (e) {} soon(); }, 60);
    var b = $("pmB"); if (b) b.focus();
  }
  document.addEventListener("fullscreenchange", function () {
    if (document.fullscreenElement) pm.fs = true;
    else if (pm.on && pm.fs) pmStop();
    if (!document.fullscreenElement) document.documentElement.classList.remove("kd-fs");
  });
  document.addEventListener("visibilitychange", function () {
    if (pm.on && document.visibilityState === "visible" && navigator.wakeLock) navigator.wakeLock.request("screen").then(function (l) { pm.lock = l; }).catch(function () {});
  });
  var rsT = 0;
  addEventListener("resize", function () { if (!pm.on) return; clearTimeout(rsT); rsT = setTimeout(function () { var p = pm.play; pmShow(); pm.play = p; }, 200); });

  /* ======================================================================
   * 3. Kids view
   * ====================================================================== */
  var kd = { me: null, cur: null, back: [], anim: true };
  try { var saved = JSON.parse(rd(KK, "null")); if (saved && saved.me) kd.me = saved.me; } catch (e) {}
  function kdSave() { wr(KK, kd.me ? JSON.stringify({ me: kd.me }) : null); }
  /* Shelved Dec 11 2026 (person: "just hide it and remove the links"). Set to false to bring the Kids view back
     (also add "kids" back at the front of EXTRAS in share.js). The code below stays intact. */
  var KIDS_SHELVED = true;
  var navAfter = KIDS_SHELVED ? null : document.querySelector('.side .nav[data-page="map"]') || document.querySelector('.side .nav[data-page="time"]') || document.querySelector('.side .nav[data-page="files"]');
  if (navAfter && !document.querySelector('.side .nav[data-page="kids"]')) {
    var nb = document.createElement("button");
    nb.className = "nav"; nb.type = "button"; nb.dataset.page = "kids";
    nb.innerHTML = ICON.kids + "Kids view";
    navAfter.parentNode.insertBefore(nb, navAfter.nextSibling);
  }
  function gw(id, f, m, o) { var p = F.P.get(id); return p && p.s === "F" ? f : p && p.s === "M" ? m : o; }
  function kid(word, id) {
    /* adult kin words to the words a child uses */
    var g = function (f, m, o) { return gw(id, f, m, o); };
    var mt = word.match(/^((?:great-)*)grand(mother|father|parent)$/);
    if (mt) { var gr = mt[1] + "grand" + (mt[2] === "mother" ? "ma" : mt[2] === "father" ? "pa" : "parent"); return "Your " + gr; }
    var map = {
      mother: "Your mum", father: "Your dad", parent: "Your parent",
      "step-mother": "Your stepmum", "step-father": "Your stepdad", stepmother: "Your stepmum", stepfather: "Your stepdad",
      sister: "Your sister", brother: "Your brother", sibling: "Your sister or brother",
      "half-sister": "Your sister", "half-brother": "Your brother", "half-sibling": "Your sister or brother",
      daughter: "Your daughter", son: "Your son", child: "Your child",
      aunt: "Your aunt", uncle: "Your uncle", "aunt or uncle": "Your aunt or uncle",
      niece: "Your niece", nephew: "Your nephew", "niece or nephew": "Your niece or nephew",
      "first cousin": "Your cousin"
    };
    if (map[word]) return map[word];
    var st = word.match(/^(step|adoptive |foster |adopted )?-?(mother|father|parent|daughter|son|child)$/);
    if (st) return st[1] === "step" && /mother|father|parent/.test(st[2]) ? g("Your stepmum", "Your stepdad", "Family") : map[st[2]] || "";
    var gn = word.match(/^((?:great-)+)(aunt|uncle|niece|nephew)/);
    if (gn) return "Your " + gn[1] + gn[2];
    var gd = word.match(/^((?:great-)*)grand(daughter|son|child)$/);
    if (gd) return "Your " + gd[1] + "grand" + gd[2];
    if (/cousin/.test(word)) return "Your cousin";
    return "";
  }
  /* exact kin words (father's side or mother's side, older or younger), translated per language like the rest */
  var KX = { "grandfather (father's father)": "Your grandpa (Dad's dad)", "grandmother (father's mother)": "Your grandma (Dad's mum)", "grandfather (mother's father)": "Your grandpa (Mum's dad)", "grandmother (mother's mother)": "Your grandma (Mum's mum)", "older brother": "Your big brother", "younger brother": "Your little brother", "older sister": "Your big sister", "younger sister": "Your little sister", "uncle (father's brother)": "Your uncle (Dad's brother)", "uncle (father's older brother)": "Your uncle (Dad's big brother)", "uncle (father's younger brother)": "Your uncle (Dad's little brother)", "aunt (father's sister)": "Your aunt (Dad's sister)", "uncle (mother's brother)": "Your uncle (Mum's brother)", "aunt (mother's sister)": "Your aunt (Mum's sister)", "cousin (father's brother's son)": "Your cousin (Dad's brother's son)", "cousin (father's brother's daughter)": "Your cousin (Dad's brother's daughter)", "cousin (father's sister's son)": "Your cousin (Dad's sister's son)", "cousin (father's sister's daughter)": "Your cousin (Dad's sister's daughter)", "cousin (mother's brother's son)": "Your cousin (Mum's brother's son)", "cousin (mother's brother's daughter)": "Your cousin (Mum's brother's daughter)", "cousin (mother's sister's son)": "Your cousin (Mum's sister's son)", "cousin (mother's sister's daughter)": "Your cousin (Mum's sister's daughter)" };
  function kidWord(me, id) {
    if (!me || !F.P.has(me)) return "";
    if (id === me) return "This is you!";
    var x = "";
    try { x = F.kinExact ? F.kinExact(me, id) : ""; } catch (e) {}
    if (KX[x]) return KX[x];
    var k = "";
    try { k = F.kinName(me, id); } catch (e) {}
    if (k && k !== "self") { var w = kid(k, id); if (w) return w; }
    var mine = F.partners(me);
    if (mine.indexOf(id) >= 0) return gw(id, "Your wife", "Your husband", "Your partner");
    var theirs = F.partners(id);
    for (var i = 0; i < theirs.length; i++) {
      var s = theirs[i], ks = "";
      try { ks = F.kinName(me, s); } catch (e) {}
      if (!ks || ks === "self") continue;
      if (/^(mother|father|parent)$/.test(ks)) return gw(id, "Your stepmum", "Your stepdad", "Family");
      if (/grand(mother|father|parent)$/.test(ks)) return kid(ks.replace(/(mother|father|parent)$/, gw(id, "mother", "father", "parent")), id);
      if (/^(aunt|uncle|aunt or uncle)$/.test(ks)) return gw(id, "Your aunt", "Your uncle", "Your aunt or uncle");
      if (/^great-.*(aunt|uncle)/.test(ks)) return kid(ks.replace(/(aunt|uncle|aunt or uncle)$/, gw(id, "aunt", "uncle", "aunt or uncle")), id);
      if (/^(half-)?(sister|brother|sibling)$/.test(ks)) return gw(id, "Your sister-in-law", "Your brother-in-law", "Family");
      if (/cousin/.test(ks)) return gw(id, "Your cousin’s wife", "Your cousin’s husband", "Family");
      if (/^(daughter|son|child)$/.test(ks)) return gw(id, "Your daughter-in-law", "Your son-in-law", "Family");
    }
    for (var j = 0; j < mine.length; j++) {
      var km = "";
      try { km = F.kinName(mine[j], id); } catch (e) {}
      if (/^(mother|father|parent)$/.test(km)) return gw(id, "Your mother-in-law", "Your father-in-law", "Family");
    }
    return "Family";
  }
  function age(p) {
    var b = +yr(p.b);
    if (!b) return 0;
    var e = +yr(p.dd) || (p.d ? 0 : new Date().getFullYear());
    return e && e - b >= 0 && e - b < 125 ? e - b : 0;
  }
  function facts(id) {
    var p = F.P.get(id), out = [], b = yr(p.b), me = kd.me && kd.me !== id ? F.P.get(kd.me) : null;
    var dead = !!(p.d || p.dd), a = age(p);
    if (b) out.push([ICON.cake, "Born in " + b]);
    if (p.pl) out.push([ICON.pin, "From " + p.pl]);
    if (a && !dead) out.push([ICON.star, a + (a === 1 ? " year old" : " years old")]);
    if (dead) out.push([ICON.leaf, yr(p.dd) ? "Lived until " + yr(p.dd) : "Passed away"]);
    if (dead && a) out.push([ICON.star, "Lived to " + a]);
    if (p.k) out.push([ICON.heart, "Also called " + p.k]);
    var kids = F.children(id).filter(real).length;
    if (kids) out.push([ICON.kidsS, kids === 1 ? "Has 1 child" : "Has " + kids + " children"]);
    var gk = new Set();
    F.children(id).forEach(function (c) { F.children(c).forEach(function (g) { if (real(g)) gk.add(g); }); });
    if (gk.size) out.push([ICON.kidsS, gk.size === 1 ? "Has 1 grandchild" : "Has " + gk.size + " grandchildren"]);
    if (me && b && yr(me.b)) {
      var d = +yr(me.b) - +b;
      out.push([ICON.star, d === 0 ? "Born the same year as you!" : d > 0 ? (d === 1 ? "1 year older than you" : d + " years older than you") : (d === -1 ? "1 year younger than you" : -d + " years younger than you")]);
    }
    return out;
  }
  function tone(id) { var p = F.P.get(id); return p && p.sd === "s" ? "var(--sblue)" : p && p.sd === "z" ? "var(--zochre)" : "var(--fern)"; }
  function card(id) {
    var p = F.P.get(id), w = kidWord(kd.me, id);
    return '<button type="button" class="kd-card" data-kdgo="' + esc(id) + '" style="--kt:' + tone(id) + '">' + face(id) +
      '<span><b data-i18n-skip>' + esc(F.label(p)) + "</b>" + (w ? "<small>" + esc(w) + "</small>" : "") + "</span></button>";
  }
  function byYear(a, b) { return (+yr(F.P.get(a).b) || 9999) - (+yr(F.P.get(b).b) || 9999); }
  function siblings(id) {
    var s = new Set();
    F.parents(id).forEach(function (q) { F.children(q).forEach(function (c) { if (c !== id) s.add(c); }); });
    return Array.from(s);
  }
  function grp(title, ids) {
    ids = ids.filter(real);
    if (!ids.length) return "";
    return '<section class="kd-grp"><h3>' + esc(title) + '</h3><div class="kd-row">' + ids.map(card).join("") + "</div></section>";
  }
  function pickHTML() {
    var now = new Date().getFullYear();
    var young = F.state.people.filter(function (p) { return !p.u && !p.c && !p.d && !p.dd && !F.children(p.id).length && yr(p.b) && now - +yr(p.b) <= 25; })
      .sort(function (a, b) { return +yr(b.b) - +yr(a.b); }).slice(0, 12).map(function (p) { return p.id; });
    var h = '<div class="kd kd-pick kd-anim"><div class="kd-top"><h1>Who’s exploring?</h1></div>' +
      '<p class="kd-help">Tap your picture to see your family: your mum and dad, grandparents, aunts, uncles and cousins.</p>';
    if (young.length) h += '<div class="kd-row">' + young.map(function (id) {
      var p = F.P.get(id);
      return '<button type="button" class="kd-card" data-kdme="' + esc(id) + '" style="--kt:' + tone(id) + '">' + face(id) + '<span><b data-i18n-skip>' + esc(F.label(p)) + "</b></span></button>";
    }).join("") + "</div>";
    h += '<div class="kd-find"><input type="search" id="kdQ" placeholder="Or type your name" aria-label="Type your name" autocomplete="off"><div class="kd-res" id="kdR"></div></div>';
    h += '<p style="margin-top:22px"><button class="btn" type="button" data-kdme="">Just look around</button></p></div>';
    return h;
  }
  function kdView() {
    if (kd.me && !F.P.has(kd.me)) { kd.me = null; kdSave(); }
    if (kd.cur && !real(kd.cur)) kd.cur = null;
    if (!kd.cur && kd.picking !== false) return pickHTML();
    var id = kd.cur, p = F.P.get(id), isMe = id === kd.me, w = kidWord(kd.me, id);
    var fn = firstName(p);
    var ps = F.parents(id).filter(real), pg = ps.map(function (q) { return F.P.get(q).s; }).sort().join("");
    var parentsT = isMe ? (pg === "FM" ? "Your mum and dad" : "Your parents") : (pg === "FM" ? fn + "’s mum and dad" : fn + "’s parents");
    var h = '<div class="kd' + (kd.anim ? " kd-anim" : "") + '"><div class="kd-top"><h1>Explore the family</h1>' +
      '<button class="btn" type="button" data-kdback="1">← Back</button>' +
      (kd.me && !isMe ? '<button class="btn" type="button" data-kdhome="1">Back to me</button>' : "") +
      ("speechSynthesis" in window ? '<button class="btn" type="button" data-kdsay="1">Read aloud</button>' : "") +
      (document.documentElement.requestFullscreen ? '<button class="btn" type="button" data-kdfs="1">' + (document.fullscreenElement ? "Leave full screen" : "Full screen") + "</button>" : "") +
      '<button class="btn" type="button" data-kdpick="1">Who’s exploring?</button></div>';
    h += '<div class="kd-hero kd-say" style="--kt:' + tone(id) + '">' + face(id) + "<div>" + (w ? '<span class="kd-rel">' + esc(w) + "</span>" : "") +
      '<h2 data-i18n-skip>' + esc(F.label(p)) + '</h2><ul class="kd-facts">' + facts(id).map(function (f) {
        return "<li>" + f[0] + "<span>" + esc(f[1]) + "</span></li>";
      }).join("") + "</ul></div></div>";
    h += grp(parentsT, ps);
    h += grp(isMe ? "You are married to" : fn + " is married to", F.partners(id));
    h += grp(isMe ? "Your children" : fn + "’s children", F.children(id).sort(byYear));
    h += grp(isMe ? "Your brothers and sisters" : fn + "’s brothers and sisters", siblings(id).sort(byYear));
    var gp = [];
    ps.forEach(function (q) { F.parents(q).forEach(function (g) { if (gp.indexOf(g) < 0) gp.push(g); }); });
    h += grp(isMe ? "Your grandparents" : fn + "’s grandparents", gp);
    if (!F.parents(id).length && !F.partners(id).length && !F.children(id).length) h += '<p class="kd-empty" style="margin-top:24px">No one else is joined to this person yet.</p>';
    return h + "</div>";
  }
  if (!KIDS_SHELVED) F.pages.kids = {
    view: function () { var h = kdView(); kd.anim = true; return h; },
    after: function () { var v = $("view"); if (v) v.scrollTop = 0; },
    leave: function () { kdStop(); if (document.documentElement.classList.contains("kd-fs")) { document.documentElement.classList.remove("kd-fs"); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} } }
  };
  function kdRender() { F.render(false); var v = $("view"); if (v) v.scrollTop = 0; }
  function kdGo(id) {
    if (!real(id)) return;
    kdStop();
    if (kd.cur && kd.cur !== id) { kd.back.push(kd.cur); if (kd.back.length > 50) kd.back.shift(); }
    kd.cur = id;
    kd.picking = false;
    kdRender();
  }
  /* the most natural voice the device has for the page language: neural/online/enhanced first, robotic ones last */
  function kdVoice(lang) {
    var vs = speechSynthesis.getVoices() || [], l = String(lang || "en").toLowerCase(), base = l.split("-")[0];
    var c = vs.filter(function (v) { var vl = String(v.lang || "").toLowerCase().replace("_", "-"); return vl === l || vl.split("-")[0] === base; });
    if (!c.length) return null;
    function score(v) {
      var n = (v.name || "").toLowerCase(), sc = 0;
      if (/natural|neural|premium|enhanced|wavenet|studio|online/.test(n)) sc += 50;
      if (/google|microsoft (aria|jenny|guy|sonia|libby|ryan)|samantha|ava|allison|serena|daniel|karen|moira|siri/.test(n)) sc += 20;
      if (!v.localService) sc += 8;
      if (/espeak|compact|festival|fred|zarvox|trinoids|whisper|bad news|bells|boing|cellos|organ|albert|junior|ralph|kathy|bubbles/.test(n)) sc -= 60;
      if (String(v.lang || "").toLowerCase().replace("_", "-") === l) sc += 6;
      if (v.default) sc += 2;
      return sc;
    }
    return c.sort(function (x, y) { return score(y) - score(x); })[0];
  }
  try { if ("speechSynthesis" in window) speechSynthesis.getVoices(); } catch (e) {}
  var kdAudio = null, kdTok = 0;
  function kdStop() { kdTok++; if (kdAudio) { try { kdAudio.pause(); } catch (e) {} kdAudio = null; } try { speechSynthesis.cancel(); } catch (e) {} }
  function kdSay() {
    var el = document.querySelector(".kd-say");
    if (!el || !("speechSynthesis" in window)) return;
    kdStop();
    var parts = [];
    el.querySelectorAll(".kd-rel,h2,.kd-facts li").forEach(function (e) { var t = e.innerText.trim(); if (t) parts.push(t.replace(/[!.]$/, "")); });
    var lang = document.documentElement.lang || "en", v = kdVoice(lang), tok = kdTok;
    function device() {
      if (tok !== kdTok) return;
      parts.forEach(function (t) {
      var u = new SpeechSynthesisUtterance(t + ".");
      u.lang = v ? v.lang : lang;
      if (v) u.voice = v;
      u.rate = 0.95; u.pitch = 1.05;
      speechSynthesis.speak(u);
      });
    }
    /* English: a natural online voice (Worker /api/speak, free-allowance capped); any problem, other languages or the daily cap -> the device voice */
    var all = parts.join(". ") + ".";
    if (/^en\b/i.test(lang) && all.length <= 450 && SITE.base) {
      fetch(SITE.base + "/api/speak", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: all }) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(function (b) {
          if (tok !== kdTok) return;
          var a = new Audio(URL.createObjectURL(b)); kdAudio = a;
          a.onerror = function () { if (kdAudio === a) { kdAudio = null; device(); } };
          a.play().catch(function () { if (kdAudio === a) { kdAudio = null; device(); } });
        })
        .catch(device);
    } else device();
  }
  function kdFind() {
    var q = $("kdQ"), r = $("kdR");
    if (!q || !r) return;
    var t = q.value.trim(), list = [];
    if (t) { try { list = F.findPeople(t).filter(function (p) { return !p.c && !p.u; }).slice(0, 6); } catch (e) {} }
    r.innerHTML = list.map(function (p) { return '<button type="button" data-kdme="' + esc(p.id) + '" style="--kt:' + tone(p.id) + '">' + face(p.id) + '<span data-i18n-skip>' + esc(F.label(p)) + "</span></button>"; }).join("") +
      (t && !list.length ? '<p class="kd-empty">No one by that name yet.</p>' : "");
  }

  /* ---------- painting the tree as drawn ---------- */
  var raf = 0;
  function paint() {
    raf = 0;
    addPresentButton();
    if (F.ui.page !== "tree") { if (pm.on) pmStop(); return; }
    paintSearch();
    if (pm.on) {
      var ch = !!(F.chartStyle && F.chartStyle());
      if (document.documentElement.classList.contains("pm-chart") !== ch) { document.documentElement.classList.toggle("pm-chart", ch); if (ch) { pmPause(); pmVisToggle(false); } else pmShow(); }
      pmVisSync();
      var w = $("world"), it = pm.i >= 0 && pm.list[pm.i];
      if (w && it && !w.querySelector(".pm-cur")) w.querySelectorAll('.box[data-id="' + CSS.escape(it.id) + '"]:not(.ghost)').forEach(function (b) { b.classList.add("pm-cur"); });
    }
  }
  function soon() { if (!raf) raf = requestAnimationFrame(paint); }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) {
      var t = ms[i].target;
      if (t.id === "world" || t.id === "view" || t.id === "stage" || (t.closest && t.closest("#world"))) { soon(); return; }
    }
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- events ---------- */
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "q") soon();
    if (e.target && e.target.id === "kdQ") kdFind();
  });
  document.addEventListener("search", function (e) { if (e.target && e.target.id === "q") soon(); }, true);
  /* the side search empties itself when a result is picked: clear the highlights a moment later */
  document.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest("#hits")) setTimeout(soon, 0); });

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b;
    if (pm.on) {
      if ((b = t.closest("[data-pm]"))) {
        e.preventDefault(); e.stopPropagation(); pmWake();
        var a = b.dataset.pm;
        if (a === "prev") pmStep(-1); else if (a === "next") pmStep(1);
        else if (a === "play") { pm.play = !pm.play; pmShow(); }
        else if (a === "all") { pm.i = -1; pmShow(); }
        else if (a === "speed") { var s = speed(), k = (SPEEDS.indexOf(s) + 1) % SPEEDS.length; wr(SPK, SPEEDS[k][0]); b.lastElementChild.textContent = SPEEDS[k][1]; pmSchedule(); }
        else if (a === "vis") pmVisToggle();
        else if (a === "exit") pmStop();
        return;
      }
      if (t.closest("#pmVis")) {
        if ((b = t.closest("[data-pmvr]"))) { e.preventDefault(); e.stopPropagation(); var rb = $("visR"); if (rb) rb.click(); setTimeout(pmVisSync, 30); setTimeout(pmVisSync, 350); }
        return;
      }
      if (t.closest("#stage")) {
        /* the zoom buttons and the layout switcher (Boxes, Ladder, Ring, Starburst) work as normal; the charts' own edit tools are off */
        if (t.closest(".zoom,#chTop,#chV")) { pmPause(); pmWake(); return; }
        /* a card opens or closes its branch, as on the normal tree; the tour pauses there and frames that person */
        var bx = t.closest(".box[data-id]:not(.add):not(.ghost)");
        if (!bx || !real(bx.dataset.id)) { e.preventDefault(); e.stopPropagation(); return; }
        var id = bx.dataset.id;
        pm.play = false; clearTimeout(pm.timer); pmWake();
        clearTimeout(pm.clickT);
        pm.clickT = setTimeout(function () { if (pm.on) pmGo(id); }, 650);
        return;
      }
    }
    if ((b = t.closest("#pmB"))) { pmStart(); return; }
    if ((b = t.closest("[data-shnext]"))) { shNext(); return; }
    if ((b = t.closest("[data-shclear]"))) { shClear(); return; }
    if ((b = t.closest("[data-kdgo]"))) { kdGo(b.dataset.kdgo); return; }
    if ((b = t.closest("[data-kdme]"))) {
      var id = b.dataset.kdme;
      kd.me = id && F.P.has(id) ? id : null; kdSave();
      kd.back = [];
      kd.cur = kd.me || (real(F.state.start) ? F.state.start : (F.state.people.find(function (p) { return real(p.id); }) || {}).id || null);
      kd.picking = false;
      kdRender();
      return;
    }
    if ((b = t.closest("[data-kdhome]"))) { if (kd.me) kdGo(kd.me); else { kd.picking = false; kdRender(); } return; }
    if ((b = t.closest("[data-kdback]"))) { var prev = kd.back.pop(); while (prev && !real(prev)) prev = kd.back.pop();
      if (prev) { kd.cur = prev; kdRender(); }
      else if (kd.me && kd.cur !== kd.me && real(kd.me)) kdGo(kd.me);
      else { kd.picking = true; kd.prevCur = kd.cur; kd.cur = null; kdRender(); }
      return; }
    if ((b = t.closest("[data-kdpick]"))) { kd.picking = true; kd.prevCur = kd.cur; kd.cur = null; kdRender(); return; }
    if ((b = t.closest("[data-kdsay]"))) { kdSay(); return; }
    if ((b = t.closest("[data-kdfs]"))) {
      var de = document.documentElement;
      if (document.fullscreenElement) { document.exitFullscreen().catch(function () {}); de.classList.remove("kd-fs"); }
      else if (de.requestFullscreen) { de.classList.add("kd-fs"); de.requestFullscreen().catch(function () { de.classList.remove("kd-fs"); }); }
      setTimeout(function () { kd.anim = false; F.render(false); }, 250);
      return;
    }
  }, true);
  /* Kids view: back from "Who's exploring?" without picking returns to where they were */
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-kdhome]');
    if (b && !kd.cur && kd.prevCur && real(kd.prevCur)) { kd.cur = kd.prevCur; kd.picking = false; kdRender(); }
  });
  /* open the kids view on whoever the child picked last time */
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest('.nav[data-page="kids"]');
    if (b && !kd.cur && kd.me && F.P.has(kd.me)) { kd.cur = kd.me; kd.picking = false; }
  }, true);

  /* present mode owns the keyboard and the pointer on the tree */
  addEventListener("keydown", function (e) {
    if (pm.on) {
      if (e.key === "F11" || e.key === "Tab") return;
      e.stopImmediatePropagation();
      pmWake();
      var k = e.key, done = true;
      if (k === "Escape") pmStop();
      else if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === "n") pmStep(1);
      else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") pmStep(-1);
      else if (k === " " || k === "Enter" || k === "k") { if (e.target && e.target.closest && e.target.closest(".pm-bar button") && k !== " ") { done = false; } else { pm.play = !pm.play; pmShow(); } }
      else if (k === "Home" || k === "0") { pm.i = -1; pmShow(); }
      else if (k === "End") { pm.i = pmPeople().length - 1; pmShow(); }
      else done = k.length === 1 || k === "Delete" || k === "Backspace";
      if (done) e.preventDefault();
      return;
    }
    var t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".modal.open")) return;
    if ((window.__frKeys ? window.__frKeys.is("present", e) : (e.key === "t" || e.key === "T")) && F.ui.page === "tree") { e.preventDefault(); e.stopImmediatePropagation(); pmStart(); }
  }, true);
  /* panning, pinching and the wheel stay on so the tree can be explored; double-click and right-click (which lead to details and
     the edit menu) are shut, and a touch on the tree hands the tour over to the person */
  ["pointerdown", "dblclick", "contextmenu", "wheel"].forEach(function (ev) {
    addEventListener(ev, function (e) {
      if (!pm.on) return;
      pmWake();
      var t = e.target && e.target.closest ? e.target : null;
      if (!t || !t.closest("#stage") || t.closest("#pmVis,.pm-bar")) return;
      if (ev === "dblclick" || ev === "contextmenu") { e.stopImmediatePropagation(); e.preventDefault(); return; }
      pmPause();
    }, { capture: true, passive: false });
  });
  /* hold-and-drag on a card (link two relatives) and the line cut slash start from a pointerdown: the page's edit test says no,
     and nothing else is let through for them */
  addEventListener("pointermove", function () { if (pm.on) pmWake(); }, true);

  soon();
})();
