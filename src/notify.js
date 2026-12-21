// Notifications (Settings > General > Notifications, public/site/prefs.js).
// Each account chooses, for notes, suggested changes and edits by other people, whether it is Off, shown In the app,
// or also sent by Email. The choice is kept in users.notify as JSON: { c, r, e } with "off" | "app" | "email".
// Nothing is sent unless the owner picked "email" and the site has a mail key (RESEND_API_KEY).
// At most one email per kind per tree per account in a quiet window, so a busy day is one nudge, not fifty.

export const NOTIFY_DEFAULT = { c: "app", r: "app", e: "off" };
const LEVELS = ["off", "app", "email"];
const WINDOW_MIN = { c: 15, r: 15, e: 360 };
const WHAT = {
  c: ["left a note on a person in your tree", "New note on your family tree"],
  r: ["suggested a change to your family tree", "A change is waiting for your approval"],
  e: ["changed your family tree", "Your family tree was changed"],
};

export function cleanNotify(o) {
  let src = o;
  if (typeof src === "string") { try { src = JSON.parse(src); } catch { src = null; } }
  const out = { ...NOTIFY_DEFAULT };
  if (src && typeof src === "object") for (const k of ["c", "r", "e"]) if (LEVELS.includes(src[k])) out[k] = src[k];
  return out;
}

export async function notifyPrefs(env, userId) {
  try {
    const row = await env.DB.prepare("SELECT notify FROM users WHERE id = ?").bind(userId).first();
    return cleanNotify(row && row.notify);
  } catch { return { ...NOTIFY_DEFAULT }; }
}

export async function saveNotify(env, user, body) {
  const next = cleanNotify(body);
  await env.DB.prepare("UPDATE users SET notify = ? WHERE id = ?").bind(JSON.stringify(next), user.id).run();
  return next;
}

// kind: c | r | e. who: the name of the person who did it. actorId: their account id, if they have one (they are never told about themselves).
export async function notifyOwners(env, H, tree, kind, who, actorId, origin, base) {
  if (!env.RESEND_API_KEY || !WHAT[kind]) return;
  try {
    const { results } = await env.DB.prepare(
      "SELECT u.id, u.email, u.notify FROM users u WHERE u.id IN (SELECT owner_id FROM trees WHERE id = ?1 AND owner_id IS NOT NULL UNION SELECT user_id FROM members WHERE tree_id = ?1 AND role = 'owner' AND user_id IS NOT NULL)"
    ).bind(tree).all();
    for (const u of results || []) {
      if (actorId && u.id === actorId) continue;
      if (cleanNotify(u.notify)[kind] !== "email") continue;
      const key = "notify:" + kind + ":" + tree + ":" + u.id;
      if (await H.tooMany(env, key, 1)) continue;
      await H.failed(env, key, WINDOW_MIN[kind]);
      const [what, subject] = WHAT[kind];
      const text = (who || "Someone") + " " + what + ".\n\nOpen it: " + origin + base + "\n\nYou get this email because your notification setting is set to Email. You can change it in Settings > General > Notifications.";
      await H.sendMail(env, u.email, subject, text);
    }
  } catch { /* a notification must never break saving */ }
}
