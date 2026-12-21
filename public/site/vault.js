// Vault trees: end-to-end encrypted (worker: vaultGate, vaultSave, vaultTree; panel UI: share.js fillVault).
// The tree is scrambled in this browser with a random 256-bit key (AES-GCM). The site stores only the scrambled tree and that
// key wrapped twice: once by the passphrase and once by the recovery key (PBKDF2-SHA256, 600,000 rounds). The passphrase, the
// recovery key and the tree key never leave the browser. A share link carries the tree key after its "#", which browsers
// never send to a server. This file does three jobs:
//  1. the unlock page (window.__VAULTGATE): gets the key (passphrase, recovery key, or the link's "#k="), opens the tree, then loads
//     the real tree page and writes the opened tree into it (document.write), so the tree page itself needs no changes;
//  2. the helpers share.js uses on a Vault tree's page (window.__frVault): scramble before every save, open every update;
//  3. on a Vault tree's page, a fetch wrapper that opens earlier versions (History) and refuses file uploads.
// The tree key lives in this tab's sessionStorage ("fr-vault:<tree address>") until the tab closes or Lock now is pressed.
(function () {
  "use strict";
  var G = window.__VAULTGATE, S = window.__SITE || {};
  var sub = window.crypto && window.crypto.subtle, te = new TextEncoder(), td = new TextDecoder();
  var ITER = 600000;

  function b64(buf) { var u = new Uint8Array(buf), s = "", i; for (i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  function unb64(t) { var s = atob(t), u = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function b64u(buf) { return b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64u(t) { t = String(t).replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return unb64(t); }
  function skey(base) { return "fr-vault:" + base; }
  function fail(code) { var e = new Error(code); e.code = code; return e; }

  // ---- keys ----
  function newTreeKey() { return sub.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]); }
  function keyFromRaw(raw) { return sub.importKey("raw", raw, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]); }
  async function kek(secret, salt, iter) {
    var km = await sub.importKey("raw", te.encode(String(secret).normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
    return sub.deriveKey({ name: "PBKDF2", salt: salt, iterations: iter, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function wrapRaw(k, raw) { var iv = crypto.getRandomValues(new Uint8Array(12)); var ct = await sub.encrypt({ name: "AES-GCM", iv: iv }, k, raw); return { iv: b64(iv), ct: b64(ct) }; }
  async function unwrapRaw(k, w) { try { return await sub.decrypt({ name: "AES-GCM", iv: unb64(w.iv) }, k, unb64(w.ct)); } catch (e) { throw fail("wrong_secret"); } }
  // the recovery key: 160 random bits as 8 groups of 4 letters and digits
  var ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols, no 0/O/1/I
  function newRecovery() {
    var u = crypto.getRandomValues(new Uint8Array(32)), s = "", i; // 32 symbols x 5 bits = 160 bits
    for (i = 0; i < 32; i++) s += ALPHA[u[i] & 31];
    return s.match(/.{4}/g).join("-");
  }
  function cleanRecovery(t) { return String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "").replace(/I/g, ""); }
  // the wrapped keys the site stores for a tree key: by passphrase and by recovery key
  async function makeKeys(pass, recovery, treeKey) {
    var raw = await sub.exportKey("raw", treeKey), s1 = crypto.getRandomValues(new Uint8Array(16)), s2 = crypto.getRandomValues(new Uint8Array(16));
    var p = await wrapRaw(await kek(pass, s1, ITER), raw);
    var r = await wrapRaw(await kek(cleanRecovery(recovery), s2, ITER), raw); r.salt = b64(s2);
    return { iter: ITER, salt: b64(s1), p: p, r: r };
  }
  async function keyFromPass(keys, pass) { return keyFromRaw(await unwrapRaw(await kek(pass, unb64(keys.salt), keys.iter), keys.p)); }
  async function keyFromRecovery(keys, rec) { return keyFromRaw(await unwrapRaw(await kek(cleanRecovery(rec), unb64(keys.r.salt), keys.iter), keys.r)); }

  // ---- the scrambled tree ----
  async function seal(k, text) { var iv = crypto.getRandomValues(new Uint8Array(12)); var ct = await sub.encrypt({ name: "AES-GCM", iv: iv }, k, te.encode(text)); return { iv: b64(iv), ct: b64(ct) }; }
  async function open(k, env) {
    try { return td.decode(await sub.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, k, unb64(env.ct))); }
    catch (e) { throw fail("wrong_secret"); }
  }
  async function keep(base, k) { try { sessionStorage.setItem(skey(base), b64(await sub.exportKey("raw", k))); } catch (e) {} }
  async function recall(base) { try { var t = sessionStorage.getItem(skey(base)); return t ? await keyFromRaw(unb64(t)) : null; } catch (e) { return null; } }

  // ---- 2. helpers for the tree page ----
  var ready = null;
  var V = window.__frVault = {
    can: !!sub, iter: ITER, on: !!S.vault,
    newTreeKey: newTreeKey, makeKeys: makeKeys, newRecovery: newRecovery, seal: null, // seal/open need the page's key
    sealWith: seal, openWith: open,
    // this page works with this key from now on (and so does the next reload in this tab)
    adopt: async function (k) { ready = Promise.resolve(k); await keep(S.base, k); },
    seal2: async function (text) { var k = await ready; return seal(k, text); },
    openText: async function (env) { var k = await ready; return open(k, typeof env === "string" ? JSON.parse(env) : env); },
    // the key as it goes in a share link's address, after the "#"
    linkKey: async function () { var k = await ready; return b64u(await sub.exportKey("raw", k)); },
    treeKey: function () { return ready; },
    forget: function () { try { sessionStorage.removeItem(skey(S.base)); } catch (e) {} },
  };
  V.seal = V.seal2;
  if (S.vault && !G) {
    ready = recall(S.base).then(function (k) { if (!k) { location.reload(); return new Promise(function () {}); } return k; });
    var of = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      var u = typeof input === "string" ? input : (input && input.url) || "", m = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (m === "GET" && /\/api\/versions\/\d+(\?|$)/.test(u)) { // History: earlier versions are scrambled too
        var r = await of(input, init);
        if (!r.ok) return r;
        var j = await r.json();
        if (j && j.data && j.data.vault) { try { j.data = JSON.parse(await V.openText(j.data)); } catch (e) { j.data = null; } }
        return new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (m === "POST" && /\/api\/files(\?|$)/.test(u)) { // files would be stored readable, so a Vault tree takes none
        if (window.__fr && window.__fr.toast) window.__fr.toast("Photos and files can't be attached to a Vault tree.");
        return new Response(JSON.stringify({ error: "Photos and files can't be attached to a Vault tree." }), { status: 403, headers: { "content-type": "application/json" } });
      }
      return of(input, init);
    };
  }

  // ---- 1. the unlock page ----
  if (!G) return;
  var form = document.getElementById("f"), pp = document.getElementById("pp"), err = document.getElementById("err"), go = document.getElementById("go");
  var rform = document.getElementById("g"), rk = document.getElementById("rk"), go2 = document.getElementById("go2");
  var env = null, keys = null;
  try { env = JSON.parse(document.getElementById("fr-env").textContent); } catch (e) {}
  try { keys = JSON.parse(document.getElementById("fr-keys").textContent); } catch (e) {}
  function say(t) { if (err) err.textContent = t || ""; }
  if (!sub || !env) { say(!sub ? "This browser can't open a Vault tree here. Open the site on https in a current browser." : "This tree's data is damaged."); if (go) go.disabled = true; return; }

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
    window.__VAULTGATE = null; // the page that replaces this one is not the unlock page
    document.open(); document.write(html); document.close();
  }
  async function viaKey(k) { await enter(k, await open(k, env)); }

  (async function () { // a key we already know: this tab's, or the one in a share link's address
    var k = await recall(G.base);
    var m = /[#&]k=([A-Za-z0-9_-]{40,50})/.exec(location.hash || "");
    if (!k && m) { try { k = await keyFromRaw(unb64u(m[1])); } catch (e) { k = null; } }
    if (!k) { if (!G.owner) say("This link is missing its key. Open the whole link exactly as it was sent, including the part after the #."); return; }
    try { await viaKey(k); } catch (e) { try { sessionStorage.removeItem(skey(G.base)); } catch (x) {} if (!G.owner) say("That key doesn't open this tree. The link may be old: ask for a new one."); }
  })();
  if (form) form.addEventListener("submit", async function (e) {
    e.preventDefault(); say("");
    if (!pp.value) { say("Type the passphrase."); return; }
    if (!keys) { say("This tree's key data is missing."); return; }
    go.disabled = true; var was = go.textContent; go.textContent = "Opening…";
    try { await viaKey(await keyFromPass(keys, pp.value)); }
    catch (x) { say(x.code === "wrong_secret" ? "That passphrase isn't right." : "That didn't work. Try again."); go.disabled = false; go.textContent = was; pp.select(); }
  });
  if (rform) rform.addEventListener("submit", async function (e) {
    e.preventDefault(); say("");
    if (!rk.value.trim()) { say("Type the recovery key."); return; }
    if (!keys) { say("This tree's key data is missing."); return; }
    go2.disabled = true; var was = go2.textContent; go2.textContent = "Opening…";
    try { await viaKey(await keyFromRecovery(keys, rk.value)); }
    catch (x) { say(x.code === "wrong_secret" ? "That recovery key isn't right." : "That didn't work. Try again."); go2.disabled = false; go2.textContent = was; rk.select(); }
  });
})();
