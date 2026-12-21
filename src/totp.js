// 2 Factor Authentication: time-based one-time codes (TOTP, RFC 6238) as made by authenticator apps
// (Google Authenticator, Microsoft Authenticator, 1Password, Authy, Apple Passwords...).
// 6 digits, a new code every 30 seconds, HMAC-SHA1: the settings every app understands.

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const STEP = 30;

// a new secret: 160 random bits, written in base 32 (32 letters and digits)
export function newSecret() {
  const b = crypto.getRandomValues(new Uint8Array(20));
  let bits = 0, val = 0, out = "";
  for (const x of b) {
    val = (val << 8) | x; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}

function fromB32(s) {
  const clean = String(s || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  const out = [];
  let bits = 0, val = 0;
  for (const c of clean) {
    val = (val << 5) | B32.indexOf(c); bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}

// the code for one 30-second step
export async function codeAt(secret, step) {
  const key = await crypto.subtle.importKey("raw", fromB32(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const msg = new Uint8Array(8);
  let n = step;
  for (let i = 7; i >= 0; i--) { msg[i] = n & 255; n = Math.floor(n / 256); }
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg));
  const o = h[19] & 15;
  const bin = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(bin % 1e6).padStart(6, "0");
}

// Checks a typed code against the step before, now and the step after (phone clocks drift).
// Returns the step it matched, so the caller can refuse the same code twice; -1 if it doesn't match.
// lastStep: the step of the last code this account used (codes at or before it are refused).
export async function checkCode(secret, typed, lastStep = -1, nowMs = Date.now()) {
  const code = String(typed || "").replace(/\D/g, "");
  if (code.length !== 6 || !secret) return -1;
  const cur = Math.floor(nowMs / 1000 / STEP);
  let hit = -1;
  for (const s of [cur - 1, cur, cur + 1]) {
    // compare every step (no early return), so timing says nothing about which one matched
    const want = await codeAt(secret, s);
    let d = 0;
    for (let i = 0; i < 6; i++) d |= want.charCodeAt(i) ^ code.charCodeAt(i);
    if (d === 0 && s > lastStep && hit < 0) hit = s;
  }
  return hit;
}

// the address an authenticator app reads from the QR code
export function otpauthUri(secret, account, issuer = "Family Remnants") {
  const label = encodeURIComponent(issuer) + ":" + encodeURIComponent(account);
  return "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + encodeURIComponent(issuer) + "&algorithm=SHA1&digits=6&period=" + STEP;
}
