// Print a report (Tools > Print a report): family records laid out on paper, ready to print or save as PDF.
// Three reports:
//   group  Family group sheet: one couple, their details, their children (optionally a sheet for each child's family too)
//   desc   Descendants list: everyone descended from one person, indented and numbered 1.2.3 by line of descent
//   anc    Ancestors chart: a pedigree chart, four generations a page, with Ahnentafel numbers and continuation charts
// Pages are cut by this script (measured in a hidden frame), not by the browser, so every browser prints the same
// sheets with the same frame, header and "Page 1 of 3" footer. Always light colours, for paper.
(function () {
  var S = window.__SITE || {}, F = window.__fr;
  if (!F || !F.pages) return;
  var esc = F.esc;
  // Paper sizes in mm. Every report is laid out 794px (A4) wide and scaled to the sheet with CSS zoom, so a
  // bigger sheet prints the same page larger and a taller one fits more rows. w/h = layout px, z = scale.
  var SIZES = [
    ["a5", "A5", 148, 210, "mm"], ["b5", "B5", 176, 250, "mm"], ["a4", "A4", 210, 297, "mm"], ["a3", "A3", 297, 420, "mm"],
    ["letter", "US Letter", 215.9, 279.4, "in"], ["legal", "US Legal", 215.9, 355.6, "in"], ["tabloid", "Tabloid (Ledger)", 279.4, 431.8, "in"]
  ];
  var PAPER = {};
  SIZES.forEach(function (s) {
    var px = function (mm) { return mm / 25.4 * 96; }, z = (px(s[2]) - 0.5) / 794, r = function (v) { return Math.round(v * 10) / 10; };
    var mm = Math.round(s[2]) + " × " + Math.round(s[3]) + " mm", inch = r(s[2] / 25.4) + " × " + r(s[3] / 25.4) + " in";
    PAPER[s[0]] = { w: 794, h: Math.floor((px(s[3]) - 1) / z), z: z, rw: Math.round(s[2] / 25.4 * 96), css: s[2] + "mm " + s[3] + "mm", name: s[1],
      label: s[1] + " · " + (s[4] === "in" ? inch + " (" + mm + ")" : mm + " (" + inch + ")") };
  });
  var TYPES = [
    { id: "group", name: "Family group sheet", about: "One couple, their details and their children on a page." },
    { id: "desc", name: "Descendants list", about: "Everyone who comes from one person, indented by generation." },
    { id: "anc", name: "Ancestors chart", about: "A person's parents, grandparents and further back, as a chart." }
  ];
  var ICON = {
    group: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="4" width="26" height="32" rx="1.5"/><path d="M11 10h8M21 10h8M11 14h8M21 14h8M11 20h18M11 24h18M11 28h18M11 32h12"/></svg>',
    desc: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="4" width="26" height="32" rx="1.5"/><path d="M11 9h14M14 14h13M17 19h12M17 23h10M14 28h13M17 32h9"/></svg>',
    anc: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="4" width="26" height="32" rx="1.5"/><path d="M10 20h5M15 13v14M15 13h3M15 27h3M22 9v8M22 23v8M18 13h4M18 27h4M22 9h4M22 17h4M22 23h4M22 31h4"/></svg>'
  };
  var MST = { mar: "Married", eng: "Engaged", par: "Partners, not married", sep: "Separated", div: "Divorced", ann: "Annulled", wid: "Widowed", unk: "Not known" };
  var GEN_WORD = ["", "Generation 1", "children", "grandchildren", "great-grandchildren", "great-great-grandchildren"];

  var opt = { type: "group", paper: "a4", gen: 4, blanks: 1, kidsToo: 0, pid: "", sp: "" };
  try {
    var o = JSON.parse(localStorage.getItem("family-archive-reports") || "null");
    if (o) {
      if (TYPES.some(function (t) { return t.id === o.type; })) opt.type = o.type;
      if (PAPER[o.paper]) opt.paper = o.paper;
      if (o.gen >= 2 && o.gen <= 99) opt.gen = o.gen;
      opt.blanks = o.blanks === 0 ? 0 : 1; opt.kidsToo = o.kidsToo ? 1 : 0;
    }
  } catch (e) {}
  function keep() { try { localStorage.setItem("family-archive-reports", JSON.stringify({ type: opt.type, paper: opt.paper, gen: opt.gen, blanks: opt.blanks, kidsToo: opt.kidsToo })); } catch (e) {} }

  // ---- Tools menu button, after Wall poster ----
  function addButton() {
    if (S.mode === "view" || document.getElementById("repB")) return;
    var x = document.getElementById("posterB") || document.getElementById("xB") || document.getElementById("verB");
    if (!x) return;
    var b = document.createElement("button");
    b.className = "nav"; b.type = "button"; b.id = "repB";
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="9" rx="1.5"/><path d="M7 14h10v7H7z"/></svg>Print a report';
    x.parentNode.insertBefore(b, x.nextSibling);
  }
  addButton(); setTimeout(addButton, 0); // poster.js may add its button after this script runs

  // ---- the family ----
  function ok(id) { var p = id && F.P.get(id); return !!p && !p.c; }
  function yrOf(p) { var m = String((p && p.b) || "").match(/\d{4}/); return m ? +m[0] : 9999; }
  function order(ids) {
    return ids.map(function (id, i) { return [id, i]; }).sort(function (a, c) { return (yrOf(F.P.get(a[0])) - yrOf(F.P.get(c[0]))) || (a[1] - c[1]); }).map(function (a) { return a[0]; });
  }
  function fams() { return F.state.fams || []; }
  function famOf(a, b) { return fams().find(function (f) { return f.p && f.p.indexOf(a) >= 0 && f.p.indexOf(b) >= 0; }); }
  function stOf(f) { if (!f) return "mar"; if (f.st && MST[f.st]) return f.st; return f.x ? "sep" : "mar"; }
  function spouses(id) {
    var out = [];
    fams().forEach(function (f) { if (f.p && f.p.indexOf(id) >= 0) f.p.forEach(function (q) { if (q !== id && ok(q) && out.indexOf(q) < 0) out.push(q); }); });
    return out;
  }
  function kidsOf(a, b) { // children of a (with b, when b is given)
    var out = [];
    var add = function (k) { if (ok(k) && out.indexOf(k) < 0) out.push(k); };
    fams().forEach(function (f) { if (f.p && f.p.indexOf(a) >= 0 && (!b || f.p.indexOf(b) >= 0)) (f.k || []).forEach(add); });
    F.state.people.forEach(function (p) {
      if ((p.f === a || p.m === a) && (!b || p.f === b || p.m === b)) add(p.id);
    });
    return order(out);
  }
  // words of the site language (the dictionary the app uses); English where there is no entry
  function tx(t) { return window.__i18n && window.__i18n.t ? window.__i18n.t(t) : t; }
  function sexMark(c) { var o = tx("Sex: " + c); return o && o.indexOf("Sex: ") !== 0 ? o : c; }
  var Q = null; // the data to print: privacy-filtered when living people are hidden
  function q(id) { return (Q && Q.get(id)) || F.P.get(id) || {}; }
  function nm(id) { var p = F.P.get(id); return p ? (p.u ? "Name not recorded" : F.label(p)) : ""; }
  function dead(p) { return !!(p.d || p.dd); }
  function y4(s) { return (String(s || "").match(/\d{4}/) || [])[0] || ""; }
  function life(id) {
    var p = q(id), b = y4(p.b), d = y4(p.dd);
    if (b && d) return b + " – " + d;
    if (b) return dead(p) ? b + " – ?" : tx("b. " + b);
    if (d) return tx("d. " + d);
    return "";
  }
  function side(id) { var p = F.P.get(id); return p && p.sd === "s" ? "s" : p && p.sd === "z" ? "z" : "b"; }
  function names() {
    var st = F.state, a = st.start && F.P.get(st.start), w = st.wife && F.P.get(st.wife);
    var first = function (p) { return F.label(p).split(" ")[0]; };
    var who = [a, w].filter(function (p) { return p && !p.u; }).map(first).join(tx("and") === "and" ? " & " : " " + tx("and") + " ");
    return who ? who + "'s family archive" : "Family archive";
  }
  function sideNames() { // the two sides of the tree, named after the couple it starts from
    var st = F.state, a = st.start && F.P.get(st.start), w = st.wife && F.P.get(st.wife);
    var f = function (p) { return p && !p.u ? F.label(p).split(" ")[0] + "'s side" : ""; };
    return { s: f(a), z: f(w) };
  }
  function today() { try { return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return new Date().toDateString(); } }

  // ---- paper ----
  var emblem = "";
  function loadEmblem() {
    if (emblem) return Promise.resolve();
    return fetch("/logo.svg").then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var i = t.indexOf("<svg"); if (i < 0) return;
      emblem = t.slice(i).replace(/url\(#gold\)/g, "#a9844a").replace(/<metadata[\s\S]*?<\/metadata>/g, "").replace(/\s(width|height)="\d+"/g, "").replace("<svg ", '<svg aria-hidden="true" ');
    }).catch(function () {});
  }
  var FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">';
  var ARFONT = '<link href="https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@400;600&display=swap" rel="stylesheet">';
  /* mirrored edges for right-to-left sheets (the name boxes' coloured edge and the cut marks' sides) */
  var RTL_CSS = "html[dir=rtl] *{font-family:'Noto Naskh Arabic','Geeza Pro','Segoe UI',Tahoma,serif!important}html[dir=rtl] .sp,html[dir=rtl] .tag{margin-left:0;margin-right:10px}html[dir=rtl] .pb{border-left:.6px solid var(--frame);border-right:3px solid var(--s);padding:5px 9px 5px 8px}html[dir=rtl] footer{direction:rtl}";
  function css(pp, flat) {
    return [
      ":root{--ink:#1f2328;--mute:#5b636e;--line:#e4e7eb;--paper:#f7f4ec;--frame:#b9ab8e;--fern:#2f5a46;--leaf:#8aa07e;--s:#3d5a80;--z:#9b6a2f;--b:#2f5a46;--dot:#b9b3a5}",
      "*{box-sizing:border-box}html,body{margin:0;padding:0}",
      "body{font-family:Inter,'Helvetica Neue',Arial,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
      ".serif{font-family:'Source Serif 4',Georgia,'Times New Roman',serif}",
      ".sheet{width:" + pp.w + "px;height:" + pp.h + "px;background:#fffdf8;position:relative;overflow:hidden;padding:46px 54px 40px;break-after:page;page-break-after:always" + (flat ? "" : ";zoom:" + pp.z) + "}",
      ".sheet:last-child{break-after:auto;page-break-after:auto}",
      ".sheet:before{content:'';position:absolute;inset:18px;border:1px solid var(--frame);pointer-events:none}",
      ".sheet:after{content:'';position:absolute;inset:22px;border:.5px solid #d8cdb5;pointer-events:none}",
      "header{display:flex;align-items:center;gap:14px;padding-bottom:12px;border-bottom:1.5px solid var(--ink)}",
      "header svg{width:44px;height:42px;flex:none}",
      ".kind{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--fern);font-weight:600}",
      "h1{font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:26px;line-height:1.15;margin:2px 0 0}",
      "header .right{margin-left:auto;text-align:right;font-size:10px;color:var(--mute);line-height:1.5;flex:none;max-width:40%}",
      ".rule2{border-top:.5px solid var(--ink);margin:5px 0 18px}",
      "header.cont{padding-bottom:8px}header.cont h1{font-size:16px}header.cont svg{width:28px;height:26px}",
      "footer{position:absolute;left:54px;right:54px;bottom:34px;display:flex;justify-content:space-between;gap:12px;font-size:8.5px;color:var(--mute);border-top:.5px solid var(--frame);padding-top:6px}",
      "h2{font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);font-weight:600;margin:0 0 8px}",
      ".val{font-family:'Source Serif 4',Georgia,serif;font-size:13px}",
      ".empty{display:block;width:100%;border-bottom:1px dotted var(--dot);height:15px}",
      // group sheet
      ".couple{display:grid;grid-template-columns:1fr 1fr;gap:26px;padding-bottom:18px}.couple.one{grid-template-columns:1fr}",
      ".pcol{border-top:3px solid var(--s);padding-top:10px}.pcol.z{border-top-color:var(--z)}.pcol.b{border-top-color:var(--b)}",
      ".role{font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);font-weight:600}",
      ".pname{font-size:21px;font-weight:600;line-height:1.2;margin:3px 0 8px}",
      ".fact{display:grid;grid-template-columns:96px 1fr;align-items:end;padding:5px 0;border-bottom:.5px solid var(--line)}",
      ".fact>span:first-child{font-size:10.5px;color:var(--mute);font-weight:500}",
      ".marr{display:grid;grid-template-columns:auto 1fr auto 1fr auto auto;gap:6px 12px;align-items:end;background:var(--paper);border:.5px solid var(--frame);padding:12px 16px;margin-bottom:22px;font-size:10.5px;color:var(--mute)}",
      ".kr{display:grid;grid-template-columns:22px 1fr 34px 112px 76px 150px 46px;gap:0 8px;align-items:end;padding:9px 0 7px;border-bottom:.5px solid var(--line);font-size:11.5px}",
      ".kr.kh{font-size:9px;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);font-weight:600;border-bottom:1px solid var(--ink);padding:0 0 6px}",
      ".kr .n{color:var(--fern);font-weight:600}.kr .kn{font-family:'Source Serif 4',Georgia,serif;font-size:14px;font-weight:600}.kr .gc{text-align:center;color:var(--mute)}",
      ".kr.spare{height:32px}",
      ".tag{font-family:Inter,sans-serif;font-size:8.5px;font-weight:500;color:var(--fern);border:.5px solid var(--leaf);border-radius:8px;padding:1px 6px;margin-left:6px;vertical-align:2px}",
      ".notes{padding-top:22px}.notes .ln{border-bottom:1px dotted var(--dot);height:24px}",
      ".none{font-size:12px;color:var(--mute);padding:10px 0}",
      // descendants
      ".legend{display:flex;gap:18px;flex-wrap:wrap;font-size:10.5px;color:var(--mute);padding-bottom:14px}.legend b{color:var(--ink);font-weight:600}",
      ".row{display:flex;gap:10px;align-items:baseline;padding:3.5px 0 3.5px calc(var(--g)*26px);position:relative;line-height:1.35}",
      ".row:before{content:'';position:absolute;left:0;top:0;bottom:0;width:calc(var(--g)*26px);background:repeating-linear-gradient(90deg,transparent 0 6px,#ddd3bd 6px 6.6px,transparent 6.6px 26px)}",
      ".row.top{padding-top:9px}",
      ".num{font-size:9.5px;color:var(--fern);font-weight:600;font-variant-numeric:tabular-nums;min-width:34px;flex:none;background:#fffdf8;padding-right:2px;position:relative}",
      ".who{min-width:0}.nm{font-family:'Source Serif 4',Georgia,serif;font-size:13.5px;font-weight:600}.g1 .nm{font-size:17px}.g2 .nm{font-size:14.5px}",
      ".lf{font-size:10px;color:var(--mute);margin-left:4px;white-space:nowrap}.dg{color:var(--mute);font-size:11px}",
      ".sp{font-size:10.5px;color:var(--mute);margin-left:10px}.sp i{font-family:'Source Serif 4',Georgia,serif;color:var(--ink);font-size:12.5px}",
      // ancestors
      ".key{display:flex;gap:18px;font-size:10px;color:var(--mute)}.key i{display:inline-block;width:10px;height:10px;border-left:3px solid;margin-right:6px;vertical-align:-1px}",
      ".ped{position:relative;margin-top:40px}.ped svg.ln{position:absolute;left:0;top:0;overflow:visible}.ped path{fill:none;stroke:var(--frame);stroke-width:1}",
      ".gl{position:absolute;top:-22px;font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--mute);font-weight:600;white-space:nowrap}",
      ".pb{position:absolute;background:#fff;border:.6px solid var(--frame);border-left:3px solid var(--s);padding:5px 8px 5px 9px;display:flex;flex-direction:column;justify-content:center;gap:2px;overflow:hidden}",
      ".pb.z{border-left-color:var(--z)}.pb.b{border-left-color:var(--b)}.pb.root{background:var(--paper)}",
      ".pb.unk{border-style:dashed;border-left:3px dashed #cfc6b2;background:transparent}",
      ".pb .an{position:absolute;top:4px;right:6px;font-size:8px;color:var(--mute);font-variant-numeric:tabular-nums}",
      ".pn{font-family:'Source Serif 4',Georgia,serif;font-size:13px;font-weight:600;line-height:1.15;padding-right:16px}.pb.c0 .pn{font-size:16px}.pb.sm .pn{font-size:12px}",
      ".pd{font-size:9.5px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".pb .more{position:absolute;bottom:4px;right:6px;font-size:8px;color:var(--fern);font-weight:600;background:#fff;padding-left:3px}",
      ".contn{position:absolute;left:54px;right:54px;bottom:80px;font-size:10px;color:var(--mute);border-top:.5px solid var(--line);padding-top:8px;line-height:1.5}",
      "@page{size:" + pp.css + ";margin:0}",
      "@media screen{body{background:#d9d5cb;padding:16px 0}.sheet{margin:0 auto 16px;box-shadow:0 2px 12px rgba(0,0,0,.18)}}",
      "@media print{body{background:#fff}.sheet{margin:0;box-shadow:none}}"
    ].join("\n");
  }
  function head(kind, title, right, cont) {
    if (cont) return '<header class="cont">' + emblem + '<div><div class="kind">' + esc(kind) + '</div><h1>' + esc(title) + ' <span style="font-weight:400;color:var(--mute)">(continued)</span></h1></div></header><div class="rule2"></div>';
    return "<header>" + emblem + '<div><div class="kind">' + esc(kind) + "</div><h1>" + esc(title) + '</h1></div><div class="right">' + right + '</div></header><div class="rule2"></div>';
  }
  function val(v) { return v ? '<span class="val">' + esc(v) + "</span>" : opt.blanks ? '<span class="empty"></span>' : ""; }

  // the words on the sheets go through the app's dictionary for the site language (names and dates stay as written)
  function trHtml(html) {
    var T = window.__i18n && window.__i18n.t;
    if (!T || (document.documentElement.lang || "en") === "en" || !html) return html;
    var d = document.createElement("template"); d.innerHTML = html;
    var w = document.createTreeWalker(d.content, NodeFilter.SHOW_TEXT), L = [];
    while (w.nextNode()) L.push(w.currentNode);
    L.forEach(function (n) {
      var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(n.data); if (!m[2]) return;
      var o = T(m[2]); if (o && o !== m[2]) n.data = m[1] + o + m[3];
    });
    return d.innerHTML;
  }
  // Measure blocks of html in a hidden frame laid out like a sheet, so pages can be cut between them.
  function measure(pp, htmls) {
    return new Promise(function (done) {
      var fr = document.createElement("iframe");
      fr.setAttribute("aria-hidden", "true"); fr.tabIndex = -1;
      fr.style.cssText = "position:fixed;left:-20000px;top:0;width:" + pp.w + "px;height:" + pp.h + "px;border:0;visibility:hidden";
      document.body.appendChild(fr);
      var d = fr.contentDocument;
      d.open();
      d.write('<!DOCTYPE html><html><head><meta charset="utf-8">' + FONTS + "<style>" + css(pp, true) + "</style></head><body style='padding:0;background:#fff'><div class='sheet' style='height:auto;overflow:visible'>" +
        htmls.map(function (h, i) { return '<div data-m="' + i + '" style="display:flow-root">' + h + "</div>"; }).join("") + "</div></body></html>");
      d.close();
      var fin = function () {
        var out = htmls.map(function (h, i) { var el = d.querySelector('[data-m="' + i + '"]'); return el ? el.getBoundingClientRect().height : 0; });
        fr.remove(); done(out);
      };
      var t = setTimeout(fin, 2500), fired = false;
      var go = function () { if (fired) return; fired = true; clearTimeout(t); setTimeout(fin, 30); };
      try { (d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve()).then(function () { if (d.fonts && d.fonts.status === "loading") return; go(); }); } catch (e) { go(); }
      fr.contentWindow.addEventListener("load", function () { (d.fonts ? d.fonts.ready : Promise.resolve()).then(go); });
    });
  }
  // Cut a list of blocks into pages. b = {h, cont (header to repeat when a page starts with it), glue (keep with next)}
  function cut(pp, first, cont, blocks) {
    var all = [first, cont].concat(blocks.map(function (b) { return b.h; })).concat(blocks.map(function (b) { return b.rep || ""; })).map(trHtml);
    return measure(pp, all).then(function (H) {
      var room = pp.h - 46 - 40 - 52, n = blocks.length;
      var hFirst = H[0], hCont = H[1], hb = H.slice(2, 2 + n), hr = H.slice(2 + n);
      var pages = [], cur = [first], used = hFirst;
      for (var i = 0; i < n; i++) {
        var need = hb[i], glue = blocks[i].glue && i + 1 < n ? hb[i + 1] : 0;
        if (cur.length > 1 && used + need + glue > room) {
          pages.push(cur); cur = [cont]; used = hCont;
          if (blocks[i].rep) { cur.push(blocks[i].rep); used += hr[i]; }
        }
        cur.push(blocks[i].h); used += need;
      }
      pages.push(cur);
      return pages.map(function (p) { return p.join(""); });
    });
  }

  // ---- 1. family group sheet ----
  function groupBlocks(a, b) {
    var pa = F.P.get(a), pb = b && F.P.get(b);
    if (pa && pb && pa.s === "F" && pb.s === "M") { var t = a; a = b; b = t; }
    var role = function (id) { var p = F.P.get(id); return p.s === "M" ? (b ? "Husband" : "Father") : p.s === "F" ? (b ? "Wife" : "Mother") : (b ? "Partner" : "Parent"); };
    var col = function (id) {
      var p = q(id), rows = [
        ["Born", p.b], ["Birthplace", p.pl],
        ["Died", p.dd || (p.d ? "Yes, date not recorded" : "")], ["Death place", p.dp],
        ["Buried", [p.bd, p.bp].filter(Boolean).join(", ")], ["Known as", p.k], ["Occupation", p.job],
        ["Father", ok(F.P.get(id).f) ? nm(F.P.get(id).f) : ""], ["Mother", ok(F.P.get(id).m) ? nm(F.P.get(id).m) : ""],
        ["Other partners", spouses(id).filter(function (x) { return x !== a && x !== b; }).map(nm).join(", ")]
      ];
      if (dead(p) === false && !opt.blanks) rows = rows.filter(function (r) { return r[0] !== "Died" && r[0] !== "Death place" && r[0] !== "Buried"; });
      return '<div class="pcol ' + side(id) + '"><div class="role">' + role(id) + '</div><div class="pname serif">' + esc(nm(id)) + "</div>" +
        rows.filter(function (r) { return r[1] || opt.blanks; }).map(function (r) { return '<div class="fact"><span>' + r[0] + "</span>" + val(r[1]) + "</div>"; }).join("") + "</div>";
    };
    var f = b ? famOf(a, b) : null, ks = kidsOf(a, b || null);
    var blocks = [{ h: '<div class="couple' + (b ? "" : " one") + '">' + col(a) + (b ? col(b) : "") + "</div>" }];
    if (b) blocks.push({ h: '<div class="marr"><span>' + (stOf(f) === "par" ? "Together since" : "Married") + "</span>" + val(f && f.md) + "<span>Place</span>" + val(f && f.mp) + '<span>Status</span><span class="val">' + MST[stOf(f)] + (f && f.xd ? ", " + esc(f.xd) : "") + "</span></div>" });
    var kh = '<div class="kr kh"><span></span><span>Name</span><span>Sex</span><span>Born</span><span>Died</span><span>Married to</span><span style="text-align:center">Their<br>children</span></div>';
    blocks.push({ h: "<h2>Children</h2>" + kh, glue: true });
    ks.forEach(function (k, i) {
      var p = q(k), pk = F.P.get(k);
      var tw = (pk.tw || []).some(ok) ? '<span class="tag">twin</span>' : "";
      var gc = kidsOf(k).length;
      blocks.push({ rep: kh, h: '<div class="kr"><span class="n">' + (i + 1) + '</span><span class="kn">' + esc(nm(k)) + tw + "</span><span>" + (pk.s === "M" || pk.s === "F" ? sexMark(pk.s) : "") + "</span>" + val(p.b) + val(y4(p.dd) || p.dd || (p.d ? "Yes" : "")) + val(spouses(k).map(nm).join(", ")) + '<span class="gc">' + (gc || "") + "</span></div>" });
    });
    if (!ks.length && !opt.blanks) blocks.push({ h: '<div class="none">No children recorded.</div>' });
    if (opt.blanks) for (var j = ks.length + 1; j <= ks.length + 2; j++) blocks.push({ rep: kh, h: '<div class="kr spare"><span class="n">' + j + "</span>" + '<span class="empty"></span>'.repeat(5) + "<span></span></div>" });
    if (opt.blanks) blocks.push({ h: '<div class="notes"><h2>Notes and sources</h2>' + '<div class="ln"></div>'.repeat(4) + "</div>" });
    var title = nm(a) + (b ? " & " + nm(b) : "");
    var sn = sideNames()[side(a)];
    var right = ks.length + (ks.length === 1 ? " child" : " children") + (sn ? "<br>" + esc(sn) : "");
    return { first: head("Family group sheet", title, right), cont: head("Family group sheet", title, "", true), blocks: blocks, kids: ks, a: a, b: b };
  }
  function groupReport(pp) {
    var pid = opt.pid, sp = opt.sp && ok(opt.sp) ? opt.sp : null;
    var g = groupBlocks(pid, sp), jobs = [g];
    if (opt.kidsToo) g.kids.forEach(function (k) {
      var s = spouses(k);
      if (s.length) s.forEach(function (x) { jobs.push(groupBlocks(k, x)); });
      else if (kidsOf(k).length) jobs.push(groupBlocks(k, null));
    });
    return Promise.all(jobs.map(function (j) { return cut(pp, j.first, j.cont, j.blocks); })).then(function (l) {
      return { pages: [].concat.apply([], l), title: "Family group sheet - " + nm(g.a) + (g.b ? " and " + nm(g.b) : "") };
    });
  }

  // ---- 2. descendants list ----
  function descReport(pp) {
    var root = opt.pid, gens = opt.gen, lines = [], seen = {};
    (function walk(id, num, g) {
      if (seen[id]) return; seen[id] = 1;
      lines.push([g, num, id]);
      if (g >= gens) return;
      kidsOf(id).forEach(function (k, i) { walk(k, num + "." + (i + 1), g + 1); });
    })(root, "1", 1);
    var count = {}, deepest = 1;
    lines.forEach(function (l) { count[l[0]] = (count[l[0]] || 0) + 1; if (l[0] > deepest) deepest = l[0]; });
    var legend = Object.keys(count).map(Number).sort(function (a, c) { return a - c; }).map(function (g) {
      var w = GEN_WORD[g] || "in generation " + g;
      return g === 1 ? "" : "<span><b>" + count[g] + "</b> " + w + "</span>";
    }).join("");
    var blocks = lines.map(function (l) {
      var g = l[0], id = l[2], lf = life(id);
      var sps = spouses(id).map(function (x) { var t = life(x); return '<span class="sp">m. <i>' + esc(nm(x)) + "</i>" + (t ? ' <span class="lf">' + t + "</span>" : "") + "</span>"; }).join("");
      return { h: '<div class="row g' + Math.min(g, 3) + (g === 2 ? " top" : "") + '" style="--g:' + Math.min(g - 1, 9) + '"><span class="num">' + l[1] + '</span><span class="who"><span class="nm">' + esc(nm(id)) + "</span>" + (dead(q(id)) ? ' <span class="dg">†</span>' : "") + (lf ? ' <span class="lf">' + lf + "</span>" : "") + sps + "</span></div>" };
    });
    var title = "Descendants of " + nm(root);
    var right = tx(deepest + (deepest === 1 ? " generation" : " generations")) + " · " + tx(lines.length + (lines.length === 1 ? " person" : " people")) + "<br>Numbered 1.2.3 by line of descent";
    return cut(pp, head("Descendants list", title, right) + (legend ? '<div class="legend">' + legend + "</div>" : ""), head("Descendants list", title, "", true), blocks).then(function (pages) {
      return { pages: pages, title: title };
    });
  }

  // ---- 3. ancestors chart ----
  function named(id, d) { // someone with a name is recorded here or further back
    var p = ok(id) && F.P.get(id); if (!p) return false;
    return !p.u || (d > 0 && (named(p.f, d - 1) || named(p.m, d - 1)));
  }
  function ancReport(pp) {
    var root = opt.pid, total = opt.gen, PER = 4, charts = [], queue = [[root, 1, 0]], chartOf = {};
    // each chart: up to PER generations from its first person; people in its last column with parents start a new chart
    while (queue.length && charts.length < 200) {
      var c = queue.shift(), start = c[0], an = c[1], depth = c[2];
      var G = Math.min(PER, total - depth); if (G < 1) continue;
      if (G === 1 && depth > 0) continue;
      var slots = { 1: start };
      for (var n = 1; n < Math.pow(2, G - 1); n++) {
        var p = slots[n] && F.P.get(slots[n]);
        slots[2 * n] = p && ok(p.f) ? p.f : null; slots[2 * n + 1] = p && ok(p.m) ? p.m : null;
      }
      var ch = { start: start, an: an, depth: depth, G: G, slots: slots, next: [] };
      charts.push(ch);
      if (depth + G < total) for (var m = Math.pow(2, G - 1); m < Math.pow(2, G); m++) {
        var id = slots[m], pp2 = id && F.P.get(id);
        if (pp2 && (named(pp2.f, 8) || named(pp2.m, 8))) { var num = an * Math.pow(2, G - 1) + (m - Math.pow(2, G - 1)); ch.next.push([m, id, num]); queue.push([id, num, depth + G - 1]); }
      }
    }
    // chart numbers for the "▸ chart k" links
    charts.forEach(function (ch, i) { chartOf[ch.an] = i + 1; });
    var who = nm(root), pages = [];
    var colName = function (g) { return g === 0 ? "" : g === 1 ? "Parents" : g === 2 ? "Grandparents" : g === 3 ? "Great-grandparents" : "Great × " + (g - 2) + " grandparents"; };
    charts.forEach(function (ch, ci) {
      var W = pp.w - 108, H = pp.h - 46 - 40 - 90 - 60 - 30 - (ch.next.length ? 60 : 0), G = ch.G, gap = 22;
      var cw = (W - gap * (G - 1)) / G, html = "", lines = "", pos = {};
      for (var g = 0; g < G; g++) {
        var cnt = Math.pow(2, g), bh = Math.max(34, Math.min(g === 0 ? 66 : 60, H / cnt - 10)), x = g * (cw + gap);
        html += '<div class="gl" style="left:' + x + 'px">' + esc(g === 0 ? (ch.depth ? "" : "Start") : colName(ch.depth + g)) + "</div>";
        for (var j = 0; j < cnt; j++) {
          var n = cnt + j, cy = H * (j + 0.5) / cnt, id = ch.slots[n], anum = ch.an * cnt + j;
          pos[n] = [x, cy];
          var sd = id ? side(id) : "b", cls = "pb c" + g + (bh < 46 ? " sm" : "") + (n === 1 && !ch.depth ? " root" : "");
          if (id) {
            var p = q(id), lf = life(id) || (dead(p) ? "† dates not recorded" : "");
            if (g < 2 && p.b && !dead(p)) lf = "b. " + p.b;
            var more = "";
            if (g === G - 1 && ch.depth + G < total) { var nx = ch.next.filter(function (t) { return t[0] === n; })[0]; if (nx && chartOf[nx[2]]) more = '<span class="more">▸ chart ' + chartOf[nx[2]] + "</span>"; }
            html += '<div class="' + cls + " " + sd + '" style="left:' + x + "px;top:" + (cy - bh / 2) + "px;width:" + cw + "px;height:" + bh + 'px"><span class="an">' + anum + '</span><span class="pn">' + esc(nm(id)) + "</span>" + (lf && bh >= 40 ? '<span class="pd">' + esc(lf) + "</span>" : "") + more + "</div>";
          } else {
            html += '<div class="' + cls + ' unk" style="left:' + x + "px;top:" + (cy - bh / 2) + "px;width:" + cw + "px;height:" + bh + 'px"><span class="an">' + anum + "</span></div>";
          }
          if (g) {
            var pr = pos[Math.floor(n / 2)], px = pr[0] + cw, mx = px + gap / 2;
            lines += '<path d="M' + px + " " + pr[1] + " H" + mx + " V" + cy + " H" + x + '"/>';
          }
        }
      }
      var sn = sideNames(), key = '<div class="key">' + (sn.s ? '<span><i style="border-color:var(--s)"></i>' + esc(sn.s) + "</span>" : "") + (sn.z ? '<span><i style="border-color:var(--z)"></i>' + esc(sn.z) + "</span>" : "") + '<span><i style="border-color:#cfc6b2;border-left-style:dashed"></i>Not yet known</span></div>';
      var gens = tx(G + " generations");
      var title = ch.depth ? "Ancestors of " + nm(ch.start) : "Ancestors of " + who;
      var right = gens + " · chart " + (ci + 1) + " of " + charts.length + "<br>" + (ch.depth ? "Continues number " + ch.an + " from the chart of " + esc(who) : "Numbers follow the Ahnentafel system");
      var contn = ch.next.length ? '<div class="contn">Continued on later charts: ' + ch.next.map(function (t) { return t[2] + " " + esc(nm(t[1])) + " (chart " + chartOf[t[2]] + ")"; }).join(" · ") + "</div>" : "";
      pages.push(head("Ancestors chart", title, right) + key + '<div class="ped" style="height:' + H + 'px"><svg class="ln" width="' + W + '" height="' + H + '">' + lines + "</svg>" + html + "</div>" + contn);
    });
    return Promise.resolve({ pages: pages, title: "Ancestors of " + who });
  }

  // ---- whole document ----
  function build() {
    var pp = PAPER[opt.paper] || PAPER.a4;
    Q = null;
    if (privOn()) { try { Q = new Map(F.privData().people.map(function (p) { return [p.id, p]; })); } catch (e) { Q = null; } }
    var job = opt.type === "desc" ? descReport : opt.type === "anc" ? ancReport : groupReport;
    return loadEmblem().then(function () { return job(pp); }).then(function (r) {
      var N = r.pages.length, foot = names(), date = today();
      /* the printed sheets follow the site language: Arabic and other right-to-left languages print right to left */
      var docLang = function () { return document.documentElement.lang || "en"; }, docRtl = function () { return document.documentElement.classList.contains("i18n-rtl"); };
      var body = r.pages.map(function (h, i) {
        return '<section class="sheet">' + trHtml(h) + "<footer><span>" + esc(tx(foot)) + " · familyremnants.com</span><span>" + esc(tx("Printed " + date)) + "</span><span>" + esc(tx("Page " + (i + 1) + " of " + N)) + "</span></footer></section>";
      }).join("");
      r.n = N; r.pp = pp;
      r.html = '<!DOCTYPE html><html lang="' + esc(docLang()) + '" dir="' + (docRtl() ? "rtl" : "ltr") + '"><head><meta charset="utf-8"><title>' + esc(r.title) + "</title>" + FONTS + "<style>" + css(pp) + (docRtl() ? RTL_CSS : "") + "</style></head><body>" + body + "</body></html>";
      return r;
    });
  }
  function privOn() { try { return localStorage.getItem("family-archive-private") === "1"; } catch (e) { return false; } }

  // ---- the dialog ----
  function rootId() { var r = F.ui.sel || F.ui.root; return r && ok(r) && !F.P.get(r).u ? r : F.state.start; }
  function pickSp() { var s = spouses(opt.pid); if (opt.sp && s.indexOf(opt.sp) >= 0) return; opt.sp = s[0] || ""; }
  function open() {
    if (!opt.pid || !ok(opt.pid)) opt.pid = rootId();
    var sel = F.ui.sel; if (sel && ok(sel) && !F.P.get(sel).u) opt.pid = sel;
    pickSp();
    var cards = TYPES.map(function (t) {
      return '<button type="button" class="rp-ty' + (t.id === opt.type ? " on" : "") + '" data-rpty="' + t.id + '" aria-pressed="' + (t.id === opt.type) + '">' + ICON[t.id] + '<span><b>' + esc(t.name) + "</b><small>" + esc(t.about) + "</small></span></button>";
    }).join("");
    var gl = [[2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"], [8, "8"], [10, "10"], [99, "All"]];
    F.openG('<h2>Print a report</h2><p>Pick a report and who it is about. It opens ready to print, or to save as a PDF.</p>' +
      '<div class="rp-types" role="group" aria-label="Report">' + cards + "</div>" +
      '<form class="ed rp-f" id="rpF" data-own="1" novalidate autocomplete="off">' +
      '<div class="rp-row"><label class="rp-who"><span id="rpWhoL"></span><input type="text" name="who" id="rpWho" placeholder="Type a name" value="' + esc(nm(opt.pid)) + '"><div class="rp-hits" id="rpHits" role="listbox"></div></label>' +
      '<label id="rpSpL">With<select name="sp" id="rpSp"></select></label>' +
      '<label id="rpGenL">Generations<select name="gen">' + gl.map(function (g) { return '<option value="' + g[0] + '"' + (g[0] === opt.gen ? " selected" : "") + ">" + g[1] + "</option>"; }).join("") + "</select></label>" +
      '<label id="rpPaL">Paper<select name="paper">' + SIZES.map(function (z) { return '<option value="' + z[0] + '"' + (opt.paper === z[0] ? " selected" : "") + ">" + esc(PAPER[z[0]].label) + "</option>"; }).join("") + "</select></label></div>" +
      '<label class="chk" id="rpBlL"><input type="checkbox" name="blanks"' + (opt.blanks ? " checked" : "") + "> Leave blank lines to fill in by hand</label>" +
      '<label class="chk" id="rpKtL"><input type="checkbox" name="kidsToo"' + (opt.kidsToo ? " checked" : "") + "> Add a sheet for each child's own family</label>" +
      '<label class="chk"><input type="checkbox" name="priv"' + (privOn() ? " checked" : "") + "> Hide details of living people</label></form>" +
      '<div class="rp-prev" id="rpPrev"><div class="rp-wait">Making the preview…</div></div><p class="rp-note" id="rpNote" aria-live="polite"></p>' +
      '<div class="acts"><button class="btn pri" type="button" id="rpPrint">Print or save as PDF</button><button class="btn" type="button" data-gclose="1">Close</button></div>', true);
    sync(); preview();
  }
  function sync() {
    var t = opt.type;
    var w = document.getElementById("rpWhoL"); if (w) w.textContent = t === "group" ? "Family of" : t === "desc" ? "Descendants of" : "Ancestors of";
    var s = document.getElementById("rpSp"), sl = document.getElementById("rpSpL");
    if (s) {
      var l = spouses(opt.pid);
      s.innerHTML = l.map(function (x) { return '<option value="' + x + '"' + (x === opt.sp ? " selected" : "") + ">" + esc(nm(x)) + "</option>"; }).join("") + '<option value=""' + (!opt.sp ? " selected" : "") + ">" + (l.length ? "All their children" : "No partner recorded") + "</option>";
    }
    var show = function (id, on) { var e = document.getElementById(id); if (e) e.style.display = on ? "" : "none"; };
    show("rpSpL", t === "group"); show("rpGenL", t !== "group"); show("rpBlL", t === "group"); show("rpKtL", t === "group");
    document.querySelectorAll(".rp-ty").forEach(function (b) { var on = b.getAttribute("data-rpty") === t; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  }
  var last = null, seq = 0;
  function preview() {
    var box = document.getElementById("rpPrev"); if (!box) return;
    var my = ++seq; last = null;
    var pb = document.getElementById("rpPrint"); if (pb) pb.disabled = true;
    build().then(function (r) {
      if (my !== seq) return;
      last = r;
      box = document.getElementById("rpPrev"); if (!box) return;
      var wpx = box.clientWidth - 24, k = Math.min(1, wpx / r.pp.rw);
      box.innerHTML = '<iframe title="Report preview" tabindex="-1" style="width:' + r.pp.rw + "px;height:" + Math.round((box.clientHeight - 2) / k) + "px;transform:scale(" + k + ')"></iframe>';
      var f = box.querySelector("iframe"); f.srcdoc = r.html;
      var n = document.getElementById("rpNote"); if (n) n.textContent = r.n + (r.n === 1 ? " page" : " pages") + " on " + r.pp.name + " paper." + (privOn() ? " Living people show names only." : "");
      if (pb) pb.disabled = false;
    }).catch(function () { if (my === seq && box) box.innerHTML = '<div class="empty-state">This report could not be made. Try another person.</div>'; });
  }
  function printIt() {
    var r = last; if (!r) return;
    var html = r.html.replace("</body>", "<script>addEventListener('load',function(){(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){print()},300)})})<\/script></body>");
    var url = URL.createObjectURL(new Blob([html], { type: "text/html" })), w = window.open(url, "_blank");
    if (!w) { var a = document.createElement("a"); a.href = url; a.download = r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".html"; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function hits(t) {
    var box = document.getElementById("rpHits"); if (!box) return;
    t = (t || "").trim();
    if (t.length < 2 || t === nm(opt.pid)) { box.innerHTML = ""; box.classList.remove("on"); return; }
    var l = (F.findPeople(t) || []).filter(function (p) { return p && !p.u && !p.c; }).slice(0, 8);
    box.innerHTML = l.length ? l.map(function (p) { var y = y4(p.b); return '<button type="button" role="option" data-rppick="' + p.id + '">' + esc(F.label(p)) + (y ? " <small>" + y + "</small>" : "") + "</button>"; }).join("") : '<div class="rp-no">No one by that name</div>';
    box.classList.add("on");
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("#repB")) { open(); return; }
    var ty = t.closest("[data-rpty]");
    if (ty) { opt.type = ty.getAttribute("data-rpty"); keep(); sync(); preview(); return; }
    var pk = t.closest("[data-rppick]");
    if (pk) {
      opt.pid = pk.getAttribute("data-rppick"); opt.sp = ""; pickSp();
      var w = document.getElementById("rpWho"); if (w) w.value = nm(opt.pid);
      hits(""); sync(); preview(); return;
    }
    if (t.closest("#rpPrint")) { printIt(); return; }
    if (!t.closest(".rp-who")) hits("");
  });
  var pt = 0;
  var onEdit = function (e) {
    var f = e.target && e.target.closest && e.target.closest("#rpF"); if (!f) return;
    var nmA = e.target.name;
    if (nmA === "who") { if (e.type === "input") hits(e.target.value); return; }
    if (nmA === "sp") opt.sp = e.target.value;
    if (nmA === "gen") opt.gen = +e.target.value || 4;
    if (nmA === "paper") opt.paper = PAPER[e.target.value] ? e.target.value : "a4";
    if (nmA === "blanks") opt.blanks = e.target.checked ? 1 : 0;
    if (nmA === "kidsToo") opt.kidsToo = e.target.checked ? 1 : 0;
    if (nmA === "priv") { try { localStorage.setItem("family-archive-private", e.target.checked ? "1" : "0"); } catch (x) {} var pc = document.getElementById("privC"); if (pc) pc.checked = e.target.checked; }
    keep(); clearTimeout(pt); pt = setTimeout(preview, 150);
  };
  document.addEventListener("change", onEdit); document.addEventListener("input", onEdit);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target && e.target.id === "rpWho") { e.preventDefault(); var b = document.querySelector("#rpHits [data-rppick]"); if (b) b.click(); }
  });

  var st = document.createElement("style");
  st.textContent = [
    ".rp-types{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0 12px}",
    ".rp-ty{display:flex;align-items:flex-start;gap:10px;padding:10px;border:1.5px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;text-align:left;cursor:pointer}",
    ".rp-ty:hover{border-color:color-mix(in srgb,var(--fern) 45%,var(--line))}",
    ".rp-ty.on{border-color:var(--fern);background:var(--sel);box-shadow:0 0 0 2px color-mix(in srgb,var(--fern) 25%,transparent)}",
    ".rp-ty:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    ".rp-ty svg{width:30px;height:30px;flex:none;fill:none;stroke:var(--fern);stroke-width:1.6;stroke-linecap:round}",
    ".rp-ty b{display:block;font-size:13px;font-weight:600}.rp-ty small{display:block;font-size:11.5px;color:var(--mute);line-height:1.35;margin-top:2px}",
    ".rp-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}.rp-row>label{flex:1 1 180px;min-width:0}.rp-row>#rpGenL{flex:0 0 96px}.rp-row>#rpPaL{flex:1 1 300px}.rp-row select{width:100%}",
    ".rp-who{position:relative}",
    ".rp-hits{display:none;position:absolute;left:0;right:0;top:100%;z-index:5;margin-top:2px;background:var(--card);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.15);max-height:240px;overflow:auto}",
    ".rp-hits.on{display:block}.rp-hits button{display:block;width:100%;text-align:left;padding:8px 10px;border:0;background:none;color:var(--ink);font:inherit;font-size:14px;cursor:pointer}",
    ".rp-hits button:hover,.rp-hits button:focus{background:var(--sel)}.rp-hits small{color:var(--mute)}.rp-no{padding:8px 10px;color:var(--mute);font-size:13px}",
    ".rp-f .chk{margin-top:4px}",
    ".rp-prev{position:relative;height:min(52vh,520px);margin:12px 0 4px;padding:12px;border-radius:10px;background:color-mix(in srgb,var(--ink) 9%,var(--panel));overflow:hidden}",
    ".rp-prev iframe{display:block;border:0;transform-origin:0 0;background:#d9d5cb;border-radius:4px}",
    ".rp-wait{display:grid;place-items:center;height:100%;color:var(--mute);font-size:13px}",
    ".rp-note{margin:4px 0 0;font-size:12.5px;color:var(--mute)}",
    "html #gmodal.rp-wide{width:min(820px,calc(100vw - 32px))}html.uiz body #gmodal.rp-wide{width:min(820px,calc(100vw / var(--uiz) - 32px))}",
    "@media (max-width:640px){.rp-types{grid-template-columns:1fr}.rp-ty small{display:none}.rp-row>label{flex-basis:100%}.rp-row>#rpGenL{flex:1 1 100%}.rp-prev{height:44vh}}"
  ].join("\n");
  document.head.appendChild(st);
  // the report dialog is wider than the others; take the width off again when any other dialog opens
  new MutationObserver(function () {
    var g = document.getElementById("gmodal"); if (!g) return;
    var mine = !!document.getElementById("rpF");
    if (mine !== g.classList.contains("rp-wide")) g.classList.toggle("rp-wide", mine);
  }).observe(document.getElementById("gBody") || document.body, { childList: true });
})();
