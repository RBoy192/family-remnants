/* Paste a paragraph (Tools and settings > Paste a paragraph; loaded by siteTag in src/worker.js).
 * Type or paste ordinary sentences ("A married B in 1950 in Springfield. They had three children: C, D and E.")
 * and the page drafts people, partners, parents and children, birth and death dates and places as a list to check.
 * Everything is read on this device with plain rules; the text is never sent anywhere and no AI service is called.
 * Nothing is saved until the person ticks what they want and presses the button. Names that look like someone already
 * in the tree can be joined to that person, and for them only blanks are filled unless "replace" is ticked.
 * Anything that could not be understood is listed, so nothing is silently dropped. One Undo reverses it all.
 * parseText() is pure (also loaded by the tests in tools/paste-check.mjs); the dialog is below it.
 */
(function () {
  "use strict";

  /* ================= reading the text ================= */
  var MON = "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec";
  var NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  var ROLESEX = { son: "M", father: "M", brother: "M", husband: "M", grandfather: "M", grandson: "M", nephew: "M", uncle: "M", daughter: "F", mother: "F", sister: "F", wife: "F", grandmother: "F", granddaughter: "F", niece: "F", aunt: "F" };
  var ROLE = /^(?:(?:his|her|their|my|our|the|a|an)\s+)?(?:(?:late|first|second|third|youngest|eldest|oldest|older|younger|only|new|former)\s+)*(son|daughter|father|mother|brother|sister|husband|wife|cousin|partner|spouse|child|uncle|aunt|grandfather|grandmother|grandson|granddaughter|nephew|niece)\b\s*(?:named\s+|called\s+)?/i;
  var STOP = /^(?:he|she|they|it|him|her|them|his|their|who|we|i|you|the|a|an|and|or|with|children|child|kids|couple|family|everyone|nobody|someone|unknown|none|this|that|then|later|also|both|sons|daughters|twins)$/i;
  var PREP = "(?:in|on|at|around|about|circa|c\\.|ca\\.|before|after|by|near|between)";
  var DATEQ = new RegExp("\\b(?:1[0-9]{3}|20[0-9]{2})s?\\b|\\b\\d{1,2}\\s+(?:" + MON + ")\\b|\\b(?:" + MON + ")\\s+\\d{1,2}\\b", "i");

  function normKey(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim(); }
  function isDate(s) { return DATEQ.test(s); }

  function cleanName(raw) {
    var s = String(raw || "").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim().replace(/^[,;:]+|[,;:.]+$/g, "").trim(), sex = "", m;
    if ((m = s.match(ROLE))) { s = s.slice(m[0].length).trim(); sex = ROLESEX[m[1].toLowerCase()] || ""; }
    s = s.replace(/^(?:named|called)\s+/i, "").replace(/^the\s+/i, "").trim();
    var title = ""; if ((m = s.match(/^(Mr|Mrs|Ms|Miss|Dr|Prof|Rev|Sir|Dame|Capt|Col|Maj|Gen)\.?\s+(?=\p{L})/iu))) { title = m[1].replace(/^(.)(.*)$/, function (z, a, b2) { return a.toUpperCase() + b2.toLowerCase(); }); s = s.slice(m[0].length).trim(); }
    if (!s || s.length > 70 || STOP.test(s)) return null;
    var w = s.split(" ");
    if (w.length > 6) return null;
    if (!w.every(function (x) { return /^[\p{L}\p{M}][\p{L}\p{M}'’.\-]*$/u.test(x); })) return null;
    if (/\b(?:was|were|is|are|had|has|have|born|died|married|children|and|with|who|which|that)\b/i.test(s)) return null;
    var c = s.charAt(0);
    if (c.toLowerCase() !== c.toUpperCase() && c !== c.toUpperCase()) return null; /* a cased script must start with a capital */
    return { name: s, sex: sex, title: title };
  }

  /* "in June 1950 in Springfield" -> { date, place }; "aged 70" is dropped; "of cancer" right after died -> cause */
  function readTail(s, nd, wantCause) {
    var out = {}, t = " " + String(s || "").trim().replace(/[.,;]+$/, "");
    t = t.replace(/\s*,?\s*(?:at\s+)?(?:the\s+)?age(?:d)?\s+(?:of\s+)?\d+(?:\s+years?)?/i, "");
    var m;
    if (wantCause && (m = t.match(/^\s*,?\s*(?:of|from|due to)\s+(.+?)(?=\s+(?:in|on|at|around|about|circa|before|after)\s|,|$)/i)) && !isDate(m[1])) { out.cause = m[1].trim(); t = t.slice(m[0].length); }
    var parts = t.split(new RegExp("\\s+(?=" + (wantCause ? "(?:of|from|due to)\\s|" : "") + PREP + "\\s)", "i")).map(function (x) { return x.trim().replace(/^,+\s*|\s*,+$/g, ""); }).filter(Boolean);
    parts.forEach(function (ch) {
      if (wantCause && (m = ch.match(/^(?:of|from|due to)\s+(.+)$/i)) && !isDate(m[1])) { if (!out.cause) out.cause = m[1].trim(); return; }
      var q = ch.match(/^(around|about|circa|c\.|ca\.|before|after|between)\s+(.*)$/i), body = ch, qual = "";
      if (q) { qual = q[1]; body = q[2]; } else body = ch.replace(/^(?:in|on|at|by|near)\s+/i, "");
      body = body.replace(/^the\s+(?=(?:early|late|mid|spring|summer|autumn|fall|winter|\d))/i, "").trim();
      if (!body) return;
      if (isDate(body)) { if (!out.date) { var d = nd((qual ? qual + " " : "") + body); if (/\d/.test(d)) out.date = d; else out.bad = (out.bad || []).concat(ch); } }
      else if (new RegExp("^(?:" + MON + ")$", "i").test(body)) out.bad = (out.bad || []).concat(ch);
      else if (!q && body === ch) out.bad = (out.bad || []).concat(ch);
      else if (!out.place) out.place = q ? ch : body;
    });
    return out;
  }

  function parseText(text, nd) {
    nd = nd || function (x) { return x; };
    var people = [], byKey = {}, couples = [], kids = [], unparsed = [], notes = [], ctx = { last: null, m: null, f: null, couple: null };

    function setFact(p, k, v) { if (!v) return; if (p.f[k] && p.f[k] !== v) { notes.push({ k: "conflict", name: p.name, what: k, a: p.f[k], b: v }); return; } p.f[k] = v; }
    function getPerson(name, sexHint) {
      var key = normKey(name), p = byKey[key], tk = key.split(" "), c;
      if (!p && tk.length === 1) { c = people.filter(function (q) { return q.tokens.indexOf(tk[0]) >= 0; }); if (c.length === 1) p = c[0]; }
      else if (!p && tk.length > 1) { c = people.filter(function (q) { return q.tokens.length === 1 && tk.indexOf(q.tokens[0]) >= 0; }); if (c.length === 1) { p = c[0]; p.name = name; p.tokens = tk; byKey[key] = p; } }
      if (!p) { p = { id: "p" + people.length, name: name, tokens: tk, sex: "", f: {} }; people.push(p); byKey[key] = p; }
      if (sexHint) { if (!p.sex) p.sex = sexHint; else if (p.sex !== sexHint) notes.push({ k: "sex", name: p.name }); }
      return p;
    }
    function touch(p) { ctx.last = p; if (p.sex === "M") ctx.m = p; else if (p.sex === "F") ctx.f = p; }
    /* a name, or a pronoun that points at the last person mentioned */
    function who(raw) {
      var s = String(raw || "").trim();
      var g = /^(?:he|his|him)$/i.test(s) ? "M" : /^(?:she|her)$/i.test(s) ? "F" : "";
      if (g) {
        var opp = g === "M" ? "F" : "M", p0 = ctx[g === "M" ? "m" : "f"];
        if (!p0) [carry, ctx.last, carry && partnerOf(carry)].some(function (c) { if (c && c.sex !== opp) { p0 = c; return true; } });
        if (p0) { if (!p0.sex) p0.sex = g; touch(p0); }
        return p0 || null;
      }
      var c = cleanName(s); if (!c) return null;
      var p = getPerson(c.name, c.sex); touch(p); if (c.title) setFact(p, "ti", c.title);
      var rr = s.match(/^(their|his|her)\s+(?:\w+\s+)?(son|daughter|child)\b/i);
      if (rr) { var w1 = rr[1].toLowerCase(); if (w1 === "their" && ctx.couple) addKid(p, ctx.couple.a, ctx.couple.b); else if (w1 === "his" && ctx.m && ctx.m !== p) addKid(p, ctx.m, ctx.m && partnerOf(ctx.m), true); else if (w1 === "her" && ctx.f && ctx.f !== p) addKid(p, ctx.f, partnerOf(ctx.f), true); }
      return p;
    }
    function addCouple(a, b, md, mp) {
      if (!a || !b || a === b) return;
      var c = couples.filter(function (x) { return (x.a === a && x.b === b) || (x.a === b && x.b === a); })[0];
      if (!c) { c = { a: a, b: b }; couples.push(c); }
      if (md && !c.md) c.md = md; if (mp && !c.mp) c.mp = mp;
      ctx.couple = c;
    }
    function addKid(child, pa, pb, assumed) {
      if (!child || (!pa && !pb)) return;
      /* "his father was A" and "his mother was B" are one couple */
      if (!pb) { var one = kids.filter(function (k) { return k.child === child && !k.b && k.a !== pa; })[0]; if (one && pa) { one.b = pa; one.assumed = false; addCouple(one.a, pa); return; } }
      if (kids.some(function (k) { return k.child === child && k.a === pa && k.b === pb; })) return;
      kids.push({ child: child, a: pa || null, b: pb || null, assumed: !!assumed });
    }
    function partnerOf(p) { var c = couples.filter(function (x) { return x.a === p || x.b === p; }); return c.length === 1 ? (c[0].a === p ? c[0].b : c[0].a) : null; }

    /* ---- brackets after a name: (1920-1990), (b. 1920 in Basra), (née Rowe) ---- */
    var NAMERUN = "((?:\\p{Lu}[\\p{L}'’.\\-]*)(?:\\s+(?:(?:bin|bint|ibn|al|el|de|del|van|von|der|di|da|dos|la|le|ben|abu)\\s+)?\\p{Lu}[\\p{L}'’.\\-]*){0,5})\\s*\\(([^()]*)\\)";
    function brackets(sent) {
      return sent.replace(new RegExp(NAMERUN, "gu"), function (all, nm, inner) {
        var c = cleanName(nm); if (!c) { unparsed.push(all); return nm; }
        var p = getPerson(c.name, c.sex), s = inner.trim(), m; if (c.title) setFact(p, "ti", c.title);
        if ((m = s.match(/^(?:née|nee|born)\s+(\p{Lu}[\p{L}'’\-]+)$/iu)) && !isDate(s)) { setFact(p, "bs", m[1]); return nm; }
        if (/^(?:twin|twins|adopted|stepchild|deceased|late)$/i.test(s)) { if (/^(?:deceased|late)$/i.test(s)) setFact(p, "dd", "Yes"); return nm; }
        var span = s.match(/^(?:b\.?\s*|born\s+)?(\d{4}|[^–—]*?\d{4}[^–—]*?)\s*[–—-]\s*(?:d\.?\s*|died\s+)?([^–—]*\d{4}[^–—]*|)\s*$/i);
        if (span && !/^\d{4}-\d{2}-\d{2}$/.test(s)) {
          var b = readTail(span[1], nd), d = span[2] ? readTail(span[2], nd) : {};
          if (b.date) setFact(p, "b", b.date); if (b.place) setFact(p, "pl", b.place);
          if (d.date) setFact(p, "dd", d.date); else if (span[2]) setFact(p, "dd", "Yes"); if (d.place) setFact(p, "dp", d.place);
          if (!span[2] && /[–—-]\s*$/.test(s)) { /* open-ended: still alive */ }
          return nm;
        }
        if ((m = s.match(/^(?:b\.?|born)\s*(.+)$/i))) { var t = readTail(m[1], nd); setFact(p, "b", t.date); setFact(p, "pl", t.place); return nm; }
        if ((m = s.match(/^(?:d\.?|died)\s*(.+)$/i))) { var t2 = readTail(m[1], nd); setFact(p, "dd", t2.date || "Yes"); setFact(p, "dp", t2.place); return nm; }
        if (isDate(s)) { var t3 = readTail(s, nd); setFact(p, "b", t3.date); return nm; }
        unparsed.push(all); return nm;
      });
    }

    /* ---- children lists ---- */
    function childList(r, parents, asCount) {
      var s = String(r || "").trim(), m, count = 0, named = 0, withP = null;
      if ((m = s.match(/^(?:no|none|zero)\b/i))) return;
      s = s.replace(/^\s*(?:also\s+|together\s+)?/i, "");
      if ((m = s.match(/^(?:together\s+)?with\s+(.+?)\s*[:,]\s*(.*)$/i))) { withP = who(m[1]); s = m[2]; }
      if ((m = s.match(/^(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:(?:older|younger|eldest|oldest|youngest|first|only)\s+)?(children|child|kids|kid|sons?|daughters?)\b\s*(?:with\s+([^:,]+?))?\s*(.*)$/i))) {
        count = /^\d+$/.test(m[1]) ? +m[1] : NUMW[m[1].toLowerCase()] || 0;
        if (m[3]) withP = who(m[3]);
        s = m[4].replace(/^\s*(?:[:,]|named|called|namely|including|were|are|being)\s*/i, "").replace(/^(?:named|called|namely|including)\s+/i, "");
        if (!s.trim() || /^(?:and\s+)?(?:an?|one|\d+|two|three|four|five)\s+(?:sons?|daughters?|child|children)$/i.test(s.trim())) { if (!s.trim() || !/\w/.test(s)) { unparsed.push("Children without names: " + m[0].trim()); return; } }
      } else if ((m = s.match(/^(?:the\s+)?(?:children|kids)\s*(?:were|are|include|included)?\s*[:,]?\s*(.*)$/i))) s = m[1];
      var pa = parents[0], pb = withP || parents[1] || null, assumed = false;
      if (!pb && pa) { var pt = partnerOf(pa); if (pt) { pb = pt; assumed = true; } }
      var parts = s.split(/(\s*(?:,|;|:|\band\b|&)\s*)/i), items = [], seps = [];
      for (var pi = 0; pi < parts.length; pi += 2) { if (parts[pi].trim()) { items.push(parts[pi].trim()); seps.push((parts[pi + 1] || "").trim()); } }
      var pend = m && m[2] && /^(?:son|daughter)$/i.test(m[2]) && count === 1 ? ROLESEX[m[2].toLowerCase()] : "";
      items.forEach(function (it, ii) {
        var mm, bd = null, nm = it;
        if ((mm = it.match(/^(?:an?|one|the|their)?\s*(son|daughter|child)$/i))) { pend = seps[ii] === ":" ? "" : ROLESEX[mm[1].toLowerCase()] || ""; return; }
        if (/^(?:twins?|triplets?|all|both|three|two|four|five|\d+)\b$/i.test(it) || /^(?:and\s+)?(?:two|three|four|five|\d+)\s+(?:sons?|daughters?|children)$/i.test(it)) return;
        if ((mm = it.match(/^(.+?)\s+(?:b\.|born)\s+(.+)$/i))) { nm = mm[1]; bd = mm[2]; }
        var c = cleanName(nm);
        if (!c) { unparsed.push(it); return; }
        var kid = getPerson(c.name, c.sex || pend); pend = ""; touch(kid); named++;
        if (bd) { var t = readTail(bd, nd); setFact(kid, "b", t.date); setFact(kid, "pl", t.place); }
        addKid(kid, pa, pb, assumed);
      });
      if (count > 1 && named > 0 && named < count) notes.push({ k: "count", said: count, named: named });
      if (pb && pa && !assumed) addCouple(pa, pb);
    }

    /* ---- one clause (a sentence, or half of "X was born ... and died ...") ---- */
    var carry = null; /* the person a clause without a subject belongs to */
    function clause(c0) {
      var c = c0.trim().replace(/[.!]+$/, "").trim(), m, p, t;
      if (!c) return;
      c = c.replace(/^(?:later|then|afterwards|soon after|eventually|also|next|first|meanwhile),?\s+/i, "");
      /* "In 1950, A married B" -> "A married B in 1950" */
      if ((m = c.match(/^(in|on|by|around|about|circa|c\.|ca\.|before|after)\s+([^,]{3,40}?),\s+(.+)$/i)) && isDate(m[2])) c = m[3] + " " + m[1] + " " + m[2];
      var subj = function (s) { return s && !/^(?:was|is|were|are|has|had|have|who|also|later)$/i.test(s.trim()) ? who(s) : (carry || ctx.last); };

      /* A and B married / were married / got married */
      if ((m = c.match(/^(.+?)\s+and\s+(.+?)\s+(?:were\s+married|got\s+married|married|wed|tied the knot|were\s+wed)\b(.*)$/i))) {
        var a1 = who(m[1]), b1 = who(m[2]);
        if (a1 && b1) { var t1 = readTail(m[3], nd); addCouple(a1, b1, t1.date, t1.place); carry = a1; return; }
      }
      /* A married B */
      if ((m = c.match(/^(?:(.+?)\s+)?(?:(?:was|is|got|has been)\s+married\s+to|married|wed|is\s+the\s+(?:husband|wife|partner|spouse)\s+of|was\s+the\s+(?:husband|wife|partner|spouse)\s+of)\s+(.+?)(\s+(?:in|on|at|around|about|circa|c\.|ca\.|before|after|by)\s.*|,.*)?$/i))) {
        var role = (c.match(/the\s+(husband|wife)\s+of/i) || [])[1];
        var sa = subj(m[1]), ob = who(m[2]);
        if (sa && ob) {
          if (role) { var rs = ROLESEX[role.toLowerCase()]; if (rs && !sa.sex) sa.sex = rs; var os = rs === "M" ? "F" : rs === "F" ? "M" : ""; if (os && !ob.sex) ob.sex = os; }
          var tl = (m[3] || "").replace(/^,\s*/, ""), ap = tl.match(/^(?:the\s+)?(?:daughter|son|child)\s+of\s+(.+?)(?:,\s*(.*))?$/i), t2;
          if (ap) { var aps = ap[1].split(/\s+and\s+|\s*&\s*/i).map(who).filter(Boolean); if (aps.length) { addKid(ob, aps[0], aps[1] || null); if (aps[1]) addCouple(aps[0], aps[1]); } tl = ap[2] || ""; }
          t2 = readTail(tl, nd); (t2.bad || []).forEach(function (x) { unparsed.push(x); }); ctx.last = ob; addCouple(sa, ob, t2.date, t2.place); carry = sa; return;
        }
      }
      /* A's wife is B */
      if ((m = c.match(/^(.+?)['’]s\s+(wife|husband|spouse|partner)\s+(?:is|was)\s+(.+)$/i))) {
        var sa2 = who(m[1]), ob2 = who(m[3]);
        if (sa2 && ob2) { var r2 = m[2].toLowerCase(); if (ROLESEX[r2] && !ob2.sex) { ob2.sex = ROLESEX[r2]; } addCouple(sa2, ob2); carry = sa2; return; }
      }
      /* A is the son of B and C / A, son of B and C / A and D are the children of B and C */
      if ((m = c.match(/^(.+?)(?:,\s*|\s+(?:is|was|are|were)\s+)(?:the\s+|a\s+)?(son|daughter|child|children|sons|daughters)\s+of\s+(.+)$/i))) {
        var rest = "", pstr = m[3], cut = pstr.search(/,\s*(?:who\s+|and\s+)?(?:was|is|died|born|married|had|has)\b|\s+(?:in|on|at|around|about|circa|before|after)\s/i);
        if (cut >= 0) { rest = pstr.slice(cut).replace(/^,\s*/, ""); pstr = pstr.slice(0, cut); }
        var pn = pstr.split(/\s+and\s+|\s*&\s*/i).map(who).filter(Boolean), kn = m[1].split(/\s+and\s+|\s*&\s*|,\s*/i).map(function (x) { return cleanName(x); }).filter(Boolean);
        if (pn.length && kn.length) {
          var par = pn.slice(0, 2); if (par[1] && par[0].sex === "F" && par[1].sex !== "F") par = [par[1], par[0]];
          var sx = /^(?:son|sons)$/i.test(m[2]) ? "M" : /^(?:daughter|daughters)$/i.test(m[2]) ? "F" : "";
          var kp = kn.map(function (k) { var kk = getPerson(k.name, k.sex || sx); touch(kk); addKid(kk, par[0], par[1] || null); return kk; });
          if (par[1]) addCouple(par[0], par[1]);
          carry = kp[0]; ctx.last = kp[kp.length - 1];
          if (rest) clause(rest);
          return;
        }
      }
      /* A's father/mother/parents were B and C */
      if ((m = c.match(/^(?:(.+?)['’]s|(his|her))\s+(father|mother|parents|dad|mum|mom)\s+(?:is|was|are|were)\s+(.+)$/i))) {
        m = [m[0], m[1] || m[2], m[3], m[4]];
        var kid2 = who(m[1]), pn2 = m[3].split(/\s+and\s+|\s*&\s*/i).map(who).filter(Boolean);
        if (kid2 && pn2.length) {
          var rl = m[2].toLowerCase(), sx2 = /father|dad/.test(rl) ? "M" : /mother|mum|mom/.test(rl) ? "F" : ""; if (sx2 && pn2.length === 1 && !pn2[0].sex) pn2[0].sex = sx2;
          addKid(kid2, pn2[0], pn2[1] || null); if (pn2[1]) addCouple(pn2[0], pn2[1]); carry = kid2; return;
        }
      }
      /* A and B had ... / A had ... / They had ... / Their children were ... / Children: ... */
      if ((m = c.match(/^(.+?)\s+and\s+(.+?)\s+(?:had|have|raised|adopted)\s+(.+)$/i)) && /\b(?:child|children|kids?|sons?|daughters?)\b|:/i.test(m[3])) {
        var pa3 = who(m[1]), pb3 = who(m[2]);
        if (pa3 && pb3) { childList(m[3], [pa3, pb3]); addCouple(pa3, pb3); carry = pa3; return; }
      }
      if ((m = c.match(/^(?:(they|the couple|(?:he|she)|.+?)\s+)?(?:had|have|has|raised|adopted)\s+(.+)$/i)) && /^(?:(?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:older\s+|younger\s+|eldest\s+|oldest\s+|youngest\s+|first\s+|only\s+)?(?:children|child|kids?|sons?|daughters?)|no\s+children|(?:together\s+)?with\b|children\b)/i.test(m[2])) {
        var sj = m[1] || "";
        if (/^(?:they|the couple)$/i.test(sj) || !sj && ctx.couple && /^\s*(?:two|three|\d)/i.test(m[2]) && false) { if (ctx.couple) { childList(m[2], [ctx.couple.a, ctx.couple.b]); return; } }
        else {
          var pa4 = sj ? who(sj) : (carry || ctx.last);
          if (pa4) { childList(m[2], [pa4]); carry = pa4; return; }
        }
      }
      if ((m = c.match(/^(?:their|the|his|her)\s+(?:(?:eldest|oldest|youngest|first)\s+)?(?:children|kids)\s+(?:were|are|include|included|is|was)\s*:?\s*(.+)$/i)) || (m = c.match(/^(?:their\s+|the\s+)?(?:children|kids)\s*:\s*(.+)$/i))) {
        var cp = /^their\b/i.test(c) || /^the\b|^children|^kids/i.test(c) ? ctx.couple : null;
        if (cp) { childList(m[1], [cp.a, cp.b]); return; }
        var lp = /^his\b/i.test(c) ? ctx.m : /^her\b/i.test(c) ? ctx.f : null; if (lp) { childList(m[1], [lp]); return; }
      }
      if ((m = c.match(/^(.+?)\s+(?:is|was)\s+the\s+(?:father|mother|parent)\s+of\s+(.+)$/i))) {
        var fp = who(m[1]); if (fp) { var rrl = (c.match(/the\s+(father|mother)/i) || [])[1]; if (rrl && !fp.sex) fp.sex = ROLESEX[rrl.toLowerCase()]; childList(m[2], [fp]); return; }
      }

      /* born */
      if ((m = c.match(/^(?:(.+?)\s+)?(?:(?:was|is)\s+)?born\b(.*)$/i))) {
        var pb = subj(m[1]);
        if (pb) {
          var tail = m[2], mp = tail.match(/^\s*(?:to|of)\s+(.+?)(?=\s+(?:in|on|at|around|about|circa|c\.|before|after)\s|,|$)(.*)$/i), pstr2 = "", sx3 = "";
          var ms = tail.match(/,?\s*(?:the\s+)?(son|daughter|child)\s+of\s+(.+)$/i);
          if (ms) { pstr2 = ms[2]; tail = tail.slice(0, ms.index); sx3 = ROLESEX[ms[1].toLowerCase()] || ""; }
          else if (mp) { pstr2 = mp[1]; tail = mp[2]; }
          var tt = readTail(tail, nd); setFact(pb, "b", tt.date); setFact(pb, "pl", tt.place); if (sx3 && !pb.sex) { pb.sex = sx3; touch(pb); }
          (tt.bad || []).forEach(function (x) { unparsed.push(x); });
          if (pstr2) { var pp = pstr2.split(/\s+and\s+|\s*&\s*/i).map(who).filter(Boolean); if (pp.length) { addKid(pb, pp[0], pp[1] || null); if (pp[1]) addCouple(pp[0], pp[1]); } }
          ctx.last = pb; carry = pb; return;
        }
      }
      /* died / buried */
      if ((m = c.match(/^(?:(.+?)\s+)?(?:died|passed away|passed on|was killed|was buried|is buried|was laid to rest|lived until)\b(.*)$/i))) {
        var pd = subj(m[1]);
        if (pd) {
          var buried = /buried|laid/i.test(c.slice(0, c.length - m[2].length)), td = readTail(m[2], nd, true);
          if (td.date) setFact(pd, "dd", td.date); else setFact(pd, "dd", "Yes");
          if (td.place) setFact(pd, buried ? "bp" : "dp", td.place); if (td.cause) setFact(pd, "cd", td.cause);
          (td.bad || []).forEach(function (x) { unparsed.push(x); });
          ctx.last = pd; carry = pd; return;
        }
      }
      /* a job, a nickname */
      if ((m = c.match(/^(?:(.+?)\s+)?(?:worked as|works as|was employed as|was working as)\s+(?:an?\s+|the\s+)?([^,]+?)(?:\s+(?:in|at|for)\s+.*)?$/i))) {
        var pj = subj(m[1]); if (pj) { setFact(pj, "job", m[2].trim().replace(/\s+/g, " ")); carry = pj; return; }
      }
      if ((m = c.match(/^(.+?)\s+(?:was\s+|is\s+)?(?:known as|nicknamed|goes by)\s+(.+)$/i))) {
        var pk = who(m[1]); var kn2 = String(m[2]).replace(/^[“"']|[”"']$/g, "").trim(); if (pk && kn2 && kn2.split(" ").length < 4) { setFact(pk, "k", kn2); carry = pk; return; }
      }
      /* a bare "Name (1920-1990)" line, or just a name */
      if (!/[,]/.test(c) && cleanName(c) && /^[^\s]+(?:\s+[^\s]+){0,3}$/.test(c) && c.split(" ").every(function (x) { return x.charAt(0) === x.charAt(0).toUpperCase() || /^(?:bin|bint|ibn|al|el|de|del|van|von|der|di|da|dos|la|le|ben)$/i.test(x); })) { var pn1 = who(c); if (pn1) { carry = pn1; return; } }
      unparsed.push(c0.trim());
    }

    /* ---- sentences ---- */
    var src = String(text || "").replace(/\r/g, "").replace(/ /g, " ");
    src = src.replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|Rev|Capt|Col|Gen|c|ca|b|d|m|approx|abt|bef|aft|no|vs)\.(?=\s)/gi, "$1\u0002").replace(/\b([A-Z])\.(?=\s+[A-Z])/g, "$1\u0002");
    src = src.replace(/\bbetween\s+((?:\d{1,2}\s+)?(?:[A-Za-z]+\s+)?\d{4})\s+and\s+((?:\d{1,2}\s+)?(?:[A-Za-z]+\s+)?\d{4})/gi, "between $1 to $2");
    var sents = src.split(/(?<=[.!?;])\s+|\n+/).map(function (x) { return x.replace(/\u0002/g, ".").replace(/^[\s\-•*·\d]+[.)]?\s+(?=\p{L})/u, function (z) { return /^\s*\d{4}/.test(z) ? z : ""; }).trim(); }).filter(Boolean);
    sents.forEach(function (sent) {
      var before = unparsed.length;
      var s2 = brackets(sent);
      s2.split(new RegExp(",?\\s+and\\s+(?=(?:(?:he|she|they)\\s+)?(?:died|passed|was|were|is|married|had|has|moved|later|then|worked|lived)\\b)", "i")).forEach(function (cl) {
        if (cl.replace(/[\s.,;]/g, "")) clause(cl);
      });
      if (unparsed.length === before && s2.replace(/[\s.,;]/g, "") === "" && sent !== s2) { /* only brackets: fine */ }
    });
    /* a name with no facts and no links is still a person to check */
    return { people: people, couples: couples, kids: kids, unparsed: unparsed, notes: notes };
  }

  var NODE = typeof globalThis !== "undefined" && globalThis.__pasteExports; /* set by tools/paste-check.mjs, which has no page */
  if (NODE) { NODE.parseText = parseText; return; }

  /* ================= the dialog ================= */
  var F = window.__fr;
  if (!F || !document.getElementById("view") || F.RO || F.OWN) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var FIELDS = [["s", "Sex"], ["ti", "Title"], ["b", "Born"], ["pl", "Birth place"], ["dd", "Died"], ["dp", "Death place"], ["bp", "Burial place"], ["cd", "Cause of death"], ["k", "Known as"], ["job", "Job"], ["bs", "Birth surname"]];
  var FNAME = {}; FIELDS.forEach(function (f) { FNAME[f[0]] = f[1]; });
  var SEXN = { M: "Male", F: "Female" };
  var EXAMPLE = "Jan Rowe (1921-1994) married Mia Hale in June 1950 in Springfield. They had three children: Tom, Ann and Lee. Tom was born on 4 May 1952 and died in 2010. Ann was born about 1955 in Shelbyville.";
  var st = null, T = 0;

  function nd(s) { try { return F.normDate(s); } catch (e) { return s; } }
  function lab(p) { return F.label(p); }
  function peopleNamed() { return F.state.people.filter(function (p) { return !p.u && !p.c && F.ownOK(p.id); }); }
  function toks(s) { return normKey(s).split(" ").filter(Boolean); }
  function yearOf(s) { var m = String(s || "").match(/\d{4}/); return m ? +m[0] : 0; }
  function sameVal(k, a, b) { if (k === "b" || k === "dd") return nd(a) === nd(b); return normKey(a) === normKey(b); }

  /* who already in the tree could this be? */
  function candidates(pp, parsed) {
    var tk = pp.tokens, out = [];
    peopleNamed().forEach(function (p) {
      var names = [p.n, p.k].concat(String(p.ns || "").split(",")).filter(Boolean), best = 0;
      names.forEach(function (n) {
        var t = toks(n), sc = 0;
        if (t.join(" ") === tk.join(" ")) sc = 1;
        else if (tk.length >= 2 && t.length >= 2 && (tk.every(function (x) { return t.indexOf(x) >= 0; }) || t.every(function (x) { return tk.indexOf(x) >= 0; }))) sc = 0.8;
        else if (tk.length === 1 && t.length >= 1 && t.indexOf(tk[0]) === 0) sc = 0.4;
        if (sc > best) best = sc;
      });
      if (best < 0.4) return;
      if (pp.sex && p.s && pp.sex !== p.s) return;
      var yb = yearOf(pp.f.b), yp = yearOf(p.b);
      if (yb && yp && Math.abs(yb - yp) > 1) return;
      if (yb && yp) best += 0.2;
      /* relatives named in the text that are also this person's relatives in the tree */
      var rel = {}; F.parents(p.id).concat(F.children(p.id), F.partners(p.id)).forEach(function (q) { var x = F.P.get(q); if (x) rel[normKey(x.n)] = 1; });
      var hits = 0;
      parsed.couples.forEach(function (c) { var o = c.a === pp ? c.b : c.b === pp ? c.a : null; if (o && rel[o.tokens.join(" ")]) hits++; });
      parsed.kids.forEach(function (k) { if (k.child === pp) [k.a, k.b].forEach(function (o) { if (o && rel[o.tokens.join(" ")]) hits++; }); if (k.a === pp || k.b === pp) { if (rel[k.child.tokens.join(" ")]) hits++; } });
      if (hits) best += 0.3 * Math.min(2, hits);
      out.push({ p: p, sc: best });
    });
    return out.sort(function (a, b) { return b.sc - a.sc; }).slice(0, 5);
  }
  function setup() {
    st.parsed = parseText(st.text, nd); st.res = {}; st.on = {}; st.fact = {}; st.rel = {};
    st.parsed.people.forEach(function (pp) { rematch(pp); });
  }
  function rematch(pp) {
    var c = candidates(pp, st.parsed), strong = c.filter(function (x) { return x.sc >= 1; });
    pp.cand = c;
    if (strong.length === 1 || (strong.length > 1 && strong[0].sc - strong[1].sc >= 0.3)) st.res[pp.id] = { m: "same", t: strong[0].p.id };
    else if (strong.length > 1) st.res[pp.id] = { m: "?" };
    else st.res[pp.id] = { m: "new" };
    st.on[pp.id] = true;
  }

  /* what each pasted fact would do to a person already in the tree */
  function factRows(pp) {
    var r = st.res[pp.id], ex = r && r.m === "same" ? F.P.get(r.t) : null, rows = [];
    FIELDS.forEach(function (f) {
      var k = f[0], v = k === "s" ? pp.sex : pp.f[k]; if (!v) return;
      if (!ex) { rows.push({ k: k, v: v }); return; }
      var cur = k === "s" ? ex.s : k === "dd" ? (ex.dd || (ex.d ? "Yes" : "")) : ex[k];
      var status = !cur ? "add" : (v === "Yes" && k === "dd" ? "same" : sameVal(k, cur, v) ? "same" : "differs");
      var key = pp.id + "." + k; if (!(key in st.fact)) st.fact[key] = status === "add";
      rows.push({ k: k, v: v, cur: cur, status: status, key: key });
    });
    return rows;
  }
  function showV(k, v) { return k === "s" ? SEXN[v] || v : v === "Yes" && k === "dd" ? "Yes (no date)" : v; }

  /* where each endpoint of a link ends up: an existing person, a new one that is ticked, or nobody yet */
  function endpoint(pp) {
    if (!pp) return { ok: true, none: true };
    var r = st.res[pp.id];
    if (r.m === "same") return { ok: true, id: r.t };
    if (r.m === "new" && st.on[pp.id]) return { ok: true, pid: pp.id };
    return { ok: false };
  }
  function relRows() {
    var out = [], P = st.parsed;
    P.couples.forEach(function (c, i) {
      var a = endpoint(c.a), b = endpoint(c.b), row = { key: "c" + i, kind: "couple", c: c, a: c.a, b: c.b, state: "new", note: "" };
      if (!a.ok || !b.ok) row.state = "blocked";
      else if (a.id && b.id) {
        var fm = F.state.fams.filter(function (f) { return f.p.indexOf(a.id) >= 0 && f.p.indexOf(b.id) >= 0; })[0];
        if (fm) {
          var addMd = c.md && !fm.md, addMp = c.mp && !fm.mp, diff = (c.md && fm.md && !sameVal("b", c.md, fm.md)) || (c.mp && fm.mp && !sameVal("pl", c.mp, fm.mp));
          row.fam = fm; row.state = diff ? "differs" : addMd || addMp ? "add" : "same";
          if (diff) row.note = (fm.md || "") + (fm.md && fm.mp ? ", " : "") + (fm.mp || "");
        }
      }
      if (!(row.key in st.rel)) st.rel[row.key] = row.state === "new" || row.state === "add";
      out.push(row);
    });
    P.kids.forEach(function (k, i) {
      var ch = endpoint(k.child), a = endpoint(k.a), b = endpoint(k.b), row = { key: "k" + i, kind: "kid", k: k, state: "new", note: "" };
      if (!ch.ok || !a.ok || !b.ok) row.state = "blocked";
      else if (ch.id) {
        var c = F.P.get(ch.id), pa = a.id, pb = b.id, ids = [pa, pb].filter(Boolean);
        var has = ids.filter(function (x) { return c.f === x || c.m === x; });
        if (has.length === ids.length) row.state = "same";
        else if ((c.f && ids.length && ids.every(function (x) { return x !== c.f && x !== c.m; })) || (c.m && ids.length && ids.every(function (x) { return x !== c.f && x !== c.m; })) && has.length === 0 && (c.f || c.m)) { row.state = "differs"; row.note = "Already has other parents"; }
      }
      if (!(row.key in st.rel)) st.rel[row.key] = row.state === "new";
      out.push(row);
    });
    return out;
  }
  function relOn(row) { return st.rel[row.key] && row.state !== "blocked" && row.state !== "same" && !(row.state === "differs" && row.kind === "kid"); }

  /* ---------- making the changes ---------- */
  var nid = function () { return "N" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  function counts() {
    var pl = st.parsed.people, n = { fresh: 0, upd: 0, facts: 0, rel: 0, ask: 0 };
    pl.forEach(function (pp) {
      var r = st.res[pp.id];
      if (r.m === "?") { n.ask++; return; }
      if (r.m === "new" && st.on[pp.id]) n.fresh++;
      if (r.m === "same") { var k = factRows(pp).filter(function (f) { return st.fact[f.key]; }).length; if (k) { n.upd++; n.facts += k; } }
    });
    relRows().forEach(function (row) { if (relOn(row)) n.rel++; });
    return n;
  }
  function apply() {
    var n = counts(); if (!n.fresh && !n.facts && !n.rel) return;
    var before = F.snapshot(), S = F.state, ids = {}, made = [], rows = relRows();
    st.parsed.people.forEach(function (pp) {
      var r = st.res[pp.id];
      if (r.m === "new" && st.on[pp.id]) {
        var p = { id: nid() + made.length, n: pp.name, sd: "" };
        if (pp.sex) p.s = pp.sex;
        if (pp.f.b) p.b = pp.f.b; ["pl", "dp", "bp", "cd", "k", "job", "bs", "ti"].forEach(function (k) { if (pp.f[k]) p[k] = pp.f[k]; });
        if (pp.f.dd) { p.d = 1; if (pp.f.dd !== "Yes") p.dd = pp.f.dd; } else if (pp.f.dp || pp.f.bp || pp.f.cd) p.d = 1;
        var sd = window.__frPrefs && window.__frPrefs.side ? window.__frPrefs.side() : ""; if (sd) p.sd = sd;
        S.people.push(p); ids[pp.id] = p.id; made.push(p);
      } else if (r.m === "same") {
        ids[pp.id] = r.t; var ex = F.P.get(r.t);
        factRows(pp).forEach(function (f) {
          if (!st.fact[f.key]) return;
          if (f.k === "s") ex.s = f.v;
          else if (f.k === "dd") { ex.d = 1; if (f.v !== "Yes") ex.dd = f.v; }
          else { ex[f.k] = f.v; if (f.k === "dp" || f.k === "bp" || f.k === "cd") ex.d = 1; }
        });
      }
    });
    var get = function (pp) { return pp ? ids[pp.id] || null : null; };
    var byId = function (id) { return S.people.filter(function (x) { return x.id === id; })[0]; };
    rows.forEach(function (row) {
      if (!relOn(row)) return;
      if (row.kind === "couple") {
        var a = get(row.a), b = get(row.b); if (!a || !b) return;
        var fm = S.fams.filter(function (f) { return f.p.indexOf(a) >= 0 && f.p.indexOf(b) >= 0; })[0];
        if (!fm) { fm = { p: [a, b], k: [] }; S.fams.push(fm); }
        if (row.c.md) fm.md = row.c.md; if (row.c.mp) fm.mp = row.c.mp;
      } else {
        var k = row.k, ch = get(k.child), pa = get(k.a), pb = get(k.b); if (!ch || (!pa && !pb)) return;
        var c = byId(ch), A = byId(pa), B = byId(pb), fa = pa, mo = pb;
        if (A && B) { if (A.s === "F" || B.s === "M") { fa = pb; mo = pa; } } else if (A) { if (A.s === "F") { fa = null; mo = pa; } else { fa = pa; mo = null; } }
        if (fa && !c.f) c.f = fa; if (mo && !c.m) c.m = mo;
        var fam = pa && pb ? S.fams.filter(function (f) { return f.p.indexOf(pa) >= 0 && f.p.indexOf(pb) >= 0; })[0] : S.fams.filter(function (f) { return f.p.length === 1 && f.p[0] === (pa || pb); })[0];
        if (!fam) { fam = { p: [pa, pb].filter(Boolean), k: [] }; S.fams.push(fam); }
        if (fam.k.indexOf(ch) < 0) fam.k.push(ch);
      }
    });
    /* new people join the side of whoever they are linked to */
    for (var pass = 0; pass < 4; pass++) made.forEach(function (p) {
      if (p.sd) return;
      var rel = [];
      S.fams.forEach(function (f) { if (f.p.indexOf(p.id) >= 0) rel = rel.concat(f.p, f.k); if (f.k.indexOf(p.id) >= 0) rel = rel.concat(f.p); });
      var hit = rel.map(byId).filter(function (x) { return x && x.sd && x.sd !== "b" && x.id !== p.id; })[0]; if (hit) p.sd = hit.sd;
    });
    var parts = [];
    if (n.fresh) parts.push(n.fresh === 1 ? "1 new person" : n.fresh + " new people");
    if (n.upd) parts.push(n.upd === 1 ? "filled in 1 person" : "filled in " + n.upd + " people");
    if (n.rel) parts.push(n.rel === 1 ? "1 family link" : n.rel + " family links");
    F.closeG(); F.commit("Pasted a paragraph: " + parts.join(", "), before);
    if (made[0]) try { F.select(made[0].id); } catch (e) {}
  }

  /* ---------- drawing it ---------- */
  function ppById(id) { return st.parsed.people.filter(function (x) { return x.id === id; })[0]; }
  function nm(pp) { return pp ? '<b data-i18n-skip>' + esc(pp.name) + "</b>" : ""; }
  function summary(pp) {
    var f = pp.f, bits = [];
    if (pp.sex) bits.push(SEXN[pp.sex]);
    if (f.b || f.pl) bits.push("Born " + [f.b, f.pl].filter(Boolean).join(", "));
    if (f.dd || f.dp) bits.push("Died " + [f.dd === "Yes" ? "" : f.dd, f.dp].filter(Boolean).join(", "));
    ["ti", "bp", "cd", "k", "job", "bs"].forEach(function (k) { if (f[k]) bits.push(FNAME[k] + ": " + f[k]); });
    return bits;
  }
  function personHTML(pp) {
    var r = st.res[pp.id], same = r.m === "same", ex = same ? F.P.get(r.t) : null;
    var opts = '<option value="new"' + (r.m === "new" ? " selected" : "") + ">Add as a new person</option>" +
      (r.m === "?" ? '<option value="?" selected>Choose who this is…</option>' : "") +
      pp.cand.map(function (c) { var p = c.p, sub = [p.b ? "b. " + (String(p.b).match(/\d{4}/) || [""])[0] : "", p.pl || ""].filter(Boolean).join(" · "); return '<option value="' + esc(p.id) + '"' + (same && r.t === p.id ? " selected" : "") + ">Same as " + esc(lab(p)) + (sub ? " (" + esc(sub) + ")" : "") + "</option>"; }).join("");
    var head = '<div class="ps-ph"><label class="ps-on"><input type="checkbox" data-pon="' + pp.id + '"' + (r.m === "new" ? (st.on[pp.id] ? " checked" : "") : " checked disabled") + ' aria-label="Include"></label>' +
      '<input type="text" class="ps-nm" data-pname="' + pp.id + '" value="' + esc(pp.name) + '" data-i18n-skip aria-label="Name">' +
      (pp.cand.length || r.m === "?" ? '<select class="ps-sel" data-pres="' + pp.id + '" aria-label="Who is this">' + opts + "</select>" : '<span class="ps-tag">New person</span>') + "</div>";
    var body = "";
    if (!ex) {
      var sm = summary(pp);
      var sexSel = '<label class="ps-sx">Sex <select data-psex="' + pp.id + '"><option value=""' + (!pp.sex ? " selected" : "") + '>Not stated</option><option value="M"' + (pp.sex === "M" ? " selected" : "") + '>Male</option><option value="F"' + (pp.sex === "F" ? " selected" : "") + ">Female</option></select></label>";
      body = (sm.length > (pp.sex ? 1 : 0) ? '<div class="ps-sum" data-i18n-skip>' + sm.filter(function (x) { return !/^(?:Male|Female)$/.test(x); }).map(function (x) { return esc(x); }).join(" · ") + "</div>" : "") + sexSel;
      if (r.m === "?") body = '<p class="ps-warn">Several people in the tree have this name. Pick who this is above, or choose “Add as a new person”.</p>' + body;
      else if (pp.cand.length) body = '<p class="ps-warn">Someone with a similar name is already in the tree. Check the list above before adding a second copy.</p>' + body;
    } else {
      var rows = factRows(pp);
      body = '<p class="ps-ex" data-i18n-skip><span class="ps-l">Already in the tree:</span> ' + esc(lab(ex)) + (ex.b ? " (b. " + esc(String(ex.b).match(/\d{4}/) || "") + ")" : "") + "</p>" +
        (rows.length ? '<table class="ps-t"><tbody>' + rows.map(function (f) {
          var lbl = f.status === "same" ? "already there" : f.status === "add" ? "adds" : "replace";
          return '<tr class="ps-' + f.status + '"><td><label><input type="checkbox" data-pfact="' + esc(f.key) + '"' + (st.fact[f.key] ? " checked" : "") + (f.status === "same" ? " disabled" : "") + "> " + esc(FNAME[f.k]) + '</label></td><td data-i18n-skip>' +
            (f.cur && f.status !== "same" ? '<span class="ps-old">' + esc(showV(f.k, f.cur)) + '</span> → ' : "") + "<b>" + esc(showV(f.k, f.v)) + '</b></td><td class="ps-st">' + lbl + "</td></tr>";
        }).join("") + "</tbody></table>" : '<p class="ps-mute">Nothing new about this person in the text.</p>');
    }
    return '<div class="ps-p' + (same ? " ps-same" : "") + '">' + head + body + "</div>";
  }
  function relHTML(row) {
    var line, S = { blocked: "Waiting for the person above", same: "Already in the tree", differs: row.kind === "kid" ? "Already has other parents, not changed" : "Differs from what is there now", add: "Fills in the marriage details", new: "" };
    if (row.kind === "couple") {
      var d = [row.c.md, row.c.mp].filter(Boolean).join(", ");
      line = nm(row.a) + " and " + nm(row.b) + " are partners" + (d ? ' <span class="ps-mute" data-i18n-skip>(' + esc(d) + ")</span>" : "");
    } else {
      var k = row.k;
      line = nm(k.child) + " is a child of " + nm(k.a) + (k.b ? " and " + nm(k.b) : "") + (k.assumed ? ' <span class="ps-mute">(other parent taken from the marriage above)</span>' : "");
    }
    var dis = row.state === "blocked" || row.state === "same" || (row.state === "differs" && row.kind === "kid");
    return '<label class="ps-r ps-' + row.state + '"><input type="checkbox" data-prel="' + row.key + '"' + (relOn(row) ? " checked" : "") + (dis ? " disabled" : "") + "><span>" + line + (S[row.state] ? ' <i class="ps-st">' + S[row.state] + "</i>" : "") + (row.state === "differs" && row.kind === "couple" && row.note ? ' <i class="ps-st" data-i18n-skip>(' + esc(row.note) + ")</i>" : "") + "</span></label>";
  }
  function reviewHTML() {
    if (!st.text.trim()) return '<p class="ps-mute">Type or paste some sentences above. The review appears here.</p>';
    var P = st.parsed, rows = relRows(), n = counts();
    if (!P.people.length && !P.unparsed.length) return '<p class="ps-mute">No people found yet. Try a sentence such as “Name married Name in 1950.”</p>';
    var h = "";
    if (P.people.length) h += '<section><h3><span>2</span>People (' + P.people.length + ")</h3>" + P.people.map(personHTML).join("") + "</section>";
    if (rows.length) h += '<section><h3><span>3</span>Family links (' + rows.length + ")</h3>" + rows.map(relHTML).join("") + "</section>";
    var notes = [];
    P.notes.forEach(function (x) {
      if (x.k === "count") notes.push("The text says " + x.said + " children but names " + x.named + ".");
      else if (x.k === "sex") notes.push("The text gives different sexes for the same name. The first was kept.");
      else if (x.k === "conflict") notes.push("The text gives two different values (" + FNAME[x.what] + ") for the same person. The first was kept.");
    });
    var seen = {}; notes = notes.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; });
    var sx = function (pp) { var r = st.res[pp.id], ex = r && r.m === "same" ? F.P.get(r.t) : null; return pp.sex || (ex && ex.s) || ""; };
    if (P.kids.some(function (k) { return k.b && (!sx(k.a) || !sx(k.b)) && sx(k.a) !== "M" && sx(k.b) !== "F" && !(sx(k.a) === "F") && !(sx(k.b) === "M"); }))
      notes.push("Where a parent's sex was not written, the first-named parent is placed as father and the second as mother. Set the sex on the person afterwards if that is not right.");
    if (notes.length) h += '<section class="ps-nt"><h3>Worth a look</h3><ul>' + notes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section>";
    if (P.unparsed.length) h += '<section class="ps-un"><h3>Not understood (nothing is saved from these)</h3><ul data-i18n-skip>' + P.unparsed.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section>";
    var say = [];
    if (n.fresh) say.push(n.fresh === 1 ? "1 new person" : n.fresh + " new people");
    if (n.upd) say.push(n.upd === 1 ? "details filled in for 1 person" : "details filled in for " + n.upd + " people");
    if (n.rel) say.push(n.rel === 1 ? "1 family link" : n.rel + " family links");
    h += '<div class="acts"><button class="btn pri" type="button" id="psGo"' + (say.length ? "" : " disabled") + '>Add to the tree</button><button class="btn" type="button" data-psclose="1">Cancel</button></div>' +
      '<p class="ps-note">' + (say.length ? "This will make: " + say.join(", ") + ". " : "Nothing ticked yet. ") + (n.ask ? n.ask + (n.ask === 1 ? " person still needs a choice. " : " people still need a choice. ") : "") + "One Undo puts everything back. Your text stays on this device.</p>";
    return h;
  }
  function open() {
    st = st || { text: "" };
    if (st.text) setup(); else { st.parsed = parseText("", nd); st.res = {}; st.on = {}; st.fact = {}; st.rel = {}; }
    F.openG('<h2>Paste a paragraph</h2><p class="ps-intro">Type or paste a few sentences about your family. The page reads them on this device, drafts the people and links, and shows you the list to check. Nothing is saved until you press the button.</p>' +
      '<div class="ps"><section><h3><span>1</span>Your text</h3><textarea id="psT" rows="6" spellcheck="false" placeholder="' + esc(EXAMPLE) + '" data-i18n-skip>' + esc(st.text) + '</textarea>' +
      '<div class="ps-ex2"><button class="btn" type="button" id="psEx">Try an example</button><span class="ps-mute">Works with sentences such as “A married B in 1950”, “They had three children: C, D and E”, “C was born about 1952 in Place”, “D died in 2010”.</span></div></section>' +
      '<div id="psR">' + reviewHTML() + "</div></div>", true);
    var t = $("psT"); if (t) t.focus();
  }
  function redraw() { var r = $("psR"); if (r) { var sc = r.closest("#gm,.gm,dialog,.modal") || null; r.innerHTML = reviewHTML(); } }

  var dup = $("bulkB") || $("dupB");
  if (dup) dup.insertAdjacentHTML("afterend", '<button class="nav" id="pasteB" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 10h7M8.5 14h7M8.5 17.5h4"/></svg>Paste a paragraph</button>');

  document.addEventListener("input", function (e) {
    if (!st || e.target.id !== "psT") return;
    st.text = e.target.value; clearTimeout(T);
    T = setTimeout(function () { if (!$("psR")) return; if (st.text.trim()) setup(); else { st.parsed = parseText("", nd); st.res = {}; st.on = {}; st.fact = {}; st.rel = {}; } redraw(); }, 350);
  });
  document.addEventListener("change", function (e) {
    if (!st || !$("psR")) return;
    var el = e.target, d = el.dataset || {};
    if (d.pon) { st.on[d.pon] = el.checked; redraw(); }
    else if (d.pfact) { st.fact[d.pfact] = el.checked; redraw(); }
    else if (d.prel) { st.rel[d.prel] = el.checked; redraw(); }
    else if (d.pres) { var pp = ppById(d.pres); st.res[d.pres] = el.value === "new" ? { m: "new" } : el.value === "?" ? { m: "?" } : { m: "same", t: el.value }; if (el.value === "new") st.on[d.pres] = true; redraw(); }
    else if (d.psex) { var q = ppById(d.psex); if (q) { q.sex = el.value; rematch(q); redraw(); } }
    else if (d.pname) { var q2 = ppById(d.pname), c = cleanName(el.value); if (q2 && c) { q2.name = c.name; q2.tokens = normKey(c.name).split(" "); rematch(q2); } redraw(); }
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b) return;
    if (b.id === "pasteB") { open(); return; }
    if (!st || !$("psR")) { return; }
    if (b.id === "psEx") { st.text = EXAMPLE; var t = $("psT"); if (t) t.value = EXAMPLE; setup(); redraw(); return; }
    if (b.id === "psGo") { apply(); return; }
    if (b.dataset.psclose) { F.closeG(); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.classList && e.target.classList.contains("ps-nm")) { e.preventDefault(); e.target.blur(); } }, true);

  var css = document.createElement("style"); css.setAttribute("data-keep", ""); css.id = "pasteCSS";
  css.textContent = [
    ".ps{display:flex;flex-direction:column;gap:14px}.ps-intro{margin-top:0}",
    ".ps section{border:1px solid var(--line);border-radius:10px;padding:12px 14px;background:var(--card)}",
    ".ps h3{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;font-weight:600}",
    ".ps h3 span{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--fern);color:var(--bg);font-size:12px}",
    ".ps textarea{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);padding:9px 11px;font:inherit;font-size:14px;line-height:1.5;resize:vertical;min-height:110px}",
    ".ps textarea:focus,.ps input:focus,.ps select:focus{outline:none;border-color:var(--fern)}",
    ".ps input[type=checkbox]{accent-color:var(--fern)}",
    ".ps input[type=text],.ps select{height:34px;border:1px solid var(--line);border-radius:7px;background:var(--bg);color:var(--ink);padding:0 8px;font:inherit;font-size:13.5px;box-sizing:border-box;min-width:0}",
    ".ps-ex2{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px}.ps-ex2 .btn{height:30px;font-size:12.5px;padding:0 10px}",
    ".ps-mute{color:var(--mute);font-size:12.5px}",
    ".ps-p{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:8px;background:var(--bg)}.ps-p.ps-same{border-left:3px solid var(--fern)}",
    ".ps-ph{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1.2fr);gap:8px;align-items:center}.ps-ph .ps-nm{font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:15px}",
    ".ps-tag{font-size:12px;color:var(--fern);font-weight:600}",
    ".ps-sum{margin:6px 0 0 26px;font-size:12.5px;color:var(--mute)}.ps-sx{display:flex;align-items:center;gap:6px;margin:6px 0 0 26px;font-size:12.5px;color:var(--mute)}.ps-sx select{height:28px;font-size:12.5px}",
    ".ps-warn{margin:6px 0 0 26px;font-size:12.5px;color:#9a5b00}",
    ".ps-ex{margin:6px 0 4px 26px;font-size:13px}.ps-l{color:var(--mute)}",
    ".ps-t{width:calc(100% - 26px);margin-left:26px;border-collapse:collapse;font-size:13px}.ps-t td{padding:4px 6px;border-top:1px solid color-mix(in srgb,var(--line) 60%,transparent);vertical-align:top}",
    ".ps-old{color:var(--mute);text-decoration:line-through}.ps-add b{color:var(--fern)}.ps-differs b{color:#9a5b00}.ps-same td{color:var(--mute)}.ps-st{font-size:12px;color:var(--mute);text-align:right;white-space:nowrap;font-style:normal}",
    ".ps-r{display:flex;gap:9px;align-items:flex-start;padding:6px 4px;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent);font-size:13.5px;cursor:pointer}.ps-r.ps-same,.ps-r.ps-blocked{color:var(--mute);cursor:default}.ps-r input{margin-top:3px}.ps-r i{font-size:12px;color:var(--mute)}",
    ".ps-r b,.ps-ph b{font-family:'Source Serif 4',Georgia,serif;font-weight:600}",
    ".ps-nt ul,.ps-un ul{margin:0;padding-left:18px;font-size:13px}.ps-un li{color:var(--mute)}",
    ".ps .acts{margin-top:2px}.ps-note{font-size:12.5px;color:var(--mute);margin:6px 0 0}",
    "@media(max-width:640px){.ps-ph{grid-template-columns:auto minmax(0,1fr)}.ps-ph .ps-sel,.ps-ph .ps-tag{grid-column:1/-1}.ps-sum,.ps-sx,.ps-warn,.ps-ex{margin-left:0}.ps-t{width:100%;margin-left:0}}"
  ].join("");
  document.head.appendChild(css);
})();
