/* Drag-and-drop and paste (Ctrl+V / Cmd+V) for the Files page. A dropped or pasted file asks who it is for, then opens the
 * normal "Add a story or document" form with the file already chosen, so the same size limit, space left and upload path apply.
 * (The Scan a document dialog does its own drop and paste in scan.js.) Not loaded for view-only links. */
(function () {
  "use strict";
  var F = window.__fr, S = window.__SITE || {};
  if (!F || !F.openStory || S.mode === "view" || !document.getElementById("view")) return;
  var $ = function (id) { return document.getElementById(id); };
  var css = document.createElement("style");
  css.setAttribute("data-keep", ""); css.id = "dropCSS";
  css.textContent = [
    ".fdrop{margin:12px 0 0;border:2px dashed var(--line);border-radius:12px;padding:16px 14px;text-align:center;color:var(--mute);font-size:14px;background:transparent;transition:border-color .15s,background .15s,color .15s}",
    ".fdrop.over{border-color:var(--fern);background:color-mix(in srgb,var(--fern) 12%,transparent);color:var(--ink)}",
    ".fdrop b{color:var(--ink);font-weight:600}",
    ".fd-hits{display:flex;flex-direction:column;gap:6px;margin:10px 0}",
    ".fd-hits button{text-align:left;min-height:40px;padding:0 12px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;font:inherit}",
    ".fd-hits button:hover,.fd-hits button:focus-visible{border-color:var(--fern)}",
    ".fth{cursor:zoom-in}",
    ".fprev{position:fixed;z-index:9999;pointer-events:none;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:6px;box-shadow:0 8px 30px rgb(16 24 40/.28)}",
    ".fprev img{display:block;max-width:min(320px,calc(100vw - 28px));max-height:min(320px,calc(100vh - 28px));object-fit:contain;border-radius:6px}",
    ".fd-q{width:100%;height:40px;border:1px solid var(--line);border-radius:9px;padding:0 10px;background:var(--card);color:var(--ink);font:inherit}"
  ].join("\n");
  document.head.appendChild(css);

  var pending = null;
  var onFiles = function () { return F.ui && F.ui.page === "files" && !$("gmodal").classList.contains("open"); };
  var hasFiles = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, "Files") >= 0; };
  var zone = function () { return $("fDrop"); };
  var mark = function (on) { var z = zone(); if (z) z.classList.toggle("over", on); };

  document.addEventListener("dragover", function (e) { if (!onFiles() || !hasFiles(e)) return; e.preventDefault(); mark(true); });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) mark(false); });
  document.addEventListener("drop", function (e) {
    if (!onFiles() || !hasFiles(e)) return;
    e.preventDefault(); mark(false);
    var fl = e.dataTransfer.files; if (fl && fl.length) take(fl);
  });
  document.addEventListener("paste", function (e) {
    if (!onFiles()) return;
    var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    var fl = e.clipboardData && e.clipboardData.files; if (!fl || !fl.length) return;
    e.preventDefault(); take(fl);
  });

  function take(fl) {
    pending = fl[0];
    if (fl.length > 1) F.toast("One file at a time: using " + pending.name + ".");
    ask("");
  }
  function hitsHTML(q) {
    var hits = F.findPeople(q || "").filter(function (p) { return F.ownOK(p.id); }).slice(0, 8);
    return hits.length ? hits.map(function (p) { return "<button type='button' data-fdp='" + F.esc(p.id) + "'>" + F.esc(F.label(p)) + "</button>"; }).join("") : "<p style='color:var(--mute)'>No one by that name yet.</p>";
  }
  function ask(q) {
    var h = $("fdHits");
    if (h && pending && $("gmodal").classList.contains("open")) { h.innerHTML = hitsHTML(q); return; }
    F.openG("<h2>Who is this file for?</h2><p>" + F.esc(pending.name) + "</p>"
      + "<input class='fd-q' id='fdQ' type='text' placeholder='Type a name' autocomplete='off'>"
      + "<div class='fd-hits' id='fdHits'>" + hitsHTML("") + "</div>"
      + "<div class='acts'><button class='btn' type='button' data-gclose='1'>Cancel</button></div>");
    var i = $("fdQ"); if (i) i.focus();
  }
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "fdQ") ask(e.target.value); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fdp]"); if (!b || !pending) return;
    var file = pending; pending = null;
    F.closeG(); F.openStory(b.dataset.fdp);
    var inp = document.querySelector("#storyF [name=f]"); if (!inp) return;
    try { var dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); } catch (x) {}
  });

  /* larger preview of a thumbnail on the Files page: hover with a mouse, tap on touch screens */
  var pv = null;
  function hidePv() { if (pv) { pv.remove(); pv = null; } }
  function showPv(th) {
    hidePv();
    pv = document.createElement("div"); pv.className = "fprev"; pv.setAttribute("data-i18n-skip", "");
    var im = document.createElement("img"); im.alt = ""; im.src = th.currentSrc || th.src; pv.appendChild(im);
    document.body.appendChild(pv);
    var place = function () {
      if (!pv) return;
      var r = th.getBoundingClientRect(), w = pv.offsetWidth, h = pv.offsetHeight, m = 8;
      var x = r.right + 12; if (x + w > innerWidth - m) x = Math.max(m, r.left - 12 - w);
      var y = Math.min(Math.max(m, r.top + r.height / 2 - h / 2), Math.max(m, innerHeight - h - m));
      pv.style.left = x + "px"; pv.style.top = y + "px";
    };
    place(); im.addEventListener("load", place);
  }
  document.addEventListener("mouseover", function (e) { var t = e.target; if (t && t.classList && t.classList.contains("fth") && matchMedia("(hover:hover)").matches) showPv(t); });
  document.addEventListener("mouseout", function (e) { var t = e.target; if (t && t.classList && t.classList.contains("fth")) hidePv(); });
  document.addEventListener("click", function (e) {
    var t = e.target; if (t && t.classList && t.classList.contains("fth") && !matchMedia("(hover:hover)").matches) { if (pv) hidePv(); else showPv(t); } else hidePv();
  });
  window.addEventListener("scroll", hidePv, true);
})();
