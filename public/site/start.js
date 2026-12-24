/* Getting-started checklist (loaded by siteTag in src/worker.js after onboard.js).
 * One small card in the corner of a young tree: add your details, add your parents, add a photo, invite a relative,
 * take the tour. Each line ticks itself when it is true (and stays ticked), one tap on a line jumps to the right place,
 * the cross hides the card for good on this device. Settings > General > "Show the getting-started list" brings it back.
 * State is kept per tree in localStorage "fr-start:<tree>" = {x: hidden, d: {step: 1}}. Owners and the local starter
 * tree only; never while the first-run steps are open. */
(function () {
  "use strict";
  var F = window.__fr, S = window.__SITE || {};
  if (!F || window.__frStart) return;
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var KEY = "fr-start:" + (S.base || "start");
  var allowed = (S.mode === "owner" || S.mode === "local") && !S.invite && !S.limited && !S.role && !F.RO;
  if (!allowed) return;
  function load() { try { var j = JSON.parse(localStorage.getItem(KEY) || "{}"); j.d = j.d || {}; return j; } catch (e) { return { d: {} }; } }
  function save(j) { try { localStorage.setItem(KEY, JSON.stringify(j)); } catch (e) {} }
  var rec = load(), card = null, members = null, lastMem = 0;
  var canInvite = S.mode === "owner" && !S.offline && !S.vault && !!S.user;

  function me() { var st = F.state; return st && st.people && st.people.find(function (p) { return p.id === st.start; }); }
  function hasPhoto() { var st = F.state; return !!(st && st.people.some(function (p) { return (p.docs || []).some(function (d) { try { return F.fileImg(d); } catch (e) { return false; } }); })); }
  function tourSeen() { try { var j = JSON.parse(localStorage.getItem("family-archive-tour2") || "{}"); return !!(j.done && j.done.length); } catch (e) { return false; } }
  var STEPS = [
    { k: "you", t: "Add your name", test: function () { var p = me(); var n = p && (p.n || "").trim(); return !!n && n !== "Your name"; }, go: function () { openMe(); } },
    { k: "par", t: "Add your parents", test: function () { var p = me(); return !!(p && (p.f || p.m)); }, go: function () { openMe(".addrel"); } },
    { k: "pic", t: "Add a photo", test: hasPhoto, go: function () { openMe("[data-story]", true); } },
    { k: "inv", t: "Invite a relative", test: function () { return !!(members && members > 0); }, go: function () { var b = document.getElementById("shareB"); if (b) b.click(); }, off: !canInvite },
    { k: "tour", t: "Take the quick tour", test: tourSeen, go: function () { if (window.__frTour) window.__frTour.open(); }, mark: true }
  ].filter(function (s) { return !s.off; });

  function openMe(sel, click) {
    var id = F.state.start;
    try { F.select(id, true); } catch (x) {}
    try { F.openDrawer(id); F.showPane(); } catch (x) {}
    if (!sel) return;
    var n = 0, iv = setInterval(function () {
      var el = document.querySelector("#dbody " + sel);
      if (!el && ++n < 12) return; clearInterval(iv); if (!el) return;
      var box = el.closest(".rel,.addrel") || el;
      try { box.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (x) { box.scrollIntoView(); }
      box.classList.add("frs-pulse"); setTimeout(function () { box.classList.remove("frs-pulse"); }, 3500);
      if (click) setTimeout(function () { el.click(); }, 350);
    }, 150);
  }

  var css = document.createElement("style");
  css.textContent = ".frs{position:fixed;left:16px;bottom:16px;z-index:9200;width:min(320px,calc(100vw - 32px));background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:14px 16px 10px;box-shadow:0 10px 40px #0003;font:14px/1.4 Inter,system-ui,sans-serif}"
    + "html.has-ptab .frs{bottom:calc(var(--ptab-h,56px) + env(safe-area-inset-bottom) + 12px)}"
    + ".frs-h{display:flex;align-items:center;gap:8px}.frs-h b{flex:1;font:600 17px 'Source Serif 4',Georgia,serif}.frs-h span{color:var(--mute);font-size:12.5px}"
    + ".frs-x,.frs-m{border:0;background:none;color:var(--mute);cursor:pointer;font:20px/1 Inter,sans-serif;padding:2px 4px}.frs-m{font-size:16px}"
    + ".frs-bar{height:4px;border-radius:9px;background:var(--line);margin:10px 0 6px;overflow:hidden}.frs-bar i{display:block;height:100%;background:var(--fern);transition:width .4s}"
    + ".frs ul{list-style:none;margin:0;padding:0}.frs li button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:var(--ink);font:14px Inter,sans-serif;text-align:start;padding:9px 2px;cursor:pointer;border-radius:8px}"
    + ".frs li button:hover{background:color-mix(in srgb,var(--fern) 8%,transparent)}.frs li button:focus-visible{outline:2px solid var(--fern);outline-offset:1px}"
    + ".frs-c{flex:none;width:20px;height:20px;border-radius:50%;border:1.5px solid var(--line);display:flex;align-items:center;justify-content:center;color:var(--fernink)}"
    + ".frs li.on .frs-c{background:var(--fern);border-color:var(--fern)}.frs li.on .frs-t{color:var(--mute);text-decoration:line-through}.frs-c svg{display:none}.frs li.on .frs-c svg{display:block}"
    + ".frs.min ul,.frs.min .frs-bar{display:none}.frs.min{padding-bottom:12px}.frs-done{margin:8px 0 4px;color:var(--mute)}"
    + ".frs-pulse{border-radius:12px;outline:2px solid var(--fern);outline-offset:6px}"
    + "@media(max-width:700px){.frs{left:10px;width:min(300px,calc(100vw - 20px))}}";
  document.head.appendChild(css);

  function refresh() {
    if (!card) return;
    var n = 0;
    STEPS.forEach(function (s) { if (rec.d[s.k] || s.test()) { if (!rec.d[s.k]) { rec.d[s.k] = 1; save(rec); } } if (rec.d[s.k]) n++; });
    var ul = card.querySelector("ul"); ul.innerHTML = "";
    STEPS.forEach(function (s) {
      var li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; if (rec.d[s.k]) li.className = "on";
      b.innerHTML = "<span class=\"frs-c\" aria-hidden=\"true\"><svg width=\"12\" height=\"12\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 12.5l4.5 4.5L19 7.5\"/></svg></span><span class=\"frs-t\"></span>";
      b.querySelector(".frs-t").textContent = T(s.t);
      b.onclick = function () { if (window.innerWidth <= 720) { card.classList.add("min"); var mb = card.querySelector("[data-m]"); mb.textContent = "+"; mb.setAttribute("aria-expanded", "false"); } if (s.mark) { rec.d[s.k] = 1; save(rec); } s.go(); setTimeout(refresh, 400); };
      li.appendChild(b); ul.appendChild(li);
    });
    card.querySelector(".frs-bar i").style.width = Math.round(100 * n / STEPS.length) + "%";
    card.querySelector(".frs-n").textContent = T("{0} of {1} done").replace("{0}", n).replace("{1}", STEPS.length);
    var fin = n === STEPS.length; card.querySelector(".frs-done").hidden = !fin;
  }
  function loadMembers() {
    if (!canInvite || (members && members > 0) || Date.now() - lastMem < 5000) return; lastMem = Date.now();
    fetch(S.base + "/api/members", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.members) { members = j.members.length; refresh(); } }, function () {});
  }
  function hide(forever) { if (card) { card.remove(); card = null; } clearInterval(iv); if (forever) { rec.x = 1; save(rec); } }
  function show() {
    if (card) return; rec.x = 0; save(rec);
    card = document.createElement("div"); card.className = "frs"; card.setAttribute("role", "region"); card.setAttribute("aria-label", T("Getting started"));
    card.innerHTML = "<div class=\"frs-h\"><b></b><span class=\"frs-n\"></span><button class=\"frs-m\" type=\"button\" data-m aria-expanded=\"true\">–</button><button class=\"frs-x\" type=\"button\" data-x>×</button></div><div class=\"frs-bar\"><i></i></div><ul></ul><div class=\"frs-done\" hidden></div>";
    card.querySelector("b").textContent = T("Getting started");
    card.querySelector("[data-m]").setAttribute("aria-label", T("Shrink"));
    card.querySelector("[data-x]").setAttribute("aria-label", T("Hide for good. You can bring it back in Settings."));
    card.querySelector("[data-x]").title = T("Hide for good. You can bring it back in Settings.");
    card.querySelector(".frs-done").textContent = T("All done. Your tree is off to a good start.");
    card.addEventListener("click", function (e) {
      var m = e.target.closest("[data-m]"), x = e.target.closest("[data-x]");
      if (m) { var mn = card.classList.toggle("min"); m.setAttribute("aria-expanded", mn ? "false" : "true"); m.textContent = mn ? "+" : "–"; m.setAttribute("aria-label", T(mn ? "Open" : "Shrink")); }
      if (x) hide(true);
    });
    document.body.appendChild(card); refresh(); loadMembers();
    iv = setInterval(function () { if (document.hidden) return; refresh(); loadMembers(); }, 2500);
  }
  var iv = 0;
  /* the card waits while the first-run steps (or the setup box) are open, and only shows on a young tree */
  function ready() { return !(window.__frOnboard && window.__frOnboard.active) && !document.querySelector(".fro-coach,.fro-sc"); }
  function young() { var st = F.state; return !!(st && st.people && st.people.length <= 25); }
  window.__frStart = { show: function () { show(); }, hide: function () { hide(true); } };
  if (!rec.x && young()) {
    var all = STEPS.every(function (s) { return rec.d[s.k]; });
    var w = setInterval(function () { if (!ready()) return; clearInterval(w); if (!rec.x && !all) show(); }, 1500);
  }
  /* Settings > General: put the list back */
  function addSetting() {
    var t = document.getElementById("tourB"); if (!t || document.getElementById("startB")) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.id = "startB"; b.style.marginLeft = "8px"; b.textContent = T("Show the getting-started list");
    b.onclick = function () { try { F.closeSettings(); } catch (e) {} show(); };
    t.parentNode.appendChild(b);
  }
  addSetting();
  /* a tour click inside Settings closes it; a relative's invite made in the share panel is noticed on the next check */
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".fr-card,.fr-invite")) { lastMem = 0; setTimeout(loadMembers, 1500); } }, true);
})();
