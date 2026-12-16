// Fine-art wall posters: shared engine.
// Every style paints onto a 2D canvas of any pixel size. All sizes are in units u = width / 1000, and every
// random choice comes from a seeded generator, so a preview and a 300 dpi print show the very same picture.
// PosterArt.render(canvas, styleId, data, opts) -> Promise
//   data: { title, sub, foot, people: { [ahnentafelNumber]: { first, last, yrs } } }  (1 = the chosen person,
//         2n = father of n, 2n+1 = mother of n)
//   opts: { gen: generations of ancestors to show (4..6), seed }
(function (g) {
  "use strict";
  var PA = g.PosterArt = g.PosterArt || {};
  PA.styles = PA.styles || {};
  PA.SERIF = "'Cormorant Garamond', 'Cormorant', Garamond, Georgia, serif";
  PA.CAPS = "'Cinzel', 'Trajan Pro', 'Cormorant SC', Georgia, serif";

  // ---- seeded random ----
  PA.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    var f = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = function (lo, hi) { return lo + (hi - lo) * f(); };
    f.gauss = function () { var u = 1 - f(), v = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * v); };
    f.pick = function (arr) { return arr[Math.floor(f() * arr.length)]; };
    return f;
  };

  // ---- 2D gradient noise (Perlin style), seeded ----
  PA.noise = function (seed) {
    var r = PA.rng(seed), p = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256), i;
    var perm = []; for (i = 0; i < 256; i++) perm.push(i);
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (i = 0; i < 512; i++) p[i] = perm[i & 255];
    for (i = 0; i < 256; i++) { var a = r() * 6.283185307; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    function n(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var X = xi & 255, Y = yi & 255;
      var u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
      var aa = p[p[X] + Y], ab = p[p[X] + Y + 1], ba = p[p[X + 1] + Y], bb = p[p[X + 1] + Y + 1];
      var x1 = gx[aa] * xf + gy[aa] * yf, x2 = gx[ba] * (xf - 1) + gy[ba] * yf;
      var y1 = gx[ab] * xf + gy[ab] * (yf - 1), y2 = gx[bb] * (xf - 1) + gy[bb] * (yf - 1);
      var a1 = x1 + (x2 - x1) * u, a2 = y1 + (y2 - y1) * u;
      return (a1 + (a2 - a1) * v) * 1.41;
    }
    n.fbm = function (x, y, oct, lac, gain) {
      var s = 0, amp = 0.5, f = 1, norm = 0;
      lac = lac || 2.0; gain = gain || 0.5;
      for (var k = 0; k < oct; k++) { s += amp * n(x * f + k * 17.3, y * f - k * 9.1); norm += amp; amp *= gain; f *= lac; }
      return s / norm;
    };
    n.ridge = function (x, y, oct) {
      var s = 0, amp = 0.5, f = 1, norm = 0;
      for (var k = 0; k < oct; k++) { var v = 1 - Math.abs(n(x * f + k * 31.7, y * f + k * 4.3)); s += amp * v * v; norm += amp; amp *= 0.5; f *= 2.03; }
      return s / norm;
    };
    return n;
  };

  PA.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  PA.mix = function (a, b, t) { return a + (b - a) * t; };
  PA.smooth = function (a, b, x) { var t = PA.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  PA.hex = function (h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  PA.rgba = function (c, a) { return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + (a == null ? 1 : a) + ")"; };
  PA.lerpC = function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

  // ---- the family as a pedigree ----
  PA.genOf = function (n) { return Math.floor(Math.log2(n)); };
  PA.person = function (data, n) { return (data.people && data.people[n]) || null; };

  // ---- text ----
  PA.font = function (ctx, size, fam, weight, style) { ctx.font = (style || "normal") + " " + (weight || 400) + " " + size + "px " + fam; };
  // letter-spaced text, centred on x (canvas letterSpacing where it exists, else glyph by glyph)
  PA.spaced = function (ctx, txt, x, y, track, mode) {
    var w = PA.spacedWidth(ctx, txt, track);
    var sx = ctx.textAlign === "center" ? x - w / 2 : ctx.textAlign === "right" ? x - w : x;
    var al = ctx.textAlign; ctx.textAlign = "left";
    for (var i = 0; i < txt.length; i++) {
      var ch = txt[i];
      if (mode === "stroke") ctx.strokeText(ch, sx, y); else ctx.fillText(ch, sx, y);
      sx += ctx.measureText(ch).width + track;
    }
    ctx.textAlign = al;
    return w;
  };
  PA.spacedWidth = function (ctx, txt, track) {
    var w = 0; for (var i = 0; i < txt.length; i++) w += ctx.measureText(txt[i]).width;
    return w + track * Math.max(0, txt.length - 1);
  };
  // shrink a font size until the text fits maxW
  PA.fitSize = function (ctx, txt, size, fam, weight, maxW, track, style) {
    for (var k = 0; k < 40; k++) {
      PA.font(ctx, size, fam, weight, style);
      var w = track ? PA.spacedWidth(ctx, txt, track * size) : ctx.measureText(txt).width;
      if (w <= maxW) return size;
      size *= 0.94;
    }
    return size;
  };
  // text set along a circle, centred on angle a (radians, 0 = right, clockwise positive as canvas).
  // up=true reads clockwise along the top of the circle; up=false reads anticlockwise (for the bottom half).
  PA.arcText = function (ctx, txt, cx, cy, r, a, track, up, mode) {
    var ws = [], total = 0, i;
    for (i = 0; i < txt.length; i++) { var w = ctx.measureText(txt[i]).width; ws.push(w); total += w + (i ? track : 0); }
    var dir = up ? 1 : -1, ang = a - dir * (total / 2) / r;
    var al = ctx.textAlign; ctx.textAlign = "center";
    for (i = 0; i < txt.length; i++) {
      var mid = ang + dir * (ws[i] / 2) / r;
      ctx.save();
      ctx.translate(cx + r * Math.cos(mid), cy + r * Math.sin(mid));
      ctx.rotate(mid + dir * Math.PI / 2);
      if (mode === "stroke") ctx.strokeText(txt[i], 0, 0); else ctx.fillText(txt[i], 0, 0);
      ctx.restore();
      ang += dir * (ws[i] + track) / r;
    }
    ctx.textAlign = al;
    return total;
  };
  PA.arcWidth = function (ctx, txt, track) { return PA.spacedWidth(ctx, txt, track); };

  // ---- interlaced strapwork ----
  // strands: [{ pts: [[x,y],...], closed: bool }]. Finds every crossing, gives each one an over and an under
  // strand so that every strand alternates over, under, over along its length, then paints the straps with an
  // outline and redraws the over strand inside a small disc at each crossing.
  PA.interlace = function (strands) {
    var segs = [], i, j, s;
    strands.forEach(function (st, si) {
      var p = st.pts, L = 0; st.len = [0];
      for (i = 1; i < p.length; i++) { L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); st.len.push(L); }
      var m = st.closed ? p.length : p.length - 1;
      for (i = 0; i < m; i++) {
        var a = p[i], b = p[(i + 1) % p.length];
        var la = st.len[i], lb = st.closed && i === p.length - 1 ? L + Math.hypot(b[0] - a[0], b[1] - a[1]) : st.len[i + 1];
        segs.push({ s: si, i: i, a: a, b: b, la: la, lb: lb, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
      }
      st.total = st.closed ? L + Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) : L;
      st.xs = [];
    });
    // spatial hash
    var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    segs.forEach(function (q) { minx = Math.min(minx, q.x0); miny = Math.min(miny, q.y0); maxx = Math.max(maxx, q.x1); maxy = Math.max(maxy, q.y1); });
    var cell = Math.max((maxx - minx), (maxy - miny)) / 256 || 1, grid = new Map();
    segs.forEach(function (q, k) {
      for (var gx = Math.floor((q.x0 - minx) / cell); gx <= Math.floor((q.x1 - minx) / cell); gx++)
        for (var gy = Math.floor((q.y0 - miny) / cell); gy <= Math.floor((q.y1 - miny) / cell); gy++) {
          var key = gx * 100003 + gy; var arr = grid.get(key); if (!arr) grid.set(key, arr = []); arr.push(k);
        }
    });
    var X = [], seen = new Set();
    grid.forEach(function (arr) {
      for (var u = 0; u < arr.length; u++) for (var v = u + 1; v < arr.length; v++) {
        var A = segs[arr[u]], B = segs[arr[v]];
        var key = arr[u] < arr[v] ? arr[u] * 1e7 + arr[v] : arr[v] * 1e7 + arr[u];
        if (seen.has(key)) continue; seen.add(key);
        if (A.s === B.s && (Math.abs(A.i - B.i) <= 1 || (strands[A.s].closed && Math.abs(A.i - B.i) === strands[A.s].pts.length - 1))) continue;
        if (A.x1 < B.x0 || B.x1 < A.x0 || A.y1 < B.y0 || B.y1 < A.y0) continue;
        var r = segX(A.a, A.b, B.a, B.b); if (!r) continue;
        var x = { p: [A.a[0] + (A.b[0] - A.a[0]) * r[0], A.a[1] + (A.b[1] - A.a[1]) * r[0]], sa: A.s, sb: B.s,
          ta: A.la + (A.lb - A.la) * r[0], tb: B.la + (B.lb - B.la) * r[1], over: -1, id: X.length };
        X.push(x); strands[A.s].xs.push({ x: x, t: x.ta, me: 0 }); strands[B.s].xs.push({ x: x, t: x.tb, me: 1 });
      }
    });
    strands.forEach(function (st) { st.xs.sort(function (a, b) { return a.t - b.t; }); });
    // over = 0 means strand a is over. Walk strands, alternating, propagating through shared crossings.
    var conflicts = 0, queue = [];
    function setX(x, overStrandIsA) { x.over = overStrandIsA ? 0 : 1; }
    function walk(si, startIdx) {
      var st = strands[si], xs = st.xs, n = xs.length, k0 = startIdx;
      var e0 = xs[k0], meOver0 = (e0.x.over === e0.me);
      for (var k = 1; k < n; k++) {
        var e = xs[(k0 + k) % n];
        if (!st.closed && (k0 + k) >= n) { // open strand: walk backwards too
          break;
        }
        var want = (k % 2 === 0) ? meOver0 : !meOver0;
        if (e.x.over === -1) { e.x.over = want ? e.me : 1 - e.me; queue.push(e.x); }
        else if ((e.x.over === e.me) !== want) conflicts++;
      }
      if (!st.closed) for (var k2 = 1; k0 - k2 >= 0; k2++) {
        var e2 = xs[k0 - k2], want2 = (k2 % 2 === 0) ? meOver0 : !meOver0;
        if (e2.x.over === -1) { e2.x.over = want2 ? e2.me : 1 - e2.me; queue.push(e2.x); }
        else if ((e2.x.over === e2.me) !== want2) conflicts++;
      }
      st.done = true;
    }
    for (var q = 0; q < X.length; q++) {
      if (X[q].over !== -1) continue;
      X[q].over = 0; queue.push(X[q]);
      while (queue.length) {
        var x = queue.shift();
        [x.sa, x.sb].forEach(function (si) {
          var st = strands[si]; if (st.done) return;
          for (var k = 0; k < st.xs.length; k++) if (st.xs[k].x === x) { walk(si, k); break; }
        });
      }
    }
    return { crossings: X, conflicts: conflicts };
  };
  function segX(p1, p2, p3, p4) {
    var d1x = p2[0] - p1[0], d1y = p2[1] - p1[1], d2x = p4[0] - p3[0], d2y = p4[1] - p3[1];
    var den = d1x * d2y - d1y * d2x; if (Math.abs(den) < 1e-12) return null;
    var t = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / den, s = ((p3[0] - p1[0]) * d1y - (p3[1] - p1[1]) * d1x) / den;
    if (t < 0 || t >= 1 || s < 0 || s >= 1) return null;
    return [t, s];
  }
  // part of a strand between arc lengths t0..t1, as points
  PA.subpath = function (st, t0, t1) {
    var out = [], p = st.pts, n = p.length, L = st.total;
    function at(t) {
      if (st.closed) t = ((t % L) + L) % L; else t = PA.clamp(t, 0, st.len[n - 1]);
      var lo = 0, hi = st.closed ? n : n - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (st.len[mid] <= t) lo = mid; else hi = mid; }
      var a = p[lo], b = p[(lo + 1) % n], la = st.len[lo], lb = lo + 1 < n ? st.len[lo + 1] : L;
      var f = lb > la ? (t - la) / (lb - la) : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    var steps = Math.max(4, Math.ceil((t1 - t0) / (L / Math.max(n, 1)) * 2));
    for (var k = 0; k <= steps; k++) out.push(at(t0 + (t1 - t0) * k / steps));
    return out;
  };
  function poly(ctx, pts, closed) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (closed) ctx.closePath();
  }
  PA.poly = poly;
  // paint: style { w: strap width, edge: outline width, outline: css, fill: css|gradient, core: optional hairline css, coreW }
  PA.paintStraps = function (ctx, strands, res, sty) {
    ctx.lineJoin = "round"; ctx.lineCap = "butt";
    function strap(pts, closed) {
      poly(ctx, pts, closed); ctx.strokeStyle = sty.outline; ctx.lineWidth = sty.w; ctx.stroke();
      poly(ctx, pts, closed); ctx.strokeStyle = sty.fill; ctx.lineWidth = sty.w - 2 * sty.edge; ctx.stroke();
      if (sty.core) { poly(ctx, pts, closed); ctx.strokeStyle = sty.core; ctx.lineWidth = sty.coreW; ctx.stroke(); }
    }
    strands.forEach(function (st) { strap(st.pts, st.closed); });
    // nearest neighbour spacing for clip radius
    var X = res.crossings;
    X.forEach(function (x) {
      var st = strands[x.over === 0 ? x.sa : x.sb], t = x.over === 0 ? x.ta : x.tb;
      var r = sty.w * 1.25;
      ctx.save();
      ctx.beginPath(); ctx.arc(x.p[0], x.p[1], r, 0, 6.2832); ctx.clip();
      var pts = PA.subpath(st, t - sty.w * 2.2, t + sty.w * 2.2);
      ctx.lineCap = "butt";
      strap(pts, false);
      ctx.restore();
    });
  };

  // ---- paper grain: fine fibres and mottling, added over what is already painted ----
  PA.grain = function (ctx, W, H, seed, amt, warm) {
    var r = PA.rng(seed), u = W / 1000;
    // mottling at low resolution, scaled up softly
    var lw = Math.ceil(W / 8), lh = Math.ceil(H / 8), c = makeCanvas(lw, lh), cx = c.getContext("2d");
    var im = cx.createImageData(lw, lh), N = PA.noise(seed + 7);
    for (var y = 0; y < lh; y++) for (var x = 0; x < lw; x++) {
      var v = N.fbm(x / (lw / 9), y / (lw / 9), 5) * 0.6 + N.fbm(x / (lw / 60), y / (lw / 60), 3) * 0.4;
      var k = (y * lw + x) * 4, val = 128 + v * 255;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = PA.clamp(val, 0, 255); im.data[k + 3] = 255;
    }
    cx.putImageData(im, 0, 0);
    ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = amt; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(c, 0, 0, W, H); ctx.restore();
    // fibres
    ctx.save(); ctx.globalAlpha = amt * 0.5; ctx.lineCap = "round";
    var n = Math.round(W * H / (u * u) / 160);
    for (var i = 0; i < n; i++) {
      var x0 = r() * W, y0 = r() * H, a = r() * 6.283, l = u * r.range(0.8, 3.2);
      ctx.strokeStyle = r() < 0.5 ? (warm ? "rgba(120,90,50,0.10)" : "rgba(0,0,0,0.10)") : "rgba(255,255,255,0.14)";
      ctx.lineWidth = u * r.range(0.05, 0.14);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + Math.cos(a + 0.6) * l * 0.5, y0 + Math.sin(a + 0.6) * l * 0.5, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); ctx.stroke();
    }
    ctx.restore();
  };
  function makeCanvas(w, h) {
    if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
    var c = document.createElement("canvas"); c.width = w; c.height = h; return c;
  }
  PA.canvas = makeCanvas;

  PA.render = function (canvas, style, data, opts) {
    opts = opts || {};
    var fn = PA.styles[style]; if (!fn) throw new Error("no poster style " + style);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    return Promise.resolve(fn(ctx, canvas.width, canvas.height, data, opts));
  };
})(typeof window !== "undefined" ? window : self);

// ---- Hankin's "polygons in contact" method ----
// polys: arrays of [x,y] corners (convex, any winding). From the middle of every edge two lines leave at the
// contact angle theta (radians from the edge); each meets its partner from the next edge round. Lines run straight
// through shared edges, so the pattern lines up perfectly across neighbouring cells. Returns strands for interlace.
(function (PA) {
  PA.hankin = function (polys, theta, opt) {
    opt = opt || {};
    var q = function (v) { return Math.round(v * 1000); };
    var halves = [], byMid = new Map();
    polys.forEach(function (P, pi) {
      var n = P.length, cxp = 0, cyp = 0, k;
      for (k = 0; k < n; k++) { cxp += P[k][0]; cyp += P[k][1]; } cxp /= n; cyp /= n;
      var th = typeof theta === "function" ? theta(P, pi) : theta;
      var rays = [];
      for (k = 0; k < n; k++) {
        var a = P[k], b = P[(k + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        var ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey); ex /= L; ey /= L;
        var nx = -ey, ny = ex; if (nx * (cxp - m[0]) + ny * (cyp - m[1]) < 0) { nx = -nx; ny = -ny; }
        // toward b (next corner) and toward a (previous corner)
        var c = Math.cos(th), s = Math.sin(th);
        rays.push({ m: m, toB: [ex * c + nx * s, ey * c + ny * s], toA: [-ex * c + nx * s, -ey * c + ny * s], key: q(m[0]) + "," + q(m[1]) });
      }
      for (k = 0; k < n; k++) {
        var r1 = rays[k], r2 = rays[(k + 1) % n];
        var X = lineX(r1.m, r1.toB, r2.m, r2.toA);
        if (!X) continue;
        var h1 = { poly: pi, mid: r1.key, m: r1.m, X: X, dir: r1.toB, other: null }, h2 = { poly: pi, mid: r2.key, m: r2.m, X: X, dir: r2.toA, other: null };
        h1.partner = h2; h2.partner = h1; halves.push(h1, h2);
        [h1, h2].forEach(function (h) { var arr = byMid.get(h.mid); if (!arr) byMid.set(h.mid, arr = []); arr.push(h); });
      }
    });
    // across a shared edge, a half-line continues as the collinear half-line of the neighbour
    byMid.forEach(function (arr) {
      arr.forEach(function (h) {
        if (h.other) return;
        for (var i = 0; i < arr.length; i++) {
          var o = arr[i]; if (o === h || o.poly === h.poly || o.other) continue;
          if (Math.abs(h.dir[0] + o.dir[0]) < 1e-6 && Math.abs(h.dir[1] + o.dir[1]) < 1e-6) { h.other = o; o.other = h; break; }
        }
      });
    });
    // follow chains into strands
    var used = new Set(), strands = [];
    halves.forEach(function (h0) {
      if (used.has(h0)) return;
      // walk backwards to a free end (or detect a loop)
      var h = h0, guard = 0;
      while (h.other && h.other.partner !== h0 && guard++ < 100000) { var back = h.other.partner; if (back === h0) break; h = back; if (h === h0) break; }
      var start = h, pts = [], closed = false;
      var cur = start;
      if (!cur.other) pts.push(cur.m);
      while (true) {
        used.add(cur); used.add(cur.partner);
        pts.push(cur.X);
        var nxt = cur.partner.other;
        if (!nxt) { pts.push(cur.partner.m); break; }
        if (nxt === start) { closed = true; break; }
        if (used.has(nxt)) break;
        cur = nxt;
      }
      if (pts.length > 1) strands.push({ pts: pts, closed: closed });
    });
    return strands;
  };
  function lineX(p, d, q, e) {
    var den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-12) return null;
    var t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den;
    return [p[0] + d[0] * t, p[1] + d[1] * t];
  }
  // straight strands, densified so over-crossings can be cut out smoothly
  PA.densify = function (st, step) {
    var p = st.pts, out = [], n = p.length, m = st.closed ? n : n - 1;
    for (var i = 0; i < m; i++) {
      var a = p[i], b = p[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (var j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
    }
    if (!st.closed) out.push(p[n - 1]);
    return { pts: out, closed: st.closed };
  };
})(PosterArt);
