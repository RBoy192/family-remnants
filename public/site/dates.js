/* Dates in other calendars, and help entering a date (public/site/dates.js)
 *
 * Every date in the tree stays a regular (Gregorian) date in the same text as before ("4 May 2022", "About 1920",
 * "Between 1910 and 1920", "Spring 1950", "1950s"), so sorting, ages, checks and GEDCOM keep working.
 * On top of that this file:
 *  - shows each date in the calendars picked in Settings > General > "Dates in other calendars"
 *    (Islamic Hijri, Hebrew, Persian, Chinese, Hindu Vikram Samvat, Ethiopian, Buddhist), under the date boxes
 *    in the details pane and beside the dates in view-only details;
 *  - lets people type a date in one of those calendars ("15 Shaban 1340 AH", "Ramadan 1340 AH", "1340 AH") or use
 *    "More ways to enter this date" (any calendar, and about / before / after / between / season / decade);
 *    the date is changed to a regular one and the calendar it was written in is kept in p.cal / fam.cal
 *    ({ b: "hijri" }), so that calendar is always shown beside it;
 *  - reads GEDCOM dates written in the Hebrew or Julian calendar (window.__frCal.fromGed, used by the page's importer).
 * Islamic, Hebrew, Persian, Chinese, Ethiopian and Buddhist dates come from the browser (Intl calendars).
 * Vikram Samvat (solar, as used in Nepal) is worked out from the sun's position, so it can be a day out where a month starts.
 */
(function () {
  "use strict";
  var F = window.__fr; if (!F) return;
  var LS = "family-archive-cals", DAY = 864e5;
  var MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var CALS = [
    { k: "hijri", ca: "islamic-umalqura", nm: "Islamic (Hijri)", sh: "Hijri", era: "AH", off: function (y) { return Math.floor(y * 0.970229 + 621.57); }, note: "Umm al-Qura reckoning. Where the month starts by sighting the moon, a date can differ by a day." },
    { k: "hebrew", ca: "hebrew", nm: "Hebrew", sh: "Hebrew", era: "AM", off: function (y) { return y - 3761; } },
    { k: "persian", ca: "persian", nm: "Persian (Solar Hijri)", sh: "Persian", era: "SH", off: function (y) { return y + 621; } },
    { k: "chinese", ca: "chinese", nm: "Chinese", sh: "Chinese", era: "", off: function (y) { return y; } },
    { k: "vikram", nm: "Hindu (Vikram Samvat)", sh: "Vikram Samvat", era: "VS", off: function (y) { return y - 57; }, note: "Worked out from the sun, so it can be a day out where a month starts." },
    { k: "ethiopic", ca: "ethiopic", nm: "Ethiopian", sh: "Ethiopian", era: "EC", off: function (y) { return y + 7; } },
    { k: "buddhist", ca: "buddhist", nm: "Buddhist", sh: "Buddhist", era: "BE", off: function (y) { return y - 543; } }
  ];
  var BY = {}; CALS.forEach(function (c) { BY[c.k] = c; });
  var esc = F.esc;
  function picked() { try { var raw = localStorage.getItem(LS); if (raw === null) return document.documentElement.lang === "ar" ? ["hijri"] : []; var a = JSON.parse(raw || "[]"); return Array.isArray(a) ? a.filter(function (k) { return BY[k]; }) : []; } catch (e) { return []; } }
  function setPicked(a) { try { localStorage.setItem(LS, JSON.stringify(a)); } catch (e) {} }
  function lang() { var l = (window.__i18n && window.__i18n.lang) || "en"; return { "zh-Hant-HK": "zh-Hant-HK", "pa-Arab": "pa-Arab-PK", pcm: "en", tl: "fil" }[l] || l; }
  function isEn() { return /^en/.test(lang()); }

  /* ---------- day numbers (days since 1970-01-01, UTC) ---------- */
  function dnOf(y, m, d) { return Math.round(Date.UTC(y, m, d) / DAY); }
  function gOf(dn) { var t = new Date(dn * DAY + DAY / 2); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() }; }
  function gTxt(dn) { var g = gOf(dn); return g.d + " " + MN[g.m] + " " + g.y; }
  function noon(dn) { var t = new Date(dn * DAY + DAY / 2); if (dn * DAY < -62135596800000) t.setUTCFullYear(gOf(dn).y); return t; }

  /* ---------- Vikram Samvat (solar): month = the sidereal sign the sun is in at the end of the day in Nepal ---------- */
  var R = Math.PI / 180;
  function sidSun(ms) {
    var T = (ms / DAY + 2440587.5 - 2451545) / 36525;
    var L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T, M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    var C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M * R) + (0.019993 - 0.000101 * T) * Math.sin(2 * M * R) + 0.000289 * Math.sin(3 * M * R);
    var lam = L0 + C - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * T) * R), ay = 23.85306 + 1.39689 * T + 0.000308 * T * T; /* Lahiri */
    return ((lam - ay) % 360 + 360) % 360;
  }
  function vkSign(dn) { return Math.floor(sidSun(dn * DAY + 18.25 * 3600000) / 30); } /* 23:59 Nepal time */
  var VKM = ["Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Asoj", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"];
  var VKM_HI = ["बैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कात्तिक", "मंसिर", "पुस", "माघ", "फागुन", "चैत"];
  function vkParts(dn) {
    var s = vkSign(dn), d = 1; while (d < 35 && vkSign(dn - d) === s) d++;
    var g = gOf(dn), y = g.y + (g.m < 4 && s >= 8 ? 56 : 57);
    return { y: y, mi: s, m: VKM[s], d: d };
  }

  /* ---------- calendar parts of one day ---------- */
  var fmts = {};
  function fmt(loc, ca, o) { var k = loc + "|" + ca + "|" + JSON.stringify(o); if (!fmts[k]) { o.timeZone = "UTC"; fmts[k] = new Intl.DateTimeFormat(loc + "-u-ca-" + ca, o); } return fmts[k]; }
  var pc = new Map();
  function parts(c, dn) {
    var key = c.k + dn; if (pc.has(key)) return pc.get(key);
    var out;
    if (c.k === "vikram") out = vkParts(dn);
    else {
      out = { y: 0, m: "", d: 0, yn: "" };
      fmt("en", c.ca, { year: "numeric", month: "long", day: "numeric" }).formatToParts(noon(dn)).forEach(function (p) {
        if (p.type === "year" || p.type === "relatedYear") out.y = +p.value; else if (p.type === "month") out.m = p.value; else if (p.type === "day") out.d = +p.value; else if (p.type === "yearName") out.yn = p.value;
      });
    }
    if (pc.size > 20000) pc.clear(); pc.set(key, out); return out;
  }
  /* the months of one year in a calendar: [{ n: name, s: first day number, len }] */
  var mc = {};
  function monthsOf(c, y) {
    var key = c.k + y; if (mc[key]) return mc[key];
    var g = c.off(y), a = dnOf(g - 1, 0, 1), b = dnOf(g + 2, 0, 1), out = [], cur = null;
    for (var dn = a; dn < b; dn++) {
      var p = parts(c, dn); if (p.y !== y) { if (out.length && p.y > y) break; continue; }
      if (!cur || cur.n !== p.m) { cur = { n: p.m, s: dn, len: 0 }; out.push(cur); }
      cur.len++;
    }
    return (mc[key] = out);
  }
  function monthName(c, y, i, loc) {
    var M = monthsOf(c, y)[i]; if (!M) return "";
    if (c.k === "vikram") return /^(hi|mr|ne)/.test(loc) ? VKM_HI[parts(c, M.s).mi] : M.n;
    if (/^en/.test(loc)) return M.n;
    try { return fmt(loc, c.ca, { month: "long" }).format(noon(M.s)); } catch (e) { return M.n; }
  }

  /* ---------- showing a day or a span in a calendar ---------- */
  var ZOD = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
  function enTxt(c, dn, lv) { /* lv: d day, m month, y year */
    var p = parts(c, dn);
    if (c.k === "chinese") {
      var yr = "year of the " + ZOD[((p.y - 4) % 12 + 12) % 12] + " " + p.y + (p.yn ? " (" + p.yn + ")" : "");
      return lv === "y" ? yr : (lv === "d" ? "day " + p.d + ", " : "") + p.m.replace(/bis$/, " (leap)") + ", " + yr;
    }
    return (lv === "d" ? p.d + " " : "") + (lv !== "y" ? p.m + " " : "") + p.y + (c.era ? " " + c.era : "");
  }
  function locTxt(c, a, b, lv) {
    var loc = lang();
    if (isEn() || c.k === "vikram" || (c.k === "chinese" && !/^(zh|ja|ko)/.test(loc))) {
      if (c.k === "vikram" && /^(hi|mr|ne)/.test(loc)) { var t = function (dn) { var p = parts(c, dn); return (lv === "d" ? p.d + " " : "") + (lv !== "y" ? VKM_HI[p.mi] + " " : "") + p.y + " वि.सं."; }; return a === b ? t(a) : t(a) + " – " + t(b); }
      var A = enTxt(c, a, lv), B = enTxt(c, b, lv); if (A === B) return A;
      if (c.era && A.slice(-c.era.length - 1) === " " + c.era) A = A.slice(0, -c.era.length - 1);
      return A + " – " + B;
    }
    var o = lv === "y" ? { year: "numeric" } : lv === "m" ? { year: "numeric", month: "long" } : { year: "numeric", month: "long", day: "numeric" };
    try { var f = fmt(loc, c.ca, o); return a === b ? f.format(noon(a)) : f.formatRange(noon(a), noon(b)); } catch (e) { var A2 = enTxt(c, a, lv), B2 = enTxt(c, b, lv); return A2 === B2 ? A2 : A2 + " – " + B2; }
  }
  /* lv: how exact the tree date is (d day, m month, y year); never shown more exactly than that */
  var LV = { d: 0, m: 1, y: 2 };
  function spanTxt(c, lo, hi, lv) {
    if (lo === hi) return locTxt(c, lo, lo, "d");
    var pl = parts(c, lo), ph = parts(c, hi), pb = parts(c, lo - 1), pa = parts(c, hi + 1), fit = "d";
    if ((pb.m !== pl.m || pb.y !== pl.y) && (pa.m !== ph.m || pa.y !== ph.y)) fit = pb.y !== pl.y && pa.y !== ph.y ? "y" : "m";
    return locTxt(c, lo, hi, LV[lv || "d"] > LV[fit] ? lv : fit);
  }
  /* a tree date as a span of days: { lo, hi, w } where w is "about", "before" or "after" */
  function span(s) {
    s = String(s || "").trim(); if (!s) return null;
    var Q = F.dQual ? F.dQual(s) : { q: "", a: s }, A, B;
    if (Q.q === "bet") { A = span(Q.a); B = span(Q.b); return A && B ? { lo: A.lo, hi: B.hi, lv: LV[A.lv] < LV[B.lv] ? A.lv : B.lv } : null; }
    if (Q.q === "abt" || Q.q === "bef" || Q.q === "aft") { A = span(Q.a); if (A) A.w = { abt: "about", bef: "before", aft: "after" }[Q.q]; return A; }
    if (Q.q === "dec") return { lo: dnOf(Q.y0, 0, 1), hi: dnOf(Q.y1, 11, 31), lv: "y" };
    if (Q.q === "sea") { var y = +Q.a, m0 = { spring: 2, summer: 5, autumn: 8, fall: 8, winter: 11 }[Q.s]; return { lo: dnOf(y, m0, 1), hi: dnOf(y, m0 + 3, 0), lv: "m" }; }
    var D = F.dParts(s); if (!D || !D.y || D.y < 100) return null;
    if (D.m == null) return { lo: dnOf(D.y, 0, 1), hi: dnOf(D.y, 11, 31), lv: "y" };
    if (!D.d) return { lo: dnOf(D.y, D.m, 1), hi: dnOf(D.y, D.m + 1, 0), lv: "m" };
    return { lo: dnOf(D.y, D.m, D.d), hi: dnOf(D.y, D.m, D.d), lv: "d" };
  }
  function conv(c, s) { var S = span(s); if (!S) return null; try { if (S.w) { var pt = S.w === "about" ? Math.round((S.lo + S.hi) / 2) : S.w === "before" ? S.lo : S.hi; return { w: S.w, t: locTxt(c, pt, pt, S.lv) }; }
    return { w: "", t: spanTxt(c, S.lo, S.hi, S.lv) }; } catch (e) { return null; } }

  /* ---------- a date typed in another calendar ---------- */
  function norm(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9؀-ۿ֐-׿ऀ-ॿሀ-፿]/g, ""); }
  var ALIAS = {
    hijri: [["muharram", "muharam"], ["safar"], ["rabiulawwal", "rabialawwal", "rabiialawwal", "rabi1", "rabii", "rabiulawal", "rabiawal", "rabialawal"], ["rabiulthani", "rabiathani", "rabialthani", "rabiusthani", "rabi2", "rabiii", "rabiulakhir", "rabialakhir", "rabiussani"], ["jumadaalula", "jumadaalawwal", "jumadi1", "jumadai", "jumadalula", "jamadiulawwal", "jumadaulawwal", "jamadilawal"], ["jumadaalakhirah", "jumadaalthani", "jumadi2", "jumadaii", "jumadaalakhira", "jamadiussani", "jamadiulakhir", "jamadisani", "jumadalakhira"], ["rajab"], ["shaban", "shaaban", "shaban"], ["ramadan", "ramazan", "ramadhan"], ["shawwal", "shawal"], ["dhualqadah", "dhulqadah", "dhulqadah", "zulqadah", "zilqad", "dhulqida", "dhualqidah", "zeeqad", "zilqada"], ["dhualhijjah", "dhulhijjah", "zulhijjah", "zilhaj", "dhulhijja", "zilhijja", "zilhajj"]],
    hebrew: [["tishrei", "tishri"], ["cheshvan", "heshvan", "marcheshvan", "chesvan"], ["kislev"], ["tevet", "teves"], ["shevat", "shvat"], ["adar1", "adari", "adarrishon"], ["adar2", "adarii", "adarsheni", "veadar"], ["adar"], ["nisan"], ["iyar", "iyyar"], ["sivan"], ["tammuz", "tamuz"], ["av", "menachemav"], ["elul"]],
    persian: [["farvardin"], ["ordibehesht"], ["khordad"], ["tir"], ["mordad", "amordad"], ["shahrivar"], ["mehr"], ["aban"], ["azar", "adhar"], ["dey", "dei"], ["bahman"], ["esfand", "esfand"]],
    vikram: [["baisakh", "baishakh", "vaisakh", "vaishakh"], ["jestha", "jeth", "jyeshtha"], ["asar", "asadh", "ashadh", "ashar"], ["shrawan", "saun", "sawan", "shravan"], ["bhadra", "bhadau", "bhadrapad"], ["asoj", "ashwin", "aswin"], ["kartik", "kartika"], ["mangsir", "mangshir", "margashirsha"], ["poush", "pus", "paush"], ["magh", "magha"], ["falgun", "phalgun"], ["chaitra", "chait", "chaitr"]]
  };
  var ERAS = [[/^(a\.?h\.?|h|هـ|ه|ہجری|hijri)$/i, "hijri"], [/^(a\.?m\.?|hebrew|תשפ)$/i, "hebrew"], [/^(s\.?h\.?|a\.?p\.?|h\.?s\.?|ش|solar hijri|persian)$/i, "persian"], [/^(v\.?s\.?|b\.?s\.?|वि\.?\s?सं\.?|vikram samvat|bikram sambat)$/i, "vikram"], [/^(e\.?c\.?|e\.?e\.?|ethiopian)$/i, "ethiopic"], [/^(b\.?e\.?|buddhist)$/i, "buddhist"]];
  var HEBN = ["tishri", "heshvan", "kislev", "tevet", "shevat", "adari", "adarii", "adar", "nisan", "iyar", "sivan", "tamuz", "av", "elul"];
  function monthIdx(c, y, w) {
    var ms = monthsOf(c, y), n = norm(w); if (!n) return -1;
    for (var i = 0; i < ms.length; i++) if (norm(ms[i].n) === n || norm(monthName(c, y, i, lang())) === n) return i;
    var al = ALIAS[c.k];
    if (al) for (var j = 0; j < al.length; j++) if (al[j].indexOf(n) >= 0) {
      if (c.k === "hebrew") {
        var names = ms.map(function (m) { return norm(m.n); }), t = HEBN[j];
        if (names.indexOf(t) < 0) t = t === "adari" || t === "adarii" ? "adar" : t === "adar" ? "adari" : t;
        return names.indexOf(t);
      }
      if (c.k === "vikram") { for (var v = 0; v < ms.length; v++) if (parts(c, ms[v].s).mi === j) return v; return -1; }
      return j < ms.length ? j : -1;
    }
    for (var k = 0; k < ms.length; k++) if (n.length >= 3 && norm(ms[k].n).indexOf(n) === 0) return k;
    return -1;
  }
  /* "15 Shaban 1340 AH", "Shaban 15, 1340 AH", "Ramadan 1340 AH", "1340 AH", with about / before / after in front */
  function parseCal(t) {
    t = String(t || "").trim().replace(/\s+/g, " "); var w = "", m;
    if ((m = t.match(/^(about|abt\.?|c\.|circa|around|before|bef\.?|after|aft\.?) (.+)$/i))) { w = /^(be)/i.test(m[1]) ? "bef" : /^(af)/i.test(m[1]) ? "aft" : "abt"; t = m[2]; }
    m = t.match(/^(.*?)[ ,]*(\d{1,4})\s*([^\d\s][^\d]*)$/); if (!m) return null;
    var era = m[3].trim(), c = null; ERAS.forEach(function (e) { if (!c && e[0].test(era)) c = BY[e[1]]; }); if (!c) return null;
    var y = +m[2], rest = m[1].replace(/,/g, " ").trim(), d = 0, mw = "";
    var a = rest.match(/^(\d{1,2}) (.+)$/), b = rest.match(/^(.+?) (\d{1,2})$/);
    if (a) { d = +a[1]; mw = a[2]; } else if (b) { mw = b[1]; d = +b[2]; } else mw = rest;
    var lo, hi;
    if (mw) { var i = monthIdx(c, y, mw); if (i < 0) return null; var M = monthsOf(c, y)[i]; if (d) { if (d > M.len) return null; lo = hi = M.s + d - 1; } else { lo = M.s; hi = M.s + M.len - 1; } }
    else { var ms = monthsOf(c, y); if (!ms.length) return null; lo = ms[0].s; hi = ms[ms.length - 1].s + ms[ms.length - 1].len - 1; }
    return { c: c, txt: fromSpan(lo, hi, w, !!d, !!mw) };
  }
  /* a span of days as a tree date */
  function fromSpan(lo, hi, w, hasDay, hasMonth) {
    if (w === "bef") return "Before " + gTxt(lo);
    if (w === "aft") return "After " + gTxt(hi);
    if (w === "abt") { var mid = gOf(Math.round((lo + hi) / 2)); return "About " + (hasDay ? gTxt(lo) : hasMonth ? MN[mid.m] + " " + mid.y : String(mid.y)); }
    return lo === hi ? gTxt(lo) : "Between " + gTxt(lo) + " and " + gTxt(hi);
  }

  /* ---------- GEDCOM dates in the Hebrew or Julian calendar ---------- */
  var GHEB = { TSH: "tishri", CSH: "heshvan", KSL: "kislev", TVT: "tevet", SHV: "shevat", ADR: "adar", ADS: "adarii", NSN: "nisan", IYR: "iyar", SVN: "sivan", TMZ: "tamuz", AAV: "av", ELL: "elul" };
  var GMON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
  function julDn(y, m, d) { var a = Math.floor((14 - (m + 1)) / 12), yy = y + 4800 - a, mm = m + 1 + 12 * a - 3; return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - 32083 - 2440588; }
  function fromGed(t) {
    var m = String(t || "").trim().match(/^(ABT|EST|CAL|BEF|AFT)?\.? ?(?:@#D(HEBREW|JULIAN)@|(HEBREW|JULIAN)) (?:(\d{1,2}) )?(?:([A-Z]{3}) )?(\d{1,4})$/i); if (!m) return null;
    var w = { ABT: "abt", EST: "abt", CAL: "abt", BEF: "bef", AFT: "aft" }[(m[1] || "").toUpperCase()] || "", cal = (m[2] || m[3]).toUpperCase(), d = +m[4] || 0, mon = (m[5] || "").toUpperCase(), y = +m[6], lo, hi;
    try {
      if (cal === "JULIAN") {
        if (mon && !(mon in GMON)) return null;
        if (mon) { var mi = GMON[mon]; if (d) lo = hi = julDn(y, mi, d); else { lo = julDn(y, mi, 1); hi = julDn(mi === 11 ? y + 1 : y, (mi + 1) % 12, 1) - 1; } } else { lo = julDn(y, 0, 1); hi = julDn(y + 1, 0, 1) - 1; }
      } else {
        var c = BY.hebrew, ms = monthsOf(c, y); if (!ms.length) return null;
        if (mon) {
          var want = GHEB[mon]; if (!want) return null;
          var names = ms.map(function (x) { return norm(x.n); }); if (want === "adar" && names.indexOf("adari") >= 0) want = "adari";
          var i = names.indexOf(want); if (i < 0) return null; var M = ms[i];
          if (d) lo = hi = M.s + d - 1; else { lo = M.s; hi = M.s + M.len - 1; }
        } else { lo = ms[0].s; hi = ms[ms.length - 1].s + ms[ms.length - 1].len - 1; }
      }
    } catch (e) { return null; }
    return fromSpan(lo, hi, w, !!d, !!mon);
  }
  window.__frCal = { fromGed: fromGed, parse: parseCal, conv: conv, span: span, cals: CALS, picked: picked };

  /* ---------- styles ---------- */
  var css = document.createElement("style"); css.setAttribute("data-keep", "");
  css.textContent = [
    ".dcal{margin:-4px 0 10px;font:12.5px/1.45 Inter,sans-serif;color:var(--mute);display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}",
    ".dcal .dcl b,.dcal-in b{font-weight:600;color:var(--ink);opacity:.8;margin-inline-end:4px}",
    ".dcal .dcm{border:0;background:none;padding:2px 0;color:var(--fern);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px;text-decoration-color:color-mix(in srgb,var(--fern) 45%,transparent)}",
    ".dcal .dcm:hover{text-decoration-color:currentColor}",
    ".dcal-in{display:block;margin-top:2px;font:12.5px/1.45 Inter,sans-serif;color:var(--mute)}",
    "#dhF .dh-row{display:grid;grid-template-columns:76px 1fr 96px;gap:8px}",
    "#dhF .dh-row label{margin-top:0}",
    "#dhF .dh-and{font:12.5px Inter,sans-serif;color:var(--mute);margin:8px 0 4px}",
    "#dhF .dh-out{margin:14px 0 4px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:color-mix(in srgb,var(--fern) 6%,transparent);font:13.5px/1.5 Inter,sans-serif}",
    "#dhF .dh-out>b{font-family:'Source Serif 4',Georgia,serif;font-size:15px}",
    "#dhF .dh-out small{display:flex;flex-wrap:wrap;gap:2px 10px}",
    "#dhF .dh-out .dcl b{font-weight:600;margin-inline-end:4px}",
    "#dhF .dh-out small{color:var(--mute);margin-top:2px}",
    "#dhF [hidden]{display:none!important}",
    ".fr-calset .stp small{display:block}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- Settings > General ---------- */
  function mountSettings() {
    var gen = document.getElementById("setp-gen"); if (!gen || gen.querySelector(".fr-calset")) return;
    var sec = document.createElement("section"); sec.className = "fr-calset";
    var on = picked();
    sec.innerHTML = '<div style="font-size:12.5px;color:var(--mute);margin:18px 0 4px">Dates in other calendars</div>'
      + '<p style="margin:0 0 6px;font-size:12.5px;color:var(--mute)">Shown beside each date in the details pane. You can also type a date in any of these calendars.</p>'
      + CALS.map(function (c) {
        return '<label class="stp" style="cursor:pointer"><div>' + esc(c.nm) + (c.note ? "<small>" + esc(c.note) + "</small>" : "") + '</div><input type="checkbox" data-calk="' + c.k + '"' + (on.indexOf(c.k) >= 0 ? " checked" : "") + ' style="width:20px;height:20px;accent-color:var(--fern);cursor:pointer"></label>';
      }).join("");
    gen.insertBefore(sec, gen.firstElementChild ? gen.firstElementChild.nextSibling : null);
    sec.addEventListener("change", function (e) {
      var b = e.target.closest("[data-calk]"); if (!b) return;
      var a = picked().filter(function (k) { return k !== b.dataset.calk; }); if (b.checked) a.push(b.dataset.calk);
      a.sort(function (x, y) { return CALS.indexOf(BY[x]) - CALS.indexOf(BY[y]); }); setPicked(a); deco(true);
    });
    if (window.__i18n) window.__i18n.scan(sec);
  }

  /* ---------- details pane ---------- */
  var FIELDS = /^(b|dd|bd|md_.+|xd_.+)$/;
  function fieldLabel(n) { return n === "b" ? "Birth date" : n === "dd" ? "Death date" : n === "bd" ? "Burial date" : /^md_/.test(n) ? "Marriage date" : "Separation date"; }
  function holder(pid, n) { /* where the "written in" calendar of this field is kept */
    var p = F.P.get(pid); if (!p) return null;
    var m = n.match(/^(md|xd)_(.+)$/); if (!m) return { o: p, k: n };
    var f = F.famOf(pid, m[2]); return f ? { o: f, k: m[1] } : null;
  }
  function calsFor(h) { var a = picked().slice(), r = h && h.o.cal && h.o.cal[h.k]; if (r && BY[r]) { a = a.filter(function (k) { return k !== r; }); a.unshift(r); } return a; }
  function lineHTML(val, ks) {
    return ks.map(function (k) { var c = BY[k], x = conv(c, val); return x ? '<span class="dcl"><b>' + esc(c.sh) + "</b>" + (x.w ? "<span>" + x.w + "</span> " : "") + '<span data-i18n-skip>' + esc(x.t) + "</span></span>" : ""; }).join("");
  }
  var busy = false;
  function deco(force) {
    var body = document.getElementById("dbody"); if (!body) return;
    busy = true;
    try {
      var pid = body.dataset.pid;
      body.querySelectorAll("form.ed input[type=text]").forEach(function (inp) {
        if (!FIELDS.test(inp.name || "")) return;
        var lab = inp.closest("label") || inp; var box = lab.nextElementSibling;
        if (!box || !box.classList.contains("dcal") || box.dataset.for !== inp.name) { box = document.createElement("div"); box.className = "dcal"; box.dataset.for = inp.name; lab.parentNode.insertBefore(box, lab.nextSibling); }
        var h = holder(pid, inp.name), ro = inp.readOnly || inp.disabled;
        var html = lineHTML(inp.value, calsFor(h)) + (ro ? "" : '<button type="button" class="dcm" data-dcm="' + esc(inp.name) + '">More ways to enter this date</button>');
        if (force || box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; if (window.__i18n) window.__i18n.scan(box); }
      });
      /* view-only details: dates in the facts list */
      body.querySelectorAll("dl.facts dt").forEach(function (dt) {
        var en = window.__i18n ? window.__i18n.src(dt.firstChild) : dt.textContent, k = { Born: "b", Died: "dd", "Burial date": "bd" }[String(en).trim()]; if (!k) return;
        var dd = dt.nextElementSibling; if (!dd || dd.querySelector(".empty")) return;
        var p = F.P.get(pid), val = p && p[k]; if (!val) return;
        var html = lineHTML(val, calsFor({ o: p, k: k })), box = dd.querySelector(".dcal-in");
        if (!html) { if (box) box.remove(); return; }
        if (!box) { box = document.createElement("span"); box.className = "dcal-in"; dd.appendChild(box); }
        if (force || box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; if (window.__i18n) window.__i18n.scan(box); }
      });
    } finally { setTimeout(function () { busy = false; }, 0); }
  }
  var raf = 0;
  function soon() { if (busy || raf) return; raf = requestAnimationFrame(function () { raf = 0; deco(); }); }
  function watch() {
    var body = document.getElementById("dbody"); if (!body) return;
    new MutationObserver(soon).observe(body, { childList: true, subtree: true });
    deco();
  }

  /* typing a date in another calendar: change it before the page reads the box */
  function setHint(pid, n, ck) {
    var h = holder(pid, n); if (!h) return;
    if (ck) { h.o.cal = h.o.cal || {}; h.o.cal[h.k] = ck; } else if (h.o.cal) { delete h.o.cal[h.k]; if (!Object.keys(h.o.cal).length) delete h.o.cal; }
  }
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el || !el.matches || !el.matches("form.ed input[type=text]") || !FIELDS.test(el.name || "")) return;
    var pid = document.getElementById("dbody") && document.getElementById("dbody").dataset.pid, form = el.closest("form");
    if (el.dataset.dhSet) { delete el.dataset.dhSet; return; }
    var r = null; try { r = parseCal(el.value); } catch (x) {}
    if (form && form.dataset.auto && pid) setHint(pid, el.name, r ? r.c.k : "");
    if (r) { el.value = r.txt; F.toast("Changed to " + r.txt); }
  }, true);
  document.addEventListener("change", function (e) { if (e.target && e.target.matches && e.target.matches("form.ed input[type=text]") && FIELDS.test(e.target.name || "")) deco(); });

  /* ---------- "More ways to enter this date" ---------- */
  var dh = null;
  function opt(v, t, sel) { return '<option value="' + esc(v) + '"' + (sel ? " selected" : "") + ">" + esc(t) + "</option>"; }
  function monthOpts(ck, y, keep) {
    var names;
    if (ck === "greg") names = MN.slice(); else { var c = BY[ck], yy = +y || parts(c, Math.floor(Date.now() / DAY)).y; names = monthsOf(c, yy).map(function (m, i) { return monthName(c, yy, i, lang()); }); }
    return opt("", "Month (optional)", keep === "") + names.map(function (n, i) { return opt(String(i), n, String(i) === String(keep)); }).join("");
  }
  function openHelper(inp) {
    var pid = document.getElementById("dbody").dataset.pid, h = holder(pid, inp.name), cur = h && h.o.cal && h.o.cal[h.k];
    dh = { inp: inp, pid: pid };
    var ck = cur && BY[cur] ? cur : "greg";
    F.openG("<h2>Enter a date</h2><p><b>" + esc(fieldLabel(inp.name)) + "</b><br><span>It is kept as a regular date, and shown in the calendar you pick as well.</span></p>"
      + "<form class='ed' id='dhF' data-own='1' novalidate>"
      + "<label>Calendar<select name='cal'>" + opt("greg", "Regular (Gregorian)", ck === "greg") + CALS.map(function (c) { return opt(c.k, c.nm, c.k === ck); }).join("") + "</select></label>"
      + "<label>How sure are you?<select name='q'>" + [["", "I know the date"], ["abt", "About"], ["bef", "Before"], ["aft", "After"], ["bet", "Between two dates"], ["sea", "A season"], ["dec", "A decade"]].map(function (o) { return opt(o[0], o[1], !o[0]); }).join("") + "</select></label>"
      + "<div data-r='a'><div class='dh-row'><label>Day<input type='text' name='d1' inputmode='numeric' autocomplete='off' placeholder='–'></label><label>Month<select name='m1'></select></label><label>Year<input type='text' name='y1' inputmode='numeric' autocomplete='off'></label></div></div>"
      + "<div data-r='b' hidden><div class='dh-and'>and</div><div class='dh-row'><label>Day<input type='text' name='d2' inputmode='numeric' autocomplete='off' placeholder='–'></label><label>Month<select name='m2'></select></label><label>Year<input type='text' name='y2' inputmode='numeric' autocomplete='off'></label></div></div>"
      + "<div data-r='sea' hidden><div class='dh-row' style='grid-template-columns:1fr 96px'><label>Season<select name='s'>" + [["Spring", "Spring"], ["Summer", "Summer"], ["Autumn", "Autumn"], ["Winter", "Winter"]].map(function (o) { return opt(o[0], o[1]); }).join("") + "</select></label><label>Year<input type='text' name='ys' inputmode='numeric' autocomplete='off'></label></div></div>"
      + "<div data-r='dec' hidden><div class='dh-row' style='grid-template-columns:1fr 96px'><label>Part of the decade<select name='e'>" + [["", "The whole decade"], ["Early", "Early"], ["Mid", "Middle"], ["Late", "Late"]].map(function (o) { return opt(o[0], o[1]); }).join("") + "</select></label><label>Decade<input type='text' name='yd' inputmode='numeric' autocomplete='off' placeholder='1950'></label></div></div>"
      + "<div class='dh-out' id='dhOut' aria-live='polite'></div>"
      + "<div class='err' id='dhErr'></div>"
      + "<div class='acts'><button class='btn pri' type='submit'>Use this date</button><button class='btn' type='button' data-dhx='1'>Cancel</button></div></form>");
    var f = document.getElementById("dhF");
    /* start from what is in the box now */
    var S = span(inp.value), Q = F.dQual(inp.value || "");
    if (Q.q === "sea") { f.q.value = "sea"; f.s.value = Q.s === "fall" ? "Autumn" : Q.s.charAt(0).toUpperCase() + Q.s.slice(1); f.ys.value = Q.a; }
    else if (Q.q === "dec") { f.q.value = "dec"; f.e.value = Q.e ? Q.e.charAt(0).toUpperCase() + Q.e.slice(1) : ""; f.yd.value = Q.a; }
    else if (S) {
      f.q.value = Q.q || "";
      var fill = function (dn, i, lv) {
        if (ck === "greg") { var g = gOf(dn); f["y" + i].value = g.y; if (lv !== "y") f["m" + i].dataset.keep = g.m; if (lv === "d") f["d" + i].value = g.d; }
        else { var c = BY[ck], p = parts(c, dn); f["y" + i].value = p.y; if (lv !== "y") { var ms = monthsOf(c, p.y); for (var j = 0; j < ms.length; j++) if (dn >= ms[j].s && dn < ms[j].s + ms[j].len) f["m" + i].dataset.keep = j; } if (lv === "d") f["d" + i].value = p.d; }
      };
      var lvOf = function (lo, hi) { if (lo === hi) return "d"; if (ck === "greg") { var a = gOf(lo), b = gOf(hi); return a.d === 1 && gOf(hi + 1).d === 1 ? (a.m === 0 && b.m === 11 ? "y" : "m") : "d"; } var c = BY[ck], pl = parts(c, lo), ph = parts(c, hi), pb = parts(c, lo - 1), pa = parts(c, hi + 1); if ((pb.m !== pl.m || pb.y !== pl.y) && (pa.m !== ph.m || pa.y !== ph.y)) return pb.y !== pl.y && pa.y !== ph.y ? "y" : "m"; return "d"; };
      if (Q.q === "bet") { var A = span(Q.a), B = span(Q.b); if (A && B) { fill(A.lo, 1, lvOf(A.lo, A.hi)); fill(B.lo, 2, lvOf(B.lo, B.hi)); } }
      else if (ck !== "greg" && !Q.q && S.lo !== S.hi) { var lv = lvOf(S.lo, S.hi); if (lv === "d") { f.q.value = "bet"; fill(S.lo, 1, "d"); fill(S.hi, 2, "d"); } else fill(S.lo, 1, lv); }
      else fill(S.lo, 1, lvOf(S.lo, S.hi));
    }
    refresh(true);
    f.addEventListener("input", function () { refresh(false); });
    f.addEventListener("change", function (e) { refresh(e.target.name === "cal" || /^y[12]$/.test(e.target.name)); });
    f.addEventListener("submit", function (e) { e.preventDefault(); apply(); });
    f.addEventListener("click", function (e) { if (e.target.closest("[data-dhx]")) F.closeG(); });
    setTimeout(function () { var y = f.querySelector("[name=y1]"); if (y && !f.querySelector("[data-r=a]").hidden) y.focus(); }, 30);
  }
  function refresh(rebuild) {
    var f = document.getElementById("dhF"); if (!f) return;
    var ck = f.cal.value, q = f.q.value;
    /* seasons and decades are regular-calendar ideas */
    ["sea", "dec"].forEach(function (k) { var o = f.q.querySelector("option[value=" + k + "]"); o.disabled = ck !== "greg"; });
    if (ck !== "greg" && (q === "sea" || q === "dec")) { f.q.value = q = ""; }
    f.querySelector("[data-r=a]").hidden = q === "sea" || q === "dec";
    f.querySelector("[data-r=b]").hidden = q !== "bet";
    f.querySelector("[data-r=sea]").hidden = q !== "sea";
    f.querySelector("[data-r=dec]").hidden = q !== "dec";
    if (rebuild) ["1", "2"].forEach(function (i) { var sl = f["m" + i], keep = sl.dataset.keep != null ? sl.dataset.keep : sl.value; delete sl.dataset.keep; sl.innerHTML = monthOpts(ck, f["y" + i].value, keep); if (window.__i18n && ck === "greg") window.__i18n.scan(sl); });
    var r = result(f), out = document.getElementById("dhOut");
    document.getElementById("dhErr").textContent = "";
    if (!r) { out.innerHTML = "<span>Fill in the year to see the date.</span>"; }
    else if (r.err) { out.innerHTML = "<span>" + esc(r.err) + "</span>"; }
    else {
      var ks = ck !== "greg" ? [ck] : picked(), more = lineHTML(r.txt, ks);
      out.innerHTML = "<span>Saved as</span> <b data-i18n-skip>" + esc(r.txt) + "</b>" + (more ? "<small>" + more + "</small>" : "");
    }
    if (window.__i18n) window.__i18n.scan(out);
  }
  function num(v) { v = String(v || "").trim().replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 1776; }); return /^\d+$/.test(v) ? +v : NaN; }
  /* one date from the form as a span of days: { lo, hi, day, month } */
  function one(f, i, ck) {
    var y = num(f["y" + i].value), mv = f["m" + i].value, d = num(f["d" + i].value); if (!(y > 0)) return null;
    if (ck === "greg") {
      if (y < 100 || y > 2200) return { err: "Type the whole year, for example 1950." };
      if (mv === "") return { lo: dnOf(y, 0, 1), hi: dnOf(y, 11, 31), g: String(y) };
      var m = +mv; if (d > 0) { if (d > new Date(Date.UTC(y, m + 1, 0)).getUTCDate()) return { err: "That month doesn't have that many days." }; return { lo: dnOf(y, m, d), hi: dnOf(y, m, d), g: d + " " + MN[m] + " " + y }; }
      return { lo: dnOf(y, m, 1), hi: dnOf(y, m + 1, 0), g: MN[m] + " " + y };
    }
    var c = BY[ck], ms = monthsOf(c, y); if (!ms.length) return { err: "That year can't be worked out." };
    if (mv === "") return { lo: ms[0].s, hi: ms[ms.length - 1].s + ms[ms.length - 1].len - 1 };
    var M = ms[+mv]; if (!M) return null;
    if (d > 0) { if (d > M.len) return { err: "That month has " + M.len + " days." }; return { lo: M.s + d - 1, hi: M.s + d - 1, day: 1, month: 1 }; }
    return { lo: M.s, hi: M.s + M.len - 1, month: 1 };
  }
  function result(f) {
    var ck = f.cal.value, q = f.q.value, n;
    if (q === "sea") { n = num(f.ys.value); return n > 99 ? { txt: f.s.value + " " + n } : null; }
    if (q === "dec") { n = num(f.yd.value); if (!(n > 99)) return null; n -= n % 10; return { txt: (f.e.value ? f.e.value + " " : "") + n + "s" }; }
    var A = one(f, 1, ck); if (!A || A.err) return A;
    if (q === "bet") {
      var B = one(f, 2, ck); if (!B || B.err) return B; if (B.hi < A.lo) return { err: "The second date should be the later one." };
      if (ck === "greg") return { txt: F.normDate("Between " + A.g + " and " + B.g) };
      return { txt: fromSpan(A.lo, B.hi, "", true, true) };
    }
    if (ck === "greg") return { txt: F.normDate((q ? { abt: "About ", bef: "Before ", aft: "After " }[q] : "") + A.g) };
    return { txt: fromSpan(A.lo, A.hi, q, !!A.day, !!A.month) };
  }
  function apply() {
    var f = document.getElementById("dhF"); if (!f || !dh) return;
    var r = result(f); if (!r || r.err) { document.getElementById("dhErr").textContent = r ? r.err : "Fill in the year first."; return; }
    var inp = dh.inp, ck = f.cal.value;
    if (!inp.isConnected) { var body = document.getElementById("dbody"); inp = body && body.querySelector('form.ed input[name="' + inp.name + '"]'); if (!inp) { F.closeG(); return; } }
    var form = inp.closest("form");
    if (form && form.dataset.auto) setHint(dh.pid, inp.name, ck === "greg" ? "" : ck);
    F.closeG();
    inp.value = r.txt; inp.dataset.dhSet = "1";
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    deco(true);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-dcm]"); if (!b) return;
    e.preventDefault();
    var box = b.closest(".dcal"), lab = box && box.previousElementSibling, inp = lab && (lab.matches("input") ? lab : lab.querySelector('input[name="' + b.dataset.dcm + '"]'));
    if (inp) openHelper(inp);
  });

  function start() { mountSettings(); watch(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("fr-lang", function () { fmts = {}; pc.clear(); mc = {}; deco(true); });
})();
