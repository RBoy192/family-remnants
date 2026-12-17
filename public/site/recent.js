/* Recent changes panel: click the "Synced" pill above the zoom buttons and a panel grows up out of it with the last
 * 10 changes made to the tree (who, what, when). It reads the tree's own change log (state.log, saved with the tree, so it
 * includes other people's edits). A row opens the person it changed; "See all history" opens the History dialog.
 * View-only links have no pill, but get the unsaved-changes list in the sidebar box. Text goes through i18n like everything else. */
(function () {
  "use strict";
  var F = window.__fr, S = window.__SITE || {};
  if (!F || !document.getElementById("view")) return;
  var N = 10, panel = null;
  var css = document.createElement("style");
  css.setAttribute("data-keep", ""); css.id = "recentCSS";
  css.textContent = [
    ".fr-sync{cursor:pointer}",
    ".fr-sync:focus-visible{outline:2px solid var(--fern,#3f7a4f);outline-offset:2px}",
    ".fr-sync .fr-car{width:10px;height:10px;margin-left:2px;flex:none;opacity:.6;transition:transform .2s}",
    ".fr-sync.open .fr-car{transform:rotate(180deg)}",
    ".fr-rc{position:absolute;z-index:7;left:16px;width:min(360px,calc(100% - 32px));max-height:min(420px,calc(100% - 140px));display:flex;flex-direction:column;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 10px 30px rgb(16 24 40/.18);font:14px/1.35 Inter,system-ui,sans-serif;transform-origin:bottom left;animation:fr-rc-in .18s ease-out}",
    "@keyframes fr-rc-in{from{opacity:0;transform:translateY(8px) scale(.94)}to{opacity:1;transform:none}}",
    "@media (prefers-reduced-motion:reduce){.fr-rc{animation:none}.fr-sync .fr-car{transition:none}}",
    ".fr-rc h3{margin:0;padding:12px 14px 8px;font:600 12px/1.2 Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}",
    ".fr-rc ol{list-style:none;margin:0;padding:0 6px;overflow:auto;flex:1 1 auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch}",
    ".fr-rc li{margin:0}",
    ".fr-rc .rcr{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:8px;border-radius:9px;cursor:default}",
    ".fr-rc button.rcr{cursor:pointer}",
    ".fr-rc button.rcr:hover,.fr-rc button.rcr:focus-visible{background:color-mix(in srgb,var(--fern,#3f7a4f) 12%,transparent);outline:0}",
    ".fr-rc .rcm{display:block;font-weight:500;overflow-wrap:anywhere}",
    ".fr-rc .rcw{display:block;margin-top:2px;font-size:12.5px;color:var(--mute)}",
    ".fr-rc .rce{padding:6px 14px 14px;color:var(--mute)}",
    ".fr-rc .rcf{border-top:1px solid var(--line);padding:8px 10px}",
    ".fr-rc .rcf button{border:0;background:none;color:var(--fern,#3f7a4f);font:600 13px Inter,system-ui,sans-serif;cursor:pointer;padding:6px;border-radius:8px;text-decoration:underline}",
    "@media (max-width:900px){.fr-rc{left:10px;width:calc(100% - 20px)}}",
    ".fr-rc.sheet{position:fixed;left:10px;right:10px;width:auto;bottom:calc(env(safe-area-inset-bottom) + 76px);max-height:60vh;z-index:80;transform-origin:bottom center}",
    "html.has-ptab .p2-live{cursor:pointer}",
    ".rc-box{cursor:pointer}.rc-box:focus-visible{outline:2px solid var(--fern,#3f7a4f);outline-offset:2px}",
    ".rc-in{list-style:none;margin:2px 0 0;padding:0;border-top:1px solid var(--line);max-height:260px;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;cursor:default}",
    ".rc-in li{margin:0}.rc-in .rcr{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;font-size:13px;padding:7px 4px;border-radius:8px}",
    ".rc-in button.rcr{cursor:pointer}.rc-in button.rcr:hover,.rc-in button.rcr:focus-visible{background:color-mix(in srgb,var(--fern,#3f7a4f) 12%,transparent);outline:0}",
    ".rc-in .rcm{display:block;font-weight:500;overflow-wrap:anywhere}.rc-in .rcw{display:block;font-size:12px;color:var(--mute)}"
  ].join("\n");
  document.head.appendChild(css);

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function when(t) {
    var s = Math.round((Date.now() - new Date(t).getTime()) / 1000);
    if (isNaN(s)) return "";
    if (s < 60) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    if (s < 604800) return Math.round(s / 86400) + " d ago";
    return new Date(t).toLocaleDateString();
  }
  function personOf(e, P) {
    var d = e.d || [];
    for (var i = 0; i < d.length; i++) if (d[i].i && P.has(d[i].i)) return d[i].i;
    return "";
  }
  function items() {
    var st = F.state, log = (st && st.log) || [], out = [];
    for (var i = log.length - 1; i >= 0 && out.length < N; i--) if (log[i] && log[i].m) out.push(log[i]);
    return out;
  }
  var sig = "";
  function fill(force) {
    if (!panel) return;
    var list0 = items(), g = list0.map(function (e) { return e.t + e.m + (e.by || ""); }).join("|") + "#" + (F.P ? F.P.size : 0);
    if (!force && g === sig) return; sig = g;
    var P = F.P, list = items(), h = '<h3>Recent changes</h3>';
    if (!list.length) h += '<p class="rce">No changes yet.</p>';
    else {
      h += "<ol>";
      list.forEach(function (e, k) {
        var id = P ? personOf(e, P) : "", who = e.by || "Someone", body = '<span class="rcm">' + esc(e.m) + '</span><span class="rcw">' + esc(who) + " · " + esc(when(e.t)) + "</span>";
        h += "<li>" + (id ? '<button type="button" class="rcr" data-id="' + esc(id) + '">' + body + "</button>" : '<span class="rcr">' + body + "</span>") + "</li>";
      });
      h += "</ol>";
    }
    h += '<div class="rcf"><button type="button" data-all>See all history</button></div>';
    panel.innerHTML = h;
  }
  function pos() {
    var st = document.getElementById("stage"), pl = st && st.querySelector(".fr-sync");
    if (!panel || !pl || panel.classList.contains("sheet")) return;
    if (pl.offsetParent === st) { panel.style.left = pl.offsetLeft + "px"; panel.style.bottom = (st.clientHeight - pl.offsetTop + 8) + "px"; }
    if (st.clientWidth <= 900) panel.style.left = "";
  }
  function close() {
    if (panel) { panel.remove(); panel = null; }
    var pl = document.querySelector(".fr-sync"); if (pl) { pl.classList.remove("open"); pl.setAttribute("aria-expanded", "false"); }
  }
  function open(pl) {
    var st = document.getElementById("stage"); if (!st) return;
    var sheet = !pl;
    panel = document.createElement("div"); panel.className = "fr-rc"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Recent changes");
    panel.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    panel.addEventListener("wheel", function (e) { e.stopPropagation(); }, { passive: true }); // belt and braces: the list scrolls, the tree stays put
    panel.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-all")) { close(); var hb = document.getElementById("histB"); if (hb) hb.click(); return; }
      var id = b.getAttribute("data-id"); if (!id) return;
      close();
      try { if (F.select) F.select(id, true); else F.openDrawer(id); if (F.locate) F.locate(id); if (F.showPane) F.showPane(); if (F.openDrawer) F.openDrawer(id); } catch (x) {}
    });
    if (sheet) { panel.classList.add("sheet"); document.body.appendChild(panel); } else st.appendChild(panel);
    fill(true); pos();
    if (pl) { pl.classList.add("open"); pl.setAttribute("aria-expanded", "true"); }
  }
  function ready(pl) { // give the pill its button role and arrow once
    if (pl.dataset.rc) return; pl.dataset.rc = "1";
    pl.setAttribute("role", "button"); pl.setAttribute("tabindex", "0"); pl.setAttribute("aria-haspopup", "dialog"); pl.setAttribute("aria-expanded", "false");
    pl.title = "Show recent changes";
    pl.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === pl) { e.preventDefault(); toggle(pl); } });
  }
  function toggle(pl) { if (panel) close(); else open(pl); }
  document.addEventListener("click", function (e) {
    var lv = e.target.closest && e.target.closest(".p2-live"); // phones: the pill is hidden, the brief status note opens it as a sheet
    if (lv && !e.target.closest("button") && document.documentElement.classList.contains("has-ptab")) { if (panel) close(); else open(null); return; }
    var pl = e.target.closest && e.target.closest(".fr-sync");
    if (pl) { if (e.target.closest("button")) return; ready(pl); toggle(pl); return; }
    if (panel && !panel.contains(e.target)) close();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel) { close(); var pl = document.querySelector(".fr-sync"); if (pl) pl.focus(); } });
  // The sidebar's save box ("1 unsaved change") opens the same kind of list: the edits not saved yet (newest first)
  var box = document.getElementById("save"), list2 = null;
  function unsaved() {
    var st = F.state, log = (st && st.log) || [], out = [], want = Math.min(N, parseInt((document.getElementById("saveT") || {}).textContent, 10) || 0);
    for (var i = log.length - 1; i >= 0 && out.length < want; i--) if (log[i] && log[i].m) out.push(log[i]);
    return out;
  }
  function fillBox() {
    if (!list2) return;
    var P = F.P, l = unsaved(), h = "";
    l.forEach(function (e) {
      var id = P ? personOf(e, P) : "", body = '<span class="rcm">' + esc(e.m) + '</span><span class="rcw">' + esc(when(e.t)) + "</span>";
      h += "<li>" + (id ? '<button type="button" class="rcr" data-id="' + esc(id) + '">' + body + "</button>" : '<span class="rcr">' + body + "</span>") + "</li>";
    });
    list2.innerHTML = h || '<li class="rce">Nothing to show.</li>';
  }
  if (box) {
    box.classList.add("rc-box"); box.setAttribute("tabindex", "0"); box.setAttribute("role", "button"); box.setAttribute("aria-expanded", "false"); box.title = "Show what changed";
    var toggleBox = function () {
      if (list2) { list2.remove(); list2 = null; box.setAttribute("aria-expanded", "false"); return; }
      if (!/^\d/.test(document.getElementById("saveT").textContent)) return; // nothing unsaved: nothing to list
      list2 = document.createElement("ol"); list2.className = "rc-in"; box.insertBefore(list2, box.querySelector("button#saveB") || null);
      box.setAttribute("aria-expanded", "true"); fillBox();
    };
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (b && b.getAttribute("data-id")) { var id = b.getAttribute("data-id"); try { if (F.select) F.select(id, true); else F.openDrawer(id); if (F.locate) F.locate(id); if (F.showPane) F.showPane(); if (F.openDrawer) F.openDrawer(id); } catch (x) {} return; }
      if (b) return; toggleBox();
    });
    box.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === box) { e.preventDefault(); toggleBox(); } });
    new MutationObserver(function () { if (list2) { if (!/^\d/.test(document.getElementById("saveT").textContent)) { list2.remove(); list2 = null; box.setAttribute("aria-expanded", "false"); } else fillBox(); } }).observe(document.getElementById("saveT"), { childList: true, characterData: true, subtree: true });
  }
  // the pill gets redrawn on every status change: keep the arrow, button role and the panel in step
  function tick() {
    var pl = document.querySelector("#stage .fr-sync");
    if (pl) { ready(pl); if (!pl.querySelector(".fr-car")) { var s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("class", "fr-car"); s.setAttribute("viewBox", "0 0 10 10"); s.setAttribute("aria-hidden", "true"); s.innerHTML = '<path d="M2 6.5 5 3.5 8 6.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'; pl.appendChild(s); } }
    else if (panel && !panel.classList.contains("sheet")) close();
    if (panel) { fill(); pos(); }
  }
  setInterval(function () { if (panel) fill(true); }, 30000);
  new MutationObserver(tick).observe(document.getElementById("view"), { childList: true, subtree: true, characterData: true });
  window.addEventListener("resize", pos);
  tick();
})();
