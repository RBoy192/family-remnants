// Passkeys (WebAuthn): sign in with a fingerprint, face, screen lock or security key instead of a password.
//
// What this file does:
//   - /api/passkey/login/options + /verify     sign in with a passkey (no email or password typed; the passkey itself says who)
//   - /api/passkey/register/options + /verify  add a passkey (needs the password, and the 2 Factor code when that is on)
//   - /api/passkey/list, /api/passkey/delete   see and remove them
//   - /api/passkey/stepup/options + /verify    a fresh passkey check that stands in for the 2 Factor code on sensitive forms
//                                              (it hands back a one-use "pk:<token>" the form sends where the code goes)
//
// Only public keys, a counter and a name are stored (table passkeys); the private key never leaves the person's device.
// Challenges are one-use and last 5 minutes (table pk_challenges, only a hash is kept). Nothing here is ever logged.
// A passkey sign-in checks the device's own user verification (fingerprint, face or PIN), so it counts as both factors
// and skips the 2 Factor code. Password, 2 Factor Authentication and recovery codes keep working as before.
//
// Verification is done by hand with WebCrypto (no library): clientDataJSON, authenticatorData flags, the signature
// (ES256 or RS256) and the signature counter. Attestation is not asked for ("none"): we need the key, not the device brand.

const enc = new TextEncoder();
const CHALLENGE_MINUTES = 5;
const MAX_PASSKEYS = 10;

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s) => {
  const t = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const sha256Bytes = async (data) => new Uint8Array(await crypto.subtle.digest("SHA-256", data));
const randomChallenge = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// ---- a small CBOR reader (what a passkey's key and attestation use) ----
function cbor(bytes) {
  let p = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  function arg(info) {
    if (info < 24) return info;
    if (info === 24) return bytes[p++];
    if (info === 25) { const v = view.getUint16(p); p += 2; return v; }
    if (info === 26) { const v = view.getUint32(p); p += 4; return v; }
    throw new Error("cbor");
  }
  function item(depth) {
    if (depth > 8 || p >= bytes.length) throw new Error("cbor");
    const b = bytes[p++], major = b >> 5, info = b & 31;
    if (major === 0) return arg(info);
    if (major === 1) return -1 - arg(info);
    if (major === 2) { const n = arg(info); const v = bytes.slice(p, p + n); if (v.length !== n) throw new Error("cbor"); p += n; return v; }
    if (major === 3) { const n = arg(info); const v = new TextDecoder().decode(bytes.slice(p, p + n)); p += n; return v; }
    if (major === 4) { const n = arg(info), out = []; if (n > 64) throw new Error("cbor"); for (let i = 0; i < n; i++) out.push(item(depth + 1)); return out; }
    if (major === 5) { const n = arg(info), out = new Map(); if (n > 64) throw new Error("cbor"); for (let i = 0; i < n; i++) { const k = item(depth + 1); out.set(k, item(depth + 1)); } return out; }
    if (major === 7) { if (info === 20) return false; if (info === 21) return true; if (info === 22 || info === 23) return null; }
    throw new Error("cbor");
  }
  const v = item(0);
  return { value: v, end: p };
}

// authenticatorData: rpIdHash(32) flags(1) counter(4) [aaguid(16) idLen(2) id key...]
function parseAuthData(d) {
  if (d.length < 37) throw new Error("authdata");
  const out = { rpHash: d.slice(0, 32), flags: d[32], counter: new DataView(d.buffer, d.byteOffset).getUint32(33) };
  out.up = !!(out.flags & 1); out.uv = !!(out.flags & 4); out.backup = !!(out.flags & 16);
  if (out.flags & 64) {
    if (d.length < 55) throw new Error("authdata");
    const n = (d[53] << 8) | d[54];
    out.credId = d.slice(55, 55 + n);
    out.key = cbor(d.slice(55 + n)).value;
  }
  return out;
}

// COSE key -> {alg, jwk}. ES256 (P-256) and RS256 cover every mainstream passkey.
function coseToJwk(m) {
  if (!(m instanceof Map)) throw new Error("key");
  const kty = m.get(1), alg = m.get(3);
  if (kty === 2 && m.get(-1) === 1 && alg === -7) {
    const x = m.get(-2), y = m.get(-3);
    if (!(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) throw new Error("key");
    return { alg: -7, jwk: { kty: "EC", crv: "P-256", x: b64u(x), y: b64u(y) } };
  }
  if (kty === 3 && alg === -257) {
    const n = m.get(-1), e = m.get(-2);
    if (!(n instanceof Uint8Array) || !(e instanceof Uint8Array) || n.length < 256) throw new Error("key");
    return { alg: -257, jwk: { kty: "RSA", n: b64u(n), e: b64u(e), alg: "RS256", ext: true } };
  }
  throw new Error("alg");
}

// an ES256 signature arrives as ASN.1 DER; WebCrypto wants the plain 64 bytes
function derToRaw(sig) {
  if (sig[0] !== 0x30) throw new Error("sig");
  let p = 2; if (sig[1] & 0x80) p = 2 + (sig[1] & 0x7f);
  const out = new Uint8Array(64);
  for (let k = 0; k < 2; k++) {
    if (sig[p++] !== 2) throw new Error("sig");
    let n = sig[p++], s = p; p += n;
    while (n > 32 && sig[s] === 0) { s++; n--; }
    if (n > 32) throw new Error("sig");
    out.set(sig.slice(s, s + n), k * 32 + 32 - n);
  }
  return out;
}

function clientData(b64, type, url) {
  const raw = unb64u(b64);
  const cd = JSON.parse(new TextDecoder().decode(raw));
  if (cd.type !== type) throw new Error("type");
  if (cd.origin !== url.origin) throw new Error("origin");
  if (cd.crossOrigin === true) throw new Error("origin");
  return { raw, challenge: String(cd.challenge || "") };
}

// ---- challenges: one use, 5 minutes, only a hash kept ----
async function keep(env, helpers, kind, userId, extra) {
  const challenge = randomChallenge(), t = helpers.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM pk_challenges WHERE expires_at < ?").bind(t),
    env.DB.prepare("INSERT INTO pk_challenges (id, kind, user_id, expires_at) VALUES (?, ?, ?, ?)").bind(await helpers.sha256("pk:" + challenge), kind + (extra || ""), userId || null, new Date(Date.now() + CHALLENGE_MINUTES * 60e3).toISOString()),
  ]);
  return challenge;
}
// takes the challenge back out (it works once). Returns the row, or null.
async function take(env, helpers, challenge, kind) {
  const id = await helpers.sha256("pk:" + challenge);
  const row = await env.DB.prepare("SELECT kind, user_id FROM pk_challenges WHERE id = ? AND expires_at > ?").bind(id, helpers.now()).first();
  if (!row || !row.kind.startsWith(kind)) return null;
  const del = await env.DB.prepare("DELETE FROM pk_challenges WHERE id = ?").bind(id).run();
  return del.meta && del.meta.changes === 1 ? row : null;
}

const rpId = (url) => url.hostname;
const rpName = "Family Remnants";

// checks one assertion (a passkey proving it holds the private key). Returns the stored passkey row, or null.
async function checkAssertion(env, helpers, url, c, kind, mustBeUser) {
  try {
    const id = String(c.id || "");
    if (id.length < 16 || id.length > 1400) return null;
    const row = await env.DB.prepare("SELECT id, user_id, public_key, alg, counter FROM passkeys WHERE id = ?").bind(id).first();
    if (!row) return null;
    const cd = clientData(c.clientDataJSON, "webauthn.get", url);
    const ch = await take(env, helpers, cd.challenge, kind);
    if (!ch) return null;
    if (mustBeUser && row.user_id !== mustBeUser) return null;
    const ad = unb64u(c.authenticatorData), a = parseAuthData(ad);
    if (!eq(a.rpHash, await sha256Bytes(enc.encode(rpId(url)))) || !a.up || !a.uv) return null;
    const signed = new Uint8Array(ad.length + 32);
    signed.set(ad); signed.set(await sha256Bytes(cd.raw), ad.length);
    const jwk = JSON.parse(row.public_key), sig = unb64u(c.signature);
    const ok = row.alg === -7
      ? await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]), derToRaw(sig), signed)
      : await crypto.subtle.verify("RSASSA-PKCS1-v1_5", await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]), sig, signed);
    if (!ok) return null;
    // a counter that goes backwards means a cloned key. Passkeys that sync between devices keep it at 0, which is fine.
    if ((a.counter || row.counter) && a.counter <= row.counter) return null;
    await env.DB.prepare("UPDATE passkeys SET counter = ?, last_used = ? WHERE id = ?").bind(a.counter, helpers.now(), row.id).run();
    return row;
  } catch { return null; }
}

// a fresh passkey check that works once in place of the 2 Factor code: "pk:<token>"
export async function consumeStepUp(env, helpers, userId, typed) {
  const m = /^pk:([\w-]{20,60})$/.exec(String(typed || "").trim());
  if (!m) return false;
  const row = await take(env, helpers, m[1], "tok");
  return !!row && row.user_id === userId;
}

export const PASSKEY_TABLES = [
  "CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL, counter INTEGER NOT NULL DEFAULT 0, name TEXT, transports TEXT, created_at TEXT NOT NULL, last_used TEXT)",
  "CREATE INDEX IF NOT EXISTS passkeys_user ON passkeys (user_id)",
  "CREATE TABLE IF NOT EXISTS pk_challenges (id TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT, expires_at TEXT NOT NULL)",
];

// h = { json, readJson, tooMany, failed, now, sha256, checkPassword, secondFactor, totpUser, signInCookies, markLogin, lastTree, cleanName, newKey }
export async function passkeyRoute(lower, method, request, env, url, user, h) {
  if (!lower.startsWith("/api/passkey/") || method !== "POST" && lower !== "/api/passkey/list") return null;
  const ip = "pk:ip:" + (request.headers.get("cf-connecting-ip") || "local");
  const tooManyMsg = () => h.json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const body = method === "POST" ? await h.readJson(request, url) : {};

  // ---- signing in ----
  if (lower === "/api/passkey/login/options") {
    if (await h.tooMany(env, ip, 40)) return tooManyMsg();
    await h.failed(env, ip, 15); // counts every ask, so this can't be used to fill the table
    return h.json({ publicKey: { challenge: await keep(env, h, "login"), rpId: rpId(url), timeout: 120000, userVerification: "required", allowCredentials: [] } });
  }
  if (lower === "/api/passkey/login/verify") {
    if (await h.tooMany(env, ip, 40)) return tooManyMsg();
    const row = await checkAssertion(env, h, url, body.credential || {}, "login", null);
    if (!row) { await h.failed(env, ip); return h.json({ error: "That passkey didn't work. Try again, or log in with your password." }, 401); }
    const u = await env.DB.prepare("SELECT id, last_tree FROM users WHERE id = ?").bind(row.user_id).first();
    if (!u) return h.json({ error: "That passkey didn't work. Try again, or log in with your password." }, 401);
    await h.markLogin(env, u.id);
    return h.json({ ok: true, next: await h.lastTree(env, u) }, 200, { "set-cookie": await h.signInCookies(request, env, u.id, body.add === true) });
  }

  // everything below needs a signed-in account
  if (!user) return h.json({ error: "signed_out" }, 401);
  const key = "pk:u:" + user.id;

  if (lower === "/api/passkey/list") {
    const { results } = await env.DB.prepare("SELECT id, name, created_at, last_used FROM passkeys WHERE user_id = ? ORDER BY created_at").bind(user.id).all();
    return h.json({ ok: true, passkeys: results.map((r) => ({ id: r.id, name: r.name || "Passkey", created: r.created_at, last: r.last_used || null })) });
  }

  // adding or removing a passkey is as sensitive as changing the password: it asks for the password again (and the code when 2 Factor is on)
  async function reauth() {
    if (await h.tooMany(env, key, 10)) return tooManyMsg();
    const pw = await env.DB.prepare("SELECT pass FROM users WHERE id = ?").bind(user.id).first();
    if (!pw || !(await h.checkPassword(String(body.password || ""), pw.pass))) { await h.failed(env, key); return h.json({ error: "That password isn't right." }, 401); }
    const u = await h.totpUser(env, user.id);
    if (u.totp_on && !(await h.secondFactor(env, u, body.code))) { await h.failed(env, key); return h.json({ error: "That code isn't right. Type the newest code from your app, or your recovery code.", need_code: true }, 401); }
    return null;
  }

  if (lower === "/api/passkey/register/options") {
    const bad = await reauth(); if (bad) return bad;
    const have = (await env.DB.prepare("SELECT id FROM passkeys WHERE user_id = ?").bind(user.id).all()).results;
    if (have.length >= MAX_PASSKEYS) return h.json({ error: "You can keep up to " + MAX_PASSKEYS + " passkeys. Remove one first." }, 400);
    return h.json({ publicKey: {
      challenge: await keep(env, h, "reg", user.id),
      rp: { id: rpId(url), name: rpName },
      user: { id: b64u(enc.encode(user.id)), name: user.email, displayName: user.name || user.email },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      timeout: 120000, attestation: "none",
      authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
      excludeCredentials: have.map((r) => ({ type: "public-key", id: r.id })),
    } });
  }
  if (lower === "/api/passkey/register/verify") {
    if (await h.tooMany(env, key, 10)) return tooManyMsg();
    try {
      const c = body.credential || {};
      const cd = clientData(c.clientDataJSON, "webauthn.create", url);
      const ch = await take(env, h, cd.challenge, "reg");
      if (!ch || ch.user_id !== user.id) throw new Error("challenge");
      const att = cbor(unb64u(c.attestationObject)).value;
      const a = parseAuthData(att.get("authData"));
      if (!a.credId || !eq(a.rpHash, await sha256Bytes(enc.encode(rpId(url)))) || !a.up || !a.uv) throw new Error("authdata");
      const id = b64u(a.credId);
      if (id !== String(c.id || "") || id.length > 1400) throw new Error("id");
      const { alg, jwk } = coseToJwk(a.key);
      const name = h.cleanName(body.name).slice(0, 40) || "Passkey";
      const tr = Array.isArray(c.transports) ? c.transports.filter((x) => /^[a-z-]{2,12}$/.test(x)).slice(0, 6).join(",") : "";
      await env.DB.prepare("INSERT INTO passkeys (id, user_id, public_key, alg, counter, name, transports, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, user.id, JSON.stringify(jwk), alg, a.counter, name, tr, h.now()).run();
      return h.json({ ok: true });
    } catch {
      await h.failed(env, key);
      return h.json({ error: "That passkey couldn't be added. Try again, or it may already be saved on this account." }, 400);
    }
  }
  if (lower === "/api/passkey/delete") {
    const bad = await reauth(); if (bad) return bad;
    await env.DB.prepare("DELETE FROM passkeys WHERE id = ? AND user_id = ?").bind(String(body.id || "").slice(0, 1400), user.id).run();
    return h.json({ ok: true });
  }

  // ---- a fresh check that stands in for the 2 Factor code on sensitive forms ----
  if (lower === "/api/passkey/stepup/options") {
    const { results } = await env.DB.prepare("SELECT id FROM passkeys WHERE user_id = ?").bind(user.id).all();
    if (!results.length) return h.json({ error: "This account has no passkeys yet." }, 400);
    return h.json({ publicKey: { challenge: await keep(env, h, "step", user.id), rpId: rpId(url), timeout: 120000, userVerification: "required", allowCredentials: results.map((r) => ({ type: "public-key", id: r.id })) } });
  }
  if (lower === "/api/passkey/stepup/verify") {
    if (await h.tooMany(env, key, 10)) return tooManyMsg();
    const row = await checkAssertion(env, h, url, body.credential || {}, "step", user.id);
    if (!row) { await h.failed(env, key); return h.json({ error: "That passkey didn't work. Try again." }, 401); }
    return h.json({ ok: true, token: "pk:" + (await keep(env, h, "tok", user.id)) });
  }
  return null;
}

// The browser half, put into the login and security pages. Needs POST_JSON.
export const PASSKEY_JS = String.raw`var PK={ok:!!(window.PublicKeyCredential&&navigator.credentials),
b:function(s){s=s.replace(/-/g,"+").replace(/_/g,"/");s+="=".repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0)}).buffer},
u:function(b){return btoa(String.fromCharCode.apply(null,new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")},
opts:function(o){var p=o.publicKey;p.challenge=PK.b(p.challenge);if(p.user)p.user.id=PK.b(p.user.id);(p.allowCredentials||[]).concat(p.excludeCredentials||[]).forEach(function(c){c.id=PK.b(c.id)});return p},
err:function(x){return x&&x.name==="NotAllowedError"?"Cancelled, or it took too long. Try again.":x&&x.message||"Something went wrong. Try again."},
assert:async function(o){var c=await navigator.credentials.get({publicKey:PK.opts(o)});var r=c.response;return {id:c.id,clientDataJSON:PK.u(r.clientDataJSON),authenticatorData:PK.u(r.authenticatorData),signature:PK.u(r.signature)}},
login:async function(extra){var o=await post("/api/passkey/login/options",{});var c;try{c=await PK.assert(o)}catch(x){throw new Error(PK.err(x))}return post("/api/passkey/login/verify",Object.assign({credential:c},extra||{}))},
add:async function(pw,code,name){var o=await post("/api/passkey/register/options",{password:pw,code:code});var c;try{c=await navigator.credentials.create({publicKey:PK.opts(o)})}catch(x){throw new Error(PK.err(x))}
var r=c.response;return post("/api/passkey/register/verify",{name:name,credential:{id:c.id,clientDataJSON:PK.u(r.clientDataJSON),attestationObject:PK.u(r.attestationObject),transports:r.getTransports?r.getTransports():[]}})},
stepup:async function(){var o=await post("/api/passkey/stepup/options",{});var c;try{c=await PK.assert(o)}catch(x){throw new Error(PK.err(x))}return (await post("/api/passkey/stepup/verify",{credential:c})).token}};`;
