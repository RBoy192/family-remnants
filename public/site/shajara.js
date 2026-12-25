// Shajara (Tools > Shajara): a vertical lineage scroll that follows one person up the male line (nasab), father to father,
// with each generation's brothers beside it. Opens ready to print as a poster or save as a PDF.
//   - follows the site language: right to left in Arabic and the other right-to-left languages, words from the app dictionary
//   - Plus feature (same lock as the family book and reports: "book" in PLUS_FEATURES, src/billing.js, MAP in plus.js)
//   - pages are cut by this script with fixed row heights, so every browser prints the same sheets; "One long scroll" prints a single tall sheet
(function () {
  var S = window.__SITE || {}, F = window.__fr;
  if (!F || !F.pages) return;
  var esc = F.esc;

  var SIZES = [["a4", "A4", 210, 297], ["a3", "A3", 297, 420], ["a2", "A2", 420, 594], ["a1", "A1", 594, 841]];
  var PAPER = {};
  var px = function (mm) { return mm / 25.4 * 96; };
  SIZES.forEach(function (s) {
    var z = (px(s[2]) - 0.5) / 794;
    PAPER[s[0]] = { w: 794, h: Math.floor((px(s[3]) - 1) / z), z: z, mmw: s[2], name: s[1], css: s[2] + "mm " + s[3] + "mm", label: s[1] + " · " + s[2] + " × " + s[3] + " mm" };
  });
  var ROW = 112, HEAD1 = 100, HEAD2 = 58, CAP = 40;

  var opt = { pid: "", paper: "a4", scroll: 0, top: "old", bro: 1, sons: 1, yrs: 1 };
  try {
    var o = JSON.parse(localStorage.getItem("family-archive-shajara") || "null");
    if (o) {
      if (PAPER[o.paper]) opt.paper = o.paper;
      opt.scroll = o.scroll ? 1 : 0; opt.top = o.top === "me" ? "me" : "old";
      opt.bro = o.bro === 0 ? 0 : 1; opt.sons = o.sons === 0 ? 0 : 1; opt.yrs = o.yrs === 0 ? 0 : 1;
    }
  } catch (e) {}
  function keep() { try { localStorage.setItem("family-archive-shajara", JSON.stringify({ paper: opt.paper, scroll: opt.scroll, top: opt.top, bro: opt.bro, sons: opt.sons, yrs: opt.yrs })); } catch (e) {} }

  function tx(t) { return window.__i18n && window.__i18n.t ? window.__i18n.t(t) : t; }
  function docLang() { return document.documentElement.lang || "en"; }
  function docRtl() { return document.documentElement.classList.contains("i18n-rtl"); }
  function privOn() { try { return localStorage.getItem("family-archive-private") === "1"; } catch (e) { return false; } }

  // ---- Tools menu button, after Print a report ----
  function addButton() {
    if (S.mode === "view" || document.getElementById("shajB")) return;
    var x = document.getElementById("repB") || document.getElementById("posterB") || document.getElementById("xB");
    if (!x) return;
    var b = document.createElement("button");
    b.className = "nav"; b.type = "button"; b.id = "shajB";
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="2.5" width="8" height="4.5" rx="1"/><rect x="8" y="10" width="8" height="4.5" rx="1"/><rect x="8" y="17.5" width="8" height="4" rx="1"/><path d="M12 7v3M12 14.5v3"/></svg> Shajara lineage scroll';
    x.parentNode.insertBefore(b, x.nextSibling);
    if (window.__i18n && window.__i18n.scan) window.__i18n.scan(b);
  }
  addButton(); setTimeout(addButton, 0); setTimeout(addButton, 400); // reports.js may add its button after this script runs

  // ---- the lineage ----
  function ok(id) { var p = id && F.P.get(id); return !!p && !p.c; }
  var Q = null; // the data to print: privacy-filtered when living people are hidden
  function q(id) { return (Q && Q.get(id)) || F.P.get(id) || {}; }
  function nm(id) { var p = F.P.get(id); return p ? (p.u ? tx("Name not recorded") : F.label(p)) : ""; }
  function y4(s) { return (String(s || "").match(/\d{4}/) || [])[0] || ""; }
  function yrsOf(id) {
    var p = q(id), b = y4(p.b), d = y4(p.dd), dead = !!(p.d || p.dd);
    if (b && d) return b + " – " + d;
    if (b) return dead ? b + " – ?" : tx("b. " + b);
    if (d) return tx("d. " + d);
    return "";
  }
  function fams() { return F.state.fams || []; }
  function fatherOf(id) {
    var p = F.P.get(id); if (!p) return "";
    if (p.f && ok(p.f)) return p.f;
    var out = "";
    fams().forEach(function (f) {
      if (out || !f.k || f.k.indexOf(id) < 0) return;
      (f.p || []).forEach(function (a) { var A = F.P.get(a); if (!out && A && !A.c && A.s === "M") out = a; });
    });
    return out;
  }
  function sonsOf(id) {
    var out = [], add = function (k) { var K = F.P.get(k); if (K && !K.c && K.s === "M" && out.indexOf(k) < 0) out.push(k); };
    fams().forEach(function (f) { if (f.p && f.p.indexOf(id) >= 0) (f.k || []).forEach(add); });
    F.state.people.forEach(function (p) { if (p.f === id) add(p.id); });
    return out.sort(function (a, c) { return (+y4(F.P.get(a).b) || 9999) - (+y4(F.P.get(c).b) || 9999); });
  }
  function chain(id) { // the person, their father, grandfather... (newest first)
    var out = [id], seen = {}; seen[id] = 1;
    for (var n = 0; n < CAP; n++) {
      var f = fatherOf(out[out.length - 1]); if (!f || seen[f]) break;
      seen[f] = 1; out.push(f);
    }
    return out;
  }
  function names() {
    var st = F.state, a = st.start && F.P.get(st.start), w = st.wife && F.P.get(st.wife);
    var first = function (p) { return F.label(p).split(" ")[0]; };
    var who = [a, w].filter(function (p) { return p && !p.u; }).map(first).join(tx("and") === "and" ? " & " : " " + tx("and") + " ");
    return tx(who ? who + "'s family archive" : "Family archive");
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
  var GOLD = "#a9844a";
  function css(pp, hpx) {
    return [
      ":root{--ink:#1f2328;--mute:#5b636e;--frame:#b9ab8e;--fern:#2f5a46;--gold:" + GOLD + "}",
      "*{box-sizing:border-box}html,body{margin:0;padding:0}",
      "body{font-family:Inter,'Helvetica Neue',Arial,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
      "html[dir=rtl] *{font-family:'Noto Naskh Arabic','Geeza Pro','Segoe UI',Tahoma,serif!important}",
      ".sheet{width:" + pp.w + "px;height:" + hpx + "px;background:#fffdf8;position:relative;overflow:hidden;padding:46px 54px 40px;break-after:page;page-break-after:always;zoom:" + pp.z + "}",
      ".sheet:last-child{break-after:auto;page-break-after:auto}",
      ".sheet:before{content:'';position:absolute;inset:18px;border:1px solid var(--frame);pointer-events:none}",
      ".sheet:after{content:'';position:absolute;inset:22px;border:.5px solid #d8cdb5;pointer-events:none}",
      "header{display:flex;align-items:center;gap:14px;padding-bottom:12px;border-bottom:1.5px solid var(--ink)}",
      "header svg{width:44px;height:42px;flex:none}",
      ".kind{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--fern);font-weight:600}",
      "h1{font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:26px;line-height:1.15;margin:2px 0 0}",
      "header .right{margin-inline-start:auto;text-align:end;font-size:10px;color:var(--mute);line-height:1.5;flex:none;max-width:40%}",
      "header.cont{padding-bottom:8px}header.cont h1{font-size:16px}header.cont svg{width:28px;height:26px}",
      ".rule2{border-top:.5px solid var(--ink);margin:5px 0 12px}",
      "footer{position:absolute;left:54px;right:54px;bottom:34px;display:flex;justify-content:space-between;gap:12px;font-size:8.5px;color:var(--mute);border-top:.5px solid var(--frame);padding-top:6px}",
      // the scroll
      ".gen{height:" + ROW + "px;display:grid;grid-template-columns:1fr 290px 1fr;align-items:start;position:relative}",
      ".gen .mid{display:flex;flex-direction:column;align-items:center;height:100%}",
      ".cart{width:290px;height:62px;border:1.5px solid var(--gold);border-radius:31px;background:#fffaf0;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;box-shadow:0 0 0 3px #fffdf8,0 0 0 4px #e1d3b3}",
      ".cart.me{border-color:var(--fern);background:#f1f6ef;box-shadow:0 0 0 3px #fffdf8,0 0 0 4.5px var(--fern)}",
      ".cart.gap{border-style:dashed;background:#fffdf8}",
      ".cart .nm{font-family:'Source Serif 4',Georgia,serif;font-size:19px;font-weight:600;line-height:1.15;max-width:250px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".cart .nm.sm{font-size:15px}.cart .yr{font-size:10.5px;color:var(--mute);margin-top:2px}",
      ".cart .gn{position:absolute;inset-inline-start:-34px;top:19px;width:24px;height:24px;border-radius:50%;border:1px solid var(--gold);color:var(--gold);font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;background:#fffdf8}",
      ".con{flex:1;width:1.5px;background:var(--gold);position:relative;margin-top:2px}",
      ".con:after{content:'';position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;transform:rotate(45deg);background:#fffdf8;border:1.2px solid var(--gold)}",
      ".br{padding-inline-start:20px;padding-top:12px;display:flex;flex-wrap:wrap;gap:5px 6px;align-content:flex-start;position:relative}",
      ".br:before{content:'';position:absolute;inset-inline-start:-1px;top:31px;width:20px;border-top:1px solid var(--gold)}",
      ".chip{border:.8px solid #d8cdb5;border-radius:12px;padding:2px 9px;font-size:11px;font-family:'Source Serif 4',Georgia,serif;background:#fffdf8;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}",
      ".chip small{color:var(--mute);font-size:9.5px;font-family:Inter,sans-serif}.chip.more{color:var(--mute);border-style:dashed}",
      ".brl{width:100%;font-size:8.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);margin-bottom:1px}",
      ".tail{text-align:center;padding-top:6px}",
      ".tail h3{margin:0 0 6px;font-size:9px;letter-spacing:.16em;text-transform:uppercase;color:var(--mute);font-weight:600}",
      ".tail p{font-family:'Source Serif 4',Georgia,serif;font-size:17px;line-height:1.7;margin:0 auto;max-width:620px}",
      ".tail p i{font-style:normal;color:var(--gold);padding:0 .35em}",
      ".sons{display:flex;flex-wrap:wrap;justify-content:center;gap:5px 6px;margin-top:8px}",
      "@page{size:" + (pp.scrollCss || pp.css) + ";margin:0}",
      "@media screen{body{background:#d9d5cb;padding:16px 0}.sheet{margin:0 auto 16px;box-shadow:0 2px 12px rgba(0,0,0,.18)}}",
      "@media print{body{background:#fff}.sheet{margin:0;box-shadow:none}}"
    ].join("\n");
  }
  var RTL_CSS = ".con:after{margin:-3.5px -3.5px 0 0}";

  // ---- building the sheets ----
  function build() {
    var pp0 = PAPER[opt.paper] || PAPER.a4;
    Q = null;
    if (privOn()) { try { Q = new Map(F.privData().people.map(function (p) { return [p.id, p]; })); } catch (e) { Q = null; } }
    return loadEmblem().then(function () {
      var me = opt.pid, ch = chain(me), order = opt.top === "me" ? ch.slice() : ch.slice().reverse(), N = ch.length;
      var female = (F.P.get(me) || {}).s === "F";
      // a word between the names: "Karim son of Omar son of Yusuf"
      var son = function (id) { return tx((F.P.get(id) || {}).s === "F" ? "daughter of" : "son of"); };
      var rows = order.map(function (id, i) {
        var gen = opt.top === "me" ? i + 1 : N - i; // 1 = the person, counting back up the male line
        var P = F.P.get(id), gap = !!P.u, isMe = id === me, nmT = esc(nm(id)), small = nm(id).length > 20 ? " sm" : "";
        var yr = opt.yrs ? yrsOf(id) : "";
        var bro = "";
        if (opt.bro) {
          var f = fatherOf(id), sibs = f ? sonsOf(f).filter(function (k) { return k !== id && ok(k) && !F.P.get(k).u; }) : [];
          if (sibs.length) {
            var shown = sibs.slice(0, 6);
            bro = '<div class="br"><div class="brl">' + esc(tx(sibs.length === 1 ? "Brother" : "Brothers")) + "</div>" +
              shown.map(function (k) { var y = y4(q(k).b); return '<span class="chip">' + esc(nm(k)) + (y ? " <small>" + y + "</small>" : "") + "</span>"; }).join("") +
              (sibs.length > shown.length ? '<span class="chip more">+' + (sibs.length - shown.length) + "</span>" : "") + "</div>";
          }
        }
        var last = i === order.length - 1;
        return '<div class="gen"><div></div><div class="mid"><div class="cart' + (isMe ? " me" : "") + (gap ? " gap" : "") + '"><span class="gn">' + gen + '</span><span class="nm' + small + '">' + nmT + "</span>" + (yr ? '<span class="yr">' + esc(yr) + "</span>" : "") + "</div>" + (last && !(opt.sons && isMe && sonsOf(me).length) ? "" : '<div class="con"></div>') + "</div>" + bro + "</div>";
      });
      // the lineage in words, and the person's sons
      var words = ch.map(function (id, i) { return esc(nm(id)) + (i < ch.length - 1 ? " <i>" + esc(son(id)) + "</i> " : ""); }).join("");
      var sonsL = opt.sons ? sonsOf(me).filter(function (k) { return ok(k) && !F.P.get(k).u; }) : [];
      var sonsH = sonsL.length ? '<div class="sons">' + sonsL.slice(0, 14).map(function (k) { var y = y4(q(k).b); return '<span class="chip">' + esc(nm(k)) + (y ? " <small>" + y + "</small>" : "") + "</span>"; }).join("") + (sonsL.length > 14 ? '<span class="chip more">+' + (sonsL.length - 14) + "</span>" : "") + "</div>" : "";
      var chars = ch.reduce(function (n, id) { return n + nm(id).length + 6; }, 0), TAIL = 46 + Math.ceil(chars / 46) * 30 + (sonsH ? 74 : 0);
      var tail = '<div class="tail" style="height:' + TAIL + 'px"><h3>' + esc(tx("The lineage in words")) + "</h3><p>" + words + "</p>" + (sonsH ? '<h3 style="margin-top:10px">' + esc(tx(female ? "Her sons" : "His sons")) + "</h3>" + sonsH : "") + "</div>";
      var who = nm(me), title = tx("Lineage of " + who), kind = tx("Shajara");
      var right = esc(tx(N + (N === 1 ? " generation" : " generations"))) + " · " + esc(tx("through the male line"));
      var head = function (cont) {
        return cont ? "<header class=\"cont\">" + emblem + '<div><div class="kind">' + esc(kind) + '</div><h1>' + esc(title) + "</h1></div></header>" + '<div class="rule2"></div>'
          : "<header>" + emblem + '<div><div class="kind">' + esc(kind) + "</div><h1>" + esc(title) + '</h1></div><div class="right">' + right + '</div></header><div class="rule2"></div>';
      };
      var pages = [], pp = pp0, hpx = pp0.h;
      if (opt.scroll) {
        var total = 46 + HEAD1 + rows.length * ROW + TAIL + 70;
        hpx = Math.max(total, pp0.h);
        pp = Object.assign({}, pp0, { scrollCss: pp0.mmw + "mm " + Math.ceil(hpx * pp0.z / 96 * 25.4) + "mm" });
        pages.push(head(false) + rows.join("") + tail);
      } else {
        var room = pp0.h - 46 - 40 - 52, cur = [], used = HEAD1, first = true;
        var flush = function () { pages.push(head(!first) + cur.join("")); first = false; cur = []; used = HEAD2; };
        rows.forEach(function (r) {
          if (cur.length && used + ROW > room) flush();
          cur.push(r); used += ROW;
        });
        if (used + TAIL > room) flush();
        cur.push(tail); pages.push(head(!first) + cur.join(""));
      }
      var foot = names(), date = today(), n = pages.length;
      var body = pages.map(function (h, i) {
        return '<section class="sheet">' + h + "<footer><span>" + esc(foot) + " · familyremnants.com</span><span>" + esc(tx("Printed " + date)) + "</span><span>" + esc(tx("Page " + (i + 1) + " of " + n)) + "</span></footer></section>";
      }).join("");
      var rtl = docRtl();
      return {
        html: '<!DOCTYPE html><html lang="' + esc(docLang()) + '" dir="' + (rtl ? "rtl" : "ltr") + '"><head><meta charset="utf-8"><title>' + esc(title) + "</title>" + FONTS + (rtl ? ARFONT : "") + "<style>" + css(pp, hpx) + (rtl ? RTL_CSS : "") + "</style></head><body>" + body + "</body></html>",
        n: n, pp: pp, hpx: hpx, title: title
      };
    });
  }

  // ---- the dialog ----
  function rootId() { var r = F.ui.sel || F.ui.root; return r && ok(r) && !F.P.get(r).u ? r : F.state.start; }
  function open() {
    var sel = F.ui.sel; opt.pid = sel && ok(sel) && !F.P.get(sel).u ? sel : (opt.pid && ok(opt.pid) ? opt.pid : rootId());
    var sw = function (name, on, label) { return '<label class="chk"><input type="checkbox" name="' + name + '"' + (on ? " checked" : "") + "> " + label + "</label>"; };
    F.openG("<h2>Shajara lineage scroll</h2><p>A vertical scroll of one person's family line, father to father, with each generation's brothers beside it. It opens ready to print as a poster, or to save as a PDF.</p>" +
      '<form class="ed sj-f" id="sjF" data-own="1" novalidate autocomplete="off">' +
      '<div class="sj-row"><label class="sj-who">Follow the line of<input type="text" name="who" id="sjWho" placeholder="Type a name" value="' + esc(nm(opt.pid)) + '"><div class="sj-hits" id="sjHits" role="listbox"></div></label>' +
      '<label>Paper<select name="paper">' + SIZES.map(function (z) { return '<option value="' + z[0] + '"' + (opt.paper === z[0] ? " selected" : "") + ">" + esc(PAPER[z[0]].label) + "</option>"; }).join("") + "</select></label>" +
      '<label>Order<select name="top"><option value="old"' + (opt.top === "old" ? " selected" : "") + ">Oldest ancestor at the top</option><option value=\"me\"" + (opt.top === "me" ? " selected" : "") + ">This person at the top</option></select></label></div>" +
      sw("scroll", opt.scroll, "One long scroll on a single sheet") + sw("bro", opt.bro, "Show each generation's brothers") + sw("sons", opt.sons, "Show this person's sons") + sw("yrs", opt.yrs, "Show birth and death years") +
      '<label class="chk"><input type="checkbox" name="priv"' + (privOn() ? " checked" : "") + "> Hide details of living people</label></form>" +
      '<div class="sj-prev" id="sjPrev"><div class="sj-wait">Making the preview…</div></div><p class="sj-note" id="sjNote" aria-live="polite"></p>' +
      '<div class="acts"><button class="btn pri" type="button" id="sjPrint">Print or save as PDF</button><button class="btn" type="button" data-gclose="1">Close</button></div>', true);
    preview();
  }
  var last = null, seq = 0;
  function preview() {
    var box = document.getElementById("sjPrev"); if (!box) return;
    var my = ++seq; last = null;
    var pb = document.getElementById("sjPrint"); if (pb) pb.disabled = true;
    build().then(function (r) {
      if (my !== seq) return;
      last = r;
      box = document.getElementById("sjPrev"); if (!box) return;
      var rw = Math.round(r.pp.mmw / 25.4 * 96), wpx = box.clientWidth - 24, k = Math.min(1, wpx / rw);
      box.innerHTML = '<iframe title="Shajara preview" tabindex="-1" style="width:' + rw + "px;height:" + Math.round((box.clientHeight - 2) / k) + "px;transform:scale(" + k + ')"></iframe>';
      box.querySelector("iframe").srcdoc = r.html;
      var n = document.getElementById("sjNote");
      if (n) n.textContent = (opt.scroll ? tx("One long sheet") : r.n + (r.n === 1 ? " page" : " pages")) + " on " + r.pp.name + " paper." + (privOn() ? " Living people show names only." : "");
      if (pb) pb.disabled = false;
    }).catch(function () { if (my === seq && box) box.innerHTML = '<div class="sj-wait">This scroll could not be made. Try another person.</div>'; });
  }
  function printIt() {
    var r = last; if (!r) return;
    var html = r.html.replace("</body>", "<script>addEventListener('load',function(){(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){print()},300)})})<\/script></body>");
    var url = URL.createObjectURL(new Blob([html], { type: "text/html" })), w = window.open(url, "_blank");
    if (!w) { var a = document.createElement("a"); a.href = url; a.download = "shajara.html"; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function hits(t) {
    var box = document.getElementById("sjHits"); if (!box) return;
    t = (t || "").trim();
    if (t.length < 2 || t === nm(opt.pid)) { box.innerHTML = ""; box.classList.remove("on"); return; }
    var l = (F.findPeople(t) || []).filter(function (p) { return p && !p.u && !p.c; }).slice(0, 8);
    box.innerHTML = l.length ? l.map(function (p) { var y = y4(p.b); return '<button type="button" role="option" data-sjpick="' + p.id + '">' + esc(F.label(p)) + (y ? " <small>" + y + "</small>" : "") + "</button>"; }).join("") : '<div class="sj-no">No one by that name</div>';
    box.classList.add("on");
  }
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest("#shajB")) { open(); return; }
    var pk = t.closest("[data-sjpick]");
    if (pk) { opt.pid = pk.getAttribute("data-sjpick"); var w = document.getElementById("sjWho"); if (w) w.value = nm(opt.pid); hits(""); preview(); return; }
    if (t.closest("#sjPrint")) { printIt(); return; }
    if (!t.closest(".sj-who")) hits("");
  });
  var pt = 0;
  var onEdit = function (e) {
    var f = e.target && e.target.closest && e.target.closest("#sjF"); if (!f) return;
    var k = e.target.name;
    if (k === "who") { if (e.type === "input") hits(e.target.value); return; }
    if (k === "paper") opt.paper = PAPER[e.target.value] ? e.target.value : "a4";
    if (k === "top") opt.top = e.target.value === "me" ? "me" : "old";
    if (k === "scroll" || k === "bro" || k === "sons" || k === "yrs") opt[k] = e.target.checked ? 1 : 0;
    if (k === "priv") { try { localStorage.setItem("family-archive-private", e.target.checked ? "1" : "0"); } catch (x) {} var pc = document.getElementById("privC"); if (pc) pc.checked = e.target.checked; }
    keep(); clearTimeout(pt); pt = setTimeout(preview, 150);
  };
  document.addEventListener("change", onEdit); document.addEventListener("input", onEdit);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target && e.target.id === "sjWho") { e.preventDefault(); var b = document.querySelector("#sjHits [data-sjpick]"); if (b) b.click(); }
  });

  var st = document.createElement("style");
  st.textContent = [
    ".sj-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-top:10px}.sj-row>label{flex:1 1 180px;min-width:0}.sj-row select{width:100%}",
    ".sj-who{position:relative}",
    ".sj-hits{display:none;position:absolute;inset-inline:0;top:100%;z-index:5;margin-top:2px;background:var(--card);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.15);max-height:240px;overflow:auto}",
    ".sj-hits.on{display:block}.sj-hits button{display:block;width:100%;text-align:start;padding:8px 10px;border:0;background:none;color:var(--ink);font:inherit;font-size:14px;cursor:pointer}",
    ".sj-hits button:hover,.sj-hits button:focus{background:var(--sel)}.sj-hits small{color:var(--mute)}.sj-no{padding:8px 10px;color:var(--mute);font-size:13px}",
    ".sj-f .chk{margin-top:4px}",
    ".sj-prev{position:relative;height:min(52vh,520px);margin:12px 0 4px;padding:12px;border-radius:10px;background:color-mix(in srgb,var(--ink) 9%,var(--panel));overflow:hidden}",
    ".sj-prev iframe{display:block;border:0;transform-origin:0 0;background:#d9d5cb;border-radius:4px}",
    ".sj-wait{display:grid;place-items:center;height:100%;color:var(--mute);font-size:13px}",
    ".sj-note{margin:4px 0 0;font-size:12.5px;color:var(--mute)}",
    "@media (max-width:640px){.sj-row>label{flex-basis:100%}.sj-prev{height:44vh}}"
  ].join("\n");
  document.head.appendChild(st);
})();
