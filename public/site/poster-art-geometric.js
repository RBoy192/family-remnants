// Fine-art poster style "Geometric": the ancestors in rings around the chosen person, built like an Islamic
// geometric rosette. Everything shares one symmetry: every strap crossing, ray and lattice line falls on the
// same angles as the cell walls, and every strap weaves over, under, over.
(function (g) {
  "use strict";
  var PA = g.PosterArt, TAU = Math.PI * 2;

  PA.styles.geometric = function (ctx, W, H, data, opts) {
    var u = W / 1000, G = PA.clamp(opts.gen || 5, 3, 6), hu = H / u;
    var R = PA.rng(opts.seed || 5);
    var C = {
      ink0: "#050b1d", ink1: "#0b1a3f", ink2: "#13295c",
      pat: [17, 41, 96], mat: [10, 64, 72],
      ivory: "#f4ecd6", gold: "#e3c37c", goldDim: "rgba(227,195,124,0.55)", outline: "#1a1206"
    };
    var gold = (function () {
      var gr = ctx.createLinearGradient(0, 0, W, H);
      var st = [["#7d5c24", 0], ["#d9b768", 0.12], ["#f6e5aa", 0.2], ["#b48b3d", 0.31], ["#e8cd86", 0.43], ["#8c6a2c", 0.52],
        ["#f2dc9c", 0.63], ["#b9934a", 0.74], ["#f7e8b4", 0.84], ["#9a7634", 0.93], ["#d8b465", 1]];
      st.forEach(function (s) { gr.addColorStop(s[1], s[0]); });
      return gr;
    })();
    // a strap style scaled to width w
    function strap(w, alpha) {
      return { w: w, edge: Math.max(w * 0.17, u * 0.12), outline: alpha ? "rgba(20,14,4," + alpha + ")" : "#120c03", fill: gold, core: "rgba(255,247,215,0.55)", coreW: Math.max(w * 0.12, u * 0.06) };
    }

    // ---- page: lapis ground, faint lattice, frame, title ----
    var titleBottom = 205, footTop = hu - 125;
    var cx = W / 2, cy = ((titleBottom + footTop) / 2) * u;
    var Rw = 452 * u;                                    // outermost radius of the wheel (tips of the rays)
    cy = Math.max(cy, (titleBottom + 6) * u + Rw);

    var bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * 0.62);
    bg.addColorStop(0, C.ink2); bg.addColorStop(0.45, C.ink1); bg.addColorStop(1, C.ink0);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    PA.grain(ctx, W, H, 91, 0.10, false);

    var M = 26 * u;                                      // frame margin
    lattice();
    frame();
    title();

    // ---- the wheel ----
    var rc = 140 * u;                                    // central rosette radius
    var rOrnIn = 398 * u, rOrnOut = 434 * u;             // outer woven band
    var band = 13 * u;                                   // guilloche band between rings
    var r0 = rc + 12 * u, r1 = rOrnIn - 6 * u;
    var wts = G === 6 ? [0.8, 0.8, 0.85, 0.95, 1.2, 1.45] : G === 5 ? [0.95, 0.95, 1, 1.1, 1.6] : G === 4 ? [1, 1, 1.1, 1.3] : [1, 1, 1.2];
    var avail = r1 - r0 - band * (G - 1), sw = wts.reduce(function (a, b) { return a + b; }, 0);
    var rings = [], rr = r0;
    for (var k = 0; k < G; k++) { var wdt = avail * wts[k] / sw; rings.push([rr, rr + wdt]); rr += wdt + band; }

    // disc behind the wheel, a soft glow and a dark rim
    ctx.save();
    var halo = ctx.createRadialGradient(cx, cy, Rw * 0.7, cx, cy, Rw * 1.12);
    halo.addColorStop(0, "rgba(227,195,124,0.10)"); halo.addColorStop(1, "rgba(227,195,124,0)");
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, Rw * 1.12, 0, TAU); ctx.fill();
    var disc = ctx.createRadialGradient(cx, cy, 0, cx, cy, rOrnOut);
    disc.addColorStop(0, "#0a1636"); disc.addColorStop(0.8, "#0b1940"); disc.addColorStop(1, "#060e26");
    ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(cx, cy, rOrnOut + 2 * u, 0, TAU); ctx.fill();
    ctx.restore();

    rays();
    cells();
    for (k = 0; k < G - 1; k++) guilloche((rings[k][1] + rings[k + 1][0]) / 2, band, 1 << (k + 2));
    // gold rules bounding every ring
    rings.forEach(function (rg) { ring(rg[0], 0.9 * u); ring(rg[1], 0.9 * u); });
    wovenBand();
    rosette();
    footer();
    PA.grain(ctx, W, H, 17, 0.05, false);

    // =================== pieces ===================
    function P(r, a) { return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
    function ring(r, w) {
      ctx.save(); ctx.strokeStyle = "#120c03"; ctx.lineWidth = w + 1.2 * u * 0.5;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = gold; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); ctx.restore();
    }
    function circlePts(r, n, a0) { var p = []; for (var i = 0; i < n; i++) p.push(P(r, (a0 || 0) + TAU * i / n)); return p; }

    function lattice() {
      // the classic eight-point star pattern: Hankin's method on the octagon-and-square tiling, centred on the wheel
      var s = 1000 / 7 * u, A = s / (1 + Math.SQRT2), Ro = A / (2 * Math.sin(Math.PI / 8)), polys = [];
      var nx = Math.ceil(W / s / 2) + 1, ny = Math.ceil(H / s / 2) + 2;
      for (var i = -nx; i <= nx; i++) for (var j = -ny; j <= ny; j++) {
        var x = cx + i * s, y = cy + j * s, o = [];
        for (var k = 0; k < 8; k++) { var t = Math.PI / 8 + k * Math.PI / 4; o.push([x + Ro * Math.cos(t), y + Ro * Math.sin(t)]); }
        polys.push(o);
        var sx = x + s / 2, sy = y + s / 2, h = A / Math.SQRT2;
        polys.push([[sx, sy - h], [sx + h, sy], [sx, sy + h], [sx - h, sy]]);
      }
      var strands = PA.hankin(polys, 67.5 * Math.PI / 180).map(function (st) { return PA.densify(st, 4 * u); });
      var res = PA.interlace(strands);
      ctx.save();
      ctx.beginPath(); ctx.rect(M + 31 * u, M + 31 * u, W - 2 * M - 62 * u, H - 2 * M - 62 * u); ctx.clip();
      ctx.globalAlpha = 0.2;
      var st = strap(3.4 * u); st.core = null;
      PA.paintStraps(ctx, strands, res, st);
      ctx.globalAlpha = 1;
      // fade toward the title and footer so type reads clearly, and darken under the wheel
      var f = ctx.createLinearGradient(0, 0, 0, H);
      f.addColorStop(0, "rgba(5,11,29,0.9)"); f.addColorStop((titleBottom + 20) * u / H, "rgba(5,11,29,0.15)");
      f.addColorStop((footTop - 30) * u / H, "rgba(5,11,29,0.15)"); f.addColorStop(1, "rgba(5,11,29,0.9)");
      ctx.fillStyle = f; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function frame() {
      ctx.save();
      function rect(m, w, c) { ctx.strokeStyle = c || gold; ctx.lineWidth = w; ctx.strokeRect(m, m, W - 2 * m, H - 2 * m); }
      rect(M, 2.2 * u); rect(M + 5 * u, 0.6 * u);
      rect(M + 26 * u, 0.6 * u); rect(M + 30 * u, 1.4 * u);
      // woven border between the rules: two zig-zag strands on each side, ending under the corner stars
      var a = M + 8 * u, b = M + 23 * u, strands = [];
      function side(x0, y0, x1, y1, nx, ny) {
        var L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(4, Math.round(L / (15 * u))), dx = (x1 - x0) / n, dy = (y1 - y0) / n;
        for (var ph = 0; ph < 2; ph++) {
          var pts = [];
          for (var i = 0; i <= n; i++) { var o = ((i + ph) % 2) ? a : b; pts.push([x0 + dx * i + nx * o, y0 + dy * i + ny * o]); }
          strands.push({ pts: pts, closed: false });
        }
      }
      var c0 = M + 40 * u;
      side(c0, 0, W - c0, 0, 0, 1); side(c0, H, W - c0, H, 0, -1);
      side(0, c0, 0, H - c0, 1, 0); side(W, c0, W, H - c0, -1, 0);
      PA.paintStraps(ctx, strands, PA.interlace(strands), strap(2.6 * u));
      // corner medallions
      [[M + 15.5 * u, M + 15.5 * u], [W - M - 15.5 * u, M + 15.5 * u], [M + 15.5 * u, H - M - 15.5 * u], [W - M - 15.5 * u, H - M - 15.5 * u]].forEach(function (p) {
        ctx.fillStyle = C.ink0; ctx.beginPath(); ctx.arc(p[0], p[1], 21 * u, 0, TAU); ctx.fill();
        star8(p[0], p[1], 18 * u, 2.2 * u);
      });
      ctx.restore();
    }
    // a small interlaced {8/3} star with its ring
    function star8(x, y, r, w) {
      var pts = []; for (var k = 0; k < 8; k++) { var a = TAU * (k * 3 % 8) / 8 - Math.PI / 2; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
      var circ = []; for (k = 0; k < 64; k++) circ.push([x + r * 0.72 * Math.cos(TAU * k / 64), y + r * 0.72 * Math.sin(TAU * k / 64)]);
      var s = [{ pts: pts, closed: true }, { pts: circ, closed: true }];
      PA.paintStraps(ctx, s, PA.interlace(s), strap(w));
      ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(x, y, r * 0.14, 0, TAU); ctx.fill();
    }

    function title() {
      var t = (data.title || "Our Family").toUpperCase();
      ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      var size = PA.fitSize(ctx, t, 50 * u, PA.CAPS, 600, 760 * u, 0.16);
      ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 6 * u; ctx.shadowOffsetY = 1.5 * u;
      ctx.fillStyle = gold; PA.spaced(ctx, t, W / 2, 128 * u, size * 0.16);
      ctx.shadowColor = "transparent";
      // rule with a star
      var y = 152 * u; ctx.strokeStyle = gold; ctx.lineWidth = 1 * u;
      ctx.beginPath(); ctx.moveTo(W / 2 - 230 * u, y); ctx.lineTo(W / 2 - 20 * u, y); ctx.moveTo(W / 2 + 20 * u, y); ctx.lineTo(W / 2 + 230 * u, y); ctx.stroke();
      [-236, 236].forEach(function (d) { ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(W / 2 + d * u, y, 2.2 * u, 0, TAU); ctx.fill(); });
      star8(W / 2, y, 10 * u, 1.3 * u);
      if (data.sub) {
        PA.font(ctx, 21 * u, PA.SERIF, 400, "italic"); ctx.fillStyle = "rgba(244,236,214,0.82)";
        ctx.fillText(data.sub, W / 2, 188 * u);
      }
      ctx.restore();
    }

    function footer() {
      var y = (footTop + 62) * u;
      ctx.save(); ctx.textAlign = "center"; ctx.fillStyle = "rgba(244,236,214,0.72)";
      var n = 0; for (var i = 2; i < (1 << (G + 1)); i++) if (PA.person(data, i)) n++;
      var line = data.foot || (n + " ancestors  ·  " + G + " generations");
      PA.font(ctx, 9 * u, PA.CAPS, 500); PA.spaced(ctx, line.toUpperCase(), W / 2, y, 9 * u * 0.3);
      // key
      var ky = y - 30 * u;
      [[C.pat, "Father's line", -1], [C.mat, "Mother's line", 1]].forEach(function (k) {
        var x = W / 2 + k[2] * 120 * u;
        ctx.fillStyle = PA.rgba(k[0]); ctx.strokeStyle = gold; ctx.lineWidth = 0.8 * u;
        ctx.beginPath(); ctx.arc(x - 50 * u, ky - 4 * u, 6 * u, 0, TAU); ctx.fill(); ctx.stroke();
        PA.font(ctx, 15 * u, PA.SERIF, 500, "italic"); ctx.fillStyle = "rgba(244,236,214,0.8)"; ctx.textAlign = "left";
        ctx.fillText(k[1], x - 40 * u, ky);
      });
      ctx.restore();
    }

    function rays() {
      // a woven, scalloped edge: two strands of arches half a step apart, one arch per outer cell
      var n = 1 << G, a0 = Math.PI / 2, R0 = rOrnOut + 1 * u, h = Rw - R0 - 2 * u, A = [], B = [], steps = n * 40;
      for (var i = 0; i < steps; i++) {
        var t = a0 + TAU * i / steps, ph = n * (t - a0) / 2;
        A.push(P(R0 + h * Math.pow(Math.abs(Math.sin(ph)), 0.75), t));
        B.push(P(R0 + h * Math.pow(Math.abs(Math.cos(ph)), 0.75), t));
      }
      var str = [{ pts: A, closed: true }, { pts: B, closed: true }];
      PA.paintStraps(ctx, str, PA.interlace(str), strap(2.4 * u));
      // gold drops at the tips
      for (i = 0; i < 2 * n; i++) { var q = P(Rw + 4 * u, a0 + TAU * (i + 0.5) / (2 * n)); ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(q[0], q[1], 1.6 * u, 0, TAU); ctx.fill(); }
    }

    function cells() {
      for (var gi = 1; gi <= G; gi++) {
        var nC = 1 << gi, rg = rings[gi - 1];
        for (var j0 = 0; j0 < nC; j0++) fillCell(gi, rg, nC, j0);
        if (gi <= 3) ringPattern(gi, rg);
        for (var j = 0; j < nC; j++) {
          var n = nC + j, a0 = Math.PI / 2 + TAU * j / nC, a1 = a0 + TAU / nC;
          var gap = (0.9 * u) / ((rg[0] + rg[1]) / 2);
          ctx.beginPath(); ctx.arc(cx, cy, rg[1], a0 + gap, a1 - gap); ctx.arc(cx, cy, rg[0], a1 - gap, a0 + gap, true); ctx.closePath();
          // inner hairline border
          ctx.save(); ctx.clip();
          
          ctx.strokeStyle = "rgba(227,195,124,0.35)"; ctx.lineWidth = 0.5 * u;
          var ins = 2.6 * u, gi2 = ins / ((rg[0] + rg[1]) / 2);
          ctx.beginPath(); ctx.arc(cx, cy, rg[1] - ins, a0 + gap + gi2, a1 - gap - gi2); ctx.arc(cx, cy, rg[0] + ins, a1 - gap - gi2, a0 + gap + gi2, true); ctx.closePath(); ctx.stroke();
          ctx.restore();
          // the wall between cells
          var p0 = P(rg[0], a0), p1 = P(rg[1], a0);
          ctx.strokeStyle = gold; ctx.lineWidth = 1.1 * u; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
          cellText(n, gi, rg[0], rg[1], a0, a1);
        }
      }
    }

    function fillCell(gi, rg, nC, j) {
      var a0 = Math.PI / 2 + TAU * j / nC, a1 = a0 + TAU / nC, side = j < nC / 2 ? C.pat : C.mat;
      var gap = (0.9 * u) / ((rg[0] + rg[1]) / 2);
      var grd = ctx.createRadialGradient(cx, cy, rg[0], cx, cy, rg[1]);
      grd.addColorStop(0, PA.rgba(PA.lerpC(side, [0, 0, 0], 0.18)));
      grd.addColorStop(0.55, PA.rgba(PA.lerpC(side, [255, 255, 255], 0.03)));
      grd.addColorStop(1, PA.rgba(PA.lerpC(side, [0, 0, 0], 0.22)));
      ctx.beginPath(); ctx.arc(cx, cy, rg[1], a0 + gap, a1 - gap); ctx.arc(cx, cy, rg[0], a1 - gap, a0 + gap, true); ctx.closePath();
      ctx.fillStyle = grd; ctx.fill();
    }
    // a faint woven band inside a wide ring: Hankin's method on one row of near-square polar cells, whose count is a
    // multiple of the ring's cells so the pattern repeats exactly in every cell
    function ringPattern(gi, rg) {
      var nC = 1 << gi, depth = rg[1] - rg[0], rmid = (rg[0] + rg[1]) / 2;
      var m = Math.max(1, Math.round(TAU * rmid / (depth * nC))), N = nC * m, polys = [], a0 = Math.PI / 2;
      for (var i = 0; i < N; i++) {
        var t0 = a0 + TAU * i / N, t1 = a0 + TAU * (i + 1) / N;
        polys.push([P(rg[0], t0), P(rg[0], t1), P(rg[1], t1), P(rg[1], t0)]);
      }
      var str = PA.hankin(polys, 62 * Math.PI / 180).map(function (s) { return PA.densify(s, 2 * u); });
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rg[1], 0, TAU); ctx.arc(cx, cy, rg[0], 0, TAU, true); ctx.clip();
      ctx.globalAlpha = 0.17;
      var st = strap(2.4 * u); st.core = null;
      PA.paintStraps(ctx, str, PA.interlace(str), st);
      ctx.restore();
      // soften behind the type
      ctx.save();
      var sh = ctx.createRadialGradient(cx, cy, rg[0], cx, cy, rg[1]);
      ctx.restore();
    }

    function cellText(n, gi, ra, rb, a0, a1) {
      var p = PA.person(data, n);
      ctx.save(); ctx.textBaseline = "middle";
      if (!p) {
        // an empty place: a small star, so the pattern stays whole
        var m = P((ra + rb) / 2, (a0 + a1) / 2); ctx.globalAlpha = 0.5; star8(m[0], m[1], Math.min(rb - ra, 30 * u) * 0.28, 0.9 * u); ctx.restore(); return;
      }
      var first = p.first || "", last = (p.last || "").toUpperCase(), yrs = p.yrs || "";
      var depth = rb - ra, rm = (ra + rb) / 2;
      var radial = (gi >= 5) || (G >= 6 && gi >= 5);
      if (!radial) {
        var groups = gi === 1 ? [[a0 + (a1 - a0) * (j1(n) ? 0.25 : 0.75), true], [a0 + (a1 - a0) * (j1(n) ? 0.75 : 0.25), false]] : [[(a0 + a1) / 2, null]];
        groups.forEach(function (gp, gk) {
          var a = gp[0], up = Math.sin(a) < 0.0001;   // top half reads clockwise
          var span = (gi === 1 ? (a1 - a0) * 0.45 : (a1 - a0) * 0.86) * rm;
          var s1 = PA.clamp(depth * (gi === 1 ? 0.36 : 0.3), 5 * u, 17 * u), s2 = s1 * 0.78, s3 = s1 * 0.62;
          var lines = gi === 1 ? (gk === 0 ? [[first, s1 * 1.15, PA.SERIF, 500, "italic", 0, C.ivory], [last, s2 * 1.15, PA.CAPS, 600, null, 0.14, C.gold]] : [[yrs, s3 * 1.4, PA.SERIF, 500, "italic", 0.04, C.ivory]])
            : [[first, s1, PA.SERIF, 500, "italic", 0, C.ivory], [last, s2, PA.CAPS, 600, null, 0.14, C.gold], [yrs, s3, PA.SERIF, 500, "italic", 0.03, "rgba(244,236,214,0.78)"]];
          // fit each line to the arc
          lines.forEach(function (L) { L[1] = PA.fitSize(ctx, L[0], L[1], L[2], L[3], span, L[5], L[4]); });
          var tot = lines.reduce(function (s, L) { return s + L[1] * 1.08; }, 0);
          var top = rm + (up ? 1 : -1) * tot / 2;            // first line nearest the reader's top
          lines.forEach(function (L) {
            var r = top - (up ? 1 : -1) * L[1] * 0.54;
            PA.font(ctx, L[1], L[2], L[3], L[4]); ctx.fillStyle = L[6];
            PA.arcText(ctx, L[0], cx, cy, r, a, L[1] * L[5], up);
            top -= (up ? 1 : -1) * L[1] * 1.08;
          });
        });
      } else {
        var a = (a0 + a1) / 2, right = Math.cos(a) > 0;
        var wid = (a1 - a0) * ra * 0.9, len = depth * 0.86;
        var t1 = PA.fitSize(ctx, first, Math.min(wid * 0.3, 12 * u), PA.SERIF, 500, len, 0, "italic");
        var t2 = PA.fitSize(ctx, last, Math.min(wid * 0.25, 10 * u), PA.CAPS, 600, len, 0.1);
        var t3 = PA.fitSize(ctx, yrs, Math.min(wid * 0.2, 8 * u), PA.SERIF, 500, len, 0.02, "italic");
        var lines = [[first, t1, PA.SERIF, 500, "italic", 0, C.ivory], [last, t2, PA.CAPS, 600, null, 0.1, C.gold], [yrs, t3, PA.SERIF, 500, "italic", 0.02, "rgba(244,236,214,0.78)"]];
        var tot = lines.reduce(function (s, L) { return s + L[1] * 1.05; }, 0);
        var m = P(rm, a);
        ctx.translate(m[0], m[1]); ctx.rotate(right ? a : a + Math.PI); ctx.textAlign = "center";
        var y = -tot / 2;
        lines.forEach(function (L) {
          PA.font(ctx, L[1], L[2], L[3], L[4]); ctx.fillStyle = L[6];
          PA.spaced(ctx, L[0], 0, y + L[1] * 0.52, L[1] * L[5]); y += L[1] * 1.05;
        });
      }
      ctx.restore();
    }
    function j1(n) { return n % 2 === 1; }

    function guilloche(rm, bw, N) {
      // two strands r = rm ± a·sin(N(θ − π/2)), crossing on every cell wall and half-wall
      var a = bw * 0.5 - 1.6 * u, steps = N * 24, A = [], B = [];
      for (var i = 0; i < steps; i++) {
        var t = Math.PI / 2 + TAU * i / steps, s = Math.sin(N * (t - Math.PI / 2));
        A.push(P(rm + a * s, t)); B.push(P(rm - a * s, t));
      }
      var str = [{ pts: A, closed: true }, { pts: B, closed: true }];
      ctx.save(); ctx.fillStyle = "#071027"; ctx.beginPath(); ctx.arc(cx, cy, rm + bw / 2, 0, TAU); ctx.arc(cx, cy, rm - bw / 2, 0, TAU, true); ctx.fill();
      PA.paintStraps(ctx, str, PA.interlace(str), strap(2.1 * u));
      for (i = 0; i < 2 * N; i++) { var q = P(rm, Math.PI / 2 + Math.PI * (i + 0.5) / N); ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(q[0], q[1], 0.9 * u, 0, TAU); ctx.fill(); }
      ctx.restore();
    }

    function wovenBand() {
      // two zig-zag strands between rOrnIn and rOrnOut, crossed by two circles: a woven basket band
      var n = 1 << (G + 1), A = [], B = [], a0 = Math.PI / 2;
      var ri = rOrnIn + 2.5 * u, ro = rOrnOut - 2.5 * u;
      for (var i = 0; i < n; i++) {
        var t = a0 + TAU * i / n;
        A.push(P(i % 2 ? ro : ri, t)); B.push(P(i % 2 ? ri : ro, t));
      }
      function dense(pts) { var out = []; for (var i = 0; i < pts.length; i++) { var p = pts[i], q = pts[(i + 1) % pts.length]; for (var k = 0; k < 6; k++) out.push([p[0] + (q[0] - p[0]) * k / 6, p[1] + (q[1] - p[1]) * k / 6]); } return out; }
      var str = [{ pts: dense(A), closed: true }, { pts: dense(B), closed: true },
        { pts: circlePts(rOrnIn + 9 * u, 720), closed: true }, { pts: circlePts(rOrnOut - 9 * u, 720), closed: true }];
      ctx.save(); ctx.fillStyle = "#06102a"; ctx.beginPath(); ctx.arc(cx, cy, rOrnOut, 0, TAU); ctx.arc(cx, cy, rOrnIn, 0, TAU, true); ctx.fill();
      PA.paintStraps(ctx, str, PA.interlace(str), strap(2.7 * u));
      ctx.restore();
      ring(rOrnIn, 1.6 * u); ring(rOrnOut, 2.2 * u);
      // jewel at each point where the zig-zags turn on the outside
      for (i = 0; i < n; i++) { var q = P((rOrnIn + rOrnOut) / 2, a0 + TAU * (i + 0.5) / n); ctx.fillStyle = "rgba(227,195,124,0.9)"; ctx.beginPath(); ctx.arc(q[0], q[1], 1.1 * u, 0, TAU); ctx.fill(); }
    }

    function rosette() {
      // a sixteen-fold rosette by Hankin's method on a polar mesh (a 16-gon and two rings of 16 cells), contact
      // angle 67.5 degrees, woven, with the chosen person in a medallion at its heart
      var n = 16, ra = rc * 0.56, rb = rc * 0.8, f = function (i) { return -Math.PI / 2 + TAU * i / n + Math.PI / n; };
      var polys = [], p0 = [], i;
      for (i = 0; i < n; i++) p0.push(P(ra, f(i)));
      polys.push(p0);
      for (i = 0; i < n; i++) polys.push([P(ra, f(i)), P(ra, f(i + 1)), P(rb, f(i + 1)), P(rb, f(i))]);
      for (i = 0; i < n; i++) polys.push([P(rb, f(i)), P(rb, f(i + 1)), P(rc, f(i + 1)), P(rc, f(i))]);
      var str = PA.hankin(polys, 67.5 * Math.PI / 180).map(function (s) { return PA.densify(s, 2 * u); });
      ctx.save();
      var d = ctx.createRadialGradient(cx, cy, 0, cx, cy, rc + 4 * u);
      d.addColorStop(0, "#1a3570"); d.addColorStop(0.55, "#0f2152"); d.addColorStop(1, "#071029");
      ctx.fillStyle = d; ctx.beginPath(); ctx.arc(cx, cy, rc + 4 * u, 0, TAU); ctx.fill();
      var rclip = rc * Math.cos(Math.PI / n) - 2.5 * u;
      ctx.beginPath(); ctx.arc(cx, cy, rclip, 0, TAU); ctx.clip();
      PA.paintStraps(ctx, str, PA.interlace(str), strap(2.6 * u));
      ctx.restore();
      ring(rclip, 1.4 * u);
      // medallion
      var rm = rc * 0.4;
      ctx.save();
      var md = ctx.createRadialGradient(cx, cy - rm * 0.3, 0, cx, cy, rm);
      md.addColorStop(0, "#1d3b7a"); md.addColorStop(1, "#0a1738");
      ctx.fillStyle = md; ctx.beginPath(); ctx.arc(cx, cy, rm, 0, TAU); ctx.fill(); ctx.restore();
      ring(rm, 1.6 * u); ring(rm + 3.2 * u, 0.6 * u);
      ring(rc + 4 * u, 1.8 * u); ring(rc + 8 * u, 0.7 * u);
      // the chosen person
      var p = PA.person(data, 1) || {};
      ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var mw = rm * 1.7;
      var s1 = PA.fitSize(ctx, p.first || "", 16 * u, PA.SERIF, 500, mw, 0, "italic");
      var s2 = PA.fitSize(ctx, (p.last || "").toUpperCase(), 11 * u, PA.CAPS, 600, mw, 0.1);
      ctx.fillStyle = C.ivory; PA.font(ctx, s1, PA.SERIF, 500, "italic"); ctx.fillText(p.first || "", cx, cy - 12 * u);
      ctx.fillStyle = gold; PA.font(ctx, s2, PA.CAPS, 600); PA.spaced(ctx, (p.last || "").toUpperCase(), cx, cy + 4 * u, s2 * 0.1);
      ctx.fillStyle = "rgba(244,236,214,0.8)"; PA.font(ctx, 8 * u, PA.SERIF, 500, "italic"); ctx.fillText(p.yrs || "", cx, cy + 18 * u);
      ctx.restore();
    }
  };
})(typeof window !== "undefined" ? window : self);
