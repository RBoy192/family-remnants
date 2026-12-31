// The site owner's "Site numbers" page (/admin): counts, charts and a few plain-language hints about
// how the site is doing and where people get stuck.
//
// Privacy: everything here is an aggregate. Visits are one number per page per day. Alongside that we keep
// one number per day for a coarse device type (phone, tablet, computer, bot), the browser's main language and the
// kind of site a visit came from (search, social, direct, other). No cookie, no address, no browser string, no
// referrer address and nothing about who a visitor is is ever stored, and nothing leaves our own database
// (no third-party analytics).

const PAGES = new Set(["/", "/start", "/signup", "/login", "/download", "/privacy", "/terms", "/your-data", "/learn", "/how-it-works", "/guides"]);
const LOCAL_HOURS = 'document.querySelectorAll("[data-h]").forEach(e=>{const d=new Date(e.dataset.h+":00:00Z");if(!isNaN(d))e.textContent=d.toLocaleTimeString([],{hour:"numeric"})+e.dataset.sfx});';
const LANDING = new Set(["/", "/start"]);

let ready = false;
async function schema(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, path TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, path))"),
    // kind = device | lang | source, val = the coarse value, one count per day
    env.DB.prepare("CREATE TABLE IF NOT EXISTS visit_mix (day TEXT NOT NULL, kind TEXT NOT NULL, val TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, val))"),
    // hour = "2026-12-21T19" (UTC), landing-page visits per hour for the 24-hour chart
    env.DB.prepare("CREATE TABLE IF NOT EXISTS visits_hr (hour TEXT NOT NULL PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)"),
    // name = a thing that happened (share link opened, invite opened), one count per day
    env.DB.prepare("CREATE TABLE IF NOT EXISTS events (day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, name))"),
  ]);
  ready = true;
}

export function deviceKind(ua) {
  ua = String(ua || "");
  if (!ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|monitor|lighthouse|python-requests|curl\/|wget/i.test(ua)) return "bot";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "phone";
  return "computer";
}
// The first language tag of Accept-Language, reduced to the language. For Chinese only, the script or region
// is kept too, so Simplified, Traditional and Hong Kong/Macau can be told apart. Only the tag is used (no IP, no string).
// A tag shows the script and region a browser is set to, not the spoken dialect: zh-HK suggests Cantonese but does not prove it.
export function langKind(al) {
  const first = String(al || "").split(",")[0].split(";")[0].trim().toLowerCase().replace(/_/g, "-");
  const m = /^([a-z]{2,3})((?:-[a-z0-9]{2,8})*)$/.exec(first);
  if (!m) return "none";
  const base = m[1];
  if (base !== "zh") return base;
  const subs = m[2].split("-").filter(Boolean);
  const region = subs.find((s) => /^[a-z]{2}$/.test(s) || /^\d{3}$/.test(s)) || "";
  if (["hk", "mo"].includes(region)) return "zh-hk";
  if (subs.includes("hant") || region === "tw") return "zh-tw";
  if (subs.includes("hans") || ["cn", "sg"].includes(region)) return "zh-cn";
  return "zh";
}
export function sourceKind(ref, host) {
  if (!ref) return "direct";
  let h = "";
  try { h = new URL(ref).hostname.toLowerCase(); } catch { return "direct"; }
  if (h === host || h.endsWith("." + host)) return "internal";
  if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave|yandex|baidu|kagi|startpage|qwant)\./.test(h)) return "search";
  if (/(^|\.)(facebook|instagram|twitter|x|t|reddit|linkedin|pinterest|tiktok|youtube|youtu|whatsapp|telegram|snapchat|threads|bsky|mastodon)\.(com|co|me|be|app|social)$/.test(h) || h === "t.co" || h === "l.facebook.com") return "social";
  return "other";
}

// called for every GET; cheap, runs after the response is on its way
export async function trackVisit(env, request) {
  const url = new URL(request.url), pn = url.pathname.replace(/(.)\/+$/, "$1");
  const day = new Date().toISOString().slice(0, 10);
  const listed = PAGES.has(pn) || /^\/guides\/[\w-]+$/.test(pn);
  const opened = /^\/s\/[\w-]{16,}$/.test(pn) ? "share-link-opened" : /^\/i\/[\w-]{16,}$/.test(pn) ? "invite-opened" : "";
  if (!listed && !opened) return;
  await schema(env);
  const st = [];
  if (listed) st.push(env.DB.prepare("INSERT INTO visits (day, path, n) VALUES (?, ?, 1) ON CONFLICT(day, path) DO UPDATE SET n = n + 1").bind(day, pn));
  if (opened) st.push(env.DB.prepare("INSERT INTO events (day, name, n) VALUES (?, ?, 1) ON CONFLICT(day, name) DO UPDATE SET n = n + 1").bind(day, opened));
  if (LANDING.has(pn)) {
    st.push(env.DB.prepare("INSERT INTO visits_hr (hour, n) VALUES (?, 1) ON CONFLICT(hour) DO UPDATE SET n = n + 1").bind(new Date().toISOString().slice(0, 13)));
    const dev = deviceKind(request.headers.get("user-agent"));
    const mix = (kind, val) => env.DB.prepare("INSERT INTO visit_mix (day, kind, val, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, kind, val) DO UPDATE SET n = n + 1").bind(day, kind, val);
    st.push(mix("device", dev));
    if (dev !== "bot") { st.push(mix("lang", langKind(request.headers.get("accept-language")))); st.push(mix("source", sourceKind(request.headers.get("referer"), url.hostname.toLowerCase()))); }
  }
  await env.DB.batch(st);
}

// ---- drawing helpers (inline SVG and plain HTML, no libraries) ----------------------------------------------------

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const niceMax = (m) => { if (m <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
const shortDay = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// a line over time; pts = [{k:"2026-12-01", v:3 | null, t:"Dec 1"}]. null = not counted yet, so the line has a gap there
function lineChart(title, pts, unit, note, range) {
  const W = 600, H = 150, L = 30, B = 20, T = 8, R = 8, n = pts.length;
  const vals = pts.map((x) => x.v || 0), mx = niceMax(Math.max(0, ...vals)), ih = H - B - T, step = (W - L - R) / (n - 1);
  const px = (i) => L + i * step, py = (v) => T + ih - (v / mx) * ih;
  const total = vals.reduce((a, b) => a + b, 0);
  let g = "";
  for (const f of [0, 0.5, 1]) { const y = T + ih - ih * f; g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="gl"/><text x="${L - 4}" y="${y + 3}" class="ax" text-anchor="end">${fmt(Math.round(mx * f))}</text>`; }
  let run = [];
  const flush = () => { if (run.length) { const q = run.map((i) => px(i).toFixed(1) + "," + py(pts[i].v).toFixed(1)).join(" "); g += `<polygon points="${px(run[0]).toFixed(1)},${T + ih} ${q} ${px(run[run.length - 1]).toFixed(1)},${T + ih}" class="area"/><polyline points="${q}" class="line"/>`; } run = []; };
  pts.forEach((x, i) => { if (x.v == null) flush(); else run.push(i); }); flush();
  pts.forEach((x, i) => { if (x.v != null) g += `<circle cx="${px(i).toFixed(1)}" cy="${py(x.v).toFixed(1)}" r="${x.v ? 2.6 : 1.6}" class="dot"><title${x.h ? ` data-h="${x.h}" data-sfx=": ${fmt(x.v)} ${esc(unit)}"` : ""}>${esc(x.t)}: ${fmt(x.v)} ${esc(unit)}</title></circle>`; });
  const first = pts.findIndex((x) => x.v == null) === 0 ? pts.findIndex((x) => x.v != null) : -1;
  if (first !== 0 && pts[0].v == null) g += `<text x="${L + 4}" y="${T + ih - 6}" class="ax">${first < 0 ? "not counted yet" : "not counted before here"}</text>`;
  [0, Math.floor((n - 1) / 2), n - 1].forEach((i, k) => { g += `<text x="${px(i)}" y="${H - 5}" class="ax" text-anchor="${k === 0 ? "start" : k === 2 ? "end" : "middle"}"${pts[i].h ? ` data-h="${pts[i].h}" data-sfx=""` : ""}>${esc(pts[i].t)}</text>`; });
  return `<figure class="ch"><figcaption><b>${esc(title)}</b><span>${fmt(total)} ${esc(total === 1 ? unit.replace(/s$/, "") : unit)}${range ? " in the " + esc(range) : ""}${note ? " · " + esc(note) : ""}</span></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}: ${fmt(total)} ${esc(unit)}">${g}</svg></figure>`;
}

// horizontal bars as HTML so the numbers stay real text; rows = [{label, n, note?}]
function hbars(rows, opt = {}) {
  const top = Math.max(1, ...rows.map((r) => r.n)), base = opt.base || 0;
  if (!rows.length || !rows.some((r) => r.n)) return `<p class="empty2">Nothing yet.</p>`;
  return `<ul class="hb">${rows.map((r) => `<li><span class="hl">${esc(r.label)}</span><span class="hr"><i style="width:${Math.max(r.n ? 2 : 0, Math.round((r.n / top) * 100))}%"></i></span><span class="hn">${fmt(r.n)}${base ? ` <small>${pct(r.n, base)}%</small>` : ""}${r.note ? ` <small>${esc(r.note)}</small>` : ""}</span></li>`).join("")}</ul>`;
}

const LANGS = { en: "English", es: "Spanish", fr: "French", de: "German", pt: "Portuguese", it: "Italian", ar: "Arabic", fa: "Persian", ur: "Urdu", hi: "Hindi", bn: "Bengali", tr: "Turkish", ru: "Russian", uk: "Ukrainian", pl: "Polish", nl: "Dutch", zh: "Chinese (variant not recorded)", "zh-cn": "Chinese (Simplified)", "zh-tw": "Chinese (Traditional)", "zh-hk": "Chinese (Traditional, Hong Kong/Macau)", ja: "Japanese", ko: "Korean", vi: "Vietnamese", id: "Indonesian", th: "Thai", he: "Hebrew", sv: "Swedish", el: "Greek", ro: "Romanian", cs: "Czech", hu: "Hungarian", tl: "Filipino", fil: "Filipino", ku: "Kurdish", none: "Not sent" };
const SRC = { direct: "Typed or bookmarked", search: "Search engine", social: "Social sites", other: "Other websites", internal: "From our own pages" };
const DEV = { phone: "Phone", tablet: "Tablet", computer: "Computer", bot: "Bots and previews" };
const PATHN = { "/": "Front page", "/start": "Starter tree (/start)", "/signup": "Sign-up page", "/login": "Log-in page", "/download": "Download page", "/privacy": "Privacy policy", "/terms": "Terms", "/your-data": "Your Data page", "/learn": "Learn page", "/how-it-works": "How it works", "/guides": "Guides index" };

export async function adminStats(env, ensureSchema, build = "") {
  if (ensureSchema) await ensureSchema(env);
  await schema(env);
  const DAYS = 30, today = new Date();
  const dayStr = (k) => new Date(today.getTime() - k * 864e5).toISOString().slice(0, 10);
  const since = dayStr(DAYS - 1), since7 = dayStr(6), iso = (k) => new Date(today.getTime() - k * 864e5).toISOString();
  const safe = async (p, d) => { try { return await p; } catch { return d; } };
  const one = (sql, ...b) => safe(env.DB.prepare(sql).bind(...b).first().then((r) => r || {}), {});
  const all = (sql, ...b) => safe(env.DB.prepare(sql).bind(...b).all().then((r) => r.results || []), []);
  const hr0 = new Date(Date.now() - 23 * 36e5).toISOString().slice(0, 13);
  const live = "('active','trialing','past_due')";

  const [users, signupDays, treeDays, visitDays, pathRows, mixRows, eventRows, sizeRows, treeOwners, subs, shared, billRows, linkRows, memberRows, comments, reqRows, fileRow, backupRow, cloudRows, totpRow, passRow, retRow, vAll, deadRow, sharedOwners, visitHrs, signupHrs, treeHrs, hrAll] = await Promise.all([
    all("SELECT created_at, recovery_ok, totp_on, COALESCE(last_login, (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = users.id)) AS ll, (SELECT COUNT(*) FROM trees t WHERE t.owner_id = users.id AND t.deleted_at IS NULL) AS nt FROM users"),
    all("SELECT substr(created_at,1,10) d, COUNT(*) c FROM users WHERE created_at >= ? GROUP BY d", since),
    all("SELECT substr(created_at,1,10) d, COUNT(*) c FROM trees WHERE created_at >= ? AND deleted_at IS NULL GROUP BY d", since),
    all("SELECT day d, SUM(n) c FROM visits WHERE day >= ? AND path IN ('/','/start') GROUP BY day", since),
    all("SELECT path, SUM(n) c FROM visits WHERE day >= ? GROUP BY path ORDER BY c DESC", since),
    all("SELECT kind, val, SUM(n) c FROM visit_mix WHERE day >= ? GROUP BY kind, val ORDER BY c DESC", since),
    all("SELECT name, SUM(n) c FROM events WHERE day >= ? GROUP BY name", since),
    all("SELECT json_array_length(json_extract(data,'$.people')) n FROM trees WHERE deleted_at IS NULL LIMIT 3000"),
    all("SELECT owner_id, COUNT(*) c FROM trees WHERE deleted_at IS NULL AND owner_id IS NOT NULL GROUP BY owner_id"),
    one(`SELECT COUNT(*) c FROM billing WHERE status IN ${live}`),
    one(`SELECT COUNT(*) c FROM plan_members WHERE owner_id IN (SELECT user_id FROM billing WHERE status IN ${live})`),
    all("SELECT status, interval, COUNT(*) c FROM billing GROUP BY status, interval"),
    all("SELECT mode, COUNT(*) c FROM links WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) GROUP BY mode", iso(0)),
    all("SELECT role, COUNT(*) c, SUM(CASE WHEN user_id IS NOT NULL THEN 1 ELSE 0 END) joined FROM members WHERE removed_at IS NULL GROUP BY role"),
    one("SELECT COUNT(*) c FROM comments WHERE deleted_at IS NULL"),
    all("SELECT status, COUNT(*) c FROM requests GROUP BY status"),
    one("SELECT COUNT(*) c, COALESCE(SUM(size),0) b FROM files"),
    one("SELECT COUNT(*) c, COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END),0) w FROM backups", iso(7)),
    all("SELECT provider, COUNT(*) c FROM cloud_links GROUP BY provider"),
    one("SELECT COUNT(*) c FROM users WHERE totp_on IS NOT NULL"),
    one("SELECT COUNT(*) c FROM trees WHERE deleted_at IS NULL AND pass_lock IS NOT NULL"),
    one("SELECT COUNT(*) c FROM users WHERE julianday(COALESCE(last_login, created_at)) - julianday(created_at) >= 1"),
    one("SELECT MIN(day) since FROM visits"),
    one("SELECT COUNT(*) c FROM trees WHERE deleted_at IS NOT NULL"),
    one("SELECT COUNT(DISTINCT t.owner_id) c FROM trees t WHERE t.deleted_at IS NULL AND (EXISTS (SELECT 1 FROM links l WHERE l.tree_id = t.id AND l.revoked_at IS NULL AND l.mode IN ('view','edit')) OR EXISTS (SELECT 1 FROM members m WHERE m.tree_id = t.id AND m.removed_at IS NULL))"),
    all("SELECT hour d, n c FROM visits_hr WHERE hour >= ?", hr0),
    all("SELECT substr(created_at,1,13) d, COUNT(*) c FROM users WHERE created_at >= ? GROUP BY d", hr0),
    all("SELECT substr(created_at,1,13) d, COUNT(*) c FROM trees WHERE created_at >= ? AND deleted_at IS NULL GROUP BY d", hr0),
    one("SELECT MIN(hour) since FROM visits_hr"),
  ]);

  // ---- series
  const series = (rows) => { const m = new Map(rows.map((r) => [r.d, Number(r.c) || 0])); return Array.from({ length: DAYS }, (_, i) => { const d = dayStr(DAYS - 1 - i); return { d, v: m.get(d) || 0 }; }); };
  const vSeries = series(visitDays), sSeries = series(signupDays), tSeries = series(treeDays);
  const sum = (s, from) => s.filter((x) => x.d >= from).reduce((a, x) => a + x.v, 0);
  const v7 = sum(vSeries, since7), v30 = sum(vSeries, since), s7 = sum(sSeries, since7), s30 = sum(sSeries, since);
  const vToday = vSeries[DAYS - 1].v;

  // ---- people
  const nUsers = users.length;
  const ago = (iso0) => (iso0 ? (Date.now() - Date.parse(iso0)) / 864e5 : Infinity);
  const act1 = users.filter((u) => ago(u.ll) < 1).length, act7 = users.filter((u) => ago(u.ll) < 7).length, act30 = users.filter((u) => ago(u.ll) < 30).length;
  const withTree = users.filter((u) => u.nt > 0).length;
  const recov = users.filter((u) => u.recovery_ok).length;
  const trees = treeOwners.reduce((a, r) => a + r.c, 0);
  const sizes = sizeRows.map((r) => Number(r.n) || 0);
  const treeCount = sizes.length || trees;
  const totalPeople = sizes.reduce((a, b) => a + b, 0);
  const median = sizes.length ? [...sizes].sort((a, b) => a - b)[Math.floor(sizes.length / 2)] : 0;
  const bucket = (lo, hi) => sizes.filter((n) => n >= lo && n <= hi).length;
  const sizeBars = [{ label: "Empty or 1 person", n: bucket(0, 1) }, { label: "2 to 9 people", n: bucket(2, 9) }, { label: "10 to 49 people", n: bucket(10, 49) }, { label: "50 to 199 people", n: bucket(50, 199) }, { label: "200 or more", n: bucket(200, 1e9) }];
  const noTree = nUsers - withTree;

  // ---- mix
  const mix = (kind) => mixRows.filter((r) => r.kind === kind).map((r) => ({ val: r.val, n: Number(r.c) || 0 }));
  const dev = mix("device"), devTot = dev.reduce((a, r) => a + r.n, 0), devHuman = devTot - (dev.find((r) => r.val === "bot") || { n: 0 }).n;
  const lang = mix("lang").sort((a, b) => b.n - a.n), langTot = lang.reduce((a, r) => a + r.n, 0);
  const langTop = lang.slice(0, 8).map((r) => ({ label: LANGS[r.val] || r.val.toUpperCase(), n: r.n }));
  const langRest = lang.slice(8).reduce((a, r) => a + r.n, 0); if (langRest) langTop.push({ label: "Everything else", n: langRest });
  const src = mix("source").filter((r) => r.val !== "internal"), srcTot = src.reduce((a, r) => a + r.n, 0);
  const phoneShare = pct((dev.find((r) => r.val === "phone") || { n: 0 }).n + (dev.find((r) => r.val === "tablet") || { n: 0 }).n, devHuman);
  const botShare = pct((dev.find((r) => r.val === "bot") || { n: 0 }).n, devTot);

  // ---- pages & events
  const pv = (p) => Number((pathRows.find((r) => r.path === p) || {}).c) || 0;
  const ev = (nm) => Number((eventRows.find((r) => r.name === nm) || {}).c) || 0;
  const pageBars = pathRows.slice(0, 10).map((r) => ({ label: PATHN[r.path] || r.path, n: Number(r.c) || 0 }));

  // ---- journey of an account
  const funnelAcc = [
    { label: "Made an account", n: nUsers },
    { label: "Made a tree", n: withTree },
    { label: "Tree has 10 or more people", n: (await one("SELECT COUNT(DISTINCT owner_id) c FROM trees WHERE deleted_at IS NULL AND owner_id IS NOT NULL AND json_array_length(json_extract(data,'$.people')) >= 10")).c || 0 },
    { label: "Shared it or invited a relative", n: sharedOwners.c || 0 },
    { label: "Came back on another day", n: retRow.c || 0 },
    { label: "Saved a recovery code", n: recov },
    { label: "Turned on 2 Factor Authentication", n: totpRow.c || 0 },
  ];
  const funnelWeb = [
    { label: "Front page and /start visits", n: v30 },
    { label: "Sign-up page views", n: pv("/signup") },
    { label: "Accounts made", n: s30 },
  ];

  // ---- links / sharing
  const linkMode = (m) => Number((linkRows.find((r) => r.mode === m) || {}).c) || 0;
  const roleN = (r) => memberRows.find((x) => x.role === r) || {};
  const memTotal = memberRows.reduce((a, r) => a + r.c, 0), memJoined = memberRows.reduce((a, r) => a + (Number(r.joined) || 0), 0);
  const reqN = (s) => Number((reqRows.find((r) => r.status === s) || {}).c) || 0;

  // ---- plus
  const billBars = billRows.filter((r) => r.status && r.status !== "none").map((r) => ({ label: r.status + (r.interval ? " · " + r.interval : ""), n: r.c }));

  // ---- hints: what the numbers suggest
  const hints = [];
  if (nUsers >= 3 && noTree / nUsers >= 0.2) hints.push(`${pct(noTree, nUsers)}% of accounts (${noTree}) never made a tree. A shorter first step, or a reminder email, could bring them back.`);
  if (nUsers >= 3 && pct(retRow.c || 0, nUsers) < 50) hints.push(`Only ${pct(retRow.c || 0, nUsers)}% of accounts came back on a later day. What they do in the first visit matters most.`);
  if (pv("/signup") >= 10 && s30 / pv("/signup") < 0.15) hints.push(`${fmt(pv("/signup"))} people opened the sign-up page but only ${fmt(s30)} made an account (${pct(s30, pv("/signup"))}%). Check the sign-up form for friction.`);
  if (v30 >= 20 && s30 / v30 < 0.03) hints.push(`${pct(s30, v30)}% of front page visits turn into accounts (${fmt(s30)} of ${fmt(v30)}). The front page is the biggest lever for growth.`);
  if (devHuman >= 10 && phoneShare >= 40) hints.push(`${phoneShare}% of real visitors are on a phone or tablet, so the phone version deserves equal care.`);
  if (devTot >= 20 && botShare >= 30) hints.push(`${botShare}% of landing-page visits are bots or link previews, so the visits number overstates real people.`);
  if (langTot >= 10) { const non = lang.filter((r) => r.val !== "en" && r.val !== "none").reduce((a, r) => a + r.n, 0); if (pct(non, langTot) >= 25) hints.push(`${pct(non, langTot)}% of visitors browse in a language other than English. The language picker and translated guides are worth keeping polished.`); }
  if (srcTot >= 10 && pct((src.find((r) => r.val === "direct") || { n: 0 }).n, srcTot) >= 70) hints.push(`${pct((src.find((r) => r.val === "direct") || { n: 0 }).n, srcTot)}% of visits come with no referrer (typed, bookmarked or from an app). Few arrive from search or social sites yet.`);
  if (nUsers >= 3 && (sharedOwners.c || 0) / Math.max(1, withTree) < 0.5) hints.push(`Only ${sharedOwners.c || 0} of ${withTree} account owners with a tree have shared it. Trees grow when relatives are invited.`);
  if (memTotal && memJoined / memTotal < 0.5) hints.push(`${memTotal - memJoined} of ${memTotal} invited relatives haven't joined yet. A nudge or an easier invite message may help.`);
  if (reqN("open")) hints.push(`${reqN("open")} suggested change${reqN("open") === 1 ? " is" : "s are"} waiting for an owner to review.`);
  if (nUsers >= 3 && pct(recov, nUsers) < 80) hints.push(`${nUsers - recov} account${nUsers - recov === 1 ? " hasn't" : "s haven't"} saved a recovery code. They are the ones who will need a reset link.`);
  if (!hints.length) hints.push("Nothing stands out yet. More visits and accounts will make these hints sharper.");

  // the three ranges: 24 hours (by hour), 7 days and 30 days (by day). Visits before counting began are left blank, not zero.
  const mk = (rows, keys, startKey) => { const m = new Map(rows.map((r) => [r.d, Number(r.c) || 0])); return keys.map((k) => ({ k: k.k, t: k.t, h: k.h, v: startKey && k.k < startKey ? null : m.get(k.k) || 0 })); };
  const dKeys = (n) => Array.from({ length: n }, (_, i) => { const d = dayStr(n - 1 - i); return { k: d, t: shortDay(d) }; });
  const hKeys = Array.from({ length: 24 }, (_, i) => { const h = new Date(Date.now() - (23 - i) * 36e5).toISOString().slice(0, 13); return { k: h, h, t: ((+h.slice(11) % 12) || 12) + (+h.slice(11) < 12 ? " AM" : " PM") + " UTC" }; });
  const vStart = vAll.since || "9999", hStart = hrAll.since || "9999";
  const ranges = [
    { id: "24h", label: "Last 24 hours", rl: "last 24 hours", v: mk(visitHrs, hKeys, hStart), s: mk(signupHrs, hKeys), t: mk(treeHrs, hKeys), vNote: hrAll.since ? "" : "hourly counting starts now" },
    { id: "7d", label: "Last 7 days", rl: "last 7 days", v: mk(visitDays, dKeys(7), vStart), s: mk(signupDays, dKeys(7)), t: mk(treeDays, dKeys(7)), vNote: "" },
    { id: "30d", label: "Last 30 days", rl: "last 30 days", v: mk(visitDays, dKeys(30), vStart), s: mk(signupDays, dKeys(30)), t: mk(treeDays, dKeys(30)), vNote: "" },
  ];
  const rangeTabs = `<div class="tabs" role="tablist">${ranges.map((r, i) => `<button type="button" role="tab" data-tab="${r.id}" aria-selected="${i === 2}">${r.label}</button>`).join("")}</div><script>document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.setAttribute("aria-selected",x===b));document.querySelectorAll("[data-rg]").forEach(r=>r.hidden=r.dataset.rg!==b.dataset.tab)})</script>`;
  const tile = (n, label, note) => `<div class="stat"><b>${typeof n === "string" ? esc(n) : fmt(n)}</b><span>${esc(label)}</span>${note ? `<small>${esc(note)}</small>` : ""}</div>`;
  const sec = (h, inner, sub) => `<section class="ss"><h2>${esc(h)}</h2>${sub ? `<p class="ssub">${esc(sub)}</p>` : ""}${inner}</section>`;
  const css = `<style>
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 22px}.stat{border:1px solid var(--line,#d9d4c7);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:2px}.stat b{font:600 1.7rem/1.1 "Source Serif 4",Georgia,serif}.stat span{font-size:.85rem}.stat small{font-size:.75rem;opacity:.7}
.ss{margin:26px 0 0}.ss h2{font:600 1.2rem "Source Serif 4",Georgia,serif;margin:0 0 2px}.ssub{color:var(--muted);font-size:.85rem;margin:0 0 10px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px 26px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}.tabs button{font:500 .85rem Inter,system-ui,sans-serif;padding:6px 12px;border:1px solid var(--line);border-radius:999px;background:none;color:var(--ink);cursor:pointer}.tabs button[aria-selected=true]{background:var(--fern);border-color:var(--fern);color:var(--fern-ink,#fff)}
.ch{margin:0 0 14px}.ch figcaption{display:flex;flex-direction:column;gap:0;font-size:.85rem;margin:0 0 4px}.ch figcaption span{color:var(--muted)}.ch svg{width:100%;height:auto;display:block}
.ch .line{fill:none;stroke:var(--fern);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.ch .area{fill:var(--fern);opacity:.1}.ch .dot{fill:var(--fern)}.ch .gl{stroke:var(--line);stroke-width:1}.ch .ax{fill:var(--muted);font:10px Inter,system-ui,sans-serif}
.hb{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px}.hb li{display:grid;grid-template-columns:minmax(90px,38%) 1fr auto;gap:8px;align-items:center;font-size:.86rem}
.hl{overflow:hidden;text-overflow:ellipsis}.hr{height:10px;border-radius:5px;background:color-mix(in srgb,var(--line) 70%,transparent);overflow:hidden}.hr i{display:block;height:100%;border-radius:5px;background:var(--fern)}
.hn{font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}.hn small,.empty2{color:var(--muted);font-size:.78rem}
.hints{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}.hints li{border-left:3px solid var(--gold);background:var(--paper);padding:8px 12px;border-radius:0 8px 8px 0;font-size:.9rem}
.h3{font:600 .9rem Inter,system-ui,sans-serif;margin:0 0 8px;color:var(--muted)}.sm{font-size:.8rem;color:var(--muted);margin:6px 0 0}
</style>`;  // ---- extra data for the tabbed page -----------------------------------------------------------------
  const nowIso = new Date().toISOString();
  const FREE_CAP = 20 * 1048576, PLUS_CAP = 10 * 1073741824, FREE_PEOPLE = 250;
  const accSql = `SELECT u.id, u.email, u.name, u.created_at, u.recovery_ok, u.totp_on,
    COALESCE(u.last_login, (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.id)) ll,
    (SELECT COUNT(*) FROM trees t WHERE t.owner_id = u.id AND t.deleted_at IS NULL) nt,
    (SELECT COALESCE(SUM(json_array_length(json_extract(t.data,'$.people'))),0) FROM trees t WHERE t.owner_id = u.id AND t.deleted_at IS NULL) np,
    (SELECT COALESCE(SUM(f.size),0) FROM files f WHERE f.tree_id IN (SELECT t.id FROM trees t WHERE t.owner_id = u.id)) fb,
    (SELECT b.status FROM billing b WHERE b.user_id = u.id) bs,
    (SELECT b.interval FROM billing b WHERE b.user_id = u.id) bi,
    (SELECT COUNT(*) FROM plan_members pm WHERE pm.email = u.email) pm
    FROM users u ORDER BY u.created_at DESC LIMIT 5000`;
  const accSimple = `SELECT u.id, u.email, u.name, u.created_at, u.recovery_ok, u.totp_on,
    COALESCE(u.last_login, (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.id)) ll,
    (SELECT COUNT(*) FROM trees t WHERE t.owner_id = u.id AND t.deleted_at IS NULL) nt
    FROM users u ORDER BY u.created_at DESC LIMIT 5000`;
  const counted = ["users", "trees", "versions", "files", "backups", "comments", "feedback", "link_opens", "sessions"];
  const [accRaw, fbKinds, billAll, resetsOpen, passkeyRow, lastBackup, ...tcounts] = await Promise.all([
    all(accSql).then((r) => (r.length ? r : all(accSimple))),
    all("SELECT kind, COUNT(*) c, SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END) u FROM feedback GROUP BY kind"),
    all("SELECT status, interval, amount, period_end, cancel_at_end FROM billing"),
    one("SELECT COUNT(*) c FROM resets WHERE used_at IS NULL AND expires_at > ?", nowIso),
    one("SELECT COUNT(DISTINCT user_id) c FROM passkeys"),
    one("SELECT MAX(created_at) m FROM backups"),
    ...counted.map((t) => one(`SELECT COUNT(*) c FROM ${t}`)),
  ]);
  const accounts = accRaw.map((u) => {
    const own = u.bs && ["active", "trialing", "past_due"].includes(u.bs);
    const plan = own ? "plus" : Number(u.pm) > 0 ? "seat" : "free";
    return { id: u.id, name: u.name || "", email: u.email, joined: String(u.created_at || "").slice(0, 10), last: u.ll || "", trees: Number(u.nt) || 0, people: Number(u.np) || 0, bytes: Number(u.fb) || 0, plan, interval: own ? u.bi || "" : "", rec: u.recovery_ok ? 1 : 0, tfa: u.totp_on ? 1 : 0 };
  });
  const fbTotal = fbKinds.reduce((a, r) => a + (Number(r.c) || 0), 0), fbUnread = fbKinds.reduce((a, r) => a + (Number(r.u) || 0), 0);

  // Plus numbers
  const live2 = billAll.filter((r) => ["active", "trialing", "past_due"].includes(r.status));
  const perMonth = (r) => (Number(r.amount) || (r.interval === "year" ? 19900 : 1900)) / (r.interval === "year" ? 12 : 1) / 100;
  const mrr = live2.reduce((a, r) => a + perMonth(r), 0);
  const cancelling = live2.filter((r) => r.cancel_at_end).length;
  const renew30 = live2.filter((r) => !r.cancel_at_end && r.period_end && r.period_end <= iso(-30) && r.period_end >= nowIso);
  const monthly = live2.filter((r) => r.interval !== "year").length, yearly = live2.filter((r) => r.interval === "year").length;
  const plusN = accounts.filter((a) => a.plan === "plus").length, seatN = accounts.filter((a) => a.plan === "seat").length, freeN = accounts.filter((a) => a.plan === "free").length;
  const capOf = (a) => (a.plan === "free" ? FREE_CAP : PLUS_CAP);
  const nearLimit = accounts.filter((a) => a.plan === "free" && a.people >= 200 && a.people < FREE_PEOPLE).length;
  const overLimit = accounts.filter((a) => a.plan === "free" && a.people >= FREE_PEOPLE).length;
  const storeNear = accounts.filter((a) => a.bytes >= 0.8 * capOf(a)).length;
  const money = (n) => "$" + Math.round(n).toLocaleString("en-US");

  // storage
  const totalBytes = accounts.reduce((a, x) => a + x.bytes, 0) || Number(fileRow.b) || 0;
  const mb = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB" : (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB");
  const useBuckets = [
    { label: "No files", f: (a) => a.bytes === 0 },
    { label: "Under a quarter of the allowance", f: (a) => a.bytes > 0 && a.bytes < 0.25 * capOf(a) },
    { label: "A quarter to half", f: (a) => a.bytes >= 0.25 * capOf(a) && a.bytes < 0.5 * capOf(a) },
    { label: "Half to 80%", f: (a) => a.bytes >= 0.5 * capOf(a) && a.bytes < 0.8 * capOf(a) },
    { label: "80% or more", f: (a) => a.bytes >= 0.8 * capOf(a) },
  ].map((b) => ({ label: b.label, n: accounts.filter(b.f).length }));
  const topStore = [...accounts].filter((a) => a.bytes > 0).sort((a, b) => b.bytes - a.bytes).slice(0, 8);

  // account growth: running total for 90 days and sign-ups per week for 12 weeks
  const created = users.map((u) => String(u.created_at || "").slice(0, 10)).filter(Boolean);
  const cumPts = Array.from({ length: 90 }, (_, i) => { const d = dayStr(89 - i); return { k: d, t: shortDay(d), v: created.filter((c) => c <= d).length }; });
  const weekPts = Array.from({ length: 12 }, (_, i) => { const a = dayStr((11 - i) * 7 + 6), b = dayStr((11 - i) * 7); return { k: a, t: "Week of " + shortDay(a), v: created.filter((c) => c >= a && c <= b).length }; });
  const wow = weekPts[10].v ? Math.round(((weekPts[11].v - weekPts[10].v) / weekPts[10].v) * 100) : null;

  if (plusN === 0 && nUsers >= 5) hints.unshift("Nobody is on Plus yet. " + (nearLimit + overLimit ? nearLimit + overLimit + " free account(s) are at or near the 250-person limit, the likeliest first buyers." : "Free accounts are still far from the 250-person limit, so the pressure to upgrade is low."));
  else if (nearLimit + overLimit) hints.unshift(`${nearLimit + overLimit} free account${nearLimit + overLimit === 1 ? " is" : "s are"} at or near the 250-person limit (${overLimit} over). They're the likeliest to upgrade.`);
  if (storeNear) hints.push(`${storeNear} account${storeNear === 1 ? " is" : "s are"} using 80% or more of their file space.`);
  if (cancelling) hints.push(`${cancelling} Plus subscription${cancelling === 1 ? " ends" : "s end"} at the next renewal. Worth a thank-you or a question about why.`);
  if (fbUnread) hints.push(`${fbUnread} feedback message${fbUnread === 1 ? " is" : "s are"} unread (Feedback tab).`);

  const rangeBlock = ranges.map((r, i) => `<div class="rg" data-rg="${r.id}"${i === 2 ? "" : " hidden"}><div class="grid2">${lineChart("Visits", r.v, "visits", r.vNote, r.rl)}${lineChart("New accounts", r.s, "accounts", "", r.rl)}${lineChart("New trees", r.t, "trees", "", r.rl)}</div></div>`).join("");
  const hintsHtml = `<ul class="hints">${hints.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>`;
  const ver = esc(String(build || "").slice(0, 20));

  const panels = {};
  panels.overview = `<div class="stats">${tile(nUsers, "Accounts", s7 + " new this week · " + s30 + " in 30 days" + (wow == null ? "" : " · " + (wow >= 0 ? "+" : "") + wow + "% vs last week"))}${tile(act7, "Active this week", act1 + " today · " + act30 + " in 30 days")}${tile(plusN + seatN, "On Plus", pct(plusN + seatN, nUsers) + "% of accounts · " + plusN + " paying, " + seatN + " sharing")}${tile(money(mrr), "Estimated monthly revenue", "about " + money(mrr * 12) + " a year")}${tile(treeCount, "Trees", fmt(totalPeople) + " people in all · median " + median)}${tile(mb(totalBytes), "File storage used", fmt(fileRow.c || 0) + " files")}${tile(v7, "Visits, last 7 days", vToday + " today · " + fmt(v30) + " in 30 days")}${tile(pct(s30, v30) + "%", "Visit to account", s30 + " accounts from " + fmt(v30) + " visits, 30 days")}${tile(fbUnread, "Unread feedback", fbTotal + " messages in all")}</div>
${sec("What the numbers suggest", hintsHtml)}
${sec("Trends", rangeTabs + rangeBlock + `<script>${LOCAL_HOURS}</script>`, "Visits count the front page and /start. A gap in the line means counting hadn't started yet. The 24-hour chart shows hours in your own time zone.")}
<div class="grid2">${sec("Total accounts, last 90 days", lineChart("Accounts", cumPts, "accounts", "", ""), "")}${sec("New accounts per week, last 12 weeks", lineChart("Sign-ups", weekPts, "accounts", "", ""), "")}</div>
<div class="grid2">
${sec("When accounts last logged in", hbars([{ label: "Today", n: act1 }, { label: "In the last week", n: act7 - act1 }, { label: "In the last month", n: act30 - act7 }, { label: "A month ago or more", n: nUsers - act30 }], { base: nUsers }), "")}
${sec("Free or Plus", hbars([{ label: "Free", n: freeN }, { label: "Plus, paying", n: plusN }, { label: "Plus, shared seat", n: seatN }], { base: nUsers }), "")}
</div>`;

  panels.traffic = `${sec("Where visits come from", `<div class="grid2"><div><h3 class="h3">Device</h3>${hbars(dev.map((r) => ({ label: DEV[r.val] || r.val, n: r.n })), { base: devTot })}</div><div><h3 class="h3">How they arrived</h3>${hbars(src.map((r) => ({ label: SRC[r.val] || r.val, n: r.n })), { base: srcTot })}</div><div><h3 class="h3">Browser language</h3>${hbars(langTop, { base: langTot })}</div></div>`, "Last 30 days, front page and /start. Bots and link previews are left out of the language and arrival numbers.")}
${sec("Pages people open", hbars(pageBars) + (ev("share-link-opened") || ev("invite-opened") ? `<p class="sm">Also in 30 days: ${fmt(ev("share-link-opened"))} share link${ev("share-link-opened") === 1 ? "" : "s"} opened and ${fmt(ev("invite-opened"))} invite${ev("invite-opened") === 1 ? "" : "s"} opened.</p>` : ""), "Page loads in the last 30 days.")}
${sec("From visit to account", hbars(funnelWeb, { base: funnelWeb[0].n }), "Last 30 days. Each step counts page loads or accounts, not the same people, so read it as a rough guide.")}`;

  panels.trees = `<div class="stats">${tile(treeCount, "Trees", "median " + median + " people")}${tile(totalPeople, "People in all trees", "")}${tile(withTree ? (trees / withTree).toFixed(1) : "0", "Trees per account with a tree", noTree + " accounts have none")}${tile(deadRow.c || 0, "Trees in the bin", "waiting for the delete window")}${tile(comments.c || 0, "Comments on people", "")}${tile(reqN("open"), "Suggested changes waiting", "")}</div>
<div class="grid2">
${sec("How big the trees are", hbars(sizeBars, { base: treeCount }), noTree ? noTree + " accounts have no tree yet." : "")}
${sec("What accounts do after joining", hbars(funnelAcc, { base: funnelAcc[0].n }), "All accounts. Each step counts how many reached it.")}
</div>
${sec("Sharing and working together", hbars([{ label: "View links on", n: linkMode("view") }, { label: "Edit links on", n: linkMode("edit") }, { label: "Ask-a-relative links on", n: linkMode("ask") }, { label: "Invited, viewing", n: Number(roleN("view").c) || 0 }, { label: "Invited, own details", n: Number(roleN("own").c) || 0 }, { label: "Invited, editing", n: Number(roleN("edit").c) || 0 }]), memTotal ? `${memJoined} of ${memTotal} invited relatives have joined.` : "")}`;

  panels.plans = `<div class="stats">${tile(plusN, "Paying Plus accounts", monthly + " monthly · " + yearly + " yearly")}${tile(seatN, "Shared Plus seats", "people using someone else's plan")}${tile(freeN, "Free accounts", pct(freeN, nUsers) + "% of all")}${tile(money(mrr), "Estimated monthly revenue", "yearly plans counted as a twelfth")}${tile(money(mrr * 12), "Estimated yearly revenue", "if nothing changes")}${tile(cancelling, "Ending at renewal", "subscriptions set to stop")}${tile(renew30.length, "Renewing in 30 days", "")}${tile(pct(plusN, nUsers) + "%", "Paid conversion", plusN + " of " + nUsers + " accounts")}</div>
<div class="grid2">
${sec("Free or Plus", hbars([{ label: "Free", n: freeN }, { label: "Plus, paying", n: plusN }, { label: "Plus, shared seat", n: seatN }], { base: nUsers }), "")}
${sec("Subscription status", billBars.length ? hbars(billBars) : `<p class="empty2">No subscriptions yet.</p>`, "From the billing table, which Stripe keeps up to date.")}
</div>
${sec("Who might upgrade next", hbars([{ label: "Free, 200 to 249 people", n: nearLimit }, { label: "Free, over the 250-person limit", n: overLimit }, { label: "Free, using 80% of file space", n: accounts.filter((a) => a.plan === "free" && a.bytes >= 0.8 * FREE_CAP).length }]), "Free accounts close to a limit. Filter the Accounts tab by Free to see them.")}
<p class="sm">Revenue figures are estimates from the stored subscription amounts. Stripe is the source of truth, and discounts, tax and failed payments are not reflected.</p>`;

  panels.storage = `<div class="stats">${tile(mb(totalBytes), "Files stored", fmt(fileRow.c || 0) + " files")}${tile(mb(accounts.length ? totalBytes / accounts.length : 0), "Average per account", "")}${tile(storeNear, "Accounts near their limit", "80% or more used")}${tile(backupRow.c || 0, "Backups kept", (backupRow.w || 0) + " made this week")}${tile(lastBackup.m ? agoShort(lastBackup.m) : "none", "Latest backup", lastBackup.m ? String(lastBackup.m).slice(0, 16).replace("T", " ") + " UTC" : "")}${tile(deadRow.c || 0, "Trees in the bin", "")}</div>
<div class="grid2">
${sec("How much of their allowance accounts use", hbars(useBuckets, { base: nUsers }), "Free accounts have 20 MB, Plus has 10 GB.")}
${sec("Biggest users of file space", topStore.length ? `<ul class="hb">${topStore.map((a) => `<li><span class="hl" title="${esc(a.email)}">${esc(a.name || a.email)}</span><span class="hr"><i style="width:${Math.max(2, Math.round((a.bytes / topStore[0].bytes) * 100))}%"></i></span><span class="hn">${esc(mb(a.bytes))} <small>${Math.round((a.bytes / capOf(a)) * 100)}%</small></span></li>`).join("")}</ul>` : `<p class="empty2">Nothing yet.</p>`, "")}
</div>
${sec("Linked cloud drives", cloudRows.length ? hbars(cloudRows.map((r) => ({ label: r.provider, n: r.c }))) : `<p class="empty2">None linked.</p>`, "")}
${sec("Database rows", hbars(counted.map((t, i) => ({ label: t.replace("_", " "), n: Number(tcounts[i].c) || 0 }))), "A quick sense of how big each table has grown.")}`;

  panels.security = `<div class="stats">${tile(pct(recov, nUsers) + "%", "Saved a recovery code", recov + " of " + nUsers)}${tile(pct(totpRow.c || 0, nUsers) + "%", "2 Factor Authentication", (totpRow.c || 0) + " accounts")}${tile(passkeyRow.c || 0, "Accounts with a passkey", "")}${tile(passRow.c || 0, "Trees with a passphrase", "")}${tile(resetsOpen.c || 0, "Reset links waiting", "made but not used yet")}${tile(fbTotal, "Feedback inbox", fbTotal + " of 10,000 kept")}</div>
${sec("Safety", hbars([{ label: "Recovery code saved", n: recov }, { label: "2 Factor Authentication on", n: totpRow.c || 0 }, { label: "Passkey added", n: passkeyRow.c || 0 }], { base: nUsers }), "Out of all accounts.")}
${sec("This site", `<ul class="hb kv"><li><span class="hl">Site version</span><span></span><span class="hn">${ver || "unknown"}</span></li><li><span class="hl">Counting visits since</span><span></span><span class="hn">${esc(vAll.since || "not yet")}</span></li><li><span class="hl">Hourly counting since</span><span></span><span class="hn">${esc(hrAll.since ? hrAll.since.replace("T", " ") + ":00 UTC" : "not yet")}</span></li></ul>`, "")}`;

  const seriesOut = { days: vSeries.map((x, i) => ({ day: x.d, visits: x.v, accounts: sSeries[i].v, trees: tSeries[i].v })) };
  const note = `<p class="sm" style="margin-top:24px">Visits count page loads. Besides one number per page per day, we keep one number per day for the device type (phone, tablet, computer, bot), the browser's main language and whether a visit came from search, a social site or neither. Nothing about who visited is kept, and no outside analytics service is used${vAll.since ? ". Counting of visits began " + vAll.since : ""}.</p>`;
  return { css, panels, accounts, series: seriesOut, fbUnread, fbTotal, note };
}

function agoShort(iso0) {
  const d = Math.floor((Date.now() - Date.parse(iso0)) / 864e5);
  return d < 1 ? "today" : d === 1 ? "yesterday" : d + " days ago";
}
