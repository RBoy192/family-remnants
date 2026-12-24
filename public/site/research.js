// Research notes: a private to-do list and free notes on each person (p.rn), plus the "Research" page (side menu > Extras)
// that lists every open item across the tree. Data on a person: p.rn = { nt: "free notes", t: [{ id, x, d: 1 when done, due: "YYYY-MM-DD", pr: "h" | "l" }] }.
// Private by design: the worker never sends p.rn to view links or to "own details" invites (src/worker.js), the tree
// page's GEDCOM export, reports and family book never read it, and this script does not even start on those pages.
// The only way it leaves the tree is the owner's own "Download open items" button on the Research page.
(function () {
  "use strict";
  var S = window.__SITE || {}, F = window.__fr;
  if (!F || !F.docs || !F.pages) return;
  if (S.mode === "view" || S.mode === "own" || S.role === "own" || S.mode === "local") return;
  if (document.documentElement.classList.contains("fr-lite")) return; // /start before signing in
  var esc = F.esc;
  // Research is a Plus feature. Without Plus, notes already saved stay readable and can be downloaded, but nothing can be added or changed.
  var plusOK = function () { return !window.FRPlus || window.FRPlus.can("research"); };
  var canEdit = function () { return !F.RO && plusOK(); };
  var real = function (p) { return !!p && !p.u && !p.c; };
  var notes = function (p) { return (p && p.rn) || {}; };
  var items = function (p) { return Array.isArray(notes(p).t) ? notes(p).t : []; };
  var today = function () { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
  var uid = function () { return "R" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); };
  var PR = { h: "High", l: "Low" };

  function dueChip(t) {
    if (!t.due) return "";
    var late = !t.d && t.due < today();
    var d = new Date(t.due + "T12:00:00"), txt = isNaN(d) ? t.due : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    return '<span class="rn-chip' + (late ? " late" : "") + '">' + (late ? "Overdue · " : "Due ") + esc(txt) + "</span>";
  }
  function prChip(t) { return PR[t.pr] ? '<span class="rn-chip pr-' + t.pr + '">' + PR[t.pr] + " priority</span>" : ""; }

  function row(id, t) {
    return '<li class="rn-it' + (t.d ? " done" : "") + '"><label><input type="checkbox" data-rnck="' + esc(id + "|" + t.id) + '"' + (t.d ? " checked" : "") + (canEdit() ? "" : " disabled") + '> <span>' + esc(t.x) + "</span></label>" +
      dueChip(t) + prChip(t) + (canEdit() ? '<button type="button" class="rn-x" data-rndel="' + esc(id + "|" + t.id) + '" aria-label="Remove this item" title="Remove">×</button>' : "") + "</li>";
  }

  function section(id) {
    var p = F.P.get(id); if (!real(p)) return "";
    var its = items(p).slice().sort(function (a, b) { return (a.d ? 1 : 0) - (b.d ? 1 : 0); });
    var open = its.filter(function (t) { return !t.d; }).length;
    if (!plusOK() && !its.length && !notes(p).nt) return "";
    var h = '<div class="rel rn-sec" data-rnsec="' + esc(id) + '"><h3>Research notes' + (open ? ' <small class="rn-n">' + open + " open</small>" : "") + '</h3>' +
      '<p class="rn-priv">Private: only you and anyone you let edit can see these. They are never in view links, invites, reports or exports.</p>';
    if (its.length) h += '<ul class="rn-list">' + its.map(function (t) { return row(id, t); }).join("") + "</ul>";
    if (canEdit()) {
      h += '<form class="rn-add" data-rnadd="' + esc(id) + '"><input type="text" name="x" maxlength="200" placeholder="Something to find out, for example: find the census record" aria-label="New research item">' +
        '<select name="pr" aria-label="Priority"><option value="">Normal</option><option value="h">High</option><option value="l">Low</option></select>' +
        '<input type="date" name="due" aria-label="Due date"><button type="submit" class="rn-b">Add</button></form>' +
        '<label class="rn-nl">Notes<textarea data-rnnote="' + esc(id) + '" rows="3" maxlength="6000" placeholder="Where you looked, who to ask, what you found">' + esc(notes(p).nt || "") + "</textarea></label>";
    } else {
      if (notes(p).nt) h += '<p class="rn-nt">' + esc(notes(p).nt).replace(/\n/g, "<br>") + "</p>";
      if (!F.RO && !plusOK()) h += '<p class="rn-priv">Adding or changing research notes is part of Plus. Yours are kept, and you can still read them and download the open items.</p><div class="rn-pl"><button type="button" class="rn-b" data-rnplus="1">Get Plus</button> <button type="button" class="rn-b ghost" data-rndl="1">Download open items</button></div>';
    }
    return h + "</div>";
  }

  F.docs.push({ own: function () { return false; }, html: function (id) { var p = F.P.get(id); return !F.RO && real(p) ? section(id) : ""; } });

  // saves go through the normal commit, so versions, backups and undo keep working; the log line never repeats the note
  function save(id, msg, fn) {
    var p = F.P.get(id); if (!p || !canEdit()) return;
    var before = F.snapshot(), rn = p.rn ? JSON.parse(JSON.stringify(p.rn)) : {};
    fn(rn);
    if (Array.isArray(rn.t) && !rn.t.length) delete rn.t;
    if (!rn.nt) delete rn.nt;
    if (Object.keys(rn).length) p.rn = rn; else delete p.rn;
    F.commit(F.label(p) + ": " + msg, before);
    refresh(id);
  }
  function refresh(id) {
    var el = document.querySelector('[data-rnsec="' + id.replace(/"/g, "") + '"]');
    if (el) { var t = document.createElement("div"); t.innerHTML = section(id); if (t.firstChild) el.replaceWith(t.firstChild); }
    if (F.ui && F.ui.page === "research") F.render(false);
  }
  function find(rn, tid) { return (rn.t || []).filter(function (t) { return t.id === tid; })[0]; }

  // ---- the Research page ----
  var flt = { s: "open", w: "", q: "" }; // state: open | done | all; when: "" | late | week; text search
  function all() {
    var out = [];
    F.P.forEach(function (p) { if (real(p)) items(p).forEach(function (t) { out.push({ p: p, t: t }); }); });
    return out;
  }
  function passes(r) {
    var t = r.t;
    if (flt.s === "open" && t.d) return false;
    if (flt.s === "done" && !t.d) return false;
    if (flt.w === "late" && (t.d || !t.due || t.due >= today())) return false;
    if (flt.w === "week") { var lim = new Date(Date.now() + 7 * 864e5), l = lim.getFullYear() + "-" + ("0" + (lim.getMonth() + 1)).slice(-2) + "-" + ("0" + lim.getDate()).slice(-2); if (t.d || !t.due || t.due > l) return false; }
    if (flt.w === "hi" && t.pr !== "h") return false;
    if (flt.q) { var q = flt.q.toLowerCase(); if ((t.x + " " + F.label(r.p)).toLowerCase().indexOf(q) < 0) return false; }
    return true;
  }
  function chips(key, opts) {
    return opts.map(function (o) { return '<button type="button" class="chip' + (flt[key] === o[0] ? " on" : "") + '" data-rnf="' + key + "|" + o[0] + '">' + o[1] + "</button>"; }).join("");
  }
  var rank = function (t) { return (t.d ? 4 : 0) + (t.pr === "h" ? 0 : t.pr === "l" ? 2 : 1); };
  F.pages.research = {
    view: function () {
      var rows = all(), shown = rows.filter(passes), openN = rows.filter(function (r) { return !r.t.d; }).length;
      var g = {}; shown.forEach(function (r) { (g[r.p.id] = g[r.p.id] || { p: r.p, a: [] }).a.push(r.t); });
      var gs = Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return F.label(a.p).localeCompare(F.label(b.p)); });
      var h = '<div class="crumb">Research</div><div class="head"><div><h1>Research</h1><p>Your private to-do list for the family history, from every person\'s Research notes. ' + (openN ? openN + " open." : "Nothing open.") + '</p></div>' +
        '<div class="chips"><button class="chip" type="button" data-rndl="1">Download open items</button></div></div>' +
        '<div class="rn-bar"><div class="rn-fl">' + chips("s", [["open", "Open"], ["done", "Done"], ["all", "All"]]) + '</div><div class="rn-fl">' +
        chips("w", [["", "Any date"], ["late", "Overdue"], ["week", "Due this week"], ["hi", "High priority"]]) + '</div>' +
        '<input type="search" class="rn-q" data-rnq="1" placeholder="Search items or people" aria-label="Search research items" value="' + esc(flt.q) + '"></div>';
      if (!gs.length) return h + '<p class="rn-empty">' + (rows.length ? "Nothing matches these filters." : "No research items yet. Open anyone's card and add one under Research notes.") + "</p>";
      return h + gs.map(function (x) {
        x.a.sort(function (a, b) { return rank(a) - rank(b) || (a.due || "9").localeCompare(b.due || "9"); });
        return '<section class="rn-grp"><h2><button type="button" class="rn-lk" data-rnopen="' + esc(x.p.id) + '">' + esc(F.label(x.p)) + "</button></h2><ul class=\"rn-list\">" + x.a.map(function (t) { return row(x.p.id, t); }).join("") + "</ul></section>";
      }).join("");
    },
    after: function () {}
  };

  function download() {
    var by = {}; all().filter(function (r) { return !r.t.d; }).forEach(function (r) { (by[r.p.id] = by[r.p.id] || { p: r.p, a: [] }).a.push(r.t); });
    var lines = ["Open research items", ""];
    Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return F.label(a.p).localeCompare(F.label(b.p)); }).forEach(function (x) {
      lines.push(F.label(x.p));
      x.a.forEach(function (t) { lines.push("  [ ] " + t.x + (t.due ? " (due " + t.due + ")" : "") + (t.pr === "h" ? " (high priority)" : "")); });
      lines.push("");
    });
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
    a.download = "open-research-items.txt"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---- the side menu button (moved into Extras by share.js) ----
  var after = document.querySelector('.side .nav[data-page="interview"]') || document.querySelector('.side .nav[data-page="files"]');
  if (after) {
    var nb = document.createElement("button");
    nb.className = "nav"; nb.type = "button"; nb.dataset.page = "research";
    nb.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.9-4.9M8 10.5l1.8 1.8L13 9"/></svg> Research';
    after.parentNode.insertBefore(nb, after.nextSibling);
  }

  // ---- events ----
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.dataset) return;
    if (t.dataset.rnck) { var k = t.dataset.rnck.split("|"); save(k[0], t.checked ? "research item done" : "research item reopened", function (rn) { var x = find(rn, k[1]); if (x) { if (t.checked) x.d = 1; else delete x.d; } }); }
    else if (t.dataset.rnnote) { var v = t.value.trim().slice(0, 6000); if (v !== (notes(F.P.get(t.dataset.rnnote)).nt || "")) save(t.dataset.rnnote, "research notes changed", function (rn) { rn.nt = v; }); }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f || !f.dataset || !f.dataset.rnadd) return;
    e.preventDefault();
    var x = (f.elements.x.value || "").trim().slice(0, 200); if (!x) { f.elements.x.focus(); return; }
    var due = /^\d{4}-\d{2}-\d{2}$/.test(f.elements.due.value) ? f.elements.due.value : "", pr = f.elements.pr.value;
    save(f.dataset.rnadd, "research item added", function (rn) { var it = { id: uid(), x: x }; if (due) it.due = due; if (pr === "h" || pr === "l") it.pr = pr; rn.t = (rn.t || []).concat([it]); });
  });
  document.addEventListener("input", function (e) {
    var t = e.target; if (!t || !t.dataset || !t.dataset.rnq) return;
    flt.q = t.value; F.render(false);
    var q = document.querySelector("[data-rnq]"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  });
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("[data-rndel]"))) { var k = b.dataset.rndel.split("|"); save(k[0], "research item removed", function (rn) { rn.t = (rn.t || []).filter(function (x) { return x.id !== k[1]; }); }); return; }
    if ((b = t.closest("[data-rnf]"))) { var kv = b.dataset.rnf.split("|"); flt[kv[0]] = kv[1]; F.render(false); return; }
    if (t.closest("[data-rndl]")) { download(); return; }
    if (t.closest("[data-rnplus]")) { var nv = document.querySelector('.side .nav[data-page="research"]'); if (!(window.__frPlusPreview && nv && window.__frPlusPreview(nv)) && window.FRPlus) window.FRPlus.lock("research"); return; }
    if ((b = t.closest("[data-rnopen]")) && window.__tree && window.__tree.go) { window.__tree.go(b.dataset.rnopen); }
  });

  var css = document.createElement("style");
  css.textContent = [
    ".rn-priv{margin:0 0 8px;font-size:12.5px;color:var(--mute)}",
    ".rn-n{font:500 12px Inter,system-ui,sans-serif;color:var(--fernink);margin-inline-start:6px}",
    ".rn-list{list-style:none;margin:0 0 10px;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".rn-it{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);font:14px/1.4 Inter,system-ui,sans-serif}",
    ".rn-it label{display:flex;gap:8px;align-items:flex-start;flex:1 1 180px;cursor:pointer;color:var(--ink)}",
    ".rn-it.done label span{text-decoration:line-through;color:var(--mute)}",
    ".rn-it input[type=checkbox]{margin-top:3px;accent-color:var(--fern)}",
    ".rn-chip{font-size:12px;padding:1px 8px;border-radius:10px;border:1px solid var(--line);color:var(--mute);white-space:nowrap}",
    ".rn-chip.late,.rn-chip.pr-h{color:var(--danger,#a33);border-color:currentColor}",
    ".rn-sec .rn-x,.rn-it .rn-x{all:unset;box-sizing:border-box;cursor:pointer;font:18px/1 Inter,system-ui,sans-serif;color:var(--mute);padding:2px 6px;border-radius:6px;margin-inline-start:auto}",
    ".rn-it .rn-x:hover{color:var(--ink);background:var(--line)}",
    ".rn-it .rn-x:focus-visible,.rn-grp .rn-lk:focus-visible,.rn-add .rn-b:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    ".rn-pl{display:flex;gap:8px;flex-wrap:wrap}.rn-pl .rn-b.ghost{background:none;color:var(--ink);border:1px solid var(--line)}",
    ".rn-pl .rn-b,.rn-add .rn-b{all:unset;box-sizing:border-box;cursor:pointer;font:500 14px Inter,system-ui,sans-serif;padding:7px 14px;border-radius:8px;background:var(--fern);color:#fff}",
    ".rn-grp h2 .rn-lk{all:unset;cursor:pointer;font:inherit;color:var(--ink)}",
    ".rn-grp h2 .rn-lk:hover{text-decoration:underline}",
    ".rn-add{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}",
    ".rn-add input[type=text]{flex:1 1 100%;min-width:0}",
    ".rn-add input,.rn-add select,.rn-nl textarea{font:14px Inter,system-ui,sans-serif;padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)}",
    ".rn-nl{display:block;font-size:12.5px;color:var(--mute)}",
    ".rn-nl textarea{display:block;width:100%;box-sizing:border-box;margin-top:4px;resize:vertical}",
    ".rn-nt{font-size:14px;color:var(--ink)}",
    ".rn-bar{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin:0 0 16px}",
    ".rn-fl{display:flex;flex-wrap:wrap;gap:6px}",
    ".rn-fl .chip{height:32px;padding:0 12px;font:13px Inter,system-ui,sans-serif;color:var(--ink)}",
    ".rn-fl .chip.on{color:var(--fernink);border-color:var(--fern)}",
    ".rn-q{flex:1 1 200px;min-width:0;font:14px Inter,system-ui,sans-serif;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)}",
    ".rn-grp{margin:0 0 18px}",
    ".rn-grp h2{font:600 1.15rem 'Source Serif 4',Georgia,serif;margin:0 0 8px}",
    ".rn-empty{color:var(--mute)}"
  ].join("\n");
  document.head.appendChild(css);
})();
