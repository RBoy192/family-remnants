/* Language for every page of familyremnants.com (tree pages, Settings, menus, dialogs, add-ons, account pages).
 *
 * The site's code stays in English. This file swaps the words people see for the chosen language, as the page
 * draws them: text between tags, and the placeholder, title, aria-label and alt of elements. Only exact matches
 * from the dictionary change, so names, places, notes and stories the family typed are never translated
 * (anything inside inputs, text boxes, editable areas, scripts and [data-i18n-skip] is left alone too).
 *
 * Dictionaries: /site/i18n/<code>.json = { "s": { "English": "translation" }, "p": { "Pattern {0} with {1}": "..." } }.
 * In a pattern, {0} {1}... stand for parts that change (names, numbers); a part that is itself in the dictionary is
 * translated as well. New words in the site: add the English text as a key to each file (missing keys show English).
 *
 * The choice is kept in localStorage "family-archive-lang"; the chosen dictionary is kept there too, so the page
 * shows in that language from the first paint. Bump V when a dictionary changes.
 * Code that needs the English text of a node it reads back can use __i18n.src(node).
 */
(function () {
  "use strict";
  var V = "100";
  var KEY = "family-archive-lang", DKEY = "family-archive-i18n";
  // [code, name in its own language, name in English, right to left]
  var LANGS = [
    ["en", "English", "English"],
    ["zh-Hans", "简体中文", "Chinese (Mandarin, Simplified)"],
    ["hi", "हिन्दी", "Hindi"],
    ["es", "Español", "Spanish"],
    ["ar", "العربية", "Arabic", 1],
    ["fr", "Français", "French"],
    ["bn", "বাংলা", "Bengali"],
    ["pt", "Português", "Portuguese"],
    ["id", "Bahasa Indonesia", "Indonesian"],
    ["ur", "اردو", "Urdu", 1],
    ["ru", "Русский", "Russian"],
    ["de", "Deutsch", "German"],
    ["ja", "日本語", "Japanese"],
    ["pcm", "Naijá", "Nigerian Pidgin"],
    ["mr", "मराठी", "Marathi"],
    ["vi", "Tiếng Việt", "Vietnamese"],
    ["te", "తెలుగు", "Telugu"],
    ["sw", "Kiswahili", "Swahili"],
    ["ha", "Hausa", "Hausa"],
    ["tr", "Türkçe", "Turkish"],
    ["pa-Arab", "پنجابی", "Punjabi (Shahmukhi)", 1],
    ["tl", "Tagalog", "Tagalog"],
    ["ta", "தமிழ்", "Tamil"],
    ["zh-Hant-HK", "粵語（繁體）", "Cantonese (Traditional)"],
    ["fa", "فارسی", "Persian", 1],
    ["ko", "한국어", "Korean"],
    ["am", "አማርኛ", "Amharic"],
    ["th", "ไทย", "Thai"],
    ["it", "Italiano", "Italian"],
    ["pl", "Polski", "Polish"],
    ["nl", "Nederlands", "Dutch"],
    ["uk", "Українська", "Ukrainian"],
    ["ms", "Bahasa Melayu", "Malay"],
    ["he", "עברית", "Hebrew", 1],
    ["el", "Ελληνικά", "Greek"],
    ["ro", "Română", "Romanian"],
    ["cs", "Čeština", "Czech"],
    ["sv", "Svenska", "Swedish"],
    ["gu", "ગુજરાતી", "Gujarati"],
    ["kn", "ಕನ್ನಡ", "Kannada"],
    ["ml", "മലയാളം", "Malayalam"],
    ["ne", "नेपाली", "Nepali"],
    ["si", "සිංහල", "Sinhala"],
    ["my", "မြန်မာ", "Burmese"],
    ["km", "ខ្មែរ", "Khmer"],
    ["jv", "Basa Jawa", "Javanese"],
    ["ps", "پښتو", "Pashto", 1],
    ["ckb", "کوردیی ناوەندی", "Kurdish (Sorani)", 1],
    ["ka", "ქართული", "Georgian"],
    ["mn", "Монгол", "Mongolian"],
    ["tg", "Тоҷикӣ", "Tajik"],
    ["tk", "Türkmençe", "Turkmen"],
    ["ky", "Кыргызча", "Kyrgyz"],
    ["ug", "ئۇيغۇرچە", "Uyghur", 1],
    ["or", "ଓଡ଼ିଆ", "Odia"],
    ["as", "অসমীয়া", "Assamese"],
    ["sd", "سنڌي", "Sindhi", 1],
    ["mai", "मैथिली", "Maithili"],
    ["kok", "कोंकणी", "Konkani"],
    ["bo", "བོད་སྐད་", "Tibetan"],
    ["sat", "संताली", "Santali (Devanagari)"],
    ["ks", "کٲشُر", "Kashmiri", 1],
    ["kk", "Қазақша", "Kazakh"],
    ["uz", "Oʻzbekcha", "Uzbek"],
    ["az", "Azərbaycanca", "Azerbaijani"],
    ["hy", "Հայերեն", "Armenian"],
    ["bs", "Bosanski", "Bosnian"],
    ["da", "Dansk", "Danish"],
    ["nb", "Norsk bokmål", "Norwegian Bokmål"],
    ["fi", "Suomi", "Finnish"],
    ["hu", "Magyar", "Hungarian"],
    ["bg", "Български", "Bulgarian"],
    ["sr", "Српски", "Serbian"],
    ["hr", "Hrvatski", "Croatian"],
    ["sk", "Slovenčina", "Slovak"],
    ["ca", "Català", "Catalan"],
    ["lt", "Lietuvių", "Lithuanian"],
    ["sl", "Slovenščina", "Slovenian"],
    ["lv", "Latviešu", "Latvian"],
    ["et", "Eesti", "Estonian"],
    ["sq", "Shqip", "Albanian"],
    ["mk", "Македонски", "Macedonian"],
    ["is", "Íslenska", "Icelandic"],
    ["ga", "Gaeilge", "Irish"],
    ["cy", "Cymraeg", "Welsh"],
    ["eu", "Euskara", "Basque"],
    ["gl", "Galego", "Galician"],
    ["mt", "Malti", "Maltese"],
    ["be", "Беларуская", "Belarusian"],
    ["lb", "Lëtzebuergesch", "Luxembourgish"],
    ["sr-Latn", "Srpski (latinica)", "Serbian (Latin)"],
    ["yi", "ייִדיש", "Yiddish", 1],
    ["es-419", "Español (Latinoamérica)", "Spanish (Latin America)"],
    ["pt-PT", "Português (Portugal)", "Portuguese (Portugal)"],
    ["ht", "Kreyòl ayisyen", "Haitian Creole"],
    ["qu", "Runasimi", "Quechua"],
    ["gn", "Avañe'ẽ", "Guarani"],
    ["jam", "Patwa", "Jamaican Patois"],
    ["nah", "Nāhuatl", "Nahuatl"],
    ["af", "Afrikaans", "Afrikaans"],
    ["yo", "Yorùbá", "Yoruba"],
    ["ig", "Igbo", "Igbo"],
    ["zu", "isiZulu", "Zulu"],
    ["so", "Soomaali", "Somali"],
    ["om", "Afaan Oromoo", "Oromo"],
    ["ti", "ትግርኛ", "Tigrinya"],
    ["sn", "chiShona", "Shona"],
    ["xh", "isiXhosa", "Xhosa"],
    ["wo", "Wolof", "Wolof"],
    ["rw", "Kinyarwanda", "Kinyarwanda"],
    ["ln", "Lingála", "Lingala"],
    ["ak", "Akan", "Akan"],
    ["mg", "Malagasy", "Malagasy"],
    ["st", "Sesotho", "Sesotho"],
    ["tn", "Setswana", "Setswana"],
    ["ny", "Chichewa", "Chichewa"],
    ["mi", "Te Reo Māori", "Māori"],
    ["sm", "Gagana Sāmoa", "Samoan"],
    ["haw", "ʻŌlelo Hawaiʻi", "Hawaiian"],
    ["to", "Lea faka-Tonga", "Tongan"],
    ["fj", "Vosa Vakaviti", "Fijian"],
    ["ceb", "Cebuano", "Cebuano"],
    ["ilo", "Ilokano", "Ilocano"],
    ["hmn", "Hmoob", "Hmong"],
    ["lo", "ລາວ", "Lao"]
  ];
  // Region of each language in the picker. A language missing here still shows, under "Other".
  // (The front page picker keeps the same table in src/front-i18n.js; tools/lang-regions-check.mjs checks both.)
  var REGIONS = ["Europe", "Middle East and Central Asia", "South Asia", "Southeast Asia and Pacific", "East Asia", "Africa", "Americas"];
  var REGION = {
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
    "es-419": 6, "pt-PT": 0, ht: 6, qu: 6, gn: 6, jam: 6, nah: 6
  };
  function regionOf(code) { var r = REGION[code]; return typeof r === "number" ? REGIONS[r] : "Other"; }
  var byCode = {};
  LANGS.forEach(function (l) { byCode[l[0]] = l; });
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var ATTRS = ["placeholder", "title", "aria-label", "alt"];
  // text inside these is never touched (a text box's placeholder and title still are)
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, CODE: 1, PRE: 1, TEMPLATE: 1 };
  var de = document.documentElement;

  var lang = "en";
  try { lang = localStorage.getItem(KEY) || ""; } catch (e) {}
  // nobody has chosen yet: a browser set to Arabic gets the Arabic site (a later choice, English included, is stored and wins)
  if (!lang) { try { if (localStorage.getItem(KEY) === null && /^ar(-|$)/i.test((navigator.languages && navigator.languages[0]) || navigator.language || "")) lang = "ar"; } catch (e) {} }
  if (!byCode[lang]) lang = "en";

  // Arabic "Family words": a dialect swaps only the kin words of the Arabic dictionary (public/site/ar-words.json: {gulf:{English key: word}}).
  // The person's own choice is in family-archive-arwords ("std" = Standard on purpose); without one the tree owner's default (state.aw, read by arabic.js into window.__frArDefault) applies.
  var WKEY = "family-archive-arwords", OV = null, WMAP = null;
  function wordsName() { var n = ""; try { n = localStorage.getItem(WKEY) || ""; } catch (e) {} return n === "std" ? "" : n || window.__frArDefault || ""; }
  function wordsLoad() {
    var n = wordsName();
    if (lang !== "ar" || !n) { OV = null; return Promise.resolve(); }
    if (WMAP) { OV = WMAP[n] || null; return Promise.resolve(); }
    return fetch("/site/ar-words.json?v=" + V).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (m) { WMAP = m; OV = m[n] || null; }).catch(function () { OV = null; });
  }

  var S = null, P = [], memo = new Map();
  var texts = new WeakMap(), attrs = new WeakMap(), seenText = [], seenEl = [];
  var obs = null, busy = false;

  function setDir() {
    var l = byCode[lang];
    de.lang = lang;
    // account pages turn right to left as a whole; tree pages keep their frame (menu left, details right,
    // the tree itself) and turn the writing inside each pane right to left (see CSS below)
    de.dir = l[3] && !window.__SITE ? "rtl" : "ltr";
    de.classList.toggle("i18n-rtl", !!l[3]);
    LANGS.forEach(function (x) { de.classList.remove("lang-" + x[0]); });
    de.classList.add("lang-" + lang);
  }

  function load(dict) {
    S = new Map(); P = []; memo = new Map();
    if (!dict) return;
    var s = dict.s || {};
    for (var k in s) if (s[k]) S.set(k, s[k]);
    if (OV && lang === "ar") for (var o in OV) if (OV[o]) S.set(o, OV[o]);
    var p = dict.p || {}, list = [];
    for (var q in p) if (p[q]) list.push([q, p[q]]);
    // longer fixed text first, so the most specific pattern wins
    list.sort(function (a, b) { return fixedLen(b[0]) - fixedLen(a[0]); });
    list.forEach(function (x) {
      var parts = x[0].split(/\{\d+\}/), idx = (x[0].match(/\{(\d+)\}/g) || []).map(function (m) { return +m.slice(1, -1); });
      // a part stuck to a word after an earlier part ("{0} year{1} ago") may be empty: "1 year ago" has no "s"
      var re = "^" + parts.map(function (t, i) { return (i ? (/[A-Za-z]$/.test(parts[i - 1]) && i > 1 ? "(.*?)" : "(.+?)") : "") + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("") + "$";
      var longest = parts.reduce(function (a, b) { return b.length > a.length ? b : a; }, "");
      try { P.push({ re: new RegExp(re), idx: idx, out: x[1], key: longest }); } catch (e) {}
    });
  }
  function fixedLen(s) { return s.replace(/\{\d+\}/g, "").length; }

  // "8 November 1987", "November 1987"
  var DATE = /^(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{3,4})$/;
  var MONTHYEAR = /^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{3,4})$/;
  var fmtD = null, fmtM = null;
  /* approximate dates ("About 1920", "Between 1910 and 1920", "Spring 1950", "Early 1950s"): the wording comes from the
     dictionary keys "~About {0}", "~Between {0} and {1}" ... (the ~ keeps them from matching other text) */
  var QW = /^(About|Before|After|Spring|Summer|Autumn|Fall|Winter|Early|Mid|Late) (.+)$/, QB = /^Between (.+) and (.+)$/;
  function dateOrYear(x) { return /^\d{3,4}s?$/.test(x) ? x : localDate(x, 1); }
  function localDate(s, inner) {
    var q, a, b, t;
    if (!inner && S) {
      if ((q = QB.exec(s)) && (t = S.get("~Between {0} and {1}")) && (a = dateOrYear(q[1])) && (b = dateOrYear(q[2]))) return t.replace("{0}", a).replace("{1}", b);
      if ((q = QW.exec(s)) && (t = S.get("~" + q[1] + " {0}")) && (a = dateOrYear(q[2]))) return t.replace("{0}", a);
    }
    var m = DATE.exec(s), d;
    try {
      if (m) {
        d = new Date(Date.UTC(+m[3], MONTHS.indexOf(m[2]), +m[1], 12));
        if (+m[3] < 100) return null;
        fmtD = fmtD || new Intl.DateTimeFormat(intlCode(), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
        return fmtD.format(d);
      }
      m = MONTHYEAR.exec(s);
      if (m) {
        fmtM = fmtM || new Intl.DateTimeFormat(intlCode(), { month: "long", year: "numeric", timeZone: "UTC" });
        return fmtM.format(new Date(Date.UTC(+m[2], MONTHS.indexOf(m[1]), 15, 12)));
      }
    } catch (e) {}
    return null;
  }
  function intlCode() { return { "zh-Hant-HK": "zh-Hant-HK", "pa-Arab": "pa-Arab-PK", pcm: "en-NG", tl: "fil" }[lang] || lang; }

  // plural category (zero one two few many other) of a number in the current language
  var WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, pr = null, prLang = "";
  function numOf(t) {
    t = String(t || "").trim().toLowerCase();
    if (WORDS[t]) return WORDS[t];
    var d = t.replace(/[^\d]/g, "");
    return d ? parseInt(d, 10) : NaN;
  }
  function plural(n) {
    if (isNaN(n)) return "other";
    try {
      if (prLang !== lang) { pr = new Intl.PluralRules(intlCode()); prLang = lang; }
      return pr.select(n);
    } catch (e) { return n === 1 ? "one" : "other"; }
  }
  // the translation of one whole piece of text, or null
  function tr(s, deep) {
    if (!S || !s) return null;
    var v = S.get(s);
    if (v !== undefined) return v;
    if (memo.has(s)) return memo.get(s);
    var out = localDate(s);
    if (out === null && deep < 3) {
      for (var i = 0; i < P.length; i++) {
        var p = P[i];
        if (p.key && s.indexOf(p.key) < 0) continue;
        var m = p.re.exec(s);
        if (!m) continue;
        out = p.out.replace(/\{(\d+)\}/g, function (all, n) {
          var at = p.idx.indexOf(+n);
          if (at < 0) return "";
          var part = m[at + 1], t = tr(part.trim(), deep + 1); if (t && t.charAt(0) === "^") t = t.slice(1);
          return t === null ? part : part.replace(part.trim(), t);
        });
        // plural forms: {0#one:giorno|few:giorni|many:giorni|other:giorni} picks by the number captured as {0}
        if (out.indexOf("#") > 0) out = out.replace(/\{(\d+)#([^}]*)\}/g, function (all, n, forms) {
          var at = p.idx.indexOf(+n), cat = at < 0 ? "other" : plural(numOf(m[at + 1])), map = {};
          forms.split("|").forEach(function (f) { var i = f.indexOf(":"); if (i > 0) map[f.slice(0, i)] = f.slice(i + 1); });
          return map[cat] !== undefined ? map[cat] : map.other !== undefined ? map.other : "";
        });
        break;
      }
    }
    if (memo.size > 5000) memo.clear();
    memo.set(s, out);
    return out;
  }
  // keep the spaces around the text; trims, then puts them back
  function trText(raw) {
    var t = raw.trim();
    if (!t || t.length > 600 || !/[A-Za-z]/.test(t)) return null;
    var x = tr(t.replace(/\s+/g, " "), 0);
    if (x === null) return null;
    var a = raw.indexOf(t);
    // a translation starting with ^ joins onto the text before it (Korean particles: no space after the bold word)
    if (x.charAt(0) === "^") { x = x.slice(1); a = 0; }
    return raw.slice(0, a) + x + raw.slice(raw.indexOf(t) + t.length);
  }

  function skipped(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (SKIP[n.nodeName] || n.isContentEditable || (n.hasAttribute && n.hasAttribute("data-i18n-skip"))) return true;
      if (n === document.body) break;
    }
    return false;
  }

  function doText(n) {
    var rec = texts.get(n), cur = n.data;
    if (rec && cur === rec.out) return;
    if (rec && cur !== rec.out) rec = null; // the page changed it: what is there now is the new English
    if (!S) return;
    var x = trText(cur);
    if (x === null || x === cur) { if (rec === null) texts.delete(n); return; }
    if (n.parentNode && skipped(n.parentNode)) return;
    texts.set(n, { src: cur, out: x });
    seenText.push(new WeakRef(n));
    n.data = x;
  }
  function doAttrs(el) {
    if (!S || !el.getAttribute) return;
    var r = attrs.get(el);
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], cur = el.getAttribute(a);
      if (cur === null) continue;
      if (a === "placeholder" || a === "alt") { if (el.nodeName === "INPUT" && el.type === "hidden") continue; }
      var rec = r && r[a];
      if (rec && cur === rec.out) continue;
      var x = trText(cur);
      if (x === null || x === cur) { if (r) delete r[a]; continue; }
      if (!r) { r = {}; attrs.set(el, r); seenEl.push(new WeakRef(el)); }
      r[a] = { src: cur, out: x };
      el.setAttribute(a, x);
    }
  }
  function walk(root) {
    if (!S || !root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (root.nodeName === "TEXTAREA" && !skipped(root.parentNode)) doAttrs(root); if (skipped(root)) return; doAttrs(root); }
    var w = document.createTreeWalker(root, 5, {
      acceptNode: function (n) {
        if (n.nodeType === 1) {
          if (n.nodeName === "TEXTAREA" && !n.hasAttribute("data-i18n-skip")) doAttrs(n);
          return SKIP[n.nodeName] || n.isContentEditable || n.hasAttribute("data-i18n-skip") ? 2 : 1;
        }
        return 1;
      }
    }), n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }

  // put every translated piece back to English (before switching language)
  function restore() {
    seenText.forEach(function (r) { var n = r.deref(), rec = n && texts.get(n); if (rec && n.data === rec.out) n.data = rec.src; if (n) texts.delete(n); });
    seenEl.forEach(function (r) {
      var el = r.deref(), rr = el && attrs.get(el);
      if (rr) for (var a in rr) if (el.getAttribute(a) === rr[a].out) el.setAttribute(a, rr[a].src);
      if (el) attrs.delete(el);
    });
    seenText = []; seenEl = [];
  }

  // Text that was already in the page in the old language (built with __i18n.t while another language was on, so the
  // words are translated before the walk ever sees them) is turned back into its English key, using the old dictionary
  // in reverse. Called before S is cleared on a language switch, so nothing stays in the previous language.
  function unbake() {
    if (!S) return;
    var rev = new Map();
    S.forEach(function (v, k) { if (v && k.charAt(0) !== "~" && !rev.has(v)) rev.set(v, k); });
    if (!rev.size) return;
    var w = document.createTreeWalker(de, 5, {
      acceptNode: function (n) {
        if (n.nodeType === 1) return skipped(n) ? 2 : 1;
        return 1;
      }
    }), n;
    var fix = function (s) { var t = s.trim(); return rev.has(t) ? s.replace(t, rev.get(t)) : s; };
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) { if (!skipped(n.parentNode)) { var x = fix(n.data); if (x !== n.data) n.data = x; } }
      else for (var i = 0; i < ATTRS.length; i++) {
        var cur = n.getAttribute(ATTRS[i]);
        if (cur !== null) { var y = fix(cur); if (y !== cur) n.setAttribute(ATTRS[i], y); }
      }
    }
  }

  function onMut(list) {
    if (busy || !S) return;
    busy = true;
    try {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === "childList") { for (var j = 0; j < m.addedNodes.length; j++) { var a = m.addedNodes[j]; if (a.nodeType === 3) { if (!skipped(a.parentNode)) doText(a); } else walk(a); } }
        else if (m.type === "characterData") { if (m.target.parentNode && !skipped(m.target.parentNode)) doText(m.target); }
        else if (m.type === "attributes") { var tg = m.target; if (!skipped(tg.nodeName === "TEXTAREA" ? tg.parentNode : tg)) doAttrs(tg); }
      }
    } finally { busy = false; obs && obs.takeRecords(); }
    if (seenText.length > 20000) seenText = seenText.filter(function (r) { return r.deref(); });
    if (seenEl.length > 20000) seenEl = seenEl.filter(function (r) { return r.deref(); });
  }
  function watch() {
    if (obs || !window.MutationObserver) return;
    obs = new MutationObserver(onMut);
    obs.observe(de, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function unwatch() { if (obs) { obs.disconnect(); obs = null; } }

  // dialogs the page opens with alert/confirm/prompt
  ["alert", "confirm", "prompt"].forEach(function (f) {
    var orig = window[f];
    if (!orig) return;
    window[f] = function (msg) {
      var a = Array.prototype.slice.call(arguments);
      if (typeof msg === "string" && S) { var x = trText(msg); if (x !== null) a[0] = x; }
      return orig.apply(window, a);
    };
  });

  function cached() {
    try { var c = JSON.parse(localStorage.getItem(DKEY) || "null"); if (c && c.lang === lang && c.v === V && c.d) return c.d; } catch (e) {}
    return null;
  }
  // the offline apps (app/shared/app-langs.js) keep dictionaries as language packs on the device: window.__frPacks.load(code) reads one
  function fetchDict(code) {
    if (window.__frPacks) return window.__frPacks.load(code).then(function (d) {
      try { localStorage.setItem(DKEY, JSON.stringify({ lang: code, v: V, d: d })); } catch (e) { try { localStorage.removeItem(DKEY); } catch (x) {} }
      return d;
    });
    return fetch("/site/i18n/" + code + ".json?v=" + V).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      try { localStorage.setItem(DKEY, JSON.stringify({ lang: code, v: V, d: d })); } catch (e) { try { localStorage.removeItem(DKEY); } catch (x) {} }
      return d;
    });
  }

  function apply(dict) {
    load(dict);
    fmtD = fmtM = null;
    walk(document.documentElement);
    watch();
    paintPickers();
  }

  function start() {
    setDir();
    if (lang === "en") return;
    var d = cached();
    if (d && !wordsName()) { apply(d); return; }
    // first visit in this language: hide the page for a moment rather than flash English
    de.classList.add("i18n-wait");
    var show = function () { de.classList.remove("i18n-wait"); };
    var t = setTimeout(show, 2500);
    Promise.all([d ? Promise.resolve(d) : fetchDict(lang), wordsLoad()]).then(function (r) { return r[0]; }).then(function (d) {
      var go = function () { apply(d); clearTimeout(t); show(); };
      if (document.readyState === "loading") { apply(d); document.addEventListener("DOMContentLoaded", go); } else go();
    }).catch(function () {
      show();
      // the app has no pack for the saved language (deleted, or storage cleared): back to English
      if (window.__frPacks) { try { localStorage.removeItem(KEY); localStorage.removeItem(DKEY); } catch (e) {} lang = "en"; setDir(); }
    });
  }

  // Pinned languages: every one the person picks or pins stays under "Your language" (kept per device; the front page globe shares the list)
  var PINK = "family-archive-lang-pins";
  function getPins() {
    try {
      var a = JSON.parse(localStorage.getItem(PINK) || "null");
      if (!Array.isArray(a)) { var o = localStorage.getItem("family-archive-lang-last"); a = o ? [o] : []; }
      return a.filter(function (c, i) { return typeof c === "string" && c !== "en" && byCode[c] && a.indexOf(c) === i; });
    } catch (e) { return []; }
  }
  function setPins(a) { try { localStorage.setItem(PINK, JSON.stringify(a)); } catch (e) {} }
  function pinLang(c, on) {
    var a = getPins().filter(function (x) { return x !== c; });
    if (on && c !== "en") a.push(c);
    setPins(a); paintPickers();
  }

  function setLang(code) {
    if (!byCode[code] || code === lang) return Promise.resolve();
    var go = function (d) {
      unwatch(); restore(); unbake(); S = null;
      lang = code;
      if (code !== "en" && getPins().indexOf(code) < 0) setPins(getPins().concat(code));
      try { if (code === "en") { localStorage.setItem(KEY, "en"); localStorage.removeItem(DKEY); } else localStorage.setItem(KEY, code); } catch (e) {}
      setDir();
      if (d) apply(d);
      paintPickers();
      try { window.dispatchEvent(new CustomEvent("fr-lang", { detail: code })); } catch (e) {}
    };
    if (code === "en") { go(null); return Promise.resolve(); }
    var old = lang; lang = code; var ready = wordsLoad(); lang = old;
    return Promise.all([fetchDict(code), ready]).then(function (r) { go(r[0]); });
  }

  // ---- picker: a globe button beside light/dark, and a list of languages ----
  var ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9"/></svg>';
  var CSS = "html.i18n-wait body{visibility:hidden}" +
    ".fr-langb{display:inline-flex;align-items:center;justify-content:center;cursor:pointer}" +
    ".fr-langpop{position:fixed;z-index:10050;width:920px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto;background:var(--card,#fff);color:var(--ink,#1f2328);border:1px solid var(--line,#ddd);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.22);padding:6px;font:14px/1.35 Inter,system-ui,sans-serif}" +
    ".fr-langpop h3{margin:6px 10px 6px;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--mute,var(--muted,#6b6f76))}" +
    ".fr-langrow{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:4px}" +
    ".fr-langreg[hidden]{display:none}.fr-langreg+.fr-langreg{margin-top:8px}" +
    ".fr-langh{margin:6px 6px 4px;padding-bottom:3px;border-bottom:1px solid var(--line,rgba(127,127,127,.25));font:600 11px/1.3 Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute,var(--muted,#6b6f76))}" +
    ".fr-langh[role=button]{display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none}.fr-langh[role=button]:hover{color:var(--ink,inherit)}.fr-langh[role=button]:focus-visible{outline:2px solid var(--fern,#2f5d3a);outline-offset:1px;border-radius:4px}.fr-langh .fr-langchev{flex:none;width:10px;height:10px;transition:transform .15s}.fr-langh[aria-expanded=true] .fr-langchev{transform:rotate(90deg)}[dir=rtl] .fr-langh .fr-langchev{transform:scaleX(-1)}[dir=rtl] .fr-langh[aria-expanded=true] .fr-langchev{transform:scaleX(-1) rotate(90deg)}.fr-langrow[hidden]{display:none}@media(prefers-reduced-motion:reduce){.fr-langh .fr-langchev{transition:none}}" +
    ".fr-langrst{margin-inline-start:auto;padding:1px 8px;border:1px solid var(--line,rgba(127,127,127,.35));border-radius:6px;background:none;color:inherit;font:inherit;font-size:11px;letter-spacing:.04em;text-transform:uppercase;cursor:pointer}.fr-langrst:hover{background:var(--hover,rgba(127,127,127,.12))}.fr-langh:has(.fr-langrst){display:flex;align-items:center}" +
    ".fr-langf{box-sizing:border-box;display:block;width:100%;margin:2px 0 8px;padding:9px 12px;border:1px solid var(--line,#ddd);border-radius:8px;background:var(--bg,transparent);color:inherit;font:inherit;font-size:15px}" +
    ".fr-langf:focus{outline:2px solid var(--fern,#2f5d3a);outline-offset:-1px}" +
    ".fr-langnone{margin:18px 8px;text-align:center;color:var(--mute,var(--muted,#6b6f76))}" +
    ".fr-langpop .fr-langbox{padding:0 4px 4px}.fr-langgrid button[hidden]{display:none}" +
    ".fr-inline .fr-langrow{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}" +
    ".fr-langgrid button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:48px;padding:6px 4px;border:1px solid transparent;border-radius:8px;background:none;color:inherit;font:inherit;font-size:14px;text-align:center;cursor:pointer;min-width:0}" +
    ".fr-langgrid button span{max-width:100%;overflow-wrap:anywhere}" +
    ".fr-langgrid button:hover,.fr-langgrid button:focus-visible{background:var(--hover,rgba(127,127,127,.12));outline:none}" +
    ".fr-langgrid button:focus-visible{border-color:var(--fern,#2f5d3a)}" +
    ".fr-langgrid button[aria-checked=true]{background:var(--fern,#2f5d3a);color:var(--fernink,var(--fern-ink,#fff))}" +
    ".fr-langgrid button small{font-size:11px;opacity:.7;line-height:1.2}" +
    ".fr-langcell{position:relative;min-width:0;display:flex;flex-direction:column;gap:2px}.fr-langcell>button:first-child{flex:1 1 auto;min-width:0}" +
    ".fr-langgrid button.fr-langdel{align-self:center;min-height:0;padding:1px 10px;margin:0 0 2px;font-size:11px;line-height:1.5;border:1px solid var(--line,rgba(127,127,127,.45));border-radius:6px;background:transparent;color:inherit;opacity:.75;flex:none}" +
    ".fr-langgrid button.fr-langdel:hover,.fr-langgrid button.fr-langdel:focus-visible{opacity:1;border-color:#b3412f;color:#b3412f;outline:none}" +
    ".fr-langgrid button[aria-checked=true] small{opacity:.9}" +
    ".fr-langgrid button.fr-langpin{position:absolute;top:2px;inset-inline-end:2px;min-height:0;width:26px;height:26px;padding:0;display:flex;align-items:center;justify-content:center;font-size:15px;line-height:1;border-radius:6px;opacity:0;color:inherit}" +
    ".fr-langcell:hover .fr-langpin,.fr-langcell:focus-within .fr-langpin,.fr-langpin[aria-pressed=true]{opacity:.8}.fr-langgrid button.fr-langpin:hover,.fr-langgrid button.fr-langpin:focus-visible{opacity:1;background:var(--hover,rgba(127,127,127,.2))}" +
    ".fr-langpin[aria-pressed=true]{color:var(--gold,#b8873a)}.fr-langcell>button[aria-checked=true]~.fr-langpin{color:inherit}" +
    "@media (hover:none){.fr-langgrid button.fr-langpin{opacity:.6;width:32px;height:32px}.fr-langgrid button.fr-langpin[aria-pressed=true]{opacity:1}}" +
    "@media(max-width:760px){.fr-langrow{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}}" +
    "@media(max-width:359px){.fr-langrow{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
    ".fr-langsel{display:block;width:100%;height:40px;padding:0 10px;border:1px solid var(--line,#ccc);border-radius:10px;background:var(--card,#fff);color:var(--ink,#222);font:inherit;font-size:14px;cursor:pointer}" +
    // tree pages: the globe sits just left of the light/dark button (desktop top right, phone top bar)
    ".modeg.fr-langg{right:80px}" +
    // the tree/chart page pushes the light/dark button to the edge (right:12px): keep the globe just left of it, not under it
    "@media(min-width:901px){.main:has(.view.tpg) .modeg.fr-langg{right:60px}html.i18n-rtl .main:has(.view.tpg) .modeg{right:auto;left:12px}html.i18n-rtl .main:has(.view.tpg) .modeg.fr-langg{left:60px}}" +
    "html:has(#langG) .modesp{width:88px}" +
    // longer words in other languages: the "drag to move" hint never runs under the key
    "html:not(.lang-en) .stage .hint{max-width:max(0px,calc(100% - 480px));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    // longer titles in other languages: the chart title leaves room for the toggles (left) and the style switcher (right)
    "@media(min-width:901px){html:not(.lang-en) .stage .stitle{padding-left:170px;padding-right:300px}}" +
    // phones: longer button words no longer squeeze the page name to "D..."; it takes its own line above them
    "@media(max-width:900px){html:not(.lang-en) .view.fill .head{flex-wrap:wrap}html:not(.lang-en) .view.fill .head h1{flex:1 0 100%;white-space:normal}}" +
    // phones: the extra globe in the top bar still leaves room for the site's name
    "@media(max-width:440px){.mbar:has(#langM){gap:0;padding:0 4px 0 2px}.mbar:has(#langM) .mb{width:38px}}" +
    "@media(min-width:901px){html:has(#langG) .view .head:not(:has(.modesp)){padding-right:100px}}" +
    // account pages: left of the round light/dark button in the corner
    ".theme.fr-langt{right:64px}" +
    // right-to-left languages: the tree and its pictures keep their left-to-right geometry
    "html.i18n-rtl .side,html.i18n-rtl .drawer,html.i18n-rtl .modal,html.i18n-rtl .ctx,html.i18n-rtl .toast,html.i18n-rtl .tourc,html.i18n-rtl .mbar,html.i18n-rtl .fr-langpop,html.i18n-rtl .fr-modal,html.i18n-rtl .fr-box,html.i18n-rtl .fro,html.i18n-rtl .fro-sc,html.i18n-rtl .pt-tips,html.i18n-rtl body>:not(.app):not(script):not(style),html.i18n-rtl #view>:not(.stage),html.i18n-rtl .stage>:not(.world){direction:rtl}" +
    "@media(min-width:901px){html.i18n-rtl .modeg{right:auto;left:32px}html.i18n-rtl .modeg.fr-langg{left:80px}html.i18n-rtl .view .head:not(:has(.modesp)){padding-right:0;padding-left:52px}html.i18n-rtl:has(#langG) .view .head:not(:has(.modesp)){padding-left:100px}}" +
    "html.i18n-rtl .side summary.nav,html.i18n-rtl .hits button,html.i18n-rtl .nav,html.i18n-rtl .rel button,html.i18n-rtl table.hh th,html.i18n-rtl #qa .qgh,html.i18n-rtl .thb,html.i18n-rtl .rfh button,html.i18n-rtl .mgt thead th,html.i18n-rtl .mgt .mgh,html.i18n-rtl .mgt tr.mgg th,html.i18n-rtl .mgt tbody th[scope=row],html.i18n-rtl .mgc,html.i18n-rtl .plist button,html.i18n-rtl .nmenu button,html.i18n-rtl .ctx button,html.i18n-rtl .slist li>span>button,html.i18n-rtl .hp,html.i18n-rtl .dupcmp th,html.i18n-rtl .dupcmp td,html.i18n-rtl .gi .gname,html.i18n-rtl .tln,html.i18n-rtl .fr-accgo,html.i18n-rtl.fr-guest .side .fr-more,html.i18n-rtl #setp-acct .fr-setaccs .nav,html.i18n-rtl .fr-hidel>span,html.i18n-rtl .bk-t th,html.i18n-rtl .ld-res button,html.i18n-rtl .fd-hits button,html.i18n-rtl .hm-b,html.i18n-rtl .hm-p,html.i18n-rtl .mp-who,html.i18n-rtl .kd-res button,html.i18n-rtl .pt-opt,html.i18n-rtl #frDm button,html.i18n-rtl .fr-rc .rcr,html.i18n-rtl .rc-in .rcr,html.i18n-rtl .rc-more,html.i18n-rtl .th-l .gname,html.i18n-rtl .rp-ty,html.i18n-rtl .rp-hits button,html.i18n-rtl .src-sec .src-row,html.i18n-rtl .frt-ch button{text-align:start}" +
    "html.i18n-rtl .modal>.btn.ghost[style*=\"right:10px\"],html.i18n-rtl #sclose{right:auto!important;left:10px}" +
    "html.i18n-rtl .fr-x{right:auto;left:12px}html.i18n-rtl .fr-invbar .fr-x{right:auto;left:8px}" +
    "html.i18n-rtl .stage,html.i18n-rtl .world,html.i18n-rtl .fr-langpop small{direction:ltr}" +
    "html.i18n-rtl .world .box,html.i18n-rtl input,html.i18n-rtl textarea,html.i18n-rtl [contenteditable]{unicode-bidi:plaintext}";
  function css() {
    if (document.getElementById("fr-i18n-css")) return;
    var st = document.createElement("style");
    st.id = "fr-i18n-css"; st.setAttribute("data-keep", "");
    st.textContent = CSS;
    (document.head || de).appendChild(st);
  }
  css();

  var pop = null, popFor = null;
  function closePop() { if (pop) { pop.remove(); pop = null; if (popFor) { popFor.setAttribute("aria-expanded", "false"); try { popFor.focus(); } catch (e) {} } popFor = null; } }
  function openPop(btn) {
    if (pop) { var same = popFor === btn; closePop(); if (same) return; }
    pop = document.createElement("div");
    pop.className = "fr-langpop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Language");
    var h = document.createElement("h3"); h.textContent = "Language"; pop.appendChild(h);
    var list = grid(function (c, b) { b.disabled = true; setLang(c).then(closePop, function () { b.disabled = false; }); });
    pop.appendChild(list);
    // keep the names of languages as they are
    pop.setAttribute("data-i18n-skip", "");
    h.textContent = tr("Language", 0) || "Language";
    document.body.appendChild(pop);
    popFor = btn; btn.setAttribute("aria-expanded", "true");
    var r = btn.getBoundingClientRect(), w = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.min(Math.max(8, r.right - w), innerWidth - w - 8), top = r.bottom + 6;
    if (top + ph > innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    pop.style.left = left + "px"; pop.style.top = top + "px";
    var on = pop.querySelector("[aria-checked=true]") || pop.querySelector("button[data-lang]");
    if (fineDesktop()) pop.querySelector(".fr-langf").focus(); else { on.focus(); on.scrollIntoView({ block: "nearest" }); }
  }
  document.addEventListener("pointerdown", function (e) { if (pop && !pop.contains(e.target) && e.target.closest && !e.target.closest(".fr-langb")) closePop(); }, true);
  document.addEventListener("keydown", function (e) {
    if (!pop) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePop(); return; }
  }, true);
  addEventListener("resize", closePop);

  // a button that opens the list; cls = the classes of the light/dark button beside it
  function button(cls, id) {
    var b = document.createElement("button");
    b.type = "button"; b.className = (cls || "") + " fr-langb"; if (id) b.id = id;
    b.setAttribute("aria-label", "Language"); b.title = "Language";
    b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-expanded", "false");
    b.innerHTML = ICON;
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); openPop(b); });
    return b;
  }
  // lower-case, accents and marks removed, so "turkce", "Türkçe" and "TURKCE" all match
  function fold(x) { x = String(x || "").toLowerCase(); try { x = x.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {} return x.replace(/[\u0131]/g, "i").replace(/[\u0142]/g, "l").replace(/[\u00f8]/g, "o").replace(/[\u0111]/g, "d"); }
  function fineDesktop() { try { return matchMedia("(pointer:fine)").matches && innerWidth > 760; } catch (e) { return false; } }
  // a filter box, then one grid of every language: native name with the English name small below.
  // Typing narrows the grid (native name, English name or code); arrows move, Enter picks the first match.
  function grid(pick, id) {
    var box = document.createElement("div");
    box.className = "fr-langbox"; box.setAttribute("data-i18n-skip", "");
    if (id) box.id = id;
    var f = document.createElement("input");
    f.type = "search"; f.className = "fr-langf"; f.autocomplete = "off"; f.spellcheck = false; f.setAttribute("enterkeyhint", "go");
    f.placeholder = tr("Search languages", 0) || "Search languages"; f.setAttribute("aria-label", f.placeholder);
    var g = document.createElement("div");
    g.className = "fr-langgrid"; g.setAttribute("role", "radiogroup"); g.setAttribute("aria-label", "Language");
    if (id) g.dataset.keep = "1";
    var none = document.createElement("p");
    none.className = "fr-langnone"; none.hidden = true; none.setAttribute("role", "status");
    none.textContent = tr("No matching language", 0) || "No matching language";
    box.appendChild(f); box.appendChild(g); box.appendChild(none);
    var bs = LANGS.map(function (l) {
      var b = document.createElement("button");
      b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(l[0] === lang));
      b.tabIndex = l[0] === lang ? 0 : -1;
      b.setAttribute("lang", l[0]); b.dataset.lang = l[0];
      b.dataset.q = fold(l[1] + " " + l[2] + " " + l[0]);
      var n = document.createElement("span"); n.textContent = l[1]; n.dir = "auto";
      b.appendChild(n);
      if (l[1] !== l[2]) { var e = document.createElement("small"); e.textContent = l[2]; e.lang = "en"; b.appendChild(e); }
      // apps: a language whose pack is not on the device is downloaded first (or explained when offline)
      if (window.__frPacks) window.__frPacks.mark(b, l[0]);
      b.addEventListener("click", function () { if (window.__frPacks && window.__frPacks.need(l[0])) window.__frPacks.get(l[0], b).then(function () { pick(l[0], b); }, function () {}); else pick(l[0], b); });
      return b;
    });
    // Sections: your language and English pinned on top, then one per region (a section with nothing showing is hidden).
    function place() {
      var keepFocus = g.contains(document.activeElement) && document.activeElement.dataset.lang ? document.activeElement : null;
      g.textContent = "";
      // apps: languages whose pack is on the device sit under "Your language" too (each with a Delete), and not again in their region
      var onDevice = function (b) { return b.dataset.lang !== "en" && !!window.__frPacks && window.__frPacks.has(b.dataset.lang); };
      var pins = getPins();
      // every language you chose or pinned stays here, even after you switch back to English
      var mine = function (b) { return b.dataset.lang === lang || b.dataset.lang === "en" || pins.indexOf(b.dataset.lang) >= 0 || onDevice(b); };
      var rank = function (b) { var c = b.dataset.lang, i = pins.indexOf(c); return c === "en" ? -2 : c === lang ? -1 : i >= 0 ? i : 1e3; };
      var groups = [["Your language", bs.filter(mine).sort(function (a, b) { return rank(a) - rank(b); })]];
      REGIONS.concat(["Other"]).forEach(function (r) {
        groups.push([r, bs.filter(function (b) { return !mine(b) && regionOf(b.dataset.lang) === r; })]);
      });
      groups.forEach(function (gr) {
        if (!gr[1].length) return;
        var sec = document.createElement("section"); sec.className = "fr-langreg";
        var h = document.createElement("h4"); h.className = "fr-langh"; h.dataset.en = gr[0];
        var row = document.createElement("div"); row.className = "fr-langrow";
        var pinnedSec = gr[0] === "Your language";
        if (pinnedSec) {
          var ht = document.createElement("span"); ht.textContent = tr(gr[0], 0) || gr[0]; h.appendChild(ht);
          // Reset: forget the extra languages pinned here (last picked, and in the apps the downloaded packs)
          var extras = gr[1].filter(function (b) { return b.dataset.lang !== "en" && b.dataset.lang !== lang; });
          if (extras.length) {
            var rs = document.createElement("button"); rs.type = "button"; rs.className = "fr-langrst";
            rs.textContent = tr("Reset", 0) || "Reset"; rs.setAttribute("aria-label", rs.textContent);
            rs.addEventListener("click", function (e) {
              e.preventDefault(); e.stopPropagation();
              var packs = extras.filter(onDevice);
              if (packs.length && !confirm(tr("Delete the downloaded languages and reset?", 0) || "Delete the downloaded languages and reset?")) return;
              setPins([]);
              packs.forEach(function (b) { window.__frPacks.del(b.dataset.lang); });
              paintPickers();
            });
            h.appendChild(rs);
          }
        }
        else {
          // regions fold open and shut (shut by default; remembered on this device)
          h.setAttribute("role", "button"); h.tabIndex = 0; h.dataset.reg = gr[0];
          h.innerHTML = '<svg class="fr-langchev" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
          var tx = document.createElement("span"); tx.textContent = tr(gr[0], 0) || gr[0]; h.appendChild(tx);
          var flip = function () { var o = regOpen(); o[gr[0]] = !o[gr[0]]; if (!o[gr[0]]) delete o[gr[0]]; regSave(o); fold2(); };
          h.addEventListener("click", flip);
          h.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
        }
        gr[1].forEach(function (b) {
          var c = b.dataset.lang, nm = b.querySelector("span"), nmt = nm ? nm.textContent : c;
          var cell = document.createElement("div"); cell.className = "fr-langcell"; b._cell = cell; b.__pin = null;
          cell.appendChild(b);
          // pin / unpin star (English and the language in use are always shown, so they have none)
          if (c !== "en" && c !== lang) {
            var on = pins.indexOf(c) >= 0, pn = document.createElement("button");
            pn.type = "button"; pn.className = "fr-langpin"; pn.tabIndex = -1; pn.setAttribute("aria-pressed", String(on));
            pn.textContent = on ? "\u2605" : "\u2606";
            var pl = (on ? tr("Unpin", 0) || "Unpin" : tr("Pin", 0) || "Pin") + ": " + nmt;
            pn.setAttribute("aria-label", pl); pn.title = pl;
            pn.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); pinLang(c, !on); });
            cell.appendChild(pn); b.__pin = pn;
          }
          if (gr[0] === "Your language" && onDevice(b)) {
            var x = document.createElement("button"); x.type = "button"; x.className = "fr-langdel";
            var del = tr("Delete", 0) || "Delete";
            x.textContent = del; x.setAttribute("aria-label", del + ": " + nmt); x.title = x.getAttribute("aria-label");
            x.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); window.__frPacks.del(c); });
            cell.appendChild(x);
          }
          row.appendChild(cell);
        });
        sec.appendChild(h); sec.appendChild(row); g.appendChild(sec);
      });
      fold2();
      if (keepFocus) keepFocus.focus();
    }
    // which regions are open: remembered per device; while the search box has text every region with a match is open
    function regOpen() { try { return JSON.parse(localStorage.getItem("family-archive-lang-regions") || "{}") || {}; } catch (e) { return {}; } }
    function regSave(o) { try { localStorage.setItem("family-archive-lang-regions", JSON.stringify(o)); } catch (e) {} }
    function fold2() {
      var o = regOpen(), searching = !!f.value.trim();
      [].forEach.call(g.querySelectorAll(".fr-langreg"), function (sec) {
        var h = sec.querySelector(".fr-langh"), row = sec.querySelector(".fr-langrow");
        if (!h || !row) return;
        var open = !h.dataset.reg || searching || !!o[h.dataset.reg];
        row.hidden = !open;
        if (h.dataset.reg) h.setAttribute("aria-expanded", String(open));
      });
      fixTab();
    }
    // keep one reachable button in the Tab order even when its region is folded
    function fixTab() {
      var on = vis(); if (on.length && !on.some(function (b) { return b.tabIndex === 0; })) { bs.forEach(function (b) { b.tabIndex = -1; }); on[0].tabIndex = 0; }
    }
    function sync() {
      [].forEach.call(g.querySelectorAll(".fr-langreg"), function (sec) { sec.hidden = !sec.querySelector("button[data-lang]:not([hidden])"); });
      fold2();
    }
    g._place = place;
    place();
    if (!g.querySelector("[tabindex='0']")) bs[0].tabIndex = 0;
    function vis() { return bs.filter(function (b) { return !b.hidden && b.isConnected && !b.closest(".fr-langrow[hidden]"); }); }
    function rove(list, j) { bs.forEach(function (b) { b.tabIndex = -1; }); list[j].tabIndex = 0; list[j].focus(); }
    f.addEventListener("input", function () {
      var q = fold(f.value).trim().split(/\s+/).filter(Boolean), n = 0;
      bs.forEach(function (b) { var ok = q.every(function (w) { return b.dataset.q.indexOf(w) >= 0; }); b.hidden = !ok; if (b._cell) b._cell.hidden = !ok; if (ok) n++; });
      none.hidden = n > 0; sync();
    });
    f.addEventListener("keydown", function (e) {
      var on = vis();
      if (e.key === "Enter") { e.preventDefault(); if (on.length) on[0].click(); }
      else if (e.key === "ArrowDown" && on.length) { e.preventDefault(); rove(on, Math.max(0, on.indexOf(g.querySelector("[aria-checked=true]:not([hidden])")))); }
      else if (e.key === "Escape" && f.value) { e.preventDefault(); e.stopPropagation(); f.value = ""; f.dispatchEvent(new Event("input")); }
    });
    g.addEventListener("keydown", function (e) {
      var on = vis(), i = on.indexOf(document.activeElement); if (i < 0) return;
      if ((e.key === "p" || e.key === "P") && !e.ctrlKey && !e.metaKey && !e.altKey && on[i].__pin) { e.preventDefault(); on[i].__pin.click(); return; }
      var rtl = getComputedStyle(g).direction === "rtl", k = e.key, j = -1;
      var cur = on[i].getBoundingClientRect();
      // up/down: the nearest button in the next row (or section) up or down, closest in horizontal position
      function vert(dir) {
        var best = -1, by = 1e9, bx = 1e9;
        on.forEach(function (b, n) {
          var r = b.getBoundingClientRect(), dy = (r.top - cur.top) * dir;
          if (dy < 4) return;
          var dx = Math.abs(r.left - cur.left);
          if (dy < by - 4 || (Math.abs(dy - by) <= 4 && dx < bx)) { by = dy; bx = dx; best = n; }
        });
        return best;
      }
      if (k === "ArrowRight") j = i + (rtl ? -1 : 1); else if (k === "ArrowLeft") j = i + (rtl ? 1 : -1);
      else if (k === "ArrowDown") j = vert(1); else if (k === "ArrowUp") j = vert(-1);
      else if (k === "Home") j = 0; else if (k === "End") j = on.length - 1; else return;
      e.preventDefault();
      if (k === "ArrowUp" && j < 0) { f.focus(); return; }
      if (k === "ArrowDown" || k === "ArrowUp") { if (j < 0) return; } else j = Math.max(0, Math.min(on.length - 1, j));
      rove(on, j);
    });
    grids.push(g);
    return box;
  }
  var grids = [];
  // the offline apps changed their packs (downloaded or deleted): move the languages between "Your language" and the regions
  window.addEventListener("fr-packs", function () { paintPickers(); });
  // Settings and the first-run screen: the same grid, applied straight away
  function select(id) {
    var g = grid(function (c) { setLang(c); }, id);
    g.classList.add("fr-inline");
    return g;
  }
  function paintPickers() {
    grids.forEach(function (g) {
      if (!g.isConnected && !g.dataset.keep) return;
      g.setAttribute("aria-label", tr("Language", 0) || "Language");
      var bx = g.parentNode, fi = bx && bx.querySelector(".fr-langf"), nn = bx && bx.querySelector(".fr-langnone");
      if (fi) { fi.placeholder = tr("Search languages", 0) || "Search languages"; fi.setAttribute("aria-label", fi.placeholder); }
      if (nn) nn.textContent = tr("No matching language", 0) || "No matching language";
      [].forEach.call(g.querySelectorAll("button[data-lang]"), function (b) { var on = b.dataset.lang === lang; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
      if (g._place) { g._place(); }
    });
  }

  window.__i18n = {
    langs: LANGS, get lang() { return lang; }, set: setLang, v: V,
    // re-read the current language's dictionary (the app downloaded a newer pack)
    words: function () { return wordsName(); },
    setWords: function (n) { try { if (n === null) localStorage.removeItem(WKEY); else localStorage.setItem(WKEY, n || "std"); } catch (e) {} return window.__i18n.reload(); },
    reload: function () { if (lang === "en") return Promise.resolve(); return Promise.all([fetchDict(lang), wordsLoad()]).then(function (r) { return r[0]; }).then(function (d) { unwatch(); restore(); unbake(); S = null; apply(d); try { window.dispatchEvent(new CustomEvent("fr-lang", { detail: lang })); } catch (e) {} }); },
    t: function (s) { if (typeof s !== "string") return s; var x = trText(s); return x === null ? s : x; },
    src: function (n) { var r = n && texts.get(n); return r && n.data === r.out ? r.src : n ? n.textContent : ""; },
    button: button, select: select, scan: function (root) { walk(root || de); }
  };

  // put the pickers on the page once it is there
  function mount() {
    var g = document.getElementById("modeG");
    if (g && !document.getElementById("langG")) g.parentNode.insertBefore(button("btn ico modeg fr-langg", "langG"), g);
    var m = document.getElementById("mMode");
    if (m && !document.getElementById("langM")) m.parentNode.insertBefore(button("mb", "langM"), m);
    var t = document.getElementById("themeB");
    if (t && !document.getElementById("langT") && t.classList.contains("theme") && getComputedStyle(t).position === "fixed") t.parentNode.insertBefore(button("theme fr-langt", "langT"), t);
    else if (t && !document.getElementById("langT")) t.parentNode.insertBefore(button(t.className.replace(/\btheme\b/, "") + " theme", "langT"), t);
    var look = document.getElementById("setp-look");
    if (look && !document.getElementById("langS")) {
      var sec = document.createElement("section"), hd = document.createElement("div");
      hd.className = "sth"; hd.style.marginTop = "0"; hd.textContent = "Language";
      var lab = document.createElement("div"); lab.appendChild(hd); lab.appendChild(select("langS"));
      lab.style.display = "block";
      sec.appendChild(lab);
      look.insertBefore(sec, look.firstElementChild);
      if (S) walk(sec);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();

  start();
})();
