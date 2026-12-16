// Copies of a tree's backups in the owner's own Google Drive (each person opts in from Tools > Backups).
// OAuth with the smallest access Google offers: drive.file = only files this site makes (a "Family Remnants backups"
// folder), plus email for the label. (OneDrive was built too and removed on Dec 11 2026 at the person's request.)
// Keys come from Worker secrets GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET; without them it shows "not set up yet". Refresh tokens are stored encrypted with a key derived from that
// service's client secret.

const FOLDER = "Family Remnants backups";

export const CLOUDS = {
  google: {
    name: "Google Drive",
    id: (env) => env.GOOGLE_CLIENT_ID, secret: (env) => env.GOOGLE_CLIENT_SECRET,
    auth: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid email https://www.googleapis.com/auth/drive.file",
    extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" },
  },
};

export const cloudReady = (env, p) => !!(CLOUDS[p] && CLOUDS[p].id(env) && CLOUDS[p].secret(env));

export function authUrl(env, p, redirect, state) {
  const c = CLOUDS[p];
  const q = new URLSearchParams({ client_id: c.id(env), redirect_uri: redirect, response_type: "code", scope: c.scope, state, ...c.extra });
  return c.auth + "?" + q;
}

class CloudError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status || 0; } }

async function tokenCall(env, p, params) {
  const c = CLOUDS[p];
  const r = await fetch(c.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id(env), client_secret: c.secret(env), ...params }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new CloudError(j.error === "invalid_grant" ? "reconnect" : "token_" + (j.error || r.status), r.status);
  return j;
}

function jwtEmail(idToken) {
  try { const b = idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(b + "===".slice((b.length + 3) % 4))).email || ""; } catch { return ""; }
}

// code from the sign-in page -> { refresh, access, label }
export async function exchange(env, p, code, redirect) {
  const j = await tokenCall(env, p, { grant_type: "authorization_code", code, redirect_uri: redirect });
  if (!j.refresh_token) throw new CloudError("no_refresh");
  const label = jwtEmail(j.id_token || "");
  return { refresh: j.refresh_token, access: j.access_token, label: String(label).slice(0, 120) };
}

// a stored refresh token -> { access, refresh } (kept as is unless the service hands out a new one)
export async function refresh(env, p, token) {
  const j = await tokenCall(env, p, { grant_type: "refresh_token", refresh_token: token });
  return { access: j.access_token, refresh: j.refresh_token || token };
}

export async function revoke(env, p, token) {
  try { await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }) }); } catch {}
}

// puts one file in the person's drive; returns { folder } so Google's folder id can be remembered
export async function upload(p, access, folder, name, text) {
  const auth = { authorization: "Bearer " + access };
  if (p === "google") {
    const api = "https://www.googleapis.com";
    if (folder) {
      const r = await fetch(api + "/drive/v3/files/" + encodeURIComponent(folder) + "?fields=id,trashed", { headers: auth });
      const j = r.ok ? await r.json() : null;
      if (!j || j.trashed) folder = "";
    }
    if (!folder) {
      const r = await fetch(api + "/drive/v3/files?fields=id", { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ name: FOLDER, mimeType: "application/vnd.google-apps.folder" }) });
      if (!r.ok) throw new CloudError("upload_" + r.status, r.status);
      folder = (await r.json()).id;
    }
    const b = "fr" + crypto.randomUUID().replace(/-/g, "");
    const body = "--" + b + "\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify({ name, parents: [folder], mimeType: "application/json" }) +
      "\r\n--" + b + "\r\ncontent-type: application/json\r\n\r\n" + text + "\r\n--" + b + "--";
    const r = await fetch(api + "/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { ...auth, "content-type": "multipart/related; boundary=" + b }, body });
    if (!r.ok) throw new CloudError("upload_" + r.status, r.status);
    return { folder };
  }
  throw new CloudError("bad_provider");
}

// ---- refresh tokens at rest: AES-GCM, key from the service's client secret ----
async function key(env, p) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("family-remnants-cloud:" + p + ":" + CLOUDS[p].secret(env)));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function seal(env, p, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(env, p), new TextEncoder().encode(text)));
  return b64(iv) + "." + b64(ct);
}
export async function unseal(env, p, sealed) {
  const [iv, ct] = String(sealed || "").split(".");
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(env, p), unb64(ct))); }
  catch { throw new CloudError("reconnect"); }
}

export function backupName(title, iso) {
  const t = String(title || "Family tree").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 60) || "Family tree";
  return t + " backup " + iso.slice(0, 10) + " " + iso.slice(11, 16).replace(":", "") + ".json";
}
