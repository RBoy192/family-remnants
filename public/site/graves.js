/* Gravesites (loaded by siteTag in src/worker.js after the other add-ons).
 *
 * For someone who has passed away the family can keep where they rest:
 *  - p.gv = { cm: cemetery, sec: section, row, plot, ll: [lat, lng] (exact pin), ins: inscription, nt: notes }
 *  - the burial date and place stay in the person's own fields p.bd and p.bp (Life section, GEDCOM BURI DATE/PLAC)
 *  - headstone photos are stories with a picture and gs: 1, stored like any other file (20 MB per account, R2);
 *    on the starter tree (no online storage) a small copy is kept inside the tree (fd, up to 300 KB)
 * Shown in the details pane ("Grave", above the stories), as headstone pins on the Map page (Graves chip, map.js)
 * and as a mark on the Timeline when there is a burial date (window.__frGv.tl, called from the page's tlMarks).
 * View links only see a grave when the owner chose to show passed-away people in full (src/worker.js viewData
 * keeps p.gv for them; serveFile lets their files through). Photo privacy (customs.js) hides headstone photos the
 * same way as any other photo, through the page's fileUrl().
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !F.docs || !document.getElementById("view") || window.__frGv) return;
  var S = window.__SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var real = function (p) { return p && !p.u && !p.c; };
  var gone = function (p) { return !!(p && (p.d || p.dd || p.bd)); };
  var canEdit = function (id) { return S.mode !== "view" && !F.RO && F.ownOK(id); };
  var LOCAL_KB = 300, MAX_PH = 6, KEYS = ["cm", "sec", "row", "plot", "ins", "nt"];
  var gvOf = function (p) { return p && p.gv && typeof p.gv === "object" ? p.gv : {}; };
  var stones = function (p) { return ((p && p.docs) || []).filter(function (d) { return d && d.gs; }); };
  function okLL(ll) { return Array.isArray(ll) && ll.length === 2 && isFinite(ll[0]) && isFinite(ll[1]) && Math.abs(ll[0]) <= 90 && Math.abs(ll[1]) <= 180 && !(+ll[0] === 0 && +ll[1] === 0); }
  function has(p) { var g = gvOf(p); return KEYS.some(function (k) { return g[k]; }) || okLL(g.ll) || stones(p).length > 0; }
  function plab(s) { return window.__frPlaces ? window.__frPlaces.label(s) : s; }
  function llTxt(ll) { return (+ll[0]).toFixed(6) + ", " + (+ll[1]).toFixed(6); }
  function parseLL(s) {
    var m = String(s || "").trim().match(/^(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!m) return null; var ll = [+m[1], +m[2]]; return okLL(ll) ? ll : null;
  }
  // a headstone photo's address: the page's own (photo privacy included); view links that may see passed-away people use the file route the server allows them
  function url(d) {
    var u = F.fileUrl(d); if (u) return u;
    if (S.mode === "view" && S.pp && d.fk && /^[a-f0-9]{32}$/.test(d.fk) && S.base && !(window.__frCu && window.__frCu.hide(d))) return S.base + "/api/files/" + d.fk;
    return "";
  }
  function isImg(d, u) { return !!u && (d.fk ? /^image\//.test(d.ft || "") || (window.__frCu && u === window.__frCu.ph) : /^data:image\//.test(u)); }
  function thumb(p) { var d = stones(p).find(function (x) { return isImg(x, url(x)); }); return d ? url(d) : ""; }

  /* ---------- details pane ---------- */
  function paneHTML(id) {
    var p = F.P.get(id); if (!real(p)) return "";
    var ed = canEdit(id);
    if (!has(p)) return ed && gone(p) ? '<div class="rel docs gv-sec"><button type="button" class="lnk add" data-gvedit="' + esc(id) + '">+ Add grave details</button></div>' : "";
    var g = gvOf(p), ph = stones(p);
    var row = function (k, v, place) { return v ? "<dt>" + k + '</dt><dd data-i18n-skip dir="auto">' + esc(place ? plab(v) : v) + "</dd>" : ""; };
    var h = '<div class="rel docs gv-sec"><h3>Grave</h3><div class="gv-card">';
    if (ph.length) h += '<div class="gv-strip">' + ph.map(function (d) {
      var u = url(d); return u && isImg(d, u) ? '<button type="button" class="gv-th" data-gvph="' + esc(id + "|" + d.id) + '" aria-label="Open the headstone photo"><img src="' + esc(u) + '" alt="" loading="lazy"></button>' : "";
    }).join("") + "</div>";
    h += '<dl class="gv-dl">' + row("Cemetery", g.cm) + row("Burial place", p.bp, true) + row("Burial date", p.bd) + row("Section", g.sec) + row("Row", g.row) + row("Plot", g.plot) + "</dl>";
    if (g.ins) h += '<figure class="gv-ins"><figcaption>Inscription</figcaption><blockquote dir="auto" data-i18n-skip>' + esc(g.ins).replace(/\n/g, "<br>") + "</blockquote></figure>";
    if (g.nt) h += '<p class="gv-nt" dir="auto" data-i18n-skip>' + esc(g.nt).replace(/\n/g, "<br>") + "</p>";
    var acts = [];
    if (window.__frMap && (okLL(g.ll) || g.cm || p.bp)) acts.push('<button type="button" class="lnk" data-gvmap="' + esc(id) + '">Show on the map</button>');
    if (okLL(g.ll)) acts.push('<a href="https://www.google.com/maps/dir/?api=1&amp;destination=' + (+g.ll[0]).toFixed(6) + "," + (+g.ll[1]).toFixed(6) + '" target="_blank" rel="noopener">Directions</a>');
    if (ed) acts.push('<button type="button" class="lnk" data-gvedit="' + esc(id) + '">Edit grave details</button>');
    if (acts.length) h += '<div class="gv-acts">' + acts.join("") + "</div>";
    return h + "</div></div>";
  }
  F.docs.push({ own: function (d) { return !!(d && d.gs); }, html: paneHTML });

  /* ---------- timeline ---------- */
  function tl(p, X) {
    if (!real(p) || !p.bd) return "";
    var m = String(p.bd).match(/\d{4}/); if (!m) return "";
    var g = gvOf(p), t = "Buried " + p.bd + (g.cm ? ", " + g.cm : p.bp ? ", " + plab(p.bp) : "");
    return '<i class="tlm gv" style="left:' + X(+m[0]).toFixed(2) + '%" title="' + esc(t) + '"></i>';
  }

  /* ---------- the edit dialog ---------- */
  var R = null; // { id, add: [{ file, url }], del: {docId: 1}, map, mk }
  function thumbsHTML() {
    var p = F.P.get(R.id), cur = stones(p).filter(function (d) { return !R.del[d.id]; });
    var h = cur.map(function (d) { var u = url(d); return '<span class="gv-tw">' + (u && isImg(d, u) ? '<img src="' + esc(u) + '" alt="">' : "<i></i>") + '<button type="button" class="gv-x" data-gvdel="' + esc(d.id) + '" aria-label="Remove this photo" title="Remove this photo">×</button></span>'; }).join("");
    h += R.add.map(function (a, i) { return '<span class="gv-tw new"><img src="' + esc(a.url) + '" alt=""><button type="button" class="gv-x" data-gvdeln="' + i + '" aria-label="Remove this photo" title="Remove this photo">×</button></span>'; }).join("");
    var n = cur.length + R.add.length;
    return h + (n < MAX_PH ? '<label class="gv-addph"><input type="file" id="gvFile" accept="image/*" multiple hidden><span aria-hidden="true">+</span>Add photos</label>' : "");
  }
  function open(id) {
    var p = F.P.get(id); if (!real(p) || !canEdit(id)) return;
    cleanup();
    R = { id: id, add: [], del: {} };
    var g = gvOf(p), inp = function (n, lab, v, ph, ml, extra) { return "<label>" + lab + '<input type="text" name="' + n + '" value="' + esc(v || "") + '" maxlength="' + (ml || 120) + '" autocomplete="off"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + (extra || "") + "></label>"; };
    F.openG('<h2>Grave details</h2><p class="gv-for">' + esc(F.label(p)) + "</p>" +
      '<form class="ed gv-form" id="gvF" data-own="1" novalidate>' +
      inp("cm", "Cemetery", g.cm, "Name of the cemetery or graveyard") +
      '<label>Burial place<span class="pwrap"><input type="text" name="bp" value="' + esc(p.bp || "") + '" maxlength="160" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" placeholder="Town and country"></span></label>' +
      inp("bd", "Burial date", p.bd, "For example 4 May 1980", 60, ' data-date="1"') +
      '<div class="gv-3">' + inp("sec", "Section", g.sec, "", 40) + inp("row", "Row", g.row, "", 40) + inp("plot", "Plot", g.plot, "", 40) + "</div>" +
      '<fieldset class="gv-pin"><legend>Map pin</legend><p class="gv-help">Put a pin on the exact grave so relatives can find it. Without one, the map shows the cemetery.</p>' +
      '<input type="text" name="ll" value="' + (okLL(g.ll) ? llTxt(g.ll) : "") + '" placeholder="Latitude, longitude" aria-label="Latitude, longitude" autocomplete="off" inputmode="decimal" dir="ltr">' +
      '<div class="gv-btns">' + (navigator.geolocation ? '<button type="button" class="btn" id="gvHere">Use where I am now</button>' : "") + (window.__frMap ? '<button type="button" class="btn" id="gvPick">Pick on the map</button>' : "") + '<button type="button" class="btn ghost" id="gvClr">Remove the pin</button></div>' +
      '<p class="gv-st" id="gvSt" role="status"></p><div class="gv-mini" id="gvMini" hidden></div></fieldset>' +
      '<label>Inscription<textarea name="ins" rows="4" maxlength="2000" dir="auto" placeholder="The words on the headstone">' + esc(g.ins || "") + "</textarea></label>" +
      '<label>Notes<textarea name="nt" rows="2" maxlength="2000" dir="auto" placeholder="How to find it, who looks after it">' + esc(g.nt || "") + "</textarea></label>" +
      '<div class="gv-phs"><span class="gv-lab">Headstone photos</span><div class="gv-thumbs" id="gvThumbs">' + thumbsHTML() + "</div>" + F.spaceBar() + "</div>" +
      '<div class="err" id="gvErr"></div><div class="acts"><button class="btn pri" type="submit" id="gvSave">Save</button><button class="btn" type="button" data-gclose="1">Cancel</button></div></form>', true);
  }
  function redrawThumbs() { var b = $("gvThumbs"); if (b) b.innerHTML = thumbsHTML(); }
  function status(t) { var s = $("gvSt"); if (s) s.textContent = t || ""; }
  function err(t) { var e = $("gvErr"); if (e) e.textContent = t || ""; }
  function setLL(ll, keepMap) {
    var f = $("gvF"); if (!f) return;
    f.ll.value = ll ? llTxt(ll) : "";
    if (R && R.map && !keepMap) { if (ll) { pin(ll); R.map.setView(ll, Math.max(R.map.getZoom(), 17)); } else if (R.mk) { R.map.removeLayer(R.mk); R.mk = null; } }
  }
  function pin(ll) {
    var L = window.L; if (!R || !R.map || !L) return;
    if (R.mk) { R.mk.setLatLng(ll); return; }
    R.mk = L.marker(ll, { draggable: true, icon: L.divIcon({ className: "mp-grave mp-gx", iconSize: [26, 30], iconAnchor: [13, 28], html: '<span><svg viewBox="0 0 24 28" width="22" height="26" aria-hidden="true"><path d="M5 26V11a7 7 0 0 1 14 0v15z"/><path d="M9 13h6M9 17h6" class="c"/><path d="M2 26.5h20" class="g"/></svg></span>' }) }).addTo(R.map);
    R.mk.on("dragend", function () { var x = R.mk.getLatLng(); setLL([x.lat, x.lng], true); });
  }
  function here() {
    status("Finding where you are…");
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (!R) return; var c = pos.coords, ll = [c.latitude, c.longitude];
      setLL(ll); status(c.accuracy ? "Pin set, accurate to about {0} m.".replace("{0}", Math.max(1, Math.round(c.accuracy))) : "Pin set.");
      if (R.map) R.map.setView(ll, 18);
    }, function () { status("Your location could not be found. Check that this site may use your location, or pick the spot on the map."); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }
  function pickMap() {
    var el = $("gvMini"); if (!el || !window.__frMap) return;
    if (!el.hidden) { el.hidden = true; return; }
    el.hidden = false; status("Tap the map where the grave is. Drag the pin to move it.");
    if (R.map) { R.map.invalidateSize(); return; }
    window.__frMap.ready().then(function (L) {
      if (!R || !$("gvMini") || $("gvMini") !== el) return;
      var f = $("gvF"), ll = parseLL(f.ll.value);
      R.map = L.map(el, { zoomSnap: 0.5, minZoom: 2, attributionControl: true }); R.map.attributionControl.setPrefix(false);
      window.__frMap.base(R.map);
      R.map.setView(ll || [25, 30], ll ? 17 : 2);
      if (ll) pin(ll);
      else { // start at the cemetery or the burial place
        var cm = f.cm.value.trim(), bp = f.bp.value.trim(), q = cm && bp ? [cm + ", " + bp, cm, bp] : [cm || bp].filter(Boolean);
        var tryQ = function (i) { if (i >= q.length || !R || !R.map) return;
          fetch("/api/geo?q=" + encodeURIComponent(window.__frPlaces ? window.__frPlaces.geoName(q[i]) : q[i]), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) {
            if (!R || !R.map || R.mk) return; if (j && Array.isArray(j.ll)) R.map.setView(j.ll, cm && q[i] !== bp ? 16 : 13); else tryQ(i + 1);
          }, function () {}); };
        tryQ(0);
      }
      R.map.on("click", function (e) { var x = e.latlng.wrap(); pin([x.lat, x.lng]); setLL([x.lat, x.lng], true); });
    }, function () { el.innerHTML = '<p class="gv-help">The map did not load. Type the latitude and longitude instead.</p>'; });
  }
  function cleanup() {
    if (!R) return;
    R.add.forEach(function (a) { try { URL.revokeObjectURL(a.url); } catch (e) {} });
    if (R.map) { try { R.map.remove(); } catch (e) {} }
    R = null;
  }
  // a smaller JPEG copy: headstones read fine at 1600 px and it saves the family's file space
  function shrink(file, side, q) {
    return new Promise(function (ok, bad) {
      var im = new Image(), u = URL.createObjectURL(file);
      im.onload = function () {
        var k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); c.toBlob(function (b) { b ? ok(b) : bad(new Error("img")); }, "image/jpeg", q);
      };
      im.onerror = function () { URL.revokeObjectURL(u); bad(new Error("img")); };
      im.src = u;
    });
  }
  function fname(i) { var d = new Date(); return "headstone-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + (i ? "-" + (i + 1) : "") + ".jpg"; }
  async function photoDoc(file, i) {
    var sp = F.fileSpace(), fn = fname(i), doc = { id: "D" + Date.now().toString(36) + i, t: "Headstone", gs: 1 };
    if (sp) {
      var blob = await shrink(file, 1600, 0.82);
      if (blob.size > sp.max) throw new Error("A photo is too big to keep.");
      if (sp.used + blob.size > sp.cap) throw new Error("There isn't enough space left ({0} of {1} used). Remove a file you don't need first.".replace("{0}", F.mbTxt(sp.used)).replace("{1}", F.mbTxt(sp.cap)));
      var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": "image/jpeg", "x-file-name": encodeURIComponent(fn) }, body: blob });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error === "quota" ? "There isn't enough space left. Remove a file you don't need first." : j.error === "need_name" ? "Reload the page and give your name first." : "The file did not upload. Check your connection and try again.");
      doc.fk = j.id; doc.fs = j.size; doc.ft = j.type; doc.fn = fn; if (j.used != null) sp.used = j.used;
    } else {
      var side = 1200, q = 0.8, b2 = await shrink(file, side, q);
      for (var t = 0; b2.size > LOCAL_KB * 1024 && t < 5; t++) { side = Math.round(side * 0.75); b2 = await shrink(file, side, 0.74); }
      if (b2.size > LOCAL_KB * 1024) throw new Error("A photo is too big to keep here. Make an account to keep headstone photos.");
      doc.fd = await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(""); }; fr.readAsDataURL(b2); });
      doc.fn = fn; doc.ft = "image/jpeg";
      if (!doc.fd) throw new Error("A photo could not be read. Try again.");
    }
    return doc;
  }
  async function save(f) {
    if (!R) return; var id = R.id, p = F.P.get(id); if (!p || !canEdit(id)) return;
    err("");
    var v = function (n) { return String(f[n].value || "").trim(); };
    var llS = v("ll"), ll = llS ? parseLL(llS) : null;
    if (llS && !ll) { err("The map pin should be two numbers: latitude, longitude (for example 51.507400, -0.127800)."); f.ll.focus(); return; }
    var btn = $("gvSave"), news = [];
    if (R.add.length) {
      btn.disabled = true; btn.textContent = "Uploading…";
      try { for (var i = 0; i < R.add.length; i++) news.push(await photoDoc(R.add[i].file, i)); }
      catch (x) { btn.disabled = false; btn.textContent = "Save"; err(x.message); return; }
    }
    if (!R || R.id !== id) return;
    var before = F.snapshot(), g = {};
    KEYS.forEach(function (k) { var x = v(k); if (x) g[k] = x.slice(0, k === "ins" || k === "nt" ? 2000 : 120); });
    if (ll) g.ll = [Math.round(ll[0] * 1e6) / 1e6, Math.round(ll[1] * 1e6) / 1e6];
    var bd = v("bd"), bp = v("bp");
    if (bd && F.normDate) bd = F.normDate(bd) || bd;
    if (bd) p.bd = bd.slice(0, 60); else delete p.bd;
    if (bp) p.bp = bp.slice(0, 160); else delete p.bp;
    if (Object.keys(g).length) p.gv = g; else delete p.gv;
    // removed photos stop counting against the space at once (the server forgets them after 30 days), as the page's own Remove does
    var sp = F.fileSpace(), dels = R.del;
    if (p.docs && Object.keys(dels).length) {
      var out = p.docs.filter(function (d) { return dels[d.id]; });
      p.docs = p.docs.filter(function (d) { return !dels[d.id]; });
      out.forEach(function (d) { if (sp && d.fk && !F.state.people.some(function (q) { return (q.docs || []).some(function (x) { return x.fk === d.fk; }); })) sp.used = Math.max(0, sp.used - (+d.fs || 0)); });
    }
    if (news.length) p.docs = (p.docs || []).concat(news);
    if (p.docs && !p.docs.length) delete p.docs;
    if (has(p) && !p.d && !p.dd) p.d = 1;
    cleanup(); F.closeG();
    F.commit(F.label(p) + ": grave details", before);
    F.showPane(); F.openDrawer(id);
  }
  function viewPhoto(v) {
    var a = v.split("|"), p = F.P.get(a[0]), d = p && stones(p).find(function (x) { return x.id === a[1]; }); if (!d) return;
    var u = url(d); if (!u) return;
    F.openG('<h2>Headstone</h2><p class="gv-for">' + esc(F.label(p)) + '</p><div class="gv-big"><img src="' + esc(u) + '" alt=""></div><div class="acts">' +
      (S.mode !== "view" ? '<a class="btn" href="' + esc(u) + '" download="' + esc(d.fn || "headstone.jpg") + '">Download</a>' : "") + '<button class="btn pri" type="button" data-gclose="1">Close</button></div>', true);
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target, b; if (!t || !t.closest) return;
    if ((b = t.closest("[data-gvedit]"))) { open(b.dataset.gvedit); return; }
    if ((b = t.closest("[data-gvph]"))) { viewPhoto(b.dataset.gvph); return; }
    if ((b = t.closest("[data-gvmap]"))) { if (window.__frMap) window.__frMap.showGrave(b.dataset.gvmap); return; }
    if (!R) return;
    if (t.closest("#gvHere")) { here(); return; }
    if (t.closest("#gvPick")) { pickMap(); return; }
    if (t.closest("#gvClr")) { setLL(null); status(""); return; }
    if ((b = t.closest("[data-gvdel]"))) { R.del[b.dataset.gvdel] = 1; redrawThumbs(); return; }
    if ((b = t.closest("[data-gvdeln]"))) { var x = R.add.splice(+b.dataset.gvdeln, 1)[0]; if (x) try { URL.revokeObjectURL(x.url); } catch (y) {} redrawThumbs(); return; }
    if (t.closest("[data-gclose]") || t.closest("#gX")) cleanup();
  }, true);
  document.addEventListener("change", function (e) {
    var t = e.target; if (!R || !t) return;
    if (t.id === "gvFile" && t.files) {
      var p = F.P.get(R.id), room = MAX_PH - stones(p).filter(function (d) { return !R.del[d.id]; }).length - R.add.length;
      Array.prototype.slice.call(t.files, 0, Math.max(0, room)).forEach(function (fl) { if (/^image\//.test(fl.type || "") || /\.(jpe?g|png|webp|heic|gif)$/i.test(fl.name || "")) R.add.push({ file: fl, url: URL.createObjectURL(fl) }); });
      if (t.files.length > room) err("Up to {0} headstone photos for each person.".replace("{0}", MAX_PH)); else err("");
      redrawThumbs(); return;
    }
    if (t.name === "ll" && t.closest("#gvF")) { var ll = parseLL(t.value); if (ll && R.map) { pin(ll); R.map.setView(ll, 17); } }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f || f.id !== "gvF") return;
    e.preventDefault(); e.stopImmediatePropagation(); save(f);
  }, true);
  // Escape or clicking outside closes the dialog: forget what was picked
  if ($("gmodal")) new MutationObserver(function () { if (R && (!$("gmodal").classList.contains("open") || !$("gvF"))) cleanup(); })
    .observe($("gmodal"), { attributes: true, attributeFilter: ["class"] });

  window.__frGv = { tl: tl, thumb: thumb, open: open, has: has };

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.textContent = [
    ".gv-card{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:color-mix(in srgb,var(--card) 92%,var(--paper));margin:2px 0 4px}",
    ".gv-strip{display:flex;gap:8px;overflow-x:auto;padding-bottom:8px;margin-bottom:6px;border-bottom:1px solid var(--line)}",
    ".gv-sec .gv-th{flex:none;padding:0;border:1px solid var(--line);border-radius:10px 10px 3px 3px;overflow:hidden;background:var(--paper);cursor:zoom-in;width:72px;height:88px}",
    ".gv-sec .gv-th img{width:100%;height:100%;object-fit:cover;display:block}",
    ".gv-dl{display:grid;grid-template-columns:max-content 1fr;gap:3px 12px;margin:0;font-size:13.5px}",
    ".gv-dl dt{color:var(--mute)}.gv-dl dd{margin:0;color:var(--ink);overflow-wrap:anywhere}",
    ".gv-ins{margin:10px 0 2px}.gv-ins figcaption{color:var(--mute);font-size:12px;letter-spacing:.04em;text-transform:uppercase;margin-bottom:4px}",
    ".gv-ins blockquote{margin:0;padding:8px 12px;border-left:3px solid var(--line);font:italic 15px/1.5 'Source Serif 4',Georgia,serif;color:var(--ink);white-space:normal;overflow-wrap:anywhere}",
    ".gv-nt{margin:8px 0 0;font-size:13px;color:var(--mute)}",
    ".gv-acts{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin-top:10px;font-size:13.5px}",
    ".gv-sec .gv-acts .lnk,.gv-sec .gv-acts a{width:auto;height:auto;min-height:0;margin:0;padding:0;border:0;background:none;box-shadow:none;color:var(--fern);font:600 13.5px/1.4 Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer}",
    ".gv-sec .gv-acts .lnk:hover,.gv-sec .gv-acts a:hover{text-decoration:underline}",
    ".gv-form .pwrap{display:block;position:relative}.gv-form .pwrap input{width:100%}",
    ".tlm.gv{border-color:light-dark(#6b6f7a,#b9bcc6);border-radius:5px 5px 1px 1px;width:8px;height:10px;margin:-6px 0 0 -4px}",
    ".gv-for{margin:-4px 0 12px;color:var(--mute)}",
    ".gv-form .gv-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}",
    ".gv-pin{border:1px solid var(--line);border-radius:10px;padding:8px 12px 12px;margin:4px 0 12px;min-width:0}",
    ".gv-pin legend{padding:0 4px;font-weight:600;font-size:13.5px;color:var(--ink)}",
    ".gv-help{margin:0 0 8px;font-size:12.5px;color:var(--mute)}",
    ".gv-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.gv-btns .btn{height:34px;font-size:13px}",
    ".gv-st{margin:6px 0 0;font-size:12.5px;color:var(--mute);min-height:1em}.gv-st:empty{display:none}",
    ".gv-mini{height:280px;margin-top:10px;border:1px solid var(--frame);border-radius:10px;overflow:hidden;background:var(--paper)}",
    ".gv-mini.mp-lt .leaflet-tile-pane{filter:sepia(.32) saturate(.8) contrast(.96)}",
    ".gv-mini.mp-osm.mp-dk .leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) saturate(.45) brightness(.85) contrast(.9)}",
    ".gv-mini .leaflet-bar a{background:var(--card);color:var(--ink);border-color:var(--line)}",
    ".gv-mini .leaflet-control-attribution{background:color-mix(in srgb,var(--card) 85%,transparent);color:var(--mute);font-size:10px}",
    ".gv-mini .mp-grave span{display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45));cursor:grab}",
    ".gv-mini .mp-grave svg path{fill:light-dark(#4f5560,#e3e5ea);stroke:var(--card);stroke-width:1.6}.gv-mini .mp-grave svg path.c{fill:none;stroke-width:1.8;stroke-linecap:round}.gv-mini .mp-grave svg path.g{fill:none;stroke:light-dark(#5d7a52,#8fb07f);stroke-width:2.4;stroke-linecap:round}",
    ".gv-mini .mp-grave{background:none;border:0}",
    ".gv-phs{margin:4px 0 10px}.gv-lab{display:block;font-size:13.5px;font-weight:600;color:var(--ink);margin-bottom:6px}",
    ".gv-thumbs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}",
    ".gv-tw{position:relative;width:72px;height:88px;border:1px solid var(--line);border-radius:10px 10px 3px 3px;overflow:hidden;background:var(--paper)}",
    ".gv-tw img{width:100%;height:100%;object-fit:cover;display:block}.gv-tw.new{border-color:var(--fern)}",
    ".gv-tw .gv-x{position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;font:600 14px/22px Inter,system-ui,sans-serif;cursor:pointer;padding:0}",
    ".gv-addph{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:72px;height:88px;border:1.5px dashed var(--line);border-radius:10px 10px 3px 3px;color:var(--fern);font:600 12px/1.2 Inter,system-ui,sans-serif;text-align:center;cursor:pointer;padding:4px}",
    ".gv-addph span{font-size:22px;line-height:1}.gv-addph:hover{border-color:var(--fern)}",
    ".gv-big{display:grid;place-items:center;background:var(--paper);border-radius:10px;overflow:hidden;max-height:70vh}.gv-big img{max-width:100%;max-height:70vh;display:block}",
    "@media (max-width:560px){.gv-form .gv-3{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.gv-mini{height:240px}}"
  ].join("\n");
  document.head.appendChild(css);
})();
