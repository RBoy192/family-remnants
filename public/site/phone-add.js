/* Phone adding add-ons (loaded by siteTag in src/worker.js after phone-nav.js; styles at the end of phone.css).
 * Runs only at max-width 900px and does nothing on wider screens.
 *  - Quick add: the Add button (and the round + on a card) opens a short sheet: a name, how they are related, and nothing else.
 *    Birth year is optional; "More details" goes to the full form. It fills in and submits the page's own add form, so every rule
 *    of the real form (links, families, permissions, undo, saving) stays in one place.
 *  - Contacts: on phones whose browser has the Contact Picker (Chrome on Android) one tap fills the name (and keeps email / phone).
 *  - Photo: take or choose a picture; after the person is added the picture is attached through the page's own "Add a story or document" box.
 *  - Say it: "Add Sara, my aunt, born 1960" fills the sheet. Uses the browser's own speech service (Chrome, Safari) where there is one,
 *    nothing is sent by this site, and the button is simply not shown where the browser has none.
 *  - Drafts: half-filled forms (this sheet, add and edit forms, the story box) are kept on this phone for a week and come back
 *    when the same form is opened again; a small "Continue" chip offers to open the last unfinished one after a restart.
 * Drafts only live in this browser's localStorage. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frQuickAdd || !window.matchMedia) return;
  var mq = window.matchMedia("(max-width:900px)");
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var SITE = window.__SITE || {};
  var viewOnly = SITE.mode === "view";
  var RM = window.matchMedia("(prefers-reduced-motion:reduce)");
  var SV = function (d, w) { return '<svg width="' + (w || 20) + '" height="' + (w || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var IC = {
    mic: SV('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    contact: SV('<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="2.6"/><path d="M7.5 17c.6-2 2.2-3 4.5-3s3.9 1 4.5 3"/>'),
    cam: SV('<path d="M4 8h3l1.6-2.5h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>'),
    close: SV('<path d="M6 6l12 12M18 6L6 18"/>', 18),
    chev: SV('<path d="M9 6l6 6-6 6"/>', 16)
  };
  var DK = "family-archive-phone-drafts-v1", WEEK = 7 * 864e5;
  function on() { return mq.matches; }
  function real(id) { var p = F.P.get(id); return p && !p.u && !p.c ? p : null; }
  function target() { var id = F.ui && F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : (F.ui && F.ui.root); return id && F.P.has(id) ? id : null; }
  function toast(m) { try { F.toast(m); } catch (e) {} }
  function buzz(p) { try { if (navigator.vibrate && !RM.matches && on()) navigator.vibrate(p); } catch (e) {} }
  function firstName(p) { return F.givenOf ? F.givenOf(p) : F.label(p).split(" ")[0]; }

  /* ---------------- drafts (localStorage) ---------------- */
  function drafts() { try { var d = JSON.parse(localStorage.getItem(DK) || "{}"); return d && typeof d === "object" ? d : {}; } catch (e) { return {}; } }
  function saveDrafts(d) { try { if (Object.keys(d).length) localStorage.setItem(DK, JSON.stringify(d)); else localStorage.removeItem(DK); } catch (e) {} }
  function getDraft(k) { var d = drafts(), x = d[k]; if (!x) return null; if (Date.now() - x.t > WEEK) { delete d[k]; saveDrafts(d); return null; } return x; }
  function putDraft(k, v) { var d = drafts(); d[k] = Object.assign({ t: Date.now() }, v); saveDrafts(d); }
  function dropDraft(k) { var d = drafts(); if (k in d) { delete d[k]; saveDrafts(d); } }

  /* ---------------- reading "Add Sara, my aunt, born 1960" ---------------- */
  /* word -> how to add. via: who the new person is added next to (first parent / child / brother or sister of the chosen person) */
  var REL = [
    ["grandfather|grandpa|granddad|grandad|granpa", { via: "parent", role: "parent", sub: "f", say: "grandfather" }],
    ["grandmother|grandma|granny|grandmom|grandmum|nana|nanna", { via: "parent", role: "parent", sub: "m", say: "grandmother" }],
    ["grandson", { via: "child", role: "child", sub: "M", say: "grandson" }],
    ["granddaughter", { via: "child", role: "child", sub: "F", say: "granddaughter" }],
    ["grandchild|grandkid", { via: "child", role: "child", sub: "M", say: "grandchild" }],
    ["aunt|auntie|aunty", { via: "parent", role: "sibling", sub: "F", say: "aunt" }],
    ["uncle", { via: "parent", role: "sibling", sub: "M", say: "uncle" }],
    ["niece", { via: "sibling", role: "child", sub: "F", say: "niece" }],
    ["nephew", { via: "sibling", role: "child", sub: "M", say: "nephew" }],
    ["father|dad|daddy|papa", { role: "parent", sub: "f", say: "father" }],
    ["mother|mom|mum|mama|mummy|mommy", { role: "parent", sub: "m", say: "mother" }],
    ["parent", { role: "parent", sub: "", say: "parent" }],
    ["brother|bro", { role: "sibling", sub: "M", say: "brother" }],
    ["sister|sis", { role: "sibling", sub: "F", say: "sister" }],
    ["sibling", { role: "sibling", sub: "M", say: "sibling" }],
    ["wife", { role: "spouse", sub: "F", say: "wife" }],
    ["husband", { role: "spouse", sub: "M", say: "husband" }],
    ["spouse|partner|fiance|fiancee|fiancé|fiancée", { role: "spouse", sub: "", say: "partner" }],
    ["son", { role: "child", sub: "M", say: "son" }],
    ["daughter", { role: "child", sub: "F", say: "daughter" }],
    ["child|kid|baby", { role: "child", sub: "M", say: "child" }],
    ["cousin", { role: "", say: "cousin", unsupported: 1 }]
  ].map(function (r) { return [new RegExp("(?:^|[\\s,])(?:(?:who(?:'s| is)|he(?:'s| is)|she(?:'s| is)|as|is|are|be|and|was)\\s+)?(?:(?:my|his|her|their|the|our|a|an)\\s+)?(?:half[- ]|step[- ]|step)?(" + r[0] + ")(?![\\p{L}])", "iu"), r[1]]; });
  function titleCase(s) { return s.replace(/(^|[\s'’-])(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); }); }
  function parse(text) {
    var t = String(text || "").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, ""), out = { name: "", year: "", rel: null, heard: t };
    if (!t) return out;
    t = t.replace(/^(?:please\s+)?(?:add|create|new|put in|include|enter)\s+(?:a\s+|an\s+|new\s+|person\s+|relative\s+|member\s+|someone\s+|named\s+|called\s+)*/i, "");
    var ym = /(?:\b(?:born|birth|b\.)\s*(?:in|on|year)?\s*(?:[\p{L}]+\s+\d{1,2},?\s+)?|\bin\s+)(1[5-9]\d\d|20\d\d)\b/iu.exec(t) || /\b(1[5-9]\d\d|20\d\d)\b/.exec(t);
    if (ym) { out.year = ym[1]; t = (t.slice(0, ym.index) + " " + t.slice(ym.index + ym[0].length)).replace(/\s+/g, " "); }
    var best = null;
    REL.forEach(function (r) { var m = r[0].exec(" " + t); if (m && (!best || m.index < best.m.index)) best = { m: m, r: r[1] }; });
    if (best) {
      out.rel = best.r;
      t = (" " + t).slice(0, best.m.index) + " " + (" " + t).slice(best.m.index + best.m[0].length);
    }
    t = t.replace(/\b(?:born|who|is|he's|she's|and|was|my|a)\s*$/i, "").replace(/^\s*(?:and|is|,)\s*/i, "");
    var name = t.split(",")[0].replace(/\b(?:who|is|he's|she's|was|born|my|his|her|their)\s*$/i, "").replace(/\s+/g, " ").trim();
    if (!name && t.indexOf(",") >= 0) name = t.split(",").map(function (x) { return x.trim(); }).filter(Boolean)[0] || "";
    name = name.replace(/^(?:my|the)\s+/i, "");
    if (name && name === name.toLowerCase()) name = titleCase(name);
    out.name = name;
    return out;
  }

  /* ---------------- the quick add sheet ---------------- */
  var qa = null, rec = null;
  var ROLES = [["parent", "Parent"], ["sibling", "Sibling"], ["spouse", "Partner"], ["child", "Child"]];
  function subOpts(role, anchor) {
    var c = F.P.get(anchor) || {};
    if (role === "parent") return [["f", "Father", !!c.f], ["m", "Mother", !!c.m]];
    if (role === "sibling") return [["M", "Brother"], ["F", "Sister"]];
    if (role === "spouse") return [["F", "Wife"], ["M", "Husband"], ["", "Partner"]];
    return [["M", "Son"], ["F", "Daughter"]];
  }
  function defaultSub(role, anchor) {
    var o = subOpts(role, anchor);
    if (role === "spouse") { var c = F.P.get(anchor) || {}; return c.s === "F" ? "M" : c.s === "M" ? "F" : ""; }
    var free = o.filter(function (x) { return !x[2]; }); return (free[0] || o[0])[0];
  }
  function qaKey() { return "qa"; }
  function qaSave() {
    if (!qa) return;
    if (!qa.name && !qa.year) { dropDraft(qaKey()); return; }
    putDraft(qaKey(), { kind: "qa", anchor: qa.anchor, role: qa.role, sub: qa.sub, name: qa.name, year: qa.year, via: qa.via || "" });
  }
  function openQA(id) {
    if (viewOnly || !on()) return;
    id = id || target(); if (!id || !real(id)) return;
    closeQA(true); var dr = getDraft(qaKey()), restored = false;
    qa = { anchor: id, role: "child", sub: "M", name: "", year: "", photo: null, contact: null, via: "", note: "", mode: "form" };
    if (dr && dr.name && F.P.has(dr.anchor)) { qa.anchor = dr.anchor; qa.role = dr.role; qa.sub = dr.sub; qa.name = dr.name; qa.year = dr.year || ""; qa.via = dr.via || ""; restored = true; }
    else qa.sub = defaultSub(qa.role, qa.anchor);
    qa.restored = restored;
    var sc = document.createElement("div"); sc.id = "ptQAScrim"; sc.className = "pt-scrim"; sc.addEventListener("click", function () { closeQA(); });
    var s = document.createElement("div"); s.id = "ptQA"; s.className = "pt-sheet pt-qa"; s.setAttribute("role", "dialog"); s.setAttribute("aria-label", T("Add a relative"));
    document.body.appendChild(sc); document.body.appendChild(s);
    paintQA();
    setTimeout(function () { var n = $("qaN"); if (n && !n.value) n.focus(); }, 260);
  }
  function closeQA(quiet) {
    stopListen();
    var s = $("ptQA"); if (s) s.remove(); var sc = $("ptQAScrim"); if (sc) sc.remove();
    if (qa && !quiet) qaSave();
    qa = null;
  }
  function anchorName() { var p = F.P.get(qa.anchor); return p ? F.label(p) : ""; }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var hasContacts = !!(navigator.contacts && navigator.contacts.select);
  function paintQA() {
    var s = $("ptQA"); if (!s || !qa) return;
    if (qa.mode === "who") { paintWho(s); return; }
    var subs = subOpts(qa.role, qa.anchor);
    var rolesH = ROLES.map(function (r) { return '<button type="button" role="radio" aria-checked="' + (qa.role === r[0]) + '" data-qr="' + r[0] + '" class="' + (qa.role === r[0] ? "on" : "") + '">' + esc(T(r[1])) + "</button>"; }).join("");
    var subsH = subs.map(function (o) { var dis = o[2] ? " disabled" : ""; return '<button type="button" role="radio" aria-checked="' + (qa.sub === o[0]) + '" data-qs="' + esc(o[0]) + '" class="' + (qa.sub === o[0] ? "on" : "") + '"' + dis + ">" + esc(T(o[1])) + "</button>"; }).join("");
    var src = (SR ? '<button type="button" data-qsrc="say" class="' + (qa.listening ? "on" : "") + '">' + IC.mic + "<span>" + esc(T(qa.listening ? "Listening…" : "Say it")) + "</span></button>" : "")
      + (hasContacts ? '<button type="button" data-qsrc="contact">' + IC.contact + "<span>" + esc(T("Contacts")) + "</span></button>" : "")
      + '<button type="button" data-qsrc="photo" class="' + (qa.photo ? "on" : "") + '">' + IC.cam + "<span>" + esc(T(qa.photo ? "Photo ready" : "Photo")) + "</span></button>";
    var allParents = qa.role === "parent" && subs.every(function (o) { return o[2]; });
    s.innerHTML = '<div class="pt-grab" aria-hidden="true"></div><div class="pt-head"><b>' + esc(T("Add a relative")) + '</b><button type="button" class="pt-x" data-qx aria-label="' + esc(T("Close")) + '">' + IC.close + "</button></div>"
      + '<div class="qa-body">'
      + '<button type="button" class="qa-who" data-qwho><span>' + esc(T("Adding to")) + '</span><b data-i18n-skip>' + esc(anchorName()) + "</b>" + IC.chev + "</button>"
      + (qa.via ? '<p class="qa-via" data-i18n-skip>' + esc(qa.via) + "</p>" : "")
      + '<div class="qa-src">' + src + "</div>"
      + (qa.heard ? '<p class="qa-via" data-i18n-skip>“' + esc(qa.heard) + "”</p>" : "")
      + '<label class="qa-l"><span>' + esc(T("Name")) + '</span><input id="qaN" type="text" autocomplete="off" autocapitalize="words" autocorrect="off" enterkeyhint="done" value="' + esc(qa.name) + '"></label>'
      + '<div class="qa-l"><span>' + esc(T("How are they related?")) + '</span><div class="qa-seg" role="radiogroup">' + rolesH + "</div></div>"
      + '<div class="qa-seg sub" role="radiogroup">' + subsH + "</div>"
      + (allParents ? '<p class="qa-err" role="alert">' + esc(T("Both parents are already in the tree.")) + "</p>" : "")
      + '<details class="qa-fold"' + (qa.year ? " open" : "") + "><summary>" + esc(T("More details")) + '</summary><label class="qa-l"><span>' + esc(T("Birth year (optional)")) + '</span><input id="qaB" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="' + esc(T("Optional")) + '" value="' + esc(qa.year) + '"></label></details>'
      + (qa.photo ? '<div class="qa-ph"><img alt="" src="' + esc(qa.photoUrl) + '"><span>' + esc(T("This photo is attached after they are added.")) + '</span><button type="button" data-qrmph aria-label="' + esc(T("Remove")) + '">' + IC.close + "</button></div>" : "")
      + (qa.restored ? '<p class="qa-via">' + esc(T("Draft restored")) + ' · <button type="button" class="qa-lnk" data-qfresh>' + esc(T("Start over")) + "</button></p>" : "")
      + '<p class="qa-err" id="qaE" role="alert"></p></div>'
      + '<div class="qa-acts"><button type="button" class="btn pri" data-qgo>' + esc(T("Add")) + '</button><button type="button" class="btn" data-qmore>' + esc(T("Full form")) + "</button></div>"
      + '<input type="file" id="qaF" accept="image/*" capture="environment" hidden>';
  }
  function paintWho(s) {
    s.innerHTML = '<div class="pt-grab" aria-hidden="true"></div><div class="pt-head"><b>' + esc(T("Adding to")) + '</b><button type="button" class="pt-x" data-qback aria-label="' + esc(T("Back")) + '">' + IC.close + "</button></div>"
      + '<input type="search" class="pt-q" id="qaQ" placeholder="' + esc(T("Search by name")) + '" aria-label="' + esc(T("Search people")) + '" autocomplete="off" autocapitalize="off" enterkeyhint="search"><div class="pt-list" id="qaList"></div>';
    var list = function () {
      var q = ($("qaQ") || {}).value || "", arr = [];
      try { arr = F.findPeople(q.trim()) || []; } catch (e) {}
      arr = arr.filter(function (p) { return p && !p.u && !p.c; }).sort(function (a, b) { return F.label(a).localeCompare(F.label(b)); }).slice(0, 120);
      $("qaList").innerHTML = arr.length ? arr.map(function (p) { var m = /(\d{4})/.exec(String(p.b || "")); return '<button type="button" data-qa-id="' + esc(p.id) + '"><span class="pt-av" aria-hidden="true">' + esc(F.label(p).split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase()) + '</span><span class="pt-nm" data-i18n-skip>' + esc(F.label(p)) + "</span>" + (m ? "<small data-i18n-skip>" + m[1] + "</small>" : "") + "</button>"; }).join("") : '<p class="pt-none">' + esc(T("No one found")) + "</p>";
    };
    $("qaQ").addEventListener("input", list); list();
  }
  function setRole(r) { qa.role = r; qa.sub = defaultSub(r, qa.anchor); qa.via = ""; }
  document.addEventListener("click", function (e) {
    var t = e.target; if (!qa || !t.closest) return;
    var s = $("ptQA"); if (!s || !s.contains(t)) return;
    var b;
    if (t.closest("[data-qx]")) { closeQA(); return; }
    if ((b = t.closest("[data-qr]"))) { readInputs(); setRole(b.dataset.qr); paintQA(); return; }
    if ((b = t.closest("[data-qs]")) && !b.disabled) { readInputs(); qa.sub = b.dataset.qs; paintQA(); return; }
    if (t.closest("[data-qwho]")) { readInputs(); qa.mode = "who"; paintQA(); setTimeout(function () { var q = $("qaQ"); if (q) q.focus(); }, 60); return; }
    if (t.closest("[data-qback]")) { qa.mode = "form"; paintQA(); return; }
    if ((b = t.closest("[data-qa-id]"))) { qa.anchor = b.dataset.qaId; qa.baseAnchor = null; qa.mode = "form"; qa.via = ""; qa.sub = defaultSub(qa.role, qa.anchor); paintQA(); return; }
    if (t.closest("[data-qfresh]")) { dropDraft(qaKey()); qa.name = ""; qa.year = ""; qa.restored = false; qa.via = ""; paintQA(); return; }
    if (t.closest("[data-qrmph]")) { clearPhoto(); paintQA(); return; }
    if ((b = t.closest("[data-qsrc]"))) { readInputs(); var k = b.dataset.qsrc; if (k === "say") listen(); else if (k === "contact") pickContact(); else if ($("qaF")) $("qaF").click(); return; }
    if (t.closest("[data-qmore]")) { var a = qa.anchor; closeQA(); setTimeout(function () { if (window.__frAddFull) window.__frAddFull(a); }, 60); return; }
    if (t.closest("[data-qgo]")) { submitQA(); return; }
  });
  document.addEventListener("input", function (e) { if (qa && e.target && (e.target.id === "qaN" || e.target.id === "qaB")) { readInputs(); qaSave(); var er = $("qaE"); if (er) er.textContent = ""; } });
  document.addEventListener("keydown", function (e) { if (qa && e.key === "Enter" && e.target && (e.target.id === "qaN" || e.target.id === "qaB")) { e.preventDefault(); submitQA(); } });
  document.addEventListener("change", function (e) {
    if (!qa || !e.target || e.target.id !== "qaF") return;
    var f = e.target.files && e.target.files[0]; if (!f) return;
    clearPhoto(); qa.photo = f; qa.photoUrl = URL.createObjectURL(f); paintQA();
  });
  function clearPhoto() { if (qa && qa.photoUrl) { try { URL.revokeObjectURL(qa.photoUrl); } catch (e) {} } if (qa) { qa.photo = null; qa.photoUrl = ""; } }
  function readInputs() { if (!qa) return; var n = $("qaN"), b = $("qaB"); if (n) qa.name = n.value; if (b) qa.year = b.value.replace(/\D/g, "").slice(0, 4); }

  /* ---- say it ---- */
  function stopListen() { if (rec) { try { rec.abort(); } catch (e) {} rec = null; } if (qa) qa.listening = false; }
  function listen() {
    if (!SR || !qa) return;
    if (qa.listening) { stopListen(); paintQA(); return; }
    try {
      rec = new SR(); rec.lang = navigator.language || "en-US";
      rec.interimResults = false; rec.maxAlternatives = 1; rec.continuous = false;
      rec.onresult = function (ev) { var tx = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript; if (tx) applyVoice(tx); };
      rec.onerror = function (ev) { if (qa) { qa.listening = false; var m = ev && ev.error === "not-allowed" ? "Microphone is turned off for this site." : ev && ev.error === "no-speech" ? "Nothing heard. Try again." : "Voice entry did not work. Type the name instead."; paintQA(); var er = $("qaE"); if (er) er.textContent = T(m); } };
      rec.onend = function () { rec = null; if (qa && qa.listening) { qa.listening = false; paintQA(); } };
      qa.listening = true; paintQA(); rec.start(); buzz(10);
    } catch (e) { qa.listening = false; paintQA(); var er = $("qaE"); if (er) er.textContent = T("Voice entry did not work. Type the name instead."); }
  }
  function applyVoice(text) {
    if (!qa) return;
    qa.listening = false; var r = parse(text); qa.heard = r.heard; qa.via = "";
    if (r.name) qa.name = r.name; if (r.year) qa.year = r.year;
    if (r.rel) {
      if (r.rel.unsupported) { qa.via = T("Cousins are added through their parents. Pick a parent first."); }
      else {
        var base = qa.baseAnchor || qa.anchor; qa.baseAnchor = base;
        var anchor = base, p = F.P.get(base);
        if (r.rel.via) {
          var list = r.rel.via === "parent" ? F.parents(base) : r.rel.via === "child" ? F.children(base) : F.siblings(base);
          list = list.filter(real);
          if (!list.length) { qa.via = T(r.rel.via === "parent" ? "Add a parent first, then add them." : r.rel.via === "child" ? "Add a child first, then add them." : "Add a brother or sister first, then add them."); paintQA(); return; }
          anchor = list[0]; qa.via = T(r.rel.say.charAt(0).toUpperCase() + r.rel.say.slice(1)) + " · " + firstName(p) + " › " + firstName(F.P.get(anchor));
        }
        qa.anchor = anchor; qa.role = r.rel.role; qa.sub = r.rel.sub;
        if (qa.role === "parent") { var so = subOpts("parent", anchor), pick = so.filter(function (o) { return o[0] === qa.sub && !o[2]; })[0]; if (!pick) qa.sub = defaultSub("parent", anchor); }
      }
    }
    qaSave(); paintQA(); buzz([10, 40, 10]);
  }

  /* ---- contacts ---- */
  function pickContact() {
    if (!hasContacts) return;
    var props = ["name", "email", "tel"];
    Promise.resolve(navigator.contacts.getProperties ? navigator.contacts.getProperties() : props).then(function (ok) { props = props.filter(function (p) { return ok.indexOf(p) >= 0; }); if (!props.length) props = ["name"]; return navigator.contacts.select(props, { multiple: false }); }).then(function (list) {
      if (!list || !list[0] || !qa) return; var c = list[0];
      var nm = (c.name && c.name[0]) || "", em = (c.email && c.email[0]) || "", tel = (c.tel && c.tel[0]) || "";
      if (nm) qa.name = nm; qa.contact = em || tel ? { em: em, ph: tel } : null; qaSave(); paintQA();
    }, function () {});
  }

  /* ---- add ---- */
  function waitFor(fn, ms, then) { var t0 = Date.now(); (function go() { var v = fn(); if (v) return then(v); if (Date.now() - t0 > ms) return then(null); setTimeout(go, 40); })(); }
  function submitQA() {
    readInputs();
    var er = $("qaE"), name = (qa.name || "").trim();
    if (!name) { if (er) er.textContent = T("Type a name first."); var n = $("qaN"); if (n) n.focus(); return; }
    var subs = subOpts(qa.role, qa.anchor);
    if (qa.role === "parent" && subs.every(function (o) { return o[2]; })) { if (er) er.textContent = T("Both parents are already in the tree."); return; }
    var a = qa.anchor, role = qa.role, sub = qa.sub, year = qa.year, photo = qa.photo, contact = qa.contact;
    closeQA(true); dropDraft(qaKey());
    addRel(a, role, sub, name, year, photo, contact);
  }
  /* the one place that adds someone: opens the page's own add form for the chosen person, fills it in and submits it (also used by the desktop Add person dialog, addperson.js) */
  function addRel(a, role, sub, name, year, photo, contact) {
    var count = F.state.people.length;
    if (F.ui.page !== "tree" && F.ui.page !== "fan") { var tb = document.querySelector('.side [data-page="tree"]'); if (tb) tb.click(); }
    F.openDrawer(a, "add", role);
    waitFor(function () { var f = document.querySelector('#dbody form[data-form="add"]'); return f && f.dataset.child === a ? f : null; }, 1500, function (f) {
      if (!f) { return; }
      var set = function (nm, v) { var el = f.querySelector('[name="' + nm + '"]'); if (!el) return false; if (el.tagName === "SELECT") { var has = [].some.call(el.options, function (o) { return o.value === v; }); if (!has) return false; } el.value = v; return true; };
      set("n", name);
      if (role === "parent") set("role", sub);
      else set("s", sub);
      if (year) set("b", year);
      f.dataset.done = "1"; buzz(14);
      f.requestSubmit();
      setTimeout(function () { afterAdd(name, count, photo, contact); }, 180);
    });
  }
  function afterAdd(name, count, photo, contact) {
    var ppl = F.state.people, np = null;
    for (var i = ppl.length - 1; i >= count && i >= 0; i--) if (ppl[i].n === name) { np = ppl[i]; break; }
    if (!np) return;
    if (contact && !F.roFor(np.id)) {
      var before = F.snapshot();
      if (contact.em) np.em = contact.em; if (contact.ph) np.ph = contact.ph;
      try { F.commit(T("Added contact details"), before, true); } catch (e) {}
    }
    if (photo) {
      var go = document.createElement("button"); go.type = "button"; go.dataset.story = np.id; go.hidden = true; document.body.appendChild(go); go.click(); go.remove();
      waitFor(function () { return $("storyF"); }, 1500, function (f) {
        if (!f) return;
        try { var dt = new DataTransfer(); dt.items.add(photo); var inp = f.querySelector('[name="f"]'); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); } catch (e) {}
        var ti = f.querySelector('[name="t"]'); if (ti && !ti.value) ti.value = T("Photo");
      });
    }
  }

  /* ---------------- drafts for the page's own forms ---------------- */
  function fkey(f) {
    if (!f || !f.matches || !f.matches("form.ed")) return null;
    if (f.id === "storyF") return "story:" + (f.dataset.id || "");
    if (f.dataset.auto) return null;
    if (f.dataset.form === "edit") return "edit:" + f.dataset.id;
    if (f.dataset.form === "add") return "add:" + f.dataset.child + ":" + f.dataset.role;
    return null;
  }
  function fields(f) { return [].filter.call(f.querySelectorAll("input,select,textarea"), function (el) { return el.name && !/^(hidden|file|password|submit|button)$/.test(el.type); }); }
  function fval(el) { return el.type === "checkbox" || el.type === "radio" ? (el.checked ? "1" : "") : el.value; }
  function fdef(el) { return el.type === "checkbox" || el.type === "radio" ? (el.defaultChecked ? "1" : "") : (el.tagName === "SELECT" ? ([].filter.call(el.options, function (o) { return o.defaultSelected; })[0] || el.options[0] || {}).value || "" : el.defaultValue); }
  function onEdit(e) {
    if (!on()) return; var f = e.target.closest && e.target.closest("form.ed"), k = fkey(f); if (!k || !f.dataset.ptd) return;
    var v = {}, o = {}, any = false;
    fields(f).forEach(function (el) { var cur = fval(el), def = fdef(el); if (el.type === "radio" && !el.checked) return; if (cur !== def) { v[el.name] = cur; o[el.name] = def; any = true; } });
    if (any) putDraft(k, { kind: "form", v: v, o: o, id: f.dataset.id || f.dataset.child || "", role: f.dataset.role || "", form: f.id === "storyF" ? "story" : f.dataset.form }); else dropDraft(k);
  }
  document.addEventListener("input", onEdit, true); document.addEventListener("change", onEdit, true);
  document.addEventListener("submit", function (e) { var k = fkey(e.target); if (k) dropDraft(k); }, true);
  document.addEventListener("click", function (e) { var c = e.target.closest && e.target.closest("[data-cancel]"); if (c && c.closest("form.ed")) { var k = fkey(c.closest("form.ed")); if (k) dropDraft(k); } }, true);
  function restore(f) {
    var k = fkey(f); if (!k || f.dataset.ptd) return; f.dataset.ptd = "1";
    var d = getDraft(k); if (!d || d.kind !== "form" || !on()) return;
    var n = 0; fields(f).forEach(function (el) {
      if (!(el.name in d.v)) return; if (fdef(el) !== (d.o[el.name] || "")) return;
      if (el.type === "checkbox" || el.type === "radio") el.checked = d.v[el.name] === "1"; else el.value = d.v[el.name]; n++;
    });
    if (!n) return;
    var note = document.createElement("p"); note.className = "pt-draftnote";
    note.innerHTML = esc(T("Draft restored")) + ' · <button type="button" class="qa-lnk">' + esc(T("Discard")) + "</button>";
    note.querySelector("button").addEventListener("click", function () { dropDraft(k); f.reset(); note.remove(); });
    f.insertBefore(note, f.firstChild);
  }
  function scan() { document.querySelectorAll("form.ed:not([data-ptd])").forEach(restore); }
  new MutationObserver(function () { if (on()) scan(); }).observe(document.body, { childList: true, subtree: true });

  /* ---------------- "Continue where you left off" ---------------- */
  var tries = 0;
  function resume() {
    if (!on() || viewOnly || $("ptResume")) return;
    if ($("ptQA") || document.querySelector(".ctx,.fr-modal,.kp-scrim,#modal.open,.tourc,.fr-tour,.scrim.open")) { if (++tries < 4) setTimeout(resume, 6000); return; }
    var d = drafts(), best = null, bk = "";
    Object.keys(d).forEach(function (k) { var x = d[k]; if (Date.now() - x.t > WEEK) return; if (!best || x.t > best.t) { best = x; bk = k; } });
    if (!best) return;
    var label = "";
    if (best.kind === "qa") { if (!best.name) return; label = best.name; }
    else { var p = F.P.get(best.id); if (!p) { dropDraft(bk); return; } label = F.label(p); }
    var el = document.createElement("div"); el.id = "ptResume"; el.className = "pt-resume"; el.setAttribute("role", "status");
    el.innerHTML = '<button type="button" class="rs-go"><span>' + esc(T("Continue where you left off")) + '</span><b data-i18n-skip>' + esc(label) + '</b></button><button type="button" class="rs-x" aria-label="' + esc(T("Close")) + '">' + IC.close + "</button>";
    document.body.appendChild(el);
    var gone = function () { el.remove(); };
    el.querySelector(".rs-x").addEventListener("click", function () { gone(); });
    el.querySelector(".rs-go").addEventListener("click", function () {
      gone();
      if (best.kind === "qa") openQA(best.anchor);
      else if (best.form === "story") { var b = document.createElement("button"); b.type = "button"; b.dataset.story = best.id; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); }
      else if (best.form === "add") F.openDrawer(best.id, "add", best.role);
      else F.openDrawer(best.id, "edit");
    });
    setTimeout(gone, 14000);
  }
  setTimeout(resume, 3500);

  window.__frQuickAdd = { open: openQA, close: closeQA, parse: parse, add: addRel, subOpts: subOpts, defaultSub: defaultSub };
  if (mq.addEventListener) mq.addEventListener("change", function () { if (!on()) closeQA(true); }); else mq.addListener(function () { if (!on()) closeQA(true); });
})();
