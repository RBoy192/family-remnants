// Interview questions: ready-made questions to ask an older relative, grouped by theme. Each answer is kept as a
// story on that person: typed answers are { id, t: the question, x: the answer, iq: question id }, recorded ones are
// voice memories (voice.js) with the same iq. The questions come from public/site/interview-q.json, which the worker
// puts on every tree page as __SITE.iq (and on "Ask a relative" pages, so a relative can answer from their phone).
// Entry points: the details pane section "Interview", and the side menu page "Interviews".
(function () {
  var S = window.__SITE || {}, F = window.__fr, IQ = S.iq;
  if (S.mode === "view" || !F || !F.docs || !IQ || !IQ.themes) return;
  var esc = F.esc, V = function () { return window.__frVoice; };
  var THEMES = IQ.themes, ALL = [];
  THEMES.forEach(function (t) { t.q.forEach(function (q) { ALL.push({ id: q[0], t: q[1], k: t.k }); }); });
  var byId = {}; ALL.forEach(function (q) { byId[q.id] = q; });
  var TITLE_MAX = 80;

  var lite = function () { return document.documentElement.classList.contains("fr-lite"); }; // /start before signing in: no stories
  var living = function (p) { return !!p && !p.c && !p.u && !p.d && !p.dd; };
  var canEdit = function (id) { return !F.RO && (!F.ownOK || F.ownOK(id)); };
  var answers = function (p, qid) { return ((p && p.docs) || []).filter(function (d) { return d && d.iq && (!qid || d.iq === qid); }); };
  var typed = function (p, qid) { return answers(p, qid).filter(function (d) { return !d.vm; })[0] || null; };
  var voiced = function (p, qid) { return answers(p, qid).filter(function (d) { return d.vm; }); };
  var done = function (p, qid) { return answers(p, qid).length > 0; };
  var countDone = function (p) { return ALL.filter(function (q) { return done(p, q.id); }).length; };
  var yearOf = function (p) { var m = String((p && p.b) || "").match(/\b(\d{4})\b/); return m ? +m[1] : 0; };
  var bar = function (n, of) { return '<span class="iv-bar" aria-hidden="true"><i style="width:' + Math.round(100 * n / Math.max(1, of)) + '%"></i></span>'; };

  // ---- the details pane: "Interview" section above the stories ----
  F.docs.push({
    own: function () { return false; }, // answers stay in "Stories and documents" and "Voice memories"
    html: function (id) {
      var p = F.P.get(id);
      if (lite() || !living(p) || !canEdit(id)) return "";
      var n = countDone(p);
      return '<div class="rel docs iv-sec"><h3>Interview</h3><p class="iv-line">' + bar(n, ALL.length) + '<span>' + n + " of " + ALL.length + " questions answered</span></p>" +
        '<button type="button" class="lnk add" data-ivopen="' + esc(id) + '">' + (n ? "+ Carry on the interview" : "+ Interview them") + "</button>" +
        (S.mode === "owner" && window.__askFill ? '<button type="button" class="lnk add" data-ivask="' + esc(id) + '">+ Send them the questions</button>' : "") + "</div>";
    }
  });

  // ---- the interview window ----
  var cur = null; // { id, k: theme key, q: question id being answered }
  function open(id, k) {
    var p = F.P.get(id); if (!p) return;
    cur = { id: id, k: k || (cur && cur.id === id ? cur.k : firstOpenTheme(p)), q: null };
    list();
  }
  function firstOpenTheme(p) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i].q.some(function (q) { return !done(p, q[0]); })) return THEMES[i].k; return THEMES[0].k; }
  function themeOf(k) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i].k === k) return THEMES[i]; return THEMES[0]; }
  function list() {
    var p = F.P.get(cur.id); if (!p) { F.closeG(); return; }
    var th = themeOf(cur.k), n = countDone(p);
    var own = answers(p).filter(function (d) { return d.iq === "x"; });
    var h = '<div class="iv"><h2>Interview ' + esc(F.label(p)) + '</h2><p class="iv-line">' + bar(n, ALL.length) + "<span>" + n + " of " + ALL.length + " questions answered</span></p>" +
      '<p class="iv-tip">Sit somewhere quiet, ask one question at a time and let them wander. Type what they say, or record them telling it in their own voice.</p>' +
      '<div class="iv-tabs" role="tablist">' + THEMES.map(function (t) {
        var d = t.q.filter(function (q) { return done(p, q[0]); }).length;
        return '<button type="button" role="tab" class="chip' + (t.k === th.k ? " on" : "") + '" aria-selected="' + (t.k === th.k) + '" data-ivtheme="' + t.k + '">' + esc(t.t) + ' <small>' + d + "/" + t.q.length + "</small></button>";
      }).join("") + "</div>" +
      '<ol class="iv-list">' + th.q.map(function (q) {
        var tp = typed(p, q[0]), vs = voiced(p, q[0]), st = [tp ? "Written answer" : "", vs.length ? "Recorded answer" : ""].filter(Boolean).map(function (x) { return "<span>" + x + "</span>"; }).join(" · ");
        return '<li><button type="button" class="iv-q' + (st ? " ok" : "") + '" data-ivq="' + q[0] + '"><span class="iv-tick" aria-hidden="true">' + (st ? "✓" : "") + "</span><span><b>" + esc(q[1]) + "</b>" + (st ? "<small>" + st + "</small>" : "") + "</span></button></li>";
      }).join("") + "</ol>" +
      (own.length ? '<h3 class="iv-h3">Your own questions</h3><ol class="iv-list">' + own.map(function (d) {
        return '<li><button type="button" class="iv-q ok" data-ivdoc="' + esc(d.id) + '"><span class="iv-tick" aria-hidden="true">✓</span><span><b>' + esc(d.t || "") + "</b><small>" + (d.vm ? "Recorded answer" : "Written answer") + "</small></span></button></li>";
      }).join("") + "</ol>" : "") +
      '<div class="acts"><button type="button" class="btn" data-ivq="x">Ask your own question</button>' +
      (S.mode === "owner" && window.__askFill ? '<button type="button" class="btn" data-ivask="' + esc(cur.id) + '">Send them the questions</button>' : "") +
      '<button type="button" class="btn" data-ivprint="1">Print the questions</button><button type="button" class="btn ghost" data-gclose="1">Close</button></div></div>';
    F.openG(h, true);
  }
  function answer(qid, docId) {
    var p = F.P.get(cur.id); if (!p) return;
    var q = qid === "x" ? null : byId[qid];
    var d = docId ? answers(p).filter(function (x) { return x.id === docId; })[0] : q ? typed(p, qid) : null;
    if (docId && !d) return list();
    cur.q = qid; cur.doc = d ? d.id : null;
    var mine = !q, vs = q ? voiced(p, qid) : d && d.vm ? [d] : [];
    var h = '<div class="iv"><button type="button" class="lnk iv-back" data-ivback="1">‹ All questions</button>' +
      (q ? '<p class="iv-theme">' + esc(themeOf(q.k).t) + '</p><h2 class="iv-ask">' + esc(q.t) + "</h2>" : '<h2>' + (d ? "Your own question" : "Ask your own question") + "</h2>") +
      (cur.pg ? '<label class="iv-who">Who are you asking?<select id="ivWho">' + people().map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === p.id ? " selected" : "") + ">" + esc(F.label(o)) + "</option>"; }).join("") + "</select></label>"
        : '<p class="iv-for">Answer from ' + esc(F.label(p)) + "</p>") +
      (vs.length ? '<div class="iv-vs">' + vs.map(function (v) { var u = F.fileUrl(v); return u ? '<audio controls preload="none" src="' + esc(u) + '"></audio>' : ""; }).join("") + "</div>" : "") +
      '<form class="ed" id="ivF" data-own="1" novalidate>' +
      (mine ? '<label>Question<input type="text" name="t" maxlength="' + TITLE_MAX + '" value="' + esc(d ? d.t || "" : "") + '" placeholder="For example: What was your village like?"></label>' : "") +
      (d && d.vm ? "" : '<label>Their answer<textarea name="x" rows="8" placeholder="Type what they say, in their words">' + esc(d ? d.x || "" : "") + "</textarea></label>") +
      '<div class="err" id="ivErr"></div><div class="acts">' +
      (d && d.vm ? "" : '<button class="btn pri" type="submit">Save answer</button>') +
      (V() && V().can && !(d && d.vm) ? '<button class="btn" type="button" data-ivrec="1">Record their answer</button>' : "") +
      (q ? '<button class="btn ghost" type="button" data-ivnext="1">Next question</button>' : "") +
      (d ? '<button class="btn ghost" type="button" data-ivdel="1">Remove this answer</button>' : "") +
      "</div></form></div>";
    F.openG(h, true);
    var ta = document.querySelector('#ivF [name="' + (mine && !d ? "t" : "x") + '"]'); if (ta) setTimeout(function () { ta.focus(); }, 40);
  }
  function nextQ(after) {
    var p = F.P.get(cur.id), i = ALL.findIndex(function (q) { return q.id === after; });
    for (var j = 1; j <= ALL.length; j++) { var q = ALL[(i + j) % ALL.length]; if (!done(p, q.id)) return q; }
    return null;
  }
  function goNext() {
    var q = nextQ(cur.q);
    if (!q && cur.pg) { F.closeG(); cur = null; F.toast("Every question has an answer. Thank you for keeping these stories."); return; }
    if (!q) { cur.q = null; list(); F.toast("Every question has an answer. Thank you for keeping these stories."); return; }
    cur.k = q.k; answer(q.id);
  }
  // the details pane shows how far the interview has got: bring it up to date after a change
  function paneNow() { var b = document.querySelector('#dbody [data-ivopen="' + (cur && cur.id) + '"]'); if (b) F.openDrawer(cur.id); }
  function save(form) {
    var p = F.P.get(cur.id); if (!p) return;
    var err = function (t) { document.getElementById("ivErr").textContent = t; };
    var x = form.x ? form.x.value.replace(/\r\n?/g, "\n").trim() : "", q = cur.q === "x" ? null : byId[cur.q];
    var title = q ? q.t.slice(0, TITLE_MAX) : (form.t ? form.t.value.trim().slice(0, TITLE_MAX) : "");
    if (!q && !title) { err("Write the question first."); form.t.focus(); return; }
    var before = F.snapshot(), d = cur.doc ? answers(p).filter(function (y) { return y.id === cur.doc; })[0] : null;
    if (!x && !d) { err("Type their answer, or record it."); return; }
    if (!x) { p.docs = p.docs.filter(function (y) { return y !== d; }); if (!p.docs.length) delete p.docs; F.commit("Removed an interview answer from " + F.label(p), before); }
    else {
      if (d) { d.x = x; if (!q) d.t = title; }
      else { p.docs = p.docs || []; p.docs.push({ id: "D" + Date.now().toString(36), t: title, x: x, iq: q ? q.id : "x" }); }
      F.commit((d ? "Changed an interview answer for " : "Added an interview answer for ") + F.label(p), before);
    }
    paneNow();
    if (q) goNext(); else { cur.q = null; list(); }
  }
  function remove() {
    var p = F.P.get(cur.id); if (!p || !cur.doc) return;
    var before = F.snapshot(), d = answers(p).filter(function (y) { return y.id === cur.doc; })[0]; if (!d) return list();
    var sp = F.fileSpace();
    if (sp && d.fk && !F.state.people.some(function (o) { return (o.docs || []).some(function (y) { return y !== d && y.fk === d.fk; }); })) sp.used = Math.max(0, sp.used - (+d.fs || 0));
    p.docs = p.docs.filter(function (y) { return y !== d; }); if (!p.docs.length) delete p.docs;
    F.commit("Removed an interview answer from " + F.label(p), before);
    paneNow();
    if (cur.pg) { cur.doc = null; answer(cur.q); return; }
    cur.q = null; list();
  }
  function record() {
    var p = F.P.get(cur.id), q = cur.q === "x" ? null : byId[cur.q]; if (!p || !V()) return;
    var f = document.getElementById("ivF"), own = f && f.t ? f.t.value.trim().slice(0, TITLE_MAX) : "";
    if (!q && !own) { document.getElementById("ivErr").textContent = "Write the question first."; f.t.focus(); return; }
    var c = { id: cur.id, k: cur.k, q: cur.q, pg: cur.pg };
    V().open(cur.id, { t: q ? q.t.slice(0, TITLE_MAX) : own, q: q ? q.t : own, iq: q ? q.id : "x",
      done: function () { cur = c; paneNow(); if (q) goNext(); else { cur.q = null; list(); } },
      back: function () { cur = c; if (q) answer(q.id); else list(); } });
  }

  // the Interviews page lists the questions; whoever is being asked is picked on the answer screen
  var WHO = "family-archive-iv-who";
  function people() {
    return F.state.people.filter(function (p) { return living(p) && canEdit(p.id); })
      .sort(function (a, b) { var ya = yearOf(a) || 9999, yb = yearOf(b) || 9999; return ya - yb || F.label(a).localeCompare(F.label(b)); });
  }
  function defaultWho() {
    var ok = function (id) { var p = id && F.P.get(id); return p && living(p) && canEdit(id) ? id : null; }, w = null;
    try { w = localStorage.getItem(WHO); } catch (e) {}
    return ok(w) || ok(F.ui && F.ui.sel) || (people()[0] || {}).id || null;
  }
  function fromPage(qid) {
    var id = defaultWho();
    if (!id) { F.toast("Add living relatives to the tree to interview them."); return; }
    cur = { id: id, k: byId[qid].k, q: null, pg: true };
    answer(qid);
  }
  function switchWho(id) {
    if (!cur || !F.P.get(id)) return;
    try { localStorage.setItem(WHO, id); } catch (e) {}
    var ta = document.querySelector("#ivF textarea"), keep = ta && !cur.doc ? ta.value : "";
    cur.id = id; answer(cur.q);
    var t2 = document.querySelector("#ivF textarea"); if (t2 && keep && !t2.value) t2.value = keep;
  }

  // a sheet of questions to print and take along
  function printQs() {
    var T = function (s) { return window.__i18n ? window.__i18n.t(s) : s; };
    var p = cur && F.P.get(cur.id), rtl = document.querySelector(".pane[dir=rtl], #dbody[style*=rtl]") || /^(ar|ur|fa|pa-Arab|sd|ks)$/.test((window.__i18n && window.__i18n.lang) || "");
    var html = '<!doctype html><html lang="' + esc((window.__i18n && window.__i18n.lang) || "en") + '"' + (rtl ? ' dir="rtl"' : "") + '><meta charset="utf-8"><title>' + esc(T("Interview questions")) + "</title>" +
      "<style>body{font:15px/1.5 Inter,system-ui,sans-serif;color:#222;max-width:720px;margin:32px auto;padding:0 24px}h1{font:600 26px 'Source Serif 4',Georgia,serif;margin:0 0 4px}h2{font:600 18px 'Source Serif 4',Georgia,serif;margin:22px 0 6px;border-bottom:1px solid #ccc;padding-bottom:4px}p{color:#555;margin:0 0 10px}ol{margin:0;padding-inline-start:22px}li{margin:0 0 26px;break-inside:avoid}@media print{body{margin:0}}</style>" +
      "<h1>" + esc(T("Interview questions")) + "</h1>" + (p ? "<p>" + esc(F.label(p)) + "</p>" : "") + "<p>" + esc(T("Ask one question at a time and let them wander. Leave room to jot notes.")) + "</p>" +
      THEMES.map(function (t) { return "<h2>" + esc(T(t.t)) + "</h2><ol>" + t.q.map(function (q) { return "<li>" + esc(T(q[1])) + "</li>"; }).join("") + "</ol>"; }).join("") +
      "<script>onload=function(){print()}<\/script></html>";
    var w = window.open("", "_blank"); if (!w) { F.toast("Allow pop-ups for this site to print the questions."); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }

  // ---- the "Interviews" page: everyone living, oldest first, with how far each interview has got ----
  var after = document.querySelector('.side .nav[data-page="files"]');
  if (after) {
    var nb = document.createElement("button");
    nb.className = "nav"; nb.type = "button"; nb.dataset.page = "interview";
    nb.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.5M12 16v.5"/></svg>Interviews';
    after.parentNode.insertBefore(nb, after.nextSibling);
  }
  F.pages.interview = {
    view: function () {
      return '<div class="crumb">Interviews</div><div class="head"><div><h1>Interviews</h1><p>Ready-made questions to ask your elders. Every answer is saved as a story on their card, written or in their own voice.</p></div>' +
        '<div class="chips"><button class="chip" type="button" data-ivprint="1">Print the questions</button></div></div>' +
        THEMES.map(function (t) {
          return '<section class="iv-pth"><h2>' + esc(t.t) + '</h2><ol class="iv-list">' + t.q.map(function (q) {
            return '<li><button type="button" class="iv-q" data-ivpq="' + q[0] + '"><b>' + esc(q[1]) + "</b></button></li>";
          }).join("") + "</ol></section>";
        }).join("");
    }
  };

  // ---- events ----
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("[data-ivopen]"))) { open(b.dataset.ivopen); return; }
    if ((b = t.closest("[data-ivask]"))) { F.closeG(); window.__askFill(b.dataset.ivask); return; }
    if (t.closest("[data-ivprint]")) { printQs(); return; }
    if ((b = t.closest("[data-ivpq]"))) { fromPage(b.dataset.ivpq); return; }
    if (!cur) return;
    if ((b = t.closest("[data-ivtheme]"))) { cur.k = b.dataset.ivtheme; list(); return; }
    if ((b = t.closest("[data-ivq]"))) { answer(b.dataset.ivq); return; }
    if ((b = t.closest("[data-ivdoc]"))) { answer("x", b.dataset.ivdoc); return; }
    if (t.closest("[data-ivback]")) { if (cur.pg) { cur = null; F.closeG(); } else { cur.q = null; list(); } return; }
    if (t.closest("[data-ivnext]")) { goNext(); return; }
    if (t.closest("[data-ivrec]")) { record(); return; }
    if (t.closest("[data-ivdel]")) { remove(); return; }
  });
  document.addEventListener("submit", function (e) { if (e.target && e.target.id === "ivF") { e.preventDefault(); save(e.target); } });
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "ivWho") switchWho(e.target.value); });

  var css = document.createElement("style");
  css.textContent = [
    ".iv-line{display:flex;align-items:center;gap:10px;margin:2px 0 8px;font-size:13px;color:var(--mute)}",
    ".iv-bar{flex:none;width:96px;height:6px;border-radius:3px;background:var(--line);overflow:hidden}",
    ".iv-bar i{display:block;height:100%;background:var(--fern);border-radius:3px}",
    ".iv-tip{color:var(--mute);font-size:13.5px;margin:0 0 12px}",
    ".iv-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}",
    ".iv-tabs .chip{height:32px;padding:0 12px;font:13px Inter,system-ui,sans-serif;color:var(--ink)}",
    ".iv-tabs .chip.on{color:var(--fernink)}",
    ".iv-tabs small{opacity:.75;font-size:11.5px;margin-inline-start:2px}",
    ".iv-list{list-style:none;margin:0 0 12px;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".iv-q{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:start;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);cursor:pointer;font:14px/1.4 Inter,system-ui,sans-serif}",
    ".iv-q:hover{border-color:var(--fern)}",
    ".iv-q b{display:block;font:500 15px/1.4 'Source Serif 4',Georgia,serif}",
    ".iv-q small{display:block;color:var(--fern);font-size:12px;margin-top:2px}",
    ".iv-tick{flex:none;width:20px;height:20px;border-radius:50%;border:1.5px solid var(--line);display:grid;place-items:center;font-size:12px;line-height:1;margin-top:1px}",
    ".iv-q.ok .iv-tick{background:var(--fern);border-color:var(--fern);color:var(--fernink)}",
    ".iv-h3{font:600 15px 'Source Serif 4',Georgia,serif;margin:14px 0 6px}",
    ".iv-back{display:inline-block;margin:0 0 10px;color:var(--fern);font-size:13px;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}",
    ".iv-theme{margin:0 0 2px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}",
    ".iv-ask{font:600 24px/1.3 'Source Serif 4',Georgia,serif;margin:0 0 6px}",
    ".iv-for{color:var(--mute);font-size:13px;margin:0 0 10px}",
    ".iv-vs audio{display:block;width:100%;height:36px;margin:0 0 8px}",
    ".iv textarea{min-height:160px}",
    ".iv-recq{font:600 18px/1.35 'Source Serif 4',Georgia,serif;color:var(--ink);margin:0 0 6px}",
    ".iv-pth{max-width:760px;margin:0 0 22px}",
    ".iv-pth h2{font:600 19px 'Source Serif 4',Georgia,serif;margin:0 0 8px}",
    ".iv-pth .iv-q{padding:11px 14px}",
    ".iv-who{display:block;margin:0 0 12px;font-size:13px;color:var(--mute)}",
    ".iv-who select{display:block;width:100%;max-width:360px;height:40px;margin-top:4px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:15px Inter,system-ui,sans-serif}",
    "@media (max-width:600px){.iv-tabs{flex-wrap:nowrap;overflow-x:auto;margin-inline:-4px;padding:0 4px 4px;scrollbar-width:none}.iv-tabs .chip{flex:none}.iv-ask{font-size:21px}}"
  ].join("\n");
  document.head.appendChild(css);
})();
