// Public legal pages: /privacy, /terms and /your-data (the outside-services chart). English, plus /<lang>/privacy and /<lang>/terms (worker.js runs front-i18n translate() over it; only pieces found in public/site/i18n/front/<code>.json are translated, the rest stays English).
// Google's OAuth consent screen links to /privacy, so keep it true to what the worker and cloud.js actually do.
// If storage, sign-in or the Google Drive scopes change, update this page in the same pull request.

import { headHtml, footHtml } from "./landing.js";

const ORIGIN = "https://familyremnants.com";
const UPDATED = "25 December 2026";

export const LEGAL_PATHS = ["/privacy", "/terms", "/your-data"];

const PAGES = {
  "/privacy": {
    title: "Privacy Policy | Family Remnants",
    desc: "What Family Remnants stores, who can see it, how optional Google Drive backups work, and how to remove your data.",
    h1: "Privacy policy",
    lead: "Family Remnants is a family tree website at familyremnants.com.",
    body: () => `
<h2>What we keep, and why</h2>
<ul>
<li><b>The email you sign in with:</b> it's your sign-in name, so you can log in and get back into your account.</li>
<li><b>Your trees, details, stories and files:</b> so they're saved and open on any of your devices, and so you can share them with relatives.</li>
<li><b>Sign-in cookies:</b> so you stay signed in between visits. The cookie is stored in your own browser.</li>
<li><b>Backups:</b> so your tree can be restored if something goes wrong. They're stored on encrypted servers, and only you, and any co-owners you add, can restore them from your account.</li>
<li><b>A log of share link opens:</b> when someone opens a view link, edit link or invite to a tree, we note the time, the kind of device (phone, tablet or computer) and the country, so the tree's owner can see whether a link was used. We don't store the visitor's address, name or account in this log. Entries are deleted after 90 days, and the owner can switch the log off, which also clears it, in Share and Collaborate.</li>
<li><b>Feedback you send:</b> if you use Send feedback, we keep your message, the kind you picked, the name of the page you were on, the site version, and a reply email only if you typed one. We read it to improve the site. It never includes your tree, and you don't need an account to send it.</li>
<li><b>Some settings:</b> so the site remembers your choices on that device. These are saved in your own browser, not on our servers.</li>
</ul>

<h2>How we use it</h2>
<p>Only to run Family Remnants: to save your trees, show them to you and the people you share them with, and keep them backed up. We don't sell or share your information, show ads, or use third-party trackers. We keep anonymous visit counts (which pages are viewed, and roughly what kind of device, language and arrival source), with no cookies, addresses or names attached, to see how the site is used.</p>

<h2>If you pay for Plus</h2>
<p>Payments are handled by Stripe, so your card details go to Stripe and never reach us. We keep your Stripe customer and subscription numbers, the plan you're on and when it renews, so we can switch Plus on and off. Stripe's own <a href="https://stripe.com/privacy" rel="noopener">privacy policy</a> covers what it holds. The people you add to a Plus plan are stored as email addresses until you remove them or delete your account.</p>

<h2>Who can see your trees</h2>
<p>Your trees are private. Only you and the people you share a link or invite with can open them, and you can turn sharing off at any time.</p>
<div class="tip"><p><b>Keep your recovery code safe.</b> When you make an account you get a recovery code. Save it somewhere safe. We have no way to restore a lost recovery code, because we only keep a scrambled copy of it. If you lose both your password and your recovery code, we can't get your old account back. There is no emailed link or other way around this, so the old account and its trees stay out of reach unless the site owner can make you a reset link.</p></div>

<h2>Optional Google Drive backups</h2>
<p>If you choose to connect Google Drive, the site saves backup copies of your trees there.</p>
<ul>
<li><b>Google Drive</b> uses the <code>drive.file</code> permission: the site can only create and use its own backup files, in a folder named "Family Remnants backups". It can't see any other file in your Drive.</li>
<li>Your account email is read only to show which account is connected.</li>
<li>You can disconnect at any time from Tools &gt; Backups, or remove access in your Google account settings. Backup files already saved stay in your drive for you to keep or delete.</li>
</ul>
<p>Family Remnants' use and transfer of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener">Google API Services User Data Policy</a>, including the Limited Use requirements. This information is used only to save your backups, and is never sold, shared, used for ads or used to train AI models.</p>

<h2>Removing your information</h2>
<p>You can delete your trees, people and files yourself at any time, and export a copy whenever you like.</p>
<p>You can also delete your whole account from Settings &gt; General, or from Delete account on My trees. This ends any Plus plan so you are not billed again, and removes your account and sign-in details, the trees you own with their files, backups, share links and invites, and your Google Drive connection, straight away and for good. A tree you share as a co-owner with someone else is handed to them instead of deleted.</p>


<p class="updated">Last updated ${UPDATED}.</p>`,
  },

  "/your-data": {
    title: "Your Data | Family Remnants",
    desc: "To keep the site running we use a small number of outside services. They only handle your information to do the job described below, on our instructions. We don't sell or share your information with anyone.",
    h1: "Your Data",
    lead: "To stay true to our promise of privacy and transparency, here are the small number of outside services we use to keep the site running. They only handle your information to do the job described below, on our instructions, and we don't sell or share your information with anyone.",
    body: () => `
<h3>Always in use</h3>
<table class="sp"><thead><tr><th>Service</th><th>What it does for us</th><th>What it can see</th></tr></thead><tbody>
<tr><td>GitHub<small>Code and app builds</small></td><td data-l="What it does for us"><ul><li>Holds the site's code</li><li>Builds the downloadable apps</li></ul></td><td data-l="What it can see">Nothing.</td></tr>
<tr><td>Cloudflare<small>Hosting, database, file storage, backups</small></td><td data-l="What it does for us"><ul><li>Runs the website</li></ul></td><td data-l="What it can see">The website code from GitHub, and basic information such as your IP address, used to load pages and to prevent DDoS attacks, identity theft and other abuse.</td></tr>
<tr><td>Cloudflare DNS<small>Email check at sign-up</small></td><td data-l="What it does for us"><ul><li>Checks if an email's domain can receive mail</li><li>Turns away fake sign-ups</li></ul></td><td data-l="What it can see">Only the part after the @ sign, never the username.</td></tr>
</tbody></table>

<h3>Only if you use the feature</h3>
<table class="sp"><thead><tr><th>Service</th><th>What it does for us</th><th>What it can see</th></tr></thead><tbody>
<tr class="opt"><td>Resend<small>Email delivery</small></td><td data-l="What it does for us"><ul><li>Sends reminders if you switch it on</li></ul></td><td data-l="What it can see">The recipient's email address and the message being sent.</td></tr>
<tr class="opt"><td>Stripe<small>Plus payments</small></td><td data-l="What it does for us"><ul><li>Takes payment for Plus</li><li>Manages billing</li></ul></td><td data-l="What it can see">Your card details, billing details and email. Card details never reach us.</td></tr>
<tr class="opt"><td>Google Drive<small>Backups you connect</small></td><td data-l="What it does for us"><ul><li>Stores backups</li><li>Only if you connect the account</li></ul></td><td data-l="What it can see">Only the backup files the site creates, and your account email to show what's connected.</td></tr>
<tr class="opt"><td>Photon (Komoot)<small>Place search</small></td><td data-l="What it does for us"><ul><li>Open-source place-search engine using OpenStreetMap data</li><li>Run by Komoot (located in Germany)</li><li>Finds places when you look up where someone was born, lived or is buried</li></ul></td><td data-l="What it can see">Only the place text you type, sent through our server so your IP address isn't shared. Not who it's about or which tree.</td></tr>
<tr class="opt"><td>OpenStreetMap and OpenFreeMap<small>Map pictures</small></td><td data-l="What it does for us"><ul><li>Draws the map</li><li>Used on the Map page and for grave locations</li></ul></td><td data-l="What it can see">Your IP address and which part of the map you view, because your browser loads the map directly. Not your tree.</td></tr>
</tbody></table>
`,
  },

  "/terms": {
    title: "Terms of Use | Family Remnants",
    desc: "The terms for using Family Remnants, the family tree website that is free to start.",
    h1: "Terms of use",
    lead: "These terms cover your use of Family Remnants at familyremnants.com. By using the site you agree to them.",
    body: () => `
<h2>Your content stays yours</h2>
<p>You own the trees, stories, photos and files you add. You give us permission to store them and show them to you and the people you share with, only so the site can work. Read our <a href="/privacy">privacy policy</a> for what we keep and who can see it.</p>

<h2>Using the site fairly</h2>
<ul>
<li>Only add photos, documents and details you have the right to share.</li>
<li>Be thoughtful about living relatives. Use the privacy settings when you share.</li>
<li>Don't use the site to break the law, harass anyone, or upload harmful files.</li>
<li>Don't try to get into trees or accounts that aren't yours, or overload the site.</li>
</ul>

<h2>Your account</h2>
<p>Keep your password and recovery code safe. Anyone with an edit link or invite can change a tree, so share them only with people you trust, and turn links off when you no longer need them.</p>

<h2>Family Remnants Plus</h2>
<p>Plus is an optional paid plan: US$19 a month or US$199 a year, plus any sales tax or VAT that applies. It renews until you cancel, and you can cancel any time from Manage billing; you keep Plus until the end of the period you've paid for. We don't give refunds for a period that has started, unless the law says we must. If Plus ends, your trees and files stay, but you can't add more than the free limits allow and the Plus features lock again. You can share one Plus plan with up to two other people; the person who pays can remove them at any time. We may change prices or what Plus includes, and will tell you before a change reaches your next payment.</p>

<h2>Optional Google Drive backups</h2>
<p>If you connect Google Drive, the site saves backup copies of your trees into your own drive, as described in the <a href="/privacy">privacy policy</a>. You can disconnect at any time. Your use of Google Drive is also covered by Google's own terms.</p>

<h2>Keep your own copies</h2>
<p>We work hard to keep your trees safe and back them up every week, but the site is provided as it is, without guarantees. Please export a copy of anything important from time to time.</p>

<h2>Changes and ending</h2>
<p>We may change the site or these terms; if the terms change, we'll update this page and the date below. You can stop using the site and delete your trees or your account at any time. We may suspend accounts that break these terms.</p>
<p class="updated">Last updated ${UPDATED}.</p>`,
  },
};

// path is lower-cased and has no trailing slash
export function legalHtml(path, parts) {
  const pg = Object.prototype.hasOwnProperty.call(PAGES, path) ? PAGES[path] : null;
  if (!pg) return null;
  const ld = [
    { "@context": "https://schema.org", "@type": "WebPage", name: pg.h1, description: pg.desc, url: ORIGIN + path, dateModified: "2026-12-25" },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Home", "/"], [pg.h1, path]].map(([name, u], i) => ({ "@type": "ListItem", position: i + 1, name, item: ORIGIN + u })) },
  ];
  return `${headHtml({ title: pg.title, desc: pg.desc, path, ld, ...parts })}
<main>
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>${pg.h1}</span></nav>
<article class="doc">
<h1>${pg.h1}</h1>
<p class="lead">${pg.lead}</p>
${pg.body()}
</article>
</main>
${footHtml(parts.themeBtn)}`;
}
