/* Tree bar for familyremnants.com tree pages (loaded by siteTag in src/worker.js, after views.js):
 *  - In-laws toggle: one tap shows or hides the families of husbands and wives who married in (their parents,
 *    brothers and sisters). Husbands and wives themselves stay beside their partner. It is the same setting as
 *    Settings > Tree > "Blood relatives only" (look().blood in localStorage "family-archive-look"), so the two
 *    always agree. Key: I.
 *  - Print this view: prints the tree as it is on screen now (or everything open), on a chosen paper size,
 *    fitted to one page or spread over several pages to tape together. Light paper by default so dark mode
 *    doesn't print a dark page. Key: P (Ctrl+P stays Import or export). Settings in localStorage "family-archive-printview".
 * The in-laws switch is a pill in the tree window's top-left corner; Print is the last button of the zoom bar. Nothing here changes how the tree is laid out;
 * it reaches the page through window.__fr (blood, setBlood, sceneSVG, SC, ui).
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || !("setBlood" in F)) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "treebarCSS";
  css.textContent = [
    ".tb-pill{position:absolute;left:16px;top:16px;z-index:7;display:flex;align-items:center;gap:7px;height:34px;padding:0 10px 0 11px;border:1px solid var(--line);border-radius:17px;background:var(--card);color:var(--ink);font:500 13px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgb(16 24 40/.08);transition:border-color .18s,background .18s}",
    ".tb-pill:hover{border-color:color-mix(in srgb,var(--fern) 45%,var(--line))}.tb-pill:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    "#tbIn svg{flex:none;color:var(--mute)}#tbIn[aria-pressed=true] svg{color:var(--fern)}",
    "#tbEv{top:58px}#tbEv[aria-pressed=true]{border-color:var(--fern)}#tbEv svg{flex:none;color:var(--mute)}#tbEv[aria-pressed=true] svg{color:var(--fern)}",
    "@media(max-width:900px){.tb-pill{left:10px;top:10px}#tbEv{top:54px}}",
    "#stage:has(#tbPr) .hint{left:264px}",
    "#tbIn .tb-sw,#tbEv .tb-sw{position:relative;width:26px;height:15px;border-radius:8px;background:color-mix(in srgb,var(--mute) 45%,transparent);flex:none;transition:background .18s}",
    "#tbIn .tb-sw::after,#tbEv .tb-sw::after{content:'';position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;background:var(--card);box-shadow:0 1px 2px rgb(0 0 0/.25);transition:transform .18s}",
    "#tbIn[aria-pressed=true] .tb-sw,#tbEv[aria-pressed=true] .tb-sw{background:var(--fern)}#tbIn[aria-pressed=true] .tb-sw::after,#tbEv[aria-pressed=true] .tb-sw::after{transform:translateX(11px)}",
    "@media(max-width:600px){#tbIn .tb-l,#tbEv .tb-l{display:none}}",
    "@media(prefers-reduced-motion:reduce){.tb-pill .tb-sw,.tb-pill .tb-sw::after{transition:none}}",
    /* print dialog */
    "html #gmodal.pv-wide{width:min(820px,calc(100vw - 32px))}html.uiz body #gmodal.pv-wide{width:min(820px,calc(100vw / var(--uiz) - 32px))}",
    ".pv-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-top:6px}.pv-row>label{flex:1 1 150px;min-width:0}.pv-row>#pvPaL{flex:1 1 290px}.pv-row select{width:100%}",
    ".pv-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;margin-top:4px}",
    ".pv-seg button{height:34px;padding:0 14px;border:0;background:var(--card);color:var(--ink);font:inherit;font-size:13.5px;cursor:pointer}",
    ".pv-seg button+button{border-left:1px solid var(--line)}",
    ".pv-seg button[aria-pressed=true]{background:var(--sel);color:var(--ink);box-shadow:inset 0 -2px 0 var(--fern);font-weight:500}",
    ".pv-seg button:focus-visible{outline:2px solid var(--fern);outline-offset:-2px}",
    ".pv-grp{display:flex;flex-wrap:wrap;gap:6px 18px;margin:4px 0 2px}.pv-grp>div{display:flex;flex-direction:column;gap:2px;font-size:12.5px;color:var(--mute)}",
    ".pv-f .chk{margin-top:6px}",
    ".pv-prev{position:relative;height:min(46vh,460px);margin:12px 0 4px;padding:12px;border-radius:10px;background:color-mix(in srgb,var(--ink) 9%,var(--panel));overflow:hidden}",
    ".pv-prev iframe{display:block;border:0;transform-origin:0 0;background:transparent}",
    ".pv-note{margin:4px 0 0;font-size:12.5px;color:var(--mute)}",
    "@media (max-width:640px){.pv-row>label{flex-basis:100%}.pv-prev{height:40vh}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- the buttons, in a row with Saved views ---------- */
  var IN_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2.5 20a5.5 5.5 0 0 1 11 0M10.5 20a5.5 5.5 0 0 1 11 0"/></svg>';
  var PR_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="9" rx="1.5"/><path d="M7 14h10v7H7z"/></svg>';
  function syncIn() {
    var b = $("tbIn"); if (!b) return;
    var on = !F.blood;
    b.setAttribute("aria-pressed", String(on));
    b.title = T(on ? "In-laws' families are showing. Tap to hide them (husbands and wives stay)." : "In-laws' families are hidden. Tap to show them.");
  }
  var EV_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="12" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5v4M5 16.5v-3h14v3M12 11.5v5"/></svg>';
  function syncEv() {
    var b = $("tbEv"); if (!b) return;
    b.setAttribute("aria-pressed", String(!!F.every));
    b.title = T(F.every ? "Everyone is open. Tap to go back to the normal view." : "Open every card on the tree at once.");
  }
  function addButtons() {
    if (F.ui.page !== "tree") return;
    var stage = $("stage"); if (!stage) return;
    if (!$("tbIn")) {
      var a = document.createElement("button");
      a.className = "tb-pill"; a.id = "tbIn"; a.type = "button";
      a.innerHTML = IN_ICON + '<span class="tb-l">In-laws</span><span class="tb-sw" aria-hidden="true"></span>';
      a.setAttribute("aria-label", "Show in-laws' families");
      a.addEventListener("pointerdown", function (e) { e.stopPropagation(); }); /* not the start of a drag */
      stage.appendChild(a);
    }
    if (!$("tbEv")) {
      var ev = document.createElement("button");
      ev.className = "tb-pill"; ev.id = "tbEv"; ev.type = "button";
      ev.innerHTML = EV_ICON + '<span class="tb-l">Everyone</span><span class="tb-sw" aria-hidden="true"></span>';
      ev.setAttribute("aria-label", "Open every card");
      ev.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
      stage.appendChild(ev);
    }
    syncEv();
    var zoom = stage.querySelector(".zoom"), fit = zoom && zoom.querySelector("[data-fit]");
    if (zoom && fit && !$("tbPr")) {
      var p = document.createElement("button");
      p.className = "zb"; p.id = "tbPr"; p.type = "button"; p.title = "Print this view"; p.setAttribute("aria-label", "Print this view");
      p.innerHTML = PR_ICON;
      zoom.appendChild(p);
    }
    syncIn();
  }
  var raf = 0;
  function soon() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; addButtons(); }); }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t.id === "view" || t.id === "stage") { soon(); return; } }
  }).observe(document.getElementById("view"), { childList: true, subtree: true });
  addButtons(); setTimeout(addButtons, 0);

  function toggleIn() {
    var hide = !F.blood;
    F.setBlood(hide);
    syncIn();
    F.toast(T(hide ? "In-laws' families hidden" : "In-laws' families showing"));
  }

  function toggleEv() {
    var on = !F.every;
    F.setEvery(on);
    syncEv();
    F.toast(T(on ? "Everyone is open" : "Back to the normal view"));
  }

  /* ---------- print this view ---------- */
  var SIZES = [
    ["a5", "A5", 148, 210, "mm"], ["b5", "B5", 176, 250, "mm"], ["a4", "A4", 210, 297, "mm"], ["a3", "A3", 297, 420, "mm"],
    ["letter", "US Letter", 215.9, 279.4, "in"], ["legal", "US Legal", 215.9, 355.6, "in"], ["tabloid", "Tabloid (Ledger)", 279.4, 431.8, "in"]
  ];
  var PAPER = {};
  SIZES.forEach(function (s) {
    var r = function (v) { return Math.round(v * 10) / 10; };
    var mm = Math.round(s[2]) + " × " + Math.round(s[3]) + " mm", inch = r(s[2] / 25.4) + " × " + r(s[3] / 25.4) + " in";
    PAPER[s[0]] = { w: s[2], h: s[3], name: s[1], label: s[1] + " · " + (s[4] === "in" ? inch + " (" + mm + ")" : mm + " (" + inch + ")") };
  });
  var US = /^en-(US|CA)|-(US|CA|MX|PH)$/i.test(navigator.language || "");
  var PK = "family-archive-printview";
  var opt = { area: "screen", paper: US ? "letter" : "a4", orient: "auto", pages: 1, light: 1, title: 1 };
  try {
    var o = JSON.parse(localStorage.getItem(PK) || "null");
    if (o) {
      if (o.area === "screen" || o.area === "all") opt.area = o.area;
      if (PAPER[o.paper]) opt.paper = o.paper;
      if (/^(auto|portrait|landscape)$/.test(o.orient)) opt.orient = o.orient;
      if ([1, 2, 4, 6, 9].indexOf(o.pages) >= 0) opt.pages = o.pages;
      opt.light = o.light === 0 ? 0 : 1; opt.title = o.title === 0 ? 0 : 1;
    }
  } catch (e) {}
  function keep() { try { localStorage.setItem(PK, JSON.stringify(opt)); } catch (e) {} }

  /* the part of the tree to print, in tree coordinates: what the tree window shows now, grown to take in any card cut by its edge */
  function region(area) {
    var SC = F.SC, world = $("world"), stage = $("stage");
    if (!SC || !SC.items || !SC.items.size || !world || !stage) return null;
    var its = []; SC.items.forEach(function (i) { its.push(i); });
    var bb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    its.forEach(function (i) { bb.x0 = Math.min(bb.x0, i.x); bb.y0 = Math.min(bb.y0, i.y); bb.x1 = Math.max(bb.x1, i.x + i.w); bb.y1 = Math.max(bb.y1, i.y + i.h); });
    var pad = 24, all = { x0: bb.x0 - pad, y0: bb.y0 - pad, x1: bb.x1 + pad, y1: bb.y1 + pad };
    if (area === "all") return all;
    /* how the tree is drawn on screen: find one drawn card and compare its size and place with the layout */
    var map = null;
    for (var k = 0; k < its.length && !map; k++) {
      var i = its[k], el = i.key != null ? world.querySelector('.box[data-k="' + String(i.key).replace(/"/g, '\\"') + '"]') : null;
      if (!el) continue;
      var r = el.getBoundingClientRect(); if (!r.width || !i.w) continue;
      var z = r.width / i.w; map = { z: z, ox: r.left - i.x * z, oy: r.top - i.y * z };
    }
    if (!map) return all;
    var s = stage.getBoundingClientRect();
    var v = { x0: (s.left - map.ox) / map.z, y0: (s.top - map.oy) / map.z, x1: (s.right - map.ox) / map.z, y1: (s.bottom - map.oy) / map.z };
    var out = { x0: Math.max(v.x0, all.x0), y0: Math.max(v.y0, all.y0), x1: Math.min(v.x1, all.x1), y1: Math.min(v.y1, all.y1) };
    var seen = 0;
    its.forEach(function (i) {
      if (i.x + i.w < v.x0 || i.x > v.x1 || i.y + i.h < v.y0 || i.y > v.y1) return;
      seen++;
      out.x0 = Math.min(out.x0, i.x - 12); out.y0 = Math.min(out.y0, i.y - 12); out.x1 = Math.max(out.x1, i.x + i.w + 12); out.y1 = Math.max(out.y1, i.y + i.h + 12);
    });
    if (!seen || out.x1 <= out.x0 || out.y1 <= out.y0) return all;
    return out;
  }

  /* the tree picture: lines from the page's own picture maker (Import or export > Picture), cards copied from the
     cards as drawn (their colours, generation tints, names and the detail lines chosen in Settings), in light colours
     when asked. "Add father/mother" placeholders and their dashed lines are left out of the printout. */
  function picture(light) {
    var h = document.documentElement, had = { l: h.classList.contains("th-light"), d: h.classList.contains("th-dark") };
    var still = document.createElement("style"); still.textContent = "*,*::before,*::after{transition:none!important;animation:none!important}";
    document.head.appendChild(still);
    if (light) { h.classList.add("th-light"); h.classList.remove("th-dark"); }
    var r = null, cards = [], paper = "#ffffff", priv = F.privOn();
    try {
      r = F.sceneSVG();
      paper = getComputedStyle(h).getPropertyValue("--paper").trim() || paper;
      var world = $("world");
      if (r && world && F.SC) F.SC.items.forEach(function (i) {
        if (!i.id) return;
        var p = F.P.get(i.id); if (!p || p.u) return;
        var el = world.querySelector('.box[data-k="' + String(i.key).replace(/"/g, '\\"') + '"]');
        if (!el || el.classList.contains("add") || el.classList.contains("ghost")) return;
        cards.push(card(el, i, priv && !p.d));
      });
    } finally {
      if (light) { h.classList.toggle("th-light", had.l); h.classList.toggle("th-dark", had.d); }
      still.remove();
    }
    if (!r) return null;
    var doc = new DOMParser().parseFromString(r.svg, "image/svg+xml"), lines = [], li = 0, L = F.SC.lines || [];
    Array.prototype.forEach.call(doc.documentElement.querySelectorAll("path"), function (e) {
      var l = L[li++];
      if (l && /(^|\s)ph(\s|$)/.test(l.cls || "")) return;
      lines.push(new XMLSerializer().serializeToString(e).replace(/ xmlns="[^"]*"/, ""));
    });
    return { inner: '<g fill="none">' + lines.join("") + "</g>" + cards.join(""), who: r.who, paper: light ? "#ffffff" : paper, dark: !light && /dark/.test(getComputedStyle(h).colorScheme) };
  }
  function num(v) { return Math.round(v * 100) / 100; }
  function card(el, i, hideDetails) {
    var b = el.getBoundingClientRect(), z = b.width / i.w || 1, cs = getComputedStyle(el);
    var at = function (r) { return { x: num(i.x + (r.left - b.left) / z), y: num(i.y + (r.top - b.top) / z), w: num(r.width / z), h: num(r.height / z) }; };
    var bw = parseFloat(cs.borderTopWidth) || 0, rad = parseFloat(cs.borderTopLeftRadius) || 0;
    var g = '<g><rect x="' + num(i.x + bw / 2) + '" y="' + num(i.y + bw / 2) + '" width="' + num(i.w - bw) + '" height="' + num(i.h - bw) + '" rx="' + num(rad) + '" fill="' + cs.backgroundColor + '"' + (bw ? ' stroke="' + cs.borderTopColor + '" stroke-width="' + bw + '"' : "") + "/>";
    var sd = el.querySelector(".sd");
    if (sd) { var q = at(sd.getBoundingClientRect()), sc = getComputedStyle(sd); if (q.w && q.h && sc.transform !== "none") g += '<polygon points="' + (q.x + q.w / 2) + "," + q.y + " " + (q.x + q.w) + "," + (q.y + q.h / 2) + " " + (q.x + q.w / 2) + "," + (q.y + q.h) + " " + q.x + "," + (q.y + q.h / 2) + '" fill="' + sc.backgroundColor + '"/>'; else if (q.w && q.h) g += '<rect x="' + q.x + '" y="' + q.y + '" width="' + q.w + '" height="' + q.h + '" rx="' + num(parseFloat(sc.borderTopLeftRadius) || 0) + '" fill="' + sc.backgroundColor + '"/>'; }
    Array.prototype.forEach.call(el.querySelectorAll(".nm,.ln"), function (t) {
      if (hideDetails && t.classList.contains("ln")) return;
      var tc = getComputedStyle(t), fs = parseFloat(tc.fontSize) || 12, txt = "", tr = t.getBoundingClientRect();
      if (!tr.width || !tr.height || tc.visibility === "hidden" || +tc.opacity === 0) return; /* not shown on this card */
      /* one <text> per line as the card wraps it on screen: measure each word */
      var rows = [], rg = document.createRange();
      Array.prototype.forEach.call(t.childNodes, function (n) {
        if (n.nodeType !== 3) return;
        var re = /\S+/g, m;
        while ((m = re.exec(n.data))) {
          rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
          var wr = rg.getBoundingClientRect(); if (!wr.width) continue;
          var row = rows.find(function (x) { return Math.abs(x.top - wr.top) < fs * 0.5; });
          if (!row) rows.push(row = { top: wr.top, left: wr.left, h: wr.height, words: [] });
          row.left = Math.min(row.left, wr.left); row.words.push(m[0]);
        }
      });
      rows.forEach(function (row) {
        var x = num(i.x + (row.left - b.left) / z), y = num(i.y + (row.top - b.top) / z + row.h / z / 2 + fs * 0.35);
        g += '<text x="' + x + '" y="' + y + '" font-family="' + esc(tc.fontFamily) + '" font-size="' + num(fs) + '" font-weight="' + tc.fontWeight + '"' + (tc.fontStyle === "italic" ? ' font-style="italic"' : "") + (tc.letterSpacing && tc.letterSpacing !== "normal" ? ' letter-spacing="' + tc.letterSpacing + '"' : "") + ' fill="' + tc.color + '">' + esc(row.words.join(" ")) + "</text>";
      });
      var rip = t.querySelector("svg");
      if (rip) {
        var rr = at(rip.getBoundingClientRect()), c = rip.cloneNode(true);
        c.setAttribute("x", rr.x); c.setAttribute("y", rr.y); c.setAttribute("width", rr.w); c.setAttribute("height", rr.h);
        c.removeAttribute("class"); c.removeAttribute("style"); c.setAttribute("color", getComputedStyle(rip).color);
        g += new XMLSerializer().serializeToString(c).replace(/ xmlns="[^"]*"/, "");
      }
    });
    return g + "</g>";
  }

  function title(who) { return who ? T(who + "'s family tree") : T("Our Family Tree"); }
  function today() { try { return new Date().toLocaleDateString(window.__i18n && window.__i18n.lang || undefined, { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return new Date().toDateString(); } }

  /* lay the region out on pages: 10 mm margins, a heading strip on the first page, a footer line on every page */
  function plan(reg) {
    var pp = PAPER[opt.paper], M = 10, HEAD = opt.title ? 14 : 0, FOOT = 6;
    var rw = reg.x1 - reg.x0, rh = reg.y1 - reg.y0;
    var orients = opt.orient === "auto" ? ["portrait", "landscape"] : [opt.orient];
    var best = null;
    orients.forEach(function (ori) {
      var W = ori === "portrait" ? pp.w : pp.h, H = ori === "portrait" ? pp.h : pp.w;
      var aw = W - 2 * M, ah = H - 2 * M - FOOT;
      /* every grid of pages that fits the number asked for; keep the one that prints the tree biggest */
      for (var cols = 1; cols <= opt.pages; cols++) for (var rows = 1; cols * rows <= opt.pages; rows++) {
        var k = Math.min(cols * aw / rw, (rows * ah - HEAD) / rh);
        var c = { ori: ori, W: W, H: H, aw: aw, ah: ah, k: k, cols: cols, rows: rows, head: HEAD, foot: FOOT, M: M };
        if (!best || c.k > best.k * 1.02 || (c.k >= best.k / 1.02 && c.cols * c.rows < best.cols * best.rows)) best = c;
      }
    });
    return best;
  }

  /* dashed trim lines on the edges that join another page, exactly where the tree is cut */
  function cuts(L, r, c) {
    var o = "", st = function (css) { o += '<i class="cut" aria-hidden="true" style="' + css + '"></i>'; };
    if (c > 0) st("left:" + L.M + "mm;top:0;bottom:0;border-left-width:.25mm");
    if (c < L.cols - 1) st("left:" + (L.W - L.M) + "mm;top:0;bottom:0;border-left-width:.25mm");
    if (r > 0) st("top:" + L.M + "mm;left:0;right:0;border-top-width:.25mm");
    if (r < L.rows - 1) st("top:" + (L.M + L.ah) + "mm;left:0;right:0;border-top-width:.25mm");
    return o;
  }
  function build() {
    var reg = region(opt.area); if (!reg) return null;
    var pic = picture(!!opt.light); if (!pic) return null;
    var L = plan(reg), pages = [], N = L.cols * L.rows;
    /* the whole grid of pages, centred on the tree */
    var gx = reg.x0 - ((L.cols * L.aw) / L.k - (reg.x1 - reg.x0)) / 2, gy = reg.y0 - ((L.rows * L.ah - L.head) / L.k - (reg.y1 - reg.y0)) / 2;
    var name = title(pic.who), when = today();
    var px = 96 / 25.4; /* CSS pixels per mm in the printed page */
    var inkOf = opt.light ? { ink: "#1f2328", mute: "#5b636e" } : (function () { var cs = getComputedStyle(document.documentElement); return { ink: cs.getPropertyValue("--ink").trim() || "#1f2328", mute: cs.getPropertyValue("--mute").trim() || "#5b636e" }; })();
    for (var r = 0; r < L.rows; r++) for (var c = 0; c < L.cols; c++) {
      var n = r * L.cols + c + 1, first = r === 0 && c === 0;
      /* the strip of the tree this page shows, in tree units */
      var top = L.M + (r === 0 ? L.head : 0), avH = L.ah - (r === 0 ? L.head : 0);
      var vw = L.aw / L.k, vh = avH / L.k;
      var vx = gx + c * L.aw / L.k, vy = gy + (r === 0 ? 0 : (L.ah - L.head) / L.k + (r - 1) * L.ah / L.k);
      var foot = N > 1 ? T("Page " + n + " of " + N) + " · " + T("row " + (r + 1) + ", column " + (c + 1)) : "";
      pages.push('<section class="sheet">' +
        (first && opt.title ? '<header style="top:' + L.M + 'mm;height:' + L.head + 'mm"><h1>' + esc(name) + "</h1></header>" : "") +
        '<svg class="tree" xmlns="http://www.w3.org/2000/svg" style="left:' + L.M + "mm;top:" + top + "mm;width:" + L.aw + "mm;height:" + avH + 'mm" viewBox="' + [vx, vy, vw, vh].map(function (x) { return Math.round(x * 100) / 100; }).join(" ") + '" preserveAspectRatio="xMidYMid meet">' + pic.inner + "</svg>" +
        (N > 1 ? cuts(L, r, c) : "") +
        '<footer style="bottom:' + L.M + 'mm"><span>' + esc(N > 1 ? foot : name) + "</span><span>" + esc(when) + "</span></footer></section>");
    }
    var size = L.W + "mm " + L.H + "mm";
    var html = '<!DOCTYPE html><html lang="' + esc(document.documentElement.lang || "en") + '"><head><meta charset="utf-8"><title>' + esc(name) + "</title>" +
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">' +
      "<style>@page{size:" + size + ";margin:0}" +
      "*{box-sizing:border-box}html,body{margin:0;padding:0}body{-webkit-print-color-adjust:exact;print-color-adjust:exact;font-family:Inter,system-ui,sans-serif}" +
      ".sheet{position:relative;width:" + L.W + "mm;height:" + L.H + "mm;overflow:hidden;background:" + pic.paper + ";break-after:page;page-break-after:always}" +
      ".sheet:last-child{break-after:auto;page-break-after:auto}" +
      ".tree{position:absolute;display:block}" +
      "header{position:absolute;left:" + L.M + "mm;right:" + L.M + "mm;display:flex;align-items:center;justify-content:center;border-bottom:.3mm solid " + (pic.dark ? "#5f5a4a" : "#b9ab8e") + "}" +
      "header h1{margin:0 0 2mm;font:600 18pt/1.1 'Source Serif 4',Georgia,serif;color:" + inkOf.ink + ";text-align:center}" +
      "footer{position:absolute;left:" + L.M + "mm;right:" + L.M + "mm;height:5mm;display:flex;justify-content:space-between;align-items:flex-end;font-size:7.5pt;color:" + inkOf.mute + "}" +
      ".cut{position:absolute;border:0 dashed " + (pic.dark ? "#6a6450" : "#b9b2a3") + ";pointer-events:none}" +
      "@media screen{html{background:transparent}body{padding:" + (12 / px) + "mm;display:grid;grid-template-columns:repeat(" + L.cols + "," + L.W + "mm);gap:" + (10 / px) + "mm;justify-content:start}.sheet{box-shadow:0 1mm 4mm rgb(0 0 0/.25)}}" +
      "</style></head><body>" + pages.join("") + "</body></html>";
    return { html: html, n: N, L: L, name: name };
  }

  var last = null;
  function open() {
    if (F.ui.page !== "tree") return;
    F.hideCtx && F.hideCtx();
    var segs = function (key, list) {
      return '<div class="pv-seg" role="group">' + list.map(function (x) { return '<button type="button" data-pv="' + key + '" data-v="' + x[0] + '" aria-pressed="' + (String(opt[key]) === String(x[0])) + '">' + esc(x[1]) + "</button>"; }).join("") + "</div>";
    };
    F.openG('<h2>Print this view</h2><p>Prints the tree as it looks now. It opens ready to print, or to save as a PDF.</p>' +
      '<form class="ed pv-f" id="pvF" novalidate autocomplete="off">' +
      '<div class="pv-grp"><div>Print' + segs("area", [["screen", "What's on screen"], ["all", "Everything open"]]) + "</div>" +
      "<div>Pages, at most" + segs("pages", [[1, "1"], [2, "2"], [4, "4"], [6, "6"], [9, "9"]]) + "</div></div>" +
      '<div class="pv-row"><label id="pvPaL">Paper<select name="paper">' + SIZES.map(function (z) { return '<option value="' + z[0] + '"' + (opt.paper === z[0] ? " selected" : "") + ">" + esc(PAPER[z[0]].label) + "</option>"; }).join("") + "</select></label>" +
      '<label>Turn the page<select name="orient"><option value="auto"' + (opt.orient === "auto" ? " selected" : "") + ">Whichever fits best</option><option value=\"portrait\"" + (opt.orient === "portrait" ? " selected" : "") + ">Upright (portrait)</option><option value=\"landscape\"" + (opt.orient === "landscape" ? " selected" : "") + ">Sideways (landscape)</option></select></label></div>" +
      '<label class="chk"><input type="checkbox" name="light"' + (opt.light ? " checked" : "") + "> White paper, dark ink (saves ink in dark mode)</label>" +
      '<label class="chk"><input type="checkbox" name="title"' + (opt.title ? " checked" : "") + "> Put the tree's name at the top</label>" +
      '<label class="chk"><input type="checkbox" name="priv"' + (F.privOn() ? " checked" : "") + "> Hide details of living people</label></form>" +
      '<div class="pv-prev" id="pvPrev"></div><p class="pv-note" id="pvNote" aria-live="polite"></p>' +
      '<div class="acts"><button class="btn pri" type="button" id="pvPrint">Print or save as PDF</button><button class="btn" type="button" data-gclose="1">Close</button></div>', true);
    var g = $("gmodal"); if (g) g.classList.add("pv-wide");
    preview();
  }
  function preview() {
    var box = $("pvPrev"); if (!box) return;
    var pb = $("pvPrint");
    var r = last = build();
    if (!r) { box.innerHTML = '<div class="empty-state">' + esc(T("Open the family tree first: the printout shows the tree as it is on screen.")) + "</div>"; if (pb) pb.disabled = true; return; }
    if (pb) pb.disabled = false;
    var px = 96 / 25.4, sw = r.L.W * px, sh = r.L.H * px, gap = 10, padd = 12;
    /* the pages in the grid they tape together in, scaled to fit the preview */
    var fullW = padd * 2 + r.L.cols * sw + (r.L.cols - 1) * gap, fullH = padd * 2 + r.L.rows * sh + (r.L.rows - 1) * gap;
    var k = Math.min(1, (box.clientWidth - 24) / fullW, (box.clientHeight - 24) / fullH);
    box.innerHTML = '<iframe title="Print preview" tabindex="-1" style="width:' + Math.ceil(fullW) + "px;height:" + Math.ceil(fullH) + "px;transform:scale(" + k + ")" + '"></iframe>';
    /* the preview page sits on the preview's own grey (an iframe in a dark page would otherwise show white) */
    box.querySelector("iframe").srcdoc = r.html.replace("html{background:transparent}", "html{background:" + getComputedStyle(box).backgroundColor + "}");
    var n = $("pvNote");
    if (n) {
      var pp = PAPER[opt.paper], ori = r.L.ori === "portrait" ? T("upright") : T("sideways");
      n.textContent = (r.n === 1 ? T("1 page") : T(r.n + " pages, " + r.L.cols + " across and " + r.L.rows + " down. Trim along the dashed lines and tape them together.")) + " · " + pp.name + ", " + ori + (F.privOn() ? " · " + T("Living people show names only.") : "");
    }
  }
  function printIt() {
    var r = last || build(); if (!r) return;
    var html = r.html.replace("</body>", "<script>addEventListener('load',function(){(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){print()},300)})})<\/script></body>");
    var url = URL.createObjectURL(new Blob([html], { type: "text/html" })), w = window.open(url, "_blank");
    if (!w) { var a = document.createElement("a"); a.href = url; a.download = "family-tree-print.html"; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("#tbIn")) { toggleIn(); return; }
    if (t.closest("#tbEv")) { toggleEv(); return; }
    if (t.closest("#tbPr")) { open(); return; }
    var b = t.closest("[data-pv]");
    if (b) { var k = b.getAttribute("data-pv"), v = b.getAttribute("data-v"); opt[k] = k === "pages" ? +v : v; keep(); document.querySelectorAll('[data-pv="' + k + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); preview(); return; }
    if (t.closest("#pvPrint")) { printIt(); return; }
  });
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t) return;
    if (t.id === "bloodC") { syncIn(); return; }
    if (!t.closest || !t.closest("#pvF")) return;
    if (t.name === "paper" || t.name === "orient") opt[t.name] = t.value;
    else if (t.name === "light" || t.name === "title") opt[t.name] = t.checked ? 1 : 0;
    else if (t.name === "priv") { try { localStorage.setItem("family-archive-private", t.checked ? "1" : "0"); } catch (x) {} var pc = $("privC"); if (pc) pc.checked = t.checked; }
    keep(); preview();
  });
  document.addEventListener("keydown", function (e) {
    if (F.ui.page !== "tree") return;
    var t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    var dlg = document.querySelector(".modal.open");
    if (typing || dlg || e.ctrlKey || e.metaKey || e.altKey) return;
    var K = window.__frKeys, kk = function (id, d) { return K ? K.is(id, e) : String(e.key).toLowerCase() === d; };
    if (kk("inlaws", "i")) { e.preventDefault(); toggleIn(); }
    else if (kk("every", "e")) { e.preventDefault(); toggleEv(); }
    else if (kk("print", "p")) { e.preventDefault(); open(); }
  });
  /* take the dialog's extra width off again when any other dialog opens */
  new MutationObserver(function () {
    var g = $("gmodal"); if (!g) return;
    var mine = !!$("pvF");
    if (mine !== g.classList.contains("pv-wide")) g.classList.toggle("pv-wide", mine);
  }).observe($("gBody") || document.body, { childList: true });
})();
