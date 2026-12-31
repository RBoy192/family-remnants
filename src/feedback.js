// ---- feedback from people using the site ---------------------------------------------------------
// "Send feedback" (left menu, Settings, front-page and sign-in footers, Ctrl/Cmd+K) lets anyone, signed in or not,
// tell the site's owner what to improve. What is stored: the kind (idea, problem or praise), the message, an optional
// reply email the person typed, the name of the page they were on (a short word like "tree", never an address or a
// tree id) and the site version. No account, no tree data, no IP address. The owner reads it on /admin.
//
// Routes (worker.js): POST /api/feedback (anyone), GET /api/admin/feedback and POST /api/admin/feedback/<id> (owner only), page /feedback.
// H = helpers from worker.js: { json, readJson, now, newKey, tooMany, failed, isAdmin, sendMail }.

const KINDS = ["idea", "problem", "praise"];
const MSG_MAX = 2000, KEEP_MAX = 10000;

let ready = false;
async function schema(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, kind TEXT NOT NULL, page TEXT NOT NULL, ver TEXT NOT NULL, message TEXT NOT NULL, email TEXT, created_at TEXT NOT NULL, read_at TEXT)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS feedback_at ON feedback (created_at)"),
  ]);
  ready = true;
}

const clean = (v, max) => String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max);
const word = (v) => clean(v, 40).replace(/[^A-Za-z0-9 _-]/g, "").trim() || "unknown";
const okEmail = (e) => e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export async function feedbackSend(request, env, url, H, build) {
  await schema(env);
  const b = await H.readJson(request, url);
  // spam traps: a hidden field real people never fill in, and a form that was open for less than two seconds
  if (clean(b.website, 200) || (Number(b.t) >= 0 && Number(b.t) < 2000)) return H.json({ ok: true }); // pretend it worked
  const kind = KINDS.includes(b.kind) ? b.kind : "idea";
  const message = clean(b.message, MSG_MAX);
  if (message.length < 3) return H.json({ error: "Write a few words first." }, 400);
  if ((message.match(/https?:\/\//gi) || []).length > 2) return H.json({ error: "Please leave out web links." }, 400);
  const email = clean(b.email, 200).toLowerCase();
  if (email && !okEmail(email)) return H.json({ error: "That reply email doesn't look right. Fix it or leave it empty." }, 400);
  const ip = "fb:" + (request.headers.get("cf-connecting-ip") || "local");
  if ((await H.tooMany(env, ip, 5)) || (await H.tooMany(env, "fb:all", 200))) return H.json({ error: "You have sent a lot of feedback. Try again in an hour." }, 429);
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM feedback").first();
  if (count && count.n >= KEEP_MAX) return H.json({ error: "The inbox is full right now. Try again later." }, 503);
  const same = await env.DB.prepare("SELECT 1 FROM feedback WHERE message = ? AND created_at > ?").bind(message, new Date(Date.now() - 864e5).toISOString()).first();
  if (same) return H.json({ ok: true });
  await H.failed(env, ip, 60);
  await H.failed(env, "fb:all", 60);
  const id = H.newKey().slice(0, 16), page = word(b.page);
  await env.DB.prepare("INSERT INTO feedback (id, kind, page, ver, message, email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, kind, page, String(build || "").slice(0, 20), message, email || null, H.now()).run();
  // an email to the owner only when the site is set up for it (FEEDBACK_NOTIFY=1 and a mail key)
  if (env.FEEDBACK_NOTIFY === "1" && env.RESEND_API_KEY) {
    const to = String(env.ADMIN_EMAILS || "").split(",").map((e) => e.trim()).filter(Boolean)[0];
    if (to) await H.sendMail(env, to, "New feedback (" + kind + ")", "Page: " + page + "\n\n" + message + (email ? "\n\nReply to: " + email : "") + "\n\nRead it on " + url.origin + "/admin");
  }
  return H.json({ ok: true });
}

// the owner's inbox: list (newest first) and mark read / unread / delete
export async function feedbackAdmin(request, env, url, user, rest, method, H) {
  if (!(await H.isAdmin(env, user))) return H.json({ error: "Only the site's owner can do this." }, 403);
  await schema(env);
  if (rest === "/api/admin/feedback" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, kind, page, ver, message, email, created_at, read_at FROM feedback ORDER BY created_at DESC LIMIT 500").all();
    return H.json({ ok: true, items: results || [] }, 200, { "cache-control": "no-store" });
  }
  const m = /^\/api\/admin\/feedback\/([A-Za-z0-9_-]{8,40})$/.exec(rest);
  if (m && method === "POST") {
    const b = await H.readJson(request, url), act = String(b.action || "");
    if (act === "read" || act === "unread") await env.DB.prepare("UPDATE feedback SET read_at = ? WHERE id = ?").bind(act === "read" ? H.now() : null, m[1]).run();
    else if (act === "delete") await env.DB.prepare("DELETE FROM feedback WHERE id = ?").bind(m[1]).run();
    else return H.json({ error: "bad_action" }, 400);
    return H.json({ ok: true });
  }
  return H.json({ error: "not_found" }, 404);
}

// The Feedback box on /admin: type filter, mark read, reply by email, delete. Text is added with textContent only.
export const ADMIN_FEEDBACK_HTML = `<h1 id="fbH">Feedback</h1>
<p class="sub">What people sent from <b>Send feedback</b>. Only the message, the page they were on and the site version are kept, plus a reply email if they typed one.</p>
<div class="fbf" role="group" aria-label="Filter feedback"><button type="button" class="btn pri" data-k="">All</button><button type="button" class="btn" data-k="idea">Ideas</button><button type="button" class="btn" data-k="problem">Problems</button><button type="button" class="btn" data-k="praise">Praise</button><button type="button" class="btn" data-k="unread">Unread</button></div>
<ul class="fbl" id="fbL"><li class="fbe">Loading…</li></ul>`;

export const ADMIN_FEEDBACK_CSS = `.fbf{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px}.fbf .btn{height:34px;padding:0 12px;font-size:13px}
.fbl{list-style:none;margin:0 0 24px;padding:0;display:grid;gap:10px}.fbl li{border:1px solid var(--line);border-radius:8px;padding:12px 14px;background:var(--card)}
.fbl li.new{border-inline-start:4px solid var(--fern)}.fbl .fbm{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0 10px;line-height:1.5}
.fbl .fbt{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12.5px;color:var(--muted)}.fbl .fbt b{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ink)}
.fbl .fba{display:flex;gap:6px;flex-wrap:wrap}.fbl .fba .btn{height:32px;padding:0 10px;font-size:13px}.fbl .fbe{color:var(--muted)}`;

export const ADMIN_FEEDBACK_JS = `(function(){var L=document.getElementById("fbL");if(!L)return;var all=[],kind="";
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function draw(){L.textContent="";var n=all.filter(function(i){return!kind||(kind==="unread"?!i.read_at:i.kind===kind)});
var un=all.filter(function(i){return!i.read_at}).length;document.getElementById("fbH").textContent="Feedback"+(un?" ("+un+" new)":"");
if(!n.length){L.appendChild(el("li","fbe","Nothing here yet."));return}
n.forEach(function(i){var li=el("li",i.read_at?"":"new"),t=el("div","fbt");t.appendChild(el("b","",i.kind));
t.appendChild(el("span","","page: "+i.page));t.appendChild(el("span","","version "+i.ver));t.appendChild(el("span","",new Date(i.created_at).toLocaleString()));
li.appendChild(t);li.appendChild(el("p","fbm",i.message));var a=el("div","fba");
var r=el("button","btn",i.read_at?"Mark unread":"Mark read");r.type="button";r.onclick=function(){act(i,i.read_at?"unread":"read")};a.appendChild(r);
if(i.email){var m=el("a","btn","Reply by email");m.href="mailto:"+encodeURIComponent(i.email).replace(/%40/g,"@")+"?subject="+encodeURIComponent("Re: your Family Remnants feedback")+"&body="+encodeURIComponent("\\n\\n> "+i.message.slice(0,300).replace(/\\n/g,"\\n> "));a.appendChild(m)}
var d=el("button","btn","Delete");d.type="button";d.onclick=function(){act(i,"delete")};a.appendChild(d);li.appendChild(a);L.appendChild(li)})}
async function act(i,action){try{await post("/api/admin/feedback/"+i.id,{action:action});if(action==="delete")all=all.filter(function(x){return x!==i});else i.read_at=action==="read"?new Date().toISOString():null;draw()}catch(x){document.getElementById("err").textContent=x.message}}
document.querySelectorAll(".fbf .btn").forEach(function(b){b.onclick=function(){kind=b.dataset.k;document.querySelectorAll(".fbf .btn").forEach(function(o){o.classList.toggle("pri",o===b)});draw()}});
fetch("/api/admin/feedback",{credentials:"same-origin"}).then(function(r){return r.json()}).then(function(j){all=j.items||[];draw()},function(){L.textContent="";L.appendChild(el("li","fbe","Could not load the feedback."))})})();`;
