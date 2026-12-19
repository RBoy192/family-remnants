/* Phone extras, part 2: photos (loaded by siteTag in src/worker.js after phone-sys.js; styles in phone-media.css).
 *  - full-screen photo swiper: tap a photo in a person's Photos section; swipe between their pictures, pinch or double-tap
 *    to zoom, drag down to close. "Tag people" opens the existing tagger (photos.js).
 *  - snap an old photo: camera (or gallery) -> the four corners are found and can be dragged -> flattened (perspective fix)
 *    and cropped -> optional "lift faded colours" -> kept on the person's card. Everything happens on this phone.
 *  - share into the app: on Android, "Share" from the gallery lists the installed app (share_target in site.webmanifest; the
 *    service worker, /sw.js, parks the pictures in the cache "fr-share-v1" and opens /?go=shared). Here: pick whose they are.
 *  - data saver: on mobile data (or always, Settings > On this phone) photos in the details pane wait behind a
 *    "tap to load" tile with their size, and pictures added from this phone are shrunk to 1600 px.
 * Reaches the tree through window.__fr only. Never changes what is stored beyond adding an ordinary photo story. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPhoneMedia) return;
  var S = window.__SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var mq = window.matchMedia("(max-width:900px)");
  var RM = window.matchMedia("(prefers-reduced-motion:reduce)");
  var html = document.documentElement;
  var O = function () { return window.__frPhoneOpts || { get: function () {}, set: function () {} }; };
  var viewOnly = S.mode === "view";
  function buzz(p) { try { if (navigator.vibrate && !RM.matches && mq.matches) navigator.vibrate(p); } catch (e) {} }
  function sv(d, w) { return '<svg width="' + (w || 20) + '" height="' + (w || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var X = sv('<path d="M6 6l12 12M18 6L6 18"/>');

  /* ---------------- data saver ---------------- */
  function saverOn() {
    var m = O().get("sv") || "auto";
    if (m === "on") return true;
    if (m === "off") return false;
    var c = navigator.connection; if (!c) return false;
    return !!(c.saveData || c.type === "cellular" || /^(slow-2g|2g|3g)$/.test(c.effectiveType || ""));
  }
  function settingsHTML() {
    var m = O().get("sv") || "auto";
    return '<div class="stp"><div>' + esc(T("Photos on mobile data")) + "<small>" + esc(T("Data saver: photos wait behind a tap to load, and pictures you add from this phone are made smaller.")) + '</small></div><select id="pmSv" aria-label="' + esc(T("Photos on mobile data")) + '" class="pm-sel">'
      + [["auto", "Automatic"], ["on", "Always save data"], ["off", "Never"]].map(function (o) { return '<option value="' + o[0] + '"' + (m === o[0] ? " selected" : "") + ">" + esc(T(o[1])) + "</option>"; }).join("") + "</select></div>";
  }
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "pmSv") { O().set("sv", e.target.value); hold(document); } });

  /* files by address, for sizes */
  function docByUrl(src) {
    var m = /\/api\/files\/([a-f0-9]{32})/.exec(src || ""); if (!m) return null;
    var out = null;
    F.state.people.some(function (p) { return (p.docs || []).some(function (d) { if (d.fk === m[1]) { out = d; return true; } }); });
    return out;
  }
  var held = new WeakSet();
  function hold(root) {
    if (!mq.matches || !saverOn()) { restore(root); return; }
    [].forEach.call((root || document).querySelectorAll("#dbody img[src*='/api/files/'], #gBody img[src*='/api/files/']"), function (im) {
      if (held.has(im) || im.closest(".pm-ok, #pmSw, #pmSnap") || im.dataset.pmOk) return;
      var d = docByUrl(im.getAttribute("src")), sz = d && d.fs ? F.mbTxt(+d.fs) : "";
      var h = document.createElement("span"); h.setAttribute("role", "button"); h.tabIndex = 0; h.className = "pm-hold"; h.dataset.pmSrc = im.getAttribute("src");
      h.style.cssText = "width:" + (im.getAttribute("width") ? im.getAttribute("width") + "px" : "100%") + ";";
      h.setAttribute("aria-label", T("Tap to load") + (sz ? ", " + sz : ""));
      h.innerHTML = sv('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M21 16l-5-5-8 8"/>', 22) + "<span>" + esc(T("Tap to load")) + "</span>" + (sz ? "<small>" + esc(sz) + "</small>" : "");
      h.__img = im; im.replaceWith(h);
    });
  }
  function restore(root) {
    [].forEach.call((root || document).querySelectorAll(".pm-hold"), function (h) { if (h.__img) { h.__img.dataset.pmOk = "1"; h.replaceWith(h.__img); } });
  }
  document.addEventListener("click", function (e) {
    var h = e.target.closest && e.target.closest(".pm-hold"); if (!h) return;
    e.stopPropagation(); e.preventDefault();
    var im = h.__img; if (!im) return; im.dataset.pmOk = "1"; h.replaceWith(im);
  }, true);
  var mo = new MutationObserver(function () { hold(document); });
  [$("dbody"), $("gBody")].forEach(function (n) { if (n) mo.observe(n, { childList: true, subtree: true }); });
  hold(document);

  /* ---------------- pictures: shrink, upload, keep as a story ---------------- */
  function loadBitmap(blob) {
    if (window.createImageBitmap) return createImageBitmap(blob, { imageOrientation: "from-image" }).catch(function () { return viaImg(blob); });
    return viaImg(blob);
  }
  function viaImg(blob) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); ok(im); }; im.onerror = function () { URL.revokeObjectURL(u); no(new Error("decode")); }; im.src = u;
    });
  }
  function toBlob(c, q) { return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/jpeg", q); }); }
  function dims(im) { return [im.naturalWidth || im.width, im.naturalHeight || im.height]; }
  /* a File or Blob -> a JPEG/PNG Blob small enough to keep (maxSide in pixels) */
  async function shrink(file, maxSide, q) {
    var ok = /^image\/(jpeg|png|gif|webp)$/.test(file.type), limit = saverOn() ? 700 * 1024 : 3 * 1024 * 1024;
    if (ok && file.size <= limit && file.type !== "image/gif") return file;
    if (ok && file.type === "image/gif") return file;
    var im = await loadBitmap(file), d = dims(im), k = Math.min(1, maxSide / Math.max(d[0], d[1]));
    var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(d[0] * k)); c.height = Math.max(1, Math.round(d[1] * k));
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    var b = await toBlob(c, q || 0.85);
    if (!b) throw new Error(T("That picture couldn’t be opened. Try a JPEG or PNG photo."));
    return b;
  }
  function stamp() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  /* keep a picture on a person's card. Returns the story. Throws Error(message) in plain words. */
  async function attach(file, id, title, name) {
    var p = F.P.get(id); if (!p) throw new Error(T("That person isn’t on the tree any more."));
    var sp = F.fileSpace(), side = saverOn() ? 1600 : 2600, blob = await shrink(file, side, saverOn() ? 0.78 : 0.86);
    var fn = (name || file.name || "photo-" + stamp() + ".jpg").replace(/[^\w .()-]+/g, "_").slice(0, 80);
    if (!/\.(jpe?g|png|gif|webp)$/i.test(fn)) fn += ".jpg";
    var doc = { id: "D" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), t: String(title || "Photo").trim().slice(0, 80) || "Photo" };
    if (sp) {
      if (blob.size > sp.max) throw new Error(T("That picture is too big to keep."));
      if (sp.used + blob.size > sp.cap) throw new Error(T("There isn’t enough space left. Remove a file you don’t need first."));
      var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": blob.type || "image/jpeg", "x-file-name": encodeURIComponent(fn) }, body: blob });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error === "quota" ? T("There isn’t enough space left. Remove a file you don’t need first.") : T("The picture didn’t upload. Check your connection and try again."));
      doc.fk = j.id; doc.fs = j.size; doc.ft = j.type; doc.fn = fn; sp.used = j.used;
    } else {
      /* this tree is only kept in this browser: small pictures go inside it */
      var cur = blob, tries = 0;
      while (cur.size > 300 * 1024 && tries < 6) { var im = await loadBitmap(cur), d = dims(im), k = Math.sqrt(300 * 1024 / cur.size) * 0.9; var c = document.createElement("canvas"); c.width = Math.max(160, Math.round(d[0] * k)); c.height = Math.max(160, Math.round(d[1] * k)); var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); cur = await toBlob(c, 0.72); tries++; }
      if (!cur || cur.size > 300 * 1024) throw new Error(T("That picture is too big to keep."));
      doc.fd = await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(""); }; fr.readAsDataURL(cur); });
      doc.fn = fn;
    }
    var before = F.snapshot();
    p.docs = p.docs || []; p.docs.push(doc);
    F.commit("Added a photo for " + F.label(p), before);
    return doc;
  }

  /* ---------------- full-screen photo swiper ---------------- */
  var sw = null, bypass = false;
  function photosOf(id) { var p = F.P.get(id); return ((p && p.docs) || []).filter(function (d) { return F.fileImg(d) && !d.gs && !d.sr; }); }
  function openSwipe(owner, did) {
    var list = photosOf(owner); if (!list.length) return false;
    var idx = Math.max(0, list.findIndex(function (d) { return d.id === did; }));
    closeSwipe(true);
    var o = document.createElement("div"); o.id = "pmSw"; o.className = "pm-sw"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", T("Photos"));
    o.innerHTML = '<div class="pm-sw-bar"><button type="button" class="pm-ib" data-pms="close" aria-label="' + esc(T("Close")) + '">' + X + '</button><div class="pm-sw-t"><b></b><small></small></div><span class="pm-sw-n" data-i18n-skip></span></div><div class="pm-sw-track"></div>'
      + '<div class="pm-sw-foot">' + (!viewOnly && !F.RO ? '<button type="button" class="pm-fb" data-pms="tag">' + esc(T("Tag people")) + "</button>" : "") + '<span class="pm-sw-hint"></span></div>';
    var track = o.querySelector(".pm-sw-track");
    list.forEach(function (d, i) {
      var s = document.createElement("div"); s.className = "pm-sl"; s.innerHTML = '<img alt="" draggable="false" class="pm-ok">'; s.firstChild.dataset.pmOk = "1"; track.appendChild(s);
    });
    document.body.appendChild(o); html.classList.add("pm-swo");
    sw = { o: o, track: track, list: list, owner: owner, i: idx, z: list.map(function () { return { s: 1, x: 0, y: 0 }; }), ptr: new Map(), mode: "", dx: 0, dy: 0, last: 0, lastXY: null, focus: document.activeElement, w: 0 };
    sw.w = o.clientWidth || innerWidth;
    show(idx, false);
    bind(o);
    setTimeout(function () { var b = o.querySelector('[data-pms="close"]'); if (b) b.focus(); }, 30);
    return true;
  }
  function closeSwipe(quiet) {
    if (!sw) return; var s = sw; sw = null;
    s.o.remove(); html.classList.remove("pm-swo");
    if (!quiet && s.focus && s.focus.focus && document.contains(s.focus)) try { s.focus.focus(); } catch (e) {}
  }
  function slideImg(i) { return sw.track.children[i] && sw.track.children[i].firstChild; }
  function load(i) {
    if (!sw || i < 0 || i >= sw.list.length) return; var im = slideImg(i); if (im && !im.getAttribute("src")) im.src = F.fileUrl(sw.list[i]);
  }
  function show(i, anim) {
    sw.i = i; load(i); if (!saverOn()) { load(i - 1); load(i + 1); }
    sw.track.style.transition = anim && !RM.matches ? "transform .28s cubic-bezier(.2,.7,.2,1)" : "none";
    paintTrack(0);
    var d = sw.list[i];
    sw.o.querySelector(".pm-sw-t b").textContent = d.t || d.fn || T("Photo");
    var p = F.P.get(sw.owner); sw.o.querySelector(".pm-sw-t small").textContent = p ? F.label(p) : "";
    sw.o.querySelector(".pm-sw-n").textContent = (i + 1) + " / " + sw.list.length;
    sw.o.querySelector(".pm-sw-hint").textContent = saverOn() ? T("Data saver is on") : "";
    sw.o.classList.toggle("pm-one", sw.list.length < 2);
    for (var k = 0; k < sw.z.length; k++) paintImg(k);
  }
  function paintTrack(dx) { sw.track.style.transform = "translate3d(" + (-sw.i * sw.w + dx) + "px,0,0)"; }
  function paintImg(k, anim) {
    var im = slideImg(k), z = sw.z[k]; if (!im) return;
    im.style.transition = anim && !RM.matches ? "transform .22s ease-out" : "none";
    im.style.transform = "translate3d(" + z.x + "px," + z.y + "px,0) scale(" + z.s + ")";
  }
  function clamp(z) {
    var w = sw.w, h = sw.o.clientHeight, mx = Math.max(0, (w * z.s - w) / 2), my = Math.max(0, (h * z.s - h) / 2);
    z.x = Math.max(-mx, Math.min(mx, z.x)); z.y = Math.max(-my, Math.min(my, z.y));
  }
  function bind(o) {
    o.addEventListener("click", function (e) {
      var b = e.target.closest("[data-pms]"); if (!b) return; e.stopPropagation();
      if (b.dataset.pms === "close") closeSwipe();
      else if (b.dataset.pms === "tag") { var own = sw.owner, did = sw.list[sw.i].id; closeSwipe(); setTimeout(function () { var g = document.createElement("button"); g.type = "button"; g.hidden = true; g.dataset.ptopen = own + "|" + did; document.body.appendChild(g); bypass = true; g.click(); bypass = false; g.remove(); }, 30); }
    });
    ["touchstart", "touchend"].forEach(function (n) { o.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });
    o.addEventListener("pointerdown", function (e) {
      if (e.target.closest("button")) return;
      try { o.setPointerCapture(e.pointerId); } catch (x) {}
      sw.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var z = sw.z[sw.i];
      if (sw.ptr.size === 2) { var a = pts(); sw.pin = { d: a.d || 1, s: z.s, x: z.x, y: z.y, mx: a.mx, my: a.my }; sw.mode = "pinch"; }
      else { sw.mode = ""; sw.dx = sw.dy = 0; sw.t0 = Date.now(); sw.sx = e.clientX; sw.sy = e.clientY; }
    });
    o.addEventListener("pointermove", function (e) {
      var q = sw.ptr.get(e.pointerId); if (!q) return;
      var px = q.x, py = q.y; q.x = e.clientX; q.y = e.clientY;
      var z = sw.z[sw.i];
      if (sw.mode === "pinch" && sw.ptr.size >= 2) {
        var a = pts(), s = Math.max(1, Math.min(6, sw.pin.s * a.d / sw.pin.d)), r = s / sw.pin.s, cx = sw.w / 2, cy = o.clientHeight / 2;
        z.s = s; z.x = (a.mx - cx) - (sw.pin.mx - cx - sw.pin.x) * r; z.y = (a.my - cy) - (sw.pin.my - cy - sw.pin.y) * r;
        clamp(z); paintImg(sw.i); return;
      }
      if (sw.ptr.size !== 1) return;
      var dx = e.clientX - px, dy = e.clientY - py;
      if (z.s > 1.02) { z.x += dx; z.y += dy; clamp(z); paintImg(sw.i); return; }
      sw.dx += dx; sw.dy += dy;
      if (!sw.mode) { if (Math.hypot(sw.dx, sw.dy) < 9) return; sw.mode = Math.abs(sw.dx) > Math.abs(sw.dy) ? "h" : (sw.dy > 0 ? "v" : "x"); }
      if (sw.mode === "h") { var edge = (sw.i === 0 && sw.dx > 0) || (sw.i === sw.list.length - 1 && sw.dx < 0); paintTrackDrag(edge ? sw.dx / 3 : sw.dx); }
      else if (sw.mode === "v") { var im = slideImg(sw.i); im.style.transition = "none"; im.style.transform = "translate3d(0," + sw.dy + "px,0) scale(" + Math.max(.6, 1 - sw.dy / 900) + ")"; sw.o.style.setProperty("--pm-fade", String(Math.max(.15, 1 - sw.dy / 380))); }
    });
    var up = function (e) {
      var q = sw && sw.ptr.get(e.pointerId); if (!q) return;
      sw.ptr.delete(e.pointerId);
      var z = sw.z[sw.i];
      if (sw.mode === "pinch") { if (sw.ptr.size < 2) { if (z.s < 1.03) { z.s = 1; z.x = z.y = 0; } paintImg(sw.i, true); sw.mode = "pz"; } return; }
      if (sw.ptr.size) return;
      var dt = Date.now() - (sw.t0 || 0), moved = Math.hypot(e.clientX - sw.sx, e.clientY - sw.sy);
      if (sw.mode === "h") {
        var v = sw.dx / Math.max(1, dt), go = (Math.abs(sw.dx) > sw.w * 0.22 || Math.abs(v) > 0.45) ? (sw.dx < 0 ? 1 : -1) : 0, n = sw.i + go;
        if (n < 0 || n >= sw.list.length) n = sw.i;
        if (n !== sw.i) { sw.z[sw.i] = { s: 1, x: 0, y: 0 }; paintImg(sw.i); buzz(5); }
        show(n, true);
      } else if (sw.mode === "v") {
        if (sw.dy > 110) { closeSwipe(); return; }
        sw.o.style.removeProperty("--pm-fade"); paintImg(sw.i, true);
      } else if (sw.mode === "" || (moved < 9 && sw.mode !== "pz")) {
        var now = Date.now();
        if (sw.last && now - sw.last < 300 && sw.lastXY && Math.hypot(e.clientX - sw.lastXY[0], e.clientY - sw.lastXY[1]) < 30) {
          sw.last = 0;
          if (z.s > 1.05) { z.s = 1; z.x = z.y = 0; }
          else { var cx = sw.w / 2, cy = sw.o.clientHeight / 2; z.s = 2.6; z.x = -(e.clientX - cx) * 1.6; z.y = -(e.clientY - cy) * 1.6; clamp(z); }
          paintImg(sw.i, true);
        } else { sw.last = now; sw.lastXY = [e.clientX, e.clientY]; }
      }
      sw.mode = "";
    };
    o.addEventListener("pointerup", up); o.addEventListener("pointercancel", up);
    /* wheel / trackpad zoom when this is opened on a bigger screen */
    o.addEventListener("wheel", function (e) { e.preventDefault(); var z = sw.z[sw.i]; z.s = Math.max(1, Math.min(6, z.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); if (z.s === 1) z.x = z.y = 0; clamp(z); paintImg(sw.i); }, { passive: false });
  }
  function paintTrackDrag(dx) { sw.track.style.transition = "none"; paintTrack(dx); }
  function pts() { var a = Array.from(sw.ptr.values()); if (a.length < 2) return { d: 1, mx: 0, my: 0 }; return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2 }; }
  document.addEventListener("keydown", function (e) {
    if (!sw) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSwipe(); }
    else if (e.key === "ArrowRight" && sw.i < sw.list.length - 1) show(sw.i + 1, true);
    else if (e.key === "ArrowLeft" && sw.i > 0) show(sw.i - 1, true);
  }, true);
  /* tapping a thumbnail in the Photos section (phones) opens the swiper; the tagger stays one tap away inside it */
  document.addEventListener("click", function (e) {
    if (bypass || !mq.matches) return;
    var b = e.target.closest && e.target.closest(".pt-th[data-ptopen]"); if (!b) return;
    if (e.target.closest(".pm-hold")) return;
    var v = b.dataset.ptopen.split("|"); if (v.length !== 2) return;
    if (openSwipe(v[0], v[1])) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  /* ---------------- snap an old photo ---------------- */
  var sn = null;
  function addSnapButtons() {
    if (viewOnly || !mq.matches) return;
    [].forEach.call(document.querySelectorAll("#dbody button.lnk.add[data-story]:not([data-pmx])"), function (b) {
      b.dataset.pmx = "1"; var id = b.dataset.story;
      if (!F.ownOK(id)) return;
      var s = document.createElement("button"); s.type = "button"; s.className = "lnk add pm-snapb"; s.dataset.pmsnap = id;
      s.innerHTML = sv('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 16) + "<span>" + esc(T("Snap an old photo")) + "</span>";
      b.parentNode.insertBefore(s, b.nextSibling);
    });
  }
  var dbody = $("dbody"); if (dbody) new MutationObserver(addSnapButtons).observe(dbody, { childList: true, subtree: true });
  addSnapButtons();
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-pmsnap]"); if (!b) return;
    e.stopPropagation(); e.preventDefault(); pickPhoto(b.dataset.pmsnap);
  }, true);
  function pickPhoto(id) {
    var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.setAttribute("capture", "environment"); inp.style.cssText = "position:fixed;left:-9999px";
    document.body.appendChild(inp);
    inp.addEventListener("change", function () { var f = inp.files && inp.files[0]; inp.remove(); if (f) startSnap(f, id); });
    inp.addEventListener("cancel", function () { inp.remove(); });
    inp.click();
  }
  async function startSnap(file, id) {
    var im; try { im = await loadBitmap(file); } catch (e) { F.toast(T("That picture couldn’t be opened. Try a JPEG or PNG photo.")); return; }
    var d = dims(im), k = Math.min(1, 2400 / Math.max(d[0], d[1])), c = document.createElement("canvas");
    c.width = Math.round(d[0] * k); c.height = Math.round(d[1] * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    closeSwipe(true);
    var o = document.createElement("div"); o.id = "pmSnap"; o.className = "pm-snap"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", T("Snap an old photo"));
    o.innerHTML = '<div class="pm-sn-bar"><button type="button" class="pm-ib" data-pmn="cancel" aria-label="' + esc(T("Cancel")) + '">' + X + '</button><b data-i18n-skip></b></div>'
      + '<div class="pm-sn-stage" id="pmStage"><canvas id="pmCv"></canvas><svg id="pmQuad" class="pm-quad" aria-hidden="true"><polygon></polygon></svg><div id="pmHs"></div></div>'
      + '<div class="pm-sn-help" id="pmHelp"></div><div class="pm-sn-ctl" id="pmCtl"></div>';
    document.body.appendChild(o); html.classList.add("pm-swo");
    sn = { o: o, id: id, src: c, q: null, step: "crop", enh: true, res: null, name: "snap-" + stamp() + ".jpg", title: T("Old photo") };
    sn.q = detect(c);
    stepCrop();
    o.addEventListener("click", snapClick);
    o.addEventListener("input", function (e) { if (e.target.id === "pmTitle") sn.title = e.target.value; });
    o.addEventListener("change", function (e) { if (e.target.id === "pmEnh") { sn.enh = e.target.checked; paintResult(); } });
    window.addEventListener("resize", layout);
  }
  function endSnap() { if (!sn) return; sn.o.remove(); sn = null; html.classList.remove("pm-swo"); window.removeEventListener("resize", layout); }
  function rotate(c, dir) {
    var r = document.createElement("canvas"); r.width = c.height; r.height = c.width; var x = r.getContext("2d");
    x.translate(r.width / 2, r.height / 2); x.rotate(dir * Math.PI / 2); x.drawImage(c, -c.width / 2, -c.height / 2); return r;
  }
  /* find the photo on the table: pixels unlike the border colour, biggest blob, extreme corners */
  function detect(c) {
    var W = c.width, H = c.height, k = Math.min(1, 300 / Math.max(W, H)), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k));
    var t = document.createElement("canvas"); t.width = w; t.height = h; var x = t.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0, w, h);
    var px = x.getImageData(0, 0, w, h).data, med = function (a) { a.sort(function (p, q) { return p - q; }); return a[a.length >> 1]; };
    var br = [[], [], []], m = Math.max(2, Math.round(Math.min(w, h) * 0.05));
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { if (xx < m || yy < m || xx >= w - m || yy >= h - m) { var i = (yy * w + xx) * 4; br[0].push(px[i]); br[1].push(px[i + 1]); br[2].push(px[i + 2]); } }
    var bg = [med(br[0]), med(br[1]), med(br[2])], dist = new Float32Array(w * h), hist = new Uint32Array(256), n = w * h;
    for (var p = 0; p < n; p++) { var o = p * 4, dd = Math.hypot(px[o] - bg[0], px[o + 1] - bg[1], px[o + 2] - bg[2]) / 1.732; dist[p] = dd; hist[Math.min(255, dd | 0)]++; }
    /* Otsu threshold on the distance */
    var tot = n, sum = 0, i2; for (i2 = 0; i2 < 256; i2++) sum += i2 * hist[i2];
    var wB = 0, sB = 0, best = 0, th = 24;
    for (i2 = 0; i2 < 256; i2++) { wB += hist[i2]; if (!wB) continue; var wF = tot - wB; if (!wF) break; sB += i2 * hist[i2]; var mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; th = i2; } }
    th = Math.max(14, Math.min(70, th));
    var mask = new Uint8Array(n); for (p = 0; p < n; p++) mask[p] = dist[p] > th ? 1 : 0;
    /* biggest connected blob (4-neighbour flood fill) */
    var lab = new Int32Array(n), bestL = 0, bestA = 0, L = 0, stack = new Int32Array(n);
    for (p = 0; p < n; p++) {
      if (!mask[p] || lab[p]) continue; L++; var sp = 0, area = 0; stack[sp++] = p; lab[p] = L;
      while (sp) { var q = stack[--sp]; area++; var qx = q % w, qy = (q / w) | 0;
        if (qx > 0 && mask[q - 1] && !lab[q - 1]) { lab[q - 1] = L; stack[sp++] = q - 1; }
        if (qx < w - 1 && mask[q + 1] && !lab[q + 1]) { lab[q + 1] = L; stack[sp++] = q + 1; }
        if (qy > 0 && mask[q - w] && !lab[q - w]) { lab[q - w] = L; stack[sp++] = q - w; }
        if (qy < h - 1 && mask[q + w] && !lab[q + w]) { lab[q + w] = L; stack[sp++] = q + w; } }
      if (area > bestA) { bestA = area; bestL = L; }
    }
    var fallback = function () { var a = 0.07; return [[W * a, H * a], [W * (1 - a), H * a], [W * (1 - a), H * (1 - a)], [W * a, H * (1 - a)]]; };
    if (!bestL || bestA < n * 0.12 || bestA > n * 0.97) return fallback();
    var tl = null, tr = null, brr = null, bl = null, sT = 1e9, sB2 = -1e9, dT = -1e9, dB = 1e9;
    for (p = 0; p < n; p++) { if (lab[p] !== bestL) continue; var ux = p % w, uy = (p / w) | 0, s = ux + uy, df = ux - uy;
      if (s < sT) { sT = s; tl = [ux, uy]; } if (s > sB2) { sB2 = s; brr = [ux, uy]; } if (df > dT) { dT = df; tr = [ux, uy]; } if (df < dB) { dB = df; bl = [ux, uy]; } }
    var up = function (pt) { return [Math.max(0, Math.min(W, pt[0] / k)), Math.max(0, Math.min(H, pt[1] / k))]; };
    var q4 = [up(tl), up(tr), up(brr), up(bl)];
    /* a quad that is not convex or is tiny means the guess is bad */
    var area2 = 0; for (var a = 0; a < 4; a++) { var A = q4[a], B = q4[(a + 1) % 4]; area2 += A[0] * B[1] - B[0] * A[1]; }
    if (Math.abs(area2) / 2 < W * H * 0.1) return fallback();
    return q4;
  }
  function stepCrop() {
    sn.step = "crop"; var o = sn.o;
    o.querySelector(".pm-sn-bar b").textContent = T("Snap an old photo");
    $("pmStage").classList.remove("pm-res");
    $("pmHelp").textContent = T("Drag the four corners onto the corners of the picture.");
    $("pmCtl").innerHTML = '<div class="pm-row"><button type="button" class="pm-b" data-pmn="auto">' + esc(T("Find the edges")) + '</button><button type="button" class="pm-b" data-pmn="rotl" aria-label="' + esc(T("Turn left")) + '">↺</button><button type="button" class="pm-b" data-pmn="rotr" aria-label="' + esc(T("Turn right")) + '">↻</button></div>'
      + '<div class="pm-row"><button type="button" class="pm-b pri" data-pmn="flat">' + esc(T("Straighten and crop")) + "</button></div>";
    layout();
  }
  var HANDLES = null;
  function layout() {
    if (!sn) return;
    var st = $("pmStage"), cv = $("pmCv"); if (!st || !cv) return;
    var avail = st.getBoundingClientRect(), src = sn.step === "crop" ? sn.src : sn.res; if (!src) return;
    var k = Math.min((avail.width - 24) / src.width, (avail.height - 24) / src.height);
    sn.k = k; sn.ox = (avail.width - src.width * k) / 2; sn.oy = (avail.height - src.height * k) / 2;
    cv.width = Math.round(src.width * k * (window.devicePixelRatio || 1)); cv.height = Math.round(src.height * k * (window.devicePixelRatio || 1));
    cv.style.cssText = "left:" + sn.ox + "px;top:" + sn.oy + "px;width:" + src.width * k + "px;height:" + src.height * k + "px";
    cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height);
    var hs = $("pmHs"), qd = $("pmQuad"); hs.innerHTML = ""; qd.style.display = sn.step === "crop" ? "" : "none";
    if (sn.step !== "crop") return;
    sn.q.forEach(function (pt, i) {
      var h = document.createElement("button"); h.type = "button"; h.className = "pm-h"; h.dataset.i = i; h.setAttribute("aria-label", T("Corner") + " " + (i + 1));
      h.style.left = sn.ox + pt[0] * k + "px"; h.style.top = sn.oy + pt[1] * k + "px"; hs.appendChild(h);
      h.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId); h.classList.add("on"); h.__d = true; });
      h.addEventListener("pointermove", function (e) {
        if (!h.__d) return; var r = st.getBoundingClientRect();
        var sx = Math.max(0, Math.min(sn.src.width, (e.clientX - r.left - sn.ox) / sn.k)), sy = Math.max(0, Math.min(sn.src.height, (e.clientY - r.top - sn.oy) / sn.k));
        sn.q[i] = [sx, sy]; h.style.left = sn.ox + sx * sn.k + "px"; h.style.top = sn.oy + sy * sn.k + "px"; poly();
      });
      var end = function () { h.__d = false; h.classList.remove("on"); layout(); };
      h.addEventListener("pointerup", end); h.addEventListener("pointercancel", end);
    });
    poly();
  }
  function poly() {
    var qd = $("pmQuad"); if (!qd || !sn) return;
    qd.setAttribute("width", $("pmStage").clientWidth); qd.setAttribute("height", $("pmStage").clientHeight);
    qd.firstChild.setAttribute("points", sn.q.map(function (p) { return (sn.ox + p[0] * sn.k) + "," + (sn.oy + p[1] * sn.k); }).join(" "));
  }
  function snapClick(e) {
    var b = e.target.closest("[data-pmn]"); if (!b || !sn) return; var k = b.dataset.pmn;
    if (k === "cancel") endSnap();
    else if (k === "auto") { sn.q = detect(sn.src); layout(); }
    else if (k === "rotl" || k === "rotr") { sn.src = rotate(sn.src, k === "rotl" ? -1 : 1); sn.q = detect(sn.src); layout(); }
    else if (k === "flat") flatten();
    else if (k === "back") { sn.res = null; stepCrop(); }
    else if (k === "save") saveSnap();
    else if (k === "rres") { sn.base = rotate(sn.base, 1); paintResult(true); }
  }
  /* projective warp: unit square -> the dragged quad (Heckbert), bilinear sampling */
  function warp(src, q, maxSide) {
    var d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    var w = Math.max(d(q[0], q[1]), d(q[3], q[2])), h = Math.max(d(q[0], q[3]), d(q[1], q[2])), k = Math.min(1, maxSide / Math.max(w, h));
    var ow = Math.max(16, Math.round(w * k)), oh = Math.max(16, Math.round(h * k));
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, g, hh, a, b, c, dd, e, f;
    if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { g = 0; hh = 0; }
    else { var den = dx1 * dy2 - dy1 * dx2; g = (dx3 * dy2 - dy3 * dx2) / den; hh = (dx1 * dy3 - dy1 * dx3) / den; }
    a = x1 - x0 + g * x1; b = x3 - x0 + hh * x3; c = x0; dd = y1 - y0 + g * y1; e = y3 - y0 + hh * y3; f = y0;
    var sc = src.getContext("2d", { willReadFrequently: true }), sd = sc.getImageData(0, 0, src.width, src.height), S = sd.data, SW = src.width, SH = src.height;
    var out = document.createElement("canvas"); out.width = ow; out.height = oh; var ox = out.getContext("2d"), od = ox.createImageData(ow, oh), D = od.data;
    for (var j = 0; j < oh; j++) { var v = (j + 0.5) / oh;
      for (var i = 0; i < ow; i++) { var u = (i + 0.5) / ow, z = g * u + hh * v + 1, sx = (a * u + b * v + c) / z - 0.5, sy = (dd * u + e * v + f) / z - 0.5;
        var ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy, o = (j * ow + i) * 4;
        if (ix < 0) { ix = 0; fx = 0; } if (iy < 0) { iy = 0; fy = 0; } if (ix >= SW - 1) { ix = SW - 2; fx = 1; } if (iy >= SH - 1) { iy = SH - 2; fy = 1; }
        var p00 = (iy * SW + ix) * 4, p10 = p00 + 4, p01 = p00 + SW * 4, p11 = p01 + 4, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        D[o] = S[p00] * w00 + S[p10] * w10 + S[p01] * w01 + S[p11] * w11; D[o + 1] = S[p00 + 1] * w00 + S[p10 + 1] * w10 + S[p01 + 1] * w01 + S[p11 + 1] * w11; D[o + 2] = S[p00 + 2] * w00 + S[p10 + 2] * w10 + S[p01 + 2] * w01 + S[p11 + 2] * w11; D[o + 3] = 255; } }
    ox.putImageData(od, 0, 0); return out;
  }
  /* lift faded colours: stretch each channel between its 1st and 99th percentile, a touch more colour */
  function lift(c) {
    var x = c.getContext("2d", { willReadFrequently: true }), id = x.getImageData(0, 0, c.width, c.height), D = id.data, n = c.width * c.height;
    var lo = [0, 0, 0], hi = [255, 255, 255];
    for (var ch = 0; ch < 3; ch++) { var hist = new Uint32Array(256); for (var p = ch; p < D.length; p += 16) hist[D[p]]++; var tot = 0; for (var i = 0; i < 256; i++) tot += hist[i]; var acc = 0; lo[ch] = 0; hi[ch] = 255;
      for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= tot * 0.01) { lo[ch] = i; break; } } acc = 0; for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= tot * 0.01) { hi[ch] = i; break; } } if (hi[ch] - lo[ch] < 40) { lo[ch] = 0; hi[ch] = 255; } }
    for (var q = 0; q < D.length; q += 4) {
      var r = (D[q] - lo[0]) * 255 / (hi[0] - lo[0]), g = (D[q + 1] - lo[1]) * 255 / (hi[1] - lo[1]), b = (D[q + 2] - lo[2]) * 255 / (hi[2] - lo[2]), l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = D[q] + (r - D[q]) * 0.75; g = D[q + 1] + (g - D[q + 1]) * 0.75; b = D[q + 2] + (b - D[q + 2]) * 0.75; l = 0.299 * r + 0.587 * g + 0.114 * b; r = l + (r - l) * 1.08; g = l + (g - l) * 1.08; b = l + (b - l) * 1.08;
      D[q] = r < 0 ? 0 : r > 255 ? 255 : r; D[q + 1] = g < 0 ? 0 : g > 255 ? 255 : g; D[q + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    x.putImageData(id, 0, 0); return c;
  }
  function flatten() {
    var ctl = $("pmCtl"); ctl.innerHTML = '<p class="pm-wait">' + esc(T("Working…")) + "</p>";
    setTimeout(function () {
      try { sn.base = warp(sn.src, sn.q, saverOn() ? 1600 : 2400); } catch (e) { F.toast(T("That didn’t work. Try moving the corners.")); stepCrop(); return; }
      sn.step = "result"; paintResult(true);
    }, 30);
  }
  function paintResult(controls) {
    var c = document.createElement("canvas"); c.width = sn.base.width; c.height = sn.base.height; c.getContext("2d").drawImage(sn.base, 0, 0);
    sn.res = sn.enh ? lift(c) : c;
    sn.o.querySelector(".pm-sn-bar b").textContent = T("Your picture");
    $("pmStage").classList.add("pm-res"); layout();
    if (!controls) return;
    var p = F.P.get(sn.id), nm = p ? F.label(p) : "";
    $("pmHelp").textContent = "";
    $("pmCtl").innerHTML = '<div class="pm-row"><label class="pm-chk"><input type="checkbox" id="pmEnh"' + (sn.enh ? " checked" : "") + "><span>" + esc(T("Lift faded colours")) + '</span></label><button type="button" class="pm-b" data-pmn="rres" aria-label="' + esc(T("Turn right")) + '">↻</button></div>'
      + '<div class="pm-row"><input type="text" id="pmTitle" class="pm-in" maxlength="80" value="' + esc(sn.title) + '" aria-label="' + esc(T("Title")) + '" autocomplete="off" autocapitalize="sentences"></div>'
      + '<div class="pm-row"><button type="button" class="pm-b" data-pmn="back">' + esc(T("Back to the corners")) + '</button><button type="button" class="pm-b pri" data-pmn="save">' + esc(T("Keep on")) + " " + esc(nm) + "</button></div>";
  }
  async function saveSnap() {
    var b = sn.o.querySelector('[data-pmn="save"]'); if (b) { b.disabled = true; b.textContent = T("Saving…"); }
    try {
      var blob = await toBlob(sn.res, saverOn() ? 0.78 : 0.88), id = sn.id;
      await attach(blob, id, sn.title, sn.name);
      endSnap(); F.toast(T("Photo kept")); buzz(12);
      if (F.openDrawer) F.openDrawer(id);
    } catch (e) { if (b) { b.disabled = false; b.textContent = T("Keep on") + " " + F.label(F.P.get(sn.id)); } F.toast(e && e.message ? e.message : T("The picture couldn’t be kept.")); }
  }

  /* ---------------- share into the app ---------------- */
  var SHARE = "fr-share-v1";
  async function shared() {
    if (!window.caches) return [];
    var c = await caches.open(SHARE), ks = await c.keys(), out = [];
    ks.sort(function (a, b) { return a.url < b.url ? -1 : 1; });
    for (var i = 0; i < ks.length; i++) { var r = await c.match(ks[i]); if (r) { var bl = await r.blob(); var nm = decodeURIComponent(r.headers.get("x-file-name") || "photo.jpg"); out.push({ blob: bl, name: nm, url: ks[i].url }); } }
    return out;
  }
  async function clearShared() { try { await caches.delete(SHARE); } catch (e) {} }
  function shareSheet(files) {
    var o = document.createElement("div"); o.id = "pmShare"; o.className = "pm-share"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", T("Add these photos to…"));
    var urls = files.map(function (f) { return URL.createObjectURL(f.blob); });
    o.innerHTML = '<div class="pm-sh-box"><div class="pm-sh-h"><b>' + esc(files.length === 1 ? T("Add this photo to…") : T("Add these photos to…")) + '</b><button type="button" class="pm-ib" data-pmh="cancel" aria-label="' + esc(T("Close")) + '">' + X + "</button></div>"
      + '<div class="pm-sh-th">' + urls.slice(0, 6).map(function (u) { return '<img src="' + u + '" alt="" class="pm-ok" data-pm-ok="1">'; }).join("") + (files.length > 6 ? "<span>+" + (files.length - 6) + "</span>" : "") + "</div>"
      + '<input type="search" id="pmShQ" class="pm-in" placeholder="' + esc(T("Search by name")) + '" aria-label="' + esc(T("Search people")) + '" autocomplete="off" autocapitalize="off" enterkeyhint="search"><div class="pm-sh-l" id="pmShL"></div><p class="pm-sh-e" id="pmShE" role="alert"></p></div>';
    document.body.appendChild(o);
    var done = function () { urls.forEach(function (u) { URL.revokeObjectURL(u); }); o.remove(); clearShared(); };
    function paint() {
      var q = ($("pmShQ").value || "").trim(), arr = [];
      try { arr = q ? F.findPeople(q) : F.state.people.slice(); } catch (e) { arr = []; }
      arr = arr.filter(function (p) { return p && !p.u && !p.c && F.ownOK(p.id); });
      arr.sort(function (a, b) { return F.label(a).localeCompare(F.label(b)); });
      $("pmShL").innerHTML = arr.slice(0, 80).map(function (p) { var y = /(\d{4})/.exec(String(p.b || "")); return '<button type="button" data-id="' + esc(p.id) + '"><span>' + esc(F.label(p)) + "</span>" + (y ? "<small data-i18n-skip>" + y[1] + "</small>" : "") + "</button>"; }).join("") || '<p class="pm-sh-e">' + esc(T("No one found")) + "</p>";
    }
    paint(); $("pmShQ").addEventListener("input", paint);
    o.addEventListener("click", async function (e) {
      if (e.target.closest('[data-pmh="cancel"]') || e.target === o) { done(); return; }
      var b = e.target.closest("#pmShL button[data-id]"); if (!b) return;
      var id = b.dataset.id, p = F.P.get(id); if (!p) return;
      o.classList.add("busy"); $("pmShE").textContent = T("Adding…");
      var ok = 0;
      try { for (var i = 0; i < files.length; i++) { await attach(files[i].blob, id, files.length > 1 ? T("Photo") + " " + (i + 1) : T("Photo"), files[i].name); ok++; } }
      catch (er) { $("pmShE").textContent = er && er.message ? er.message : T("The picture couldn’t be kept."); o.classList.remove("busy"); if (!ok) return; }
      done(); F.toast((ok === 1 ? T("Added 1 photo to") : T("Added {0} photos to").replace("{0}", ok)) + " " + F.label(p)); buzz(12);
      if (F.openDrawer) F.openDrawer(id);
    });
  }
  (function () {
    var go = new URLSearchParams(location.search).get("go");
    if (go !== "shared") return;
    try { var u = new URL(location.href); u.searchParams.delete("go"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); } catch (e) {}
    if (viewOnly) return;
    var n = 0, t = setInterval(function () {
      n++;
      if (F.ui && F.ui.root && F.P.has(F.ui.root) && !html.classList.contains("fr-locked")) {
        clearInterval(t);
        shared().then(function (fs) { if (fs.length) shareSheet(fs); else F.toast(T("No shared photos were waiting.")); });
      } else if (n > 60) clearInterval(t);
    }, 150);
  })();

  window.__frPhoneMedia = { settingsHTML: settingsHTML, saverOn: saverOn, attach: attach, openSwipe: openSwipe };
  try { document.dispatchEvent(new CustomEvent("fr-phone-set")); } catch (e) {}
})();
