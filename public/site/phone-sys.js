/* Phone extras, part 1: system features (loaded by siteTag in src/worker.js after phone.js; styles in phone-sys.css).
 *  - edge scrub: slide a finger down the right edge of the tree to jump between generation rows
 *  - app shortcuts: /?go=add|search|today (the home-screen icon's long-press menu, see site.webmanifest) opens that thing
 *  - app badge: the number of change requests waiting, on the installed app's icon (owners only)
 *  - keep the screen awake while the tree is open (Settings > General > On this phone; Present mode always does)
 *  - swipe a toast sideways or down to dismiss it
 *  - True black (OLED) in Settings > Dark theme (the palette CSS is in the page's palCSS and worker.js)
 *  - Settings > General > On this phone: keep screen awake, app lock (applock.js)
 * Kept apart from phone.js on purpose. It reaches the tree only through window.__fr. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("view") || window.__frPhoneSys) return;
  window.__frPhoneSys = true;
  var S = window.__SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var mq = window.matchMedia("(max-width:900px)");
  var RM = window.matchMedia("(prefers-reduced-motion:reduce)");
  var html = document.documentElement;
  var KO = "family-archive-phone2";
  function opts() { try { return JSON.parse(localStorage.getItem(KO) || "{}") || {}; } catch (e) { return {}; } }
  function setOpt(k, v) { var o = opts(); o[k] = v; try { localStorage.setItem(KO, JSON.stringify(o)); } catch (e) {} }
  window.__frPhoneOpts = { get: function (k) { return opts()[k]; }, set: setOpt };
  function buzz(p) { try { if (navigator.vibrate && !RM.matches && mq.matches) navigator.vibrate(p); } catch (e) {} }
  function app() { return document.querySelector(".app"); }
  function onTree() { return F.ui && F.ui.page === "tree"; }
  function drawerOpen() { var d = $("drawer"); return !!(d && d.classList.contains("open")); }
  function anyOverlay() { var a = app(); return !!(document.querySelector(".ctx,.pt-sheet,.scrim.open,.fr-modal.open,#modal.open,.modal.open,.pm-bar") || (a && a.classList.contains("mopen")) || html.classList.contains("fr-pm") || html.classList.contains("fr-locked")); }

  /* ---------------- edge scrub through generations ---------------- */
  var bub = document.createElement("div"); bub.className = "pts-bub"; bub.hidden = true; bub.setAttribute("aria-hidden", "true");
  var hint = document.createElement("div"); hint.className = "pts-hint"; hint.setAttribute("aria-hidden", "true");
  document.body.appendChild(bub); document.body.appendChild(hint);
  var sc = null, EDGE = 22;
  function stageRect() { var s = $("stage"); return s ? s.getBoundingClientRect() : null; }
  document.addEventListener("pointerdown", function (e) {
    if (!mq.matches || e.pointerType === "mouse" || !e.isPrimary || !onTree() || anyOverlay() || drawerOpen()) return;
    var r = stageRect(); if (!r || e.clientX < r.right - EDGE || e.clientX > r.right + 4 || e.clientY < r.top || e.clientY > r.bottom) return;
    var n = F.genCount ? F.genCount() : 0; if (n < 2) return;
    sc = { n: n, cur: -1, r: r };
    e.stopPropagation(); e.preventDefault();
    html.classList.add("pts-scrub");
    move(e); buzz(8); setOpt("scrubSeen", (opts().scrubSeen || 0) + 1); hint.classList.remove("on");
  }, true);
  function move(e) {
    if (!sc) return;
    var pad = 24, f = (e.clientY - sc.r.top - pad) / Math.max(1, sc.r.height - pad * 2);
    f = Math.min(1, Math.max(0, f));
    var i = Math.round(f * (sc.n - 1));
    bub.hidden = false;
    bub.style.top = Math.min(sc.r.bottom - 30, Math.max(sc.r.top + 30, e.clientY)) + "px";
    if (i !== sc.cur) { sc.cur = i; F.genGo(i, false); buzz(5); bub.innerHTML = "<small>" + esc(T("Generation")) + "</small><b>" + (i + 1) + "</b><span>/ " + sc.n + "</span>"; }
  }
  document.addEventListener("pointermove", function (e) { if (sc) { e.preventDefault(); e.stopPropagation(); move(e); } }, true);
  function end(e) { if (!sc) return; sc = null; bub.hidden = true; html.classList.remove("pts-scrub"); if (e) { e.stopPropagation(); } }
  document.addEventListener("pointerup", end, true);
  document.addEventListener("pointercancel", end, true);
  document.addEventListener("click", function (e) { if (html.classList.contains("pts-scrub")) e.stopPropagation(); }, true);
  /* the first few times: a little handle on the right edge so the gesture can be found */
  function paintHint() {
    var show = mq.matches && onTree() && !anyOverlay() && !drawerOpen() && (opts().scrubSeen || 0) < 3 && F.genCount && F.genCount() > 1;
    hint.classList.toggle("on", !!show);
    if (show) { var r = stageRect(); if (r) hint.style.top = (r.top + r.height / 2) + "px"; }
  }
  setInterval(paintHint, 1500); setTimeout(paintHint, 800);

  /* ---------------- app shortcuts (?go=add|search|today) ---------------- */
  function runGo(go) {
    if (go === "search") { if (window.__frPalette) window.__frPalette.open(); else if ($("mFind")) $("mFind").click(); }
    else if (go === "today") { var o = document.querySelector(".otdk"); if (o) o.click(); else if (window.__frPalette) window.__frPalette.open(); }
    else if (go === "add") {
      if (S.mode === "view") return;
      var b = document.querySelector('.ptab [data-pt="add"]');
      if (b && !b.hidden && b.offsetParent) b.click();
      else { var id = F.ui.sel && F.P.has(F.ui.sel) ? F.ui.sel : F.ui.root, r = stageRect(); if (id && r) { F.showCtx(id, r.left + 40, r.top + 60); var w = $("ctx") && $("ctx").querySelector(".ctxsubw"); if (w) F.ctxSub(w, true, false); } }
    }
  }
  (function () {
    var go = new URLSearchParams(location.search).get("go");
    if (!/^(add|search|today)$/.test(go || "")) return;
    try { var u = new URL(location.href); u.searchParams.delete("go"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); } catch (e) {}
    var n = 0, t = setInterval(function () {
      n++;
      var ready = F.ui && F.ui.root && F.P.has(F.ui.root) && (go !== "add" || document.querySelector('.ptab [data-pt="add"]') || !mq.matches);
      if (ready && !html.classList.contains("fr-locked")) { clearInterval(t); setTimeout(function () { runGo(go); }, 350); }
      else if (n > 40) clearInterval(t);
    }, 150);
  })();

  /* ---------------- app badge: change requests waiting ---------------- */
  var canBadge = !!(navigator.setAppBadge && navigator.clearAppBadge);
  function badge(n) { if (!canBadge) return; try { (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(function () {}); } catch (e) {} }
  function countWaiting() {
    if (!canBadge || !S.base || S.mode === "view" || S.mode === "local") return;
    fetch(S.base + "/api/requests", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !Array.isArray(j.requests)) return;
      badge(j.requests.filter(function (q) { return q.status === "open"; }).length);
    }).catch(function () {});
  }
  if (canBadge && (S.mode === "owner" || S.coOwner || S.role === "owner")) {
    countWaiting();
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") countWaiting(); });
    var rq = document.querySelector(".fr-rqct");
    var mo = new MutationObserver(function () { var n = document.querySelector(".fr-rqct"); if (n) badge(+n.textContent || 0); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ---------------- keep the screen awake ---------------- */
  var wl = null;
  function wake() {
    if (!navigator.wakeLock) return;
    var want = !!opts().wake && document.visibilityState === "visible";
    if (want && !wl) {
      wl = true;
      navigator.wakeLock.request("screen").then(function (l) { wl = l; l.addEventListener("release", function () { if (wl === l) wl = null; }); if (!opts().wake) { l.release(); } }, function () { wl = null; });
    } else if (!want && wl && wl !== true) { var l = wl; wl = null; try { l.release(); } catch (e) {} }
  }
  document.addEventListener("visibilitychange", wake); wake();

  /* ---------------- swipe a toast away ---------------- */
  var tt = $("toast"), td = null;
  if (tt) {
    tt.addEventListener("pointerdown", function (e) {
      if (!tt.classList.contains("show") || e.target.closest("button") || (e.pointerType === "mouse" && e.button)) return;
      td = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: false, id: e.pointerId };
    });
    tt.addEventListener("pointermove", function (e) {
      if (!td || e.pointerId !== td.id) return;
      td.dx = e.clientX - td.x; td.dy = e.clientY - td.y;
      if (!td.on && Math.hypot(td.dx, td.dy) > 8) { td.on = true; try { tt.setPointerCapture(e.pointerId); } catch (x) {} tt.style.transition = "none"; }
      if (td.on) {
        var dy = Math.max(0, td.dy);
        tt.style.transform = "translate(calc(-50% + " + td.dx + "px)," + dy + "px)";
        tt.style.opacity = String(Math.max(0.15, 1 - (Math.abs(td.dx) + dy) / 260));
      }
    });
    var tEnd = function (e) {
      if (!td || (e && e.pointerId !== td.id)) return; var d = td; td = null;
      if (!d.on) return;
      var gone = Math.abs(d.dx) > 70 || d.dy > 36;
      tt.style.transition = RM.matches ? "none" : "transform .18s ease-out,opacity .18s";
      if (gone) {
        buzz(6);
        tt.style.transform = "translate(calc(-50% + " + (d.dx > 0 ? 1 : d.dx < 0 ? -1 : 0) * 420 + "px)," + (Math.abs(d.dx) > 70 ? 0 : 140) + "px)"; tt.style.opacity = "0";
        setTimeout(function () { tt.classList.remove("show"); tt.style.transition = tt.style.transform = tt.style.opacity = ""; }, RM.matches ? 0 : 190);
      } else { tt.style.transform = ""; tt.style.opacity = ""; setTimeout(function () { tt.style.transition = ""; }, 200); }
    };
    tt.addEventListener("pointerup", tEnd); tt.addEventListener("pointercancel", tEnd);
  }

  /* ---------------- True black (OLED) in the dark theme picker ---------------- */
  function addOled() {
    var g = document.querySelector('.thg[aria-label="Dark theme"]'); if (!g || g.querySelector('[data-pal="d:oled"]')) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "thb"; b.dataset.pal = "d:oled";
    var on = false; try { on = localStorage.getItem("family-archive-dark") === "oled"; } catch (e) {}
    b.setAttribute("aria-pressed", String(on));
    b.innerHTML = '<span class="sw" style="background:#000000;border-color:#555043"><i style="background:#0c0c0c"></i><i style="background:#7fb896"></i><i style="background:#9fb8de"></i><i style="background:#ddab6b"></i></span><span>True black (OLED)</span>';
    g.appendChild(b);
    if (window.__i18n && window.__i18n.apply) { try { window.__i18n.apply(b); } catch (e) {} }
  }
  addOled();

  /* ---------------- Settings > General > On this phone ---------------- */
  function lockRow() {
    var L = window.__frLock; if (!L) return "";
    var on = L.on;
    return '<div class="stp"><div>' + esc(T("App lock")) + "<small>" + esc(on ? (L.bio ? T("On: passcode, with Face ID or fingerprint.") : T("On: passcode.")) : T("Ask for a passcode when the app opens or comes back after you’ve been away. It stays on this phone.")) + "</small></div>"
      + '<span class="pts-btns">' + (on ? '<button class="btn pts-bt" type="button" data-ptlk="change">' + esc(T("Change")) + '</button><button class="btn pts-bt" type="button" data-ptlk="off">' + esc(T("Turn off")) + "</button>" : '<button class="btn pts-bt" type="button" data-ptlk="set">' + esc(T("Set up")) + "</button>") + "</span></div>";
  }
  function paintSet() {
    var sec = $("ptSet"); if (!sec) return;
    var wakeOK = !!navigator.wakeLock;
    sec.innerHTML = '<div style="font-size:12.5px;color:var(--mute);margin:18px 0 4px">' + esc(T("On this phone")) + "</div>"
      + (wakeOK ? '<label class="stp" style="cursor:pointer"><div>' + esc(T("Keep the screen awake")) + "<small>" + esc(T("While the tree is open, so it doesn’t go dark on the table. Present mode always does this.")) + '</small></div><input type="checkbox" id="ptWake" style="width:20px;height:20px;accent-color:var(--fern);cursor:pointer"' + (opts().wake ? " checked" : "") + "></label>" : "")
      + lockRow()
      + (window.__frPhoneMedia && window.__frPhoneMedia.settingsHTML ? window.__frPhoneMedia.settingsHTML() : "");
  }
  function mountSet() {
    var gen = $("setp-gen"); if (!gen || $("ptSet")) return;
    var sec = document.createElement("section"); sec.id = "ptSet"; sec.className = "pt-set";
    gen.insertBefore(sec, gen.firstChild); paintSet();
  }
  mountSet();
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "ptWake") { setOpt("wake", e.target.checked); wake(); } });
  document.addEventListener("fr-phone-set", paintSet);

  /* ---- app lock dialogs ---- */
  function lockDialog(mode) {
    var L = window.__frLock; if (!L) return;
    var needCur = L.on, h = "<h2>" + esc(T("App lock")) + "</h2>";
    h += '<form class="ed pts-lk" data-own="1" id="ptLkF" data-mode="' + mode + '" autocomplete="off" onsubmit="return false">';
    var pw = function (n, lab) { return '<div class="pts-f"><label for="ptLk' + n + '">' + esc(lab) + '</label><input type="text" class="pts-pin" id="ptLk' + n + '" name="' + n + '" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" autocapitalize="off" data-pt-f="1"></div>'; };
    if (needCur) h += pw("c", T("Your current passcode"));
    if (mode !== "off") {
      h += pw("a", T("New passcode (4 to 6 digits)")) + pw("b", T("Type it again"));
      h += '<div class="pts-f"><label for="ptLkt">' + esc(T("Lock the app")) + '</label><select id="ptLkt" name="t"><option value="0">' + esc(T("Every time it opens")) + '</option><option value="60"' + (L.after === 60 || !L.on ? " selected" : "") + ">" + esc(T("After 1 minute away")) + '</option><option value="300"' + (L.after === 300 ? " selected" : "") + ">" + esc(T("After 5 minutes away")) + '</option><option value="900"' + (L.after === 900 ? " selected" : "") + ">" + esc(T("After 15 minutes away")) + "</option></select></div>";
      h += '<label class="stp" id="ptLkBio" hidden style="cursor:pointer"><div>' + esc(T("Also unlock with Face ID or fingerprint")) + '</div><input type="checkbox" name="bio" style="width:20px;height:20px;accent-color:var(--fern)"' + (L.bio ? " checked" : "") + "></label>";
    }
    h += '<p class="pts-err" id="ptLkE" role="alert"></p><div class="acts"><button class="btn pri" type="submit" data-ptlk="go">' + esc(mode === "off" ? T("Turn off") : T("Turn on")) + '</button><button class="btn" type="button" data-ptlk="cancel">' + esc(T("Cancel")) + "</button></div></form>";
    if (F.closeSettings) F.closeSettings();
    F.openG(h);
    L.canBio().then(function (ok) { var b = $("ptLkBio"); if (b && ok) b.hidden = false; });
    setTimeout(function () { var f = document.querySelector("#ptLkF input"); if (f) f.focus(); }, 60);
  }
  function done() { F.closeG(); paintSet(); if (F.openSettings) F.openSettings("gen"); }
  function lockErr(t) { var e = $("ptLkE"); if (e) e.textContent = t; }
  async function lockSubmit(f) {
    var L = window.__frLock, v = Object.fromEntries(new FormData(f)), mode = f.dataset.mode;
    if (L.on && !(await L.verify(v.c || ""))) return lockErr(T("That isn’t the passcode."));
    if (mode === "off") { L.off(); done(); F.toast(T("App lock is off")); return; }
    if (!/^\d{4,6}$/.test(v.a || "")) return lockErr(T("Use 4 to 6 digits."));
    if (v.a !== v.b) return lockErr(T("The two passcodes don’t match."));
    try { await L.setup(v.a, { after: +v.t, bio: !!v.bio }); }
    catch (e) { if (v.bio && e && e.name !== "TypeError") { try { await L.setup(v.a, { after: +v.t, bio: false }); done(); F.toast(T("App lock is on")); return; } catch (x) {} } return lockErr(T("The lock couldn’t be set up on this phone.")); }
    done(); F.toast(T("App lock is on"));
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-ptlk]"); if (!b) return;
    var k = b.dataset.ptlk;
    if (k === "set" || k === "change") lockDialog("set"); else if (k === "off") lockDialog("off"); else if (k === "cancel") done();
  });
  document.addEventListener("submit", function (e) { if (e.target && e.target.id === "ptLkF") { e.preventDefault(); lockSubmit(e.target); } });
})();
