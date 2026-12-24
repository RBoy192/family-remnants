/* Add person (loaded by siteTag in src/worker.js after phone-add.js).
 * One "Add person" button that always sits in the same place: top right of the tree window on computers, and the Add button of the
 * tab bar on phones (phone-add.js, same short form). It opens a short form: a name, who they are to whom, and Add. Birth year is
 * folded under "More details", and "Full form" opens the page's own add form.
 * Nothing here adds anyone itself: it hands the answers to __frQuickAdd.add (phone-add.js), which fills in and submits the page's own
 * add form, so every rule (links, families, permissions, saving, Undo toast) stays in one place. The click-a-card Add list, the
 * right-click Add submenu and drag-a-line linking are untouched.
 * New English text here has no translations yet; it shows in English until the next translation batch. */
(function () {
  "use strict";
  var F = window.__fr, Q = window.__frQuickAdd;
  if (!F || !Q || !Q.add || !document.getElementById("view") || window.__frAddPerson) return;
  var SITE = window.__SITE || {};
  if (SITE.mode === "view") return;
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var mq = window.matchMedia("(max-width:900px)");

  var css = document.createElement("style");
  css.setAttribute("data-keep", ""); css.id = "addPersonCSS";
  css.textContent = [
    "#apBtn{position:absolute;left:16px;top:100px;z-index:7;display:flex;align-items:center;gap:7px;height:36px;padding:0 14px 0 11px;border:1px solid var(--fern);border-radius:18px;background:var(--fern);color:var(--fernink,#fff);font:600 13.5px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 1px 3px rgb(0 0 0/.15)}",
    "#apBtn:hover{filter:brightness(1.08)}#apBtn:focus-visible{outline:2px solid var(--fern);outline-offset:3px}",
    "@media(max-width:900px){#apBtn{display:none}}",
    "#apScrim{position:fixed;inset:0;z-index:80;background:rgb(10 14 16/.4)}",
    "#apBox{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:81;width:min(420px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:18px 20px 16px;box-shadow:0 12px 40px rgb(0 0 0/.3);font-family:Inter,system-ui,sans-serif}",
    "#apBox h2{margin:0 0 12px;font:600 19px 'Source Serif 4',Georgia,serif}",
    "#apBox label{display:flex;flex-direction:column;gap:5px;margin:0 0 12px;font-size:12px;font-weight:600;color:var(--mute)}",
    "#apBox input,#apBox select{height:40px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--ink);padding:0 10px;font:500 15px Inter,system-ui,sans-serif;min-width:0}",
    "#apBox input:focus,#apBox select:focus{outline:2px solid var(--fern);outline-offset:-1px}",
    "#apBox details{margin:0 0 12px}#apBox summary{cursor:pointer;color:var(--fern);font-size:13px;font-weight:600;margin-bottom:8px}",
    "#apBox .apE{margin:0 0 10px;color:#b3261e;font-size:13px}#apBox .apE:empty{display:none}",
    "html.dark #apBox .apE,html.th-dark #apBox .apE{color:#f2b8b5}",
    "#apBox .apA{display:flex;gap:8px;justify-content:flex-end;align-items:center}#apBox .apA .btn{height:38px}",
    "#apBox .apA .lnk{margin-right:auto;border:0;background:none;color:var(--mute);font:500 13px Inter,system-ui,sans-serif;text-decoration:underline;cursor:pointer;padding:0}",
    ".qa-fold{margin:0}.qa-fold summary{cursor:pointer;color:var(--fern);font:600 13px Inter,system-ui,sans-serif;padding:6px 2px}.qa-fold[open] summary{margin-bottom:8px}"
  ].join("\n");
  document.head.appendChild(css);

  var RELS = [["f", "Father", "parent", "f"], ["m", "Mother", "parent", "m"], ["B", "Brother", "sibling", "M"], ["S", "Sister", "sibling", "F"],
    ["W", "Wife", "spouse", "F"], ["H", "Husband", "spouse", "M"], ["P", "Partner", "spouse", ""], ["s", "Son", "child", "M"], ["d", "Daughter", "child", "F"]];
  function realPeople() {
    return F.state.people.filter(function (p) { return p && !p.u && !p.c && p.n; }).sort(function (a, b) { return F.label(a).localeCompare(F.label(b)); });
  }
  function startId() {
    var s = F.ui && F.ui.sel; if (s && F.P.has(s) && !F.P.get(s).u && !F.P.get(s).c) return s;
    var r = F.ui && F.ui.root; if (r && F.P.has(r)) return r;
    var a = realPeople()[0]; return a ? a.id : null;
  }
  function close() { var a = $("apBox"), b = $("apScrim"); if (a) a.remove(); if (b) b.remove(); document.removeEventListener("keydown", onKey, true); if (btn && btn.isConnected) btn.focus(); }
  function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
  function relOpts(anchor, cur) {
    var c = F.P.get(anchor) || {};
    return RELS.map(function (r) {
      var dis = (r[0] === "f" && c.f) || (r[0] === "m" && c.m) ? " disabled" : "";
      return '<option value="' + r[0] + '"' + (r[0] === cur ? " selected" : "") + dis + ">" + esc(T(r[1])) + "</option>";
    }).join("");
  }
  function defaultRel(anchor) {
    var c = F.P.get(anchor) || {};
    if (!F.children(anchor).length && !F.partners(anchor).length) return "s";
    return c.s === "F" ? "H" : c.s === "M" ? "W" : "s";
  }
  function open(id) {
    if (F.RO || SITE.mode === "view") return;
    id = id || startId(); if (!id) return;
    close();
    var sc = document.createElement("div"); sc.id = "apScrim"; sc.addEventListener("click", close);
    var b = document.createElement("div"); b.id = "apBox"; b.setAttribute("role", "dialog"); b.setAttribute("aria-modal", "true"); b.setAttribute("aria-label", T("Add person"));
    var ppl = realPeople();
    b.innerHTML = "<h2>" + esc(T("Add person")) + "</h2>"
      + '<label>' + esc(T("Name")) + '<input id="apN" type="text" autocomplete="off" placeholder="' + esc(T("Name as the family knows it")) + '"></label>'
      + '<label>' + esc(T("How are they related?")) + '<select id="apR">' + relOpts(id, defaultRel(id)) + "</select></label>"
      + '<label>' + esc(T("Adding to")) + '<select id="apW">' + ppl.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === id ? " selected" : "") + " data-i18n-skip>" + esc(F.label(p)) + "</option>"; }).join("") + "</select></label>"
      + '<details><summary>' + esc(T("More details")) + '</summary><label>' + esc(T("Birth year (optional)")) + '<input id="apY" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="' + esc(T("Optional")) + '"></label></details>'
      + '<p class="apE" id="apE" role="alert"></p>'
      + '<div class="apA"><button type="button" class="lnk" id="apFull">' + esc(T("Full form")) + '</button><button type="button" class="btn" id="apX">' + esc(T("Cancel")) + '</button><button type="button" class="btn pri" id="apGo">' + esc(T("Add")) + "</button></div>";
    document.body.appendChild(sc); document.body.appendChild(b);
    document.addEventListener("keydown", onKey, true);
    $("apW").addEventListener("change", function () { var cur = $("apR").value; $("apR").innerHTML = relOpts($("apW").value, defaultRel($("apW").value)); });
    $("apX").addEventListener("click", close);
    function pick() { var r = RELS.filter(function (x) { return x[0] === $("apR").value; })[0]; return { a: $("apW").value, role: r[2], sub: r[3], rel: r }; }
    $("apFull").addEventListener("click", function () { var a = $("apW").value; close(); setTimeout(function () { F.openDrawer(a, "add", "child"); }, 30); });
    function go() {
      var name = $("apN").value.trim(), x = pick(), er = $("apE");
      if (!name) { er.textContent = T("Type a name first."); $("apN").focus(); return; }
      var c = F.P.get(x.a) || {};
      if ((x.rel[0] === "f" && c.f) || (x.rel[0] === "m" && c.m)) { er.textContent = T("Both parents are already in the tree."); return; }
      var year = ($("apY").value || "").replace(/\D/g, "").slice(0, 4);
      close();
      Q.add(x.a, x.role, x.sub, name, year, null, null);
    }
    $("apGo").addEventListener("click", go);
    b.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); go(); } });
    setTimeout(function () { $("apN").focus(); }, 30);
  }

  var btn = null;
  function ensure() {
    var stage = $("stage"); if (!stage || F.RO || !F.ui || F.ui.page !== "tree") return;
    if ($("apBtn") && $("apBtn").parentNode === stage) return;
    btn = document.createElement("button");
    btn.type = "button"; btn.id = "apBtn";
    btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>' + esc(T("Add person")) + "</span>";
    btn.addEventListener("pointerdown", function (e) { e.stopPropagation(); }); /* not the start of a drag */
    btn.addEventListener("click", function () { open(); });
    stage.appendChild(btn);
  }
  new MutationObserver(ensure).observe($("view") || document.body, { childList: true, subtree: true });
  ensure();
  window.__frAddPerson = { open: open };
})();
