// Photo tagging: photos attached to a person (image files under "Stories and documents") get their own
// "Photos" section in the details pane, and faces in them can be tagged and linked to people.
// A tag is kept on the photo's story: doc.tg = [{ p: personId, x, y, w, h }] (box as fractions of the picture).
// Everyone tagged sees the photo in their own details pane too ("In photos"), as a crop of their face.
// Reaches the tree through window.__fr (see the tree page). Files open only for the owner and edit links.
(function () {
  var S = window.__SITE || {}, F = window.__fr;
  if (S.mode === "view" || !F || !F.docs) return;
  var esc = F.esc, r4 = function (n) { return Math.round(Math.max(0, Math.min(1, n)) * 1e4) / 1e4; };

  function photosOf(id) { var p = F.P.get(id); return ((p && p.docs) || []).filter(function (d) { return F.fileImg(d) && !d.gs && !d.sr; }); }
  function taggedIn(id) { // photos on other people's cards where this person is tagged
    var out = [];
    F.state.people.forEach(function (q) {
      if (q.id === id) return;
      (q.docs || []).forEach(function (d) { if (!F.fileImg(d) || d.gs || d.sr || !Array.isArray(d.tg)) return; var t = d.tg.find(function (t) { return t.p === id; }); if (t) out.push({ owner: q.id, d: d, t: t }); });
    });
    return out;
  }
  function crop(url, t, size) { // a square face crop of a tag, as a background
    var w = Math.max(t.w, 0.02), h = Math.max(t.h, 0.02);
    var bx = w >= 1 ? 0 : t.x / (1 - w) * 100, by = h >= 1 ? 0 : t.y / (1 - h) * 100;
    return 'style="width:' + size + "px;height:" + size + "px;background-image:url(&quot;" + esc(url) + "&quot;);background-size:" + (100 / w).toFixed(1) + "% " + (100 / h).toFixed(1) + "%;background-position:" + bx.toFixed(1) + "% " + by.toFixed(1) + '%"';
  }
  function liveTags(d) { return (Array.isArray(d.tg) ? d.tg : []).filter(function (t) { return F.P.has(t.p); }); }

  F.docs.push({
    own: function (d) { return F.fileImg(d); },
    html: function (id) {
      var mine = photosOf(id), inn = taggedIn(id);
      if (!mine.length && !inn.length) return "";
      var h = '<div class="rel docs pt-sec"><h3>Photos</h3>';
      if (mine.length) h += '<div class="pt-grid">' + mine.map(function (d) {
        var n = liveTags(d).length;
        return '<figure class="pt-fig"><button type="button" class="pt-th" data-ptopen="' + esc(id + "|" + d.id) + '" aria-label="Open ' + esc(d.t || "photo") + '"><img src="' + esc(F.fileUrl(d)) + '" alt="" loading="lazy"></button><figcaption><b>' + esc(d.t || d.fn || "Photo") + "</b><span>" + (n ? n + (n === 1 ? " person" : " people") + " tagged" : "No one tagged yet") + "</span>" +
          (F.RO ? "" : '<span class="pt-acts"><button type="button" class="lnk" data-ptopen="' + esc(id + "|" + d.id) + '">' + (n ? "Tags" : "Tag people") + '</button><button type="button" class="lnk" data-tuopen="' + esc(id + "|" + d.id) + '">Touch up</button><button type="button" class="lnk" data-deldoc="' + esc(id + "|" + d.id) + '">Remove</button></span>') + "</figcaption></figure>";
      }).join("") + "</div>";
      if (inn.length) h += '<p class="pt-sub">In photos</p><div class="pt-faces">' + inn.map(function (x) {
        return '<button type="button" class="pt-face" data-ptopen="' + esc(x.owner + "|" + x.d.id) + '" title="' + esc((x.d.t || "Photo") + ", on " + F.label(F.P.get(x.owner)) + "'s card") + '"><i ' + crop(F.fileUrl(x.d), x.t, 56) + "></i><span>" + esc(x.d.t || "Photo") + "</span></button>";
      }).join("") + "</div>";
      if (!F.RO) h += '<button type="button" class="lnk add" data-story="' + esc(id) + '">+ Add a photo</button>';
      return h + "</div>";
    }
  });

  // ---- the photo viewer and tagger ----
  var cur = null; // { owner, did }
  function doc() { if (!cur) return null; var p = F.P.get(cur.owner); return p && (p.docs || []).find(function (d) { return d.id === cur.did; }); }
  function open(owner, did) {
    cur = { owner: owner, did: did }; var d = doc(); if (!d) return;
    F.openG('<h2 class="pt-h">' + esc(d.t || d.fn || "Photo") + '</h2><p class="pt-help">' + (F.RO ? "Tap a name to open their details." : "Drag a box around a face, or tap a face, then pick who it is. Tap a name to open their details.") + '</p>' + (F.RO ? "" : '<p class="pt-help"><button type="button" class="lnk" data-tuopen="' + esc(owner + "|" + did) + '">Touch up this photo</button></p>') + '<div class="pt-stage" id="ptStage"><img id="ptImg" src="' + esc(F.fileUrl(d)) + '" alt="' + esc(d.t || "Photo") + '" draggable="false"><div id="ptBoxes"></div><div class="pt-draw" id="ptDraw" hidden></div><div class="pt-pick" id="ptPick" hidden><input type="text" id="ptQ" placeholder="Who is this? Type a name" autocomplete="off" aria-label="Who is this?"><div class="pt-res" id="ptRes" role="listbox"></div><button type="button" class="lnk" id="ptCancel">Cancel</button></div></div><div class="pt-list" id="ptList"></div><div class="acts"><button class="btn pri" type="button" data-gclose="1">Done</button></div>', true);
    boxes(); wire();
  }
  function boxes() {
    var d = doc(), B = document.getElementById("ptBoxes"), L = document.getElementById("ptList"); if (!d || !B) return;
    var tg = liveTags(d);
    B.innerHTML = tg.map(function (t, i) {
      var p = F.P.get(t.p);
      return '<div class="pt-box" style="left:' + t.x * 100 + "%;top:" + t.y * 100 + "%;width:" + t.w * 100 + "%;height:" + t.h * 100 + "%;--c:" + F.tone(p) + '"><span class="pt-tag"><button type="button" data-ptgo="' + esc(t.p) + '">' + esc(F.label(p)) + "</button>" + (F.RO ? "" : '<button type="button" class="pt-x" data-ptdel="' + i + '" aria-label="Remove the tag for ' + esc(F.label(p)) + '">×</button>') + "</span></div>";
    }).join("");
    if (L) L.innerHTML = tg.length ? "<b>In this photo:</b> " + tg.map(function (t) { return '<button type="button" class="lnk" data-ptgo="' + esc(t.p) + '">' + esc(F.label(F.P.get(t.p))) + "</button>"; }).join(", ") : "";
  }
  var box = null;
  function wire() {
    var st = document.getElementById("ptStage"), img = document.getElementById("ptImg"); if (!st || F.RO) return;
    var start = null, dr = document.getElementById("ptDraw");
    var at = function (e) { var r = img.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    st.addEventListener("pointerdown", function (e) {
      if (e.target !== img && e.target !== st && e.target.id !== "ptBoxes") return;
      e.preventDefault(); hidePick(); start = at(e); st.setPointerCapture(e.pointerId);
      dr.hidden = false; show(dr, { x: start[0], y: start[1], w: 0, h: 0 });
    });
    st.addEventListener("pointermove", function (e) { if (!start) return; var p = at(e); show(dr, rect(start, p)); });
    st.addEventListener("pointerup", function (e) {
      if (!start) return; var p = at(e), b = rect(start, p); start = null;
      var r = img.getBoundingClientRect();
      if (b.w * r.width < 12 || b.h * r.height < 12) { // a tap: a box around that spot, sized for a face
        var s = Math.min(0.9, 90 / r.width), t = Math.min(0.9, 90 / r.height);
        b = { x: p[0] - s / 2, y: p[1] - t / 2, w: s, h: t };
      }
      b.x = r4(Math.max(0, Math.min(1 - b.w, b.x))); b.y = r4(Math.max(0, Math.min(1 - b.h, b.y))); b.w = r4(b.w); b.h = r4(b.h);
      box = b; show(dr, b); pick(b);
    });
  }
  function rect(a, b) { var x0 = Math.max(0, Math.min(a[0], b[0])), y0 = Math.max(0, Math.min(a[1], b[1])), x1 = Math.min(1, Math.max(a[0], b[0])), y1 = Math.min(1, Math.max(a[1], b[1])); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
  function show(el, b) { el.style.left = b.x * 100 + "%"; el.style.top = b.y * 100 + "%"; el.style.width = b.w * 100 + "%"; el.style.height = b.h * 100 + "%"; }
  function pick(b) {
    var pk = document.getElementById("ptPick"), q = document.getElementById("ptQ"); if (!pk) return;
    pk.hidden = false; pk.style.left = Math.min(b.x * 100, 60) + "%"; pk.style.top = Math.min((b.y + b.h) * 100, 75) + "%";
    q.value = ""; results(""); q.focus({ preventScroll: true });
  }
  function hidePick() { var pk = document.getElementById("ptPick"), dr = document.getElementById("ptDraw"); if (pk) pk.hidden = true; if (dr) dr.hidden = true; box = null; }
  function results(t) {
    var R = document.getElementById("ptRes"); if (!R) return; t = t.trim();
    var d = doc(), have = new Set(liveTags(d || {}).map(function (x) { return x.p; }));
    var list = (t ? F.findPeople(t) : []).filter(function (p) { return !have.has(p.id); }).slice(0, 6);
    R.innerHTML = list.map(function (p, i) { return '<button type="button" role="option" class="pt-opt' + (i ? "" : " on") + '" data-ptpick="' + esc(p.id) + '"><span class="dot" style="background:' + F.tone(p) + '"></span>' + esc(F.label(p)) + (p.b ? "<small>" + esc(String(p.b).match(/\d{4}/) ? "born " + String(p.b).match(/\d{4}/)[0] : "") + "</small>" : "") + "</button>"; }).join("") || (t ? '<p class="pt-none">No one by that name</p>' : "");
  }
  function addTag(pid) {
    var d = doc(); if (!d || !box || !F.P.has(pid)) return;
    var before = F.snapshot();
    d.tg = liveTags(d).concat([{ p: pid, x: box.x, y: box.y, w: box.w, h: box.h }]);
    F.commit("Tagged " + F.label(F.P.get(pid)) + " in a photo", before);
    hidePick(); boxes();
  }
  function delTag(i) {
    var d = doc(); if (!d) return; var tg = liveTags(d), t = tg[i]; if (!t) return;
    var before = F.snapshot(); tg.splice(i, 1);
    if (tg.length) d.tg = tg; else delete d.tg;
    F.commit("Removed " + F.label(F.P.get(t.p)) + "'s tag from a photo", before); boxes();
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("[data-ptopen]"))) { var v = b.dataset.ptopen.split("|"); open(v[0], v[1]); return; }
    if ((b = t.closest("[data-ptpick]"))) { addTag(b.dataset.ptpick); return; }
    if ((b = t.closest("[data-ptdel]"))) { delTag(+b.dataset.ptdel); return; }
    if ((b = t.closest("[data-ptgo]"))) { var id = b.dataset.ptgo; F.closeG(); F.ui.sel = id; F.showPane(); F.openDrawer(id); return; }
    if (t.id === "ptCancel") { hidePick(); return; }
  });
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "ptQ") results(e.target.value); });
  document.addEventListener("keydown", function (e) {
    if (!e.target || e.target.id !== "ptQ") return;
    var R = document.getElementById("ptRes"), os = R ? [].slice.call(R.querySelectorAll(".pt-opt")) : [], i = os.findIndex(function (o) { return o.classList.contains("on"); });
    if (e.key === "Enter") { e.preventDefault(); if (os[i]) addTag(os[i].dataset.ptpick); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hidePick(); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && os.length) { e.preventDefault(); if (os[i]) os[i].classList.remove("on"); i = (i + (e.key === "ArrowDown" ? 1 : os.length - 1)) % os.length; os[i].classList.add("on"); }
  }, true);

  var css = document.createElement("style");
  css.textContent = [
    ".pt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin:4px 0 6px}",
    ".pt-fig{margin:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--card)}",
    ".pt-th{display:block;width:100%;aspect-ratio:4/3;padding:0;border:0;background:var(--paper);cursor:zoom-in}",
    ".pt-th img{width:100%;height:100%;object-fit:cover;display:block}",
    ".pt-fig figcaption{display:flex;flex-direction:column;gap:2px;padding:6px 8px 8px;font-size:12.5px}",
    ".pt-fig figcaption b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".pt-fig figcaption>span{color:var(--mute)}",
    ".pt-fig .pt-acts{display:flex;gap:10px;margin-top:2px}",
    ".rel.pt-sec .pt-acts .lnk{display:inline;width:auto;min-height:0;margin:0;padding:0;font:12.5px Inter,system-ui,sans-serif;color:var(--fern);text-decoration:underline;border-radius:0}",
    ".rel.pt-sec .pt-th{display:block;width:100%;min-height:0;margin:0;padding:0;border-radius:0;background:var(--paper)}",
    ".rel.pt-sec .pt-face{display:flex;width:72px;min-height:0;margin:0;padding:0;justify-content:flex-start;text-align:center;font:500 11.5px/1.3 Inter,system-ui,sans-serif}",
    ".rel.pt-sec .pt-face:hover,.rel.pt-sec .pt-th:hover,.rel.pt-sec .pt-acts .lnk:hover{background:none}",
    ".pt-sub{margin:10px 0 4px;font-size:12.5px;color:var(--mute)}",
    ".pt-faces{display:flex;flex-wrap:wrap;gap:10px}",
    ".pt-face{display:flex;flex-direction:column;align-items:center;gap:4px;width:72px;padding:0;border:0;background:none;cursor:pointer;color:var(--ink);font:500 11.5px/1.3 Inter,system-ui,sans-serif}",
    ".pt-face i{display:block;border-radius:50%;background-repeat:no-repeat;background-color:var(--paper);box-shadow:0 0 0 1px var(--frame)}",
    ".pt-face span{max-width:72px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".pt-help{margin:0 0 10px;color:var(--mute);font-size:13.5px}",
    ".pt-stage{position:relative;display:block;width:fit-content;max-width:100%;margin:0 auto;touch-action:none;user-select:none;-webkit-user-select:none;cursor:crosshair;border:1px solid var(--frame);border-radius:6px;background:var(--paper)}",
    ".pt-stage img{display:block;max-width:100%;max-height:62vh;border-radius:5px}",
    ".pt-box,.pt-draw{position:absolute;border:2px solid var(--c,var(--fern));border-radius:4px;box-shadow:0 0 0 1px rgba(0,0,0,.35),inset 0 0 0 1px rgba(255,255,255,.4);pointer-events:none}",
    ".pt-draw{border-style:dashed;background:color-mix(in srgb,var(--fern) 12%,transparent)}",
    ".pt-tag{position:absolute;left:-2px;top:100%;margin-top:3px;display:inline-flex;align-items:center;gap:2px;max-width:220px;padding:2px 4px 2px 8px;border-radius:10px;background:var(--card);border:1px solid var(--frame);box-shadow:0 1px 4px rgba(0,0,0,.2);pointer-events:auto;white-space:nowrap;font:600 12px/1.3 Inter,system-ui,sans-serif}",
    ".pt-tag button{border:0;background:none;padding:0;color:var(--ink);cursor:pointer;font:inherit;overflow:hidden;text-overflow:ellipsis}",
    ".pt-tag .pt-x{width:18px;height:18px;border-radius:50%;color:var(--mute);font-size:14px;line-height:1}",
    ".pt-tag .pt-x:hover{background:var(--panel);color:var(--ink)}",
    ".pt-pick{position:absolute;z-index:3;margin-top:8px;width:240px;max-width:calc(100% - 8px);padding:8px;border-radius:10px;background:var(--card);border:1px solid var(--frame);box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:default}",
    ".pt-pick input{width:100%;box-sizing:border-box;height:34px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:14px Inter,system-ui,sans-serif}",
    ".pt-res{display:flex;flex-direction:column;margin:6px 0 4px}",
    ".pt-opt{display:flex;align-items:center;gap:8px;padding:6px 8px;border:0;border-radius:6px;background:none;color:var(--ink);text-align:left;cursor:pointer;font:13.5px Inter,system-ui,sans-serif}",
    ".pt-opt .dot{width:8px;height:8px;border-radius:50%;flex:none}",
    ".pt-opt small{margin-left:auto;color:var(--mute);font-size:11.5px}",
    ".pt-opt.on,.pt-opt:hover{background:var(--panel)}",
    ".pt-none{margin:6px 8px;color:var(--mute);font-size:13px}",
    ".pt-pick .lnk,.pt-list .lnk{border:0;background:none;padding:0;color:var(--fern);cursor:pointer;font-size:13px;text-decoration:underline}",
    ".pt-list{margin:28px 0 0;font-size:13.5px;color:var(--mute)}",
    ".pt-list b{color:var(--ink);font-weight:600}"
  ].join("\n");
  document.head.appendChild(css);
})();
