import { EN_ONLY_PATHS } from "./guides-more.js";
// The public front page and guides in other languages: /es/, /ar/how-it-works, /zh-hans/guides/import-gedcom ...
//
// The English pages are built as usual (landing.js, guides.js), then translate() swaps each piece of text for its
// translation from public/site/i18n/front/<code>.json. Each language has its own address, with hreflang links
// between them and its own sitemap entries, so search engines list every language and keep the English page.
//
// A "piece" is a run of text with the inline tags inside it (a, b, i, em, strong, code, br, small), written with
// numbered tags: `Free. <1>Try it</1> first.` keeps its link wherever the translation puts it. Attributes
// (aria-label, alt, title, placeholder, and the description/title meta tags) are pieces too. Missing pieces stay
// English. keys(html) lists every piece of a page; scripts/i18n-front.mjs uses it to make the list to translate.

export const ORIGIN = "https://familyremnants.com";

// [url slug, BCP 47 code (hreflang, <html lang>), name in its own language, right to left, name in English]
export const FRONT_LANGS = [
  ["en", "en", "English", 0, "English"],
  ["zh-hans", "zh-Hans", "简体中文", 0, "Chinese (Mandarin, Simplified)"],
  ["hi", "hi", "हिन्दी", 0, "Hindi"],
  ["es", "es", "Español", 0, "Spanish"],
  ["ar", "ar", "العربية", 1, "Arabic"],
  ["fr", "fr", "Français", 0, "French"],
  ["bn", "bn", "বাংলা", 0, "Bengali"],
  ["pt", "pt", "Português", 0, "Portuguese"],
  ["id", "id", "Bahasa Indonesia", 0, "Indonesian"],
  ["ur", "ur", "اردو", 1, "Urdu"],
  ["ru", "ru", "Русский", 0, "Russian"],
  ["de", "de", "Deutsch", 0, "German"],
  ["ja", "ja", "日本語", 0, "Japanese"],
  ["pcm", "pcm", "Naijá", 0, "Nigerian Pidgin"],
  ["mr", "mr", "मराठी", 0, "Marathi"],
  ["vi", "vi", "Tiếng Việt", 0, "Vietnamese"],
  ["te", "te", "తెలుగు", 0, "Telugu"],
  ["sw", "sw", "Kiswahili", 0, "Swahili"],
  ["ha", "ha", "Hausa", 0, "Hausa"],
  ["tr", "tr", "Türkçe", 0, "Turkish"],
  ["pa-arab", "pa-Arab", "پنجابی", 1, "Punjabi (Shahmukhi)"],
  ["tl", "tl", "Tagalog", 0, "Tagalog"],
  ["ta", "ta", "தமிழ்", 0, "Tamil"],
  ["zh-hant-hk", "zh-Hant-HK", "粵語（繁體）", 0, "Cantonese (Traditional)"],
  ["fa", "fa", "فارسی", 1, "Persian"],
  ["ko", "ko", "한국어", 0, "Korean"],
  ["am", "am", "አማርኛ", 0, "Amharic"],
  ["th", "th", "ไทย", 0, "Thai"],
  ["it", "it", "Italiano", 0, "Italian"],
  ["pl", "pl", "Polski", 0, "Polish"],
  ["nl", "nl", "Nederlands", 0, "Dutch"],
  ["uk", "uk", "Українська", 0, "Ukrainian"],
  ["ms", "ms", "Bahasa Melayu", 0, "Malay"],
  ["he", "he", "עברית", 1, "Hebrew"],
  ["el", "el", "Ελληνικά", 0, "Greek"],
  ["ro", "ro", "Română", 0, "Romanian"],
  ["cs", "cs", "Čeština", 0, "Czech"],
  ["sv", "sv", "Svenska", 0, "Swedish"],
  ["gu", "gu", "ગુજરાતી", 0, "Gujarati"],
  ["kn", "kn", "ಕನ್ನಡ", 0, "Kannada"],
  ["ml", "ml", "മലയാളം", 0, "Malayalam"],
  ["ne", "ne", "नेपाली", 0, "Nepali"],
  ["si", "si", "සිංහල", 0, "Sinhala"],
  ["my", "my", "မြန်မာ", 0, "Burmese"],
  ["km", "km", "ខ្មែរ", 0, "Khmer"],
  ["jv", "jv", "Basa Jawa", 0, "Javanese"],
  ["ps", "ps", "پښتو", 1, "Pashto"],
  ["ckb", "ckb", "کوردیی ناوەندی", 1, "Kurdish (Sorani)"],
  ["ka", "ka", "ქართული", 0, "Georgian"],
  ["mn", "mn", "Монгол", 0, "Mongolian"],
  ["tg", "tg", "Тоҷикӣ", 0, "Tajik"],
  ["tk", "tk", "Türkmençe", 0, "Turkmen"],
  ["ky", "ky", "Кыргызча", 0, "Kyrgyz"],
  ["ug", "ug", "ئۇيغۇرچە", 1, "Uyghur"],
  ["or", "or", "ଓଡ଼ିଆ", 0, "Odia"],
  ["as", "as", "অসমীয়া", 0, "Assamese"],
  ["sd", "sd", "سنڌي", 1, "Sindhi"],
  ["mai", "mai", "मैथिली", 0, "Maithili"],
  ["kok", "kok", "कोंकणी", 0, "Konkani"],
  ["bo", "bo", "བོད་སྐད་", 0, "Tibetan"],
  ["sat", "sat", "संताली", 0, "Santali (Devanagari)"],
  ["ks", "ks", "کٲشُر", 1, "Kashmiri"],
  ["kk", "kk", "Қазақша", 0, "Kazakh"],
  ["uz", "uz", "Oʻzbekcha", 0, "Uzbek"],
  ["az", "az", "Azərbaycanca", 0, "Azerbaijani"],
  ["hy", "hy", "Հայերեն", 0, "Armenian"],
  ["bs", "bs", "Bosanski", 0, "Bosnian"],
  ["da", "da", "Dansk", 0, "Danish"],
  ["nb", "nb", "Norsk bokmål", 0, "Norwegian Bokmål"],
  ["fi", "fi", "Suomi", 0, "Finnish"],
  ["hu", "hu", "Magyar", 0, "Hungarian"],
  ["bg", "bg", "Български", 0, "Bulgarian"],
  ["sr", "sr", "Српски", 0, "Serbian"],
  ["hr", "hr", "Hrvatski", 0, "Croatian"],
  ["sk", "sk", "Slovenčina", 0, "Slovak"],
  ["ca", "ca", "Català", 0, "Catalan"],
  ["lt", "lt", "Lietuvių", 0, "Lithuanian"],
  ["sl", "sl", "Slovenščina", 0, "Slovenian"],
  ["lv", "lv", "Latviešu", 0, "Latvian"],
  ["et", "et", "Eesti", 0, "Estonian"],
  ["sq", "sq", "Shqip", 0, "Albanian"],
  ["mk", "mk", "Македонски", 0, "Macedonian"],
  ["is", "is", "Íslenska", 0, "Icelandic"],
  ["ga", "ga", "Gaeilge", 0, "Irish"],
  ["cy", "cy", "Cymraeg", 0, "Welsh"],
  ["eu", "eu", "Euskara", 0, "Basque"],
  ["gl", "gl", "Galego", 0, "Galician"],
  ["mt", "mt", "Malti", 0, "Maltese"],
  ["be", "be", "Беларуская", 0, "Belarusian"],
  ["lb", "lb", "Lëtzebuergesch", 0, "Luxembourgish"],
  ["sr-latn", "sr-Latn", "Srpski (latinica)", 0, "Serbian (Latin)"],
  ["yi", "yi", "ייִדיש", 1, "Yiddish"],
  ["es-419", "es-419", "Español (Latinoamérica)", 0, "Spanish (Latin America)"],
  ["pt-pt", "pt-PT", "Português (Portugal)", 0, "Portuguese (Portugal)"],
  ["ht", "ht", "Kreyòl ayisyen", 0, "Haitian Creole"],
  ["qu", "qu", "Runasimi", 0, "Quechua"],
  ["gn", "gn", "Avañe'ẽ", 0, "Guarani"],
  ["jam", "jam", "Patwa", 0, "Jamaican Patois"],
  ["nah", "nah", "Nāhuatl", 0, "Nahuatl"],
  ["af", "af", "Afrikaans", 0, "Afrikaans"],
  ["yo", "yo", "Yorùbá", 0, "Yoruba"],
  ["ig", "ig", "Igbo", 0, "Igbo"],
  ["zu", "zu", "isiZulu", 0, "Zulu"],
  ["so", "so", "Soomaali", 0, "Somali"],
  ["om", "om", "Afaan Oromoo", 0, "Oromo"],
  ["ti", "ti", "ትግርኛ", 0, "Tigrinya"],
  ["sn", "sn", "chiShona", 0, "Shona"],
  ["xh", "xh", "isiXhosa", 0, "Xhosa"],
  ["wo", "wo", "Wolof", 0, "Wolof"],
  ["rw", "rw", "Kinyarwanda", 0, "Kinyarwanda"],
  ["ln", "ln", "Lingála", 0, "Lingala"],
  ["ak", "ak", "Akan", 0, "Akan"],
  ["mg", "mg", "Malagasy", 0, "Malagasy"],
  ["st", "st", "Sesotho", 0, "Sesotho"],
  ["tn", "tn", "Setswana", 0, "Setswana"],
  ["ny", "ny", "Chichewa", 0, "Chichewa"],
  ["mi", "mi", "Te Reo Māori", 0, "M\u0101ori"],
  ["sm", "sm", "Gagana Sāmoa", 0, "Samoan"],
  ["haw", "haw", "ʻŌlelo Hawaiʻi", 0, "Hawaiian"],
  ["to", "to", "Lea faka-Tonga", 0, "Tongan"],
  ["fj", "fj", "Vosa Vakaviti", 0, "Fijian"],
  ["ceb", "ceb", "Cebuano", 0, "Cebuano"],
  ["ilo", "ilo", "Ilokano", 0, "Ilocano"],
  ["hmn", "hmn", "Hmoob", 0, "Hmong"],
  ["lo", "lo", "ລາວ", 0, "Lao"],
];
// Region of each language in the globe's list (same table as REGION in public/site/i18n.js; tools/lang-regions-check.mjs
// compares them). A language missing here still shows, under "Other".
const REGIONS = ["Europe", "Middle East and Central Asia", "South Asia", "Southeast Asia and Pacific", "East Asia", "Africa", "Americas"];
const REGION = {
  kk: 1, uz: 1, az: 1, hy: 1, bs: 0, en: 0, es: 0, fr: 0, pt: 0, de: 0, ru: 0, it: 0, pl: 0, nl: 0, uk: 0, el: 0, ro: 0, cs: 0, sv: 0, da: 0, nb: 0, fi: 0, hu: 0, bg: 0, sr: 0, hr: 0, sk: 0, ca: 0, lt: 0, sl: 0, lv: 0, et: 0, sq: 0, mk: 0, is: 0, ga: 0, cy: 0, eu: 0, gl: 0, mt: 0, be: 0, lb: 0, "sr-Latn": 0, yi: 0,
  ar: 1, fa: 1, tr: 1, he: 1, ps: 1, ckb: 1, ka: 1, mn: 1, tg: 1, tk: 1, ky: 1, ug: 1,
  hi: 2, bn: 2, ur: 2, mr: 2, te: 2, ta: 2, "pa-Arab": 2,
  gu: 2, kn: 2, ml: 2, ne: 2, si: 2,
  or: 2, as: 2, sd: 2, mai: 2, kok: 2, bo: 2, sat: 2, ks: 2,
  id: 3, vi: 3, tl: 3, ms: 3, th: 3,
  my: 3, km: 3, jv: 3,
  mi: 3, sm: 3, haw: 3, to: 3, fj: 3, ceb: 3, ilo: 3, hmn: 3, lo: 3,
  "zh-Hans": 4, "zh-Hant-HK": 4, ja: 4, ko: 4,
  sw: 5, ha: 5, am: 5, pcm: 5, af: 5, yo: 5, ig: 5, zu: 5, so: 5,
  om: 5, ti: 5, sn: 5, xh: 5, wo: 5, rw: 5, ln: 5, ak: 5, mg: 5, st: 5, tn: 5, ny: 5,
  "es-419": 6, "pt-PT": 0, ht: 6, qu: 6, gn: 6, jam: 6, nah: 6,
};
export const regionOf = (code) => (typeof REGION[code] === "number" ? REGIONS[REGION[code]] : "Other");
export const REGION_TABLE = REGION;
const BY_SLUG = new Map(FRONT_LANGS.map((l) => [l[0], l]));
export const langBySlug = (slug) => (slug !== "en" && BY_SLUG.get(slug)) || null;

// "/es/guides/import-gedcom" -> ["es", "/guides/import-gedcom"]; null when the first part isn't a language
export function splitLang(path) {
  const m = /^\/([a-z]{2,3}(?:-[a-z0-9]{2,4}){0,2})(\/.*)?$/.exec(path);
  if (!m || !langBySlug(m[1])) return null;
  return [m[1], m[2] || "/"];
}
export const langPath = (slug, path) => (slug === "en" ? path : "/" + slug + (path === "/" ? "/" : path));

const INLINE = /^(a|b|i|em|strong|code|br|small)$/i;
const SKIP = /^(script|style)$/i;
const ATTRS = /\s(aria-label|alt|title|placeholder|data-l)="([^"]*)"/g;
const META = /(<meta\s+(?:name|property)="(?:description|og:title|og:description|og:image:alt|twitter:title|twitter:description)"\s+content=")([^"]*)(")/g;

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const encode = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hasWords = (s) => /\p{L}{2}/u.test(s);

// Walk the page as a list of tags and text, grouping runs of text + inline tags. fn(run, kind) returns a
// replacement string for that run, or null to keep it. kind is "text" for runs, or the attribute name.
function walk(html, fn) {
  const parts = html.split(/(<!--[\s\S]*?-->|<[^>]+>)/);
  let out = "", run = [], skip = "", depth = 0;
  const flush = () => {
    if (!run.length) return;
    out += piece(run, fn);
    run = [];
  };
  for (const p of parts) {
    if (!p) continue;
    if (p[0] === "<" && p[1] !== "!") {
      const m = /^<\/?([a-zA-Z][\w-]*)/.exec(p);
      const name = m ? m[1].toLowerCase() : "";
      if (skip) {
        out += p;
        if (skip[0] === "#") { // inside an element marked data-i18n-skip: stays as written
          if (name === skip.slice(1) && !/\/>$/.test(p)) { if (p[1] === "/") { if (--depth === 0) skip = ""; } else depth++; }
        } else if (p[1] === "/" ? name === skip : p.toLowerCase().includes("</" + skip)) skip = ""; // script code like `i<n; x>` can swallow its own </script> into one part
        continue;
      }
      if (p[1] !== "/" && /\sdata-i18n-skip[\s>=\/]/.test(p) && !/\/>$/.test(p)) { flush(); out += p; skip = "#" + name; depth = 1; continue; }
      if (SKIP.test(name) && p[1] !== "/") { flush(); out += p; skip = name; continue; }
      if (INLINE.test(name)) { run.push(p); continue; }
      flush();
      out += attrs(p, fn);
      continue;
    }
    if (skip || p.startsWith("<!--")) { flush(); out += p; continue; }
    run.push(p);
  }
  flush();
  return out;
}

// a run of text and inline tags: one piece if it has words outside its tags, else each text inside is its own piece
function piece(run, fn) {
  const outside = run.filter((p) => p[0] !== "<").join("");
  let depth = 0, top = "";
  for (const p of run) {
    if (p[0] === "<") { if (p[1] === "/") depth--; else if (!/\/>$/.test(p) && !/^<br/i.test(p)) depth++; }
    else if (depth === 0) top += p;
  }
  if (!hasWords(top)) return run.map((p) => (p[0] === "<" ? attrs(p, fn) : one(p, fn))).join("");
  const raw = run.join(""), lead = raw.match(/^\s*/)[0], tail = raw.slice(lead.length).match(/\s*$/)[0];
  const tags = [], open = [];
  let n = 0;
  const key = run.map((p) => {
    if (p[0] !== "<") return p;
    if (/^<br/i.test(p)) { tags[++n] = p; return `<${n}/>`; }
    if (p[1] === "/") { const k = open.pop(); return `</${k}>`; }
    tags[++n] = attrs(p, fn); open.push(n); return `<${n}>`;
  }).join("").trim().replace(/\s+/g, " ");
  const t = fn(decode(key), "text");
  if (t == null) return run.map((p) => (p[0] === "<" ? attrs(p, fn) : p)).join("");
  // closing tags: </n> becomes the closing tag of the element that <n> opened
  const close = (k) => "</" + /^<([a-zA-Z][\w-]*)/.exec(tags[k] || "<span")[1] + ">";
  const html = encode(t).replace(/&lt;(\d+)\/&gt;/g, (m, k) => tags[k] || "").replace(/&lt;(\d+)&gt;/g, (m, k) => tags[k] || "").replace(/&lt;\/(\d+)&gt;/g, (m, k) => close(k));
  return lead + html + tail;
}
function one(text, fn) {
  if (!hasWords(text)) return text;
  const lead = text.match(/^\s*/)[0], tail = text.slice(lead.length).match(/\s*$/)[0];
  const t = fn(decode(text.trim().replace(/\s+/g, " ")), "text");
  return t == null ? text : lead + encode(t) + tail;
}
function attrs(tag, fn) {
  return tag.replace(ATTRS, (m, a, v) => {
    if (!hasWords(v)) return m;
    const t = fn(decode(v), a);
    return t == null ? m : ` ${a}="${encode(t)}"`;
  });
}

// every piece of an English page, in order
export function keys(html) {
  const out = new Set();
  const [head, body] = splitHead(html);
  const t = /<title>([^<]*)<\/title>/.exec(head);
  if (t) out.add(decode(t[1]));
  for (const m of head.matchAll(META)) out.add(decode(m[2]));
  walk(body, (k) => { out.add(k); return null; });
  return [...out];
}

function splitHead(html) {
  const i = html.indexOf("<body");
  return i < 0 ? ["", html] : [html.slice(0, i), html.slice(i)];
}

// The English page in another language. dict = { "English piece": "translation" }.
export function translate(html, lang, path, dict, pickerHtml) {
  const [slug, code, , rtl] = lang;
  const tr = (s) => (Object.prototype.hasOwnProperty.call(dict, s) && dict[s] ? dict[s] : null);
  let [head, body] = splitHead(html);
  head = head
    .replace(/<html lang="en">/, `<html lang="${code}"${rtl ? ' dir="rtl"' : ""}>`)
    .replace(/<title>([^<]*)<\/title>/, (m, t) => `<title>${encode(tr(decode(t)) ?? decode(t))}</title>`)
    .replace(META, (m, a, v, b) => a + encode(tr(decode(v)) ?? decode(v)) + b)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${ORIGIN}${langPath(slug, path)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${ORIGIN}${langPath(slug, path)}`);
  body = body.replace(/<button class="btn theme" id="themeB"/, (m) => pickerHtml(slug, path) + m);
  body = walk(body, (k) => tr(k));
  // links to the public pages stay in this language; the app (/start, /signup, /login) opens in it too
  body = body.replace(/href="(\/(?:how-it-works|learn|privacy|terms|your-data|guides(?:\/[a-z0-9-]+)?)?)"(?! hreflang)/g, (m, p) => (EN_ONLY_PATHS.includes(p) ? m : `href="${langPath(slug, p || "/")}"`));
  return withLangs(head + body, slug, path, null);
}

// hreflang links, the language picker, and "open the app in this language"
export function withLangs(html, slug, path, pickerHtml) {
  const alts = FRONT_LANGS.map(([s, code]) => `<link rel="alternate" hreflang="${code}" href="${ORIGIN}${langPath(s, path)}">`).join("")
    + `<link rel="alternate" hreflang="x-default" href="${ORIGIN}${path}">`;
  const code = (BY_SLUG.get(slug) || FRONT_LANGS[0])[1];
  // someone reading the Spanish page gets the site itself in Spanish too (the app keeps its own choice after that)
  const remember = slug === "en" ? (path !== "/" ? "" : `<script>try{if(localStorage.getItem("family-archive-lang")===null&&/^ar(-|$)/i.test((navigator.languages&&navigator.languages[0])||navigator.language||"")&&location.pathname==="/")location.replace("/ar/")}catch(e){}</script>`) : `<script>try{localStorage.getItem("family-archive-lang")||localStorage.setItem("family-archive-lang",${JSON.stringify(code)})}catch(e){}</script>`;
  html = html.replace(/<link rel="canonical"[^>]*>/, (m) => m + alts + remember);
  return pickerHtml ? html.replace(/<button class="btn theme" id="themeB"/, (m) => pickerHtml(slug, path) + m) : html;
}

export function sitemapAll(lastmod, paths, enOnly = []) {
  const all = ["/", ...paths.filter((p) => !enOnly.includes(p))];
  const alt = (p) => FRONT_LANGS.map(([s, code]) => `<xhtml:link rel="alternate" hreflang="${code}" href="${ORIGIN}${langPath(s, p)}"/>`).join("")
    + `<xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}${p}"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${all.flatMap((p) => FRONT_LANGS.map(([s]) => `  <url><loc>${ORIGIN}${langPath(s, p)}</loc><lastmod>${lastmod}</lastmod>${alt(p)}</url>`)).join("\n")}
${enOnly.map((p) => `  <url><loc>${ORIGIN}${p}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n")}
</urlset>
`;
}

// The globe in the top bar: a plain list of links (works without scripts), each to this page in that language.
// Picking one also sets the language the app opens in.
export function picker(slug, path) {
  const link = ([s, code, name, , enName]) => `<a href="${langPath(s, path)}" hreflang="${code}" data-lang="${code}"${s === slug ? ' aria-current="true"' : ""}><span lang="${code}" dir="auto">${name}</span>${enName !== name ? `<small lang="en">${enName}</small>` : ""}</a>`;
  // your language and English first, then one section per region (empty sections are left out)
  const pinned = FRONT_LANGS.filter(([s, code]) => s === slug || code === "en");
  const groups = [["Your language", pinned]].concat([...REGIONS, "Other"].map((r) => [r, FRONT_LANGS.filter((l) => !pinned.includes(l) && regionOf(l[1]) === r)]));
  const items = groups.filter((g) => g[1].length).map(([r, ls]) => `<section class="langr"><h4>${r}</h4><div class="langgr">${ls.map(link).join("")}</div></section>`).join("");
  return `<details class="langd"><summary class="btn langb" aria-label="Language" title="Language"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9"/></svg></summary><div class="langl"><input class="langf" type="search" autocomplete="off" spellcheck="false" placeholder="Search languages" aria-label="Search languages"><div class="langg" data-i18n-skip>${items}</div><p class="langn" hidden>No matching language</p></div></details>`
    + `<script>var RK="family-archive-lang-regions";function ro(){try{return JSON.parse(localStorage.getItem(RK)||"{}")||{}}catch(x){return{}}}function rf(){var o=ro();[].forEach.call(document.querySelectorAll(".langl .langr"),function(s,i){if(!i)return;var h=s.querySelector("h4"),op=!!o[h.dataset.reg];s.classList.toggle("langc",!op);h.setAttribute("aria-expanded",String(op))})}[].forEach.call(document.querySelectorAll(".langl .langr"),function(s,i){if(!i)return;var h=s.querySelector("h4");h.dataset.reg=h.textContent;h.setAttribute("role","button");h.tabIndex=0;h.insertAdjacentHTML("afterbegin",'<svg class="langchev" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');function fl(){var o=ro(),k=h.dataset.reg;if(o[k])delete o[k];else o[k]=1;try{localStorage.setItem(RK,JSON.stringify(o))}catch(x){}rf()}h.addEventListener("click",fl);h.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();fl()}})});rf();function gp(){try{var a=JSON.parse(localStorage.getItem("family-archive-lang-pins")||"null");if(!Array.isArray(a)){var o=localStorage.getItem("family-archive-lang-last")||localStorage.getItem("family-archive-lang");a=o?[o]:[]}return a}catch(x){return[]}}function sp(a){try{localStorage.setItem("family-archive-lang-pins",JSON.stringify(a))}catch(x){}}(function(){var d=document.querySelector(".langl"),first=d&&d.querySelector(".langr .langgr"),h=d&&d.querySelector(".langr h4");if(!first||!h)return;var all=[],by={};[].forEach.call(d.querySelectorAll(".langgr > a[data-lang]"),function(a){var c=document.createElement("span");c.className="langcell";c._hm=a.parentNode;a.parentNode.insertBefore(c,a);c.appendChild(a);c._code=a.dataset.lang;var nm=a.querySelector("span");if(c._code!=="en"&&!a.hasAttribute("aria-current")){var b=document.createElement("button");b.type="button";b.className="langpin";b.tabIndex=-1;b._nm=nm?nm.textContent:c._code;b.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();var p=gp().filter(function(q){return q!==c._code});if(b.getAttribute("aria-pressed")!=="true")p.push(c._code);sp(p);paint();b.focus()});c.appendChild(b);c._pin=b}all.push(c);by[c._code]=c});
function paint(){var p=gp();all.forEach(function(c){if(c._hm===first||!c._pin)return;if(p.indexOf(c._code)<0){var n=null;for(var i=all.indexOf(c)+1;i<all.length;i++)if(all[i]._hm===c._hm&&all[i].parentNode===c._hm){n=all[i];break}c.parentNode!==c._hm||n?c._hm.insertBefore(c,n):0}});p.forEach(function(k){var c=by[k];if(c&&c._pin)first.appendChild(c)});var ex=false;all.forEach(function(c){if(!c._pin)return;var on=p.indexOf(c._code)>=0,t=on?"Unpin":"Pin";c._pin.setAttribute("aria-pressed",String(on));c._pin.textContent=on?"\u2605":"\u2606";c._pin.setAttribute("aria-label",t+": "+c._pin._nm);c._pin.title=t+": "+c._pin._nm;if(on)ex=true});[].forEach.call(d.querySelectorAll(".langr"),function(s){s.hidden=!s.querySelector("a:not([hidden])")});x.hidden=!ex}
var x=document.createElement("button");x.type="button";x.className="langrst";x.textContent="Reset";x.setAttribute("aria-label","Reset");x.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();sp([]);paint();rf()});h.appendChild(x);paint();
document.addEventListener("keydown",function(e){var a=document.activeElement;if((e.key==="p"||e.key==="P")&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&a&&a.matches&&a.matches(".langl a[data-lang]")){var c=a.parentNode;if(c._pin){e.preventDefault();c._pin.click();a.focus()}}})})();function vs(l){return[].filter.call(l.querySelectorAll("a"),function(x){return!x.hidden&&x.offsetParent!==null})}document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest(".langl a[data-lang]");if(!a)return;try{if(a.dataset.lang==="en")localStorage.removeItem("family-archive-lang");else{localStorage.setItem("family-archive-lang",a.dataset.lang);var pp=gp();if(pp.indexOf(a.dataset.lang)<0)sp(pp.concat(a.dataset.lang))}}catch(x){}});function fold(x){x=String(x||"").toLowerCase();try{x=x.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"")}catch(z){}return x.replace(/\\u0131/g,"i").replace(/\\u0142/g,"l")}document.addEventListener("input",function(e){var f=e.target;if(!f||f.className!=="langf")return;var q=fold(f.value).trim().split(/\\s+/).filter(Boolean),n=0;[].forEach.call(f.parentNode.querySelectorAll("a"),function(a){var h=fold(a.textContent+" "+a.dataset.lang+" "+a.getAttribute("hreflang")),ok=q.every(function(w){return h.indexOf(w)>=0});a.hidden=!ok;if(ok)n++});[].forEach.call(f.parentNode.querySelectorAll(".langr"),function(r){r.hidden=!r.querySelector("a:not([hidden])")});f.parentNode.classList.toggle("langs",!!f.value.trim());f.parentNode.querySelector(".langn").hidden=n>0});document.addEventListener("toggle",function(e){var d=e.target;if(d&&d.classList&&d.classList.contains("langd")&&d.open&&matchMedia("(pointer:fine)").matches&&innerWidth>760){var f=d.querySelector(".langf");if(f)setTimeout(function(){f.focus()},0)}},true);document.addEventListener("keydown",function(e){var a=document.activeElement;if(a&&a.className==="langf"){var p=a.parentNode,v=vs(p);if(e.key==="Enter"&&v[0]){e.preventDefault();v[0].click();location.href=v[0].href;return}if(e.key==="ArrowDown"&&v[0]){e.preventDefault();v[0].focus();return}if(e.key==="Escape"){var d=p.parentNode;d.removeAttribute("open");d.querySelector("summary").focus()}return}var l=a&&a.closest&&a.closest(".langl");if(!l)return;var as=vs(l),i=as.indexOf(a),r=getComputedStyle(l).direction==="rtl",k=e.key,j=-1,cu=a.getBoundingClientRect();function vt(dr){var bs=-1,by=1e9,bx=1e9;as.forEach(function(x,n){var q=x.getBoundingClientRect(),dy=(q.top-cu.top)*dr;if(dy<4)return;var dx=Math.abs(q.left-cu.left);if(dy<by-4||(Math.abs(dy-by)<=4&&dx<bx)){by=dy;bx=dx;bs=n}});return bs}if(k==="ArrowRight")j=i+(r?-1:1);else if(k==="ArrowLeft")j=i+(r?1:-1);else if(k==="ArrowDown")j=vt(1);else if(k==="ArrowUp")j=vt(-1);else if(k==="Escape"){var d=l.parentNode;d.removeAttribute("open");d.querySelector("summary").focus();return}else return;e.preventDefault();if(j>=0&&j<as.length)as[j].focus()});document.addEventListener("click",function(e){var d=document.querySelector(".langd[open]");if(d&&!d.contains(e.target))d.removeAttribute("open")})</script>`;
}

export const PICKER_CSS = `details.langd{position:relative;background:none;border:0;border-radius:0;padding:0;margin:0}details.langd>summary{list-style:none;width:44px;padding:0;font:inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}details.langd>summary::-webkit-details-marker{display:none}
.langl{position:absolute;top:calc(100% + 6px);inset-inline-end:0;z-index:50;width:920px;max-width:calc(100vw - 32px);max-height:calc(100vh - 96px);overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.22);padding:6px}.langgr{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:4px}.langr[hidden]{display:none}.langr+.langr{margin-top:8px}.langr h4{margin:6px 6px 4px;padding-bottom:3px;border-bottom:1px solid var(--line);font-size:11px;font-weight:600;line-height:1.3;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}.langf{box-sizing:border-box;display:block;width:100%;margin:2px 0 8px;padding:9px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit;font-size:15px}.langf:focus{outline:2px solid var(--fern);outline-offset:-1px}.langn{margin:18px 8px;text-align:center;color:var(--muted)}.langl a[hidden]{display:none}.langcell{position:relative;display:flex;min-width:0}.langcell>a{flex:1 1 auto;min-width:0}.langcell:has(a[hidden]){display:none}.langpin{position:absolute;top:2px;inset-inline-end:2px;width:26px;height:26px;padding:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:none;color:inherit;font:inherit;font-size:15px;line-height:1;cursor:pointer;opacity:0}.langcell:hover .langpin,.langcell:focus-within .langpin,.langpin[aria-pressed=true]{opacity:.8}.langpin:hover,.langpin:focus-visible{opacity:1;background:var(--line)}.langpin[aria-pressed=true]{color:#b8873a}@media(hover:none){.langpin{opacity:.6;width:32px;height:32px}.langpin[aria-pressed=true]{opacity:1}}.langr h4[role=button]{display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none}.langr h4[role=button]:hover{color:var(--ink)}.langr h4[role=button]:focus-visible{outline:2px solid var(--fern);outline-offset:1px;border-radius:4px}.langrst{margin-inline-start:auto;padding:1px 8px;border:1px solid var(--line);border-radius:6px;background:none;color:inherit;font:inherit;font-size:11px;letter-spacing:.04em;text-transform:uppercase;cursor:pointer}.langrst:hover{background:var(--line)}.langrst[hidden]{display:none}.langchev{flex:none;width:10px;height:10px;transition:transform .15s}.langr h4[aria-expanded=true] .langchev{transform:rotate(90deg)}[dir=rtl] .langchev{transform:scaleX(-1)}[dir=rtl] .langr h4[aria-expanded=true] .langchev{transform:scaleX(-1) rotate(90deg)}.langr.langc .langgr{display:none}.langl.langs .langr.langc .langgr{display:grid}@media(prefers-reduced-motion:reduce){.langchev{transition:none}}
.langl a{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:1px;min-height:48px;padding:6px 4px;border-radius:8px;color:var(--ink);text-decoration:none;font-size:15px}.langl a:hover{background:var(--line)}.langl a[aria-current]{background:var(--fern);color:var(--fern-ink)}.langl a:focus-visible{outline:2px solid var(--fern);outline-offset:-2px}.langl small{font-size:11px;color:var(--muted);direction:ltr;text-align:center;line-height:1.2}@media(max-width:760px){.langgr{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}}@media(max-width:359px){.langgr{grid-template-columns:repeat(2,minmax(0,1fr))}}.langl a[aria-current] small{color:inherit;opacity:.85}
[dir=rtl] article.doc ol,[dir=rtl] article.doc ul{padding-left:0;padding-right:1.3em}[dir=rtl] .tip{border-left-width:1px;border-right:4px solid var(--fern)}
@media (max-width:1000px){html:not([lang=en]) header.top nav .navl{display:none}}
@media (max-width:560px){header.top{gap:8px}header.top nav{gap:6px;min-width:0}.ctas .btn{white-space:normal;height:auto;min-height:50px;padding:8px 18px;text-align:center}header.top nav .pri{white-space:normal;line-height:1.15;height:auto;min-height:44px;padding:6px 12px;text-align:center;font-size:14px;min-width:0}.langl{position:fixed;top:72px;left:16px;right:16px;width:auto;max-width:none;max-height:calc(100vh - 96px)}}`;
