/* Family customs (Tools > Family customs; loaded by siteTag in src/worker.js after the other add-ons).
 *
 * Lets each family set the tree up the way their own customs and faith ask:
 *  - Words for someone who has died ("Passed away", "Returned to God", "Rest in peace", or their own words),
 *    and honorifics written after names: one per person (p.hn) or one for everyone who has passed away.
 *  - Photo privacy: hide photos of women and girls, or of everyone. The page's fileUrl() asks hide(d), so a hidden
 *    photo shows as a plain placeholder everywhere (details pane, photo viewer, Files page, family book, kids view).
 *  - Faith (p.fa) and ethnicity or heritage (p.et) as optional person fields, shown on cards only if the family
 *    chooses. Faith milestones (p.ms = [{t, d, pl}]) are listed in the details pane and marked on the Timeline.
 *  - Family ties beyond blood (p.kt = [[type, otherId]]): milk kinship, godparents, guardians, kafala, chosen
 *    family and clan elders. Stored on one person only; both people see the tie, each in their own words.
 *
 * Tree-wide choices live in the tree data as state.cu = { dw, dwt, hm, hf, ph, cf, ce }, so everyone who opens
 * the tree (view links too: src/worker.js keeps "cu" and "hn") sees the same thing. Faith, heritage, milestones
 * and ties are left out of view links like every other detail of a living person.
 * The page talks to this file through window.__frCu: dw(), hon(p), card(p), tl(p, X), hide(doc), ph.
 * Partnership types (civil partnership, religious marriage only, customary marriage) are in the page's mstList().
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frCu) return;
  var S = window.__SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var cu = function () { var c = F.state.cu; return c && typeof c === "object" ? c : {}; };
  var real = function (p) { return p && !p.u && !p.c; };
  var gone = function (p) { return !!(p && (p.d || p.dd || p.bd)); };
  var canEdit = function (id) { return !F.RO && F.ownOK(id); };
  var OWNER = S.mode === "owner" || S.mode === "local" || !S.mode;

  /* ---------- words for someone who has died, honorifics ---------- */
  var DWL = [["pa", "Passed away"], ["died", "Died"], ["rtg", "Returned to God"], ["rip", "Rest in peace"], ["obm", "Of blessed memory"],
    ["eer", "Entered eternal rest"], ["anc", "Joined the ancestors"], ["ilm", "In loving memory"], ["own", "Our own words"]];
  // honorific suggestions by tradition: [value, "m" men only, "f" women only, "" both]
  var HONS = [["Islam", [["(rahimahullah)", "m"], ["(rahimahallah)", "f"], ["(marhoom)", "m"], ["(marhooma)", "f"]]],
    ["Judaism", [["z\"l", ""], ["ז״ל", ""], ["(of blessed memory)", ""]]],
    ["Christianity", [["RIP", ""], ["(requiescat in pace)", ""], ["(memory eternal)", ""]]],
    ["Hinduism", [["(Om Shanti)", ""]]],
    ["Any faith or none", [["(in loving memory)", ""], ["(rest in power)", ""]]]];
  function dw() {
    var c = cu(), k = c.dw;
    if (k === "own") return String(c.dwt || "").trim().slice(0, 40);
    var m = DWL.find(function (x) { return x[0] === k && k !== "own"; });
    return m ? m[1] : "";
  }
  function hon(p) {
    if (!real(p)) return "";
    if (p.hn) return String(p.hn).slice(0, 40);
    if (!gone(p)) return "";
    var c = cu(), m = String(c.hm || "").trim(), f = String(c.hf || "").trim();
    return (p.s === "F" ? f || m : m || f).slice(0, 40);
  }

  /* ---------- faith and heritage ---------- */
  var FAITHS = ["Islam", "Islam (Shia)", "Islam (Sunni)", "Islam (Ibadi)", "Ahmadiyya", "Alevi", "Christianity", "Catholic", "Eastern Orthodox",
    "Oriental Orthodox (Coptic, Armenian, Syriac, Ethiopian)", "Protestant", "Anglican", "Evangelical", "Pentecostal", "Latter-day Saints",
    "Jehovah's Witnesses", "Judaism", "Judaism (Orthodox)", "Judaism (Conservative)", "Judaism (Reform)", "Hinduism", "Buddhism",
    "Buddhism (Theravada)", "Buddhism (Mahayana)", "Buddhism (Vajrayana)", "Sikhism", "Jainism", "Bahá'í Faith", "Zoroastrianism", "Druze",
    "Yazidi", "Mandaean", "Shinto", "Taoism", "Confucianism", "Chinese folk religion", "Cao Dai", "Traditional African religion",
    "Ifá (Yoruba religion)", "Vodun", "Rastafari", "Indigenous spirituality", "Spiritual but not religious", "Agnostic", "Atheist", "No religion"];
  // each faith's own milestones, picked by the person's faith (any faith gets the general ones too)
  var MS = [
    [/islam|muslim|shia|shi'a|sunni|ibadi|ahmad|alevi/i, ["Aqiqah", "First fast", "Shahada", "Nikah", "Umrah", "Hajj", "Ziyarat"]],
    [/christ|catholic|orthodox|protestant|anglican|evangel|pentecost|coptic|armenian|syriac|ethiopian|latter|jehovah|baptist|methodist|lutheran/i, ["Baptism", "Christening", "Dedication", "First Communion", "Confirmation", "Chrismation", "Ordination", "Religious vows"]],
    [/jew|juda/i, ["Brit milah", "Simchat bat", "Pidyon haben", "Bar mitzvah", "Bat mitzvah", "Semikhah"]],
    [/hindu/i, ["Namakarana", "Annaprashana", "Mundan", "Vidyarambha", "Upanayana", "Yatra"]],
    [/sikh/i, ["Naam karan", "Dastar bandi", "Amrit sanchar", "Anand karaj"]],
    [/buddh/i, ["Taking refuge", "Novice ordination", "Full ordination"]],
    [/jain/i, ["Diksha"]],
    [/zoroast|parsi|irani/i, ["Navjote", "Sedreh pushi"]],
    [/bah[aá]/i, ["Declaration of faith"]],
    [/shinto/i, ["Omiyamairi", "Shichi-go-san", "Seijin shiki"]],
    [/druze/i, ["Initiation"]],
    [/yazid|yezid/i, ["Mor kirin", "Pilgrimage to Lalish"]],
    [/mandae/i, ["Masbuta"]]
  ];
  var MS_ANY = ["Naming ceremony", "Coming of age", "Conversion", "Pilgrimage", "Religious wedding", "Ordination"];
  function msFor(p) {
    var fa = (p && p.fa) || "", out = [];
    MS.forEach(function (m) { if (m[0].test(fa)) out = out.concat(m[1]); });
    if (!fa) MS.forEach(function (m) { out = out.concat(m[1]); });
    return out.concat(MS_ANY).filter(function (x, i, a) { return a.indexOf(x) === i; });
  }
  var msOf = function (p) { return (Array.isArray(p && p.ms) ? p.ms : []).filter(function (m) { return m && m.t; }); };
  var yrOf = function (s) { var m = String(s || "").match(/\b(\d{3,4})\b/); return m ? +m[1] : null; };
  function card(p) {
    var c = cu(), out = [];
    if (c.cf && p.fa) out.push(String(p.fa));
    if (c.ce && p.et) out.push(String(p.et));
    return out;
  }
  function tl(p, X) {
    return msOf(p).map(function (m) {
      var y = yrOf(m.d); if (y == null) return "";
      return '<i class="tlm cu-ms" style="left:' + X(y).toFixed(2) + '%" title="' + esc([m.t, m.d, m.pl].filter(Boolean).join(", ")) + '"></i>';
    }).join("");
  }
  F.XF.push(["Faith and heritage", [["fa", "Faith", "Choose or type, for example Islam (Shia)"], ["et", "Ethnicity or heritage", "For example Kurdish, Punjabi, Yoruba"], ["hn", "Honorific after the name", "For example (rahimahullah) or z\"l"]]]);

  /* ---------- photo privacy ---------- */
  var PH = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#d9d4c7"/><circle cx="120" cy="96" r="38" fill="#bdb6a6"/><path d="M48 214c6-44 38-68 72-68s66 24 72 68z" fill="#bdb6a6"/><path d="M40 40l160 160" stroke="#a39b89" stroke-width="10" stroke-linecap="round"/></svg>');
  var hid = null, hidAt = 0, hidOf = null;
  var showMine = function () { try { return OWNER && sessionStorage.getItem("family-archive-cu-show") === "1"; } catch (e) { return false; } };
  function hidden() {
    var st = F.state, now = Date.now();
    if (hid && hidOf === st && now - hidAt < 800) return hid;
    hidOf = st; hidAt = now; hid = new Set();
    var mode = cu().ph; if (!mode || showMine()) return hid;
    var who = function (id) { var q = F.P.get(id); return !!q && real(q) && (mode === "all" || q.s === "F"); };
    (st.people || []).forEach(function (p) {
      (p.docs || []).forEach(function (d) {
        if (!d || !(d.fk ? /^image\//.test(d.ft || "") : /^data:image\//.test(d.fd || ""))) return;
        if (who(p.id) || (Array.isArray(d.tg) && d.tg.some(function (t) { return t && who(t.p); }))) hid.add(d);
      });
    });
    return hid;
  }
  function hide(d) { return !!cu().ph && hidden().has(d); }

  window.__frCu = { dw: dw, hon: hon, card: card, tl: tl, hide: hide, ph: PH, faiths: FAITHS, milestones: msFor };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.textContent =
    ".box .nm .hon,.dname .hon{font-weight:400;font-size:.8em;color:var(--mute);white-space:nowrap}" +
    ".tlm.cu-ms{border-color:light-dark(#b8892f,#e0b45c);border-radius:2px;transform:rotate(45deg)}" +
    ".cu-sec .cu-row{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--line);font-size:14px}" +
    ".cu-sec .cu-row:last-of-type{border-bottom:0}.cu-sec .cu-row .cu-w{color:var(--mute);min-width:96px;font-size:13px}" +
    ".cu-sec .cu-row button[data-go]{border:0;background:none;padding:0;color:var(--ink);font:inherit;cursor:pointer;text-align:start;flex:1}" +
    ".cu-sec .cu-row button[data-go]:hover{color:var(--fern);text-decoration:underline}" +
    ".cu-sec .cu-row .cu-t{flex:1}.cu-sec .cu-row small{color:var(--mute)}" +
    ".cu-sec .cu-x,.cu-x{width:auto;flex:none;min-height:28px;margin:0;justify-content:center;border:0;background:none;color:var(--mute);cursor:pointer;font-size:17px;line-height:1;padding:2px 6px;border-radius:6px}.cu-x:hover{color:var(--ink);background:var(--line)}" +
    ".cu-sec:not(:has(h3)){margin-top:10px}.cu-sec+.cu-sec:not(:has(h3)){margin-top:0}.cu-sec .lnk.add{display:inline-block;width:auto;min-height:0;margin:2px 0;padding:3px 0;color:var(--fern);font:13.5px Inter,sans-serif}.cu-add{display:grid;gap:6px;margin:8px 0 2px}.cu-add[hidden]{display:none}" +
    ".cu-add :is(input,select){height:34px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);padding:0 8px;font:inherit;font-size:14px;width:100%;box-sizing:border-box}" +
    ".cu-add .cu-2{display:grid;grid-template-columns:1fr 1fr;gap:6px}.cu-add .acts{display:flex;gap:8px;margin:2px 0 0}" +
    ".cu-pick{display:flex;flex-direction:column;gap:2px;max-height:180px;overflow:auto}.cu-pick button{border:0;background:none;text-align:start;padding:6px 8px;border-radius:6px;cursor:pointer;color:var(--ink);font:inherit;font-size:14px}.cu-pick button:hover,.cu-pick button.on{background:var(--sel,var(--line))}.cu-pick small{color:var(--mute);margin-inline-start:6px}" +
    ".cu-dlg h3{margin:18px 0 6px;font:600 16px/1.3 'Source Serif 4',Georgia,serif}.cu-dlg p.cu-help{margin:0 0 8px;color:var(--mute);font-size:13.5px}" +
    ".cu-opts{display:flex;flex-wrap:wrap;gap:6px}.cu-opts label{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:13.5px;cursor:pointer}" +
    ".cu-opts label:has(input:checked){border-color:var(--fern);color:var(--fern);background:color-mix(in srgb,var(--fern) 9%,transparent)}.cu-opts input{accent-color:var(--fern);margin:0}" +
    ".cu-dlg input[type=text]{height:36px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);padding:0 10px;font:inherit;font-size:14px;width:100%;box-sizing:border-box}" +
    ".cu-hons{display:grid;gap:5px;margin:6px 0 0}.cu-hg{display:flex;flex-wrap:wrap;align-items:center;gap:4px}.cu-hg>span{min-width:120px;font-size:12.5px;color:var(--mute)}.cu-hons button{border:1px dashed var(--line);background:none;border-radius:6px;padding:2px 7px;font-size:12.5px;color:var(--mute);cursor:pointer}.cu-hons button:hover{color:var(--fern);border-color:var(--fern)}" +
    ".cu-2c{display:grid;grid-template-columns:1fr 1fr;gap:10px}.cu-2c label{display:grid;gap:4px;font-size:13px;color:var(--mute)}" +
    ".cu-chk{display:flex;align-items:center;gap:8px;margin:4px 0;font-size:14px}.cu-chk input{accent-color:var(--fern)}" +
    "@media(max-width:560px){.cu-2c,.cu-add .cu-2{grid-template-columns:1fr}}";
  document.head.appendChild(css);

  /* faith suggestions for the Faith box in the details pane */
  function lists() {
    if (!$("cuFaithL")) { var dl = document.createElement("datalist"); dl.id = "cuFaithL"; dl.innerHTML = FAITHS.map(function (f) { return '<option value="' + esc(f) + '">'; }).join(""); document.body.appendChild(dl); }
  }
  function tagInputs(root) {
    if (!root || !root.querySelectorAll) return;
    var fa = root.matches && root.matches("input[name=fa]") ? [root] : root.querySelectorAll("input[name=fa]:not([list])");
    if (fa.length) { lists(); Array.prototype.forEach.call(fa, function (i) { i.setAttribute("list", "cuFaithL"); i.setAttribute("autocomplete", "off"); }); }
  }
  new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && n.id !== "world") tagInputs(n); }); }); })
    .observe(document.body, { childList: true, subtree: true });

  /* ---------- family ties beyond blood ---------- */
  // [type, word for the other person seen from the one who holds the tie, word seen from the other side]
  var TIES = { milk: ["Milk mother", "Milk child"], milkf: ["Milk father", "Milk child"], milks: ["Milk sibling", "Milk sibling"],
    god: ["Godparent", "Godchild"], grd: ["Guardian", "Ward"], kaf: ["Kafala carer", "In their kafala care"], chs: ["Chosen family", "Chosen family"], eld: ["Clan elder", "Elder to"] };
  // what can be added from one person's pane: [value, words]; value "type|0" = the other person is their <word>, "type|1" = the reverse
  var ADD = [["milk|0", "Milk mother (nursed them)"], ["milkf|0", "Milk father (husband of the milk mother)"], ["milk|1", "Milk child (they nursed them)"], ["milks|0", "Milk sibling"],
    ["god|0", "Godparent"], ["god|1", "Godchild"], ["grd|0", "Guardian"], ["grd|1", "Ward (in their care)"], ["kaf|0", "Kafala carer (kafil)"], ["kaf|1", "Child in their kafala care"],
    ["chs|0", "Chosen family"], ["eld|0", "Clan or tribal elder"], ["eld|1", "Looks to them as elder"]];
  function tiesOf(id) {
    var out = [], p = F.P.get(id); if (!p) return out;
    (Array.isArray(p.kt) ? p.kt : []).forEach(function (t, i) { if (Array.isArray(t) && TIES[t[0]] && F.P.has(t[1])) out.push({ w: TIES[t[0]][0], q: t[1], on: id, i: i }); });
    F.state.people.forEach(function (o) {
      if (o.id === id || !Array.isArray(o.kt)) return;
      o.kt.forEach(function (t, i) { if (Array.isArray(t) && t[1] === id && TIES[t[0]]) out.push({ w: TIES[t[0]][1], q: o.id, on: o.id, i: i }); });
    });
    return out;
  }
  function tiesHTML(id) {
    var ts = tiesOf(id), ed = canEdit(id);
    if (!ts.length && !ed) return "";
    var h = '<div class="rel docs cu-sec" data-cuties="' + esc(id) + '">' + (ts.length ? "<h3>Other family ties</h3>" : "");
    h += ts.map(function (t) {
      var q = F.P.get(t.q);
      return '<div class="cu-row"><span class="cu-w">' + esc(t.w) + '</span><button type="button" data-go="' + esc(t.q) + '">' + esc(F.label(q)) + "</button>" +
        (ed && canEdit(t.on) ? '<button type="button" class="cu-x" data-cutiedel="' + esc(t.on + "|" + t.i) + '" aria-label="Remove this tie" title="Remove this tie">×</button>' : "") + "</div>";
    }).join("");
    if (ed) h += '<button type="button" class="lnk add" data-cutieadd="' + esc(id) + '">+ Add a family tie</button>' +
      '<div class="cu-add" hidden data-cutieform="' + esc(id) + '"><select data-cutietype aria-label="Kind of tie">' + ADD.map(function (a) { return '<option value="' + a[0] + '">' + esc(a[1]) + "</option>"; }).join("") + "</select>" +
      '<input type="text" data-cutieq placeholder="Type a name in the tree" aria-label="Who" autocomplete="off"><div class="cu-pick" data-cutiepick></div>' +
      '<p class="xnote" style="margin:0">Milk kinship, godparents, guardians, kafala, chosen family and clan elders. Both people see the tie.</p></div>';
    return h + "</div>";
  }
  function addTie(id, val, other) {
    var a = val.split("|"), t = a[0], rev = a[1] === "1", holder = F.P.get(rev ? other : id), to = rev ? id : other;
    if (!holder || !F.P.has(to) || other === id) return;
    var before = F.snapshot(), kt = Array.isArray(holder.kt) ? holder.kt : [];
    if (kt.some(function (x) { return x[0] === t && x[1] === to; })) return;
    if (TIES[t][0] === TIES[t][1] && (F.P.get(to).kt || []).some(function (x) { return x[0] === t && x[1] === holder.id; })) return;
    holder.kt = kt.concat([[t, to]]);
    F.commit(F.label(F.P.get(id)) + ": added " + TIES[t][rev ? 1 : 0].toLowerCase() + " " + F.label(F.P.get(other)), before);
    F.openDrawer(id, "view", undefined, true);
  }
  function delTie(id, key) {
    var a = key.split("|"), p = F.P.get(a[0]), i = +a[1]; if (!p || !Array.isArray(p.kt) || !p.kt[i] || !canEdit(p.id)) return;
    var before = F.snapshot(); p.kt.splice(i, 1); if (!p.kt.length) delete p.kt;
    F.commit(F.label(F.P.get(id)) + ": removed a family tie", before);
    F.openDrawer(id, "view", undefined, true);
  }

  /* ---------- faith milestones in the details pane ---------- */
  function msHTML(id) {
    var p = F.P.get(id); if (!real(p)) return "";
    var ms = msOf(p), ed = canEdit(id);
    if (!ms.length && !ed) return "";
    var h = '<div class="rel docs cu-sec">' + (ms.length ? "<h3>Faith milestones</h3>" : "") + ms.map(function (m, i) {
      return '<div class="cu-row"><span class="cu-w">' + esc(m.d || "") + '</span><span class="cu-t">' + esc(m.t) + (m.pl ? " <small>· " + esc(m.pl) + "</small>" : "") + "</span>" +
        (ed ? '<button type="button" class="cu-x" data-cumsdel="' + esc(id + "|" + i) + '" aria-label="Remove this milestone" title="Remove">×</button>' : "") + "</div>";
    }).join("");
    if (ed) h += '<button type="button" class="lnk add" data-cumsadd="' + esc(id) + '">+ Add a faith milestone</button>' +
      '<form class="cu-add" hidden data-cumsform="' + esc(id) + '"><input type="text" name="t" list="cuMsL_' + esc(id) + '" placeholder="Milestone" aria-label="Milestone" autocomplete="off" required>' +
      '<datalist id="cuMsL_' + esc(id) + '">' + msFor(p).map(function (x) { return '<option value="' + esc(x) + '">'; }).join("") + "</datalist>" +
      '<div class="cu-2"><input type="text" name="d" placeholder="Year or date" aria-label="When" autocomplete="off"><input type="text" name="pl" placeholder="Where" aria-label="Where" autocomplete="off"></div>' +
      '<div class="acts"><button class="btn pri" type="submit">Add</button><button class="btn" type="button" data-cumscancel="1">Cancel</button></div></form>';
    return h + "</div>";
  }
  /* ---------- several wives or husbands at once ---------- */
  // fam.o = which marriage this is for the person who has several (1 = first). Shown with a note when more than one is current.
  var ORDN = ["", "1", "2", "3", "4", "5", "6"];
  var ended = function (f) { return f && (f.x || ["sep", "div", "ann", "wid"].indexOf(f.st) >= 0); };
  function spHTML(id) {
    var p = F.P.get(id); if (!real(p)) return "";
    var ps = F.partners(id).filter(function (q) { return real(F.P.get(q)); });
    if (ps.length < 2) return "";
    var ed = canEdit(id), fams = ps.map(function (q) { return F.famOf(id, q); });
    var now = ps.filter(function (q, i) { return !ended(fams[i]) && !gone(F.P.get(q)); }).length;
    var h = '<div class="rel docs cu-sec"><h3>Marriages in order</h3>' + (now > 1 ? '<p class="xnote" style="margin:0 0 4px">' + esc(F.label(p)) + " has " + now + " current marriages at the same time.</p>" : "");
    h += ps.map(function (q, i) {
      var o = fams[i] && +fams[i].o || 0;
      return '<div class="cu-row"><button type="button" data-go="' + esc(q) + '">' + esc(F.label(F.P.get(q))) + "</button>" +
        (ed ? '<select class="mst" data-cuord="' + esc(id + "|" + q) + '" aria-label="Which marriage">' + ORDN.map(function (t, k) { return k > ps.length + 1 ? "" : '<option value="' + k + '"' + (k === o ? " selected" : "") + ">" + (k ? "Marriage " + t : "Order not set") + "</option>"; }).join("") + "</select>"
          : o ? "<small>Marriage " + o + "</small>" : "") + "</div>";
    }).join("");
    return h + "</div>";
  }
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t.dataset || !t.dataset.cuord) return;
    var a = t.dataset.cuord.split("|"); if (!canEdit(a[0]) || !F.P.has(a[1])) return;
    var before = F.snapshot(), fm = F.famOf(a[0], a[1]); if (!fm) { fm = { p: [a[0], a[1]], k: [] }; F.state.fams.push(fm); }
    if (+t.value) fm.o = +t.value; else delete fm.o;
    F.commit(F.label(F.P.get(a[0])) + " and " + F.label(F.P.get(a[1])) + ": " + (+t.value ? "marriage " + t.value : "order cleared"), before);
  });

  F.docs.push({ html: function (id) { return spHTML(id) + msHTML(id) + tiesHTML(id); } });

  document.addEventListener("submit", function (e) {
    var f = e.target.closest && e.target.closest("form[data-cumsform]"); if (!f) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var id = f.dataset.cumsform, p = F.P.get(id); if (!p || !canEdit(id)) return;
    var t = f.t.value.trim(), d = f.d.value.trim(), pl = f.pl.value.trim(); if (!t) { f.t.focus(); return; }
    if (d && F.normDate) d = F.normDate(d) || d;
    var before = F.snapshot(), m = { t: t.slice(0, 80) }; if (d) m.d = d.slice(0, 40); if (pl) m.pl = pl.slice(0, 120);
    p.ms = msOf(p).concat([m]).sort(function (a, b) { return (yrOf(a.d) || 9999) - (yrOf(b.d) || 9999); });
    F.commit(F.label(p) + ": " + t, before);
    F.openDrawer(id, "view", undefined, true);
  }, true);

  var pickT = null;
  function fillPick(box, id) {
    var inp = box.querySelector("[data-cutieq]"), pk = box.querySelector("[data-cutiepick]"), q = inp.value.trim();
    if (!q) { pk.innerHTML = ""; return; }
    var hits = F.findPeople(q).filter(function (x) { return x.id !== id && real(x); }).slice(0, 8);
    pk.innerHTML = hits.length ? hits.map(function (x) { return '<button type="button" data-cutiewho="' + esc(x.id) + '">' + esc(F.label(x)) + (x.b ? "<small>" + esc(String(x.b).match(/\d{4}/) ? String(x.b).match(/\d{4}/)[0] : x.b) + "</small>" : "") + "</button>"; }).join("")
      : '<p class="xnote" style="margin:4px 0">No one by that name yet. Add them to the tree first.</p>';
  }
  document.addEventListener("input", function (e) {
    var t = e.target; if (!t.matches || !t.matches("[data-cutieq]")) return;
    var box = t.closest("[data-cutieform]"); clearTimeout(pickT); pickT = setTimeout(function () { fillPick(box, box.dataset.cutieform); }, 120);
  });
  document.addEventListener("keydown", function (e) {
    var t = e.target; if (e.key !== "Enter" || !t.matches || !t.matches("[data-cutieq]")) return;
    e.preventDefault(); var b = t.closest("[data-cutieform]").querySelector("[data-cutiewho]"); if (b) b.click();
  });
  document.addEventListener("click", function (e) {
    var t = e.target, b;
    if (!t.closest) return;
    if ((b = t.closest("[data-cutieadd]"))) { var fm = b.nextElementSibling; b.hidden = true; fm.hidden = false; fm.querySelector("[data-cutieq]").focus(); return; }
    if ((b = t.closest("[data-cutiewho]"))) { var box = b.closest("[data-cutieform]"); addTie(box.dataset.cutieform, box.querySelector("[data-cutietype]").value, b.dataset.cutiewho); return; }
    if ((b = t.closest("[data-cutiedel]"))) { delTie(b.closest("[data-cuties]").dataset.cuties, b.dataset.cutiedel); return; }
    if ((b = t.closest("[data-cumsadd]"))) { var f2 = b.nextElementSibling; b.hidden = true; f2.hidden = false; f2.t.focus(); return; }
    if ((b = t.closest("[data-cumscancel]"))) { var f3 = b.closest("form"); f3.hidden = true; f3.reset(); f3.previousElementSibling.hidden = false; return; }
    if ((b = t.closest("[data-cumsdel]"))) {
      var a = b.dataset.cumsdel.split("|"), p = F.P.get(a[0]); if (!p || !canEdit(p.id)) return;
      var before = F.snapshot(), ms = msOf(p); ms.splice(+a[1], 1); if (ms.length) p.ms = ms; else delete p.ms;
      F.commit(F.label(p) + ": removed a faith milestone", before); F.openDrawer(p.id, "view", undefined, true); return;
    }
  });

  /* ---------- Tools > Family customs ---------- */
  function refresh() {
    hid = null; F.redrawTree();
    var sel = F.ui && F.ui.sel; if (sel && F.P.has(sel) && document.querySelector(".drawer.open, .app.dopen, #drawer:not([hidden])")) { try { F.openDrawer(sel, "view", undefined, true); } catch (e) {} }
    if (F.ui && F.ui.page !== "tree") F.render();
  }
  function dialog() {
    var c = cu(), r = function (n, v, on, t) { return '<label><input type="radio" name="' + n + '" value="' + v + '"' + (on ? " checked" : "") + "> " + esc(t) + "</label>"; };
    var h = '<div class="cu-dlg"><h2>Family customs</h2><p class="cu-help">Set the tree up the way your family\'s customs and faith ask. Everyone who opens this tree sees the same.</p>' +
      "<h3>Words for someone who has died</h3><p class=\"cu-help\">Shown on cards, in the details pane and on the tick box.</p><div class=\"cu-opts\">" +
      DWL.map(function (d) { return r("cuDw", d[0], (c.dw || "pa") === d[0], d[1]); }).join("") + "</div>" +
      '<div id="cuDwtW" style="margin-top:8px"' + (c.dw === "own" ? "" : " hidden") + '><input type="text" id="cuDwt" maxlength="40" value="' + esc(c.dwt || "") + '" aria-label="Our own words"></div>' +
      "<h3>Honorific after the names of those who have passed away</h3><p class=\"cu-help\">Added after the name on cards and in the details pane. A person's own honorific (in their details, under Faith and heritage) is used instead.</p>" +
      '<div class="cu-2c"><label>For men<input type="text" id="cuHm" maxlength="40" value="' + esc(c.hm || "") + '" placeholder="(rahimahullah)"></label><label>For women<input type="text" id="cuHf" maxlength="40" value="' + esc(c.hf || "") + '" placeholder="(rahimahallah)"></label></div>' +
      '<div class="cu-hons">' + HONS.map(function (g) { return '<div class="cu-hg"><span>' + esc(g[0]) + "</span>" + g[1].map(function (x) { return '<button type="button" data-cuhon="' + esc(x[0]) + '" data-cuhs="' + x[1] + '"><bdi>' + esc(x[0]) + "</bdi></button>"; }).join("") + "</div>"; }).join("") + "</div>" +
      "<h3>Photo privacy</h3><p class=\"cu-help\">Hidden photos show as a plain placeholder for everyone, in every part of the site.</p><div class=\"cu-opts\">" +
      r("cuPh", "", !c.ph, "Show all photos") + r("cuPh", "f", c.ph === "f", "Hide photos of women and girls") + r("cuPh", "all", c.ph === "all", "Hide all photos of people") + "</div>" +
      (OWNER && c.ph ? '<label class="cu-chk" style="margin-top:8px"><input type="checkbox" id="cuShow"' + (showMine() ? " checked" : "") + "> Show them to me on this device for now</label>" : "") +
      "<h3>Faith and heritage on cards</h3><p class=\"cu-help\">Faith and ethnicity or heritage are kept in each person's details. They only show on tree cards if you choose.</p>" +
      '<label class="cu-chk"><input type="checkbox" id="cuCf"' + (c.cf ? " checked" : "") + "> Show faith on cards</label>" +
      '<label class="cu-chk"><input type="checkbox" id="cuCe"' + (c.ce ? " checked" : "") + "> Show ethnicity or heritage on cards</label>" +
      '<div class="acts" style="margin-top:18px"><button class="btn pri" type="button" id="cuSave">Save</button><button class="btn" type="button" data-gclose="1">Cancel</button></div></div>';
    F.openG(h, 620);
  }
  function save() {
    var v = function (n) { var x = document.querySelector("input[name=" + n + "]:checked"); return x ? x.value : ""; };
    var n = {}, dwv = v("cuDw"), dwt = ($("cuDwt") ? $("cuDwt").value : "").trim(), hm = $("cuHm").value.trim(), hf = $("cuHf").value.trim(), ph = v("cuPh");
    if (dwv && dwv !== "pa" && !(dwv === "own" && !dwt)) n.dw = dwv;
    if (n.dw === "own") n.dwt = dwt.slice(0, 40);
    if (hm) n.hm = hm.slice(0, 40); if (hf) n.hf = hf.slice(0, 40);
    if (ph) n.ph = ph; if ($("cuCf").checked) n.cf = 1; if ($("cuCe").checked) n.ce = 1;
    if ($("cuShow")) { try { sessionStorage.setItem("family-archive-cu-show", $("cuShow").checked ? "1" : "0"); } catch (e) {} }
    var before = F.snapshot();
    if (Object.keys(n).length) F.state.cu = n; else delete F.state.cu;
    F.closeG();
    if (F.snapshot() !== before) F.commit("Family customs changed", before);
    refresh();
  }
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.name === "cuDw") { var w = $("cuDwtW"); if (w) { w.hidden = t.value !== "own"; if (!w.hidden) $("cuDwt").focus(); } }
  });
  document.addEventListener("click", function (e) {
    var t = e.target, b; if (!t.closest) return;
    if (t.closest("#cuB")) { F.hideCtx && F.hideCtx(); dialog(); return; }
    if (t.closest("#cuSave")) { save(); return; }
    if ((b = t.closest("[data-cuhon]"))) {
      var x = b.dataset.cuhon, w = b.dataset.cuhs;
      if (w !== "f") $("cuHm").value = x;
      if (w !== "m") $("cuHf").value = x;
      $(w === "f" ? "cuHf" : "cuHm").focus(); return;
    }
  });
  if (!F.RO && !F.OWN) {
    var tools = $("moreD");
    if (tools) tools.insertAdjacentHTML("beforeend", '<button class="nav" id="cuB" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/><path d="M9.5 12.5l1.8 1.8 3.4-3.6"/></svg>Family customs</button>');
  }

  // the page drew once before this file loaded: draw again with the family's words, honorifics and photo choices
  if (F.state.cu) setTimeout(refresh, 0);
})();
