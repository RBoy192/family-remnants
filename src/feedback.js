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

// The Feedback tab on /admin: numbers (by type, unread, over time, by page), type/unread filters, search, sort, CSV export,
// mark read, reply by email, delete. Text is added with textContent only.
export const ADMIN_FEEDBACK_HTML = `<div class="stats" id="fbS"></div>
<div class="grid2"><section class="ss"><h2>Over the last 12 weeks</h2><div id="fbW"></div></section><section class="ss"><h2>By kind and by page</h2><div id="fbK"></div></section></div>
<section class="ss"><h2 id="fbH">Inbox</h2>
<p class="ssub">What people sent from <b>Send feedback</b>. Only the message, the page they were on and the site version are kept, plus a reply email if they typed one.</p>
<div class="tbar"><div class="fbf" role="group" aria-label="Filter feedback"><button type="button" class="btn pri" data-k="">All</button><button type="button" class="btn" data-k="idea">Ideas</button><button type="button" class="btn" data-k="problem">Problems</button><button type="button" class="btn" data-k="praise">Praise</button><button type="button" class="btn" data-k="unread">Unread</button></div>
<input type="search" id="fbQ" placeholder="Search messages" aria-label="Search feedback" autocomplete="off"><select id="fbO" aria-label="Sort feedback"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="unread">Unread first</option></select>
<button type="button" class="btn" id="fbX">Export CSV</button></div>
<ul class="fbl" id="fbL"><li class="fbe">Loading…</li></ul></section>`;

export const ADMIN_FEEDBACK_CSS = `.fbf{display:flex;gap:6px;flex-wrap:wrap}.fbf .btn,.tbar .btn{height:34px;padding:0 12px;font-size:13px}
.fbl{list-style:none;margin:0 0 24px;padding:0;display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr))}.fbl li{border:1px solid var(--line);border-radius:8px;padding:12px 14px;background:var(--card)}
.fbl li.new{border-inline-start:4px solid var(--fern)}.fbl .fbm{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0 10px;line-height:1.5}
.fbl .fbt{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12.5px;color:var(--muted)}.fbl .fbt b{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ink)}
.fbl .fba{display:flex;gap:6px;flex-wrap:wrap}.fbl .fba .btn{height:32px;padding:0 10px;font-size:13px}.fbl .fbe{color:var(--muted);grid-column:1/-1}`;

export const ADMIN_FEEDBACK_JS = `(function(){var L=document.getElementById("fbL");if(!L)return;var all=[],kind="",q="",ord="new",NS="http://www.w3.org/2000/svg";
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function tile(n,l,s){var d=el("div","stat");d.appendChild(el("b","",n));d.appendChild(el("span","",l));if(s)d.appendChild(el("small","",s));return d}
function bars(box,rows){box.textContent="";if(!rows.length){box.appendChild(el("p","empty2","Nothing yet."));return}var top=Math.max.apply(null,rows.map(function(r){return r[1]}))||1,u=el("ul","hb");
rows.forEach(function(r){var li=el("li"),b=el("span","hr"),i=el("i");i.style.width=Math.max(2,Math.round(r[1]/top*100))+"%";b.appendChild(i);li.appendChild(el("span","hl",r[0]));li.appendChild(b);li.appendChild(el("span","hn",r[1]));u.appendChild(li)});box.appendChild(u)}
function weeks(box){box.textContent="";var now=Date.now(),v=[];for(var w=11;w>=0;w--){var a=now-(w+1)*6048e5,b=now-w*6048e5;v.push(all.filter(function(i){var t=Date.parse(i.created_at);return t>a&&t<=b}).length)}
var mx=Math.max.apply(null,v.concat([1])),s=document.createElementNS(NS,"svg");s.setAttribute("viewBox","0 0 240 70");s.setAttribute("role","img");s.setAttribute("aria-label","Feedback per week for 12 weeks");
v.forEach(function(n,i){var r=document.createElementNS(NS,"rect"),h=Math.max(n?3:1,n/mx*54);r.setAttribute("x",i*20+3);r.setAttribute("width",14);r.setAttribute("y",60-h);r.setAttribute("height",h);r.setAttribute("rx",2);r.setAttribute("fill","var(--fern)");var t=document.createElementNS(NS,"title");t.textContent=n+" in week "+(i+1);r.appendChild(t);s.appendChild(r)});
s.style.cssText="width:100%;max-width:440px;height:auto;display:block";box.appendChild(s);box.appendChild(el("p","sm",v.reduce(function(a,b){return a+b},0)+" in 12 weeks, oldest week on the left"))}
function stats(){var un=all.filter(function(i){return!i.read_at}).length,d30=all.filter(function(i){return Date.now()-Date.parse(i.created_at)<2592e6}).length,em=all.filter(function(i){return i.email}).length;
var S=document.getElementById("fbS");S.textContent="";S.appendChild(tile(all.length,"Messages","all time"));S.appendChild(tile(un,"Unread",un?"waiting for you":"all caught up"));S.appendChild(tile(d30,"Last 30 days",""));S.appendChild(tile(em,"With a reply email",all.length?Math.round(em/all.length*100)+"% of messages":""));
var c={},p={};all.forEach(function(i){c[i.kind]=(c[i.kind]||0)+1;p[i.page]=(p[i.page]||0)+1});var k=document.getElementById("fbK");k.textContent="";
var h=el("h3","h3","Kind");k.appendChild(h);var a=el("div");k.appendChild(a);bars(a,["idea","problem","praise"].map(function(x){return[x,c[x]||0]}));
k.appendChild(el("h3","h3","Page they were on"));var b=el("div");k.appendChild(b);bars(b,Object.keys(p).map(function(x){return[x,p[x]]}).sort(function(x,y){return y[1]-x[1]}).slice(0,6));weeks(document.getElementById("fbW"))}
function view(){var s=q.toLowerCase(),n=all.filter(function(i){return(!kind||(kind==="unread"?!i.read_at:i.kind===kind))&&(!s||(i.message+" "+i.page).toLowerCase().indexOf(s)>-1)});
n.sort(function(a,b){if(ord==="unread"&&!a.read_at!==!b.read_at)return a.read_at?1:-1;var d=Date.parse(a.created_at)-Date.parse(b.created_at);return ord==="old"?d:-d});return n}
function draw(){stats();L.textContent="";var n=view(),un=all.filter(function(i){return!i.read_at}).length;document.getElementById("fbH").textContent="Inbox"+(un?" ("+un+" new)":"")+" · showing "+n.length;
var bd=document.getElementById("fbBadge");if(bd){bd.textContent=un?String(un):"";bd.hidden=!un}
if(!n.length){L.appendChild(el("li","fbe","Nothing here."));return}
n.forEach(function(i){var li=el("li",i.read_at?"":"new"),t=el("div","fbt");t.appendChild(el("b","",i.kind));
t.appendChild(el("span","","page: "+i.page));t.appendChild(el("span","","version "+i.ver));t.appendChild(el("span","",new Date(i.created_at).toLocaleString()));
li.appendChild(t);li.appendChild(el("p","fbm",i.message));var a=el("div","fba");
var r=el("button","btn",i.read_at?"Mark unread":"Mark read");r.type="button";r.onclick=function(){act(i,i.read_at?"unread":"read")};a.appendChild(r);
if(i.email){var m=el("a","btn","Reply by email");m.href="mailto:"+encodeURIComponent(i.email).replace(/%40/g,"@")+"?subject="+encodeURIComponent("Re: your Family Remnants feedback")+"&body="+encodeURIComponent("\\n\\n> "+i.message.slice(0,300).replace(/\\n/g,"\\n> "));a.appendChild(m)}
var d=el("button","btn","Delete");d.type="button";d.onclick=function(){act(i,"delete")};a.appendChild(d);li.appendChild(a);L.appendChild(li)})}
async function act(i,action){try{await post("/api/admin/feedback/"+i.id,{action:action});if(action==="delete")all=all.filter(function(x){return x!==i});else i.read_at=action==="read"?new Date().toISOString():null;draw()}catch(x){document.getElementById("err").textContent=x.message}}
document.querySelectorAll(".fbf .btn").forEach(function(b){b.onclick=function(){kind=b.dataset.k;document.querySelectorAll(".fbf .btn").forEach(function(o){o.classList.toggle("pri",o===b)});draw()}});
document.getElementById("fbQ").oninput=function(e){q=e.target.value.trim();draw()};document.getElementById("fbO").onchange=function(e){ord=e.target.value;draw()};
document.getElementById("fbX").onclick=function(){if(window.frCsv)window.frCsv("feedback",["Date","Kind","Page","Version","Read","Reply email","Message"],view().map(function(i){return[i.created_at,i.kind,i.page,i.ver,i.read_at?"yes":"no",i.email||"",i.message]}))};
fetch("/api/admin/feedback",{credentials:"same-origin"}).then(function(r){return r.json()}).then(function(j){all=j.items||[];draw()},function(){L.textContent="";L.appendChild(el("li","fbe","Could not load the feedback."))})})();`;
