// Fine-art poster style "Arbor": a painted oak whose limbs are the family. The trunk is the chosen person; it
// forks into their parents, each limb forks again into grandparents, and so on, so the shape of the tree is the
// pedigree itself. Limbs follow da Vinci's rule (thickness shared at every fork), carry shaded bark, and end in
// twigs and tens of thousands of lit leaves. Everything is seeded, so any print size shows the same tree.
(function (g) {
  "use strict";
  var PA = g.PosterArt, TAU = Math.PI * 2;

  PA.styles.arbor = function (ctx, W, H, data, opts) {
    var u = W / 1000, hu = H / u, G = PA.clamp(opts.gen || 5, 3, 6), seed = opts.seed || 3;
    var R = PA.rng(seed), N = PA.noise(seed + 11), N2 = PA.noise(seed + 12);
    var L = norm([-0.62, -0.78]);                       // light from the upper left
    var ink = "#33261a", sepia = [92, 68, 44];
    var LEAF = [[38, 52, 30], [52, 72, 36], [70, 94, 44], [96, 122, 56], [132, 150, 72], [170, 178, 96]];

    // ---- layout ----
    // opts.layout lets a caller (the painted oak's guide picture) give the tree the whole sheet
    var lay = opts.layout || {}, guide = !!opts.guide;
    var titleBottom = lay.titleBottom != null ? lay.titleBottom : 205, footTop = hu - (lay.foot != null ? lay.foot : 112);
    var ground = (footTop - 118) * u, base = [500 * u, ground];
    var Rx = (lay.rx || 385) * u, labTop = 36 * u;
    var trunkH = (lay.trunk || Math.max(150, (hu - 400) * 0.16)) * u;
    var C = [500 * u, ground - trunkH];                  // the first fork
    var Ry = lay.ry ? lay.ry * u : Math.max(Rx * 0.95, C[1] - (titleBottom + 105) * u);
    var span0 = Math.PI + (lay.span != null ? lay.span : 0.36), span1 = TAU - (lay.span != null ? lay.span : 0.36);

    var pos = place();
    var thick = []; for (var k = 0; k <= G + 3; k++) thick[k] = 4.6 * u * (lay.thick || 1) * Math.pow(2, (G - k) * 0.74);
    var limbs = [], twigs = [], clusters = [], curDepth = 1;
    build();

    paper();
    if (!guide) title();
    glowBehind();
    hills();
    groundShadow();
    leaves(0);                                           // the foliage behind the limbs
    roots();
    paintWood(twigs.concat(limbs).sort(function (a, b) { return b.depth - a.depth; }));
    leaves(1);                                           // the foliage in front
    grass();
    if (opts.out) exportGeometry(opts.out);
    if (!guide) { labels(); rootLabel(); footer(); }
    PA.grain(ctx, W, H, seed + 31, 0.16, true);

    // where every name and branch went, in fractions of the sheet, so a painting made over this picture can be labelled
    function exportGeometry(o) {
      var f = function (x, y) { return [x / W, y / H]; };
      o.G = G; o.C = f(C[0], C[1]); o.base = f(base[0], base[1]); o.pos = {}; o.limbs = {};
      for (var n in pos) o.pos[n] = f(pos[n][0], pos[n][1]);
      limbs.forEach(function (lm) { if (lm.n) o.limbs[lm.n] = lm.pts.map(function (p) { return [p.x / W, p.y / H, p.w / W]; }); });
    }
    // =================== geometry ===================
    function norm(v) { var l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
    function ringF(gi) { return 0.18 + 0.82 * Math.pow(gi / G, 1.25); }
    function place() {
      var pos = { 1: C.slice() }, J = PA.rng(seed + 5);
      for (var gi = 1; gi <= G; gi++) {
        var n0 = 1 << gi, f = ringF(gi);
        for (var j = 0; j < n0; j++) {
          var mid = (span0 + span1) / 2, half = (span1 - span0) / 2 * (0.55 + 0.45 * Math.pow(gi / G, 0.7));
          var n = n0 + j, a = mid - half + 2 * half * (j + 0.5) / n0;
          var st = (gi === G && G >= 5) ? (j % 2 ? 0.925 : 1) : 1;     // stagger the outer names
          if (gi === G - 1 && G >= 5) st = j % 2 ? 0.97 : 1.0;
          var jr = 1 + (J() - 0.5) * 0.04, ja = (J() - 0.5) * (span1 - span0) / n0 * 0.1;
          pos[n] = [C[0] + Rx * f * st * jr * Math.cos(a + ja), C[1] + Ry * f * st * jr * Math.sin(a + ja)];
        }
      }
      relax(pos);
      return pos;
    }
    // nudge names apart until no two overlap, keeping each close to its place
    function labelSize(n) {
      var p = PA.person(data, n); if (!p) return [0, 0];
      var gi = PA.genOf(n), sz = labelPt(gi);
      PA.font(ctx, sz, PA.SERIF, 600, "italic"); var w1 = ctx.measureText(p.first).width;
      var s2 = sz * 0.74; PA.font(ctx, s2, PA.CAPS, 600); var w2 = PA.spacedWidth(ctx, p.last.toUpperCase(), s2 * 0.14);
      return [Math.max(w1, w2) + 4 * u, sz * 2.75];
    }
    function relax(pos) {
      var ids = [], home = {}, sz = {};
      for (var n = 2; n < (1 << (G + 1)); n++) if (PA.person(data, n)) { ids.push(n); home[n] = pos[n].slice(); sz[n] = labelSize(n); }
      for (var it = 0; it < 300; it++) {
        var moved = false;
        for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) {
          var a = ids[i], b = ids[j], A = pos[a], B = pos[b];
          var ox = (sz[a][0] + sz[b][0]) / 2 - Math.abs(A[0] - B[0]), oy = (sz[a][1] + sz[b][1]) / 2 - Math.abs(A[1] - B[1]);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          var wa = PA.genOf(a) < PA.genOf(b) ? 0.25 : PA.genOf(a) > PA.genOf(b) ? 0.75 : 0.5;
          if (ox < oy * 1.6) { var d = (A[0] < B[0] ? -1 : 1) * ox * 0.52; A[0] += d * wa; B[0] -= d * (1 - wa); }
          else { var e = (A[1] < B[1] ? -1 : 1) * oy * 0.52; A[1] += e * wa; B[1] -= e * (1 - wa); }
        }
        ids.forEach(function (n) { pos[n][0] += (home[n][0] - pos[n][0]) * 0.02; pos[n][1] += (home[n][1] - pos[n][1]) * 0.02; });
        if (!moved) break;
      }
    }
    function labelPt(gi) { var sz = ({ 1: 15, 2: 12.5, 3: 10.5, 4: 9, 5: 8, 6: 6.6 })[gi] * u * (G >= 6 && gi >= 4 ? 0.88 : 1); return G <= 4 ? sz * 1.12 : sz; }
    function bez(p0, p1, p2, p3, t) {
      var s = 1 - t;
      return [s * s * s * p0[0] + 3 * s * s * t * p1[0] + 3 * s * t * t * p2[0] + t * t * t * p3[0],
        s * s * s * p0[1] + 3 * s * s * t * p1[1] + 3 * s * t * t * p2[1] + t * t * t * p3[1]];
    }
    // a limb: points along a curve, with width at each point
    function limb(p0, d0, p3, d3, w0, w1, wig, kind) {
      var Lh = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
      var c1 = [p0[0] + d0[0] * Lh * 0.38, p0[1] + d0[1] * Lh * 0.38], c2 = [p3[0] - d3[0] * Lh * 0.36, p3[1] - d3[1] * Lh * 0.36];
      var n = Math.max(8, Math.ceil(Lh / (2.2 * u))), pts = [], off = R() * 100;
      for (var i = 0; i <= n; i++) {
        var t = i / n, p = bez(p0, c1, c2, p3, t);
        var q = bez(p0, c1, c2, p3, Math.min(1, t + 0.01)), q0 = bez(p0, c1, c2, p3, Math.max(0, t - 0.01));
        var tg = norm([q[0] - q0[0], q[1] - q0[1]]), nm = [-tg[1], tg[0]];
        var wob = N.fbm(off + t * Lh / (60 * u), off * 0.7, 3) * wig * Math.sin(Math.PI * t);
        var wt = w0 + (w1 - w0) * Math.pow(t, 0.85); if (kind === "twig") wt *= 0.45 + 0.55 * PA.smooth(0, 0.12, t);
        if (kind === "limb") wt *= 0.55 + 0.45 * PA.smooth(0, Math.min(0.3, w0 * 1.3 / Lh), t);
        if (kind === "limb" || kind === "trunk") wt *= 1 - 0.22 * PA.smooth(0.88, 1, t);
        pts.push({ x: p[0] + nm[0] * wob, y: p[1] + nm[1] * wob, w: wt, t: t });
      }
      for (i = 0; i <= n; i++) {
        var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], tt = norm([b.x - a.x, b.y - a.y]);
        pts[i].nx = -tt[1]; pts[i].ny = tt[0]; pts[i].tx = tt[0]; pts[i].ty = tt[1];
      }
      return { pts: pts, kind: kind, w0: w0, len: Lh, depth: kind === "twig" ? 99 : kind === "trunk" ? 0 : kind === "root" ? 0.5 : curDepth };
    }

    function build() {
      var trunk = limb([base[0], base[1] + 6 * u], [0, -1], [C[0], C[1] + thick[0] * 0.2], [0, -1], thick[0] * 1.6, thick[0] * 1.25, 6 * u, "trunk");
      trunk.n = 1; limbs.push(trunk);
      var dirOf = { 1: [0, -1] };
      for (var n = 2; n < (1 << (G + 1)); n++) {
        var c = n >> 1, gi = PA.genOf(n), a = pos[c], b = pos[n];
        var direct = norm([b[0] - a[0], b[1] - a[1]]);
        var d0 = norm([dirOf[c][0] * 0.55 + direct[0] * 0.45, dirOf[c][1] * 0.55 + direct[1] * 0.45]);
        var out = norm([b[0] - C[0], b[1] - C[1] - 40 * u]);
        var d3 = norm([out[0] * 0.5 + direct[0] * 0.5, out[1] * 0.5 + direct[1] * 0.5]);
        dirOf[n] = d3;
        var w0 = thick[gi - 1] * 0.74, w1 = thick[gi]; curDepth = gi;
        var side0 = (n % 2 ? 1 : -1), pn = [-dirOf[c][1], dirOf[c][0]];
        if ((b[0] - a[0]) * pn[0] + (b[1] - a[1]) * pn[1] < 0) side0 = -1; else side0 = 1;
        var a2 = [a[0] + pn[0] * side0 * w0 * 0.12 - dirOf[c][0] * w0 * 1.3, a[1] + pn[1] * side0 * w0 * 0.12 - dirOf[c][1] * w0 * 1.3];
        limbs.push(limb(a2, d0, b, d3, w0, w1, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.05, "limb"));
        var lim = limbs[limbs.length - 1]; lim.n = n; var ns = gi >= 2 ? 2 + Math.floor(R() * 3) : 0;
        for (var s = 0; s < ns; s++) {
          var pt = lim.pts[Math.floor(lim.pts.length * R.range(0.3, 0.85))];
          var side = R() < 0.5 ? 1 : -1, dir = norm([pt.tx + pt.nx * side * 1.1, pt.ty + pt.ny * side * 1.1 - 0.35]);
          grow([pt.x, pt.y], dir, Math.min(pt.w * 0.32, 2.6 * u), R.range(28, 46) * u * (G >= 6 ? 0.85 : 1), 2);
        }
        if (gi === G) grow(b, d3, w1 * 0.8, R.range(28, 40) * u * (G >= 6 ? 0.8 : 1), 2);
      }
    }
    // fractal twigs ending in leaf clusters
    function grow(p, dir, w, len, depth) {
      var a = Math.atan2(dir[1], dir[0]) + R.gauss() * 0.12;
      var d = norm([Math.cos(a), Math.sin(a) - 0.12]);
      var end = [p[0] + d[0] * len, p[1] + d[1] * len];
      var tw = limb(p, d, end, norm([d[0] + R.gauss() * 0.2, d[1] + R.gauss() * 0.2]), w, Math.max(w * 0.55, 0.45 * u), len * 0.08, "twig");
      twigs.push(tw);
      if (depth <= 1) for (var i = 0; i < 2; i++) { var q = tw.pts[Math.floor(tw.pts.length * R.range(0.35, 0.9))]; clusters.push({ x: q.x, y: q.y, r: R.range(9, 14) * u }); }
      if (depth <= 0) { clusters.push({ x: end[0], y: end[1], r: R.range(13, 21) * u }); return; }
      var k = 2 + (R() < 0.45 ? 1 : 0);
      for (var j = 0; j < k; j++) {
        var spread = (j - (k - 1) / 2) * R.range(0.45, 0.75) + R.gauss() * 0.15;
        grow(end, [Math.cos(a + spread), Math.sin(a + spread)], Math.max(w * 0.62, 0.4 * u), len * R.range(0.62, 0.78), depth - 1);
      }
    }

    // =================== painting ===================
    function paper() {
      var bg = ctx.createRadialGradient(W * 0.48, H * 0.42, 0, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.6);
      bg.addColorStop(0, "#f7f0e0"); bg.addColorStop(0.55, "#efe4cb"); bg.addColorStop(1, "#d9c7a3");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      var m = 30 * u; if (guide) return;
      ctx.save(); ctx.strokeStyle = "rgba(70,52,34,0.75)"; ctx.lineWidth = 1.6 * u; ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
      ctx.lineWidth = 0.5 * u; ctx.strokeRect(m + 6 * u, m + 6 * u, W - 2 * m - 12 * u, H - 2 * m - 12 * u);
      ctx.restore();
    }
    function glowBehind() {
      var gr = ctx.createRadialGradient(C[0] - 60 * u, C[1] - Ry * 0.55, 0, C[0], C[1] - Ry * 0.4, Rx * 1.25);
      gr.addColorStop(0, "rgba(255,250,232,0.75)"); gr.addColorStop(0.6, "rgba(255,246,222,0.25)"); gr.addColorStop(1, "rgba(255,246,222,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
    // distant hills in the haze behind the tree, for depth
    function hills() {
      var layers = [[0.0, 38, "rgba(150,160,128,0.16)", 0.004], [0.5, 22, "rgba(128,142,104,0.22)", 0.007]];
      layers.forEach(function (Ly, k) {
        var M = 34 * u, y0 = ground - Ly[1] * u, HN = PA.noise(seed + 40 + k);
        ctx.save(); ctx.beginPath(); ctx.rect(M + 8 * u, 0, W - 2 * M - 16 * u, H); ctx.clip();
        ctx.beginPath(); ctx.moveTo(0, ground + 2 * u);
        for (var x = 0; x <= W; x += 3 * u) ctx.lineTo(x, y0 - (HN.fbm(x / u * Ly[3] + 3, k * 7, 4) * 0.5 + 0.5) * 42 * u);
        ctx.lineTo(W, ground + 2 * u); ctx.closePath();
        var gr = ctx.createLinearGradient(0, y0 - 50 * u, 0, ground);
        gr.addColorStop(0, Ly[2]); gr.addColorStop(1, Ly[2].replace(/[\d.]+\)$/, "0.05)"));
        ctx.fillStyle = gr; ctx.fill(); ctx.restore();
      });
    }
    function groundShadow() {
      ctx.save();
      var gr = ctx.createRadialGradient(base[0] + 30 * u, 0, 0, base[0] + 30 * u, 0, 330 * u);
      gr.addColorStop(0, "rgba(60,48,28,0.38)"); gr.addColorStop(0.5, "rgba(70,56,32,0.16)"); gr.addColorStop(1, "rgba(70,56,32,0)");
      ctx.fillStyle = gr; ctx.translate(0, ground + 6 * u); ctx.scale(1, 0.12); ctx.beginPath(); ctx.arc(base[0] + 30 * u, 0, 330 * u, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function edges(lm, scale, shift) {
      var P = lm.pts, left = [], right = [];
      for (var i = 0; i < P.length; i++) {
        var p = P[i], hw = p.w * 0.5 * scale, lit = p.nx * L[0] + p.ny * L[1], sx = p.nx * lit * shift * p.w, sy = p.ny * lit * shift * p.w;
        left.push([p.x + p.nx * hw + sx, p.y + p.ny * hw + sy]); right.push([p.x - p.nx * hw + sx, p.y - p.ny * hw + sy]);
      }
      if (scale < 1) return left.concat(right.reverse());
      // a rounded end, so where a limb meets the two limbs it carries the join is a smooth crotch, not a cut
      var e = P[P.length - 1], ehw = e.w * 0.5 * scale, cap = [], lit2 = e.nx * L[0] + e.ny * L[1];
      var ex = e.x + e.nx * lit2 * shift * e.w, ey = e.y + e.ny * lit2 * shift * e.w, a0 = Math.atan2(e.ny, e.nx);
      var tx = e.ty === undefined ? 0 : e.tx, ty = e.ty === undefined ? 0 : e.ty;
      for (var k = 1; k < 8; k++) { var a = Math.PI * k / 8, cn = Math.cos(a), sn = Math.sin(a) * 0.45; cap.push([ex + (e.nx * cn + tx * sn) * ehw, ey + (e.ny * cn + ty * sn) * ehw]); }
      return left.concat(cap, right.reverse());
    }
    function fillPoly(pts, style) { PA.poly(ctx, pts, true); ctx.fillStyle = style; ctx.fill(); }
    // all wood is painted pass by pass (shadow side, body, lit side, sheen, bark), so where limbs join they merge
    // into one form instead of showing outlines
    function paintWood(all) {
      // each limb painted whole (shadow side, body, lit side, sheen, bark); the outermost first and the trunk last,
      // so every parent limb lies over the bases of the two limbs it carries and the forks read as one form
      all.forEach(function (lm) { fillPoly(edges(lm, 1, 0), lm.kind === "twig" ? "#3d3024" : "#3a2c20"); });
      all.slice().reverse().forEach(function (lm) {
        if (lm.w0 > 1.6 * u) { fillPoly(edges(lm, 0.72, 0.13), "#6a5641"); fillPoly(edges(lm, 0.36, 0.3), "#a28a6c"); }
        else fillPoly(edges(lm, 0.5, 0.22), "#6a5641");
        if (lm.w0 > 3 * u) fillPoly(edges(lm, 0.12, 0.4), "#c4ae8b");
        if (lm.w0 > 5 * u) bark(lm);
      });
      // the canopy's shade over the trunk and the big limbs
      ctx.save();
      ctx.beginPath(); all.forEach(function (lm) { if (lm.kind !== "twig") { var e = edges(lm, 1, 0); ctx.moveTo(e[0][0], e[0][1]); for (var i = 1; i < e.length; i++) ctx.lineTo(e[i][0], e[i][1]); ctx.closePath(); } });
      ctx.clip("nonzero");
      var sh = ctx.createLinearGradient(0, C[1] - Ry * 0.5, 0, base[1]);
      sh.addColorStop(0, "rgba(30,24,12,0.35)"); sh.addColorStop(0.45, "rgba(30,24,12,0.42)"); sh.addColorStop(0.75, "rgba(30,24,12,0.12)"); sh.addColorStop(1, "rgba(30,24,12,0.28)");
      ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    function bark(lm) {
      var P = lm.pts, n = Math.round(PA.clamp(lm.w0 / (1.6 * u), 4, 40));
      ctx.save(); PA.poly(ctx, edges(lm, 1, 0), true); ctx.clip();
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (var k = 0; k < n; k++) {
        var o = (k + R()) / n - 0.5, ph = R() * 50, dark = R() < 0.65;
        ctx.strokeStyle = dark ? "rgba(28,20,12," + R.range(0.25, 0.55) + ")" : "rgba(214,196,160," + R.range(0.12, 0.3) + ")";
        ctx.lineWidth = (dark ? R.range(0.25, 0.7) : R.range(0.2, 0.4)) * u;
        var drawing = false;
        ctx.beginPath();
        for (var i = 0; i < P.length; i++) {
          var p = P[i], v = N2(ph + p.t * lm.len / (9 * u), k * 3.1);
          if (v < -0.05) { drawing = false; continue; }
          var oo = o + N(ph + p.t * lm.len / (14 * u), k) * 0.06;
          var x = p.x + p.nx * oo * p.w, y = p.y + p.ny * oo * p.w;
          if (!drawing) { ctx.moveTo(x, y); drawing = true; } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      if (lm.kind === "trunk") for (var q = 0; q < 3; q++) {
        var p2 = P[Math.floor(P.length * R.range(0.25, 0.8))], oo2 = R.range(-0.3, 0.3), x2 = p2.x + p2.nx * oo2 * p2.w, y2 = p2.y + p2.ny * oo2 * p2.w;
        ctx.strokeStyle = "rgba(30,22,14,0.6)"; ctx.lineWidth = 0.8 * u;
        ctx.beginPath(); ctx.ellipse(x2, y2, R.range(3, 5) * u, R.range(5, 8) * u, 0, 0, TAU); ctx.stroke();
        ctx.fillStyle = "rgba(30,22,14,0.35)"; ctx.beginPath(); ctx.ellipse(x2, y2, 1.6 * u, 3 * u, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    function roots() {
      var rs = [[-1, 0.18, 150], [-1, 0.05, 95], [-1, 0.3, 60], [1, 0.12, 160], [1, 0.02, 90], [1, 0.32, 55], [0.15, 0.6, 30]];
      rs.forEach(function (r) {
        var p0 = [base[0] + r[0] * thick[0] * 0.35, ground - 22 * u];
        var end = [base[0] + r[0] * r[2] * u * 1.1, ground + r[1] * 22 * u + 4 * u];
        limbs.push(limb(p0, norm([r[0] * 0.6, 0.8]), end, norm([r[0], 0.12]), thick[0] * 0.5 * (r[2] / 160 + 0.3), 1 * u, 3 * u, "root"));
      });
    }
    function leafColor(light) {
      var x = PA.clamp(light, 0, 0.999) * (LEAF.length - 1), i = Math.floor(x), f = x - i;
      return PA.lerpC(LEAF[i], LEAF[Math.min(LEAF.length - 1, i + 1)], f);
    }
    function leaves(layer) {
      var LR = PA.rng(seed + 77 + layer);
      if (layer === 0) {
        clusters.forEach(function (c) {
          var gr = ctx.createRadialGradient(c.x + 3 * u, c.y + 4 * u, 0, c.x + 3 * u, c.y + 4 * u, c.r * 1.5);
          gr.addColorStop(0, "rgba(40,52,30,0.22)"); gr.addColorStop(1, "rgba(40,52,30,0)");
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(c.x + 3 * u, c.y + 4 * u, c.r * 1.5, 0, TAU); ctx.fill();
        });
      }
      var share = layer === 0 ? 0.5 : 0.75;
      clusters.forEach(function (c) {
        var dx = (c.x - C[0]) / Rx, dy = (c.y - (C[1] - Ry * 0.45)) / Ry;
        var macro = 0.52 + 0.5 * (dx * L[0] + dy * L[1]) - (dy > 0.2 ? (dy - 0.2) * 0.8 : 0);
        macro = PA.clamp(macro + N(c.x / (90 * u), c.y / (90 * u)) * 0.25, 0.08, 0.95);
        var n = Math.round(c.r * c.r / (u * u) * 0.36 * share);
        for (var i = 0; i < n; i++) {
          var rr = Math.sqrt(LR()) * c.r, a = LR() * TAU, x = c.x + rr * Math.cos(a), y = c.y + rr * Math.sin(a);
          var side = (Math.cos(a) * L[0] + Math.sin(a) * L[1]) * (rr / c.r);
          var light = layer === 0 ? macro * 0.55 + side * 0.12 + LR() * 0.15 : macro * 0.8 + side * 0.25 + (LR() - 0.4) * 0.22;
          var col = leafColor(light);
          if (LR() < 0.015) col = PA.lerpC(col, [176, 140, 60], 0.55);
          var len = LR.range(3.4, 6) * u, wd = len * LR.range(0.28, 0.38), ang = LR() * TAU;
          ang = ang * 0.6 + (Math.PI / 2) * 0.4 + LR.gauss() * 0.3;
          ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.45, -wd, len, 0); ctx.quadraticCurveTo(len * 0.45, wd, 0, 0);
          ctx.fillStyle = PA.rgba(col, 1); ctx.fill();
          if (layer === 1 && len > 4 * u) {
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.45, -wd, len, 0); ctx.closePath();
            ctx.fillStyle = PA.rgba(PA.lerpC(col, [235, 238, 190], 0.18), 1); ctx.fill();
            ctx.strokeStyle = PA.rgba(PA.lerpC(col, [30, 40, 20], 0.35), 0.8); ctx.lineWidth = 0.12 * u;
            ctx.beginPath(); ctx.moveTo(len * 0.05, 0); ctx.lineTo(len * 0.92, 0); ctx.stroke();
          }
          ctx.restore();
        }
      });
    }
    function grass() {
      var GR = PA.rng(seed + 9), n = 5200;
      ctx.save(); ctx.lineCap = "round";
      for (var i = 0; i < n; i++) {
        var t = GR.gauss() * 0.42, x = base[0] + t * 330 * u;
        if (Math.abs(t) > 1.3) continue;
        var fall = Math.exp(-t * t * 1.4), y = ground + GR.range(-4, 14) * u * fall + 2 * u;
        var h = GR.range(3, 12) * u * (0.4 + 0.6 * fall), lean = GR.gauss() * 0.35;
        var col = GR() < 0.12 ? [170, 150, 90] : leafColor(GR.range(0.15, 0.85));
        ctx.strokeStyle = PA.rgba(col, 0.85); ctx.lineWidth = GR.range(0.25, 0.6) * u;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * h * 0.3, y - h * 0.6, x + lean * h, y - h); ctx.stroke();
      }
      for (i = 0; i < 70; i++) {
        var t2 = GR.gauss() * 0.4, x2 = base[0] + t2 * 320 * u, y2 = ground + GR.range(-6, 10) * u;
        ctx.fillStyle = GR() < 0.5 ? "rgba(245,240,225,0.95)" : "rgba(214,176,80,0.95)";
        for (var p = 0; p < 5; p++) { var a = p * TAU / 5; ctx.beginPath(); ctx.arc(x2 + Math.cos(a) * 0.9 * u, y2 + Math.sin(a) * 0.9 * u, 0.7 * u, 0, TAU); ctx.fill(); }
        ctx.fillStyle = "rgba(150,110,30,1)"; ctx.beginPath(); ctx.arc(x2, y2, 0.45 * u, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    // =================== type ===================
    function title() {
      var t = (data.title || "Our Family").toUpperCase();
      ctx.save(); ctx.textAlign = "center";
      var size = PA.fitSize(ctx, t, 48 * u, PA.CAPS, 600, 780 * u, 0.18);
      ctx.fillStyle = ink; PA.spaced(ctx, t, W / 2, 126 * u, size * 0.18);
      ctx.strokeStyle = "rgba(70,52,34,0.7)"; ctx.lineWidth = 0.7 * u;
      ctx.beginPath(); ctx.moveTo(W / 2 - 200 * u, 151 * u); ctx.lineTo(W / 2 - 16 * u, 151 * u); ctx.moveTo(W / 2 + 16 * u, 151 * u); ctx.lineTo(W / 2 + 200 * u, 151 * u); ctx.stroke();
      sprig(W / 2, 151 * u, 9 * u);
      if (data.sub) { PA.font(ctx, 21 * u, PA.SERIF, 400, "italic"); ctx.fillStyle = "rgba(51,38,26,0.85)"; ctx.fillText(data.sub, W / 2, 185 * u); }
      ctx.restore();
    }
    function sprig(x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.fillStyle = "rgba(70,52,34,0.85)";
      [-1, 1].forEach(function (d) { ctx.save(); ctx.scale(d, 1); ctx.rotate(-0.5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.5, -s * 0.35, s, 0); ctx.quadraticCurveTo(s * 0.5, s * 0.35, 0, 0); ctx.fill(); ctx.restore(); });
      ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, TAU); ctx.fill(); ctx.restore();
    }
    function cartouche(x, y, w, h) {
      ctx.save(); ctx.translate(x, y); ctx.scale(w, h);
      var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, "rgba(250,244,228,0.96)"); gr.addColorStop(0.62, "rgba(250,244,228,0.9)"); gr.addColorStop(1, "rgba(250,244,228,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
    }
    // a soft wash of paper light behind a name, feathered so it reads as light through the leaves, not a label
    function haloBehind(x, y, w, h) {
      ctx.save(); ctx.translate(x, y + h * 0.05); ctx.scale(w * 0.62 + 4 * u, h * 0.62 + 2 * u);
      var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, "rgba(248,241,224,0.6)"); gr.addColorStop(0.5, "rgba(248,241,224,0.36)"); gr.addColorStop(1, "rgba(248,241,224,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
    }
    function labels() {
      for (var n = 2; n < (1 << (G + 1)); n++) {
        var p = PA.person(data, n); if (!p) continue;
        var gi = PA.genOf(n), q = pos[n];
        var sz = labelPt(gi);
        var first = p.first, last = p.last.toUpperCase();
        ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
        PA.font(ctx, sz, PA.SERIF, 600, "italic"); var w1 = ctx.measureText(first).width;
        var s2 = sz * 0.74; PA.font(ctx, s2, PA.CAPS, 600); var w2 = PA.spacedWidth(ctx, last, s2 * 0.14);
        var w = Math.max(w1, w2), hgt = sz * 2.6;
        var lx = q[0], y = q[1] - sz * 0.32;
        if (gi <= 2) { var sgn = q[0] < C[0] ? -1 : 1; lx = q[0] + sgn * (w / 2 + thick[gi] * 0.7 + 4 * u); y = q[1] + sz * 0.4; }
        else haloBehind(q[0], q[1], w, hgt);
        q = [lx, q[1]];
        ctx.shadowColor = "rgba(250,244,228,1)"; ctx.shadowBlur = sz * 0.45;
        for (var pass = 0; pass < 2; pass++) {
          PA.font(ctx, sz, PA.SERIF, 600, "italic"); ctx.fillStyle = ink; ctx.fillText(first, q[0], y);
          PA.font(ctx, s2, PA.CAPS, 600); ctx.fillStyle = "rgb(" + sepia + ")"; PA.spaced(ctx, last, q[0], y + s2 * 1.18, s2 * 0.14);
          PA.font(ctx, sz * 0.62, PA.SERIF, 500, "italic"); ctx.fillStyle = "rgba(51,38,26,0.85)"; ctx.fillText(p.yrs, q[0], y + s2 * 1.18 + sz * 0.78);
        }
        ctx.restore();
      }
    }
    function rootLabel() {
      var p = PA.person(data, 1) || {};
      var y = ground + 62 * u;
      ctx.save(); ctx.textAlign = "center";
      PA.font(ctx, 34 * u, PA.SERIF, 600, "italic"); ctx.fillStyle = ink; ctx.fillText(p.first || "", W / 2, y);
      PA.font(ctx, 18 * u, PA.CAPS, 600); ctx.fillStyle = "rgb(" + sepia + ")"; PA.spaced(ctx, (p.last || "").toUpperCase(), W / 2, y + 26 * u, 18 * u * 0.26);
      PA.font(ctx, 12 * u, PA.SERIF, 500, "italic"); ctx.fillStyle = "rgba(51,38,26,0.8)"; ctx.fillText(p.yrs || "", W / 2, y + 46 * u);
      ctx.restore();
    }
    function footer() {
      var n = 0; for (var i = 2; i < (1 << (G + 1)); i++) if (PA.person(data, i)) n++;
      ctx.save(); ctx.textAlign = "center"; ctx.fillStyle = "rgba(70,52,34,0.75)";
      PA.font(ctx, 8.5 * u, PA.CAPS, 500);
      PA.spaced(ctx, (data.foot || (n + " ancestors  ·  " + G + " generations")).toUpperCase(), W / 2, (hu - 60) * u, 8.5 * u * 0.32);
      ctx.restore();
    }
  };
})(typeof window !== "undefined" ? window : self);
