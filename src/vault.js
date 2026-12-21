// Vault trees: end-to-end encrypted trees (worker.js vaultTree / vaultGuard / vaultGate; browser side public/site/vault.js).
// The tree is scrambled in the browser with a random 256-bit key (AES-GCM). The site stores only:
//   trees.data  = {"vault":1,"iv":"...","ct":"..."}        the scrambled tree
//   trees.vault = {"iter","salt","p":{iv,ct},"r":{salt,iv,ct}}  that key, wrapped once by the passphrase and once by the recovery key
// The passphrase, the recovery key and the tree key never reach the site. Share links carry the tree key after the "#"
// of the address, which browsers never send to a server. This file only checks shapes; it cannot read anything.
export const VAULT_HEAD = '{"vault":1';
export const VAULT_MAX = 7_000_000;

export function isVaultText(t) { return typeof t === "string" && t.startsWith(VAULT_HEAD); }

const b64ok = (v, min, max) => typeof v === "string" && v.length >= min && v.length <= max && /^[A-Za-z0-9+/]+={0,2}$/.test(v);

// the scrambled tree, rebuilt field by field so nothing else can ride along
export function cleanEnvelope(e) {
  if (!e || typeof e !== "object") return null;
  if (!b64ok(e.iv, 12, 32) || !b64ok(e.ct, 32, VAULT_MAX)) return null;
  const text = VAULT_HEAD + ',"iv":"' + e.iv + '","ct":"' + e.ct + '"}';
  return text.length > VAULT_MAX ? null : text;
}

// the wrapped keys, rebuilt the same way
export function cleanKeys(v) {
  if (!v || typeof v !== "object") return null;
  const iter = Number(v.iter);
  if (!Number.isInteger(iter) || iter < 100000 || iter > 5000000) return null;
  const wrap = (w, salt) => {
    if (!w || typeof w !== "object" || !b64ok(w.iv, 12, 32) || !b64ok(w.ct, 32, 120)) return null;
    if (salt && !b64ok(w.salt, 16, 64)) return null;
    return salt ? { salt: w.salt, iv: w.iv, ct: w.ct } : { iv: w.iv, ct: w.ct };
  };
  const p = wrap(v.p, false), r = wrap(v.r, true);
  if (!p || !r || !b64ok(v.salt, 16, 64)) return null;
  return JSON.stringify({ iter, salt: v.salt, p, r });
}
