/* Family Remnants Plus on the tree pages (loaded by siteTag in src/worker.js).
 *
 * The server tells the page, in window.__SITE.plus, whether Plus is on for this tree (the tree owner's plan or the
 * visitor's own), the names of the Plus features, the free limits (people in a tree, invited relatives) and, for
 * signed-out visitors on /start, how many people they may add before an account is asked for.
 *
 * What this file does:
 *   - window.FRPlus { on, lock(key, text), can(key) }: the shared "this is part of Plus" window. Page scripts call
 *     FRPlus.lock("map") when a Plus feature is used without Plus.
 *   - puts a small "Plus" tag on the menu items that need it and stops their clicks with the window (MAP below).
 *     To move a feature in or out of Plus, change PLUS_FEATURES / EARLY in src/billing.js and its row in MAP here.
 *   - guards "Add a person" when a free tree is full (the server enforces the same limit when saving).
 *   - turns any answer 402 { plus } from the server (backups, versions, co-owners, invites, people) into the same window.
 * The server is the real gate for backups, versions, co-owners, invites, files and people. Charts, map, reports, scanner and
 * the other features that run in the browser are gated here, so they are a friendly lock, not a vault.
 */
(function () {
  "use strict";
  var S = window.__SITE || {};
  // The desktop and Android apps have no server-sent plan: they are locked unless the signed-in account has Plus
  // (app-offline.js puts that in S.plus). The website always gets S.plus from the server.
  var APPLOCK = {}; ["book","backups","charts","map","voice","recipes","present","scanner","bulk","timeline","coowners","extras","tools","sources","research","invites"].forEach(function (k) { APPLOCK[k] = 1; });
  var X = S.plus || (S.offline ? { on: false, lock: APPLOCK, people: 250, start: 0, early: [], invites: 10 } : { on: true, lock: {}, people: 250, start: 0, early: [], invites: 10 });
  var on = !!X.on;
  var FR = window.FRPlus = { on: on, can: function (k) { return on || !(k in (X.lock || {})); } };

  // control -> feature key (keys are in PLUS_FEATURES, src/billing.js)
  var MAP = [
    ['.side .nav[data-page="time"], .side .nav[data-page="stats"], #tsB', "timeline"],
    ['.side .nav[data-page="fan"]', "charts"],
    ['.side .nav[data-page="map"]', "map"],
    ['.side .nav[data-page="interview"], [data-vmrec]', "voice"],
    ['.side .nav[data-page="research"]', "research"],
    ['[data-rcadd]', "recipes"],
    ['#pmB, .side .nav[data-page="kids"]', "present"],
    ["#repB, #shajB", "book"],
    ["#scanB", "scanner"],
    ["#bulkB", "bulk"],
    ["#bkB, #verB", "backups"],
    ['#ldB, .side .nav[data-page="all"], #relB', "extras"],
    ["#histB, #dupB, #cuB, #lockB", "tools"]
  ];
  var CHART_STYLES = { Ladder: 1, Ring: 1, Starburst: 1 };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // the shared window
  FR.lock = function (key) { FR.open(key === "people" ? "people" : ""); };

  // The Plus page opens over the tree like Settings does: blurred background, the page in a frame (/plus?embed=1)
  FR.open = function (why) {
    if (document.getElementById("plusOv")) return;
    if (window.__fr && window.__fr.closeG) { try { window.__fr.closeG(); } catch (e) {} }
    if (!document.getElementById("plusOvCss")) {
      var st = document.createElement("style"); st.id = "plusOvCss";
      st.textContent = "#plusOv{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(15,18,24,.38);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);animation:plusIn .18s ease-out;transition:opacity .18s ease,background-color .18s ease,backdrop-filter .18s ease,-webkit-backdrop-filter .18s ease}"
        + "#plusOv.out{opacity:0;background:rgba(15,18,24,0);-webkit-backdrop-filter:blur(0);backdrop-filter:blur(0);pointer-events:none}#plusOv.out .po{transform:scale(.97) translateY(6px);transition:transform .18s ease}@keyframes plusIn{from{opacity:0}to{opacity:1}}"
        + "#plusOv .po{position:relative;width:min(920px,100%);height:min(92vh,860px);background:var(--card,#fff);border:1px solid var(--frame,#b9ab8e);border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.35);overflow:hidden}"
        + "#plusOv iframe{display:block;width:100%;height:100%;border:0;background:transparent}"
        + "#plusOv .px{position:absolute;top:10px;right:10px;z-index:2;width:36px;height:36px;border-radius:9px;border:1px solid var(--line,#ddd);background:var(--card,#fff);color:var(--ink,#222);font-size:16px;cursor:pointer}"
        + "#plusOv .px:hover{background:var(--panel,#f2f2f2)}@media(max-width:600px){#plusOv{padding:0}#plusOv .po{height:100%;border-radius:0;border:0}}";
      document.head.appendChild(st);
    }
    var ov = document.createElement("div"); ov.id = "plusOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Family Remnants Plus");
    if (S.offline) {
      ov.innerHTML = '<div class="po" style="height:auto;max-width:460px;padding:28px 26px"><button class="px" type="button" aria-label="Close" title="Close">\u2715</button><h2 style="margin:0 0 10px;font:600 22px \'Source Serif 4\',Georgia,serif">This is part of Family Remnants Plus</h2><p style="margin:0;font:400 15px/1.5 Inter,system-ui,sans-serif">Get Plus on familyremnants.com, then log in to this app with the same account (Log in to sync) and it unlocks here too.</p></div>';
    } else
    ov.innerHTML = '<div class="po"><button class="px" type="button" aria-label="Close" title="Close">\u2715</button><iframe src="/plus?embed=1'+(why ? "&why=" + encodeURIComponent(why) : "")+'" title="Family Remnants Plus"></iframe></div>';
    var closing = false;
    var close = function () { if (closing) return; closing = true; document.removeEventListener("keydown", key, true); ov.classList.add("out"); setTimeout(function () { ov.remove(); window.removeEventListener("message", onMsg); }, 200); };
    var key = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    ov.addEventListener("mousedown", function (e) { if (e.target === ov) close(); });
    ov.querySelector(".px").onclick = close;
    var fr = ov.querySelector("iframe"), po = ov.querySelector(".po");
    var onMsg = function (e) {
      if (e.origin !== location.origin || !fr || e.source !== fr.contentWindow || !e.data || typeof e.data.frPlusH !== "number") return;
      if (window.innerWidth > 600) po.style.height = Math.min(e.data.frPlusH, window.innerHeight * 0.92) + "px";
    };
    window.addEventListener("message", onMsg);
    document.addEventListener("keydown", key, true);
    document.body.appendChild(ov);
    ov.querySelector(".px").focus();
  };
  // every link to /plus on the tree page (Get Plus+, See Plus, Get 10 GB) opens it this way
  window.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href="/plus"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); e.stopImmediatePropagation(); FR.open();
  }, true);

  // a full tree: the starter (signed out) asks for an account, a free tree asks for Plus
  function limit() { return S.mode === "local" && !S.user ? (X.start || 0) : on ? 0 : (X.people || 0); }
  function size() { try { var st = window.__fr && window.__fr.state; return st && st.people ? st.people.length : 0; } catch (e) { return 0; } }
  function full() { var l = limit(); return !!l && size() >= l; }
  function tooMany() {
    if (S.mode === "local" && !S.user) {
      var h = "<h2>Your starter tree is full</h2><p>The starter tree holds " + X.start + " people. Create a free account to keep going. Everything you have added comes with you.</p>"
        + '<div class="acts" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" type="button" data-plusacct>Create a free account</button><button class="btn" type="button" data-plusno>Not now</button></div>';
      if (window.__fr && window.__fr.openG) {
        window.__fr.openG(h);
        var a = document.querySelector("#gBody [data-plusacct]"), n = document.querySelector("#gBody [data-plusno]");
        if (a) a.onclick = function () { if (window.__frAccount) window.__frAccount("signup"); else location.href = "/signup?next=" + encodeURIComponent(location.pathname); };
        if (n) n.onclick = function () { if (window.__fr && window.__fr.closeG) window.__fr.closeG(); };
      }
    } else FR.lock("people", "A free tree holds up to " + X.people + " people. Everyone already in it stays, and you can keep editing. Plus lets it grow past that.");
  }
  // "+ Add father", "Add a child", "Add partner" and the like (not stories, files or notes)
  var ADD = /^\+?\s*(add|new)\s+(a\s+|an\s+|another\s+|first\s+)?(father|mother|parent|child|son|daughter|partner|spouse|husband|wife|sibling|brother|sister|person|relative|friend|pet|people|half)/i;

  function entry(t) {
    for (var i = 0; i < MAP.length; i++) { var m = t.closest(MAP[i][0]); if (m) return MAP[i][1]; }
    var b = t.closest("button");
    if (b && CHART_STYLES[(b.textContent || "").trim()] && b.closest("#chTop")) return "charts";
    return null;
  }

  if (!on || limit()) window.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (window.__frLocked && window.__frLocked(t)) return; // signed out: share.js shows what the faded item does, with an account prompt
    if (!on) {
      var k = entry(t);
      if (k === "tools" && S.plock && t.closest("#lockB")) k = null; // a lock that is already on can always be managed
      if (k) { e.preventDefault(); e.stopImmediatePropagation(); if (!(window.__frPlusPreview && window.__frPlusPreview(t))) FR.lock(k); return; }
    }
    if (limit() && full()) {
      var c = t.closest("button, a, li, .box.add, [role=menuitem]");
      if (c && (c.classList.contains("add") && c.classList.contains("box") || ADD.test((c.textContent || "").trim().replace(/\s+/g, " ")))) { e.preventDefault(); e.stopImmediatePropagation(); tooMany(); }
    }
  }, true);

  // a small "Plus" tag on locked menu items
  function tag() {
    if (on) return;
    MAP.forEach(function (m) { document.querySelectorAll(m[0]).forEach(function (el) {
      if (el.id === "lockB" && S.plock) return; // a lock that is already on can always be managed
      if (!el.classList.contains("fr-pluslock")) { el.classList.add("fr-pluslock"); el.setAttribute("aria-disabled", "true"); el.setAttribute("data-plustip", window.__frLocked && window.__frLocked(el) ? "See what this does" : "Get Plus to use this"); }
    }); });
    document.querySelectorAll("#chTop button").forEach(function (el) {
      if (CHART_STYLES[(el.textContent || "").trim()] && !el.classList.contains("fr-pluslock")) { el.classList.add("fr-pluslock"); el.setAttribute("aria-disabled", "true"); el.setAttribute("data-plustip", window.__frLocked && window.__frLocked(el) ? "See what this does" : "Get Plus to use this"); }
    });
  }
  if (!on) {
    var st = document.createElement("style");
    st.textContent = ".fr-pluslock{position:relative}.fr-pluslock{opacity:.55;cursor:not-allowed}.fr-pluslock:hover{opacity:.75}#plusTip{position:fixed;z-index:3000;pointer-events:none;background:var(--ink,#222);color:var(--bg,#fff);font:500 12.5px/1.3 Inter,system-ui,sans-serif;padding:7px 10px;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.25);white-space:nowrap}";
    document.head.appendChild(st);
    // "Get Plus to use this" on hover (a tap opens the Plus window, which says the same)
    var tip = null;
    document.addEventListener("mouseover", function (e) {
      var el = e.target && e.target.closest && e.target.closest(".fr-pluslock");
      if (!el) { if (tip) { tip.remove(); tip = null; } return; }
      if (!tip) { tip = document.createElement("div"); tip.id = "plusTip"; tip.setAttribute("role", "tooltip"); document.body.appendChild(tip); }
      tip.textContent = el.getAttribute("data-plustip") || "Get Plus to use this";
      var r = el.getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.top = Math.max(6, r.top - tip.offsetHeight - 8 < 6 ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + "px";
      tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2)) + "px";
    });
    var pend = 0, run = function () { pend = 0; tag(); };
    var go = function () { if (!pend) pend = setTimeout(run, 150); };
    new MutationObserver(go).observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", go); go();
  }

  // "Get Plus+" beside the language globe (top right of the tree pages); hidden for Plus and in the apps
  if (!on && !S.offline && !/[?&]offline=/.test(location.search)) {
    var cs = document.createElement("style");
    cs.textContent = ".modeg.fr-plusg{right:128px;width:auto;padding:0 14px;font:600 14px/1 Inter,system-ui,sans-serif;background:var(--fern);border-color:var(--fern);color:var(--fernink,#fff);text-decoration:none;display:inline-flex;align-items:center;white-space:nowrap}"
      + ".modeg.fr-plusg:hover{filter:brightness(1.08)}"
      + "@media(min-width:901px){.main:has(.view.tpg) .modeg.fr-plusg{right:108px}html:has(#plusG) .view .head:not(:has(.modesp)){padding-right:220px}html.i18n-rtl .modeg.fr-plusg{right:auto;left:128px}html.i18n-rtl .main:has(.view.tpg) .modeg.fr-plusg{left:108px}}"
      + "@media(max-width:900px){.modeg.fr-plusg{display:none}}";
    document.head.appendChild(cs);
    var addBtn = function () {
      var g = document.getElementById("modeG");
      if (!g || document.getElementById("plusG")) return !!document.getElementById("plusG");
      var a = document.createElement("a");
      a.className = "btn modeg fr-plusg"; a.id = "plusG"; a.href = "/plus"; a.target = "_blank"; a.rel = "noopener";
      a.textContent = "Get Plus+"; a.title = "Family Remnants Plus";
      g.parentNode.insertBefore(a, g);
      return true;
    };
    if (!addBtn()) { var mo = new MutationObserver(function () { if (addBtn()) mo.disconnect(); }); mo.observe(document.documentElement, { childList: true, subtree: true }); }
  }

  // any answer 402 { plus } from the server opens the same window
  var f = window.fetch;
  if (f) window.fetch = function () {
    return f.apply(this, arguments).then(function (r) {
      if (r && r.status === 402) r.clone().json().then(function (j) { if (j && j.plus) FR.lock(j.plus === true ? null : j.plus, j.error); }).catch(function () {});
      return r;
    });
  };
})();
