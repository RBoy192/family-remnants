/* More phone features (loaded by siteTag in src/worker.js, after phone.js). Kept apart from phone.js on purpose.
 * Phone-only (max-width 900px) unless noted; desktop is unchanged.
 *  - Settings > Appearance > "Phone": names text size (50), tilt to peek (47), low-signal mode (49)
 *  - 51  the Search box opens at the bottom, above the keyboard (styles for palette.js's box)
 *  - 52  swipe a row in the People sheet: right = edit, left = delete (8-second Undo toast, the same as the Delete key)
 *  - 49  edits made on a weak connection wait here; a count shows on the Tree tab; tap it to save now
 *  - 46  "NFC tag" button beside share links (Android Chrome only): writes the link onto a blank NFC tag or sticker
 *  - 47  tilt to peek at the parents (top edge away) or the children (top edge toward you) of the selected person
 *  - 54  "Cast to TV" in the View menu: Presentation API on Chrome; elsewhere a how-to for AirPlay / screen mirroring.
 *        The TV loads a view-only link and starts Present mode by itself (this part runs on any screen size).
 * Settings are kept on this device in localStorage "family-archive-phone". */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPhoneMore || !window.matchMedia) return;
  window.__frPhoneMore = true;
  var mq = window.matchMedia("(max-width:900px)");
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var html = document.documentElement;
  var SITE = window.__SITE || {};
  var viewOnly = SITE.mode === "view";
  var KEY = "family-archive-phone";
  var S = { nz: 1, tilt: 0, low: 0 };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  var phone = function () { return mq.matches; };
  function buzz(p) { try { if (navigator.vibrate && phone() && !matchMedia("(prefers-reduced-motion:reduce)").matches) navigator.vibrate(p); } catch (e) {} }
  var SV = function (d, w) { return '<svg width="' + (w || 18) + '" height="' + (w || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };

  /* ---------------- styles ---------------- */
  var css = document.createElement("style");
  css.id = "pmCSS"; css.setAttribute("data-keep", "");
  css.textContent = [
    ".pm-set,.pm-nfc{display:none}",
    "@media(max-width:900px){",
    /* 51: Search at the bottom, results above the box */
    "html.has-ptab .kp-scrim{align-items:flex-end;padding:12px 10px calc(10px + env(safe-area-inset-bottom))}",
    "html.has-ptab .kp-box{flex-direction:column-reverse;width:100%;max-height:min(70vh,calc(100dvh / var(--uiz,1) - 90px));border-radius:18px}",
    "html.has-ptab .kp-top{border-bottom:0;border-top:1px solid var(--line);min-height:56px}",
    "html.has-ptab .kp-in{font-size:16px}",
    "html.has-ptab .kp-foot,html.has-ptab .kp-k{display:none}",
    "html.has-ptab .toast{z-index:130}",
    "html.has-ptab .kp-list{overscroll-behavior:contain}",
    /* Settings > Phone */
    "html.has-ptab .pm-set{display:block}html.has-ptab .pm-nfc{display:inline-flex;align-items:center}",
    ".pm-set .chk{display:flex;align-items:flex-start;gap:10px;min-height:44px;margin-top:8px;font-size:14px}",
    ".pm-set .chk input{width:22px;height:22px;margin-top:0;flex:none;accent-color:var(--fern)}",
    ".pm-set .chk small{display:block;color:var(--mute);font-size:12.5px;margin-top:2px;font-weight:400}",
    ".seg.pm-nzs{grid-template-columns:repeat(3,minmax(0,1fr))}",
    /* 50: names text size on the cards */
    "html.has-ptab.pm-nz .box .nm{line-height:1.2}",
    /* 52: swipe rows in the People sheet */
    "html.has-ptab .pt-list{position:relative}",
    "html.has-ptab .pt-list button[data-id]{touch-action:pan-y;position:relative;z-index:1;background:var(--card);will-change:transform}",
    "html.has-ptab .pt-list button[data-id].pm-snap{transition:transform .2s cubic-bezier(.2,.7,.2,1)}",
    "html.has-ptab .pm-swbg{position:absolute;left:6px;right:6px;z-index:0;border-radius:12px;display:flex;align-items:center;padding:0 22px;font:600 14px Inter,system-ui,sans-serif;gap:8px}",
    "html.has-ptab .pm-swbg.ed{background:var(--fern);color:var(--fernink);justify-content:flex-start}",
    "html.has-ptab .pm-swbg.rm{background:light-dark(#b42318,#f97066);color:light-dark(#fff,#1a0f0e);justify-content:flex-end}",
    "html.has-ptab .pm-swhint{margin:2px 0 6px;font-size:12px;color:var(--mute);text-align:center}",
    /* 49: pending count on the Tree tab */
    "html.has-ptab .ptab [data-pt=tree]{position:relative}",
    ".pm-badge{position:absolute;top:4px;left:calc(50% + 4px);min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:light-dark(#b45309,#e6b25a);color:light-dark(#fff,#1d1304);font:700 11px/18px Inter,system-ui,sans-serif;text-align:center;pointer-events:none;box-shadow:0 0 0 2px var(--card)}",
    ".pm-badge[hidden]{display:none}",
    ".pm-badge.slow::after{content:'';position:absolute;inset:-4px;border-radius:50%;border:2px solid currentColor;opacity:.0}",
    /* notes / sheets for NFC and cast */
    ".pm-note{position:fixed;left:10px;right:10px;bottom:calc(var(--ptab-h,58px) + 12px + env(safe-area-inset-bottom));z-index:120;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 12px 40px rgb(16 24 40/.28);padding:16px 16px 12px;max-width:520px;margin:0 auto;font:400 14.5px/1.45 Inter,system-ui,sans-serif;animation:pm-up .2s cubic-bezier(.2,.7,.2,1)}",
    "@keyframes pm-up{from{transform:translateY(24px);opacity:0}}",
    ".pm-note b{display:block;font:600 17px 'Source Serif 4',Georgia,serif;margin-bottom:4px}",
    ".pm-note p{margin:0 0 8px;color:var(--mute)}",
    ".pm-note ol{margin:0 0 8px;padding-left:20px;color:var(--mute)}",
    ".pm-note .pm-acts{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:6px}",
    ".pm-note .pm-acts button{min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:600 14px Inter,system-ui,sans-serif;cursor:pointer}",
    ".pm-note .pm-acts button.pri{background:var(--fern);border-color:var(--fern);color:var(--fernink)}",
    ".pm-note .pm-pulse{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--fern);margin-right:8px;animation:pm-pulse 1.2s ease-in-out infinite}",
    "@keyframes pm-pulse{50%{opacity:.25;transform:scale(.7)}}",
    "html.uiz .pm-note{zoom:var(--uiz)}",
    "@media(prefers-reduced-motion:reduce){.pm-note,.pm-note .pm-pulse,html.has-ptab .pt-list button[data-id].pm-snap{animation:none;transition:none}}",
    "html.has-ptab .ctx.pt-view button.pm-cast svg{color:var(--fern);flex:none}",
    "}",
    "@media(min-width:901px){.pm-note{position:fixed;right:20px;bottom:20px;left:auto;width:380px;z-index:120;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 12px 40px rgb(16 24 40/.28);padding:16px;font:400 14px/1.45 Inter,system-ui,sans-serif}.pm-note b{display:block;font:600 17px 'Source Serif 4',Georgia,serif}}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------------- tiny sheet used by NFC and cast ---------------- */
  var noteEl = null, noteDone = null;
  function closeNote() { if (noteEl) { noteEl.remove(); noteEl = null; } var d = noteDone; noteDone = null; if (d) d(); }
  function note(title, body, buttons, onClose) {
    closeNote();
    var d = document.createElement("div");
    d.className = "pm-note"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", title);
    d.innerHTML = "<b>" + esc(title) + "</b>" + body + '<div class="pm-acts"></div>';
    var acts = d.querySelector(".pm-acts");
    (buttons || []).forEach(function (b) {
      var x = document.createElement("button"); x.type = "button"; x.textContent = b[0]; if (b[2]) x.className = b[2];
      x.addEventListener("click", function () { var f = b[1]; closeNote(); if (f) f(); });
      acts.appendChild(x);
    });
    document.body.appendChild(d); noteEl = d; noteDone = onClose || null;
    var f = d.querySelector("button.pri") || d.querySelector("button"); if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
    return d;
  }
  function update(n) { if (noteEl === n) closeNote(); }

  /* ---------------- 50: bigger names on the cards ---------------- */
  var NZ = [[1, "Normal"], [1.2, "Large"], [1.4, "Extra large"]];
  function lookTz() { try { var z = +JSON.parse(localStorage.getItem("family-archive-look") || "{}").tz; return z > 0 ? z : 1; } catch (e) { return 1; } }
  var nzCss = document.createElement("style"); nzCss.id = "pmNz"; nzCss.setAttribute("data-keep", ""); document.head.appendChild(nzCss);
  function applyNz() {
    var on = S.nz > 1;
    html.classList.toggle("pm-nz", on);
    var z = lookTz() * S.nz;
    var echo = html.classList.contains("org-echo"), base = echo ? 12.5 : 15, foc = echo ? 12.5 : 18;
    nzCss.textContent = on ? "@media(max-width:900px){html.has-ptab.pm-nz #world .box .nm{font-size:" + (base * z).toFixed(1) + "px}html.has-ptab.pm-nz #world .box.focus .nm{font-size:" + (foc * z).toFixed(1) + "px}}" : "";
  }

  /* ---------------- Settings > Appearance > Phone ---------------- */
  function buildSettings() {
    var host = $("setp-look"); if (!host || host.querySelector(".pm-set")) return;
    var s = document.createElement("section"); s.className = "pm-set";
    s.innerHTML = '<div class="sth" style="margin-top:0">' + esc(T("On this phone")) + '<small style="display:block;margin-top:2px">' + esc(T("Only on small screens. Kept on this device.")) + "</small></div>"
      + '<div style="font-size:12.5px;color:var(--mute);margin:8px 0 6px">' + esc(T("Names on the cards")) + "</div>"
      + '<div class="seg pm-nzs" role="group" aria-label="' + esc(T("Names on the cards")) + '">' + NZ.map(function (n) { return '<button type="button" data-pmnz="' + n[0] + '">' + esc(T(n[1])) + "</button>"; }).join("") + "</div>"
      + '<label class="chk"><input type="checkbox" id="pmTilt"><span>' + esc(T("Tilt to peek")) + "<small>" + esc(T("Tilt the top edge away to glance at the parents, toward you for the children. Level it to come back.")) + "</small></span></label>"
      + '<label class="chk"><input type="checkbox" id="pmLow"><span>' + esc(T("Low-signal mode")) + "<small>" + esc(T("On a weak connection, edits wait on this phone and a count shows on the Tree tab. They save when the signal is good, or when you tap the count.")) + "</small></span></label>";
    host.appendChild(s);
    paintSettings();
  }
  function paintSettings() {
    document.querySelectorAll("[data-pmnz]").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.pmnz === S.nz)); });
    var t = $("pmTilt"), l = $("pmLow"); if (t) t.checked = !!S.tilt; if (l) l.checked = !!S.low;
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-pmnz]");
    if (b) { S.nz = +b.dataset.pmnz; save(); applyNz(); paintSettings(); return; }
    if (e.target.closest && e.target.closest("#modal [data-lsk],#modal [data-tz],#modal .seg")) setTimeout(applyNz, 80);
  });
  document.addEventListener("input", function () { setTimeout(applyNz, 80); });
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t) return;
    if (t.id === "pmTilt") {
      if (t.checked) enableTilt(function (ok) { S.tilt = ok ? 1 : 0; t.checked = !!ok; save(); tiltSync(); });
      else { S.tilt = 0; save(); tiltSync(); }
    } else if (t.id === "pmLow") { S.low = t.checked ? 1 : 0; save(); if (!S.low) release(true); badge(); }
  });
  var md = $("modal");
  if (md) new MutationObserver(buildSettings).observe(md, { childList: true, subtree: true });
  buildSettings();

  /* ---------------- 52: swipe rows in the People sheet ---------------- */
  var sw = null;
  function rowOf(t) { return t && t.closest && t.closest("#ptList button[data-id]"); }
  document.addEventListener("pointerdown", function (e) {
    if (viewOnly || !phone() || e.pointerType === "mouse" || !e.isPrimary) return;
    var b = rowOf(e.target); if (!b || e.clientX < 30) return;
    sw = { b: b, id: b.dataset.id, x: e.clientX, y: e.clientY, dx: 0, lock: 0, bg: null, pid: e.pointerId };
  }, true);
  document.addEventListener("pointermove", function (e) {
    if (!sw || e.pointerId !== sw.pid) return;
    var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.lock) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        sw.lock = 1;
        var bg = document.createElement("div"), b = sw.b;
        bg.className = "pm-swbg"; bg.style.top = b.offsetTop + "px"; bg.style.height = b.offsetHeight + "px";
        b.parentNode.insertBefore(bg, b); sw.bg = bg;
        try { b.setPointerCapture(e.pointerId); } catch (x) {}
      } else return;
    }
    var w = sw.b.offsetWidth; sw.dx = Math.max(-w * .6, Math.min(w * .6, dx));
    sw.b.classList.remove("pm-snap"); sw.b.style.transform = "translateX(" + sw.dx + "px)";
    var edit = sw.dx > 0, over = Math.abs(sw.dx) > 96;
    sw.bg.className = "pm-swbg " + (edit ? "ed" : "rm");
    sw.bg.innerHTML = (edit ? SV('<path d="M4 20h4L19 9l-4-4L4 16z"/>') + "<span>" + esc(T("Edit")) + "</span>" : "<span>" + esc(T("Delete")) + "</span>" + SV('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'));
    sw.bg.style.opacity = over ? "1" : ".7";
    if (over && !sw.hit) { sw.hit = 1; buzz(8); } else if (!over) sw.hit = 0;
  });
  function swallowClick() {
    /* the tap that ends a swipe must not open the person */
    var eat = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener("click", eat, true); setTimeout(function () { document.removeEventListener("click", eat, true); }, 350);
  }
  function endSwipe(cancel) {
    if (!sw) return; var s = sw; sw = null;
    if (!s.lock) return;
    var b = s.b, over = Math.abs(s.dx) > 96 && !cancel;
    b.classList.add("pm-snap"); b.style.transform = "";
    setTimeout(function () { if (s.bg) s.bg.remove(); b.classList.remove("pm-snap"); }, 220);
    if (!over) { swallowClick(); return; }
    var id = s.id; if (!F.P.has(id)) { swallowClick(); return; }
    if (s.dx > 0) {
      if (!F.ownOK(id)) { F.toast(T("You can’t change this person")); swallowClick(); return; }
      buzz(12); var sc = $("ptScrim"); if (sc) sc.click();
      setTimeout(function () { F.select(id); F.openDrawer(id, "edit"); }, 60);
    } else {
      if (!F.ownOK(id)) { F.toast(T("You can’t change this person")); swallowClick(); return; }
      buzz([18, 40, 18]);
      /* same path as the Delete key: removes at once, 8-second Undo toast; the list repaints behind it */
      F.ui.sel = id; F.hideCtx();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
      var q = $("ptQ"); setTimeout(function () { if (q && document.contains(q)) q.dispatchEvent(new Event("input", { bubbles: true })); }, 80);
    }
    swallowClick();
  }
  document.addEventListener("pointerup", function () { endSwipe(false); }, true);
  document.addEventListener("pointercancel", function () { endSwipe(true); }, true);
  new MutationObserver(function () {
    var l = $("ptList"); if (!l || viewOnly || l.dataset.pmH) return; l.dataset.pmH = "1";
    var h = document.createElement("p"); h.className = "pm-swhint"; h.textContent = T("Swipe right to edit, left to delete");
    l.parentNode.insertBefore(h, l);
  }).observe(document.body, { childList: true });

  /* ---------------- 51: search sits above the keyboard (iOS keeps the page height when the keyboard opens) ---------------- */
  function kbFix() {
    var s = $("kpScrim"), v = window.visualViewport; if (!s) return;
    var gap = v ? Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)) : 0;
    s.style.bottom = phone() && gap > 80 ? gap + "px" : "";
  }
  if (window.visualViewport) { visualViewport.addEventListener("resize", kbFix); visualViewport.addEventListener("scroll", kbFix); }
  new MutationObserver(kbFix).observe(document.body, { childList: true });

  /* ---------------- 49: low-signal mode: hold saves on a weak connection, count them on the Tree tab ---------------- */
  var DRAFT = { "family-archive-draft-v1": 1, "family-remnants-blank-draft-v1": 1 };
  var waiting = 0, held = [], badgeEl = null, told = false;
  var C = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  function weak() {
    if (navigator.onLine === false) return false; /* offline is handled by the page's own offline mode */
    if (!C) return false;
    return !!C.saveData || /^(slow-2g|2g)$/.test(C.effectiveType || "") || (C.downlink > 0 && C.downlink < .25) || C.rtt > 2000;
  }
  /* wrapped once the page has loaded, so this sits outside share.js's own wrapper (which swallows draft writes) */
  function countDrafts() {
    var setItem0 = Storage.prototype.setItem, removeItem0 = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (k) { if (DRAFT[k] && this === window.localStorage) { waiting++; badge(); } return setItem0.apply(this, arguments); };
    Storage.prototype.removeItem = function (k) { if (DRAFT[k] && this === window.localStorage) { waiting++; badge(); } return removeItem0.apply(this, arguments); };
  }
  if (document.readyState === "complete") countDrafts(); else window.addEventListener("load", countDrafts);
  var fetch0 = window.fetch;
  window.fetch = function (u, o) {
    var url = typeof u === "string" ? u : (u && u.url) || "";
    if (S.low && phone() && o && /post/i.test(o.method || "") && /\/api\/save(\?|$)/.test(url) && weak()) {
      if (!told) { told = true; F.toast(T("Weak signal. Your edits wait on this phone")); }
      return new Promise(function (ok, no) { held.push(function () { fetch0.call(window, u, o).then(ok, no); }); badge(); });
    }
    return fetch0.apply(window, arguments);
  };
  function release(force) {
    if (!held.length) return false;
    if (!force && S.low && weak()) return false;
    var l = held; held = []; l.forEach(function (f) { f(); }); told = false; badge(); return true;
  }
  /* "Synced" on the page's own pill means everything is saved: the count starts again */
  function watchPill() {
    var p = document.querySelector(".fr-sync"); if (!p || p.dataset.pmW) return; p.dataset.pmW = "1";
    new MutationObserver(function () { if (p.classList.contains("ok") && !held.length) { waiting = 0; badge(); } }).observe(p, { attributes: true, attributeFilter: ["class"] });
  }
  new MutationObserver(watchPill).observe($("view"), { childList: true, subtree: true });
  function badge() {
    var t = document.querySelector('.ptab [data-pt="tree"]'); if (!t) return;
    if (!badgeEl) { badgeEl = document.createElement("span"); badgeEl.className = "pm-badge"; badgeEl.setAttribute("aria-hidden", "true"); }
    if (badgeEl.parentNode !== t) t.appendChild(badgeEl);
    var n = held.length ? Math.max(waiting, held.length) : (navigator.onLine === false ? waiting : 0);
    badgeEl.hidden = !(phone() && S.low ? n > 0 : phone() && navigator.onLine === false && n > 0);
    badgeEl.textContent = n > 99 ? "99+" : String(n);
    t.setAttribute("aria-label", n && !badgeEl.hidden ? T("Tree") + ", " + n + " " + T("changes waiting") : T("Tree"));
  }
  /* tapping the Tree tab while edits are waiting saves them first */
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest('.ptab [data-pt="tree"]');
    if (t && held.length) { release(true); F.toast(T("Saving your changes…")); }
  }, true);
  window.addEventListener("online", function () { setTimeout(function () { release(false); badge(); }, 400); });
  window.addEventListener("offline", badge);
  if (C && C.addEventListener) C.addEventListener("change", function () { release(false); badge(); });
  setInterval(function () { if (held.length) release(false); }, 8000);
  new MutationObserver(badge).observe(document.body, { childList: true });
  badge();

  /* ---------------- 46: write a share link onto an NFC tag (Android Chrome) ---------------- */
  var NFC = "NDEFReader" in window && window.isSecureContext;
  function nfcWrite(url) {
    var ctl = new AbortController(), done = false;
    var n = note(T("Hold your phone to the tag"),
      '<p><span class="pm-pulse"></span>' + esc(T("Touch the back of the phone to a blank NFC sticker or tag. Anyone who taps it later opens this link.")) + "</p>",
      [[T("Cancel"), function () { done = true; ctl.abort(); }]], function () { if (!done) ctl.abort(); });
    var r = new NDEFReader();
    r.write({ records: [{ recordType: "url", data: url }] }, { signal: ctl.signal }).then(function () {
      done = true; buzz([30, 40, 30]); update(n);
      note(T("Written to the tag"), "<p>" + esc(T("Tap the tag with any phone to open the link.")) + "</p>", [[T("Done"), null, "pri"]]);
    }, function (err) {
      if (done) return; done = true; update(n);
      var perm = err && err.name === "NotAllowedError";
      note(T("Could not write to the tag"), "<p>" + esc(perm ? T("Allow NFC for this site in your browser, and check NFC is switched on.") : T("Try again, holding the phone still against the tag.")) + "</p>", [[T("Close")], [T("Try again"), function () { nfcWrite(url); }, "pri"]]);
    });
  }
  function nfcButtons() {
    if (!NFC) return;
    document.querySelectorAll(".fr-acts").forEach(function (a) {
      if (a.querySelector(".pm-nfc")) return;
      var card = a.closest(".fr-card, .fr-oldl, .fr-inv, section, div"); var inp = null, p = a;
      for (var i = 0; i < 4 && p && !inp; i++, p = p.parentNode) inp = p.querySelector && p.querySelector('input[aria-label="Link"]');
      if (!inp || !a.querySelector("button")) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "btn pm-nfc"; b.textContent = T("NFC tag");
      b.addEventListener("click", function () { nfcWrite(inp.value); });
      a.appendChild(b);
    });
  }
  if (NFC) { new MutationObserver(nfcButtons).observe(document.body, { childList: true, subtree: true }); nfcButtons(); }

  /* ---------------- 47: tilt to peek ---------------- */
  var tl = { on: false, base: null, state: 0, since: 0, last: 0, home: null };
  function enableTilt(cb) {
    var D = window.DeviceOrientationEvent;
    if (!D) { F.toast(T("This phone has no tilt sensor")); cb(false); return; }
    if (typeof D.requestPermission === "function") {
      D.requestPermission().then(function (r) { if (r !== "granted") F.toast(T("Tilt needs motion access. Allow it in Settings")); cb(r === "granted"); }, function () { cb(false); });
    } else cb(true);
  }
  function tiltSync() {
    var want = !!S.tilt && phone();
    if (want && !tl.on) { tl.on = true; tl.base = null; window.addEventListener("deviceorientation", onTilt); }
    else if (!want && tl.on) { tl.on = false; window.removeEventListener("deviceorientation", onTilt); if (tl.state) back(); }
  }
  function peekable() { return F.ui && F.ui.page === "tree" && !document.hidden && !document.querySelector(".ctx,#ptPeople,.pm-note,#kpScrim,.scrim.open,#modal.open,.fr-pm") && F.ui.sel && F.P.has(F.ui.sel); }
  function back() { if (!tl.state) return; tl.state = 0; if (tl.home && F.P.has(tl.home)) { try { F.panTo(tl.home); } catch (e) {} } tl.home = null; }
  function onTilt(e) {
    var b = e.beta; if (b == null) return;
    var now = performance.now();
    if (tl.base == null) { tl.base = b; return; }
    var d = b - tl.base;
    if (!tl.state) {
      if (Math.abs(d) < 9) tl.base += d * .02; /* settles to how the phone is held */
      if (!peekable() || now - tl.last < 700) { tl.since = 0; return; }
      if (Math.abs(d) > 20) {
        if (!tl.since) tl.since = now;
        else if (now - tl.since > 180) {
          var id = F.ui.sel, up = d < 0, list = [];
          try { list = (up ? F.parents(id) : F.children(id)) || []; } catch (x) {}
          var to = list.map(function (x) { return Array.isArray(x) ? x[0] : x; }).filter(function (x) { return F.P.has(x); })[0];
          tl.since = 0; tl.last = now;
          if (!to) { buzz(10); return; }
          tl.state = up ? -1 : 1; tl.home = id; buzz(10);
          try { F.panTo(to); } catch (x) {}
        }
      } else tl.since = 0;
    } else if (Math.abs(d) < 9 || (tl.state < 0 ? d > 6 : d < -6)) { tl.last = now; back(); }
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) back(); });
  document.addEventListener("pointerdown", function () { if (tl.state) { tl.state = 0; tl.home = null; } }, true);

  /* ---------------- 54: cast Present mode to a TV ---------------- */
  var PR = typeof window.PresentationRequest === "function";
  var cast = null;
  function startPresent() { var p = $("pmB"); if (p) p.click(); }
  function castHelp() {
    var app = !!(window.__SITE && window.__SITE.offline), C = window.Capacitor, droid = !!(C && C.isNativePlatform && C.isNativePlatform());
    var steps;
    if (droid) steps = [T("Pull down the quick settings and tap Cast or Smart View, then pick your TV.")];
    else if (app) steps = [T("Windows: press the Windows key and K, then pick your TV."), T("Mac: open Control Centre, tap Screen Mirroring and pick your TV.")];
    else steps = [T("iPhone or iPad: open Control Centre, tap Screen Mirroring and pick your TV or Apple TV."), T("Android: pull down the quick settings and tap Cast or Smart View.")];
    steps.push(T("Then tap Start Present mode below."));
    note(T("Show this on a TV"),
      "<p>" + esc(app ? T("This app can’t send straight to a TV. You can still mirror the screen:") : T("This browser can’t send straight to a TV. You can still mirror the screen:")) + "</p><ol>" + steps.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>",
      [[T("Close")], [T("Start Present mode"), startPresent, "pri"]]);
  }
  function viewUrl() {
    if (viewOnly) return Promise.resolve(location.href.split("#")[0]);
    var base = SITE.base; if (!base) return Promise.reject(new Error("none"));
    return fetch0.call(window, base + "/api/links", { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error("no"); return r.json(); }).then(function (j) { return j.view && j.view.url ? j.view.url : null; });
  }
  function makeView() {
    return fetch0.call(window, SITE.base + "/api/links", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ mode: "view" }) })
      .then(function (r) { if (!r.ok) throw new Error("no"); return r.json(); }).then(function (j) { return j.view && j.view.url ? j.view.url : null; });
  }
  function castTo(url) {
    var u = url + (url.indexOf("#") < 0 ? "#pm-cast" : "");
    var req = new PresentationRequest([u]);
    var n = note(T("Choose a screen"), "<p>" + esc(T("Pick your Chromecast or TV. It opens a view-only copy of the tree and starts Present mode.")) + "</p>", [[T("Cancel")]]);
    req.start().then(function (c) {
      update(n); cast = c;
      note(T("Casting to the TV"), "<p>" + esc(T("Present mode is running on the TV. This phone stays free.")) + "</p>", [[T("Stop casting"), function () { try { c.terminate(); } catch (x) {} cast = null; }, "pri"]]);
      c.addEventListener("terminate", function () { cast = null; });
    }, function (err) {
      update(n);
      if (err && err.name === "NotFoundError") note(T("No screen found"), "<p>" + esc(T("Check the TV is on and on the same Wi-Fi as this phone.")) + "</p>", [[T("Close")]]);
      else if (!err || err.name !== "AbortError") castHelp();
    });
  }
  function startCast() {
    if (!PR) { castHelp(); return; }
    viewUrl().then(function (u) {
      if (u) { castTo(u); return; }
      note(T("Make a view-only link for the TV?"), "<p>" + esc(T("The TV can’t sign in, so it opens a view-only link. Anyone with that link can look at the tree. You can turn it off any time in Share.")) + "</p>",
        [[T("Cancel")], [T("Make link and cast"), function () { makeView().then(function (v) { if (v) castTo(v); else castHelp(); }, function () { F.toast(T("Could not make the link")); }); }, "pri"]]);
    }, function () {
      note(T("Casting needs a view link"), "<p>" + esc(T("Only the owner of this tree can make the view-only link the TV opens.")) + "</p>", [[T("Close")], [T("Start Present mode"), startPresent, "pri"]]);
    });
  }
  /* add "Cast to TV" to the View menu (phone.js builds it each time it opens) */
  new MutationObserver(function () {
    var m = $("pvM"); if (!m || m.querySelector(".pm-cast")) return;
    var pm = m.querySelector('[data-pv="#pmB"]'); if (!pm) return;
    var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "menuitem"); b.className = "pm-cast";
    b.innerHTML = SV('<path d="M3 8V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M3 12a8 8 0 0 1 8 8M3 16a4 4 0 0 1 4 4M3 20h.01"/>') + "<span>" + esc(T("Cast to TV")) + "</span>";
    b.addEventListener("click", function (e) { e.stopPropagation(); var mm = $("pvM"); if (mm) mm.remove(); var v = $("pvB"); if (v) v.setAttribute("aria-expanded", "false"); setTimeout(startCast, 30); });
    pm.insertAdjacentElement("afterend", b);
  }).observe(document.body, { childList: true });

  /* on the TV: open straight into Present mode, any screen size */
  (function receiver() {
    var isTv = (navigator.presentation && navigator.presentation.receiver) || /(^|[#&])pm-cast\b/.test(location.hash);
    if (!isTv) return;
    var tries = 0;
    (function go() {
      var p = $("pmB");
      if (p && F.ui && F.ui.page === "tree" && $("world") && $("world").children.length) { p.click(); return; }
      if (++tries < 80) setTimeout(go, 400);
    })();
  })();

  /* ---------------- go ---------------- */
  function sync() { applyNz(); tiltSync(); badge(); }
  if (mq.addEventListener) mq.addEventListener("change", sync); else mq.addListener(sync);
  sync();
})();
