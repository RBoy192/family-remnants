/* Import from other family-tree sites, with a match check (loaded by siteTag in src/worker.js).
 *  - Reads GEDCOM from Ancestry, MyHeritage, Family Echo, FamilySearch, Gramps and others (UTF-8, UTF-16 or
 *    Windows-1252; also a .ged inside a .zip), Family Echo's own FamilyScript text file, Family Echo style
 *    spreadsheets (and most other CSV layouts), plus this archive's own spreadsheet and backup.
 *  - Match check: before "Add to this tree", every person in the file who looks like someone already here is
 *    listed with the likely matches. Nothing is joined unless it is picked there. Strong matches (same name and
 *    the same birth year or a matching relative) start picked; every other possibility starts as "Add as new".
 *  - Nothing is thrown away: photos and other media (OBJE: from a .zip that holds the files, or kept as links when the
 *    file only points at a web address), source citations (SOUR, mapped to the "where did this come from" sources in
 *    sources.js: p.src, with scans flagged sr:1), notes, life events and every residence come across too. Pictures are
 *    uploaded only when "Add to this tree" is pressed, within the account's storage space; matched people keep what
 *    they have and only gain what they lacked.
 * The page calls window.__frImp.read(file), .preview(data, name), .after() and .picks() from its import dialog.
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !document.getElementById("impF")) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

  /* ---------- reading the file: zip, text encodings ---------- */
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  async function inflate(data) {
    if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot open .zip files. Unzip it first and choose the .ged file inside.");
    var s = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  var MEDIA = {}; // files found next to the .ged inside a .zip: lower-case path (and "b:"+file name) -> { size, get() }
  function regMedia(b, files, main) {
    MEDIA = {};
    files.forEach(function (x) {
      if (x === main || /\/$/.test(x.name) || /__macosx\//i.test(x.name)) return;
      var ent = { size: x.usz, get: function () { var st = x.lo + 30 + u16(b, x.lo + 26) + u16(b, x.lo + 28), raw = b.subarray(st, st + x.csz); return x.meth === 0 ? Promise.resolve(raw) : x.meth === 8 ? inflate(raw) : Promise.reject(new Error("unsupported")); } };
      var low = x.name.toLowerCase().replace(/\\/g, "/"); MEDIA[low] = ent;
      var base = low.split("/").pop(); if (!MEDIA["b:" + base]) MEDIA["b:" + base] = ent;
    });
  }
  function findMedia(path) {
    var q = String(path || ""); try { q = decodeURIComponent(q); } catch (e) {}
    q = q.replace(/\\/g, "/").replace(/^file:\/*/i, "").replace(/^\.\//, "").toLowerCase();
    if (MEDIA[q]) return MEDIA[q];
    var keys = Object.keys(MEDIA).filter(function (k) { return k.slice(0, 2) !== "b:"; });
    for (var i = 0; i < keys.length; i++) if (keys[i].slice(-q.length - 1) === "/" + q || q.slice(-keys[i].length - 1) === "/" + keys[i]) return MEDIA[keys[i]];
    return MEDIA["b:" + q.split("/").pop()] || null;
  }
  async function unzip(b) {
    var e = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("That .zip file could not be opened.");
    var n = u16(b, e + 10), o = u32(b, e + 16), files = [];
    for (var k = 0; k < n && u32(b, o) === 0x02014b50; k++) {
      var meth = u16(b, o + 10), csz = u32(b, o + 20), fl = u16(b, o + 28), xl = u16(b, o + 30), cl = u16(b, o + 32), lo = u32(b, o + 42);
      var name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + fl));
      files.push({ name: name, meth: meth, csz: csz, lo: lo, usz: u32(b, o + 24) });
      o += 46 + fl + xl + cl;
    }
    var rank = function (f) { var x = f.name.toLowerCase(); return /__macosx\//.test(x) || /\/$/.test(x) ? 9 : /\.ged(com)?$/.test(x) ? 0 : /\.(csv|txt|json)$/.test(x) ? 1 : 5; };
    files.sort(function (a, c) { return rank(a) - rank(c); });
    var f = files[0];
    if (!f || rank(f) > 1) throw new Error("No GEDCOM (.ged) file was found inside that .zip.");
    regMedia(b, files, f);
    var start = f.lo + 30 + u16(b, f.lo + 26) + u16(b, f.lo + 28), raw = b.subarray(start, start + f.csz);
    return { name: f.name.split("/").pop(), bytes: f.meth === 0 ? raw : f.meth === 8 ? await inflate(raw) : null };
  }
  function decode(b) {
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b.subarray(2));
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b.subarray(2));
    if (b.length > 3 && b[1] === 0 && b[3] === 0 && b[0] !== 0) return new TextDecoder("utf-16le").decode(b);
    if (b.length > 3 && b[0] === 0 && b[2] === 0 && b[1] !== 0) return new TextDecoder("utf-16be").decode(b);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b).replace(/^﻿/, ""); }
    catch (e) { return new TextDecoder("windows-1252").decode(b); }
  }

  /* ---------- dates ---------- */
  function gedDate(s) {
    var t = String(s || "").trim().replace(/^\((.*)\)$/, "$1"); if (!t) return "";
    t = t.replace(/@#D[A-Z ]+@\s*/g, "").replace(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/gi, function (w) { return MN[MON.indexOf(w.toUpperCase())]; });
    var m = t.match(/^BET\s+(.+?)\s+AND\s+(.+)$/i); if (m) return "between " + m[1] + " and " + m[2];
    m = t.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/i); if (m) return "from " + m[1] + " to " + m[2];
    return t.replace(/^(ABT|EST|CAL|CA|CIRCA|C\.)\.?\s+/i, "about ").replace(/^BEF\.?\s+/i, "before ").replace(/^AFT\.?\s+/i, "after ").replace(/^(FROM|TO)\s+/i, function (w) { return w.trim().toLowerCase() + " "; }).replace(/^INT\s+/i, "");
  }
  function fsDate(s) { // FamilyScript: YYYYMMDD, zero parts unknown; ~ about, > before, < after, a-b between, B = BCE
    s = String(s || "").trim(); if (!s) return "";
    if (s.indexOf("-") > 0) { var r = s.split("-"); return "between " + fsDate(r[0]) + " and " + fsDate(r[1]); }
    var pre = s[0] === "~" ? "about " : s[0] === ">" ? "before " : s[0] === "<" ? "after " : "";
    if (pre) s = s.slice(1);
    var bce = s[0] === "B"; if (bce) s = s.slice(1);
    var m = s.match(/^(\d{4})(\d{2})?(\d{2})?$/); if (!m) return pre + s;
    var y = +m[1], mo = +(m[2] || 0), d = +(m[3] || 0);
    var out = (d && mo ? d + " " : "") + (mo ? MN[mo - 1] + " " : "") + (y || "");
    return (pre + out.trim() + (bce ? " BCE" : "")).trim();
  }
  var yearOf = function (p) { var m = String(p && p.b || "").match(/\d{4}/); return m ? m[0] : ""; };
  var dyearOf = function (p) { var m = String(p && p.dd || "").match(/\d{4}/); return m ? m[0] : ""; };

  /* ---------- GEDCOM (Ancestry, MyHeritage, Family Echo, FamilySearch, ...) ---------- */
  function gedTree(text) {
    var roots = [], stack = [];
    text.split(/\r\n|\r|\n/).forEach(function (raw) {
      var m = raw.match(/^\s*(\d+)\s+(@[^@]+@\s+)?(\w+)(?:\s(.*))?$/); if (!m) return;
      var lv = +m[1], node = { lv: lv, x: m[2] ? m[2].trim() : null, tag: m[3].toUpperCase(), v: m[4] || "", k: [] };
      while (stack.length && stack[stack.length - 1].lv >= lv) stack.pop();
      var par = stack[stack.length - 1];
      if (par && (node.tag === "CONT" || node.tag === "CONC")) { par.v += (node.tag === "CONT" ? "\n" : "") + node.v; return; }
      if (par) par.k.push(node); else if (lv === 0) roots.push(node);
      stack.push(node);
    });
    return roots;
  }
  var kid = function (n, t) { for (var i = 0; i < n.k.length; i++) if (n.k[i].tag === t) return n.k[i]; return null; };
  var kids = function (n, t) { return n.k.filter(function (c) { return c.tag === t; }); };
  var kv = function (n, path) { var c = n; for (var i = 0; i < path.length && c; i++) c = kid(c, path[i]); return c ? c.v.trim() : ""; };
  var relWord = function (v) { v = String(v || "").toLowerCase(); return /adopt/.test(v) ? "adopt" : /foster/.test(v) ? "foster" : /step/.test(v) ? "step" : ""; };
  function nameOf(n) {
    var v = n.v.trim(), giv = kv(n, ["GIVN"]), sur = kv(n, ["SURN"]);
    var s = v ? v.replace(/\//g, " ") : [giv, sur].join(" ");
    return s.replace(/\s+/g, " ").trim();
  }
  /* names from every culture: the family name's place (between slashes), and a name in another script
     (GEDCOM 7 TRAN, 5.5.1 ROMN or a second NAME) kept as the original-script name. Same rules as gedNameIn() in the tree page. */
  function script(t) {
    t = String(t || "");
    return /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(t) ? "Arab" : /[֐-׿]/.test(t) ? "Hebr" : /[ऀ-෿]/.test(t) ? "Ind" : /[฀-๿]/.test(t) ? "Thai" : /[ሀ-፿]/.test(t) ? "Ethi" : /[가-힯ᄀ-ᇿ]/.test(t) ? "Kore" : /[぀-ヿ]/.test(t) ? "Jpan" : /[一-鿿㐀-䶿]/.test(t) ? "Hani" : /[Ѐ-ӿ]/.test(t) ? "Cyrl" : /[Ͱ-Ͽ]/.test(t) ? "Grek" : "";
  }
  function nameMore(o, raw, tr) {
    var m = String(raw || "").match(/\/([^\/]*)\//), sur = m ? m[1].trim().replace(/\s+/g, " ") : "";
    if (sur && o.n) {
      var before = raw.slice(0, m.index).trim(), after = raw.slice(m.index + m[0].length).trim();
      if (!before && after) { o.nc = "ff"; if (/\s/.test(sur)) o.sn = sur; } else if (after || /\s/.test(sur)) o.sn = sur;
    }
    var t = String(tr || "").replace(/\//g, " ").replace(/\s+/g, " ").trim();
    if (!t || !o.n) return;
    if (script(o.n) && !script(t)) { o.os = o.n; o.n = t; delete o.sn; delete o.nc; }
    else if (script(t) && !o.os) o.os = t;
  }
  var ST = { photos: 0, links: 0, other: 0, srcs: 0, evs: 0, found: 0, bytes: 0, miss: 0 }; // what the last file carried, for the preview
  var EVT = { CHR: "Christening", BAPM: "Baptism", BARM: "Bar mitzvah", BASM: "Bat mitzvah", BLES: "Blessing", CHRA: "Adult christening", CONF: "Confirmation", FCOM: "First communion", ORDN: "Ordination",
    NATU: "Naturalisation", EMIG: "Emigration", IMMI: "Immigration", CENS: "Census", PROB: "Probate", WILL: "Will", GRAD: "Graduation", RETI: "Retirement", EDUC: "Education", RELI: "Religion",
    PROP: "Property", ADOP: "Adoption", CAST: "Caste", DSCR: "Description", TITL: "Title", NATI: "Nationality", EVEN: "Event", FACT: "Fact", RESI: "Lived at", OCCU: "Occupation", _MILT: "Military service", MILI: "Military service",
    ENGA: "Engagement", MARB: "Marriage banns", MARC: "Marriage contract", MARL: "Marriage licence", MARS: "Marriage settlement", DIV: "Divorce", DIVF: "Divorce filed", ANUL: "Annulment" };
  var IMG = /\.(jpe?g|png|gif|webp|bmp|jfif)$/i;
  function fromGed(text) {
    var roots = gedTree(text), notes = {}, ind = {}, people = [], fams = [];
    roots.forEach(function (r) { if (r.tag === "NOTE" && r.x) notes[r.x] = r.v.trim(); });
    var noteText = function (n) { var v = n.v.trim(); return /^@[^@]+@$/.test(v) ? notes[v] || "" : v; };
    var idOf = function (x) { return "G" + x.replace(/[^A-Za-z0-9]/g, ""); };
    var srcRec = {}, objRec = {}, repoRec = {}, stamp = Date.now().toString(36), nd = 0, ns0 = 0;
    roots.forEach(function (r) { if (r.x) { if (r.tag === "SOUR") srcRec[r.x] = r; else if (r.tag === "OBJE") objRec[r.x] = r; else if (r.tag === "REPO") repoRec[r.x] = r; } });
    var ptr = function (v) { return /^@[^@]+@$/.test(String(v || "").trim()); };
    /* OBJE (inline or a shared @O1@ record) -> documents. A local file is kept as _mf until "Add" uploads it from the .zip; a web address is kept as a link. */
    function mediaOf(n) {
      var o = ptr(n.v) ? objRec[n.v.trim()] : n; if (!o) return [];
      var out = [], title = kv(o, ["TITL"]), note = kids(o, "NOTE").map(noteText).filter(Boolean).join("\n\n");
      var files = kids(o, "FILE"); if (!files.length && o.v && !ptr(o.v)) files = [{ v: o.v, k: [] }];
      files.forEach(function (f) {
        var path = f.v.trim(); if (!path) return;
        var d = { id: "DI" + stamp + (++nd), t: (kv(f, ["TITL"]) || title || path.replace(/[?#].*$/, "").split(/[\\/]/).pop().replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[_]+/g, " ")).slice(0, 120) };
        if (note) d.x = note.slice(0, 1500);
        if (/^https?:\/\//i.test(path)) { d.u = path; ST.links++; }
        else { d._mf = path; var ent = findMedia(path); if (ent) { ST.found++; ST.bytes += ent.size || 0; } else ST.miss++; }
        if (/^y/i.test(kv(o, ["_PRIM"]) || kv(f, ["_PRIM"]))) d._pr = 1;
        out.push(d);
      });
      return out;
    }
    var addDocs = function (o, ns, sr) {
      var all = []; ns.forEach(function (n) { all = all.concat(mediaOf(n)); });
      if (sr) all.forEach(function (d) { d.sr = 1; });
      if (!all.length) return [];
      o.docs = (o.docs || []).concat(all.filter(function (d) { return !o.docs || !o.docs.some(function (e) { return (d._mf && e._mf === d._mf) || (d.u && e.u === d.u); }); }));
      return all;
    };
    var kindOf = function (t, ev) {
      t = String(t || "").toLowerCase();
      return /census/.test(t) ? "census" : /birth|natal/.test(t) || ev === "BIRT" ? "birth" : /marriage|banns/.test(t) || /^MARR|^MARB|^MARC|^MARL/.test(ev || "") ? "marriage" : /death|burial|obituar|probate/.test(t) && !/news/.test(t) || ev === "DEAT" || ev === "BURI" ? "death" :
        /bible/.test(t) ? "bible" : /news|obit|gazette|times|herald/.test(t) ? "news" : /letter|diary|journal/.test(t) ? "letter" : /photo|headstone|gravestone|cemetery/.test(t) ? "photo" : /churc|parish|baptis|christen|diocese|register/.test(t) || /^(CHR|BAPM|CONF)$/.test(ev || "") ? "church" :
        /interview|told by|family tree|oral/.test(t) ? "told" : /https?:|www\.|\.com|\.org|database|index|book|volume|vol\./.test(t) ? "web" : "other";
    };
    var repoName = function (n) {
      var r = kid(n, "REPO"); if (!r) return ""; var rec = ptr(r.v) ? repoRec[r.v.trim()] : r; return rec ? kv(rec, ["NAME"]) : "";
    };
    /* every SOUR under node n becomes a source on fact f (fl names it when f is "o") */
    function addCites(o, n, f, fl, ev) {
      kids(n, "SOUR").forEach(function (c) {
        var v = c.v.trim(), rec = ptr(v) ? srcRec[v] : null; if (ptr(v) && !rec) return;
        var title = (rec ? kv(rec, ["TITL"]) || kv(rec, ["ABBR"]) : v).replace(/\s+/g, " ").trim(), page = kv(c, ["PAGE"]), au = rec ? kv(rec, ["AUTH"]) : "", pu = rec ? kv(rec, ["PUBL"]) : "";
        var rp = repoName(rec || c) || (rec ? repoName(c) : ""), tx = kv(c, ["DATA", "TEXT"]) || kv(c, ["TEXT"]);
        var notes = kids(c, "NOTE").concat(rec ? kids(rec, "NOTE") : []).map(noteText).filter(Boolean);
        var s = { id: "SI" + stamp + (++ns0), f: f, k: kindOf(title + " " + page + " " + rp, ev), cf: ({ 3: "c", 2: "p", 1: "s", 0: "u" })[kv(c, ["QUAY"])] || "p" };
        if (f === "o") s.fl = (fl || "This person").slice(0, 60);
        var wh = [page, rp || pu || au].filter(Boolean).join(" · ");
        if (title) s.ti = title.slice(0, 120); if (wh) s.wh = wh.slice(0, 160);
        var nt = [title.length > 120 ? title : "", wh.length > 160 ? wh : "", tx, notes.join("\n\n"), au && rp !== au ? "Author: " + au : "", pu && rp !== pu && !wh ? "Published: " + pu : ""].filter(Boolean).join("\n\n");
        if (nt) s.nt = nt.slice(0, 1500);
        if (!s.ti && !s.wh && !s.nt) return;
        var ok = (o.src || []).some(function (x) { return x.f === s.f && x.fl === s.fl && x.ti === s.ti && x.wh === s.wh; }); if (ok || (o.src || []).length >= 40) return;
        var med = kids(c, "OBJE").concat(rec ? kids(rec, "OBJE") : []), got = addDocs(o, med, true);
        if (got.length) s.dk = got[0].id;
        (o.src = o.src || []).push(s); ST.srcs++;
      });
    }
    /* one line per life event: label, type or value, date, place, note */
    function evLine(n, tag) {
      var lab = EVT[tag] || tag, ty = kv(n, ["TYPE"]), val = tag === "EVEN" || tag === "FACT" || tag === "OCCU" || tag === "RELI" || tag === "NATI" || tag === "DSCR" || tag === "TITL" || tag === "EDUC" || tag === "PROP" ? n.v.trim() : "";
      if (/^y$/i.test(val)) val = "";
      var head = tag === "EVEN" || tag === "FACT" ? (ty || lab) : lab, bits = [];
      if (val && val !== head) bits.push(val); if (ty && tag !== "EVEN" && tag !== "FACT" && ty !== val) bits.push(ty);
      var d = gedDate(kv(n, ["DATE"])), pl = kv(n, ["PLAC"]) || kv(n, ["ADDR"]), ag = kv(n, ["AGNC"]), nt = kids(n, "NOTE").map(noteText).filter(Boolean).join(" ").replace(/\s+/g, " ");
      if (d) bits.push(d); if (pl) bits.push(pl.replace(/\s*\n\s*/g, ", ")); if (ag) bits.push(ag);
      if (nt) bits.push(nt.length > 300 ? nt.slice(0, 300) + "…" : nt);
      if (!bits.length) return "";
      return head + ": " + bits.join(", ");
    }
    var addEv = function (o, lines) { lines = lines.filter(Boolean); if (!lines.length) return; o._ev = (o._ev || []).concat(lines.filter(function (l) { return (o._ev || []).indexOf(l) < 0; })); };
    roots.forEach(function (r) {
      if (r.tag !== "INDI" || !r.x) return;
      var o = { id: idOf(r.x), n: "", s: "", sd: "" }, names = kids(r, "NAME"), ns = [];
      var main = names.find(function (n) { return !/married|aka|also|nick/i.test(kv(n, ["TYPE"])); }) || names[0];
      if (main) {
        o.n = nameOf(main);
        var npfx = kv(main, ["NPFX"]), nsfx = kv(main, ["NSFX"]), nick = kv(main, ["NICK"]);
        if (npfx) o.ti = npfx; if (nsfx) o.sx = nsfx; if (nick) o.k = nick;
        var patr = kv(main, ["_PATR"]); if (patr) o.pat = patr;
        var tr = kv(main, ["TRAN"]) || kv(main, ["ROMN"]) || "";
        names.forEach(function (n) { if (n !== main && !tr && script(nameOf(n)) !== script(o.n)) { tr = n.v; n._os = 1; } });
        nameMore(o, main.v.trim() || [kv(main, ["GIVN"]), "/" + kv(main, ["SURN"]) + "/"].join(" "), tr);
      }
      var nati = kv(r, ["NATI"]); if (nati) o.cl = nati;
      names.forEach(function (n) { if (n !== main && !n._os) { var t = nameOf(n); if (t && t !== o.n) ns.push(t); } });
      kids(r, "_MARNM").concat(kids(r, "_AKA")).forEach(function (n) { var t = n.v.replace(/\//g, " ").replace(/\s+/g, " ").trim(); if (t && t !== o.n) ns.push(t); });
      if (ns.length) o.ns = ns.filter(function (x, i) { return ns.indexOf(x) === i; }).join(", ");
      if (!o.k && kv(r, ["NICK"])) o.k = kv(r, ["NICK"]);
      if (!o.ti && kv(r, ["TITL"])) o.ti = kv(r, ["TITL"]);
      var sx = kv(r, ["SEX"]).toUpperCase(); o.s = sx[0] === "F" ? "F" : sx[0] === "M" ? "M" : "";
      var birt = kid(r, "BIRT"); if (birt) { var bd = gedDate(kv(birt, ["DATE"])), bpl = kv(birt, ["PLAC"]); if (bd) o.b = bd; if (bpl) o.pl = bpl; }
      if (!o.b) { var chr = kid(r, "CHR") || kid(r, "BAPM"); if (chr && kv(chr, ["DATE"])) o.b = "about " + gedDate(kv(chr, ["DATE"])).replace(/^about /, ""); if (chr && !o.pl && kv(chr, ["PLAC"])) o.pl = kv(chr, ["PLAC"]); }
      var deat = kid(r, "DEAT");
      if (deat && !/^n/i.test(deat.v.trim())) { o.d = 1; var dd = gedDate(kv(deat, ["DATE"])), dp = kv(deat, ["PLAC"]), cs = kv(deat, ["CAUS"]); if (dd) o.dd = dd; if (dp) o.dp = dp; if (cs) o.cd = cs; }
      var buri = kid(r, "BURI") || kid(r, "CREM"); if (buri) { o.d = 1; var bud = gedDate(kv(buri, ["DATE"])), bup = kv(buri, ["PLAC"]); if (bud) o.bd = bud; if (bup) o.bp = bup; }
      var occ = kids(r, "OCCU").map(function (n) { return n.v.trim(); }).filter(Boolean); if (occ.length) o.job = occ.join("; ");
      var resi = kids(r, "RESI").map(function (n) { return kv(n, ["PLAC"]) || kv(n, ["ADDR"]); }).filter(Boolean); if (resi.length) o.adr = resi[resi.length - 1];
      var em = kv(r, ["EMAIL"]) || kv(r, ["_EMAIL"]); if (em) o.em = em;
      var ph = kv(r, ["PHON"]); if (ph) o.ph = ph;
      var ws = kv(r, ["WWW"]) || kv(r, ["_URL"]); if (ws) o.ws = ws;
      var nt = kids(r, "NOTE").map(noteText).filter(Boolean); if (nt.length) o.nt = nt.join("\n\n");
      /* everything else the file knows: photos, sources, other events, every address */
      addDocs(o, kids(r, "OBJE"), false);
      if (main) addCites(o, main, "n");
      if (birt) addCites(o, birt, "b"); if (deat) addCites(o, deat, "dd"); if (buri) addCites(o, buri, "bd");
      var evs = [];
      r.k.forEach(function (c) {
        var tg = c.tag;
        if (/^(NAME|SEX|BIRT|DEAT|BURI|CREM|FAMC|FAMS|NOTE|OBJE|SOUR|CHAN|CREA|REFN|RIN|RFN|AFN|UID|_UID|_APID|SSN|PHON|EMAIL|_EMAIL|WWW|_URL|NICK|NCHI|NMR|ADDR|_MTTAG|_MILT_|ASSO|ALIA|ANCI|DESI|SUBM|_PRIM|_FREL|_MREL|_STAT|TITL|NATI)$/.test(tg)) return;
        if (tg === "OCCU" && !kv(c, ["DATE"]) && !kv(c, ["PLAC"])) { addCites(o, c, "o", "Occupation", tg); return; }
        if (EVT[tg]) {
          var ln = evLine(c, tg); if (ln) evs.push(ln);
          if (tg !== "OCCU" && tg !== "RESI") addCites(o, c, "o", EVT[tg] === "Event" || EVT[tg] === "Fact" ? (kv(c, ["TYPE"]) || EVT[tg]) : EVT[tg], tg); else addCites(o, c, "o", tg === "OCCU" ? "Occupation" : "Residence", tg);
        }
      });
      addEv(o, evs);
      addCites(o, r, "o", "This person");
      if (!o.n) o.u = 1;
      o._famc = {}; kids(r, "FAMC").forEach(function (c) { o._famc[c.v.trim()] = relWord(kv(c, ["PEDI"])); });
      people.push(o); ind[r.x] = o;
    });
    roots.forEach(function (r) {
      if (r.tag !== "FAM" || !r.x) return;
      var h = ind[kv(r, ["HUSB"])], w = ind[kv(r, ["WIFE"])], ps = [h, w].filter(Boolean);
      var ks = kids(r, "CHIL").map(function (c) { return { p: ind[c.v.trim()], fr: relWord(kv(c, ["_FREL"])), mr: relWord(kv(c, ["_MREL"])) }; }).filter(function (c) { return c.p; });
      ks.forEach(function (c) {
        var ped = c.p._famc[r.x] || "", fr = c.fr || ped, mr = c.mr || ped;
        if (h && (!c.p.f || (c.p._ft && !fr))) { c.p.f = h.id; if (fr) c.p.ft = fr; else delete c.p.ft; c.p._ft = !!fr; }
        if (w && (!c.p.m || (c.p._mt && !mr))) { c.p.m = w.id; if (mr) c.p.mt = mr; else delete c.p.mt; c.p._mt = !!mr; }
      });
      if (!ps.length) return;
      var marr0 = kid(r, "MARR"), fev = [];
      ps.forEach(function (q) { if (marr0) addCites(q, marr0, "mr", "", "MARR"); addCites(q, r, "mr", "", "MARR"); });
      addDocs(ps[0], kids(r, "OBJE").concat(marr0 ? kids(marr0, "OBJE") : []), false);
      r.k.forEach(function (c) {
        if (!EVT[c.tag] || /^(DIV|ANUL|OCCU|TITL|NATI)$/.test(c.tag)) return;
        var ln = evLine(c, c.tag); if (ln) fev.push(ln);
        ps.forEach(function (q) { addCites(q, c, "o", EVT[c.tag], c.tag); });
      });
      [kid(r, "DIV"), kid(r, "ANUL")].forEach(function (c) { if (c) ps.forEach(function (q) { addCites(q, c, "o", c.tag === "DIV" ? "Divorce" : "Annulment", c.tag); }); });
      kids(r, "NOTE").map(noteText).filter(Boolean).forEach(function (t) { fev.push("Family note: " + t.replace(/\s+/g, " ").slice(0, 400)); });
      ps.forEach(function (q) { addEv(q, fev); });
      var o = { p: ps.map(function (q) { return q.id; }), k: ks.map(function (c) { return c.p.id; }) };
      var marr = kid(r, "MARR"); if (marr) { var md = gedDate(kv(marr, ["DATE"])), mp = kv(marr, ["PLAC"]); if (md) o.md = md; if (mp) o.mp = mp; }
      var div = kid(r, "DIV"), an = kid(r, "ANUL"), en = kid(r, "ENGA"), stt = (kv(r, ["_STAT"]) || "").toLowerCase();
      if (div && /^n/i.test(div.v.trim())) div = null;
      var st = /divorc/.test(stt) ? "div" : /separ/.test(stt) ? "sep" : /widow/.test(stt) ? "wid" : /engag/.test(stt) ? "eng" : /partner|friend|unmarr|never/.test(stt) ? "par" : an ? "ann" : div ? "div" : en && !marr ? "eng" : "";
      var xd = div ? gedDate(kv(div, ["DATE"])) : an ? gedDate(kv(an, ["DATE"])) : ""; if (xd) o.xd = xd;
      if (st) { o.st = st; if (st === "sep" || st === "div" || st === "ann") o.x = 1; }
      fams.push(o);
    });
    people.forEach(function (p) {
      delete p._famc; delete p._ft; delete p._mt;
      if (p._ev) { p.evx = "Life events\n" + p._ev.map(function (l) { return "\u2022 " + l; }).join("\n"); ST.evs += p._ev.length; delete p._ev; }
      if (p.docs) { p.docs.sort(function (a, b) { return (b._pr ? 1 : 0) - (a._pr ? 1 : 0); }); p.docs.forEach(function (d) { delete d._pr; }); }
    });
    return finish(people, fams);
  }

  /* ---------- Family Echo's FamilyScript text file ---------- */
  function isFS(text) {
    var ls = text.split(/\r\n|\r|\n/).filter(function (l) { return l.trim(); }).slice(0, 60);
    var hits = ls.filter(function (l) { return /^i[A-Za-z0-9_]+\t/.test(l) || /^p[A-Za-z0-9_]+ [A-Za-z0-9_]+(\t|$)/.test(l); }).length;
    return hits >= 1 && hits >= ls.length * 0.5;
  }
  function fromFS(text) {
    var un = function (v) { return v.replace(/\\(\\|t|n)/g, function (m, c) { return c === "t" ? "\t" : c === "n" ? "\n" : "\\"; }); };
    var raw = {}, order = [], pairs = {}, cf = {};
    text.split(/\r\n|\r|\n/).forEach(function (l) {
      var parts = l.split("\t"), head = parts.shift();
      if (/^i[A-Za-z0-9_]+$/.test(head)) {
        var id = head.slice(1); if (!raw[id]) { raw[id] = {}; order.push(id); }
        parts.forEach(function (f) { if (f) raw[id][f[0]] = un(f.slice(1)); });
      } else if (/^p[A-Za-z0-9_]+ [A-Za-z0-9_]+$/.test(head)) {
        var ab = head.slice(1).split(" "), key = ab.slice().sort().join(" ");
        if (!pairs[key]) pairs[key] = { a: ab[0], b: ab[1], t: {} };
        parts.forEach(function (f) { if (f) pairs[key].t[f[0]] = un(f.slice(1)); });
        ab.forEach(function (x) { if (!raw[x]) { raw[x] = {}; order.push(x); } });
      } else if (/^f[1-9]$/.test(head)) {
        parts.forEach(function (f) { if (f && (f[0] === "l" || f[0] === "n")) cf[head[1]] = un(f.slice(1)); });
      }
    });
    var REL = { a: "adopt", s: "step", f: "foster" }, people = [], byId = {}, sid = function (x) { return "E" + x; };
    order.forEach(function (id) {
      var t = raw[id], o = { id: sid(id), s: t.g === "m" ? "M" : t.g === "f" ? "F" : "", sd: "" };
      var giv = (t.p != null && t.p !== "" ? t.p : t.n) || "", sur = (t.l != null && t.l !== "" ? t.l : t.q) || "";
      o.n = [giv, sur].join(" ").replace(/\s+/g, " ").trim(); if (!o.n) o.u = 1;
      if (t.q && t.l && t.q !== t.l) o.bs = t.q;
      if (t.n && t.p && t.n !== t.p) o.ns = [t.n, sur].join(" ").trim();
      var map = { N: "k", T: "ti", J: "sx", v: "pl", y: "dp", Z: "cd", U: "bp", j: "job", E: "co", I: "it", o: "nt", e: "em", w: "ws", a: "adr", R: "pt" };
      Object.keys(map).forEach(function (k) { if (t[k]) o[map[k]] = t[k]; });
      if (t.b) o.b = fsDate(t.b);
      if (t.F) o.bd = fsDate(t.F);
      if (t.z === "1") o.d = 1;
      if (t.d) { o.d = 1; o.dd = fsDate(t.d); }
      var ph = t.u || t.t || t.k; if (ph) o.ph = ph;
      var cx = {}; Object.keys(cf).forEach(function (n) { if (t[n]) cx[cf[n]] = t[n]; }); if (Object.keys(cx).length) o.cx = cx;
      o._m = t.m || ""; o._f = t.f || ""; o._v = REL[(t.V || "")[0]] || ""; o._s = t.s || "";
      people.push(o); byId[id] = o;
    });
    var fams = [], famBy = {}, fam = function (a, b) {
      var k = [a, b].filter(Boolean).sort().join("|"); if (!k) return null;
      if (!famBy[k]) { famBy[k] = { p: k.split("|"), k: [] }; fams.push(famBy[k]); }
      return famBy[k];
    };
    var friends = [];
    Object.keys(pairs).forEach(function (key) {
      var pr = pairs[key], a = byId[pr.a], b = byId[pr.b]; if (!a || !b) return;
      var g = (pr.t.g || "")[0] || "", e = pr.t.e || "";
      if (g === "f") { friends.push([a, b]); return; }
      var f = fam(a.id, b.id);
      if (pr.t.m) f.md = fsDate(pr.t.m); if (pr.t.w) f.mp = pr.t.w;
      var st = { m: "", e: "eng", r: "par", d: "div", s: "sep", a: "ann", n: "", c: "" }[g];
      if (st == null) st = "";
      if (!g && e === "1" && !(a._s === b.id.slice(1) || b._s === a.id.slice(1))) st = (pr.t.d ? "div" : "sep");
      var xd = pr.t.d || pr.t.a || pr.t.s; if (xd && (st === "div" || st === "ann" || st === "sep")) f.xd = fsDate(xd);
      if (st) { f.st = st; if (st === "sep" || st === "div" || st === "ann") f.x = 1; }
    });
    people.forEach(function (o) { if (o._s && byId[o._s]) fam(o.id, byId[o._s].id); });
    people.forEach(function (o) {
      var m = byId[o._m], f = byId[o._f];
      if (m) { o.m = m.id; if (o._v) o.mt = o._v; } if (f) { o.f = f.id; if (o._v) o.ft = o._v; }
      if (m || f) fam(f && f.id, m && m.id).k.push(o.id);
      delete o._m; delete o._f; delete o._v; delete o._s;
    });
    friends.forEach(function (ab) { (ab[0].fr = ab[0].fr || []).push(ab[1].id); (ab[1].fr = ab[1].fr || []).push(ab[0].id); });
    return finish(people, fams);
  }

  /* ---------- spreadsheets (Family Echo and most other layouts) ---------- */
  function parseCSV(text) {
    var first = text.split(/\r?\n/)[0] || "", sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim(); }); });
  }
  var COLS = {
    id: ["id", "person id", "individual id", "ref", "reference"],
    full: ["full name", "name", "display name"],
    giv: ["given names", "given name", "first name", "first names", "forenames", "forename", "given names now"],
    giv0: ["given names at birth"],
    sur: ["surname now", "surname", "last name", "family name"],
    sur0: ["surname at birth", "birth surname", "maiden name", "birth name"],
    k: ["nickname", "known as", "nick name"], ti: ["title", "prefix"], sx: ["suffix"],
    s: ["gender", "sex"],
    b: ["birth date", "date of birth", "born", "birthday", "dob"], pl: ["birth place", "place of birth", "birthplace"],
    dd: ["death date", "date of death", "died"], dp: ["death place", "place of death"], cd: ["cause of death"],
    bd: ["burial date"], bp: ["burial place"],
    dead: ["deceased", "dead", "passed away"], live: ["living", "alive"],
    m: ["mother id", "mother"], f: ["father id", "father"],
    sp: ["partner id", "partner ids", "spouse id", "spouse ids", "current partner id", "partner"],
    ex: ["ex-partner ids", "ex partner ids", "former partner ids", "separated from ids", "ex-partner id", "ex-partners"],
    job: ["profession", "occupation", "job"], co: ["company", "employer"], it: ["interests"],
    nt: ["notes", "bio notes", "bio", "note", "biography"],
    em: ["email", "e-mail"], ws: ["website"], ph: ["mobile", "mobile phone", "phone", "home phone", "telephone"], adr: ["address", "home address"]
  };
  function fromSheet(text) {
    var rows = parseCSV(text); if (rows.length < 2) throw new Error("That spreadsheet has no people in it.");
    var h = rows[0].map(function (x) { return x.trim().toLowerCase().replace(/\s+/g, " ").replace(/\s*\(.*\)$/, ""); });
    var col = {}; Object.keys(COLS).forEach(function (k) { for (var i = 0; i < COLS[k].length; i++) { var j = h.indexOf(COLS[k][i]); if (j >= 0) { col[k] = j; break; } } });
    if (col.full == null && col.giv == null && col.sur == null) throw new Error("The spreadsheet needs a Name column (or first name and surname columns).");
    var get = function (r, k) { return col[k] == null ? "" : String(r[col[k]] || "").trim(); };
    var people = [], ids = {}, byKey = {};
    rows.slice(1).forEach(function (r, n) {
      var id = get(r, "id").replace(/[^A-Za-z0-9_-]/g, "") || "R" + (n + 1); while (ids[id]) id += "x"; ids[id] = 1;
      var giv = get(r, "giv") || get(r, "giv0"), sur = get(r, "sur") || get(r, "sur0");
      var o = { id: "C" + id, n: get(r, "full") || [giv, sur].join(" ").replace(/\s+/g, " ").trim(), sd: "" };
      var sx = get(r, "s").toUpperCase(); o.s = sx[0] === "M" ? "M" : sx[0] === "F" ? "F" : "";
      if (!o.n) o.u = 1;
      var s0 = get(r, "sur0"); if (s0 && get(r, "sur") && s0 !== get(r, "sur")) o.bs = s0;
      ["k", "ti", "sx", "pl", "dp", "cd", "bp", "job", "co", "it", "nt", "em", "ws", "ph", "adr"].forEach(function (k) { var v = get(r, k); if (v) o[k] = v; });
      ["b", "dd", "bd"].forEach(function (k) { var v = get(r, k); if (v) o[k] = /^[~<>]?B?\d{8}$/.test(v) ? fsDate(v) : gedDate(v); });
      if (/^(y|yes|true|1|deceased|dead)/i.test(get(r, "dead")) || /^(n|no|false|0)$/i.test(get(r, "live")) || o.dd) o.d = 1;
      o._m = get(r, "m"); o._f = get(r, "f"); o._sp = get(r, "sp"); o._ex = get(r, "ex"); o._raw = id;
      people.push(o); byKey[id] = o; if (o.n && !byKey["n:" + o.n.toLowerCase()]) byKey["n:" + o.n.toLowerCase()] = o;
    });
    var look = function (v) { v = String(v || "").trim(); if (!v) return null; return byKey[v.replace(/[^A-Za-z0-9_-]/g, "")] || byKey["n:" + v.toLowerCase()] || null; };
    var fams = [], famBy = {}, fam = function (a, b) { var k = [a, b].filter(Boolean).sort().join("|"); if (!famBy[k]) { famBy[k] = { p: k.split("|"), k: [] }; fams.push(famBy[k]); } return famBy[k]; };
    people.forEach(function (o) {
      var m = look(o._m), f = look(o._f);
      if (m && m !== o) o.m = m.id; if (f && f !== o) o.f = f.id;
      if (o.m || o.f) fam(o.f, o.m).k.push(o.id);
      [[o._sp, 0], [o._ex, 1]].forEach(function (pr) { String(pr[0] || "").split(/[;,|]/).map(look).filter(function (q) { return q && q !== o; }).forEach(function (q) { var g = fam(o.id, q.id); if (pr[1]) { g.st = "sep"; g.x = 1; } }); });
    });
    people.forEach(function (o) { delete o._m; delete o._f; delete o._sp; delete o._ex; delete o._raw; });
    return finish(people, fams);
  }

  function finish(people, fams) {
    if (!people.length) throw new Error("No people found in that file.");
    var start = people.find(function (p) { return !p.u; }) || people[0];
    var sp = fams.find(function (f) { return f.p.indexOf(start.id) >= 0 && f.p.length > 1; });
    return { v: 1, people: people, fams: fams, start: start.id, wife: sp ? sp.p.find(function (x) { return x !== start.id; }) : "", title: start.n ? start.n + "'s family" : "Imported family" };
  }

  var srcName = "";
  async function read(file) {
    var b = new Uint8Array(await file.arrayBuffer()), name = file.name; MEDIA = {}; ST = { photos: 0, links: 0, other: 0, srcs: 0, evs: 0, found: 0, bytes: 0, miss: 0 };
    if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) { var z = await unzip(b); if (!z.bytes) throw new Error("That .zip file could not be opened."); b = z.bytes; name = z.name; }
    var text = decode(b); srcName = "";
    if (/^\s*[{[]/.test(text)) return JSON.parse(text);
    if (/^\s*0\s+HEAD/.test(text) || /\.ged(com)?$/i.test(name)) {
      var sour = (text.match(/\n\s*1\s+SOUR\s+([^\r\n]*)/) || [])[1] || "";
      srcName = /ancestry/i.test(sour) ? "Ancestry" : /myheritage/i.test(sour) ? "MyHeritage" : /family\s*echo/i.test(sour) ? "Family Echo" : /familysearch/i.test(sour) ? "FamilySearch" : /gramps/i.test(sour) ? "Gramps" : /FAMILY_ARCHIVE/.test(sour) ? "" : "";
      return fromGed(text);
    }
    if (isFS(text)) { srcName = "Family Echo"; return fromFS(text); }
    var head = (text.split(/\r?\n/)[0] || "").toLowerCase();
    if (/\bname\b/.test(head) && /father id/.test(head) && /spouse ids/.test(head)) return null; // this archive's own spreadsheet: the page reads it
    return fromSheet(text);
  }

  /* ---------- match check ---------- */
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim(); };
  function skel(s) { var w = norm(s).replace(/[^a-z]/g, "").replace(/ph/g, "f").replace(/ck/g, "k").replace(/q/g, "k").replace(/ou|oo/g, "u"); if (!w) return ""; return (w[0] + w.slice(1).replace(/[aeiouy]/g, "")).replace(/(.)\1+/g, "$1"); }
  function nameSim(a, b) {
    var x = norm(a), y = norm(b); if (!x || !y) return 0;
    if (x === y) return 1;
    var A = x.split(" "), B = y.split(" "), uA = A.filter(function (t, i) { return A.indexOf(t) === i; }), uB = B.filter(function (t, i) { return B.indexOf(t) === i; });
    var inter = uA.filter(function (t) { return uB.indexOf(t) >= 0; }).length, j = inter / (uA.length + uB.length - inter);
    var sk = A.map(skel).join(" ") === B.map(skel).join(" ") ? 0.85 : 0;
    var lev = function (s, t) { if (Math.abs(s.length - t.length) > 3) return 9; var d = []; for (var i = 0; i <= s.length; i++) { d[i] = [i]; } for (var j = 1; j <= t.length; j++) d[0][j] = j; for (i = 1; i <= s.length; i++) for (j = 1; j <= t.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1)); return d[s.length][t.length]; };
    var close = A.length === B.length && A.every(function (t, i) { var e = lev(t, B[i]); return e === 0 || (e <= 1 && t.length >= 4) || (e <= 2 && t.length >= 7); }) ? 0.85 : 0;
    var firstSame = A[0] === B[0] && (A.length === 1 || B.length === 1 || A[A.length - 1] === B[B.length - 1]) ? 0.75 : 0;
    var uniq = function (a) { return a.filter(function (t, i) { return a.indexOf(t) === i; }).length; };
    var sub = (uniq(A) >= 2 && uniq(B) >= 2 && (A.every(function (t) { return B.indexOf(t) >= 0; }) || B.every(function (t) { return A.indexOf(t) >= 0; }))) ? 0.8 : 0;
    return Math.max(j, sk, close, firstSame, sub);
  }
  var M = null; // { rows: [{q, cands:[{p, sc, why}], pick}], d }
  function fileRel(d) {
    var byId = {}; d.people.forEach(function (p) { byId[p.id] = p; });
    var rel = {}; d.people.forEach(function (p) { rel[p.id] = { par: [], sp: [], ch: [] }; });
    d.people.forEach(function (p) { [p.f, p.m].forEach(function (x) { if (byId[x]) { rel[p.id].par.push(byId[x]); rel[x].ch.push(p); } }); });
    d.fams.forEach(function (f) {
      f.p.forEach(function (a) { f.p.forEach(function (b) { if (a !== b && byId[a] && byId[b] && rel[a].sp.indexOf(byId[b]) < 0) rel[a].sp.push(byId[b]); }); });
      f.k.forEach(function (c) { f.p.forEach(function (a) { if (byId[a] && byId[c] && rel[c].par.indexOf(byId[a]) < 0) { rel[c].par.push(byId[a]); rel[a].ch.push(byId[c]); } }); });
    });
    return rel;
  }
  function hereRel(id) {
    var P = F.P, g = function (a) { return a.map(function (x) { return P.get(x); }).filter(Boolean); };
    return { par: g(F.parents(id)), sp: g(F.partners(id)), ch: g(F.children(id)) };
  }
  function build(d) {
    var here = F.state.people.filter(function (p) { return !p.u && !p.c && p.n; });
    var rel = fileRel(d), relH = {}, rows = [];
    var rh = function (id) { return relH[id] || (relH[id] = hereRel(id)); };
    d.people.forEach(function (q) {
      if (q.u || q.c || !q.n) return;
      var yq = yearOf(q), dq = dyearOf(q), cands = [];
      here.forEach(function (p) {
        var ns = Math.max(nameSim(q.n, p.n), p.ns ? Math.max.apply(null, String(p.ns).split(",").map(function (x) { return nameSim(q.n, x); })) : 0, q.ns ? Math.max.apply(null, String(q.ns).split(",").map(function (x) { return nameSim(x, p.n); })) : 0);
        if (ns < 0.7) return;
        if (q.s && p.s && q.s !== p.s) return;
        var yp = yearOf(p), dp = dyearOf(p), sc = ns, why = [];
        if (yq && yp) { var df = Math.abs(+yq - +yp); if (df > 2) return; sc += df === 0 ? 0.4 : 0.1; if (df === 0) why.push("same birth year"); }
        if (dq && dp) { if (Math.abs(+dq - +dp) > 2) return; sc += 0.2; }
        var R = rel[q.id], H = rh(p.id), relHits = 0;
        ["par", "sp", "ch"].forEach(function (k) { R[k].forEach(function (a) { if (H[k].some(function (b) { return nameSim(a.n, b.n) >= 0.85; })) relHits++; }); });
        if (relHits) { sc += Math.min(0.6, relHits * 0.3); why.push(relHits === 1 ? "a relative matches" : "relatives match"); }
        var exact = ns >= 1; if (exact) sc += 0.1;
        cands.push({ p: p, sc: sc, strong: (exact && (why.length > 0)) || sc >= 1.5, exact: exact });
      });
      if (!cands.length) return;
      cands.sort(function (a, b) { return b.sc - a.sc; });
      rows.push({ q: q, cands: cands.slice(0, 4), pick: "" });
    });
    // start picked only for strong, one-to-one matches; everything else waits for a person to choose
    var taken = {};
    rows.slice().sort(function (a, b) { return b.cands[0].sc - a.cands[0].sc; }).forEach(function (r) {
      var c = r.cands[0];
      if (c.strong && !taken[c.p.id] && !(r.cands[1] && r.cands[1].strong && r.cands[1].sc >= c.sc - 0.15)) { r.pick = c.p.id; taken[c.p.id] = 1; }
    });
    rows.sort(function (a, b) { return (b.pick ? 1 : 0) - (a.pick ? 1 : 0) || b.cands[0].sc - a.cands[0].sc; });
    return { rows: rows, d: d, rel: rel };
  }
  function who(p, R) {
    var first = function (x) { return String(x.n || "").split(" ")[0]; };
    var bits = [];
    if (yearOf(p)) bits.push("b. " + yearOf(p));
    if (R.par.length) bits.push("child of " + R.par.map(first).join(" & "));
    if (R.sp.length) bits.push("married to " + R.sp.map(first).join(", "));
    return bits.join(" · ");
  }
  function counts() {
    var named = M.d.people.filter(function (p) { return !p.u && !p.c; }).length, linked = M.rows.filter(function (r) { return r.pick; }).length;
    return { named: named, linked: linked, fresh: M.d.people.length - linked };
  }
  function summary() {
    var c = counts();
    return '<span data-imp-n="1">' + (c.linked ? "Add to this tree links " + c.linked + " to people already here and adds " + c.fresh + " new." : "Add to this tree adds all " + c.fresh + " as new people.") + "</span>";
  }
  function preview(d, fname) {
    M = build(d);
    var named = d.people.filter(function (p) { return !p.u && !p.c; }).length;
    var h = '<p style="margin:0 0 4px"><b data-i18n-skip>' + esc(fname) + "</b>" + (srcName ? ' <span class="impx-src">' + esc(srcName) + "</span>" : "") + "</p>";
    h += "<p style=\"margin:0 0 8px\">" + (named === 1 ? "1 named person" : named + " named people") + " and " + (d.fams.length === 1 ? "1 family" : d.fams.length + " families") + " in the file.</p>";
    var carry = [];
    if (ST.photos || ST.found || ST.links || ST.miss) { var np = ST.found + ST.links + ST.miss; carry.push(np + (np === 1 ? " photo or file" : " photos and files")); }
    if (ST.srcs) carry.push(ST.srcs + (ST.srcs === 1 ? " source" : " sources")); if (ST.evs) carry.push(ST.evs + (ST.evs === 1 ? " life event" : " life events"));
    if (carry.length) {
      h += '<p class="impx-carry"><b>Also in the file:</b> ' + esc(carry.join(", ")) + ". They come across with each person; for people you link, they are added without changing what is there.";
      var sp = F.fileSpace();
      if (ST.found) h += " " + (ST.found === 1 ? "1 picture or scan" : ST.found + " pictures and scans") + " (about " + F.mbTxt(ST.bytes) + ") will be saved to your storage when you press Add" + (sp && ST.bytes > sp.cap - sp.used ? ", as many as fit in the " + F.mbTxt(Math.max(0, sp.cap - sp.used)) + " you have left" : "") + (sp ? "." : ", up to the small size this page can keep without an account.");
      if (ST.miss) h += " " + (ST.miss === 1 ? "1 picture is" : ST.miss + " pictures are") + " named in the file but " + (ST.found || ST.bytes ? "not in the .zip" : "not included. Export from the site as a .zip with the media to bring them") + ".";
      h += "</p>";
    }
    setTimeout(function () { var s = $("impS"); if (s && s.scrollIntoView) s.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 60);
    if (M.rows.length) {
      h += '<div class="impx-h"><b>Match check</b><span>' + (M.rows.length === 1 ? "1 person in the file may already be here." : M.rows.length + " people in the file may already be here.") + "</span><span>Pick who each one is. Nothing is joined unless you pick it.</span></div>";
      h += '<div class="impx-tools"><button type="button" class="btn" data-impx="strong">Pick strong matches</button><button type="button" class="btn" data-impx="none">Add all as new</button></div>';
      h += '<div class="impx-list">' + M.rows.map(function (r, i) {
        var top = r.cands[0];
        return '<div class="impx-row' + (r.pick ? " on" : "") + '" data-impr="' + i + '"><div class="impx-q"><b data-i18n-skip>' + esc(r.q.n) + "</b><small data-i18n-skip>" + esc(who(r.q, M.rel[r.q.id])) + "</small>" +
          '<span class="impx-tag ' + (top.strong ? "s" : "w") + '">' + (top.strong ? "Strong match" : "Possible match") + "</span></div>" +
          '<label class="impx-sel"><span class="vh">In this tree</span><select data-impsel="' + i + '"><option value="">Add as a new person</option>' +
          r.cands.map(function (c) { return '<option value="' + esc(c.p.id) + '"' + (r.pick === c.p.id ? " selected" : "") + ' data-i18n-skip>= ' + esc(F.label(c.p)) + (who(c.p, hereRel(c.p.id)) ? " (" + esc(who(c.p, hereRel(c.p.id))) + ")" : "") + "</option>"; }).join("") +
          "</select></label></div>";
      }).join("") + "</div>";
    } else {
      h += '<div class="impx-h"><b>Match check</b><span>Nobody in the file looks like someone already in this tree, so everyone would be added as new.</span></div>';
    }
    h += '<p class="impx-sum">' + summary() + "</p>";
    var lost = F.state.people.filter(function (p) { return !p.u && !p.c; }).length;
    h += '<p class="impn">Add keeps this tree, fills in blank details for the people you linked (it never overwrites), and adds everyone else. Replace swaps in the whole file' + (lost ? " and takes out the " + lost + " people here now" : "") + ". You can undo either one.</p>";
    return h;
  }
  function refresh() {
    var s = document.querySelector("[data-imp-n]"); if (s) s.outerHTML = summary();
    document.querySelectorAll("[data-impr]").forEach(function (el) { var r = M.rows[+el.dataset.impr]; el.classList.toggle("on", !!r.pick); var sel = el.querySelector("select"); if (sel && sel.value !== r.pick) sel.value = r.pick; });
  }
  function after() {}

  /* ---------- photos and scans: uploaded only when "Add to this tree" / "Replace the tree" is pressed ---------- */
  function shrink(blob, side, q) {
    return new Promise(function (ok, bad) {
      var im = new Image(), u = URL.createObjectURL(blob);
      im.onload = function () {
        var k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); c.toBlob(function (b) { b ? ok(b) : bad(new Error("img")); }, "image/jpeg", q);
      };
      im.onerror = function () { URL.revokeObjectURL(u); bad(new Error("img")); };
      im.src = u;
    });
  }
  var MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", jfif: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", bmp: "image/bmp" };
  var pendingDocs = function (d) { var out = []; d.people.forEach(function (p) { (p.docs || []).forEach(function (x) { if (x && x._mf) out.push({ p: p, d: x }); }); }); return out; };
  /* returns { kept, gone: {full, big, missing, type}, plain } after turning every _mf into an uploaded file or taking it out */
  async function uploadAll(d, say) {
    var todo = pendingDocs(d), sp = F.fileSpace(), S = window.__SITE || {}, done = {}, res = { kept: 0, full: 0, big: 0, missing: 0, type: 0 }, drop = [];
    for (var i = 0; i < todo.length; i++) {
      var doc = todo[i].d, key = String(doc._mf).toLowerCase();
      say("Saving photos and scans… " + (i + 1) + " of " + todo.length);
      if (done[key] === undefined) {
        var out = null, why = "";
        try {
          var ent = findMedia(doc._mf), ext = (String(doc._mf).replace(/[?#].*$/, "").match(/\.([A-Za-z0-9]+)$/) || [])[1] || "", pdf = /^pdf$/i.test(ext);
          if (!ent) why = "missing";
          else if (!pdf && !MIME[ext.toLowerCase()]) why = "type";
          else {
            var bytes = await ent.get(), blob = pdf ? new Blob([bytes], { type: "application/pdf" }) : await shrink(new Blob([bytes], { type: MIME[ext.toLowerCase()] }), sp ? 2000 : 1400, sp ? 0.84 : 0.72);
            var name = String(doc._mf).replace(/[?#].*$/, "").split(/[\\/]/).pop().replace(/\.[^.]+$/, "") + (pdf ? ".pdf" : ".jpg");
            if (sp) {
              if (blob.size > sp.max) why = "big";
              else if (sp.used + blob.size > sp.cap) why = "full";
              else {
                var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": pdf ? "application/pdf" : "image/jpeg", "x-file-name": encodeURIComponent(name) }, body: blob });
                var j = await r.json().catch(function () { return {}; });
                if (!r.ok) why = j.error === "quota" ? "full" : "fail"; else { out = { fk: j.id, fs: j.size, ft: j.type, fn: name }; if (j.used != null) sp.used = j.used; }
              }
            } else if (pdf) why = "type";
            else if (blob.size > 300 * 1024) why = "big";
            else out = { fn: name, ft: "image/jpeg", fd: await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(""); }; fr.readAsDataURL(blob); }) };
          }
        } catch (e) { why = why || "type"; }
        done[key] = out || why || "fail";
      }
      var got = done[key];
      if (typeof got === "string") { drop.push(todo[i]); if (res[got] != null) res[got]++; }
      else { Object.keys(got).forEach(function (k) { doc[k] = got[k]; }); res.kept++; }
      delete doc._mf;
    }
    drop.forEach(function (t) {
      t.p.docs = t.p.docs.filter(function (x) { return x !== t.d; });
      (t.p.src || []).forEach(function (s) { if (s.dk === t.d.id) delete s.dk; });
      if (!t.p.docs.length) delete t.p.docs;
    });
    return res;
  }
  var busy = false, passOn = false;
  function gone(res) {
    var bits = [];
    if (res.full) bits.push(res.full + " did not fit in your storage space");
    if (res.big) bits.push(res.big + " were too big");
    if (res.missing) bits.push(res.missing + " were not in the .zip");
    if (res.type) bits.push(res.type + " were a kind of file that cannot be kept here");
    return bits.length ? bits.join(", ") : "";
  }
  document.addEventListener("click", async function (e) {
    var b = e.target.closest && e.target.closest("#impAdd,#impGo"); if (!b || passOn || !M) return;
    var todo = pendingDocs(M.d); if (!todo.length) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (busy) return;
    busy = true; var all = document.querySelectorAll("#impAdd,#impGo,[data-impx]"); all.forEach(function (x) { x.disabled = true; });
    var prog = $("impProg") || (function () { var p = document.createElement("p"); p.id = "impProg"; p.className = "impx-sum"; p.setAttribute("role", "status"); var t = $("impT"); t.appendChild(p); return p; })();
    var res = { kept: 0 };
    try { res = await uploadAll(M.d, function (m) { prog.textContent = m; }); } catch (x) { pendingDocs(M.d).forEach(function (t) { t.p.docs = t.p.docs.filter(function (y) { return y !== t.d; }); }); }
    prog.remove(); all.forEach(function (x) { x.disabled = false; }); busy = false;
    var note = gone(res); lastNote = (res.kept ? res.kept + " photos and scans saved" : "") + (note ? (res.kept ? ". " : "") + "Left out: " + note : "");
    passOn = true; try { b.click(); } finally { passOn = false; }
    if (lastNote && F.toast) setTimeout(function () { F.toast(lastNote); }, 400);
  }, true);
  var lastNote = "";
  document.addEventListener("change", function (e) {
    var s = e.target.closest && e.target.closest("[data-impsel]"); if (!s || !M) return;
    var r = M.rows[+s.dataset.impsel]; r.pick = s.value;
    if (r.pick) M.rows.forEach(function (o) { if (o !== r && o.pick === r.pick) o.pick = ""; }); // one person here can match only one in the file
    refresh();
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-impx]"); if (!b || !M) return;
    var taken = {};
    M.rows.forEach(function (r) { r.pick = ""; });
    if (b.dataset.impx === "strong") M.rows.forEach(function (r) { var c = r.cands[0]; if (c.strong && !taken[c.p.id]) { r.pick = c.p.id; taken[c.p.id] = 1; } });
    refresh();
  });
  function picks() {
    var o = {}; if (!M) return o;
    M.rows.forEach(function (r) { if (r.pick && F.P.has(r.pick)) o[r.q.id] = r.pick; });
    return o;
  }

  /* ---------- the dialog ---------- */
  var inp = $("impF"); inp.setAttribute("accept", ".ged,.gedcom,.csv,.tsv,.json,.txt,.zip");
  var hint = inp.closest(".acts") && inp.closest(".acts").nextElementSibling;
  if (hint && hint.tagName === "P") hint.insertAdjacentHTML("afterend", '<p class="impx-hint">Works with exports from Family Echo (GEDCOM or FamilyScript), Ancestry and MyHeritage (GEDCOM, or a .zip that holds the GEDCOM and its photos). Photos, sources, notes and life events come across too. Before anything is added you check who is already here.</p>');
  var css = document.createElement("style"); css.setAttribute("data-keep", ""); css.id = "impxCSS";
  css.textContent = [
    "#xmodal{max-height:88vh;overflow:auto}#xmodal:has(#impS:not([hidden]) .impx-row){width:min(620px,calc(100vw - 32px))}html.uiz #xmodal:has(#impS:not([hidden]) .impx-row){width:min(620px,calc(100vw / var(--uiz) - 32px))}",
    ".impx-hint{font-size:12.5px;margin:-4px 0 8px;color:var(--mute)}",
    ".impx-src{font-size:11.5px;border:1px solid var(--line);border-radius:999px;padding:1px 8px;margin-left:6px;color:var(--mute)}",
    ".impx-h{display:flex;flex-direction:column;gap:2px;margin:10px 0 6px}.impx-h span{font-size:12.5px;color:var(--mute)}",
    ".impx-tools{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}.impx-tools .btn{height:30px;font-size:12.5px;padding:0 10px}",
    ".impx-list{max-height:min(42vh,380px);overflow:auto;border:1px solid var(--line);border-radius:8px}",
    ".impx-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:10px;align-items:center;padding:8px 10px;border-top:1px solid var(--line)}",
    ".impx-row:first-child{border-top:0}.impx-row.on{background:color-mix(in srgb,var(--fern) 8%,transparent)}",
    ".impx-q{display:flex;flex-direction:column;min-width:0}.impx-q b{font-family:'Source Serif 4',Georgia,serif;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".impx-q small{font-size:12px;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".impx-tag{align-self:flex-start;font-size:11px;margin-top:3px;padding:0 7px;border-radius:999px;border:1px solid var(--line);color:var(--mute)}.impx-tag.s{border-color:color-mix(in srgb,var(--fern) 55%,transparent);color:var(--fern)}",
    ".impx-sel select{width:100%;height:34px;font-size:13px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);padding:0 6px}",
    ".vh{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}",
    ".impx-sum{margin:8px 0 4px;font-size:13.5px}",
    ".impx-carry{margin:8px 0 4px;font-size:13px;color:var(--mute)}.impx-carry b{color:var(--ink)}",
    "@media(max-width:600px){.impx-row{grid-template-columns:1fr}}"
  ].join("");
  document.head.appendChild(css);

  window.__frImp = { read: read, preview: preview, after: after, picks: picks, _test: { fromGed: fromGed, fromFS: fromFS, fromSheet: fromSheet, fsDate: fsDate, gedDate: gedDate, build: build } };
})();
