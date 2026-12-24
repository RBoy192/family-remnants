// Settings sync (Settings > Account > Sync settings, public/site/settsync.js).
// Look-and-feel choices (theme, text size, date format...) follow the account across devices.
// Stored in users.settings as JSON: { groups: { <group id>: { t: <ms>, v: { <storage key>: value } } } }.
// Only the listed storage keys are accepted, so nothing else (names, locks, passphrases, tree data) can end up here.
// Each group is replaced as a whole when a device pushes it; groups a device leaves out are left alone.

export const SYNC_KEYS = new Set([
  "family-archive-theme", "family-archive-light", "family-archive-dark", "family-archive-lastlight",
  "family-archive-lang", "family-archive-look", "family-archive-lines", "family-archive-lite", "family-archive-prefs",
  "family-archive-keys", "family-archive-sidehide", "family-archive-gencol", "family-archive-cals", "family-archive-chart",
  "family-archive-cu-show", "family-archive-widths", "family-archive-sidebar", "family-archive-legend", "family-archive-details",
  "family-archive-more", "family-archive-extras", "family-archive-settings",
  "family-archive-easy", "family-archive-easy-prev",
]);
const MAX_BYTES = 24000;

export function cleanSettings(raw) {
  let o = null;
  try { o = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { o = null; }
  const groups = {};
  const g = o && typeof o === "object" && o.groups && typeof o.groups === "object" ? o.groups : {};
  for (const id of Object.keys(g).slice(0, 30)) {
    if (!/^[a-z0-9]{1,12}$/.test(id) || !g[id] || typeof g[id] !== "object") continue;
    const t = Number(g[id].t) || 0, v = {};
    for (const k of Object.keys(g[id].v || {})) if (SYNC_KEYS.has(k)) v[k] = cleanVal(g[id].v[k]);
    groups[id] = { t, v };
  }
  return { groups };
}

// a stored value is a string, null (the setting was removed) or a small plain object (the Tree look and Everyday settings)
function cleanVal(x) {
  if (x === null || typeof x === "string") return typeof x === "string" ? x.slice(0, 4000) : null;
  if (x && typeof x === "object" && !Array.isArray(x)) {
    const out = {};
    for (const k of Object.keys(x).slice(0, 60)) {
      const y = x[k];
      if (/^[\w-]{1,24}$/.test(k) && (typeof y === "string" || typeof y === "number" || typeof y === "boolean" || (y && typeof y === "object"))) out[k] = y;
    }
    return out;
  }
  return null;
}

export async function loadSettings(env, user) {
  if (!user) return null;
  if (typeof user.settings === "string" || user.settings === null) return cleanSettings(user.settings);
  try {
    const row = await env.DB.prepare("SELECT settings FROM users WHERE id = ?").bind(user.id).first();
    return cleanSettings(row && row.settings);
  } catch { return cleanSettings(null); }
}

// body.groups: { id: { v: {...} } }; the server stamps each group with the time it arrived
export async function saveSettings(env, user, body) {
  const cur = await loadSettings(env, user), inc = cleanSettings(body), t = Date.now();
  for (const id of Object.keys(inc.groups)) cur.groups[id] = { t, v: inc.groups[id].v };
  const text = JSON.stringify(cur);
  if (text.length > MAX_BYTES) return null;
  await env.DB.prepare("UPDATE users SET settings = ? WHERE id = ?").bind(text, user.id).run();
  return cur;
}
