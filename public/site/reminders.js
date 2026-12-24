/* Reminders (Settings > General > Reminders): birthday, anniversary and memorial-date emails, off until switched on.
 * Loaded late (public/site/late-list.json). Server: src/reminders.js (GET/POST /api/me/reminders, one daily digest from the cron).
 * Each account chooses, for the tree that is open: everyone or a list of people, which kinds, and how early. One email a day at most,
 * to the account's own address, with a one-tap unsubscribe. Only shown to signed-in people on a tree of an account (/t/<id>).
 */
(function () {
  "use strict";
  if (window.__frRem) return;
  var F = window.__fr, S = window.__SITE || {};
  if (!F || !S.user || !/^\/t\/[A-Za-z0-9_-]+$/.test(S.base || "")) return;
  window.__frRem = 1;
  var TREE = S.base.slice(3);
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var R = null, busy = false, err = "";
  var KINDS = [["b", "Birthdays"], ["a", "Wedding anniversaries"], ["m", "Memorial dates (when someone passed away)"]];
  var LEADS = [[0, "On the day"], [1, "1 day before"], [7, "1 week before"]];

  function api(body) {
    var opt = body ? { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign({ tree: TREE }, body)) } : { credentials: "same-origin", headers: { accept: "application/json" } };
    return fetch("/api/me/reminders" + (body ? "" : "?tree=" + encodeURIComponent(TREE)), opt).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "That did not save. Try again."); return j; }); });
  }
  function load() { api().then(function (j) { R = j.reminders; R.mail = j.email; err = ""; paint(); }).catch(function () {}); }
  function save(body) {
    if (busy) return; busy = true;
    api(body).then(function (j) { R = j.reminders; R.mail = j.email; err = ""; }).catch(function (e) { err = e.message; }).then(function () { busy = false; paint(); });
  }

  function chk(id, label, on) { return '<label class="stp" style="cursor:pointer"><div>' + esc(T(label)) + '</div><input type="checkbox" class="stc" id="' + id + '"' + (on ? " checked" : "") + "></label>"; }
  function seg(k, opts, cur) {
    return '<div class="seg pf2" role="group" aria-label="' + esc(T("Who")) + '">' + opts.map(function (o) { return '<button type="button" data-rmw="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + esc(T(o[1])) + "</button>"; }).join("") + "</div>";
  }
  function html() {
    var on = !!(R && R.on), who = R && R.who, n = Array.isArray(who) ? who.length : 0;
    var body = '<p class="pfn" style="margin:0 0 8px">' + esc(T("Get one email a day, only when a family date is coming up. Off until you switch it on. It goes to your account's email address and nobody else.")) + "</p>";
    body += chk("frRmOn", "Email me reminders", on);
    if (on && R) {
      body += '<div class="pfk"><div>' + esc(T("For which people in this tree")) + "</div>" + seg("w", [["all", "Everyone"], ["pick", "Only people I choose"]], Array.isArray(who) ? "pick" : "all") +
        (Array.isArray(who) ? '<div class="acts" style="margin:8px 0 0"><button class="btn" type="button" id="frRmPick">' + esc(T("Choose people")) + " (" + n + ")</button></div>" : "") + "</div>";
      body += '<div class="pfk"><div>' + esc(T("What to remind me about")) + "</div>" + KINDS.map(function (k) { return chk("frRmK" + k[0], k[1], R.kinds.indexOf(k[0]) >= 0).replace("<input ", '<input data-rmk="' + k[0] + '" '); }).join("") + "</div>";
      body += '<div class="pfk"><div>' + esc(T("How early")) + "</div>" + LEADS.map(function (l) { return chk("frRmL" + l[0], l[1], R.lead.indexOf(l[0]) >= 0).replace("<input ", '<input data-rml="' + l[0] + '" '); }).join("") + "</div>";
      body += '<p class="pfn">' + esc(T("Living people are only included when Settings > Living people is on Show everything. Every email has a link to switch reminders off.")) + "</p>";
    }
    if (R && R.mail === false && on) body += '<p class="pfn">' + esc(T("Email is not switched on for this site yet, so nothing will arrive until it is.")) + "</p>";
    if (err) body += '<p class="pfn" role="alert" style="color:var(--bad,#b3261e)">' + esc(T(err)) + "</p>";
    return '<section data-pfs="rm"><div class="sth">' + esc(T("Reminders")) + "</div>" + body + "</section>";
  }
  function paint() {
    var panel = $("setp-gen"); if (!panel || !R) return;
    var cur = panel.querySelector('[data-pfs="rm"]'), t = document.createElement("div");
    t.innerHTML = html();
    if (cur) cur.replaceWith(t.firstChild); else panel.appendChild(t.firstChild);
  }

  function kindsNow() { return [].map.call(document.querySelectorAll("#modal [data-rmk]"), function (c) { return c.checked ? c.dataset.rmk : null; }).filter(Boolean); }
  function leadsNow() { return [].map.call(document.querySelectorAll("#modal [data-rml]"), function (c) { return c.checked ? +c.dataset.rml : null; }).filter(function (x) { return x !== null; }); }

  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.closest || !t.closest('#modal [data-pfs="rm"]')) return;
    if (t.id === "frRmOn") save(t.checked ? { on: 1, who: R && R.who ? R.who : "all" } : { on: 0 });
    else if (t.dataset.rmk !== undefined) { var k = kindsNow(); if (!k.length) { t.checked = true; return; } save({ kinds: k }); }
    else if (t.dataset.rml !== undefined) { var l = leadsNow(); if (!l.length) { t.checked = true; return; } save({ lead: l }); }
  });
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest('#modal [data-rmw]');
    if (b) { if (b.dataset.rmw === "all") save({ who: "all" }); else save({ who: Array.isArray(R && R.who) ? R.who : [] }); return; }
    if (t.closest("#frRmPick")) return pick();
    var s = t.closest("[data-rmsave]");
    if (s) { var ids = [].map.call(document.querySelectorAll("#gBody [data-rmid]:checked"), function (c) { return c.dataset.rmid; }); F.closeG(); save({ who: ids }); }
  });

  /* ---------- choose people ---------- */
  var sel = null;
  function rows(q) {
    q = String(q || "").toLowerCase().trim();
    return F.state.people.filter(function (p) { return !p.u && !p.c && (!q || String(p.n || "").toLowerCase().indexOf(q) >= 0); }).slice(0, 300).map(function (p) {
      return '<label class="stp" style="cursor:pointer"><div>' + esc(F.label(p)) + '</div><input type="checkbox" class="stc" data-rmid="' + esc(p.id) + '"' + (sel[p.id] ? " checked" : "") + "></label>";
    }).join("") || "<p>" + esc(T("Nobody matches that.")) + "</p>";
  }
  function pick() {
    sel = {}; (R && Array.isArray(R.who) ? R.who : []).forEach(function (id) { sel[id] = 1; });
    F.openG("<h2>" + esc(T("Choose people")) + '</h2><p>' + esc(T("Reminders will only be about the people you tick. Type a name to narrow the list.")) + '</p><input type="search" id="frRmQ" placeholder="' + esc(T("Search")) + '" autocomplete="off" style="width:100%;margin:0 0 8px"><div id="frRmL" style="max-height:48vh;overflow:auto">' + rows("") + '</div><div class="acts"><button class="btn pri" type="button" data-rmsave="1">' + esc(T("Save")) + "</button></div>");
  }
  document.addEventListener("change", function (e) { var t = e.target; if (t && t.dataset && t.dataset.rmid) { if (t.checked) sel[t.dataset.rmid] = 1; else delete sel[t.dataset.rmid]; } });
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "frRmQ") { var l = $("frRmL"); if (l) l.innerHTML = rows(e.target.value); } });

  /* the section appears (and refreshes) each time Settings opens */
  var m = $("modal");
  if (m && window.MutationObserver) new MutationObserver(function () { if (m.classList.contains("open") && !(m.querySelector('[data-pfs="rm"]'))) load(); }).observe(m, { attributes: true, attributeFilter: ["class"] });
  if (m && m.classList.contains("open")) load();
})();
