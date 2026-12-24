/* Record tools for familyremnants.com tree pages (loaded by siteTag in src/worker.js):
 *  - Change history per person: every change now remembers which fields it changed (entry.d in state.log, written by
 *    __fr.onLog as the change is logged). The details pane lists one person's changes, with old and new values, and
 *    "Undo this change" puts back just that one change (later changes stay). Older log lines that only have a message
 *    are matched by name and listed without details.
 *  - Missing info and mistakes page (nav "Missing info and mistakes", page "gaps"; old page name "checks" still opens it): Missing info from the tree page
 *    on the left (__fr.gapsHTML), and on the right "Mistakes and spellings":
 *      Possible mistakes: impossible or unlikely facts (died before born, born before a parent, aged over 120...),
 *      each with Show on tree, Open and "Not a mistake" (kept with the tree in state.ck, so family see it too).
 *      Place spellings: groups places that look like one place written differently ("Karbala", "Kerbala",
 *      "Karbala, Iraq"), merges a group into one spelling with a preview (one undoable change), and lists every
 *      place so any one can be renamed everywhere at once.
 * It reaches the page through window.__fr; no layout code changes. The document scanner is public/site/scan.js.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !F.pages || !document.getElementById("view")) return;
  var S = window.__SITE || {}, VIEW = S.mode === "view";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var J = function (v) { return v === undefined ? "" : JSON.stringify(v); };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "recordsCSS";
  css.textContent = [
    /* history in the details pane */
    ".rc-hist{margin:4px 0 16px;border:1px solid var(--line);border-radius:10px;background:var(--card)}",
    ".rc-hist>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:600;font-size:14px}",
    ".rc-hist>summary::-webkit-details-marker{display:none}",
    ".rc-hist>summary::before{content:'';width:7px;height:7px;border-right:1.6px solid var(--mute);border-bottom:1.6px solid var(--mute);transform:rotate(-45deg);transition:transform .15s;margin-right:2px}",
    ".rc-hist[open]>summary::before{transform:rotate(45deg)}",
    ".rc-hist>summary .ct{margin-left:auto;color:var(--mute);font-weight:400;font-size:12.5px}",
    ".rc-hbody{padding:0 12px 10px;display:flex;flex-direction:column;gap:8px}",
    ".rc-he{border-top:1px solid var(--line);padding-top:8px}",
    ".rc-he>div:first-child{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}",
    ".rc-he b{font-weight:600;font-size:13.5px}",
    ".rc-he small{color:var(--mute);font-size:12px}",
    ".rc-ch{margin:4px 0 0;padding:0;list-style:none;font-size:13px;display:flex;flex-direction:column;gap:3px}",
    ".rc-ch li{line-height:1.4;overflow-wrap:anywhere}",
    ".rc-ch .k{color:var(--mute)}",
    ".rc-ch del{color:light-dark(#9a3b2f,#f0a196);text-decoration:line-through;text-decoration-thickness:1px}",
    ".rc-ch ins{color:var(--fern);text-decoration:none;font-weight:500}",
    ".rc-ch .ar{color:var(--mute);padding:0 4px}",
    ".rc-he .btn{height:30px;padding:0 11px;font-size:12.5px;margin-top:6px}",
    ".rc-old{color:var(--mute);font-size:12.5px;margin:6px 0 0}",
    ".rc-more{border:0;background:none;color:var(--fern);cursor:pointer;padding:4px 0;font-size:13px;text-align:left}",
    ".rc-acts{display:flex;gap:14px;flex-wrap:wrap;margin:0 0 10px}",
    ".rc-acts .lnk{border:0;background:none;padding:0;color:var(--fern);cursor:pointer;font-size:13.5px;text-decoration:underline;display:inline-flex;align-items:center;gap:6px}",
    /* tree health card */
    ".th{border:1px solid var(--line);background:var(--card);border-radius:14px;padding:16px 18px;margin:0 0 22px}",
    ".th-top{display:flex;align-items:center;gap:18px;flex-wrap:wrap}",
    ".th-ring{width:92px;height:92px;flex:none;position:relative}",
    ".th-ring svg{width:100%;height:100%;display:block}",
    ".th-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 28px 'Source Serif 4',Georgia,serif;color:var(--ink)}",
    ".th-sum{flex:1 1 220px;min-width:0}",
    ".th-sum h2{margin:0 0 2px;font:600 21px/1.25 'Source Serif 4',Georgia,serif;color:var(--ink)}",
    ".th-sum p{margin:0;color:var(--mute);font-size:13px;max-width:560px}",
    ".th-tr{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;color:var(--mute);font-size:12px}",
    ".th-tr svg{width:150px;height:38px;display:block;overflow:visible}",
    ".th-cats{margin:14px 0 0;display:flex;flex-direction:column}",
    ".th-c{border-top:1px solid var(--line)}",
    ".th-c>summary{cursor:pointer;list-style:none;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(60px,1fr) 46px;gap:6px 12px;align-items:center;padding:9px 2px;font-size:14px}",
    ".th-c>summary::-webkit-details-marker{display:none}",
    ".th-c>summary .nm{display:flex;align-items:center;gap:8px;min-width:0}",
    ".th-c>summary .nm::before{content:'';width:7px;height:7px;flex:none;border-right:1.6px solid var(--mute);border-bottom:1.6px solid var(--mute);transform:rotate(-45deg);transition:transform .15s}",
    ".th-c[open]>summary .nm::before{transform:rotate(45deg)}",
    ".th-c .ct{color:var(--mute);font-size:12.5px;margin-left:4px;white-space:nowrap}",
    ".th-bar{height:7px;border-radius:4px;background:var(--line);overflow:hidden}",
    ".th-bar i{display:block;height:100%;border-radius:4px;background:var(--fern)}",
    ".th-bar i.mid{background:light-dark(#b7791f,#e0b04f)}",
    ".th-bar i.low{background:light-dark(#b42318,#f97066)}",
    ".th-c .sc{text-align:right;font-weight:600;font-variant-numeric:tabular-nums}",
    ".th-c.off .sc{color:var(--mute);font-weight:400}",
    ".th-l{padding:0 2px 10px;display:flex;flex-direction:column;gap:2px}",
    ".th-l .it{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:13.5px;padding:3px 0}",
    ".th-l .it small{color:var(--mute);font-size:12.5px}",
    ".th-l .gname{font-size:13.5px;border:0;background:none;padding:0;color:var(--fern);text-decoration:underline;cursor:pointer;font-family:inherit;text-align:left}",
    ".th-c.off .th-bar i{width:0!important}",
    ".th-l .rc-more{padding:2px 0}",
    ".th-note{color:var(--mute);font-size:12.5px;margin:0;padding:0 2px 10px}",
    /* checks page */
    /* Missing info and mistakes: two halves side by side, stacked when the page is narrow (phones, or the details pane is open) */
    ".tu-wrap{container:tu/inline-size}",
    ".tu-cols{display:grid;grid-template-columns:minmax(0,1fr);gap:22px;align-items:start}",
    "@container tu (min-width:640px){.tu-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}}",
    "@supports not (container-type:inline-size){@media (min-width:1000px){.tu-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}}}",
    ".tu-col{min-width:0}",
    ".tu-col+.tu-col{border-top:1px solid var(--line);padding-top:18px}",
    "@container tu (min-width:640px){.tu-col+.tu-col{border-top:0;padding-top:0;border-left:1px solid var(--line);padding-left:24px}}",
    ".tu-h{font:600 21px/1.25 'Source Serif 4',Georgia,serif;margin:0 0 4px;color:var(--ink)}",
    ".tu-sub{color:var(--mute);font-size:13px;margin:0 0 12px;max-width:620px}",
    ".tu-col .gl{max-width:none}",
    ".tu-col .gi{flex-wrap:wrap;row-gap:8px}",
    ".tu-col .gi>div:first-child{flex:1 1 240px;min-width:0}",
    ".tu-col .rc-btns{flex:0 1 auto}",
    ".tu-col .rc-note{max-width:none}",
    ".rc-chips{margin-bottom:16px}.rc-chips .chip b{margin-left:8px;font-weight:600}",
    ".rc-ci{align-items:flex-start;flex-wrap:wrap}",
    ".rc-ci>div:first-child{min-width:min(100%,280px)}",
    ".rc-ci .rc-t{display:flex;align-items:center;gap:8px;font:600 15px 'Source Serif 4',Georgia,serif}",
    ".rc-ci .rc-t::before{content:'';width:9px;height:9px;border-radius:50%;flex:none;background:light-dark(#b7791f,#e0b04f)}",
    ".rc-ci.rc-err .rc-t::before{background:light-dark(#b42318,#f97066)}",
    ".rc-ci.rc-info .rc-t::before{background:var(--mute)}",
    ".rc-facts{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px;font-size:13px;color:var(--ink)}",
    ".rc-facts span i{font-style:normal;color:var(--mute);margin-right:4px}",
    ".rc-facts .gname{font-size:13.5px}",
    ".rc-btns{display:flex;gap:6px;flex-wrap:wrap;align-self:center}",
    ".rc-btns .btn{height:34px;padding:0 12px;font-size:13px}",
    ".rc-note{max-width:760px;color:var(--mute);font-size:13px;margin:0 0 12px}",
    ".rc-tog{border:0;background:none;color:var(--fern);cursor:pointer;padding:6px 0;font-size:13px}",
    ".rc-dim{opacity:.6}",
    /* places */
    ".rc-pg{border:1px solid var(--line);background:var(--card);border-radius:10px;padding:12px 14px;max-width:760px}",
    ".rc-pg h3{margin:0 0 8px;font:600 15px 'Source Serif 4',Georgia,serif}",
    ".rc-pv{display:grid;grid-template-columns:auto auto 1fr auto;gap:6px 10px;align-items:center;font-size:14px}",
    ".rc-pv .n{color:var(--mute);font-size:12.5px;white-space:nowrap}",
    ".rc-pv label{display:contents;cursor:pointer}",
    ".rc-pv input[type=text]{height:34px;border:1px solid var(--line);border-radius:8px;padding:0 10px;background:var(--bg);color:var(--ink);font:inherit;width:100%;min-width:0}",
    ".rc-pv .h{font-size:11.5px;color:var(--mute);text-transform:uppercase;letter-spacing:.04em}",
    ".rc-prev{margin:10px 0 0;font-size:12.5px;color:var(--mute)}",
    ".rc-prev summary{cursor:pointer;color:var(--fern)}",
    ".rc-prev ul{margin:6px 0 0;padding-left:18px;max-height:180px;overflow:auto}",
    ".rc-pg .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}",
    ".rc-pg .btn{height:36px}",
    ".rc-pl{max-width:760px;border-collapse:collapse;width:100%;font-size:14px}",
    ".rc-pl td{border-top:1px solid var(--line);padding:6px 4px;vertical-align:middle}",
    ".rc-pl td:nth-child(2){color:var(--mute);font-size:12.5px;white-space:nowrap;text-align:right;padding-right:12px}",
    ".rc-pl td:last-child{text-align:right;width:1%}",
    ".rc-pl .btn{height:30px;padding:0 10px;font-size:12.5px}",
    ".rc-find{height:38px;border:1px solid var(--line);border-radius:9px;padding:0 12px;background:var(--card);color:var(--ink);font:inherit;width:min(100%,360px);margin:0 0 8px}",
    ".rc-in{width:100%;height:40px;border:1px solid var(--line);border-radius:9px;padding:0 12px;background:var(--card);color:var(--ink);font:inherit;margin:4px 0 14px}",
    "#hlbar .rc-bt{overflow:hidden;text-overflow:ellipsis}",
    "@media(max-width:900px){.rc-pv{grid-template-columns:auto 1fr auto}.rc-pv .x{display:none}.rc-btns{width:100%}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- people helpers ---------- */
  var P = function (id) { return F.P.get(id); };
  var real = function (p) { return p && !p.u && !p.c; };
  var nameOf = function (id) { var p = P(id); return p ? F.label(p) : ""; };
  var canEdit = function (id) { return !F.RO && F.ownOK(id); };
  var ck = function () { var s = F.state; return Array.isArray(s.ck) ? s.ck : []; };

  /* ======================================================================
     1. What each change changed (entry.d), for the history of one person
     ====================================================================== */
  var BIG = 400, MAXD = 60;
  function famKey(f) { return (f.p || []).slice().sort().join("|"); }
  function docT(d) { return String(d && (d.t || d.fn) || "Untitled").slice(0, 60); }
  function diffState(A, B) {
    var out = [], pa = new Map(), pb = new Map();
    (A.people || []).forEach(function (p) { pa.set(p.id, p); });
    (B.people || []).forEach(function (p) { pb.set(p.id, p); });
    var put = function (o, k, a, b) {
      var ja = J(a), jb = J(b);
      if (ja.length > BIG || jb.length > BIG) { o.big = 1; return; }
      if (a !== undefined) o.o = a;
      if (b !== undefined) o.n = b;
    };
    pb.forEach(function (b, id) {
      var a = pa.get(id);
      if (!a) { out.push({ i: id, a: 1, nm: F.label(b) }); return; }
      if (J(a) === J(b)) return;
      var ks = {}; Object.keys(a).concat(Object.keys(b)).forEach(function (k) { ks[k] = 1; });
      Object.keys(ks).forEach(function (k) {
        if (k === "id" || J(a[k]) === J(b[k])) return;
        if (k === "docs") {
          var ia = {}, ib = {}; (a.docs || []).forEach(function (d) { ia[d.id] = d; }); (b.docs || []).forEach(function (d) { ib[d.id] = d; });
          var add = (b.docs || []).filter(function (d) { return !ia[d.id]; }).map(docT), del = (a.docs || []).filter(function (d) { return !ib[d.id]; }).map(docT);
          var ed = (b.docs || []).filter(function (d) { return ia[d.id] && J(ia[d.id]) !== J(d); }).map(docT);
          var o = { i: id, k: "docs" }; if (add.length) o.add = add; if (del.length) o.del = del; if (ed.length) o.ed = ed; out.push(o); return;
        }
        var it = { i: id, k: k }; put(it, k, a[k], b[k]); out.push(it);
      });
    });
    pa.forEach(function (a, id) { if (!pb.has(id)) out.push({ i: id, r: 1, nm: F.label(a) }); });
    var fa = new Map(), fb = new Map();
    (A.fams || []).forEach(function (f) { fa.set(famKey(f), f); });
    (B.fams || []).forEach(function (f) { fb.set(famKey(f), f); });
    fb.forEach(function (b, key) {
      var a = fa.get(key), ids = key.split("|");
      if (!a) { if (ids.length > 1) out.push({ f: ids, a: 1 }); return; }
      if (J(a) === J(b)) return;
      var ks = {}; Object.keys(a).concat(Object.keys(b)).forEach(function (k) { ks[k] = 1; });
      Object.keys(ks).forEach(function (k) {
        if (k === "p" || k === "k" || J(a[k]) === J(b[k])) return;
        var it = { f: ids, k: k }; put(it, k, a[k], b[k]); out.push(it);
      });
    });
    fa.forEach(function (a, key) { var ids = key.split("|"); if (!fb.has(key) && ids.length > 1) out.push({ f: ids, r: 1 }); });
    return out;
  }
  F.onLog = function (entry, pre) {
    if (!entry) return;
    var A; try { A = JSON.parse(pre); } catch (e) { return; }
    if (!A || !Array.isArray(A.people)) return;
    var d = diffState(A, F.state);
    if (!d.length) { entry.dn = 0; return; }
    if (d.length > MAXD) { entry.dn = d.length; return; }
    entry.d = d;
    /* typing in one box saves every pause: fold a run of edits to the same field by the same person into one */
    var log = F.state.log, prev = log[log.length - 2];
    if (prev && prev.d && prev.d.length === 1 && d.length === 1 && prev.by === entry.by && prev.m === entry.m) {
      var x = prev.d[0], y = d[0];
      if (x.k && y.k && x.k !== "docs" && !x.big && !y.big && !x.a && !x.r && x.i === y.i && J(x.f) === J(y.f) && x.k === y.k && Date.parse(entry.t) - Date.parse(prev.t) < 180000) {
        if ("o" in x) y.o = x.o; else delete y.o;
        delete prev.d; prev.dx = 1;
        if (J(y.o) === J(y.n)) { delete entry.d; entry.dx = 1; }
      }
    }
  };

  /* ---------- labels for fields ---------- */
  var FIELD = { n: "Name", s: "Sex", b: "Date of birth", pl: "Birth place", dd: "Date of death", dp: "Death place", d: "Passed away", k: "Known as",
    ns: "Other spellings", nt: "Notes", f: "Father", m: "Mother", ft: "Link to father", mt: "Link to mother", tw: "Twin", fr: "Friends and pets", sd: "Side",
    md: "Marriage date", mp: "Marriage place", st: "Marriage status", x: "Separated", cx: "Custom fields", docs: "Stories and documents", u: "Name not recorded", c: "Children" };
  function fieldName(k) {
    if (FIELD[k]) return FIELD[k];
    var xf = F.XF || [];
    for (var g = 0; g < xf.length; g++) for (var i = 0; i < xf[g][1].length; i++) if (xf[g][1][i][0] === k) return xf[g][1][i][1];
    return k;
  }
  var SEX = { M: "Male", F: "Female" }, LINK = { step: "Step", adopt: "Adoptive", foster: "Foster" };
  var MST = { mar: "Married", eng: "Engaged", par: "Partners, not married", sep: "Separated", div: "Divorced", ann: "Annulled", wid: "Widowed", unk: "Not known" };
  function valTxt(k, v) {
    if (v === undefined || v === null || v === "") return "";
    if (k === "f" || k === "m") return nameOf(v) || "Someone no longer in the tree";
    if (k === "tw" || k === "fr") return (Array.isArray(v) ? v : []).map(function (x) { return nameOf(x); }).filter(Boolean).join(", ");
    if (k === "s") return SEX[v] || v;
    if (k === "ft" || k === "mt") return LINK[v] || v;
    if (k === "st") return MST[v] || v;
    if (k === "d" || k === "u" || k === "c" || k === "x") return v ? "Yes" : "";
    if (k === "sd") return v === "s" ? "Your side" : v === "z" ? "Partner's side" : v;
    if (typeof v === "object") return Object.keys(v).map(function (n) { return n + ": " + v[n]; }).join(", ");
    return String(v);
  }
  function itemHTML(it, id) {
    if (it.a && it.i) return "<li>" + (it.i === id ? "Added to the tree" : "<span class='k'>Added</span> " + esc(it.nm || nameOf(it.i))) + "</li>";
    if (it.r && it.i) return "<li>" + (it.i === id ? "Removed from the tree" : "<span class='k'>Removed</span> " + esc(it.nm)) + "</li>";
    var other = it.f ? it.f.filter(function (x) { return x !== id; }).map(nameOf).filter(Boolean).join(", ") : "";
    if (it.f && it.a) return "<li><span class='k'>Husband or wife added</span> " + esc(other) + "</li>";
    if (it.f && it.r) return "<li><span class='k'>Husband or wife removed</span> " + esc(other) + "</li>";
    if (it.i && it.i !== id && (it.k === "f" || it.k === "m")) {
      var linked = it.n === id;
      return "<li><span class='k'>" + (linked ? "Child linked" : "Child unlinked") + "</span> " + esc(nameOf(it.i)) + "</li>";
    }
    if (it.k === "docs") {
      var h = "";
      (it.add || []).forEach(function (t) { h += "<li><span class='k'>Story or document added</span> " + esc(t) + "</li>"; });
      (it.del || []).forEach(function (t) { h += "<li><span class='k'>Story or document removed</span> " + esc(t) + "</li>"; });
      (it.ed || []).forEach(function (t) { h += "<li><span class='k'>Story or document changed</span> " + esc(t) + "</li>"; });
      return h;
    }
    var lab = "<span class='k'>" + esc(fieldName(it.k)) + "</span>" + (it.f && other ? " <span class='k'>(" + esc(other) + ")</span>" : "");
    if (it.big) return "<li>" + lab + " <span class='k'>changed</span></li>";
    var o = valTxt(it.k, it.o), n = valTxt(it.k, it.n);
    if (o && n) return "<li>" + lab + " <del>" + esc(o) + "</del><span class='ar' aria-hidden='true'>→</span><ins>" + esc(n) + "</ins></li>";
    if (n) return "<li>" + lab + " <ins>" + esc(n) + "</ins></li>";
    if (o) return "<li>" + lab + " <del>" + esc(o) + "</del> <span class='k'>removed</span></li>";
    return "<li>" + lab + "</li>";
  }
  function touches(it, id) { return it.i === id || (it.f && it.f.indexOf(id) >= 0) || ((it.k === "f" || it.k === "m") && (it.o === id || it.n === id)); }
  function undoable(it) { return !!it.k && it.k !== "docs" && !it.big && !it.a && !it.r; }
  function agoTxt(t) {
    var s = Math.round((Date.now() - Date.parse(t)) / 1000);
    if (!(s >= 0)) return "";
    if (s < 60) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    try { return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; }
  }
  var histOpen = {}, histAll = {};
  function personLog(id) {
    var log = F.state.log || [], rows = [], old = [], cut = log.length;
    for (var i = 0; i < log.length; i++) if (log[i] && (log[i].d || log[i].dx || "dn" in log[i])) { cut = i; break; }
    var p = P(id), nm = p && real(p) ? F.label(p) : "";
    for (var j = log.length - 1; j >= 0; j--) {
      var e = log[j]; if (!e) continue;
      if (e.d) { var its = e.d.filter(function (it) { return touches(it, id); }); if (its.length) rows.push({ e: e, i: j, its: its }); }
      else if (j < cut && nm.length > 2 && String(e.m || "").indexOf(nm) >= 0) old.push({ e: e, i: j });
    }
    return { rows: rows, old: old };
  }
  function histHTML(id) {
    if (VIEW) return "";
    var p = P(id); if (!p || p.c) return "";
    var L = personLog(id), n = L.rows.length + L.old.length;
    var acts = canEdit(id) && real(p) && window.__frScan ? "<div class='rc-acts'><button type='button' class='lnk' data-rcscan='" + esc(id) + "'><svg width='15' height='15' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3'/><path d='M8 9h8M8 12h8M8 15h5'/></svg>Scan a certificate</button></div>" : "";
    if (!n) return acts;
    var all = histAll[id], shown = all ? L.rows : L.rows.slice(0, 12), ed = canEdit(id);
    var h = "<details class='rc-hist' data-rchist='" + esc(id) + "'" + (histOpen[id] ? " open" : "") + "><summary>Change history<span class='ct'>" + n + "</span></summary><div class='rc-hbody'>";
    shown.forEach(function (r) {
      var can = ed && r.its.some(undoable);
      h += "<div class='rc-he'><div><b data-i18n-skip>" + esc(r.e.m || "Change") + "</b><small><span data-i18n-skip>" + esc(r.e.by || "") + "</span>" + (r.e.by ? "" : "<span>Someone</span>") + " · <span>" + esc(agoTxt(r.e.t)) + "</span></small></div>"
        + "<ul class='rc-ch'>" + r.its.map(function (it) { return itemHTML(it, id); }).join("") + "</ul>"
        + (can ? "<button class='btn' type='button' data-rcundo='" + r.i + "' data-rcid='" + esc(id) + "'>Undo this change</button>" : "") + "</div>";
    });
    if (!all && L.rows.length > shown.length) h += "<button type='button' class='rc-more' data-rcall='" + esc(id) + "'>Show all " + L.rows.length + " changes</button>";
    if (L.old.length) {
      h += "<p class='rc-old'>Earlier changes that mention them (from before changes were recorded field by field):</p>";
      (all ? L.old : L.old.slice(0, 8)).forEach(function (r) { h += "<div class='rc-he'><div><b data-i18n-skip>" + esc(r.e.m || "Change") + "</b><small><span data-i18n-skip>" + esc(r.e.by || "") + "</span>" + (r.e.by ? "" : "<span>Someone</span>") + " · <span>" + esc(agoTxt(r.e.t)) + "</span></small></div></div>"; });
      if (!all && L.old.length > 8) h += "<button type='button' class='rc-more' data-rcall='" + esc(id) + "'>Show all</button>";
    }
    return acts + h + "</div></details>";
  }
  F.docs.push({ html: histHTML });

  function findFam(ids) { var key = ids.slice().sort().join("|"); return F.state.fams.find(function (f) { return famKey(f) === key; }); }
  function undoEntry(i, id, force) {
    var e = (F.state.log || [])[i]; if (!e || !e.d) return;
    var its = e.d.filter(function (it) { return (!id || touches(it, id)) && undoable(it); }), clash = [], todo = [];
    its.forEach(function (it) {
      var o = it.i ? P(it.i) : findFam(it.f);
      if (!o) { clash.push([it, null]); return; }
      if ((it.k === "f" || it.k === "m") && it.o && !P(it.o)) { clash.push([it, null]); return; }
      if (J(o[it.k]) !== J(it.n)) clash.push([it, o[it.k]]);
      todo.push([o, it]);
    });
    if (clash.length && !force) {
      var rows = clash.map(function (c) {
        var it = c[0], lab = esc(fieldName(it.k)) + (it.i && it.i !== id ? " (" + esc(nameOf(it.i)) + ")" : "");
        return c[1] === null && !todo.some(function (t) { return t[1] === it; }) ? "<li>" + lab + ": <span class='k'>can't be put back (that person or couple is no longer in the tree)</span></li>"
          : "<li>" + lab + ": <span class='k'>now</span> <ins>" + esc(valTxt(it.k, c[1]) || "empty") + "</ins><span class='ar'>→</span><span class='k'>would go back to</span> <del>" + esc(valTxt(it.k, it.o) || "empty") + "</del></li>";
      }).join("");
      F.openG("<h2>Changed again since</h2><p>Some of this has been changed again after this edit. Putting it back replaces the newer value.</p><ul class='rc-ch'>" + rows + "</ul>"
        + (todo.length ? "<div class='acts'><button class='btn pri' type='button' data-rcforce='" + i + "' data-rcid='" + esc(id) + "'>Put it back anyway</button><button class='btn' type='button' data-gclose='1'>Cancel</button></div>" : "<div class='acts'><button class='btn' type='button' data-gclose='1'>Close</button></div>"), false);
      return;
    }
    if (!todo.length) return;
    var before = F.snapshot();
    todo.forEach(function (t) { var o = t[0], it = t[1]; if ("o" in it) o[it.k] = JSON.parse(JSON.stringify(it.o)); else delete o[it.k]; });
    F.closeG();
    var p = id && P(id);
    F.commit(id ? "Undid one change to " + (p ? F.label(p) : "someone") + ": " + String(e.m || "").slice(0, 80) : "Undid a change: " + String(e.m || "").slice(0, 80), before);
    if (id && P(id)) F.openDrawer(id);
    else if (!id) F.render(false);
  }
  /* what undoing one whole log entry would do, for the History timeline's preview: lines with now / goes back to, and what can't be put back */
  function previewUndo(i) {
    var e = (F.state.log || [])[i]; if (!e || !e.d) return null;
    var rows = [], stuck = 0, can = true;
    e.d.forEach(function (it) {
      if (!undoable(it)) { stuck++; return; }
      var o = it.i ? P(it.i) : findFam(it.f), who = it.i ? nameOf(it.i) : (it.f || []).map(nameOf).filter(Boolean).join(" and ");
      if (!o || ((it.k === "f" || it.k === "m") && it.o && !P(it.o))) { stuck++; return; }
      if (it.i && !canEdit(it.i)) can = false;
      var now = valTxt(it.k, o[it.k]), back = valTxt(it.k, it.o);
      rows.push("<li><span class='k'>" + esc(fieldName(it.k)) + (who ? " (" + esc(who) + ")" : "") + ":</span> " + (now ? "<del>" + esc(now) + "</del>" : "<span class='k'>empty</span>") + "<span class='ar' aria-hidden='true'>\u2192</span>" + (back ? "<ins>" + esc(back) + "</ins>" : "<span class='k'>empty</span>") + "</li>");
    });
    return { rows: rows, stuck: stuck, can: can && rows.length > 0 };
  }

  /* ======================================================================
     2. Possible mistakes
     ====================================================================== */
  var NOW = function () { var n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; };
  /* a date as a range of day numbers, so "1950" and "May 1950" compare fairly with "4 May 1950" */
  function rng(s) {
    if (!s) return null;
    /* approximate dates widen the range, so only dates that can't be right are flagged */
    var Q = F.dQual ? F.dQual(s) : { q: "" }, Y = 372, A;
    if (Q.q === "bet") { A = rng0(Q.a); var Bq = rng0(Q.b); return A && Bq ? { lo: A.lo, hi: Bq.hi, txt: String(s) } : null; }
    if (Q.q === "bef") { A = rng0(Q.a); return A ? { lo: A.lo - 120 * Y, hi: A.hi, txt: String(s) } : null; }
    if (Q.q === "aft") { A = rng0(Q.a); return A ? { lo: A.lo, hi: A.hi + 120 * Y, txt: String(s) } : null; }
    if (Q.q === "dec") return { lo: Q.y0 * Y, hi: Q.y1 * Y + Y - 1, txt: String(s) };
    if (Q.q === "sea") { A = rng0(Q.a); return A ? { lo: A.lo, hi: A.hi + 62, txt: String(s) } : null; }
    return rng0(s);
  }
  function rng0(s) {
    if (!s) return null;
    var D = F.dParts(s); if (!D || !D.y) return null;
    var about = /\b(about|abt|circa|ca|c\.|around|approx)/i.test(String(s)) ? 3 * 372 : 0;
    var base = D.y * 372, lo, hi;
    if (D.m == null) { lo = base; hi = base + 371; }
    else if (!D.d) { lo = base + D.m * 31; hi = lo + 30; }
    else { lo = hi = base + D.m * 31 + D.d - 1; }
    return { lo: lo - about, hi: hi + about, txt: String(s) };
  }
  function today() { var n = NOW(); var v = n.y * 372 + n.m * 31 + n.d - 1; return { lo: v, hi: v, txt: "" }; }
  var before = function (a, b) { return a && b && a.hi < b.lo; };
  var minYears = function (a, b) { return (b.lo - a.hi) / 372; };
  var maxYears = function (a, b) { return (b.hi - a.lo) / 372; };
  var bio = function (child, k) { var t = child[k === "f" ? "ft" : "mt"]; return !t; };

  var RULES = {
    dbb: ["err", "Died before they were born"], fut: ["err", "Date in the future"], cbp: ["err", "Born before their parent"],
    py: ["warn", "Parent very young at the birth"], po: ["warn", "Parent very old at the birth"], amd: ["err", "Born after their mother died"],
    afd: ["warn", "Born long after their father died"], old: ["warn", "Lived past 120"], alive: ["warn", "Would be over 110 and not marked as passed away"],
    mbb: ["err", "Married before they were born"], my: ["warn", "Married very young"], mad: ["warn", "Married after they died"],
    loop: ["err", "Their own ancestor (a loop in the tree)"], fsex: ["warn", "Father marked as female"], msex: ["warn", "Mother marked as male"],
    twin: ["warn", "Twins with different birth dates"], sib: ["warn", "Brothers or sisters born too close together"], date: ["info", "Date not understood"]
  };
  function fact(lab, val, id) {
    return "<span>" + (lab ? "<i>" + esc(lab) + "</i>" : "") + (id ? "<button type='button' class='gname' data-go='" + esc(id) + "'>" + esc(val) + "</button>" : esc(val)) + "</span>";
  }
  function checks() {
    var out = [], ppl = F.state.people.filter(real), T = today();
    var add = function (r, ids, facts) { out.push({ r: r, ids: ids, key: r + "|" + ids.join("|"), facts: facts }); };
    var by = {}; ppl.forEach(function (p) { by[p.id] = p; });
    ppl.forEach(function (p) {
      var B = rng(p.b), D = rng(p.dd);
      [["b", "Date of birth"], ["dd", "Date of death"], ["bd", "Burial date"]].forEach(function (k) {
        if (p[k[0]] && !F.dParts(p[k[0]])) add("date", [p.id, k[0]], [fact("", F.label(p), p.id), fact(k[1], p[k[0]])]);
      });
      if (before(D, B)) add("dbb", [p.id], [fact("", F.label(p), p.id), fact("Born", p.b), fact("Died", p.dd)]);
      if (B && B.lo > T.hi) add("fut", [p.id, "b"], [fact("", F.label(p), p.id), fact("Born", p.b)]);
      if (D && D.lo > T.hi) add("fut", [p.id, "dd"], [fact("", F.label(p), p.id), fact("Died", p.dd)]);
      if (B && D && minYears(B, D) > 120) add("old", [p.id], [fact("", F.label(p), p.id), fact("Born", p.b), fact("Died", p.dd)]);
      if (B && !D && !p.d && minYears(B, T) > 110) add("alive", [p.id], [fact("", F.label(p), p.id), fact("Born", p.b), fact("Age now", String(Math.floor(minYears(B, T))))]);
      ["f", "m"].forEach(function (k) {
        var q = p[k] && F.P.get(p[k]); if (!q || q.c) return;
        if (!q.u && !bio(p, k)) return;
        if (k === "f" && q.s === "F") add("fsex", [p.id, q.id], [fact("", F.label(p), p.id), fact("Father", F.label(q), q.id)]);
        if (k === "m" && q.s === "M") add("msex", [p.id, q.id], [fact("", F.label(p), p.id), fact("Mother", F.label(q), q.id)]);
        if (!real(q) || !bio(p, k)) return;
        var QB = rng(q.b), QD = rng(q.dd), lab = k === "f" ? "Father" : "Mother", pf = [fact("", F.label(p), p.id), fact("Born", p.b || "")];
        if (B && QB) {
          if (before(B, QB)) add("cbp", [p.id, q.id], pf.concat([fact(lab, F.label(q), q.id), fact("Born", q.b)]));
          else if (maxYears(QB, B) < 13) add("py", [p.id, q.id], pf.concat([fact(lab, F.label(q), q.id), fact("Born", q.b)]));
          else if (minYears(QB, B) > (k === "f" ? 80 : 60)) add("po", [p.id, q.id], pf.concat([fact(lab, F.label(q), q.id), fact("Born", q.b)]));
        }
        if (B && QD) {
          if (k === "m" && before(QD, B)) add("amd", [p.id, q.id], pf.concat([fact(lab, F.label(q), q.id), fact("Died", q.dd)]));
          if (k === "f" && B.lo - QD.hi > 10 * 31) add("afd", [p.id, q.id], pf.concat([fact(lab, F.label(q), q.id), fact("Died", q.dd)]));
        }
      });
      (Array.isArray(p.tw) ? p.tw : []).forEach(function (t) {
        var q = by[t]; if (!q || t < p.id) return;
        var QB = rng(q.b); if (!B || !QB) return;
        if (before(B, QB) && QB.lo - B.hi > 2 || before(QB, B) && B.lo - QB.hi > 2) add("twin", [p.id, q.id], [fact("", F.label(p), p.id), fact("Born", p.b), fact("Twin", F.label(q), q.id), fact("Born", q.b)]);
      });
    });
    /* brothers and sisters with the same mother, born closer than 7 months, not twins (full dates only) */
    var kidsOfM = {};
    ppl.forEach(function (p) { if (p.m && bio(p, "m")) (kidsOfM[p.m] = kidsOfM[p.m] || []).push(p); });
    Object.keys(kidsOfM).forEach(function (m) {
      var ks = kidsOfM[m].filter(function (k) { var r = rng(k.b); return r && r.lo === r.hi; }).sort(function (a, b) { return rng(a.b).lo - rng(b.b).lo; });
      for (var i = 1; i < ks.length; i++) {
        var a = ks[i - 1], b = ks[i], gap = rng(b.b).lo - rng(a.b).lo;
        var tw = (a.tw || []).indexOf(b.id) >= 0 || (b.tw || []).indexOf(a.id) >= 0;
        if (!tw && gap > 2 && gap < 7 * 31) add("sib", [a.id, b.id], [fact("", F.label(a), a.id), fact("Born", a.b), fact("Brother or sister", F.label(b), b.id), fact("Born", b.b)]);
      }
    });
    /* marriages */
    F.state.fams.forEach(function (f) {
      var M = rng(f.md); if (!M) return;
      (f.p || []).forEach(function (id) {
        var q = by[id]; if (!q) return;
        var QB = rng(q.b), QD = rng(q.dd), ff = [fact("", F.label(q), q.id), fact("Married", f.md)];
        if (before(M, QB)) add("mbb", [q.id, famKey(f)], ff.concat([fact("Born", q.b)]));
        else if (QB && maxYears(QB, M) < 13) add("my", [q.id, famKey(f)], ff.concat([fact("Born", q.b)]));
        if (before(QD, M)) add("mad", [q.id, famKey(f)], ff.concat([fact("Died", q.dd)]));
      });
    });
    /* loops: someone who is their own ancestor */
    var state = {}, seen = {};
    var visit = function (id, path) {
      if (state[id] === 2) return; if (state[id] === 1) { var at = path.indexOf(id), cyc = path.slice(at); var key = cyc.slice().sort().join("|"); if (!seen[key]) { seen[key] = 1; add("loop", cyc, cyc.slice(0, 4).map(function (x) { return fact("", nameOf(x), x); })); } return; }
      state[id] = 1; path.push(id);
      var p = F.P.get(id); if (p) ["f", "m"].forEach(function (k) { if (p[k] && F.P.has(p[k])) visit(p[k], path); });
      path.pop(); state[id] = 2;
    };
    F.state.people.forEach(function (p) { if (!state[p.id]) visit(p.id, []); });
    var order = { err: 0, warn: 1, info: 2 };
    out.sort(function (a, b) { return order[RULES[a.r][0]] - order[RULES[b.r][0]]; });
    return out;
  }

  /* ======================================================================
     3. Place spellings
     ====================================================================== */
  var PKEYS = [["pl", "Birth place"], ["dp", "Death place"], ["bp", "Burial place"]];
  function occurrences() {
    var occ = [];
    F.state.people.forEach(function (p) { if (p.c) return; PKEYS.forEach(function (k) { var v = String(p[k[0]] || "").trim(); if (v) occ.push({ o: p, k: k[0], v: v, who: p.id, lab: k[1] }); }); });
    F.state.fams.forEach(function (f) { var v = String(f.mp || "").trim(); if (v) occ.push({ o: f, k: "mp", v: v, who: (f.p || [])[0], who2: (f.p || [])[1], lab: "Marriage place" }); });
    return occ;
  }
  function normPart(s) {
    return String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ً-ْـ]/g, "")
      .replace(/['’`ʿʾ.]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^(al|el|the|ال)\s+/, "").replace(/^ال(?=\S{3,})/, "");
  }
  function lev(a, b) {
    if (a === b) return 0; if (Math.abs(a.length - b.length) > 3) return 9;
    var prev = [], cur, i, j; for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) { cur = [i]; for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[b.length];
  }
  function same(a, b) {
    if (!a || !b) return false; if (a === b) return true;
    var n = Math.min(a.length, b.length); if (n < 4) return false;
    var d = lev(a, b); if (d <= (n >= 9 ? 2 : 1)) return true;
    var sa = F.skel(a), sb = F.skel(b); return sa.length >= 3 && sa === sb && d <= Math.max(2, Math.floor(n / 3));
  }
  function shape(v) { var parts = v.split(",").map(normPart).filter(Boolean); return { v: v, town: parts[0] || "", country: parts.length > 1 ? parts[parts.length - 1] : "", all: parts.join(" "), n: parts.length }; }
  function fits(a, b) {
    if (a.all === b.all) return true;
    if (!same(a.town, b.town)) {
      /* "Karbala Iraq" written without the comma */
      if (!(a.n === 1 && same(a.town, b.all)) && !(b.n === 1 && same(b.town, a.all))) return false;
      return true;
    }
    return !a.country || !b.country || same(a.country, b.country);
  }
  /* neatly written: "Town, Country" with one space after each comma, not all lower case */
  function tidy(v) { return /\s,|,\S|\s{2}/.test(v) || v === v.toLowerCase() ? 0 : 1; }
  function placeGroups() {
    var occ = occurrences(), cnt = {};
    occ.forEach(function (o) { cnt[o.v] = (cnt[o.v] || 0) + 1; });
    var vs = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || b.length - a.length; }).map(shape), groups = [];
    /* places with a country first; then bare names ("London"), which join a group only when just one group fits */
    vs.filter(function (s) { return s.all && s.country; }).forEach(function (s) {
      var g = groups.find(function (G) { return G.every(function (t) { return fits(s, t); }); });
      if (g) g.push(s); else groups.push([s]);
    });
    vs.filter(function (s) { return s.all && !s.country; }).forEach(function (s) {
      var gs = groups.filter(function (G) { return G.every(function (t) { return fits(s, t); }); });
      if (gs.length === 1) gs[0].push(s);
      else if (!gs.length || gs.every(function (G) { return G.every(function (t) { return !t.country; }); })) { if (gs.length) gs[0].push(s); else groups.push([s]); }
    });
    var hide = ck();
    return { occ: occ, cnt: cnt, groups: groups.filter(function (g) { return g.length > 1; }).map(function (g) {
      var vals = g.map(function (s) { return s.v; }).sort(), keep = g.slice().sort(function (a, b) { return tidy(b.v) - tidy(a.v) || b.n - a.n || cnt[b.v] - cnt[a.v] || a.v.length - b.v.length; })[0].v;
      return { vals: vals, keep: keep, key: "pl:" + vals.join("|") };
    }).filter(function (g) { return hide.indexOf(g.key) < 0; }) };
  }

  /* ======================================================================
     4. The page
     ====================================================================== */
  var tab = "mist", showHidden = false, CK = [], PG = null, pfind = "";
  try { var t0 = sessionStorage.getItem("family-archive-rctab"); if (t0 === "mist" || t0 === "place") tab = t0; } catch (e) {}
  function counts() { var hide = ck(); return checks().filter(function (c) { return hide.indexOf(c.key) < 0; }).length; }
  function view() {
    CK = checks(); PG = placeGroups();
    var hide = ck(), live = CK.filter(function (c) { return hide.indexOf(c.key) < 0; }), hidden = CK.length - live.length;
    var h = "<h2 class='tu-h'>Mistakes and spellings</h2><p class='tu-sub'>Dates that can't be right, and places written in more than one way. Nothing changes until you choose.</p>"
      + "<div class='chips rc-chips'><button class='chip" + (tab === "mist" ? " on" : "") + "' type='button' data-rctab='mist'>Possible mistakes<b>" + live.length + "</b></button>"
      + "<button class='chip" + (tab === "place" ? " on" : "") + "' type='button' data-rctab='place'>Place spellings<b>" + PG.groups.length + "</b></button></div>";
    return h + (tab === "mist" ? mistHTML(live, hidden) : placeHTML());
  }
  function mistHTML(live, hidden) {
    var ro = F.RO, rows = (showHidden ? CK : live);
    var h = "<p class='rc-note'>Red dots are almost certainly mistakes; amber ones are unusual and worth a second look. If something is right after all, choose Not a mistake and it stops showing for everyone.</p>";
    if (!rows.length) h += "<div class='empty-state'>No problems found in the dates. Nice work.</div>";
    else h += "<div class='gl'>" + rows.slice(0, 300).map(function (c) {
      var i = CK.indexOf(c), dis = ck().indexOf(c.key) >= 0, R = RULES[c.r];
      return "<div class='gi rc-ci rc-" + R[0] + (dis ? " rc-dim" : "") + "'><div><span class='rc-t'>" + esc(R[1]) + "</span><div class='rc-facts'>" + c.facts.join("") + "</div></div>"
        + "<div class='rc-btns'><button class='btn' type='button' data-rcshow='" + i + "'>Show on tree</button>"
        + (ro ? "" : dis ? "<button class='btn ghost' type='button' data-rcunok='" + i + "'>Check again</button>" : "<button class='btn ghost' type='button' data-rcok='" + i + "'>Not a mistake</button>") + "</div></div>";
    }).join("") + "</div>";
    if (hidden) h += "<button type='button' class='rc-tog' data-rchid='1'>" + (showHidden ? "Hide the ones marked Not a mistake" : "Show the ones marked Not a mistake (" + hidden + ")") + "</button>";
    return h;
  }
  function placeHTML() {
    var ro = F.RO, h = "<p class='rc-note'>These look like the same place written in different ways. Pick the spelling to keep and merge them: every person and marriage that uses the other spellings is changed in one step, which you can undo.</p>";
    if (!PG.groups.length) h += "<div class='empty-state'>No places that look alike. Nice work.</div>";
    else h += "<div class='gl'>" + PG.groups.slice(0, 80).map(function (g, gi) {
      var nm = "rcg" + gi;
      return "<form class='rc-pg' data-own='1' data-rcpg='" + gi + "'><h3>These look like the same place</h3><div class='rc-pv'>"
        + "<span class='h x'>Keep</span><span class='h'>Merge</span><span class='h'>Spelling</span><span class='h'>Used</span>"
        + g.vals.map(function (v, vi) {
          return "<label><input class='x' type='radio' name='" + nm + "' value='" + vi + "'" + (v === g.keep ? " checked" : "") + (ro ? " disabled" : "") + " aria-label='Keep this spelling'><input type='checkbox' name='in' value='" + vi + "' checked" + (ro ? " disabled" : "") + " aria-label='Include in the merge'><span data-i18n-skip>" + esc(v) + "</span><span class='n'>" + PG.cnt[v] + "×</span></label>";
        }).join("")
        + (ro ? "" : "<input class='x' type='radio' name='" + nm + "' value='own' aria-label='Use another spelling'><span class='x'></span><input type='text' name='own' placeholder='Or type another spelling' data-i18n-skip><span class='x'></span>")
        + "</div><details class='rc-prev'><summary>What changes</summary><ul>" + prevList(g) + "</ul></details>"
        + (ro ? "" : "<div class='acts'><button class='btn pri' type='submit'>Merge into one</button><button class='btn ghost' type='button' data-rcnot='" + gi + "'>Not the same place</button></div>") + "</form>";
    }).join("") + "</div>";
    var all = Object.keys(PG.cnt).sort(function (a, b) { return a.localeCompare(b); });
    h += "<h3 class='gh' style='margin-top:26px'>All places</h3><p class='rc-note'>Every place in the tree. Rename one to change it everywhere it's used.</p><p class='rc-note'>If a place has a different name today, keep the old name and add today's name.</p>";
    if (!all.length) return h + window.__fr.emptyHTML('Place spellings are checked here once your tree has places. Add a birthplace to someone to start.', 'Add a place', 'edit');
    h += "<input class='rc-find' id='rcFind' type='search' placeholder='Find a place' aria-label='Find a place' value='" + esc(pfind) + "' autocomplete='off'>";
    var nw = function (v) { return window.__frPlaces ? window.__frPlaces.now(v) : ""; };
    h += "<table class='rc-pl' id='rcPl'><tbody>" + all.map(function (v) {
      return "<tr data-rcv='" + esc(v.toLowerCase()) + "'" + (pfind && v.toLowerCase().indexOf(pfind.toLowerCase()) < 0 ? " hidden" : "") + "><td><span data-i18n-skip>" + esc(v) + "</span>" + (nw(v) ? "<span class='pnw'><span>Now</span> <span data-i18n-skip>" + esc(nw(v)) + "</span></span>" : "") + "</td><td>" + PG.cnt[v] + "×</td><td>" + (ro ? "" : "<button class='btn' type='button' data-rcren='" + esc(v) + "'>Rename</button>" + (window.__frPlaces ? " <button class='btn' type='button' data-rcnow='" + esc(v) + "'>Today's name</button>" : "")) + "</td></tr>";
    }).join("") + "</tbody></table>";
    return h;
  }
  function occWho(o) { var a = nameOf(o.who), b = o.who2 ? nameOf(o.who2) : ""; return b ? a + " & " + b : a; }
  function prevList(g, vals, to) {
    var set = vals || g.vals.filter(function (v) { return v !== g.keep; });
    return PG.occ.filter(function (o) { return set.indexOf(o.v) >= 0; }).slice(0, 200).map(function (o) {
      return "<li><span data-i18n-skip>" + esc(occWho(o)) + "</span> · <span>" + esc(o.lab) + "</span>: <span data-i18n-skip>" + esc(o.v) + " → " + esc(to || g.keep) + "</span></li>";
    }).join("");
  }
  function renamePlaces(from, to, msg) {
    to = String(to || "").trim(); if (!to) return 0;
    var before = F.snapshot(), n = 0;
    occurrences().forEach(function (o) { if (from.indexOf(o.v) >= 0 && o.v !== to) { o.o[o.k] = to; n++; } });
    if (!n) return 0;
    if (window.__frPlaces) window.__frPlaces.rename(from, to);
    F.commit(msg || ("Tidied place names: " + from.filter(function (v) { return v !== to; }).join(", ") + " → " + to), before);
    return n;
  }
  function setCk(key, on) {
    var before = F.snapshot(), s = F.state, a = Array.isArray(s.ck) ? s.ck.slice() : [], i = a.indexOf(key);
    if (on && i < 0) a.push(key); else if (!on && i >= 0) a.splice(i, 1); else return;
    if (a.length) s.ck = a.slice(-1000); else delete s.ck;
    F.commit(on ? (key.indexOf("pl:") === 0 ? "Marked places as different: " + key.slice(3).split("|").join(", ") : "Marked as not a mistake: " + RULES[key.split("|")[0]][1] + " (" + nameOf(key.split("|")[1]) + ")") : "Checking again: " + RULES[key.split("|")[0]][1], before, true);
  }


  /* ======================================================================
     5. Tree health: one score and a breakdown, built from the checks above (no second set of rules)
     ====================================================================== */
  var hOpen = {}, hMore = {};
  var HKEY = "family-archive-health-" + (S.base || "");
  function hHist() { try { var a = JSON.parse(localStorage.getItem(HKEY) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return x && isFinite(x[0]) && isFinite(x[1]); }) : []; } catch (e) { return []; } }
  function photoSet() {
    var own = {};
    F.state.people.forEach(function (q) {
      (q.docs || []).forEach(function (d) {
        if (!d || d.gs || d.sr || d.vm || !F.fileImg(d)) return;
        own[q.id] = 1;
        (Array.isArray(d.tg) ? d.tg : []).forEach(function (t) { if (t && t.p) own[t.p] = 1; });
      });
    });
    return own;
  }
  function orphanBranches(all) {
    var up = {}, find = function (x) { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
    var join = function (a, b) { if (up[a] === undefined || up[b] === undefined) return; up[find(a)] = find(b); };
    F.state.people.forEach(function (p) { up[p.id] = p.id; });
    F.state.people.forEach(function (p) { if (p.f) join(p.id, p.f); if (p.m) join(p.id, p.m); });
    F.state.fams.forEach(function (f) { var a = f.p || []; for (var i = 1; i < a.length; i++) join(a[0], a[i]); });
    var main = find(F.state.start && up[F.state.start] !== undefined ? F.state.start : (all[0] || {}).id), grp = {};
    all.forEach(function (p) { var r = find(p.id); if (r !== main) (grp[r] = grp[r] || []).push(p); });
    return Object.keys(grp).map(function (k) { return grp[k]; }).sort(function (a, b) { return b.length - a.length; });
  }
  function health() {
    var all = F.state.people.filter(real), n = all.length; if (!n) return null;
    var hide = ck(), cats = [];
    var named = function (p) { return { id: p.id }; };
    /* 1 missing birth and death dates */
    var md = [], dead = 0;
    all.forEach(function (p) { if (!p.b) md.push({ id: p.id, t: "No birth date" }); if (p.d) { dead++; if (!p.dd) md.push({ id: p.id, t: "No death date" }); } });
    cats.push({ k: "dates", name: "Missing birth and death dates", w: 20, items: md, score: 100 * (1 - md.length / (n + dead)) });
    /* 2 missing parents */
    var mp = all.filter(function (p) { return !p.f && !p.m; }).map(function (p) { return { id: p.id, t: "No parents recorded" }; });
    cats.push({ k: "par", name: "Missing parents", w: 15, items: mp, score: 100 * (1 - mp.length / n) });
    /* 3 duplicates (the tree page's own finder) */
    var dp = (F.dupPairs ? F.dupPairs() : []).map(function (x) { return { id: x[0].id, id2: x[1].id }; });
    cats.push({ k: "dup", name: "Possible duplicates", w: 10, items: dp, score: 100 * (1 - Math.min(1, dp.length * 4 / n)) });
    /* 4 impossible or unlikely dates (the Possible mistakes list, minus the ones marked Not a mistake) */
    var im = checks().filter(function (c) { return hide.indexOf(c.key) < 0; }).map(function (c) { return { id: c.ids[0], t: RULES[c.r][1], i: 1 }; });
    cats.push({ k: "mist", name: "Impossible or unlikely facts", w: 20, items: im, score: 100 * (1 - Math.min(1, im.length * 4 / n)) });
    /* 5 orphaned branches: people not joined to the main tree by any parent or partner link */
    var ob = orphanBranches(all), obp = 0;
    ob.forEach(function (g) { obp += g.length; });
    cats.push({ k: "orph", name: "Branches cut off from the tree", w: 10, branches: ob, items: ob.map(function (g) { return { id: g[0].id, n: g.length }; }), score: 100 * (1 - Math.min(1, obp * 2 / n)) });
    /* 6 unsourced facts: counts once anyone has a source (Sources is a Plus feature) */
    var anySrc = all.some(function (p) { return Array.isArray(p.src) && p.src.length; });
    var us = all.filter(function (p) { return !(Array.isArray(p.src) && p.src.length); }).map(function (p) { return { id: p.id, t: "No sources" }; });
    cats.push({ k: "src", name: "Unsourced facts", w: 10, off: !anySrc, items: anySrc ? us : [], score: anySrc ? 100 * (1 - us.length / n) : 100 });
    /* 7 missing photos */
    var ph = photoSet(), mph = all.filter(function (p) { return !ph[p.id]; }).map(function (p) { return { id: p.id, t: "No photo" }; });
    cats.push({ k: "pho", name: "Missing photos", w: 10, items: mph, score: 100 * (1 - mph.length / n) });
    var tw = 0, ts = 0;
    cats.forEach(function (c) { c.score = Math.max(0, Math.min(100, Math.round(c.score))); if (!c.off) { tw += c.w; ts += c.w * c.score; } });
    return { score: Math.round(ts / tw), cats: cats, n: n };
  }
  function hRecord(score) {
    if (VIEW || F.RO) return;
    var a = hHist(), last = a[a.length - 1], now = Date.now();
    if (last && last[1] === score && now - last[0] < 43200000) return;
    a.push([now, score]);
    try { localStorage.setItem(HKEY, JSON.stringify(a.slice(-90))); } catch (e) {}
  }
  var hTimer = 0;
  if (!VIEW) {
    var onLog0 = F.onLog;
    F.onLog = function () {
      var r = onLog0 && onLog0.apply(this, arguments);
      clearTimeout(hTimer);
      hTimer = setTimeout(function () { try { var h = health(); if (h) hRecord(h.score); } catch (e) {} }, 6000);
      return r;
    };
  }
  function hTone(s) { return s >= 80 ? "" : s >= 55 ? "mid" : "low"; }
  function hRing(s) {
    var r = 40, c = 2 * Math.PI * r, col = s >= 80 ? "var(--fern)" : s >= 55 ? "light-dark(#b7791f,#e0b04f)" : "light-dark(#b42318,#f97066)";
    return "<svg viewBox='0 0 100 100' aria-hidden='true'><circle cx='50' cy='50' r='" + r + "' fill='none' stroke='var(--line)' stroke-width='9'/>"
      + "<circle cx='50' cy='50' r='" + r + "' fill='none' stroke='" + col + "' stroke-width='9' stroke-linecap='round' stroke-dasharray='" + (c * s / 100).toFixed(1) + " " + c.toFixed(1) + "' transform='rotate(-90 50 50)'/></svg>";
  }
  function hSpark(a) {
    if (a.length < 2) return "";
    var W = 150, H = 38, t0 = a[0][0], t1 = a[a.length - 1][0], sp = Math.max(1, t1 - t0);
    var pts = a.map(function (x, i) { return ((a.length > 1 && t1 > t0 ? (x[0] - t0) / sp : i / (a.length - 1)) * W).toFixed(1) + "," + (H - 3 - (x[1] / 100) * (H - 6)).toFixed(1); });
    var d = a[a.length - 1][1] - a[0][1], fmt = function (t) { try { return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }); } catch (e) { return ""; } };
    return "<div class='th-tr' title='" + esc(fmt(t0) + " – " + fmt(t1)) + "'><span>Trend</span><svg viewBox='0 0 " + W + " " + H + "' role='img' aria-label='Score over time'><polyline points='" + pts.join(" ") + "' fill='none' stroke='var(--fern)' stroke-width='2' stroke-linejoin='round' stroke-linecap='round'/>"
      + "<circle cx='" + pts[pts.length - 1].split(",")[0] + "' cy='" + pts[pts.length - 1].split(",")[1] + "' r='3' fill='var(--fern)'/></svg><span data-i18n-skip>" + (d > 0 ? "+" : "") + d + " · " + esc(fmt(t0)) + " – " + esc(fmt(t1)) + "</span></div>";
  }
  var who = function (id) { return "<button type='button' class='gname' data-go='" + esc(id) + "' data-i18n-skip>" + esc(nameOf(id)) + "</button>"; };
  function healthHTML() {
    var h = health(); if (!h) return "";
    hRecord(h.score);
    var s = h.score, word = s >= 90 ? "Excellent" : s >= 75 ? "Good" : s >= 50 ? "Fair" : "Needs work";
    var out = "<section class='th' id='thCard'><div class='th-top'><div class='th-ring'>" + hRing(s) + "<b data-i18n-skip>" + s + "</b></div>"
      + "<div class='th-sum'><h2>Tree health: " + word + "</h2><p>One score out of 100, built from the seven checks below. Open a row to see the people to fix; each name opens their details.</p></div>" + hSpark(hHist()) + "</div><div class='th-cats'>";
    h.cats.forEach(function (c) {
      var N = c.items.length, open = hOpen[c.k] ? " open" : "", cut = hMore[c.k] ? 200 : 8;
      out += "<details class='th-c" + (c.off ? " off" : "") + "' data-thk='" + c.k + "'" + open + "><summary><span class='nm'><span>" + esc(c.name) + "</span>" + (c.off ? "" : "<span class='ct' data-i18n-skip>" + N + "</span>") + "</span>"
        + "<span class='th-bar'><i class='" + hTone(c.score) + "' style='width:" + c.score + "%'></i></span><span class='sc' data-i18n-skip>" + (c.off ? "–" : c.score) + "</span></summary>";
      if (c.off) out += "<p class='th-note'>Not counted yet. Once you add a source to anyone, this check joins the score.</p>";
      else if (!N) out += "<p class='th-note'>Nothing to fix here. Nice work.</p>";
      else {
        out += "<div class='th-l'>" + c.items.slice(0, cut).map(function (it) {
          if (c.k === "orph") return "<div class='it'>" + who(it.id) + "<small data-i18n-skip>" + it.n + "</small></div>";
          if (c.k === "dup") return "<div class='it'>" + who(it.id) + "<small>and</small>" + who(it.id2) + "</div>";
          return "<div class='it'>" + who(it.id) + "<small>" + esc(it.t) + "</small></div>";
        }).join("");
        if (N > cut) out += "<button type='button' class='rc-more' data-thmore='" + c.k + "'>Show more</button>";
        out += "</div>";
      }
      out += "</details>";
    });
    return out + "</div></section>";
  }
  document.addEventListener("toggle", function (e) { var d = e.target; if (d && d.dataset && d.dataset.thk) hOpen[d.dataset.thk] = d.open; }, true);
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("[data-thmore]"); if (!b) return;
    hMore[b.dataset.thmore] = 1; hOpen[b.dataset.thmore] = 1; rerender();
  });

  /* Missing info and mistakes = Missing info (left) + Mistakes and spellings (right); stacks when the page is narrow */
  function tidyView() {
    return "<div class='crumb'>Missing info and mistakes</div><div class='head'><div><h1>Missing info and mistakes</h1><p>Fill in what's missing on the left. On the right, check dates that can't be right and places spelled more than one way.</p></div></div>"
      + "<div class='tu-wrap'>" + healthHTML() + "<div class='tu-cols'><section class='tu-col tu-gaps'>" + (F.gapsHTML ? F.gapsHTML() : "") + "</section><section class='tu-col tu-checks'>" + view() + "</section></div></div>";
  }
  if (!VIEW && F.gapsHTML) {
    F.pages.gaps = { view: tidyView };
    /* old links and saved views that still say "checks" */
    F.pages.checks = { view: function () { F.ui.page = "gaps"; F.sidebar(); var n = document.querySelector('.side .nav[data-page="gaps"]'); if (n) { document.querySelectorAll(".side .nav.on").forEach(function (x) { x.classList.remove("on"); }); n.classList.add("on"); } return tidyView(); } };
    if (F.ui.page === "gaps" || F.ui.page === "checks") F.render(false);
  }

  function rerender() { if (F.ui.page === "gaps" || F.ui.page === "checks") { var v = $("view"), top = v ? v.scrollTop : 0; F.render(false); if (v) v.scrollTop = top; } }
  function renameDialog(v) {
    F.openG("<h2>Rename a place</h2><p><b data-i18n-skip>" + esc(v) + "</b> · " + (PG.cnt[v] || 0) + "×</p><p>The new name is used everywhere this place appears. You can undo it.</p><form data-own='1' id='rcRen'><input class='rc-in' name='to' value='" + esc(v) + "' aria-label='New name for the place' autocomplete='off' data-i18n-skip><input type='hidden' name='from'><div class='acts'><button class='btn pri' type='submit'>Rename</button><button class='btn' type='button' data-gclose='1'>Cancel</button></div></form>", false);
    var f = $("rcRen"); if (f) { f.elements.from.value = v; setTimeout(function () { f.elements.to.focus(); f.elements.to.select(); }, 30); }
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("[data-rctab]"))) { tab = b.dataset.rctab; try { sessionStorage.setItem("family-archive-rctab", tab); } catch (x) {} rerender(); return; }
    if ((b = t.closest("[data-rchid]"))) { showHidden = !showHidden; rerender(); return; }
    if ((b = t.closest("[data-rcshow]"))) {
      var c = CK[+b.dataset.rcshow]; if (!c) return;
      var ids = c.ids.filter(function (x) { return F.P.has(x); });
      F.showMarked(ids, "<span class='rc-bt'>Possible mistake: <b>" + esc(RULES[c.r][1]) + "</b></span><button class='btn' type='button' data-rcback='1'>Back to list</button><button class='btn' type='button' data-hlclear='1'>Clear</button>");
      if (ids[0] && window.innerWidth > 720) setTimeout(function () { F.openDrawer(ids[0], "view", undefined, true); }, 150);
      return;
    }
    if (t.closest("[data-rcback]")) { F.clearMarked(); F.ui.page = "gaps"; F.render(false); return; }
    if ((b = t.closest("[data-rcok]"))) { var c1 = CK[+b.dataset.rcok]; if (c1) setCk(c1.key, true); F.toast("Marked as not a mistake"); return; }
    if ((b = t.closest("[data-rcunok]"))) { var c2 = CK[+b.dataset.rcunok]; if (c2) setCk(c2.key, false); return; }
    if ((b = t.closest("[data-rcnot]"))) { var g = PG && PG.groups[+b.dataset.rcnot]; if (g) setCk(g.key, true); F.toast("Kept as different places"); return; }
    if ((b = t.closest("[data-rcren]"))) { renameDialog(b.dataset.rcren); return; }
    if ((b = t.closest("[data-rcundo]"))) { undoEntry(+b.dataset.rcundo, b.dataset.rcid, false); return; }
    if ((b = t.closest("[data-rcforce]"))) { undoEntry(+b.dataset.rcforce, b.dataset.rcid, true); return; }
    if ((b = t.closest("[data-rcall]"))) { histAll[b.dataset.rcall] = 1; histOpen[b.dataset.rcall] = 1; var dv = F.dview; if (dv && dv.id) F.openDrawer(dv.id, "view", undefined, true); return; }
    if ((b = t.closest("[data-rcscan]"))) { if (window.__frScan) window.__frScan.open(b.dataset.rcscan); return; }
  });
  document.addEventListener("toggle", function (e) { var d = e.target; if (d && d.dataset && d.dataset.rchist) histOpen[d.dataset.rchist] = d.open; }, true);
  document.addEventListener("input", function (e) {
    var t = e.target; if (!t) return;
    if (t.id === "rcFind") { pfind = t.value; var q = pfind.toLowerCase(); document.querySelectorAll("#rcPl tr").forEach(function (r) { r.hidden = !!q && r.dataset.rcv.indexOf(q) < 0; }); return; }
    var f = t.closest && t.closest("form[data-rcpg]"); if (f) updPrev(f);
  });
  document.addEventListener("change", function (e) { var f = e.target && e.target.closest && e.target.closest("form[data-rcpg]"); if (f) updPrev(f); });
  function pick(f) {
    var g = PG && PG.groups[+f.dataset.rcpg]; if (!g) return null;
    var r = f.querySelector("input[type=radio]:checked"), own = (f.elements.own && f.elements.own.value || "").trim();
    var to = r && r.value === "own" ? own : r ? g.vals[+r.value] : g.keep;
    var inc = [].slice.call(f.querySelectorAll("input[name=in]:checked")).map(function (c) { return g.vals[+c.value]; });
    return { g: g, to: to, from: inc };
  }
  function updPrev(f) {
    if (document.activeElement && document.activeElement.name === "own" && f.contains(document.activeElement) && document.activeElement.value.trim()) { var o = f.querySelector("input[type=radio][value=own]"); if (o) o.checked = true; }
    var k = pick(f); if (!k) return; var ul = f.querySelector(".rc-prev ul");
    if (ul) ul.innerHTML = prevList(k.g, k.from.filter(function (v) { return v !== k.to; }), k.to) || "<li>Nothing changes.</li>";
  }
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f || !f.matches) return;
    if (f.matches("form[data-rcpg]")) {
      e.preventDefault(); var k = pick(f); if (!k || !k.to) { F.toast("Pick the spelling to keep"); return; }
      var from = k.from.filter(function (v) { return v !== k.to; });
      if (!from.length) { F.toast("Tick at least one other spelling to merge"); return; }
      renamePlaces(from, k.to);
      return;
    }
    if (f.id === "rcRen") {
      e.preventDefault(); var to = f.elements.to.value.trim(), from = f.elements.from.value;
      if (!to || to === from) { F.closeG(); return; }
      F.closeG(); renamePlaces([from], to, "Renamed the place " + from + " → " + to);
    }
  });
  window.__frRecords = { itemHTML: itemHTML, undoable: undoable, nameOf: nameOf, fieldName: fieldName, previewUndo: previewUndo, undoEntry: undoEntry, health: health, checks: checks, placeGroups: placeGroups, diffState: diffState, counts: counts };
})();
