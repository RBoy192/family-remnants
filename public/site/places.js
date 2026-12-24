/* Old place names (public/site/places.js)
 *
 * A place keeps the name it had when the event happened ("Bombay, British India"). Its name today is kept with the tree in
 * state.plc = { "<old name, lower case>": { o: "Bombay, British India", n: "Mumbai, India" } }, so:
 *  - the details pane shows "Now Mumbai, India" under the place (and "(now ...)" in view-only details);
 *  - the map looks the place up by today's name (window.__frPlaces.geoName) and labels the pin with both;
 *  - Missing info and mistakes > All places shows today's name and has a "Today's name" button; renaming a place keeps it.
 */
(function () {
  "use strict";
  var F = window.__fr; if (!F) return;
  var esc = F.esc;
  function key(s) { return String(s || "").trim().replace(/\s+/g, " ").toLowerCase(); }
  function store() { var s = F.state; return s && s.plc && typeof s.plc === "object" ? s.plc : {}; }
  function now(place) { var e = store()[key(place)]; return e && e.n && key(e.n) !== key(place) ? e.n : ""; }
  function geoName(place) { return now(place) || place; }
  function label(place) { var n = now(place); return n ? place + " (now " + n + ")" : place; }
  function setNow(place, n) {
    place = String(place || "").trim(); n = String(n || "").trim(); if (!place) return;
    var k = key(place), cur = now(place); if (n === cur) return;
    var before = F.snapshot(), st = F.state;
    if (!st.plc || typeof st.plc !== "object") st.plc = {};
    if (n && key(n) !== k) st.plc[k] = { o: place, n: n }; else { delete st.plc[k]; if (!Object.keys(st.plc).length) delete st.plc; }
    F.commit(n ? "Today's name for " + place + ": " + n : "Removed today's name for " + place, before);
  }
  /* records.js renames a place everywhere: today's name goes with it */
  function rename(from, to) {
    var st = F.state; if (!st.plc) return;
    from.forEach(function (f) { var e = st.plc[key(f)]; if (!e || key(f) === key(to)) return; delete st.plc[key(f)]; if (!st.plc[key(to)] && key(e.n) !== key(to)) st.plc[key(to)] = { o: to, n: e.n }; });
  }
  window.__frPlaces = { now: now, geoName: geoName, label: label, set: setNow, rename: rename, edit: edit };

  var css = document.createElement("style"); css.setAttribute("data-keep", "");
  css.textContent = [
    ".pnow{margin:-4px 0 10px;font:12.5px/1.45 Inter,sans-serif;color:var(--mute);display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}",
    ".pnow b{font-weight:600;color:var(--ink);opacity:.85}",
    ".pnow button{border:0;background:none;padding:2px 0;color:var(--fern);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px;text-decoration-color:color-mix(in srgb,var(--fern) 45%,transparent)}",
    ".pnow button:hover{text-decoration-color:currentColor}",
    ".pnow-in{display:block;margin-top:2px;font:12.5px/1.45 Inter,sans-serif;color:var(--mute)}",
    ".rc-pl .pnw{display:block;font-size:12.5px;color:var(--mute)}"
  ].join("\n");
  document.head.appendChild(css);

  function edit(place) {
    place = String(place || "").trim(); if (!place) return;
    var n = now(place);
    F.openG("<h2>What is this place called today?</h2><p><b data-i18n-skip>" + esc(place) + "</b></p>"
      + "<p>Keep the name as it was at the time. If the town, region or country has a different name today, add it here. The map uses today's name.</p>"
      + "<form class='ed' id='plNowF' data-own='1' novalidate><label>Name today<input type='text' name='n' value='" + esc(n) + "' placeholder='Town, region, country' autocomplete='off' data-i18n-skip></label>"
      + "<div class='acts'><button class='btn pri' type='submit'>Save</button>" + (n ? "<button class='btn' type='button' data-plnowdel='1'>Remove today's name</button>" : "") + "<button class='btn' type='button' data-plnowx='1'>Cancel</button></div></form>");
    var f = document.getElementById("plNowF");
    setTimeout(function () { f.n.focus(); }, 30);
    f.addEventListener("submit", function (e) { e.preventDefault(); var v = f.n.value; F.closeG(); setNow(place, v); deco(); });
    f.addEventListener("click", function (e) {
      if (e.target.closest("[data-plnowx]")) F.closeG();
      else if (e.target.closest("[data-plnowdel]")) { F.closeG(); setNow(place, ""); deco(); }
    });
  }

  /* ---------- details pane ---------- */
  var FIELDS = /^(pl|dp|bp|mp_.+)$/, FACTS = { "Birth place": "pl", "Death place": "dp", "Burial place": "bp" };
  var busy = false;
  function deco() {
    var body = document.getElementById("dbody"); if (!body) return;
    busy = true;
    try {
      var p = F.P.get(body.dataset.pid);
      body.querySelectorAll("form.ed input[type=text]").forEach(function (inp) {
        if (!FIELDS.test(inp.name || "")) return;
        var lab = inp.closest("label") || inp, box = lab.nextElementSibling, v = inp.value.trim();
        if (!box || !box.classList.contains("pnow") || box.dataset.for !== inp.name) { box = document.createElement("div"); box.className = "pnow"; box.dataset.for = inp.name; lab.parentNode.insertBefore(box, lab.nextSibling); }
        var n = v ? now(v) : "", ro = inp.readOnly || inp.disabled || F.RO;
        var html = !v ? "" : n ? "<span><span>Now</span> <b data-i18n-skip>" + esc(n) + "</b></span>" + (ro ? "" : "<button type='button' data-plnow='" + esc(inp.name) + "'>Change</button>")
          : ro ? "" : "<button type='button' data-plnow='" + esc(inp.name) + "'>Has a different name today?</button>";
        box.hidden = !html;
        if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; if (window.__i18n) window.__i18n.scan(box); }
      });
      body.querySelectorAll("dl.facts dt").forEach(function (dt) {
        var en = window.__i18n ? window.__i18n.src(dt.firstChild) : dt.textContent, k = FACTS[String(en).trim()]; if (!k || !p) return;
        var dd = dt.nextElementSibling, n = p[k] ? now(p[k]) : "", box = dd && dd.querySelector(".pnow-in"); if (!dd) return;
        if (!n) { if (box) box.remove(); return; }
        var html = "<span>Now</span> <span data-i18n-skip>" + esc(n) + "</span>";
        if (!box) { box = document.createElement("span"); box.className = "pnow-in"; dd.appendChild(box); }
        if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; if (window.__i18n) window.__i18n.scan(box); }
      });
    } finally { setTimeout(function () { busy = false; }, 0); }
  }
  var raf = 0;
  function soon() { if (busy || raf) return; raf = requestAnimationFrame(function () { raf = 0; deco(); }); }
  document.addEventListener("change", function (e) { if (e.target && e.target.matches && e.target.matches("form.ed input[type=text]") && FIELDS.test(e.target.name || "")) setTimeout(deco, 0); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-plnow]"); if (!b) return;
    e.preventDefault();
    var box = b.closest(".pnow"), lab = box && box.previousElementSibling, inp = lab && (lab.matches("input") ? lab : lab.querySelector('input[name="' + b.dataset.plnow + '"]'));
    if (inp && inp.value.trim()) edit(inp.value.trim());
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-rcnow]"); if (!b) return;
    e.preventDefault(); edit(b.dataset.rcnow);
  });
  function start() { var body = document.getElementById("dbody"); if (!body) return; new MutationObserver(soon).observe(body, { childList: true, subtree: true }); deco(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
