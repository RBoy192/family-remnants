// Fine-art poster style "Cosmos": the family as a constellation across a deep-space photograph-like sky.
// The sky is painted from seeded noise (a Milky Way band with dust lanes and glowing gas) and a star field whose
// brightness and colour follow real star counts and temperatures. The chosen person is the bright star at the foot,
// and every ancestor is a star joined to their child by a fine line, labelled like a celestial atlas.
(function (g) {
  "use strict";
  var PA = g.PosterArt, TAU = Math.PI * 2;
  // star colours by temperature, blue-white O/B to orange K/M, weighted toward white and yellow
  var SC = [[155, 176, 255], [170, 191, 255], [202, 215, 255], [248, 247, 255], [255, 244, 234], [255, 236, 214], [255, 210, 161], [255, 196, 140]];
  var SW = [0.04, 0.08, 0.16, 0.24, 0.2, 0.14, 0.09, 0.05];

  PA.styles.cosmos = function (ctx, W, H, data, opts) {
    var u = W / 1000, hu = H / u, G = PA.clamp(opts.gen || 5, 3, 6), seed = opts.seed || 7;
    var R = PA.rng(seed);
    var ivory = "#efe6d2", pale = "rgba(239,230,210,", goldC = [232, 204, 150];

    // ---- layout ----
    var titleBottom = 215, footTop = hu - 110;
    var O = [500 * u, (footTop - 150) * u];             // the chosen person's star
    var Rx = 372 * u, lab = 92 * u;                      // widest ring and room for outward labels
    var Ry = Math.max(Rx, O[1] - (titleBottom + 20) * u - lab);
    var span0 = Math.PI - 0.16, span1 = TAU + 0.16;        // a little more than a half circle
    var band = { x: 500 * u, y: hu * 0.52 * u, a: -Math.atan2(hu * 0.62, 1000) };   // Milky Way axis through the foot, rising right

    sky();
    starField();
    graticule();
    var pos = place();
    links(pos);
    people(pos);
    frame();
    title();
    footer();
    grainFilm();

    // =================== pieces ===================
    function bandDist(x, y) { // distance across (d) and along (t) the Milky Way axis, in u
      var dx = x - band.x, dy = y - band.y, ca = Math.cos(band.a), sa = Math.sin(band.a);
      return { d: (-dx * sa + dy * ca) / u, t: (dx * ca + dy * sa) / u };
    }

    function sky() {
      var f = W > 2400 ? 3 : 2, lw = Math.ceil(W / f), lh = Math.ceil(H / f);
      var c = PA.canvas(lw, lh), cx = c.getContext("2d"), im = cx.createImageData(lw, lh), D = im.data;
      var N1 = PA.noise(seed + 1), N2 = PA.noise(seed + 2), N3 = PA.noise(seed + 3), N4 = PA.noise(seed + 4);
      var k = 1000 / lw;                                  // u per low-res pixel
      for (var y = 0; y < lh; y++) {
        for (var x = 0; x < lw; x++) {
          var X = x * k, Y = y * k;
          var bd = bandDist(x * f, y * f), d = bd.d, t = bd.t;
          var wx = N1.fbm(X / 260, Y / 260, 4) * 70, wy = N2.fbm(X / 260 + 5, Y / 260 - 3, 4) * 70;
          var Xw = X + wx, Yw = Y + wy;
          var width = 120 + 50 * N3.fbm(t / 400, 0.5, 3);
          var core = Math.exp(-Math.pow(d / width, 2));
          var wide = Math.exp(-Math.pow(d / (width * 2.4), 2));
          var cloud = PA.clamp(0.55 + 0.7 * N1.fbm(Xw / 120, Yw / 120, 6), 0, 1.4);
          var fine = 0.6 + 0.4 * N2.fbm(Xw / 30, Yw / 30, 4);
          var gb = Math.exp(-Math.pow((t + 120) / 240, 2)) * core;
          var light = core * cloud * fine * 0.42 + wide * 0.09 * cloud + gb * 0.22;
          var dust = N3.ridge(Xw / 140 + 9, Yw / 140 - 4, 5);
          dust = PA.smooth(0.42, 0.85, dust) * Math.exp(-Math.pow(d / (width * 0.7), 2)) * 0.92;
          var dust2 = PA.smooth(0.5, 0.9, N4.ridge(Xw / 60, Yw / 60, 4)) * core * 0.5;
          var keep = (1 - dust) * (1 - dust2);
          var ha = PA.smooth(0.12, 0.6, N4.fbm(Xw / 180 - 7, Yw / 180 + 2, 6)) * (wide * 0.9 + 0.1);
          var o3 = PA.smooth(0.18, 0.65, N2.fbm(Xw / 220 + 13, Yw / 220 + 8, 6)) * (wide * 0.8 + 0.08);
          var r = 0.008 + light * 0.95 * keep + ha * 0.30 * keep + o3 * 0.03;
          var gC = 0.011 + light * 0.84 * keep + ha * 0.07 * keep + o3 * 0.15;
          var b = 0.034 + light * 0.78 * keep + ha * 0.16 * keep + o3 * 0.21;
          r += gb * 0.18 * keep; gC += gb * 0.08 * keep;
          var vx = (x / lw - 0.5), vy = (y / lh - 0.5), vig = 1 - 0.55 * (vx * vx + vy * vy) * 2.2;
          var i = (y * lw + x) * 4;
          D[i] = 255 * tone(r * vig); D[i + 1] = 255 * tone(gC * vig); D[i + 2] = 255 * tone(b * vig); D[i + 3] = 255;
        }
      }
      cx.putImageData(im, 0, 0);
      ctx.fillStyle = "#02040b"; ctx.fillRect(0, 0, W, H);
      ctx.imageSmoothingQuality = "high"; ctx.drawImage(c, 0, 0, W, H);
    }
    function tone(v) { v = 1 - Math.exp(-v * 1.6); return Math.pow(PA.clamp(v, 0, 1), 1 / 1.15); }

    function starColor() { var x = R(), s = 0; for (var i = 0; i < SW.length; i++) { s += SW[i]; if (x <= s) return SC[i]; } return SC[3]; }
    function starField() {
      var area = (W / u) * (H / u), n = Math.round(area * 0.085), placed = 0, tries = 0;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      while (placed < n && tries < n * 6) {
        tries++;
        var x = R() * W, y = R() * H, d = bandDist(x, y).d, dens = 0.18 + 0.82 * Math.exp(-Math.pow(d / 170, 2));
        if (R() > dens) continue;
        placed++;
        var cl = R(), m = cl < 0.965 ? R() * 0.03 : cl < 0.995 ? R.range(0.03, 0.18) : R.range(0.18, 1);
        var col = starColor(), rad = u * (0.1 + 0.6 * Math.sqrt(m)), a = 0.18 + 0.82 * Math.min(1, m * 6 + R() * 0.45);
        ctx.fillStyle = PA.rgba(col, a);
        ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
        if (m > 0.03) glow(x, y, col, rad * (4 + m * 8), 0.14 + m * 0.35);
        if (m > 0.45) spikes(x, y, col, rad * (10 + m * 18), 0.3 * m);
      }
      for (var c = 0; c < 3; c++) {
        var cx0 = R.range(0.12, 0.88) * W, cy0 = R.range(0.25, 0.85) * H, cr = R.range(14, 30) * u;
        for (var s = 0; s < 70; s++) {
          var rr = Math.abs(R.gauss()) * cr, aa = R() * TAU, x2 = cx0 + rr * Math.cos(aa), y2 = cy0 + rr * Math.sin(aa);
          var m2 = Math.pow(R(), 4), col2 = SC[R() < 0.7 ? 1 : 3], rad2 = u * (0.14 + 0.5 * m2);
          ctx.fillStyle = PA.rgba(col2, 0.6 + 0.4 * m2); ctx.beginPath(); ctx.arc(x2, y2, rad2, 0, TAU); ctx.fill();
          if (m2 > 0.2) glow(x2, y2, col2, rad2 * 6, 0.25);
        }
      }
      ctx.restore();
    }
    function glow(x, y, col, r, a) {
      var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, PA.rgba(col, a)); gr.addColorStop(0.25, PA.rgba(col, a * 0.35)); gr.addColorStop(1, PA.rgba(col, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    function spikes(x, y, col, L, a) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(0.12);
      for (var k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        var gr = ctx.createLinearGradient(0, 0, L, 0);
        gr.addColorStop(0, PA.rgba(col, a)); gr.addColorStop(1, PA.rgba(col, 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, -L * 0.012); ctx.lineTo(L, 0); ctx.lineTo(0, L * 0.012); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    function ringR(gi) { var f = Math.pow(gi / G, 0.82); return [Rx * f, Ry * f]; }
    function angleOf(n) { var gi = PA.genOf(n), j = n - (1 << gi); return span0 + (span1 - span0) * (j + 0.5) / (1 << gi); }
    function place() {
      var pos = { 1: [O[0], O[1]] };
      var J = PA.rng(seed + 99);
      for (var gi = 1; gi <= G; gi++) {
        var rr = ringR(gi), n0 = 1 << gi;
        for (var j = 0; j < n0; j++) {
          var n = n0 + j, a = angleOf(n);
          var jr = 1 + (J() - 0.5) * (gi < 3 ? 0.06 : 0.04), ja = (J() - 0.5) * (span1 - span0) / n0 * (gi < 3 ? 0.12 : 0.18);
          pos[n] = [O[0] + rr[0] * jr * Math.cos(a + ja), O[1] + rr[1] * jr * Math.sin(a + ja), a + ja];
        }
      }
      return pos;
    }

    function graticule() {
      ctx.save(); ctx.strokeStyle = pale + "0.10)"; ctx.lineWidth = 0.45 * u;
      ctx.setLineDash([0.6 * u, 3.2 * u]); ctx.lineCap = "round";
      for (var gi = 1; gi <= G; gi++) {
        var rr = ringR(gi);
        ctx.beginPath(); ctx.ellipse(O[0], O[1], rr[0], rr[1], 0, span0 - 0.06, span1 + 0.06); ctx.stroke();
      }
      ctx.setLineDash([]);
      var outer = ringR(G);
      for (var k = 0; k <= 8; k++) {
        var a = span0 + (span1 - span0) * k / 8;
        ctx.strokeStyle = pale + "0.06)";
        ctx.beginPath(); ctx.moveTo(O[0] + outer[0] * 0.12 * Math.cos(a), O[1] + outer[1] * 0.12 * Math.sin(a));
        ctx.lineTo(O[0] + outer[0] * 1.02 * Math.cos(a), O[1] + outer[1] * 1.02 * Math.sin(a)); ctx.stroke();
      }
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      PA.font(ctx, 6.5 * u, PA.CAPS, 500);
      var ROM = ["", "I", "II", "III", "IV", "V", "VI", "VII"];
      for (gi = 1; gi <= G; gi++) {
        var rr2 = ringR(gi), a2 = span0 + (span1 - span0) * 0.5;
        var x = O[0] + rr2[0] * Math.cos(a2), y = O[1] + rr2[1] * Math.sin(a2);
                ctx.fillStyle = pale + "0.45)"; ctx.fillText(ROM[gi], x, y + 0.3 * u);
      }
      ctx.restore();
    }

    function starSize(gi) { return [5.6, 3.6, 3.0, 2.5, 2.1, 1.8, 1.6][gi] * u; }
    function links(pos) {
      ctx.save(); ctx.lineCap = "round";
      for (var n = 2; n < (1 << (G + 1)); n++) {
        if (!PA.person(data, n)) continue;
        var a = pos[n >> 1], b = pos[n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
        var g0 = starSize(PA.genOf(n >> 1)) * 2.6, g1 = starSize(PA.genOf(n)) * 2.6;
        var x0 = a[0] + dx * g0 / L, y0 = a[1] + dy * g0 / L, x1 = b[0] - dx * g1 / L, y1 = b[1] - dy * g1 / L;
        var gr = ctx.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, "rgba(236,214,170,0.62)"); gr.addColorStop(1, "rgba(236,214,170,0.42)");
        ctx.strokeStyle = gr; ctx.lineWidth = (PA.genOf(n) <= 2 ? 0.75 : 0.55) * u;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      ctx.restore();
    }

    function bigStar(x, y, s, col, root) {
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      glow(x, y, col, s * (root ? 22 : 10), root ? 0.3 : 0.24);
      glow(x, y, [255, 255, 255], s * 3.2, 0.55);
      spikes(x, y, col, s * (root ? 24 : 12), root ? 0.5 : 0.4);
      ctx.fillStyle = "rgba(255,255,255,0.97)"; ctx.beginPath(); ctx.arc(x, y, s * 0.62, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.save(); ctx.strokeStyle = "rgba(236,214,170,0.55)"; ctx.lineWidth = 0.4 * u;
      ctx.beginPath(); ctx.arc(x, y, s * 2.3, 0, TAU); ctx.stroke(); ctx.restore();
    }

    var posAll, nAll;
    function people(pos) {
      for (var n = (1 << (G + 1)) - 1; n >= 1; n--) {
        var p = PA.person(data, n); if (!p) continue;
        var gi = PA.genOf(n), q = pos[n], s = starSize(gi);
        var col = n === 1 ? [255, 236, 200] : SC[[3, 4, 2, 5, 3, 6, 1][n % 7]];
        bigStar(q[0], q[1], s, col, n === 1);
        if (n === 1) { rootLabel(p, q, s); continue; }
        if (gi >= 4) { posAll = pos; nAll = n; radialLabel(p, q, s, gi); } else flatLabel(p, q, s, gi);
      }
    }
    function shadowText() { ctx.shadowColor = "rgba(0,0,6,0.95)"; ctx.shadowBlur = 4 * u; }
    function flatLabel(p, q, s, gi) {
      var sz = [0, 15, 12.5, 10.5][gi] * u;
      ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; shadowText();
      var y = q[1] + s * 2.3 + sz * 1.25;
      PA.font(ctx, sz, PA.SERIF, 500, "italic"); ctx.fillStyle = ivory; ctx.fillText(p.first, q[0], y);
      var s2 = sz * 0.74; PA.font(ctx, s2, PA.CAPS, 600); ctx.fillStyle = PA.rgba(goldC);
      PA.spaced(ctx, p.last.toUpperCase(), q[0], y + s2 * 1.3, s2 * 0.22);
      PA.font(ctx, sz * 0.6, PA.SERIF, 500, "italic"); ctx.fillStyle = pale + "0.7)";
      ctx.fillText(p.yrs, q[0], y + s2 * 1.3 + sz * 0.85);
      ctx.restore();
    }
    function radialLabel(p, q, s, gi) {
      var a = Math.atan2((q[1] - O[1]) / Ry, (q[0] - O[0]) / Rx), right = Math.cos(a) >= 0;
      var nx = Math.cos(a) / Rx, ny = Math.sin(a) / Ry, L = Math.hypot(nx, ny); nx /= L; ny /= L;
      var ang = Math.atan2(ny, nx);
      var outer = gi === G;
      if (!outer) {
        // inner rings: the label runs inward, turned a little away from the line down to the child
        ang += Math.PI;
        var ch = posAll[(nAll >> 1)], cd = Math.atan2(ch[1] - q[1], ch[0] - q[0]);
        var diff = Math.atan2(Math.sin(cd - ang), Math.cos(cd - ang));
        ang -= (diff > 0 ? 1 : -1) * 0.14;
        right = Math.cos(ang) >= 0;
      }
      var sz = (gi === 4 ? 7.6 : gi === 5 ? 6.6 : 5.6) * u;
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(right ? ang : ang + Math.PI); shadowText();
      ctx.textBaseline = "middle";
      var x0 = (right ? 1 : -1) * s * 3.2;
      PA.font(ctx, sz, PA.SERIF, 500, "italic"); var w1 = ctx.measureText(p.first + " ").width;
      var s2 = sz * 0.82; PA.font(ctx, s2, PA.CAPS, 600); var w2 = PA.spacedWidth(ctx, p.last.toUpperCase(), s2 * 0.14);
      var start = right ? x0 : x0 - (w1 + w2);
      ctx.textAlign = "left";
      PA.font(ctx, sz, PA.SERIF, 500, "italic"); ctx.fillStyle = ivory; ctx.fillText(p.first + " ", start, -sz * 0.32);
      PA.font(ctx, s2, PA.CAPS, 600); ctx.fillStyle = PA.rgba(goldC); PA.spaced(ctx, p.last.toUpperCase(), start + w1, -sz * 0.32, s2 * 0.14);
      PA.font(ctx, sz * 0.72, PA.SERIF, 500, "italic"); ctx.fillStyle = pale + "0.68)";
      ctx.textAlign = right ? "left" : "right"; ctx.fillText(p.yrs, x0, sz * 0.62);
      ctx.restore();
    }
    function rootLabel(p, q, s) {
      ctx.save(); ctx.textAlign = "center"; shadowText();
      var y = q[1] + 50 * u;
      PA.font(ctx, 30 * u, PA.SERIF, 500, "italic"); ctx.fillStyle = ivory; ctx.fillText(p.first, q[0], y);
      PA.font(ctx, 19 * u, PA.CAPS, 600); ctx.fillStyle = PA.rgba(goldC); PA.spaced(ctx, p.last.toUpperCase(), q[0], y + 26 * u, 19 * u * 0.28);
      PA.font(ctx, 11 * u, PA.SERIF, 500, "italic"); ctx.fillStyle = pale + "0.75)"; ctx.fillText(p.yrs, q[0], y + 45 * u);
      ctx.restore();
    }

    function frame() {
      var m = 30 * u;
      ctx.save(); ctx.strokeStyle = pale + "0.55)"; ctx.lineWidth = 0.9 * u; ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
      ctx.strokeStyle = pale + "0.3)"; ctx.lineWidth = 0.45 * u; ctx.strokeRect(m + 7 * u, m + 7 * u, W - 2 * m - 14 * u, H - 2 * m - 14 * u);
      ctx.strokeStyle = pale + "0.4)";
      var step = 5 * u, i, x, y;
      for (i = 0, x = m + 7 * u; x <= W - m - 7 * u + 0.1; x += step, i++) {
        var l = i % 10 === 0 ? 7 : i % 5 === 0 ? 4.5 : 2.5;
        ctx.lineWidth = (i % 10 === 0 ? 0.6 : 0.35) * u;
        ctx.beginPath(); ctx.moveTo(x, m); ctx.lineTo(x, m + l * u); ctx.moveTo(x, H - m); ctx.lineTo(x, H - m - l * u); ctx.stroke();
      }
      for (i = 0, y = m + 7 * u; y <= H - m - 7 * u + 0.1; y += step, i++) {
        var l2 = i % 10 === 0 ? 7 : i % 5 === 0 ? 4.5 : 2.5;
        ctx.lineWidth = (i % 10 === 0 ? 0.6 : 0.35) * u;
        ctx.beginPath(); ctx.moveTo(m, y); ctx.lineTo(m + l2 * u, y); ctx.moveTo(W - m, y); ctx.lineTo(W - m - l2 * u, y); ctx.stroke();
      }
      ctx.restore();
    }
    function title() {
      var t = (data.title || "Our Family").toUpperCase();
      ctx.save(); ctx.textAlign = "center"; shadowText();
      var size = PA.fitSize(ctx, t, 44 * u, PA.CAPS, 500, 780 * u, 0.24);
      ctx.fillStyle = ivory; PA.spaced(ctx, t, W / 2, 125 * u, size * 0.24);
      ctx.strokeStyle = pale + "0.5)"; ctx.lineWidth = 0.6 * u;
      ctx.beginPath(); ctx.moveTo(W / 2 - 160 * u, 150 * u); ctx.lineTo(W / 2 - 12 * u, 150 * u); ctx.moveTo(W / 2 + 12 * u, 150 * u); ctx.lineTo(W / 2 + 160 * u, 150 * u); ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(W / 2, 150 * u, [255, 240, 215], 10 * u, 0.6); spikes(W / 2, 150 * u, [255, 240, 215], 14 * u, 0.7); ctx.restore();
      if (data.sub) { ctx.save(); ctx.textAlign = "center"; shadowText(); PA.font(ctx, 19 * u, PA.SERIF, 400, "italic"); ctx.fillStyle = pale + "0.8)"; ctx.fillText(data.sub, W / 2, 182 * u); ctx.restore(); }
    }
    function footer() {
      var n = 0; for (var i = 2; i < (1 << (G + 1)); i++) if (PA.person(data, i)) n++;
      ctx.save(); ctx.textAlign = "center"; shadowText(); ctx.fillStyle = pale + "0.6)";
      PA.font(ctx, 8.5 * u, PA.CAPS, 500);
      PA.spaced(ctx, (data.foot || ("A constellation of " + (n + 1) + " stars  ·  " + G + " generations")).toUpperCase(), W / 2, (hu - 62) * u, 8.5 * u * 0.32);
      ctx.restore();
    }
    function grainFilm() {
      var t = PA.canvas(256, 256), tc = t.getContext("2d"), im = tc.createImageData(256, 256), r = PA.rng(seed + 5);
      for (var i = 0; i < im.data.length; i += 4) { var v = 128 + (r() - 0.5) * 60; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      tc.putImageData(im, 0, 0);
      ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.12; ctx.fillStyle = ctx.createPattern(t, "repeat"); ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  };
})(typeof window !== "undefined" ? window : self);
