// Passphrase lock (worker: lockGate, lockTree, saveLocked; UI: share.js fillLock).
// A locked tree is kept on the site only as scrambled text, made in this browser with AES-GCM (256-bit key from the
// passphrase through PBKDF2-SHA256, 600,000 rounds). The passphrase and key never leave the browser. This file does three jobs:
//  1. the unlock page (window.__LOCKGATE): asks for the passphrase, opens the tree, then loads the real tree page and
//     writes the opened tree into it (document.write), so the tree page itself needs no changes;
//  2. the helpers share.js uses on a locked tree's page (window.__frPass): scramble before every save, open every update;
//  3. for a locked tree's page, a fetch wrapper that opens earlier versions (History) and refuses file uploads.
// The key lives in this tab's sessionStorage ("fr-lock:<tree address>") until the tab closes or Lock now is pressed.
(function () {
  "use strict";
  var G = window.__LOCKGATE, S = window.__SITE || {};
  var sub = window.crypto && window.crypto.subtle, te = new TextEncoder(), td = new TextDecoder();
  var ITER = 600000;

  function b64(buf) { var u = new Uint8Array(buf), s = "", i; for (i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  function unb64(t) { var s = atob(t), u = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function skey(base) { return "fr-lock:" + base; }
  function fail(code) { var e = new Error(code); e.code = code; return e; }

  async function derive(pass, salt, iter) {
    var km = await sub.importKey("raw", te.encode(String(pass).normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
    return sub.deriveKey({ name: "PBKDF2", salt: salt, iterations: iter, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }
  async function openWith(key, env) {
    try { return td.decode(await sub.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, key, unb64(env.ct))); }
    catch (e) { throw fail("wrong_passphrase"); }
  }
  async function sealWith(k, text) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var ct = await sub.encrypt({ name: "AES-GCM", iv: iv }, k.key, te.encode(text));
    return { enc: 1, iter: k.iter, salt: k.salt, iv: b64(iv), ct: b64(ct) };
  }
  async function keep(base, k) {
    var raw = await sub.exportKey("raw", k.key);
    try { sessionStorage.setItem(skey(base), JSON.stringify({ salt: k.salt, iter: k.iter, k: b64(raw) })); } catch (e) {}
  }
  async function recall(base) {
    try {
      var d = JSON.parse(sessionStorage.getItem(skey(base)) || "null");
      if (!d || !d.k || !d.salt) return null;
      return { salt: d.salt, iter: d.iter, key: await sub.importKey("raw", unb64(d.k), { name: "AES-GCM" }, true, ["encrypt", "decrypt"]) };
    } catch (e) { return null; }
  }

  // ---- 2. helpers for the tree page ----
  var cur = null, ready = null;
  var L = window.__frPass = {
    can: !!sub, iter: ITER, locked: !!S.locked,
    // a new key from a new passphrase (new random salt)
    make: async function (pass) { var salt = crypto.getRandomValues(new Uint8Array(16)); return { key: await derive(pass, salt, ITER), salt: b64(salt), iter: ITER }; },
    sealWith: sealWith,
    // this page works with this key from now on (and so does the next reload in this tab)
    adopt: async function (k) { cur = k; ready = Promise.resolve(k); await keep(S.base, k); },
    seal: async function (text) { var k = await ready; return sealWith(k, text); },
    openText: async function (envText) {
      var k = await ready, env = typeof envText === "string" ? JSON.parse(envText) : envText;
      if (env.salt !== k.salt) { location.reload(); throw fail("passphrase_changed"); } // changed from another tab: ask again
      return openWith(k.key, env);
    },
    forget: function () { try { sessionStorage.removeItem(skey(S.base)); } catch (e) {} },
  };
  if (S.locked && !G) {
    ready = recall(S.base).then(function (k) { if (!k) { location.reload(); return new Promise(function () {}); } cur = k; return k; });
    var of = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      var u = typeof input === "string" ? input : (input && input.url) || "", m = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (m === "GET" && /\/api\/versions\/\d+(\?|$)/.test(u)) { // History: earlier versions are scrambled too
        var r = await of(input, init);
        if (!r.ok) return r;
        var j = await r.json();
        if (j && j.data && j.data.enc) { try { j.data = JSON.parse(await L.openText(j.data)); } catch (e) { j.data = null; } }
        return new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (m === "POST" && /\/api\/files(\?|$)/.test(u)) { // attached files are stored readable, so a locked tree takes none
        if (window.__fr && window.__fr.toast) window.__fr.toast("Photos and files can't be attached while the tree is locked.");
        return new Response(JSON.stringify({ error: "locked" }), { status: 403, headers: { "content-type": "application/json" } });
      }
      return of(input, init);
    };
  }

  // ---- 1. the unlock page ----
  if (!G) return;
  var form = document.getElementById("f"), pp = document.getElementById("pp"), err = document.getElementById("err"), go = document.getElementById("go");
  var envEl = document.getElementById("fr-env"), env = null;
  try { env = JSON.parse(envEl.textContent); } catch (e) {}
  function say(t) { if (err) err.textContent = t || ""; }
  if (!sub || !env) { say(!sub ? "This browser can't open a locked tree here. Open the site on https in a current browser." : "This tree's lock data is damaged."); if (go) go.disabled = true; return; }

  async function enter(k, plain) {
    JSON.parse(plain); // a real tree
    var r = await fetch(G.base + "?frpage=1", { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) throw fail("page");
    var html = await r.text();
    var v = html.match(/window\.__SITE=\{[^\n]*?"version":(\d+)/);
    if (!v || Number(v[1]) !== G.version) { location.reload(); return; } // saved from elsewhere in between: start again with the newest
    await keep(G.base, k);
    var safe = plain.replace(/</g, "\\u003c");
    html = html.replace(/(<script type="application\/json" id="family-data">)[\s\S]*?(<\/script>)/, function (m, a, b) { return a + safe + b; });
    window.__LOCKGATE = null; // the page that replaces this one is not the unlock page
    document.open(); document.write(html); document.close();
  }
  (async function () { // this tab already knows the key
    var k = await recall(G.base);
    if (!k || k.salt !== env.salt) return;
    try { await enter(k, await openWith(k.key, env)); } catch (e) { L.forget(); }
  })();
  form.addEventListener("submit", async function (e) {
    e.preventDefault(); say("");
    if (!pp.value) { say("Type the passphrase."); return; }
    go.disabled = true; var was = go.textContent; go.textContent = "Opening…";
    try {
      var k = { salt: env.salt, iter: env.iter, key: await derive(pp.value, unb64(env.salt), env.iter) };
      await enter(k, await openWith(k.key, env));
    } catch (x) {
      say(x.code === "wrong_passphrase" ? "That passphrase isn't right." : "That didn't work. Try again.");
      go.disabled = false; go.textContent = was; pp.select();
    }
  });
})();
