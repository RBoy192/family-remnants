// Painted posters: an AI-painted artwork (made once per style on the site's own Workers AI, see /api/admin/art)
// with every name, line and frame drawn on top as exact vectors. opts.art = the painting (ImageBitmap/Image),
// opts.tex = {gold, lapis} material photos for the geometric style. Seeded and resolution-independent (u = W/1000).
(function (PA) {
  var TAU = Math.PI * 2, GS = 1, INK = false, PLATE = 0;

  function gilt(ctx, x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "#f9ecc8"); g.addColorStop(0.45, "#f3dc9e"); g.addColorStop(0.55, "#fff4d6"); g.addColorStop(1, "#e2c27e");
    return g;
  }
  // text with a soft dark bloom behind it so it reads on any part of the painting
  function glowText(ctx, txt, x, y, u, fill, track, strength) {
    var s = (strength || 1) * GS;
    if (INK) {
      ctx.save(); ctx.fillStyle = "rgba(248,240,220,0.7)"; ctx.shadowColor = "rgba(248,240,220,1)"; ctx.shadowBlur = 5 * u;
      track ? PA.spaced(ctx, txt, x, y, track) : ctx.fillText(txt, x, y); ctx.restore();
      ctx.save(); ctx.fillStyle = "#2b1e0d"; track ? PA.spaced(ctx, txt, x, y, track) : ctx.fillText(txt, x, y); ctx.restore();
      return;
    }
    ctx.save();
    ctx.fillStyle = "rgba(10,8,3," + (0.55 * s) + ")"; ctx.shadowColor = "rgba(10,8,3," + (0.9 * s) + ")";
    ctx.shadowBlur = 7 * u * s; track ? PA.spaced(ctx, txt, x, y, track) : ctx.fillText(txt, x, y);
    ctx.shadowBlur = 2.2 * u; track ? PA.spaced(ctx, txt, x, y, track) : ctx.fillText(txt, x, y);
    ctx.restore();
    ctx.save(); ctx.fillStyle = fill; track ? PA.spaced(ctx, txt, x, y, track) : ctx.fillText(txt, x, y); ctx.restore();
  }
  function yrs(p) { if (p && p.yrs) return p.yrs; return p ? (p.b ? p.b : "") + (p.d ? " – " + p.d : p.b ? " –" : "") : ""; }
  function fan(n, C, Rx, Ry, frac, a0, a1) {
    var g = PA.genOf(n), k = n - (1 << g), t = (k + 0.5) / (1 << g), a = a0 + t * (a1 - a0);
    return { x: C.x + Math.cos(a) * Rx * frac, y: C.y + Math.sin(a) * Ry * frac, a: a, g: g };
  }

  // a soft, smoky backing behind a label (no hard edge), stronger where the painting is pale
  function plate(ctx, x, y, w, h, u) {
    if (!PLATE) return;
    ctx.save(); ctx.filter = "blur(" + Math.round(7 * u) + "px)"; ctx.fillStyle = "rgba(24,18,8," + PLATE + ")";
    ctx.beginPath(); ctx.ellipse(x, y, w / 2 + 6 * u, h / 2 + 5 * u, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  // horizontal three-line label: first name / SURNAME / years
  function stackLabel(ctx, p, x, y, u, sz, fill) {
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    PA.font(ctx, sz * 0.62, "Cinzel", 600); var pw0 = PA.spacedWidth(ctx, (p.last || "").toUpperCase(), sz * 0.62 * 0.12);
    PA.font(ctx, sz, "'Cormorant Garamond'", 600); pw0 = Math.max(pw0, ctx.measureText(p.first).width);
    plate(ctx, x, y + sz * 0.45, pw0, sz * 2.0, u);
    glowText(ctx, p.first, x, y, u, fill(y - sz, y));
    PA.font(ctx, sz * 0.62, "Cinzel", 600); glowText(ctx, (p.last || "").toUpperCase(), x, y + sz * 0.78, u, fill(y, y + sz), sz * 0.62 * 0.12);
    PA.font(ctx, sz * 0.55, "'Cormorant Garamond'", 500, "italic"); glowText(ctx, yrs(p), x, y + sz * 1.42, u, "rgba(250,240,215,0.92)");
  }
  // one-line label along a ray (outer generation)
  function rayLabel(ctx, p, x, y, a, u, sz, fill, inward, maxLen) {
    if (maxLen) { var nm0 = p.first + " " + (p.last || ""); sz = PA.fitSize(ctx, nm0, sz, "'Cormorant Garamond'", 600, maxLen); }
    ctx.save(); ctx.translate(x, y);
    var rot = a; if (Math.cos(a) < 0) rot += Math.PI; ctx.rotate(rot);
    var left = Math.cos(a) < 0; // text runs toward the centre on the left side
    ctx.textBaseline = "middle"; ctx.textAlign = left ? "right" : "left";
    var off = (inward ? -1 : 1) * (left ? -1 : 1) * 0;
    PA.font(ctx, sz, "'Cormorant Garamond'", 600);
    var nm = p.first + " " + (p.last || ""), tw = ctx.measureText(nm).width;
    plate(ctx, left ? -tw / 2 : tw / 2, sz * 0.2, tw, sz * 1.6, u);
    glowText(ctx, nm, off, -sz * 0.18, u, fill(-sz, sz));
    PA.font(ctx, sz * 0.66, "'Cormorant Garamond'", 500, "italic");
    glowText(ctx, yrs(p), off, sz * 0.68, u, "rgba(250,240,215,0.9)");
    ctx.restore();
  }
  function thread(ctx, a, b, u, col, w, bend) {
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "round";
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 2 * u;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(a.x + (b.x - a.x) * (bend || 0.15), my, b.x, b.y); ctx.stroke(); ctx.restore();
  }
  function node(ctx, x, y, r, u) {
    ctx.save(); ctx.fillStyle = "#f6e2a6"; ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 2 * u;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
  }
  function ornamentRule(ctx, cx, y, half, u, col) {
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 0.9 * u;
    ctx.beginPath(); ctx.moveTo(cx - half, y); ctx.lineTo(cx - 9 * u, y); ctx.moveTo(cx + 9 * u, y); ctx.lineTo(cx + half, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, y - 5 * u); ctx.lineTo(cx + 5 * u, y); ctx.lineTo(cx, y + 5 * u); ctx.lineTo(cx - 5 * u, y); ctx.closePath(); ctx.fill();
    [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(cx + s * (half + 3 * u), y, 1.6 * u, 0, TAU); ctx.fill(); });
    ctx.restore();
  }

  // ---------------- 1. the painted oak ----------------
  PA.styles.oak = function (ctx, W, H, data, opts) {
    var u = W / 1000, img = opts.art, G = opts.gen || 4;
    var IW = img.width, IH = img.height, crop = Math.round(IH * 0.935);
    // ivory mat
    ctx.fillStyle = "#eee5d0"; ctx.fillRect(0, 0, W, H);
    var px = 52 * u, pw = W - 2 * px, s = pw / IW, ph = crop * s, py = 52 * u;
    // frame: soft drop shadow, the painting, a dark lip and a double gilt rule
    ctx.save(); ctx.shadowColor = "rgba(40,28,10,0.35)"; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 4 * u;
    ctx.fillStyle = "#3a2c16"; ctx.fillRect(px, py, pw, ph); ctx.restore();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, IW, crop, px, py, pw, ph);
    // canvas weave, very light, so the enlarged painting reads as paint on canvas
    canvasWeave(ctx, px, py, pw, ph, u, 0.10);
    ctx.save(); ctx.strokeStyle = "rgba(30,20,8,0.75)"; ctx.lineWidth = 1.6 * u; ctx.strokeRect(px, py, pw, ph); ctx.restore();
    ctx.save(); ctx.strokeStyle = gilt(ctx, 0, 0, W, H); ctx.lineWidth = 2.2 * u; ctx.strokeRect(px - 10 * u, py - 10 * u, pw + 20 * u, ph + 20 * u);
    ctx.lineWidth = 0.8 * u; ctx.strokeRect(px - 15 * u, py - 15 * u, pw + 30 * u, ph + 30 * u); ctx.restore();

    // pedigree in the crown: centre low in the canopy, outer generation just inside its edge
    var P = function (ix, iy) { return { x: px + ix * s, y: py + iy * s }; };
    var C = P(IW * 0.5, IH * 0.53), Rx = IW * 0.355 * s, Ry = IH * 0.405 * s;
    var a0 = Math.PI - 0.22, a1 = TAU + 0.22;
    var frac = function (g) { return 0.3 + 0.7 * (g - 1) / Math.max(1, G - 1); };
    var sizes = { 1: 20, 2: 16, 3: 13, 4: 11.5, 5: 10 };
    var pos = {}, top = {}, n, last = 1 << (G + 1);
    for (n = 2; n < last; n++) {
      var g = PA.genOf(n), q0 = pos[n] = fan(n, C, Rx, Ry, frac(g), a0, a1), sz0 = (sizes[g] || 9) * u;
      q0.ray = g === G && G >= 4;
      q0.base = q0.y - sz0 * 1.55 - 4 * u;            // label sits above its node
      top[n] = { x: q0.x, y: q0.base - sz0 * 0.8 - 3 * u };
    }
    var root = P(IW * 0.5, IH * 0.885); pos[1] = root; top[1] = { x: root.x, y: root.y - 34 * u };
    var fill = function (y0, y1) { return gilt(ctx, 0, y0, 0, y1); };
    // threads: from the top of the child's label to the parent's node
    for (n = 2; n < last; n++) {
      if (!PA.person(data, n)) continue;
      thread(ctx, top[n >> 1], pos[n], u, "rgba(246,226,170,0.6)", 1.15 * u, 0.12);
    }
    for (n = 2; n < last; n++) if (PA.person(data, n)) node(ctx, pos[n].x, pos[n].y, (PA.genOf(n) < G ? 2.6 : 2.1) * u, u);
    // how light the painting is under each label: pale sky needs a deeper shadow behind the gilt
    var lm = PA.canvas(160, Math.round(160 * crop / IW)), lx = lm.getContext("2d"); lx.drawImage(img, 0, 0, IW, crop, 0, 0, lm.width, lm.height);
    var ld = lx.getImageData(0, 0, lm.width, lm.height).data;
    var lumAt = function (x, y, rr) {
      var cx0 = (x - px) / pw * lm.width, cy0 = (y - py) / ph * lm.height, R = Math.max(1, rr / pw * lm.width), t = 0, k = 0;
      for (var yy = Math.floor(cy0 - R); yy <= cy0 + R; yy++) for (var xx = Math.floor(cx0 - R); xx <= cx0 + R; xx++) {
        if (xx < 0 || yy < 0 || xx >= lm.width || yy >= lm.height) continue;
        var o = (yy * lm.width + xx) * 4; t += (ld[o] * 0.3 + ld[o + 1] * 0.59 + ld[o + 2] * 0.11) / 255 > 0.6 ? 1 : 0; k++;
      }
      return k ? t / k : 0.3;
    };
    for (n = 2; n < last; n++) {
      var p = PA.person(data, n); if (!p) continue;
      var q = pos[n], sz = (sizes[q.g] || 9) * u;
      var lc = q.ray ? { x: q.x + Math.cos(q.a) * 45 * u, y: q.y + Math.sin(q.a) * 45 * u } : { x: q.x, y: q.base };
      var lv = lumAt(lc.x, lc.y, 26 * u); INK = false; PLATE = 0.3 + 0.45 * Math.min(1, lv * 1.6);
      if (q.ray) {
        var ca = Math.cos(q.a), sa = Math.sin(q.a), m = 14 * u, lim = 1e9;
        if (ca > 1e-3) lim = Math.min(lim, (px + pw - m - q.x) / ca); if (ca < -1e-3) lim = Math.min(lim, (px + m - q.x) / ca);
        if (sa < -1e-3) lim = Math.min(lim, (py + m - q.y) / sa);
        rayLabel(ctx, p, q.x + ca * 6 * u, q.y + sa * 6 * u, q.a, u, sz, fill, false, lim - 8 * u);
      }
      else stackLabel(ctx, p, q.x, q.base, u, sz, fill);
    }
    GS = 1; INK = false; PLATE = 0;
    var r1 = PA.person(data, 1);
    if (r1) {
      ctx.textAlign = "center";
      PA.font(ctx, 30 * u, "'Cormorant Garamond'", 600, "italic"); glowText(ctx, r1.first + " " + r1.last, root.x, root.y, u, fill(root.y - 30 * u, root.y), 0, 1.2);
      PA.font(ctx, 13 * u, "'Cormorant Garamond'", 500, "italic"); glowText(ctx, yrs(r1), root.x, root.y + 20 * u, u, "rgba(250,240,215,0.95)", 0, 1.2);
    }
    // title block on the mat
    var ty = py + ph + 15 * u, ink = "#2b2112", inkSoft = "rgba(43,33,18,0.75)";
    var area = H - ty, cx = W / 2;
    ctx.textAlign = "center"; ctx.fillStyle = ink;
    var title = (data.title || "").toUpperCase(), tsz = PA.fitSize(ctx, title, 40 * u, "Cinzel", 600, pw * 0.86, 0.14);
    PA.font(ctx, tsz, "Cinzel", 600); PA.spaced(ctx, title, cx, ty + area * 0.42, tsz * 0.14);
    ornamentRule(ctx, cx, ty + area * 0.56, 120 * u, u, "#9a7a3c");
    PA.font(ctx, 17 * u, "'Cormorant Garamond'", 500, "italic"); ctx.fillStyle = inkSoft; ctx.fillText(data.sub || "", cx, ty + area * 0.73);
    if (data.foot) { PA.font(ctx, 8.5 * u, "Cinzel", 500); PA.spaced(ctx, data.foot.toUpperCase(), cx, ty + area * 0.88, 8.5 * u * 0.25); }
    PA.grain(ctx, W, H, 7, 0.10, true);
  };

  // ---------------- 1b. the painted oak, painted over the family's own branch layout ----------------
  // opts.geo = what the arbor style exported while drawing the guide picture the painting was made from
  // (fractions of the sheet): every limb's centre line and where each person's branch ends. Names sit on
  // their own branch ends and the gilt lines run along the painted limbs.
  PA.styles.oakGuided = function (ctx, W, H, data, opts) {
    var u = W / 1000, img = opts.art, geo = opts.geo, G = geo.G;
    var IW = img.width, IH = img.height, crop = Math.round(IH * (opts.crop || 0.95));
    ctx.fillStyle = "#eee5d0"; ctx.fillRect(0, 0, W, H);
    var px = 52 * u, pw = W - 2 * px, s = pw / IW, ph = crop * s, py = 52 * u;
    ctx.save(); ctx.shadowColor = "rgba(40,28,10,0.35)"; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 4 * u;
    ctx.fillStyle = "#3a2c16"; ctx.fillRect(px, py, pw, ph); ctx.restore();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, IW, crop, px, py, pw, ph);
    canvasWeave(ctx, px, py, pw, ph, u, 0.10);
    ctx.save(); ctx.strokeStyle = "rgba(30,20,8,0.75)"; ctx.lineWidth = 1.6 * u; ctx.strokeRect(px, py, pw, ph); ctx.restore();
    ctx.save(); ctx.strokeStyle = gilt(ctx, 0, 0, W, H); ctx.lineWidth = 2.2 * u; ctx.strokeRect(px - 10 * u, py - 10 * u, pw + 20 * u, ph + 20 * u);
    ctx.lineWidth = 0.8 * u; ctx.strokeRect(px - 15 * u, py - 15 * u, pw + 30 * u, ph + 30 * u); ctx.restore();
    var P = function (f) { return { x: px + f[0] * IW * s, y: py + f[1] * IH * s }; };
    ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
    // gilt inlay along each painted limb, root to tip
    var last = 1 << (G + 1), n;
    for (n = 1; n < last; n++) {
      var L = geo.limbs[n]; if (!L || (n > 1 && !PA.person(data, n))) continue;
      ctx.save(); ctx.strokeStyle = "rgba(248,228,170,0.78)"; ctx.lineWidth = (n === 1 ? 1.6 : 1.15) * u; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 2 * u;
      // a branch leaves its parent from inside the parent's limb: start the line at the parent's own node instead
      var pts = L;
      if (n > 1 && geo.pos[n >> 1]) {
        // skip the part of the child limb that lies inside the parent's (within ~2.5 widths of the node), then curve in
        var pp = P(geo.pos[n >> 1]), r = 2.5 * L[0][2] * IW * s, k = 0;
        while (k < L.length - 2) { var q0 = P(L[k]); if (Math.hypot(q0.x - pp.x, q0.y - pp.y) > r) break; k++; }
        pts = [geo.pos[n >> 1]].concat(L.slice(k));
      }
      ctx.beginPath();
      var a0p = P(pts[0]); ctx.moveTo(a0p.x, a0p.y);
      if (pts.length > 2 && n > 1) { var b1 = P(pts[1]), b2 = P(pts[Math.min(pts.length - 1, 3)]); ctx.quadraticCurveTo(b1.x, b1.y, b2.x, b2.y); pts = pts.slice(3); }
      else pts = pts.slice(1);
      pts.forEach(function (q) { var p = P(q); ctx.lineTo(p.x, p.y); }); ctx.stroke(); ctx.restore();
    }
    var fill = function (y0, y1) { return gilt(ctx, 0, y0, 0, y1); };
    var size = function (g) { return ({ 1: 19, 2: 16, 3: 13.5, 4: 11.5, 5: 10, 6: 8.5 })[g] * u; };
    PLATE = 0.45;
    for (n = 2; n < last; n++) {
      var pr = PA.person(data, n); if (!pr || !geo.pos[n]) continue;
      var q = P(geo.pos[n]), g = PA.genOf(n), sz = size(g);
      node(ctx, q.x, q.y, 2.4 * u, u);
      stackLabel(ctx, pr, q.x, q.y - sz * 1.75 - 3 * u, u, sz, fill);
    }
    PLATE = 0;
    ctx.restore();
    var r1 = PA.person(data, 1), b = P(geo.base);
    if (r1) {
      var ry = Math.min(b.y + 34 * u, py + ph - 26 * u);
      ctx.textAlign = "center"; PLATE = 0.5;
      PA.font(ctx, 30 * u, "'Cormorant Garamond'", 600, "italic"); plate(ctx, b.x, ry - 8 * u, ctx.measureText(r1.first + " " + r1.last).width, 50 * u, u);
      glowText(ctx, r1.first + " " + r1.last, b.x, ry, u, fill(ry - 30 * u, ry), 0, 1.2);
      PA.font(ctx, 13 * u, "'Cormorant Garamond'", 500, "italic"); glowText(ctx, yrs(r1), b.x, ry + 19 * u, u, "rgba(250,240,215,0.95)", 0, 1.2);
      PLATE = 0;
    }
    titleBlock(ctx, W, H, u, data, py + ph, pw);
    PA.grain(ctx, W, H, 7, 0.10, true);
  };
  function titleBlock(ctx, W, H, u, data, top, pw) {
    var ty = top + 15 * u, ink = "#2b2112", area = H - ty, cx = W / 2;
    ctx.textAlign = "center"; ctx.fillStyle = ink;
    var title = (data.title || "").toUpperCase(), tsz = PA.fitSize(ctx, title, 40 * u, "Cinzel", 600, pw * 0.86, 0.14);
    PA.font(ctx, tsz, "Cinzel", 600); PA.spaced(ctx, title, cx, ty + area * 0.42, tsz * 0.14);
    ornamentRule(ctx, cx, ty + area * 0.56, 120 * u, u, "#9a7a3c");
    PA.font(ctx, 17 * u, "'Cormorant Garamond'", 500, "italic"); ctx.fillStyle = "rgba(43,33,18,0.75)"; ctx.fillText(data.sub || "", cx, ty + area * 0.73);
  }

  function canvasWeave(ctx, x, y, w, h, u, amt) {
    var t = Math.max(4, Math.round(2.2 * u)), c = PA.canvas(t * 2, t * 2), g = c.getContext("2d");
    g.fillStyle = "rgb(128,128,128)"; g.fillRect(0, 0, t * 2, t * 2);
    g.fillStyle = "rgb(150,150,150)"; g.fillRect(0, 0, t * 2, t * 0.55); g.fillRect(0, t, t * 2, t * 0.55);
    g.fillStyle = "rgb(108,108,108)"; g.fillRect(0, 0, t * 0.5, t * 2); g.fillRect(t, 0, t * 0.5, t * 2);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = amt; ctx.fillStyle = ctx.createPattern(c, "repeat"); ctx.fillRect(x, y, w, h); ctx.restore();
  }

  // ---------------- 2. deep space ----------------
  PA.styles.nebula = function (ctx, W, H, data, opts) {
    var u = W / 1000, img = opts.art, G = opts.gen || 5;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    // cover-fit the photograph
    var sc = Math.max(W / img.width, H / img.height), dw = img.width * sc, dh = img.height * sc;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    // a whisper of fine, sharp stars at print resolution so close-ups stay crisp
    var r = PA.rng(5), n, i;
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (i = 0, n = Math.round(W * H / (u * u) * 0.012); i < n; i++) {
      var x = r() * W, y = r() * H, m = Math.pow(r(), 6), rad = (0.18 + m * 0.5) * u, t = r();
      ctx.fillStyle = t < 0.2 ? "rgba(255,214,170," + (0.35 + m * 0.6) + ")" : t < 0.75 ? "rgba(235,240,255," + (0.35 + m * 0.6) + ")" : "rgba(180,205,255," + (0.35 + m * 0.6) + ")";
      ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // darken top and bottom bands for type
    var vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, "rgba(0,0,6,0.78)"); vg.addColorStop(0.13, "rgba(0,0,6,0)"); vg.addColorStop(0.8, "rgba(0,0,6,0)"); vg.addColorStop(1, "rgba(0,0,6,0.85)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    var C = { x: W / 2, y: 1290 * u }, Rx = 378 * u, Ry = 930 * u;
    var a0 = Math.PI - 0.04, a1 = TAU + 0.04;
    var frac = function (g) { return 0.28 + 0.72 * (g - 1) / Math.max(1, G - 1); };
    var sizes = { 1: 17, 2: 14, 3: 11.5, 4: 10, 5: 9, 6: 7.5 };
    var pos = {}, top = {}, last = 1 << (G + 1), g;
    for (n = 2; n < last; n++) {
      var q0 = pos[n] = fan(n, C, Rx, Ry, frac(PA.genOf(n)), a0, a1), sz0 = (sizes[q0.g] || 7) * u;
      q0.ray = q0.g >= 4;
      q0.base = q0.y - 9 * u - sz0 * 1.5;
      top[n] = q0.ray ? q0 : { x: q0.x, y: q0.base - sz0 * 0.8 - 3 * u };
    }
    pos[1] = { x: C.x, y: C.y, g: 0 }; top[1] = { x: C.x, y: C.y - 12 * u };
    // faint star-chart arcs at each generation
    ctx.save(); ctx.strokeStyle = "rgba(190,210,255,0.14)"; ctx.lineWidth = 0.6 * u; ctx.setLineDash([2 * u, 4 * u]);
    for (g = 1; g <= G; g++) { ctx.beginPath(); ctx.ellipse(C.x, C.y, Rx * frac(g), Ry * frac(g), 0, a0 - 0.02, a1 + 0.02); ctx.stroke(); }
    ctx.restore();
    for (n = 2; n < last; n++) {
      if (!PA.person(data, n)) continue;
      var a = top[n >> 1], b = pos[n];
      ctx.save(); ctx.strokeStyle = "rgba(205,222,255,0.38)"; ctx.lineWidth = 0.7 * u;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    }
    for (n = 1; n < last; n++) if (PA.person(data, n)) star(ctx, pos[n].x, pos[n].y, u * (n === 1 ? 9 : Math.max(2.6, 6.5 - pos[n].g * 0.9)), u, n);
    var fill = function () { return "rgba(242,238,228,0.98)"; };
    PLATE = 0.5;
    for (n = 2; n < last; n++) {
      var p = PA.person(data, n); if (!p) continue;
      var q = pos[n], sz = (sizes[q.g] || 7) * u;
      if (q.ray) {
        var ca = Math.cos(q.a), sa = Math.sin(q.a), m = 34 * u, lim = 1e9;
        if (ca > 1e-3) lim = Math.min(lim, (W - m - q.x) / ca); if (ca < -1e-3) lim = Math.min(lim, (m - q.x) / ca);
        if (sa < -1e-3) lim = Math.min(lim, (150 * u - q.y) / sa);
        rayLabel(ctx, p, q.x + ca * 8 * u, q.y + sa * 8 * u, q.a, u, sz, fill, false, lim - 10 * u);
      } else stackLabel(ctx, p, q.x, q.base, u, sz, fill);
    }
    PLATE = 0;
    var r1 = PA.person(data, 1);
    if (r1) {
      ctx.textAlign = "center";
      PA.font(ctx, 24 * u, "'Cormorant Garamond'", 600); glowText(ctx, r1.first + " " + r1.last, C.x, C.y + 42 * u, u, "#fff8ea", 0, 1.3);
      PA.font(ctx, 12 * u, "'Cormorant Garamond'", 500, "italic"); glowText(ctx, yrs(r1), C.x, C.y + 60 * u, u, "rgba(205,218,245,0.95)", 0, 1.3);
    }
    // title and footer
    ctx.textAlign = "center"; ctx.fillStyle = "#f3efe6";
    var title = (data.title || "").toUpperCase(), tsz = PA.fitSize(ctx, title, 40 * u, "Cinzel", 500, 860 * u, 0.2);
    PA.font(ctx, tsz, "Cinzel", 500); PA.spaced(ctx, title, W / 2, 92 * u, tsz * 0.2);
    PA.font(ctx, 16 * u, "'Cormorant Garamond'", 500, "italic"); ctx.fillStyle = "rgba(214,224,246,0.9)"; ctx.fillText(data.sub || "", W / 2, 126 * u);
    ornamentRule(ctx, W / 2, 1418 * u, 150 * u, u, "rgba(214,224,246,0.7)");
    PA.font(ctx, 8.5 * u, "Cinzel", 500); ctx.fillStyle = "rgba(214,224,246,0.8)";
    PA.spaced(ctx, (data.foot || "Every name a star in the same sky").toUpperCase(), W / 2, 1450 * u, 8.5 * u * 0.28);
    // hairline frame
    ctx.save(); ctx.strokeStyle = "rgba(214,224,246,0.35)"; ctx.lineWidth = 0.7 * u; ctx.strokeRect(24 * u, 24 * u, W - 48 * u, H - 48 * u); ctx.restore();
  };
  function star(ctx, x, y, R, u, seed) {
    ctx.save(); ctx.globalCompositeOperation = "screen";
    var g = ctx.createRadialGradient(x, y, 0, x, y, R * 3);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.08, "rgba(240,246,255,0.95)"); g.addColorStop(0.25, "rgba(170,200,255,0.35)"); g.addColorStop(1, "rgba(120,150,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * 3, 0, TAU); ctx.fill();
    // four soft diffraction spikes
    ctx.strokeStyle = "rgba(225,235,255,0.55)"; ctx.lineCap = "round";
    for (var k = 0; k < 4; k++) {
      var a = k * Math.PI / 2 + Math.PI / 4, L = R * 3.4;
      var lg = ctx.createLinearGradient(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L);
      lg.addColorStop(0, "rgba(235,242,255,0.7)"); lg.addColorStop(1, "rgba(235,242,255,0)");
      ctx.strokeStyle = lg; ctx.lineWidth = 0.35 * u;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------- 3. geometric, in real gold leaf and lapis ----------------
  // Draws the exact vector design (geometric style) and then lays photographed gold leaf over the gold and lapis
  // over the blue, pixel by pixel, keeping every line where the vectors put it.
  PA.styles.mosaic = async function (ctx, W, H, data, opts) {
    await PA.styles.geometric(ctx, W, H, data, opts);
    var gold = opts.tex && opts.tex.gold, lap = opts.tex && opts.tex.lapis; if (!gold || !lap) return;
    var tile = Math.round(W / 4.2), ltile = Math.round(W / 9), band = 256;
    var tg = tiler(gold, tile), tl = tiler(lap, ltile);
    var mg = meanRGB(tg), ml = meanRGB(tl);
    var bg = PA.canvas(W, band), bgx = bg.getContext("2d"), bl = PA.canvas(W, band), blx = bl.getContext("2d");
    for (var y0 = 0; y0 < H; y0 += band) {
      var h = Math.min(band, H - y0);
      fillTiled(bgx, tg, W, h, y0, 0); fillTiled(blx, tl, W, h, y0, ltile * 0.37);
      var o = ctx.getImageData(0, y0, W, h), A = o.data, Gd = bgx.getImageData(0, 0, W, h).data, L = blx.getImageData(0, 0, W, h).data;
      for (var i = 0; i < A.length; i += 4) {
        var r = A[i], g = A[i + 1], b = A[i + 2];
        var gw = Math.min(1, Math.max(0, (r - b - 35) / 70)) * Math.min(1, Math.max(0, (r - 40) / 80));
        var bw = Math.min(1, Math.max(0, (b - r - 8) / 30)) * Math.min(1, Math.max(0, (95 - (r * 0.3 + g * 0.59 + b * 0.11)) / 40));
        if (gw > 0) {
          var k = 0.85 * gw;
          A[i] = r * (1 - k + k * Gd[i] / mg[0]); A[i + 1] = g * (1 - k + k * Gd[i + 1] / mg[1]); A[i + 2] = b * (1 - k + k * Gd[i + 2] / mg[2]);
        } else if (bw > 0) {
          var lum = (L[i] * 0.3 + L[i + 1] * 0.59 + L[i + 2] * 0.11) / (ml[0] * 0.3 + ml[1] * 0.59 + ml[2] * 0.11);
          var m = 1 + 0.35 * bw * (Math.min(1.3, Math.max(0.75, lum)) - 1);
          // lapis's own hue variation, gently
          var kk = 0.15 * bw;
          A[i] = r * m * (1 - kk + kk * L[i] / ml[0]); A[i + 1] = g * m * (1 - kk + kk * L[i + 1] / ml[1]); A[i + 2] = b * m * (1 - kk + kk * L[i + 2] / ml[2]);
          // pyrite flecks: bright golden specks where the stone photo has them
          if (bw > 0.5 && L[i] > 170 && L[i + 1] > 140 && L[i + 2] < 100) { A[i] = Math.max(A[i], L[i]); A[i + 1] = Math.max(A[i + 1], L[i + 1] * 0.92); A[i + 2] = Math.max(A[i + 2], L[i + 2] * 0.6); }
        }
      }
      ctx.putImageData(o, 0, y0);
    }
  };
  // a mirrored 2x2 tile so the texture repeats without seams
  function tiler(img, t) {
    var c = PA.canvas(t * 2, t * 2), g = c.getContext("2d"); g.imageSmoothingQuality = "high";
    for (var j = 0; j < 2; j++) for (var i = 0; i < 2; i++) {
      g.save(); g.translate(i ? t * 2 : 0, j ? t * 2 : 0); g.scale(i ? -1 : 1, j ? -1 : 1); g.drawImage(img, 0, 0, t, t); g.restore();
    }
    return c;
  }
  function meanRGB(c) {
    var s = PA.canvas(64, 64), g = s.getContext("2d"); g.drawImage(c, 0, 0, 64, 64);
    var d = g.getImageData(0, 0, 64, 64).data, m = [0, 0, 0];
    for (var i = 0; i < d.length; i += 4) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; }
    return m.map(function (v) { return Math.max(1, v / 4096); });
  }
  function fillTiled(g, tile, W, h, y0, off) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, h);
    g.save(); g.translate(-off, -y0 - off); g.fillStyle = g.createPattern(tile, "repeat"); g.fillRect(off, y0 + off, W, h); g.restore();
  }
})(window.PosterArt);
