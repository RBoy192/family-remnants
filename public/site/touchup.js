/* Photo touch-up for familyremnants.com (loaded by siteTag in src/worker.js, late list).
 * "Touch up" on a photo (the Photos section of a person's details, and the photo viewer) opens a dialog with one-tap
 * fixes for old pictures: dust and scratches (a median filter that only touches pixels that stick out), faded colour
 * (auto levels + white balance), sharpen, straighten, crop edges and black and white. Everything runs ON THIS DEVICE
 * in a canvas; the picture is never sent to any service. The preview is a small copy; the full pass runs on Keep in
 * slices (the page keeps breathing) at up to 2400 px on the long side. Switched off in Lite mode.
 * Keep saves the result as the photo (same story, same file storage as every file). The first time, the untouched file is
 * kept on the story as doc.og = { fk, fs, ft, fn } (or { fd, fn, ft } inline), so later touch-ups start from the original and
 * "Put the original back" works. The server counts doc.og.fk as referenced (syncFiles in src/worker.js).
 * Undo works too: Keep is one tree change with the usual Undo.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !F.openG) return;
  var S = window.__SITE || {};
  if (S.mode === "view") return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var PREV = 720, FULL = 2400, LOCAL_KB = 300;

  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.textContent = [
    ".tu-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(220px,1fr);gap:18px;align-items:start}",
    "@media(max-width:760px){.tu-grid{grid-template-columns:1fr}}",
    ".tu-stage{position:relative;display:flex;justify-content:center;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px;touch-action:pan-y}",
    ".tu-wrap{position:relative;display:block;width:min(100%,calc(52vh*var(--ar,1.4)));line-height:0;border-radius:4px;overflow:hidden;box-shadow:0 2px 10px rgb(16 24 40/.15);user-select:none;-webkit-user-select:none}",
    ".tu-wrap canvas{display:block;width:100%;height:auto}",
    ".tu-wrap canvas.tu-b{position:absolute;inset:0;width:100%;height:100%;clip-path:inset(0 calc(100% - var(--x,50%)) 0 0)}",
    ".tu-bar{position:absolute;top:0;bottom:0;left:var(--x,50%);width:2px;margin-left:-1px;background:#fff;box-shadow:0 0 0 1px rgb(0 0 0/.4);pointer-events:none}",
    ".tu-bar:after{content:'';position:absolute;top:50%;left:50%;width:22px;height:22px;margin:-11px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px rgb(0 0 0/.4)}",
    ".tu-cmp{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}",
    ".tu-lab{position:absolute;top:6px;font:600 11px Inter,system-ui,sans-serif;line-height:1;padding:4px 7px;border-radius:9px;background:rgb(0 0 0/.55);color:#fff;pointer-events:none}",
    ".tu-lab.l{left:6px}.tu-lab.r{right:6px}",
    ".tu-ctl{display:flex;flex-direction:column;gap:12px}",
    ".tu-row{display:flex;flex-direction:column;gap:3px;font-size:13px;color:var(--mute)}",
    ".tu-row span{display:flex;justify-content:space-between;color:var(--ink)}",
    ".tu-row input[type=range]{width:100%;accent-color:var(--fern);min-height:28px}",
    ".tu-chk{display:flex;gap:8px;align-items:center;font-size:13.5px;min-height:32px}",
    ".tu-note{font-size:12.5px;color:var(--mute);line-height:1.45;margin:0}",
    ".tu-err{color:light-dark(#b42318,#f97066);font-size:13px;min-height:18px;margin:0}",
    ".tu-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}",
    ".tu-bar2{height:6px;border-radius:3px;background:var(--line);overflow:hidden}",
    ".tu-bar2 i{display:block;height:100%;width:0;background:var(--fern);transition:width .15s}"
  ].join("\n");
  document.head.appendChild(css);

  var T = null; // { owner, did, src (ImageBitmap/Image), busy, opts, tick }
  var DEF = { dust: 0, color: 0, sharp: 0, angle: 0, crop: 0, bw: 0 };
  var AUTO = { dust: 80, color: 70, sharp: 30, angle: 0, crop: 0, bw: 0 };

  function docOf(owner, did) { var p = F.P.get(owner); return p && (p.docs || []).find(function (d) { return d.id === did; }); }
  var lite = function () { return document.documentElement.classList.contains("lite"); };
  var tick = function () { return new Promise(function (ok) { setTimeout(ok, 0); }); };

  /* ---------- picture steps (all on Uint8ClampedArray RGBA) ---------- */
  /* geometry: straighten by a (degrees) and crop c (percent each edge), scaled so no blank corners show */
  function geometry(img, maxSide, o) {
    var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height, k = Math.min(1, maxSide / Math.max(W, H));
    var w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), c = Math.min(0.2, Math.max(0, o.crop / 100));
    var cw = Math.max(8, Math.round(w * (1 - 2 * c))), ch = Math.max(8, Math.round(h * (1 - 2 * c)));
    var cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
    var x = cv.getContext("2d", { willReadFrequently: true }), a = (o.angle || 0) * Math.PI / 180, ab = Math.abs(a);
    var s = Math.cos(ab) + Math.sin(ab) * Math.max(cw / ch, ch / cw);
    x.imageSmoothingQuality = "high";
    x.translate(cw / 2, ch / 2); x.rotate(a); x.scale(s, s); x.drawImage(img, -w / 2, -h / 2, w, h);
    return cv;
  }
  var lum = function (d, i) { return (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; };
  /* dust and scratches: a pixel that sticks out from its surroundings (checked against a ring two steps away) is swapped for the middle pixel of 25 samples around it; the reach grows with the picture size so the full-size pass matches the preview; only those pixels pay for the sort */
  function despeckle(src, dst, w, h, y0, y1, strength, rad) {
    var thr = 32 - strength * 0.27, win = new Array(25), idx = new Array(25), R = 2 * rad, rs = w * 4 * R, cs = 4 * R, ws = w * 4 * rad, ds = 4 * rad;
    for (var y = Math.max(R, y0); y < Math.min(h - R, y1); y++) for (var x = R; x < w - R; x++) {
      var i = (y * w + x) * 4, L = lum(src, i);
      /* quick test: does this pixel stick out from the ring R steps away? (a line or speck up to 3 steps wide still does) */
      var ring = (lum(src, i - cs) + lum(src, i + cs) + lum(src, i - rs) + lum(src, i + rs) + lum(src, i - rs - cs) + lum(src, i - rs + cs) + lum(src, i + rs - cs) + lum(src, i + rs + cs)) >> 3;
      if (Math.abs(L - ring) <= thr) continue;
      var n = 0;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var j = i + dy * ws + dx * ds, l = lum(src, j), m = n; while (m > 0 && win[m - 1] > l) { win[m] = win[m - 1]; idx[m] = idx[m - 1]; m--; } win[m] = l; idx[m] = j; n++; }
      if (Math.abs(L - win[12]) <= thr) continue;
      var q = idx[12]; dst[i] = src[q]; dst[i + 1] = src[q + 1]; dst[i + 2] = src[q + 2];
    }
  }
  /* faded colour: per-channel levels (0.5% clipped ends) and a gentle gray-world balance, blended by strength */
  function levelsOf(d, step) {
    var hs = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)], n = 0, i, c;
    for (i = 0; i < d.length; i += 4 * step) { hs[0][d[i]]++; hs[1][d[i + 1]]++; hs[2][d[i + 2]]++; n++; }
    var lo = [0, 0, 0], hi = [255, 255, 255], mean = [0, 0, 0], cut = n * 0.005;
    for (c = 0; c < 3; c++) {
      var a = 0, b, s = 0;
      for (b = 0; b < 256; b++) { s += b * hs[c][b]; }
      mean[c] = s / Math.max(1, n);
      for (b = 0; b < 256; b++) { a += hs[c][b]; if (a > cut) { lo[c] = b; break; } }
      a = 0; for (b = 255; b >= 0; b--) { a += hs[c][b]; if (a > cut) { hi[c] = b; break; } }
      if (hi[c] - lo[c] < 40) { lo[c] = 0; hi[c] = 255; }
    }
    var after = [0, 1, 2].map(function (k) { return Math.max(1, (mean[k] - lo[k]) / (hi[k] - lo[k]) * 255); }), g = (after[0] + after[1] + after[2]) / 3;
    var gain = after.map(function (v) { return Math.min(1.33, Math.max(0.75, g / v)); });
    return { lo: lo, hi: hi, gain: gain };
  }
  function pixelPass(d, y0, y1, w, L, o) {
    var amt = o.color / 100, bw = !!o.bw, t = [[], [], []], c, v;
    if (amt > 0) for (c = 0; c < 3; c++) for (v = 0; v < 256; v++) { var e = Math.min(255, Math.max(0, (v - L.lo[c]) / (L.hi[c] - L.lo[c]) * 255 * L.gain[c])); t[c][v] = v + (e - v) * amt; }
    for (var i = y0 * w * 4, end = y1 * w * 4; i < end; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      if (amt > 0) { r = t[0][r]; g = t[1][g]; b = t[2][b]; }
      if (bw) { r = g = b = (r * 77 + g * 150 + b * 29) / 256; }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  /* sharpen: unsharp mask against a 3x3 blur */
  function sharpen(src, dst, w, h, y0, y1, amount) {
    var k = amount / 100 * 1.4;
    for (var y = Math.max(1, y0); y < Math.min(h - 1, y1); y++) for (var x = 1; x < w - 1; x++) {
      var i = (y * w + x) * 4;
      for (var c = 0; c < 3; c++) {
        var j = i + c, bl = (src[j - 4] + src[j + 4] + src[j - w * 4] + src[j + w * 4]) * 0.125 + (src[j - w * 4 - 4] + src[j - w * 4 + 4] + src[j + w * 4 - 4] + src[j + w * 4 + 4]) * 0.0625 + src[j] * 0.25;
        dst[j] = src[j] + (src[j] - bl) * k;
      }
    }
  }
  /* the whole chain on a canvas; bands of rows so a big picture can yield now and then (yieldFn may be null) */
  async function run(cv, o, L, yieldFn, onStep) {
    var w = cv.width, h = cv.height, x = cv.getContext("2d", { willReadFrequently: true }), im = x.getImageData(0, 0, w, h), d = im.data, BAND = Math.max(16, Math.floor(400000 / w));
    var each = async function (fn) { for (var y = 0; y < h; y += BAND) { fn(y, Math.min(h, y + BAND)); if (yieldFn) { await yieldFn(); } } };
    if (o.dust > 0) { for (var ps = 0; ps < 2; ps++) { var c0 = new Uint8ClampedArray(d); await each(function (a, b) { despeckle(c0, d, w, h, a, b, o.dust, Math.max(1, Math.round(Math.max(w, h) / PREV))); }); } /* second pass takes the soft edges of a scratch */ if (onStep) onStep(0.3); }
    if (o.color > 0 || o.bw) { await each(function (a, b) { pixelPass(d, a, b, w, L, o); }); if (onStep) onStep(0.55); }
    if (o.sharp > 0) { var c1 = new Uint8ClampedArray(d); await each(function (a, b) { sharpen(c1, d, w, h, a, b, o.sharp); }); if (onStep) onStep(0.8); }
    x.putImageData(im, 0, 0); return cv;
  }

  /* ---------- the dialog ---------- */
  function loadImg(url) {
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error("load")); }; im.src = url; });
  }
  var srcDoc = function (d) { return d.og || d; };
  function open(owner, did) {
    var d = docOf(owner, did); if (!d) return;
    if (lite()) { F.toast("Touch up is switched off in Lite mode (Settings > Appearance)."); return; }
    if (!F.ownOK(owner)) { F.toast("You can only change your own details"); return; }
    var url = F.fileUrl(srcDoc(d));
    if (!url) { F.toast("This photo can't be opened here."); return; }
    T = { owner: owner, did: did, img: null, busy: false, o: Object.assign({}, DEF), L: null, base: null, pend: 0 };
    var sl = function (k, lab, min, max, st, def) { return "<label class='tu-row'><span>" + lab + "<output id='tuO" + k + "'>" + def + "</output></span><input type='range' id='tuS" + k + "' data-tu='" + k + "' min='" + min + "' max='" + max + "' step='" + st + "' value='" + def + "'></label>"; };
    F.openG("<h2 class='pt-h'>Touch up photo</h2><p class='tu-note' style='margin:0 0 10px'>Fixes happen on this device. Nothing is sent anywhere.</p>"
      + "<div class='tu-grid'><div><div class='tu-stage'><div class='tu-wrap' id='tuWrap' style='--x:50%'><canvas id='tuA' width='4' height='4'></canvas><canvas class='tu-b' id='tuB' width='4' height='4'></canvas><i class='tu-bar'></i><span class='tu-lab l'>Before</span><span class='tu-lab r'>After</span>"
      + "<input class='tu-cmp' id='tuCmp' type='range' min='0' max='100' value='50' aria-label='Compare before and after'></div></div></div>"
      + "<div class='tu-ctl'><div class='tu-acts' style='margin:0'><button type='button' class='btn' id='tuAuto'>One-tap fix</button><button type='button' class='btn ghost' id='tuReset'>Reset</button></div>"
      + sl("dust", "Dust and scratches", 0, 100, 5, 0) + sl("color", "Faded colour", 0, 100, 5, 0) + sl("sharp", "Sharpen", 0, 100, 5, 0)
      + sl("angle", "Straighten", -10, 10, 0.5, 0) + sl("crop", "Crop edges", 0, 12, 1, 0)
      + "<label class='tu-chk'><input type='checkbox' id='tuBw'> Black and white</label>"
      + "<p class='tu-note' id='tuNote'></p><div class='tu-bar2' id='tuProg' hidden><i></i></div><p class='tu-err' id='tuErr' role='alert'></p>"
      + "<div class='tu-acts'><button type='button' class='btn pri' id='tuKeep'>Keep</button><button type='button' class='btn' data-gclose='1'>Cancel</button>" + (d.og ? "<button type='button' class='btn ghost' id='tuOrig'>Put the original back</button>" : "") + "</div></div></div>", true);
    var tags = Array.isArray(d.tg) && d.tg.length, nt = $("tuNote");
    if (nt) nt.textContent = (d.og ? "Touch-ups start from your original photo. " : "Your original photo is kept, so you can put it back. ") + (tags ? "Straightening or cropping removes the face tags on this photo." : "");
    loadImg(url).then(function (im) { if (!T) return; T.img = im; T.base = geometry(im, PREV, DEF); var b = $("tuB"); if (b) { b.width = T.base.width; b.height = T.base.height; b.getContext("2d").drawImage(T.base, 0, 0); } draw(); })
      .catch(function () { var e = $("tuErr"); if (e) e.textContent = "The photo could not be opened."; });
  }
  function draw() {
    if (!T || !T.img) return;
    var o = T.o, cv = geometry(T.img, PREV, o);
    var L = o.color > 0 ? levelsOf(cv.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data, 2) : null;
    T.L = L;
    run(cv, o, L, null).then(function () {
      var a = $("tuA"); if (!a || !T) return;
      a.width = cv.width; a.height = cv.height; var wr = $("tuWrap"); if (wr) wr.style.setProperty("--ar", (cv.width / cv.height).toFixed(4)); a.getContext("2d").drawImage(cv, 0, 0);
    });
  }
  var sched = 0;
  function later() { clearTimeout(sched); sched = setTimeout(draw, 70); }
  function setOpts(o) {
    Object.keys(DEF).forEach(function (k) { T.o[k] = o[k]; var s = $("tuS" + k), v = $("tuO" + k); if (s) s.value = o[k]; if (v) v.textContent = o[k]; });
    var b = $("tuBw"); if (b) b.checked = !!o.bw; draw();
  }

  async function keep() {
    if (!T || T.busy || !T.img) return;
    var d = docOf(T.owner, T.did), o = Object.assign({}, T.o), err = $("tuErr"), pg = $("tuProg"), bar = pg && pg.firstChild; if (!d) return;
    var any = Object.keys(DEF).some(function (k) { return o[k] !== DEF[k]; });
    if (!any) { if (err) err.textContent = "Pick a fix first, or press One-tap fix."; return; }
    T.busy = true; if (err) err.textContent = ""; if (pg) pg.hidden = false;
    ["tuKeep", "tuAuto", "tuReset"].forEach(function (id) { var b = $(id); if (b) b.disabled = true; });
    var step = function (f) { if (bar) bar.style.width = Math.round(f * 100) + "%"; };
    try {
      var cv = geometry(T.img, FULL, o); step(0.1);
      var L = o.color > 0 ? levelsOf(cv.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data, 4) : null;
      await run(cv, o, L, tick, step); step(0.85);
      var toBlob = function (c, q) { return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/jpeg", q); }); };
      var sp = F.fileSpace(), nd = {}, base = String(d.fn || d.t || "photo").replace(/\.[A-Za-z0-9]+$/, "").slice(0, 60) || "photo", fn = base + ".jpg", blob = await toBlob(cv, 0.9);
      if (!blob) throw new Error("The photo could not be saved.");
      if (sp) {
        for (var q = 0.8; blob.size > sp.max && q > 0.4; q -= 0.1) blob = await toBlob(cv, q);
        if (blob.size > sp.max) throw new Error("The result is too big to keep.");
        if (sp.used + blob.size > sp.cap) throw new Error("There isn't enough space left (" + F.mbTxt(sp.used) + " of " + F.mbTxt(sp.cap) + " used). Your original stays too, so remove a file you don't need first.");
        var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": "image/jpeg", "x-file-name": encodeURIComponent(fn) }, body: blob });
        var j = await r.json().catch(function () { return {}; });
        if (!r.ok) throw new Error(j.error === "quota" ? "There isn't enough space left. Remove a file you don't need first." : "The photo did not upload. Check your connection and try again.");
        nd = { fk: j.id, fs: j.size, ft: j.type, fn: fn }; sp.used = j.used;
      } else {
        var c = cv;
        for (var tries = 0; blob && blob.size > LOCAL_KB * 1024 && tries < 6; tries++) { var kk = Math.sqrt(LOCAL_KB * 1024 / blob.size) * 0.92, c2 = document.createElement("canvas"); c2.width = Math.max(200, Math.round(c.width * kk)); c2.height = Math.max(200, Math.round(c.height * kk)); c2.getContext("2d").drawImage(c, 0, 0, c2.width, c2.height); c = c2; blob = await toBlob(c, 0.75); }
        if (!blob || blob.size > LOCAL_KB * 1024) throw new Error("The result is too big to keep on this device.");
        nd = { fd: await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(""); }; fr.readAsDataURL(blob); }), fn: fn, ft: "image/jpeg" };
      }
      var before = F.snapshot(), cur = docOf(T.owner, T.did); if (!cur) throw new Error("The photo is gone.");
      if (!cur.og) cur.og = cur.fk ? { fk: cur.fk, fs: cur.fs, ft: cur.ft, fn: cur.fn } : { fd: cur.fd, fn: cur.fn, ft: cur.ft };
      ["fk", "fs", "ft", "fd", "fn"].forEach(function (k) { delete cur[k]; });
      Object.assign(cur, nd);
      if (o.angle || o.crop) delete cur.tg;
      var owner = T.owner; T = null; F.closeG();
      F.commit("Touched up a photo", before);
      F.toast("Photo touched up. The original is kept."); F.showPane(); F.openDrawer(owner);
    } catch (x) {
      if (T) { T.busy = false; if (err) err.textContent = x.message || "Something went wrong."; if (pg) pg.hidden = true; ["tuKeep", "tuAuto", "tuReset"].forEach(function (id) { var b = $(id); if (b) b.disabled = false; }); }
    }
  }
  function putBack() {
    var d = T && docOf(T.owner, T.did); if (!d || !d.og) return;
    var before = F.snapshot(), owner = T.owner;
    ["fk", "fs", "ft", "fd", "fn"].forEach(function (k) { delete d[k]; });
    Object.assign(d, d.og); delete d.og; delete d.tg;
    T = null; F.closeG(); F.commit("Put the original photo back", before); F.toast("The original photo is back."); F.showPane(); F.openDrawer(owner);
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("[data-tuopen]"))) { var v = b.dataset.tuopen.split("|"); open(v[0], v[1]); return; }
    if (!T) return;
    if (t.closest("#tuKeep")) { keep(); return; }
    if (t.closest("#tuAuto")) { setOpts(Object.assign({}, AUTO)); return; }
    if (t.closest("#tuReset")) { setOpts(DEF); return; }
    if (t.closest("#tuOrig")) { putBack(); return; }
    if (t.closest("[data-gclose]") || t.id === "scrim") T = null;
  });
  document.addEventListener("input", function (e) {
    var t = e.target; if (!T || !t) return;
    if (t.id === "tuCmp") { var w = $("tuWrap"); if (w) w.style.setProperty("--x", t.value + "%"); return; }
    if (t.id === "tuBw") { T.o.bw = t.checked ? 1 : 0; later(); return; }
    var k = t.dataset && t.dataset.tu; if (!k) return;
    T.o[k] = +t.value; var out = $("tuO" + k); if (out) out.textContent = t.value; later();
  });
  window.__frTouch = { open: open };
})();
