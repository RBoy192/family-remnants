// ---- change requests ("Suggest a change") ------------------------------------
// Relatives who can only look at the tree (view links, "Can view" invites, and "Own details" invites for people
// outside their own corner) suggest a change to someone: fix their details, or add a child or a husband or wife.
// Nothing in the tree changes until the owner approves it. Only the owner sees the queue and decides; when they
// approve, their own page makes the change as a normal edit (so it is saved, synced and logged in History like
// any other) and then marks the request approved here. A request holds only what the relative typed.
//
// Routes (worker.js): GET/POST <base>/api/requests, POST <base>/api/requests/<id> {action: approve|reject|withdraw|delete}.
// H = helpers from worker.js: { json, readJson, now, newKey, cleanName, tooMany, failed, loadTree, safeJson, mergedId, sha256 }.

const REQ_PER_TREE = 3000;          // open requests kept per tree
const TEXT_MAX = 200, NOTE_MAX = 2000;
const EDIT_KEYS = ["n", "k", "s", "b", "pl", "dd", "dp", "nt", "d"];
const ADD_KEYS = ["n", "s", "b", "pl", "d", "with"];
const KINDS = ["edit", "child", "spouse"];

let ready = false;
async function schema(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, tree_id TEXT NOT NULL, person TEXT NOT NULL, kind TEXT NOT NULL, changes TEXT NOT NULL, note TEXT, by_name TEXT, by_user TEXT, token TEXT, via TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', decided_at TEXT, decided_by TEXT, reason TEXT, applied TEXT)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS requests_tree ON requests (tree_id, created_at)"),
  ]);
  ready = true;
}

// who may suggest: anyone who can open the tree but not change that person
function canSuggest(ctx) { return ctx.mode === "view" || ctx.mode === "own"; }
function canDecide(ctx) { return ctx.mode === "owner"; }

function clean(v, max) { return String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, max); }

// only known fields, only plain text, nothing empty
export function cleanChanges(kind, ch) {
  const out = {};
  if (!ch || typeof ch !== "object") return out;
  for (const k of kind === "edit" ? EDIT_KEYS : ADD_KEYS) {
    if (!(k in ch)) continue;
    const v = ch[k];
    if (k === "s") { if (v === "M" || v === "F") out.s = v; }
    else if (k === "d") { if (v === 1 || v === "1" || v === true) out.d = 1; else if (kind === "edit" && (v === 0 || v === "0" || v === false)) out.d = 0; }
    else if (k === "with") { const w = String(v || ""); if (/^[A-Za-z0-9_-]{1,64}$/.test(w)) out.with = w; }
    else { const t = k === "nt" ? clean(v, NOTE_MAX) : clean(v, TEXT_MAX).replace(/\s+/g, " "); if (t) out[k] = t; }
  }
  return out;
}

async function token(request, H) {
  const t = String(request.headers.get("x-fr-token") || "");
  return /^[A-Za-z0-9_-]{20,80}$/.test(t) ? H.sha256("comment:" + t) : "";
}
function isMine(r, user, tk) { return !!((user && r.by_user === user.id) || (tk && r.token === tk)); }
function out(r, mine, owner) {
  return { id: r.id, person: r.person, kind: r.kind, ch: JSON.parse(r.changes || "{}"), note: r.note || "", by: r.by_name || "Someone", via: owner ? r.via : undefined,
    at: r.created_at, status: r.status, decided: r.decided_at || null, decidedBy: r.decided_by || null, reason: r.reason || "", applied: r.applied ? JSON.parse(r.applied) : null, mine };
}

export async function requestRoute(rest, method, request, env, ctx, url, user, cookieName, H) {
  await schema(env);
  if (rest === "/api/requests" && method === "GET") return list(request, env, ctx, user, H);
  if (rest === "/api/requests" && method === "POST") return add(request, env, ctx, url, user, cookieName, H);
  const m = rest.match(/^\/api\/requests\/([A-Za-z0-9_-]{8,40})$/);
  if (m && method === "POST") return change(request, env, ctx, url, user, m[1], H);
  return H.json({ error: "not_found" }, 404);
}

async function list(request, env, ctx, user, H) {
  const tk = await token(request, H), owner = canDecide(ctx);
  let rows;
  if (owner) rows = await env.DB.prepare("SELECT * FROM requests WHERE tree_id = ? AND (status = 'open' OR created_at > ?) ORDER BY created_at").bind(ctx.tree, new Date(Date.now() - 180 * 864e5).toISOString()).all();
  else if (canSuggest(ctx)) rows = await env.DB.prepare("SELECT * FROM requests WHERE tree_id = ? AND ((by_user IS NOT NULL AND by_user = ?) OR (token IS NOT NULL AND token = ?)) ORDER BY created_at").bind(ctx.tree, user ? user.id : "-", tk || "-").all();
  else return H.json({ requests: [], decide: false }, 200, { "cache-control": "no-store" });
  return H.json({ requests: rows.results.map((r) => out(r, isMine(r, user, tk), owner)), decide: owner }, 200, { "cache-control": "no-store" });
}

async function add(request, env, ctx, url, user, cookieName, H) {
  if (!canSuggest(ctx)) return H.json({ error: "not_allowed" }, 403);
  const body = await H.readJson(request, url);
  const kind = KINDS.includes(body.kind) ? body.kind : "";
  if (!kind) return H.json({ error: "kind" }, 400);
  let person = String(body.person || "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(person)) return H.json({ error: "person" }, 400);
  const ch = cleanChanges(kind, body.ch);
  const note = clean(body.note, NOTE_MAX);
  if (kind === "edit" && !Object.keys(ch).length) return H.json({ error: "empty" }, 400);
  if (kind !== "edit" && !ch.n) return H.json({ error: "need_new_name" }, 400);
  const name = user ? H.cleanName(user.name || user.email.split("@")[0]) : ctx.inviteName || cookieName || H.cleanName(body.name);
  if (!name || name.length < 2) return H.json({ error: "need_name" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "local", key = "request:" + ctx.tree + ":" + (user ? user.id : ip);
  if (await H.tooMany(env, key, 20)) return H.json({ error: "too_many" }, 429);
  const row = await H.loadTree(env, ctx.tree);
  const data = row && H.safeJson(row.data);
  if (data) person = H.mergedId(data, person);
  const people = data && Array.isArray(data.people) ? data.people : [];
  const p = people.find((q) => q && q.id === person);
  if (!p || p.c || !H.inScope(ctx, data, person)) return H.json({ error: "not_saved_yet" }, 404);
  if (ch.with && !(people.some((q) => q && q.id === ch.with) && H.inScope(ctx, data, ch.with))) delete ch.with;
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM requests WHERE tree_id = ? AND status = 'open'").bind(ctx.tree).first();
  if (count && count.n >= REQ_PER_TREE) return H.json({ error: "too_many_requests" }, 400);
  await H.failed(env, key, 10); // 20 suggestions per 10 minutes
  const r = { id: H.newKey().slice(0, 20), tree_id: ctx.tree, person, kind, changes: JSON.stringify(ch), note: note || null, by_name: name, by_user: user ? user.id : null,
    token: (await token(request, H)) || null, via: ctx.mode, created_at: H.now(), status: "open" };
  await env.DB.prepare("INSERT INTO requests (id, tree_id, person, kind, changes, note, by_name, by_user, token, via, created_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')")
    .bind(r.id, r.tree_id, r.person, r.kind, r.changes, r.note, r.by_name, r.by_user, r.token, r.via, r.created_at).run();
  if (H.notify) await H.notify("r", name);
  return H.json({ ok: true, request: out(r, true, false) });
}

async function change(request, env, ctx, url, user, id, H) {
  const body = await H.readJson(request, url), action = String(body.action || "");
  const r = await env.DB.prepare("SELECT * FROM requests WHERE id = ? AND tree_id = ?").bind(id, ctx.tree).first();
  if (!r) return H.json({ error: "not_found" }, 404);
  if (action === "approve" || action === "reject") {
    if (!canDecide(ctx)) return H.json({ error: "not_allowed" }, 403);
    if (r.status !== "open") return H.json({ error: "already_decided", status: r.status }, 409);
    const who = user ? H.cleanName(user.name || user.email.split("@")[0]) : "Tree owner";
    const applied = action === "approve" && Array.isArray(body.applied) ? JSON.stringify(body.applied.filter((k) => typeof k === "string" && k.length < 10).slice(0, 12)) : null;
    const res = await env.DB.prepare("UPDATE requests SET status = ?, decided_at = ?, decided_by = ?, reason = ?, applied = ? WHERE id = ? AND status = 'open'")
      .bind(action === "approve" ? "approved" : "rejected", H.now(), who, clean(body.reason, 500) || null, applied, id).run();
    if (res.meta.changes !== 1) return H.json({ error: "already_decided" }, 409);
    return H.json({ ok: true });
  }
  if (action === "withdraw") {
    // the relative who suggested it takes it back, while it is still waiting
    if (!isMine(r, user, await token(request, H))) return H.json({ error: "not_allowed" }, 403);
    if (r.status !== "open") return H.json({ error: "already_decided" }, 409);
    await env.DB.prepare("DELETE FROM requests WHERE id = ?").bind(id).run();
    return H.json({ ok: true });
  }
  if (action === "delete") {
    if (!canDecide(ctx)) return H.json({ error: "not_allowed" }, 403);
    await env.DB.prepare("DELETE FROM requests WHERE id = ?").bind(id).run();
    return H.json({ ok: true });
  }
  return H.json({ error: "action" }, 400);
}
