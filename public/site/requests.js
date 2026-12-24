// "Suggest a change": relatives who can only look at the tree suggest a fix to someone's details, or a child or a
// husband or wife to add. The owner gets "Requests" in the side menu (with the number waiting) and a note on that
// person's details, and approves or says no to each one. Approving makes the change on the owner's own page as a
// normal edit, so it is saved, synced and listed in History, then marks the request approved on the site.
// Who sees what is decided by the site (src/requests.js): only the owner sees the queue; a relative sees only their own.
// GET/POST <base>/api/requests, POST <base>/api/requests/<id> {action: approve|reject|withdraw}.
(function () {
  var S = window.__SITE || {};
  if (!S.base) return;
  var suggest = S.mode === "view" || S.mode === "own", decide = S.mode === "owner";
  if (!suggest && !decide) return;
  var TK = "family-remnants-comment-key", NK = "family-archive-name";
  function T(s) { return window.__i18n ? window.__i18n.t(s) : s; }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") el.textContent = attrs[k]; else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function btn(label, fn, cls) { return h("button", { type: "button", class: "btn" + (cls ? " " + cls : ""), text: label, onclick: fn }); }
  function err(code) { var e = new Error(code); e.code = code; return e; }
  function key() {
    var k = ""; try { k = localStorage.getItem(TK) || ""; } catch (e) {}
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(k)) { var b = crypto.getRandomValues(new Uint8Array(24)); k = btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); try { localStorage.setItem(TK, k); } catch (e) {} }
    return k;
  }
  async function call(path, body) {
    var r = await fetch(S.base + path, { method: body ? "POST" : "GET", headers: Object.assign({ "x-fr-token": key() }, body ? { "content-type": "application/json" } : {}), credentials: "same-origin", cache: "no-store", body: body ? JSON.stringify(body) : undefined });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw err(j.error || "http_" + r.status);
    return j;
  }
  function F() { return window.__fr; }
  function st() { return (window.__tree && window.__tree.state) || { people: [], fams: [] }; }
  function alias(id) { var m = st().mg || {}, n = 0; while (id && m[id] && !person(id) && n++ < 50) id = m[id]; return id; }
  function person(id) { return (st().people || []).filter(function (q) { return q.id === id; })[0]; }
  function nameOf(id) { var p = person(id); return !p ? T("Someone no longer in the tree") : p.u ? T("Name not recorded") : (p.n || p.k || T("No name yet")); }
  function first(n) { return String(n || "").split(" ")[0]; }
  function myName() { if (S.user) return S.user.name || S.user.email.split("@")[0]; if (S.invite && S.invite.name) return S.invite.name; try { return localStorage.getItem(NK) || ""; } catch (e) { return ""; } }
  function when(iso) {
    var d = new Date(iso), s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return T("just now"); if (s < 3600) return Math.floor(s / 60) + " " + T("min ago"); if (s < 86400) return Math.floor(s / 3600) + " " + T("h ago");
    return d.toLocaleDateString((window.__i18n && window.__i18n.lang) || "en-GB", { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  }
  function partnersOf(id) {
    var out = [];
    (st().fams || []).forEach(function (f) { if (f.p && f.p.indexOf(id) >= 0) f.p.forEach(function (q) { if (q !== id && person(q) && out.indexOf(q) < 0) out.push(q); }); });
    return out;
  }

  // ---- the fields a suggestion can change ----
  var FIELDS = [["n", "Full name"], ["k", "Known as"], ["s", "Sex"], ["b", "Birth date"], ["pl", "Birth place"], ["dd", "Death date"], ["dp", "Death place"], ["d", "Passed away"], ["nt", "Notes"]];
  var LABEL = {}; FIELDS.forEach(function (f) { LABEL[f[0]] = f[1]; }); LABEL["with"] = "Other parent";
  function shown(k, v) {
    if (k === "s") return v === "F" ? T("Female") : v === "M" ? T("Male") : "";
    if (k === "d") return v ? T("Passed away") : T("Living");
    if (k === "with") return nameOf(v);
    return v == null ? "" : String(v);
  }
  function kindLine(r) { return r.kind === "child" ? T("Add a child") : r.kind === "spouse" ? T("Add a husband or wife") : T("Fix their details"); }
  function summary(r) {
    var ch = r.ch || {};
    if (r.kind !== "edit") return [ch.n, shown("s", ch.s), ch.b ? T("Born") + " " + ch.b : "", ch.pl || "", ch.d ? T("Passed away") : ""].filter(Boolean).join(" · ");
    return Object.keys(ch).map(function (k) { return T(LABEL[k] || k) + ": " + shown(k, ch[k]); }).join(" · ");
  }

  var list = [], loaded = false;
  async function refresh() {
    try {
      var j = await call("/api/requests"), next = (j.requests || []).map(function (r) { r.person = alias(r.person); return r; });
      var same = loaded && JSON.stringify(next) === JSON.stringify(list); list = next; loaded = true;
      if (!same) paint(); else if (modal && modal.classList.contains("open") && decide) fillQueue();
    } catch (e) {}
  }
  function waiting() { return list.filter(function (r) { return r.status === "open" && person(r.person); }); }

  // ---- shared pop-up ----
  var modal, mbody, lastF;
  function shell() {
    if (modal) return;
    mbody = h("div");
    var box = h("div", { class: "fr-box fr-rqbox", role: "dialog", "aria-modal": "true", "aria-labelledby": "frRqH" }, [h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }), mbody]);
    modal = h("div", { class: "fr-modal", onclick: function (e) { if (e.target === modal) close(); } }, [box]);
    document.body.appendChild(modal);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal.classList.contains("open")) close(); });
  }
  function show() { lastF = document.activeElement; modal.classList.add("open"); var app = document.querySelector(".app"); if (app) app.classList.remove("mopen"); setTimeout(function () { var x = modal.querySelector(".fr-x"); x && x.focus(); }, 30); }
  function close() { if (modal) modal.classList.remove("open"); if (lastF && lastF.focus && document.contains(lastF)) lastF.focus(); }

  // =====================================================================
  // 1. relatives: suggest a change
  // =====================================================================
  function canSuggestFor(id) {
    var p = person(id); if (!p || p.c) return false;
    if (S.mode === "view") return true;
    var f = F(); return !!(f && f.ownOK && !f.ownOK(id)); // own-details invites: only people they can't change themselves
  }
  function input(name, label, val, ph, type) {
    var i = h(type === "area" ? "textarea" : "input", type === "area" ? { name: name, rows: "3", maxlength: "2000", placeholder: ph || null } : { type: "text", name: name, maxlength: "200", placeholder: ph || null, autocomplete: "off" });
    if (val) i.value = val;
    return h("label", { class: "fr-rqf" }, [h("span", { text: label }), i]);
  }
  function select(name, label, opts, val) {
    var s = h("select", { name: name, class: "fr-sel" });
    opts.forEach(function (o) { var op = h("option", { value: o[0], text: o[1] }); if (o[0] === val) op.selected = true; s.appendChild(op); });
    return h("label", { class: "fr-rqf" }, [h("span", { text: label }), s]);
  }
  function openSuggest(id, tab) {
    var p = person(id); if (!p) return;
    shell(); mbody.textContent = "";
    var nm = nameOf(id), kind = tab || "edit";
    mbody.appendChild(h("h2", { id: "frRqH", text: T("Suggest a change to {0}").replace("{0}", nm) }));
    mbody.appendChild(h("p", { class: "fr-intro", text: "Nothing changes straight away. The tree's owner sees your suggestion and decides whether to add it. You'll see their answer here." }));
    var tabs = h("div", { class: "fr-chips", role: "tablist", "aria-label": "What would you like to suggest?" });
    [["edit", "Fix their details"], ["child", "Add a child"], ["spouse", "Add a husband or wife"]].forEach(function (t) {
      var b = h("button", { type: "button", role: "tab", class: "fr-chip" + (t[0] === kind ? " on" : ""), "aria-selected": String(t[0] === kind), text: t[1], onclick: function () { kind = t[0]; draw(); tabs.querySelectorAll(".fr-chip").forEach(function (x) { var on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); }); } });
      tabs.appendChild(b);
    });
    mbody.appendChild(tabs);
    var fields = h("div", { class: "fr-rqfields" });
    var note = input("note", "Anything the owner should know? (optional)", "", "Where this comes from, or how you know", "area");
    var who = !S.user && !(S.invite && S.invite.name) ? input("who", "Your name", myName(), "So the family knows who suggested it") : null;
    var msg = h("p", { class: "fr-err", role: "status" });
    var go = h("button", { type: "submit", class: "btn pri", text: "Send suggestion" });
    var form = h("form", { class: "fr-rqform", novalidate: "" }, [fields, note, who, msg, h("div", { class: "fr-acts" }, [go, btn("Cancel", close, "ghost")])]);
    mbody.appendChild(form);
    var dateHint = T("For example 4 May 1950");
    function draw() {
      fields.textContent = "";
      if (kind === "edit") {
        // a view link only has names, so the other boxes start empty: leave a box empty to keep what's there
        fields.appendChild(input("n", "Full name", p.u ? "" : p.n));
        fields.appendChild(input("k", "Known as", p.k, "Nickname, optional"));
        fields.appendChild(select("s", "Sex", [["", "No change"], ["F", "Female"], ["M", "Male"]], ""));
        fields.appendChild(h("div", { class: "fr-rqpair" }, [input("b", "Birth date", p.b, dateHint), input("pl", "Birth place", p.pl, "Town, country")]));
        fields.appendChild(h("div", { class: "fr-rqpair" }, [input("dd", "Death date", p.dd, dateHint), input("dp", "Death place", p.dp, "Town, country")]));
        fields.appendChild(select("d", "Passed away", [["", "No change"], ["1", "Passed away"], ["0", "Living"]], ""));
        fields.appendChild(input("nt", "Add to their notes", "", "A story, their work, where they lived", "area"));
        fields.appendChild(h("p", { class: "fr-note", text: "Leave a box as it is to keep what the tree already has." }));
      } else {
        fields.appendChild(input("n", kind === "child" ? "Child's full name" : "Their full name", ""));
        fields.appendChild(select("s", "Sex", [["", "Not set"], ["F", "Female"], ["M", "Male"]], kind === "spouse" ? (p.s === "M" ? "F" : p.s === "F" ? "M" : "") : ""));
        fields.appendChild(h("div", { class: "fr-rqpair" }, [input("b", "Birth date", "", dateHint), input("pl", "Birth place", "", "Town, country")]));
        if (kind === "child") {
          var ps = partnersOf(id);
          if (ps.length) fields.appendChild(select("with", "Other parent", [["", "Not sure, or not in the tree"]].concat(ps.map(function (q) { return [q, nameOf(q)]; })), ps.length === 1 ? ps[0] : ""));
        }
        fields.appendChild(h("label", { class: "fr-rqchk" }, [h("input", { type: "checkbox", name: "d", value: "1" }), h("span", { text: "Passed away" })]));
      }
      if (window.__i18n) window.__i18n.scan(fields);
    }
    draw();
    form.addEventListener("submit", function (e) {
      e.preventDefault(); e.stopPropagation(); msg.textContent = "";
      var v = {}; Array.prototype.forEach.call(form.elements, function (el) { if (!el.name) return; if (el.type === "checkbox") { if (el.checked) v[el.name] = el.value; } else v[el.name] = el.value.trim(); });
      var ch = {};
      if (kind === "edit") {
        ["n", "k", "b", "pl", "dd", "dp"].forEach(function (k) { var was = k === "n" && p.u ? "" : String(p[k] || "").trim(); if (v[k] && v[k] !== was) ch[k] = v[k]; });
        if (v.s && v.s !== p.s) ch.s = v.s;
        if (v.d === "1" && !(p.d || p.dd)) ch.d = 1; else if (v.d === "0" && (p.d || p.dd || S.mode === "view")) ch.d = 0;
        if (v.nt) ch.nt = v.nt;
        if (!Object.keys(ch).length) { msg.textContent = T("Change at least one box first."); return; }
      } else {
        if (!v.n) { msg.textContent = T("Add their name."); var ni = form.querySelector("[name=n]"); ni && ni.focus(); return; }
        ["n", "s", "b", "pl", "with"].forEach(function (k) { if (v[k]) ch[k] = v[k]; });
        if (v.d) ch.d = 1;
      }
      var name = who ? v.who : "";
      if (who && name.length < 2) { msg.textContent = T("Add your name, so the family knows who suggested it."); form.querySelector("[name=who]").focus(); return; }
      if (who) try { localStorage.setItem(NK, name); } catch (x) {}
      go.disabled = true;
      call("/api/requests", { person: id, kind: kind, ch: ch, note: v.note || "", name: name }).then(function (j) {
        list.push(j.request); paint();
        mbody.textContent = "";
        mbody.appendChild(h("h2", { id: "frRqH", text: T("Suggestion sent") }));
        mbody.appendChild(h("p", { class: "fr-intro", text: "Thank you. The tree's owner will look at it. You'll find their answer on this person's details." }));
        mbody.appendChild(h("div", { class: "fr-acts" }, [btn("Suggest something else", function () { openSuggest(id); }), btn("Done", close, "pri")]));
        if (window.__i18n) window.__i18n.scan(mbody);
      }, function (x) {
        go.disabled = false;
        msg.textContent = T(x.code === "need_name" ? "Add your name first." : x.code === "too_many" ? "That's a lot of suggestions in a short time. Try again in a few minutes." : x.code === "not_saved_yet" ? "This person isn't saved online yet. Try again in a minute." : x.code === "empty" ? "Change at least one box first." : x.code === "not_allowed" ? "You can change this person yourself, so there's no need to suggest it." : "That didn't send. Please try again.");
      });
    });
    show();
    if (window.__i18n) window.__i18n.scan(mbody);
    setTimeout(function () { var f = fields.querySelector("input"); if (f && matchMedia("(hover:hover)").matches) f.focus(); }, 60);
  }
  function statusChip(r) {
    return r.status === "approved" ? h("span", { class: "fr-cmt ok", text: "Approved" }) : r.status === "rejected" ? h("span", { class: "fr-cmt no", text: "Not added" }) : h("span", { class: "fr-cmt", text: "Waiting" });
  }
  // their suggestions for this person, under the details pane buttons
  function mineSection(id) {
    var mine = list.filter(function (r) { return r.person === id && r.mine; });
    if (!mine.length) return null;
    var box = h("section", { class: "fr-rq", "data-rqfor": id, "aria-label": "Your suggestions" }, [h("h3", { text: "Your suggestions" })]);
    mine.slice().reverse().forEach(function (r) {
      var acts = null;
      if (r.status === "open") {
        var wd = h("button", { type: "button", class: "fr-cmb", text: "Take back", onclick: function () {
          wd.disabled = true;
          call("/api/requests/" + r.id, { action: "withdraw" }).then(function () { list = list.filter(function (x) { return x.id !== r.id; }); paint(); }, function () { wd.disabled = false; refresh(); });
        } });
        acts = h("div", { class: "fr-cma" }, [wd]);
      }
      box.appendChild(h("div", { class: "fr-cmi" + (r.status !== "open" ? " done" : "") }, [
        h("div", { class: "fr-cmh" }, [h("b", { text: kindLine(r) }), statusChip(r), h("time", { datetime: r.at, text: when(r.at) })]),
        h("p", { class: "fr-cmx", text: summary(r) }),
        r.reason ? h("p", { class: "fr-rqwhy", text: T("Owner's note:") + " " + r.reason }) : null,
        acts,
      ]));
    });
    return box;
  }

  // =====================================================================
  // 2. the owner: the queue
  // =====================================================================
  function nid() { return "N" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  // make the change on this page, as the owner's own edit (saved, synced and logged like any other)
  function apply(r, keys) {
    var f = F(), p = f && f.P.get(r.person); if (!p) throw err("gone");
    var state = f.state, ch = r.ch || {}, before = f.snapshot(), who = r.by || "a relative", msg;
    if (r.kind === "edit") {
      keys.forEach(function (k) {
        var v = ch[k]; if (v === undefined) return;
        if (k === "d") { if (v) p.d = 1; else { delete p.d; delete p.dd; delete p.dp; } }
        else if (k === "nt") p.nt = p.nt ? String(p.nt).replace(/\s+$/, "") + "\n\n" + v : v;
        else { p[k] = v; if (k === "n") { delete p.u; delete p.c; } if (k === "dd") p.d = 1; }
      });
      msg = "Changed " + keys.map(function (k) { return (LABEL[k] || k).toLowerCase(); }).join(", ") + " for " + f.label(p) + " (suggested by " + who + ")";
    } else {
      var id = nid(), np = { id: id, n: ch.n, sd: p.sd, s: keys.indexOf("s") >= 0 && ch.s ? ch.s : "" };
      ["b", "pl"].forEach(function (k) { if (keys.indexOf(k) >= 0 && ch[k]) np[k] = ch[k]; });
      if (keys.indexOf("d") >= 0 && ch.d) np.d = 1;
      var famWith = function (a, b) { return state.fams.filter(function (x) { return x.p.indexOf(a) >= 0 && (b ? x.p.indexOf(b) >= 0 : x.p.length === 1); })[0]; };
      if (r.kind === "child") {
        if (p.id === state.start || p.id === state.wife) np.sd = "b";
        var o = keys.indexOf("with") >= 0 && ch["with"] && f.P.has(ch["with"]) ? ch["with"] : null, oP = o && f.P.get(o);
        var mom = p.s === "F" || (p.s !== "M" && oP && oP.s === "M");
        if (mom) { np.m = p.id; if (o) np.f = o; } else { np.f = p.id; if (o) np.m = o; }
        state.people.push(np);
        var fam = o ? famWith(p.id, o) : famWith(p.id); if (!fam) { fam = { p: [p.id, o].filter(Boolean), k: [] }; state.fams.push(fam); }
        if (fam.k.indexOf(id) < 0) fam.k.push(id);
      } else {
        state.people.push(np);
        state.fams.push({ p: [p.id, id], k: [] });
      }
      msg = "Added " + ch.n + " as " + f.label(p) + "’s " + (r.kind === "child" ? "child" : "husband or wife") + " (suggested by " + who + ")";
    }
    f.commit(msg, before);
  }
  function decideOne(r, action, keys, reason, b) {
    if (b) b.disabled = true;
    if (action === "approve") {
      try { apply(r, keys); } catch (e) { if (b) { b.disabled = false; } alert0(e.code === "gone" ? "This person is no longer in the tree." : "That change couldn't be made."); return; }
    }
    call("/api/requests/" + r.id, { action: action, applied: keys, reason: reason || "" }).then(function () {
      r.status = action === "approve" ? "approved" : "rejected"; r.decided = new Date().toISOString(); r.reason = reason || ""; r.applied = keys; paint();
    }, function (x) {
      if (b) b.disabled = false;
      if (x.code === "already_decided") { refresh(); return; }
      alert0("That didn't save. Please try again.");
      refresh();
    });
  }
  function alert0(t) { var f = F(); if (f && f.toast) f.toast(T(t)); }
  function current(p, k) { if (!p) return ""; if (k === "d") return p.d || p.dd ? T("Passed away") : T("Living"); if (k === "n" && p.u) return ""; return shown(k, p[k]); }
  function card(r, showPerson) {
    var p = person(r.person), ch = r.ch || {}, open0 = r.status === "open";
    var head = h("div", { class: "fr-cmh" }, [h("b", { text: r.by }), h("span", { class: "fr-rqk", text: kindLine(r) }), open0 ? null : statusChip(r), h("time", { datetime: r.at, title: new Date(r.at).toLocaleString(), text: when(r.at) })]);
    var rows = h("div", { class: "fr-rqrows" }), boxes = [];
    var keys = Object.keys(ch).filter(function (k) { return r.kind === "edit" || k !== "n"; });
    var cmp = r.kind === "edit" && r.status !== "approved"; // approved: the tree already holds the new value, so there is no "before" left to show
    if (cmp) rows.appendChild(h("div", { class: "fr-rqhead" + (open0 ? "" : " ro"), "aria-hidden": "true" }, [open0 ? h("span") : null, h("span"), h("span", { text: T("In the tree now") }), h("span"), h("span", { text: T("Suggested") })]));
    if (r.kind !== "edit") rows.appendChild(h("div", { class: "fr-rqnew" }, [h("span", { text: r.kind === "child" ? T("New child") : T("New husband or wife") }), h("b", { text: ch.n })]));
    keys.forEach(function (k) {
      var cb = open0 ? h("input", { type: "checkbox", checked: "", "aria-label": T(LABEL[k] || k) }) : null;
      if (cb) { cb.checked = true; boxes.push([k, cb]); }
      var was = r.kind === "edit" ? current(p, k) : "", now = k === "nt" && r.kind === "edit" ? "+ " + ch[k] : shown(k, ch[k]);
      if (!open0 && r.applied && r.applied.indexOf(k) < 0) now += " " + T("(left out)");
      rows.appendChild(h("label", { class: "fr-rqrow" + (open0 ? "" : " ro") }, [cb, h("span", { class: "fr-rqlab", text: T(LABEL[k] || k) }),
        cmp ? h("span", { class: "fr-rqold", text: was || "—" }) : null, cmp ? h("span", { class: "fr-rqarr", "aria-hidden": "true", text: mbody && getComputedStyle(mbody).direction === "rtl" ? "←" : "→" }) : null, h("span", { class: "fr-rqval", text: now })]));
    });
    var kids = [head];
    if (showPerson) kids.push(h("div", { class: "fr-rqwho" }, [h("span", { text: nameOf(r.person) }), p ? h("button", { type: "button", class: "fr-cmb", text: "Go to person", onclick: function () { close(); if (window.__tree && window.__tree.go) window.__tree.go(r.person); } }) : null]));
    kids.push(rows);
    if (r.note) kids.push(h("p", { class: "fr-cmx fr-rqnote", text: "“" + r.note + "”" }));
    if (!open0 && r.reason) kids.push(h("p", { class: "fr-rqwhy", text: T("Your note:") + " " + r.reason }));
    if (open0) {
      var why = h("input", { type: "text", class: "fr-rqreason", maxlength: "500", placeholder: T("Why not? (optional, they will see this)"), hidden: "" });
      var yes = btn("Approve", function () {
        var ks = boxes.filter(function (x) { return x[1].checked; }).map(function (x) { return x[0]; });
        if (r.kind === "edit" && !ks.length) { alert0("Tick at least one change to approve, or press Say no."); return; }
        if (r.kind !== "edit") ks = ["n"].concat(ks);
        decideOne(r, "approve", ks, "", yes);
      }, "pri");
      var no = btn("Say no", function () {
        if (why.hidden) { why.hidden = false; no.textContent = T("Send no"); why.focus(); return; }
        decideOne(r, "reject", [], why.value.trim(), no);
      }, "ghost");
      if (!p) yes.disabled = true;
      kids.push(why, h("div", { class: "fr-acts" }, [yes, no]));
    }
    return h("div", { class: "fr-cmi fr-rqi" + (open0 ? "" : " done") }, kids);
  }
  var nav = null, navN = null, onlyFor = null, showOld = false;
  function addNav() {
    if (!decide || nav) return;
    var pages = document.querySelector(".side .grp.pages"); if (!pages) return;
    navN = h("span", { class: "ct fr-rqct" });
    nav = h("button", { type: "button", class: "nav", id: "rqB", onclick: function () { openQueue(null); } });
    nav.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M9 10.5l2 2 4-4"/></svg>';
    nav.appendChild(document.createTextNode("Requests"));
    nav.appendChild(navN);
    var after = document.getElementById("cmB") || document.getElementById("relB");
    pages.insertBefore(nav, after && after.parentNode === pages ? after.nextSibling : null);
  }
  function openQueue(id) { onlyFor = id; shell(); fillQueue(); show(); refresh(); }
  function fillQueue() {
    if (!mbody || !decide) return;
    mbody.textContent = "";
    mbody.appendChild(h("h2", { id: "frRqH", text: onlyFor ? T("Suggested changes for {0}").replace("{0}", nameOf(onlyFor)) : T("Requests") }));
    var mine = list.filter(function (r) { return !onlyFor || r.person === onlyFor; });
    var open0 = mine.filter(function (r) { return r.status === "open"; }).reverse(), old = mine.filter(function (r) { return r.status !== "open"; }).reverse();
    mbody.appendChild(h("p", { class: "fr-sub", text: !loaded ? T("Loading…") : open0.length ? T("Relatives who can only look at the tree suggested these fixes. Nothing changes until you approve one, and approving it edits the tree. Approved changes show in History.") : T("No requests waiting. A request is a fix that a relative with view-only access suggests, like a corrected date. It waits here until you approve or reject it, and approving it changes the tree. For a plain note, use Comments instead.") }));
    open0.forEach(function (r) { mbody.appendChild(card(r, !onlyFor)); });
    if (loaded && !open0.length && !old.length) mbody.appendChild(h("div", { class: "fr-acts", style: "margin-top:12px" }, [btn("Share a view link", function () { close(); var b = document.getElementById("shareB"); if (b) b.click(); }, "pri")]));
    if (old.length) {
      mbody.appendChild(h("div", { class: "fr-acts", style: "margin-top:12px" }, [btn(showOld ? T("Hide decided") : T("Show {0} decided").replace("{0}", old.length), function () { showOld = !showOld; fillQueue(); }, "ghost")]));
      if (showOld) old.forEach(function (r) { mbody.appendChild(card(r, !onlyFor)); });
    }
    if (onlyFor && list.length > mine.length) mbody.appendChild(h("div", { class: "fr-acts", style: "margin-top:8px" }, [btn(T("See all requests"), function () { onlyFor = null; fillQueue(); }, "ghost")]));
    if (window.__i18n) window.__i18n.scan(mbody);
  }
  // a note on the person's details when something is waiting for them
  function ownerNote(id) {
    var n = waiting().filter(function (r) { return r.person === id; }).length;
    if (!n) return null;
    return h("section", { class: "fr-rq fr-rqn", "data-rqfor": id }, [
      h("p", {}, [h("b", { text: n === 1 ? T("1 suggested change waiting") : T("{0} suggested changes waiting").replace("{0}", n) })]),
      btn("Review", function () { openQueue(id); }, "pri"),
    ]);
  }

  // =====================================================================
  // details pane and side menu
  // =====================================================================
  var painting = false;
  function place(force) {
    if (painting) return;
    var r = document.querySelector("#dbody .acts [data-relate]"), acts = r && r.parentNode;
    if (!acts) return;
    var id = r.dataset.relate, p = person(id), cur = document.querySelector("#dbody .fr-rq");
    painting = true;
    try {
      // the button
      var sb = acts.querySelector(".fr-sugd");
      if (suggest && canSuggestFor(id)) { if (!sb) acts.appendChild(h("button", { type: "button", class: "btn fr-sugd", text: "Suggest a change", title: "Suggest a fix or a relative to add. The owner decides.", onclick: function () { openSuggest(id); } })); }
      else if (sb) sb.remove();
      if (!p || p.c) { if (cur) cur.remove(); return; }
      if (cur && cur.dataset.rqfor === id && !force) return;
      var s = decide ? ownerNote(id) : mineSection(id);
      if (s && window.__i18n) window.__i18n.scan(s);
      // the owner's note goes near the top, above the details form; a relative's own suggestions sit under the buttons
      var top = decide ? document.querySelector("#dbody form.ed, #dbody dl.facts") : null;
      if (cur) cur.remove();
      if (s) { if (top) top.parentNode.insertBefore(s, top); else acts.parentNode.insertBefore(s, acts.nextSibling); }
    } finally { painting = false; }
  }
  function paint() {
    if (navN) { var n = waiting().length; navN.textContent = n ? String(n) : ""; nav.setAttribute("aria-label", T("Requests") + (n ? ", " + n : "")); }
    place(true);
    if (modal && modal.classList.contains("open") && decide && mbody.querySelector("#frRqH") && !mbody.querySelector(".fr-rqform")) fillQueue();
  }
  var CSS = ".fr-rqbox{width:min(580px,100%)}"
    + ".fr-rqform{display:flex;flex-direction:column;gap:10px;margin-top:14px}.fr-rqfields{display:flex;flex-direction:column;gap:10px}"
    + ".fr-rqf{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mute);min-width:0}.fr-rqf input,.fr-rqf textarea,.fr-rqf select{width:100%;min-width:0;border:1px solid var(--line);border-radius:8px;padding:8px 10px;background:var(--bg);color:var(--ink);font:14px Inter,system-ui,sans-serif}.fr-rqf input,.fr-rqf select{height:38px;padding-top:0;padding-bottom:0}.fr-rqf textarea{resize:vertical}"
    + ".fr-rqpair{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:520px){.fr-rqpair{grid-template-columns:1fr}}"
    + ".fr-rqchk{display:flex;gap:8px;align-items:center;font-size:14px}.fr-rqform .fr-note{margin:0;font-size:12.5px;color:var(--mute)}"
    + ".fr-rqbox .fr-chips{display:flex;flex-wrap:wrap;gap:6px}"
    + ".fr-sugd{color:var(--fern)!important;font-weight:600}"
    + ".fr-rq{margin:14px 0 4px}.fr-rq h3{font:600 15px/1.3 Inter,system-ui,sans-serif;margin:0 0 8px}"
    + ".fr-rqn{margin:10px 0 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid var(--fern);background:var(--sel);border-radius:12px;padding:10px 12px}.fr-rqn p{margin:0;font-size:14px}.fr-rqn .btn{height:34px;padding:0 14px;font-size:13.5px}"
    + ".fr-rqi{margin-top:12px}.fr-rqk{font-size:12px;color:var(--mute)}.fr-rqwho{display:flex;align-items:center;justify-content:space-between;gap:8px;font:600 16px/1.3 'Source Serif 4',Georgia,serif;margin:4px 0 6px}"
    + ".fr-rqrows{display:flex;flex-direction:column;gap:4px;margin:6px 0}.fr-rqrow{display:grid;grid-template-columns:auto 110px minmax(0,1fr) auto minmax(0,1.2fr);gap:8px;align-items:baseline;font-size:13.5px;padding:4px 0;border-top:1px solid var(--line)}.fr-rqrow.ro{grid-template-columns:110px minmax(0,1fr) auto minmax(0,1.2fr)}"
    + ".fr-rqhead{display:grid;grid-template-columns:auto 110px minmax(0,1fr) auto minmax(0,1.2fr);gap:8px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}.fr-rqhead.ro{grid-template-columns:110px minmax(0,1fr) auto minmax(0,1.2fr)}.fr-rqhead span:empty{display:block}"
    + ".fr-rqrow:has(.fr-rqold) .fr-rqold{background:color-mix(in srgb,var(--mute) 12%,transparent);border-radius:6px;padding:3px 7px}.fr-rqrow:has(.fr-rqold) .fr-rqval{background:color-mix(in srgb,#2f6b3f 16%,transparent);border-radius:6px;padding:3px 7px}"
    + ".fr-rqrow input{margin:0;align-self:center}.fr-rqlab{color:var(--mute);font-size:12.5px}.fr-rqold{color:var(--mute);text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--mute) 50%,transparent);overflow-wrap:anywhere}.fr-rqarr{color:var(--mute)}.fr-rqval{font-weight:600;overflow-wrap:anywhere;white-space:pre-wrap}"
    + ".fr-rqnew{display:flex;gap:8px;align-items:baseline;font-size:14px}.fr-rqnew span{color:var(--mute);font-size:12.5px}.fr-rqnew b{font:600 16px 'Source Serif 4',Georgia,serif}"
    + ".fr-rqi .fr-rqrow:not(:has(.fr-rqold)){grid-template-columns:auto 110px minmax(0,1fr)}.fr-rqi .fr-rqrow.ro:not(:has(.fr-rqold)){grid-template-columns:110px minmax(0,1fr)}"
    + ".fr-rqnote{font-style:italic}.fr-rqwhy{margin:4px 0 0;font-size:13px;color:var(--mute)}.fr-rqreason{width:100%;height:36px;margin:6px 0 8px;border:1px solid var(--line);border-radius:8px;padding:0 10px;background:var(--bg);color:var(--ink);font:13.5px Inter,system-ui,sans-serif}"
    + ".fr-cmt.no{background:var(--panel);color:var(--mute)}"
    + "@media(max-width:520px){.fr-rqhead{display:none}.fr-rqrow,.fr-rqi .fr-rqrow:not(:has(.fr-rqold)){grid-template-columns:auto minmax(0,1fr)}.fr-rqrow.ro{grid-template-columns:minmax(0,1fr)}.fr-rqrow .fr-rqlab{grid-column:2}.fr-rqrow.ro .fr-rqlab{grid-column:1}.fr-rqrow .fr-rqold,.fr-rqrow .fr-rqval{grid-column:2}.fr-rqrow.ro .fr-rqold,.fr-rqrow.ro .fr-rqval{grid-column:1}.fr-rqarr{display:none}}";
  function start() {
    document.head.appendChild(h("style", { text: CSS }));
    addNav();
    var d = document.getElementById("dbody");
    if (d) new MutationObserver(function () { place(false); }).observe(d, { childList: true, subtree: true });
    refresh();
    // pick up new suggestions (owner) and answers (relatives) every minute while the page is visible
    setInterval(function () { if (document.visibilityState === "visible") refresh(); }, 60000);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") refresh(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
