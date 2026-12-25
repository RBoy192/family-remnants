// Offline mode for familyremnants.com (registered by public/site/share.js on tree pages).
//
// Tree pages (/t/<id> and /s/<key>) are fetched from the network as usual. Each good copy is
// kept in this browser, and if the network is down (or takes more than a few seconds) the kept
// copy opens instead, so the tree still works with no signal. Edits made offline wait in the
// page's draft (localStorage) and sync when the connection is back: share.js retries, and folds
// in anyone else's changes with its three-way merge before saving on top.
//
// After every sync (and every change that comes in from someone else) share.js sends the tree
// here, so the kept page always opens with the latest copy this browser has seen, not the copy
// from when the page was first loaded. Logging out clears everything kept.
//
// Nothing else is touched: saves, /api calls and every other page go straight to the network.
const PAGES = "fr-pages-v1", STATIC = "fr-static-v1", SHARE = "fr-share-v1";
const WAIT = 6000; // after this long with no answer, open the kept copy
const TREE = /^\/(t|s)\/[^/]+\/?$/;
const DATA_RE = /(<script type="application\/json" id="family-data">)[\s\S]*?(<\/script>)/;
const VERSION_RE = /(window\.__SITE=\{[^\n]*?"version":)(\d+)/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== PAGES && k !== STATIC && k !== SHARE) await caches.delete(k);
  await self.clients.claim();
})()));

const baseOf = (path) => path.replace(/\/+$/, "");
const dataKey = (base) => base + "?fr-data";

self.addEventListener("message", (e) => {
  const m = e.data || {};
  if (m.type === "tree" && typeof m.base === "string" && TREE.test(m.base) && typeof m.data === "string" && Number(m.version) > 0) {
    e.waitUntil(caches.open(PAGES).then((c) => c.put(dataKey(baseOf(m.base)), new Response(JSON.stringify({ version: Number(m.version), data: m.data }), { headers: { "content-type": "application/json" } }))));
  } else if (m.type === "clear") {
    e.waitUntil(Promise.all([caches.delete(PAGES), caches.delete(STATIC)]));
  }
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  // pictures shared into the app from the phone's Share sheet (share_target in site.webmanifest): park them, then open the last tree
  if (req.method === "POST" && new URL(req.url).pathname === "/share-target") return e.respondWith(shareIn(req));
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === "navigate") {
      if (TREE.test(url.pathname)) return e.respondWith(treePage(e, req, baseOf(url.pathname)));
      // the home-screen app opens /account, and / sends signed-in people to their last tree: with no signal, open the last kept tree
      if (url.pathname === "/" || url.pathname === "/account") return e.respondWith(orLastTree(req));
      return;
    }
    // our own fonts (/fonts): the font files never change under the same name, the style sheet is checked on the network first
    if (url.pathname.startsWith("/fonts/")) return e.respondWith(url.pathname.endsWith(".woff2") ? kept(req) : fresh(e, req));
    // add-on files with a build id (?v=) never change: the kept copy is used straight away, no waiting on the network
    if (url.pathname.startsWith("/site/") && url.searchParams.get("v")) return e.respondWith(keptFirst(e, req));
    if (url.pathname.startsWith("/site/") || /^\/(logo\.svg|favicon[\w.-]*|apple-touch-icon\.png|icon-[\w-]+\.png|site\.webmanifest)$/.test(url.pathname.slice(0))) return e.respondWith(fresh(e, req));
    return;
  }
});

async function shareIn(req) {
  try {
    const fd = await req.formData();
    const files = fd.getAll("photos").filter((f) => f && typeof f === "object" && f.size && /^image\//.test(f.type || "")).slice(0, 12);
    await caches.delete(SHARE);
    if (files.length) {
      const c = await caches.open(SHARE);
      let i = 0;
      for (const f of files) await c.put("/__share/" + String(i++).padStart(2, "0"), new Response(f, { headers: { "content-type": f.type, "x-file-name": encodeURIComponent(f.name || "photo.jpg") } }));
    }
    const last = await (await caches.open(PAGES)).match("/__last"), base = last ? await last.text() : "";
    return Response.redirect((TREE.test(base) ? base : "/") + (files.length ? "?go=shared" : ""), 303);
  } catch (x) { return Response.redirect("/", 303); }
}

function timeout(p, ms) {
  return new Promise((ok, no) => { const t = setTimeout(() => no(new Error("slow")), ms); p.then((r) => { clearTimeout(t); ok(r); }, (x) => { clearTimeout(t); no(x); }); });
}

async function treePage(e, req, base) {
  const net = fetch(req).then(async (res) => {
    // a tree with a passphrase lock is never kept for offline use (the kept copy would open it without the passphrase)
    if (res.headers.get("x-fr-nocache")) { const c = await caches.open(PAGES); await c.delete(base); await c.delete(dataKey(base)); return res; }
    // only a real tree page is kept (not the log-in page, a "what's your name?" page or an error)
    if (res.ok && !res.redirected && (res.headers.get("content-type") || "").includes("text/html")) {
      const text = await res.clone().text();
      if (DATA_RE.test(text)) {
        const c = await caches.open(PAGES);
        await c.put(base, new Response(text, { headers: { "content-type": "text/html; charset=utf-8" } }));
        await c.delete(dataKey(base));
        await c.put("/__last", new Response(base));
      }
    }
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  try { return await timeout(net, WAIT); }
  catch (x) {
    const page = await keptTree(base);
    if (page) return page;
    try { return await net; } catch (y) { return offlinePage(); }
  }
}

// the kept page, with the newest tree this browser has seen put in place of the one it was served with
async function keptTree(base) {
  const c = await caches.open(PAGES);
  const hit = await c.match(base);
  if (!hit) return null;
  let html = await hit.text();
  const d = await c.match(dataKey(base));
  if (d) {
    try {
      const j = await d.json(), m = html.match(VERSION_RE);
      if (m && j.version > Number(m[2])) {
        const safe = String(j.data).replace(/</g, "\\u003c");
        html = html.replace(DATA_RE, (all, a, b) => a + safe + b).replace(VERSION_RE, (all, a) => a + j.version);
      }
    } catch (x) {}
  }
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function orLastTree(req) {
  try { return await timeout(fetch(req), WAIT); }
  catch (x) {
    const c = await caches.open(PAGES), last = await c.match("/__last");
    const base = last ? await last.text() : "";
    if (base && TREE.test(base) && (await c.match(base))) return Response.redirect(base + (new URL(req.url).search.match(/^\?go=(add|search|today|shared)$/) ? new URL(req.url).search : ""), 302);
    return offlinePage();
  }
}

async function keptFirst(e, req) {
  const c = await caches.open(STATIC), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) e.waitUntil((async () => {
    // an older build of the same file is no longer needed
    const u = new URL(req.url);
    for (const k of await c.keys()) { const o = new URL(k.url); if (o.pathname === u.pathname && o.search !== u.search) await c.delete(k); }
    await c.put(req, res.clone());
  })());
  return res;
}

// network first (so a new version of the site is picked up straight away), the kept copy when offline
async function fresh(e, req) {
  const c = await caches.open(STATIC);
  const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
  e.waitUntil(net.catch(() => {}));
  try { return await timeout(net, WAIT); }
  catch (x) { const hit = await c.match(req); if (hit) return hit; return net; }
}

async function kept(req) {
  const c = await caches.open(STATIC);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") c.put(req, res.clone());
  return res;
}

function offlinePage() {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · Family Remnants</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.55 Inter,system-ui,sans-serif;background:light-dark(#f6f7f8,#131622);color:light-dark(#1f2328,#e4dfd5);padding:24px}
.card{max-width:420px;background:light-dark(#fff,#1c202e);border:1px solid light-dark(#b9ab8e,#555043);border-radius:8px;padding:32px;text-align:center;box-shadow:0 0 0 6px light-dark(#f7f4ec,#151824)}
h1{font:600 1.6rem/1.2 "Source Serif 4",Georgia,serif;margin:0 0 8px}p{color:light-dark(#5b636e,#9a9dac);margin:0 0 18px}
button{height:44px;padding:0 20px;border-radius:6px;border:0;background:light-dark(#2f5a46,#d8bf94);color:light-dark(#fff,#151824);font:600 15px Inter,system-ui,sans-serif;cursor:pointer}</style></head>
<body><main class="card"><h1>You're offline</h1><p>This device can't reach the website right now, and this page hasn't been saved here yet.</p><p>Check your Wi-Fi or mobile data, then press Try again. Trees you've opened before still open without internet, and any changes are saved when you're back online.</p><button onclick="location.reload()">Try again</button></main></body></html>`;
  return new Response(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
