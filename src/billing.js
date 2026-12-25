// Family Remnants Plus: the optional paid plan ($19 a month or $199 a year), paid through Stripe.
//
// What this file does:
//   - /plus                      the plan page (prices, what Plus adds, billing and the people on the plan)
//   - POST /api/plus/checkout    starts Stripe Checkout (hosted page, Stripe Tax on)
//   - POST /api/plus/portal      opens Stripe's Customer Portal (cards, invoices, cancel)
//   - POST /api/plus/members     add or remove a co-owner on the plan (by email)
//   - POST /api/stripe/webhook   Stripe tells us about new, changed and cancelled subscriptions
//   - limitsFor(env, userId)     how much file space an account gets (worker.js uses it for the quota)
//
// No card details ever touch this site: Checkout and the Portal are Stripe's own pages. We keep only
// the Stripe customer and subscription ids, the plan state and the renewal date, in D1 (tables billing, plan_members).
//
// Secrets (Cloudflare dashboard, never this repository): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
//
// Gating a feature to Plus: add its key to PLUS_ONLY below, then ask `canUse(plan, "key")` on the server, or
// `window.__SITE.plus` / `window.__SITE.plusFeatures` on the tree page. Features in EARLY are open to Plus
// first (early access) and to everyone once the key is removed from the list.

export const FREE_CAP = 20 * 1024 * 1024;        // free: file space per account
export const FREE_MAX = 10 * 1024 * 1024;        // free: one file
export const PLUS_CAP = 10 * 1024 * 1024 * 1024; // Plus: 10 GB
export const PLUS_MAX = 50 * 1024 * 1024;        // Plus: one file
export const PLAN_MEMBERS = 2;                   // people who can share one Plus plan (besides the owner)
import { SALE, saleActive, salePrice, money, saleCouponId, saleBanner, SALE_CSS } from "./sale.js";
export const PRICES = { month: { cents: 1900, label: "$19", per: "month" }, year: { cents: 19900, label: "$199", per: "year" } };

export const FREE_PEOPLE = 250;                  // free: people in one tree (a tree already over this keeps everyone; it just can't grow)
export const START_PEOPLE = 10;                  // signed out (the /start starter tree): people before it asks for an account
export const FREE_INVITES = 10;                  // free: relatives invited by role to a tree

// Things only Plus can use, with the words shown on the lock. Building a tree, sharing, invites (up to FREE_INVITES),
// GEDCOM export and every security and privacy tool stay free.
export const PLUS_FEATURES = {
  book: "Family book and printable reports",
  backups: "Weekly backups and earlier versions",
  charts: "Ladder, Ring and Starburst charts and the fan chart",
  map: "Map of places, heat map and migration views",
  voice: "Voice memories and interview prompts",
  recipes: "Family recipes with photos of handwritten cards",
  present: "Present mode for a TV",
  scanner: "Document scanner",
  bulk: "Bulk edit",
  timeline: "Timeline, statistics and the Years slider",
  coowners: "Co-owners and handing a tree over",
  extras: "Extras: lines of descent, all families and the relationship finder",
  tools: "History and undo, find duplicates, family customs and the passphrase lock",
  research: "Research notes and a to-do list on every person",
  sources: "Sources on facts: where a name, date or place came from",
  invites: "More than " + FREE_INVITES + " invited relatives",
};
export const PLUS_ONLY = Object.keys(PLUS_FEATURES);
// New features Plus gets first. Put a key here while it is in early access, remove it when it opens to all.
export const EARLY = [];
export const canUse = (plan, key) => (!PLUS_ONLY.includes(key) && !EARLY.includes(key)) || !!(plan && plan.plus);

const LIVE = ["active", "trialing", "past_due"]; // past_due keeps Plus while Stripe retries the card

let ready = false;
async function schema(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS billing (user_id TEXT PRIMARY KEY, customer TEXT, subscription TEXT, status TEXT NOT NULL DEFAULT 'none', interval TEXT, amount INTEGER, period_end TEXT, cancel_at_end INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS billing_customer ON billing (customer)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS plan_members (owner_id TEXT NOT NULL, email TEXT NOT NULL, added_at TEXT NOT NULL, PRIMARY KEY (owner_id, email))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS plan_members_email ON plan_members (email)"),
  ]);
  ready = true;
}

const inList = LIVE.map((s) => "'" + s + "'").join(",");

// The plan of one account: { plus, via: "own" | "member" | null, status, interval, periodEnd, cancelAtEnd, owner }
export async function planFor(env, userId) {
  if (!env.DB || !userId) return { plus: false, via: null };
  await schema(env);
  const own = await env.DB.prepare("SELECT status, interval, amount, period_end, cancel_at_end, customer FROM billing WHERE user_id = ?").bind(userId).first();
  if (own && LIVE.includes(own.status)) return { plus: true, via: "own", status: own.status, interval: own.interval, amount: own.amount, periodEnd: own.period_end, cancelAtEnd: !!own.cancel_at_end, customer: own.customer };
  const mem = await env.DB.prepare(`SELECT o.email AS owner, o.name AS oname FROM plan_members pm JOIN users u ON u.email = pm.email AND u.id = ? JOIN billing b ON b.user_id = pm.owner_id AND b.status IN (${inList}) JOIN users o ON o.id = pm.owner_id LIMIT 1`).bind(userId).first();
  if (mem) return { plus: true, via: "member", owner: mem.oname || mem.owner };
  // the site's owner (ADMIN_EMAILS) is never limited
  const admins = String(env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (admins.length) {
    const me = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(userId).first();
    if (me && admins.includes(String(me.email || "").trim().toLowerCase())) return { plus: true, via: "founder" };
  }
  return { plus: false, via: null, status: own ? own.status : "none", customer: own ? own.customer : null };
}

export async function limitsFor(env, userId) {
  if (!userId) return { plus: true, cap: PLUS_CAP, max: PLUS_MAX, legacy: true }; // an old tree with no owner account
  const p = await planFor(env, userId);
  return p.plus ? { plus: true, cap: PLUS_CAP, max: PLUS_MAX } : { plus: false, cap: FREE_CAP, max: FREE_MAX };
}

// ---- Stripe ---------------------------------------------------------------

function formBody(o, pre = "", out = []) {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const key = pre ? `${pre}[${k}]` : k;
    if (typeof v === "object") formBody(v, key, out);
    else out.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(v)));
  }
  return out;
}

class StripeError extends Error {
  constructor(msg, status, code) { super(msg); this.status = status; this.code = code; }
}

async function stripe(env, method, path, params) {
  if (!env.STRIPE_SECRET_KEY) throw new StripeError("Payments aren't switched on yet.", 501, "no_key");
  const get = method === "GET";
  const qs = get && params ? "?" + formBody(params).join("&") : "";
  const res = await fetch("https://api.stripe.com/v1" + path + qs, {
    method,
    headers: { authorization: "Bearer " + env.STRIPE_SECRET_KEY, ...(get ? {} : { "content-type": "application/x-www-form-urlencoded" }) },
    body: get ? undefined : formBody(params || {}).join("&"),
  });
  let j = {};
  try { j = await res.json(); } catch {}
  if (!res.ok) throw new StripeError((j.error && j.error.message) || "Stripe didn't accept that.", res.status, j.error && j.error.code);
  return j;
}

const isTest = (env) => /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY || "");
const iso = (sec) => (sec ? new Date(sec * 1000).toISOString() : null);

// Save what Stripe says about a subscription against the account it belongs to.
export async function applySubscription(env, userId, sub) {
  await schema(env);
  const item = sub.items && sub.items.data && sub.items.data[0];
  const price = item && item.price;
  const end = sub.current_period_end || (item && item.current_period_end) || null;
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer && sub.customer.id;
  const cancel = sub.cancel_at_period_end || (sub.cancel_at && sub.cancel_at * 1000 < Date.now() + 400 * 864e5) ? 1 : 0;
  await env.DB.prepare("INSERT INTO billing (user_id, customer, subscription, status, interval, amount, period_end, cancel_at_end, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
    + "ON CONFLICT(user_id) DO UPDATE SET customer = excluded.customer, subscription = excluded.subscription, status = excluded.status, interval = excluded.interval, amount = excluded.amount, period_end = excluded.period_end, cancel_at_end = excluded.cancel_at_end, updated_at = excluded.updated_at")
    .bind(userId, customer || null, sub.id, sub.status, price && price.recurring ? price.recurring.interval : null, price ? price.unit_amount : null, iso(end), cancel, new Date().toISOString()).run();
}

async function userForCustomer(env, customer, sub) {
  const meta = sub && sub.metadata && sub.metadata.user_id;
  if (meta) { const u = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(meta).first(); if (u) return u.id; }
  const row = await env.DB.prepare("SELECT user_id FROM billing WHERE customer = ?").bind(customer).first();
  return row ? row.user_id : null;
}

async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const sameText = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// Stripe-Signature: t=<time>,v1=<hmac of "<time>.<body>">
export async function verifyStripe(secret, raw, header, nowMs = Date.now()) {
  const parts = String(header || "").split(",").map((p) => p.split("="));
  const t = (parts.find((p) => p[0] === "t") || [])[1];
  const sigs = parts.filter((p) => p[0] === "v1").map((p) => p[1] || "");
  if (!t || !sigs.length || Math.abs(nowMs / 1000 - Number(t)) > 300) return false;
  const want = await hmacHex(secret, t + "." + raw);
  return sigs.some((s) => sameText(s, want));
}

async function webhook(request, env, H) {
  if (!env.STRIPE_WEBHOOK_SECRET) return H.json({ error: "no_webhook_secret" }, 501);
  const raw = await request.text();
  if (!(await verifyStripe(env.STRIPE_WEBHOOK_SECRET, raw, request.headers.get("stripe-signature")))) return H.json({ error: "bad_signature" }, 400);
  let ev; try { ev = JSON.parse(raw); } catch { return H.json({ error: "bad_json" }, 400); }
  await schema(env);
  const o = ev.data && ev.data.object;
  if (!o) return H.json({ ok: true });
  if (ev.type === "checkout.session.completed" && o.mode === "subscription" && o.subscription) {
    const uid = o.client_reference_id;
    if (uid) { const sub = await stripe(env, "GET", "/subscriptions/" + encodeURIComponent(typeof o.subscription === "string" ? o.subscription : o.subscription.id)); await applySubscription(env, uid, sub); }
  } else if (/^customer\.subscription\.(created|updated|deleted|paused|resumed)$/.test(ev.type)) {
    const uid = await userForCustomer(env, typeof o.customer === "string" ? o.customer : o.customer && o.customer.id, o);
    if (uid) await applySubscription(env, uid, o);
  }
  return H.json({ ok: true });
}

// ---- checkout and the portal ----------------------------------------------

async function customerFor(env, user) {
  await schema(env);
  const row = await env.DB.prepare("SELECT customer FROM billing WHERE user_id = ?").bind(user.id).first();
  if (row && row.customer) return row.customer;
  const c = await stripe(env, "POST", "/customers", { email: user.email, name: user.name || undefined, metadata: { user_id: user.id } });
  await env.DB.prepare("INSERT INTO billing (user_id, customer, status, updated_at) VALUES (?, ?, 'none', ?) ON CONFLICT(user_id) DO UPDATE SET customer = excluded.customer").bind(user.id, c.id, new Date().toISOString()).run();
  return c.id;
}

async function saleCoupon(env, interval) {
  const id = saleCouponId(interval);
  try { await stripe(env, "GET", "/coupons/" + id); return id; }
  catch (e) { if (e.status !== 404) throw e; }
  await stripe(env, "POST", "/coupons", { id, name: SALE.name, amount_off: SALE.amountOff[interval], currency: "usd", ...(interval === "month" ? { duration: "repeating", duration_in_months: SALE.months } : { duration: "once" }), redeem_by: Math.floor(Date.parse(SALE.endsAt) / 1000) });
  return id;
}

async function checkout(request, env, url, user, H) {
  if (!user) return H.json({ error: "Log in first." }, 401);
  const body = await H.readJson(request, url);
  const price = PRICES[body.interval === "year" ? "year" : "month"];
  const interval = body.interval === "year" ? "year" : "month";
  const plan = await planFor(env, user.id);
  if (plan.plus && plan.via === "own") return H.json({ error: "You already have Plus. Use Manage billing to change it." }, 409);
  const customer = await customerFor(env, user);
  // During the holiday sale the price is discounted with a Stripe coupon (made on first use, expires with the sale).
  // Stripe doesn't allow a coupon and promotion codes together, so codes are off while the sale runs.
  const sale = saleActive() ? await saleCoupon(env, interval) : null;
  const base = {
    mode: "subscription", customer, client_reference_id: user.id,
    success_url: url.origin + "/plus?done={CHECKOUT_SESSION_ID}", cancel_url: url.origin + "/plus",
    line_items: { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: price.cents, recurring: { interval }, tax_behavior: "exclusive", product_data: { name: "Family Remnants Plus", description: "10 GB of file storage, share Plus with 2 others, early access to new features, and more" } } } },
    subscription_data: { metadata: { user_id: user.id } },
    ...(sale ? { discounts: { 0: { coupon: sale } } } : { allow_promotion_codes: true }), adaptive_pricing: { enabled: false }, billing_address_collection: "auto",
    tax_id_collection: { enabled: true }, customer_update: { address: "auto", name: "auto" },
  };
  let s;
  try { s = await stripe(env, "POST", "/checkout/sessions", { ...base, automatic_tax: { enabled: true } }); }
  catch (e) {
    // In sandbox mode, carry on without tax so the flow can be tried before Stripe Tax is set up. Never in live mode.
    if (e.status === 400 && /tax/i.test(e.message) && isTest(env)) s = await stripe(env, "POST", "/checkout/sessions", base);
    else throw e;
  }
  return H.json({ url: s.url });
}

// The person is sent back here by Checkout. Read the subscription straight from Stripe so Plus switches on
// at once, even before the webhook arrives.
async function checkoutDone(env, user, id) {
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return false;
  const s = await stripe(env, "GET", "/checkout/sessions/" + id, { expand: ["subscription"] });
  if (s.client_reference_id !== user.id || !s.subscription || typeof s.subscription !== "object") return false;
  await applySubscription(env, user.id, s.subscription);
  return true;
}

async function portal(request, env, url, user, H) {
  if (!user) return H.json({ error: "Log in first." }, 401);
  await H.readJson(request, url);
  await schema(env);
  const row = await env.DB.prepare("SELECT customer FROM billing WHERE user_id = ?").bind(user.id).first();
  if (!row || !row.customer) return H.json({ error: "There is no billing to manage yet." }, 404);
  const p = { customer: row.customer, return_url: url.origin + "/plus" };
  let s;
  try { s = await stripe(env, "POST", "/billing_portal/sessions", p); }
  catch (e) {
    // Stripe needs portal settings saved once. If none exist yet, make sensible ones (cards, invoices, cancel) and carry on.
    if (!/portal|configuration/i.test(e.message)) throw e;
    const have = await stripe(env, "GET", "/billing_portal/configurations", { active: true, limit: 1 });
    let id = have.data && have.data[0] && have.data[0].id;
    if (!id) {
      const c = await stripe(env, "POST", "/billing_portal/configurations", {
        business_profile: { headline: "Manage your Family Remnants Plus plan" },
        features: {
          invoice_history: { enabled: true }, payment_method_update: { enabled: true },
          customer_update: { enabled: true, allowed_updates: { 0: "email", 1: "name", 2: "address", 3: "tax_id" } },
          subscription_cancel: { enabled: true, mode: "at_period_end" },
        },
      });
      id = c.id;
    }
    s = await stripe(env, "POST", "/billing_portal/sessions", { ...p, configuration: id });
  }
  return H.json({ url: s.url });
}

// Ending an account ends its subscription at once (best effort: the account is going either way).
export async function endForDeletion(env, userId) {
  if (!env.DB) return;
  await schema(env);
  const row = await env.DB.prepare("SELECT subscription, status FROM billing WHERE user_id = ?").bind(userId).first();
  if (row && row.subscription && LIVE.includes(row.status)) { try { await stripe(env, "DELETE", "/subscriptions/" + encodeURIComponent(row.subscription), {}); } catch {} }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM billing WHERE user_id = ?").bind(userId),
    env.DB.prepare("DELETE FROM plan_members WHERE owner_id = ?").bind(userId),
  ]);
}

// ---- people on the plan ---------------------------------------------------

async function members(request, env, url, user, H) {
  if (!user) return H.json({ error: "Log in first." }, 401);
  const body = await H.readJson(request, url);
  const plan = await planFor(env, user.id);
  if (!(plan.plus && plan.via === "own")) return H.json({ error: "Only the person who pays for Plus can change who is on it." }, 403);
  const email = H.cleanEmail(body.email);
  if (body.action === "remove") {
    await env.DB.prepare("DELETE FROM plan_members WHERE owner_id = ? AND email = ?").bind(user.id, email).run();
    return H.json({ ok: true });
  }
  if (!H.okEmail(email)) return H.json({ error: "That doesn't look like an email address." }, 400);
  if (email === H.cleanEmail(user.email)) return H.json({ error: "You're already on your own plan." }, 400);
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM plan_members WHERE owner_id = ?").bind(user.id).first()).n;
  if (n >= PLAN_MEMBERS) return H.json({ error: "Your plan is full: up to " + PLAN_MEMBERS + " people can share it. Remove someone first." }, 409);
  await env.DB.prepare("INSERT OR IGNORE INTO plan_members (owner_id, email, added_at) VALUES (?, ?, ?)").bind(user.id, email, new Date().toISOString()).run();
  return H.json({ ok: true });
}

// ---- the page -------------------------------------------------------------

const CSS = `
.plus h1{margin-bottom:28px}.mark{width:84px;height:84px}.plus h1.gold{background:linear-gradient(135deg,#E9C27F,#C98F3E 55%,#B07A2C);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}.plus .sub{margin-bottom:20px}
.plus .tag{display:block;width:max-content;margin:0 auto 6px;font:600 .72rem Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--gold)}
.plus .opts{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 0 18px}
.plus .opt{position:relative;text-align:left;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);padding:16px 16px 14px;cursor:pointer;font:inherit}
.plus .opt[aria-pressed=true]{border-color:var(--fern);box-shadow:0 0 0 2px var(--fern)}
.plus .opt b{display:block;font:600 1.9rem/1.1 "Source Serif 4",Georgia,serif}.plus .opt b small{font:500 .95rem Inter,sans-serif;color:var(--muted)}
.plus .opt span{display:block;color:var(--muted);font-size:.9rem;margin-top:4px}
.plus .opt i{position:absolute;top:-10px;right:12px;font:600 .72rem Inter,sans-serif;font-style:normal;background:var(--gold);color:#1a1405;border-radius:999px;padding:2px 9px}
.plus ul.feat{list-style:none;margin:0 0 20px;padding:0;border-top:1px solid var(--line)}
.plus ul.feat li{display:grid;grid-template-columns:20px 1fr;gap:8px;padding:12px 0;border-bottom:1px solid var(--line)}
.plus ul.feat svg{width:20px;height:20px;color:#C98F3E;margin:2px 0 0 -2px}.plus ul.feat ul.bl{margin:6px 0 0;padding-left:18px;color:var(--muted);font-size:.9rem}.plus ul.feat ul.bl li{display:list-item;list-style:disc;border:0;padding:1px 0}.plus ul.feat b{display:block}.plus ul.feat small{color:var(--muted);font-size:.9rem}
.plus .note{color:var(--muted);font-size:.88rem;text-align:center;margin:12px 0 0}
.plus .state{border:1px solid var(--frame);border-radius:10px;background:var(--paper);padding:14px 16px;margin:0 0 18px}
.plus .state b{font:600 1.15rem "Source Serif 4",Georgia,serif}.plus .state p{margin:4px 0 0;color:var(--muted);font-size:.92rem}
.plus .acts{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 18px}
.plus h2{font:600 1.15rem "Source Serif 4",Georgia,serif;margin:26px 0 4px}
.plus ul.ppl{list-style:none;margin:10px 0;padding:0;border-top:1px solid var(--line)}
.plus ul.ppl li{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 2px;border-bottom:1px solid var(--line)}
.plus ul.ppl small{color:var(--muted);display:block}.plus ul.ppl span{min-width:0;overflow-wrap:anywhere}
.plus form.add{display:flex;gap:8px;align-items:flex-end}.plus form.add label{flex:1;margin:0}
.spcP{margin:0 0 18px}.spcP .t{display:flex;justify-content:space-between;font-size:.88rem;color:var(--muted);margin-bottom:6px}.spcP .b{height:8px;border-radius:99px;background:var(--line);overflow:hidden}.spcP .b i{display:block;height:100%;background:var(--fern)}
@media(max-width:520px){.plus .opts{grid-template-columns:1fr}.plus form.add{flex-wrap:wrap}}`;

const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

export const fmtBytes = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(n >= 10737418240 ? 0 : 1) + " GB" : n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " B";
const dateText = (iso) => { try { return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); } catch { return ""; } };

function spaceHtml(used, cap) {
  const pct = Math.min(100, (used / cap) * 100);
  return `<div class="spcP" role="meter" aria-label="Space used for files" aria-valuemin="0" aria-valuemax="${cap}" aria-valuenow="${used}"><div class="t"><span>Space used: <b>${fmtBytes(used)}</b> of ${fmtBytes(cap)}</span><span>${fmtBytes(Math.max(0, cap - used))} left</span></div><div class="b"><i style="width:${pct.toFixed(1)}%"></i></div></div>`;
}

// A short block for My trees: the plan, the space and a button.
export async function accountBlock(env, user, H) {
  const plan = await planFor(env, user.id);
  const used = await H.ownerUsed(env, user.id);
  const cap = plan.plus ? PLUS_CAP : FREE_CAP;
  const head = plan.plus
    ? `<b>Family Remnants Plus</b><p>${plan.via === "founder" ? "Included for the site owner." : plan.via === "member" ? "You're on " + H.escHtml(plan.owner) + "'s plan." : plan.cancelAtEnd ? "Ends " + H.escHtml(dateText(plan.periodEnd)) + "." : "Renews " + H.escHtml(dateText(plan.periodEnd)) + "."}</p>`
    : `<b>Free plan</b><p>10 GB of space, sharing Plus with ${PLAN_MEMBERS} others, early access to new features and more come with Plus.</p>`;
  return `<style>.planbox{border:1px solid var(--frame);border-radius:10px;background:var(--paper);padding:14px 16px;margin:0 0 22px}.planbox>b{font:600 1.1rem "Source Serif 4",Georgia,serif}.planbox p{margin:2px 0 10px;color:var(--muted);font-size:.9rem}.planbox .btn{height:38px;font-size:14px}.spcP{margin:0 0 12px}.spcP .t{display:flex;justify-content:space-between;font-size:.85rem;color:var(--muted);margin-bottom:6px}.spcP .b{height:8px;border-radius:99px;background:var(--line);overflow:hidden}.spcP .b i{display:block;height:100%;background:var(--fern)}</style>
<div class="planbox">${head}${spaceHtml(used, cap)}<a class="btn ${plan.plus ? "" : "pri"}" href="/plus">${plan.via === "own" ? "Manage Plus" : plan.plus ? "About Plus" : "See Plus"}</a></div>`;
}

async function page(env, url, user, H) {
  const plan = await planFor(env, user ? user.id : null);
  const mine = plan.plus && plan.via === "own";
  const done = url.searchParams.get("done");
  if (user && done) {
    let ok = false;
    try { ok = await checkoutDone(env, user, done); } catch {}
    return H.redirect("/plus" + (ok ? "?welcome=1" : ""));
  }
  const notReady = !env.STRIPE_SECRET_KEY;
  const feats = [
    ["10 GB of file storage", "For photos, scans, recordings and documents. Free has 20 MB, and files can be up to 50 MB."],
    ["Share Plus with 2 others", "Add two people by email. They get their own Plus account at no extra cost."],
    ["Bigger trees", "Free trees hold up to " + FREE_PEOPLE + " people. Plus has no limit, and you can invite more than " + FREE_INVITES + " relatives."],
    ["More tools", "", Object.keys(PLUS_FEATURES).filter((k) => k !== "invites").map((k) => PLUS_FEATURES[k])],
    ["Early access to new features, and more", "New tools reach Plus first, and we keep adding Plus-only extras over time."],
  ];
  const featHtml = `<ul class="feat">${feats.map(([t, s, bl]) => `<li>${TICK}<div><b>${H.escHtml(t)}</b>${s ? `<small>${H.escHtml(s)}</small>` : ""}${bl ? `<ul class="bl">${bl.map((x) => `<li>${H.escHtml(x)}</li>`).join("")}</ul>` : ""}</div></li>`).join("")}</ul>`;
  let body;
  if (!plan.plus || plan.via === "founder") {
    const founder = plan.via === "founder" ? `<div class="state"><b>Plus is included for you</b><p>You own the main family tree, so nothing is limited. You can still try checkout below with a Stripe test card, or sign in with a second account to see what everyone else sees.</p></div>` : "";
    const act = user
      ? `<button class="btn pri full" type="button" id="go"${notReady ? " disabled data-off" : ""}>Start Plus</button>`
      : `<a class="btn pri full" href="/signup?next=/plus">Create a free account to start</a><p class="alt" style="margin-top:12px">Already have one? <a href="/login?next=/plus">Log in</a></p>`;
    const why = url.searchParams.get("why") === "people" ? `<div class="state"><b>This tree is full</b><p>A free tree holds up to ${FREE_PEOPLE} people. Everyone already in it stays, and you can keep editing. Plus lets it grow past that.</p></div>` : "";
    const on = saleActive();
    body = `${founder}<h1 class="gold">Family Remnants Plus</h1>${saleBanner()}${why}
<div class="opts" role="group" aria-label="Billing">
<button class="opt" type="button" data-i="month" aria-pressed="true"><b>${on ? `<s class="was">${money(PRICES.month.cents)}</s> ` : ""}${money(on ? salePrice(PRICES.month.cents, "month") : PRICES.month.cents)}<small> / month</small></b><span>${on ? "First " + SALE.months + " months, then " + money(PRICES.month.cents) + " a month. Cancel any time" : "Pay monthly, cancel any time"}</span></button>
<button class="opt" type="button" data-i="year" aria-pressed="false"><i>${on ? money(SALE.amountOff.year) + " off" : "Save $29"}</i><b>${on ? `<s class="was">${money(PRICES.year.cents)}</s> ` : ""}${money(on ? salePrice(PRICES.year.cents, "year") : PRICES.year.cents)}<small> / year</small></b><span>${on ? "First year only, then " + money(PRICES.year.cents) + " a year" : "Approx $16.50/mo"}</span></button>
</div>
${featHtml}${act}
<p class="err" id="err" role="alert" style="margin-top:10px;text-align:center">${notReady ? "Payments aren't switched on yet." : ""}</p>
<p class="alt"><a href="${user ? "/account" : "/"}">${user ? "← My trees" : "← Back"}</a></p>`;
  } else if (plan.via === "member") {
    const used = await H.ownerUsed(env, user.id);
    body = `<span class="tag">Plus</span><h1>You have Plus</h1><p class="sub">${H.escHtml(plan.owner)} shares their plan with you.</p>
${spaceHtml(used, PLUS_CAP)}${featHtml}<p class="alt"><a href="/account">← My trees</a></p>`;
  } else {
    const used = await H.ownerUsed(env, user.id);
    const list = (await env.DB.prepare("SELECT pm.email, u.id AS uid FROM plan_members pm LEFT JOIN users u ON u.email = pm.email WHERE pm.owner_id = ? ORDER BY pm.added_at").bind(user.id).all()).results;
    const per = plan.interval === "year" ? "$" + Math.round((plan.amount || 19900) / 100) + " a year" : "$" + Math.round((plan.amount || 1900) / 100) + " a month";
    const status = plan.status === "past_due" ? "The last payment didn't go through. Stripe will try again, or you can update your card." : plan.cancelAtEnd ? "Ends " + dateText(plan.periodEnd) + ". You can start it again before then from Manage billing." : "Renews " + dateText(plan.periodEnd) + " · " + per;
    const people = list.map((m) => `<li><span>${H.escHtml(m.email)}<small>${m.uid ? "Has Plus" : "Gets Plus when they sign up with this email"}</small></span><button class="btn ghost danger" type="button" data-rm="${H.escHtml(m.email)}">Remove</button></li>`).join("");
    body = `<span class="tag">Plus</span><h1>Your Plus plan</h1>
${url.searchParams.get("welcome") ? `<p class="sub" style="color:var(--fern)"><b>Thank you. Plus is on.</b></p>` : ""}
<div class="state"><b>${plan.status === "trialing" ? "Plus (trial)" : "Plus is active"}</b><p>${H.escHtml(status)}</p></div>
<div class="acts"><button class="btn pri" type="button" id="portal">Manage billing</button><span class="err" id="err" role="alert" style="align-self:center;margin:0"></span></div>
${spaceHtml(used, PLUS_CAP)}
<h2>People you share Plus with</h2><p class="sub" style="text-align:left;margin:0 0 6px">Up to ${PLAN_MEMBERS} people get Plus too. They need an account with the email you enter. Tell them to sign up with it.</p>
${people ? `<ul class="ppl">${people}</ul>` : ""}
<p class="rnote" style="margin:0 0 8px;color:var(--muted);font-size:.88rem">${list.length} of ${PLAN_MEMBERS} used</p>
<form class="add" id="addf"><label>Email<input type="email" name="email" autocomplete="off" placeholder="name@example.com" required></label><button class="btn" type="submit"${list.length >= PLAN_MEMBERS ? " disabled" : ""}>Add</button></form>
<h2>What Plus gives you</h2>${featHtml}
<p class="alt"><a href="/account">← My trees</a></p>`;
  }
  const script = `${H.POST_JSON}
var err=document.getElementById("err"),iv="month";
document.querySelectorAll(".opt").forEach(function(b){b.onclick=function(){iv=b.dataset.i;document.querySelectorAll(".opt").forEach(function(o){o.setAttribute("aria-pressed",o===b?"true":"false")})}});
function go(btn,url,body){btn.disabled=true;err.textContent="";post(url,body).then(function(j){(window.top||window).location.href=j.url}).catch(function(x){err.textContent=x.message;btn.disabled=false})}
window.addEventListener("pageshow",function(){document.querySelectorAll("#go,#portal").forEach(function(b){if(!b.hasAttribute("data-off"))b.disabled=false});if(!document.querySelector("[data-off]"))err.textContent=""});
if(window.parent!==window){var sendH=function(){var pl=document.querySelector(".plus");if(!pl)return;var h=Math.ceil(pl.getBoundingClientRect().bottom+window.scrollY+22);parent.postMessage({frPlusH:h},location.origin)};sendH();addEventListener("load",sendH);addEventListener("resize",sendH);if(window.ResizeObserver)new ResizeObserver(sendH).observe(document.querySelector(".plus"))}
var g=document.getElementById("go");if(g)g.onclick=function(){go(g,"/api/plus/checkout",{interval:iv})};
var p=document.getElementById("portal");if(p)p.onclick=function(){go(p,"/api/plus/portal",{})};
var f=document.getElementById("addf");if(f)f.onsubmit=function(e){e.preventDefault();post("/api/plus/members",{email:f.email.value}).then(function(){location.reload()}).catch(function(x){err.textContent=x.message})};
document.querySelectorAll("[data-rm]").forEach(function(b){b.onclick=function(){post("/api/plus/members",{action:"remove",email:b.dataset.rm}).then(function(){location.reload()}).catch(function(x){err.textContent=x.message})}});`;
  // ?embed=1: shown inside the overlay on the tree pages (public/site/plus.js). Links and Stripe open in the whole window, not the frame.
  const embed = url.searchParams.get("embed") === "1";
  const EMBED = `<base target="_top"><style>body{background:transparent;padding:0;display:block}.theme,.plus .alt:last-child{display:none}main.card{box-shadow:none;border:0;max-width:none;border-radius:0;padding:28px 28px 24px;background:transparent}.plus{max-width:600px;margin:0 auto}.mark{width:52px;height:52px;margin:0 auto 4px}@media(min-width:780px){main.card{padding:14px 30px 10px}main.card>a:first-child{display:block;text-align:center;margin:0}.plus h1.gold{padding-top:0}.plus{max-width:860px}.plus h1{margin:0 0 14px;font-size:1.75rem}.plus .opt{padding:9px 14px}.plus .opt b{font-size:1.45rem}.plus .opts{margin-bottom:10px;gap:12px}.plus .err:empty{display:none}.plus ul.feat{border-top:0}.plus ul.feat small{font-size:.85rem;line-height:1.4}.plus .alt{margin:8px 0 0}.plus ul.feat{display:grid;grid-template-columns:1.1fr 1fr;column-gap:30px;margin-bottom:12px}.plus ul.feat>li{grid-column:1;padding:5px 0}.plus ul.feat>li:nth-child(4){grid-column:2;grid-row:1/span 4;border-bottom:0}.plus ul.feat ul.bl li{padding:0;line-height:1.45}.plus ul.feat ul.bl{margin-top:3px;font-size:.85rem}}@media(min-width:780px) and (max-height:700px){.plus ul.feat>li{padding:4px 0}.plus ul.feat ul.bl li{line-height:1.3}main.card{padding-top:8px}.plus .opt{padding:6px 14px}.plus .opts{margin-bottom:6px}.plus ul.feat ul.bl{font-size:.8rem}.plus h1{margin-bottom:10px}}</style>`;
  return H.shell("Plus", (embed ? EMBED : "") + `<style>${CSS}${SALE_CSS}</style><div class="plus">${body}</div>`, script, true);
}

// Returns a Response for the Plus routes, or null if the path isn't one of them.
export async function billingRoute(lower, method, request, env, url, user, H) {
  if (!env.DB) return null;
  try {
    if (lower === "/plus" && (method === "GET" || method === "HEAD")) { const r = await page(env, url, user, H); const h = new Headers(r.headers); h.set("cache-control", "no-store"); return new Response(r.body, { status: r.status, headers: h }); }
    if (lower === "/api/plus/checkout" && method === "POST") return await checkout(request, env, url, user, H);
    if (lower === "/api/plus/portal" && method === "POST") return await portal(request, env, url, user, H);
    if (lower === "/api/plus/members" && method === "POST") return await members(request, env, url, user, H);
    if (lower === "/api/stripe/webhook" && method === "POST") return await webhook(request, env, H);
  } catch (e) {
    if (e instanceof StripeError) return H.json({ error: e.status === 501 ? e.message : "Stripe said: " + e.message }, e.status === 501 ? 501 : 502);
    throw e;
  }
  return null;
}
