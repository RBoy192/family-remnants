// Share link open log (owner-only, switchable). Each time a view/edit share link (/s/<key>) or an invite link (/i/<key>)
// opens the tree page, one row is written: when, a coarse device kind (phone / tablet / computer) and the country code
// Cloudflare reports. No IP address, no user agent text, no cookie, no name and no account is stored.
// Writes run in ctx.waitUntil, so they never slow a page load, and are rate limited per link. Rows older than
// OPEN_LOG_DAYS are deleted (daily cron and now and then on write). The owner can switch logging off per tree
// (trees.open_log_off = 1); turning it off also clears the existing log. /privacy says this log exists (src/legal.js).

import { deviceKind } from "./admin-stats.js";

export const OPEN_LOG_DAYS = 90;
const SAME_WINDOW_MS = 60e3;     // a reload from the same kind of device and country within a minute is not counted again
const BURST_WINDOW_MS = 10 * 60e3, BURST_MAX = 20; // at most 20 rows per link in 10 minutes
const iso = (ms) => new Date(ms).toISOString();

export function openRow(request) {
  const device = deviceKind(request.headers.get("user-agent"));
  if (device === "bot") return null; // link-preview fetchers and crawlers are not people opening the link
  const c = String((request.cf && request.cf.country) || "").toUpperCase();
  return { device, country: /^[A-Z]{2}$/.test(c) ? c : "" };
}

// kind "link" (ref = links.key) or "invite" (ref = members.id). Never throws into the caller.
export async function logOpen(env, ctx, request, user) {
  try {
    const row = openRow(request);
    if (!row || !env.DB) return;
    const base = ctx.base || "";
    const kind = base.startsWith("/s/") ? "link" : base.startsWith("/i/") ? "invite" : "";
    const ref = kind === "link" ? base.slice(3) : kind === "invite" && ctx.member ? ctx.member.id : "";
    if (!kind || !ref) return;
    const tree = await env.DB.prepare("SELECT owner_id, open_log_off FROM trees WHERE id = ?").bind(ctx.tree).first();
    if (!tree || tree.open_log_off) return;
    if (user && tree.owner_id && user.id === tree.owner_id) return; // the owner testing their own link
    const t = Date.now();
    const q = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(device = ?1 AND country = ?2 AND at > ?3), 0) AS same FROM link_opens WHERE ref = ?4 AND at > ?5")
      .bind(row.device, row.country, iso(t - SAME_WINDOW_MS), ref, iso(t - BURST_WINDOW_MS)).first();
    if (q && (q.n >= BURST_MAX || q.same > 0)) return;
    await env.DB.prepare("INSERT INTO link_opens (tree_id, kind, ref, at, device, country) VALUES (?, ?, ?, ?, ?, ?)").bind(ctx.tree, kind, ref, iso(t), row.device, row.country).run();
    if (Math.random() < 0.02) await purgeOpens(env);
  } catch (e) { console.error("open log", e); }
}

export async function purgeOpens(env) {
  await env.DB.prepare("DELETE FROM link_opens WHERE at < ?").bind(iso(Date.now() - OPEN_LOG_DAYS * 864e5)).run();
}

// { [ref]: { n, last } } for one tree, so link and invite cards can say "opened 3 times, last ..."
export async function opensByRef(env, tree) {
  const { results } = await env.DB.prepare("SELECT ref, COUNT(*) AS n, MAX(at) AS last FROM link_opens WHERE tree_id = ? AND at >= ? GROUP BY ref")
    .bind(tree, iso(Date.now() - OPEN_LOG_DAYS * 864e5)).all();
  const out = {};
  for (const r of results) out[r.ref] = { n: r.n, last: r.last };
  return out;
}

// GET <base>/api/opens (owner): { off, days, recent: [{at, device, country, what}] }  what = "view" | "edit" | "invite:<label>"
// POST <base>/api/opens {off: bool} (owner): switch logging; off also clears the log.
export async function opensRoute(request, env, ctx, url, h) {
  if (ctx.mode !== "owner") return h.json({ error: "not_owner" }, 403);
  const t = await env.DB.prepare("SELECT open_log_off FROM trees WHERE id = ?").bind(ctx.tree).first();
  if (request.method === "POST") {
    const body = await h.readJson(request, url);
    const off = !!body.off;
    await env.DB.prepare("UPDATE trees SET open_log_off = ? WHERE id = ?").bind(off ? 1 : null, ctx.tree).run();
    if (off) await env.DB.prepare("DELETE FROM link_opens WHERE tree_id = ?").bind(ctx.tree).run();
    return h.json({ ok: true, off });
  }
  const { results } = await env.DB.prepare(
    "SELECT o.at, o.device, o.country, o.kind, l.mode AS lmode, m.label AS mlabel FROM link_opens o " +
    "LEFT JOIN links l ON o.kind = 'link' AND l.key = o.ref LEFT JOIN members m ON o.kind = 'invite' AND m.id = o.ref " +
    "WHERE o.tree_id = ? AND o.at >= ? ORDER BY o.at DESC LIMIT 30").bind(ctx.tree, iso(Date.now() - OPEN_LOG_DAYS * 864e5)).all();
  return h.json({ off: !!(t && t.open_log_off), days: OPEN_LOG_DAYS, recent: results.map((r) => ({
    at: r.at, device: r.device, country: r.country || "",
    what: r.kind === "invite" ? "invite:" + (r.mlabel || "") : r.lmode === "edit" ? "edit" : "view" })) });
}

export async function openLogOff(env, tree) {
  const t = await env.DB.prepare("SELECT open_log_off FROM trees WHERE id = ?").bind(tree).first();
  return !!(t && t.open_log_off);
}
