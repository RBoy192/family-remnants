// Birthday, anniversary and memorial reminders by email (Settings > General > Reminders, public/site/reminders.js).
// Off for everyone until they switch it on. Each signed-in account chooses, for each tree they belong to, which people
// (everyone or a picked list), which kinds (birthdays, anniversaries, memorial dates) and how early (same day, 1 day, 1 week).
// Once a day the cron in src/worker.js (scheduled) sends at most ONE digest email per account, to the account's own address:
// nobody who is not signed up is ever emailed. Every email has a one-tap unsubscribe link (/reminders/off/<token>, also sent as
// List-Unsubscribe headers). Needs RESEND_API_KEY (and MAIL_FROM) in Cloudflare, the same as the other emails.
//
// What an account may be told follows what it may see in the tree: owners, co-owners and editors see everyone; "can view" members
// only see people who have passed away, and only when the owner allows it (trees.show_dead); a limited invite sees only its people.
// Account setting "Living people" (hide or year only) keeps living birthdays out. Vault and passphrase-locked trees are skipped.
// Table (created here, additive): reminders (user_id PK, token, on, kinds "b,a,m", lead "0,1,7", trees JSON {treeId: "all" | [ids]}, last_sent day).

import { parseScope, effective } from "./scope.js";

const KINDS = ["b", "a", "m"], LEADS = [0, 1, 7];
const MAX_IDS = 5000, MAX_LINES = 60, SEND_PER_RUN = 400;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DEATH_WORDS = { pa: "Passed away", died: "Died", rtg: "Returned to God", rip: "Rest in peace", obm: "Of blessed memory", eer: "Entered eternal rest", anc: "Joined the ancestors", ilm: "In loving memory" };

let ready = false;
async function schema(env) {
  if (ready) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS reminders (user_id TEXT PRIMARY KEY, token TEXT NOT NULL, on_ INTEGER NOT NULL DEFAULT 0, kinds TEXT NOT NULL DEFAULT 'b,a,m', lead TEXT NOT NULL DEFAULT '0', trees TEXT NOT NULL DEFAULT '{}', last_sent TEXT, updated_at TEXT NOT NULL)").run();
  ready = true;
}

const pickList = (v, allowed, num) => {
  const src = Array.isArray(v) ? v : String(v == null ? "" : v).split(",");
  const out = [];
  for (const x of src) { const y = num ? Number(x) : String(x).trim(); if (allowed.includes(y) && !out.includes(y)) out.push(y); }
  return out;
};
const cleanId = (x) => (typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x) ? x : null);

function rowOut(r, tree) {
  const trees = safe(r && r.trees) || {};
  const who = tree && trees[tree] !== undefined ? trees[tree] : null;
  return {
    on: !!(r && r.on_), kinds: r ? pickList(r.kinds, KINDS) : KINDS.slice(), lead: r ? pickList(r.lead, LEADS, true) : [0],
    who: who === "all" ? "all" : Array.isArray(who) ? who : null,
  };
}
function safe(t) { try { return JSON.parse(t); } catch { return null; } }
async function randomToken() { const b = crypto.getRandomValues(new Uint8Array(24)); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); }

// may this account follow this tree? -> { mode } (owner, edit, own, view) and the member row's scope
async function access(env, tree, userId) {
  const t = await env.DB.prepare("SELECT owner_id FROM trees WHERE id = ? AND deleted_at IS NULL").bind(tree).first();
  if (!t) return null;
  if (t.owner_id === userId) return { mode: "owner", scope: null };
  const m = await env.DB.prepare("SELECT role, scope FROM members WHERE tree_id = ? AND user_id = ? AND removed_at IS NULL AND joined_at IS NOT NULL ORDER BY joined_at DESC LIMIT 1").bind(tree, userId).first();
  if (!m) return null;
  return { mode: m.role === "owner" ? "owner" : m.role === "edit" ? "edit" : m.role === "own" ? "own" : "view", scope: parseScope(m.scope) };
}

// ---- settings API: GET /api/me/reminders?tree=<id>, POST /api/me/reminders {tree, on, kinds, lead, who: "all" | [ids] | "none"} ----
export async function reminderRoute(request, env, url, user, H) {
  if (!user) return H.json({ error: "signed_out" }, 401);
  await schema(env);
  const tree = cleanId(url.searchParams.get("tree") || "");
  if (request.method === "GET") {
    const r = await env.DB.prepare("SELECT * FROM reminders WHERE user_id = ?").bind(user.id).first();
    return H.json({ ok: true, reminders: rowOut(r, tree), email: !!env.RESEND_API_KEY }, 200, { "cache-control": "no-store" });
  }
  if (request.method !== "POST") return H.json({ error: "method" }, 405);
  const body = await H.readJson(request, url), key = "reminders:" + user.id;
  if (await H.tooMany(env, key, 60)) return H.json({ error: "Too many changes. Try again in a few minutes." }, 429);
  await H.failed(env, key, 10);
  const t = cleanId(body && body.tree);
  const old = await env.DB.prepare("SELECT * FROM reminders WHERE user_id = ?").bind(user.id).first();
  const trees = (old && safe(old.trees)) || {};
  if (t && body.who !== undefined) {
    const acc = await access(env, t, user.id);
    if (!acc) return H.json({ error: "You are not a member of this tree." }, 403);
    if (body.who === "none") delete trees[t];
    else if (body.who === "all") trees[t] = "all";
    else if (Array.isArray(body.who)) trees[t] = [...new Set(body.who.map(cleanId).filter(Boolean))].slice(0, MAX_IDS);
  }
  const on = body && body.on !== undefined ? (body.on ? 1 : 0) : old ? old.on_ : 0;
  const kinds = body && body.kinds !== undefined ? pickList(body.kinds, KINDS) : old ? pickList(old.kinds, KINDS) : KINDS.slice();
  const lead = body && body.lead !== undefined ? pickList(body.lead, LEADS, true) : old ? pickList(old.lead, LEADS, true) : [0];
  const token = old ? old.token : await randomToken();
  await env.DB.prepare("INSERT INTO reminders (user_id, token, on_, kinds, lead, trees, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(user_id) DO UPDATE SET on_ = ?3, kinds = ?4, lead = ?5, trees = ?6, updated_at = ?7")
    .bind(user.id, token, on, kinds.join(",") || "b", (lead.length ? lead : [0]).join(","), JSON.stringify(trees), H.now()).run();
  const r = await env.DB.prepare("SELECT * FROM reminders WHERE user_id = ?").bind(user.id).first();
  return H.json({ ok: true, reminders: rowOut(r, t), email: !!env.RESEND_API_KEY });
}

// ---- one-tap unsubscribe: /reminders/off/<token> (GET shows a button, POST turns every reminder off; no sign-in needed) ----
export async function unsubRoute(request, env, token, H) {
  if (!/^[a-f0-9]{48}$/.test(token)) return H.json({ error: "not_found" }, 404);
  await schema(env);
  if (request.method === "POST") {
    await env.DB.prepare("UPDATE reminders SET on_ = 0, updated_at = ? WHERE token = ?").bind(H.now(), token).run();
    return (request.headers.get("content-type") || "").includes("json") ? H.json({ ok: true }) : H.shell("Reminders are off", `<h1>Reminders are off</h1><p class="sub">You won't get birthday, anniversary or memorial emails any more. You can switch them back on in Settings &gt; General &gt; Reminders.</p><p class="alt"><a href="/">Back to Family Remnants</a></p>`);
  }
  const body = `<h1>Stop reminder emails?</h1><p class="sub">No more birthday, anniversary or memorial emails from Family Remnants. Nothing else about your account changes.</p>
<form method="post" action="/reminders/off/${token}"><button class="btn pri full" type="submit">Turn reminders off</button></form><p class="alt"><a href="/">Keep them</a></p>`;
  return H.shell("Reminders", body);
}

// ---- dates ----
function dm(s) {
  const m = String(s || "").match(/^\s*(\d{1,2})\s+([A-Za-z]+)/);
  if (!m) return null;
  const mi = MONTHS.indexOf(m[2].toLowerCase().slice(0, 3));
  return mi < 0 || +m[1] < 1 || +m[1] > 31 ? null : { d: +m[1], m: mi };
}
const year = (s) => { const m = String(s || "").match(/\b(\d{4})\b/); return m ? +m[1] : null; };
// does this date fall on that day? A 29 February date is kept on 28 February in years that have no 29th.
function falls(s, day) {
  const x = dm(s);
  if (!x) return false;
  const leap = new Date(Date.UTC(day.getUTCFullYear(), 1, 29)).getUTCMonth() === 1;
  return x.m === day.getUTCMonth() && (x.d === day.getUTCDate() || (!leap && x.m === 1 && day.getUTCDate() === 28 && x.d === 29));
}
const isGone = (p) => !!(p.d || p.dd || p.bd);
const calNote = (cal, k) => (cal && cal[k] && cal[k] !== "gregorian" ? " (written in the " + String(cal[k]).slice(0, 20) + " calendar; this uses the Gregorian date)" : "");

// what may this account see, in one list of lines for one day: [{ k: "b"|"a"|"m", text, sort }]
export function eventsFor(data, opts) {
  const { day, kinds, who, acc, showDead, lv, cu } = opts;
  const people = (Array.isArray(data.people) ? data.people : []).filter((p) => p && typeof p === "object" && typeof p.id === "string");
  const P = new Map(people.map((p) => [p.id, p]));
  let allowed = null;
  if (acc.scope) allowed = effective(data, acc.scope);
  const pick = Array.isArray(who) ? new Set(who) : null;
  const ok = (p) => !!p && !p.u && !p.c && (!allowed || allowed.has(p.id)) && (!pick || pick.has(p.id));
  // a "can view" member sees only people who have passed away, and only when the owner allows it
  const seen = (p) => acc.mode !== "view" || (showDead && isGone(p));
  const dw = cu && cu.dw === "own" ? String(cu.dwt || "").trim().slice(0, 40) : DEATH_WORDS[(cu && cu.dw) || "pa"] || "";
  const hon = (p) => (p.hn ? String(p.hn).slice(0, 40) : isGone(p) && cu ? String((p.s === "F" ? cu.hf || cu.hm : cu.hm || cu.hf) || "").slice(0, 40) : "");
  const name = (p) => (String(p.n || "").replace(/\s+/g, " ").trim() || "Someone") + (hon(p) ? " " + hon(p) : "");
  const out = [], y = day.getUTCFullYear();
  for (const p of people) {
    if (!ok(p) || !seen(p)) continue;
    if (kinds.includes("b") && !isGone(p) && falls(p.b, day) && lv === "show") {
      const by = year(p.b), age = by ? y - by : 0;
      out.push({ k: "b", sort: 0, text: name(p) + (age > 0 && age < 120 ? " turns " + age : " has a birthday") + calNote(p.cal, "b") });
    }
    if (kinds.includes("m") && falls(p.dd, day)) {
      const dy = year(p.dd), n = dy ? y - dy : 0;
      out.push({ k: "m", sort: 2, text: name(p) + (dw ? " (" + dw + ")" : "") + (n > 0 ? ", " + n + " year" + (n > 1 ? "s" : "") + " ago" : "") + calNote(p.cal, "dd") });
    }
  }
  if (kinds.includes("a")) for (const f of Array.isArray(data.fams) ? data.fams : []) {
    if (!f || !Array.isArray(f.p) || f.p.length < 2 || !falls(f.md, day)) continue;
    if (/^(divorced|separated|annulled)/i.test(String(f.st || ""))) continue;
    const [A, B] = f.p.map((id) => P.get(id));
    if (!ok(A) || !ok(B) || !seen(A) || !seen(B) || isGone(A) || isGone(B)) continue;
    const my = year(f.md), n = my ? y - my : 0, first = (p) => String(p.n || "Someone").trim().split(/\s+/)[0];
    out.push({ k: "a", sort: 1, text: first(A) + " and " + first(B) + (n > 0 ? ": " + n + " year" + (n > 1 ? "s" : "") + " married" : ": wedding anniversary") + calNote(f.cal, "md") });
  }
  return out;
}

const when = (lead) => (lead === 0 ? "Today" : lead === 1 ? "Tomorrow" : "In 7 days");
const dayLabel = (d) => d.getUTCDate() + " " + MONTH_NAMES[d.getUTCMonth()];
const livingPref = (text) => {
  // Settings > Living people (synced prefs): "show" | "year" | "hide"; anything but "show" keeps living birthdays out
  const s = safe(text);
  try {
    for (const g of Object.values((s && s.groups) || {})) {
      let v = g && g.v && g.v["family-archive-prefs"];
      if (typeof v === "string") v = safe(v);
      if (v && typeof v === "object" && ["show", "year", "hide"].includes(v.lv)) return v.lv;
    }
  } catch { /* default */ }
  return "show";
};

// one digest for one account: lines grouped by tree. Returns { text, count } or null when there is nothing to say.
export async function buildDigest(env, H, row, user, today) {
  const kinds = pickList(row.kinds, KINDS), leads = pickList(row.lead, LEADS, true), trees = safe(row.trees) || {}, lv = livingPref(user.settings);
  if (!kinds.length || !leads.length) return null;
  const blocks = [];
  let count = 0;
  for (const [id, who] of Object.entries(trees)) {
    if (!cleanId(id) || !(who === "all" || Array.isArray(who))) continue;
    const acc = await access(env, id, user.id);
    const t = acc && (await H.loadTree(env, id));
    if (!t || t.vault || t.pass_lock) continue;
    const data = H.safeJson(t.data);
    if (!data) continue;
    const lines = [];
    for (const lead of leads) {
      const day = new Date(today.getTime() + lead * 86400000);
      for (const e of eventsFor(data, { day, kinds, who, acc, showDead: !!t.show_dead, lv, cu: data.cu && typeof data.cu === "object" ? data.cu : null }).sort((a, b) => a.sort - b.sort))
        lines.push(when(lead) + " (" + dayLabel(day) + "): " + e.text);
    }
    if (!lines.length) continue;
    count += lines.length;
    blocks.push(H.treeTitle(t.data) + "\n" + lines.join("\n") + "\nOpen the tree: https://familyremnants.com/t/" + id);
  }
  if (!count) return null;
  let text = blocks.join("\n\n");
  const all = text.split("\n");
  if (all.length > MAX_LINES + 20) text = all.slice(0, MAX_LINES + 20).join("\n") + "\n…and more. Open your tree to see the rest.";
  return { text, count };
}

// the daily run: at most one email per account per day, to the account's own address only
export async function runReminders(env, H) {
  if (!env.RESEND_API_KEY || !(await H.db(env))) return 0;
  await schema(env);
  const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
  const iso = today.toISOString().slice(0, 10);
  const { results } = await env.DB.prepare("SELECT r.*, u.email AS email, u.settings AS settings, u.id AS uid FROM reminders r JOIN users u ON u.id = r.user_id WHERE r.on_ = 1 AND (r.last_sent IS NULL OR r.last_sent < ?) ORDER BY r.last_sent LIMIT ?").bind(iso, SEND_PER_RUN).all();
  let sent = 0;
  for (const r of results || []) {
    try {
      const d = await buildDigest(env, H, r, { id: r.uid, settings: r.settings }, today);
      if (!d) continue;
      const base = "https://familyremnants.com/reminders/off/" + r.token;
      const text = "Reminders for your family tree:\n\n" + d.text + "\n\nYou get this once a day, only when something is coming up, because you switched reminders on in Settings > General > Reminders.\nStop these emails with one tap: " + base;
      const ok = await H.sendMail(env, r.email, d.count === 1 ? "A family date is coming up" : "Family dates coming up", text, { "List-Unsubscribe": "<" + base + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
      if (ok) { await env.DB.prepare("UPDATE reminders SET last_sent = ? WHERE user_id = ?").bind(iso, r.user_id).run(); sent++; }
    } catch (e) { console.error("reminder", e); }
  }
  return sent;
}
