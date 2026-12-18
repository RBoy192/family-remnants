/* App lock for familyremnants.com tree pages (loaded in the head by siteTag in src/worker.js, before the page paints).
 * A passcode (4 to 6 digits) and, if the phone has it, Face ID / fingerprint, that cover the tree when the page opens
 * or comes back after being away. It lives only on this device (localStorage "family-archive-lock"): the passcode is
 * kept as a salted PBKDF2 hash, nothing is sent anywhere, and the tree itself is not encrypted. It keeps a borrowed
 * or lost phone from opening the family's tree; signing in is still the real lock on the account.
 * Biometrics use a WebAuthn platform authenticator on this device; the answer is only checked here, so it is a
 * convenience on top of the passcode, never a replacement.
 * "Forgot your passcode?" signs this device out (and removes the lock), so the tree stays behind the log-in page.
 * Settings > General > App lock (phone-sys.js) sets it up through window.__frLock. */
(function () {
  "use strict";
  var K = "family-archive-lock", KT = "family-archive-lock-t";
  var html = document.documentElement;
  var cfg = null;
  try { cfg = JSON.parse(localStorage.getItem(K) || "null"); } catch (e) {}
  if (cfg && !(cfg.h && cfg.s)) cfg = null;
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var enc = new TextEncoder();
  function b64(buf) { var a = new Uint8Array(buf), s = ""; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  async function hash(pin, salt, it) {
    var k = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
    return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: it }, k, 256));
  }
  function save(c) { cfg = c; try { if (c) localStorage.setItem(K, JSON.stringify(c)); else { localStorage.removeItem(K); localStorage.removeItem(KT); } } catch (e) {} }
  function touch() { try { localStorage.setItem(KT, String(Date.now())); } catch (e) {} }
  function away() { var t = 0; try { t = +localStorage.getItem(KT) || 0; } catch (e) {} return Date.now() - t; }
  function after() { return cfg && cfg.after != null ? cfg.after * 1000 : 60000; }

  /* hide the page the moment it starts, before the overlay exists */
  var style = document.createElement("style");
  style.textContent = "html.fr-locked body>*:not(#frLock){visibility:hidden!important}html.fr-locked{overflow:hidden}"
    + "#frLock{position:fixed;inset:0;z-index:2147483000;background:var(--bg,#fff);color:var(--ink,#1f2328);display:flex;align-items:center;justify-content:center;font:16px/1.5 Inter,system-ui,sans-serif;padding:20px;box-sizing:border-box;overflow:auto}"
    + "#frLock .lk{width:min(340px,100%);text-align:center}#frLock img{width:64px;height:64px;border-radius:14px}"
    + "#frLock h1{font:600 24px/1.2 'Source Serif 4',Georgia,serif;margin:14px 0 4px}#frLock p{margin:0 0 14px;color:var(--mute,#5b636e);font-size:14px}"
    + "#frLock .dots{display:flex;justify-content:center;gap:12px;height:18px;margin:6px 0 18px}#frLock .dots i{width:14px;height:14px;border-radius:50%;border:2px solid var(--fern,#2f5a46);box-sizing:border-box}#frLock .dots i.on{background:var(--fern,#2f5a46)}"
    + "#frLock .pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 auto;max-width:280px}"
    + "#frLock .pad button,#frLock .lnk{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}"
    + "#frLock .pad button{height:64px;border-radius:50%;width:64px;justify-self:center;border:1px solid var(--line,#d6d9dd);background:var(--card,#fff);color:var(--ink,#1f2328);font-size:24px;font-weight:500}"
    + "#frLock .pad button:active{background:var(--sel,#e8efe9)}#frLock .pad .ok{background:var(--fern,#2f5a46);color:var(--fernink,#fff);border-color:transparent;font-size:18px}"
    + "#frLock .lnk{display:inline-block;margin-top:16px;border:0;background:none;color:var(--fern,#2f5a46);font-weight:600;font-size:15px;padding:10px;min-height:44px}"
    + "#frLock .err{color:#b3261e;min-height:20px;margin:-8px 0 10px;font-size:14px}html.th-dark #frLock .err,html[data-theme=dark] #frLock .err{color:#f2b8b5}"
    + "#frLock .shake{animation:frShake .35s}@keyframes frShake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}@media(prefers-reduced-motion:reduce){#frLock .shake{animation:none}}";
  (document.head || html).appendChild(style);

  var ov = null, pin = "", tries = 0, wait = 0, locking = false;
  function lockNow() {
    if (!cfg) return;
    /* already locked: make sure the pad is really on screen (an app that was minimised can come back with the
       cover still hiding the page but the pad gone, which showed as a blank page) */
    if (locking) { if (!ov || !ov.isConnected) { ov = null; if (document.body) draw(); } return; }
    locking = true; html.classList.add("fr-locked"); pin = "";
    if (document.body) draw(); else document.addEventListener("DOMContentLoaded", draw, { once: true });
  }
  function unlock() {
    locking = false; html.classList.remove("fr-locked"); touch();
    if (ov) { ov.remove(); ov = null; }
    try { document.dispatchEvent(new CustomEvent("fr-unlocked")); } catch (e) {}
  }
  function draw() {
    if (!locking || ov) return;
    ov = document.createElement("div"); ov.id = "frLock"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", T("Locked"));
    var keys = "";
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (n) { keys += '<button type="button" data-k="' + n + '" aria-label="' + n + '">' + n + "</button>"; });
    keys += '<button type="button" data-k="back" aria-label="' + T("Delete") + '">⌫</button><button type="button" data-k="0" aria-label="0">0</button><button type="button" class="ok" data-k="ok" aria-label="' + T("Unlock") + '">✓</button>';
    ov.innerHTML = '<div class="lk"><img src="/icon-192.png" alt="" width="64" height="64"><h1>' + T("Locked") + "</h1><p>" + T("Enter your passcode to open the family tree.") + '</p><div class="dots" id="lkD" aria-hidden="true"></div><div class="err" id="lkE" role="alert"></div><div class="pad">' + keys + "</div>"
      + (cfg.bio ? '<button type="button" class="lnk" data-k="bio">' + T("Use Face ID or fingerprint") + "</button><br>" : "") + '<button type="button" class="lnk" data-k="forgot">' + T("Forgot your passcode?") + "</button></div>";
    document.body.appendChild(ov);
    ov.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-k]"); if (!b) return; var k = b.dataset.k;
      if (k === "back") { pin = pin.slice(0, -1); dots(); }
      else if (k === "ok") try_();
      else if (k === "bio") bio();
      else if (k === "forgot") forgot();
      else if (pin.length < 6) { pin += k; dots(); if (pin.length === (cfg.len || 0)) try_(); }
    });
    ov.addEventListener("keydown", function (e) { if (/^\d$/.test(e.key) && pin.length < 6) { pin += e.key; dots(); if (pin.length === (cfg.len || 0)) try_(); } else if (e.key === "Backspace") { pin = pin.slice(0, -1); dots(); } else if (e.key === "Enter") try_(); });
    dots();
    if (cfg.bio) setTimeout(bio, 250);
  }
  function dots() {
    var d = document.getElementById("lkD"); if (!d) return;
    var n = Math.max(cfg.len || 4, pin.length), h = "";
    for (var i = 0; i < n; i++) h += "<i" + (i < pin.length ? ' class="on"' : "") + "></i>";
    d.innerHTML = h;
  }
  function msg(t) { var e = document.getElementById("lkE"); if (e) e.textContent = t || ""; }
  async function check(p) { try { return (await hash(p, unb64(cfg.s), cfg.it || 150000)) === cfg.h; } catch (e) { return false; } }
  async function try_() {
    if (pin.length < 4 || Date.now() < wait) { if (Date.now() < wait) msg(T("Too many tries. Wait a moment.")); return; }
    var p = pin; pin = ""; dots();
    if (await check(p)) { tries = 0; msg(""); unlock(); return; }
    tries++; var l = ov && ov.querySelector(".dots");
    if (l) { l.classList.remove("shake"); void l.offsetWidth; l.classList.add("shake"); }
    try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch (e) {}
    if (tries >= 5) { wait = Date.now() + Math.min(300000, 15000 * Math.pow(2, tries - 5)); msg(T("Too many tries. Wait a moment.")); } else msg(T("That isn’t the passcode."));
  }
  async function bio() {
    if (!cfg || !cfg.bio || !navigator.credentials) return;
    try {
      await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, allowCredentials: [{ type: "public-key", id: unb64(cfg.bio), transports: ["internal"] }], userVerification: "required", timeout: 60000 } });
      unlock();
    } catch (e) { /* cancelled: the passcode pad is still there */ }
  }
  async function forgot() {
    var b = document.getElementById("lkF");
    if (!b) {
      var m = document.createElement("div"); m.id = "lkF"; m.className = "lk-forgot";
      m.innerHTML = "<p>" + T("To remove the lock, this device signs out. You sign in again with your password.") + '</p><button type="button" class="lnk" id="lkFy">' + T("Sign out and remove the lock") + "</button>";
      ov.querySelector(".lk").appendChild(m);
      document.getElementById("lkFy").addEventListener("click", async function () {
        save(null);
        try { ["fr-pages-v1", "fr-static-v1"].forEach(function (k) { caches.delete(k); }); await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); } catch (e) {}
        location.href = "/";
      });
    }
  }

  /* lock again after being away (or when the page opens after being away) */
  function check0() { if (cfg && away() >= after()) lockNow(); }
  if (cfg) { if (away() >= after()) { locking = false; lockNow(); } else touch(); }
  document.addEventListener("visibilitychange", function () {
    if (!cfg) return;
    if (document.visibilityState === "hidden") touch(); else check0();
  });
  window.addEventListener("pagehide", function () { if (cfg) touch(); });
  /* never leave the page hidden without a pad: restore from the back/forward cache, or a lost lock, can't blank it */
  function heal() {
    if (!cfg) { if (html.classList.contains("fr-locked")) { html.classList.remove("fr-locked"); locking = false; } return; }
    if (document.visibilityState !== "visible") return;
    if (locking) lockNow();
    else if (html.classList.contains("fr-locked")) { html.classList.remove("fr-locked"); }
  }
  window.addEventListener("pageshow", heal);
  window.addEventListener("focus", heal);
  setInterval(heal, 2000);
  setInterval(function () { if (cfg && !locking && document.visibilityState === "visible") touch(); }, 10000);

  window.__frLock = {
    get on() { return !!cfg; },
    get bio() { return !!(cfg && cfg.bio); },
    get after() { return cfg && cfg.after != null ? cfg.after : 60; },
    canBio: async function () { try { return !!(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; } },
    verify: function (p) { return cfg ? check(p) : Promise.resolve(true); },
    setup: async function (p, o) {
      o = o || {}; if (!/^\d{4,6}$/.test(p)) throw new Error("pin");
      var salt = crypto.getRandomValues(new Uint8Array(16)), it = 150000;
      var c = { h: await hash(p, salt, it), s: b64(salt), it: it, len: p.length, after: o.after != null ? o.after : 60, bio: "" };
      if (o.bio) {
        var cr = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: "Family Remnants", id: location.hostname }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "this-device", displayName: "This device" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, timeout: 60000, attestation: "none" } });
        c.bio = b64(cr.rawId);
      }
      save(c); touch();
    },
    setAfter: function (s) { if (cfg) { cfg.after = s; save(cfg); } },
    off: function () { save(null); locking = false; html.classList.remove("fr-locked"); if (ov) { ov.remove(); ov = null; } },
    lock: lockNow
  };
})();
