/* Bulk edit (Tools and settings > Bulk edit; loaded by siteTag in src/worker.js).
 * Pick many people (search by name, surname or place, narrow to one side, untick anyone to leave out), then
 * find and replace in names or places, set a detail, or clear one. Every change is listed before it is made,
 * it is one step for Undo, and it shows in History with what changed and for how many people.
 * Read-only view links and "own details" invites don't get the button.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || F.RO || F.OWN) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, ""); };
  var reEsc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
  var PLACES = [["pl", "Birth place"], ["dp", "Death place"], ["bp", "Burial place"], ["adr", "Address"]];
  function fields() {
    var f = [["pl", "Birth place"], ["dp", "Death place"], ["bp", "Burial place"], ["adr", "Address"], ["job", "Job"], ["co", "Company or workplace"],
      ["ti", "Title"], ["bs", "Birth surname"], ["k", "Known as"], ["ns", "Other spellings"], ["it", "Interests"], ["cd", "Cause of death"],
      ["sd", "Side of the family"], ["s", "Sex"], ["d", "Passed away"]];
    (F.state.cf || []).forEach(function (n) { f.push(["cx:" + n, n]); });
    return f;
  }
  var sideNames = function () { var h = document.querySelectorAll(".side .grp.br h2"); return [h[0] ? h[0].textContent : "Your side", h[1] ? h[1].textContent : "Partner's side"]; };
  var CHOICE = {
    sd: function () { var n = sideNames(); return [["s", n[0]], ["z", n[1]], ["b", "Both sides"], ["", "Not set"]]; },
    s: function () { return [["M", "Male"], ["F", "Female"], ["", "Not known"]]; },
    d: function () { return [["1", "Yes"], ["", "No"]]; }
  };
  var st = null; // dialog state

  /* ---------- the button ---------- */
  var dup = $("dupB");
  if (dup) dup.insertAdjacentHTML("afterend", '<button class="nav" id="bulkB" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M4 12h10M4 18h7"/><path d="M15 17.5 20.5 12l-2-2L13 15.5V18h2.5z"/></svg>Bulk edit</button>');

  /* ---------- who is picked ---------- */
  function getv(p, k) { return k.indexOf("cx:") === 0 ? (p.cx || {})[k.slice(3)] || "" : k === "d" ? (p.d ? "1" : "") : p[k] == null ? "" : String(p[k]); }
  function setv(p, k, v) {
    if (k.indexOf("cx:") === 0) { var n = k.slice(3); p.cx = p.cx || {}; if (v) p.cx[n] = v; else delete p.cx[n]; if (!Object.keys(p.cx).length) delete p.cx; return; }
    if (k === "d") { if (v) p.d = 1; else { delete p.d; } return; }
    if (k === "sd" || k === "s") { p[k] = v; return; }
    if (v) p[k] = v; else delete p[k];
  }
  function famPlaces(p) { return F.state.fams.filter(function (f) { return f.p.indexOf(p.id) >= 0 && f.mp; }).map(function (f) { return f.mp; }); }
  function matches() {
    var q = norm(st.q.trim()), out = [], named = F.state.people.filter(function (p) { return !p.u && !p.c && F.ownOK(p.id); });
    var byName = q ? F.findPeople(st.q.trim()).map(function (p) { return p.id; }) : null;
    named.forEach(function (p) {
      if (st.side && p.sd !== st.side && !(st.side !== "" && p.sd === "b")) return;
      if (q) {
        var nm = st.where !== "places" && byName.indexOf(p.id) >= 0;
        var pl = st.where !== "names" && PLACES.map(function (f) { return p[f[0]]; }).concat(famPlaces(p)).some(function (v) { return v && norm(v).indexOf(q) >= 0; });
        if (!nm && !pl) return;
      }
      out.push(p);
    });
    return out.sort(function (a, b) { return F.label(a).localeCompare(F.label(b)); });
  }
  function picked() { return matches().filter(function (p) { return !st.off[p.id]; }); }

  /* ---------- the change ---------- */
  function swap(text, find, rep, whole) {
    if (!find) return text;
    var re = whole ? new RegExp("(?<![\\p{L}\\p{N}])" + reEsc(find) + "(?![\\p{L}\\p{N}])", "giu") : new RegExp(reEsc(find), "giu");
    return String(text).replace(re, function () { return rep; }).replace(/\s{2,}/g, " ").trim();
  }
  function plan() {
    var a = st.act, out = [], fl = fields(), fname = function (k) { var f = fl.find(function (x) { return x[0] === k; }); return f ? f[1] : k; };
    var seenF = [];
    var showV = function (k, v) { if (CHOICE[k]) { var c = CHOICE[k]().find(function (x) { return x[0] === v; }); return c ? c[1] : v; } return v; };
    picked().forEach(function (p) {
      var ch = [];
      if (a === "names") {
        if (!st.find) return;
        var n2 = swap(p.n, st.find, st.rep, st.whole); if (n2 && n2 !== p.n) ch.push({ k: "n", t: "Name", from: p.n, to: n2 });
        if (p.bs) { var b2 = swap(p.bs, st.find, st.rep, st.whole); if (b2 !== p.bs) ch.push({ k: "bs", t: "Birth surname", from: p.bs, to: b2 }); }
      } else if (a === "places") {
        if (!st.find) return;
        PLACES.forEach(function (f) { var v = p[f[0]]; if (!v) return; var v2 = swap(v, st.find, st.rep, st.whole); if (v2 !== v) ch.push({ k: f[0], t: f[1], from: v, to: v2 }); });
        F.state.fams.forEach(function (fm) { if (!fm.mp || fm.p.indexOf(p.id) < 0 || seenF.indexOf(fm) >= 0) return; seenF.push(fm); var v2 = swap(fm.mp, st.find, st.rep, st.whole); if (v2 !== fm.mp) ch.push({ fam: fm, t: "Marriage place", from: fm.mp, to: v2 }); });
      } else if (a === "set" || a === "clear") {
        var k = st.field, cur = getv(p, k), nv = a === "clear" ? (k === "sd" || k === "s" ? "" : "") : st.val.trim();
        if (a === "set" && !CHOICE[k] && !nv) return;
        if (a === "set" && st.empty && cur) return;
        if (cur === nv) return;
        ch.push({ k: k, t: fname(k), from: showV(k, cur), to: showV(k, nv), raw: nv });
      }
      if (ch.length) out.push({ p: p, ch: ch });
    });
    return out;
  }
  function describe(n) {
    var a = st.act, fl = fields(), f = fl.find(function (x) { return x[0] === st.field; });
    var who = n === 1 ? "1 person" : n + " people";
    if (a === "names") return "Bulk edit: changed “" + st.find + "” to “" + st.rep + "” in names (" + who + ")";
    if (a === "places") return "Bulk edit: changed “" + st.find + "” to “" + st.rep + "” in places (" + who + ")";
    if (a === "clear") return "Bulk edit: cleared " + (f ? f[1] : st.field).toLowerCase() + " (" + who + ")";
    var v = CHOICE[st.field] ? (CHOICE[st.field]().find(function (x) { return x[0] === st.val; }) || ["", st.val])[1] : st.val;
    return "Bulk edit: set " + (f ? f[1] : st.field).toLowerCase() + " to “" + v + "” (" + who + ")";
  }
  function apply() {
    var pl = plan(); if (!pl.length) return;
    var before = F.snapshot(), msg = describe(pl.length);
    pl.forEach(function (r) {
      r.ch.forEach(function (c) {
        if (c.fam) { if (c.to) c.fam.mp = c.to; else delete c.fam.mp; return; }
        if (c.k === "n") { r.p.n = c.to; return; }
        setv(r.p, c.k, c.raw != null ? c.raw : c.to);
      });
    });
    F.closeG(); F.commit(msg, before);
  }

  /* ---------- the dialog ---------- */
  function listHTML() {
    var ms = matches(), on = ms.filter(function (p) { return !st.off[p.id]; }).length, max = 400;
    return '<div class="bk-lh"><span>' + ms.length + " match, " + on + ' ticked</span><span><button type="button" class="btn" data-bkt="all">Tick all</button><button type="button" class="btn" data-bkt="none">Untick all</button></span></div>' +
      '<div class="bk-list">' + (ms.length ? ms.slice(0, max).map(function (p) {
        var sub = [p.b ? "b. " + (String(p.b).match(/\d{4}/) || [""])[0] : "", p.pl || ""].filter(Boolean).join(" · ");
        return '<label class="bk-p"><input type="checkbox" data-bkp="' + esc(p.id) + '"' + (st.off[p.id] ? "" : " checked") + '><span data-i18n-skip><b>' + esc(F.label(p)) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span></label>";
      }).join("") + (ms.length > max ? '<p class="bk-more">' + (ms.length - max) + " more not shown. They are still included unless you narrow the search.</p>" : "") : '<p class="bk-more">Nobody matches. Try a shorter search.</p>') + "</div>";
  }
  function actHTML() {
    var a = st.act, fl = fields();
    if (a === "names" || a === "places") return '<div class="bk-two"><label>Find<input type="text" id="bkA" value="' + esc(st.find) + '" placeholder="' + (a === "names" ? "For example an old spelling of a surname" : "For example an old name of a town") + '" autocomplete="off"></label><label>Replace with<input type="text" id="bkB" value="' + esc(st.rep) + '" autocomplete="off"></label></div><label class="chk"><input type="checkbox" id="bkW"' + (st.whole ? " checked" : "") + "> Whole words only</label>";
    var sel = '<label>Detail<select id="bkF">' + fl.map(function (f) { return '<option value="' + esc(f[0]) + '"' + (f[0] === st.field ? " selected" : "") + ">" + esc(f[1]) + "</option>"; }).join("") + "</select></label>";
    if (a === "clear") return '<div class="bk-two">' + sel + "</div>";
    var val = CHOICE[st.field] ? '<label>New value<select id="bkV">' + CHOICE[st.field]().map(function (c) { return '<option value="' + esc(c[0]) + '"' + (c[0] === st.val ? " selected" : "") + ">" + esc(c[1]) + "</option>"; }).join("") + "</select></label>"
      : '<label>New value<input type="text" id="bkV" value="' + esc(st.val) + '" autocomplete="off"></label>';
    return '<div class="bk-two">' + sel + val + "</div>" + (CHOICE[st.field] ? "" : '<label class="chk"><input type="checkbox" id="bkE"' + (st.empty ? " checked" : "") + "> Only where it is empty now</label>");
  }
  function prevHTML() {
    var pl = plan(), n = pl.length, max = 150;
    if (!n) return '<p class="bk-none">' + ((st.act === "names" || st.act === "places") && !st.find ? "Type what to find to see the changes." : "Nothing would change for the people ticked.") + "</p>" +
      '<div class="acts"><button class="btn pri" type="button" id="bkGo" disabled>Make the changes</button><button class="btn" type="button" data-bkclose="1">Cancel</button></div>';
    var rows = [];
    pl.slice(0, max).forEach(function (r) { r.ch.forEach(function (c, i) { var sk = CHOICE[c.k] ? "" : " data-i18n-skip"; rows.push("<tr><td data-i18n-skip>" + (i ? "" : esc(F.label(r.p))) + "</td><td>" + esc(c.t) + '</td><td class="bk-from"' + sk + '>' + (esc(c.from) || "<i>empty</i>") + '</td><td class="bk-arrow" aria-hidden="true">→</td><td class="bk-to"' + sk + '>' + (esc(c.to) || "<i>empty</i>") + "</td></tr>"); }); });
    return "<p class=\"bk-cnt\">" + (n === 1 ? "1 person will change." : n + " people will change.") + "</p>" +
      '<div class="bk-tw"><table class="bk-t"><thead><tr><th>Person</th><th>Detail</th><th>Now</th><th></th><th>After</th></tr></thead><tbody>' + rows.join("") + "</tbody></table>" + (n > max ? '<p class="bk-more">and ' + (n - max) + " more.</p>" : "") + "</div>" +
      '<div class="acts"><button class="btn pri" type="button" id="bkGo">' + (n === 1 ? "Change 1 person" : "Change " + n + " people") + '</button><button class="btn" type="button" data-bkclose="1">Cancel</button></div><p class="bk-note">One Undo puts everything back. The change shows in History.</p>';
  }
  function open() {
    var sel = F.ui.sel && F.P.get(F.ui.sel);
    st = st || { q: "", side: "", where: "both", off: {}, act: "names", find: "", rep: "", whole: true, field: "pl", val: "", empty: false };
    st.off = {};
    if (sel && !sel.u && !sel.c && !st.q) { var w = String(sel.n || "").trim().split(/\s+/); if (w.length > 1) { st.q = w[w.length - 1]; st.find = st.find || st.q; } }
    var sn = sideNames();
    F.openG('<h2>Bulk edit</h2><p class="bk-intro">Change many people at once. You see every change before it is made, and one Undo puts it all back.</p>' +
      '<div class="bk"><section><h3><span>1</span>Who to change</h3><div class="bk-f"><label class="bk-q"><span class="vh">Search</span><input type="search" id="bkQ" value="' + esc(st.q) + '" placeholder="Name, surname or place" autocomplete="off"></label>' +
      '<label><span class="vh">Look in</span><select id="bkIn"><option value="both"' + (st.where === "both" ? " selected" : "") + '>Names and places</option><option value="names"' + (st.where === "names" ? " selected" : "") + '>Names only</option><option value="places"' + (st.where === "places" ? " selected" : "") + ">Places only</option></select></label>" +
      '<label><span class="vh">Side</span><select id="bkS"><option value="">Everyone</option><option value="s"' + (st.side === "s" ? " selected" : "") + ">" + esc(sn[0]) + '</option><option value="z"' + (st.side === "z" ? " selected" : "") + ">" + esc(sn[1]) + "</option></select></label></div>" +
      '<div id="bkL">' + listHTML() + "</div></section>" +
      '<section><h3><span>2</span>What to change</h3><label class="bk-act">Change<select id="bkAct"><option value="names"' + (st.act === "names" ? " selected" : "") + '>Find and replace in names (surnames too)</option><option value="places"' + (st.act === "places" ? " selected" : "") + '>Find and replace in places</option><option value="set"' + (st.act === "set" ? " selected" : "") + '>Set a detail</option><option value="clear"' + (st.act === "clear" ? " selected" : "") + ">Clear a detail</option></select></label>" +
      '<div id="bkX">' + actHTML() + "</div></section>" +
      '<section><h3><span>3</span>Check and confirm</h3><div id="bkP">' + prevHTML() + "</div></section></div>", true);
    var q = $("bkQ"); if (q) q.focus();
  }
  var t = 0, needList = false, needAct = false;
  function redo(what) {
    clearTimeout(t);
    if (what !== "act" && what !== "prev") needList = true;
    if (what === "act") needAct = true;
    t = setTimeout(function () {
      if (!$("bkP")) return;
      var doList = needList, doAct = needAct; needList = needAct = false;
      if (doList) { var sc = $("bkL").querySelector(".bk-list"), top = sc ? sc.scrollTop : 0; $("bkL").innerHTML = listHTML(); var s2 = $("bkL").querySelector(".bk-list"); if (s2) s2.scrollTop = top; }
      if (doAct) $("bkX").innerHTML = actHTML();
      $("bkP").innerHTML = prevHTML();
    }, what === "q" ? 140 : 0);
  }
  document.addEventListener("input", function (e) {
    if (!st || !e.target.id) return;
    var id = e.target.id;
    if (id === "bkQ") { st.q = e.target.value; redo("q"); }
    else if (id === "bkA") { st.find = e.target.value; redo("prev"); }
    else if (id === "bkB") { st.rep = e.target.value; redo("prev"); }
    else if (id === "bkV" && e.target.tagName === "INPUT") { st.val = e.target.value; redo("prev"); }
  });
  document.addEventListener("change", function (e) {
    if (!st) return;
    var el = e.target, id = el.id;
    if (el.dataset && el.dataset.bkp) { if (el.checked) delete st.off[el.dataset.bkp]; else st.off[el.dataset.bkp] = 1; var h = document.querySelector(".bk-lh span"); redo("prev"); if (h) { var ms = matches(); h.textContent = ms.length + " match, " + ms.filter(function (p) { return !st.off[p.id]; }).length + " ticked"; } return; }
    if (id === "bkIn") { st.where = el.value; redo("list"); }
    else if (id === "bkS") { st.side = el.value; redo("list"); }
    else if (id === "bkAct") { st.act = el.value; if (st.act === "clear" && CHOICE[st.field]) st.field = "pl"; redo("act"); }
    else if (id === "bkF") { st.field = el.value; st.val = CHOICE[st.field] ? CHOICE[st.field]()[0][0] : ""; redo("act"); }
    else if (id === "bkV") { st.val = el.value; redo("prev"); }
    else if (id === "bkW") { st.whole = el.checked; redo("prev"); }
    else if (id === "bkE") { st.empty = el.checked; redo("prev"); }
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b) return;
    if (b.id === "bulkB") { open(); return; }
    if (!st || !$("bkP")) return;
    if (b.dataset.bkt) { var ms = matches(); ms.forEach(function (p) { if (b.dataset.bkt === "all") delete st.off[p.id]; else st.off[p.id] = 1; }); redo("list"); return; }
    if (b.id === "bkGo") { apply(); return; }
    if (b.dataset.bkclose) { F.closeG(); return; }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && /^bk[QABV]$/.test(e.target.id || "")) e.preventDefault(); }, true);

  var css = document.createElement("style"); css.setAttribute("data-keep", ""); css.id = "bulkCSS";
  css.textContent = [
    ".bk{display:flex;flex-direction:column;gap:14px}.bk-intro{margin-top:0}",
    ".bk section{border:1px solid var(--line);border-radius:10px;padding:12px 14px;background:var(--card)}",
    ".bk h3{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;font-weight:600}",
    ".bk h3 span{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--fern);color:var(--bg);font-size:12px}",
    ".bk-f{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(150px,1fr) minmax(130px,1fr);gap:8px}.bk input[type=checkbox]{accent-color:var(--fern)}",
    ".bk input[type=text],.bk input[type=search],.bk select{width:100%;height:36px;border:1px solid var(--line);border-radius:7px;background:var(--bg);color:var(--ink);padding:0 9px;font:inherit;font-size:13.5px;box-sizing:border-box}",
    ".bk input:focus,.bk select:focus{outline:none;border-color:var(--fern)}",
    ".bk label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--mute)}.bk label.chk{flex-direction:row;align-items:center;gap:7px;margin-top:8px;color:var(--ink)}",
    ".bk-lh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:10px 0 6px;font-size:12.5px;color:var(--mute)}.bk-lh .btn{height:28px;font-size:12px;padding:0 9px;margin-left:4px}",
    ".bk-list{max-height:min(28vh,240px);overflow:auto;border:1px solid var(--line);border-radius:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));align-content:start}",
    ".bk label.bk-p{flex-direction:row;align-items:flex-start;gap:8px;padding:6px 9px;color:var(--ink);font-size:13.5px;cursor:pointer;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}",
    ".bk-p input{margin-top:3px;accent-color:var(--fern)}.bk-p span{display:flex;flex-direction:column;min-width:0}.bk-p b{font-family:'Source Serif 4',Georgia,serif;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bk-p small{color:var(--mute);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".bk-more,.bk-none{font-size:12.5px;color:var(--mute);margin:6px 9px;grid-column:1/-1}",
    ".bk-act{margin-bottom:8px}.bk-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}",
    ".bk-cnt{margin:0 0 6px}.bk-tw{max-height:min(30vh,260px);overflow:auto;border:1px solid var(--line);border-radius:8px}",
    ".bk-t{width:100%;border-collapse:collapse;font-size:13px}.bk-t th{position:sticky;top:0;background:var(--card);text-align:left;font-weight:600;font-size:12px;color:var(--mute);padding:6px 8px;border-bottom:1px solid var(--line)}",
    ".bk-t td{padding:5px 8px;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent);vertical-align:top}.bk-t td:first-child{font-family:'Source Serif 4',Georgia,serif;font-weight:600}",
    ".bk-from{color:var(--mute);text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--mute) 60%,transparent)}.bk-to{color:var(--fern);font-weight:600}.bk-arrow{color:var(--mute);width:14px}",
    ".bk .acts{margin-top:10px}.bk-note{font-size:12px;color:var(--mute);margin:6px 0 0}",
    ".vh{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}",
    "@media(max-width:640px){.bk-f,.bk-two{grid-template-columns:1fr}.bk-t th:nth-child(2),.bk-t td:nth-child(2){display:none}}"
  ].join("");
  document.head.appendChild(css);
})();
