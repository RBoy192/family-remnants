// The public front page (/) for visitors who aren't signed in, plus robots.txt and sitemap.xml.
//
// This is the one page search engines are meant to find. Everything else on the site (trees, share
// links, accounts, the API) sends "noindex" and is blocked in robots.txt, so family data never reaches
// a search engine. Keep real family names out of this page: it is public.

import { PICKER_CSS } from "./front-i18n.js";
import { SALE, saleActive, saleBanner, salePrice, money, SALE_CSS } from "./sale.js";
import { MORE_LINKS } from "./guides-more.js";

const ORIGIN = "https://familyremnants.com";
const TITLE = "Private Family Tree Maker: Free to Start | Family Remnants";
const DESC = "A privacy-focused family tree builder, free to start. You choose who sees which people, living relatives stay protected, and your data is yours. Stories, photos, GEDCOM, sharing.";

export const ROBOTS = `# Family Remnants
# Only the front page and the guides are public. Trees, share links and accounts are private.
User-agent: *
Allow: /$
Allow: /how-it-works
Allow: /download
Allow: /guides
Allow: /learn
Allow: /privacy
Allow: /terms
Allow: /your-data
Disallow: /t/
Disallow: /s/
Disallow: /api/
Disallow: /family
Disallow: /claim/
Disallow: /reset/
Disallow: /admin
Disallow: /account
Disallow: /recovery
Disallow: /start
Disallow: /feedback

Sitemap: ${ORIGIN}/sitemap.xml
`;

export function sitemap(lastmod, paths = []) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["/", ...paths].map((p) => `  <url><loc>${ORIGIN}${p}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n")}
</urlset>
`;
}

const LD_DATA = [
  { "@context": "https://schema.org", "@type": "WebSite", name: "Family Remnants", alternateName: "familyremnants.com", url: ORIGIN + "/" },
  { "@context": "https://schema.org", "@type": "Organization", name: "Family Remnants", url: ORIGIN + "/", logo: ORIGIN + "/icon-512.png" },
  {
    "@context": "https://schema.org", "@type": "WebApplication", name: "Family Remnants", url: ORIGIN + "/",
    applicationCategory: "LifestyleApplication", operatingSystem: "Any (web browser)", browserRequirements: "Requires JavaScript",
    description: DESC, image: ORIGIN + "/og.png",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: ["Private by default", "Share with chosen people only", "Hide living people when exporting", "2 Factor Authentication", "Offline apps", "Hourglass family tree", "Fan chart", "Timeline", "View-only and edit share links", "Change history and saved versions", "Stories and documents", "GEDCOM import and export", "Printable family book", "Light and dark themes", "Colour-blind modes"],
  },
];

const CSS = `${SALE_CSS}
.doc table.tbl{border-collapse:collapse;margin:1em 0;width:100%}.doc .tbl th,.doc .tbl td{border:1px solid var(--line);padding:.5em .7em;text-align:left}.doc .tbl th{background:var(--paper)}
.sp{table-layout:fixed;width:100%;border-collapse:collapse;margin:14px 0;font-size:.95rem;background:var(--card);border:1px solid var(--line);border-radius:8px}
.sp th{background:var(--paper);text-align:left;font-weight:600;padding:.6em .8em;border-bottom:1px solid var(--frame);font-size:.85rem;letter-spacing:.02em}
.sp td{padding:.7em .8em;border-top:1px solid var(--line);vertical-align:top;line-height:1.45}
.sp tr:first-child td{border-top:0}
.sp th:nth-child(1){width:26%}.sp th:nth-child(2){width:37%}.sp th:nth-child(3){width:37%}.sp td:first-child{font-weight:600;white-space:normal;overflow-wrap:anywhere}
.sp td:first-child small{display:block;font-weight:400;color:var(--muted);font-size:.8rem;white-space:normal}
@media(max-width:640px){
 .sp,.sp tbody,.sp tr,.sp td{display:block}.sp thead{display:none}.sp{background:none;border:0}
 .sp tr{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--fern);border-radius:8px;margin:0 0 12px;padding:10px 14px}
 .sp tr.opt{border-left-color:var(--ochre)}
 .sp td{border:0;padding:3px 0}.sp td:first-child{white-space:normal;font-size:1.05rem}
 .sp td[data-l]::before{content:attr(data-l);display:block;font-size:.72rem;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin-top:6px}
}
.sp td ul{margin:0;padding-left:1.1em}.sp td li{margin:0 0 3px;font-size:.95rem}
/* quick cross-fade when switching light/dark or themes: only while html.thfade is set or a view transition runs */
::view-transition-old(root),::view-transition-new(root){animation-duration:.25s;animation-timing-function:ease}
html.thfade,html.thfade *,html.thfade *::before,html.thfade *::after{transition:background-color .25s ease,color .25s ease,border-color .25s ease,outline-color .25s ease,fill .25s ease,stroke .25s ease,box-shadow .25s ease!important}
:root{color-scheme:light;--bg:#f6f7f8;--card:#fff;--paper:#f7f4ec;--ink:#1f2328;--muted:#5b636e;--line:#e4e7eb;--frame:#b9ab8e;--fern:#2f5a46;--fern-ink:#fff;--gold:#b98a3e;--blue:#3d5a80;--ochre:#9b6a2f;--hover:#eef0f2}
@media (prefers-color-scheme:dark){:root:not(.th-light){color-scheme:dark;--bg:#131622;--card:#1c202e;--paper:#151824;--ink:#e4dfd5;--muted:#9a9dac;--line:#2b2f3d;--frame:#555043;--fern:#d8bf94;--fern-ink:#151824;--gold:#dba764;--blue:#9db8db;--ochre:#ddb07a;--hover:#262a38}}
:root.th-dark{color-scheme:dark;--bg:#131622;--card:#1c202e;--paper:#151824;--ink:#e4dfd5;--muted:#9a9dac;--line:#2b2f3d;--frame:#555043;--fern:#d8bf94;--fern-ink:#151824;--gold:#dba764;--blue:#9db8db;--ochre:#ddb07a;--hover:#262a38}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Inter,system-ui,sans-serif}
a{color:var(--fern)}a:focus-visible,button:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.wrap{max-width:1040px;margin:0 auto;padding:0 24px}
header.top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 0}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--ink);font:600 1.15rem "Source Serif 4",Georgia,serif}
.brand img{width:40px;height:40px}
nav{display:flex;align-items:center;gap:10px}
.btn{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 20px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:600 15px Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--hover)}
.pri{background:var(--fern);border-color:var(--fern);color:var(--fern-ink)}.pri:hover{background:var(--fern);filter:brightness(1.08)}
.theme{width:44px;padding:0}.theme svg{width:18px;height:18px}
.grid.plans{grid-template-columns:repeat(2,1fr);max-width:820px}.plan .price{font:600 1.2rem "Source Serif 4",Georgia,serif;color:var(--ink);margin:0 0 8px}.plan ul{margin:12px 0 0;padding-left:1.1em;color:var(--muted);font-size:.96rem}.plan li{margin:4px 0}.plan.plus{border-color:var(--gold)}
.hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:40px;align-items:center;padding:40px 0 56px}
h1{font:600 clamp(2rem,4.6vw,3.1rem)/1.12 "Source Serif 4",Georgia,serif;margin:0 0 16px;letter-spacing:-.01em}
.lead{font-size:1.13rem;color:var(--muted);margin:0 0 26px;max-width:34em}
.ctas{display:flex;flex-wrap:wrap;gap:12px}.ctas .btn{height:50px;padding:0 26px;font-size:16px}
.small{color:var(--muted);font-size:.9rem;margin:14px 0 0}
.frame{background:var(--card);border:1px solid var(--frame);border-radius:8px;padding:22px;box-shadow:0 0 0 8px var(--paper),0 0 0 9px color-mix(in srgb,var(--frame) 55%,transparent)}
.frame img{display:block;width:100%;height:auto;max-width:300px;margin:0 auto}
.chart{display:block;width:100%;height:auto;margin-top:14px}.chart .cb{fill:var(--paper);stroke:var(--frame);stroke-width:1}.chart .cme{stroke:var(--fern);stroke-width:2.5}.chart .cn{font:600 13px "Source Serif 4",Georgia,serif;fill:var(--ink);text-anchor:middle}.chart .cy{font:400 10px Inter,system-ui,sans-serif;fill:var(--muted);text-anchor:middle}.chart .ck{fill:none;stroke:var(--frame);stroke-width:2}.chart .cm{fill:none;stroke:var(--fern);stroke-width:2.5}.chart .sdb{fill:var(--blue)}.chart .sdo{fill:var(--ochre)}
.trust{list-style:none;margin:0 0 40px;padding:14px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;justify-content:center;gap:10px 28px;color:var(--ink);font-size:.95rem;font-weight:600}
.trust li::before{content:"";display:inline-block;width:.55em;height:.55em;border-radius:50%;background:var(--gold);margin-right:.6em;vertical-align:.08em}
ol.who{list-style:none;margin:0 0 22px;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;counter-reset:w}
ol.who li{background:var(--paper);border:1px solid var(--frame);border-radius:8px;padding:18px 20px}
ol.who b{display:block;font:600 1.15rem "Source Serif 4",Georgia,serif;margin-bottom:4px}ol.who span{color:var(--muted);font-size:.96rem}
.fine{color:var(--muted);font-size:.9rem;margin:20px 0 0;max-width:46em}
.row{display:flex;justify-content:center;gap:6px}
.box{flex:0 1 112px;min-width:0;border:1px solid var(--frame);border-radius:4px;background:var(--paper);padding:6px 3px;text-align:center;font:600 .74rem/1.25 "Source Serif 4",Georgia,serif}
.box small{display:block;font:400 .7rem Inter,system-ui,sans-serif;color:var(--muted)}
.box.b{border-top:3px solid var(--blue)}.box.o{border-top:3px solid var(--ochre)}.box.me{outline:2px solid var(--fern);outline-offset:1px}
section{padding:48px 0;border-top:1px solid var(--line)}
h2{font:600 clamp(1.5rem,3vw,2rem)/1.2 "Source Serif 4",Georgia,serif;margin:0 0 10px}
.intro{color:var(--muted);margin:0 0 28px;max-width:40em}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.feat{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:20px}
.feat h3{font:600 1.08rem/1.3 "Source Serif 4",Georgia,serif;margin:0 0 6px}
.feat p{margin:0;color:var(--muted);font-size:.96rem}
ol.steps{counter-reset:s;list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
ol.steps li{counter-increment:s;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:20px}
ol.steps li::before{content:counter(s);display:inline-grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--fern);color:var(--fern-ink);font-weight:600;margin-bottom:10px}
ol.steps b{display:block;font:600 1.05rem "Source Serif 4",Georgia,serif;margin-bottom:4px}
ol.steps span{color:var(--muted);font-size:.96rem}
details{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:0 20px;margin:0 0 10px}
summary{cursor:pointer;padding:16px 0;font:600 1.04rem "Source Serif 4",Georgia,serif}
details p{margin:0 0 16px;color:var(--muted)}
.end{text-align:center}.end .ctas{justify-content:center}
.navl{color:var(--ink);text-decoration:none;font-weight:600;font-size:15px;padding:0 8px}.navl:hover{color:var(--fern)}
.feat .more{display:inline-block;margin-top:10px;font-size:.92rem;font-weight:600}
footer{border-top:1px solid var(--line);padding:30px 0 40px;color:var(--muted);font-size:.92rem}
.fcols{display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:24px}
.fcols b{display:block;color:var(--ink);font:600 1rem "Source Serif 4",Georgia,serif;margin-bottom:8px}
.fcols a{display:block;color:var(--muted);text-decoration:none;padding:3px 0}.fcols a:hover{color:var(--fern);text-decoration:underline}
.fcols b a{display:inline;padding:0;color:inherit;font:inherit}.fcols b a:hover{color:var(--fern);text-decoration:none}
.copy{margin:24px 0 0}
.crumbs{font-size:.9rem;color:var(--muted);margin:8px 0 18px}.crumbs a{color:var(--muted)}
article.doc{max-width:720px;padding:8px 0 56px}
article.doc h1{font-size:clamp(1.9rem,4vw,2.6rem)}
article.doc h2{margin:36px 0 10px;font-size:1.5rem}
article.doc p,article.doc li{font-size:1.05rem}
article.doc ol,article.doc ul{padding-left:1.3em}article.doc li{margin:0 0 8px}
article.doc ul.glist{padding-left:0}article.doc ul.glist li{margin:0}
article.doc .lead{max-width:none}
article.doc figure.shot{margin:22px 0 8px}article.doc figure.shot img{display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:12px;background:var(--card)}article.doc figure.shot.narrow{max-width:300px;margin-inline:auto}article.doc figcaption{margin-top:8px;font-size:.9rem;color:var(--muted,#5b6270);text-align:center;line-height:1.45}
.tip{background:var(--card);border:1px solid var(--frame);border-left:4px solid var(--fern);border-radius:6px;padding:14px 18px;margin:22px 0}
.tip p{margin:0}
.cta{background:var(--paper);border:1px solid var(--frame);border-radius:8px;padding:22px;margin:36px 0 0;text-align:center}
.cta p{margin:0 0 14px;font:600 1.15rem "Source Serif 4",Georgia,serif}
.cta .ctas{justify-content:center}
.glist{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:1fr 1fr;gap:16px}
.glist a{display:block;height:100%;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:20px;text-decoration:none;color:var(--ink)}
.glist a:hover{border-color:var(--frame)}
.glist b{display:block;font:600 1.1rem "Source Serif 4",Georgia,serif;margin-bottom:4px}
.glist span{color:var(--muted);font-size:.95rem}
.dlgrid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:12px 0 0}.dlc{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:18px}.dlc h3{font:600 1.15rem "Source Serif 4",Georgia,serif;margin:0 0 6px}.dlc p,.dlc li{font-size:.97rem;margin:0 0 10px}.dlc ol{margin:0;padding-left:1.2em}.dlv{color:var(--muted)}.dlc .btn{white-space:normal;height:auto;min-height:44px;padding:8px 18px;text-align:center}[dir=rtl] .dlc ol{padding-left:0;padding-right:1.2em}
@media (max-width:860px){ol.who{grid-template-columns:minmax(0,1fr)}.hide-m{display:none}.fcols{grid-template-columns:1fr 1fr}.fcols div:last-child{grid-column:1/-1}.hero{grid-template-columns:minmax(0,1fr);padding-top:16px}.grid,ol.steps{grid-template-columns:1fr 1fr}}
@media (max-width:640px){.dlgrid{grid-template-columns:minmax(0,1fr)}}
@media (max-width:700px){.grid.plans{grid-template-columns:minmax(0,1fr)}}
@media (max-width:560px){.grid,ol.steps,.glist{grid-template-columns:minmax(0,1fr)}.feat{overflow-wrap:anywhere;hyphens:auto}nav .hide-s,.brand span{display:none}.wrap{padding:0 16px}.box{font-size:.62rem;padding:5px 3px}.row{gap:5px}.frame{padding:14px}.frame img{max-width:150px}.ctas .btn{flex:1 1 auto}}
`;

const PRIVACY = [
  ["Private by default", "Your tree is yours alone until you decide otherwise. Nothing is published, and there is no public profile or public search of people."],
  ["You choose who sees whom", "Limit a share link or an invite to just the branch you pick, such as one side of the family. People outside it are never sent to that visitor at all."],
  ["Living relatives protected", "View links leave out dates, places, notes and files. Turn on the privacy option and living people's details are also left out of every export and printout."],
  ["The right level for each relative", "Invite someone to only view, to fix only their own details, or to edit. Edit links ask for a name, so the history shows who changed what."],
  ["A lock on your account", "Add 2 Factor Authentication with an authenticator app, keep a recovery code, and turn on a passcode or fingerprint lock on your phone."],
  ["Documents scanned on your device", "The built-in scanner reads old papers right on your phone or computer, so a photo of a certificate isn't sent away to be read."],
  ["Use it offline if you prefer", "Install the app and keep your tree on your own device, with no account needed. Connect it to your account later if you want to sync."],
  ["Your data stays yours", "Export a GEDCOM file or a full backup any time, and delete your whole account yourself, for good."],
];

const FEATURES = [
  ["An hourglass family tree", "Parents rise above the person you pick and children and grandchildren grow below. Click anyone and the tree re-centres on them."],
  ["Share with view or edit links", "Send relatives a view-only link, or an edit link so they can fill in what they know. Nobody needs an account to open a link."],
  ["Every change is kept", "See who changed what in the history, undo mistakes, and go back to any earlier version of the tree."],
  ["Stories and documents", "Attach letters, certificates and written memories to the people they belong to, so they aren't lost in a drawer."],
  ["Fan chart, timeline and family book", "See your ancestors as a fan chart, read your family's years on a timeline, and print a family book to give away."],
  ["Real families, not just simple ones", "Marriages, divorces and remarriages, step, adoptive and foster parents, twins, and death dates all have a place."],
  ["Bring your research with you", "Import a GEDCOM file from another family tree program, and export yours whenever you like."],
  ["Easy on the eyes", "Light and dark themes, colour-blind friendly modes, high contrast and adjustable text size. Works on phones too."],
  ["On every device", "Use it in any web browser, or install an app for your computer or phone."],
];


const PLANS = [
  ["Free", "$0, for as long as you like", "Everything you need to start your family's story and share it with the people who matter.", ["Trees of up to 250 people", "Share by link, or invite up to 10 relatives", "Room for your stories, photos and documents (20 MB)", "Bring your tree in or take it out any time with GEDCOM", "All the privacy and sharing controls", "Apps for your computer and phone"]],
  ["Plus", "$19 a month, or $199 a year", "For when your tree outgrows the basics and you want more room to dig in.", ["A tree as big as your family", "10 GB for photos, scans and recordings", "A printable family book, reports and weekly backups", "Fan chart, ladder, ring and starburst views, a map and a timeline", "Voice memories, interview questions and a document scanner", "Share Plus with two relatives, and try new tools first"]],
];

const FAQ = [
  ["Do you sell my data or show ads?", "No. There are no ads, and we don't sell or share what you save. Your tree is only shown to you and the people you choose."],
  ["Is Family Remnants really private?", "Your trees are private and only you and the people you invite or send a link to can open them."],
  ["Is Family Remnants free?", "Yes. You can make an account, build your tree, share it with family and export it without paying anything. If you want trees past 250 people, 10 GB of space for photos and recordings, or extras like the family book, charts and a map, Plus is $19 a month or $199 a year, and you can cancel any time."],
  ["Who can see my family tree?", "Only you, and the people you give a share link or invite to. You can limit a link to chosen people, and switch it off at any time."],
  ["Are living relatives protected?", "Yes. View links leave out dates, places, notes and files, and a privacy option hides living people's details from exports and printouts."],
  ["Can relatives help build the tree?", "Yes. Send them an edit link or an invite. They give their name before they start, so every change in the history shows who made it."],
  ["Can I keep my tree on my own device?", "Yes. The apps work with no account and no internet, and you can sync with your account later if you want your tree on every device."],
  ["Can I move my tree from another family tree site?", "If the other site can export a GEDCOM file (most can), you can import it here and carry on where you left off. You can export it again whenever you like."],
  ["Do I need to install anything?", "No. Family Remnants works in any modern web browser on a computer, tablet or phone. Apps are optional."],
];
LD_DATA.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---- shared page parts (front page, How it works, guides) ----

export function headHtml({ title, desc, path, icons, themeHead, ld, robots = "index, follow, max-image-preview:large" }) {
  const url = ORIGIN + path;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="${robots}">
<meta name="theme-color" content="#0E1022">
<meta property="og:type" content="${path === "/" ? "website" : "article"}"><meta property="og:site_name" content="Family Remnants">
<meta property="og:url" content="${url}"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${ORIGIN}/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Family Remnants gold tree emblem on a navy background">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${ORIGIN}/og.png">
${icons}
<link rel="preload" as="font" type="font/woff2" href="/fonts/inter-latin-wght-normal.woff2" crossorigin><link rel="preload" as="font" type="font/woff2" href="/fonts/source-serif-4-latin-opsz-normal.woff2" crossorigin>
<link rel="stylesheet" href="/fonts/fonts.css">
<script>${themeHead}</script>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<style>${CSS}${PICKER_CSS}</style></head>
<body>
<div class="wrap">
<header class="top">
<a class="brand" href="/" aria-label="Family Remnants home"><img src="/logo.svg" alt="" width="40" height="40"><span>Family Remnants</span></a>
<nav aria-label="Site"><a class="navl hide-m" href="/how-it-works">How it works</a><a class="navl hide-m" href="/#plans">Plans</a><a class="navl hide-m" href="/download">Download</a><a class="navl hide-m" href="/guides">Guides</a><a class="btn hide-s" href="/login">Log in</a><a class="btn pri" href="/signup">Create free account</a><button class="btn theme" id="themeB" type="button" aria-label="Switch light or dark mode" title="Light or dark mode"></button></nav>
</header>`;
}

export function footHtml(themeBtn) {
  return `<footer>
<div class="fcols">
<div><b><a href="/">Family Remnants</a></b><a href="/start">Open a blank tree</a><a href="/signup">Create free account</a><a href="/login">Log in</a><a href="/feedback?from=home">Send feedback</a></div>
<div><b><a href="/learn">Learn</a></b><a href="/how-it-works">How it works</a><a href="/download">Download the app</a><a href="/privacy">Privacy policy</a><a href="/your-data">Your Data</a><a href="/terms">Terms of use</a></div>
<div><b><a href="/guides">Guides</a></b>${GUIDE_LINKS.slice(0, FOOTER_GUIDES).map(([slug, label]) => `<a href="/guides/${slug}">${esc(label)}</a>`).join("")}</div>
</div>
<p class="copy">&copy; ${new Date().getUTCFullYear()} Family Remnants · familyremnants.com</p>
</footer>
</div>
<script>${themeBtn}</script>
<script src="/site/langbar.js" defer></script>
</body></html>`;
}

// the footer shows only the first FOOTER_GUIDES (most searched) so its columns stay level; /guides and the sitemap list all
const FOOTER_GUIDES = 6;

// short names for the footer and the guides list; the pages themselves are in guides.js
export const GUIDE_LINKS = [
  ["share-family-tree-with-relatives", "Share a family tree with relatives"],
  ["family-tree-both-sides", "Both sides of the family"],
  ["family-fan-chart", "Make a family fan chart"],
  ["private-family-tree", "Keep a family tree private"],
  ["import-gedcom", "Import a GEDCOM file"],
  ["family-stories-and-photos", "Add stories and photos"],
  ...MORE_LINKS,
];

const chart = `<div class="frame" aria-hidden="true">
<img src="/logo.svg" alt="" width="300" height="282">
<svg class="chart" viewBox="-2 -2 444 276" role="img" aria-label="Example family tree: four grandparents, two parents, you, and two children, joined by lines"><path class="ck" d="M110 20V80M330 20V80M220 100V150M220 190V210M155 210H285M155 210V230M285 210V230"/><path class="cm" d="M105 20H115M325 20H335M160 100H280"/><g><rect x="5" y="0" width="100" height="40" rx="4" class="cb"/><rect x="5" y="0" width="100" height="3" rx="1.5" class="sdb"/><text x="55" y="18" class="cn">Grandfather</text><text x="55" y="32" class="cy">b. 1931</text></g><g><rect x="115" y="0" width="100" height="40" rx="4" class="cb"/><rect x="115" y="0" width="100" height="3" rx="1.5" class="sdb"/><text x="165" y="18" class="cn">Grandmother</text><text x="165" y="32" class="cy">b. 1936</text></g><g><rect x="225" y="0" width="100" height="40" rx="4" class="cb"/><rect x="225" y="0" width="100" height="3" rx="1.5" class="sdo"/><text x="275" y="18" class="cn">Grandfather</text><text x="275" y="32" class="cy">b. 1929</text></g><g><rect x="335" y="0" width="100" height="40" rx="4" class="cb"/><rect x="335" y="0" width="100" height="3" rx="1.5" class="sdo"/><text x="385" y="18" class="cn">Grandmother</text><text x="385" y="32" class="cy">b. 1934</text></g><g><rect x="60" y="80" width="100" height="40" rx="4" class="cb"/><rect x="60" y="80" width="100" height="3" rx="1.5" class="sdb"/><text x="110" y="98" class="cn">Father</text><text x="110" y="112" class="cy">b. 1958</text></g><g><rect x="280" y="80" width="100" height="40" rx="4" class="cb"/><rect x="280" y="80" width="100" height="3" rx="1.5" class="sdo"/><text x="330" y="98" class="cn">Mother</text><text x="330" y="112" class="cy">b. 1961</text></g><g><rect x="170" y="150" width="100" height="40" rx="4" class="cb cme"/><text x="220" y="168" class="cn">You</text><text x="220" y="182" class="cy">b. 1990</text></g><g><rect x="105" y="230" width="100" height="40" rx="4" class="cb"/><text x="155" y="248" class="cn">Daughter</text><text x="155" y="262" class="cy">b. 2019</text></g><g><rect x="235" y="230" width="100" height="40" rx="4" class="cb"/><text x="285" y="248" class="cn">Son</text><text x="285" y="262" class="cy">b. 2022</text></g></svg>
</div>`;

export function landingHtml({ icons, themeHead, themeBtn }) {
  const head = headHtml({ title: TITLE, desc: DESC, path: "/", icons, themeHead, ld: LD_DATA });
  const hero = `<h1>Your family's story, seen only by your family.</h1>
<p class="lead">Family Remnants is a family tree builder that keeps what you save private. Nothing is public, nothing is sold, and you choose, branch by branch, who sees what. Free to start.</p>`;
  const priv = PRIVACY.map(([h, p]) => `<div class="feat"><h3>${esc(h)}</h3><p>${esc(p)}</p></div>`).join("\n");
  const plans = PLANS.map(([n, pr, d, l], i) => `<div class="feat plan${i ? " plus" : ""}"><h3>${esc(n)}</h3>${i && saleActive() ? `<p class="price" data-i18n-skip><s class="was">$19</s> ${money(salePrice(1900, "month"))} a month, or <s class="was">$199</s> ${money(salePrice(19900, "year"))} a year<br><small>Monthly: ${money(SALE.amountOff.month)} off for ${SALE.months} months. Yearly: ${money(SALE.amountOff.year)} off the first year. Until ${SALE.endLabel}</small></p>` : `<p class="price">${esc(pr)}</p>`}<p>${esc(d)}</p><ul>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("\n");
  const feats = FEATURES.map(([h, p]) => `<div class="feat"><h3>${esc(h)}</h3><p>${esc(p)}</p></div>`).join("\n");
  return `${head}
<main>
${saleBanner()}
<div class="hero">
<div>
${hero}
<div class="ctas"><a class="btn pri" href="/start">Start your family tree</a><a class="btn" href="/how-it-works">See how it works</a></div>
<p class="small">Free to start, with <a href="/plus">Plus</a> if you want more later. Use it in your browser or <a href="/download">download the app</a>. <a href="/start">Try it</a> before you make an account.</p>
</div>
${chart}
</div>
<ul class="trust" aria-label="Our privacy promises"><li>Nothing is public</li><li>No ads, and we never sell your data</li><li>You pick who sees which people</li><li>Export or delete everything, any time</li></ul>

<section id="privacy" aria-labelledby="pH">
<h2 id="pH">Who sees your tree is always up to you</h2>
<p class="intro">A family tree holds birthdays, maiden names and home towns. So privacy isn't a setting here, it's how the whole site works.</p>
<ol class="who" aria-label="Who can see your tree"><li><b>You</b><span>Your tree is private from the first name you type.</span></li><li><b>The people you pick</b><span>Send a link or an invite, limit it to one branch, and switch it off whenever you like.</span></li><li><b>Nobody else</b><span>No public profile, no public search, no strangers browsing your relatives.</span></li></ol>
<div class="grid">
${priv}
</div>
<p class="fine">Syncing is optional. If you sign in, your tree is saved on our servers so it opens on every device. For extra privacy, turn on end-to-end encryption (Vault) for a tree, so that only people with your passphrase or recovery key can read it. Vault trees can't use invites or the offline apps yet. If you would rather keep a tree only on your own device, use the offline app and never sync it. <a href="/privacy">Read the privacy policy</a>.</p>
</section>

<section id="features" aria-labelledby="fH">
<h2 id="fH">Everything a family archive needs</h2>
<p class="intro">Most family history lives in a few people's heads and a box of old papers. Family Remnants puts it in one place, laid out like a framed family chart, and keeps it safe as it grows.</p>
<div class="grid">
${feats}
</div>
</section>

<section id="plans" aria-labelledby="plH">
<h2 id="plH">Start free.</h2>
<p class="intro">Building your tree, sharing it and keeping it safe is free, and it stays that way. If you end up with a big family, a lot of photos or a taste for charts and books, Plus is there. Cancel whenever you like.</p>
<div class="grid plans">
${plans}
</div>
<div class="ctas" style="margin-top:20px"><a class="btn pri" href="/start">Start your tree</a><a class="btn" href="/plus">Take a look at Plus</a></div>
</section>

<section id="how" aria-labelledby="hH">
<h2 id="hH">How to make a family tree online</h2>
<p class="intro" style="max-width:52em">You can start in under a minute, and add to it a little at a time. <a href="/how-it-works">Read the full walk‑through</a>.</p>
<ol class="steps">
<li><b>Start with yourself</b><span>Open a blank tree and type your name. Add your parents, your partner and your children with one click each.</span></li>
<li><b>Work backwards</b><span>Add grandparents and great-grandparents, with dates, places, photos of documents and the stories you remember.</span></li>
<li><b>Ask the family</b><span>Make a free account, then send an edit link to the relatives who know the parts you don't.</span></li>
</ol>
</section>

<section id="faq" aria-labelledby="qH">
<h2 id="qH">Questions</h2>
${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n")}
</section>

<section class="end" aria-labelledby="eH">
<h2 id="eH">Keep your family's story in the family</h2>
<p class="intro" style="margin-left:auto;margin-right:auto">The names and stories you save now are the ones your grandchildren will look for. Start today, and decide who else sees them.</p>
<div class="ctas"><a class="btn pri" href="/start">Start your family tree</a><a class="btn" href="/signup">Create free account</a></div>
</section>
</main>
${footHtml(themeBtn)}`;
}
