// Public help pages: /how-it-works, /guides and one page per guide.
// Each one is written around a phrase people search for. Keep real family names out: these pages are public.

import { headHtml, footHtml, GUIDE_LINKS } from "./landing.js";
import { MORE_PAGES, MORE_LEADS } from "./guides-more.js";

const ORIGIN = "https://familyremnants.com";

const CTA = `<div class="cta"><p>Ready to try it?</p><div class="ctas"><a class="btn pri" href="/start">Start your family tree</a><a class="btn" href="/signup">Create free account</a></div></div>`;

// slug -> page. body is trusted HTML written here, never user input.
const PAGES = {
  ...MORE_PAGES,
  "how-it-works": {
    title: "How Family Remnants Works: Free Family Tree Maker Guide",
    desc: "A step-by-step walk-through of Family Remnants, the private, free-to-start family tree maker: add people, both sides of the family, stories, private sharing and exports.",
    h1: "How Family Remnants works",
    lead: "Family Remnants is a privacy-focused family tree builder. It is free to start (with an optional Plus plan for more room and extras), runs in your web browser (or as an optional app), and you can try it before you make an account. Your tree is private, and you choose who sees what. Here is the whole thing, start to finish.",
    body: `
<h2>1. Start with yourself</h2>
<p>Open a <a href="/start">blank tree</a>. The first card is you: click it and type your name. Dates and places are optional. You can type a date the way you'd say it, like "4 May 1962", and the calendar button helps if you'd rather pick one.</p>
<h2>2. Add parents, a partner and children</h2>
<p>Every card has quick-add buttons around it: parents above, children below, a partner beside. Each new person gets their own card, and the lines between them are drawn for you. If someone has passed away, mark them so, and add a death date if you know it.</p>
<figure class="shot narrow"><img src="/img/how/details-add-relative.webp" width="560" height="1091" loading="lazy" decoding="async" alt="The details panel for a person in a sample tree, with Add a relative buttons for a sibling, spouse and child, and lists of their parents, partner, children and siblings."><figcaption>Click a card and its details open beside the tree, with buttons to add a sibling, partner or child.</figcaption></figure>
<h2>3. Move around the tree</h2>
<p>The tree is drawn as an hourglass: the person you pick sits in the middle, with their ancestors above and their children and grandchildren below. Click anyone and the tree re-centres on them. Drag to move, scroll or pinch to zoom, and use Fit to see everyone at once.</p>
<figure class="shot"><img src="/img/how/tree-both-sides.webp" width="1200" height="847" loading="lazy" decoding="async" alt="A sample family tree with four generations as cards: one side of the family in blue outlines and the other side in ochre, joined by marriage lines and a couple with two children below."><figcaption>The tree with cards: one side in blue, the other in ochre, with the couple and their children where the two meet.</figcaption></figure>
<h2>4. Build both sides of the family</h2>
<p>Your side of the family is drawn in blue and your partner's side in ochre, so in-laws never get muddled. Marriages, divorces, remarriages, step, adoptive and foster parents and twins all have their own place. <a href="/guides/family-tree-both-sides">More on both sides of the family</a>.</p>
<h2>5. Keep stories, documents and photos</h2>
<p>Open someone's details and choose "Add a story or document" to attach a letter, a certificate, a photo or a memory you've written down. <a href="/guides/family-stories-and-photos">More on stories and photos</a>.</p>
<h2>6. Save it to a free account</h2>
<p>Until you make an account, your tree stays in your own browser. Create a free account and it saves online, so you can open it from any phone or computer. Every change saves on its own; there's no Save button to forget.</p>
<h2>7. Share it with relatives, privately</h2>
<p>From the Share panel, copy a view-only link or an edit link, or invite a relative with their own role, and send it to family. You can limit a link or invite to the people you pick, so a relative only ever sees their own branch. Edit links ask the visitor's name first, so the history shows who changed what. You can turn a link off at any time. <a href="/guides/share-family-tree-with-relatives">More on sharing</a>.</p>
<h2>8. Look at it in other ways</h2>
<ul>
<li><b>Fan chart:</b> your ancestors in a half circle, five generations deep. <a href="/guides/family-fan-chart">How to make a fan chart</a>.</li>
<li><b>Timeline:</b> births, marriages and deaths in order, year by year.</li>
<li><b>Gaps and mistakes:</b> who still needs a date, a place or a parent, plus dates that can't be right and places spelled more than one way.</li>
<li><b>Family book:</b> a printable book of everyone, to give at a family gathering.</li>
</ul>
<figure class="shot"><img src="/img/how/ladder-chart.webp" width="1200" height="847" loading="lazy" decoding="async" alt="The same sample family as a ladder chart: ancestors of one side in blue, of the other side in ochre, with the couple in the middle."><figcaption>The Ladder chart lines the generations up in columns, so you can read across from the couple to their grandparents.</figcaption></figure>
<h2>9. Keep it safe and take your data anywhere</h2>
<p>Add 2 Factor Authentication and keep your recovery code safe. Prefer to keep everything on your own device? Install an app and use it with no account, and sync later if you wish.</p>
<p>Under Tools, "Import or export" brings in a GEDCOM file from another family tree program, and saves your tree as GEDCOM, a spreadsheet, a picture or a full backup. <a href="/guides/import-gedcom">More on GEDCOM</a>.</p>
${CTA}`,
  },

  "download": {
    title: "Download Family Remnants for Windows, Mac, Android and iPhone",
    desc: "Get the Family Remnants family tree app for Windows, Mac and Android, or add it to your iPhone. Works offline and syncs across your devices with Plus, or use it online for free.",
    h1: "Download Family Remnants",
    lead: "Use Family Remnants on the web, or install it on your computer or phone. The apps work without an internet connection, and you can log in to keep all your devices in sync.",
    body: `
<h2>Pick your device</h2>
<div class="dlgrid">
<div class="dlc"><h3>Windows</h3><p>For Windows 10 and 11.</p><p><a class="btn pri" href="/download/windows">Download for Windows</a></p><p class="dlv" data-v="windows"></p><p class="dlsoon" data-soon="windows" hidden>This installer is still being built. Check back soon.</p><p>Windows may say it protected your PC. Choose More info, then Run anyway.</p><p><a href="/download/msi">Installer for managed computers (.msi)</a></p></div>
<div class="dlc"><h3>Android</h3><p>For Android phones and tablets.</p><p><a class="btn pri" href="/download/android">Download for Android</a></p><p class="dlv" data-v="android"></p><p class="dlsoon" data-soon="android" hidden>This installer is still being built. Check back soon.</p><p>When your phone asks, allow installs from your browser or your Files app, then open the downloaded file.</p></div>
<div class="dlc"><h3>Mac</h3><p>For Macs with Apple silicon (M1 or newer).</p><p><a class="btn pri" href="/download/mac">Download for Mac</a></p><p class="dlv" data-v="mac"></p><p class="dlsoon" data-soon="mac" hidden>This installer is still being built. Check back soon.</p><p>Open the file and drag Family Remnants to Applications. The first time, right-click the app and choose Open.</p></div>
<div class="dlc"><h3>iPhone and iPad</h3><p>There is no App Store app yet, but the website installs like one.</p><ol><li>Open familyremnants.com in Safari.</li><li>Tap the Share button.</li><li>Tap Add to Home Screen.</li></ol></div>
</div>
<h2>Works without internet</h2>
<p>The apps keep your tree on your own device, so you can add people and read stories anywhere, even with no signal. Nothing leaves your device until you choose to log in.</p>
<h2>Keep every device in sync</h2>
<p>Log in from the account menu inside the app, using your Family Remnants email and password. Your tree then syncs with familyremnants.com, so a change on your phone shows up on your computer. If you log out, the tree stays on that device.</p>
<h2>Or use the online version</h2>
<p>You don't have to install anything. Open familyremnants.com in any modern browser and log in to find the same tree.</p>
<p><a class="btn" href="/start">Open the online version</a></p>
<h2>Updates</h2>
<p>When a newer version is out, the app shows Update available. Tap it and the app downloads and installs the new version itself. Your tree is kept.</p>
${CTA}
<script>(function(){fetch("/download/latest.json").then(function(r){return r.json()}).then(function(d){["windows","android","mac"].forEach(function(k){var x=d&&d[k],v=document.querySelector('[data-v="'+k+'"]'),s=document.querySelector('[data-soon="'+k+'"]');if(x){if(v)v.textContent="v1.0."+x.build+" \u00b7 "+Math.round(x.size/1048576)+" MB"}else{if(s)s.hidden=false;var a=document.querySelector('a.btn[href="/download/'+k+'"]');if(a){a.removeAttribute("href");a.setAttribute("aria-disabled","true");a.style.opacity=".5";a.style.cursor="not-allowed"}}})}).catch(function(){})})()</script>`,
  },

  "share-family-tree-with-relatives": {
    title: "How to Share a Family Tree with Relatives (Free, Collaborative)",
    desc: "Share your family tree with relatives using a view-only or edit link. Build a collaborative family tree together, see who changed what, and turn links off any time.",
    h1: "How to share a family tree with relatives",
    lead: "A family tree is never finished by one person. Somebody remembers a great-aunt's married name, somebody else has the old photos. Family Remnants lets you share your tree with a link, so relatives can look, or help build it with you.",
    body: `
<h2>Two kinds of link</h2>
<ul>
<li><b>View-only link:</b> relatives can explore the tree and see who is who, but can't change anything. To protect privacy, view links show names and relationships but leave out dates, places, notes and attached files.</li>
<li><b>Edit link:</b> relatives can add people, fix dates and attach stories. This is how you make a collaborative family tree.</li>
</ul>
<p>Nobody needs an account to open either link.</p>
<h2>How to share your tree</h2>
<ol>
<li><a href="/signup">Create a free account</a> and save your tree to it.</li>
<li>Open the tree and choose <b>Tools</b>, then <b>Share and Collaborate</b>, in the side menu.</li>
<li>Copy the view-only link or the edit link.</li>
<li>Send it by text message, email or a family group chat.</li>
</ol>
<div class="tip"><p><b>Tip:</b> right-click a person and choose "Share from here" to make a link that opens the tree at that person. It's handy for sending each branch of the family their own part of the tree.</p></div>
<h2>Who changed what</h2>
<p>When someone opens an edit link, they type their name before the tree loads. Every change is saved in the history with that name next to it, so you always know who added what. If something goes wrong, undo it, or go back to any earlier version of the tree.</p>
<h2>Edits show up straight away</h2>
<p>If two people have the tree open at once, each sees the other's changes appear within seconds, with a short note saying what changed. Nobody's work gets overwritten.</p>
<h2>Turning a link off</h2>
<p>From the Share panel, make a new link to switch the old one off. Anyone with the old link can no longer open the tree.</p>
<h2>Relatives can start their own tree</h2>
<p>A relative who wants their own copy can pick a person and choose "Start my tree from here". They choose which people to bring, and a new tree opens in their own account. Your tree stays as it is.</p>
${CTA}`,
  },

  "family-tree-both-sides": {
    title: "Family Tree with Both Sides of the Family and In-Laws",
    desc: "Build a family tree with both sides of the family: your side and your partner's, in-laws, step-families, remarriages and adoptions, each clearly marked.",
    h1: "A family tree with both sides of the family",
    lead: "Most family trees grow lopsided: one side gets filled in and the other is a few names. Family Remnants keeps both sides of the family, and the in-laws who join them, side by side and easy to tell apart.",
    body: `
<h2>Your side and your partner's side</h2>
<p>Your blood relatives are marked in blue and your partner's in ochre. When you add someone, they take on the colour of the side they belong to, so a cousin by marriage never gets mixed up with a cousin by blood.</p>
<h2>In-laws, marriages and remarriages</h2>
<p>Add a partner to anyone in the tree, and add more than one if they married again. Each couple can be marked married, engaged, divorced, separated or widowed, and the line between them is drawn to match.</p>
<h2>Step, adoptive and foster families</h2>
<p>When you add a child or parent, choose whether the link is by birth, step, adoption or fostering. Those links are drawn as dotted lines and named correctly, so the relationship finder says "stepmother" and not "mother".</p>
<h2>How is this person related to me?</h2>
<p>Pick any two people and ask how they are related. You get the answer in plain words, and you can light up the line between them on the tree.</p>
<h2>See each family on its own</h2>
<p>The Households page lists each couple with their children and grandchildren, generation by generation. The Gaps and mistakes page shows which side still needs work.</p>
${CTA}`,
  },

  "family-fan-chart": {
    title: "Family Fan Chart Maker: Make a Free Ancestor Fan Chart",
    desc: "Make a family fan chart free online. See five generations of ancestors in a half circle, re-centre on anyone, fill in missing parents and print or save it.",
    h1: "How to make a family fan chart",
    lead: "A fan chart shows your direct ancestors in a half circle: you at the centre, your parents in the first ring, grandparents in the next, and so on outwards. It's the quickest way to see which branches are full and which still have gaps.",
    body: `
<h2>Make your fan chart in four steps</h2>
<ol>
<li><a href="/start">Open a tree</a> and add yourself, your parents and as many grandparents as you know.</li>
<li>Choose <b>Fan chart</b> in the side menu.</li>
<li>Double-click anyone in the fan to put them in the middle. Use Back to return.</li>
<li>Click an empty, dashed slot to add a missing parent right from the chart.</li>
</ol>
<h2>What the fan chart shows</h2>
<ul>
<li>Five generations of ancestors, each ring one generation further back.</li>
<li>Father's line on one half and mother's on the other.</li>
<li>Brothers and sisters, and husbands or wives, in rows under the fan.</li>
<li>An arrow under the centre person to step down to their children.</li>
</ul>
<div class="tip"><p><b>Tip:</b> the empty slots are your to-do list. Ask an older relative about them, or send them an edit link and let them fill the gaps in themselves.</p></div>
<h2>Moving around</h2>
<p>Drag to move, scroll or pinch to zoom, and press Fit to see the whole fan. On a phone, tap once to pick a person and tap again to open their details.</p>
<h2>Print it or save it</h2>
<p>Use your browser's print option to print the chart, or export a picture of the tree from Tools, "Import or export".</p>
${CTA}`,
  },

  "private-family-tree": {
    title: "Private Family Tree Website: Only Family You Invite Can See It",
    desc: "Family Remnants is a privacy-focused private family tree website. Only people you invite can see your tree, you choose which people they see, and living relatives' details stay protected.",
    h1: "A private family tree website",
    lead: "A family tree is full of personal details: birthdays, maiden names, home towns. Those shouldn't be public. Family Remnants is a privacy-focused family tree builder: your tree is private unless you choose to share it, and you choose exactly how much each person sees.",
    body: `
<h2>Who can see your tree</h2>
<ul>
<li><b>You</b>, signed in to your account.</li>
<li><b>People you send a link to</b>, and only while that link is switched on.</li>
<li><b>Nobody else.</b> Trees are never listed or published anywhere on the site.</li>
</ul>
<h2>View links show less</h2>
<p>A view-only link shows names and how people are related, but leaves out dates, places, notes and attached files. Only you and people with an edit link see those.</p>
<h2>Choose which people a link shows</h2>
<p>Limit a share link or an invite to the people you pick, for example only one side of the family. Everyone outside that group is left out of what the visitor receives, not just hidden on screen, and anything an editor changes is merged back safely without touching the rest of your tree.</p>
<h2>Give each relative the right role</h2>
<p>Invite a relative to only view, to change only their own details, or to edit. A view-only relative can suggest a change, and you approve it. You can switch any link or invite off at any time.</p>
<h2>Protect living people and photos</h2>
<p>Family customs let you set how photos are shown, and a view-link setting decides whether people who have passed away are shown in full. Living people stay protected either way.</p>
<h2>Hide living people when you export</h2>
<p>Turn on the privacy option before you export or print. Living people keep their names, but their birth dates, places, notes and stories are left out of GEDCOM files, spreadsheets, pictures, printouts and the family book.</p>
<h2>Your account</h2>
<p>Passwords are stored scrambled (hashed), never as plain text. Turn on 2 Factor Authentication with an authenticator app for extra protection. When you sign up you get a recovery code: keep it safe, because it's how you get back in if you forget your password. On a phone you can also add a passcode or fingerprint lock.</p>
<h2>Keep it on your own device</h2>
<p>The optional apps work with no account and no internet connection, and the built-in document scanner reads papers on your own device. You can sync with your account later if you want your tree on every device.</p>
<h2>Your data stays yours</h2>
<p>You can download a full backup or a GEDCOM file at any time, and take your tree to any other program. You can delete your whole account yourself. Deleted trees can be brought back for 30 days, then they're gone for good.</p>
${CTA}`,
  },

  "import-gedcom": {
    title: "Import a GEDCOM File Online, Free: Move Your Family Tree",
    desc: "Import a GEDCOM file online for free and carry on building your family tree. Check it before it goes in, then export GEDCOM or GEDCOM 7 any time.",
    h1: "How to import a GEDCOM file",
    lead: "GEDCOM is the standard file format family tree programs use to swap trees. If you've built a tree somewhere else, you can export it as GEDCOM and bring it into Family Remnants for free.",
    body: `
<h2>1. Get a GEDCOM file from your old site or program</h2>
<p>Look for "Export", "Download tree" or "GEDCOM" in its settings. Some sites send it as a .zip: open the zip to get the .ged file inside.</p>
<h2>2. Import it</h2>
<ol>
<li><a href="/start">Open a tree</a> (or a new tree in your account).</li>
<li>Open <b>Tools</b> in the side menu and choose <b>Import or export</b>.</li>
<li>Choose your .ged file.</li>
<li>Check the preview: it shows what is in the file before anything in your tree changes.</li>
<li>Confirm, and your tree appears.</li>
</ol>
<div class="tip"><p><b>Tip:</b> after importing, run <b>Find duplicates</b> from Tools. It shows likely doubles side by side on the tree so you can merge them, or mark them as different people.</p></div>
<h2>What comes across</h2>
<p>Names, births, deaths, places, marriages, parents and children, and notes. Photos and attached files usually aren't inside a GEDCOM file, so add those afterwards.</p>
<h2>Exporting</h2>
<p>From the same place you can export GEDCOM (works with most programs) or GEDCOM 7 (the newer version some sites use), as well as a spreadsheet, a text list, a picture or a full backup.</p>
${CTA}`,
  },

  "family-stories-and-photos": {
    title: "Family Tree with Stories and Photos: Keep Family Memories",
    desc: "Add stories, photos, letters and documents to your family tree, kept with the people they belong to. Free space for files, shared only with family you choose.",
    h1: "Add family stories and photos to your tree",
    lead: "Names and dates tell you who someone was. Stories tell you what they were like. Family Remnants keeps stories, photos and documents with the person they belong to, so they're never lost in a drawer or an old phone.",
    body: `
<h2>Add a story, photo or document</h2>
<ol>
<li>Click a person to open their details.</li>
<li>Choose <b>Add a story or document</b>.</li>
<li>Write the story, or attach a file: a photo, a scanned letter or a certificate.</li>
<li>Save. It now sits on that person's details for anyone with an edit link to read.</li>
</ol>
<h2>Ideas for what to add</h2>
<ul>
<li>How your grandparents met.</li>
<li>Old photos, with who is in them and where they were taken.</li>
<li>Birth, marriage and death certificates.</li>
<li>Recipes, letters and sayings someone was known for.</li>
<li>Where the family lived, and why they moved.</li>
</ul>
<h2>Space for files</h2>
<p>Each account gets 20 MB of free space for files, shared across its trees, with up to 10 MB per file. A small bar shows how much you've used. All your files are listed together on the Files page.</p>
<h2>Who can see them</h2>
<p>Stories and files are seen only by you and people with an edit link. View-only links never show them.</p>
<div class="tip"><p><b>Tip:</b> print a family book from Tools and the stories come with it: a lovely gift for a family gathering.</p></div>
${CTA}`,
  },
};

const LEADS = {
  ...MORE_LEADS,
  "share-family-tree-with-relatives": "View-only and edit links, who changed what, and turning links off.",
  "family-tree-both-sides": "Your side, your partner's side, in-laws, step and adoptive families.",
  "family-fan-chart": "See five generations of ancestors in a half circle.",
  "private-family-tree": "Who can see your tree, and how to protect living people.",
  "import-gedcom": "Move your tree here from another site or program.",
  "family-stories-and-photos": "Keep memories, photos and documents with each person.",
};

export const GUIDE_PATHS = ["/how-it-works", "/download", "/guides", "/learn", ...GUIDE_LINKS.map(([slug]) => "/guides/" + slug)];

// path is already lower-cased and has no trailing slash
export function guideHtml(path, parts) {
  if (path === "/guides") return indexHtml(parts);
  if (path === "/learn") return learnHtml(parts);
  const slug = path === "/how-it-works" ? "how-it-works" : path === "/download" ? "download" : path.startsWith("/guides/") ? path.slice(8) : "";
  const pg = Object.prototype.hasOwnProperty.call(PAGES, slug) ? PAGES[slug] : null;
  if (!pg) return null;
  const isGuide = slug !== "how-it-works" && slug !== "download";
  const crumbs = [["Home", "/"], ...(isGuide ? [["Guides", "/guides"]] : []), [pg.h1, path]];
  const ld = [
    { "@context": "https://schema.org", "@type": "Article", headline: pg.h1, description: pg.desc, image: ORIGIN + "/og.png", url: ORIGIN + path, author: { "@type": "Organization", name: "Family Remnants", url: ORIGIN + "/" }, publisher: { "@type": "Organization", name: "Family Remnants", logo: { "@type": "ImageObject", url: ORIGIN + "/icon-512.png" } }, dateModified: "2026-12-14" },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map(([name, u], i) => ({ "@type": "ListItem", position: i + 1, name, item: ORIGIN + u })) },
  ];
  if (pg.faq) ld.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: pg.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
  const faqHtml = pg.faq ? `<h2>Questions</h2>\n${pg.faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("\n")}` : "";
  const more = GUIDE_LINKS.filter(([s]) => s !== slug).slice(0, 4);
  return `${headHtml({ title: pg.title, desc: pg.desc, path, ld, ...parts })}
<main>
<nav class="crumbs" aria-label="Breadcrumb">${crumbs.slice(0, -1).map(([n, u]) => `<a href="${u}">${n}</a> › `).join("")}<span>${pg.h1}</span></nav>
<article class="doc">
<h1>${pg.h1}</h1>
<p class="lead">${pg.lead}</p>
${pg.body}
${faqHtml}
</article>
<section aria-labelledby="mH">
<h2 id="mH">More guides</h2>
<ul class="glist">${more.map(([s, label]) => `<li><a href="/guides/${s}"><b>${label}</b><span>${LEADS[s]}</span></a></li>`).join("")}</ul>
</section>
</main>
${footHtml(parts.themeBtn)}`;
}

function indexHtml(parts) {
  const title = "Family Tree Guides: Sharing, Fan Charts, GEDCOM | Family Remnants";
  const desc = "Short guides to building a private family tree on Family Remnants: share with relatives, both sides of the family, fan charts, privacy, GEDCOM import, stories and photos.";
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Family tree guides", description: desc, url: ORIGIN + "/guides" }];
  return `${headHtml({ title, desc, path: "/guides", ld, ...parts })}
<main>
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>Guides</span></nav>
<article class="doc" style="max-width:none">
<h1>Family tree guides</h1>
<p class="lead">Short, plain guides to building, sharing and privately keeping your family tree. New here? Start with <a href="/how-it-works">how Family Remnants works</a>.</p>
<ul class="glist">${GUIDE_LINKS.map(([s, label]) => `<li><a href="/guides/${s}"><b>${label}</b><span>${LEADS[s]}</span></a></li>`).join("")}</ul>
${CTA}
</article>
</main>
${footHtml(parts.themeBtn)}`;
}

// /learn: every link the footer used to list under "Learn", each with a one-line hint (phrases are translated in public/site/i18n/front)
const LEARN_LINKS = [
  ["/how-it-works", "How it works", "A walk through Family Remnants from the first person to sharing the tree."],
  ["/download", "Download the app", "Use Family Remnants on Windows, Mac or Android, even offline."],
  ["/guides", "All guides", "Short, plain guides to building and sharing your family tree."],
  ["/privacy", "Privacy policy", "What we keep, who can see it, and how to remove it."],
  ["/your-data", "Your Data", "The few outside services we use, and what each one can see."],
  ["/terms", "Terms of use", "The simple rules for using Family Remnants."],
];

function learnHtml(parts) {
  const title = "Learn About Family Remnants | Family Remnants";
  const desc = "Everything to read about Family Remnants in one place: how it works, the apps, guides, privacy and terms.";
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Learn", description: desc, url: ORIGIN + "/learn" }];
  return `${headHtml({ title, desc, path: "/learn", ld, ...parts })}
<main>
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>Learn</span></nav>
<article class="doc" style="max-width:none">
<h1>Learn</h1>
<p class="lead">Everything to read about Family Remnants, all in one place.</p>
<ul class="glist">${LEARN_LINKS.map(([u, label, hint]) => `<li><a href="${u}"><b>${label}</b><span>${hint}</span></a></li>`).join("")}</ul>
</article>
</main>
${footHtml(parts.themeBtn)}`;
}
