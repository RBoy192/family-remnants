/* Tree view tools for familyremnants.com tree pages (loaded by siteTag in src/worker.js):
 *  - Saved views: name the tree as it looks now (who it starts from, who is selected, which branches are open,
 *    the Visibility numbers, any focus) and jump back to it from the "Saved views" button or keys 1-9.
 *    Kept on this device, per tree (localStorage "family-archive-views:<tree>").
 *  - Focus mode: dims everyone outside one family branch (a person, their husbands or wives, and all their
 *    descendants with their partners). Right-click a name > "Focus on this branch", or the Saved views menu.
 *    Esc or "Show everyone" ends it. Kept until the tab closes (sessionStorage).
 *  - Generation colours: Settings > Tree > Boxes > "Colour each generation" gives each generation a soft tint
 *    (localStorage "family-archive-gencol", on by default; 0 = turned off). Generations count from where the tree starts, so a person keeps
 *    their colour wherever you click. Colour-blind modes switch to a colour-blind safe set.
 *  - Keyboard shortcuts: "?" lists them.
 * Everything here works on the tree as drawn (#world), so no layout code changes. It reaches the page through window.__fr.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view")) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var SITE = window.__SITE || {};
  var TREE = SITE.base || location.pathname || "local";
  var BK = "family-archive-views:" + TREE, GK = "family-archive-gencol", FK = "family-archive-focus:" + TREE;
  var store = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var read = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "viewsCSS";
  css.textContent = [
    /* generation tints: soft, archival hues; brighter mixes in dark mode come from light-dark() */
    /* Dark mode is its own palette, not an inverted light one: six equal-lightness, low-chroma hues (OKLCH) alternating cool and warm,
       blended into the card in OKLab (no muddy sRGB browns), carried by a thin top accent and a tinted inner frame instead of a heavy fill. */
    ".box.vg0{--vg:light-dark(#5e8a58,oklch(.78 .08 150))}.box.vg1{--vg:light-dark(#4f74a3,oklch(.76 .085 250))}.box.vg2{--vg:light-dark(#b0862c,oklch(.8 .09 85))}",
    ".box.vg3{--vg:light-dark(#8a5a86,oklch(.77 .08 320))}.box.vg4{--vg:light-dark(#3d8580,oklch(.77 .07 195))}.box.vg5{--vg:light-dark(#a95f45,oklch(.77 .08 45))}",
    ":root.cv .box.vg0{--vg:#E69F00}:root.cv .box.vg1{--vg:#56B4E9}:root.cv .box.vg2{--vg:#009E73}:root.cv .box.vg3{--vg:#CC79A7}:root.cv .box.vg4{--vg:#0072B2}:root.cv .box.vg5{--vg:#D55E00}",
    ".box.vg2,.box.vg5{--vgw:8%;--vgwn:8}",
    ".box[class*=' vg']{--vgf:light-dark(color-mix(in srgb,var(--vg) 13%,var(--card)),color-mix(in oklab,var(--vg) var(--vgw,14%),var(--card)));--vgh:light-dark(color-mix(in srgb,var(--vg) 22%,var(--card)),color-mix(in oklab,var(--vg) calc(var(--vgwn,14) * 1.6%),var(--card)));--vgb:light-dark(color-mix(in srgb,var(--vg) 40%,transparent),color-mix(in oklab,var(--vg) 34%,transparent));--vgt:light-dark(transparent,color-mix(in oklab,var(--vg) 70%,transparent))}",
    "html.vt-gc #world .box[class*=' vg']:not(.on):not(.add):not(.ghost){background:var(--vgf);box-shadow:inset 0 2px 0 var(--vgt)}",
    "html.vt-gc #world .box[class*=' vg']:not(.on):not(.add):not(.ghost):hover{background:var(--vgh)}",
    "html.vt-gc #world .box[class*=' vg']:not(.add)::before{border-color:var(--vgb)}",
    /* focus mode */
    "html #world .box.vt-dim:not(.on){opacity:.22;filter:saturate(.3)}html #world .box.vt-dim:not(.on):hover{opacity:.6}",
    "#world svg.links path.vt-dim{opacity:.16}",
    "#world .box,#world svg.links path{transition:opacity .25s}",
    ".vt-pill{position:absolute;left:50%;top:84px;transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:10px;max-width:calc(100% - 32px);padding:6px 6px 6px 14px;border:1px solid var(--fern);border-radius:20px;background:var(--card);box-shadow:0 6px 18px rgb(16 24 40/.12);font-size:13px;white-space:nowrap}",
    ".vt-pill b{font:600 14px 'Source Serif 4',Georgia,serif;overflow:hidden;text-overflow:ellipsis}",
    ".vt-pill span{color:var(--mute)}",
    ".vt-pill button{height:28px;padding:0 12px;border-radius:14px;border:0;background:var(--fern);color:var(--fernink);cursor:pointer;font-size:12.5px;font-weight:500}",
    "@media(max-width:900px){.vt-pill{top:58px;font-size:12px}}",
    /* saved views menu */
    "#vtM{min-width:250px;max-width:min(340px,calc(100vw - 16px));max-height:min(70vh,520px);overflow:auto}",
    "#vtM .vt-row{display:flex;align-items:center;gap:2px}#vtM .vt-row>button:first-child{flex:1;min-width:0;display:flex;align-items:center;gap:8px}",
    "#vtM .vt-row>button:first-child span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    "#vtM kbd{font:500 11px Inter,system-ui,sans-serif;color:var(--mute);border:1px solid var(--line);border-radius:4px;padding:0 5px;margin-left:auto}",
    "#vtM .vt-x{flex:none;width:30px;padding:8px 0;text-align:center;color:var(--mute)}#vtM .vt-x:hover{color:light-dark(#b42318,#f97066)}",
    "#vtM .vt-empty{margin:0;padding:4px 10px 8px;color:var(--mute);font-size:12.5px;line-height:1.45}",
    "#vtM hr{border:0;border-top:1px solid var(--line);margin:4px 6px}",
    "#vtB svg{flex:none}@media(max-width:600px){#vtB{width:40px;padding:0}#vtB span{display:none}}",
    ".vt-keys{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;margin:6px 0 16px;font-size:14px;align-items:baseline}",
    ".vt-keys kbd{font:500 12px Inter,system-ui,sans-serif;border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;padding:1px 6px;background:var(--paper);white-space:nowrap}",
    ".vt-name{width:100%;height:40px;border:1px solid var(--line);border-radius:9px;padding:0 12px;background:var(--card);color:var(--ink);font:inherit;margin:4px 0 14px}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- generation colours ---------- */
  var gcOn = read(GK, 1) !== 0; /* on unless turned off (person, Dec 11: "have each generation coloured by default") */
  var gMemo = { P: null, m: null };
  function gens() {
    var P = F.P, st = F.state;
    if (gMemo.P === P && gMemo.m) return gMemo.m;
    var m = new Map(), seeds = [st.start].concat(st.people.map(function (p) { return p.id; }));
    seeds.forEach(function (s) {
      if (!P.has(s) || m.has(s)) return;
      m.set(s, 0);
      var q = [s];
      while (q.length) {
        var id = q.shift(), g = m.get(id);
        F.parents(id).forEach(function (x) { if (!m.has(x)) { m.set(x, g - 1); q.push(x); } });
        F.children(id).forEach(function (x) { if (!m.has(x)) { m.set(x, g + 1); q.push(x); } });
        F.partners(id).forEach(function (x) { if (!m.has(x)) { m.set(x, g); q.push(x); } });
      }
    });
    gMemo = { P: P, m: m };
    return m;
  }
  function paintGens(boxes) {
    document.documentElement.classList.toggle("vt-gc", gcOn);
    var m = gcOn ? gens() : null;
    boxes.forEach(function (b) {
      var want = "";
      if (m && b.dataset.id && m.has(b.dataset.id)) want = "vg" + (((m.get(b.dataset.id) % 6) + 6) % 6);
      for (var i = 0; i < 6; i++) if ("vg" + i !== want && b.classList.contains("vg" + i)) b.classList.remove("vg" + i);
      if (want && !b.classList.contains(want)) b.classList.add(want);
    });
  }
  function bindGenToggle() {
    var c = $("genC");
    if (!c || c.dataset.vt) return;
    c.dataset.vt = "1";
    c.checked = gcOn;
    c.addEventListener("change", function () { gcOn = c.checked; store(GK, gcOn ? 1 : 0); paint(); });
  }

  /* ---------- focus mode ---------- */
  var focus = null;
  try { focus = sessionStorage.getItem(FK) || null; } catch (e) {}
  function setFocus(id) {
    focus = id && F.P.has(id) ? id : null;
    try { if (focus) sessionStorage.setItem(FK, focus); else sessionStorage.removeItem(FK); } catch (e) {}
    paint();
  }
  /* turning Everyone on ends focus first, so nothing stays dimmed */
  window.addEventListener("fr-everyone", function (e) { if (e.detail && e.detail.on && focus) setFocus(null); });
  function branch(id) {
    var s = new Set([id]), st = [id];
    while (st.length) {
      var x = st.pop();
      F.children(x).forEach(function (c) { if (!s.has(c)) { s.add(c); st.push(c); } });
    }
    Array.from(s).forEach(function (x) { F.partners(x).forEach(function (q) { s.add(q); }); });
    return s;
  }
  /* path end points ("M x y", then H/V moves); a line belongs to the branch when every box it touches is in it */
  function ends(d) {
    var out = [], x = 0, y = 0, re = /([MHV])\s*(-?[\d.]+)(?:[ ,]+(-?[\d.]+))?/g, t;
    while ((t = re.exec(d))) {
      if (t[1] === "M") { x = +t[2]; y = +t[3]; } else if (t[1] === "H") x = +t[2]; else y = +t[2];
      out.push([x, y]);
    }
    return out;
  }
  function paintFocus(world, boxes) {
    var st = world.closest(".stage") || $("stage");
    var pill = st && st.querySelector(".vt-pill");
    if (focus && !F.P.has(focus)) focus = null;
    if (!focus) {
      if (pill) pill.remove();
      world.querySelectorAll(".vt-dim").forEach(function (e) { e.classList.remove("vt-dim"); });
      return;
    }
    var set = branch(focus), rects = [];
    boxes.forEach(function (b) {
      var id = b.dataset.id, dim = !id || !set.has(id);
      if (b.classList.contains("vt-dim") !== dim) b.classList.toggle("vt-dim", dim);
      rects.push({ id: id, in: !dim, x: parseFloat(b.style.left) || 0, y: parseFloat(b.style.top) || 0, w: parseFloat(b.style.width) || 0, h: parseFloat(b.style.height) || 0 });
    });
    var pad = 9;
    world.querySelectorAll("svg.links path").forEach(function (p) {
      var hitIn = false, hitOut = false;
      ends(p.getAttribute("d") || "").forEach(function (pt) {
        rects.forEach(function (r) {
          if (pt[0] >= r.x - pad && pt[0] <= r.x + r.w + pad && pt[1] >= r.y - pad && pt[1] <= r.y + r.h + pad) { if (r.in) hitIn = true; else hitOut = true; }
        });
      });
      var dim = hitOut || !hitIn;
      if (p.classList.contains("vt-dim") !== dim) p.classList.toggle("vt-dim", dim);
    });
    if (st) {
      if (!pill) {
        pill = document.createElement("div");
        pill.className = "vt-pill";
        pill.setAttribute("role", "status");
        st.appendChild(pill);
      }
      if (pill.dataset.id !== focus) {
        pill.dataset.id = focus;
        pill.innerHTML = '<span>Branch in focus</span><b data-i18n-skip>' + esc(F.label(F.P.get(focus))) + '</b><button type="button" data-vtexit="1">Show everyone</button>';
      }
    }
  }

  /* ---------- painting the tree as drawn ---------- */
  var raf = 0;
  function paint() {
    raf = 0;
    bindGenToggle();
    addViewsButton();
    var world = $("world");
    if (!world || F.ui.page !== "tree") return;
    var boxes = Array.prototype.slice.call(world.querySelectorAll(".box:not(.ghost)"));
    paintGens(boxes);
    paintFocus(world, boxes);
  }
  function soon() { if (!raf) raf = requestAnimationFrame(paint); }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) {
      var t = ms[i].target;
      if (t.id === "world" || t.id === "view" || t.id === "stage" || t.id === "modal" || (t.closest && t.closest("#world"))) { soon(); return; }
      for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType === 1 && (n.id === "ctx")) { ctxItem(n); } }
    }
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- right-click menu: Focus on this branch ---------- */
  function ctxItem(m) {
    if (F.ui.page !== "tree") return;
    var b0 = m.querySelector("[data-cid]");
    if (!b0) return;
    var id = b0.dataset.cid, p = F.P.get(id);
    if (!p || p.c || m.querySelector("[data-vtfocus]")) return;
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "menuitem");
    b.dataset.vtfocus = focus === id ? "" : id;
    b.textContent = focus === id ? "Show everyone" : "Focus on this branch";
    var after = m.querySelector('[data-ctx="root"]') || m.querySelector('[data-ctx="up"]') || m.querySelector('[data-ctx="down"]') || m.querySelector('[data-ctx="details"]');
    if (after && after.parentNode === m && after.nextSibling) m.insertBefore(b, after.nextSibling); else m.appendChild(b);
    /* keep it on screen after growing by one row */
    var r = m.getBoundingClientRect();
    if (r.bottom > innerHeight - 8) m.style.top = Math.max(8, parseFloat(m.style.top) - (r.bottom - innerHeight + 8) / uiz()) + "px";
  }
  function uiz() { var z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--uiz")); return document.documentElement.classList.contains("uiz") && z > 0 ? z : 1; }

  /* ---------- saved views ---------- */
  function views() { var v = read(BK, []); return Array.isArray(v) ? v : []; }
  var ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  function addViewsButton() {
    if (F.ui.page !== "tree") return;
    var col = document.querySelector("#view .chips.tcol");
    if (!col || $("vtB")) return;
    var b = document.createElement("button");
    b.className = "btn";
    b.id = "vtB";
    b.type = "button";
    b.title = "Save this view, or go back to one you saved";
    b.setAttribute("aria-haspopup", "menu");
    b.setAttribute("aria-expanded", "false");
    b.innerHTML = ICON + "<span>Saved views</span>";
    col.appendChild(b);
  }
  function closeMenu() { var m = $("vtM"); if (m) m.remove(); var b = $("vtB"); if (b) b.setAttribute("aria-expanded", "false"); }
  function openMenu() {
    closeMenu();
    F.hideCtx();
    var btn = $("vtB"), list = views(), sel = F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : null;
    var m = document.createElement("div");
    m.id = "vtM";
    m.className = "ctx";
    m.setAttribute("role", "menu");
    var h = '<div class="ctxh">Saved views</div>';
    if (!list.length) h += '<p class="vt-empty">Save the tree as it looks now, then come back to it with one tap.</p>';
    list.forEach(function (v, i) {
      h += '<div class="vt-row"><button type="button" role="menuitem" data-vtgo="' + i + '">' + ICON + '<span data-i18n-skip>' + esc(v.n) + '</span>' + (i < 9 ? '<kbd>' + (i + 1) + '</kbd>' : '') + '</button>' +
        '<button type="button" class="vt-x" data-vtdel="' + i + '" aria-label="Delete this saved view" title="Delete this saved view">&times;</button></div>';
    });
    h += '<button type="button" role="menuitem" data-vtsave="1">+ Save this view</button><hr>';
    if (focus) h += '<button type="button" role="menuitem" data-vtfocus="">Show everyone</button>';
    else if (sel) h += '<button type="button" role="menuitem" data-vtfocus="' + esc(sel) + '">Focus on this branch</button>';
    h += '<button type="button" role="menuitem" class="nokeys-h" data-vtkeys="1">Keyboard shortcuts</button>';
    m.innerHTML = h;
    document.body.appendChild(m);
    var r = btn.getBoundingClientRect(), mr = m.getBoundingClientRect(), z = uiz();
    m.style.left = Math.max(8, Math.min(r.right - mr.width, innerWidth - mr.width - 8)) / z + "px";
    m.style.top = Math.min(r.bottom + 6, innerHeight - mr.height - 8) / z + "px";
    btn.setAttribute("aria-expanded", "true");
    var f = m.querySelector("[role=menuitem]");
    if (f) f.focus();
  }
  function saveDialog() {
    closeMenu();
    var sel = F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : F.ui.root, p = F.P.get(sel);
    var def = p ? F.label(p) : "";
    F.openG('<h2>Save this view</h2><p>Give it a name you’ll recognise. It keeps who the tree starts from, who is selected, which branches are open and how far the tree reaches.</p>' +
      '<form id="vtF"><input class="vt-name" id="vtN" maxlength="60" autocomplete="off" aria-label="Name for this view" placeholder="For example: Grandma’s side">' +
      '<div class="acts"><button class="btn pri" type="submit">Save view</button><button class="btn ghost" type="button" data-gclose="1">Cancel</button></div></form>');
    var n = $("vtN");
    if (n) { n.value = def; setTimeout(function () { n.focus(); n.select(); }, 30); }
  }
  function saveView(name) {
    var list = views(), ui = F.ui;
    var v = { n: (name || "").trim().slice(0, 60) || "Saved view", root: ui.root, sel: ui.sel || null, exp: (F.expanded || []).slice(0, 400), v: { u: F.VIEW.u, v: F.VIEW.v, h: F.VIEW.h }, f: focus || null, t: Date.now() };
    var at = list.findIndex(function (x) { return x.n.toLowerCase() === v.n.toLowerCase(); });
    if (at >= 0) list[at] = v; else list.push(v);
    if (list.length > 30) list = list.slice(-30);
    store(BK, list);
    F.toast(at >= 0 ? "Saved view updated" : "View saved");
  }
  function goView(i) {
    var v = views()[i];
    if (!v) return;
    var P = F.P, ui = F.ui;
    if (!P.has(v.root)) { F.toast("The person this view started from is no longer in the tree."); return; }
    closeMenu();
    if (v.v) F.setVIEW(v.v);
    focus = v.f && P.has(v.f) ? v.f : null;
    try { if (focus) sessionStorage.setItem(FK, focus); else sessionStorage.removeItem(FK); } catch (e) {}
    ui.page = "tree";
    ui.root = v.root;
    ui.sel = v.sel && P.has(v.sel) ? v.sel : null;
    F.setExpanded((v.exp || []).filter(function (x) { return P.has(x); }));
    F.render(false);
    if (ui.sel) { F.panTo(ui.sel); if (F.dview) F.openDrawer(ui.sel, "view", undefined, true); } else F.centerFocus(true);
    soon();
  }
  function delView(i) {
    var list = views();
    if (!list[i]) return;
    list.splice(i, 1);
    store(BK, list.length ? list : null);
    openMenu();
  }

  /* ---------- keyboard shortcuts ---------- */
  function keysDialog() {
    closeMenu();
    var rows = [
      ["↑ ↓", "Go to a parent or a child"],
      ["← →", "Go to the next person on the same row"],
      ["Enter", "Open details"],
      ["1 – 9", "Go to a saved view"],
    ].concat(window.__frKeys ? window.__frKeys.list().map(function (a) { return [window.__frKeys.show(a.id), a.label]; }) : [
      ["I", "Show or hide in-laws' families"],
      ["P", "Print this view"],
      ["T", "Present the tree full screen, for a TV"],
      ["Y", "Watch the family grow through the years"],
      ["/  F", "Search by name"]
    ]).concat([
      ["Delete", "Delete the selected person"],
      ["Ctrl+Z", "Undo"],
      ["Ctrl+Y", "Redo"],
      ["Ctrl+S", "Save for everyone"],
      ["Esc", "Close, or show everyone again after focusing on a branch"],
      ["?", "Show these shortcuts"]
    ]);
    F.openG('<h2>Keyboard shortcuts</h2><div class="vt-keys">' + rows.map(function (r) { return '<kbd data-i18n-skip>' + esc(r[0]) + '</kbd><span>' + esc(r[1]) + '</span>'; }).join("") + '</div>' + (window.__frKeys ? '<p style="font-size:12.5px;color:var(--mute);margin:10px 0 0">' + esc("Change any of these in Settings, under Shortcuts.") + '</p>' : '') + '<div class="acts"><button class="btn pri" type="button" data-gclose="1">Done</button></div>');
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b;
    if ((b = t.closest("#vtB"))) { if ($("vtM")) closeMenu(); else openMenu(); return; }
    if ((b = t.closest("[data-vtgo]"))) { goView(+b.dataset.vtgo); return; }
    if ((b = t.closest("[data-vtdel]"))) { e.stopPropagation(); delView(+b.dataset.vtdel); return; }
    if ((b = t.closest("[data-vtsave]"))) { saveDialog(); return; }
    if ((b = t.closest("[data-vtkeys]"))) { keysDialog(); return; }
    if ((b = t.closest("[data-vtfocus]"))) { closeMenu(); F.hideCtx(); setFocus(b.dataset.vtfocus || null); return; }
    if ((b = t.closest("[data-vtexit]"))) { setFocus(null); return; }
    if ($("vtM") && !t.closest("#vtM")) closeMenu();
  });
  document.addEventListener("submit", function (e) {
    if (!e.target || e.target.id !== "vtF") return;
    e.preventDefault();
    saveView(($("vtN") || {}).value);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    F.closeG();
    var vb = $("vtB"); if (vb) vb.focus();
  });
  document.addEventListener("keydown", function (e) {
    var t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    var m = $("vtM");
    if (m && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      var bs = Array.prototype.slice.call(m.querySelectorAll("[role=menuitem]")), i = bs.indexOf(document.activeElement);
      e.preventDefault(); e.stopImmediatePropagation();
      var n = bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length];
      if (n) n.focus();
      return;
    }
    if (e.key === "Escape") {
      if (m) { e.stopImmediatePropagation(); closeMenu(); var vb = $("vtB"); if (vb) vb.focus(); return; }
      if (focus && !document.querySelector(".modal.open") && !$("ctx") && F.ui.page === "tree") setFocus(null);
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".modal.open")) return;
    if (e.key === "?" && !(window.matchMedia && matchMedia("(max-width:900px), (hover:none) and (pointer:coarse)").matches)) { e.preventDefault(); keysDialog(); return; }
    if (/^[1-9]$/.test(e.key) && F.ui.page === "tree" && views()[+e.key - 1]) { e.preventDefault(); goView(+e.key - 1); }
  }, true);

  soon();
})();
