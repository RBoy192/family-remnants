// Map of places (side menu > Map): births, marriages, homes, deaths and burials pinned on a map,
// with a time slider. Place names come from the tree (birth place, marriage place, address, death
// and burial place) and are looked up once through /api/geo (Photon / OpenStreetMap); the answers
// are kept in this browser (localStorage GEO_KEY) so the map opens quickly next time.
// Tiles: OpenFreeMap positron/dark vector basemaps (OpenStreetMap data, no API key), drawn by MapLibre
// through the maplibre-gl-leaflet plugin; plain OpenStreetMap raster tiles if the browser has no WebGL.
// Leaflet is served from /site/vendor/leaflet, MapLibre from /site/vendor/maplibre.
// It reaches the tree through window.__fr (set up in the tree page, next to window.__tree).
// "Birthplace heat map" (Dec 11): the same map shows where people were born as a heat map, for the whole family or for
// one person's ancestors (each ancestor counted once, even when cousins married). Leaflet.heat 0.2.0 (BSD-2) is served
// from /site/vendor/leaflet-heat and loaded the first time the heat map opens.
(function () {
  var S = window.__SITE || {};
  var F = window.__fr;
  if (S.mode === "view" || !F || !F.pages) return; // view links have no places
  var GEO_KEY = "family-archive-geo-v1", FLT_KEY = "family-archive-map";
  var KINDS = [["b", "Births"], ["m", "Marriages"], ["h", "Homes"], ["d", "Deaths and burials"], ["g", "Graves"]];
  var WORD = { b: "Born", m: "Married", h: "Lived", d: "Died", r: "Buried", g: "Buried" };

  // ---- side menu button, after Timeline ----
  var after = document.querySelector('.side .nav[data-page="time"]') || document.querySelector('.side .nav[data-page="files"]');
  if (after) {
    var nb = document.createElement("button");
    nb.className = "nav"; nb.type = "button"; nb.dataset.page = "map";
    nb.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/></svg>Map';
    after.parentNode.insertBefore(nb, after.nextSibling);
  }

  // ---- geocode cache ----
  var geo = {}; try { geo = JSON.parse(localStorage.getItem(GEO_KEY) || "{}") || {}; } catch (e) {}
  function saveGeo() { try { localStorage.setItem(GEO_KEY, JSON.stringify(geo)); } catch (e) {} }
  /* places with a different name today (places.js) are looked up by today's name */
  var gname = function (s) { return window.__frPlaces ? window.__frPlaces.geoName(s) : s; };
  var gkey = function (s) { return String(gname(s) || "").trim().replace(/\s+/g, " ").toLowerCase(); };
  // an address: only the town and country, never the street (parts with house numbers are left out)
  function town(adr) {
    var parts = String(adr || "").split(/,|\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var keep = parts.filter(function (s) { return !/\d/.test(s); });
    return keep.slice(-3).join(", ");
  }
  var pending = new Set(), queue = [], busy = 0, failed = 0;
  function lookup(place) {
    var k = gkey(place); if (!k || k in geo || pending.has(k)) return;
    pending.add(k); queue.push([k, gname(place)]); pump();
  }
  function pump() {
    while (busy < 2 && queue.length) {
      var it = queue.shift(); busy++;
      (function (k, place) {
        fetch("/api/geo?q=" + encodeURIComponent(place), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) {
          if (j && Array.isArray(j.ll)) geo[k] = j.ll; else if (j && !j.retry) geo[k] = 0; else failed++;
        }, function () { failed++; }).then(function () {
          pending.delete(k); busy--; saveGeo(); soon(); pump();
        });
      })(it[0], it[1]);
    }
  }

  // ---- what goes on the map ----
  function plab(s) { return window.__frPlaces ? window.__frPlaces.label(s) : s; }
  function src() { return F.privOn() ? F.privData() : F.state; }
  var esc = F.esc;
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  function year(s) { var m = String(s || "").match(/\d{4}/); return m ? +m[0] : 0; }
  function nm(p) { return F.label(p); }
  function events() {
    var st = src(), out = [], by = new Map();
    st.people.forEach(function (p) { by.set(p.id, p); });
    var add = function (k, ids, place, date) { if (!place || !String(place).trim()) return; out.push({ k: k, ids: ids, place: String(place).trim(), y: year(date), date: date || "" }); };
    st.people.forEach(function (p) {
      if (p.u || p.c) return;
      add("b", [p.id], p.pl, p.b);
      if (p.adr) add("h", [p.id], town(p.adr), "");
      add("d", [p.id], p.dp, p.dd);
      add("r", [p.id], p.bp, p.bd);
      // graves (public/site/graves.js, p.gv): an exact pin when one was set, else the cemetery in its town, else the burial place
      var g = p.gv && typeof p.gv === "object" ? p.gv : null;
      if (g && (p.d || p.dd || p.bd) && (g.cm || g.ll || g.sec || g.row || g.plot || g.ins)) {
        var ll = Array.isArray(g.ll) && g.ll.length === 2 && isFinite(g.ll[0]) && isFinite(g.ll[1]) ? [+g.ll[0], +g.ll[1]] : null;
        var cm = String(g.cm || "").trim(), bp = String(p.bp || "").trim(), at = cm && bp ? cm + ", " + bp : cm || bp;
        if (ll || at) out.push({ k: "g", ids: [p.id], place: at || ll.join(","), alt: cm && bp ? bp : "", ll: ll, y: year(p.bd || p.dd), date: p.bd || "" });
      }
    });
    (st.fams || []).forEach(function (f) {
      if (!f || !f.mp || !Array.isArray(f.p)) return;
      var ids = f.p.filter(function (x) { var q = by.get(x); return q && !q.u; });
      if (ids.length) add("m", ids, f.mp, f.md);
    });
    out.forEach(function (e) { e.who = e.ids.map(function (x) { return by.get(x); }).filter(Boolean); });
    return out;
  }
  var kindOf = function (e) { return e.k === "r" ? "d" : e.k; };
  // where a grave goes: its own pin, or the cemetery found by name, or (when the cemetery isn't found) the burial place
  function gll(e) {
    if (e.ll) return e.ll;
    var v = geo[gkey(e.place)]; if (v) return v;
    return v === 0 && e.alt ? geo[gkey(e.alt)] || (gkey(e.alt) in geo ? 0 : undefined) : v;
  }
  var flt = { b: 1, m: 1, h: 1, d: 1, g: 1 }, md = "pins", sc = "all", who = null, gvFocus = null;
  try { var fs = JSON.parse(localStorage.getItem(FLT_KEY) || "null"); if (fs && fs.k) { flt = fs.k; if (flt.g === undefined) flt.g = 1; } if (fs && fs.md === "heat") md = "heat"; if (fs && fs.sc === "anc") sc = "anc"; if (fs && fs.who) who = fs.who; } catch (e) {}
  function saveFlt() { try { localStorage.setItem(FLT_KEY, JSON.stringify({ k: flt, md: md, sc: sc, who: who })); } catch (e) {} }
  /* heat map: whose birthplaces. Ancestors of one person (each counted once), or everyone */
  function whoId() { if (who && F.P.has(who)) return who; var s = F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : F.state.start; return s; }
  function ancestorSet(id) {
    var s = new Set(), st = [id];
    while (st.length) { var x = st.pop(); F.parents(x).forEach(function (q) { if (!s.has(q)) { s.add(q); st.push(q); } }); }
    return s;
  }
  var heatSet = null;
  function inHeat(e) {
    if (e.k !== "b") return false;
    return !heatSet || e.ids.some(function (x) { return heatSet.has(x); });
  }

  // ---- the page ----
  var map = null, layer = null, tiles = null, view = null, evs = [], yr = null, span = [0, 0], playing = 0, fitted = false, ro = null;
  function mapView() {
    evs = events();
    var ys = evs.map(function (e) { return e.y; }).filter(Boolean);
    span = ys.length ? [Math.min.apply(null, ys), Math.max.apply(null, ys)] : [0, 0];
    if (yr === null || yr > span[1] + 1 || yr < span[0]) yr = span[1] + 1;
    var places = new Set(evs.map(function (e) { return gkey(e.place); }));
    heatSet = md === "heat" && sc === "anc" ? ancestorSet(whoId()) : null;
    var chips = md === "heat" ? heatChips() : KINDS.map(function (k) { return '<button type="button" class="chip' + (flt[k[0]] ? " on" : "") + '" data-mpk="' + k[0] + '" aria-pressed="' + (flt[k[0]] ? "true" : "false") + '"><i class="mpg mpg-' + k[0] + '"></i>' + k[1] + "</button>"; }).join("");
    var seg = '<div class="mp-seg" role="group" aria-label="What the map shows"><button type="button" data-mpmode="pins" aria-pressed="' + (md === "pins") + '">Pins</button><button type="button" data-mpmode="heat" aria-pressed="' + (md === "heat") + '">Birthplace heat map</button></div>';
    var h = '<div class="crumb">Map of places</div><div class="head"><div><h1>Map of places</h1><p id="mpSum">' + summary(places.size) + '</p></div><div class="mp-ctl">' + seg + '<div class="chips" id="mpChips">' + chips + "</div></div></div>";
    if (!evs.length) return h + '<div class="empty-state">No places in the tree yet. Add a birth place, a marriage place, an address, or a death or burial place to someone, and it shows up here.</div>';
    h += '<div class="mp-wrap"><div class="mp-map" id="mpMap" role="region" aria-label="Map of family places"></div>';
    if (span[0]) h += '<div class="mp-time"><button type="button" class="btn ico" id="mpPlay" aria-label="Play through the years" title="Play through the years">' + playIcon(false) + '</button><input type="range" id="mpYr" min="' + span[0] + '" max="' + (span[1] + 1) + '" step="1" value="' + yr + '" aria-label="Show places up to this year"><output id="mpYrT" for="mpYr">' + yrTxt() + "</output></div>";
    h += '</div><div id="mpTop"></div><div id="mpMiss"></div>';
    return h;
  }
  function heatChips() {
    var id = whoId(), p = F.P.get(id), opts = F.state.people.filter(function (q) { return !q.u && !q.c && F.parents(q.id).length; })
      .sort(function (a, b) { return nm(a).localeCompare(nm(b)); })
      .map(function (q) { return '<option value="' + esc(q.id) + '"' + (q.id === id ? " selected" : "") + ">" + esc(nm(q)) + "</option>"; }).join("");
    return '<button type="button" class="chip' + (sc === "all" ? " on" : "") + '" data-mpsc="all" aria-pressed="' + (sc === "all") + '">Everyone</button>'
      + '<button type="button" class="chip' + (sc === "anc" ? " on" : "") + '" data-mpsc="anc" aria-pressed="' + (sc === "anc") + '">Ancestors of</button>'
      + '<select class="mp-who-s" id="mpWho" aria-label="Whose ancestors" data-i18n-skip' + (sc === "anc" ? "" : " disabled") + ">" + (p && !F.parents(id).length ? '<option value="' + esc(id) + '" selected>' + esc(nm(p)) + "</option>" : "") + opts + "</select>";
  }
  function summary(n) {
    if (md === "heat") {
      var bs = evs.filter(inHeat), pl = new Set(bs.map(function (e) { return gkey(e.place); })), wait = 0;
      bs.forEach(function (e) { if (!(gkey(e.place) in geo)) wait++; });
      var ppl = new Set(); bs.forEach(function (e) { e.ids.forEach(function (x) { ppl.add(x); }); });
      var A = heatSet ? T("{0} ancestors born in {1} places.") : T("{0} people born in {1} places.");
      return A.replace("{0}", ppl.size).replace("{1}", pl.size) + (heatSet ? " " + T("{0} ancestors have no birthplace yet.").replace("{0}", Math.max(0, heatSet.size - ppl.size)) : "") + (wait ? " " + T("Finding them on the map…") : "");
    }
    var left = 0, none = 0; evs.forEach(function (e) { if (e.k === "g") { var v = gll(e); if (v === undefined) left++; return; } var k = gkey(e.place); if (!(k in geo)) left++; else if (!geo[k]) none++; });
    return n + (n === 1 ? " place" : " places") + " from births, marriages, homes, deaths and burials." + (left ? " Finding them on the map…" : "");
  }
  function yrTxt() { return yr > span[1] ? "All years" : "Up to " + yr; }
  function playIcon(on) { return on ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>' : '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>'; }
  function dark() {
    var c = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(), e = document.createElement("i");
    e.style.color = c || "#fff"; document.body.appendChild(e); var m = getComputedStyle(e).color.match(/\d+(\.\d+)?/g); e.remove();
    if (!m) return false; return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) < 110;
  }

  // ---- Leaflet (+ MapLibre for the vector basemap), loaded the first time the map opens ----
  var lf = null, gl = null;
  function addScript(src) {
    return new Promise(function (ok, bad) {
      var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error(src)); }; document.head.appendChild(s);
    });
  }
  function addCss(href) { var c = document.createElement("link"); c.rel = "stylesheet"; c.href = href; document.head.appendChild(c); }
  function leaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (lf) return lf;
    addCss("/site/vendor/leaflet/leaflet.css");
    lf = addScript("/site/vendor/leaflet/leaflet.js").then(function () { return window.L; }, function (e) { lf = null; throw e; });
    return lf;
  }
  var hl = null;
  function heatLib() {
    if (window.L && window.L.heatLayer) return Promise.resolve(true);
    if (!hl) hl = addScript("/site/vendor/leaflet-heat/leaflet-heat.js").then(function () { return true; }, function () { hl = null; return false; });
    return hl;
  }
  // WebGL check: without it MapLibre cannot draw, so we fall back to plain OpenStreetMap tiles
  var hasGL = (function () {
    try { var c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; }
  })();
  function maplibre() {
    if (!hasGL) return Promise.resolve(false);
    if (window.L && window.L.maplibreGL) return Promise.resolve(true);
    if (gl) return gl;
    addCss("/site/vendor/maplibre/maplibre-gl.css");
    gl = addScript("/site/vendor/maplibre/maplibre-gl.js")
      .then(function () { return addScript("/site/vendor/maplibre/leaflet-maplibre-gl.js"); })
      .then(function () { return !!(window.L && window.L.maplibreGL); }, function () { gl = null; return false; });
    return gl;
  }
  // OpenFreeMap: free vector tiles from OpenStreetMap data, no key or sign-up (openfreemap.org).
  var OFM = "https://tiles.openfreemap.org/styles/";
  var OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
  var OFM_ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  function setTiles() {
    if (!map) return;
    var d = dark(), useGL = !!(window.L && window.L.maplibreGL), style = (useGL ? "gl-" : "osm-") + (d ? "dark" : "positron");
    var el = map.getContainer(); el.classList.toggle("mp-dk", d); el.classList.toggle("mp-lt", !d); el.classList.toggle("mp-osm", !useGL);
    if (tiles && tiles._mpStyle === style) return;
    if (tiles) map.removeLayer(tiles);
    if (useGL) {
      tiles = L.maplibreGL({ style: OFM + (d ? "dark" : "positron"), interactive: false, attributionControl: { customAttribution: OFM_ATTR } });
    } else {
      // fallback (no WebGL): standard OpenStreetMap raster tiles, used lightly as their tile policy allows
      tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, referrerPolicy: "strict-origin-when-cross-origin", attribution: OSM_ATTR
      });
    }
    tiles._mpStyle = style; tiles.addTo(map);
  }
  function mapAfter() {
    var el = document.getElementById("mpMap"); if (!el) return;
    evs.forEach(function (e) { if (e.ll) return; lookup(e.place); if (e.alt) lookup(e.alt); });
    leaflet().then(function () { return maplibre(); }).then(function () { return md === "heat" ? heatLib() : null; }).then(function () {
      if (!document.getElementById("mpMap") || el !== document.getElementById("mpMap")) return;
      map = L.map(el, { worldCopyJump: true, zoomSnap: 0.5, minZoom: 2, attributionControl: true });
      map.attributionControl.setPrefix(false);
      if (view) map.setView(view.c, view.z); else map.setView([25, 30], 2);
      setTiles();
      layer = L.layerGroup().addTo(map);
      map.on("moveend", function () { if (map) view = { c: map.getCenter(), z: map.getZoom() }; });
      el.addEventListener("click", onMapClick);
      ro = new ResizeObserver(function () { if (map) map.invalidateSize(); }); ro.observe(el);
      draw(!view);
    }, function () {
      el.innerHTML = '<div class="empty-state">The map did not load. Check your connection and open Map again.</div>';
    });
    var r = document.getElementById("mpYr");
    if (r) r.addEventListener("input", function () { yr = +r.value; stop(); draw(false); });
    var pb = document.getElementById("mpPlay");
    if (pb) pb.addEventListener("click", function () { if (playing) stop(); else play(); });
  }
  function teardown() {
    stop();
    if (ro) { ro.disconnect(); ro = null; }
    if (map) { try { map.remove(); } catch (e) {} map = null; layer = null; tiles = null; }
  }

  // one pin per place; its colour shows whose side the people there are on
  function visible(e) {
    if (!flt[kindOf(e)]) return false;
    if (yr > span[1]) return true;
    return !!e.y && e.y <= yr;
  }
  function groups() {
    var g = new Map();
    evs.forEach(function (e) {
      if (e.k === "g" || !visible(e)) return;
      var k = gkey(e.place), ll = geo[k]; if (!ll) return;
      var x = g.get(k); if (!x) g.set(k, x = { k: k, place: e.place, ll: ll, ev: [] });
      x.ev.push(e);
    });
    return [...g.values()];
  }
  function pinColour(x) {
    var s = 0, z = 0, b = 0;
    x.ev.forEach(function (e) { e.who.forEach(function (p) { if (p.sd === "s") s++; else if (p.sd === "z") z++; else b++; }); });
    var n = s + z + b || 1, a = s / n * 100, c = a + z / n * 100;
    return "conic-gradient(var(--sblue) 0 " + a.toFixed(1) + "%, var(--zochre) " + a.toFixed(1) + "% " + c.toFixed(1) + "%, var(--fern) " + c.toFixed(1) + "% 100%)";
  }
  function heatColours() {
    return dark() ? { 0.15: "#3b3a5a", 0.35: "#7a5aa0", 0.55: "#d0743c", 0.8: "#f2b552", 1: "#fff1c4" }
      : { 0.1: "#ecd59a", 0.3: "#e0a94a", 0.55: "#cf7a2e", 0.8: "#a9432a", 1: "#6e1a1a" };
  }
  function drawHeat(fit) {
    var gs = new Map();
    evs.forEach(function (e) {
      if (!inHeat(e) || !(yr > span[1] || (e.y && e.y <= yr))) return;
      var k = gkey(e.place), ll = geo[k]; if (!ll) return;
      var x = gs.get(k); if (!x) gs.set(k, x = { k: k, place: e.place, ll: ll, ev: [] });
      x.ev.push(e);
    });
    var list = Array.from(gs.values()), mx = 1, pts = [];
    list.forEach(function (x) { if (x.ev.length > mx) mx = x.ev.length; });
    var heat = list.map(function (x) { return [x.ll[0], x.ll[1], x.ev.length]; });
    if (window.L.heatLayer && heat.length) window.L.heatLayer(heat, { radius: 32, blur: 22, maxZoom: 0, max: Math.max(1, mx * 0.7), minOpacity: 0.45, gradient: heatColours() }).addTo(layer);
    list.forEach(function (x) {
      var n = x.ev.length;
      var m = L.circleMarker(x.ll, { radius: 4 + Math.min(6, Math.sqrt(n) * 1.5), weight: 1.5, color: dark() ? "#fff1c4" : "#5a2a12", fillColor: dark() ? "#1b1d2e" : "#fffaf0", fillOpacity: 0.9, className: "mp-hdot" });
      m.bindTooltip(esc(plab(x.place)) + " · " + n, { direction: "top", offset: [0, -6] });
      m.bindPopup(function () { return popup(x); }, { maxWidth: 300, minWidth: 220, className: "mp-pop" });
      m.addTo(layer); pts.push(x.ll);
    });
    if ((fit || !fitted) && pts.length) { fitted = true; map.fitBounds(L.latLngBounds(pts).pad(0.3), { maxZoom: 6, animate: false }); }
    topList(list);
  }
  function topList(list) {
    var box = document.getElementById("mpTop"); if (!box) return;
    if (md !== "heat" || !list || !list.length) { box.innerHTML = ""; return; }
    list = list.slice().sort(function (a, b) { return b.ev.length - a.ev.length || plab(a.place).localeCompare(plab(b.place)); });
    var mx = list[0].ev.length, cs = new Map();
    list.forEach(function (x) { var parts = String(plab(x.place)).split(","), c = parts[parts.length - 1].trim(); if (parts.length > 1 && c) cs.set(c, (cs.get(c) || 0) + x.ev.length); });
    var row = function (t, n, m) { return '<li><span class="mp-tn" data-i18n-skip>' + esc(t) + '</span><span class="mp-tb"><i style="width:' + Math.max(4, n / m * 100).toFixed(1) + '%"></i></span><b data-i18n-skip>' + n + "</b></li>"; };
    var h = '<div class="mp-top"><div><h3>' + esc(T(heatSet ? "Where the ancestors were born" : "Where the family was born")) + "</h3><ol>" + list.slice(0, 10).map(function (x) { return row(plab(x.place), x.ev.length, mx); }).join("") + "</ol></div>";
    if (cs.size > 1) { var cl = Array.from(cs.entries()).sort(function (a, b) { return b[1] - a[1]; }), cm = cl[0][1]; h += "<div><h3>" + esc(T("By country")) + "</h3><ol>" + cl.slice(0, 10).map(function (c) { return row(c[0], c[1], cm); }).join("") + "</ol></div>"; }
    box.innerHTML = h + "</div>";
  }
  function draw(fit) {
    if (!map || !layer) return;
    layer.clearLayers();
    if (md === "heat") {
      drawHeat(fit);
      var o0 = document.getElementById("mpYrT"); if (o0) o0.textContent = yrTxt();
      var s0 = document.getElementById("mpSum"); if (s0) s0.textContent = summary(0);
      missing(); return;
    }
    topList(null);
    var gs = groups(), pts = [];
    gs.forEach(function (x) {
      var n = x.ev.length, sz = Math.round(22 + Math.min(18, Math.sqrt(n) * 4)), recent = yr <= span[1] && x.ev.some(function (e) { return e.y && e.y > yr - 10; });
      var icon = L.divIcon({ className: "mp-pin" + (recent ? " mp-new" : ""), iconSize: [sz, sz], html: '<span style="background:' + pinColour(x) + '"><b>' + n + "</b></span>" });
      var m = L.marker(x.ll, { icon: icon, title: plab(x.place) + " (" + n + ")", keyboard: true, riseOnHover: true });
      m.bindPopup(function () { return popup(x); }, { maxWidth: 300, minWidth: 220, className: "mp-pop" });
      m.addTo(layer); pts.push(x.ll);
    });
    pts = pts.concat(drawGraves());
    var fm = gvFocus && focusGrave();
    // places still being found redraw the map a moment later: keep the grave that was asked for open
    if (!fm && gvOpen && gvOpen.t > Date.now() && gvMarks[gvOpen.id]) { var om = gvMarks[gvOpen.id]; setTimeout(function () { try { om.openPopup(); } catch (e) {} }, 30); }
    if (!fm && (fit || !fitted) && pts.length) { fitted = true; map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 7, animate: false }); }
    var o = document.getElementById("mpYrT"); if (o) o.textContent = yrTxt();
    var sm = document.getElementById("mpSum"); if (sm) sm.textContent = summary(new Set(evs.map(function (e) { return gkey(e.place); })).size);
    missing();
  }
  // graves: a small headstone for each grave (several in one spot share one, with a count)
  var gvMarks = {}, gvOpen = null;
  function drawGraves() {
    gvMarks = {}; if (!flt.g) return [];
    var gs = new Map(), pts = [];
    evs.forEach(function (e) {
      if (e.k !== "g" || !visible(e)) return;
      var ll = gll(e); if (!ll) return;
      var k = ll[0].toFixed(5) + "," + ll[1].toFixed(5), x = gs.get(k);
      if (!x) gs.set(k, x = { ll: ll, ev: [] }); x.ev.push(e);
    });
    gs.forEach(function (x) {
      var n = x.ev.length, exact = x.ev.some(function (e) { return e.ll; });
      var icon = L.divIcon({ className: "mp-grave" + (exact ? " mp-gx" : ""), iconSize: [26, 30], iconAnchor: [13, 28], popupAnchor: [0, -26], html: '<span><svg viewBox="0 0 24 28" width="22" height="26" aria-hidden="true"><path d="M5 26V11a7 7 0 0 1 14 0v15z"/><path d="M9 13h6M9 17h6" class="c"/><path d="M2 26.5h20" class="g"/></svg>' + (n > 1 ? "<b>" + n + "</b>" : "") + "</span>" });
      var first = x.ev[0], title = n > 1 ? n + " graves" : nm(first.who[0] || {});
      var m = L.marker(x.ll, { icon: icon, title: title, keyboard: true, riseOnHover: true, zIndexOffset: 400 });
      m.bindPopup(function () { return gvPopup(x); }, { maxWidth: 300, minWidth: 220, className: "mp-pop" });
      m.addTo(layer); pts.push(x.ll);
      x.ev.forEach(function (e) { e.ids.forEach(function (id) { gvMarks[id] = m; }); });
    });
    return pts;
  }
  function gvPopup(x) {
    var G = window.__frGv, cm = "";
    var rows = x.ev.slice(0, 30).map(function (e) {
      var p = e.who[0]; if (!p) return "";
      var g = p.gv || {}; if (!cm && g.cm) cm = g.cm;
      var plot = [["Section", g.sec], ["Row", g.row], ["Plot", g.plot]].filter(function (a) { return a[1]; }).map(function (a) { return "<span>" + a[0] + '</span> <b data-i18n-skip>' + esc(a[1]) + "</b>"; }).join(" · ");
      var ph = G && G.thumb ? G.thumb(p) : "";
      return '<li>' + (ph ? '<img class="mp-gph" src="' + esc(ph) + '" alt="" loading="lazy">' : '<i class="mpg mpg-g"></i>') + '<span><button type="button" class="mp-who" data-mpp="' + esc(p.id) + '">' + esc(nm(p)) + "</button><small>" + (p.bd ? "Buried " + esc(p.bd) : "Buried") + "</small>" + (plot ? '<small class="mp-gpl">' + plot + "</small>" : "") + "</span></li>";
    }).join("");
    var dir = "https://www.google.com/maps/dir/?api=1&destination=" + x.ll[0].toFixed(6) + "," + x.ll[1].toFixed(6);
    var ex = x.ev.some(function (e) { return e.ll; });
    return '<div class="mp-pt"><h3 data-i18n-skip>' + esc(cm || plab(x.ev[0].alt || x.ev[0].place)) + "</h3><ul>" + rows + "</ul>" + (x.ev.length > 30 ? "<p>and " + (x.ev.length - 30) + " more</p>" : "") +
      '<p class="mp-gdir"><a href="' + esc(dir) + '" target="_blank" rel="noopener">Directions</a>' + (ex ? "" : " <span>Near the cemetery, not the exact grave.</span>") + "</p></div>";
  }
  function focusGrave() {
    var id = gvFocus; gvFocus = null; var m = gvMarks[id]; if (!m) return false;
    gvOpen = { id: id, t: Date.now() + 5000 }; map.once("click", function () { gvOpen = null; });
    fitted = true; map.setView(m.getLatLng(), 16, { animate: false }); setTimeout(function () { try { m.openPopup(); } catch (e) {} }, 60);
    return true;
  }
  function popup(x) {
    var ev = x.ev.slice().sort(function (a, b) { return (a.y || 9999) - (b.y || 9999); });
    var rows = ev.slice(0, 40).map(function (e) {
      var who = e.who.map(function (p) { return '<button type="button" class="mp-who" data-mpp="' + esc(p.id) + '">' + esc(nm(p)) + "</button>"; }).join(" and ");
      return '<li><i class="mpg mpg-' + kindOf(e) + '"></i><span>' + who + '<small>' + WORD[e.k] + (e.date ? " " + esc(e.date) : "") + "</small></span></li>";
    }).join("");
    return '<div class="mp-pt"><h3>' + esc(plab(x.place)) + "</h3><ul>" + rows + "</ul>" + (ev.length > 40 ? "<p>and " + (ev.length - 40) + " more</p>" : "") + "</div>";
  }
  function onMapClick(e) {
    var b = e.target.closest && e.target.closest("[data-mpp]"); if (!b) return;
    var id = b.dataset.mpp; if (!F.P.has(id)) return;
    F.ui.sel = id; F.showPane(); F.openDrawer(id);
  }
  function missing() {
    var box = document.getElementById("mpMiss"); if (!box) return;
    var miss = new Map();
    evs.forEach(function (e) { if (e.k === "g") { if (gll(e) === 0) miss.set(gkey(e.alt || e.place), e.alt || e.place); return; } var k = gkey(e.place); if (geo[k] === 0) miss.set(k, e.place); });
    box.innerHTML = miss.size ? '<details class="mp-miss"><summary>' + miss.size + (miss.size === 1 ? " place isn't" : " places aren't") + " on the map</summary><p>The map couldn't find these. Writing them as \"Town, Country\" usually helps.</p><p>If a place has a different name today, add today's name.</p><ul>" + [...miss.values()].map(function (p) { return "<li>" + esc(plab(p)) + (window.__frPlaces && !F.RO ? " <button class='btn ghost' type='button' data-rcnow='" + esc(p) + "' style='height:26px;padding:0 8px;font-size:12px'>Today's name</button>" : "") + "</li>"; }).join("") + "</ul></details>" : "";
  }
  var st = 0; function soon() { clearTimeout(st); st = setTimeout(function () { if (map) draw(false); }, 250); }

  // play through the years
  function play() {
    if (!span[0]) return;
    if (yr > span[1]) yr = span[0];
    var step = Math.max(1, Math.ceil((span[1] - span[0]) / 80));
    var pb = document.getElementById("mpPlay"); if (pb) { pb.innerHTML = playIcon(true); pb.setAttribute("aria-label", "Pause"); }
    playing = setInterval(function () {
      yr = Math.min(span[1] + 1, yr + step);
      var r = document.getElementById("mpYr"); if (!r) return stop();
      r.value = yr; draw(false);
      if (yr > span[1]) stop();
    }, 140);
  }
  function stop() {
    if (playing) clearInterval(playing); playing = 0;
    var pb = document.getElementById("mpPlay"); if (pb) { pb.innerHTML = playIcon(false); pb.setAttribute("aria-label", "Play through the years"); }
  }

  // pins or heat map, and whose birthplaces
  function rerender() { stop(); if (F.ui.page === "map") F.render(false); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-mpmode],[data-mpsc]"); if (!b) return;
    if (b.dataset.mpmode) { if (md === b.dataset.mpmode) return; md = b.dataset.mpmode; }
    else { if (sc === b.dataset.mpsc) return; sc = b.dataset.mpsc; }
    fitted = false; view = null; saveFlt(); rerender();
  });
  document.addEventListener("change", function (e) {
    if (!e.target || e.target.id !== "mpWho") return;
    who = e.target.value; sc = "anc"; fitted = false; view = null; saveFlt(); rerender();
  });
  // kind chips
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-mpk]"); if (!b) return;
    var k = b.dataset.mpk; flt[k] = flt[k] ? 0 : 1; saveFlt();
    b.classList.toggle("on", !!flt[k]); b.setAttribute("aria-pressed", flt[k] ? "true" : "false"); draw(false);
  });

  // graves.js: a small map to pick a grave's spot, and "Show on the map" for one grave
  function baseFor(m) {
    var d = dark(), useGL = !!(window.L && window.L.maplibreGL), el = m.getContainer();
    el.classList.toggle("mp-dk", d); el.classList.toggle("mp-lt", !d); el.classList.toggle("mp-osm", !useGL);
    return (useGL ? L.maplibreGL({ style: OFM + (d ? "dark" : "positron"), interactive: false, attributionControl: { customAttribution: OFM_ATTR } })
      : L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, referrerPolicy: "strict-origin-when-cross-origin", attribution: OSM_ATTR })).addTo(m);
  }
  window.__frMap = {
    ready: function () { return leaflet().then(function () { return maplibre(); }).then(function () { return window.L; }); },
    base: baseFor,
    showGrave: function (id) { gvFocus = id; flt.g = 1; md = "pins"; saveFlt(); view = null; F.ui.page = "map"; F.render(false); }
  };

  // ---- the Map page (the tree page draws it through __fr.pages) ----
  F.pages.map = { view: function () { teardown(); return mapView(); }, after: mapAfter, leave: function () { if (map) teardown(); } };

  // light/dark or theme changes swap the tiles
  new MutationObserver(function () { if (map) { setTiles(); if (md === "heat") draw(false); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { if (map) setTiles(); }); } catch (e) {}

  // the page opens where the person left it, but it can't know the Map page before this script adds it
  if (F.ui.page === "tree" && S.view && S.view.page === "map") { F.ui.page = "map"; F.render(false); }

  // ---- styles ----
  var css = document.createElement("style");
  css.textContent = [
    ".mp-wrap{position:relative;isolation:isolate;border:1px solid var(--frame);border-radius:12px;overflow:hidden;background:var(--paper);box-shadow:0 1px 0 var(--line)}",
    ".mp-map,.mp-map.leaflet-container{height:min(68vh,720px);min-height:320px;background:var(--paper);font-family:Inter,system-ui,sans-serif}",
    ".mp-map.mp-lt .leaflet-tile-pane{filter:sepia(.32) saturate(.8) contrast(.96)}",
    ".mp-map.mp-dk .leaflet-tile-pane{filter:saturate(.7) brightness(.95)}",
    ".mp-map.mp-osm.mp-dk .leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) saturate(.45) brightness(.85) contrast(.9)}",
    ".mp-time{display:flex;align-items:center;gap:12px;padding:10px 14px;border-top:1px solid var(--line);background:var(--card)}",
    ".mp-time input[type=range]{flex:1;accent-color:var(--fern);min-width:0}",
    ".mp-time output{min-width:84px;text-align:right;font:600 15px/1 'Source Serif 4',Georgia,serif;color:var(--ink);font-variant-numeric:tabular-nums}",
    ".mp-time .btn.ico{width:36px;height:36px;border-radius:50%;color:var(--fern);display:grid;place-items:center}",
    ".mp-pin{background:none;border:0}",
    ".mp-pin span{display:grid;place-items:center;width:100%;height:100%;border-radius:50%;box-shadow:0 0 0 2px var(--card),0 1px 4px rgba(0,0,0,.35);cursor:pointer}",
    ".mp-pin b{display:grid;place-items:center;width:calc(100% - 8px);height:calc(100% - 8px);border-radius:50%;background:var(--card);color:var(--ink);font:600 11px/1 Inter,system-ui,sans-serif}",
    ".mp-pin.mp-new span{box-shadow:0 0 0 2px var(--card),0 0 0 5px color-mix(in srgb,var(--fern) 45%,transparent),0 1px 4px rgba(0,0,0,.35)}",
    ".mp-map .leaflet-popup-content-wrapper,.mp-map .leaflet-popup-tip{background:var(--card);color:var(--ink);box-shadow:0 4px 18px rgba(0,0,0,.25)}",
    ".mp-map .leaflet-popup-content-wrapper{border:1px solid var(--frame);border-radius:10px}",
    ".mp-map .leaflet-popup-content{margin:12px 14px;font:13px/1.4 Inter,system-ui,sans-serif}",
    ".mp-map a.leaflet-popup-close-button{color:var(--mute)}",
    ".mp-pt h3{margin:0 18px 8px 0;font:600 16px/1.2 'Source Serif 4',Georgia,serif}",
    ".mp-pt ul{list-style:none;margin:0;padding:0;max-height:260px;overflow:auto}",
    ".mp-pt li{display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-top:1px solid var(--line)}",
    ".mp-pt li:first-child{border-top:0}",
    ".mp-pt li>span{display:flex;flex-direction:column}",
    ".mp-pt small{color:var(--mute);font-size:12px}",
    ".mp-pt p{margin:6px 0 0;color:var(--mute);font-size:12px}",
    ".mp-who{border:0;background:none;padding:0;color:var(--fern);font:600 13px/1.3 Inter,system-ui,sans-serif;cursor:pointer;text-align:left}",
    ".mp-who:hover{text-decoration:underline}",
    ".mpg{flex:none;display:inline-block;width:10px;height:10px;margin-top:4px;border:2px solid var(--mute);border-radius:50%}",
    ".chip .mpg{margin:0 6px 0 0;vertical-align:-1px}",
    ".chip.on .mpg{border-color:var(--fernink)}.chip.on .mpg-b{background:var(--fernink)}.chip.on .mpg-m{box-shadow:3px 0 0 -1px var(--fern),3px 0 0 1px var(--fernink)}",
    ".mpg-b{background:var(--fern);border-color:var(--fern)}",
    ".chip .mpg-m{margin-right:9px}",
    ".mpg-m{border-color:var(--fern);box-shadow:3px 0 0 -1px var(--card),3px 0 0 1px var(--fern)}",
    ".mpg-h{border-radius:2px;border-color:var(--fern)}",
    ".mpg-d{transform:rotate(45deg);border-radius:1px;border-color:var(--mute)}",
    ".mpg-g{width:9px;height:11px;border-radius:5px 5px 1px 1px;border-color:light-dark(#6b6f7a,#b9bcc6)}.chip.on .mpg-g{border-color:var(--fernink)}",
    ".mp-grave{background:none;border:0}",
    ".mp-grave span{position:relative;display:block;width:26px;height:30px;cursor:pointer;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))}",
    ".mp-grave svg{display:block;margin:0 auto}.mp-grave svg path{fill:light-dark(#8b8f99,#c9ccd4);stroke:var(--card);stroke-width:1.6}",
    ".mp-grave svg path.c{fill:none;stroke:var(--card);stroke-width:1.8;stroke-linecap:round}.mp-grave svg path.g{fill:none;stroke:light-dark(#5d7a52,#8fb07f);stroke-width:2.4;stroke-linecap:round}",
    ".mp-grave.mp-gx svg path:first-child{fill:light-dark(#4f5560,#e3e5ea)}",
    ".mp-grave b{position:absolute;top:-6px;right:-8px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:var(--fern);color:#fff;font:600 10px/16px Inter,system-ui,sans-serif;text-align:center}",
    ".mp-gph{flex:none;width:40px;height:48px;object-fit:cover;border-radius:6px 6px 2px 2px;border:1px solid var(--line)}",
    ".mp-gpl{display:block}.mp-gpl b{font-weight:600;color:var(--ink)}",
    ".mp-gdir{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}.mp-map .mp-gdir a{color:var(--fern);font-weight:600}",
    ".mp-map .leaflet-bar a{background:var(--card);color:var(--ink);border-color:var(--line)}",
    ".mp-map .leaflet-bar a:hover{background:var(--panel)}",
    ".mp-map .leaflet-bar a.leaflet-disabled{background:var(--card);color:var(--line)}",
    ".mp-map .leaflet-bar{border:1px solid var(--frame)!important;box-shadow:none!important}",
    ".mp-map .leaflet-control-attribution{background:color-mix(in srgb,var(--card) 85%,transparent);color:var(--mute);font-size:10.5px}",
    ".mp-map .leaflet-control-attribution a{color:var(--fern)}",
    ".mp-miss{margin-top:14px;font-size:13.5px;color:var(--mute)}",
    ".mp-miss summary{cursor:pointer;color:var(--ink)}",
    ".mp-miss ul{margin:6px 0 0;padding-left:18px;columns:2}",
    ".mp-ctl{display:flex;flex-direction:column;align-items:flex-start;gap:8px}",
    ".mp-ctl .chips{justify-content:flex-start;align-items:center}",
    ".mp-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--card)}",
    ".mp-seg button{height:32px;padding:0 13px;border:0;background:none;color:var(--ink);font:500 13px Inter,system-ui,sans-serif;cursor:pointer}",
    ".mp-seg button+button{border-left:1px solid var(--line)}",
    ".mp-seg button[aria-pressed=true]{background:var(--sel);box-shadow:inset 0 -2px 0 var(--fern);font-weight:600}",
    ".mp-seg button:focus-visible{outline:2px solid var(--fern);outline-offset:-2px}",
    ".mp-who-s{height:32px;max-width:220px;border:1px solid var(--line);border-radius:16px;padding:0 10px;background:var(--card);color:var(--ink);font:500 13px Inter,system-ui,sans-serif}",
    ".mp-who-s:disabled{opacity:.55}",
    ".mp-map .leaflet-heatmap-layer{opacity:.85}",
    ".mp-map.mp-dk .leaflet-heatmap-layer{mix-blend-mode:screen;opacity:.9}",
    ".mp-top{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px 28px;margin-top:16px}",
    ".mp-top h3{margin:0 0 8px;font:600 16px 'Source Serif 4',Georgia,serif;color:var(--ink)}",
    ".mp-top ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}",
    ".mp-top li{display:grid;grid-template-columns:minmax(90px,38%) 1fr auto;align-items:center;gap:10px;font-size:13.5px}",
    ".mp-tn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".mp-tb{height:8px;border-radius:4px;background:var(--line);overflow:hidden}.mp-tb i{display:block;height:100%;border-radius:4px;background:light-dark(#c8742f,#e0a24a)}",
    ".mp-top b{font-variant-numeric:tabular-nums;font-weight:600;min-width:22px;text-align:right}",
    "@media (max-width:760px){.mp-map{height:58vh}.mp-miss ul{columns:1}.mp-ctl{align-items:stretch;width:100%}.mp-ctl .chips{justify-content:flex-start}.mp-seg{align-self:flex-start}.mp-who-s{max-width:100%;flex:1}}"
  ].join("\n");
  document.head.appendChild(css);
})();
