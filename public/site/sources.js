/* Sources on facts (loaded by siteTag in src/worker.js after graves.js). A Plus feature ("sources" in PLUS_FEATURES, src/billing.js).
 *
 * Says where a name, date or place came from: a certificate, a census page, a relative who remembers it.
 *  - p.src = [{ id, f, fl, k, ti, wh, cf, nt, dk, at }]
 *      f  which fact: n name, b born, pl birth place, dd died, dp death place, bd buried, bp burial place, mr marriage, o something else (fl = its label)
 *      k  kind of source (KINDS below), ti title, wh where to find it (book, page, archive, link), cf confidence c/p/s/u,
 *      nt note, dk id of the scan or photo (a document in p.docs flagged sr:1, stored like any file: R2, 20 MB per account), at date added
 *  - Shown as a small pill beside each fact in the details pane (and under the name), as a "Sources" list above the stories,
 *    and in a dialog that lists the cards for one fact and adds, edits or removes them.
 *  - Free accounts can still read sources already on a person; adding or changing them is Plus (FRPlus.can("sources")).
 *  - View links see sources only on people the tree already shows in full (src/worker.js viewData); scans go through the same file rules as any document.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !F.docs || !document.getElementById("view") || window.__frSrc) return;
  var S = window.__SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var real = function (p) { return p && !p.u && !p.c; };
  var canEdit = function (id) { return S.mode !== "view" && !F.RO && F.ownOK(id); };
  var plusOn = function () { return !window.FRPlus || window.FRPlus.can("sources"); };
  var LOCAL_KB = 300, MAX_SRC = 40;

  var FACTS = { n: "Name", b: "Born", pl: "Birth place", dd: "Died", dp: "Death place", bd: "Buried", bp: "Burial place", mr: "Marriage", o: "Something else" };
  var FORDER = ["n", "b", "pl", "dd", "dp", "bd", "bp", "mr", "o"];
  var KINDS = [
    ["birth", "Birth certificate"], ["marriage", "Marriage certificate"], ["death", "Death certificate"], ["census", "Census record"],
    ["church", "Church or religious record"], ["bible", "Family Bible or family record"], ["news", "Newspaper or obituary"],
    ["letter", "Letter or diary"], ["photo", "Photo or headstone"], ["told", "Told by a relative"], ["web", "Website or book"], ["other", "Other"]
  ];
  var CONF = { c: ["Certain", "c"], p: ["Probably", "p"], s: ["Family story", "s"], u: ["Unsure", "s"] };
  var kindName = function (k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][1]; return "Source"; };
  var list = function (p) { return p && Array.isArray(p.src) ? p.src.filter(function (s) { return s && typeof s === "object"; }) : []; };
  var forFact = function (p, f) { return list(p).filter(function (s) { return s.f === f; }); };
  var docOf = function (p, s) { return s && s.dk ? ((p && p.docs) || []).find(function (d) { return d && d.id === s.dk; }) : null; };
  var factName = function (s) { return s.f === "o" ? (s.fl || "Something else") : (FACTS[s.f] || "Fact"); };
  var plural = function (n) { return n + (n === 1 ? " source" : " sources"); };
  var svgDoc = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 1.5h5.5L13 5v9.5H4z M9 1.5V5h4"/></svg>';
  var svgSay = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 3h12v8H7l-3 3v-3H2z"/></svg>';
  var svgAdd = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 5v6M5 8h6"/></svg>';

  // a scan's address, the same way the headstone photos do it (view links that may see passed-away people use the allowed file route)
  function url(d) {
    if (!d) return "";
    var u = F.fileUrl(d); if (u) return u;
    if (S.mode === "view" && S.pp && d.fk && /^[a-f0-9]{32}$/.test(d.fk) && S.base) return S.base + "/api/files/" + d.fk;
    return "";
  }
  var isImg = function (d, u) { return !!u && (d.fk ? /^image\//.test(d.ft || "") : /^data:image\//.test(u)); };

  /* ---------- pills ---------- */
  function pillHTML(id, f, n, anyFile, mayAdd) {
    if (!n) return mayAdd ? '<button type="button" class="srcpill add" data-srcf="' + f + '" data-srcp="' + esc(id) + '">' + svgAdd + "Add source</button>" : "";
    return '<button type="button" class="srcpill has" data-srcf="' + f + '" data-srcp="' + esc(id) + '" aria-label="Sources: ' + esc(FACTS[f] || "") + '">' + (anyFile ? svgDoc : svgSay) + plural(n) + "</button>";
  }
  function pillFor(id, f) {
    var p = F.P.get(id); if (!real(p)) return "";
    var a = forFact(p, f), mayAdd = canEdit(id) && plusOn() && (f === "n" || !!p[f]); // nothing to cite on an empty box
    return pillHTML(id, f, a.length, a.some(function (s) { return !!s.dk; }), mayAdd);
  }
  var busy = false, raf = 0;
  function deco() {
    var body = $("dbody"); if (!body || busy) return;
    busy = true;
    try {
      var id = body.dataset.pid, p = id && F.P.get(id);
      if (!real(p)) return;
      // edit form: a row under the box of each fact
      body.querySelectorAll("form.ed input[type=text]").forEach(function (inp) {
        var f = inp.name; if (!/^(b|pl|dd|dp)$/.test(f)) return;
        var lab = inp.closest("label"); if (!lab) return;
        var row = lab.querySelector(":scope > .srcrow"), html = pillFor(id, f);
        if (!html) { if (row) row.remove(); return; }
        if (!row) { row = document.createElement("span"); row.className = "srcrow"; lab.appendChild(row); }
        if (row.dataset.h !== html) { row.innerHTML = html; row.dataset.h = html; }
      });
      // view-only facts list
      body.querySelectorAll("dl.facts dt").forEach(function (dt) {
        var en = window.__i18n ? window.__i18n.src(dt.firstChild) : dt.textContent;
        var f = { Born: "b", "Birth place": "pl", Died: "dd", "Death place": "dp" }[String(en).trim()]; if (!f) return;
        var dd = dt.nextElementSibling; if (!dd || dd.querySelector(".empty")) return;
        var box = dd.querySelector(".srcin"), html = pillFor(id, f);
        if (!html) { if (box) box.remove(); return; }
        if (!box) { box = document.createElement("span"); box.className = "srcin"; dd.appendChild(box); }
        if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
      });
      // the name
      var h = body.querySelector(".dname"); if (h) {
        var nb = h.nextElementSibling; nb = nb && nb.classList.contains("srcname") ? nb : null;
        var nh = pillFor(id, "n");
        if (!nh) { if (nb) nb.remove(); }
        else { if (!nb) { nb = document.createElement("div"); nb.className = "srcname srcrow"; h.parentNode.insertBefore(nb, h.nextSibling); } if (nb.dataset.h !== nh) { nb.innerHTML = nh; nb.dataset.h = nh; } }
      }
    } finally { setTimeout(function () { busy = false; }, 0); }
  }
  function soon() { if (busy || raf) return; raf = requestAnimationFrame(function () { raf = 0; deco(); }); }
  function watch() { var b = $("dbody"); if (!b) return; new MutationObserver(soon).observe(b, { childList: true, subtree: true }); deco(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();

  /* ---------- the "Sources" list in the details pane ---------- */
  function paneHTML(id) {
    var p = F.P.get(id); if (!real(p)) return "";
    var a = list(p), ed = canEdit(id);
    if (!a.length) {
      if (!ed) return "";
      return plusOn()
        ? '<div class="rel docs src-sec"><button type="button" class="lnk add" data-srcadd="' + esc(id) + '">+ Add a source</button></div>'
        : '<div class="rel docs src-sec"><button type="button" class="lnk add src-lock" data-srclock="1" title="Get Plus to use this">+ Add a source</button></div>';
    }
    var h = '<div class="rel docs src-sec"><h3>Sources on this person</h3>';
    a.forEach(function (s) {
      var c = CONF[s.cf];
      h += '<button type="button" class="src-row" data-srcf="' + esc(s.f || "o") + '" data-srcp="' + esc(id) + '" data-srcs="' + esc(s.id) + '"><span class="t" data-i18n-skip dir="auto">' + esc(s.ti || kindName(s.k)) + "</span><small>" + esc(factName(s)) + (c ? " · " + c[0] : "") + "</small></button>";
    });
    if (ed) h += plusOn() ? '<button type="button" class="lnk add" data-srcadd="' + esc(id) + '">+ Add a source</button>' : '<button type="button" class="lnk add src-lock" data-srclock="1" title="Get Plus to use this">+ Add a source</button>';
    return h + "</div>";
  }
  F.docs.push({ own: function (d) { return !!(d && d.sr); }, html: paneHTML });

  /* ---------- the dialog: cards for one fact ---------- */
  function cardHTML(p, s, ed) {
    var d = docOf(p, s), u = url(d), c = CONF[s.cf];
    var th = u && isImg(d, u) ? '<a class="srcth" href="' + esc(u) + '" target="_blank" rel="noopener" aria-label="Open the scan"><img src="' + esc(u) + '" alt="" loading="lazy"></a>'
      : u ? '<a class="srcth doc" href="' + esc(u) + '" target="_blank" rel="noopener" aria-label="Open the file">' + svgDoc + "</a>" : "";
    var h = '<div class="src-card" data-sid="' + esc(s.id) + '"><div class="sc-r">' + th + "<div><p class=\"sc-t\" data-i18n-skip dir=\"auto\">" + esc(s.ti || kindName(s.k)) + "</p>" +
      '<p class="sc-m" data-i18n-skip>' + esc(kindName(s.k)) + (s.wh ? " · " + esc(s.wh) : "") + (s.at ? " · added " + esc(s.at) : "") + "</p>" +
      (c ? '<span class="sc-conf ' + c[1] + '">' + esc(c[0]) + "</span>" : "") + "</div></div>";
    if (s.nt) h += '<p class="sc-n" dir="auto" data-i18n-skip>' + esc(s.nt).replace(/\n/g, "<br>") + "</p>";
    var acts = [];
    if (u) acts.push('<a href="' + esc(u) + '" target="_blank" rel="noopener">Open the ' + (d && isImg(d, u) ? "scan" : "file") + "</a>");
    if (ed) acts.push('<button type="button" class="lnk" data-srcedit="' + esc(s.id) + '">Edit</button>', '<button type="button" class="lnk" data-srcdel="' + esc(s.id) + '">Remove</button>');
    return h + (acts.length ? '<div class="sc-a">' + acts.join("") + "</div>" : "") + "</div>";
  }
  var D = null; // { id, f }
  function openList(id, f, focus) {
    var p = F.P.get(id); if (!real(p)) return;
    D = { id: id, f: f };
    var a = f ? forFact(p, f) : list(p), ed = canEdit(id), may = ed && plusOn();
    var val = f && f !== "o" && f !== "mr" ? (f === "n" ? F.label(p) : p[f]) : "";
    var h = "<h2>Sources" + (f ? ": " + esc(FACTS[f]) : "") + '</h2><p class="gv-for" data-i18n-skip>' + esc(F.label(p)) + (val ? " · " + esc(val) : "") + "</p>";
    h += a.length ? a.map(function (s) { return (f ? "" : '<p class="sc-f">' + esc(factName(s)) + "</p>") + cardHTML(p, s, may); }).join("") : '<p class="gv-help">No source yet for this fact.</p>';
    h += '<div class="acts">' + (may ? '<button class="btn pri" type="button" data-srcadd="' + esc(id) + '" data-srcf="' + esc(f || "") + '">Add a source</button>' : "") + '<button class="btn" type="button" data-gclose="1">Close</button></div>';
    F.openG(h, true);
    if (focus) { var el = document.querySelector('.src-card[data-sid="' + focus + '"]'); if (el) el.scrollIntoView({ block: "center" }); }
  }

  /* ---------- the dialog: add or edit one source ---------- */
  var R = null; // { id, f, sid, file, del }
  function openForm(id, f, sid) {
    var p = F.P.get(id); if (!real(p) || !canEdit(id)) return;
    if (!plusOn()) { if (window.FRPlus) window.FRPlus.lock("sources"); return; }
    var s = sid ? list(p).find(function (x) { return x.id === sid; }) : null;
    if (!s && list(p).length >= MAX_SRC) { F.toast("That is the most sources for one person (" + MAX_SRC + ")."); return; }
    R = { id: id, f: s ? s.f : f || "b", sid: sid || "", file: null, del: false };
    var cur = s || { k: "birth", cf: "c" }, d = docOf(p, s);
    var opt = function (v, t, sel) { return '<option value="' + esc(v) + '"' + (sel ? " selected" : "") + ">" + esc(t) + "</option>"; };
    F.openG("<h2>" + (s ? "Edit this source" : "Add a source") + '</h2><p class="gv-for" data-i18n-skip>' + esc(F.label(p)) + "</p>" +
      '<form class="ed gv-form src-form" id="srcF" data-own="1" novalidate>' +
      '<label>What is it about?<select name="f">' + FORDER.map(function (k) { return opt(k, FACTS[k], k === R.f); }).join("") + "</select></label>" +
      '<label id="srcFl"' + (R.f === "o" ? "" : " hidden") + '>Which fact?<input type="text" name="fl" value="' + esc(cur.fl || "") + '" maxlength="60" placeholder="For example Occupation" autocomplete="off"></label>' +
      '<label>Where did it come from?<select name="k">' + KINDS.map(function (k) { return opt(k[0], k[1], k[0] === (cur.k || "other")); }).join("") + "</select></label>" +
      '<label>Title<input type="text" name="ti" value="' + esc(cur.ti || "") + '" maxlength="120" placeholder="For example Certificate of birth, or Aunt\'s memory" autocomplete="off"></label>' +
      '<label>Where to find it<input type="text" name="wh" value="' + esc(cur.wh || "") + '" maxlength="160" placeholder="Archive, book, page, web address, or who told you" autocomplete="off"></label>' +
      '<label>How sure are you?<select name="cf">' + ["c", "p", "s", "u"].map(function (k) { return opt(k, CONF[k][0], k === (cur.cf || "c")); }).join("") + "</select></label>" +
      '<label>Notes<textarea name="nt" rows="3" maxlength="1500" dir="auto" placeholder="What it says, or why it matters">' + esc(cur.nt || "") + "</textarea></label>" +
      '<div class="gv-phs"><span class="gv-lab">Scan or photo (optional)</span>' +
      (d ? '<p class="gv-help" id="srcHas">Attached: ' + esc(d.fn || "file") + ' <button type="button" class="lnk" id="srcRm">Remove it</button></p>' : "") +
      '<input type="file" id="srcFile" accept="image/*,application/pdf" aria-label="Choose a scan or photo">' + F.spaceBar() + "</div>" +
      '<div class="err" id="srcErr"></div><div class="acts"><button class="btn pri" type="submit" id="srcSave">Save</button><button class="btn" type="button" data-srcback="1">Cancel</button></div></form>', true);
  }
  function err(t) { var e = $("srcErr"); if (e) e.textContent = t || ""; }
  function shrink(file, side, q) {
    return new Promise(function (ok, bad) {
      var im = new Image(), u = URL.createObjectURL(file);
      im.onload = function () {
        var k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); c.toBlob(function (b) { b ? ok(b) : bad(new Error("img")); }, "image/jpeg", q);
      };
      im.onerror = function () { URL.revokeObjectURL(u); bad(new Error("img")); };
      im.src = u;
    });
  }
  var isPdf = function (f) { return /pdf/i.test(f.type || "") || /\.pdf$/i.test(f.name || ""); };
  async function fileDoc(file, title) {
    var sp = F.fileSpace(), id = "D" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), doc = { id: id, t: title, sr: 1 };
    var pdf = isPdf(file), blob, name = (file.name || "source").replace(/\.[^.]+$/, "") + (pdf ? ".pdf" : ".jpg");
    if (sp) {
      blob = pdf ? file : await shrink(file, 2000, 0.84).catch(function () { throw new Error("That file is not a picture or a PDF."); });
      if (blob.size > sp.max) throw new Error("That file is too big to keep (the limit is " + F.mbTxt(sp.max) + " for each file).");
      if (sp.used + blob.size > sp.cap) throw new Error("There isn't enough space left (" + F.mbTxt(sp.used) + " of " + F.mbTxt(sp.cap) + " used). Remove a file you don't need first.");
      var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": pdf ? "application/pdf" : "image/jpeg", "x-file-name": encodeURIComponent(name) }, body: blob });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error === "quota" ? "There isn't enough space left. Remove a file you don't need first." : j.error === "need_name" ? "Reload the page and give your name first." : "The file did not upload. Check your connection and try again.");
      doc.fk = j.id; doc.fs = j.size; doc.ft = j.type; doc.fn = name; if (j.used != null) sp.used = j.used;
    } else {
      if (pdf) throw new Error("PDFs need an account. Make one to keep them, or attach a picture.");
      var side = 1400, b2 = await shrink(file, side, 0.8);
      for (var t = 0; b2.size > LOCAL_KB * 1024 && t < 5; t++) { side = Math.round(side * 0.75); b2 = await shrink(file, side, 0.72); }
      if (b2.size > LOCAL_KB * 1024) throw new Error("That picture is too big to keep here. Make an account to keep scans.");
      doc.fd = await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(""); }; fr.readAsDataURL(b2); });
      doc.fn = name; doc.ft = "image/jpeg";
    }
    return doc;
  }
  // a removed scan stops counting against the space at once (the server forgets it after 30 days), like the page's own Remove
  function dropDoc(p, d) {
    if (!d) return;
    p.docs = (p.docs || []).filter(function (x) { return x.id !== d.id; });
    if (!p.docs.length) delete p.docs;
    var sp = F.fileSpace();
    if (sp && d.fk && !F.state.people.some(function (q) { return (q.docs || []).some(function (x) { return x.fk === d.fk; }); })) sp.used = Math.max(0, sp.used - (+d.fs || 0));
  }
  function today() { var d = new Date(), m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; return d.getDate() + " " + m[d.getMonth()] + " " + d.getFullYear(); }
  async function save(form) {
    if (!R) return;
    var id = R.id, p = F.P.get(id); if (!real(p)) return;
    var v = function (n) { return (form.elements[n] && form.elements[n].value || "").trim(); };
    var f = v("f"), k = v("k"), cf = v("cf"), ti = v("ti"), btn = $("srcSave");
    if (!FACTS[f]) f = "b";
    if (f === "o" && !v("fl")) { err("Say which fact this is about."); return; }
    var file = $("srcFile") && $("srcFile").files && $("srcFile").files[0], doc = null;
    if (!ti && !file && !v("wh") && !v("nt") && k !== "told") { err("Give it a title, a place to find it, a note or a scan."); return; }
    if (file) {
      btn.disabled = true; btn.textContent = "Uploading…";
      try { doc = await fileDoc(file, ti || kindName(k)); }
      catch (x) { btn.disabled = false; btn.textContent = "Save"; err(x.message); return; }
    }
    if (!R || R.id !== id) return;
    var before = F.snapshot(), a = list(p).slice(), cur = R.sid ? a.find(function (x) { return x.id === R.sid; }) : null;
    var s = cur || { id: "S" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), at: today() };
    s.f = f; if (f === "o") s.fl = v("fl").slice(0, 60); else delete s.fl;
    s.k = KINDS.some(function (x) { return x[0] === k; }) ? k : "other"; s.cf = CONF[cf] ? cf : "c";
    if (ti) s.ti = ti.slice(0, 120); else delete s.ti;
    if (v("wh")) s.wh = v("wh").slice(0, 160); else delete s.wh;
    if (v("nt")) s.nt = v("nt").slice(0, 1500); else delete s.nt;
    if (doc) { var old = docOf(p, s); if (old) dropDoc(p, old); p.docs = (p.docs || []).concat([doc]); s.dk = doc.id; }
    else if (R.del && s.dk) { dropDoc(p, docOf(p, s)); delete s.dk; }
    if (!cur) a.push(s);
    p.src = a;
    var msg = F.label(p) + ": " + (cur ? "source changed" : "source added");
    R = null; F.closeG();
    F.commit(msg, before);
    F.showPane(); F.openDrawer(id);
    openList(id, D && D.f ? f : "", s.id);
  }
  function remove(id, sid) {
    var p = F.P.get(id); if (!real(p) || !canEdit(id)) return;
    var s = list(p).find(function (x) { return x.id === sid; }); if (!s) return;
    var before = F.snapshot();
    if (s.dk) dropDoc(p, docOf(p, s));
    p.src = list(p).filter(function (x) { return x.id !== sid; });
    if (!p.src.length) delete p.src;
    F.commit(F.label(p) + ": source removed", before);
    F.showPane(); F.openDrawer(id);
    openList(id, D && D.f ? D.f : "");
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target, b; if (!t || !t.closest) return;
    if ((b = t.closest("[data-srclock]"))) { e.preventDefault(); e.stopPropagation(); if (window.FRPlus) window.FRPlus.lock("sources"); return; }
    if ((b = t.closest(".srcpill, .src-row"))) {
      e.preventDefault(); e.stopPropagation();
      var id = b.dataset.srcp, f = b.dataset.srcf;
      if (b.classList.contains("add")) openForm(id, f); else openList(id, b.classList.contains("src-row") ? "" : f, b.dataset.srcs);
      return;
    }
    if ((b = t.closest("[data-srcadd]"))) { e.preventDefault(); openForm(b.dataset.srcadd, b.dataset.srcf || (D && D.f) || "b"); return; }
    if ((b = t.closest("[data-srcedit]"))) { e.preventDefault(); if (D) openForm(D.id, D.f, b.dataset.srcedit); return; }
    if ((b = t.closest("[data-srcdel]"))) { e.preventDefault(); if (D) remove(D.id, b.dataset.srcdel); return; }
    if (t.closest("[data-srcback]")) { e.preventDefault(); var d0 = R; R = null; if (D) openList(D.id, D.f); else F.closeG(); return; }
    if (t.closest("#srcRm")) { e.preventDefault(); if (R) R.del = true; var h = $("srcHas"); if (h) h.remove(); return; }
    if (t.closest("[data-gclose]") || t.closest("#gX")) { R = null; }
  }, true);
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.closest || !t.closest("#srcF")) return;
    if (t.name === "f") { var l = $("srcFl"); if (l) l.hidden = t.value !== "o"; }
    if (t.name === "k") { var ti = t.form.elements.ti; if (ti && !ti.value && t.value !== "other") ti.placeholder = kindName(t.value); }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f || f.id !== "srcF") return;
    e.preventDefault(); e.stopImmediatePropagation(); save(f);
  }, true);
  if ($("gmodal")) new MutationObserver(function () { if ($("gmodal") && !$("gmodal").classList.contains("open")) { R = null; } }).observe($("gmodal"), { attributes: true, attributeFilter: ["class"] });

  window.__frSrc = { open: openList, count: function (p) { return list(p).length; } };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.textContent = [
    ".srcrow{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 4px}.srcname{margin:-4px 0 12px}",
    "form.ed[data-auto]>label>.srcrow{grid-column:2;margin:-2px 0 6px 8px}",
    ".srcin{display:inline-flex;margin-left:8px;vertical-align:middle}",
    ".srcpill{display:inline-flex;align-items:center;gap:5px;width:auto;height:24px;min-height:24px;margin:0;padding:0 9px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--mute);font:500 11.5px Inter,system-ui,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:none}",
    ".srcpill svg{width:12px;height:12px;flex:none}",
    ".srcpill.has{color:var(--fern);border-color:color-mix(in srgb,var(--fern) 40%,var(--line));background:color-mix(in srgb,var(--fern) 8%,var(--bg))}",
    ".srcpill.add{border-style:dashed;background:none;opacity:.8}.srcpill:hover{opacity:1;border-color:var(--fern);color:var(--fern)}",
    "html.fr-ro .rel.docs.src-sec{display:block!important}",
    ".src-sec h3{display:flex;justify-content:space-between}",
    ".src-sec .src-row{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;min-height:40px;margin:0;padding:4px 0;border:0;border-bottom:1px solid var(--line);border-radius:0;background:none;color:var(--ink);text-align:left;cursor:pointer}",
    ".src-sec .src-row .t{font:15px 'Source Serif 4',Georgia,serif;min-width:0;overflow-wrap:anywhere}.src-sec .src-row small{flex:none;color:var(--mute);font:12px Inter,system-ui,sans-serif}",
    ".src-sec .src-row:hover{background:var(--panel)}",
    ".src-sec .lnk.add{width:auto;height:auto;min-height:0;margin:8px 0 0;padding:0;border:0;background:none;box-shadow:none;color:var(--fern);font:600 13.5px/1.4 Inter,system-ui,sans-serif;cursor:pointer}",
    ".src-sec .lnk.add.src-lock{color:var(--mute);opacity:.6}",
    ".src-card{border:1px solid var(--line);border-radius:10px;background:var(--card);padding:12px;margin:0 0 10px}",
    ".src-card .sc-r{display:flex;gap:12px}.src-card .srcth{flex:none;display:flex;align-items:center;justify-content:center;width:64px;height:80px;border:1px solid var(--frame);border-radius:5px;overflow:hidden;background:var(--paper);color:var(--mute)}",
    ".src-card .srcth img{width:100%;height:100%;object-fit:cover}.src-card .srcth svg{width:26px;height:26px}",
    ".src-card .sc-t{font:600 15px 'Source Serif 4',Georgia,serif;margin:0;overflow-wrap:anywhere}.src-card .sc-m{color:var(--mute);font-size:12.5px;margin:2px 0 6px;overflow-wrap:anywhere}",
    ".src-card .sc-conf{display:inline-block;font:500 11.5px Inter,system-ui,sans-serif;padding:2px 8px;border-radius:999px}",
    ".src-card .sc-conf.c{background:color-mix(in srgb,var(--fern) 14%,transparent);color:var(--fern)}.src-card .sc-conf.p{background:color-mix(in srgb,var(--zochre) 16%,transparent);color:var(--zochre)}",
    ".src-card .sc-conf.s{background:var(--panel);color:var(--mute);border:1px solid var(--line)}",
    ".src-card .sc-n{font-size:13px;line-height:1.5;margin:8px 0 0;padding-top:8px;border-top:1px dashed var(--line);overflow-wrap:anywhere}",
    ".src-card .sc-a{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:8px;font-size:12.5px}",
    ".src-card .sc-a a,.src-card .sc-a .lnk{width:auto;height:auto;min-height:0;margin:0;padding:0;border:0;background:none;box-shadow:none;color:var(--fern);font:500 12.5px Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer}",
    ".src-card .sc-a a:hover,.src-card .sc-a .lnk:hover{text-decoration:underline}",
    ".sc-f{margin:12px 0 4px;color:var(--mute);font-size:12px;font-weight:600}",
    ".src-form select,.src-form textarea{width:100%}.src-form [hidden]{display:none!important}",
    ".src-form .gv-help .lnk{width:auto;height:auto;min-height:0;margin:0 0 0 6px;padding:0;border:0;background:none;color:var(--fern);font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer}"
  ].join("\n");
  document.head.appendChild(css);
})();
