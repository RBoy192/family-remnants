/* History timeline for familyremnants.com tree pages (loaded by siteTag in src/worker.js after records.js).
 * Replaces the plain "Change log" list on the History page with a browsable timeline of state.log:
 *  newest first, grouped by day, each row in plain words with what changed (old -> new), filters by person, editor and
 *  kind of change, and a one-tap "Undo this change" that first shows a preview (what it is now, what it goes back to).
 * Undoing is itself a logged change, so it shows up here too and can be undone again. Rows from before changes were
 * recorded field by field (no entry.d) are listed without Undo; "Earlier versions" on the same page still goes back whole.
 * It reaches the page through window.__fr.timeline (tree.js calls mount() after it draws History) and window.__frRecords.
 */
(function () {
  "use strict";
  var F = window.__fr, R = window.__frRecords;
  if (!F || !R) return;
  var S = window.__SITE || {}, VIEW = S.mode === "view";
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var st = { q: "", by: "", kind: "", n: 40 };
  var KINDS = { facts: "Dates, names and details", links: "Family links", people: "People added or removed", docs: "Stories and files", undo: "Undone or restored" };

  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.textContent = [
    ".tl-bar{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 14px}",
    ".tl-bar input,.tl-bar select{height:40px;border:1px solid var(--line);border-radius:9px;padding:0 12px;background:var(--card);color:var(--ink);font:inherit;font-size:14px;min-width:0}",
    ".tl-bar input{flex:2 1 180px}.tl-bar select{flex:1 1 150px}",
    ".tl-day{position:sticky;top:0;z-index:1;margin:16px 0 6px;padding:6px 0;background:var(--bg,var(--card));font:600 15px 'Source Serif 4',Georgia,serif;color:var(--ink);border-bottom:1px solid var(--line)}",
    ".tl-row{padding:12px 0;border-bottom:1px solid var(--line)}",
    ".tl-row>.tl-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}",
    ".tl-row b{font-weight:600;font-size:15.5px;line-height:1.35;overflow-wrap:anywhere}",
    ".tl-row small{color:var(--mute);font-size:13px}",
    ".tl-row .rc-ch{font-size:14px;margin-top:6px}",
    ".tl-row .btn{height:40px;padding:0 16px;font-size:14px;margin-top:8px}",
    ".tl-note{color:var(--mute);font-size:13px;margin:6px 0 0}",
    ".tl-more{margin:14px 0 4px}",
    ".tl-empty{padding:18px 0;color:var(--mute)}",
    "@media(max-width:600px){.tl-row .btn{width:100%}.tl-bar input,.tl-bar select{flex:1 1 100%}}"
  ].join("\n");
  document.head.appendChild(css);

  function kindOf(e) {
    if (/^(Undid|Redid|Went back)/.test(e.m || "")) return "undo";
    var d = e.d || [];
    if (d.some(function (it) { return (it.a || it.r) && it.i; })) return "people";
    if (d.some(function (it) { return it.k === "docs"; })) return "docs";
    if (d.length && d.every(function (it) { return it.f || it.k === "f" || it.k === "m" || it.k === "ft" || it.k === "mt" || it.k === "tw" || (it.a || it.r); })) return "links";
    return "facts";
  }
  /* "Added a date of birth for Sam" when one field of one person changed; otherwise the message the change was logged with */
  function plain(e) {
    var u = /^(Undid|Redid)/.exec(e.m || ""), t = plain0(e);
    return u ? (u[1] === "Undid" ? "Undone: " : "Redone: ") + t.charAt(0).toLowerCase() + t.slice(1) : t;
  }
  function plain0(e) {
    var d = e.d;
    if (d && d.length === 1 && d[0].k && d[0].k !== "docs" && !d[0].a && !d[0].r && !d[0].big && d[0].i) {
      var it = d[0], who = R.nameOf(it.i), f = R.fieldName(it.k), lf = f.charAt(0).toLowerCase() + f.slice(1);
      if (who && it.k !== "f" && it.k !== "m") return (!it.o ? "Added " : !it.n ? "Removed " : "Changed ") + (!it.o ? (/^[aeiou]/i.test(lf) ? "an " : "a ") : "the ") + lf + " " + (!it.o ? "for " : !it.n ? "from " : "of ") + who;
    }
    return e.m || "Change";
  }
  function dayLabel(t) {
    var d = new Date(t); if (isNaN(d)) return "Earlier";
    var n = new Date(), a = new Date(n.getFullYear(), n.getMonth(), n.getDate()), b = new Date(d.getFullYear(), d.getMonth(), d.getDate()), diff = Math.round((a - b) / 864e5);
    if (diff === 0) return "Today"; if (diff === 1) return "Yesterday";
    try { return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); } catch (e) { return String(t).slice(0, 10); }
  }
  function timeTxt(t) { try { return new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } }
  function hay(e) { var s = String(e.m || ""); (e.d || []).forEach(function (it) { if (it.i) s += " " + R.nameOf(it.i) + " " + (it.nm || ""); if (it.f) s += " " + it.f.map(R.nameOf).join(" "); }); return s.toLowerCase(); }

  function list() {
    var log = F.state.log || [], out = [];
    for (var i = log.length - 1; i >= 0; i--) { var e = log[i]; if (e && e.m && !e.dx) out.push({ e: e, i: i, k: kindOf(e) }); }
    return out;
  }
  function html() {
    var all = list(), by = {}; all.forEach(function (r) { by[r.e.by || ""] = 1; });
    var q = st.q.trim().toLowerCase(), rows = all.filter(function (r) { return (!st.kind || r.k === st.kind) && (!st.by || (r.e.by || "") === (st.by === "~" ? "" : st.by)) && (!q || hay(r.e).indexOf(q) >= 0); });
    var h = "<p style='font-size:12.5px'>Every change to the tree, newest first. Saved with the tree, so everyone sees it. Set your name in Settings so family know who made a change.</p>"
      + "<div class='tl-bar'><input type='search' id='tlQ' value='" + esc(st.q) + "' placeholder='Find a person or a word' aria-label='Find a person or a word' autocomplete='off' data-i18n-skip>"
      + "<select id='tlBy' aria-label='Who made the change'><option value=''>Everyone</option>" + Object.keys(by).sort().map(function (b) { return "<option value='" + esc(b || "~") + "'" + ((b || "~") === st.by ? " selected" : "") + " data-i18n-skip>" + esc(b || "Someone") + "</option>"; }).join("") + "</select>"
      + "<select id='tlKind' aria-label='Kind of change'><option value=''>Any kind</option>" + Object.keys(KINDS).map(function (k) { return "<option value='" + k + "'" + (k === st.kind ? " selected" : "") + ">" + KINDS[k] + "</option>"; }).join("") + "</select></div>";
    if (!rows.length) return h + "<div class='tl-empty'>" + (all.length ? "Nothing matches. Clear the boxes above to see every change." : "No changes recorded yet.") + "</div>";
    var day = "", shown = rows.slice(0, st.n);
    shown.forEach(function (r) {
      var e = r.e, dl = dayLabel(e.t);
      if (dl !== day) { day = dl; h += "<div class='tl-day'>" + esc(dl) + "</div>"; }
      var can = !VIEW && !F.RO && e.d && e.d.some(R.undoable);
      h += "<div class='tl-row'><div class='tl-h'><b data-i18n-skip>" + esc(plain(e)) + "</b></div><small><span data-i18n-skip>" + esc(e.by || "") + "</span>" + (e.by ? "" : "<span>Someone</span>") + " \u00b7 " + esc(timeTxt(e.t)) + "</small>";
      if (e.d && e.d.length) h += "<ul class='rc-ch'>" + e.d.slice(0, 8).map(function (it) { return R.itemHTML(it, null); }).join("") + (e.d.length > 8 ? "<li class='k'>and " + (e.d.length - 8) + " more</li>" : "") + "</ul>";
      else if (e.dn) h += "<p class='tl-note'>A big change (" + e.dn + " things). Use Earlier versions to go back.</p>";
      if (can) h += "<button class='btn' type='button' data-tlask='" + r.i + "'>Undo this change</button>";
      h += "</div>";
    });
    if (rows.length > shown.length) h += "<div class='tl-more'><button class='btn' type='button' data-tlmore='1'>Show " + Math.min(40, rows.length - shown.length) + " more (" + (rows.length - shown.length) + " older)</button></div>";
    return h;
  }
  function mount() { var box = document.getElementById("tlBox"); if (box) box.innerHTML = html(); }
  function redraw(keep) { var box = document.getElementById("tlBox"); if (!box) return; var a = document.activeElement, id = a && a.id, pos = a && a.selectionStart; box.innerHTML = html(); if (keep && id) { var n = document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } } }

  function ask(i) {
    var e = (F.state.log || [])[i], pv = R.previewUndo(i); if (!e || !pv) return;
    if (!pv.can) { F.openG("<h2>Can\u2019t undo this one</h2><p>The people or couples in this change are no longer in the tree, or you can only change your own details. Use Earlier versions on the History page to go back further.</p><div class='acts'><button class='btn' type='button' data-histlist='1'>Back to History</button></div>", true); return; }
    F.openG("<h2>Undo this change?</h2><p><b data-i18n-skip>" + esc(plain(e)) + "</b><br><small data-i18n-skip>" + esc(e.by || "Someone") + " \u00b7 " + esc(dayLabel(e.t)) + ", " + esc(timeTxt(e.t)) + "</small></p>"
      + "<p>This is what it looks like now, and what it goes back to:</p><ul class='rc-ch'>" + pv.rows.join("") + "</ul>"
      + (pv.stuck ? "<p class='tl-note'>" + pv.stuck + (pv.stuck === 1 ? " part of this change can\u2019t be put back on its own and stays as it is." : " parts of this change can\u2019t be put back on their own and stay as they are.") + "</p>" : "")
      + "<p class='tl-note'>Later changes stay. Undoing is saved in this list too, so you can undo it again.</p>"
      + "<div class='acts'><button class='btn pri' type='button' data-tlgo='" + i + "'>Undo this change</button><button class='btn' type='button' data-histlist='1'>Cancel</button></div>", true);
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target, b; if (!t || !t.closest) return;
    if ((b = t.closest("[data-tlask]"))) { ev.stopPropagation(); ask(+b.dataset.tlask); return; }
    if ((b = t.closest("[data-tlgo]"))) { ev.stopPropagation(); R.undoEntry(+b.dataset.tlgo, null, true); F.closeG(); F.toast("Change undone"); setTimeout(function () { var h = document.getElementById("histB"); if (h) h.click(); }, 0); return; }
    if (t.closest("[data-tlmore]")) { st.n += 40; redraw(false); }
  }, true);
  document.addEventListener("input", function (ev) { var t = ev.target; if (t && t.id === "tlQ") { st.q = t.value; st.n = 40; redraw(true); } });
  document.addEventListener("change", function (ev) { var t = ev.target; if (!t) return; if (t.id === "tlBy") { st.by = t.value; st.n = 40; redraw(false); } else if (t.id === "tlKind") { st.kind = t.value; st.n = 40; redraw(false); } });
  F.timeline = { mount: mount, on: true };
})();
