// familyremnants.com
//
//  /                 public front page for search engines and new visitors (src/landing.js)
//  /start            blank starter tree (./public). Signed-in people can save it to their account.
//  /robots.txt /sitemap.xml   only / is meant for search engines; every other page sends noindex
//  /signup /login    accounts (email + password)
//  /account          "My trees": every tree that belongs to the signed-in account
//  /t/<id>           one of your trees (owner only): edit it and manage its share links
//  /s/<key>          any tree opened with a share link: "view" or "edit"
//                    ("owner" keys from before accounts existed still work), or "ask": a form
//                    where one person fills in their own details (askRoute)
//  /family           the family tree, for its owner: sends them to /t/family
//  /claim/<code>     one-time link that moves the family tree into an account
//  /forgot           forgotten password: email + recovery code sets a new password
//  /recovery         save (or remake) your recovery code, signed in
//  /admin            site owner: make a one-time reset link for an account
//  /reset/<token>    a reset link from the site owner: set a new password
//  /i/<key>          an invite to someone's tree with a role (view, own details, edit). Opens the tree straight away,
//                    no account needed. An account can "Add to My trees" (then /t/<id> works for it too).
//
// Tree pages are never static files: the family page lives in ./family and every request
// runs through this Worker first (see wrangler.jsonc). Accounts, trees, share links and
// saved versions live in the D1 database bound as DB. Files attached to people (stories and
// documents) live in the R2 bucket bound as FILES, with a row each in the files table.

import { logOpen, purgeOpens, opensRoute, opensByRef, openLogOff } from "./open-log.js";
import familyHtml from "../family/index.html";
import starterHtml from "../public/index.html";
import { checkSignupEmail } from "./email-check.js";
import { landingHtml, ROBOTS } from "./landing.js";
import { guideHtml, GUIDE_PATHS } from "./guides.js";
import { adminStats, trackVisit } from "./admin-stats.js";
import { legalHtml, LEGAL_PATHS } from "./legal.js";
import { EN_ONLY_PATHS } from "./guides-more.js";
import { splitLang, langBySlug, translate, withLangs, picker, sitemapAll } from "./front-i18n.js";
import { ownMerge, ownScope } from "./own-merge.js";
import { parseScope, cleanScope, scopeData, scopeMerge, effective } from "./scope.js";
import { parseHide, cleanHide, hideData, hideMerge, hidesPhotos } from "./hide.js";
import IQ from "../public/site/interview-q.json";
import { BUILD, TREE } from "./build-id.js";
import LATE from "../public/site/late-list.json";
import { requestRoute } from "./requests.js";
import { notifyOwners, notifyPrefs, saveNotify } from "./notify.js";
import { reminderRoute, unsubRoute, runReminders } from "./reminders.js";
import { loadSettings, saveSettings } from "./settings-sync.js";
import { newSecret, checkCode, otpauthUri } from "./totp.js";
import { passkeyRoute, consumeStepUp, PASSKEY_TABLES, PASSKEY_JS } from "./passkeys.js";
import { billingRoute, limitsFor, planFor, endForDeletion, accountBlock, FREE_CAP, FREE_MAX, PLUS_FEATURES, EARLY, FREE_PEOPLE, FREE_INVITES, START_PEOPLE } from "./billing.js";
import { isVaultText, cleanEnvelope, cleanKeys, VAULT_HEAD } from "./vault.js";
import { CLOUDS, cloudReady, authUrl, exchange, refresh as cloudRefresh, revoke as cloudRevoke, upload as cloudUpload, seal, unseal, backupName } from "./cloud.js";

const APEX = "familyremnants.com";
const FAMILY = "family";
const KEEP_VERSIONS = 300;
const MAX_TREE = 5_000_000;
const SESSION_DAYS = 60;
const FILE_CAP = FREE_CAP;  // free space for files, per account (all of its trees together); Plus has more (src/billing.js)
const FILE_MAX = FREE_MAX;  // one file
const FILE_KEEP_DAYS = 30;          // a removed file is kept this long, so restoring an older version still has it
const COOKIE = "__Host-fr_session";
const RESET_HOURS = 24;             // an owner-made reset link works once, for this long
const ICONS = '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png"><link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Family Remnants"><meta name="apple-mobile-web-app-status-bar-style" content="default">';
const DATA_RE = /(<script type="application\/json" id="family-data">)[\s\S]*?(<\/script>)/;

// The desktop program and the Android app (app/ in this repository) open their pages from these addresses.
// They sign in with a token (Authorization: Bearer, from /api/app/login) instead of the cookie, so they may call the
// site from there. Cookies are never sent cross-origin, so this lets those pages do nothing without a token.
const APP_ORIGINS = new Set(["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost", "https://localhost", "http://localhost", "capacitor://localhost"]);
const appCors = (origin) => ({
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "authorization, content-type, x-fr-token, x-file-name",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-max-age": "86400",
  "vary": "origin",
});
const hasBearer = (request) => /^Bearer \S{20,200}$/i.test(request.headers.get("authorization") || "");

export default {
  async fetch(request, env, ctx) {
    if (ctx && request.method === "GET" && env.DB) ctx.waitUntil(trackVisit(env, request).catch(() => {}));
    FAMILY_TITLE = env.FAMILY_TITLE || "";
    const origin = request.headers.get("origin") || "";
    const app = APP_ORIGINS.has(origin);
    if (app && request.method === "OPTIONS") return new Response(null, { status: 204, headers: appCors(origin) });
    try {
      const res = keepOutOfSearch(request, await route(request, env, ctx));
      if (!app) return res;
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(appCors(origin))) out.headers.set(k, v);
      return out;
    } catch (e) {
      const res = e instanceof HttpError ? json({ error: e.message }, e.status) : (console.error(e), json({ error: "server" }, 500));
      if (app) for (const [k, v] of Object.entries(appCors(origin))) res.headers.set(k, v);
      return res;
    }
  },
  // Cloudflare cron (wrangler.jsonc "triggers"): once a day, back up every tree whose last backup is a week old
  async scheduled(event, env, ctx) {
    // 11:07 UTC: the reminder digests (src/reminders.js); the other cron backs up trees
    if (event.cron === "7 11 * * *") { ctx.waitUntil(runReminders(env, { sendMail, loadTree, safeJson, treeTitle, db }).catch((e) => console.error("reminders", e))); return; }
    ctx.waitUntil(runBackups(env).catch((e) => console.error("backups", e)));
    ctx.waitUntil(db(env).then(() => purgeOpens(env)).catch((e) => console.error("open log purge", e)));
  },
};

async function route(request, env, exec) {
  const url = new URL(request.url);
  if (url.hostname === "www." + APEX) {
    url.hostname = APEX;
    return Response.redirect(url.toString(), 301);
  }
  // add-on files asked for with the current build id never change: keep them for a year (a new deploy has a new id).
  // The tree page's own script (public/site/tree.js, built by tools/build-page.mjs) has an id of its own.
  if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/site/") && (url.searchParams.get("v") === BUILD || (url.pathname === "/site/tree.js" && url.searchParams.get("v") === TREE))) {
    const res = await env.ASSETS.fetch(new Request(new URL(url.pathname, url), request));
    if (!res.ok) return res;
    const out = new Response(res.body, res);
    out.headers.set("cache-control", "public, max-age=31536000, immutable");
    return out;
  }
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const lower = path.toLowerCase();
  const method = request.method;

  // ---- search engines ----
  if (GUIDE_PATHS.includes(lower) && (method === "GET" || method === "HEAD")) {
    if (url.pathname !== lower) return Response.redirect(new URL(lower, url).toString(), 301);
    return publicPage(EN_ONLY_PATHS.includes(lower) ? guideHtml(lower, pageParts()) : withLangs(guideHtml(lower, pageParts()), "en", lower, picker));
  }
  // privacy policy and terms (English only; Google's OAuth consent screen links to /privacy)
  if (LEGAL_PATHS.includes(lower) && (method === "GET" || method === "HEAD")) {
    if (url.pathname !== lower) return Response.redirect(new URL(lower, url).toString(), 301);
    return publicPage(legalHtml(lower, pageParts()));
  }
  // /en/... is the same page as the English one with no prefix: one address only
  const enPage = (method === "GET" || method === "HEAD") && /^\/en(\/.*)?$/.exec(lower);
  if (enPage && (enPage[1] === undefined || enPage[1] === "/" || GUIDE_PATHS.includes(enPage[1].replace(/\/+$/, "")))) {
    return Response.redirect(new URL((enPage[1] || "/").replace(/(.)\/+$/, "$1"), url).toString(), 301);
  }
  // the front page and guides in another language: /es/, /ar/how-it-works, /zh-hans/guides/import-gedcom
  const inLang = (method === "GET" || method === "HEAD") && splitLang(lower);
  if (inLang && (inLang[1] === "/" || (GUIDE_PATHS.includes(inLang[1]) && !EN_ONLY_PATHS.includes(inLang[1])))) {
    const want = "/" + inLang[0] + (inLang[1] === "/" ? "/" : inLang[1]);
    if (url.pathname !== want) return Response.redirect(new URL(want, url).toString(), 301);
    let html = inLang[1] === "/" ? landingHtml(pageParts()) : guideHtml(inLang[1], pageParts());
    let cont = "";
    if (inLang[1] === "/") { const u = await currentUser(request, env); if (u) { cont = (await lastTree(env, u)) || "/account"; html = continueButtons(html, cont); } }
    const out = translate(html, langBySlug(inLang[0]), inLang[1], await frontDict(env, url, langBySlug(inLang[0])[1]), picker);
    return cont ? privatePage(out) : publicPage(out);
  }
  // the apps' update check: the newest of the build's own note (R2) and the copy shipped with the site
  if (lower === "/app-version.json" && (method === "GET" || method === "HEAD")) return appVersion(request, env);
  // installers for the Windows, Mac and Android apps (the repository is private, so the build uploads them to R2)
  if (lower.startsWith("/download/") && (method === "GET" || method === "HEAD")) return downloadFile(request, env, lower.slice(10));
  if (path === "/robots.txt") return new Response(ROBOTS, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
  if (path === "/sitemap.xml") return new Response(sitemapAll(SITE_UPDATED, GUIDE_PATHS, EN_ONLY_PATHS).replace("</urlset>", LEGAL_PATHS.map((p) => `  <url><loc>https://familyremnants.com${p}</loc><lastmod>${SITE_UPDATED}</lastmod></url>\n`).join("") + "</urlset>"), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });

  if (!(await db(env))) return env.ASSETS.fetch(request);
  const user = await currentUser(request, env);

  // ---- accounts ----
  if (lower === "/signup" || lower === "/login") return authPage(lower.slice(1), user, url, user ? await lastTree(env, user) : "");
  if (lower === "/account") return !user ? toLogin(url) : needsCode(user) ? toRecovery(url) : accountPage(env, user, await isAdmin(env, user));
  if (lower === "/api/app/release" && method === "PUT") return uploadRelease(request, env, url);
  if (lower === "/api/app/login" && method === "POST") return appLogin(request, env);
  if (lower === "/api/app/logout" && method === "POST") return appLogout(request, env, user);
  if (lower === "/api/app/trees" && method === "GET") return appTrees(env, user);
  if (lower === "/api/app/plan" && method === "GET") return user ? json({ ok: true, plus: !!(await planFor(env, user.id)).plus }) : json({ error: "signed_out" }, 401);
  if (lower === "/api/signup" && method === "POST") return signup(request, env, url);
  if (lower === "/api/login" && method === "POST") return login(request, env, url);
  if (lower === "/api/login/code" && method === "POST") return loginCode(request, env, url);
  // ---- Family Remnants Plus (src/billing.js) ----
  if (lower === "/plus" || lower.startsWith("/api/plus/") || lower === "/api/stripe/webhook") { const r = await billingRoute(lower, method, request, env, url, user, billingHelpers); if (r) return r; }
  // ---- 2 Factor Authentication (authenticator app) ----
  if (lower === "/security") return !user ? toLogin(url) : needsCode(user) ? toRecovery(url) : securityPage(env, user);
  if (lower === "/api/2fa/start" && method === "POST") return totpStart(request, env, url, user);
  if (lower === "/api/2fa/enable" && method === "POST") return totpEnable(request, env, url, user);
  if (lower === "/api/2fa/disable" && method === "POST") return totpDisable(request, env, url, user);
  // ---- passkeys: sign in with a fingerprint, face or screen lock (src/passkeys.js) ----
  if (lower.startsWith("/api/passkey/")) { const r = await passkeyRoute(lower, method, request, env, url, user, passkeyHelpers); if (r) return r; }
  // ---- handing a tree to another account ----
  if (lower === "/api/handover/accept" && method === "POST") return acceptHandover(request, env, url, user);
  if (lower === "/api/handover/decline" && method === "POST") return declineHandover(request, env, url, user);
  // ---- forgotten passwords: recovery codes, and reset links made by the site owner ----
  if (lower === "/forgot") return user ? redirect("/account") : forgotPage();
  if (lower === "/api/recover" && method === "POST") return recover(request, env, url);
  // lost the recovery code too: start over with the same email, after a link sent to that email
  if (lower.startsWith("/reminders/off/") && (method === "GET" || method === "POST")) return unsubRoute(request, env, path.slice(15), { json, now, shell });
  if (lower === "/lost-code") return user ? redirect("/account") : lostCodePage(env);
  if (lower.startsWith("/lost-code/") && method === "GET") return restartPage(env, path.slice(11), user);
  if (lower === "/api/lost-code" && method === "POST") return lostCodeAsk(request, env, url);
  if (lower === "/api/lost-code/finish" && method === "POST") return lostCodeFinish(request, env, url);
  if (lower === "/recovery") return user ? recoveryPage(user, url) : toLogin(url);
  if (lower === "/api/recovery/new" && method === "POST") return newRecovery(request, env, url, user);
  if (lower === "/api/recovery/confirm" && method === "POST") return confirmRecovery(request, env, url, user);
  if (lower === "/admin") return !user ? toLogin(url) : (await isAdmin(env, user)) ? adminPage(env, user) : messagePage(403, "Site owner only", "This page is only for the site's owner.", user);
  if (lower === "/api/admin/reset" && method === "POST") return makeReset(request, env, url, user);
  if (lower === "/api/admin/delete" && method === "POST") return adminDeleteUser(request, env, url, user);
  if (lower === "/api/admin/art" && method === "POST") return makeArt(request, env, url, user);
  if (lower.startsWith("/api/admin/art/") && method === "GET") return getArt(env, user, path.slice(15));
  if (lower.startsWith("/reset/") && method === "GET") return resetPage(env, path.slice(7), user);
  if (lower === "/api/reset" && method === "POST") return useReset(request, env, url);
  if (lower === "/api/logout" && method === "POST") return logout(request, env, url);
  if (lower === "/api/accounts" && method === "GET") return accountsList(request, env, user);
  if (lower === "/api/accounts/switch" && method === "POST") return accountSwitch(request, env, url, user);
  if (lower === "/api/accounts/remove" && method === "POST") return accountRemove(request, env, url, user);
  // Share into the app (site.webmanifest share_target): the service worker normally takes this; without it, just open the app
  if (lower === "/share-target") return redirect("/");
  if (lower === "/api/me" && method === "POST") return updateMe(request, env, url, user);
  // deleting an account for good (page, then the confirmed request)
  if (lower === "/account/delete") return !user ? toLogin(url) : deleteAccountPage(env, user, await isAdmin(env, user));
  if (lower.startsWith("/account/delete-tree/")) return !user ? toLogin(url) : deleteTreePage(env, user, path.split("/")[3] || "");
  if (lower === "/api/account/delete" && method === "POST") return deleteAccount(request, env, url, user);
  // Google Drive copies of backups: Google sends people back here after they say yes
  if (/^\/oauth\/(google)\/callback$/.test(lower) && method === "GET") return cloudCallback(request, env, url, user, lower.split("/")[2]);
  if (lower === "/api/me/view" && method === "POST") return saveView(request, env, url, user);
  if (lower === "/api/me/notify" && method === "POST") return updateNotify(request, env, url, user);
  if (lower === "/api/me/reminders" && (method === "GET" || method === "POST")) return reminderRoute(request, env, url, user, { json, readJson, now, tooMany, failed });
  if (lower === "/api/me/settings" && method === "GET") return !user ? json({ error: "signed_out" }, 401) : json({ ok: true, settings: await loadSettings(env, user) }, 200, { "cache-control": "no-store" });
  if (lower === "/api/me/settings" && method === "POST") return pushSettings(request, env, url, user);
  if (lower === "/api/trees" && method === "POST") return createTree(request, env, url, user);
  if (lower === "/api/places" && method === "GET") return places(request, url);
  if (lower === "/api/geo" && method === "GET") return geo(request, url);
  if (lower === "/api/trees/restore" && method === "POST") return restoreTree(request, env, url, user);
  if (lower === "/api/trees/purge" && method === "POST") return purgeNow(request, env, url, user);
  if (/^\/api\/account\/export\/[\w-]{3,40}$/.test(path) && method === "GET") return exportOwnTree(env, user, path.slice(20));

  // ---- invites with a role ----
  if (lower === "/api/members/leave" && method === "POST") return leaveTree(request, env, url, user);

  // ---- the family tree ----
  if (lower === "/family" || lower.startsWith("/family/")) {
    if (!user) return toLogin(url);
    const fam = await loadTree(env, FAMILY);
    if (fam && fam.owner_id === user.id) return redirect("/t/" + FAMILY);
    return messagePage(403, "Family members only", "This family tree belongs to another account. Ask its owner for a share link.", user);
  }
  if (lower.startsWith("/claim/")) {
    if (!user) return toLogin(url);
    return claimFamily(env, user, path.slice(7), url);
  }

  // ---- tree pages ----
  let ctx = null; // { tree, mode, by, base }
  if (lower.startsWith("/t/")) {
    const id = path.slice(3).split("/")[0];
    if (!user) return toLogin(url);
    const t = await env.DB.prepare("SELECT owner_id, deleted_at FROM trees WHERE id = ?").bind(id).first();
    if (t && t.deleted_at) return messagePage(404, "Tree deleted", "This tree was deleted. If it was yours, you can bring it back from My trees for 30 days.", user);
    if (!t && id !== FAMILY) return messagePage(404, "Tree not found", "There's no tree at this address in your account.", user);
    const owner = t ? t.owner_id : (await loadTree(env, FAMILY)).owner_id;
    if (owner === user.id) ctx = { tree: id, mode: "owner", by: user.email, base: "/t/" + id, primary: true };
    else {
      // a relative the owner invited: what they may do comes from their role
      const m = await memberOf(env, id, user.id);
      if (!m) return messagePage(403, "Not your tree", "This tree belongs to another account. Ask its owner for a share link or an invite.", user);
      // a co-owner can do what the owner does, except delete the tree, hand it over, or add and remove co-owners
      ctx = m.role === "owner" ? { tree: id, mode: "owner", by: user.email, base: "/t/" + id, coOwner: true } : { tree: id, mode: m.mode, by: user.email, base: "/t/" + id, member: m, scope: m.scope, scopeRef: m.scope ? ["members", m.id] : null, hideRaw: m.hide };
    }
  } else if (lower.startsWith("/i/")) {
    // an invite link opens the tree straight away, no account needed: the key itself carries the role.
    // Creating an account (or logging in) and pressing "Add to My trees" ties it to that account too.
    const key = path.slice(3).split("/")[0], sub = path.slice(3 + key.length);
    if (sub === "/accept" && method === "POST") return acceptInvite(request, env, url, user, key);
    const inv = await findInvite(env, key);
    if (!inv) return sub === "" ? messagePage(404, "This invite doesn't work", "It was taken back by whoever sent it, or was copied wrong. Ask them for a new one.", user) : json({ error: "gone" }, 404);
    // a co-owner invite never opens the tree by itself: it needs an account, a yes, and then works once
    if (inv.role === "owner") return sub === "" && method === "GET" ? coOwnerInvitePage(env, url, user, inv, key) : json({ error: "gone" }, 404);
    // the owner, or the account this invite belongs to, gets the tree at its own address
    if ((sub === "" || sub === "/index.html") && method === "GET" && user && (user.id === inv.owner_id || user.id === inv.user_id)) return redirect("/t/" + inv.tree_id);
    if (inv.role !== "owner" && linkExpired(inv)) return sub === "" ? messagePage(404, EXPIRED_TITLE, EXPIRED_TEXT, user) : json({ error: "gone" }, 404);
    if ((sub === "" || sub === "/index.html") && method === "GET" && !(inv.used_at && Date.now() - Date.parse(inv.used_at) < 36e5))
      await env.DB.prepare("UPDATE members SET used_at = ? WHERE id = ?").bind(now(), inv.id).run();
    const named = inviteName(inv);
    ctx = { tree: inv.tree_id, mode: roleMode(inv.role), by: user ? user.email : (named || "Invited relative") + " (invite)", base: "/i/" + key,
      member: { id: inv.id, role: inv.role, person: inv.person || null, mode: roleMode(inv.role) }, invite: { name: named, joined: !!inv.user_id }, inviteName: named, start: inv.start || null, scope: parseScope(inv.scope), scopeRef: inv.scope ? ["members", inv.id] : null, hideRaw: parseHide(inv.hide) };
  } else if (lower.startsWith("/s/")) {
    const key = path.slice(3).split("/")[0];
    const link = key && key.length >= 16 ? await env.DB.prepare("SELECT tree_id, mode, start, scope, hide, created_at, expires_at FROM links WHERE key = ? AND revoked_at IS NULL").bind(key).first() : null;
    if (link && linkExpired(link)) return messagePage(404, EXPIRED_TITLE, EXPIRED_TEXT, user);
    if (link && !(await loadTree(env, link.tree_id))) return messagePage(404, "This link doesn't work", "The tree behind this link has been deleted.", user);
    if (!link) return messagePage(404, "This link doesn't work", "This share link has been switched off or was copied wrong. Ask whoever sent it for a new one.", user);
    // "Ask a relative": a link that opens a short form for one person's own details, never the tree
    if (link.mode === "ask") { if (await passLocked(env, link.tree_id)) return messagePage(404, "This link doesn't work", "The tree's owner has locked it for now. This link works again if they turn the lock off.", user); return askRoute(request, env, url, key, link, path.slice(3 + key.length), method); }
    ctx = { tree: link.tree_id, mode: link.mode, by: user ? user.email : link.mode + " link", base: "/s/" + key, legacyOwner: link.mode === "owner", start: link.start || null, scope: parseScope(link.scope), scopeRef: link.scope ? ["links", key] : null, hideRaw: parseHide(link.hide) };
  } else {
    // the front page stays put when signed in (with a "Continue to my tree" button). Only the installed app
    // (start_url "/?app=1") and the quick-action links (?go=add...) carry straight on to the last tree.
    if (user && path === "/" && method === "GET" && /^\?(app=1|go=(add|search|today|shared))$/.test(url.search)) { const last = await lastTree(env, user); if (last) return redirect(last + (url.search === "?app=1" ? "" : url.search)); }
    if (path === "/" && (method === "GET" || method === "HEAD")) return landingPage(user ? (await lastTree(env, user)) || "/account" : "");
    if (lower === "/start") return starterPage(new Request(new URL("/", url), request), env, user);
    return starterPage(request, env, user);
  }

  const rest = path.slice(ctx.base.length);
  // "Hide details": the link's own pick, else the tree's default (owners and co-owners always see everything)
  if (ctx.mode !== "owner") {
    let hd = ctx.hideRaw;
    if (!hd) { const r = await env.DB.prepare("SELECT hide_default FROM trees WHERE id = ?").bind(ctx.tree).first(); hd = hd || parseHide(r && r.hide_default); }
    if (hd && hd.length) ctx.hide = hd;
  }
  // a Vault tree (end-to-end encrypted) can't be read by the site, so what needs reading is switched off (vaultGuard)
  const isVault = await isVaultTree(env, ctx.tree);
  if (isVault) { const g = vaultGuard(ctx, rest, method, user); if (g) return g; }
  // while a tree has a passphrase lock, links, invites and co-owner access to it are paused (nothing is deleted; turning the lock off brings them back)
  if (!ctx.primary && (await passLocked(env, ctx.tree))) {
    return method === "GET" && (rest === "" || rest === "/index.html")
      ? messagePage(403, "This tree is locked", "Its owner has locked it with a passphrase, so it can't be opened for now. It works again if they turn the lock off.", user)
      : json({ error: "locked" }, 403);
  }
  // the tree's passphrase lock: its main owner opens it with the passphrase first (links, invites and co-owners are not affected)
  if (ctx.primary && user && (rest === "/api/unlock" || rest === "/api/passlock" || rest === "/api/lockout") && method === "POST") return passLockRoute(request, env, ctx, url, user, rest);
  if (ctx.primary && user && !(await treeOpen(env, ctx, user))) {
    if ((rest === "" || rest === "/index.html") && (method === "GET" || method === "HEAD")) return lockGate(ctx, await lockKind(env, ctx.tree));
    return json({ error: "tree_locked" }, 403);
  }
  if (rest === "" || rest === "/index.html") {
    if (method !== "GET" && method !== "HEAD") return json({ error: "method" }, 405);
    // remember it, so logging in next time opens this tree again
    // edit links: a visitor who isn't signed in gives their name before the tree opens, so every change is logged with it
    if (needsName(ctx) && !guestName(request, ctx)) return namePage(ctx, url);
    // accounts without a saved recovery code are asked to save one before carrying on
    if (user && needsCode(user)) return toRecovery(url);
    if (user && user.last_tree !== ctx.base) await env.DB.prepare("UPDATE users SET last_tree = ?, last_view = NULL WHERE id = ?").bind(ctx.base, user.id).run();
    // share link open log: written after the response is sent, never slows the page (src/open-log.js)
    if (exec && method === "GET" && (ctx.base.startsWith("/s/") || ctx.base.startsWith("/i/"))) exec.waitUntil(logOpen(env, ctx, request, user));
    return treePage(env, ctx, user, url);
  }
  if (rest === "/api/opens" && (method === "GET" || method === "POST")) return opensRoute(request, env, ctx, url, { json, readJson });
  if (rest === "/api/vault" && method === "POST") return vaultTree(request, env, ctx, url, user);
  if (rest === "/api/vault/old" && method === "POST") return vaultOld(request, env, ctx, url, user);
  if (rest === "/api/save" && method === "POST") return saveTree(request, env, ctx, url, guestName(request, ctx));
  if (rest === "/api/files" && method === "POST") return uploadFile(request, env, ctx, url, guestName(request, ctx));
  if (rest === "/api/files/usage" && method === "GET") return fileUsage(env, ctx);
  if (rest.startsWith("/api/files/") && (method === "GET" || method === "HEAD")) return serveFile(request, env, ctx, rest.slice(11));
  if (rest === "/api/latest" && method === "GET") return latestTree(request, env, ctx, url);
  // "Start my own tree here": copy the people the visitor picked into a new tree in their own account
  if (rest === "/api/fork" && method === "POST") return forkTree(request, env, ctx, url, user);
  if (rest === "/api/title" && method === "POST") return renameTree(request, env, ctx, url);
  if (rest === "/api/delete" && method === "POST") return deleteTree(request, env, ctx, url, user);
  // History page: every saved version, and going back to one (owners and edit links)
  if (rest === "/api/versions" && method === "GET") return listVersions(env, ctx);
  if (/^\/api\/versions\/\d+$/.test(rest) && method === "GET") return getVersion(env, ctx, Number(rest.slice(14)));
  // comments on a person: notes and corrections that don't change the record itself
  if (rest === "/api/comments" && method === "GET") return listComments(request, env, ctx, user);
  if (rest === "/api/comments" && method === "POST") return addComment(request, env, ctx, url, user, ctx.inviteName || guestName(request, ctx));
  if (/^\/api\/comments\/[A-Za-z0-9_-]{8,40}$/.test(rest) && method === "POST") return changeComment(request, env, ctx, url, user, rest.slice(14));
  // "Suggest a change": view-only relatives suggest, the owner approves or rejects (src/requests.js)
  if (rest === "/api/requests" || rest.startsWith("/api/requests/")) return requestRoute(rest, method, request, env, ctx, url, user, guestName(request, ctx),
    { json, readJson, now, newKey, cleanName, tooMany, failed, loadTree, safeJson, mergedId, sha256, inScope, notify: (kind, who) => notifyTree(env, ctx, url, user, kind, who) });
  // invited relatives and their roles (owner only)
  if (rest === "/api/members" || /^\/api\/members\/[A-Za-z0-9_-]{8,40}$/.test(rest)) {
    if (ctx.mode !== "owner") return json({ error: "not_owner" }, 403);
    const mid = rest.slice(13);
    if (!mid && method === "GET") return listMembers(env, ctx, url);
    if (!mid && method === "POST") return addMember(request, env, ctx, url);
    if (mid && method === "POST") return changeMember(request, env, ctx, url, mid);
    if (mid && method === "DELETE") return removeMember(request, env, ctx, url, mid);
  }
  // owner's privacy setting for view links and view-only invites
  if (rest === "/api/speak" && method === "POST") return speak(request, env, ctx, url);
  if (rest === "/api/privacy" && method === "POST") return setPrivacy(request, env, ctx, url);
  // automatic weekly backups (owner only): list, make one now, download one
  // copies of this tree's backups in the person's own Google Drive (owners and co-owners, signed in)
  if (rest === "/api/cloud" || /^\/cloud\/(google)\/connect$/.test(rest) || /^\/api\/cloud\/(google)\/disconnect$/.test(rest)) {
    if (ctx.mode !== "owner" || !user) return json({ error: "not_owner" }, 403);
    if (rest === "/api/cloud" && method === "GET") return cloudStatus(env, ctx, user);
    if (rest === "/api/cloud" && method === "POST") return cloudToggle(request, env, ctx, url, user);
    if (rest.startsWith("/cloud/") && method === "GET") return cloudConnect(env, ctx, url, user, rest.split("/")[2]);
    if (rest.endsWith("/disconnect") && method === "POST") return cloudDisconnect(request, env, url, user, rest.split("/")[3]);
  }
  if (rest === "/api/backups" || /^\/api\/backups\/[\w-]{6,40}$/.test(rest)) {
    if (ctx.mode !== "owner") return json({ error: "not_owner" }, 403);
    const bid = rest.slice(13);
    if (!bid && method === "GET") return listBackups(env, ctx);
    if (!bid && method === "POST") return backupNow(request, env, ctx, url, user);
    if (bid && (method === "GET" || method === "HEAD")) return getBackup(env, ctx, bid);
  }
  // handing the tree to another account (main owner only)
  if (rest === "/api/handover") {
    if (!ctx.primary) return json({ error: "Only the tree's main owner can hand it over." }, 403);
    if (method === "POST") return offerHandover(request, env, ctx, url, user);
    if (method === "DELETE") return cancelHandover(request, env, ctx, url);
  }
  if (rest === "/api/links") {
    if (ctx.mode !== "owner") return json({ error: "not_owner" }, 403);
    if (method === "GET") return listLinks(env, ctx, url);
    if (method === "POST") return makeLink(request, env, ctx, url);
    if (method === "DELETE") return dropLink(request, env, ctx, url);
  }
  return json({ error: "not_found" }, 404);
}

// ---- privacy setting and backups ----------------------------------------

async function setPrivacy(request, env, ctx, url) {
  if (ctx.mode !== "owner") return json({ error: "not_owner" }, 403);
  const body = await readJson(request, url);
  if (body.hide !== undefined) {
    // the tree-wide default for "Hide details" (links and invites that picked nothing of their own follow it)
    const hd = body.hide === null ? null : cleanHide(body.hide);
    if (hd === undefined) return json({ error: "hide" }, 400);
    await env.DB.prepare("UPDATE trees SET hide_default = ? WHERE id = ?").bind(hd && hd !== "[]" ? hd : null, ctx.tree).run();
    return json({ ok: true, hide: hd ? parseHide(hd) : [] });
  }
  await env.DB.prepare("UPDATE trees SET show_dead = ? WHERE id = ?").bind(body.dead ? 1 : null, ctx.tree).run();
  return json({ ok: true, dead: !!body.dead });
}

// Backups go to R2 (the FILES bucket), outside the database, so a database problem can't take them too.
// The daily cron backs up each tree once its newest backup is a week old and it has changed since.
// Each tree keeps its newest KEEP_BACKUPS. A backup is the tree's data, the same file as Tools > Import or export >
// Backup, so it can be loaded back with Import. Files stay stored with the tree and aren't copied again.
const KEEP_BACKUPS = 8;
const BACKUP_EVERY_MS = 7 * 864e5 - 3 * 36e5; // a week, less a little so the daily run doesn't drift a day later each week
const BACKUPS_PER_RUN = 200;
const BACKUP_NOW_MS = 10 * 6e4;               // "Back up now": at most once every 10 minutes
const backupKey = (tree, id) => "backups/" + tree + "/" + id + ".json";

async function makeBackup(env, tree, row, kind) {
  const t = now(), id = t.replace(/[^0-9]/g, "").slice(0, 14) + "-" + newKey().slice(0, 6).replace(/[^\w]/g, "x");
  const data = safeJson(row.data), people = data && Array.isArray(data.people) ? data.people.length : 0;
  await env.FILES.put(backupKey(tree, id), row.data, { httpMetadata: { contentType: "application/json" }, customMetadata: { version: String(row.version), kind } });
  await env.DB.prepare("INSERT INTO backups (tree_id, id, version, size, people, kind, created_at, enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(tree, id, row.version, enc.encode(row.data).length, people, kind, t, isVaultText(row.data) ? 1 : null).run();
  const old = await env.DB.prepare("SELECT id FROM backups WHERE tree_id = ? ORDER BY created_at DESC LIMIT -1 OFFSET ?").bind(tree, KEEP_BACKUPS).all();
  for (const o of old.results) {
    await env.FILES.delete(backupKey(tree, o.id));
    await env.DB.prepare("DELETE FROM backups WHERE tree_id = ? AND id = ?").bind(tree, o.id).run();
  }
  return { id, at: t, version: row.version, people, kind };
}

async function runBackups(env) {
  if (!env.FILES || !(await db(env))) return 0;
  const due = new Date(Date.now() - BACKUP_EVERY_MS).toISOString();
  const rows = await env.DB.prepare(
    "SELECT t.id, t.version, (SELECT b.version FROM backups b WHERE b.tree_id = t.id ORDER BY b.created_at DESC LIMIT 1) AS bv, " +
    "(SELECT MAX(b.created_at) FROM backups b WHERE b.tree_id = t.id) AS bt FROM trees t WHERE t.deleted_at IS NULL AND t.owner_id IS NOT NULL"
  ).all();
  let n = 0;
  for (const r of rows.results) {
    if (n >= BACKUPS_PER_RUN) break;
    if (r.bt && (r.bt > due || r.bv === r.version)) continue; // backed up this week, or nothing changed since
    if (!(await treePlus(env, r.id))) continue; // weekly backups are part of Plus
    const row = await env.DB.prepare("SELECT version, data FROM trees WHERE id = ?").bind(r.id).first();
    if (!row) continue;
    try { const b = await makeBackup(env, r.id, row, "auto"); n++; await copyToClouds(env, r.id, row.data, b.at); } catch (e) { console.error("backup", r.id, e); }
  }
  return n;
}

async function listBackups(env, ctx) {
  const rows = await env.DB.prepare("SELECT id, version, size, people, kind, created_at FROM backups WHERE tree_id = ? ORDER BY created_at DESC").bind(ctx.tree).all();
  const last = rows.results[0];
  return json({ on: !!env.FILES, keep: KEEP_BACKUPS, next: last ? new Date(Date.parse(last.created_at) + 7 * 864e5).toISOString() : null,
    backups: rows.results.map((r) => ({ id: r.id, at: r.created_at, version: r.version, size: r.size, people: r.people, kind: r.kind })) });
}

async function backupNow(request, env, ctx, url, user) {
  if (!env.FILES) return json({ error: "no_storage" }, 503);
  await readJson(request, url);
  if (!(await treePlus(env, ctx.tree))) return plusNeeded("backups", "Backups are part of Family Remnants Plus. You can still export a copy of your tree any time, free.");
  const last = await env.DB.prepare("SELECT created_at FROM backups WHERE tree_id = ? AND kind = 'now' ORDER BY created_at DESC LIMIT 1").bind(ctx.tree).first();
  if (last && Date.now() - Date.parse(last.created_at) < BACKUP_NOW_MS) return json({ error: "too_soon" }, 429);
  const row = await env.DB.prepare("SELECT version, data FROM trees WHERE id = ? AND deleted_at IS NULL").bind(ctx.tree).first();
  if (!row) return json({ error: "not_found" }, 404);
  const backup = await makeBackup(env, ctx.tree, row, "now");
  const copies = await copyToClouds(env, ctx.tree, row.data, backup.at);
  return json({ ok: true, backup, copies }, 201);
}

async function getBackup(env, ctx, id) {
  const row = await env.DB.prepare("SELECT created_at FROM backups WHERE tree_id = ? AND id = ?").bind(ctx.tree, id).first();
  const obj = row && env.FILES ? await env.FILES.get(backupKey(ctx.tree, id)) : null;
  if (!obj) return json({ error: "not_found" }, 404);
  const name = "family-tree-backup-" + row.created_at.slice(0, 10) + ".json";
  return new Response(obj.body, { headers: { ...privateHeaders("application/json; charset=utf-8"), "content-disposition": "attachment; filename=\"" + name + "\"" } });
}

// ---- copies in Google Drive (src/cloud.js) ----------------------------------
// cloud_links: one connected drive per account and service (refresh token sealed). cloud_trees: which of the trees
// that account owns or co-owns copy their backups there. Every backup (weekly or "Back up now") goes to each.
const CLOUD_IDS = Object.keys(CLOUDS);
const OAUTH_COOKIE = "__Host-fr_oauth";
const cloudRedirect = (url, p) => url.origin + "/oauth/" + p + "/callback";

async function ownsTree(env, tree, userId) {
  const t = await env.DB.prepare("SELECT owner_id FROM trees WHERE id = ? AND deleted_at IS NULL").bind(tree).first();
  if (!t) return false;
  if (t.owner_id === userId) return true;
  const m = await memberOf(env, tree, userId);
  return !!(m && m.mode === "owner");
}

async function cloudStatus(env, ctx, user) {
  const links = await env.DB.prepare("SELECT provider, label FROM cloud_links WHERE user_id = ?").bind(user.id).all();
  const trees = await env.DB.prepare("SELECT provider, last_at, last_error FROM cloud_trees WHERE user_id = ? AND tree_id = ?").bind(user.id, ctx.tree).all();
  return json({ clouds: CLOUD_IDS.map((p) => {
    const l = links.results.find((r) => r.provider === p), t = trees.results.find((r) => r.provider === p);
    return { id: p, name: CLOUDS[p].name, ready: cloudReady(env, p), linked: !!l, label: l ? l.label || "" : "", on: !!t, last: t ? t.last_at : null, error: t ? t.last_error : null };
  }) });
}

async function cloudToggle(request, env, ctx, url, user) {
  const body = await readJson(request, url), p = String(body.provider || "");
  if (!CLOUDS[p]) return json({ error: "bad_provider" }, 400);
  if (!body.on) { await env.DB.prepare("DELETE FROM cloud_trees WHERE user_id = ? AND provider = ? AND tree_id = ?").bind(user.id, p, ctx.tree).run(); return json({ ok: true }); }
  const l = await env.DB.prepare("SELECT 1 FROM cloud_links WHERE user_id = ? AND provider = ?").bind(user.id, p).first();
  if (!l) return json({ error: "not_linked" }, 400);
  await env.DB.prepare("INSERT OR IGNORE INTO cloud_trees (user_id, provider, tree_id, created_at) VALUES (?, ?, ?, ?)").bind(user.id, p, ctx.tree, now()).run();
  await copyLatest(env, ctx.tree);
  return json({ ok: true });
}

// "Connect": remember who asked (state in a short-lived cookie) and send them to the service's sign-in page
async function cloudConnect(env, ctx, url, user, p) {
  if (!cloudReady(env, p)) return messagePage(503, CLOUDS[p].name + " isn't set up yet", "The site's owner still needs to add the " + CLOUDS[p].name + " keys. Your backups are still kept on the site.", user);
  const state = newKey();
  return new Response(null, { status: 302, headers: { location: authUrl(env, p, cloudRedirect(url, p), state),
    "set-cookie": `${OAUTH_COOKIE}=${state}.${p}.${encodeURIComponent(ctx.tree)}.${encodeURIComponent(ctx.base)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=900`, "cache-control": "no-store" } });
}

async function cloudCallback(request, env, url, user, p) {
  const back = (base, res) => new Response(null, { status: 302, headers: { location: (base || "/account") + "?cloud=" + p + "-" + res, "set-cookie": `${OAUTH_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`, "cache-control": "no-store" } });
  const [state, cp, treeEnc, baseEnc] = (cookie(request, OAUTH_COOKIE) || "").split(".");
  const tree = decodeURIComponent(treeEnc || ""), base = decodeURIComponent(baseEnc || "");
  const safeBase = /^\/t\/[\w-]+$/.test(base) ? base : "";
  if (!user) return toLogin(url);
  if (!state || cp !== p || url.searchParams.get("state") !== state || !cloudReady(env, p)) return back(safeBase, "failed");
  if (url.searchParams.get("error") || !url.searchParams.get("code")) return back(safeBase, "cancelled");
  if (!(await ownsTree(env, tree, user.id))) return back(safeBase, "failed");
  try {
    const t = await exchange(env, p, url.searchParams.get("code"), cloudRedirect(url, p));
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO cloud_links (user_id, provider, token, label, folder, created_at) VALUES (?, ?, ?, ?, NULL, ?)").bind(user.id, p, await seal(env, p, t.refresh), t.label, now()),
      env.DB.prepare("INSERT OR IGNORE INTO cloud_trees (user_id, provider, tree_id, created_at) VALUES (?, ?, ?, ?)").bind(user.id, p, tree, now()),
      env.DB.prepare("UPDATE cloud_trees SET last_error = NULL WHERE user_id = ? AND provider = ?").bind(user.id, p),
    ]);
  } catch (e) { console.error("cloud connect", p, e); return back(safeBase, "failed"); }
  await copyLatest(env, tree); // a first copy straight away, so they can see it in their drive
  return back(safeBase, "connected");
}

async function cloudDisconnect(request, env, url, user, p) {
  await readJson(request, url);
  const l = await env.DB.prepare("SELECT token FROM cloud_links WHERE user_id = ? AND provider = ?").bind(user.id, p).first();
  if (l && cloudReady(env, p)) { try { await cloudRevoke(env, p, await unseal(env, p, l.token)); } catch {} }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM cloud_links WHERE user_id = ? AND provider = ?").bind(user.id, p),
    env.DB.prepare("DELETE FROM cloud_trees WHERE user_id = ? AND provider = ?").bind(user.id, p),
  ]);
  return json({ ok: true });
}

// the newest backup of a tree (or a fresh one if it has none yet) to every drive switched on for it
async function copyLatest(env, tree) {
  if (!env.FILES) return [];
  const b = await env.DB.prepare("SELECT id, created_at FROM backups WHERE tree_id = ? ORDER BY created_at DESC LIMIT 1").bind(tree).first();
  const obj = b ? await env.FILES.get(backupKey(tree, b.id)) : null;
  if (obj) return copyToClouds(env, tree, await obj.text(), b.created_at);
  const row = await env.DB.prepare("SELECT version, data FROM trees WHERE id = ? AND deleted_at IS NULL").bind(tree).first();
  if (!row) return [];
  const nb = await makeBackup(env, tree, row, "auto");
  return copyToClouds(env, tree, row.data, nb.at);
}

async function copyToClouds(env, tree, text, at) {
  const rows = await env.DB.prepare("SELECT c.user_id, c.provider, l.token, l.folder FROM cloud_trees c JOIN cloud_links l ON l.user_id = c.user_id AND l.provider = c.provider WHERE c.tree_id = ?").bind(tree).all();
  const out = [];
  for (const r of rows.results) {
    const p = r.provider;
    if (!CLOUDS[p]) continue; // a service that was removed (OneDrive)
    let error = null;
    try {
      if (!cloudReady(env, p)) throw Object.assign(new Error("not_ready"), { code: "not_ready" });
      if (!(await ownsTree(env, tree, r.user_id))) { await env.DB.prepare("DELETE FROM cloud_trees WHERE user_id = ? AND provider = ? AND tree_id = ?").bind(r.user_id, p, tree).run(); continue; }
      const tok = await cloudRefresh(env, p, await unseal(env, p, r.token));
      const res = await cloudUpload(p, tok.access, r.folder || "", backupName(shownTitle(tree, text), at), text);
      await env.DB.prepare("UPDATE cloud_links SET token = ?, folder = ? WHERE user_id = ? AND provider = ?").bind(await seal(env, p, tok.refresh), res.folder || null, r.user_id, p).run();
    } catch (e) { error = (e && e.code) || "failed"; console.error("cloud copy", p, tree, e); }
    // a failed copy keeps the date of the last one that worked, and says what went wrong
    await env.DB.prepare(error ? "UPDATE cloud_trees SET last_error = ? WHERE user_id = ? AND provider = ? AND tree_id = ?" : "UPDATE cloud_trees SET last_at = ?, last_error = NULL WHERE user_id = ? AND provider = ? AND tree_id = ?")
      .bind(error || now(), r.user_id, p, tree).run();
    out.push({ provider: p, ok: !error, error });
  }
  return out;
}

// ---- database -----------------------------------------------------------

let schemaReady = false;

async function db(env) {
  if (!env.DB) return false;
  if (schemaReady) return true;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS trees (id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tree_unlocks (sid TEXT NOT NULL, tree_id TEXT NOT NULL, expires_at TEXT NOT NULL, PRIMARY KEY (sid, tree_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS links (key TEXT PRIMARY KEY, tree_id TEXT NOT NULL, mode TEXT NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS links_tree ON links (tree_id, mode)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS versions (tree_id TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL, saved_at TEXT NOT NULL, saved_by TEXT, PRIMARY KEY (tree_id, version))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, created_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at TEXT NOT NULL)"),
    // one-time password reset links the site owner makes (only a hash of the token is kept)
    env.DB.prepare("CREATE TABLE IF NOT EXISTS resets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, created_by TEXT)"),
    // "start over" links emailed to an address (only a hash of the token is kept)
    env.DB.prepare("CREATE TABLE IF NOT EXISTS restarts (id TEXT PRIMARY KEY, email TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT)"),
    // seen = 1 once a saved tree has pointed at the file; orphaned_at = when the tree stopped pointing at it
    env.DB.prepare("CREATE TABLE IF NOT EXISTS files (tree_id TEXT NOT NULL, id TEXT NOT NULL, size INTEGER NOT NULL, type TEXT NOT NULL, name TEXT, created_at TEXT NOT NULL, created_by TEXT, seen INTEGER NOT NULL DEFAULT 0, orphaned_at TEXT, PRIMARY KEY (tree_id, id))"),
    // comments on a person (kind "note" or "fix"); token = hash of a random key kept in the commenter's browser, so view-link visitors can find their own again
    env.DB.prepare("CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, tree_id TEXT NOT NULL, person TEXT NOT NULL, body TEXT NOT NULL, kind TEXT NOT NULL, by_name TEXT, by_user TEXT, token TEXT, via TEXT NOT NULL, created_at TEXT NOT NULL, done_at TEXT, done_by TEXT, deleted_at TEXT)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS comments_tree ON comments (tree_id, created_at)"),
    // relatives invited to a tree: role 'view', 'own' (their own details, partner and children: person = who they are) or 'edit'.
    // invite = the key in their invite link until they join (then NULL); user_id = the account that joined
    env.DB.prepare("CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, tree_id TEXT NOT NULL, user_id TEXT, invite TEXT, label TEXT, role TEXT NOT NULL, person TEXT, created_at TEXT NOT NULL, joined_at TEXT, removed_at TEXT)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS members_tree ON members (tree_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS members_user ON members (user_id)"),
    env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS members_invite ON members (invite)"),
    // automatic weekly backups: the tree's data is copied to R2 (FILES bucket, key backups/<tree>/<id>.json); kind 'auto' or 'now'
    env.DB.prepare("CREATE TABLE IF NOT EXISTS cloud_links (user_id TEXT NOT NULL, provider TEXT NOT NULL, token TEXT NOT NULL, label TEXT, folder TEXT, created_at TEXT NOT NULL, PRIMARY KEY (user_id, provider))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS cloud_trees (user_id TEXT NOT NULL, provider TEXT NOT NULL, tree_id TEXT NOT NULL, created_at TEXT NOT NULL, last_at TEXT, last_error TEXT, PRIMARY KEY (user_id, provider, tree_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS backups (tree_id TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, size INTEGER NOT NULL, people INTEGER, kind TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (tree_id, id))"),
    // 2 Factor Authentication: a password that was right, waiting for the code from the authenticator app (only a hash of the ticket is kept)
    env.DB.prepare("CREATE TABLE IF NOT EXISTS logins (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0)"),
    // share link open log (src/open-log.js): when a link or invite opened, coarse device and country only (no IP, no names), kept 90 days
    env.DB.prepare("CREATE TABLE IF NOT EXISTS link_opens (id INTEGER PRIMARY KEY AUTOINCREMENT, tree_id TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, at TEXT NOT NULL, device TEXT NOT NULL, country TEXT NOT NULL DEFAULT '')"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS link_opens_ref ON link_opens (ref, at)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS link_opens_tree ON link_opens (tree_id, at)"),
    // passkeys (src/passkeys.js): public keys only, plus one-use challenges
    ...PASSKEY_TABLES.map((q) => env.DB.prepare(q)),
  ]);
  const ucols = await env.DB.prepare("PRAGMA table_info(users)").all();
  if (!ucols.results.some((c) => c.name === "name")) await env.DB.prepare("ALTER TABLE users ADD COLUMN name TEXT").run();
  if (!ucols.results.some((c) => c.name === "last_login")) await env.DB.prepare("ALTER TABLE users ADD COLUMN last_login TEXT").run();
  if (!ucols.results.some((c) => c.name === "last_tree")) await env.DB.prepare("ALTER TABLE users ADD COLUMN last_tree TEXT").run();
  if (!ucols.results.some((c) => c.name === "last_view")) await env.DB.prepare("ALTER TABLE users ADD COLUMN last_view TEXT").run();
  if (!ucols.results.some((c) => c.name === "notify")) await env.DB.prepare("ALTER TABLE users ADD COLUMN notify TEXT").run();
  // settings = look-and-feel choices that follow the account across devices (src/settings-sync.js)
  if (!ucols.results.some((c) => c.name === "settings")) await env.DB.prepare("ALTER TABLE users ADD COLUMN settings TEXT").run();
  // recovery = hash of the account's recovery code; recovery_ok = when they confirmed they saved it
  if (!ucols.results.some((c) => c.name === "recovery")) await env.DB.prepare("ALTER TABLE users ADD COLUMN recovery TEXT").run();
  if (!ucols.results.some((c) => c.name === "recovery_ok")) await env.DB.prepare("ALTER TABLE users ADD COLUMN recovery_ok TEXT").run();
  // 2 Factor Authentication: totp = the authenticator secret while it's on, totp_on = when it was turned on,
  // totp_step = the 30-second step of the last code used (the same code never works twice), totp_new = a secret being set up
  for (const c of ["totp", "totp_on", "totp_new"]) if (!ucols.results.some((x) => x.name === c)) await env.DB.prepare("ALTER TABLE users ADD COLUMN " + c + " TEXT").run();
  if (!ucols.results.some((c) => c.name === "totp_step")) await env.DB.prepare("ALTER TABLE users ADD COLUMN totp_step INTEGER").run();
  // "Share from here" links remember the person the tree opens at
  const lcols = await env.DB.prepare("PRAGMA table_info(links)").all();
  if (!lcols.results.some((c) => c.name === "start")) await env.DB.prepare("ALTER TABLE links ADD COLUMN start TEXT").run();
  // each saved version remembers the last change in it, for the History page
  const vcols = await env.DB.prepare("PRAGMA table_info(versions)").all();
  if (!vcols.results.some((c) => c.name === "note")) {
    await env.DB.prepare("ALTER TABLE versions ADD COLUMN note TEXT").run();
    try { await env.DB.prepare("UPDATE versions SET note = COALESCE(substr(json_extract(data, '$.log[#-1].m'), 1, 200), '') WHERE note IS NULL").run(); } catch (e) { /* older rows just show "Saved" */ }
  }
  // invite links remember when they were last opened (shown to the owner)
  const mcols = await env.DB.prepare("PRAGMA table_info(members)").all();
  if (!mcols.results.some((c) => c.name === "used_at")) await env.DB.prepare("ALTER TABLE members ADD COLUMN used_at TEXT").run();
  // "Share from here" invites: the person the invite link opens the tree at
  if (!mcols.results.some((c) => c.name === "start")) await env.DB.prepare("ALTER TABLE members ADD COLUMN start TEXT").run();
  // "Who is included": a link or invite can be limited to some people (JSON list of ids; empty = everyone), src/scope.js
  if (!mcols.results.some((c) => c.name === "scope")) await env.DB.prepare("ALTER TABLE members ADD COLUMN scope TEXT").run();
  if (!lcols.results.some((c) => c.name === "scope")) await env.DB.prepare("ALTER TABLE links ADD COLUMN scope TEXT").run();
  // "Hide details": kinds of details (dates, places, contact, notes, photos, work) a link or invite never sends; null = follow the tree default (src/hide.js)
  if (!mcols.results.some((c) => c.name === "hide")) await env.DB.prepare("ALTER TABLE members ADD COLUMN hide TEXT").run();
  if (!lcols.results.some((c) => c.name === "hide")) await env.DB.prepare("ALTER TABLE links ADD COLUMN hide TEXT").run();
  // links can stop working after a day, a week or a month (ISO time; null = never)
  if (!lcols.results.some((c) => c.name === "expires_at")) await env.DB.prepare("ALTER TABLE links ADD COLUMN expires_at TEXT").run();
  // invites can stop working too (ISO time; null = never). An account that already joined keeps its access.
  if (!mcols.results.some((c) => c.name === "expires_at")) await env.DB.prepare("ALTER TABLE members ADD COLUMN expires_at TEXT").run();
  const cols = await env.DB.prepare("PRAGMA table_info(trees)").all();
  if (!cols.results.some((c) => c.name === "hide_default")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN hide_default TEXT").run();
  if (!cols.results.some((c) => c.name === "deleted_at")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN deleted_at TEXT").run();
  // owner's privacy setting: 1 = view links and view-only invites see full details of people who have passed away
  if (!cols.results.some((c) => c.name === "show_dead")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN show_dead INTEGER").run();
  // owner switch: 1 = don't log share link opens (and the log is cleared)
  if (!cols.results.some((c) => c.name === "open_log_off")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN open_log_off INTEGER").run();
  if (!cols.results.some((c) => c.name === "pass_lock")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN pass_lock TEXT").run();
  if (!cols.results.some((c) => c.name === "pass_kind")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN pass_kind TEXT").run();
  // Vault trees (src/vault.js): the tree key wrapped by the passphrase and by the recovery key (JSON); the tree itself is scrambled in trees.data
  if (!cols.results.some((c) => c.name === "vault")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN vault TEXT").run();
  // backups already scrambled with a Vault tree's key (1); older readable ones are swept by vaultOld
  const bcols = await env.DB.prepare("PRAGMA table_info(backups)").all();
  if (!bcols.results.some((c) => c.name === "enc")) await env.DB.prepare("ALTER TABLE backups ADD COLUMN enc INTEGER").run();
  // handing a tree to another account: hand_to = who it's offered to, until they accept; hand_keep = 1 keeps the old owner as a co-owner
  for (const c of ["hand_to", "hand_at"]) if (!cols.results.some((x) => x.name === c)) await env.DB.prepare("ALTER TABLE trees ADD COLUMN " + c + " TEXT").run();
  if (!cols.results.some((c) => c.name === "hand_keep")) await env.DB.prepare("ALTER TABLE trees ADD COLUMN hand_keep INTEGER").run();
  if (!cols.results.some((c) => c.name === "owner_id")) {
    await env.DB.batch([
      env.DB.prepare("ALTER TABLE trees ADD COLUMN owner_id TEXT"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS trees_owner ON trees (owner_id)"),
    ]);
  }
  schemaReady = true;
  return true;
}

function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const now = () => new Date().toISOString();

function treeFrom(html) {
  const m = html.match(DATA_RE);
  return m ? m[0].slice(m[1].length, m[0].length - m[2].length) : null;
}

// The family tree starts from the copy inside family/index.html (built from page/ by tools/build-page.mjs).
async function loadTree(env, id) {
  const q = () => env.DB.prepare("SELECT version, data, owner_id, deleted_at, show_dead, hide_default, pass_lock, vault, hand_to FROM trees WHERE id = ?").bind(id).first();
  let row = await q();
  if (!row && id === FAMILY) {
    const t = now();
    await env.DB.prepare("INSERT OR IGNORE INTO trees (id, version, data, created_at, updated_at, updated_by) VALUES (?, 1, ?, ?, ?, 'starting copy')")
      .bind(FAMILY, treeFrom(familyHtml), t, t).run();
    row = await q();
  }
  return row && row.deleted_at ? null : row;
}

function safeJson(t) { try { return JSON.parse(t); } catch { return null; } }

function checkTree(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.people) || !Array.isArray(data.fams)) return null;
  const text = JSON.stringify(data);
  return text.length > MAX_TREE ? null : text;
}

// the name shown for a tree (the family tree had a fixed name before trees could be renamed)
let FAMILY_TITLE = ""; // set per request from the FAMILY_TITLE variable in the Cloudflare dashboard
// The family page has placeholders (__FAMILY_TITLE__, __SIDE_A_LABEL__, __SIDE_B_LABEL__, and __JS_* inside window.__NAMES) for names that live in dashboard variables (FAMILY_TITLE, SIDE_A, SIDE_B), so no names are kept in the code.
function familyPage(env, withBranches) {
  const title = env.FAMILY_TITLE || "Family tree", a = env.SIDE_A || "First", b = env.SIDE_B || "Second";
  const js = (v) => JSON.stringify(String(v)).slice(1, -1).replace(/</g, "\\u003c"); // inside the page's names script (window.__NAMES)
  return familyHtml.replaceAll("__JS_FAMILY_TITLE__", js(title)).replaceAll("__JS_SIDE_A__", js(a)).replaceAll("__JS_SIDE_B__", js(b)).replaceAll("__JS_BRANCH_LINKS__", js(withBranches && env.BRANCH_LINKS ? env.BRANCH_LINKS : '{"s":[],"z":[]}'))
    .replaceAll("__FAMILY_TITLE__", title).replaceAll("__SIDE_A_LABEL__", a + "'s side").replaceAll("__SIDE_B_LABEL__", b + "'s side");
}
function shownTitle(id, text) { const t = treeTitle(text); return id === FAMILY && t === "Family tree" && FAMILY_TITLE ? FAMILY_TITLE : t; }

function treeTitle(text) {
  if (isVaultText(text)) return "Vault tree";
  try { const d = JSON.parse(text); return d.title || "Family tree"; } catch { return "Family tree"; }
}

async function readJson(request, url) {
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin && !(APP_ORIGINS.has(origin) && hasBearer(request))) throw new HttpError(403, "origin");
  if (!(request.headers.get("content-type") || "").includes("application/json")) throw new HttpError(415, "type");
  try { return await request.json(); } catch { throw new HttpError(400, "bad_json"); }
}

class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}

// ---- accounts -----------------------------------------------------------

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

async function hashPassword(password, saltHex, iter = 100000) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/../g), (h) => parseInt(h, 16)) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return `pbkdf2$${iter}$${hex(salt)}$${hex(bits)}`;
}

async function checkPassword(password, stored) {
  const [, iter, salt] = stored.split("$");
  return safeEqual(await hashPassword(password, salt, Number(iter)), stored);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function cookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}

async function currentUser(request, env) {
  // the apps send their token in a header; a browser page sends the cookie
  const bearer = /^Bearer (\S{20,200})$/i.exec(request.headers.get("authorization") || "");
  const token = cookie(request, COOKIE) || (bearer ? bearer[1] : null);
  if (!token) return null;
  return env.DB.prepare("SELECT s.id AS sid, u.id, u.email, u.name, u.last_tree, u.last_view, u.recovery, u.recovery_ok, u.totp_on FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?")
    .bind(await sha256(token), now()).first();
}

async function markLogin(env, userId) {
  try { await env.DB.prepare("UPDATE users SET last_login = ? WHERE id = ?").bind(now(), userId).run(); } catch {}
}

async function startSession(env, userId) {
  await markLogin(env, userId);
  const token = newKey() + newKey();
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, now(), expires.toISOString()).run();
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}

// ---- several accounts in one browser --------------------------------------
// The active account is the usual session cookie. The other signed-in accounts keep their own, separate session tokens
// in a second HttpOnly cookie (never readable by page scripts). Each one was made by a full sign-in (password, and the
// 2 Factor Authentication code where it is on), so switching never skips a check; a tree unlock belongs to its session, so it stays with its account.
const ALT = "__Host-fr_alt";
const MAX_ACCOUNTS = 5;
const cookieStr = (name, value, age) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const altCookie = (tokens) => tokens.length ? cookieStr(ALT, tokens.join("."), SESSION_DAYS * 86400) : cookieStr(ALT, "", 0);
function altTokens(request) {
  return (cookie(request, ALT) || "").split(".").filter((t) => /^[\w-]{20,200}$/.test(t)).slice(0, MAX_ACCOUNTS - 1);
}
// the other accounts whose sessions are still good (one per account, never the active one)
async function altAccounts(request, env, activeUserId) {
  const out = [];
  for (const token of altTokens(request)) {
    const row = await env.DB.prepare("SELECT s.id AS sid, u.id, u.email, u.name, u.last_tree FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?").bind(await sha256(token), now()).first();
    if (row && row.id !== activeUserId && !out.some((o) => o.id === row.id)) out.push({ token, ...row });
  }
  return out;
}
// A sign-in made with "Add another account": the account that was active stays signed in, as one of the others.
async function signInCookies(request, env, userId, add) {
  const main = await startSession(env, userId);
  if (!add) return main;
  const cur = await currentUser(request, env);
  const keep = await altAccounts(request, env, userId);
  if (cur && cur.id !== userId && !keep.some((k) => k.id === cur.id)) keep.unshift({ token: cookie(request, COOKIE) });
  return [main, altCookie(keep.map((k) => k.token).slice(0, MAX_ACCOUNTS - 1))];
}
async function addBlocked(request, env, body) {
  if (!body || body.add !== true) return null;
  const cur = await currentUser(request, env);
  if (cur && (await altAccounts(request, env, cur.id)).length >= MAX_ACCOUNTS - 1) return json({ error: "You can be signed in to " + MAX_ACCOUNTS + " accounts at a time. Sign one out first." }, 400);
  return null;
}
async function accountsList(request, env, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const others = await altAccounts(request, env, user.id);
  return json({ current: { id: user.id, email: user.email, name: user.name || "" }, others: others.map((o) => ({ id: o.id, email: o.email, name: o.name || "" })), max: MAX_ACCOUNTS });
}
async function accountSwitch(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const others = await altAccounts(request, env, user.id);
  const to = others.find((o) => o.id === String(body.id || ""));
  if (!to) return json({ error: "That account isn't signed in here any more. Add it again.", gone: true }, 404);
  const rest = [{ token: cookie(request, COOKIE) }, ...others.filter((o) => o !== to)].filter((o) => o.token);
  // straight to that account's tree: the one it had open last, else its newest one, else My trees
  let next = await lastTree(env, to);
  if (!next) { const t = await env.DB.prepare("SELECT id FROM trees WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1").bind(to.id).first(); next = t ? "/t/" + t.id : ""; }
  return json({ ok: true, next }, 200, { "set-cookie": [cookieStr(COOKIE, to.token, SESSION_DAYS * 86400), altCookie(rest.map((r) => r.token))] });
}
// Sign one of the other accounts out (its session ends), or all of them
async function accountRemove(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const others = await altAccounts(request, env, user.id);
  const gone = others.filter((o) => body.all === true || o.id === String(body.id || ""));
  for (const g of gone) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(g.sid).run();
  return json({ ok: true }, 200, { "set-cookie": altCookie(others.filter((o) => !gone.includes(o)).map((o) => o.token)) });
}

const cleanEmail = (e) => String(e || "").trim().toLowerCase();
const okEmail = (e) => e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// Slows down password guessing: 10 failed tries per email or address per 15 minutes.
async function tooMany(env, key, max = 10) {
  const row = await env.DB.prepare("SELECT count, reset_at FROM attempts WHERE key = ?").bind(key).first();
  return !!row && row.reset_at > now() && row.count >= max;
}
async function failed(env, key, minutes = 15) {
  const reset = new Date(Date.now() + minutes * 60 * 1000).toISOString(), t = now();
  await env.DB.prepare("INSERT INTO attempts (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN reset_at > ? THEN count + 1 ELSE 1 END, reset_at = CASE WHEN reset_at > ? THEN reset_at ELSE ? END")
    .bind(key, reset, t, t, reset).run();
}

async function signup(request, env, url) {
  const body = await readJson(request, url);
  const email = cleanEmail(body.email), password = String(body.password || "");
  const name = String(body.name || "").trim().slice(0, 80);
  if (!okEmail(email)) return json({ error: "Enter a valid email address." }, 400);
  if (password.length < 8) return json({ error: "Use at least 8 characters for your password." }, 400);
  if (password.length > 200) return json({ error: "That password is too long." }, 400);
  const ip = "ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if (await tooMany(env, ip)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const bad = await checkSignupEmail(email);
  if (bad) return json(bad, 400);
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first();
  if (exists) { await failed(env, ip); return json({ error: "There's already an account with that email. Log in instead." }, 409); }
  const id = "u_" + newKey();
  const code = newCode();
  await env.DB.prepare("INSERT INTO users (id, email, name, pass, created_at, recovery) VALUES (?, ?, ?, ?, ?, ?)").bind(id, email, name, await hashPassword(password), now(), await codeHash(id, code)).run();
  // a plain sign-up (not an invite, a saved starter tree or a share link) opens straight on a first tree that asks for their name
  let next;
  if (body.fresh === true) {
    const made = await insertTree(env, { id, email }, JSON.parse(treeFrom(starterHtml)), "Tree started");
    if (made.url) next = made.url;
  }
  return json({ ok: true, code, ...(next ? { next } : {}) }, 201, { "set-cookie": await startSession(env, id) });
}

async function login(request, env, url) {
  const body = await readJson(request, url);
  const blocked = await addBlocked(request, env, body);
  if (blocked) return blocked;
  const email = cleanEmail(body.email), password = String(body.password || "");
  const ip = "ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if ((await tooMany(env, "em:" + email)) || (await tooMany(env, ip))) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const u = await env.DB.prepare("SELECT id, pass, last_tree, totp_on FROM users WHERE email = ?").bind(email).first();
  const ok = u ? await checkPassword(password, u.pass) : (await hashPassword(password), false);
  if (!ok) {
    await failed(env, "em:" + email);
    await failed(env, ip);
    return json({ error: "That email and password don't match." }, 401);
  }
  // 2 Factor Authentication is on: no session yet, only a short-lived ticket for the code step
  if (u.totp_on) {
    const ticket = newKey() + newKey(), t = now();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM logins WHERE user_id = ? OR expires_at < ?").bind(u.id, t),
      env.DB.prepare("INSERT INTO logins (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(ticket), u.id, t, new Date(Date.now() + LOGIN_MINUTES * 60e3).toISOString()),
    ]);
    return json({ ok: true, two: true, ticket });
  }
  return json({ ok: true, next: await lastTree(env, u) }, 200, { "set-cookie": await signInCookies(request, env, u.id, body.add === true) });
}

// ---- the desktop program and Android app ---------------------------------
// They work fully offline. Signing in (Settings > Log in to sync) gets a token that stays on the device for a year;
// after that the app talks to the same /t/<id>/api/... routes a browser tab does, with the token in a header.
const APP_TOKEN_DAYS = 400;
async function appLogin(request, env) {
  let body; try { body = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  const email = cleanEmail(body.email), password = String(body.password || "");
  const ip = "ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if ((await tooMany(env, "em:" + email)) || (await tooMany(env, ip))) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const u = await env.DB.prepare("SELECT id, name, email, pass, totp_on FROM users WHERE email = ?").bind(email).first();
  const ok = u ? await checkPassword(password, u.pass) : (await hashPassword(password), false);
  if (!ok) {
    await failed(env, "em:" + email); await failed(env, ip);
    return json({ error: "That email and password don't match." }, 401);
  }
  if (u.totp_on) {
    if (!body.code) return json({ ok: false, two: true });
    if (await tooMany(env, "2f:u:" + u.id, 10)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
    const full = await totpUser(env, u.id);
    if ((await secondFactor(env, full, body.code)) !== "app") { await failed(env, "2f:u:" + u.id); return json({ error: "That code isn't right. Check the newest code in your authenticator app.", two: true }, 401); }
  }
  const token = newKey() + newKey();
  await markLogin(env, u.id);
  await env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), u.id, now(), new Date(Date.now() + APP_TOKEN_DAYS * 864e5).toISOString()).run();
  return json({ ok: true, token, email: u.email, name: u.name || "" });
}

async function appLogout(request, env, user) {
  const bearer = /^Bearer (\S{20,200})$/i.exec(request.headers.get("authorization") || "");
  if (user && bearer) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(bearer[1])).run();
  return json({ ok: true });
}

// the trees this account owns, for the app's "which tree?" choice
async function appTrees(env, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const { results } = await env.DB.prepare("SELECT id, version, updated_at, data, pass_lock, pass_kind FROM trees WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 50").bind(user.id).all();
  return json({ ok: true, email: user.email, name: user.name || "", trees: results.filter((r) => !isVaultText(r.data)).map((r) => { // Vault trees can't open in the apps (they hold no passphrase)
    const d = safeJson(r.data);
    return { id: r.id, title: (d && d.title) || "Family tree", people: d && Array.isArray(d.people) ? d.people.filter((p) => p && !p.c && !p.u).length : 0, version: r.version, at: r.updated_at, ...(r.pass_lock ? { locked: true, lock: r.pass_kind === "pin" || r.pass_kind === "pattern" ? r.pass_kind : "passphrase" } : {}) };
  }) });
}

// ---- 2 Factor Authentication ---------------------------------------------------
// Optional, for any account (Account > 2 Factor Authentication). With it on, logging in takes the password and then a
// 6-digit code from an authenticator app. The recovery code works in place of the app code, so losing the phone
// never locks anyone out: using it signs them in, turns 2 Factor Authentication off (they can set it up again on the new phone)
// and gives them a fresh recovery code. A reset link from the site owner turns it off too.
const LOGIN_MINUTES = 10;   // how long the code step waits after a right password
const LOGIN_TRIES = 5;      // wrong codes per ticket before they have to start again with the password

const totpUser = (env, id) => env.DB.prepare("SELECT id, email, totp, totp_on, totp_step, totp_new, recovery FROM users WHERE id = ?").bind(id).first();

// a code from the app (6 digits) or the recovery code (20 letters and numbers). Returns "app", "recovery" or "".
// An app code is used up: the same one (or an older one) never works again for this account.
async function secondFactor(env, u, typed) {
  const raw = String(typed || "");
  // a passkey check made just now on the same page ("pk:<one-use token>") stands in for the code
  if (raw.startsWith("pk:")) return (await consumeStepUp(env, passkeyHelpers, u.id, raw)) ? "passkey" : "";
  if (/^\s*\d{3}\s?\d{3}\s*$/.test(raw) && u.totp) {
    const step = await checkCode(u.totp, raw, u.totp_step == null ? -1 : Number(u.totp_step));
    if (step < 0) return "";
    const res = await env.DB.prepare("UPDATE users SET totp_step = ? WHERE id = ? AND (totp_step IS NULL OR totp_step < ?)").bind(step, u.id, step).run();
    return res.meta && res.meta.changes === 1 ? "app" : "";
  }
  const code = normCode(raw);
  if (code.length === 20 && u.recovery && safeEqual(await codeHash(u.id, code), u.recovery)) return "recovery";
  return "";
}

// using the recovery code: 2 Factor Authentication goes off and the code is swapped for a new one (it was typed somewhere, so it's spent)
async function spendRecovery(env, userId) {
  const code = newCode();
  await env.DB.prepare("UPDATE users SET recovery = ?, recovery_ok = NULL, totp = NULL, totp_on = NULL, totp_step = NULL, totp_new = NULL WHERE id = ?").bind(await codeHash(userId, code), userId).run();
  return code;
}

async function loginCode(request, env, url) {
  const body = await readJson(request, url);
  const ip = "2f:ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if (await tooMany(env, ip, 20)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const ticket = String(body.ticket || "");
  const row = ticket.length >= 32 && ticket.length <= 64 ? await env.DB.prepare("SELECT id, user_id, tries FROM logins WHERE id = ? AND expires_at > ?").bind(await sha256(ticket), now()).first() : null;
  if (!row) return json({ error: "This sign-in took too long. Enter your email and password again.", restart: true }, 410);
  if (await tooMany(env, "2f:u:" + row.user_id, 10)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const u = await totpUser(env, row.user_id);
  const how = u && u.totp_on ? await secondFactor(env, u, body.code) : "";
  if (!how) {
    await failed(env, ip); await failed(env, "2f:u:" + row.user_id);
    const left = LOGIN_TRIES - row.tries - 1;
    if (left <= 0) { await env.DB.prepare("DELETE FROM logins WHERE id = ?").bind(row.id).run(); return json({ error: "Too many wrong codes. Enter your email and password again.", restart: true }, 401); }
    await env.DB.prepare("UPDATE logins SET tries = tries + 1 WHERE id = ?").bind(row.id).run();
    return json({ error: "That code isn't right. Check the newest code in your app and try again." }, 401);
  }
  // the ticket works once
  const used = await env.DB.prepare("DELETE FROM logins WHERE id = ?").bind(row.id).run();
  if (!used.meta || used.meta.changes !== 1) return json({ error: "This sign-in took too long. Enter your email and password again.", restart: true }, 410);
  const full = await env.DB.prepare("SELECT id, last_tree FROM users WHERE id = ?").bind(u.id).first();
  const out = { ok: true, next: await lastTree(env, full) };
  if (how === "recovery") { out.code = await spendRecovery(env, u.id); out.off = true; }
  return json(out, 200, { "set-cookie": await signInCookies(request, env, u.id, body.add === true) });
}

// Account > 2 Factor Authentication: start setting it up (a new secret, kept aside until a code from it is typed back)
async function totpStart(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  await readJson(request, url);
  if (user.totp_on) return json({ error: "2 Factor Authentication is already on." }, 400);
  const secret = newSecret();
  await env.DB.prepare("UPDATE users SET totp_new = ? WHERE id = ?").bind(secret, user.id).run();
  return json({ ok: true, secret, uri: otpauthUri(secret, user.email) });
}

async function totpEnable(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  if (await tooMany(env, "2fs:u:" + user.id, 10)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const u = await totpUser(env, user.id);
  if (u.totp_on) return json({ error: "2 Factor Authentication is already on." }, 400);
  if (!u.totp_new) return json({ error: "Start again: press Set up 2 Factor Authentication." }, 400);
  const step = await checkCode(u.totp_new, body.code);
  if (step < 0) { await failed(env, "2fs:u:" + user.id); return json({ error: "That code isn't right. Check the time on your phone is set automatically, then type the newest code." }, 400); }
  // on, and every other device signs out (this one stays signed in)
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET totp = totp_new, totp_new = NULL, totp_on = ?, totp_step = ? WHERE id = ? AND totp_new = ?").bind(now(), step, user.id, u.totp_new),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").bind(user.id, user.sid),
  ]);
  return json({ ok: true });
}

// turning it off takes the password and a code (from the app, or the recovery code if the phone is gone)
async function totpDisable(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  if (await tooMany(env, "2fs:u:" + user.id, 10)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const u = await totpUser(env, user.id);
  if (!u.totp_on) return json({ ok: true });
  const pw = await env.DB.prepare("SELECT pass FROM users WHERE id = ?").bind(user.id).first();
  if (!(await checkPassword(String(body.password || ""), pw.pass))) { await failed(env, "2fs:u:" + user.id); return json({ error: "That password isn't right." }, 401); }
  const how = await secondFactor(env, u, body.code);
  if (!how) { await failed(env, "2fs:u:" + user.id); return json({ error: "That code isn't right. Type the newest code from your app, or your recovery code." }, 401); }
  if (how === "recovery") return json({ ok: true, code: await spendRecovery(env, user.id) });
  await env.DB.prepare("UPDATE users SET totp = NULL, totp_on = NULL, totp_step = NULL, totp_new = NULL WHERE id = ?").bind(user.id).run();
  return json({ ok: true });
}

// ---- recovery codes and reset links -------------------------------------
// There is no email service, so a forgotten password is fixed one of two ways:
//  1. the account's recovery code (shown once at sign-up, kept here only as a hash), or
//  2. a one-time reset link the site owner makes on /admin and sends to the person themselves.
// Using either one gives the account a fresh recovery code, and signs out every other device.

const CODE_ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base 32: no I, L, O or U
function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(20)); // 20 x 5 bits = 100 bits
  const c = [...b].map((x) => CODE_ABC[x & 31]).join("");
  return c.match(/.{4}/g).join("-"); // K7QF-2M9X-...
}
// typed codes: any case, dashes or spaces, and O/I/L read as 0/1/1
const normCode = (c) => String(c || "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
const codeHash = (userId, code) => sha256("recovery:" + userId + ":" + normCode(code));
const needsCode = (user) => !user.recovery || !user.recovery_ok;
const toRecovery = (url) => redirect("/recovery?next=" + encodeURIComponent(url.pathname + url.search));

// The site owner: whoever ADMIN_EMAILS names (comma-separated, set in Cloudflare), or if that isn't set,
// the account that owns the family tree (moved there once with the one-time /claim link).
async function isAdmin(env, user) {
  if (!user) return false;
  const list = String(env.ADMIN_EMAILS || "").split(",").map(cleanEmail).filter(Boolean);
  if (list.length) return list.includes(user.email);
  const fam = await env.DB.prepare("SELECT owner_id FROM trees WHERE id = ?").bind(FAMILY).first();
  return !!fam && !!fam.owner_id && fam.owner_id === user.id;
}

// a new password for an account, from a recovery code or a reset link: every old session ends, a new code is made
async function setNewPassword(env, userId, password) {
  const code = newCode();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pass = ?, recovery = ?, recovery_ok = NULL WHERE id = ?").bind(await hashPassword(password), await codeHash(userId, code), userId),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    // whoever got in through a reset may not be the person who added the passkeys: they have to be added again
    env.DB.prepare("DELETE FROM passkeys WHERE user_id = ?").bind(userId),
  ]);
  return { code, cookie: await startSession(env, userId) };
}

function passwordProblem(password) {
  if (password.length < 8) return "Use at least 8 characters for your password.";
  if (password.length > 200) return "That password is too long.";
  return "";
}

// Forgot password: 5 wrong tries per email or per address an hour
async function recover(request, env, url) {
  const body = await readJson(request, url);
  const email = cleanEmail(body.email), code = normCode(body.code), password = String(body.password || "");
  const ip = "rc:ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if ((await tooMany(env, "rc:em:" + email, 5)) || (await tooMany(env, ip, 5))) return json({ error: "Too many tries. Wait an hour and try again." }, 429);
  if (!okEmail(email)) return json({ error: "Enter the email address you signed up with." }, 400);
  if (code.length !== 20) return json({ error: "Enter your whole recovery code. It has 20 letters and numbers." }, 400);
  const bad = passwordProblem(password);
  if (bad) return json({ error: bad }, 400);
  const u = await env.DB.prepare("SELECT id, recovery FROM users WHERE email = ?").bind(email).first();
  const ok = !!u && !!u.recovery && safeEqual(await codeHash(u.id, code), u.recovery);
  if (!ok) {
    await failed(env, "rc:em:" + email, 60);
    await failed(env, ip, 60);
    return json({ error: "That email and recovery code don't match." }, 401);
  }
  const { code: fresh, cookie: c } = await setNewPassword(env, u.id, password);
  return json({ ok: true, code: fresh }, 200, { "set-cookie": c });
}

// signed in: make a new recovery code (the old one stops working straight away)
async function newRecovery(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  await readJson(request, url);
  const code = newCode();
  await env.DB.prepare("UPDATE users SET recovery = ?, recovery_ok = NULL WHERE id = ?").bind(await codeHash(user.id, code), user.id).run();
  return json({ ok: true, code });
}

async function confirmRecovery(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  await readJson(request, url);
  if (!user.recovery) return json({ error: "Make a recovery code first." }, 400);
  await env.DB.prepare("UPDATE users SET recovery_ok = ? WHERE id = ?").bind(now(), user.id).run();
  return json({ ok: true });
}

// site owner: a one-time reset link for one account (making a new one switches off the old ones)
async function makeReset(request, env, url, user) {
  if (!(await isAdmin(env, user))) return json({ error: "Only the site's owner can do this." }, 403);
  const body = await readJson(request, url);
  const target = await env.DB.prepare("SELECT id, email FROM users WHERE id = ?").bind(String(body.user || "")).first();
  if (!target) return json({ error: "That account doesn't exist." }, 404);
  const token = newKey() + newKey(), t = now();
  const expires = new Date(Date.now() + RESET_HOURS * 3600e3).toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL").bind(t, target.id),
    env.DB.prepare("INSERT INTO resets (id, user_id, created_at, expires_at, created_by) VALUES (?, ?, ?, ?, ?)").bind(await sha256(token), target.id, t, expires, user.email),
  ]);
  return json({ ok: true, url: url.origin + "/reset/" + token, expires });
}

// /admin > Delete account: the site owner removes someone's account (same wipe as self-delete, no password asked of them)
async function adminDeleteUser(request, env, url, user) {
  if (!user || !(await isAdmin(env, user))) return json({ error: "Only the site's owner can do this." }, 403);
  const body = await readJson(request, url);
  const target = await env.DB.prepare("SELECT id, email FROM users WHERE id = ?").bind(String(body.user || "")).first();
  if (!target) return json({ error: "That account doesn't exist." }, 404);
  if (target.id === user.id) return json({ error: "Use Delete account on your own account page for yourself." }, 400);
  if (String(body.confirm || "").trim().toLowerCase() !== target.email.toLowerCase()) return json({ error: "Type the account's email to confirm." }, 400);
  const plan = await accountPlan(env, target);
  if (plan.family) return json({ error: "This account owns the main family tree. Hand the tree over first." }, 400);
  await wipeAccount(env, target, false);
  return json({ ok: true });
}

async function findReset(env, token) {
  if (!token || token.length < 32 || token.length > 64) return null;
  return env.DB.prepare("SELECT r.id, r.user_id, u.email FROM resets r JOIN users u ON u.id = r.user_id WHERE r.id = ? AND r.used_at IS NULL AND r.expires_at > ?")
    .bind(await sha256(token), now()).first();
}

async function useReset(request, env, url) {
  const body = await readJson(request, url);
  const ip = "rs:ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if (await tooMany(env, ip, 10)) return json({ error: "Too many tries. Wait an hour and try again." }, 429);
  const r = await findReset(env, String(body.token || ""));
  if (!r) { await failed(env, ip, 60); return json({ error: "This reset link has been used, has run out, or was copied wrong. Ask for a new one." }, 410); }
  const password = String(body.password || "");
  const bad = passwordProblem(password);
  if (bad) return json({ error: bad }, 400);
  // used up first, so the same link can't set a password twice
  const used = await env.DB.prepare("UPDATE resets SET used_at = ? WHERE id = ? AND used_at IS NULL").bind(now(), r.id).run();
  if (!used.meta || used.meta.changes !== 1) return json({ error: "This reset link has already been used. Ask for a new one." }, 410);
  const { code, cookie: c } = await setNewPassword(env, r.user_id, password);
  // a reset link is for someone who lost everything, their phone too: 2 Factor Authentication goes off (they can turn it on again)
  await env.DB.prepare("UPDATE users SET totp = NULL, totp_on = NULL, totp_step = NULL, totp_new = NULL WHERE id = ?").bind(r.user_id).run();
  return json({ ok: true, code }, 200, { "set-cookie": c });
}

// the tree this person had open last, if they can still open it ("" if not)
async function lastTree(env, u) {
  const last = u.last_tree || "";
  if (last.startsWith("/t/")) {
    const id = last.slice(3);
    const t = await env.DB.prepare("SELECT owner_id FROM trees WHERE id = ? AND deleted_at IS NULL").bind(id).first();
    if (t && t.owner_id === u.id) return last;
    return t && (await memberOf(env, id, u.id)) ? last : "";
  }
  if (last.startsWith("/i/")) { const inv = await findInvite(env, last.slice(3)); return inv && !(inv.role !== "owner" && linkExpired(inv) && inv.user_id !== u.id) ? last : ""; }
  if (last.startsWith("/s/")) {
    const l = await env.DB.prepare("SELECT 1 AS ok FROM links l JOIN trees t ON t.id = l.tree_id WHERE l.key = ? AND l.revoked_at IS NULL AND t.deleted_at IS NULL AND (l.expires_at IS NULL OR l.expires_at > ?)").bind(last.slice(3), now()).first();
    return l ? last : "";
  }
  return "";
}

// town suggestions for the birth place boxes: "aja" -> "Ajax, Ontario, Canada".
// Asks Photon (OpenStreetMap place search, photon.komoot.io), cached for a week.
async function places(request, url) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return json({ error: "origin" }, 403);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 80);
  if (q.length < 2) return json({ places: [] });
  const key = new Request("https://places.cache/" + encodeURIComponent(q.toLowerCase()));
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  let list = [];
  try {
    const api = "https://photon.komoot.io/api/?limit=8&lang=en&layer=city&layer=locality&layer=district&q=" + encodeURIComponent(q);
    const r = await fetch(api, { headers: { "user-agent": "FamilyRemnants/1.0 (+https://" + APEX + ")" } });
    if (r.ok) {
      const j = await r.json();
      const seen = new Set();
      for (const f of j.features || []) {
        const pr = f.properties || {};
        const t = [pr.name, pr.state && pr.state !== pr.name ? pr.state : "", pr.country && pr.country !== pr.name ? pr.country : ""].filter(Boolean).join(", ");
        if (t && !seen.has(t)) { seen.add(t); list.push(t); }
      }
    } else return json({ places: [] });
  } catch { return json({ places: [] }); }
  const res = json({ places: list.slice(0, 6) });
  res.headers.set("cache-control", "public, max-age=604800");
  await cache.put(key, res.clone());
  return res;
}

// Map of places: where on the map one place name is ({ ll: [lat, lon] }, or ll: null when Photon doesn't know it).
// Same Photon search as /api/places, any kind of place, cached for 30 days. The page keeps its own copy too.
async function geo(request, url) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return json({ error: "origin" }, 403);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
  if (q.length < 2) return json({ ll: null });
  const key = new Request("https://geo.cache/" + encodeURIComponent(q.toLowerCase()));
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  let ll = null;
  try {
    const r = await fetch("https://photon.komoot.io/api/?limit=1&lang=en&q=" + encodeURIComponent(q), { headers: { "user-agent": "FamilyRemnants/1.0 (+https://" + APEX + ")" } });
    if (!r.ok) return json({ ll: null, retry: true });
    const j = await r.json();
    const c = j.features && j.features[0] && j.features[0].geometry && j.features[0].geometry.coordinates;
    if (Array.isArray(c) && isFinite(c[0]) && isFinite(c[1])) ll = [Math.round(c[1] * 1e4) / 1e4, Math.round(c[0] * 1e4) / 1e4];
  } catch { return json({ ll: null, retry: true }); }
  const res = json({ ll });
  res.headers.set("cache-control", "public, max-age=2592000");
  await cache.put(key, res.clone());
  return res;
}

// where they were in the tree (page, person at the centre, person selected), so another device opens it the same way
async function saveView(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const base = String(body.base || "");
  if (!/^\/(t|s)\/[\w-]{1,64}$/.test(base)) return json({ error: "bad" }, 400);
  const v = body.view || {}, clean = (x) => (typeof x === "string" && /^[\w-]{1,40}$/.test(x) ? x : null);
  const view = JSON.stringify({ page: clean(v.page), root: clean(v.root), sel: clean(v.sel) });
  await env.DB.prepare("UPDATE users SET last_tree = ?, last_view = ? WHERE id = ?").bind(base, view, user.id).run();
  return json({ ok: true });
}

async function updateMe(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const name = String(body.name || "").trim().slice(0, 80);
  if (!name) return json({ error: "Add your name." }, 400);
  await env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, user.id).run();
  return json({ ok: true, name });
}

// Settings > Account > Sync settings: look-and-feel choices kept on the account (src/settings-sync.js)
async function pushSettings(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const saved = await saveSettings(env, user, await readJson(request, url));
  return saved ? json({ ok: true, settings: saved }) : json({ error: "too_big" }, 413);
}

// Settings > General > Notifications: which events email the owner (src/notify.js)
async function updateNotify(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  return json({ ok: true, notify: await saveNotify(env, user, body) });
}
function notifyTree(env, ctx, url, user, kind, who) {
  return notifyOwners(env, { tooMany, failed, sendMail }, ctx.tree, kind, who, user ? user.id : null, url.origin, ctx.base || "/t/" + ctx.tree);
}

async function logout(request, env, url) {
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return json({ error: "origin" }, 403);
  let body = {};
  try { body = await request.json(); } catch {}
  const user = await currentUser(request, env);
  const token = cookie(request, COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
  const others = await altAccounts(request, env, user ? user.id : "");
  const clear = cookieStr(COOKIE, "", 0);
  if (body.all === true) {
    for (const o of others) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(o.sid).run();
    return json({ ok: true }, 200, { "set-cookie": [clear, altCookie([])] });
  }
  // another account is signed in: it becomes the active one
  if (others.length) return json({ ok: true, other: true }, 200, { "set-cookie": [cookieStr(COOKIE, others[0].token, SESSION_DAYS * 86400), altCookie(others.slice(1).map((o) => o.token))] });
  return json({ ok: true }, 200, { "set-cookie": clear });
}

async function claimFamily(env, user, code) {
  const fam = await loadTree(env, FAMILY);
  if (!fam) return messagePage(404, "This link doesn't work", "This tree no longer exists.", user);
  if (fam.owner_id === user.id) return redirect("/t/" + FAMILY);
  const ok = !fam.owner_id && env.FAMILY_CLAIM_HASH && code && safeEqual(await sha256(code), env.FAMILY_CLAIM_HASH);
  if (!ok) return messagePage(404, "This link doesn't work", "This claim link has already been used or was copied wrong.", user);
  const res = await env.DB.prepare("UPDATE trees SET owner_id = ? WHERE id = ? AND owner_id IS NULL").bind(user.id, FAMILY).run();
  if (res.meta.changes !== 1) return messagePage(409, "Already claimed", "This family tree already belongs to an account.", user);
  return redirect("/t/" + FAMILY);
}

// ---- pages --------------------------------------------------------------

// What the page needs to know about Plus: whether it's on (the tree's owner or the person looking has it),
// the names for the locks, and the free limits. Signed-out visitors on /start are held to START_PEOPLE people.
async function plusSite(env, row, user) {
  let plus = false;
  if (row && row.owner_id) plus = (await planFor(env, row.owner_id)).plus;
  else if (row) plus = true; // an old tree with no owner account is never limited
  if (!plus && user) plus = (await planFor(env, user.id)).plus;
  if (!row && user) plus = plus || false;
  return { plus: { on: plus, lock: PLUS_FEATURES, people: FREE_PEOPLE, start: user ? 0 : START_PEOPLE, early: EARLY, invites: FREE_INVITES } };
}

async function treePage(env, ctx, user, url) {
  let row = await loadTree(env, ctx.tree);
  if (!row) return messagePage(404, "Tree not found", "This tree no longer exists.", user);
  // a Vault tree: a small page asks for the passphrase (or reads the key from the link's #), opens the tree in the browser,
  // then fetches this same page (?frpage=1) with a blank tree in it and writes the opened tree over it
  const vault = isVaultText(row.data);
  if (vault && !(url && url.searchParams.get("frpage") === "1")) return vaultGate(ctx, row, user);
  if (env.FILES && row.data.includes('"fd":"data:')) row = (await moveEmbeddedFiles(env, ctx.tree, row)) || row;
  let template = ctx.tree === FAMILY ? familyPage(env, !!(user && ctx.primary && ctx.mode === "owner")) : starterHtml;
  // Branch quick links (BRANCH_LINKS variable) also show on the family's own signed-in tree, which is a separate tree from the built-in "family" one.
  // Only for the signed-in owner of the tree (never view links, other members or signed-out visitors), and only when that tree actually contains the first listed relative, so other people's trees never receive these names.
  if (ctx.tree !== FAMILY && env.BRANCH_LINKS && user && ctx.primary && ctx.mode === "owner") {
    const bl = safeJson(env.BRANCH_LINKS), low = row.data.toLowerCase();
    const first = bl && [].concat(bl.s || [], bl.z || [], typeof bl.d === "string" ? [[bl.d]] : []).find((e) => Array.isArray(e) && typeof e[0] === "string" && e[0].trim() && low.includes(e[0].trim().toLowerCase()));
    if (first) template = template.replace('"br":""', () => '"br":"' + JSON.stringify(String(env.BRANCH_LINKS)).slice(1, -1).replace(/</g, "\\u003c") + '"');
  }
  // view links get only what their page shows (names and who is related to whom), so hidden details never reach the browser
  const safe = (vault ? VAULT_STUB : outData(ctx, row.data, !!row.show_dead)).replace(/</g, "\\u003c");
  let swapped = false;
  let html = template.replace(DATA_RE, (m, a, b) => { swapped = true; return a + safe + b; });
  if (!swapped) return json({ error: "template" }, 500); // never fall back to another tree's data
  html = html.replace("<head>", "<head>\n" + siteTag({ mode: ctx.mode, version: row.version, base: ctx.base, legacyOwner: !!ctx.legacyOwner, ...(vault ? { vault: 1, ...(ctx.primary ? await vaultOldCount(env, ctx.tree) : {}) } : {}), files: canFiles(env, ctx) ? await usage(env, ctx.tree) : null, ...(await plusSite(env, row, user)), ...(user ? { settings: await loadSettings(env, user) } : {}), ...(row.pass_lock && ctx.primary ? { plock: row.pass_kind === "pin" || row.pass_kind === "pattern" ? row.pass_kind : "passphrase" } : {}), user: user ? { email: user.email, name: user.name || "", ...(user.totp_on ? { two: true } : {}), ...(ctx.mode === "owner" ? { notify: await notifyPrefs(env, user.id) } : {}) } : null, ...(ctx.member ? { role: ctx.member.role, me: ctx.member.person || null } : {}), ...(ctx.scope && ctx.mode !== "owner" ? { limited: 1 } : {}), ...(ctx.hide && ctx.mode !== "owner" ? { hid: ctx.hide } : {}), ...(ctx.mode === "owner" ? { hd: parseHide(row.hide_default) || [] } : {}), ...(ctx.invite ? { invite: ctx.invite } : {}), ...(row.show_dead && (ctx.mode === "view" || ctx.mode === "owner") ? { pp: 1 } : {}), ...(ctx.coOwner ? { coOwner: true } : {}), ...(user && ctx.mode !== "local" ? await handoverFor(env, ctx.tree, user) : {}), view: startView(ctx, row) || (user && user.last_tree === ctx.base && user.last_view ? safeJson(user.last_view) : null) }));
  const hdrs = privateHeaders("text/html; charset=utf-8");
  if ((row.pass_lock && ctx.primary) || vault) hdrs["x-fr-nocache"] = "1"; // the offline copy must not hold a locked tree
  return new Response(html, { headers: hdrs });
}

// ---- passphrase lock ------------------------------------------------------
// An optional passphrase on one tree. Its main owner must type it before that tree opens in their account, once per
// login (and again after "Lock now" or 12 hours). It is checked on the site (a salted hash is kept in trees.pass_lock),
// so it keeps out anyone who is on the owner's logged-in device or account, but it does NOT scramble the stored tree:
// the site can still read it, which is what lets share links, invites, suggestions, backups and files keep working.
// Share links, invites and co-owners are not asked for it.
const UNLOCK_HOURS = 12;
async function passLocked(env, tree) {
  const r = await env.DB.prepare("SELECT pass_lock FROM trees WHERE id = ?").bind(tree).first();
  return !!(r && r.pass_lock);
}
async function treeOpen(env, ctx, user) {
  const r = await env.DB.prepare("SELECT pass_lock FROM trees WHERE id = ?").bind(ctx.tree).first();
  if (!r || !r.pass_lock) return true;
  const u = await env.DB.prepare("SELECT 1 AS ok FROM tree_unlocks WHERE sid = ? AND tree_id = ? AND expires_at > ?").bind(user.sid, ctx.tree, now()).first();
  return !!u;
}

// what kind of lock a tree has: a passphrase, a number passcode ("pin") or a swipe "pattern"
async function lockKind(env, tree) {
  const r = await env.DB.prepare("SELECT pass_kind FROM trees WHERE id = ?").bind(tree).first();
  return r && (r.pass_kind === "pin" || r.pass_kind === "pattern") ? r.pass_kind : "passphrase";
}
// does this secret fit the kind? A passcode is 4-12 digits; a pattern is "pattern:" and 4-9 different dots 0-8
function lockSecretOk(kind, s) {
  if (kind === "pin") return /^\d{4,12}$/.test(s);
  if (kind === "pattern") { const m = /^pattern:(\d(?:-\d){3,8})$/.exec(s); if (!m) return false; const a = m[1].split("-"); return a.every((x) => +x < 9) && new Set(a).size === a.length; }
  return s.length >= 6 && s.length <= 200;
}

function lockGate(ctx, kind = "passphrase") {
  const WORD = kind === "pin" ? "passcode" : kind === "pattern" ? "pattern" : "passphrase";
  const body = `<h1>This tree is locked</h1>
<p class="sub">${kind === "pattern" ? "Draw its pattern" : kind === "pin" ? "Enter its passcode" : "Type its passphrase"} to open it. While it is locked, share links and invites to this tree are paused.</p>
<form id="f" novalidate autocomplete="off">
${kind === "passphrase" ? `<label>Passphrase<input type="password" id="pp" autocomplete="off" spellcheck="false" autofocus required></label>` : `<div id="pad"></div>`}
<p class="err" id="err" role="alert"></p>
${kind === "passphrase" ? `<button class="btn pri full" type="submit">Open the tree</button>` : ""}
<a class="btn full" href="/account" style="margin-top:10px">My trees</a>
</form>
<details style="margin-top:14px"><summary class="sub" style="cursor:pointer">Forgot the ${WORD}?</summary>
<p class="sub" style="font-size:13px">Type your account password to turn the lock off. The tree is not scrambled, so nothing is lost.</p>
<form id="g" novalidate><label>Account password<input type="password" id="ap" autocomplete="current-password"></label><label id="cw" hidden>Code from your app<input type="text" id="ac" autocomplete="one-time-code"></label><p class="err" id="err2" role="alert"></p><button class="btn full" type="submit">Turn the lock off</button></form></details>`;
  const base = JSON.stringify(ctx.base).replace(/</g, "\\u003c");
  const script = `${POST_JSON}
var B=${base},f=document.getElementById("f"),g=document.getElementById("g");
var K=${JSON.stringify(kind)};
async function tryOpen(v,pad){var er=document.getElementById("err");er.textContent="";try{await post(B+"/api/unlock",{passphrase:v});location.reload()}catch(x){er.textContent=x.message;if(pad)pad.reset()}}
f.onsubmit=function(e){e.preventDefault();if(K==="passphrase")tryOpen(document.getElementById("pp").value)};
if(K!=="passphrase"){var pad=FrLock.mount(document.getElementById("pad"),K,function(v){tryOpen(v,pad)},{hint:K==="pin"?"Enter the passcode, then press ✓.":"Draw the pattern."});if(pad.focus)pad.focus()}
g.onsubmit=async function(e){e.preventDefault();var er=document.getElementById("err2");er.textContent="";try{await post(B+"/api/passlock",{action:"off",password:document.getElementById("ap").value,code:document.getElementById("ac").value});location.reload()}catch(x){if(x.data&&x.data.need_code)document.getElementById("cw").hidden=false;er.textContent=x.message}};`;
  return shell("Locked tree", body, script, false, 200, false, kind === "passphrase" ? "" : '<script src="/site/lockpad.js"></script>');
}

async function passLockRoute(request, env, ctx, url, user, rest) {
  const body = await readJson(request, url);
  const row = await env.DB.prepare("SELECT pass_lock, pass_kind FROM trees WHERE id = ?").bind(ctx.tree).first();
  if (!row) return json({ error: "not_found" }, 404);
  const open = await treeOpen(env, ctx, user);
  if (rest === "/api/unlock") {
    if (!row.pass_lock) return json({ ok: true });
    const key = "unl:" + ctx.tree + ":" + user.id;
    if (await tooMany(env, key, 8)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
    if (!(await checkPassword(String(body.passphrase || ""), row.pass_lock))) { await failed(env, key); return json({ error: (row.pass_kind === "pin" ? "That passcode" : row.pass_kind === "pattern" ? "That pattern" : "That passphrase") + " isn't right." }, 401); }
    const exp = new Date(Date.now() + UNLOCK_HOURS * 36e5).toISOString();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM tree_unlocks WHERE expires_at < ?").bind(now()),
      env.DB.prepare("INSERT OR REPLACE INTO tree_unlocks (sid, tree_id, expires_at) VALUES (?, ?, ?)").bind(user.sid, ctx.tree, exp),
    ]);
    return json({ ok: true });
  }
  if (rest === "/api/lockout") { // Lock now
    await env.DB.prepare("DELETE FROM tree_unlocks WHERE sid = ? AND tree_id = ?").bind(user.sid, ctx.tree).run();
    return json({ ok: true });
  }
  // on / change / off: the account password confirms it (and the 2 Factor Authentication code, if the account uses one).
  // "off" also works from the locked page, for a forgotten passphrase.
  const act = String(body.action || "");
  if (act !== "on" && act !== "change" && act !== "off") return json({ error: "action" }, 400);
  if (act === "on" && row.pass_lock) return json({ error: "That tree already has a lock." }, 409);
  // a new lock is part of Plus; a lock that's already on can always be changed, turned off or opened
  if (act === "on" && !(await treePlus(env, ctx.tree))) return plusNeeded("tools", "The passphrase lock is part of Family Remnants Plus.");
  if (act !== "on" && !row.pass_lock) return json({ error: "That tree has no lock." }, 409);
  const key = "lock:u:" + user.id;
  if (await tooMany(env, key, 10)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const u = await totpUser(env, user.id);
  const pw = await env.DB.prepare("SELECT pass FROM users WHERE id = ?").bind(user.id).first();
  if (!pw || !(await checkPassword(String(body.password || ""), pw.pass))) { await failed(env, key); return json({ error: "That password isn't right." }, 401); }
  if (u.totp_on && !(await secondFactor(env, u, body.code))) { await failed(env, key); return json({ error: "That code isn't right. Type the newest code from your app, or your recovery code.", need_code: true }, 401); }
  if (act === "off") {
    await env.DB.batch([
      env.DB.prepare("UPDATE trees SET pass_lock = NULL, pass_kind = NULL WHERE id = ?").bind(ctx.tree),
      env.DB.prepare("DELETE FROM tree_unlocks WHERE tree_id = ?").bind(ctx.tree),
    ]);
    return json({ ok: true });
  }
  const pp = String(body.passphrase || "");
  const kind = body.kind === "pin" || body.kind === "pattern" ? body.kind : "passphrase";
  if (!lockSecretOk(kind, pp)) return json({ error: kind === "pin" ? "Use a passcode of 4 to 12 digits." : kind === "pattern" ? "Join at least 4 different dots." : "Use a passphrase of at least 6 characters." }, 400);
  const hash = await hashPassword(pp);
  const exp = new Date(Date.now() + UNLOCK_HOURS * 36e5).toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE trees SET pass_lock = ?, pass_kind = ? WHERE id = ?").bind(hash, kind, ctx.tree),
    env.DB.prepare("DELETE FROM tree_unlocks WHERE tree_id = ?").bind(ctx.tree),
    env.DB.prepare("INSERT INTO tree_unlocks (sid, tree_id, expires_at) VALUES (?, ?, ?)").bind(user.sid, ctx.tree, exp),
  ]);
  return json({ ok: true });
}

// What a view link may see: names, sex, side, and the links between people. Everything else (birth and death
// dates and places, "passed away", notes, stories and files, contact and custom fields, the change log, saved
// versions) is left out of the page entirely. A list of what to KEEP, so fields added later stay private by default.
// View links can't save (saveTree refuses them), so the stripped copy can never be written back over the full tree.
// Anything else that sends tree data to a view link (live sync etc.) must go through this too.
// "cu" holds the family's customs (words for someone who has died, honorifics, photo privacy): a view link follows them too
const VIEW_TOP = ["v", "people", "fams", "start", "wife", "title", "tt", "jump", "mg", "cu"];
// "hn" is an honorific shown after the name, such as (rahimahullah): part of how the family writes the name
const VIEW_PERSON = ["id", "n", "s", "sd", "f", "m", "u", "c", "tw", "fr", "hn"];
// "st" is the marriage status (married, divorced, widowed...): like "x" it only says how the couple's line is drawn, so view links keep it; dates stay out
const VIEW_FAM = ["p", "k", "x", "st"];
function pick(o, keys) { const out = {}; for (const k of keys) if (o && o[k] !== undefined) out[k] = o[k]; return out; }
// The owner's privacy setting "show full details of people who have passed away" (trees.show_dead): those people
// keep every field except contact details (email, phone, address), and a couple where everyone has passed away keeps
// its marriage details. Living people stay names-only. Only people the tree says have passed away count (the
// "Passed away" tick, a death date or a burial date); someone merely born long ago stays private until marked.
const DEAD_DROP = ["em", "ph", "adr"];
function passedAway(p) {
  if (!p || p.u || p.c) return false;
  return !!(p.d || p.dd || p.bd);
}
function viewData(text, dead = false) {
  const data = typeof text === "string" ? safeJson(text) : text;
  if (!data || typeof data !== "object") return JSON.stringify({ v: 1, people: [], fams: [] });
  const out = pick(data, VIEW_TOP);
  const gone = new Set();
  out.people = (Array.isArray(data.people) ? data.people : []).filter((p) => p && typeof p === "object").map((p) => {
    if (!dead || !passedAway(p)) return pick(p, VIEW_PERSON);
    gone.add(p.id);
    const full = JSON.parse(JSON.stringify(p));
    for (const k of DEAD_DROP) delete full[k];
    return full;
  });
  out.fams = (Array.isArray(data.fams) ? data.fams : []).filter((f) => f && typeof f === "object")
    .map((f) => (dead && Array.isArray(f.p) && f.p.length && f.p.every((id) => gone.has(id)) ? JSON.parse(JSON.stringify(f)) : pick(f, VIEW_FAM)));
  return JSON.stringify(out);
}
// files a view link may open: only those attached to someone viewData shows in full
function deadFiles(text) {
  const data = safeJson(text), ids = new Set();
  for (const p of (data && Array.isArray(data.people) ? data.people : [])) if (passedAway(p) && Array.isArray(p.docs)) for (const d of p.docs) if (d && d.fk) ids.add(String(d.fk));
  return ids;
}

// The tree as this link or invite sees it: limited to the people the owner picked (ctx.scope, src/scope.js), then
// trimmed to names and family links for view access. Every route that sends tree data out goes through this.
function outData(ctx, text, dead = false) {
  let t = text;
  if (ctx.scope) {
    const d = safeJson(t);
    t = JSON.stringify(scopeData(d || { people: [], fams: [] }, ctx.scope, ctx.start && d ? mergedId(d, ctx.start) : null));
  }
  if (ctx.hide && ctx.mode !== "owner") { const d = safeJson(t); if (d) t = JSON.stringify(hideData(d, ctx.hide)); }
  return ctx.mode === "view" ? viewData(t, dead) : t;
}
// people a limited link may open comments, files and suggestions for
function inScope(ctx, data, id) { return !ctx.scope || effective(data || {}, ctx.scope).has(id); }

// a "Share from here" link opens the tree at the person it was made from, selected (if they're still in the tree)
function startView(ctx, row) {
  if (!ctx.start) return null;
  const data = safeJson(row.data);
  const id = mergedId(data, ctx.start);
  const ok = data && Array.isArray(data.people) && data.people.some((p) => p && p.id === id) && inScope(ctx, data, id);
  return ok ? { page: "tree", root: id, sel: id } : null;
}

// two entries merged into one (the merge helper on the tree page): data.mg maps the id that went away to the one kept,
// so "Share from here" links, "Ask a relative" links and comments made for either still find the person
function mergedId(data, id) {
  const m = data && data.mg && typeof data.mg === "object" ? data.mg : null;
  if (!m || !id || !Array.isArray(data.people)) return id;
  for (let n = 0; n < 50 && m[id] && !data.people.some((p) => p && p.id === id); n++) id = String(m[id]);
  return id;
}

async function starterPage(request, env, user) {
  const res = await env.ASSETS.fetch(request);
  if (!(res.headers.get("content-type") || "").includes("text/html")) return res;
  const ps = { ...(await plusSite(env, null, user)), ...(user ? { settings: await loadSettings(env, user) } : {}) };
  const out = new HTMLRewriter()
    .on("head", { element(el) { el.prepend(siteTag({ mode: "local", version: 0, base: "", user: user ? { email: user.email, name: user.name || "" } : null, ...ps }), { html: true }); } })
    .transform(res);
  const headers = new Headers(out.headers);
  headers.set("cache-control", "private, no-store");
  return new Response(out.body, { status: out.status, headers });
}

// The front page is the only page search engines should list.
const SITE_UPDATED = "2026-12-21"; // sitemap lastmod: bump when the front page's words change
const pageParts = () => ({ icons: ICONS, themeHead: THEME_HEAD, themeBtn: THEME_BTN });
// signed in: same indexable page, but the sign-up buttons become "Continue to my tree" (the response varies by cookie)
function continueButtons(html, cont) {
  return html.replace('<a class="btn hide-s" href="/login">Log in</a><a class="btn pri" href="/signup">Create free account</a>', '<a class="btn pri" href="' + cont + '">Continue to my tree</a>')
    .replace('<div class="ctas"><a class="btn pri" href="/start">Start your family tree</a><a class="btn" href="/how-it-works">', '<div class="ctas"><a class="btn pri" href="' + cont + '">Continue to my tree</a><a class="btn" href="/how-it-works">');
}
function privatePage(html) {
  const r = publicPage(html);
  r.headers.set("cache-control", "private, no-store");
  return r;
}
function landingPage(cont) {
  const html = withLangs(landingHtml(pageParts()), "en", "/", picker);
  return cont ? privatePage(continueButtons(html, cont)) : publicPage(html);
}
// translations of the front page and guides: public/site/i18n/front/<code>.json, kept in memory once read
const FRONT_DICTS = new Map();
async function frontDict(env, url, code) {
  if (FRONT_DICTS.has(code)) return FRONT_DICTS.get(code);
  let dict = {};
  try {
    const res = await env.ASSETS.fetch(new Request(new URL("/site/i18n/front/" + code + ".json", url)));
    if (res.ok) dict = await res.json();
  } catch (e) { /* stays English */ }
  if (Object.keys(dict).length) FRONT_DICTS.set(code, dict);
  return dict;
}
function publicPage(html) {
  return new Response(html, { headers: {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "public, max-age=300",
    "x-content-type-options": "nosniff",
    "x-robots-tag": "index, follow",
    "vary": "cookie",
  } });
}

// Safety net: every response except the front page, robots.txt, the sitemap and the site's own
// images/styles gets "noindex", so trees and share links can never show up in search results.
const OWN_FILES = /^\/[\w.-]+\.(png|ico|svg|webmanifest|txt|xml)$/;
function keepOutOfSearch(request, res) {
  if (res.headers.has("x-robots-tag")) return res;
  const html = /text\/html/.test(res.headers.get("content-type") || "");
  if (!html && OWN_FILES.test(new URL(request.url).pathname)) return res;
  const out = new Response(res.body, res);
  out.headers.set("x-robots-tag", "noindex, nofollow");
  return out;
}

// /site/x.js -> /site/x.js?v=<build id>: the same address until the next deploy, so browsers keep the file (see route())
// add-ons the tree does not need to draw itself (public/site/late-list.json) leave the page's own script tags and are loaded by late.js once the tree is up
function lateSplit(html) {
  const found = [];
  const rest = html.replace(/<script src="\/site\/([\w.-]+)" defer><\/script>/g, (m, f) => { if (!LATE.includes(f)) return m; found.push(f); return ""; });
  const list = LATE.filter((f) => found.includes(f));
  return rest + '<script>window.__LATE=' + JSON.stringify(list) + ';window.__LATE_V="' + BUILD + '";</script><script src="/site/late.js" defer></script>';
}
function vs(html) { return html.replace(/(src|href)="(\/site\/[\w.\/-]+\.(?:js|css))"/g, "$1=\"$2?v=" + BUILD + "\""); }

function siteTag(site) {
  return vs(lateSplit(ICONS + '\n<script>window.__SITE=' + JSON.stringify({ ...site, iq: IQ }).replace(/</g, "\\u003c") + ';</script>\n'
    + '<script src="/site/settsync.js"></script><script src="/site/prefs.js"></script><script src="/site/shortcuts.js"></script><script src="/site/plus.js"></script><script src="/site/phone-more.js" defer></script><script src="/site/addfile.js" defer></script>'
    + '<script src="/site/vault.js"></script><script src="/site/i18n.js"></script><script src="/site/applock.js"></script><script src="/site/lockpad.js"></script><script src="/site/share.js" defer></script><script src="/site/langbar.js" defer></script><script src="/site/install.js" defer></script><link rel="stylesheet" href="/site/share.css"><link rel="stylesheet" href="/site/phone.css"><link rel="stylesheet" href="/site/phone-sys.css"><link rel="stylesheet" href="/site/phone-media.css"><link rel="stylesheet" href="/site/phone2.css">'
<<<<<<< HEAD
    + '<script src="/site/dates.js" defer></script><script src="/site/places.js" defer></script><script src="/site/map.js" defer></script><script src="/site/photos.js" defer></script><script src="/site/voice.js" defer></script><script src="/site/recipes.js" defer></script><script src="/site/interview.js" defer></script><script src="/site/poster.js" defer></script><script src="/site/reports.js" defer></script><script src="/site/tour.js" defer></script><script src="/site/onboard.js" defer></script><script src="/site/twostep-nudge.js" defer></script><script src="/site/views.js" defer></script><script src="/site/treebar.js" defer></script><script src="/site/visfloat.js" defer></script><script src="/site/phone.js" defer></script><script src="/site/phone-sys.js" defer></script><script src="/site/phone-media.js" defer></script><script src="/site/phone2.js" defer></script><script src="/site/phone-nav.js" defer></script><script src="/site/linkdrag.js" defer></script><link rel="stylesheet" href="/site/linkdrag.css"><script src="/site/sever.js" defer></script><link rel="stylesheet" href="/site/sever.css"><script src="/site/phone-add.js" defer></script><script src="/site/phone-tour.js" defer></script><script src="/site/qr.js" defer></script><script src="/site/requests.js" defer></script><script src="/site/importx.js" defer></script><script src="/site/bulk.js" defer></script><script src="/site/paste.js" defer></script><script src="/site/modes.js" defer></script><script src="/site/years.js" defer></script><script src="/site/charts.js" defer></script><script src="/site/descent.js" defer></script><script src="/site/records.js" defer></script><script src="/site/scan.js" defer></script><script src="/site/touchup.js" defer></script><script src="/site/drop.js" defer></script><script src="/site/recent.js" defer></script><script src="/site/customs.js" defer></script><script src="/site/graves.js" defer></script><script src="/site/sources.js" defer></script><script src="/site/palette.js" defer></script><script src="/site/settings-ux.js" defer></script><script src="/site/restore.js" defer></script><script src="/site/setio.js" defer></script><script src="/site/settings-find.js" defer></script><script src="/site/reminders.js" defer></script>'));
=======
    + '<script src="/site/dates.js" defer></script><script src="/site/places.js" defer></script><script src="/site/map.js" defer></script><script src="/site/photos.js" defer></script><script src="/site/voice.js" defer></script><script src="/site/recipes.js" defer></script><script src="/site/interview.js" defer></script><script src="/site/poster.js" defer></script><script src="/site/reports.js" defer></script><script src="/site/tour.js" defer></script><script src="/site/onboard.js" defer></script><script src="/site/twostep-nudge.js" defer></script><script src="/site/views.js" defer></script><script src="/site/treebar.js" defer></script><script src="/site/visfloat.js" defer></script><script src="/site/phone.js" defer></script><script src="/site/phone-sys.js" defer></script><script src="/site/phone-media.js" defer></script><script src="/site/phone2.js" defer></script><script src="/site/phone-nav.js" defer></script><script src="/site/linkdrag.js" defer></script><link rel="stylesheet" href="/site/linkdrag.css"><script src="/site/sever.js" defer></script><link rel="stylesheet" href="/site/sever.css"><script src="/site/phone-add.js" defer></script><script src="/site/phone-tour.js" defer></script><script src="/site/qr.js" defer></script><script src="/site/requests.js" defer></script><script src="/site/importx.js" defer></script><script src="/site/bulk.js" defer></script><script src="/site/paste.js" defer></script><script src="/site/modes.js" defer></script><script src="/site/years.js" defer></script><script src="/site/charts.js" defer></script><script src="/site/descent.js" defer></script><script src="/site/records.js" defer></script><script src="/site/timeline.js" defer></script><script src="/site/scan.js" defer></script><script src="/site/touchup.js" defer></script><script src="/site/drop.js" defer></script><script src="/site/recent.js" defer></script><script src="/site/customs.js" defer></script><script src="/site/graves.js" defer></script><script src="/site/sources.js" defer></script><script src="/site/palette.js" defer></script><script src="/site/settings-ux.js" defer></script><script src="/site/restore.js" defer></script><script src="/site/setio.js" defer></script><script src="/site/settings-find.js" defer></script>'));
>>>>>>> 09fc773 (Make History a browsable timeline with one-tap undo for a single change)
}

function toLogin(url) {
  return redirect("/login?next=" + encodeURIComponent(url.pathname + url.search));
}

function redirect(to) {
  return new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store" } });
}

// ---- saving -------------------------------------------------------------

async function saveTree(request, env, ctx, url, cookieName = "") {
  if (ctx.mode === "view") return json({ error: "not_writer" }, 403);
  const body = await readJson(request, url);
  // visitors on an edit link (not signed in) give their name first; it goes in the history
  if (needsName(ctx)) {
    const who = cleanName(body.who) || cookieName;
    if (!who) return json({ error: "need_name" }, 401);
    ctx = { ...ctx, by: who + " (edit link)" };
  }
  // a Vault tree arrives already scrambled by the browser; a readable tree is never written over it (vaultSave)
  if (await isVaultTree(env, ctx.tree)) return vaultSave(env, ctx, body);
  if (body.enc !== undefined) return json({ error: "not_vault" }, 409);
  clampDocTitles(body.data);
  // a page opened before files moved to storage still sends them inside the tree: store them and keep a reference
  if (env.FILES && body.data && Array.isArray(body.data.people)) await storeEmbedded(env, ctx.tree, body.data, ctx.by);
  let text = checkTree(body.data);
  if (!text) return json({ error: "bad_tree" }, 400);
  const base = Number(body.base) || 0, next = base + 1, t = now();
  // "own details" members: only their own corner of the tree is taken from what they send (src/own-merge.js)
  let trimmed = false, added = [];
  if (ctx.mode === "own" || ctx.scope || ctx.hide) {
    const row = await env.DB.prepare("SELECT version, data FROM trees WHERE id = ?").bind(ctx.tree).first();
    if (!row || row.version !== base) return json({ error: "conflict" }, 409);
    const cur = safeJson(row.data);
    let inc = body.data;
    if (ctx.mode === "own") {
      // the page of a limited invite holds only the people it was shown, so their own corner is checked against that
      const r = ownMerge(ctx.scope && cur ? scopeData(cur, ctx.scope, null) : cur, inc, ctx.member.person);
      if (!r) return json({ error: "not_writer" }, 403);
      inc = r.data; trimmed = r.trimmed;
    }
    if (ctx.scope) {
      // a limited link: its changes go back into the whole tree, and people it never saw stay as they were (src/scope.js)
      const r = scopeMerge(cur, inc, ctx.scope);
      if (!r) return json({ error: "bad_tree" }, 400);
      inc = r.data; added = r.added; trimmed = trimmed || r.trimmed;
    }
    // hidden kinds of details never reached this editor's page: what the site holds is put back over whatever came in
    if (ctx.hide && cur) inc = hideMerge(cur, inc, ctx.hide);
    text = checkTree(inc);
    if (!text) return json({ error: "bad_tree" }, 400);
    body.data = inc;
    if (text === row.data) return json({ ok: true, version: row.version, ...(trimmed ? { trimmed: true, data: outData(ctx, text) } : {}) });
  }
  // free trees hold up to FREE_PEOPLE people. A tree already over that keeps everyone and stays editable; it just can't grow.
  const now_n = body.data && Array.isArray(body.data.people) ? body.data.people.length : 0;
  if (now_n > FREE_PEOPLE) {
    const cur = await env.DB.prepare("SELECT json_array_length(json_extract(data, '$.people')) AS n FROM trees WHERE id = ?").bind(ctx.tree).first();
    if (cur && now_n > (cur.n || 0) && !(await treePlus(env, ctx.tree))) return plusNeeded("people", "A free tree holds up to " + FREE_PEOPLE + " people. Plus lets it grow past that.");
  }
  const res = await env.DB.prepare("UPDATE trees SET version = ?, data = ?, updated_at = ?, updated_by = ? WHERE id = ? AND version = ?")
    .bind(next, text, t, ctx.by, ctx.tree, base).run();
  if (res.meta.changes !== 1) return json({ error: "conflict" }, 409);
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, ?, ?, ?, ?, ?)").bind(ctx.tree, next, text, t, ctx.by, noteOf(body.data)),
    env.DB.prepare("DELETE FROM versions WHERE tree_id = ? AND version <= ?").bind(ctx.tree, next - KEEP_VERSIONS),
  ]);
  if (env.FILES) await syncFiles(env, ctx.tree, body.data);
  if (ctx.mode !== "owner") await notifyTree(env, ctx, url, null, "e", /@/.test(ctx.by || "") ? "A relative" : String(ctx.by || "").replace(/\s*\(edit link\)$/, "") || "Someone");
  // people this limited link added join its list, so it keeps showing them
  if (added.length && ctx.scopeRef) await env.DB.prepare("UPDATE " + ctx.scopeRef[0] + " SET scope = ? WHERE " + (ctx.scopeRef[0] === "links" ? "key" : "id") + " = ?").bind(JSON.stringify([...ctx.scope, ...added].slice(0, 5000)), ctx.scopeRef[1]).run();
  return json({ ok: true, version: next, ...(trimmed ? { trimmed: true, data: outData(ctx, text) } : {}), ...(canFiles(env, ctx) ? { files: await usage(env, ctx.tree) } : {}) });
}

// ---- Vault trees (end-to-end encrypted; src/vault.js, browser side public/site/vault.js) -----------------------
// The site holds only a scrambled tree and the tree's key wrapped by a passphrase and a recovery key, so it can't read, filter,
// merge, back up or print the tree. Everything that needs to read it is switched off here. Relatives open it from a share
// link whose "#" part carries the key (never sent to the site); there are no per-person limits, every link sees everything.
async function isVaultTree(env, tree) {
  const r = await env.DB.prepare("SELECT substr(data, 1, 10) AS h FROM trees WHERE id = ?").bind(tree).first();
  return !!r && r.h === VAULT_HEAD;
}
const VAULT_OFF = "This is a Vault tree, so the site can't read it and can't do that. Everything stays scrambled in the browser.";
function vaultGuard(ctx, rest, method, user) {
  const page = rest === "" || rest === "/index.html";
  // only the owner and plain view/edit share links open a Vault tree: invites, co-owners, limited links and ask links need the site to read it
  const viaLink = ctx.base.startsWith("/s/") && !ctx.scope && !ctx.legacyOwner && (ctx.mode === "view" || ctx.mode === "edit");
  if (!ctx.primary && !viaLink) {
    return page && method === "GET"
      ? messagePage(403, "This is a Vault tree", "It is scrambled so only people with its key can read it. Ask its owner for a Vault share link, which carries the key.", user)
      : json({ error: "vault" }, 403);
  }
  if (/^\/api\/(requests|comments)(\/|$)/.test(rest) && method === "GET") return json(rest.startsWith("/api/requests") ? { requests: [] } : { comments: [] });
  if (/^\/api\/(fork|speak|privacy|members|handover|requests|comments|title)(\/|$)/.test(rest)) return json({ error: VAULT_OFF }, 403);
  return null;
}

async function vaultOldCount(env, tree) {
  const v = await env.DB.prepare("SELECT COUNT(*) AS n FROM versions WHERE tree_id = ? AND substr(data, 1, 10) != ?").bind(tree, VAULT_HEAD).first();
  const b = await env.DB.prepare("SELECT COUNT(*) AS n FROM backups WHERE tree_id = ? AND enc IS NOT 1").bind(tree).first();
  const n = (v ? v.n : 0) + (b ? b.n : 0);
  return n ? { vaultOld: n } : {};
}
// a blank tree the page starts from while the real one is still scrambled; the gate writes the opened tree over it
const VAULT_STUB = '{"v":1,"people":[{"id":"START","n":"Your name","s":"","sd":"s"}],"fams":[],"start":"START","wife":"","title":"Family tree"}';

function vaultGate(ctx, row, user) {
  const owner = ctx.primary === true;
  const body = `<h1>This is a Vault tree</h1>
<p class="sub">${owner ? "Type its passphrase to open it. The passphrase is used in your browser and never sent to the site." : "This tree is scrambled so only people with its key can read it. Opening it with the full link, including the part after the #, unlocks it."}</p>
<p class="err" id="err" role="alert"></p>
${owner ? `<form id="f" novalidate autocomplete="off">
<label>Passphrase<input type="password" id="pp" autocomplete="off" spellcheck="false" autofocus required></label>
<button class="btn pri full" type="submit" id="go">Open the tree</button>
</form>
<details style="margin-top:14px"><summary class="sub" style="cursor:pointer">Forgot the passphrase?</summary>
<p class="sub" style="font-size:13px">Type your recovery key instead. After it opens the tree, set a new passphrase from Tools. If you have lost both, nobody can open this tree, not even us.</p>
<form id="g" novalidate autocomplete="off"><label>Recovery key<input type="text" id="rk" autocomplete="off" spellcheck="false" autocapitalize="characters"></label><button class="btn full" type="submit" id="go2">Open with the recovery key</button></form></details>
<a class="btn full" href="/account" style="margin-top:14px">My trees</a>` : ""}
<script type="application/json" id="fr-env">${row.data}</script>
${owner && row.vault ? `<script type="application/json" id="fr-keys">${row.vault}</script>` : ""}`;
  const gate = JSON.stringify({ base: ctx.base, version: row.version, owner }).replace(/</g, "\\u003c");
  const res = shell("Vault tree", body, "", false, 200, false, `<script>window.__VAULTGATE=${gate};</script><script src="/site/vault.js"></script>`);
  const h = new Headers(res.headers); h.set("x-fr-nocache", "1");
  return new Response(res.body, { status: res.status, headers: h });
}

// A save to a Vault tree: only the owner and edit links, and only a scrambled tree. The site can't merge, so the
// page's version number decides (a stale save is refused and the page folds in the newer copy itself).
async function vaultSave(env, ctx, body) {
  if (ctx.scope || (ctx.mode !== "owner" && ctx.mode !== "edit")) return json({ error: "not_writer" }, 403);
  const text = cleanEnvelope(body.enc);
  if (!text) return json({ error: "bad_tree" }, 400);
  const base = Number(body.base) || 0, next = base + 1, t = now();
  // the free people limit still applies; the browser says how many people it holds (the site can't count them)
  const n = Math.max(0, Math.min(1_000_000, Math.floor(Number(body.n) || 0)));
  if (n > FREE_PEOPLE) {
    const prev = await env.DB.prepare("SELECT note FROM versions WHERE tree_id = ? AND version = ?").bind(ctx.tree, base).first();
    const was = prev && /^n:(\d+)$/.test(prev.note || "") ? Number(prev.note.slice(2)) : 0;
    if (n > was && !(await treePlus(env, ctx.tree))) return plusNeeded("people", "A free tree holds up to " + FREE_PEOPLE + " people. Plus lets it grow past that.");
  }
  const res = await env.DB.prepare("UPDATE trees SET version = ?, data = ?, updated_at = ?, updated_by = ? WHERE id = ? AND version = ? AND substr(data, 1, 10) = ?")
    .bind(next, text, t, ctx.by, ctx.tree, base, VAULT_HEAD).run();
  if (res.meta.changes !== 1) return json({ error: (await isVaultTree(env, ctx.tree)) ? "conflict" : "unvaulted" }, 409);
  // the site can't see which files the tree points at, so the browser lists them (ids only) to keep unused ones from piling up
  if (env.FILES && Array.isArray(body.files)) await syncFiles(env, ctx.tree, { people: [{ docs: body.files.slice(0, 5000).map((fk) => ({ fk })) }] });
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, ?, ?, ?, ?, ?)").bind(ctx.tree, next, text, t, ctx.by, "n:" + n),
    env.DB.prepare("DELETE FROM versions WHERE tree_id = ? AND version <= ?").bind(ctx.tree, next - KEEP_VERSIONS),
  ]);
  return json({ ok: true, version: next });
}

// Turn the vault on, change its passphrase or recovery key, replace the tree key, or turn it off (the owner, with the account password).
// The browser makes every key and scrambles the tree; the site only checks shapes. Turning it on or replacing the key deletes everything
// the site kept in readable form (earlier versions, backups, comments, suggestions, links, invites, co-owners).
async function vaultTree(request, env, ctx, url, user) {
  if (!ctx.primary || ctx.mode !== "owner" || !user) return json({ error: "not_owner" }, 403);
  const body = await readJson(request, url);
  const key = "vault:u:" + user.id;
  if (await tooMany(env, key, 10)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  const u = await totpUser(env, user.id);
  const pw = await env.DB.prepare("SELECT pass FROM users WHERE id = ?").bind(user.id).first();
  if (!pw || !(await checkPassword(String(body.password || ""), pw.pass))) { await failed(env, key); return json({ error: "That password isn't right." }, 401); }
  if (u.totp_on && !(await secondFactor(env, u, body.code))) { await failed(env, key); return json({ error: "That code isn't right. Type the newest code from your app, or your recovery code." }, 401); }
  const row = await loadTree(env, ctx.tree);
  if (!row) return json({ error: "not_found" }, 404);
  const was = isVaultText(row.data), act = String(body.action || "");
  if (Number(body.base) !== row.version) return json({ error: "conflict" }, 409);
  const next = row.version + 1, t = now();
  let text, keys = null, note;
  if (act === "change") { // new passphrase and/or recovery key for the same tree key: nothing else changes
    if (!was) return json({ error: "not_vault" }, 409);
    keys = cleanKeys(body.vault);
    if (!keys) return json({ error: "bad_tree" }, 400);
    await env.DB.prepare("UPDATE trees SET vault = ? WHERE id = ?").bind(keys, ctx.tree).run();
    return json({ ok: true, version: row.version });
  }
  if (act === "on" || act === "rekey") {
    if ((act === "on") === was) return json({ error: was ? "already_vault" : "not_vault" }, 409);
    text = cleanEnvelope(body.enc); keys = cleanKeys(body.vault);
    if (!text || !keys) return json({ error: "bad_tree" }, 400);
    if (act === "on") {
      if (row.pass_lock) return json({ error: "Turn off Lock this tree first, then turn the vault on." }, 409);
      if (row.hand_to) return json({ error: "Cancel the offer to hand this tree over first." }, 409);
    }
    note = act === "on" ? "Vault turned on" : "Vault key replaced";
  } else if (act === "off") {
    if (!was) return json({ error: "not_vault" }, 409);
    clampDocTitles(body.data);
    text = checkTree(body.data);
    if (!text) return json({ error: "bad_tree" }, 400);
    note = "Vault turned off";
  } else return json({ error: "action" }, 400);
  const n = Math.max(0, Math.min(1_000_000, Math.floor(Number(body.n) || 0)));
  const res = await env.DB.prepare("UPDATE trees SET version = ?, data = ?, vault = ?, updated_at = ?, updated_by = ?, show_dead = NULL WHERE id = ? AND version = ?")
    .bind(next, text, act === "off" ? null : keys, t, ctx.by, ctx.tree, row.version).run();
  if (res.meta.changes !== 1) return json({ error: "conflict" }, 409);
  // earlier versions are scrambled with the old key (or readable and now outdated): start the history again
  // Turning on keeps earlier versions and backups: the browser scrambles them next (vaultOld). A replaced key or turning off
  // starts the history again, because copies made with the old key would be readable by whoever still holds it (or by nobody).
  const gone = [];
  if (act !== "on") gone.push("DELETE FROM versions WHERE tree_id = ?1", "DELETE FROM backups WHERE tree_id = ?1");
  if (act !== "off") gone.push("DELETE FROM comments WHERE tree_id = ?1");
  await env.DB.batch(gone.map((q) => env.DB.prepare(q).bind(ctx.tree)).concat([
    env.DB.prepare("INSERT OR REPLACE INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, ?, ?, ?, ?, ?)").bind(ctx.tree, next, text, t, ctx.by, act === "off" ? note : "n:" + n),
  ]));
  if (act !== "on") await dropPrefix(env, "backups/" + ctx.tree + "/");
  // the browser re-made every attached file for the new state (scrambled, re-scrambled with the new key, or readable again) and sent the new ids;
  // the old copies are deleted now rather than lingering
  if (act !== "change") await keepOnlyFiles(env, ctx.tree, body.files);
  if (act !== "off") {
    await env.DB.batch([
      env.DB.prepare("UPDATE links SET revoked_at = ? WHERE tree_id = ? AND revoked_at IS NULL").bind(t, ctx.tree),
      env.DB.prepare("UPDATE members SET removed_at = ? WHERE tree_id = ? AND removed_at IS NULL").bind(t, ctx.tree),
    ]);
    try { await env.DB.prepare("DELETE FROM requests WHERE tree_id = ?").bind(ctx.tree).run(); } catch {}
  } else {
    // links made while it was a vault carried the key in their address; they are meaningless now, so end them
    await env.DB.prepare("UPDATE links SET revoked_at = ? WHERE tree_id = ? AND revoked_at IS NULL").bind(t, ctx.tree).run();
  }
  return json({ ok: true, version: next });
}

// keep only these files of a tree (their ids), deleting every other one now
async function keepOnlyFiles(env, tree, ids) {
  if (!env.FILES || !Array.isArray(ids)) return;
  const keep = new Set(ids.map(String).filter((x) => FILE_ID_RE.test(x)));
  const { results } = await env.DB.prepare("SELECT id FROM files WHERE tree_id = ?").bind(tree).all();
  const gone = results.filter((r) => !keep.has(r.id));
  for (let i = 0; i < gone.length; i += 50) {
    const part = gone.slice(i, i + 50);
    await env.FILES.delete(part.map((r) => fileKey(tree, r.id)));
    await env.DB.batch(part.map((r) => env.DB.prepare("DELETE FROM files WHERE tree_id = ? AND id = ?").bind(tree, r.id)));
  }
  await syncFiles(env, tree, { people: [{ docs: [...keep].map((fk) => ({ fk })) }] });
}

// Earlier versions and backups made before the vault was turned on are still readable on the site. The browser scrambles each one
// with the tree key and sends it back here, one at a time; "done" then deletes whatever is still readable (versions the browser
// could not fetch, or beyond the newest it handled). Also used to finish the job if it was interrupted.
async function vaultOld(request, env, ctx, url, user) {
  if (!ctx.primary || ctx.mode !== "owner" || !user) return json({ error: "not_owner" }, 403);
  if (!(await isVaultTree(env, ctx.tree))) return json({ error: "not_vault" }, 409);
  const body = await readJson(request, url);
  if (body.done) {
    const v = await env.DB.prepare("DELETE FROM versions WHERE tree_id = ? AND substr(data, 1, 10) != ?").bind(ctx.tree, VAULT_HEAD).run();
    const left = await env.DB.prepare("SELECT id FROM backups WHERE tree_id = ? AND enc IS NOT 1").bind(ctx.tree).all();
    for (const b of left.results) { await env.FILES.delete(backupKey(ctx.tree, b.id)); await env.DB.prepare("DELETE FROM backups WHERE tree_id = ? AND id = ?").bind(ctx.tree, b.id).run(); }
    return json({ ok: true, versionsDropped: v.meta.changes || 0, backupsDropped: left.results.length });
  }
  const text = cleanEnvelope(body.enc);
  if (!text) return json({ error: "bad_tree" }, 400);
  if (body.kind === "version") {
    const r = await env.DB.prepare("UPDATE versions SET data = ?, note = '' WHERE tree_id = ? AND version = ? AND substr(data, 1, 10) != ?").bind(text, ctx.tree, Number(body.v) || 0, VAULT_HEAD).run();
    return json({ ok: true, changed: r.meta.changes || 0 });
  }
  if (body.kind === "backup" && env.FILES && /^[\w-]{6,40}$/.test(String(body.id || ""))) {
    const row = await env.DB.prepare("SELECT version, kind FROM backups WHERE tree_id = ? AND id = ? AND enc IS NOT 1").bind(ctx.tree, body.id).first();
    if (!row) return json({ ok: true, changed: 0 });
    await env.FILES.put(backupKey(ctx.tree, body.id), text, { httpMetadata: { contentType: "application/json" }, customMetadata: { version: String(row.version), kind: row.kind } });
    await env.DB.prepare("UPDATE backups SET enc = 1, size = ?, people = 0 WHERE tree_id = ? AND id = ?").bind(text.length, ctx.tree, body.id).run();
    return json({ ok: true, changed: 1 });
  }
  return json({ error: "action" }, 400);
}

// the last change a save carries, from the tree's own change log
function noteOf(data) {
  const log = data && Array.isArray(data.log) ? data.log : [];
  const m = log.length && log[log.length - 1] ? log[log.length - 1].m : "";
  return typeof m === "string" ? m.slice(0, 200) : "";
}

// ---- earlier versions (History page) --------------------------------------
// Owners and edit links see every kept version and can go back to one; the page
// saves the old copy as a new change, so going back is itself in the history.
async function listVersions(env, ctx) {
  if (ctx.mode !== "owner" && ctx.mode !== "edit") return json({ error: "not_writer" }, 403);
  if (ctx.scope || ctx.hide) return json({ error: "limited" }, 403); // saved versions hold the whole tree
  const { results } = await env.DB.prepare(
    "SELECT v.version, v.saved_at, v.saved_by, v.note, u.name FROM versions v LEFT JOIN users u ON u.email = v.saved_by WHERE v.tree_id = ? ORDER BY v.version DESC LIMIT ?"
  ).bind(ctx.tree, KEEP_VERSIONS).all();
  // edit-link visitors see names, never account emails
  const who = (r) => {
    if (r.name) return r.name;
    const b = r.saved_by || "";
    if (!b.includes("@")) return b === "starting copy" ? "" : b;
    return ctx.mode === "owner" ? b : "Tree owner";
  };
  return json({ versions: results.map((r) => ({ v: r.version, t: r.saved_at, by: who(r), note: /^n:\d+$/.test(r.note || "") ? "" : r.note || "" })) });
}

async function getVersion(env, ctx, v) {
  if (ctx.mode !== "owner" && ctx.mode !== "edit") return json({ error: "not_writer" }, 403);
  if (ctx.scope || ctx.hide) return json({ error: "limited" }, 403);
  const row = await env.DB.prepare("SELECT data FROM versions WHERE tree_id = ? AND version = ?").bind(ctx.tree, v).first();
  // the owner's browser may always read a still-readable old version of a tree that has become a Vault, to scramble it (vaultOld); going back stays Plus
  const sweep = ctx.primary && row && !isVaultText(row.data) && (await isVaultTree(env, ctx.tree));
  if (!sweep && !(await treePlus(env, ctx.tree))) return plusNeeded("backups", "Going back to an earlier version is part of Family Remnants Plus.");
  if (!row) return json({ error: "not_found" }, 404);
  return new Response('{"version":' + v + ',"data":' + row.data + "}", { headers: privateHeaders("application/json; charset=utf-8") });
}

// open tree pages ask every few seconds whether anyone has saved since their copy
// (?v=<version they hold>). Unchanged: just the version, a one-number read.
// Changed: the saved tree too, so the page can fold it in without a reload.
async function latestTree(request, env, ctx, url) {
  if (needsName(ctx) && !guestName(request, ctx)) return json({ error: "need_name" }, 401);
  const have = Number(url.searchParams.get("v")) || 0;
  const cur = await env.DB.prepare("SELECT version, deleted_at FROM trees WHERE id = ?").bind(ctx.tree).first();
  if (!cur || cur.deleted_at) return json({ error: "gone" }, 404);
  if (cur.version === have) return json({ version: cur.version });
  const row = await env.DB.prepare("SELECT version, data, updated_by, updated_at, show_dead FROM trees WHERE id = ?").bind(ctx.tree).first();
  if (!row) return json({ error: "gone" }, 404);
  if (isVaultText(row.data)) return json({ version: row.version, data: safeJson(row.data), by: "", at: row.updated_at }); // still scrambled: the browser opens it
  // updated_by can be an email; only say who for people who can see the tree's history anyway
  // view links get the same trimmed copy their page was served (names and family links only)
  return json({ version: row.version, data: outData(ctx, row.data, !!row.show_dead), by: ctx.mode === "view" ? "" : shortBy(row.updated_by), at: row.updated_at });
}

function shortBy(by) {
  const s = String(by || "");
  return (s.includes("@") ? s.split("@")[0] : s).replace(/ \(edit link\)$/, "");
}

// owners rename a tree from My trees (the name lives in the tree data as "title")
async function renameTree(request, env, ctx, url) {
  if (ctx.mode !== "owner") return json({ error: "not_owner" }, 403);
  const body = await readJson(request, url);
  const title = String(body.title || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 80);
  if (!title) return json({ error: "Give the tree a name." }, 400);
  const row = await loadTree(env, ctx.tree);
  if (!row) return json({ error: "not_found" }, 404);
  if (isVaultText(row.data)) return json({ error: "A Vault tree can't be renamed from here. Rename it inside the tree." }, 409);
  const data = safeJson(row.data); if (!data) return json({ error: "bad_tree" }, 500);
  data.title = title; data.tt = 1;
  const text = JSON.stringify(data), next = row.version + 1, t = now();
  const res = await env.DB.prepare("UPDATE trees SET version = ?, data = ?, updated_at = ?, updated_by = ? WHERE id = ? AND version = ?").bind(next, text, t, ctx.by, ctx.tree, row.version).run();
  if (res.meta.changes !== 1) return json({ error: "Someone saved this tree just now. Try again." }, 409);
  await env.DB.prepare("INSERT OR REPLACE INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, ?, ?, ?, ?, ?)").bind(ctx.tree, next, text, t, ctx.by, "Renamed the tree to \u201c" + title + "\u201d").run();
  return json({ ok: true, title });
}

// deleting is a soft delete: the tree and its links stop working, and the owner can bring it back from My trees for 30 days
const KEEP_DELETED_DAYS = 30;
async function deleteTree(request, env, ctx, url, user) {
  if (ctx.mode !== "owner") return json({ error: "not_owner" }, 403);
  if (!ctx.primary || !user) return json({ error: "Only the tree's main owner can delete it." }, 403);
  const body = await readJson(request, url);
  const row = await loadTree(env, ctx.tree);
  if (!row) return json({ error: "not_found" }, 404);
  // same confirmation as deleting the account: DELETE, the password, and the 2 Factor Authentication code when it's on
  const bad = await deleteCheck(env, user, body);
  if (bad) return bad;
  await env.DB.prepare("UPDATE trees SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL").bind(now(), ctx.tree).run();
  return json({ ok: true });
}

async function restoreTree(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const res = await env.DB.prepare("UPDATE trees SET deleted_at = NULL WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL").bind(String(body.id || ""), user.id).run();
  if (res.meta.changes !== 1) return json({ error: "That tree can't be brought back." }, 404);
  return json({ ok: true, url: "/t/" + String(body.id) });
}

async function createTree(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const data = body.data || JSON.parse(treeFrom(starterHtml));
  const id = newKey().slice(0, 12), t = now();
  clampDocTitles(data);
  if (env.FILES && data && Array.isArray(data.people)) await storeEmbedded(env, id, data, user.email);
  const text = checkTree(data);
  if (!text) return json({ error: "bad_tree" }, 400);
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM trees WHERE owner_id = ? AND deleted_at IS NULL").bind(user.id).first();
  if (count.n >= 50) return json({ error: "too_many_trees" }, 429);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO trees (id, version, data, created_at, updated_at, updated_by, owner_id) VALUES (?, 1, ?, ?, ?, ?, ?)").bind(id, text, t, t, user.email, user.id),
    env.DB.prepare("INSERT INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, 1, ?, ?, ?, ?)").bind(id, text, t, user.email, "Tree started"),
  ]);
  if (env.FILES) await syncFiles(env, id, data);
  return json({ ok: true, url: "/t/" + id }, 201);
}

// ---- "Start my own tree here" ------------------------------------------
// A visitor on a share link picks a card and the people to keep; this makes a new tree in their account from just
// those people, starting at that card. A view link copies only what it already shows (viewData: names and family
// links); an edit link copies the full details of the people picked. Files, the change log and saved versions are
// never copied, and the original tree is only read.
const FORK_MAX = 5000;
async function forkTree(request, env, ctx, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  if (ctx.mode !== "view" && ctx.mode !== "edit" && ctx.mode !== "owner" && ctx.mode !== "own") return json({ error: "not_allowed" }, 403);
  const body = await readJson(request, url);
  const row = await loadTree(env, ctx.tree);
  if (!row) return json({ error: "not_found" }, 404);
  const src = safeJson(outData(ctx, row.data));
  if (!src || !Array.isArray(src.people)) return json({ error: "bad_tree" }, 400);
  const data = forkData(src, String(body.start || ""), Array.isArray(body.ids) ? body.ids.slice(0, FORK_MAX).map(String) : [], ctx.mode !== "view");
  if (!data) return json({ error: "bad_start" }, 400);
  const res = await insertTree(env, user, data, "Started from a shared tree");
  if (res.error) return json(res, res.status);
  return json({ ok: true, url: res.url }, 201);
}

function forkData(src, start, ids, full) {
  const P = new Map(src.people.filter((p) => p && typeof p === "object" && typeof p.id === "string").map((p) => [p.id, p]));
  if (!P.has(start) || P.get(start).c) return null;
  const keep = new Set([start, ...ids.filter((id) => P.has(id) && !P.get(id).c)]);
  // an unnamed placeholder parent that links kept brothers and sisters comes along, so they stay linked
  const kidCount = new Map();
  for (const id of keep) { const p = P.get(id); for (const k of ["f", "m"]) if (p[k]) kidCount.set(p[k], (kidCount.get(p[k]) || 0) + 1); }
  for (const [id, n] of kidCount) if (n >= 2 && P.has(id) && P.get(id).u) keep.add(id);
  const people = [];
  for (const p0 of src.people) {
    if (!p0 || !keep.has(p0.id)) continue;
    const p = full ? JSON.parse(JSON.stringify(p0)) : pick(p0, VIEW_PERSON);
    for (const k of ["f", "m"]) if (p[k] && !keep.has(p[k])) delete p[k];
    for (const k of ["tw", "fr"]) if (Array.isArray(p[k])) { p[k] = p[k].filter((x) => keep.has(x)); if (!p[k].length) delete p[k]; }
    if (Array.isArray(p.docs)) {
      // stories keep their words and web links; files (and anything pointing at stored files) stay behind
      p.docs = p.docs.map((d) => pick(d, ["id", "t", "x", "u"])).filter((d) => d.x || d.u);
      if (!p.docs.length) delete p.docs;
    }
    people.push(p);
  }
  const fams = [];
  for (const f0 of Array.isArray(src.fams) ? src.fams : []) {
    if (!f0 || !Array.isArray(f0.p)) continue;
    const f = full ? JSON.parse(JSON.stringify(f0)) : pick(f0, VIEW_FAM);
    f.p = f.p.filter((x) => keep.has(x));
    f.k = (Array.isArray(f.k) ? f.k : []).filter((x) => keep.has(x));
    if (!f.p.length || (f.p.length < 2 && !f.k.length)) continue;
    fams.push(f);
  }
  // the husband or wife of the starting card (if kept) becomes the other half of the tree
  let wife = "";
  for (const f of fams) if (f.p.includes(start) && f.p.length === 2 && (!wife || (!f.x && wife.x))) wife = { id: f.p.find((x) => x !== start), x: !!f.x };
  wife = wife ? wife.id : "";
  sidesFor(people, fams, start, wife);
  const s = P.get(start);
  const name = s.u ? "" : String(s.n || "").trim();
  return { v: 1, people, fams, start, wife, ...(src.cu && typeof src.cu === "object" ? { cu: src.cu } : {}), title: name ? `${name}'s family`.slice(0, 80) : "My family tree", jump: wife ? [start, wife] : [start] };
}

// sides as seen from the new tree: the start person's family is "your side", their husband or wife's is the partner's
function sidesFor(people, fams, start, wife) {
  const P = new Map(people.map((p) => [p.id, p])), kids = new Map();
  for (const p of people) for (const k of ["f", "m"]) if (p[k]) { if (!kids.has(p[k])) kids.set(p[k], []); kids.get(p[k]).push(p.id); }
  const up = (id) => { const out = new Set(), st = [id]; while (st.length) { const x = st.pop(); if (out.has(x)) continue; out.add(x); const p = P.get(x); if (p) for (const k of ["f", "m"]) if (p[k]) st.push(p[k]); } return out; };
  const down = (from) => { const out = new Set(), st = [...from]; while (st.length) { const x = st.pop(); if (out.has(x)) continue; out.add(x); for (const c of kids.get(x) || []) st.push(c); } return out; };
  const S = down(up(start)), Z = wife ? down(up(wife)) : new Set();
  const both = wife ? new Set([...down([start])].filter((x) => down([wife]).has(x) && x !== start && x !== wife)) : new Set();
  const side = new Map();
  for (const p of people) side.set(p.id, both.has(p.id) ? "b" : S.has(p.id) ? "s" : Z.has(p.id) ? "z" : "");
  side.set(start, "s"); if (wife) side.set(wife, "z");
  // husbands and wives who married in take their partner's side
  for (let pass = 0; pass < 3; pass++) for (const f of fams) for (const a of f.p) if (!side.get(a)) { const b = f.p.find((x) => x !== a && side.get(x)); if (b) side.set(a, side.get(b) === "b" ? "s" : side.get(b)); }
  for (const p of people) p.sd = side.get(p.id) || p.sd || "s";
}

async function insertTree(env, user, data, note) {
  const text = checkTree(data);
  if (!text) return { error: "bad_tree", status: 400 };
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM trees WHERE owner_id = ? AND deleted_at IS NULL").bind(user.id).first();
  if (count.n >= 50) return { error: "too_many_trees", status: 429 };
  const id = newKey().slice(0, 12), t = now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO trees (id, version, data, created_at, updated_at, updated_by, owner_id) VALUES (?, 1, ?, ?, ?, ?, ?)").bind(id, text, t, t, user.email, user.id),
    env.DB.prepare("INSERT INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, 1, ?, ?, ?, ?)").bind(id, text, t, user.email, note),
  ]);
  return { url: "/t/" + id };
}

// ---- files (stories and documents) -------------------------------------
// A file attached to someone is stored in R2 under "t/<tree>/<id>", where id is the SHA-256 of
// its bytes (so the same file twice is stored once). The tree keeps only a reference on the
// story: { fk: id, fn: name, fs: size, ft: type }. Only the owner and edit links can upload or
// open files; view links and signed-out visitors get nothing. Each account has FILE_CAP of
// space across its trees. Files the tree no longer points at stop counting straight away and
// are deleted FILE_KEEP_DAYS later.

const FILE_ID_RE = /^[a-f0-9]{32}$/;
const DOC_TITLE_MAX = 80; // same limit as the Title box on the page

// story and document titles are at most DOC_TITLE_MAX characters
function clampDocTitles(data) {
  for (const p of (data && Array.isArray(data.people) ? data.people : [])) for (const d of (p && Array.isArray(p.docs) ? p.docs : []))
    if (d && typeof d.t === "string" && d.t.length > DOC_TITLE_MAX) d.t = d.t.slice(0, DOC_TITLE_MAX);
}
const EMBED_RE = /^data:([\w\/+.-]+);base64,([A-Za-z0-9+/=]+)$/;
const INLINE_TYPES = /^image\/(png|jpeg|gif|webp)$/;
const fileKey = (tree, id) => "t/" + tree + "/" + id;
const cleanType = (t) => { t = String(t || "").split(";")[0].trim().toLowerCase(); return /^[\w.+-]{1,40}\/[\w.+-]{1,60}$/.test(t) ? t : "application/octet-stream"; };
const cleanFileName = (n) => String(n || "").replace(/[\u0000-\u001f<>"\\/]/g, "").trim().slice(0, 120) || "file";

const arr = (x) => (Array.isArray(x) ? x : []);
function canFiles(env, ctx) { return !!env.FILES && (ctx.mode === "owner" || ctx.mode === "edit" || ctx.mode === "own"); }

async function fileId(bytes) { return hex(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 32); }

// ---- Plus (src/billing.js) ----
// what src/passkeys.js needs from this file (defined as functions, so it can be used before the helpers are declared)
const passkeyHelpers = { json: (...a) => json(...a), readJson: (...a) => readJson(...a), tooMany: (...a) => tooMany(...a), failed: (...a) => failed(...a), now: () => now(), sha256: (x) => sha256(x), checkPassword: (...a) => checkPassword(...a), secondFactor: (...a) => secondFactor(...a), totpUser: (...a) => totpUser(...a), signInCookies: (...a) => signInCookies(...a), markLogin: (...a) => markLogin(...a), lastTree: (...a) => lastTree(...a), cleanName: (v) => cleanName(v) };
const billingHelpers = { json, readJson, shell: (...a) => shell(...a), escHtml: (x) => escHtml(x), redirect: (t) => redirect(t), cleanEmail: (e) => cleanEmail(e), okEmail: (e) => okEmail(e), ownerUsed: (e, o) => ownerUsed(e, o) };
Object.defineProperty(billingHelpers, "POST_JSON", { get: () => POST_JSON });
// does the account that owns this tree have Plus? (a tree with no owner account is never limited)
async function treePlus(env, tree) {
  const t = await env.DB.prepare("SELECT owner_id FROM trees WHERE id = ?").bind(tree).first();
  return (await limitsFor(env, t && t.owner_id)).plus;
}
// the answer for a feature that needs Plus: a friendly message with the way to get it
const plusNeeded = (feature, text) => json({ error: text || "This is part of Family Remnants Plus.", plus: feature || true, upgrade: "/plus" }, 402);

// space used by one account (files of its deleted trees don't count)
async function ownerUsed(env, ownerId) {
  const recent = new Date(Date.now() - 864e5).toISOString();
  const row = await env.DB.prepare("SELECT COALESCE(SUM(f.size), 0) AS n FROM files f JOIN trees t ON t.id = f.tree_id WHERE t.owner_id = ? AND t.deleted_at IS NULL AND f.orphaned_at IS NULL AND (f.seen = 1 OR f.created_at > ?)").bind(ownerId, recent).first();
  return row ? row.n : 0;
}

// space used by the account that owns this tree, and what its plan allows (Plus: 10 GB, free: 20 MB)
async function usage(env, tree) {
  const t = await env.DB.prepare("SELECT owner_id FROM trees WHERE id = ?").bind(tree).first();
  const recent = new Date(Date.now() - 864e5).toISOString();
  const lim = await limitsFor(env, t && t.owner_id);
  if (t && t.owner_id) return { used: await ownerUsed(env, t.owner_id), cap: lim.cap, max: lim.max };
  const row = await env.DB.prepare("SELECT COALESCE(SUM(f.size), 0) AS n FROM files f WHERE f.tree_id = ? AND f.orphaned_at IS NULL AND (f.seen = 1 OR f.created_at > ?)").bind(tree, recent).first();
  return { used: row ? row.n : 0, cap: lim.cap, max: lim.max };
}

async function putFile(env, tree, bytes, type, name, by) {
  const id = await fileId(bytes);
  const have = await env.DB.prepare("SELECT size FROM files WHERE tree_id = ? AND id = ?").bind(tree, id).first();
  if (!have) {
    await env.FILES.put(fileKey(tree, id), bytes, { httpMetadata: { contentType: type } });
    await env.DB.prepare("INSERT OR IGNORE INTO files (tree_id, id, size, type, name, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(tree, id, bytes.byteLength, type, name, now(), by || null).run();
  } else {
    // uploaded again after being removed: counts again from now
    await env.DB.prepare("UPDATE files SET orphaned_at = NULL, created_at = ? WHERE tree_id = ? AND id = ? AND orphaned_at IS NOT NULL").bind(now(), tree, id).run();
  }
  return { id, size: bytes.byteLength, type };
}

async function uploadFile(request, env, ctx, url, cookieName = "") {
  if (!canFiles(env, ctx)) return json({ error: env.FILES ? "not_writer" : "no_storage" }, env.FILES ? 403 : 501);
  const origin = request.headers.get("origin"), site = request.headers.get("sec-fetch-site");
  const fromApp = origin && APP_ORIGINS.has(origin) && hasBearer(request); // the Windows and Android apps send their token instead of a cookie
  if (!fromApp && ((origin && origin !== url.origin) || (site && site !== "same-origin"))) return json({ error: "origin" }, 403);
  if (needsName(ctx) && !cookieName) return json({ error: "need_name" }, 401);
  const declared = Number(request.headers.get("content-length") || 0);
  const u = await usage(env, ctx.tree);
  if (declared > u.max) return json({ error: "too_big", max: u.max }, 413);
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) return json({ error: "empty" }, 400);
  if (bytes.byteLength > u.max) return json({ error: "too_big", max: u.max }, 413);
  const type = cleanType(request.headers.get("content-type"));
  let name = "file"; try { name = cleanFileName(decodeURIComponent(request.headers.get("x-file-name") || "")); } catch (e) {}
  const id = await fileId(bytes);
  const have = await env.DB.prepare("SELECT orphaned_at FROM files WHERE tree_id = ? AND id = ?").bind(ctx.tree, id).first();
  if (!(have && !have.orphaned_at) && u.used + bytes.byteLength > u.cap) return json({ error: "quota", used: u.used, cap: u.cap }, 413);
  const by = needsName(ctx) ? cookieName + " (edit link)" : ctx.by;
  const f = await putFile(env, ctx.tree, bytes, type, name, by);
  await purgeFiles(env);
  return json({ ok: true, ...f, ...(await usage(env, ctx.tree)) }, 201);
}

async function fileUsage(env, ctx) {
  if (!canFiles(env, ctx)) return json({ error: "not_writer" }, 403);
  return json(await usage(env, ctx.tree));
}

async function serveFile(request, env, ctx, id) {
  if (!FILE_ID_RE.test(id)) return json({ error: "not_found" }, 404);
  if (!canFiles(env, ctx)) {
    // view links: a file on a passed-away person's story, when the owner chose to show their full details
    if (!env.FILES || ctx.mode !== "view") return json({ error: "not_found" }, 404);
    const t = await env.DB.prepare("SELECT data, show_dead FROM trees WHERE id = ? AND deleted_at IS NULL").bind(ctx.tree).first();
    // a Vault tree's files are scrambled, and whoever holds a view link holds the key too, so the site just hands the bytes over
    if (t && isVaultText(t.data) && !ctx.scope) { /* allowed */ } else if (!t || !t.show_dead || !deadFiles(ctx.scope ? JSON.stringify(scopeData(safeJson(t.data) || {}, ctx.scope, null)) : t.data).has(id)) return json({ error: "not_found" }, 404);
  }
  if (needsName(ctx) && !guestName(request, ctx)) return json({ error: "need_name" }, 401);
  const row = await env.DB.prepare("SELECT type, name, created_by, created_at FROM files WHERE tree_id = ? AND id = ?").bind(ctx.tree, id).first();
  // photos and files hidden from this link: only what it uploaded itself in the last hour (not saved yet) opens
  if (ctx.hide && hidesPhotos(ctx.hide) && ctx.mode !== "owner") {
    const mine = row && row.created_by && row.created_by === ctx.by && Date.now() - Date.parse(row.created_at) < 36e5;
    if (!mine) return json({ error: "not_found" }, 404);
  }
  // a limited link opens only files attached to the people it includes (or ones it uploaded in the last hour, not saved yet)
  if (ctx.scope && row) {
    const t = await env.DB.prepare("SELECT data FROM trees WHERE id = ? AND deleted_at IS NULL").bind(ctx.tree).first();
    const d = t && safeJson(t.data), keep = effective(d || {}, ctx.scope);
    const ok = d && arr(d.people).some((p) => p && keep.has(p.id) && arr(p.docs).some((x) => x && x.fk === id));
    const mine = row.created_by && row.created_by === ctx.by && Date.now() - Date.parse(row.created_at) < 36e5;
    if (!ok && !mine) return json({ error: "not_found" }, 404);
  }
  // byte ranges, so voice memories can play and seek (Safari won't play audio without them)
  const head = row ? await env.FILES.head(fileKey(ctx.tree, id)) : null;
  if (!head) return json({ error: "not_found" }, 404);
  const size = head.size, m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
  let start = 0, end = size - 1, part = false;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], size - 1); } else start = Math.max(0, size - +m[2]);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": "bytes */" + size } });
    part = true;
  }
  const obj = request.method === "HEAD" ? null : await env.FILES.get(fileKey(ctx.tree, id), part ? { range: { offset: start, length: end - start + 1 } } : undefined);
  if (request.method !== "HEAD" && !obj) return json({ error: "not_found" }, 404);
  const inline = INLINE_TYPES.test(row.type);
  const name = cleanFileName(row.name);
  return new Response(obj ? obj.body : null, { status: part ? 206 : 200, headers: {
    ...privateHeaders(row.type),
    "cache-control": "private, max-age=86400",
    "accept-ranges": "bytes",
    "content-length": String(end - start + 1),
    ...(part ? { "content-range": "bytes " + start + "-" + end + "/" + size } : {}),
    "content-disposition": (inline ? "inline" : "attachment") + "; filename=\"" + name.replace(/[^\x20-\x7e]/g, "_") + "\"; filename*=UTF-8''" + encodeURIComponent(name),
    "content-security-policy": "default-src 'none'; img-src 'self'; sandbox",
    "cross-origin-resource-policy": "same-origin",
  } });
}

function b64Bytes(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// files still written inside the tree (from before storage): store each one and keep a reference instead
async function storeEmbedded(env, tree, data, by) {
  let n = 0;
  for (const p of data.people || []) for (const d of (p && Array.isArray(p.docs) ? p.docs : [])) {
    if (!d || typeof d.fd !== "string") continue;
    const m = d.fd.match(EMBED_RE);
    if (m) {
      const f = await putFile(env, tree, b64Bytes(m[2]), cleanType(m[1]), cleanFileName(d.fn), by);
      d.fk = f.id; d.fs = f.size; d.ft = f.type; d.fn = cleanFileName(d.fn);
    }
    delete d.fd; n++;
  }
  return n;
}

// the one-time move for a tree that still has files inside it (done when the tree is opened)
async function moveEmbeddedFiles(env, tree, row) {
  const data = safeJson(row.data);
  if (!data || !(await storeEmbedded(env, tree, data, "moved to storage"))) return null;
  const text = JSON.stringify(data), next = row.version + 1, t = now();
  const res = await env.DB.prepare("UPDATE trees SET version = ?, data = ?, updated_at = ?, updated_by = 'moved files to storage' WHERE id = ? AND version = ?")
    .bind(next, text, t, tree, row.version).run();
  if (res.meta.changes !== 1) return null; // someone saved just now; their save moves the files instead
  await env.DB.prepare("INSERT OR REPLACE INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, ?, ?, ?, 'moved files to storage', 'Moved attached files to online storage')").bind(tree, next, text, t).run();
  await syncFiles(env, tree, data);
  return { ...row, version: next, data: text };
}

// after a save: files the tree points at count; files it stopped pointing at are set aside for deletion
async function syncFiles(env, tree, data) {
  const want = new Set();
  for (const p of (data && data.people) || []) for (const d of (p && Array.isArray(p.docs) ? p.docs : [])) { if (d && FILE_ID_RE.test(d.fk || "")) want.add(d.fk); if (d && d.og && FILE_ID_RE.test(d.og.fk || "")) want.add(d.og.fk); } // og = the untouched original kept by Touch up (public/site/touchup.js)
  const { results } = await env.DB.prepare("SELECT id, seen, orphaned_at, created_at FROM files WHERE tree_id = ?").bind(tree).all();
  const t = now(), hourAgo = new Date(Date.now() - 36e5).toISOString(), ops = [];
  for (const r of results) {
    if (want.has(r.id)) { if (!r.seen || r.orphaned_at) ops.push(env.DB.prepare("UPDATE files SET seen = 1, orphaned_at = NULL WHERE tree_id = ? AND id = ?").bind(tree, r.id)); }
    else if (!r.orphaned_at && (r.seen || r.created_at < hourAgo)) ops.push(env.DB.prepare("UPDATE files SET orphaned_at = ? WHERE tree_id = ? AND id = ?").bind(t, tree, r.id));
  }
  for (let i = 0; i < ops.length; i += 50) await env.DB.batch(ops.slice(i, i + 50));
}

// delete files that were removed (or uploaded and never used) more than FILE_KEEP_DAYS ago
async function purgeFiles(env) {
  const old = new Date(Date.now() - FILE_KEEP_DAYS * 864e5).toISOString();
  const { results } = await env.DB.prepare("SELECT tree_id, id FROM files WHERE orphaned_at < ? OR (seen = 0 AND created_at < ?) LIMIT 50").bind(old, old).all();
  if (!results.length) return;
  await env.FILES.delete(results.map((r) => fileKey(r.tree_id, r.id)));
  await env.DB.batch(results.map((r) => env.DB.prepare("DELETE FROM files WHERE tree_id = ? AND id = ?").bind(r.tree_id, r.id)));
}

// ---- share links (owner only) ------------------------------------------
// One plain link of each kind, plus "Share from here" links: one of each kind per person,
// which open the tree at that person. A new link switches off the old one of the same kind.

const START_RE = /^[A-Za-z0-9_-]{1,40}$/;

// ---- comments on a person ------------------------------------------------
// Relatives leave a note or a correction on someone without editing the record.
// Owners and edit links see every comment, and can mark one done or delete it.
// View links can leave comments too, but see only the ones they wrote themselves:
// view links never get private details (see viewData), and a comment can hold them.
const COMMENT_MAX = 2000;           // characters in one comment
const COMMENTS_PER_TREE = 5000;
function canManage(ctx) { return ctx.mode === "owner" || ctx.mode === "edit"; }
async function commentToken(request) {
  const t = String(request.headers.get("x-fr-token") || "");
  return /^[A-Za-z0-9_-]{20,80}$/.test(t) ? sha256("comment:" + t) : "";
}
function commentOut(r, mine) {
  return { id: r.id, person: r.person, body: r.body, kind: r.kind, by: r.by_name || "Someone", via: r.via, at: r.created_at, done: r.done_at || null, doneBy: r.done_by || null, mine };
}
function isMine(r, user, token) { return !!((user && r.by_user === user.id) || (token && r.token === token)); }
async function listComments(request, env, ctx, user) {
  const token = await commentToken(request);
  let rows;
  if (canManage(ctx)) rows = await env.DB.prepare("SELECT * FROM comments WHERE tree_id = ? AND deleted_at IS NULL ORDER BY created_at").bind(ctx.tree).all();
  else rows = await env.DB.prepare("SELECT * FROM comments WHERE tree_id = ? AND deleted_at IS NULL AND ((by_user IS NOT NULL AND by_user = ?) OR (token IS NOT NULL AND token = ?)) ORDER BY created_at").bind(ctx.tree, user ? user.id : "-", token || "-").all();
  let list = rows.results;
  if (ctx.scope) { const row = await loadTree(env, ctx.tree), keep = effective((row && safeJson(row.data)) || {}, ctx.scope); list = list.filter((r) => keep.has(r.person)); }
  return json({ comments: list.map((r) => commentOut(r, isMine(r, user, token))), manage: canManage(ctx) }, 200, { "cache-control": "no-store" });
}
async function addComment(request, env, ctx, url, user, cookieName) {
  const body = await readJson(request, url);
  const text = String(body.body || "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim();
  let person = String(body.person || "");
  if (!text) return json({ error: "empty" }, 400);
  if (text.length > COMMENT_MAX) return json({ error: "too_long" }, 400);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(person)) return json({ error: "person" }, 400);
  const name = user ? cleanName(user.name || user.email.split("@")[0]) : cookieName || cleanName(body.name);
  if (!name || name.length < 2) return json({ error: "need_name" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "local", key = "comment:" + ctx.tree + ":" + (user ? user.id : ip);
  if (await tooMany(env, key, 30)) return json({ error: "too_many" }, 429);
  const row = await loadTree(env, ctx.tree);
  const data = row && safeJson(row.data);
  if (data) person = mergedId(data, person);
  if (!data || !Array.isArray(data.people) || !data.people.some((p) => p && p.id === person) || !inScope(ctx, data, person)) return json({ error: "not_saved_yet" }, 404);
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE tree_id = ? AND deleted_at IS NULL").bind(ctx.tree).first();
  if (count && count.n >= COMMENTS_PER_TREE) return json({ error: "too_many_comments" }, 400);
  await failed(env, key, 10); // counts toward the limit above: 30 comments per 10 minutes
  const r = { id: newKey().slice(0, 20), tree_id: ctx.tree, person, body: text, kind: body.kind === "fix" ? "fix" : "note", by_name: name, by_user: user ? user.id : null, token: await commentToken(request) || null, via: ctx.mode, created_at: now(), done_at: null, done_by: null };
  await env.DB.prepare("INSERT INTO comments (id, tree_id, person, body, kind, by_name, by_user, token, via, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(r.id, r.tree_id, r.person, r.body, r.kind, r.by_name, r.by_user, r.token, r.via, r.created_at).run();
  await notifyTree(env, ctx, url, user, "c", name);
  return json({ ok: true, comment: commentOut(r, true) });
}
async function changeComment(request, env, ctx, url, user, id) {
  const body = await readJson(request, url), action = String(body.action || "");
  const r = await env.DB.prepare("SELECT * FROM comments WHERE id = ? AND tree_id = ? AND deleted_at IS NULL").bind(id, ctx.tree).first();
  if (!r) return json({ error: "not_found" }, 404);
  if (ctx.scope) { const row = await loadTree(env, ctx.tree); if (!inScope(ctx, row && safeJson(row.data), r.person)) return json({ error: "not_found" }, 404); }
  const token = await commentToken(request), mine = isMine(r, user, token);
  const who = user ? cleanName(user.name || user.email.split("@")[0]) : guestName(request, ctx) || ctx.mode + " link";
  if (action === "done" || action === "open") {
    if (!canManage(ctx)) return json({ error: "not_allowed" }, 403);
    await env.DB.prepare("UPDATE comments SET done_at = ?, done_by = ? WHERE id = ?").bind(action === "done" ? now() : null, action === "done" ? who : null, id).run();
  } else if (action === "delete") {
    // owners can delete any comment; everyone else only their own
    if (ctx.mode !== "owner" && !mine) return json({ error: "not_allowed" }, 403);
    await env.DB.prepare("UPDATE comments SET deleted_at = ? WHERE id = ?").bind(now(), id).run();
  } else return json({ error: "action" }, 400);
  return json({ ok: true });
}

const EXPIRY_MS = { day: 864e5, week: 6048e5, month: 2592e6 };
function linkExpired(l) { return !!(l && l.expires_at && l.expires_at <= now()); }
// Reads the expiry the owner picked: expiresIn "day" | "week" | "month" (1, 7, 30 days), expiresAt a custom date, or neither = never.
function readExpiry(b) {
  if (b.expiresAt != null && b.expiresAt !== "") {
    const t = Date.parse(b.expiresAt);
    if (!isFinite(t) || t <= Date.now() || t > Date.now() + 5 * 365 * 864e5) return { bad: true };
    return { exp: new Date(t).toISOString() };
  }
  if (b.expiresIn == null || b.expiresIn === "") return { exp: null };
  const ms = EXPIRY_MS[b.expiresIn];
  return ms ? { exp: new Date(Date.now() + ms).toISOString() } : { bad: true };
}
const EXPIRED_TITLE = "This link has expired";
const EXPIRED_TEXT = "The person who shared it set it to stop working after a while. Ask them for a new link.";

async function listLinks(env, ctx, url) {
  const { results } = await env.DB.prepare("SELECT key, mode, start, scope, hide, created_at, expires_at FROM links WHERE tree_id = ? AND revoked_at IS NULL AND mode IN ('view', 'edit', 'ask') ORDER BY created_at DESC").bind(ctx.tree).all();
  const out = { view: null, edit: null, from: [], ask: [] };
  const opens = await opensByRef(env, ctx.tree).catch(() => ({}));
  for (const r of results) {
    const l = { url: url.origin + "/s/" + r.key, created: r.created_at, scope: parseScope(r.scope), hide: parseHide(r.hide), expires: r.expires_at || null, ...(linkExpired(r) ? { expired: true } : {}), opens: opens[r.key] || null };
    // ask links are only listed for the person they were made for (share.js "Ask to fill in"), never in the Share panel
    if (r.mode === "ask") { if (r.start && askLive(r.created_at)) out.ask.push({ ...l, start: r.start, expires: askEnds(r.created_at) }); continue; }
    if (r.start) out.from.push({ ...l, mode: r.mode, start: r.start });
    else if (!out[r.mode]) out[r.mode] = l;
  }
  out.logOff = await openLogOff(env, ctx.tree).catch(() => false);
  return json(out);
}

async function makeLink(request, env, ctx, url) {
  const body = await readJson(request, url);
  const { mode, start, scope, setScope, setExpiry, hide, setHide } = body;
  if (mode !== "view" && mode !== "edit" && mode !== "ask") return json({ error: "mode" }, 400);
  if (mode === "ask" && (start == null || start === "")) return json({ error: "start" }, 400);
  let from = null;
  const row = await loadTree(env, ctx.tree);
  const data = row && safeJson(row.data);
  // a Vault tree can't be read by the site, so a link can't be limited, start at a person, or be an ask link
  if (row && isVaultText(row.data) && (mode === "ask" || (start != null && start !== "") || scope != null || setScope)) return json({ error: "A Vault tree's links open the whole tree. Limiting a link or starting it at one person needs the site to read the tree." }, 400);
  if (start != null && start !== "") {
    from = String(start);
    if (!START_RE.test(from)) return json({ error: "start" }, 400);
    if (!data || !Array.isArray(data.people) || !data.people.some((p) => p && p.id === from)) return json({ error: "not_saved_yet" }, 400);
  }
  // "Who is included": null/missing = everyone; otherwise a list of people (src/scope.js). Ask links are about one person already.
  let sc = null;
  if (mode !== "ask" && scope != null) {
    sc = cleanScope(scope, data);
    if (sc === undefined) return json({ error: "scope" }, 400);
  }
  // "Hide details": kinds of details this link never sends (src/hide.js); null = follow the tree's default
  let hd = null;
  if (mode !== "ask" && hide != null) {
    hd = cleanHide(hide);
    if (hd === undefined) return json({ error: "hide" }, 400);
  }
  if (row && isVaultText(row.data) && (hide != null || setHide)) return json({ error: "A Vault tree's links open the whole tree, so single kinds of details can't be hidden." }, 400);
  // expiry: "day" | "week" | "month" | null (never). Ask links have their own timer.
  let exp = null;
  if (mode !== "ask") {
    const e = readExpiry(body);
    if (e.bad) return json({ error: "expiry" }, 400);
    exp = e.exp;
  }
  if (setExpiry && mode !== "ask") {
    const q = from
      ? env.DB.prepare("UPDATE links SET expires_at = ? WHERE tree_id = ? AND mode = ? AND start = ? AND revoked_at IS NULL").bind(exp, ctx.tree, mode, from)
      : env.DB.prepare("UPDATE links SET expires_at = ? WHERE tree_id = ? AND mode = ? AND start IS NULL AND revoked_at IS NULL").bind(exp, ctx.tree, mode);
    await q.run();
    return json({ ok: true, expires: exp });
  }
  // change who an existing link includes, keeping the same link
  if (setScope && mode !== "ask") {
    const q = from
      ? env.DB.prepare("UPDATE links SET scope = ? WHERE tree_id = ? AND mode = ? AND start = ? AND revoked_at IS NULL").bind(sc, ctx.tree, mode, from)
      : env.DB.prepare("UPDATE links SET scope = ? WHERE tree_id = ? AND mode = ? AND start IS NULL AND revoked_at IS NULL").bind(sc, ctx.tree, mode);
    await q.run();
    return json({ ok: true });
  }
  if (setHide && mode !== "ask") {
    const q = from
      ? env.DB.prepare("UPDATE links SET hide = ? WHERE tree_id = ? AND mode = ? AND start = ? AND revoked_at IS NULL").bind(hd, ctx.tree, mode, from)
      : env.DB.prepare("UPDATE links SET hide = ? WHERE tree_id = ? AND mode = ? AND start IS NULL AND revoked_at IS NULL").bind(hd, ctx.tree, mode);
    await q.run();
    return json({ ok: true });
  }
  const key = newKey(), t = now();
  await env.DB.batch([
    revokeStmt(env, ctx.tree, mode, from, t),
    env.DB.prepare("INSERT INTO links (key, tree_id, mode, created_at, start, scope, hide, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(key, ctx.tree, mode, t, from, sc, hd, exp),
  ]);
  return json({ ok: true, url: url.origin + "/s/" + key });
}

async function dropLink(request, env, ctx, url) {
  const { mode, start } = await readJson(request, url);
  if (mode !== "view" && mode !== "edit" && mode !== "ask") return json({ error: "mode" }, 400);
  const from = start != null && start !== "" ? String(start) : null;
  if (from && !START_RE.test(from)) return json({ error: "start" }, 400);
  await revokeStmt(env, ctx.tree, mode, from, now()).run();
  return json({ ok: true });
}

function revokeStmt(env, tree, mode, from, t) {
  return from
    ? env.DB.prepare("UPDATE links SET revoked_at = ? WHERE tree_id = ? AND mode = ? AND start = ? AND revoked_at IS NULL").bind(t, tree, mode, from)
    : env.DB.prepare("UPDATE links SET revoked_at = ? WHERE tree_id = ? AND mode = ? AND start IS NULL AND revoked_at IS NULL").bind(t, tree, mode);
}


// ---- invited relatives, each with a role --------------------------------
// The owner invites someone from the Share panel (share.js "Invite relatives"): a row in members with an
// invite key. The relative opens /i/<key> and is in the tree straight away with their role, no account needed.
// If they make an account (or log in) and press "Add to My trees", the row gets their user_id and the tree also
// opens for them at /t/<id>. The owner can change the role or take it away at any time (that stops the link too):
//   view  = like a view link (names and family links only), but for that one account
//   own   = their own details, their husband or wife and their children (person = who they are in the tree);
//           the site enforces it on every save (src/own-merge.js), the page only hides what they can't change
//   edit  = like an edit link: everything, saved under their account name
//   owner = co-owner: everything the owner can do except delete the tree, hand it over, or add and remove co-owners.
//           Needs an account: the invite link asks them to log in and say yes, then it is used up (never forwardable).
//           Only the main owner (trees.owner_id) can make or change these.
const ROLES = ["view", "own", "edit", "owner"];
const MEMBERS_PER_TREE = 200;
const roleMode = (r) => (r === "owner" ? "owner" : r === "edit" ? "edit" : r === "own" ? "own" : "view");

async function memberOf(env, tree, userId) {
  const m = await env.DB.prepare("SELECT id, role, person, scope, hide FROM members WHERE tree_id = ? AND user_id = ? AND removed_at IS NULL AND joined_at IS NOT NULL ORDER BY joined_at DESC LIMIT 1").bind(tree, userId).first();
  return m ? { id: m.id, role: m.role, person: m.person || null, mode: roleMode(m.role), scope: parseScope(m.scope), hide: parseHide(m.hide) } : null;
}

async function personIn(env, tree, id) {
  const row = await loadTree(env, tree);
  const data = row && safeJson(row.data);
  return !!(data && Array.isArray(data.people) && data.people.some((p) => p && p.id === id && !p.c));
}

async function listMembers(env, ctx, url) {
  const { results } = await env.DB.prepare("SELECT m.id, m.user_id, m.label, m.role, m.person, m.start, m.scope, m.hide, m.invite, m.created_at, m.joined_at, m.used_at, m.expires_at, u.email, u.name FROM members m LEFT JOIN users u ON u.id = m.user_id WHERE m.tree_id = ? AND m.removed_at IS NULL ORDER BY m.created_at").bind(ctx.tree).all();
  // the main owner, and a handover waiting for an answer (shown in the Owners part of Share and Collaborate)
  const t = await env.DB.prepare("SELECT t.owner_id, t.hand_to, t.hand_at, t.hand_keep, u.email, u.name FROM trees t LEFT JOIN users u ON u.id = t.owner_id WHERE t.id = ?").bind(ctx.tree).first();
  const opens = await opensByRef(env, ctx.tree).catch(() => ({}));
  let handover = null;
  if (t && t.hand_to && t.hand_at > handCutoff()) {
    const to = await env.DB.prepare("SELECT email, name FROM users WHERE id = ?").bind(t.hand_to).first();
    if (to) handover = { email: to.email, name: to.name || "", at: t.hand_at, keep: !!t.hand_keep, until: new Date(Date.parse(t.hand_at) + HAND_DAYS * 864e5).toISOString() };
  }
  return json({ logOff: await openLogOff(env, ctx.tree).catch(() => false), primary: !!ctx.primary, owner: t ? { email: t.email || "", name: t.name || "" } : null, handover,
    siteTools: ctx.tree === FAMILY && !String(env.ADMIN_EMAILS || "").trim(), members: results.map((r) => ({
    id: r.id, label: r.label || "", role: r.role, person: r.person || null, start: r.start || null, scope: parseScope(r.scope), hide: parseHide(r.hide), created: r.created_at,
    joined: r.joined_at || null, email: r.joined_at ? r.email || "" : "", name: r.joined_at ? r.name || "" : "",
    url: r.invite ? url.origin + "/i/" + r.invite : null, used: r.used_at || null, opens: opens[r.id] || null, expires: r.expires_at || null, ...(r.invite && linkExpired(r) ? { expired: true } : {}),
  })) });
}

async function memberFields(env, ctx, body, old) {
  const role = body.role === undefined && old ? old.role : String(body.role || "");
  if (!ROLES.includes(role)) throw new HttpError(400, "role");
  let person = body.person === undefined && old ? old.person : (body.person ? String(body.person) : null);
  if (role === "own") {
    if (!person || !START_RE.test(person)) throw new HttpError(400, "person");
    if (!(await personIn(env, ctx.tree, person))) throw new HttpError(400, "not_saved_yet");
  } else person = null;
  const label = body.label === undefined && old ? old.label || "" : cleanName(body.label);
  // start: the card the invite link opens the tree at ("Share from here"); none for co-owners
  let start = body.start === undefined && old ? old.start || null : (body.start ? String(body.start) : null);
  if (role === "owner") start = null;
  if (start && start !== (old && old.start)) {
    if (!START_RE.test(start)) throw new HttpError(400, "start");
    if (!(await personIn(env, ctx.tree, start))) throw new HttpError(400, "not_saved_yet");
  }
  // who is included (null = everyone). Co-owners always see everything. "Own details" needs their own corner in the list.
  let scope = body.scope === undefined && old ? old.scope || null : null;
  if (body.scope !== undefined && body.scope !== null && role !== "owner") {
    const row = await loadTree(env, ctx.tree);
    const data = row && safeJson(row.data);
    let ids = Array.isArray(body.scope) ? body.scope.map(String) : body.scope && Array.isArray(body.scope.ids) ? body.scope.ids.map(String) : null;
    if (ids && role === "own" && person && data) ids = [...ids, ...ownScope(data, person).A];
    scope = cleanScope(ids, data);
    if (scope === undefined) throw new HttpError(400, "scope");
  }
  if (role === "owner") scope = null;
  else if (scope && role === "own" && person && !body.scope) {
    // changing the role to "own details": make sure the person and their family are inside
    const row = await loadTree(env, ctx.tree), data = row && safeJson(row.data);
    const ids = parseScope(scope) || [];
    if (data && !ids.includes(person)) scope = cleanScope([...ids, ...ownScope(data, person).A], data) || null;
  }
  if (start && scope) {
    const ids = parseScope(scope) || [];
    if (!ids.includes(start)) start = null;
  }
  // "Hide details" (null = follow the tree's default); co-owners always see everything
  let hide = body.hide === undefined && old ? old.hide || null : body.hide === null || body.hide === undefined ? null : cleanHide(body.hide);
  if (hide === undefined) throw new HttpError(400, "hide");
  if (role === "owner") hide = null;
  return { role, person, label, start, scope, hide };
}

async function addMember(request, env, ctx, url) {
  const body = await readJson(request, url);
  const f = await memberFields(env, ctx, body, null);
  if (f.role === "owner" && !ctx.primary) return json({ error: "Only the tree's main owner can add co-owners." }, 403);
  if (!(await treePlus(env, ctx.tree))) {
    if (f.role === "owner") return plusNeeded("coowners", "Co-owners are part of Family Remnants Plus.");
    const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE tree_id = ? AND removed_at IS NULL").bind(ctx.tree).first();
    if (c && c.n >= FREE_INVITES) return plusNeeded("invites", "You've invited " + FREE_INVITES + " relatives, the most on the free plan. Plus lets you invite more.");
  }
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE tree_id = ? AND removed_at IS NULL").bind(ctx.tree).first();
  if (n && n.n >= MEMBERS_PER_TREE) return json({ error: "too_many" }, 400);
  const ex = f.role === "owner" ? { exp: null } : readExpiry(body);
  if (ex.bad) return json({ error: "expiry" }, 400);
  const id = newKey().slice(0, 20), key = newKey();
  await env.DB.prepare("INSERT INTO members (id, tree_id, invite, label, role, person, start, scope, hide, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, ctx.tree, key, f.label || null, f.role, f.person, f.start, f.scope, f.hide, now(), ex.exp).run();
  return json({ ok: true, id, url: url.origin + "/i/" + key });
}

async function changeMember(request, env, ctx, url, id) {
  const body = await readJson(request, url);
  const old = await env.DB.prepare("SELECT role, person, label, start, scope, hide FROM members WHERE id = ? AND tree_id = ? AND removed_at IS NULL").bind(id, ctx.tree).first();
  if (!old) return json({ error: "not_found" }, 404);
  const f = await memberFields(env, ctx, body, old);
  if ((old.role === "owner" || f.role === "owner") && !ctx.primary) return json({ error: "Only the tree's main owner can change co-owners." }, 403);
  if (f.role === "owner" && old.role !== "owner" && !(await treePlus(env, ctx.tree))) return plusNeeded("coowners", "Co-owners are part of Family Remnants Plus.");
  // making someone a co-owner works only for an account that already joined (a link alone could be passed on)
  if (f.role === "owner" && old.role !== "owner") {
    const j = await env.DB.prepare("SELECT user_id FROM members WHERE id = ? AND tree_id = ?").bind(id, ctx.tree).first();
    if (!j || !j.user_id) return json({ error: "They need to add the tree to their account first. Or send them a new co-owner invite." }, 400);
    if (body.newLink) return json({ error: "Co-owners don't use invite links." }, 400);
    body.stopLink = true;
  }
  if (old.role === "owner" && body.newLink) return json({ error: "Co-owners don't use invite links." }, 400);
  // newLink: a fresh invite link (the old one stops working at once). stopLink: no link at all
  // (an account they added it to keeps its access until the owner presses Remove)
  // setExpiry: change when the invite link stops working (null = never); a new link takes the expiry sent with it
  let exSql = "", exArg = [];
  if (body.setExpiry || body.newLink) {
    const e = readExpiry(body);
    if (e.bad) return json({ error: "expiry" }, 400);
    if (body.setExpiry || body.expiresIn !== undefined || body.expiresAt !== undefined) { exSql = ", expires_at = ?"; exArg = [e.exp]; }
  }
  const link = body.newLink ? ", invite = ?, used_at = NULL" : body.stopLink ? ", invite = NULL" : "";
  await env.DB.prepare("UPDATE members SET role = ?, person = ?, label = ?, start = ?, scope = ?, hide = ?" + link + exSql + " WHERE id = ? AND tree_id = ?")
    .bind(...[f.role, f.person, f.label || null, f.start, f.scope, f.hide].concat(body.newLink ? [newKey()] : [], exArg, [id, ctx.tree])).run();
  return json({ ok: true, ...(exSql ? { expires: exArg[0] } : {}) });
}

async function removeMember(request, env, ctx, url, id) {
  await readJson(request, url).catch(() => ({}));
  const old = await env.DB.prepare("SELECT role FROM members WHERE id = ? AND tree_id = ? AND removed_at IS NULL").bind(id, ctx.tree).first();
  if (old && old.role === "owner" && !ctx.primary) return json({ error: "Only the tree's main owner can remove co-owners." }, 403);
  await env.DB.prepare("UPDATE members SET removed_at = ?, invite = NULL WHERE id = ? AND tree_id = ? AND removed_at IS NULL").bind(now(), id, ctx.tree).run();
  return json({ ok: true });
}

async function leaveTree(request, env, url, user) {
  if (!user) return json({ error: "login" }, 401);
  const { tree } = await readJson(request, url);
  await env.DB.prepare("UPDATE members SET removed_at = ?, invite = NULL WHERE tree_id = ? AND user_id = ? AND removed_at IS NULL").bind(now(), String(tree || ""), user.id).run();
  return json({ ok: true });
}

async function findInvite(env, key) {
  if (!key || key.length < 16 || !/^[A-Za-z0-9_-]+$/.test(key)) return null;
  const r = await env.DB.prepare("SELECT m.id, m.tree_id, m.role, m.person, m.start, m.scope, m.hide, m.label, m.user_id, m.used_at, m.expires_at, t.data, t.owner_id, t.deleted_at FROM members m JOIN trees t ON t.id = m.tree_id WHERE m.invite = ? AND m.removed_at IS NULL").bind(key).first();
  return r && !r.deleted_at ? r : null;
}

// ---- co-owners and handing a tree over ----------------------------------
// A co-owner invite (role "owner") asks for an account and a clear yes before it does anything, and then is used up.
async function coOwnerInvitePage(env, url, user, inv, key) {
  const title = shownTitle(inv.tree_id, inv.data);
  if (!user) {
    const next = encodeURIComponent("/i/" + key);
    return shell("Co-owner invite", `<h1>You're invited to co-own a family tree</h1><p class="sub">${escHtml(title)}</p><p class="sub">A co-owner can change everything in the tree and invite other relatives. You need an account for this. Log in or create one, then say yes.</p><p style="text-align:center;display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn pri" href="/login?next=${next}">Log in</a> <a class="btn" href="/signup?next=${next}">Create an account</a></p>`, "", false, 200, true);
  }
  if (user.id === inv.owner_id || user.id === inv.user_id) return redirect("/t/" + inv.tree_id);
  if (needsCode(user)) return toRecovery(url);
  const owner = inv.owner_id ? await env.DB.prepare("SELECT name, email FROM users WHERE id = ?").bind(inv.owner_id).first() : null;
  const from = owner ? owner.name || owner.email.split("@")[0] : "The owner";
  const body = `<h1>Become a co-owner?</h1>
<p class="sub">${escHtml(from)} invited you to co-own ${escHtml(title)}.</p>
<div class="warn" role="note" style="border-color:var(--line);background:var(--paper)"><b style="color:var(--ink)">As a co-owner you can</b>change anything in the tree, make and turn off share links, and invite or remove relatives. Only the main owner can delete the tree, hand it over, or change co-owners.</div>
<p class="codefor"><span>Signed in as ${escHtml(user.email)}</span> · <a href="/account">Not you?</a></p>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="button" id="yes">Yes, make me a co-owner</button>
<p class="alt"><a href="/account">Not now</a></p>`;
  const script = `${POST_JSON}
document.getElementById("yes").onclick=async e=>{e.target.disabled=true;try{const j=await post(${JSON.stringify("/i/" + key + "/accept")},{});location.href=j.url}catch(x){document.getElementById("err").textContent=x.message==="used"?"This invite has already been used. Ask for a new one.":x.message;e.target.disabled=false}};`;
  return shell("Become a co-owner", body, script, false, 200, true);
}

const HAND_DAYS = 14; // a handover waits this long for an answer
const handCutoff = () => new Date(Date.now() - HAND_DAYS * 864e5).toISOString();

// for the tree page: this account has been offered this tree
async function handoverFor(env, tree, user) {
  const t = await env.DB.prepare("SELECT t.data, t.hand_at, u.name, u.email FROM trees t LEFT JOIN users u ON u.id = t.owner_id WHERE t.id = ? AND t.hand_to = ? AND t.deleted_at IS NULL").bind(tree, user.id).first();
  if (!t || !(t.hand_at > handCutoff())) return {};
  return { handover: { tree, title: shownTitle(tree, t.data), from: t.name || (t.email || "").split("@")[0] || "The owner" } };
}

// the main owner offers the tree to someone who already has an account in it (a co-owner or a relative who joined).
// Asks for the password again (and the app code when 2 Factor Authentication is on); nothing changes until they accept.
async function offerHandover(request, env, ctx, url, user) {
  const body = await readJson(request, url);
  if (!(await treePlus(env, ctx.tree))) return plusNeeded("coowners", "Handing a tree over is part of Family Remnants Plus.");
  if (await tooMany(env, "ho:u:" + user.id, 5)) return json({ error: "Too many tries. Wait an hour and try again." }, 429);
  const m = await env.DB.prepare("SELECT user_id FROM members WHERE id = ? AND tree_id = ? AND removed_at IS NULL AND joined_at IS NOT NULL AND user_id IS NOT NULL").bind(String(body.to || ""), ctx.tree).first();
  if (!m || m.user_id === user.id) return json({ error: "Pick someone who has added this tree to their account." }, 400);
  const u = await env.DB.prepare("SELECT pass, totp, totp_on, totp_step, recovery FROM users WHERE id = ?").bind(user.id).first();
  if (!(await checkPassword(String(body.password || ""), u.pass))) { await failed(env, "ho:u:" + user.id, 60); return json({ error: "That password isn't right." }, 401); }
  if (u.totp_on) {
    const typed = String(body.code || "");
    const how = /^\s*\d{3}\s?\d{3}\s*$/.test(typed) ? await secondFactor(env, { ...u, id: user.id }, typed) : "";
    if (how !== "app") { await failed(env, "ho:u:" + user.id, 60); return json({ error: "That code isn't right. Type the newest code from your authenticator app." }, 401); }
  }
  const res = await env.DB.prepare("UPDATE trees SET hand_to = ?, hand_at = ?, hand_keep = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").bind(m.user_id, now(), body.keep === false ? 0 : 1, ctx.tree, user.id).run();
  if (!res.meta || res.meta.changes !== 1) return json({ error: "not_owner" }, 403);
  return json({ ok: true });
}

async function cancelHandover(request, env, ctx, url) {
  await readJson(request, url).catch(() => ({}));
  await env.DB.prepare("UPDATE trees SET hand_to = NULL, hand_at = NULL, hand_keep = NULL WHERE id = ?").bind(ctx.tree).run();
  return json({ ok: true });
}

async function acceptHandover(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const id = String(body.tree || "");
  const t = await env.DB.prepare("SELECT owner_id, hand_at, hand_keep FROM trees WHERE id = ? AND hand_to = ? AND deleted_at IS NULL").bind(id, user.id).first();
  if (!t || !(t.hand_at > handCutoff())) return json({ error: "This handover has been cancelled or has run out." }, 404);
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM trees WHERE owner_id = ? AND deleted_at IS NULL").bind(user.id).first();
  if (count.n >= 50) return json({ error: "You already have 50 trees. Delete one first, then accept." }, 400);
  // only if nothing changed in the meantime (same old owner, still offered to this account)
  const res = await env.DB.prepare("UPDATE trees SET owner_id = ?, hand_to = NULL, hand_at = NULL, hand_keep = NULL, pass_lock = NULL, pass_kind = NULL WHERE id = ? AND hand_to = ? AND owner_id IS ?").bind(user.id, id, user.id, t.owner_id).run();
  if (!res.meta || res.meta.changes !== 1) return json({ error: "This handover has been cancelled or has run out." }, 409);
  const tt = now(), steps = [
    // the new owner no longer needs an invite to their own tree; the old owner stays on as a co-owner if they chose to
    env.DB.prepare("UPDATE members SET removed_at = ?, invite = NULL WHERE tree_id = ? AND (user_id = ? OR user_id = ?) AND removed_at IS NULL").bind(tt, id, user.id, t.owner_id || ""),
  ];
  if (t.hand_keep && t.owner_id) {
    const old = await env.DB.prepare("SELECT name, email FROM users WHERE id = ?").bind(t.owner_id).first();
    steps.push(env.DB.prepare("INSERT INTO members (id, tree_id, user_id, label, role, created_at, joined_at) VALUES (?, ?, ?, ?, 'owner', ?, ?)").bind(newKey().slice(0, 20), id, t.owner_id, old ? cleanName(old.name || old.email.split("@")[0]) || null : null, tt, tt));
  }
  await env.DB.batch(steps);
  return json({ ok: true, url: "/t/" + id });
}

async function declineHandover(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  await env.DB.prepare("UPDATE trees SET hand_to = NULL, hand_at = NULL, hand_keep = NULL WHERE id = ? AND hand_to = ?").bind(String(body.tree || ""), user.id).run();
  return json({ ok: true });
}

// the name the owner typed for them, or else the tree person an "own details" invite is for
function inviteName(inv) {
  const typed = cleanName(inv.label || "");
  if (typed) return typed;
  if (inv.role !== "own" || !inv.person) return "";
  const d = safeJson(inv.data), p = d && Array.isArray(d.people) ? d.people.find((q) => q && q.id === inv.person) : null;
  return p && !p.u && p.n ? cleanName(p.n) : "";
}

async function acceptInvite(request, env, url, user, key) {
  await readJson(request, url);
  if (!user) return json({ error: "login" }, 401);
  const inv = await findInvite(env, key);
  if (!inv) return json({ error: "used" }, 404);
  if (user.id === inv.owner_id) return json({ ok: true, url: "/t/" + inv.tree_id });
  if (inv.role !== "owner" && linkExpired(inv) && inv.user_id !== user.id) return json({ error: "gone" }, 404);
  const t = now();
  // the link keeps working after this (it still opens the tree for whoever has it); the account gets it in My trees.
  // A co-owner invite is the exception: it is used up here, so nobody else can ever use it
  const res = await env.DB.prepare("UPDATE members SET user_id = ?, joined_at = COALESCE(joined_at, ?)" + (inv.role === "owner" ? ", invite = NULL" : "") + " WHERE id = ? AND (user_id IS NULL OR user_id = ?) AND removed_at IS NULL").bind(user.id, t, inv.id, user.id).run();
  if (res.meta.changes !== 1) return json({ error: "used" }, 409);
  // one membership per person per tree: the newest invite's role wins
  await env.DB.prepare("UPDATE members SET removed_at = ? WHERE tree_id = ? AND user_id = ? AND id != ? AND removed_at IS NULL").bind(t, inv.tree_id, user.id, inv.id).run();
  return json({ ok: true, url: "/t/" + inv.tree_id });
}

// ---- poster artwork (site owner only) ------------------------------------
// Paints background artwork for the fine-art wall posters with an image model on Workers AI (FLUX.2 klein). Names and
// lines are laid over it in the poster code, so the model never writes text. Capped well inside the free daily
// allowance (10,000 neurons): klein 4B costs about 26 neurons per 512 px output tile, 9B about 1,364 for the first
// megapixel and 182 for each one after. Each picture is kept in R2 under art/ so it can be fetched again for free.
const ART_DAILY_NEURONS = 6000;
const ART_MODELS = { "klein-4b": "@cf/black-forest-labs/flux-2-klein-4b", "klein-9b": "@cf/black-forest-labs/flux-2-klein-9b" };
function artCost(model, w, h) {
  if (model === "klein-9b") { const mp = (w * h) / (1024 * 1024); return Math.ceil(1364 + Math.max(0, mp - 1) * 182); }
  return Math.ceil(Math.ceil(w / 512) * Math.ceil(h / 512) * 26.05);
}
async function makeArt(request, env, url, user) {
  if (!(await isAdmin(env, user))) return json({ error: "Only the site's owner can do this." }, 403);
  if (!env.AI) return json({ error: "off" }, 503);
  const body = await readJson(request, url);
  const prompt = String(body.prompt || "").trim().slice(0, 2000);
  const model = ART_MODELS[body.model] ? body.model : "klein-4b";
  const w = Math.max(256, Math.min(1920, Math.round(+body.width || 1024) & ~15)), h = Math.max(256, Math.min(1920, Math.round(+body.height || 1024) & ~15));
  if (!prompt) return json({ error: "prompt" }, 400);
  // optional guide picture (data: URL) the painting must follow, e.g. the family tree's own branch layout
  let guide = null;
  if (body.guide) {
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.guide));
    if (!m || m[2].length > 3000000) return json({ error: "guide" }, 400);
    guide = new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
  }
  // a guide picture is read as input tiles too (counted like a 1-megapixel image, to be safe)
  const cost = artCost(model, w, h) + (guide ? (model === "klein-9b" ? 182 : 105) : 0), day = now().slice(0, 10), k = "art:" + day;
  const row = await env.DB.prepare("SELECT count FROM attempts WHERE key = ?").bind(k).first();
  if (row && row.count + cost > ART_DAILY_NEURONS) return json({ error: "limit", used: row.count, cap: ART_DAILY_NEURONS }, 429);
  await env.DB.prepare("INSERT INTO attempts (key, count, reset_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET count = count + ?")
    .bind(k, cost, day + "T23:59:59.999Z", cost).run();
  const form = new FormData();
  form.append("prompt", prompt); form.append("width", String(w)); form.append("height", String(h));
  if (Number.isFinite(+body.seed)) form.append("seed", String(Math.floor(+body.seed)));
  if (Number.isFinite(+body.guidance)) form.append("guidance", String(+body.guidance));
  if (guide) form.append("input_image_0", guide, "guide." + guide.type.slice(6));
  const fr = new Response(form);
  let out;
  try { out = await env.AI.run(ART_MODELS[model], { multipart: { body: fr.body, contentType: fr.headers.get("content-type") } }); }
  catch (e) { return json({ error: "model", detail: String(e && e.message || e).slice(0, 300) }, 502); }
  let bytes = null;
  if (out instanceof ReadableStream) bytes = await new Response(out).arrayBuffer();
  else if (out && out.image) bytes = Uint8Array.from(atob(out.image), (c) => c.charCodeAt(0)).buffer;
  if (!bytes || bytes.byteLength < 500) return json({ error: "empty" }, 502);
  const b = new Uint8Array(bytes), type = b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : "image/webp";
  const key = "art/" + day + "/" + newKey() + (type === "image/png" ? ".png" : type === "image/jpeg" ? ".jpg" : ".webp");
  if (env.FILES) await env.FILES.put(key, bytes, { httpMetadata: { contentType: type }, customMetadata: { prompt: prompt.slice(0, 1000), model, size: w + "x" + h } });
  return new Response(bytes, { headers: { ...privateHeaders(type), "x-art-key": key, "x-art-cost": String(cost) } });
}
async function getArt(env, user, key) {
  if (!(await isAdmin(env, user))) return json({ error: "Only the site's owner can do this." }, 403);
  if (!/^\d{4}-\d\d-\d\d\/[\w-]+\.(png|jpg|webp)$/.test(key) || !env.FILES) return json({ error: "key" }, 400);
  const o = await env.FILES.get("art/" + key);
  if (!o) return json({ error: "gone" }, 404);
  return new Response(o.body, { headers: privateHeaders(o.httpMetadata && o.httpMetadata.contentType || "image/png") });
}

// ---- helpers ------------------------------------------------------------

// Kids view "Read aloud" in English: a natural Deepgram Aura 2 voice through Workers AI. Stays inside Cloudflare's free
// daily allowance (10,000 neurons; Aura 2 is about 2,727 per 1,000 characters), so it is capped at 3,500 new characters
// a day. Clips are kept in R2, so reading the same text again costs nothing. Over the cap the page uses the device voice.
const SPEAK_DAILY_CHARS = 3500, SPEAK_MAX = 450, SPEAK_VOICE = "draco";
async function speak(request, env, ctx, url) {
  if (!env.AI) return json({ error: "off" }, 503);
  const body = await readJson(request, url);
  const text = String((body && body.text) || "").replace(/\s+/g, " ").trim();
  if (!text || text.length > SPEAK_MAX) return json({ error: "text" }, 400);
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SPEAK_VOICE + "|" + text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const key = "tts/aura2-" + SPEAK_VOICE + "/" + hash + ".mp3";
  const audio = (data) => new Response(data, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" } });
  const hit = env.FILES ? await env.FILES.get(key) : null;
  if (hit) return audio(hit.body);
  const day = now().slice(0, 10), k = "tts:" + day, reset = day + "T23:59:59.999Z";
  const row = await env.DB.prepare("SELECT count FROM attempts WHERE key = ?").bind(k).first();
  if (row && row.count + text.length > SPEAK_DAILY_CHARS) return json({ error: "limit" }, 429);
  await env.DB.prepare("INSERT INTO attempts (key, count, reset_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET count = count + ?")
    .bind(k, text.length, reset, text.length).run();
  let out;
  try { out = await env.AI.run("@cf/deepgram/aura-2-en", { text, speaker: SPEAK_VOICE, encoding: "mp3" }); } catch (e) { return json({ error: "tts" }, 502); }
  const bytes = out instanceof ReadableStream ? await new Response(out).arrayBuffer() : out && out.audio ? Uint8Array.from(atob(out.audio), (c) => c.charCodeAt(0)).buffer : null;
  if (!bytes || bytes.byteLength < 200) return json({ error: "tts" }, 502);
  if (env.FILES) await env.FILES.put(key, bytes, { httpMetadata: { contentType: "audio/mpeg" } });
  return audio(bytes);
}

// ---- app installers (/download) ----
// The release build (.github/workflows/offline-apps.yml) PUTs each installer to /api/app/release. It proves who it is with
// GitHub's own sign-in token for the run (OIDC: signed by GitHub, names this repository and branch), so no password is
// stored anywhere. Files live in R2 under apps/, with apps/latest.json listing the newest of each kind.
const APP_KINDS = { windows: /^Family-Remnants-Windows-recommended-v1\.0\.(\d+)\.exe$/, msi: /^Family-Remnants-Windows-MSI-v1\.0\.(\d+)\.msi$/, android: /^Family-Remnants-Android-v1\.0\.(\d+)\.apk$/, mac: /^Family-Remnants-Mac-v1\.0\.(\d+)\.dmg$/ };
const APP_REPO = "rboy192/family-remnants";
let JWKS = null;
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function githubRunOk(token) {
  const [h, p, sig] = String(token).split(".");
  if (!sig) return false;
  const head = JSON.parse(new TextDecoder().decode(b64u(h))), claims = JSON.parse(new TextDecoder().decode(b64u(p)));
  if (head.alg !== "RS256" || claims.iss !== "https://token.actions.githubusercontent.com" || claims.aud !== "https://familyremnants.com") return false;
  if (claims.exp * 1000 < Date.now() || String(claims.repository).toLowerCase() !== APP_REPO || claims.ref !== "refs/heads/main") return false;
  if (!JWKS || !JWKS.keys.some((k) => k.kid === head.kid)) JWKS = await (await fetch("https://token.actions.githubusercontent.com/.well-known/jwks")).json();
  const jwk = JWKS.keys.find((k) => k.kid === head.kid);
  if (!jwk) return false;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(sig), new TextEncoder().encode(h + "." + p));
}
async function appLatest(env) {
  const o = env.FILES ? await env.FILES.get("apps/latest.json") : null;
  try { return o ? await o.json() : {}; } catch (e) { return {}; }
}
async function uploadRelease(request, env, url) {
  if (!env.FILES) return json({ error: "no_storage" }, 501);
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") || "");
  let ok = false;
  try { ok = !!bearer && (await githubRunOk(bearer[1])); } catch (e) { ok = false; }
  if (!ok) return json({ error: "forbidden" }, 403);
  const name = url.searchParams.get("name") || "";
  if (name === "app-version.json") {   // the "newest build" note the apps check: kept in R2 so a new build reaches the apps without waiting for a website deploy
    let v = null; try { v = JSON.parse(await request.text()); } catch (e) { v = null; }
    if (!v || !Number(v.build) || !/^https:\/\//.test(v.url || "")) return json({ error: "version" }, 400);
    const cur = await env.FILES.get("apps/version.json"); let have = 0; try { have = cur ? Number((await cur.json()).build) || 0 : 0; } catch (e) { have = 0; }
    if (have > Number(v.build)) return json({ ok: true, skipped: "a newer build is already here" });
    await env.FILES.put("apps/version.json", JSON.stringify(v), { httpMetadata: { contentType: "application/json" } });
    return json({ ok: true, build: Number(v.build) });
  }
  const kind = Object.keys(APP_KINDS).find((k) => APP_KINDS[k].test(name));
  if (!kind || !request.body) return json({ error: "name" }, 400);
  const build = Number(APP_KINDS[kind].exec(name)[1]);
  const latest = await appLatest(env);
  if (latest[kind] && latest[kind].build > build) return json({ ok: true, skipped: "a newer build is already here" });
  // the build sends the file's SHA-256: R2 checks the upload against it, and the apps check their download against it
  const sha = String(url.searchParams.get("sha256") || "").toLowerCase();
  const hasSha = /^[0-9a-f]{64}$/.test(sha);
  const obj = await env.FILES.put("apps/" + name, request.body, hasSha ? { sha256: sha, httpMetadata: { contentType: "application/octet-stream" } } : { httpMetadata: { contentType: "application/octet-stream" } });
  const old = latest[kind];
  latest[kind] = { name, build, size: obj.size, at: new Date().toISOString() };
  if (hasSha) latest[kind].sha256 = sha;
  await env.FILES.put("apps/latest.json", JSON.stringify(latest), { httpMetadata: { contentType: "application/json" } });
  if (old && old.name !== name) await env.FILES.delete("apps/" + old.name);
  return json({ ok: true, name, size: obj.size });
}
async function appVersion(request, env) {
  const site = await env.ASSETS.fetch(request);
  let best = null;
  try { const o = env.FILES ? await env.FILES.get("apps/version.json") : null; best = o ? await o.json() : null; } catch (e) { best = null; }
  if (best) { try { const j = await site.clone().json(); if (Number(j.build) >= Number(best.build)) best = null; } catch (e) { /* keep the R2 copy */ } }
  if (!best) return site;
  return json(best, 200, { "cache-control": "no-store", "access-control-allow-origin": "*" });
}
// /download/windows, /download/msi, /download/android, /download/mac send the newest file; /download/latest.json lists them
async function downloadFile(request, env, what) {
  if (!env.FILES) return new Response("Not found", { status: 404 });
  const latest = await appLatest(env);
  if (what === "latest.json") return json(latest, 200, { "cache-control": "public, max-age=60", "access-control-allow-origin": "*" });
  const item = latest[what];
  const obj = item && (await env.FILES.get("apps/" + item.name));
  if (!obj) return Response.redirect(new URL("/download", request.url).toString() + "#soon", 302);
  return new Response(request.method === "HEAD" ? null : obj.body, { headers: {
    "content-type": "application/octet-stream", "content-length": String(obj.size),
    "content-disposition": 'attachment; filename="' + item.name + '"', "cache-control": "no-cache", "x-content-type-options": "nosniff",
  } });
}

function json(obj, status = 200, extra = {}) {
  const h = new Headers(privateHeaders("application/json"));
  for (const [k, v] of Object.entries(extra)) { if (Array.isArray(v)) v.forEach((x) => h.append(k, x)); else h.set(k, v); }
  return new Response(JSON.stringify(obj), { status, headers: h });
}

function privateHeaders(type) {
  return {
    "content-type": type,
    "cache-control": "private, no-store",
    "x-robots-tag": "noindex, nofollow",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
  };
}

const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---- edit links: who is editing ----------------------------------------
// The name lives in a cookie for this link only. It has no expiry, so closing
// the browser asks again (the last name is filled in, one tap to carry on).

const NAME_COOKIE = "fr_name";

function needsName(ctx) { return ctx.mode === "edit" && ctx.by === "edit link"; }

function cleanName(v) { return String(v || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60); }

function guestName(request, ctx) {
  if (!needsName(ctx)) return "";
  const raw = cookie(request, NAME_COOKIE);
  if (!raw) return "";
  try { const n = cleanName(decodeURIComponent(raw)); return n.length >= 2 ? n : ""; } catch (e) { return ""; }
}

function namePage(ctx, url) {
  const body = `
<h1>What's your name?</h1>
<p class="sub">You've been invited to edit this family tree. Your name is saved next to every change you make, so everyone knows who added what.</p>
<form id="f" novalidate>
<label>Your name<input type="text" name="name" autocomplete="name" maxlength="60" required></label>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">Open the tree</button>
</form>
<p class="alt">Have an account? <a href="/login?next=${escHtml(encodeURIComponent(url.pathname))}">Log in</a> instead.</p>`;
  const script = `const f=document.getElementById("f"),i=f.name,err=document.getElementById("err");
try{i.value=localStorage.getItem("family-archive-name")||""}catch(e){}
i.focus();if(i.value)i.select();
f.addEventListener("submit",e=>{e.preventDefault();const v=i.value.replace(/[<>]/g,"").replace(/\\s+/g," ").trim().slice(0,60);
if(v.length<2){err.textContent="Type your name so the family knows who made each change.";i.focus();return}
try{localStorage.setItem("family-archive-name",v)}catch(x){}
document.cookie=${JSON.stringify(NAME_COOKIE)}+"="+encodeURIComponent(v)+"; Path="+${JSON.stringify(ctx.base).replace(/</g, "\u003c")}+"; Secure; SameSite=Lax";
location.reload()});`;
  return shell("Your name", body, script);
}

// ---- account pages ------------------------------------------------------

const PAGE_CSS = `
/* quick cross-fade when switching light/dark or themes: only while html.thfade is set or a view transition runs */
::view-transition-old(root),::view-transition-new(root){animation-duration:.25s;animation-timing-function:ease}
html.thfade,html.thfade *,html.thfade *::before,html.thfade *::after{transition:background-color .25s ease,color .25s ease,border-color .25s ease,outline-color .25s ease,fill .25s ease,stroke .25s ease,box-shadow .25s ease!important}
:root{color-scheme:light;--bg:#f6f7f8;--card:#ffffff;--paper:#f7f4ec;--ink:#1f2328;--muted:#5b636e;--line:#e4e7eb;--frame:#b9ab8e;--fern:#2f5a46;--fern-ink:#fff;--gold:#b98a3e;--field:#fff;--err:#b3261e;--hover:#eef0f2}
@media (prefers-color-scheme:dark){:root:not(.th-light){color-scheme:dark;--bg:#131622;--card:#1c202e;--paper:#151824;--ink:#e4dfd5;--muted:#9a9dac;--line:#2b2f3d;--frame:#555043;--fern:#d8bf94;--fern-ink:#151824;--gold:#dba764;--field:#151824;--err:#f2b8b5;--hover:#262a38}}
:root.th-dark{color-scheme:dark;--bg:#131622;--card:#1c202e;--paper:#151824;--ink:#e4dfd5;--muted:#9a9dac;--line:#2b2f3d;--frame:#555043;--fern:#d8bf94;--fern-ink:#151824;--gold:#dba764;--field:#151824;--err:#f2b8b5;--hover:#262a38}
html.uiz main.card,html.uiz .theme{zoom:var(--uiz)}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;padding:24px}
.card{position:relative;max-width:440px;width:100%;background:var(--card);border:1px solid var(--frame);border-radius:8px;padding:36px 32px;box-shadow:0 0 0 6px var(--paper),0 0 0 7px color-mix(in srgb,var(--frame) 55%,transparent)}
.theme{position:fixed;top:16px;right:16px;width:40px;height:40px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);display:flex;align-items:center;justify-content:center;cursor:pointer}
.theme:hover{background:var(--hover)}
.theme svg{width:18px;height:18px}
.wide{max-width:640px}
.mark{width:64px;height:64px;display:block;margin:0 auto 4px}
.auth .mark{width:128px;height:128px;margin-bottom:8px}
@media (max-width:480px){.auth .mark{width:104px;height:104px}}
h1{font:600 1.7rem/1.2 "Source Serif 4",Georgia,serif;margin:10px 0 8px;text-align:center}
.sub{color:var(--muted);margin:0 0 22px;text-align:center}
label{display:block;font-weight:600;font-size:.9rem;margin:0 0 14px}
input{display:block;width:100%;margin-top:6px;height:44px;padding:0 12px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);font:16px Inter,system-ui,sans-serif}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.btn{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 20px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:600 15px Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer}
.pri{background:var(--fern);border-color:var(--fern);color:var(--fern-ink)}
.full{width:100%}
.err{color:var(--err);font-size:.9rem;min-height:1.4em;margin:0 0 10px}
.err .linkish,.alt .linkish{background:none;border:0;padding:0;font:inherit;color:var(--fern);text-decoration:underline;cursor:pointer}
.alt{margin:18px 0 0;text-align:center;color:var(--muted);font-size:.92rem}
.alt a,.top a{color:var(--fern)}
.alt a.dangerlink{color:var(--err)}.pkor{display:flex;align-items:center;gap:10px;margin:14px 0;color:var(--muted);font-size:.85rem}.pkor::before,.pkor::after{content:"";flex:1;border-top:1px solid var(--line)}.pkor[hidden],#pkLogin[hidden]{display:none}ul.gone{margin:6px 0 18px;padding-left:20px;line-height:1.55;font-size:.95rem}ul.gone li{margin:0 0 6px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:.9rem;color:var(--muted);margin:0 0 18px}
.top button{background:none;border:0;color:var(--fern);font:inherit;text-decoration:underline;cursor:pointer;padding:0}
ul.trees{list-style:none;margin:0 0 22px;padding:0;border-top:1px solid var(--line)}
ul.trees li{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 2px;border-bottom:1px solid var(--line)}
ul.trees b{font:600 1.1rem "Source Serif 4",Georgia,serif;display:block}
ul.trees small{color:var(--muted)}ul.trees small span{display:block;white-space:nowrap}
ul.trees li>div{flex:1;min-width:0}
ul.trees .acts{display:flex;gap:8px;flex:none}
.btn.ghost{border-color:transparent;background:none;color:var(--fern)}
.btn.ghost:hover{background:var(--hover)}
.btn.danger{color:var(--err)}.btn.danger.solid{background:var(--err);border-color:var(--err);color:#fff}.btn.danger.solid:disabled{opacity:.45;cursor:not-allowed}
.delf{border:1px dashed var(--err);border-radius:8px;padding:12px 14px;margin:8px 0 12px;background:color-mix(in srgb,var(--err) 6%,transparent)}.delf p{margin:0 0 10px;font-size:.9rem;color:var(--muted)}.delf p b{color:var(--ink)}.delf .ren{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.delf .ren input{flex:1 1 100%;margin:0 0 4px}
.binh{font:600 1.15rem "Source Serif 4",Georgia,serif;margin:28px 0 4px}ul.trees.bin b{color:var(--muted)}
@media(max-width:560px){ul.trees li{flex-wrap:wrap}ul.trees .acts{width:100%;justify-content:flex-end}}
form.ren{display:flex;gap:6px;align-items:center;margin:0 0 2px}form.ren input{margin:0;height:38px;font:600 1.05rem "Source Serif 4",Georgia,serif}form.ren .btn{height:38px;padding:0 12px;font-size:14px}
.empty{color:var(--muted);text-align:center;margin:0 0 22px}
.namef{display:flex;gap:10px;align-items:flex-end;margin:0 0 22px}.namef label{flex:1;margin:0}
.btn:hover{background:var(--hover)}.pri:hover{background:var(--fern);filter:brightness(1.08)}
.btn:disabled{opacity:.5;cursor:not-allowed}.pri:disabled:hover{filter:none}
/* show / hide password eye */
.pw{position:relative;display:block;margin-top:6px}.pw input{margin-top:0;padding-right:46px}
.eye{position:absolute;top:50%;right:4px;transform:translateY(-50%);width:36px;height:36px;display:flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:none;color:var(--muted);cursor:pointer;padding:0}
.eye:hover{background:var(--hover);color:var(--ink)}.eye svg{width:20px;height:20px}
/* recovery codes */
.forgot{display:block;width:max-content;margin:-6px 0 14px auto;font-size:.88rem;color:var(--fern)}
.code{font:600 1.3rem/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.05em;text-align:center;padding:16px 10px;border:1px dashed var(--frame);border-radius:8px;background:var(--paper);margin:0 0 6px;word-break:break-word;user-select:all}
.codefor{text-align:center;color:var(--muted);font-size:.88rem;margin:0 0 14px;overflow-wrap:anywhere}
.codeacts{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:0 0 18px}.codeacts .btn{height:40px;padding:0 16px;font-size:14px;gap:6px}.codeacts svg{width:16px;height:16px}
.warn{border:1px solid color-mix(in srgb,var(--err) 40%,var(--line));background:color-mix(in srgb,var(--err) 7%,transparent);border-radius:8px;padding:12px 14px;margin:0 0 16px;font-size:.92rem;line-height:1.5}.warn b{color:var(--err);display:block;margin-bottom:4px}
label.check{display:flex;gap:10px;align-items:flex-start;font-weight:500;font-size:.95rem;margin:0 0 14px;cursor:pointer}label.check input{width:20px;height:20px;margin:2px 0 0;flex:none;accent-color:var(--fern)}
input.codein{font:600 1.05rem ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.05em;text-transform:uppercase}
.rlink{display:flex;gap:6px;margin:8px 0 4px}.rlink input{margin:0;height:38px;font-size:14px}.rlink .btn{height:38px;padding:0 12px;font-size:14px}
.rnote{font-size:.85rem;color:var(--muted);margin:0 0 6px}
.filter{margin:0 0 6px}
/* 2 Factor Authentication */
ol.steps{margin:0 0 18px;padding-left:1.3em;line-height:1.55}ol.steps li{margin:0 0 6px}
.stepn{font-weight:600;margin:6px 0 10px}
.qr{width:216px;height:216px;margin:0 auto 12px;padding:0;background:#fff;border-radius:8px;border:1px solid var(--line)}.qr svg{width:100%;height:100%;display:block}
details.key{margin:0 0 18px}details.key summary{cursor:pointer;color:var(--fern);font-size:.92rem;text-align:center;list-style:none}details.key summary::-webkit-details-marker{display:none}details.key .code{margin-top:10px;font-size:1.05rem}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media print{body{background:#fff;color:#000;display:block;padding:0}.theme,.codeacts,label.check,#cGo,#cErr,.alt,.mark{display:none!important}.card{box-shadow:none;border:0;max-width:none}.code{border:2px dashed #000;background:#fff;color:#000}.warn{border:1px solid #000;background:#fff}.warn b{color:#000}}
/* chosen light and dark themes, set on the tree page (Settings > Themes) */
:root.pd-forest.th-dark{color-scheme:dark;--bg:#121a15;--card:#17201a;--paper:#111913;--ink:#e5e9e1;--muted:#95a298;--line:#25302a;--frame:#56604a;--fern:#8cc29f;--fern-ink:#0d1a12;--gold:#c9b07a;--field:#111913;--hover:#18231c}
@media (prefers-color-scheme:dark){:root.pd-forest:not(.th-light){color-scheme:dark;--bg:#121a15;--card:#17201a;--paper:#111913;--ink:#e5e9e1;--muted:#95a298;--line:#25302a;--frame:#56604a;--fern:#8cc29f;--fern-ink:#0d1a12;--gold:#c9b07a;--field:#111913;--hover:#18231c}}
:root.pd-walnut.th-dark{color-scheme:dark;--bg:#1b1511;--card:#221a15;--paper:#19130f;--ink:#efe4d2;--muted:#ab9c88;--line:#33291f;--frame:#6e5b42;--fern:#a3c48f;--fern-ink:#141d0e;--gold:#d9b27a;--field:#19130f;--hover:#241c16}
@media (prefers-color-scheme:dark){:root.pd-walnut:not(.th-light){color-scheme:dark;--bg:#1b1511;--card:#221a15;--paper:#19130f;--ink:#efe4d2;--muted:#ab9c88;--line:#33291f;--frame:#6e5b42;--fern:#a3c48f;--fern-ink:#141d0e;--gold:#d9b27a;--field:#19130f;--hover:#241c16}}
:root.pd-graphite.th-dark{color-scheme:dark;--bg:#181818;--card:#1e1e1e;--paper:#161616;--ink:#ecebe7;--muted:#9d9b96;--line:#2c2c2c;--frame:#7d6a47;--fern:#7fb896;--fern-ink:#0b1a11;--gold:#dba764;--field:#161616;--hover:#202020}
@media (prefers-color-scheme:dark){:root.pd-graphite:not(.th-light){color-scheme:dark;--bg:#181818;--card:#1e1e1e;--paper:#161616;--ink:#ecebe7;--muted:#9d9b96;--line:#2c2c2c;--frame:#7d6a47;--fern:#7fb896;--fern-ink:#0b1a11;--gold:#dba764;--field:#161616;--hover:#202020}}
:root.pd-oled.th-dark{color-scheme:dark;--bg:#000000;--card:#0c0c0c;--paper:#000000;--ink:#ecebe7;--muted:#9d9b96;--line:#303030;--frame:#7d6a47;--fern:#7fb896;--fern-ink:#0b1a11;--gold:#dba764;--field:#000000;--hover:#141414}
@media (prefers-color-scheme:dark){:root.pd-oled:not(.th-light){color-scheme:dark;--bg:#000000;--card:#0c0c0c;--paper:#000000;--ink:#ecebe7;--muted:#9d9b96;--line:#303030;--frame:#7d6a47;--fern:#7fb896;--fern-ink:#0b1a11;--gold:#dba764;--field:#000000;--hover:#141414}}
:root.pl-sage.th-light{color-scheme:light;--bg:#edf2e9;--card:#fbfcf9;--paper:#f1f5ec;--ink:#1c2620;--muted:#56645b;--line:#dbe3d5;--frame:#a3b197;--fern:#2f5a46;--fern-ink:#ffffff;--gold:#8f7a45;--field:#fbfcf9;--hover:#e3eadf}
@media (prefers-color-scheme:light){:root.pl-sage:not(.th-dark){color-scheme:light;--bg:#edf2e9;--card:#fbfcf9;--paper:#f1f5ec;--ink:#1c2620;--muted:#56645b;--line:#dbe3d5;--frame:#a3b197;--fern:#2f5a46;--fern-ink:#ffffff;--gold:#8f7a45;--field:#fbfcf9;--hover:#e3eadf}}
:root.pl-linen.th-light{color-scheme:light;--bg:#f4ede1;--card:#fffdf8;--paper:#f6efe2;--ink:#2a2118;--muted:#6e604f;--line:#e6dccb;--frame:#b49a74;--fern:#3d6a45;--fern-ink:#ffffff;--gold:#a87c3f;--field:#fffdf8;--hover:#ede4d4}
@media (prefers-color-scheme:light){:root.pl-linen:not(.th-dark){color-scheme:light;--bg:#f4ede1;--card:#fffdf8;--paper:#f6efe2;--ink:#2a2118;--muted:#6e604f;--line:#e6dccb;--frame:#b49a74;--fern:#3d6a45;--fern-ink:#ffffff;--gold:#a87c3f;--field:#fffdf8;--hover:#ede4d4}}
:root.pl-gallery.th-light{color-scheme:light;--bg:#f2f2f0;--card:#ffffff;--paper:#f5f4f1;--ink:#1d1d1b;--muted:#5f5e5a;--line:#e3e2de;--frame:#b59a62;--fern:#2f5a46;--fern-ink:#ffffff;--gold:#b88a43;--field:#ffffff;--hover:#ebebe8}
@media (prefers-color-scheme:light){:root.pl-gallery:not(.th-dark){color-scheme:light;--bg:#f2f2f0;--card:#ffffff;--paper:#f5f4f1;--ink:#1d1d1b;--muted:#5f5e5a;--line:#e3e2de;--frame:#b59a62;--fern:#2f5a46;--fern-ink:#ffffff;--gold:#b88a43;--field:#ffffff;--hover:#ebebe8}}
:root.pl-moss.th-light{color-scheme:light;--bg:#e4e9df;--card:#fcfdfb;--paper:#f6f8f3;--ink:#182016;--muted:#4f5a49;--line:#ccd5c6;--frame:#93a08c;--fern:#3b4a26;--fern-ink:#ffffff;--gold:#9a7030;--field:#fcfdfb;--hover:#f1f4ed}
@media (prefers-color-scheme:light){:root.pl-moss:not(.th-dark){color-scheme:light;--bg:#e4e9df;--card:#fcfdfb;--paper:#f6f8f3;--ink:#182016;--muted:#4f5a49;--line:#ccd5c6;--frame:#93a08c;--fern:#3b4a26;--fern-ink:#ffffff;--gold:#9a7030;--field:#fcfdfb;--hover:#f1f4ed}}
:root.pl-harbour.th-light{color-scheme:light;--bg:#dbe5e7;--card:#ffffff;--paper:#f6f9f9;--ink:#141d21;--muted:#44565b;--line:#bccbce;--frame:#8aa0a4;--fern:#17474f;--fern-ink:#ffffff;--gold:#9a7030;--field:#ffffff;--hover:#ecf2f3}
@media (prefers-color-scheme:light){:root.pl-harbour:not(.th-dark){color-scheme:light;--bg:#dbe5e7;--card:#ffffff;--paper:#f6f9f9;--ink:#141d21;--muted:#44565b;--line:#bccbce;--frame:#8aa0a4;--fern:#17474f;--fern-ink:#ffffff;--gold:#9a7030;--field:#ffffff;--hover:#ecf2f3}}
:root.pl-clay.th-light{color-scheme:light;--bg:#ebe6e0;--card:#fdfcfa;--paper:#f8f5f1;--ink:#201915;--muted:#5f564d;--line:#d8d0c6;--frame:#ab9f90;--fern:#8a4526;--fern-ink:#ffffff;--gold:#9a7030;--field:#fdfcfa;--hover:#f6f3ef}
@media (prefers-color-scheme:light){:root.pl-clay:not(.th-dark){color-scheme:light;--bg:#ebe6e0;--card:#fdfcfa;--paper:#f8f5f1;--ink:#201915;--muted:#5f564d;--line:#d8d0c6;--frame:#ab9f90;--fern:#8a4526;--fern-ink:#ffffff;--gold:#9a7030;--field:#fdfcfa;--hover:#f6f3ef}}
:root.pl-garnet.th-light{color-scheme:light;--bg:#eae3e2;--card:#fdfbfa;--paper:#f8f4f3;--ink:#1f1819;--muted:#5c5253;--line:#d8cdcb;--frame:#aa9a98;--fern:#70241f;--fern-ink:#ffffff;--gold:#9a7030;--field:#fdfbfa;--hover:#f6f2f1}
@media (prefers-color-scheme:light){:root.pl-garnet:not(.th-dark){color-scheme:light;--bg:#eae3e2;--card:#fdfbfa;--paper:#f8f4f3;--ink:#1f1819;--muted:#5c5253;--line:#d8cdcb;--frame:#aa9a98;--fern:#70241f;--fern-ink:#ffffff;--gold:#9a7030;--field:#fdfbfa;--hover:#f6f2f1}}
:root.pd-moss.th-dark{color-scheme:dark;--bg:#151a10;--card:#1f2618;--paper:#181d12;--ink:#e8e6d4;--muted:#a0a58c;--line:#2d3623;--frame:#6b6a45;--fern:#b3c27f;--fern-ink:#172008;--gold:#d9b27a;--field:#1f2618;--hover:#1f2618}
@media (prefers-color-scheme:dark){:root.pd-moss:not(.th-light){color-scheme:dark;--bg:#151a10;--card:#1f2618;--paper:#181d12;--ink:#e8e6d4;--muted:#a0a58c;--line:#2d3623;--frame:#6b6a45;--fern:#b3c27f;--fern-ink:#172008;--gold:#d9b27a;--field:#1f2618;--hover:#1f2618}}
:root.pd-harbour.th-dark{color-scheme:dark;--bg:#0d1a20;--card:#162a32;--paper:#0f1e24;--ink:#e6e4d8;--muted:#93a6a9;--line:#1f3841;--frame:#6d5a3f;--fern:#8cc4bd;--fern-ink:#0b1c1f;--gold:#d9b27a;--field:#162a32;--hover:#162a32}
@media (prefers-color-scheme:dark){:root.pd-harbour:not(.th-light){color-scheme:dark;--bg:#0d1a20;--card:#162a32;--paper:#0f1e24;--ink:#e6e4d8;--muted:#93a6a9;--line:#1f3841;--frame:#6d5a3f;--fern:#8cc4bd;--fern-ink:#0b1c1f;--gold:#d9b27a;--field:#162a32;--hover:#162a32}}
:root.pd-clay.th-dark{color-scheme:dark;--bg:#17100c;--card:#251a14;--paper:#1a120d;--ink:#f0e4d3;--muted:#ae9c88;--line:#35271e;--frame:#7a5a3c;--fern:#d79a72;--fern-ink:#2a130a;--gold:#d9b27a;--field:#251a14;--hover:#251a14}
@media (prefers-color-scheme:dark){:root.pd-clay:not(.th-light){color-scheme:dark;--bg:#17100c;--card:#251a14;--paper:#1a120d;--ink:#f0e4d3;--muted:#ae9c88;--line:#35271e;--frame:#7a5a3c;--fern:#d79a72;--fern-ink:#2a130a;--gold:#d9b27a;--field:#251a14;--hover:#251a14}}
:root.pd-garnet.th-dark{color-scheme:dark;--bg:#1a1210;--card:#2a1c19;--paper:#1d1412;--ink:#f0e2d6;--muted:#b09a8c;--line:#3b2824;--frame:#80604a;--fern:#e09a8e;--fern-ink:#2b0d0a;--gold:#d9b27a;--field:#2a1c19;--hover:#2a1c19}
@media (prefers-color-scheme:dark){:root.pd-garnet:not(.th-light){color-scheme:dark;--bg:#1a1210;--card:#2a1c19;--paper:#1d1412;--ink:#f0e2d6;--muted:#b09a8c;--line:#3b2824;--frame:#80604a;--fern:#e09a8e;--fern-ink:#2b0d0a;--gold:#d9b27a;--field:#2a1c19;--hover:#2a1c19}}
/* colour-blind modes and high contrast, set on the tree page (Settings > Accessibility): over every light and dark theme */
:root.cv-deu,:root.cv-pro{--cva:light-dark(#006aa8,#56b4e9);--cvd:light-dark(#a63f00,#ff8c42)}
:root.cv-pan{--cva:light-dark(#0068a6,#33bbee);--cvd:light-dark(#b23a10,#ee7755)}
:root.cv-dan{--cva:light-dark(#3a6aa0,#77aadd);--cvd:light-dark(#aa3377,#ee6677)}
:root.cv{--fern:var(--cva)!important;--fern-ink:light-dark(#fff,#0b1622)!important;--err:var(--cvd)!important}
:root.cv .btn.danger.solid{color:light-dark(#fff,#1a0f08)}
:root.a11yhc{--muted:light-dark(#3d434b,#d6d8ea)!important;--line:light-dark(#9aa1a9,#5f648c)!important;--frame:light-dark(#6e624b,#b39a6e)!important}
:root.a11yhc input{border-color:var(--frame)}`;

// colour-blind mode and high contrast, UI size, light or dark, and the chosen light and dark themes: the same choices as the tree pages (Settings > Appearance), saved in this browser
const THEME_HEAD = `try{var lk=JSON.parse(localStorage.getItem("family-archive-look")||"{}"),cv={rg:"deu"}[lk.cv]||lk.cv;if(/^(dan|pan|pro|deu)$/.test(cv))document.documentElement.classList.add("cv","cv-"+cv);if(lk.hc)document.documentElement.classList.add("a11yhc")}catch(e){}try{var lz=JSON.parse(localStorage.getItem("family-archive-look")||"{}"),uz=+lz.uiz;if(uz==.25)uz=.5;if([.5,.75,1.25,1.5].indexOf(uz)<0)uz=1;if(lz.lp){uz=Math.round(uz*130)/100;document.documentElement.classList.add("a11ylp")}if(uz!=1){document.documentElement.classList.add("uiz");document.documentElement.style.setProperty("--uiz",uz)}}catch(e){}try{var t=localStorage.getItem("family-archive-theme")||"light",R={sage:"moss",linen:"clay",gallery:"harbour",forest:"moss",walnut:"clay",graphite:"harbour"};if(t==="split")t="light";if(t==="light"||t==="dark")document.documentElement.classList.add("th-"+t);[["l","light"],["d","dark"]].forEach(function(m){var v=localStorage.getItem("family-archive-"+m[1]);v=R[v]||v;if(v&&/^[a-z]+$/.test(v))document.documentElement.classList.add("p"+m[0]+"-"+v)})}catch(e){}`;
const THEME_BTN = `(function(){var b=document.getElementById("themeB"),h=document.documentElement,mq=matchMedia("(prefers-color-scheme: dark)");
var sun='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',moon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
var dark=function(){return h.classList.contains("th-dark")||(!h.classList.contains("th-light")&&mq.matches)};
var show=function(){var d=dark();b.innerHTML=d?sun:moon;b.setAttribute("aria-label",d?"Switch to light mode":"Switch to dark mode")};
var rm=function(){try{if(JSON.parse(localStorage.getItem("family-archive-look")||"{}").rm)return true}catch(e){}return matchMedia("(prefers-reduced-motion: reduce)").matches};
var fade=function(fn){if(rm())return fn();if(document.startViewTransition){try{document.startViewTransition(fn);return}catch(e){}}h.classList.add("thfade");void h.offsetWidth;fn();setTimeout(function(){h.classList.remove("thfade")},300)};
b.onclick=function(){var v=dark()?"light":"dark";fade(function(){h.classList.remove("th-light","th-dark");h.classList.add("th-"+v);try{var lt=localStorage.getItem("family-archive-theme");if(v==="dark"&&lt==="split")localStorage.setItem("family-archive-lastlight","split");localStorage.setItem("family-archive-theme",v==="light"&&localStorage.getItem("family-archive-lastlight")==="split"&&lt==="dark"?"split":v)}catch(e){}show()})};
mq.addEventListener&&mq.addEventListener("change",show);show()})();`;

// a small eye inside every password box: tap to show what you typed, tap again to hide it
const PW_EYE = `(function(){var open='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',shut='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a10.6 10.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>';
document.querySelectorAll('input[type=password]').forEach(function(i){var w=document.createElement("span");w.className="pw";i.parentNode.insertBefore(w,i);w.appendChild(i);
var b=document.createElement("button");b.type="button";b.className="eye";w.appendChild(b);
var show=function(on){i.type=on?"text":"password";b.innerHTML=on?shut:open;b.setAttribute("aria-label",on?"Hide password":"Show password");b.title=on?"Hide password":"Show password";b.setAttribute("aria-pressed",on?"true":"false")};
b.addEventListener("mousedown",function(e){e.preventDefault()});
b.onclick=function(e){e.preventDefault();var on=i.type==="password",s=i.selectionStart,t=i.selectionEnd;show(on);i.focus();try{i.setSelectionRange(s,t)}catch(x){}};
i.form&&i.form.addEventListener("submit",function(){if(i.type==="text")show(false)},true);show(false)})})();`;

function shell(title, body, script = "", wide = false, status = 200, auth = false, extraHead = "") {
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escHtml(title)} · Family Remnants</title>
${ICONS}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<script>${THEME_HEAD}</script>
<script src="/site/i18n.js?v=${BUILD}"></script><script src="/site/langbar.js?v=${BUILD}" defer></script><script src="/site/install.js?v=${BUILD}" defer></script>
<style>${PAGE_CSS}</style></head><body><button class="theme" id="themeB" type="button" aria-label="Switch light or dark mode" title="Light or dark mode"></button><main class="card${wide ? " wide" : ""}${auth ? " auth" : ""}">
<a href="/" aria-label="Family Remnants home"><img class="mark" src="/logo.svg" alt=""></a>
${body}
</main><script>${THEME_BTN}${PW_EYE}</script>${extraHead}${script ? `<script>${script}</script>` : ""}</body></html>`;
  return new Response(html, { status, headers: privateHeaders("text/html; charset=utf-8") });
}

const POST_JSON = `async function post(u,b){const r=await fetch(u,{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:JSON.stringify(b||{})});let j={};try{j=await r.json()}catch(e){}if(!r.ok)throw Object.assign(new Error(j.error||"Something went wrong. Try again."),{data:j});return j}`;

// Offered right after a new account's recovery code is saved: set up 2 Factor Authentication now, or skip it.
// Uses the same /api/2fa/start and /api/2fa/enable as the account's Security page. Needs POST_JSON and qrcode.js.
const OFFER_2FA_JS = String.raw`function offer2fa(email,next){
var m=document.querySelector("main");[].slice.call(m.children,1).forEach(function(c){c.remove()});
document.title="2 Factor Authentication \u00b7 Family Remnants";
var w=document.createElement("div");
w.innerHTML='<h1>Add 2 Factor Authentication?</h1>'
+'<div id="a0"><p class="sub">An extra lock on your account. After your password, you type a 6-digit code from an app on your phone, so someone who learns your password still can\'t get in. It takes about a minute, and you can also do it later from My trees.</p>'
+'<p class="err" id="a0e" role="alert"></p><button class="btn pri full" type="button" id="a0go">Set up 2 Factor Authentication</button><p class="alt"><button type="button" class="linkish" id="a0skip">Skip for now</button></p></div>'
+'<div id="a1" hidden><p class="stepn">1. Get a free authenticator app (such as Google Authenticator or Microsoft Authenticator), then scan this</p>'
+'<div class="qr" id="aqr" role="img" aria-label="Square code to scan with your authenticator app"></div>'
+'<details class="key"><summary>Can\'t scan it? Type this key instead</summary><div class="code" id="akey"></div></details>'
+'<form id="af" novalidate><p class="stepn">2. Type the 6-digit code the app shows</p><label class="sr" for="acode">6-digit code</label><input id="acode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" required>'
+'<p class="err" id="a1e" role="alert"></p><button class="btn pri full" type="submit">Turn on 2 Factor Authentication</button></form>'
+'<p class="alt"><button type="button" class="linkish" id="a1skip">Skip for now</button></p></div>'
+'<div id="a2" hidden><div class="warn" role="note"><b>2 Factor Authentication is on.</b>Next time you log in, have your phone ready. Keep your recovery code safe too: it is how you get in if you lose your phone.</div><button class="btn pri full" type="button" id="a2go">Continue</button></div>';
m.appendChild(w);
var $=function(i){return document.getElementById(i)},done=function(){location.href=next||"/account"};
$("a0skip").onclick=done;$("a1skip").onclick=done;$("a2go").onclick=done;
$("a0go").onclick=async function(){var b=$("a0go");b.disabled=true;$("a0e").textContent="";
try{var j=await post("/api/2fa/start",{});var q=qrcode(0,"M");q.addData(j.uri);q.make();$("aqr").innerHTML=q.createSvgTag({cellSize:6,margin:4,scalable:true});
$("akey").textContent=j.secret.match(/.{1,4}/g).join(" ");$("a0").hidden=true;$("a1").hidden=false;$("acode").focus()}
catch(x){$("a0e").textContent=x.message;b.disabled=false}};
var f=$("af");f.addEventListener("submit",async function(e){e.preventDefault();var b=f.querySelector("button");if(b.disabled)return;b.disabled=true;$("a1e").textContent="";
try{await post("/api/2fa/enable",{code:$("acode").value});$("a1").hidden=true;$("a2").hidden=false;w.querySelector("h1").textContent="2 Factor Authentication is on"}
catch(x){$("a1e").textContent=x.message;b.disabled=false;$("acode").select()}});
$("acode").addEventListener("input",function(){if(/^\d{6}$/.test(this.value.replace(/\s/g,"")))f.requestSubmit()})}`;

// The confirmation step after a recovery code is made: the code, Copy / Download / Print, the warning,
// and an "I've saved it" box that has to be ticked before Continue works. Needs POST_JSON.
const CODE_JS = String.raw`function showCode(code,email,next,lead,after){
var m=document.querySelector("main");[].slice.call(m.children,1).forEach(function(c){c.remove()});
var w=document.createElement("div");
w.innerHTML='<h1>Save your recovery code</h1><p class="sub"></p>'
+'<div class="code" id="cCode"></div><p class="codefor">For <b id="cFor"></b></p>'
+'<div class="codeacts"><button class="btn" type="button" id="cCopy">Copy</button><button class="btn" type="button" id="cDown">Download</button><button class="btn" type="button" id="cPrint">Print</button></div>'
+'<div class="warn" role="note"><b>Keep this code safe. If you lose it and forget your password, you will lose your account.</b>We don\'t store any information about you: no phone number, no email, nothing. We have no way of contacting you. There is nothing we can use to check it\'s you. This code is the only way to get back in on your own.</div>'
+'<label class="check"><input type="checkbox" id="cOk"><span>I\'ve saved my recovery code somewhere safe</span></label>'
+'<p class="err" id="cErr" role="alert"></p><button class="btn pri full" type="button" id="cGo" disabled>Continue</button>';
m.appendChild(w);
w.querySelector(".sub").textContent=lead||"If you ever forget your password, this code lets you set a new one. We show it only this once.";
document.getElementById("cCode").textContent=code;document.getElementById("cFor").textContent=email||"";
document.title="Save your recovery code · Family Remnants";
var ok=document.getElementById("cOk"),go=document.getElementById("cGo"),er=document.getElementById("cErr"),cp=document.getElementById("cCopy");
var text="Family Remnants recovery code\r\n\r\nAccount: "+(email||"")+"\r\nRecovery code: "+code+"\r\nMade: "+new Date().toLocaleDateString(undefined,{day:"numeric",month:"long",year:"numeric"})+"\r\n\r\nForgot your password? Go to "+location.origin+"/forgot and enter your email and this code.\r\nKeep this code somewhere safe. If you lose it and forget your password, you will lose your account.\r\nAnyone with this code and your email address can get into your account, so don't share it.\r\n";
cp.onclick=function(){var done=function(){cp.textContent="Copied";setTimeout(function(){cp.textContent="Copy"},1600)};
if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(code).then(done,function(){selectCode()});else selectCode()};
function selectCode(){var r=document.createRange();r.selectNodeContents(document.getElementById("cCode"));var s=getSelection();s.removeAllRanges();s.addRange(r);er.textContent=matchMedia("(max-width:900px), (hover:none) and (pointer:coarse)").matches?"Touch and hold the selected code, then tap Copy.":"Press Ctrl+C (or Cmd+C) to copy the selected code."}
document.getElementById("cDown").onclick=function(){var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:"text/plain"}));a.download="family-remnants-recovery-code.txt";document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500)};
document.getElementById("cPrint").onclick=function(){window.print()};
ok.onchange=function(){go.disabled=!ok.checked;er.textContent=""};
window.onbeforeunload=function(e){if(!ok.checked){e.preventDefault();e.returnValue=""}};
go.onclick=async function(){if(!ok.checked)return;go.disabled=true;
try{await post("/api/recovery/confirm",{});window.onbeforeunload=null;if(after)after();else location.href=next||"/account"}catch(x){er.textContent=x.message;go.disabled=false}};
ok.focus()}`;

// The login page's second step, when 2 Factor Authentication is on: the 6-digit code from the app, or the recovery code.
// Needs POST_JSON and CODE_JS.
const TWO_STEP_JS = String.raw`function twoStep(ticket,email,next,add){
var m=document.querySelector("main");[].slice.call(m.children,1).forEach(function(c){c.remove()});
var w=document.createElement("div");
w.innerHTML='<h1>2 Factor Authentication</h1><p class="sub" id="tSub"></p><form id="tf" novalidate><label id="tLab"><span id="tLabT"></span><input id="tCode" type="text" required></label><p class="err" id="tErr" role="alert"></p><button class="btn pri full" type="submit">Log in</button></form><p class="alt"><button type="button" class="linkish" id="tSwap"></button></p><p class="alt"><a href="/login'+(add?"?add=1":"")+'">Start again</a></p>';
m.appendChild(w);document.title="2 Factor Authentication · Family Remnants";
var f=document.getElementById("tf"),i=document.getElementById("tCode"),er=document.getElementById("tErr"),sw=document.getElementById("tSwap"),rec=false;
function mode(r){rec=r;i.value="";er.textContent="";
document.getElementById("tSub").textContent=r?"Lost your phone? Type your recovery code. This signs you in and turns 2 Factor Authentication off, so you can set it up again on a new phone.":"Open your authenticator app and type the 6-digit code it shows for Family Remnants.";
document.getElementById("tLabT").textContent=r?"Recovery code":"6-digit code";
i.className=r?"codein":"";i.setAttribute("inputmode",r?"text":"numeric");i.setAttribute("autocomplete",r?"off":"one-time-code");i.setAttribute("maxlength",r?"29":"7");
i.setAttribute("placeholder",r?"XXXX-XXXX-XXXX-XXXX-XXXX":"123456");i.setAttribute("autocapitalize",r?"characters":"off");i.setAttribute("spellcheck","false");
sw.textContent=r?"Use the code from my app instead":"Lost your phone? Use your recovery code";i.focus()}
sw.onclick=function(){mode(!rec)};
i.addEventListener("input",function(){if(!rec&&/^\d{6}$/.test(i.value.replace(/\s/g,"")))f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event("submit",{cancelable:true}))});
f.addEventListener("submit",async function(e){e.preventDefault();er.textContent="";var b=f.querySelector("button");if(b.disabled)return;b.disabled=true;
try{var j=await post("/api/login/code",add?{ticket:ticket,code:i.value,add:true}:{ticket:ticket,code:i.value});var to=next||j.next||"/account";
if(j.code)showCode(j.code,email,to,"You used your recovery code, so 2 Factor Authentication is now off. You can turn it on again from My trees. Your old recovery code no longer works, so here is a new one. We show it only this once.");else location.href=to}
catch(x){er.textContent=x.message;b.disabled=false;if(x.data&&x.data.restart){i.disabled=true;b.disabled=true}else{i.select()}}});
mode(false)}`;

function safeNext(n) {
  if (n === "/" || n === "/account") return ""; // the last tree (or My trees) is a better place to land
  return n && /^\/(?!\/)[\w\-\/?=&%.]*$/.test(n) ? n : "";
}

// the "Log in with a passkey" button on the login page (the passkey says who it is, so no email or password is typed)
const PK_LOGIN_JS = (next, add) => `(function(){if(!PK.ok)return;var b=document.getElementById("pkLogin"),o=document.getElementById("pkor");b.hidden=false;o.hidden=false;
b.onclick=async function(){var er=document.getElementById("err");er.textContent="";b.disabled=true;
try{var j=await PK.login(${add ? "{add:true}" : "{}"});location.href=${JSON.stringify(next).replace(/</g, "\\u003c")}||j.next||"/account"}catch(x){er.textContent=x.message;b.disabled=false}}})();`;

function authPage(kind, user, url, last) {
  const next = safeNext(url.searchParams.get("next"));
  const add = !!user && kind === "login" && url.searchParams.get("add") === "1"; // "Add another account": stay signed in to this one
  if (user && !add) return redirect(next || last || "/account");
  const isUp = kind === "signup";
  const other = isUp ? "login" : "signup";
  const q = next ? "?next=" + encodeURIComponent(next) : "";
  const body = `
<h1>${isUp ? "Create your account" : add ? "Add another account" : "Log in"}</h1>
<p class="sub">${add ? "Log in to a second account. You stay signed in to " + escHtml(user.email) + ", and you can switch between them any time from the account menu." : next === "/start?save=1" ? (isUp ? "Create your account and the tree you started is saved in it straight away, just as you left it." : "Log in and the tree you started is saved to your account straight away, just as you left it.") : /^\/i\//.test(next) ? (isUp ? "Create your account, then you'll join the family tree you were invited to." : "Log in, then you'll join the family tree you were invited to.") : /[?&]fork=1$/.test(next) ? (isUp ? "Create your account and your new tree is made straight away, with the people you picked." : "Log in and your new tree is made straight away, with the people you picked.") : isUp ? "Save your family tree and share it with the people you choose." : "Welcome back. Your trees are waiting."}</p>
<form id="f" novalidate>
${isUp && url.searchParams.get("name") ? `<label>Your name<input type="text" name="name" autocomplete="name" maxlength="80" value="${escHtml(cleanName(url.searchParams.get("name") || ""))}"></label>` : ""}
<label>Email<input type="email" name="email" autocomplete="email" required></label>
<label>Password${isUp ? ' <small style="font-weight:400;color:var(--muted)">(at least 8 characters)</small>' : ""}<input type="password" name="password" autocomplete="${isUp ? "new-password" : "current-password"}" required></label>
${isUp ? "" : '<a class="forgot" href="/forgot">Forgot password?</a>'}
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">${isUp ? "Create account" : "Log in"}</button>
</form>
${isUp ? "" : `<div class="pkor" id="pkor" hidden><span>or</span></div><button class="btn full" type="button" id="pkLogin" hidden>Log in with a passkey</button>`}
${add ? `<p class="alt"><a href="/account">Cancel</a></p>` : `<p class="alt">${isUp ? "Already have an account?" : "New here?"} <a href="/${other}${escHtml(q)}">${isUp ? "Log in" : "Create an account"}</a></p>`}`;
  const script = `${POST_JSON}
${CODE_JS}${isUp ? "" : PASSKEY_JS + PK_LOGIN_JS(next, add)}
const f=document.getElementById("f"),err=document.getElementById("err");
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";const b=f.querySelector("button");b.disabled=true;
try{const j=await post("/api/${kind}",{name:f.name?f.name.value:"",email:f.email.value,password:f.password.value${add ? ",add:true" : ""}${isUp && !next ? ",fresh:true" : ""}});const to=${JSON.stringify(next).replace(/</g, "\\u003c")}||j.next||"/account";
if(j.two)return twoStep(j.ticket,f.email.value.trim().toLowerCase(),${JSON.stringify(next).replace(/</g, "\\u003c")},${add});
if(j.code){const em=f.email.value.trim().toLowerCase();showCode(j.code,em,to,"Your account is ready. If you ever forget your password, this code lets you set a new one. We show it only this once.",null);}else location.href=to;}
catch(x){err.textContent=x.message;b.disabled=false;const s=x.data&&x.data.suggest;
if(s&&f.email){const u=document.createElement("button");u.type="button";u.className="linkish";u.textContent="Use "+s;u.onclick=()=>{f.email.value=s;err.textContent="";f.email.focus();};err.append(" ",u);}}});`;
  return shell(isUp ? "Create account" : "Log in", body, (isUp ? "" : TWO_STEP_JS) + script, false, 200, true, isUp ? '<script src="/site/vendor/qrcode.js"></script>' : undefined);
}

async function accountPage(env, user, admin = false) {
  // trees deleted more than 30 days ago go for good (the family tree's row is kept, so it is never re-made from the starting copy)
  const cut = new Date(Date.now() - KEEP_DELETED_DAYS * 864e5).toISOString();
  const gone = await env.DB.prepare("SELECT id FROM trees WHERE owner_id = ? AND deleted_at IS NOT NULL AND deleted_at < ? AND id != ?").bind(user.id, cut, FAMILY).all();
  for (const g of gone.results) await purgeTree(env, g.id); // files and backups in R2 too
  const { results } = await env.DB.prepare("SELECT id, data, created_at, updated_at, deleted_at, pass_lock, pass_kind FROM trees WHERE owner_id = ? ORDER BY updated_at DESC").bind(user.id).all();
  const live = results.filter((t) => !t.deleted_at), binned = results.filter((t) => t.deleted_at && t.deleted_at >= cut);
  // trees other people invited this account to
  const shared = (await env.DB.prepare("SELECT m.tree_id, m.role, t.data, t.updated_at FROM members m JOIN trees t ON t.id = m.tree_id WHERE m.user_id = ? AND m.removed_at IS NULL AND m.joined_at IS NOT NULL AND t.deleted_at IS NULL AND (t.owner_id IS NULL OR t.owner_id != ?) ORDER BY t.updated_at DESC").bind(user.id, user.id).all()).results;
  const ROLE_SHORT = { view: "Can view", own: "Can edit own details", edit: "Can edit", owner: "Co-owner" };
  // trees someone wants to hand to this account
  const offers = (await env.DB.prepare("SELECT t.id, t.data, t.hand_keep, u.name, u.email FROM trees t LEFT JOIN users u ON u.id = t.owner_id WHERE t.hand_to = ? AND t.hand_at > ? AND t.deleted_at IS NULL").bind(user.id, handCutoff()).all()).results;
  const offerItems = offers.map((t) => `<li><div><b>${escHtml(shownTitle(t.id, t.data))}</b><small>${escHtml(t.name || (t.email || "").split("@")[0] || "The owner")} wants to hand this tree to you. You'd become its owner${t.hand_keep ? ", and they'd stay on as a co-owner" : ""}.</small></div><span class="acts"><button class="btn ghost" type="button" data-hdecline="${escHtml(t.id)}">Decline</button><button class="btn pri" type="button" data-haccept="${escHtml(t.id)}">Accept</button></span></li>`).join("");
  const sharedItems = shared.map((t) => `<li><div><b>${escHtml(shownTitle(t.tree_id, t.data))}</b><small>${ROLE_SHORT[t.role] || "Can view"} · Last saved ${escHtml(t.updated_at.slice(0, 10))}</small></div><span class="acts"><button class="btn ghost danger" type="button" data-leave="${escHtml(t.tree_id)}">Leave</button><a class="btn" href="/t/${escHtml(t.tree_id)}">Open</a></span></li>`).join("");
  const hasPlus = !!(await planFor(env, user.id)).plus;
  const items = live.map((t) => `<li><div><b>${escHtml(shownTitle(t.id, t.data))}</b><small>${isVaultText(t.data) ? "<span>🔐 Vault tree</span>" : ""}${t.pass_lock ? "<span>🔒 Locked with a " + (t.pass_kind === "pin" ? "passcode" : t.pass_kind === "pattern" ? "pattern" : "passphrase") + "</span>" : ""}${t.created_at ? "<span>Started " + escHtml(t.created_at.slice(0, 10)) + "</span>" : ""}<span>Last saved ${escHtml(t.updated_at.slice(0, 10))}</span></small></div><span class="acts"><button class="btn ghost" type="button" data-rename="${escHtml(t.id)}">Rename</button><button class="btn ghost" type="button" data-lock="${escHtml(t.id)}" data-kind="${t.pass_lock ? (t.pass_kind === "pin" || t.pass_kind === "pattern" ? t.pass_kind : "passphrase") : ""}"${!t.pass_lock && !hasPlus ? ' data-plusgate="1" aria-disabled="true" data-tip="Get Plus to use this"' : ""}>${t.pass_lock ? "Lock settings" : "Lock"}</button><a class="btn ghost danger" href="/account/delete-tree/${escHtml(t.id)}">Delete</a><a class="btn" href="/t/${escHtml(t.id)}">Open</a></span></li>`).join("");
  const bin = binned.map((t) => { const left = Math.max(1, Math.ceil((Date.parse(t.deleted_at) + KEEP_DELETED_DAYS * 864e5 - Date.now()) / 864e5)); return `<li><div><b>${escHtml(shownTitle(t.id, t.data))}</b><small>Deleted ${escHtml(t.deleted_at.slice(0, 10))}. Gone for good in ${left} day${left === 1 ? "" : "s"}.</small></div><span class="acts"><a class="btn ghost danger" href="/account/delete-tree/${escHtml(t.id)}">Delete now</a><button class="btn" type="button" data-restore="${escHtml(t.id)}">Bring back</button></span></li>`; }).join("");
  const body = `
<div class="top"><span>Signed in as ${escHtml(user.email)}</span><button type="button" id="out">Log out</button></div>
<div id="accts" class="accts" hidden></div>
<h1>My trees</h1>
<style>.accts{margin:-6px 0 18px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card)}.accts .ar{display:flex;align-items:center;gap:8px;padding:6px 0}.accts .ar+.ar{border-top:1px solid var(--line)}.accts .ar div{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.3}.accts b{font-weight:600;font-size:.92rem}.accts small{color:var(--muted);font-size:.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.accts .ar button,.accts .more a{font:inherit;font-size:.85rem;color:var(--fern);background:none;border:0;text-decoration:underline;cursor:pointer;padding:4px}.accts .ar .x{color:var(--muted);text-decoration:none}.accts .more{display:flex;gap:14px;flex-wrap:wrap;padding-top:6px}</style>
<style>button[data-plusgate]{opacity:.55;cursor:not-allowed;position:relative}button[data-plusgate]:hover::after,button[data-plusgate]:focus-visible::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);white-space:nowrap;background:#0E1022;color:#fff;font:500 12px Inter,system-ui,sans-serif;padding:6px 10px;border-radius:6px;z-index:5;pointer-events:none}</style>
<style>ul.trees li.lockp{display:block;padding:12px 2px 18px}.lp label{display:block;margin:10px 0 0;font-size:14px}.lp .seg{display:flex;gap:6px;margin:10px 0}.lp .seg button{flex:1;height:40px;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:6px;font:500 14px Inter,system-ui,sans-serif;cursor:pointer}.lp .seg button[aria-pressed=true]{background:var(--fern);border-color:var(--fern);color:var(--fern-ink)}.lp .lpt{margin:0;color:var(--muted);font-size:14px}.lp .lpb{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.lp .lpi input{margin-top:8px}.lp .lnk{background:none;border:0;color:var(--fern);text-decoration:underline;cursor:pointer;font:inherit;padding:0}</style>
${offerItems ? `<h2 class="binh" style="margin-top:6px">Waiting for you</h2><ul class="trees">${offerItems}</ul>` : ""}
<p class="sub">Open a tree to edit it, or to share it with a view-only or edit link.</p>
${items ? `<ul class="trees">${items}</ul>` : `<p class="empty">You don't have any trees yet.</p>`}
<button class="btn pri full" type="button" id="new">Start a new tree</button>
<p class="err" id="err" role="alert"></p>
${sharedItems ? `<h2 class="binh">Shared with you</h2><p class="sub" style="text-align:left;margin-bottom:10px">Trees other people invited you to.</p><ul class="trees">${sharedItems}</ul>` : ""}
${await accountBlock(env, user, billingHelpers)}
<p class="alt" data-install><a href="#">Install app</a></p>
<p class="alt"><a href="/recovery">Recovery code</a> · <a href="/security">2 Factor Authentication${user.totp_on ? " (on)" : ""}</a> · <a href="/security#passkeys">Passkeys</a>${admin ? ' · <a href="/admin">Admin page</a>' : ""}</p>
<p class="alt"><a class="dangerlink" href="/account/delete">Delete account</a></p>
${bin ? `<h2 class="binh">Recently deleted</h2><p class="sub" style="text-align:left;margin-bottom:10px">Deleted trees and their share links stop working. You can bring one back for 30 days.</p><ul class="trees bin">${bin}</ul>` : ""}`;
  const script = `${POST_JSON}
const err=document.getElementById("err");
document.getElementById("new").onclick=async e=>{e.target.disabled=true;try{const j=await post("/api/trees",{});location.href=j.url}catch(x){err.textContent=x.message;e.target.disabled=false}};
const wipe=()=>{try{["fr-pages-v1","fr-static-v1"].forEach(k=>caches.delete(k))}catch(e){}};
document.getElementById("out").onclick=async()=>{wipe();const j=await post("/api/logout").catch(()=>({}));location.href=j&&j.other?"/account":"/"};
(async()=>{try{const r=await fetch("/api/accounts",{credentials:"same-origin"});if(!r.ok)return;const j=await r.json(),box=document.getElementById("accts");
const fill=()=>{box.textContent="";(j.others||[]).forEach(o=>{const row=document.createElement("div");row.className="ar";const d=document.createElement("div"),b=document.createElement("b"),sm=document.createElement("small");b.textContent=o.name||o.email.split("@")[0];sm.textContent=o.email;d.append(b,sm);
const sw=document.createElement("button");sw.type="button";sw.textContent="Switch";sw.onclick=async()=>{sw.disabled=true;wipe();try{const j=await post("/api/accounts/switch",{id:o.id});location.href=j.next||"/account"}catch(x){location.reload()}};
const x=document.createElement("button");x.type="button";x.className="x";x.textContent="✕";x.title="Sign "+o.email+" out";x.setAttribute("aria-label",x.title);x.onclick=async()=>{x.disabled=true;try{await post("/api/accounts/remove",{id:o.id});j.others=j.others.filter(k=>k!==o);fill()}catch(e){x.disabled=false}};row.append(d,sw,x);box.append(row)});
const more=document.createElement("div");more.className="more";if((j.others||[]).length+1<(j.max||5)){const a=document.createElement("a");a.href="/login?add=1";a.textContent="Add another account";more.append(a)}
if((j.others||[]).length){const all=document.createElement("a");all.href="#";all.textContent="Log out of all accounts";all.onclick=async e=>{e.preventDefault();wipe();await post("/api/logout",{all:true}).catch(()=>{});location.href="/"};more.append(all)}
box.append(more);box.hidden=false};fill()}catch(e){}})();
document.querySelectorAll("[data-rename]").forEach(b=>b.onclick=()=>{const li=b.closest("li"),nm=li.querySelector("b"),old=nm.textContent;
const f=document.createElement("form");f.className="ren";f.innerHTML='<input type="text" maxlength="80" aria-label="Tree name"><button class="btn pri" type="submit">Save</button><button class="btn" type="button">Cancel</button>';
const i=f.querySelector("input");i.value=old;nm.replaceWith(f);b.hidden=true;i.focus();i.select();
const done=t=>{nm.textContent=t;f.replaceWith(nm);b.hidden=false};
f.querySelector("[type=button]").onclick=()=>done(old);
f.onsubmit=async e=>{e.preventDefault();const t=i.value.trim();if(!t||t===old)return done(old);f.querySelector("[type=submit]").disabled=true;try{const j=await post("/t/"+b.dataset.rename+"/api/title",{title:t});done(j.title)}catch(x){err.textContent=x.message;f.querySelector("[type=submit]").disabled=false}}});
var TWO=${user.totp_on ? 1 : 0};
document.querySelectorAll("[data-lock]").forEach(function(b){b.onclick=function(){if(b.dataset.plusgate){location.href="/plus";return}
var li=b.closest("li"),nx=li.nextElementSibling;if(nx&&nx.classList.contains("lockp")){nx.remove();return}
var id=b.dataset.lock,cur=b.dataset.kind,kind=cur||"passphrase",secret="",NAMES={passphrase:"passphrase",pin:"passcode",pattern:"pattern"};
var p=document.createElement("li");p.className="lockp";p.innerHTML='<div class="lp"></div>';li.after(p);var box=p.firstChild;
box.innerHTML='<p class="lpt"></p><div class="seg" role="group" aria-label="Kind of lock"><button type="button" data-k="passphrase">Passphrase</button><button type="button" data-k="pin">Passcode</button><button type="button" data-k="pattern">Pattern</button></div><div class="lpi"></div><label>Your account password<input type="password" class="lpw" autocomplete="current-password"></label>'+(TWO?'<label>Code from your app<input type="text" class="lpc" inputmode="numeric" autocomplete="one-time-code"></label>':'')+'<p class="err lpe" role="alert"></p><div class="lpb"></div>';
var t=box.querySelector(".lpt"),inp=box.querySelector(".lpi"),e=box.querySelector(".lpe"),bb=box.querySelector(".lpb"),segs=box.querySelectorAll(".seg button");
t.textContent=cur?"This tree is locked with a "+NAMES[cur]+". Pick a new lock to change it, or remove the lock. While it is locked, share links and invites to it are paused.":"Ask for a passphrase, a number passcode or a swipe pattern before this tree opens in your account. While it is locked, share links and invites to it are paused. Nothing is deleted.";
function inputs(){secret="";inp.textContent="";e.textContent="";segs.forEach(function(s){s.setAttribute("aria-pressed",s.dataset.k===kind?"true":"false")});
if(kind==="passphrase"){inp.innerHTML='<input type="password" class="p1" placeholder="Passphrase (at least 6 characters)" autocomplete="new-password" aria-label="Passphrase"><input type="password" class="p2" placeholder="Type it again" autocomplete="new-password" aria-label="Type the passphrase again">';return}
FrLock.setup(inp,kind,function(s){secret=s;inp.innerHTML='<p class="frl-msg">✓ '+(kind==="pin"?"Passcode":"Pattern")+' ready. <button type="button" class="lnk">Choose another</button></p>';inp.querySelector(".lnk").onclick=inputs})}
segs.forEach(function(s){s.onclick=function(){kind=s.dataset.k;inputs()}});
function pw(){return{password:box.querySelector(".lpw").value,code:TWO?box.querySelector(".lpc").value:""}}
async function run(body,btn){e.textContent="";if(!body.password){e.textContent="Type your account password to confirm.";return}btn.disabled=true;try{await post("/t/"+id+"/api/passlock",body);location.reload()}catch(x){e.textContent=x.message;btn.disabled=false}}
var go=document.createElement("button");go.type="button";go.className="btn pri";go.textContent=cur?"Change the lock":"Turn the lock on";
go.onclick=function(){var s=secret;if(kind==="passphrase"){var a=inp.querySelector(".p1").value,c=inp.querySelector(".p2").value;if(a.length<6){e.textContent="Use at least 6 characters. A few ordinary words in a row is a good passphrase.";return}if(a!==c){e.textContent="The two passphrases don't match.";return}s=a}else if(!s){e.textContent=kind==="pin"?"Enter the passcode twice first.":"Draw the pattern twice first.";return}
var o=pw();o.action=cur?"change":"on";o.kind=kind;o.passphrase=s;run(o,go)};
bb.appendChild(go);
if(cur){var rm=document.createElement("button");rm.type="button";rm.className="btn ghost danger";rm.textContent="Remove the lock";rm.onclick=function(){var o=pw();o.action="off";run(o,rm)};bb.appendChild(rm)}
var cl=document.createElement("button");cl.type="button";cl.className="btn ghost";cl.textContent="Cancel";cl.onclick=function(){p.remove()};bb.appendChild(cl);
inputs();}});
document.querySelectorAll("[data-leave]").forEach(b=>b.onclick=async()=>{const li=b.closest("li");if(b.dataset.sure!=="1"){b.dataset.sure="1";b.textContent="Leave? Press again";setTimeout(()=>{b.dataset.sure="";b.textContent="Leave"},4000);return}b.disabled=true;try{await post("/api/members/leave",{tree:b.dataset.leave});li.remove()}catch(x){err.textContent=x.message;b.disabled=false}});
document.querySelectorAll("[data-haccept]").forEach(b=>b.onclick=async()=>{if(b.dataset.sure!=="1"){b.dataset.sure="1";b.textContent="Accept? Press again";setTimeout(()=>{b.dataset.sure="";b.textContent="Accept"},4000);return}b.disabled=true;try{const j=await post("/api/handover/accept",{tree:b.dataset.haccept});location.href=j.url}catch(x){err.textContent=x.message;b.disabled=false}});
document.querySelectorAll("[data-hdecline]").forEach(b=>b.onclick=async()=>{b.disabled=true;try{await post("/api/handover/decline",{tree:b.dataset.hdecline});b.closest("li").remove()}catch(x){err.textContent=x.message;b.disabled=false}});
document.querySelectorAll("[data-restore]").forEach(b=>b.onclick=async()=>{b.disabled=true;try{await post("/api/trees/restore",{id:b.dataset.restore});location.reload()}catch(x){err.textContent=x.message;b.disabled=false}});
`;
  return shell("My trees", body, script, true, 200, false, '<script src="/site/lockpad.js"></script>');
}

// ---- deleting an account (My trees > Delete account, or Settings > General) ----
// For good, no 30-day bin. Each tree the account owns is either handed to a co-owner (the one who joined first)
// or deleted with everything behind it: saved versions, share links, invites, comments, suggestions, attached
// files and backups (D1 rows and R2 objects). Then the account itself goes: sessions, 2 Factor Authentication and recovery
// codes, reset links, the Google Drive connection (the token is revoked at Google too), and its place in trees
// other people shared. Comments it left on other trees stay, unlinked; its email is taken off their change log.
// The main family tree's owner can delete their account too (person, Dec 11): the page warns first. With a co-owner the
// tree goes to them (and with it /admin, when ADMIN_EMAILS isn't set); without one it is emptied and left as a deleted
// row, so it is never re-made from the starting copy and the /claim link stops working.
const GONE_NAME = "Deleted account";

// the confirmation every delete asks for: DELETE typed, the password, and the 2 Factor Authentication code when it's on
async function deleteCheck(env, user, body) {
  const key = "del:u:" + user.id;
  if (await tooMany(env, key, 10)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  if (String(body.confirm || "").trim().toUpperCase() !== "DELETE") return json({ error: "Type DELETE to confirm." }, 400);
  const u = await totpUser(env, user.id);
  const pw = await env.DB.prepare("SELECT pass FROM users WHERE id = ?").bind(user.id).first();
  if (!(await checkPassword(String(body.password || ""), pw.pass))) { await failed(env, key); return json({ error: "That password isn't right." }, 401); }
  if (u.totp_on && !(await secondFactor(env, u, body.code))) { await failed(env, key); return json({ error: "That code isn't right. Type the newest code from your app, or your recovery code." }, 401); }
  return null;
}

// Recently deleted > Delete now: a binned tree goes for good straight away
async function purgeNow(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const t = await env.DB.prepare("SELECT id FROM trees WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL").bind(String(body.id || ""), user.id).first();
  if (!t) return json({ error: "That tree can't be found in Recently deleted." }, 404);
  const bad = await deleteCheck(env, user, body);
  if (bad) return bad;
  await purgeTree(env, t.id);
  return json({ ok: true });
}

async function accountPlan(env, user) {
  const owned = (await env.DB.prepare("SELECT id, data, deleted_at FROM trees WHERE owner_id = ? ORDER BY updated_at DESC").bind(user.id).all()).results;
  const trees = [];
  for (const t of owned) {
    const heir = t.deleted_at ? null : await env.DB.prepare("SELECT m.id AS mid, m.user_id, u.name, u.email FROM members m JOIN users u ON u.id = m.user_id WHERE m.tree_id = ? AND m.role = 'owner' AND m.removed_at IS NULL AND m.joined_at IS NOT NULL AND m.user_id != ? ORDER BY m.joined_at LIMIT 1").bind(t.id, user.id).first();
    trees.push({ id: t.id, title: shownTitle(t.id, t.data), binned: !!t.deleted_at, heir: heir ? { mid: heir.mid, id: heir.user_id, name: cleanName(heir.name || "") || heir.email.split("@")[0] } : null });
  }
  const shared = (await env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE user_id = ? AND removed_at IS NULL AND joined_at IS NOT NULL").bind(user.id).first()).n;
  const drive = !!(await env.DB.prepare("SELECT 1 AS ok FROM cloud_links WHERE user_id = ?").bind(user.id).first());
  return { trees, shared, drive, family: trees.some((t) => t.id === FAMILY) };
}

// every R2 object under a prefix (attached files t/<tree>/..., backups backups/<tree>/...)
async function dropPrefix(env, prefix) {
  if (!env.FILES) return;
  let cursor;
  do {
    const page = await env.FILES.list({ prefix, cursor, limit: 1000 });
    if (page.objects.length) await env.FILES.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

async function purgeTree(env, id) {
  await dropPrefix(env, "t/" + id + "/");
  await dropPrefix(env, "backups/" + id + "/");
  // the main family tree keeps an empty, deleted row: without it loadTree would re-make it from the starting copy
  const last = id === FAMILY
    ? env.DB.prepare("UPDATE trees SET owner_id = NULL, data = '{}', version = version + 1, deleted_at = ?, updated_by = ?, hand_to = NULL, hand_at = NULL, hand_keep = NULL, show_dead = NULL WHERE id = ?").bind(now(), GONE_NAME, id)
    : env.DB.prepare("DELETE FROM trees WHERE id = ?").bind(id);
  await env.DB.batch(["versions", "links", "members", "files", "backups", "comments", "cloud_trees", "link_opens"].map((tb) => env.DB.prepare("DELETE FROM " + tb + " WHERE tree_id = ?").bind(id)).concat([last]));
  try { await env.DB.prepare("DELETE FROM requests WHERE tree_id = ?").bind(id).run(); } catch {} // made the first time someone suggests a change
}

async function deleteAccount(request, env, url, user) {
  if (!user) return json({ error: "signed_out" }, 401);
  const body = await readJson(request, url);
  const bad = await deleteCheck(env, user, body);
  if (bad) return bad;
  await wipeAccount(env, user, false);
  return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
}

// Takes an account and all its access away. A tree with a joined co-owner goes to the one who joined first.
// A tree with no co-owner is deleted for good (a deleted account) or, when keepTrees is on (starting over with the
// same email), is KEPT as a tree with no owner: its share links, invites and saved versions go on working, and the
// new account does not get it. Trees already in Recently deleted are always purged.
async function wipeAccount(env, user, keepTrees) {
  const key = "del:u:" + user.id;
  const plan = await accountPlan(env, user);
  const t = now();
  for (const tr of plan.trees) {
    if (tr.heir) {
      await env.DB.batch([
        env.DB.prepare("UPDATE trees SET owner_id = ?, hand_to = NULL, hand_at = NULL, hand_keep = NULL, pass_lock = NULL, pass_kind = NULL WHERE id = ? AND owner_id = ?").bind(tr.heir.id, tr.id, user.id),
        env.DB.prepare("UPDATE members SET removed_at = ?, invite = NULL WHERE id = ?").bind(t, tr.heir.mid),
      ]);
    } else if (keepTrees && !tr.binned) {
      await env.DB.prepare("UPDATE trees SET owner_id = NULL, hand_to = NULL, hand_at = NULL, hand_keep = NULL WHERE id = ? AND owner_id = ?").bind(tr.id, user.id).run();
    } else await purgeTree(env, tr.id);
  }
  await endForDeletion(env, user.id); // ends a Plus subscription so it isn't billed again
  const links = (await env.DB.prepare("SELECT provider, token FROM cloud_links WHERE user_id = ?").bind(user.id).all()).results;
  for (const l of links) { if (cloudReady(env, l.provider)) { try { await cloudRevoke(env, l.provider, await unseal(env, l.provider, l.token)); } catch {} } }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM cloud_links WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM cloud_trees WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM members WHERE user_id = ?").bind(user.id),
    env.DB.prepare("UPDATE trees SET hand_to = NULL, hand_at = NULL, hand_keep = NULL WHERE hand_to = ?").bind(user.id),
    env.DB.prepare("UPDATE comments SET by_user = NULL WHERE by_user = ?").bind(user.id),
    env.DB.prepare("UPDATE versions SET saved_by = ? WHERE saved_by = ?").bind(GONE_NAME, user.email),
    env.DB.prepare("UPDATE trees SET updated_by = ? WHERE updated_by = ?").bind(GONE_NAME, user.email),
    env.DB.prepare("UPDATE files SET created_by = NULL WHERE created_by = ?").bind(user.email),
    env.DB.prepare("DELETE FROM resets WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM logins WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM passkeys WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM pk_challenges WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM attempts WHERE key IN (?, ?, ?)").bind("em:" + user.email, key, "2fs:u:" + user.id),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
  try { await env.DB.prepare("UPDATE requests SET by_user = NULL WHERE by_user = ?").bind(user.id).run(); } catch {}
}

// Full backup of one tree the signed-in person owns, for the "Export now" window on the delete pages.
async function exportOwnTree(env, user, id) {
  if (!user) return json({ error: "signed_out" }, 401);
  const t = await env.DB.prepare("SELECT id, data FROM trees WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").bind(id, user.id).first();
  if (!t) return json({ error: "not_found" }, 404);
  if (isVaultText(t.data)) return json({ error: "A Vault tree is exported from inside the tree (Tools > Import or export), where it can be opened." }, 409);
  const name = (shownTitle(t.id, t.data).replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "family-tree") + "-backup.json";
  return new Response(JSON.stringify(JSON.parse(t.data), null, 1), { headers: { ...privateHeaders("application/json; charset=utf-8"), "content-disposition": 'attachment; filename="' + name + '"' } });
}

async function deleteAccountPage(env, user, admin) {
  const plan = await accountPlan(env, user);
  const u = await totpUser(env, user.id);
  const live = plan.trees.filter((t) => !t.binned);
  const treeItems = live.map((t) => `<li><div><b>${escHtml(t.title)}</b><small>${t.heir ? `Goes to ${escHtml(t.heir.name)}, its co-owner. They become its owner.` : "Deleted for good"}</small></div></li>`).join("");
  const binned = plan.trees.length - live.length;
  const top = `<div class="top"><a href="/account">← My trees</a><span>${escHtml(user.email)}</span></div>`;
  const fam = plan.trees.find((t) => t.id === FAMILY);
  const body = `${top}
<h1>Delete your account</h1>
<p class="sub">This can't be undone. Once it's done, nothing can bring your account or its trees back.</p>
${fam ? `<div class="warn" role="note"><b>You own the main family tree</b>${fam.heir ? "It goes to its co-owner, shown below. Your access to the site owner page ends." : "It is deleted for good with everything in it, and your access to the site owner page ends. Nothing can bring it back."}</div>`
  : admin ? `<div class="warn" role="note"><b>You're a site owner</b>Deleting this account also ends your access to the site owner page.</div>` : ""}
<h2 class="binh">What happens</h2>
<ul class="gone">
${live.length ? `<li>Your trees are deleted for good, with their saved versions, attached files, backups, share links and invites. A tree with a co-owner goes to them instead.</li>` : `<li>You don't own any trees, so no trees are deleted.</li>`}
${binned ? `<li>Trees in Recently deleted are gone for good once you press “Delete my account for good” at the bottom of this page. They can’t be brought back.</li>` : ""}
${plan.shared ? `<li>You leave the trees other people shared with you. Their trees stay as they are.</li>` : ""}
${plan.drive ? `<li>Your Google Drive connection is removed. Copies already in your Drive stay there.</li>` : ""}
<li>Comments you left on other people's trees stay, but your email is taken off them and off their change history.</li>
<li>${u.totp_on ? "You're signed out everywhere, and your recovery code and 2 Factor Authentication stop working." : "You're signed out everywhere, and your recovery code stops working."}</li>
</ul>
${treeItems ? `<h2 class="binh">Your trees</h2><ul class="trees">${treeItems}</ul>` : ""}
<p class="sub" style="text-align:left">Want a copy first? Use Export now, or open a tree and use Import or export, then Full backup.</p>
${live.length ? `<p><button class="btn" type="button" id="expNow">Export now</button></p>
<dialog id="expDlg" aria-labelledby="expH" style="max-width:520px;width:calc(100% - 32px);border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);padding:20px">
<h2 id="expH" class="binh" style="margin-top:0">Export your trees</h2>
<p class="sub" style="text-align:left">Download a full backup of each tree you own. Nothing is deleted by doing this.</p>
<ul class="trees">${live.map((t) => `<li style="flex-wrap:wrap"><div><b>${escHtml(t.title)}</b><small>Full backup, a .json file with everything in the tree</small></div><div class="acts"><a class="btn" href="/api/account/export/${encodeURIComponent(t.id)}" download>Download</a><button class="btn" type="button" data-more="${escHtml(t.id)}" aria-expanded="false">More formats</button></div></li>`).join("")}</ul>
<p style="text-align:right;margin:0"><button class="btn" type="button" id="expX">Close</button></p></dialog>` : ""}
<h2 class="binh">Confirm</h2>
<form id="f" novalidate>
<label>Type DELETE to confirm<input type="text" name="confirm" autocomplete="off" spellcheck="false" autocapitalize="characters" required></label>
<label>Password<input type="password" name="password" autocomplete="current-password" required></label>
${u.totp_on ? `<label>6-digit code from your app, or your recovery code<input type="text" name="code" autocomplete="one-time-code" spellcheck="false" required></label>${await pkStepLink(env, user.id)}` : ""}
<p class="err" id="err" role="alert"></p>
<button class="btn danger solid full" type="submit" disabled>Delete my account for good</button>
<a class="btn full" href="/account" style="margin-top:10px">Cancel</a>
</form>
<div id="done" hidden><div class="warn" role="status" style="border-color:var(--line);background:var(--paper)"><b style="color:var(--ink)">Your account has been deleted.</b>Thank you for keeping your family's story with us.</div><a class="btn pri full" href="/">Go to the front page</a></div>`;
  const script = `${POST_JSON}${PASSKEY_JS}${PKSTEP_JS}
const f=document.getElementById("f"),err=document.getElementById("err"),go=f.querySelector("[type=submit]");
const dlg=document.getElementById("expDlg");if(dlg){document.getElementById("expNow").onclick=()=>dlg.showModal();document.getElementById("expX").onclick=()=>dlg.close();dlg.querySelectorAll("[data-more]").forEach(b=>b.onclick=()=>{const li=b.closest("li"),old=li.querySelector("iframe");if(old){old.remove();b.setAttribute("aria-expanded","false");return}dlg.querySelectorAll("li iframe").forEach(x=>{x.remove()});dlg.querySelectorAll("[data-more]").forEach(x=>x.setAttribute("aria-expanded","false"));const fr=document.createElement("iframe");fr.src="/t/"+encodeURIComponent(b.dataset.more)+"?export=1";fr.setAttribute("style","flex-basis:100%;width:100%;height:430px;border:1px solid var(--line);border-radius:8px;margin-top:10px;background:var(--card)");li.appendChild(fr);b.setAttribute("aria-expanded","true")})}
const ready=()=>{go.disabled=f.confirm.value.trim().toUpperCase()!=="DELETE"||!f.password.value};
f.addEventListener("input",ready);
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";if(go.disabled)return;go.disabled=true;
try{await post("/api/account/delete",{confirm:f.confirm.value,password:f.password.value,code:f.code?f.code.value:""});
try{["fr-pages-v1","fr-static-v1"].forEach(k=>caches.delete(k))}catch(x){}
document.querySelectorAll("main>:not(.mark):not(a):not(#done)").forEach(n=>n.hidden=true);document.querySelector("main>.top").hidden=true;document.getElementById("done").hidden=false}
catch(x){err.textContent=x.message;ready()}});`;
  return shell("Delete account", body, script, false, 200, true);
}

// deleting one tree (My trees > Delete): the same window as Delete account, but the tree goes to Recently deleted
async function deleteTreePage(env, user, id) {
  const t = await env.DB.prepare("SELECT id, data, deleted_at FROM trees WHERE id = ? AND owner_id = ?").bind(id, user.id).first();
  if (!t) return messagePage(404, "Tree not found", "There's no tree at this address in your account.", user);
  const u = await totpUser(env, user.id), now = !!t.deleted_at; // already in Recently deleted: this deletes it for good
  const body = `<div class="top"><a href="/account">← My trees</a><span>${escHtml(user.email)}</span></div>
<h1>${now ? "Delete this tree for good" : "Delete this tree"}</h1>
<p class="sub" data-i18n-skip><b>${escHtml(shownTitle(t.id, t.data))}</b></p>
${now ? `<div class="warn" role="note"><b>We can't bring it back</b>Once it's gone, the site keeps no copy of it, backups included, so nobody can restore it. Copies you saved yourself, such as in your Google Drive, stay yours.</div>` : ""}
${t.id === FAMILY && !now ? `<div class="warn" role="note"><b>This is the main family tree</b>Nobody can open it while it's deleted, including relatives with links. Bring it back from Recently deleted within 30 days if you change your mind.</div>` : ""}
<h2 class="binh">What happens</h2>
<ul class="gone">
${now ? `<li>The tree is deleted for good straight away, with its saved versions, attached files, backups, share links and invites. It can't be brought back.</li>` : `<li>The tree moves to Recently deleted on My trees. You can bring it back for 30 days. After that it's gone for good.</li>
<li>Its share links, invites and Ask a relative links stop working while it's deleted.</li>
<li>Relatives you invited, and any co-owners, can't open it while it's deleted.</li>`}
</ul>
<h2 class="binh">Confirm</h2>
<form id="f" novalidate>
<label>Type DELETE to confirm<input type="text" name="confirm" autocomplete="off" spellcheck="false" autocapitalize="characters" required></label>
<label>Password<input type="password" name="password" autocomplete="current-password" required></label>
${u.totp_on ? `<label>6-digit code from your app, or your recovery code<input type="text" name="code" autocomplete="one-time-code" spellcheck="false" required></label>${await pkStepLink(env, user.id)}` : ""}
<p class="err" id="err" role="alert"></p>
<button class="btn danger solid full" type="submit" disabled>${now ? "Delete this tree for good" : "Delete this tree"}</button>
<a class="btn full" href="/account" style="margin-top:10px">Cancel</a>
</form>`;
  const script = `${POST_JSON}${PASSKEY_JS}${PKSTEP_JS}
const f=document.getElementById("f"),err=document.getElementById("err"),go=f.querySelector("[type=submit]");
const ready=()=>{go.disabled=f.confirm.value.trim().toUpperCase()!=="DELETE"||!f.password.value};
f.addEventListener("input",ready);
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";if(go.disabled)return;go.disabled=true;
try{await post(${JSON.stringify(now ? "/api/trees/purge" : "/t/" + t.id + "/api/delete")},{id:${JSON.stringify(t.id)},confirm:f.confirm.value,password:f.password.value,code:f.code?f.code.value:""});location.href="/account"}
catch(x){err.textContent=x.message;ready()}});`;
  return shell("Delete tree", body, script, false, 200, true);
}

// ---- lost the recovery code too: start over with the same email -----------
// A link goes to the email address (Resend, RESEND_API_KEY + MAIL_FROM set in Cloudflare), which proves the address is
// theirs. Opening it and choosing a password wipes the old account (see wipeAccount: no tree is deleted, a tree
// nobody else co-owns just has no owner afterwards) and makes a new account with the same email and name.
// The main family tree's owner is left out: that account is reset from /admin.
const RESTART_MINUTES = 60;

async function sendMail(env, to, subject, text, headers) {
  if (!env.RESEND_API_KEY) return false;
  const from = env.MAIL_FROM || "Family Remnants <no-reply@familyremnants.com>";
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ from, to: [to], subject, text, ...(headers ? { headers } : {}) }) });
    return r.ok;
  } catch { return false; }
}

function lostCodePage(env) {
  const on = !!env.RESEND_API_KEY;
  const body = `
<h1>Start over</h1>
<p class="sub">Lost your recovery code and forgot your password? We can email a link to the address you signed up with. Opening it lets you make a new account with that same email.</p>
<div class="warn" role="note"><b>This removes your old account.</b>Your login, 2 Factor Authentication, recovery code, Plus subscription and your place in other people's trees are all removed. The trees themselves are not deleted: a tree with a co-owner passes to them, and a tree nobody else co-owns stays as it is with no owner, and its share links keep working.</div>
${on ? `<form id="f" novalidate>
<label>Email<input type="email" name="email" autocomplete="email" required></label>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">Email me a link</button>
</form>` : `<p class="err">Starting over by email isn't switched on yet. Ask the person who runs this site to reset your account.</p>`}
<p class="alt"><a href="/forgot">Back</a></p>`;
  const script = on ? `${POST_JSON}
const f=document.getElementById("f"),err=document.getElementById("err");
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";const b=f.querySelector("button");b.disabled=true;
try{await post("/api/lost-code",{email:f.email.value});f.innerHTML='<p class="sub">If there is an account with that email, a link is on its way. It works once and runs out in ${RESTART_MINUTES} minutes. Check your spam folder too.</p>'}
catch(x){err.textContent=x.message;b.disabled=false}});` : "";
  return shell("Start over", body, script, false, 200, true);
}

// the same answer whether or not the address has an account, so this can't be used to find out who has one
async function lostCodeAsk(request, env, url) {
  const body = await readJson(request, url);
  const email = cleanEmail(body.email);
  if (!env.RESEND_API_KEY) return json({ error: "Starting over by email isn't switched on yet." }, 503);
  if (!okEmail(email)) return json({ error: "Enter the email address you signed up with." }, 400);
  const ip = "lc:ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if ((await tooMany(env, "lc:em:" + email, 3)) || (await tooMany(env, ip, 10))) return json({ error: "Too many tries. Wait an hour and try again." }, 429);
  await failed(env, "lc:em:" + email, 60);
  await failed(env, ip, 60);
  const u = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  if (u && !(await env.DB.prepare("SELECT 1 AS ok FROM trees WHERE id = ? AND owner_id = ?").bind(FAMILY, u.id).first())) {
    const token = newKey() + newKey(), t = now();
    await env.DB.batch([
      env.DB.prepare("UPDATE restarts SET used_at = ? WHERE email = ? AND used_at IS NULL").bind(t, email),
      env.DB.prepare("INSERT INTO restarts (id, email, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), email, t, new Date(Date.now() + RESTART_MINUTES * 60e3).toISOString()),
    ]);
    await sendMail(env, email, "Start over on Family Remnants",
      `Someone asked to start over with this email address on Family Remnants. If that was you, open this link within ${RESTART_MINUTES} minutes:\n\n${url.origin}/lost-code/${token}\n\nIt removes your old account (login, recovery code, Plus subscription, access to other people's trees) and lets you make a new one with the same email. No tree is deleted.\n\nIf it wasn't you, ignore this email. Nothing happens unless the link is opened.`);
  }
  return json({ ok: true });
}

async function findRestart(env, token) {
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token || "")) return null;
  return env.DB.prepare("SELECT id, email FROM restarts WHERE id = ? AND used_at IS NULL AND expires_at > ?").bind(await sha256(token), now()).first();
}

function restartPage(env, token, user) {
  return findRestart(env, token).then((r) => {
    if (!r) return messagePage(410, "This link doesn't work", "It has already been used, has run out, or was copied wrong. Ask for a new one.", user);
    const body = `
<h1>Start over</h1>
<p class="sub">For <b>${escHtml(r.email)}</b>. Choose a password for your new account.</p>
<div class="warn" role="note"><b>This removes your old account for good.</b>Its login, 2 Factor Authentication, recovery code, Plus subscription and place in other people's trees go. No tree is deleted: one with a co-owner passes to them, and one nobody else co-owns stays as it is, with no owner.</div>
<form id="f" novalidate>
<input type="email" name="email" autocomplete="username" value="${escHtml(r.email)}" hidden>
<label>New password <small style="font-weight:400;color:var(--muted)">(at least 8 characters)</small><input type="password" name="password" autocomplete="new-password" required></label>
<label>Type it again<input type="password" name="again" autocomplete="new-password" required></label>
<label class="check"><input type="checkbox" name="ok"> I understand my old account will be removed.</label>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">Remove old account and start over</button>
</form>`;
    const script = `${POST_JSON}
${CODE_JS}
const f=document.getElementById("f"),err=document.getElementById("err");
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";
if(f.password.value!==f.again.value){err.textContent="The two passwords don't match.";f.again.focus();return}
if(!f.ok.checked){err.textContent="Tick the box to confirm.";return}
const b=f.querySelector("button");b.disabled=true;
try{const j=await post("/api/lost-code/finish",{token:${JSON.stringify(token).replace(/</g, "\\u003c")},password:f.password.value});
showCode(j.code,${JSON.stringify(r.email).replace(/</g, "\\u003c")},"/account","Your new account is ready and you're logged in. Here is its recovery code. We show it only this once.")}
catch(x){err.textContent=x.message;b.disabled=false}});`;
    return shell("Start over", body, script, false, 200, true);
  });
}

async function lostCodeFinish(request, env, url) {
  const body = await readJson(request, url);
  const ip = "lc:ip:" + (request.headers.get("cf-connecting-ip") || "local");
  if (await tooMany(env, ip, 10)) return json({ error: "Too many tries. Wait an hour and try again." }, 429);
  const r = await findRestart(env, String(body.token || ""));
  if (!r) { await failed(env, ip, 60); return json({ error: "This link has been used, has run out, or was copied wrong. Ask for a new one." }, 410); }
  const password = String(body.password || "");
  const bad = passwordProblem(password);
  if (bad) return json({ error: bad }, 400);
  const old = await env.DB.prepare("SELECT id, email, name FROM users WHERE email = ?").bind(r.email).first();
  if (old && (await env.DB.prepare("SELECT 1 AS ok FROM trees WHERE id = ? AND owner_id = ?").bind(FAMILY, old.id).first())) return json({ error: "This account owns the main family tree, so it can't be replaced this way. Ask the site owner for a reset link." }, 403);
  // used up first, so the same link can't be run twice
  const used = await env.DB.prepare("UPDATE restarts SET used_at = ? WHERE id = ? AND used_at IS NULL").bind(now(), r.id).run();
  if (!used.meta || used.meta.changes !== 1) return json({ error: "This link has already been used. Ask for a new one." }, 410);
  if (old) await wipeAccount(env, old, true);
  const id = "u_" + newKey(), code = newCode();
  await env.DB.prepare("INSERT INTO users (id, email, name, pass, created_at, recovery) VALUES (?, ?, ?, ?, ?, ?)").bind(id, r.email, (old && old.name) || null, await hashPassword(password), now(), await codeHash(id, code)).run();
  return json({ ok: true, code }, 201, { "set-cookie": await startSession(env, id) });
}

// ---- forgotten passwords: pages -----------------------------------------

function forgotPage() {
  const body = `
<h1>Forgot your password?</h1>
<p class="sub">Enter your email and the recovery code you saved when you made your account. Then choose a new password.</p>
<form id="f" novalidate>
<label>Email<input type="email" name="email" autocomplete="email" required></label>
<label>Recovery code<input class="codein" type="text" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" required></label>
<label>New password <small style="font-weight:400;color:var(--muted)">(at least 8 characters)</small><input type="password" name="password" autocomplete="new-password" required></label>
<label>Type it again<input type="password" name="again" autocomplete="new-password" required></label>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">Set new password</button>
</form>
<p class="alt">Remembered it? <a href="/login">Log in</a></p>
<p class="alt">Lost your recovery code too? <a href="/lost-code">Start over with a new account</a></p>`;
  const script = `${POST_JSON}
${CODE_JS}
const f=document.getElementById("f"),err=document.getElementById("err");
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";
if(f.password.value!==f.again.value){err.textContent="The two passwords don't match.";f.again.focus();return}
const b=f.querySelector("button");b.disabled=true;
try{const em=f.email.value.trim().toLowerCase(),j=await post("/api/recover",{email:em,code:f.code.value,password:f.password.value});
showCode(j.code,em,"/account","Your password is changed and you're logged in. Your old recovery code no longer works, so here is a new one. We show it only this once.")}
catch(x){err.textContent=x.message;b.disabled=false}});`;
  return shell("Forgot password", body, script, false, 200, true);
}

function recoveryPage(user, url) {
  const next = safeNext(url.searchParams.get("next")) || "/account";
  const nextJs = JSON.stringify(next).replace(/</g, "\\u003c"), emailJs = JSON.stringify(user.email).replace(/</g, "\\u003c");
  if (needsCode(user)) {
    // asked before carrying on: make a code straight away and show it
    const body = `<h1>Save your recovery code</h1><p class="sub">Making your code…</p><p class="err" id="err" role="alert"></p>`;
    const script = `${POST_JSON}
${CODE_JS}
post("/api/recovery/new",{}).then(j=>showCode(j.code,${emailJs},${nextJs},"We've added recovery codes. If you ever forget your password, this code lets you set a new one. Save it before you carry on. We show it only this once.")).catch(x=>{document.getElementById("err").textContent=x.message+" Reload the page to try again."});`;
    return shell("Save your recovery code", body, script);
  }
  const when = new Date(user.recovery_ok).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const body = `
<h1>Your recovery code</h1>
<p class="sub">You saved a recovery code on ${escHtml(when)}. For safety it can't be shown again. If you've lost it, make a new one. Your old code stops working straight away.</p>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="button" id="mk">Make a new recovery code</button>
<p class="alt"><a href="${escHtml(next)}">Back</a></p>`;
  const script = `${POST_JSON}
${CODE_JS}
document.getElementById("mk").onclick=async e=>{e.target.disabled=true;try{const j=await post("/api/recovery/new",{});showCode(j.code,${emailJs},${nextJs},"Here is your new recovery code. Your old one no longer works. We show this one only once.")}catch(x){document.getElementById("err").textContent=x.message;e.target.disabled=false}};`;
  return shell("Recovery code", body, script);
}

// "Use a passkey instead" under a 2 Factor code box, when the account has a passkey (the passkey check stands in for the code, once)
async function pkStepLink(env, userId) {
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM passkeys WHERE user_id = ?").bind(userId).first();
  return n && n.n ? `<p class="alt" style="margin:-6px 0 14px;text-align:left"><button type="button" class="linkish" data-pkstep>Use a passkey instead</button></p>` : "";
}
const PK_SECTION = (two) => `
<h2 class="binh" id="passkeys" style="margin-top:28px">Passkeys and fingerprint</h2>
<p class="sub" style="text-align:left">Log in with your fingerprint, face or screen lock instead of typing a password. Your password and recovery code still work too.</p>
<p class="err" id="pkNo" role="alert" hidden>This browser or device can't use passkeys.</p>
<ul class="trees" id="pkList"></ul>
<form id="pkf" novalidate hidden>
<label id="pkNameL">Name this passkey (optional)<input type="text" name="name" maxlength="40" placeholder="My phone" autocomplete="off"></label>
<label>Password<input type="password" name="password" autocomplete="current-password" required></label>
${two ? `<label>6-digit code from your app, or your recovery code<input type="text" name="code" autocomplete="one-time-code" spellcheck="false" required></label>` : ""}
<p class="err" id="pkErr" role="alert"></p>
<button class="btn pri full" type="submit" id="pkGo">Add a passkey</button>
<button class="btn full" type="button" id="pkCancel" style="margin-top:10px">Cancel</button>
</form>
<button class="btn full" type="button" id="pkAdd">Add a passkey</button>`;
const PK_MANAGE_JS = String.raw`(function(){var list=document.getElementById("pkList");if(!list)return;
var f=document.getElementById("pkf"),er=document.getElementById("pkErr"),addB=document.getElementById("pkAdd"),mode="add",target="";
if(!PK.ok){document.getElementById("pkNo").hidden=false;addB.hidden=true}
function fmt(t){try{return new Date(t).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"})}catch(e){return ""}}
async function load(){var r=await fetch("/api/passkey/list",{credentials:"same-origin"}),j=await r.json();list.textContent="";
(j.passkeys||[]).forEach(function(p){var li=document.createElement("li"),d=document.createElement("div"),b=document.createElement("b"),s=document.createElement("small"),a=document.createElement("span"),x=document.createElement("button");
b.textContent=p.name;s.textContent="Added "+fmt(p.created)+(p.last?" · Last used "+fmt(p.last):"");d.append(b,s);a.className="acts";x.type="button";x.className="btn ghost danger";x.textContent="Remove";
x.onclick=function(){open("remove",p.id)};a.append(x);li.append(d,a);list.append(li)})}
function open(m,id){mode=m;target=id||"";f.hidden=false;addB.hidden=true;er.textContent="";f.reset();document.getElementById("pkNameL").hidden=m==="remove";document.getElementById("pkGo").textContent=m==="remove"?"Remove this passkey":"Add a passkey";f.password.focus()}
function close(){f.hidden=true;addB.hidden=!PK.ok}
addB.onclick=function(){open("add")};document.getElementById("pkCancel").onclick=close;
f.addEventListener("submit",async function(e){e.preventDefault();er.textContent="";var b=document.getElementById("pkGo");if(b.disabled)return;b.disabled=true;
try{if(mode==="remove")await post("/api/passkey/delete",{id:target,password:f.password.value,code:f.code?f.code.value:""});
else await PK.add(f.password.value,f.code?f.code.value:"",f.name.value);close();await load()}
catch(x){er.textContent=x.message}b.disabled=false});
load()})();`;
const PKSTEP_JS = String.raw`document.querySelectorAll("[data-pkstep]").forEach(function(b){b.onclick=async function(){var f=b.closest("form"),er=f.querySelector(".err");er.textContent="";
try{var t=await PK.stepup();f.code.type="password";f.code.value=t;b.textContent="Passkey checked. Now press the button below."}catch(x){er.textContent=x.message}}});`;

// Account > 2 Factor Authentication: set it up with an authenticator app, or turn it off
async function securityPage(env, user) {
  const u = await totpUser(env, user.id);
  const emailJs = JSON.stringify(user.email).replace(/</g, "\\u003c");
  if (u.totp_on) {
    const when = new Date(u.totp_on).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const body = `
<div class="top"><a href="/account">← My trees</a><span>${escHtml(user.email)}</span></div>
<h1>2 Factor Authentication is on</h1>
<p class="sub">Since ${escHtml(when)}. Logging in takes your password and then the 6-digit code from your authenticator app.</p>
<div class="warn" role="note" style="border-color:var(--line);background:var(--paper)"><b style="color:var(--ink)">Lost your phone?</b>Your recovery code works in place of the app code. It signs you in and turns 2 Factor Authentication off, so you can set it up again on the new phone.</div>
<h2 class="binh">Turn it off</h2>
<form id="f" novalidate>
<label>Password<input type="password" name="password" autocomplete="current-password" required></label>
<label>6-digit code from your app, or your recovery code<input type="text" name="code" autocomplete="one-time-code" spellcheck="false" required></label>
${await pkStepLink(env, user.id)}
<p class="err" id="err" role="alert"></p>
<button class="btn danger full" type="submit">Turn off 2 Factor Authentication</button>
</form>
${PK_SECTION(true)}`;
    const script = `${POST_JSON}${PASSKEY_JS}${PKSTEP_JS}${PK_MANAGE_JS}
${CODE_JS}
const f=document.getElementById("f"),err=document.getElementById("err");
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";const b=f.querySelector("button");b.disabled=true;
try{const j=await post("/api/2fa/disable",{password:f.password.value,code:f.code.value});
if(j.code)showCode(j.code,${emailJs},"/security","2 Factor Authentication is off. You used your recovery code, so it no longer works. Here is a new one. We show it only this once.");else location.reload()}
catch(x){err.textContent=x.message;b.disabled=false}});`;
    return shell("2 Factor Authentication", body, script, false, 200, true);
  }
  const body = `
<div class="top"><a href="/account">← My trees</a><span>${escHtml(user.email)}</span></div>
<h1>2 Factor Authentication</h1>
<p class="sub">An extra lock on your account. After your password, you type a 6-digit code from an app on your phone, so someone who learns your password still can't get in.</p>
<div id="s0">
<ol class="steps"><li>Get a free authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator, or the Passwords app on an iPhone.</li><li>Press Set up, then scan the square code with the app.</li><li>Type the code the app shows to turn it on.</li></ol>
<p class="err" id="err0" role="alert"></p>
<button class="btn pri full" type="button" id="go">Set up 2 Factor Authentication</button>
</div>
<div id="s1" hidden>
<p class="stepn">1. Scan this with your authenticator app</p>
<div class="qr" id="qr" role="img" aria-label="Square code to scan with your authenticator app"></div>
<details class="key"><summary>Can't scan it? Type this key instead</summary><div class="code" id="key"></div><p class="rnote" id="acct"></p></details>
<form id="f" novalidate>
<p class="stepn">2. Type the 6-digit code the app shows</p>
<label class="sr" for="code">6-digit code</label><input id="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" required>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">Turn on 2 Factor Authentication</button>
</form>
</div>
<div id="s2" hidden>
<div class="warn" role="note" style="border-color:color-mix(in srgb,var(--fern) 40%,var(--line));background:color-mix(in srgb,var(--fern) 8%,transparent)"><b style="color:var(--fern)">2 Factor Authentication is on.</b>Every other device has been signed out. Next time you log in, have your phone ready. Keep your recovery code safe too: it's how you get in if you lose your phone.</div>
<a class="btn pri full" href="/account">Back to My trees</a>
</div>
${PK_SECTION(false)}`;
  const script = `${POST_JSON}${PASSKEY_JS}${PK_MANAGE_JS}
const go=document.getElementById("go"),f=document.getElementById("f"),err=document.getElementById("err");
go.onclick=async()=>{go.disabled=true;document.getElementById("err0").textContent="";
try{const j=await post("/api/2fa/start",{});const q=qrcode(0,"M");q.addData(j.uri);q.make();
document.getElementById("qr").innerHTML=q.createSvgTag({cellSize:6,margin:4,scalable:true});
document.getElementById("key").textContent=j.secret.match(/.{1,4}/g).join(" ");document.getElementById("acct").textContent="Account: "+${emailJs}+". Choose \\u201ctime-based\\u201d if the app asks.";
document.getElementById("s0").hidden=true;document.getElementById("s1").hidden=false;f.code.focus()}
catch(x){document.getElementById("err0").textContent=x.message;go.disabled=false}};
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";const b=f.querySelector("button");if(b.disabled)return;b.disabled=true;
try{await post("/api/2fa/enable",{code:f.code.value});document.getElementById("s1").hidden=true;document.getElementById("s2").hidden=false;document.querySelector("h1").textContent="2 Factor Authentication is on"}
catch(x){err.textContent=x.message;b.disabled=false;f.code.select()}});
f.code.addEventListener("input",()=>{if(/^\\d{6}$/.test(f.code.value.replace(/\\s/g,"")))f.requestSubmit()});`;
  return shell("2 Factor Authentication", body, script, false, 200, true, '<script src="/site/vendor/qrcode.js"></script>');
}

async function resetPage(env, token, user) {
  const r = await findReset(env, token);
  if (!r) return messagePage(410, "This reset link doesn't work", "It has already been used, has run out, or was copied wrong. Ask the person who sent it for a new one.", user);
  const body = `
<h1>Set a new password</h1>
<p class="sub">For <b>${escHtml(r.email)}</b>. This link works once.</p>
<form id="f" novalidate>
<input type="email" name="email" autocomplete="username" value="${escHtml(r.email)}" hidden>
<label>New password <small style="font-weight:400;color:var(--muted)">(at least 8 characters)</small><input type="password" name="password" autocomplete="new-password" required></label>
<label>Type it again<input type="password" name="again" autocomplete="new-password" required></label>
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">Set new password</button>
</form>`;
  const script = `${POST_JSON}
${CODE_JS}
const f=document.getElementById("f"),err=document.getElementById("err");
f.addEventListener("submit",async e=>{e.preventDefault();err.textContent="";
if(f.password.value!==f.again.value){err.textContent="The two passwords don't match.";f.again.focus();return}
const b=f.querySelector("button");b.disabled=true;
try{const j=await post("/api/reset",{token:${JSON.stringify(token).replace(/</g, "\\u003c")},password:f.password.value});
showCode(j.code,${JSON.stringify(r.email).replace(/</g, "\\u003c")},"/account","Your password is changed and you're logged in. Here is a new recovery code, so next time you can get back in on your own. We show it only this once.")}
catch(x){err.textContent=x.message;b.disabled=false}});`;
  return shell("Set a new password", body, script, false, 200, true);
}

function agoText(iso) {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  const n = (k, w) => k + " " + w + (k === 1 ? "" : "s") + " ago";
  if (!(d >= 1)) return "today";
  if (d < 31) return n(d, "day");
  if (d < 365) return n(Math.floor(d / 30), "month");
  return n(Math.floor(d / 365), "year");
}

async function adminPage(env, user) {
  const stats = await adminStats(env, db);
  const { results } = await env.DB.prepare("SELECT id, email, name, created_at, recovery, recovery_ok, COALESCE(last_login, (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = users.id)) AS ll FROM users ORDER BY created_at DESC").all();
  const items = results.map((u) => `<li data-q="${escHtml((u.name || "") + " " + u.email).toLowerCase()}"><div><b>${escHtml(u.name || u.email)}</b><small>${escHtml(u.email)} · joined ${escHtml(u.created_at.slice(0, 10))} · ${u.ll ? `<span title="${escHtml(u.ll.slice(0, 16).replace("T", " "))} UTC">last logged in ${escHtml(agoText(u.ll))}</span>` : "last login not recorded yet"} · ${u.recovery && u.recovery_ok ? "recovery code saved" : "no recovery code saved yet"}</small></div><span class="acts"><button class="btn" type="button" data-reset="${escHtml(u.id)}" data-email="${escHtml(u.email)}">Make reset link</button>${u.id === user.id ? "" : `<button class="btn ghost danger" type="button" data-del="${escHtml(u.id)}" data-email="${escHtml(u.email)}">Delete account</button>`}</span></li>`).join("");
  const body = `
<div class="top"><a href="/account">← My trees</a><span>Site owner</span></div>
${stats}
<h1>Password reset links</h1>
<p class="sub">For someone who forgot their password and lost their recovery code. Make a link and send it to them yourself, by text or in person. It works once, for ${RESET_HOURS} hours. Only make one for someone you're sure is the account's owner.</p>
<label class="filter">Find an account<input type="search" id="q" autocomplete="off" placeholder="Name or email"></label>
<ul class="trees">${items}</ul>
<p class="err" id="err" role="alert"></p>`;
  const script = `${POST_JSON}
const err=document.getElementById("err");
document.getElementById("q").oninput=e=>{const v=e.target.value.trim().toLowerCase();document.querySelectorAll("li[data-q]").forEach(li=>{li.hidden=!!v&&!li.dataset.q.includes(v);const n=li.nextElementSibling;if(n&&n.classList.contains("rbox"))n.hidden=li.hidden})};
document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{const em=b.dataset.email;
const v=prompt("This permanently deletes "+em+" and any trees only they own. It can't be undone.\\n\\nType their email to confirm:");
if(v===null)return;b.disabled=true;err.textContent="";
try{await post("/api/admin/delete",{user:b.dataset.del,confirm:v});b.closest("li").remove()}
catch(x){err.textContent=x.message;b.disabled=false}});
document.querySelectorAll("[data-reset]").forEach(b=>b.onclick=async()=>{b.disabled=true;err.textContent="";
try{const j=await post("/api/admin/reset",{user:b.dataset.reset});const li=b.closest("li");let box=li.nextElementSibling;
if(!box||!box.classList.contains("rbox")){box=document.createElement("li");box.className="rbox";box.style.display="block";li.after(box)}
const until=new Date(j.expires).toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit"});
box.innerHTML='<div class="rlink"><input type="text" readonly aria-label="Reset link"><button class="btn pri" type="button">Copy</button></div><p class="rnote"></p>';
const i=box.querySelector("input"),c=box.querySelector("button");i.value=j.url;
box.querySelector(".rnote").textContent="Send this to "+b.dataset.email+" yourself. It works once, until "+until+". Making another link switches this one off.";
c.onclick=()=>{i.select();(navigator.clipboard?navigator.clipboard.writeText(j.url):Promise.reject()).then(()=>{c.textContent="Copied";setTimeout(()=>c.textContent="Copy",1600)},()=>document.execCommand("copy"))};
i.focus();i.select();b.textContent="Make a new link";b.disabled=false}
catch(x){err.textContent=x.message;b.disabled=false}});`;
  return shell("Password reset links", body, script, true);
}

function messagePage(status, title, text, user) {
  const links = user
    ? `<a class="btn pri" href="/account">Go to my trees</a>`
    : `<a class="btn pri" href="/login">Log in</a> <a class="btn" href="/signup">Create an account</a>`;
  return shell(title, `<h1>${escHtml(title)}</h1><p class="sub">${escHtml(text)}</p><p style="text-align:center;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">${links}</p>`, "", false, status);
}

// ---- "Ask a relative": one person fills in their own details ----------------
// An owner makes the link from a card (right-click > Ask them to fill in, or the
// button in the details pane). It is a links row with mode 'ask' and start = the
// person. Opening it shows a short form with that person's own details only:
// never the tree, never anyone else. What they send goes straight into the tree,
// with a line in the change log and a saved version, so History shows it and
// open pages pick it up through live sync. The link stops after ASK_DAYS.
const ASK_DAYS = 30;
const askEnds = (created) => new Date(Date.parse(created) + ASK_DAYS * 864e5).toISOString();
const askLive = (created) => Date.parse(created) + ASK_DAYS * 864e5 > Date.now();
const ASK_GROUPS = [
  ["About you", [["n", "Full name", "", 80], ["k", "Known as", "A nickname, or the name the family uses", 60], ["b", "Birth date", "For example 4 May 1980", 40], ["pl", "Birth place", "Town and country", 120]]],
  ["Your life", [["job", "Job", "", 120], ["co", "Company or workplace", "", 120], ["it", "Interests", "Hobbies, causes, what you love", 200], ["bio", "A few lines about your life", "", 2000]]],
  ["How to reach you", [["em", "Email", "", 200], ["ph", "Phone", "", 60], ["adr", "Address", "", 300], ["ws", "Website", "", 200]]],
];
const ASK_FIELDS = ASK_GROUPS.flatMap((g) => g[1]);
const MNAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// the same date tidying as the tree page's normDate: "4/5/1980", "May 4 1980" and "1980-05-04" all become "4 May 1980"
function normDate(s) {
  const t = String(s || "").trim().replace(/\s+/g, " "); if (!t) return "";
  const mon = (w) => { const x = w.toLowerCase().replace(/\.$/, ""); return x.length >= 3 ? MNAMES.findIndex((n) => n.toLowerCase().startsWith(x)) : -1; };
  const yy = (y) => y.length === 2 ? (+y <= new Date().getFullYear() % 100 ? 2000 + +y : 1900 + +y) : +y;
  const days = (m, y) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const out = (d, m, y) => { if (y < 1 || y > 2100) return t; if (m == null) return String(y); if (d && (d < 1 || d > days(m, y))) return t; return (d ? d + " " : "") + MNAMES[m] + " " + y; };
  let m;
  if ((m = t.match(/^(\d{4})[-\/.](\d{1,2})(?:[-\/.](\d{1,2}))?$/))) { const mo = +m[2] - 1; return mo >= 0 && mo < 12 ? out(m[3] ? +m[3] : 0, mo, +m[1]) : t; }
  if ((m = t.match(/^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{4}|\d{2})$/))) { let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; return mo >= 1 && mo <= 12 ? out(d, mo - 1, yy(m[3])) : t; }
  if ((m = t.match(/^(\d{1,2})[-\/.](\d{4})$/))) { const mo = +m[1] - 1; return mo >= 0 && mo < 12 ? out(0, mo, +m[2]) : t; }
  const w = t.replace(/,/g, " ").replace(/(\d+)(st|nd|rd|th)\b/gi, "$1").replace(/\b(of|the)\b/gi, " ").replace(/[-\/]/g, " ").replace(/\s+/g, " ").trim();
  if ((m = w.match(/^(\d{1,2}) ([A-Za-z]+\.?) (\d{4}|\d{2})$/)) && mon(m[2]) >= 0) return out(+m[1], mon(m[2]), yy(m[3]));
  if ((m = w.match(/^([A-Za-z]+\.?) (\d{1,2}) (\d{4}|\d{2})$/)) && mon(m[1]) >= 0) return out(+m[2], mon(m[1]), yy(m[3]));
  if ((m = w.match(/^([A-Za-z]+\.?) (\d{4})$/)) && mon(m[1]) >= 0) return out(0, mon(m[1]), +m[2]);
  if ((m = w.match(/^(\d{4}) ([A-Za-z]+\.?)(?: (\d{1,2}))?$/)) && mon(m[2]) >= 0) return out(m[3] ? +m[3] : 0, mon(m[2]), +m[1]);
  if (/^\d{4}$/.test(w)) return w;
  if ((m = w.match(/^(?:c\.?|ca\.?|circa|about|abt\.?|around|approx\.?|approximately) ?(\d{4})$/i))) return "About " + m[1];
  return t;
}

function askValue(k, v, max) {
  let s = String(v ?? "");
  s = k === "bio" || k === "adr" ? s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").replace(/\n{3,}/g, "\n\n") : s.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ");
  s = s.trim().slice(0, max);
  return k === "b" ? normDate(s) : s;
}

async function askRoute(request, env, url, key, link, rest, method) {
  rest = rest.replace(/\/+$/, "");
  const off = () => messagePage(404, "This link has stopped working", "It was switched off or is more than " + ASK_DAYS + " days old. Ask whoever sent it for a new one.", null);
  if (!askLive(link.created_at)) return rest === "" ? off() : json({ error: "expired" }, 410);
  const row = await loadTree(env, link.tree_id);
  const data = row && safeJson(row.data);
  const p = data && Array.isArray(data.people) ? data.people.find((q) => q && q.id === mergedId(data, link.start) && !q.c) : null;
  if (!p) return rest === "" ? messagePage(404, "This link doesn't work", "The person this link was made for is no longer in the tree. Ask whoever sent it for a new one.", null) : json({ error: "gone" }, 404);
  if (rest === "" && (method === "GET" || method === "HEAD")) return askPage(env, row, data, p);
  if (rest === "/api/ask" && method === "POST") return askSave(request, env, url, key, link);
  if (rest === "/api/ask/voice" && method === "POST") return askVoice(request, env, url, key, link);
  return json({ error: "not_found" }, 404);
}

async function askPage(env, row, data, p) {
  const owner = row.owner_id ? await env.DB.prepare("SELECT name FROM users WHERE id = ?").bind(row.owner_id).first() : null;
  const who = owner && owner.name ? owner.name.split(" ")[0] : "Someone in your family";
  const first = p.u ? "" : String(p.k || p.n || "").split(" ")[0];
  const fld = ([k, label, ph, max]) => {
    const v = k === "n" && p.u ? "" : String(p[k] ?? "");
    const a = `name="${k}" maxlength="${max}" placeholder="${escHtml(ph)}"${k === "em" ? ' type="email" autocomplete="email"' : k === "ph" ? ' type="tel" autocomplete="tel"' : k === "n" ? ' autocomplete="name" required' : ""}`;
    return k === "bio" || k === "adr"
      ? `<label>${label}<textarea ${a} rows="${k === "bio" ? 4 : 2}">${escHtml(v)}</textarea></label>`
      : `<label>${label}<input type="${k === "em" ? "email" : k === "ph" ? "tel" : "text"}" ${a} value="${escHtml(v)}"></label>`;
  };
  const docs = Array.isArray(p.docs) ? p.docs : [];
  const qs = IQ.themes.map((t, i) => {
    const items = t.q.map(([id, q]) => {
      const d = docs.find((x) => x && x.iq === id && !x.vm), vs = docs.filter((x) => x && x.iq === id && x.vm).length;
      return `<div class="iq" data-q="${id}"><label>${escHtml(q)}<textarea name="${id}" rows="3" maxlength="${ANSWER_MAX}">${escHtml(d ? d.x || "" : "")}</textarea></label><div class="iqr"><button class="btn sm rec" type="button" hidden>Record your answer</button><span class="iqs" aria-live="polite">${vs ? "Recording saved" : ""}</span></div></div>`;
    }).join("");
    const n = t.q.filter(([id]) => docs.some((x) => x && x.iq === id)).length;
    return `<details class="iqt"${i === 0 ? " open" : ""}><summary><span>${escHtml(t.t)}</span><small>${n}/${t.q.length}</small></summary>${items}</details>`;
  }).join("");
  const groups = ASK_GROUPS.map(([t, fs], i) => `<fieldset class="ask"><legend>${t}</legend>${i === 2 ? '<p class="note">Only family who can edit the tree see these. People with a view-only link don\'t.</p>' : ""}${fs.map(fld).join("")}</fieldset>`).join("");
  const body = `
<h1>${first ? "Hello " + escHtml(first) : "Hello"}</h1>
<p class="sub">${escHtml(who)} is putting together a family tree and asked you to check your own details and share a few of your stories. Fill in what you know. Leave out anything you'd rather not share.</p>
<p class="sub"><a href="#stories">Go to your stories</a></p>
<style>
fieldset.ask{border:0;border-top:1px solid var(--line);margin:0 0 6px;padding:14px 0 0}
fieldset.ask legend{font:600 1.05rem "Source Serif 4",Georgia,serif;padding:0 8px 0 0;color:var(--ink)}
textarea{display:block;width:100%;margin-top:6px;padding:10px 12px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);font:16px/1.5 Inter,system-ui,sans-serif;resize:vertical}
textarea:focus-visible,input:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
input::placeholder,textarea::placeholder{color:color-mix(in srgb,var(--muted) 75%,transparent)}
.note{font-size:.86rem;color:var(--muted);margin:-2px 0 12px}
.done{border:1px solid var(--line);background:var(--paper);border-radius:8px;padding:14px 16px;margin:0 0 16px}
.done b{display:block;font:600 1.1rem "Source Serif 4",Georgia,serif;margin:0 0 4px}
.stories{border-top:1px solid var(--line);margin-top:22px;padding-top:16px}
.stories h2{font:600 1.35rem "Source Serif 4",Georgia,serif;margin:0 0 6px}
.note2{color:var(--muted);margin:0 0 12px}
details.iqt{border:1px solid var(--line);border-radius:8px;margin:0 0 8px;background:var(--card)}
details.iqt summary{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;cursor:pointer;font:600 1.05rem "Source Serif 4",Georgia,serif;list-style:none}
details.iqt summary::-webkit-details-marker{display:none}
details.iqt summary::after{content:"+";font:400 1.3rem Inter,system-ui,sans-serif;color:var(--muted)}
details.iqt[open] summary::after{content:"–"}
details.iqt summary small{margin-inline-start:auto;font:500 .8rem Inter,system-ui,sans-serif;color:var(--muted)}
.iq{padding:0 14px 12px}
.iq label{font:500 1rem/1.4 "Source Serif 4",Georgia,serif}
.iqr{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:6px}
.btn.sm{height:36px;padding:0 14px;font-size:14px}
.btn.rec.on{border-color:#c2412d;color:#c2412d}
.iqs{font-size:.86rem;color:var(--muted)}
.iqr audio{width:100%;height:36px}
</style>
<div id="done" class="done" role="status" hidden></div>
<form id="f" novalidate>${groups}
<p class="err" id="err" role="alert"></p>
<button class="btn pri full" type="submit">Save my details</button>
</form>
<section id="stories" class="stories">
<h2>Your stories</h2>
<p class="note2">These questions help the family remember your life. Answer as many or as few as you like, in any language. Type your answer, or press Record and tell it in your own voice.</p>
<form id="sf" novalidate>${qs}
<p class="err" id="serr" role="alert"></p>
<div id="sdone" class="done" role="status" hidden></div>
<button class="btn pri full" type="submit">Save my answers</button>
</form>
</section>
<p class="alt">Only your own details are on this page. The rest of the tree stays private.</p>`;
  const script = `${POST_JSON}
const f=document.getElementById("f"),err=document.getElementById("err"),done=document.getElementById("done");
f.onsubmit=async e=>{e.preventDefault();err.textContent="";
const b=f.querySelector("button[type=submit]");const o={};new FormData(f).forEach((v,k)=>{o[k]=v});
if(!String(o.n||"").trim()){err.textContent="Please put your name in.";f.n.focus();return}
b.disabled=true;b.textContent="Saving…";
try{const j=await post(location.pathname.replace(/\\/+$/,"")+"/api/ask",{fields:o});
for(const k in j.values||{}){const el=f.elements[k];if(el)el.value=j.values[k]}
done.innerHTML="";const h=document.createElement("b");h.textContent="Thank you!";const t=document.createElement("span");
t.textContent=j.changed&&j.changed.length?"Saved to the family tree: "+j.changed.join(", ")+". You can come back to this link to change anything.":"Nothing had changed, so there was nothing new to save.";
done.append(h,t);done.hidden=false;done.scrollIntoView({behavior:"smooth",block:"center"});b.textContent="Save my details"}
catch(x){err.textContent=x.message==="expired"?"This link has stopped working. Ask for a new one.":x.message==="too_many"?"That's a lot of saves. Wait a few minutes and try again.":"That didn't save. Check your signal and try again.";b.textContent="Save my details"}
b.disabled=false};`;
  return shell(first ? "Your details" : "Fill in your details", body, script + ASK_STORIES_JS2, true);
}

// interview questions (public/site/interview-q.json) a relative can answer on their ask page
const IQ_LIST = IQ.themes.flatMap((t) => t.q.map(([id, q]) => ({ id, q, k: t.k })));
const IQ_BY = Object.fromEntries(IQ_LIST.map((x) => [x.id, x]));
const ANSWER_MAX = 4000;
const ASK_VOICE_MAX = 8 * 1024 * 1024;
const askPerson = (data, link) => data && Array.isArray(data.people) ? data.people.find((q) => q && q.id === mergedId(data, link.start) && !q.c) : null;
const answerText = (v) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").replace(/\n{4,}/g, "\n\n\n").trim().slice(0, ANSWER_MAX);

// change the asked person and save: change(p) returns { m: what the log says } or null when nothing changed.
// Tried again on top of someone else's save made at the same moment.
async function askWrite(env, link, change) {
  for (let i = 0; i < 4; i++) {
    const row = await loadTree(env, link.tree_id);
    const data = row && safeJson(row.data);
    const p = askPerson(data, link);
    if (!p) return { error: "gone" };
    const r = change(p, data);
    if (!r) return { same: true };
    const name = p.n || "Someone", by = name + " (ask link)", t = now(), m = name + " " + r.m;
    data.log = Array.isArray(data.log) ? data.log : [];
    data.log.push({ t, m, by });
    if (data.log.length > 500) data.log.splice(0, data.log.length - 500);
    const text = checkTree(data);
    if (!text) return { error: "bad_tree" };
    const next = row.version + 1;
    const res = await env.DB.prepare("UPDATE trees SET version = ?, data = ?, updated_at = ?, updated_by = ? WHERE id = ? AND version = ?")
      .bind(next, text, t, by, link.tree_id, row.version).run();
    if (res.meta.changes !== 1) continue;
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO versions (tree_id, version, data, saved_at, saved_by, note) VALUES (?, ?, ?, ?, ?, ?)").bind(link.tree_id, next, text, t, by, m.slice(0, 200)),
      env.DB.prepare("DELETE FROM versions WHERE tree_id = ? AND version <= ?").bind(link.tree_id, next - KEEP_VERSIONS),
    ]);
    if (r.files) await syncFiles(env, link.tree_id, data);
    return { ok: true };
  }
  return { error: "busy" };
}

// the ask page's "Your stories": save typed answers, and record answers (sent to <link>/api/ask/voice)
const ASK_STORIES_JS2 = String.raw`
(function(){var sf=document.getElementById("sf");if(!sf)return;var se=document.getElementById("serr"),sd=document.getElementById("sdone"),base=location.pathname.replace(/\/+$/,"");
sf.onsubmit=async function(e){e.preventDefault();se.textContent="";sd.hidden=true;var b=sf.querySelector("button[type=submit]"),o={};
sf.querySelectorAll("textarea").forEach(function(t){o[t.name]=t.value});b.disabled=true;b.textContent="Saving…";
try{var j=await post(base+"/api/ask",{answers:o});sd.innerHTML="";var h=document.createElement("b");h.textContent="Thank you!";var t=document.createElement("span");
t.textContent=j.answered?"Your answers are saved to the family tree. You can come back to this link to add more.":"Nothing had changed, so there was nothing new to save.";sd.append(h,t);sd.hidden=false;sd.scrollIntoView({behavior:"smooth",block:"center"})}
catch(x){se.textContent=x.message==="expired"?"This link has stopped working. Ask for a new one.":x.message==="too_many"?"That's a lot of saves. Wait a few minutes and try again.":"That didn't save. Check your signal and try again."}
b.disabled=false;b.textContent="Save my answers"};
if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&window.MediaRecorder))return;
var MAX=600,R=null,mm=function(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
function mime(){var l=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus","audio/webm"];for(var i=0;i<l.length;i++)if(MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(l[i]))return l[i];return""}
document.querySelectorAll(".iq .rec").forEach(function(btn){btn.hidden=false;btn.onclick=function(){if(R&&R.btn===btn){R.rec.stop();return}if(R)return;start(btn)}});
function say(btn,t){btn.parentNode.querySelector(".iqs").textContent=t}
function start(btn){var q=btn.closest(".iq").dataset.q;
navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}}).then(function(stream){
var type=mime(),rec;try{rec=new MediaRecorder(stream,Object.assign(type?{mimeType:type}:{},{audioBitsPerSecond:48000}))}catch(e){rec=new MediaRecorder(stream)}
var chunks=[],t0=Date.now();R={btn:btn,rec:rec};btn.classList.add("on");btn.textContent="Stop recording";
var tm=document.createElement("b");tm.className="iqt-t";btn.after(tm);
var iv=setInterval(function(){var s=(Date.now()-t0)/1000;tm.textContent=mm(s)+" / "+mm(MAX);if(s>=MAX)rec.stop()},250);
rec.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data)};
rec.onstop=async function(){clearInterval(iv);tm.remove();stream.getTracks().forEach(function(t){t.stop()});R=null;btn.classList.remove("on");btn.textContent="Record your answer";
var ty=(rec.mimeType||type||"audio/webm").split(";")[0],blob=new Blob(chunks,{type:ty}),du=Math.round((Date.now()-t0)/1000);
if(!blob.size)return;btn.disabled=true;say(btn,"Saving your recording…");
try{var r=await fetch(base+"/api/ask/voice?q="+encodeURIComponent(q)+"&du="+du,{method:"POST",credentials:"same-origin",headers:{"content-type":ty},body:blob});var j={};try{j=await r.json()}catch(e){}
if(!r.ok)throw new Error(j.error||"x");say(btn,"Recording saved. Thank you!");var a=document.createElement("audio");a.controls=true;a.src=URL.createObjectURL(blob);btn.parentNode.appendChild(a)}
catch(x){say(btn,x.message==="quota"?"The family's storage is full, so the recording couldn't be kept. Type your answer instead.":x.message==="too_big"?"That recording is too long. Record a shorter one.":x.message==="too_many"?"That's a lot of saves. Wait a few minutes and try again.":"The recording didn't save. Check your signal and try again.")}
btn.disabled=false};rec.start(1000)},function(){say(btn,"The microphone isn't available. Allow microphone access for this site, then try again.")})}
})();`;

async function askSave(request, env, url, key, link) {
  const body = await readJson(request, url);
  const got = body && typeof body.fields === "object" && body.fields ? body.fields : null;
  const ans = body && typeof body.answers === "object" && body.answers ? body.answers : null;
  const limit = "ask:" + key;
  if (await tooMany(env, limit, 30)) return json({ error: "too_many" }, 429);
  await failed(env, limit, 15); // every save counts, so a leaked link can't be used to flood the tree's history
  let changed = [], values = {}, answered = 0;
  const r = await askWrite(env, link, (p) => {
    changed = []; values = {}; answered = 0;
    if (got) for (const [k, label, , max] of ASK_FIELDS) {
      if (!(k in got)) continue;
      const v = askValue(k, got[k], max);
      values[k] = v;
      if (k === "n") {
        if (!v) continue; // a name can be corrected, never emptied
        if (p.u || p.n !== v) { p.n = v; delete p.u; changed.push(label); }
        continue;
      }
      const cur = String(p[k] ?? "");
      if (cur === v) continue;
      if (v) p[k] = v; else delete p[k];
      changed.push(k === "bio" ? "Short bio" : label);
    }
    if (ans) {
      let n = 0, t0 = Date.now();
      for (const qid of Object.keys(ans)) {
        const q = IQ_BY[qid]; if (!q) continue;
        const v = answerText(ans[qid]); values["iq_" + qid] = v;
        const docs = Array.isArray(p.docs) ? p.docs : [];
        const d = docs.find((x) => x && x.iq === qid && !x.vm);
        if (d ? (d.x || "") === v : !v) continue;
        if (d && v) d.x = v;
        else if (d) { p.docs = docs.filter((x) => x !== d); if (!p.docs.length) delete p.docs; }
        else { p.docs = docs; p.docs.push({ id: "D" + (t0 + n).toString(36), t: q.q.slice(0, DOC_TITLE_MAX), x: v, iq: qid }); }
        n++;
      }
      answered = n;
    }
    if (!changed.length && !answered) return null;
    const parts = [];
    if (changed.length) parts.push("filled in their own details: " + changed.join(", ").toLowerCase());
    if (answered) parts.push("answered " + answered + " interview question" + (answered === 1 ? "" : "s"));
    return { m: parts.join("; ") };
  });
  if (r.error) return json({ error: r.error }, r.error === "gone" ? 404 : r.error === "busy" ? 409 : 400);
  return json({ ok: true, changed: r.same ? [] : changed, answered: r.same ? 0 : answered, values });
}

// a recorded answer from the ask page: the sound goes in the tree owner's file space, the answer on the person
async function askVoice(request, env, url, key, link) {
  if (!env.FILES) return json({ error: "no_storage" }, 501);
  const origin = request.headers.get("origin"), site = request.headers.get("sec-fetch-site");
  if ((origin && origin !== url.origin) || (site && site !== "same-origin")) return json({ error: "origin" }, 403);
  const q = IQ_BY[url.searchParams.get("q") || ""];
  if (!q) return json({ error: "bad_question" }, 400);
  const type = cleanType(request.headers.get("content-type"));
  if (!/^audio\//.test(type)) return json({ error: "not_audio" }, 415);
  const limit = "ask:" + key;
  if (await tooMany(env, limit, 30)) return json({ error: "too_many" }, 429);
  await failed(env, limit, 15);
  if (Number(request.headers.get("content-length") || 0) > ASK_VOICE_MAX) return json({ error: "too_big" }, 413);
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) return json({ error: "empty" }, 400);
  if (bytes.byteLength > ASK_VOICE_MAX) return json({ error: "too_big" }, 413);
  const u = await usage(env, link.tree_id);
  if (!(await treePlus(env, link.tree_id))) return json({ error: "plus" }, 402);
  if (u.used + bytes.byteLength > u.cap) return json({ error: "quota" }, 413);
  const du = Math.max(0, Math.min(3600, Math.round(Number(url.searchParams.get("du")) || 0)));
  const ext = /mp4|m4a|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : /mpeg|mp3/.test(type) ? "mp3" : /wav/.test(type) ? "wav" : "webm";
  const fn = "interview-" + q.id + "-" + now().slice(0, 10) + "." + ext;
  const row0 = await loadTree(env, link.tree_id), p0 = askPerson(row0 && safeJson(row0.data), link);
  if (!p0) return json({ error: "gone" }, 404);
  const f = await putFile(env, link.tree_id, bytes, type, fn, (p0.n || "Someone") + " (ask link)");
  const r = await askWrite(env, link, (p) => {
    p.docs = Array.isArray(p.docs) ? p.docs : [];
    if (p.docs.some((d) => d && d.fk === f.id)) return null;
    const d = { id: "D" + Date.now().toString(36), t: q.q.slice(0, DOC_TITLE_MAX), vm: 1, iq: q.id, fk: f.id, fs: f.size, ft: f.type, fn };
    if (du) d.du = du;
    p.docs.push(d);
    return { m: "recorded an answer to an interview question", files: true };
  });
  if (r.error) return json({ error: r.error }, r.error === "gone" ? 404 : 409);
  return json({ ok: true }, 201);
}
