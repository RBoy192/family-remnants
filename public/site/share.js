// Website helpers for the tree pages (see src/worker.js):
// 1. Stands in for the claude.ai artifact helpers the page already calls, so
//    "Save for everyone" and the download buttons work on the website.
// 2. Reworks the side menu for the website: "Tools" (with Share, which opens a
//    pop-up) and an account button holding Tools, Settings, My trees and Log out.
(function () {
  // the English of a piece of text, even when the page is shown in another language (site/i18n.js)
  function enText(n) {
    var t = n && n.nodeType === 1 && n.childNodes.length === 1 ? n.firstChild : n;
    return window.__i18n && t && t.nodeType === 3 ? window.__i18n.src(t) : (n ? n.textContent : "");
  }
  var S = window.__SITE || { mode: "local", version: 0, base: "" };
  // signed-out visitors get a plain page: the tree, Log in, and just the name in the details pane
  // (on an edit link they keep every field, so they can edit once they've given their name)
  if (!S.user) document.documentElement.classList.add("fr-guest");
  // view links always get the plain page, signed in or not: the site sends them only names and family links
  if (S.mode === "view" || (!S.user && S.mode !== "edit" && S.mode !== "own")) document.documentElement.classList.add("fr-lite");
  // the owner chose to show full details of people who have passed away (the site sends those details only for them)
  if (S.mode === "view" && S.pp) document.documentElement.classList.add("fr-pp");

  function err(code) { var e = new Error(code); e.code = code; return e; }

  async function post(path, body, method) {
    var r = await fetch(path, { method: method || "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw err(j.error || "http_" + r.status);
    return j;
  }

  // the stored files a tree points at (their ids only), so the site can drop the ones nothing uses
  function fileIds(text) { var seen = {}, out = [], m, re = /"fk":"([a-f0-9]{32})"/g; while ((m = re.exec(text))) if (!seen[m[1]]) { seen[m[1]] = 1; out.push(m[1]); } return out; }
  // what a save sends: the tree itself, or on a Vault tree the tree scrambled in this browser (public/site/vault.js)
  async function saveBody(data, extra) {
    var b = { base: S.version };
    if (S.vault) { var tx = JSON.stringify(data); b.enc = await window.__frVault.seal(tx); b.n = (data && data.people ? data.people.length : 0); b.files = fileIds(tx); } else b.data = data;
    if (extra) for (var k in extra) b[k] = extra[k];
    return b;
  }

  // the family page and the starter page (every other tree) keep their working copy under different keys
  var DRAFT_KEYS = ["family-archive-draft-v1", "family-remnants-blank-draft-v1"];
  function pageData() {
    var el = document.getElementById("family-data"), text = el ? el.textContent : "{}";
    var h = 0; for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    for (var n = 0; n < DRAFT_KEYS.length; n++) { try { var d = JSON.parse(localStorage.getItem(DRAFT_KEYS[n]) || "null"); if (d && d.base === String(h) && d.data) return d.data; } catch (e) {} }
    return JSON.parse(text);
  }

  // "Make this mine" (blank starter tree at /start): the tree a visitor builds before they have an account.
  // The page already keeps its working copy in localStorage after every edit. Going to sign up or log in, we
  // also put a copy under MINE (not tied to this build of the page), and once they're signed in /start?save=1
  // saves that copy as a new tree in their account and opens it. The copies are cleared only after it's saved.
  var SAVE_NEXT = "/start?save=1", MINE = "family-remnants-mine-v1";
  var starter = S.mode === "local" && !S.base;
  function stash() {
    var st = window.__tree && window.__tree.state;
    try { localStorage.setItem(MINE, JSON.stringify({ t: Date.now(), data: st || pageData() })); } catch (e) {}
  }
  function stashed() { try { var d = JSON.parse(localStorage.getItem(MINE) || "null"); return d && d.data && Array.isArray(d.data.people) ? d.data : null; } catch (e) { return null; } }
  function hasWork() { // anything added to the blank tree yet?
    var st = window.__tree && window.__tree.state;
    return !!(st && ((st.people || []).length > 1 || (st.fams || []).length || (st.people && st.people[0] && st.people[0].n && st.people[0].n !== "Your name")));
  }
  function toAccount(kind) { stash(); location.href = "/" + kind + "?next=" + encodeURIComponent(SAVE_NEXT); }
  async function saveOnline(data) {
    if (!S.user) { toAccount("signup"); return; }
    var j = await post("/api/trees", { data: data });
    // saved: the blank tree starts fresh next time
    try { localStorage.removeItem(MINE); DRAFT_KEYS.forEach(function (k) { if (k !== DRAFT_KEYS[0]) localStorage.removeItem(k); }); } catch (e) {}
    location.href = j.url;
  }

  // ---- 1. stand-ins for the artifact helpers ----
  function downloads() {
    return { save: async function (o) {
      var type = /\.html?$/.test(o.filename) ? "text/html" : /\.json$/.test(o.filename) ? "application/json" : "text/plain";
      var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([o.data], { type: type })); a.download = o.filename;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } };
  }
  function artifact() {
    return { publish: async function (html) {
      var m = html.match(/<script type="application\/json" id="family-data">([\s\S]*?)<\/script>/);
      if (!m) throw err("no_data");
      var data = JSON.parse(m[1]);
      if (S.mode === "local") return saveOnline(data);
      if (S.mode === "view") throw err("not_writer");
      try {
        var j = await post(S.base + "/api/save", await saveBody(data));
        S.version = j.version; location.reload();
      } catch (e) {
        if (e.code === "conflict") setTimeout(function () { location.reload(); }, 2500);
        if (e.code === "http_401" || e.code === "http_403") throw err("not_writer");
        throw e;
      }
    } };
  }
  window.claude = window.claude || {};
  window.claude.use = async function (name) { return name === "downloads" ? downloads() : name === "artifact" ? artifact() : null; };

  // ---- 2. side menu: Tools, Share pop-up, account button ----
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") el.textContent = attrs[k]; else if (k === "html") el.innerHTML = attrs[k]; else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]); else el.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function btn(label, fn, cls) { return h("button", { type: "button", class: "btn" + (cls ? " " + cls : ""), text: label, onclick: fn }); }
  function copyBtn(input) {
    return btn("Copy link", async function (e) {
      try { await navigator.clipboard.writeText(input.value); } catch (x) { input.select(); document.execCommand("copy"); }
      e.target.textContent = "Copied!"; setTimeout(function () { e.target.textContent = "Copy link"; }, 1600);
    }, "pri");
  }
  // a "QR code" button beside a link (public/site/qr.js), when that script has loaded
  function qrBtn(url, kind, title, sub) { return window.__qr ? window.__qr.button(url, kind, title, sub) : null; }
  function linkBox(url) { return h("input", { type: "text", readonly: "", value: url, "aria-label": "Link", onfocus: function (e) { e.target.select(); } }); }
  var ICON = {
    add2: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M18 7v6M15 10h6"/></svg>',
    review: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.3l2.6 2.6 5-5.4"/></svg>',
    shareS: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6.5" cy="12" r="2.4"/><circle cx="17.5" cy="6" r="2.4"/><circle cx="17.5" cy="18" r="2.4"/><path d="M8.6 10.8l6.8-3.6M8.6 13.2l6.8 3.6"/></svg>',
    star: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    share: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    eye: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    pen: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    trees: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21v-7M12 14l-4-3M12 12l4-3M12 3v9"/><circle cx="12" cy="3" r="1.5"/><circle cx="7" cy="10" r="1.5"/><circle cx="17" cy="8" r="1.5"/></svg>',
    install: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3M10.5 18.5h3"/></svg>',
    out: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/></svg>',
    lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    keep: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    backup: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
    login: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M14 17l5-5-5-5M19 12H8"/></svg>',
  };

  // ---- the Share pop-up ----
  var modal, body, errBox, lastFocus;
  function fail(e) { errBox.textContent = (e.code === "not_saved_yet") ? "That person isn't saved online yet. Wait until the tree says Synced, then try again." : "That didn't work (" + (e.code || e.message) + "). Please try again."; }

  // "Share from here" (card right-click menu): links that open the tree at one person
  var fromId = null;
  function personName(id) {
    var st = window.__tree && window.__tree.state, ps = st && st.people || [];
    for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return ps[i].n || (ps[i].k || "this person");
    return "someone no longer in the tree";
  }
  // opens the main Share with family page with "Invite someone" ready: type who it's for, and the link
  // opens the tree at the card it was started from (members.start)
  window.__shareFrom = function (id) {
    invitePick = { role: "view", start: id, from: true };
    openShare(null);
    setTimeout(function () {
      var f = body && body.querySelector(".fr-invite"); if (!f) return;
      f.scrollIntoView({ block: "center" }); f.classList.add("fr-flash");
      setTimeout(function () { f.classList.remove("fr-flash"); }, 1800);
      var n = f.querySelector(".fr-iname"); if (n) n.focus();
    }, 60);
  };
  // "Ask them to fill in": a link for one person that opens a form with only their own details (worker askRoute)
  var askId = null;
  window.__askFill = function (id) { openShare(id, true); };

  // signed out: preview of what each faded side-menu item does (shown instead of a plain "log in" prompt)
  var PV = {"homes": {"n": "Households", "t": "See who lives where, together", "d": "Group your relatives by home, so a glance shows who shares a roof, a street or a country.", "p": ["Every household as a card, with its members", "Move people between homes as life changes", "Print a Christmas-card address list"], "a": "<svg viewBox=\"0 0 300 190\"><g stroke=\"currentColor\" fill=\"none\"><rect x=\"14\" y=\"14\" width=\"130\" height=\"76\" rx=\"8\" fill=\"var(--paper)\" stroke=\"var(--frame)\"/><rect x=\"156\" y=\"14\" width=\"130\" height=\"76\" rx=\"8\" fill=\"var(--paper)\" stroke=\"var(--frame)\"/><rect x=\"14\" y=\"102\" width=\"130\" height=\"76\" rx=\"8\" fill=\"var(--paper)\" stroke=\"var(--frame)\"/></g><g class=\"s\"><text x=\"26\" y=\"38\" font-size=\"13\" font-weight=\"600\">Oak Lane home</text><text x=\"168\" y=\"38\" font-size=\"13\" font-weight=\"600\">Harbour St flat</text><text x=\"26\" y=\"126\" font-size=\"13\" font-weight=\"600\">The cottage</text></g><g class=\"m\" font-size=\"11\"><text x=\"26\" y=\"58\">Pat, Lee, 2 children</text><text x=\"168\" y=\"58\">Quinn, Blake</text><text x=\"26\" y=\"146\">Rowan</text></g><circle cx=\"30\" cy=\"74\" r=\"5\" fill=\"var(--sblue)\"/><circle cx=\"46\" cy=\"74\" r=\"5\" fill=\"var(--zochre)\"/><circle cx=\"62\" cy=\"74\" r=\"5\" fill=\"var(--leaf)\"/><circle cx=\"172\" cy=\"74\" r=\"5\" fill=\"var(--sblue)\"/><circle cx=\"188\" cy=\"74\" r=\"5\" fill=\"var(--zochre)\"/><circle cx=\"30\" cy=\"162\" r=\"5\" fill=\"var(--zochre)\"/></svg>"}, "gaps": {"n": "Missing info and mistakes", "t": "Find what is missing or looks wrong", "d": "A checklist of holes and slips in your tree, with a one-tap fix beside each.", "p": ["Missing birth dates, parents and photos", "Children born before their parents", "Place names spelled two different ways"], "a": "<div class=\"list\"><div><i style=\"background:#c0392b\"></i>Born before parent: Sample Person</div><div><i style=\"background:var(--zochre)\"></i>No birth year: 4 people</div><div><i style=\"background:var(--zochre)\"></i>\"Springfeld\" and \"Springfield\"</div><div><i></i>No photo: 7 people</div></div>"}, "stats": {"n": "Statistics", "t": "Your family in numbers", "d": "Counts and patterns drawn from your tree, updated as you add people.", "p": ["People per generation, oldest to youngest", "Most common names and birthplaces", "Average lifespan and family size"], "a": "<svg viewBox=\"0 0 300 190\"><g stroke=\"var(--line)\"><path d=\"M20 160H290M20 120H290M20 80H290M20 40H290\"/></g><g fill=\"var(--fern)\"><rect x=\"34\" y=\"120\" width=\"30\" height=\"40\" rx=\"3\"/><rect x=\"82\" y=\"84\" width=\"30\" height=\"76\" rx=\"3\"/><rect x=\"130\" y=\"44\" width=\"30\" height=\"116\" rx=\"3\"/><rect x=\"178\" y=\"70\" width=\"30\" height=\"90\" rx=\"3\"/><rect x=\"226\" y=\"104\" width=\"30\" height=\"56\" rx=\"3\"/></g><g class=\"m\" font-size=\"10\"><text x=\"38\" y=\"177\">Gen 1</text><text x=\"86\" y=\"177\">Gen 2</text><text x=\"134\" y=\"177\">Gen 3</text><text x=\"182\" y=\"177\">Gen 4</text><text x=\"230\" y=\"177\">Gen 5</text></g><text x=\"20\" y=\"22\" class=\"s\" font-size=\"14\" font-weight=\"600\">People per generation</text></svg>"}, "fan": {"n": "Fan chart", "t": "Your ancestors as a fan", "d": "See every generation of your ancestry in one round picture, with your side and your partner’s side in their own colours.", "p": ["Tap any slice to jump to that person", "Switch between half and full circle", "Save it as a picture or poster"], "a": "<svg viewBox=\"0 0 300 170\"><g stroke=\"var(--card)\" stroke-width=\"2\"><path d=\"M150 160L30 160A120 120 0 0 1 65 75Z\" fill=\"var(--sblue)\" opacity=\".35\"/><path d=\"M150 160L65 75A120 120 0 0 1 150 40Z\" fill=\"var(--sblue)\" opacity=\".6\"/><path d=\"M150 160L150 40A120 120 0 0 1 235 75Z\" fill=\"var(--zochre)\" opacity=\".6\"/><path d=\"M150 160L235 75A120 120 0 0 1 270 160Z\" fill=\"var(--zochre)\" opacity=\".35\"/><path d=\"M150 160L60 160A90 90 0 0 1 150 70Z\" fill=\"var(--sblue)\" opacity=\".8\"/><path d=\"M150 160L150 70A90 90 0 0 1 240 160Z\" fill=\"var(--zochre)\" opacity=\".8\"/></g><circle cx=\"150\" cy=\"160\" r=\"32\" fill=\"var(--card)\" stroke=\"var(--frame)\"/><text x=\"150\" y=\"164\" text-anchor=\"middle\" font-size=\"11\" class=\"s\">You</text></svg>"}, "time": {"n": "Timeline", "t": "Family history in date order", "d": "Births, marriages and moves laid out along one line, so you can see what happened when.", "p": ["Filter by branch or by person", "World events beside your own story", "Spot long gaps between generations"], "a": "<svg viewBox=\"0 0 300 190\"><defs><linearGradient id=\"tlb\"><stop offset=\"0.45\" style=\"stop-color:light-dark(#a9c6ea,#7f9fc7)\"/><stop offset=\"1\" style=\"stop-color:light-dark(#a9c6ea,#7f9fc7);stop-opacity:0\"/></linearGradient><linearGradient id=\"tlp\"><stop offset=\"0.45\" style=\"stop-color:light-dark(#eeb3cc,#c98aa6)\"/><stop offset=\"1\" style=\"stop-color:light-dark(#eeb3cc,#c98aa6);stop-opacity:0\"/></linearGradient></defs><g stroke=\"var(--line)\" stroke-width=\"0.6\" opacity=\".7\"><path d=\"M109.9 20V180\"/><path d=\"M165.3 20V180\"/><path d=\"M220.7 20V180\"/><path d=\"M276.2 20V180\"/></g><g class=\"m\" font-size=\"7.5\"><text x=\"111.9\" y=\"15\">1900</text><text x=\"167.3\" y=\"15\">1940</text><text x=\"222.7\" y=\"15\">1980</text><text x=\"252.2\" y=\"15\">2020</text></g><path d=\"M276.2 20V180\" stroke=\"var(--mute)\" stroke-width=\"0.9\" stroke-dasharray=\"2 2\"/><text x=\"6\" y=\"37\" font-size=\"8.5\" font-weight=\"600\" class=\"s\">Sample Person</text><rect x=\"102.9\" y=\"29\" width=\"101.2\" height=\"10\" rx=\"5\" style=\"fill:light-dark(#a9c6ea,#7f9fc7)\" /><text x=\"6\" y=\"59\" font-size=\"8.5\" font-weight=\"600\" class=\"s\">Sample Partner</text><rect x=\"108.5\" y=\"51\" width=\"105.3\" height=\"10\" rx=\"5\" style=\"fill:url(#tlp)\" /><text x=\"6\" y=\"81\" font-size=\"8.5\" font-weight=\"600\" class=\"s\">Sample Parent</text><rect x=\"148.7\" y=\"73\" width=\"98.4\" height=\"10\" rx=\"5\" style=\"fill:light-dark(#a9c6ea,#7f9fc7)\" /><text x=\"6\" y=\"103\" font-size=\"8.5\" font-weight=\"600\" class=\"s\">Sample Aunt</text><rect x=\"152.8\" y=\"95\" width=\"123.4\" height=\"10\" rx=\"5\" style=\"fill:light-dark(#eeb3cc,#c98aa6)\" /><text x=\"6\" y=\"125\" font-size=\"8.5\" font-weight=\"600\" class=\"s\">Sample Sibling</text><rect x=\"187.5\" y=\"117\" width=\"88.7\" height=\"10\" rx=\"5\" style=\"fill:light-dark(#a9c6ea,#7f9fc7)\" /><text x=\"6\" y=\"147\" font-size=\"8.5\" font-weight=\"600\" class=\"s\">Sample Cousin</text><rect x=\"226.3\" y=\"139\" width=\"49.9\" height=\"10\" rx=\"5\" style=\"fill:light-dark(#eeb3cc,#c98aa6)\" /><text x=\"6\" y=\"169\" font-size=\"8.5\" font-weight=\"600\" class=\"s\">Sample Child</text><rect x=\"265.1\" y=\"161\" width=\"11.1\" height=\"10\" rx=\"5\" style=\"fill:light-dark(#a9c6ea,#7f9fc7)\" /></svg>"}, "files": {"n": "Files", "t": "Keep documents with the people they belong to", "d": "Attach photos, certificates and letters to a person, then find them all in one place.", "p": ["Photos, PDFs and scans, up to 20 MB free", "Every file stays linked to its person", "See how much space is left"], "a": "<div class=\"list\"><div>📄 Birth certificate.pdf <span class=\"m\" style=\"margin-left:auto\">Sample Person</span></div><div>🖼 Wedding 1948.jpg <span class=\"m\" style=\"margin-left:auto\">Sample Couple</span></div><div>✉ Letter from the ship.pdf <span class=\"m\" style=\"margin-left:auto\">Sample Person</span></div><div style=\"display:block\"><div style=\"height:6px;border:0;padding:0;background:var(--line);border-radius:3px\"><div style=\"width:35%;height:6px;background:var(--fern);border-radius:3px\"></div></div><div class=\"m\" style=\"margin-top:4px;font-size:11px\">7 MB of 20 MB used</div></div></div>"}, "extras": {"n": "Extras", "t": "More ways to explore", "d": "A shelf of extra views, all drawn from the tree you already have.", "p": ["Map: where your family has lived", "Interviews: questions to ask your elders", "All families: every tree in one place", "How are we related? Find the path between two people"], "a": "<div class=\"list\"><div>Map</div><div>Interviews</div><div>All families</div><div>How are we related?</div></div>"}, "tools": {"n": "More", "t": "Look after your tree", "d": "Everything for sharing, importing, tidying and protecting your tree.", "p": ["Share with relatives, view or edit", "Import or export a GEDCOM file", "History and undo, backups, find duplicates", "Print a report or a family book"], "a": "<div class=\"list\"><div><i></i>Share with family</div><div><i></i>Import or export</div><div><i></i>History and undo</div><div><i></i>Find duplicates</div><div><i></i>Print a report</div><div><i></i>Passphrase lock</div></div>"}};
  var lockKey = null;
  var panel = null; // "backups": the same pop-up shows the Backups page
  var lockOpen = false;
  // chart-style previews (Ladder, Ring, Starburst): a person has exactly 2 parents and 4 grandparents, so each sample shows 2 then 4
  (function () {
    var C = ["var(--sblue)", "var(--zochre)"], f = function (n) { return Math.round(n * 10) / 10; };
    // shared drawing bits: names sit in rounded pills like the real charts (placeholder names only)
    function pill(cx, cy, w, h, name, col, fs, rot) {
      var t = rot == null ? "" : ' transform="rotate(' + f(rot) + " " + f(cx) + " " + f(cy) + ')"';
      return '<g' + t + '><rect x="' + f(cx - w / 2) + '" y="' + f(cy - h / 2) + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '" fill="var(--card)" stroke="' + col + '" stroke-width="1.3"/><text x="' + f(cx) + '" y="' + f(cy + fs * .34) + '" text-anchor="middle" font-size="' + fs + '" class="s">' + name + '</text></g>';
    }
    var NEUT = "var(--leaf)";
    function ladder() {
      var o = '<svg viewBox="0 0 300 190">', nm = [["Ash", "Mara"], ["Sky", "Lena"]], gn = [["Jade", "Fern", "Reed", "Lark"], ["Yusuf", "Hana", "Finn", "Dina"]];
      var py = [52, 138], gy = [32, 72, 118, 158];
      [-1, 1].forEach(function (d, i) {
        var X = function (x) { return 150 + d * x; }, c = C[i];
        o += '<g fill="none" stroke="' + c + '" stroke-width="1.6"><path d="M' + X(38) + ' 95H' + X(44) + 'V' + py[0] + 'H' + X(50) + 'M' + X(44) + ' 95V' + py[1] + 'H' + X(50) + '"/>';
        py.forEach(function (y, k) { o += '<path d="M' + X(86) + " " + y + "H" + X(91) + "V" + gy[k * 2] + "H" + X(96) + "M" + X(91) + " " + y + "V" + gy[k * 2 + 1] + "H" + X(96) + '"/>'; });
        o += '</g>';
        py.forEach(function (y, k) { o += pill(X(68), y, 36, 16, nm[i][k], c, 7); });
        gy.forEach(function (y, k) { o += pill(X(114), y, 36, 16, gn[i][k], c, 6.5); });
      });
      o += '<path d="M148 95H152" stroke="var(--leaf)" stroke-width="1.6"/>' + pill(130, 95, 36, 16, "You", NEUT, 7.5) + pill(170, 95, 36, 16, "Partner", NEUT, 7);
      return o + '</svg>';
    }
    // Ring and Starburst: couple in the middle, his side in blue on the left, hers in ochre on the right (made-up names only).
    // Each mimics its real chart: Ring = faint dotted generation rings, curved elbow lines, names turned along the radius;
    // Starburst = no rings, straight lines from each person to their parents, names level in pills, arms of uneven length.
    var D = Math.PI / 180, pw = function (s, fs) { return Math.round(s.length * fs * .56 + 9); };
    var SH = [["var(--sblue)", "color-mix(in srgb,var(--sblue) 70%,#3a8fa0)", "color-mix(in srgb,var(--sblue) 72%,#7a5fb0)"], ["var(--zochre)", "color-mix(in srgb,var(--zochre) 72%,#b8a030)", "color-mix(in srgb,var(--zochre) 75%,#c0553a)"]];
    function couple(lw, rw, cy) {
      return '<path d="M' + (150 - 3) + " " + cy + "H" + (150 + 3) + '" stroke="var(--leaf)" stroke-width="1.6"/>' + pill(150 - 3 - lw / 2, cy, lw, 13, "You", NEUT, 6.8) + pill(150 + 3 + rw / 2, cy, rw, 13, "Partner", NEUT, 6.8);
    }
    function ring() {
      var cx = 150, cy = 95, R = [50, 79, 106], W = [2.4, 1.6, 1.1], FS = [6.8, 6.2, 5.8], o = '<svg viewBox="0 0 300 190">', ln = "", pl = "";
      var pt = function (r, a) { return f(cx + r * Math.cos(a * D)) + " " + f(cy + r * Math.sin(a * D)); };
      o += '<g fill="none" stroke="var(--mute)" stroke-width=".7" stroke-dasharray="1 3" opacity=".55">' + R.map(function (r) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>'; }).join("") + '</g>';
      // [name, angle, generation, side, parent index (-1 = the couple)]
      var N = [["Ash", 214, 0, 0, -1], ["Mara", 146, 0, 0, -1], ["Sky", 326, 0, 1, -1], ["Lena", 34, 0, 1, -1],
        ["Jade", 197, 1, 0, 0], ["Fern", 233, 1, 0, 0], ["Reed", 163, 1, 0, 1], ["Lark", 127, 1, 0, 1],
        ["Yusuf", 307, 1, 1, 2], ["Hana", 343, 1, 1, 2], ["Finn", 17, 1, 1, 3], ["Dina", 53, 1, 1, 3],
        ["Orla", 190, 2, 0, 4], ["Theo", 204, 2, 0, 4], ["Ines", 350, 2, 1, 9], ["Bea", 9, 2, 1, 10], ["Cass", 24, 2, 1, 10]];
      var start0 = [150 - 3 - 28, 150 + 3 + 36];
      N.forEach(function (n, i) {
        var g = n[2], r = R[g], w = Math.max(pw(n[0], FS[g]), 20), col = SH[n[3]][g === 0 ? 0 : (i % 2) + 1], par = N[n[4]];
        n.w = w; n.col = col;
        var inner = r - w / 2, ar = inner - 4, pa = par ? par[1] : (n[3] ? 0 : 180), s;
        if (par) s = "M" + pt(R[par[2]] + par.w / 2, pa); else s = "M" + f(start0[n[3]]) + " " + cy;
        var sweep = ((n[1] - pa + 540) % 360) - 180 > 0 ? 1 : 0;
        ln += '<path stroke="' + (par ? par.col : col) + '" stroke-width="' + W[g] + '" d="' + s + "L" + pt(ar, pa) + "A" + ar + " " + ar + " 0 0 " + sweep + " " + pt(ar, n[1]) + "L" + pt(inner, n[1]) + '"/>';
        var c = [cx + r * Math.cos(n[1] * D), cy + r * Math.sin(n[1] * D)], rot = Math.cos(n[1] * D) < 0 ? n[1] + 180 : n[1];
        pl += pill(c[0], c[1], w, g ? 9.5 : 11, n[0], col, FS[g], rot);
      });
      return o + '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' + ln + '</g>' + couple(28, 36, cy) + pl + '</svg>';
    }
    function burst() {
      var o = '<svg viewBox="0 0 300 190">', ln = "", pl = "";
      // [name, x, y, side, parent index (-1 = the couple's own pill), generation]; straight arms, some branches go back further than others
      var N = [["Ash", 112, 55, 0, -1, 0], ["Mara", 104, 136, 0, -1, 0], ["Sky", 198, 46, 1, -1, 0], ["Lena", 196, 132, 1, -1, 0],
        ["Jade", 60, 38, 0, 0, 1], ["Fern", 122, 18, 0, 0, 1], ["Reed", 52, 116, 0, 1, 1], ["Lark", 120, 170, 0, 1, 1],
        ["Yusuf", 248, 28, 1, 2, 1], ["Hana", 176, 14, 1, 2, 1], ["Finn", 250, 112, 1, 3, 1], ["Dina", 226, 170, 1, 3, 1],
        ["Orla", 26, 64, 0, 4, 2], ["Theo", 22, 18, 0, 4, 2], ["Ines", 28, 150, 0, 6, 2], ["Bea", 276, 150, 1, 10, 2], ["Cass", 278, 78, 1, 10, 2]];
      var W = [2.4, 1.5, 1.1], FS = [6.6, 6, 5.6], home = [[133, 95], [169, 95]];
      N.forEach(function (n, i) {
        var g = n[5], col = SH[n[3]][g === 0 ? 0 : (i % 2) + 1], par = N[n[4]], fr = par ? [par[1], par[2]] : home[n[3]];
        n.col = col;
        ln += '<path stroke="' + (par ? par.col : col) + '" stroke-width="' + W[g] + '" d="M' + fr[0] + " " + fr[1] + "L" + n[1] + " " + n[2] + '"/>';
        pl += pill(n[1], n[2], pw(n[0], FS[g]), g ? 10 : 11.5, n[0], col, FS[g]);
      });
      return o + '<g fill="none" stroke-linecap="round">' + ln + '</g>' + couple(30, 38, 95) + pl + '</svg>';
    }
    function present() {
      return '<svg viewBox="0 0 300 190"><rect x="20" y="14" width="260" height="140" rx="10" fill="var(--card)" stroke="var(--frame)" stroke-width="2"/><rect x="104" y="166" width="92" height="8" rx="4" fill="var(--frame)"/><rect x="118" y="46" width="64" height="58" rx="8" fill="var(--paper)" stroke="var(--leaf)" stroke-width="2"/><circle cx="150" cy="68" r="11" fill="var(--sblue)" opacity=".7"/><rect x="128" y="86" width="44" height="6" rx="3" fill="var(--frame)"/><g fill="var(--card)" stroke="var(--frame)"><rect x="40" y="62" width="48" height="26" rx="6"/><rect x="212" y="62" width="48" height="26" rx="6"/></g><g fill="var(--zochre)" opacity=".7"><circle cx="52" cy="75" r="5"/><circle cx="224" cy="75" r="5"/></g><g fill="var(--frame)"><circle cx="138" cy="130" r="3"/><circle cx="150" cy="130" r="4" fill="var(--leaf)"/><circle cx="162" cy="130" r="3"/></g></svg>';
    }
    function years() {
      var o = '<svg viewBox="0 0 300 190"><g fill="none" stroke="var(--frame)" stroke-width="1.6"><path d="M150 36V50M150 74L90 94M150 74L210 94"/></g>';
      [[150, 24, 0], [90, 106, 0], [210, 106, 1]].forEach(function (q) { o += '<rect x="' + (q[0] - 26) + '" y="' + (q[1] - 12) + '" width="52" height="26" rx="6" fill="var(--card)" stroke="var(--frame)"/><circle cx="' + (q[0] - 12) + '" cy="' + q[1] + '" r="5" fill="' + C[q[2]] + '"/>'; });
      return o + '<rect x="30" y="150" width="240" height="6" rx="3" fill="var(--line)"/><rect x="30" y="150" width="150" height="6" rx="3" fill="var(--fern)"/><circle cx="180" cy="153" r="9" fill="var(--card)" stroke="var(--fern)" stroke-width="2.5"/><text x="30" y="178" font-size="10" class="m">1920</text><text x="270" y="178" font-size="10" class="m" text-anchor="end">2020</text><text x="180" y="134" font-size="12" font-weight="600" text-anchor="middle" class="s">1968</text></svg>';
    }
    PV.ladder = { n: "Ladder", t: "Your ancestors as a ladder", d: "Draw your tree as a tidy ladder: you and your partner in the middle, each side's parents next, and each earlier generation in its own column.", p: ["Every branch lines up, so you can read straight across", "Tap any name to open that person", "Show a few generations or all of them"], a: ladder() };
    PV.ring = { n: "Ring", t: "Your ancestors in rings", d: "See your family as rings around you: you and your partner in the middle, each side's parents on the first ring, grandparents on the next, and so on outwards.", p: ["Each ring is one generation further back", "Tap any name to jump to that person", "Zoom and drag to explore big trees"], a: ring() };
    PV.burst = { n: "Starburst", t: "Your ancestors as a starburst", d: "Spread your family out from the middle like a star, with a straight line from each person to their parents. Good for seeing how far back each branch goes.", p: ["Longer arms show branches that go further back", "Tap any name to jump to that person", "Zoom and drag to explore big trees"], a: burst() };

    PV.present = { n: "Present", t: "Show your tree on the big screen", d: "Fill a TV with your family, one person at a time, for gatherings and holidays. It is view-only, so nothing gets changed by accident.", p: ["A slow tour of everyone on your tree", "Full screen, with no menus in the way", "Pause, skip ahead or look around any time"], a: present() };
    PV.years = { n: "Years", t: "Watch your family grow through the years", d: "Slide through time and see who was alive in each year, from the oldest births to today.", p: ["Drag the slider, or press play", "See births, marriages and passings appear", "Spot long gaps between generations"], a: years() };
    // Plus previews for signed-in free accounts (sample art uses made-up names; every person has 2 parents)
    (function () {
      var S0 = function (b) { return '<svg viewBox="0 0 300 190">' + b + '</svg>'; }, card = function (x, y, w, hh, c) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="7" fill="var(--card)" stroke="' + (c || "var(--frame)") + '" stroke-width="1.6"/>'; };
      var rows = function (items, y0, x, dy) { return items.map(function (t, i) { return '<text x="' + x + '" y="' + (y0 + i * dy) + '" font-size="12" class="' + (i ? "m" : "s") + '">' + t + '</text>'; }).join(""); };
      PV.map = { n: "Map", t: "See where your family has lived", d: "Every birthplace and home on one map, so you can follow your family across towns and countries.", p: ["Pins for births, homes and graves", "A heat map of where most people were born", "Follow a branch as it moves over the generations"], a: S0('<path d="M30 120C40 60 100 30 150 50S250 40 270 100C250 160 170 170 120 160S40 170 30 120Z" fill="var(--paper)" stroke="var(--frame)" stroke-width="1.6"/><g fill="var(--sblue)"><circle cx="90" cy="90" r="7"/><circle cx="110" cy="112" r="5"/></g><g fill="var(--zochre)"><circle cx="190" cy="80" r="7"/><circle cx="215" cy="115" r="5"/></g><circle cx="150" cy="130" r="22" fill="var(--fern)" opacity=".25"/><circle cx="150" cy="130" r="8" fill="var(--fern)"/><text x="160" y="152" font-size="11" class="m">Harbour Town</text>') };
      PV.interview = { n: "Interviews", t: "Ask your elders the right questions", d: "Ready-made questions for the older relatives in your tree. Type or record the answers, and each one is saved as a story.", p: ["36 ready-made questions to start with", "Record answers by voice as they talk", "Print the questions to take to a visit"], a: S0(card(20, 18, 190, 56) + '<text x="34" y="42" font-size="12" class="s">Where did you grow up?</text><text x="34" y="60" font-size="11" class="m">Question 1 of 36</text>' + card(90, 96, 190, 70, "var(--fern)") + '<text x="104" y="120" font-size="12" class="m">We lived by the harbour,</text><text x="104" y="138" font-size="12" class="m">three rooms and a garden.</text><circle cx="262" cy="150" r="7" fill="var(--zochre)"/>') };
      PV.research = { n: "Research", t: "Keep a private to-do list for your family history", d: "Add things to find out on any person's card, then see every open item from the whole tree on one page. Only you and the people you let edit can see it.", p: ["Notes and to-dos on every person", "Due dates and priorities, with a filter for overdue", "Never in view links, reports or exports"], a: S0(card(14, 12, 272, 166) + '<text x="28" y="34" font-size="13" class="s" font-weight="600">Research</text><g font-size="10"><rect x="28" y="42" width="38" height="18" rx="9" fill="var(--fern)"/><text x="47" y="55" text-anchor="middle" fill="var(--card)">Open</text><rect x="72" y="42" width="38" height="18" rx="9" fill="none" stroke="var(--line)"/><text x="91" y="55" text-anchor="middle" class="m">Done</text><rect x="116" y="42" width="56" height="18" rx="9" fill="none" stroke="var(--line)"/><text x="144" y="55" text-anchor="middle" class="m">Overdue</text></g><text x="28" y="76" font-size="12" class="s" font-weight="600">Sample Person</text>' + [["Find the census record", "High", 1], ["Ask Sample Aunt about the ship", "Due 12 Mar", 0]].map(function (r, i) { var y = 82 + i * 24; return '<rect x="28" y="' + y + '" width="244" height="20" rx="6" fill="var(--paper)" stroke="var(--line)"/><rect x="36" y="' + (y + 4) + '" width="12" height="12" rx="3" fill="var(--card)" stroke="var(--frame)"/><text x="56" y="' + (y + 14) + '" font-size="10.5" class="s">' + r[0] + '</text><text x="264" y="' + (y + 14) + '" font-size="9.5" text-anchor="end" fill="' + (r[2] ? "#b04040" : "var(--mute)") + '">' + r[1] + '</text>'; }).join("") + '<text x="28" y="140" font-size="12" class="s" font-weight="600">Sample Parent</text><rect x="28" y="146" width="244" height="20" rx="6" fill="var(--paper)" stroke="var(--line)"/><rect x="36" y="150" width="12" height="12" rx="3" fill="var(--fern)"/><path d="M39 156l2.5 2.5L45.5 153" fill="none" stroke="var(--card)" stroke-width="1.6"/><text x="56" y="160" font-size="10.5" class="m" text-decoration="line-through">Find the marriage notice</text>') };
      PV.voice = { n: "Voice memories", t: "Keep their voice with their story", d: "Record a short memory on a person's card, so future generations can hear them tell it.", p: ["Record straight from your phone or computer", "Play it back from that person's details", "Upload a recording you already have"], a: S0(card(60, 20, 180, 150) + '<rect x="138" y="40" width="24" height="44" rx="12" fill="var(--fern)"/><path d="M126 76a24 24 0 0 0 48 0M150 100v14" fill="none" stroke="var(--fern)" stroke-width="3" stroke-linecap="round"/><g fill="var(--zochre)"><rect x="84" y="134" width="6" height="14" rx="3"/><rect x="98" y="126" width="6" height="30" rx="3"/><rect x="112" y="132" width="6" height="18" rx="3"/><rect x="126" y="120" width="6" height="42" rx="3"/><rect x="140" y="130" width="6" height="22" rx="3"/><rect x="154" y="124" width="6" height="34" rx="3"/><rect x="168" y="134" width="6" height="14" rx="3"/><rect x="182" y="128" width="6" height="26" rx="3"/><rect x="196" y="136" width="6" height="10" rx="3"/></g>') };
      PV.recipes = { n: "Recipes", t: "Save the family recipes", d: "Add a recipe to a person with a photo of the handwritten card, so the dish stays with the cook who made it.", p: ["Ingredients and steps, written or photographed", "A photo of the original card on the person's card", "Find every recipe in one place"], a: S0(card(40, 18, 220, 154) + '<rect x="56" y="34" width="70" height="70" rx="6" fill="var(--paper)" stroke="var(--frame)"/><path d="M62 92l20-24 14 16 10-10 14 18Z" fill="var(--fern)" opacity=".5"/><text x="138" y="50" font-size="13" class="s" font-weight="600">Saffron rice</text><text x="138" y="68" font-size="11" class="m">Grandma Pat’s</text><g stroke="var(--line)" stroke-width="2"><path d="M56 124H244M56 142H244M56 160H200"/></g>') };
      PV.book = { n: "Family book", t: "Turn your tree into a book", d: "A printable book with a cover and a page for each person, plus group sheets and descendant lists.", p: ["Choose who goes in, then preview it", "Dates, places, stories and photos on each page", "Print it, or save it as a PDF"], a: S0('<path d="M150 40C120 26 80 28 48 40V158C80 146 120 146 150 160C180 146 220 146 252 158V40C220 28 180 26 150 40Z" fill="var(--card)" stroke="var(--frame)" stroke-width="2"/><path d="M150 40V160" stroke="var(--frame)" stroke-width="2"/><g stroke="var(--line)" stroke-width="2"><path d="M66 70H132M66 88H132M66 106H120M168 98H234M168 114H234M168 130H220"/></g><text x="201" y="62" font-size="12" text-anchor="middle" class="s" font-weight="600">The Oak Lane<tspan x="201" dy="15">family</tspan></text><circle cx="90" cy="130" r="8" fill="var(--sblue)"/><circle cx="110" cy="130" r="8" fill="var(--zochre)"/>') };
      PV.scan = { n: "Document scanner", t: "Scan papers with your camera", d: "Photograph a certificate or letter and it is cleaned up, saved as a story and attached to the right person.", p: ["Straightens and brightens the page", "Reads the text so it can be searched", "Saves to the person you choose"], a: S0('<rect x="86" y="16" width="128" height="158" rx="6" fill="var(--card)" stroke="var(--frame)" stroke-width="2"/><g stroke="var(--line)" stroke-width="2"><path d="M102 44H198M102 62H198M102 80H170M102 98H198M102 116H184"/></g><rect x="78" y="86" width="144" height="4" rx="2" fill="var(--fern)"/><path d="M96 28h-10v10M204 28h10v10M96 162h-10v-10M204 162h10v-10" fill="none" stroke="var(--fern)" stroke-width="3" stroke-linecap="round"/>') };
      PV.bulk = { n: "Bulk edit", t: "Fix many people at once", d: "Change a place, a surname or a date across a whole group in one go, instead of person by person.", p: ["Pick people with a filter or a tick", "See every change before it is saved", "Undo it all if you change your mind"], a: S0(card(20, 16, 260, 158) + [0, 1, 2, 3].map(function (i) { return '<rect x="34" y="' + (34 + i * 34) + '" width="14" height="14" rx="3" fill="' + (i < 3 ? "var(--fern)" : "var(--card)") + '" stroke="var(--frame)"/><text x="60" y="' + (46 + i * 34) + '" font-size="12" class="m">' + ["Pat, Springfeld", "Lee, Springfeld", "Quinn, Springfeld", "Blake, Harbour Town"][i] + '</text>' + (i < 3 ? '<text x="262" y="' + (46 + i * 34) + '" font-size="12" text-anchor="end" fill="var(--fern)">→ Springfield</text>' : ""); }).join("")) };
      PV.backups = { n: "Backups", t: "A safe copy every week", d: "The site keeps a copy of your tree each week, so a mistake never costs you your family’s history.", p: ["Weekly copies, kept for months", "Download any copy to your device", "Restore one with a single press"], a: '<div class="list"><div><i></i>Sunday 20 Dec <span class="m" style="margin-left:auto">212 people</span></div><div><i></i>Sunday 13 Dec <span class="m" style="margin-left:auto">209 people</span></div><div><i></i>Sunday 6 Dec <span class="m" style="margin-left:auto">204 people</span></div><div><i style="background:var(--fern)"></i>Download or restore</div></div>' };
      PV.versions = { n: "Earlier versions", t: "Go back to any earlier version", d: "Every save is kept. Open the tree as it was on any day, and bring it back if you need to.", p: ["Browse versions by date and time", "See who changed what", "Restore a version without losing the newer one"], a: '<div class="list"><div><i style="background:var(--fern)"></i>Today, 9:14 <span class="m" style="margin-left:auto">now</span></div><div><i></i>Yesterday, 18:40 <span class="m" style="margin-left:auto">Restore</span></div><div><i></i>Mon 14 Dec, 11:02 <span class="m" style="margin-left:auto">Restore</span></div><div><i></i>Sun 6 Dec, 20:15 <span class="m" style="margin-left:auto">Restore</span></div></div>' };
      PV.lines = { n: "Lines of descent", t: "Trace every route between two people", d: "Pick an ancestor and a descendant and light up every line that joins them.", p: ["See all routes, not only the shortest", "Highlighted right on the tree", "Handy for cousins who marry"], a: S0('<g fill="none" stroke="var(--frame)" stroke-width="1.6"><path d="M150 40V56M150 56H90M150 56H210M90 56V84M210 56V84M90 118V134M210 118V134M90 134H150M210 134H150M150 134V150"/></g><g fill="none" stroke="var(--fern)" stroke-width="3.4"><path d="M150 40V56M150 56H90M90 56V84M90 118V134M90 134H150M150 134V150"/></g>' + [[150, 26], [90, 100], [210, 100], [150, 164]].map(function (q, i) { return '<rect x="' + (q[0] - 30) + '" y="' + (q[1] - 14) + '" width="60" height="28" rx="7" fill="var(--card)" stroke="' + (i == 2 ? "var(--frame)" : "var(--fern)") + '" stroke-width="2"/>'; }).join("")) };
      PV.all = { n: "All families", t: "Every family in one place", d: "See each family in your tree as its own group, so you can jump between branches in a tap.", p: ["One card for each family", "Open any family at its first person", "Counts of people and generations"], a: S0([0, 1, 2, 3].map(function (i) { var x = 18 + (i % 2) * 140, y = 18 + (i >> 1) * 84; return card(x, y, 126, 72) + '<text x="' + (x + 12) + '" y="' + (y + 28) + '" font-size="12" class="s" font-weight="600">' + ["Oak Lane", "Harbour St", "The cottage", "Springfield"][i] + '</text><text x="' + (x + 12) + '" y="' + (y + 46) + '" font-size="11" class="m">' + [24, 17, 9, 31][i] + ' people</text><circle cx="' + (x + 16) + '" cy="' + (y + 60) + '" r="4" fill="var(--sblue)"/><circle cx="' + (x + 30) + '" cy="' + (y + 60) + '" r="4" fill="var(--zochre)"/>'; }).join("")) };
      PV.relate = { n: "How are we related?", t: "Find how any two people are related", d: "Pick two people and see the path between them, with the relationship in plain words.", p: ["Second cousin, great-aunt and the like", "The route drawn on the tree", "Works across both sides of the family"], a: S0('<g fill="none" stroke="var(--fern)" stroke-width="2.4"><path d="M60 100V56H150V30M240 100V56H150"/></g>' + [[60, 118, "Pat"], [240, 118, "Lee"], [150, 30, "Grandparents"]].map(function (q) { return '<rect x="' + (q[0] - 46) + '" y="' + (q[1] - 16) + '" width="92" height="32" rx="8" fill="var(--card)" stroke="var(--frame)" stroke-width="1.6"/><text x="' + q[0] + '" y="' + (q[1] + 4) + '" text-anchor="middle" font-size="12" class="s">' + q[2] + '</text>'; }).join("") + '<text x="150" y="172" text-anchor="middle" font-size="14" class="s" font-weight="600">Second cousins</text>') };
      PV.hist = { n: "History and undo", t: "See every change, undo any of them", d: "A running record of who changed what and when, with an Undo beside each change.", p: ["Every edit, with the name of who made it", "Undo a change from last week, not only the last one", "Filter by person or by relative"], a: '<div class="list"><div><i></i>Lee changed Pat’s birthplace <span class="m" style="margin-left:auto">Undo</span></div><div><i></i>Jordan added a photo to Riley <span class="m" style="margin-left:auto">Undo</span></div><div><i></i>You added Rowan as a parent <span class="m" style="margin-left:auto">Undo</span></div></div>' };
      PV.dups = { n: "Find duplicates", t: "Spot the same person added twice", d: "Compares names, dates and places to find people who may be one and the same, and merges them safely.", p: ["Side-by-side comparison", "Keeps every note, photo and link", "Merge, or say they are different"], a: S0(card(20, 36, 108, 100) + card(172, 36, 108, 100) + '<text x="74" y="66" text-anchor="middle" font-size="12" class="s" font-weight="600">Pat Rowan</text><text x="74" y="86" text-anchor="middle" font-size="11" class="m">b. 1948</text><text x="226" y="66" text-anchor="middle" font-size="12" class="s" font-weight="600">Kit Rowan</text><text x="226" y="86" text-anchor="middle" font-size="11" class="m">b. 1948</text><text x="150" y="92" text-anchor="middle" font-size="22" class="s">=</text><rect x="104" y="150" width="92" height="28" rx="8" fill="var(--fern)"/><text x="150" y="169" text-anchor="middle" font-size="12" fill="var(--card)">Merge</text>') };
      PV.customs = { n: "Family customs", t: "Write your family the way you say it", d: "Choose how your family words things, from honorifics to how a death is written, and every page follows.", p: ["Honorifics such as Hajji or Dr.", "Your own wording for a death", "Photo privacy for each person"], a: '<div class="list"><div><i></i>Honorifics <span class="m" style="margin-left:auto">On</span></div><div><i></i>Passed away wording <span class="m" style="margin-left:auto">“Returned home”</span></div><div><i></i>Photo privacy <span class="m" style="margin-left:auto">Family only</span></div></div>' };
      PV.lock = { n: "Passphrase lock", t: "Lock the tree with a passphrase", d: "Ask for a passphrase before the tree opens on this device, so private details stay private.", p: ["Locks again when you step away", "The passphrase stays on your device", "Turn it off any time"], a: S0('<rect x="104" y="80" width="92" height="72" rx="10" fill="var(--card)" stroke="var(--frame)" stroke-width="2"/><path d="M122 80V62a28 28 0 0 1 56 0V80" fill="none" stroke="var(--fern)" stroke-width="5" stroke-linecap="round"/><circle cx="150" cy="112" r="7" fill="var(--fern)"/><path d="M150 118V132" stroke="var(--fern)" stroke-width="4" stroke-linecap="round"/><g fill="var(--zochre)"><circle cx="112" cy="172" r="4"/><circle cx="132" cy="172" r="4"/><circle cx="152" cy="172" r="4"/><circle cx="172" cy="172" r="4"/><circle cx="192" cy="172" r="4"/></g>') };
      ["map", "interview", "research", "voice", "recipes", "book", "scan", "bulk", "backups", "versions", "lines", "all", "relate", "hist", "dups", "customs", "lock"].forEach(function (k) { PV[k].plus = 1; });
    })();
    ["stats", "fan", "time", "extras", "ladder", "ring", "burst", "present", "years"].forEach(function (k) { PV[k].plus = 1; });
    PV.tools.mixed = 1;
  })();
  function openBackups() { openShare(null, false, "backups"); if (window.__frGo) window.__frGo("#frShareH"); }
  function openVaultPanel() { openShare(null, false, "vault"); if (window.__frGo) window.__frGo("#frShareH"); }
  function openLockPanel() { openShare(null, false, "lock"); if (window.__frGo) window.__frGo("#frShareH"); }
  function openShare(from, ask, which) {
    lockOpen = which === true;
    panel = typeof which === "string" ? which : null;
    fromId = typeof from === "string" ? from : null;
    askId = ask && fromId ? fromId : null;
    if (!modal) {
      errBox = h("p", { class: "fr-err", role: "status" });
      body = h("div", { class: "fr-mbody" });
      var box = h("div", { class: "fr-box", role: "dialog", "aria-modal": "true", "aria-labelledby": "frShareH" }, [
        h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: closeShare }),
        body, errBox,
      ]);
      modal = h("div", { class: "fr-modal", onclick: function (e) { if (e.target === modal) closeShare(); } }, [box]);
      document.body.appendChild(modal);
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal.classList.contains("open")) closeShare(); });
    }
    lastFocus = document.activeElement;
    errBox.textContent = "";
    fillShare();
    modal.classList.add("open");
    setTimeout(function () { var f = modal.querySelector(".fr-x"); f && f.focus(); }, 30);
  }
  function closeShare() { modal.classList.remove("open"); if (lastFocus && lastFocus.focus) lastFocus.focus(); }

  function heading(title, intro) {
    body.appendChild(h("h2", { id: "frShareH", text: title }));
    if (intro) body.appendChild(h("p", { class: "fr-intro", text: intro }));
  }

  function fillShare() {
    body.textContent = "";
    body.parentNode.classList.remove("fr-wide");
    if (!lockOpen) body.parentNode.classList.remove("fr-pvbox");
    if (lockOpen) {
      var pv = lockKey && PV[lockKey];
      if (pv) {
        body.parentNode.classList.add("fr-pvbox");
        var art = h("div", { class: "fr-pvart" }); art.innerHTML = pv.a;
        body.appendChild(h("div", { class: "fr-pv" }, [
          h("div", { class: "fr-pvtxt" }, [
            h("span", { class: "fr-pvbadge", text: pv.plus ? "Preview \u00b7 Plus feature" : pv.mixed ? "Preview \u00b7 free and Plus tools" : "Preview \u00b7 free with an account" }),
            h("h2", { id: "frShareH", text: pv.t }),
            h("p", { class: "fr-intro", text: pv.d }),
            h("ul", { class: "fr-pvpts" }, pv.p.map(function (t) { return h("li", { text: t }); })),
            S.user ? h("div", { class: "fr-acts" }, [
              btn("Get Plus", function () { closeShare(); if (window.FRPlus) window.FRPlus.open(); else location.href = "/plus"; }, "pri"),
              btn("Not now", closeShare),
            ]) : h("div", { class: "fr-acts" }, [
              btn("Create a free account", function () { account("signup"); }, "pri"),
              btn("Log in", function () { account("login"); }),
            ]),
            S.user ? null : (pv.plus || pv.mixed) ? h("p", { class: "fr-note", text: pv.plus ? "This is a Plus feature. Create a free account first, then add Plus whenever you like." : "Some of these tools are Plus. Create a free account first, then add Plus whenever you like." }) : null,
            S.user ? null : (starter && hasWork()) || !(pv.plus || pv.mixed) ? h("p", { class: "fr-note", text: starter && hasWork() ? "Your tree comes with you, so nothing you've added is lost." : "It takes a minute, and it is free." }) : null,
          ]),
          h("div", { class: "fr-pvsample" }, [art]),
        ]));
        return;
      }
      body.parentNode.classList.remove("fr-pvbox");
      heading("Log in to use this", "These pages and tools come with a free account. Log in or create one to use them.");
      if (starter && hasWork()) body.appendChild(h("p", { class: "fr-note", text: "Your tree comes with you, so nothing you've added is lost." }));
      body.appendChild(h("div", { class: "fr-acts" }, [
        btn("Create a free account", function () { account("signup"); }, "pri"),
        btn("Log in", function () { account("login"); }),
      ]));
      return;
    }
    if (panel === "backups" && S.mode === "owner") return fillBackups();
    if (panel === "lock" && S.mode === "owner") return fillLock();
    if (panel === "vault" && S.mode === "owner") return fillVault();
    if (S.mode === "owner" && askId) {
      var nm = personName(askId), first = nm.split(" ")[0];
      heading("Ask " + first + " to fill in their details", "Send this link to " + first + ". It opens a short form with only their own details and some questions about their life, not the rest of the tree. What they fill in or record goes straight into the tree and shows in History.");
      var ac = h("div", { class: "fr-cards" }, [h("p", { class: "fr-note", text: "Loading…" })]);
      body.appendChild(ac);
      loadAsk(ac);
      return;
    }
    if (S.mode === "owner") {
      heading("Share with family", S.vault ? "This is a Vault tree. A link below carries the tree's key after the #, so whoever has the whole link can read the whole tree. Send it only to people you trust, and through a private message." : "Share your tree in one tap. Want to choose exactly who sees what? Open More options.");
      var cards = h("div", { class: "fr-cards" }, [h("p", { class: "fr-note", text: "Loading your links…" })]);
      body.appendChild(cards);
      body.appendChild(h("ol", { class: "fr-steps" }, [
        h("li", { text: "Press Create link for the kind of access you want." }),
        h("li", { text: "Press Copy link, then paste it into a text, email or Message." }),
        h("li", { text: "Changed your mind? Turn off stops that link straight away. New link replaces it with a fresh one." }),
      ]));
      if (!S.vault) {
        body.appendChild(invites());
        body.appendChild(privacyCard());
        if (S.user && /^\/t\//.test(S.base)) body.appendChild(owners());
      } else body.appendChild(h("div", { class: "fr-card" }, [h("b", { text: "What a Vault tree can't share" }), h("p", { text: "Invites, co-owners, limits on who sees whom, names-only views, suggested changes and comments all need the site to read the tree, so they are off. Photos and files in it are scrambled too. To cut off someone who has a link, replace the tree's key in left menu > Extra-private tree." })]));
      body.appendChild(activityCard());
      if (S.legacyOwner) {
        var own = linkBox(location.origin + S.base);
        body.appendChild(h("div", { class: "fr-card" }, [h("b", { text: "Your owner link" }),
          h("p", { text: "This tree was saved before accounts existed. Keep this link: it's how you get back here." }), own, h("div", { class: "fr-acts" }, [copyBtn(own)])]));
      }
      loadLinks(cards);
      // two columns: sharing on the left, every invite sent (searchable) on the right; stacked on phones
      var left = h("div", { class: "fr-col" }), split = h("div", { class: "fr-split" }, S.vault ? [left] : [left, sentPanel()]);
      // the heading and the one-tap card stay on top; everything else (roles, who is included, expiry, QR, invites...) waits under "More options"
      Array.prototype.slice.call(body.children, 2).forEach(function (n) { left.appendChild(n); });
      var more = h("details", { class: "fr-moreo" }, [h("summary", { text: "More options" }), split]);
      more.addEventListener("toggle", function () { var bx = body.parentNode; if (bx) bx.classList.toggle("fr-wide", more.open); });
      body.appendChild(quickShare(cards, more));
      body.appendChild(more);
      return;
    }
    if (S.role) {
      heading("Shared with you", S.role === "edit" ? "You were invited to this tree, and you can edit all of it. Your changes are saved for everyone, under your name."
        : S.role === "own" ? "You were invited to this tree. You can change your own details, your husband or wife, and your children. Everyone else is view only for you."
        : "You were invited to look at this tree. You can explore it, but you can't change anything.");
      if (S.limited) body.appendChild(h("p", { class: "fr-note", text: "This invite shows only part of the family tree: the people the owner chose to include." }));
      body.appendChild(h("p", { class: "fr-note", text: "Only the tree's owner can invite people or change what they can do. To leave this tree, go to My trees." }));
      return;
    }
    if (S.mode === "edit" || S.mode === "view") {
      heading("Shared with you", S.mode === "edit"
        ? "Someone shared this tree with you, and you can edit it. Your changes are saved for everyone who has a link."
        : "Someone shared this tree with you to look at. You can explore it, but changes you make stay on this device.");
      if (S.limited) body.appendChild(h("p", { class: "fr-note", text: "This link shows only part of the family tree: the people the owner chose to include." }));
      body.appendChild(h("p", { class: "fr-note", text: "Only the tree's owner can make or turn off share links." }));
      return;
    }
    heading("Save and share your tree", "To share your tree, first save it online. Then you can send a view-only link or an edit link.");
    if (S.user) {
      var go = btn("Save to my account", function () {
        go.disabled = true; go.textContent = "Saving…";
        saveOnline(pageData()).catch(function (x) { go.disabled = false; go.textContent = "Save to my account"; fail(x); });
      }, "pri");
      body.appendChild(h("div", { class: "fr-acts" }, [go]));
    } else {
      body.appendChild(h("p", { class: "fr-note", text: "Create a free account to keep your tree safe online. Your tree stays here while you sign up." }));
      body.appendChild(h("div", { class: "fr-acts" }, [
        btn("Create account", function () { toAccount("signup"); }, "pri"),
        btn("Log in", function () { toAccount("login"); }),
      ]));
    }
  }

  // "Link lasts": Never, 1 day, 7 days, 30 days or a date the owner picks. For a link or invite that already exists
  // `save(value)` stores the change at once (this is also how a link is extended) and resolves to {expires}.
  var exSeq = 0;
  function expiryPicker(iso, save) {
    var id = "fr-exs" + (++exSeq);
    var sel = h("select", { class: "fr-exsel", id: id, "aria-label": "Link lasts" }, [["", "Never"], ["day", "1 day"], ["week", "7 days"], ["month", "30 days"], ["date", "Pick a date…"]].map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
    var tomorrow = new Date(Date.now() + 864e5), pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var ymd = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
    var dt = h("input", { type: "date", class: "fr-exdate", "aria-label": "Pick a date…", min: ymd(tomorrow) });
    var note = h("span", { class: "fr-exnote", role: "status" });
    var el = h("div", { class: "fr-exrow" }, [h("label", { for: id, text: "Link lasts" }), sel, dt, note]);
    var fmt = function (t) { try { return new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return ""; } };
    var show = function (when) {
      var gone = !!when && Date.parse(when) <= Date.now();
      el.classList.toggle("gone", gone);
      if (when) { sel.value = "date"; var d = new Date(when); dt.value = ymd(d); dt.min = ymd(gone ? tomorrow : new Date(Math.min(d, tomorrow))); note.textContent = (gone ? "Stopped working " : "Stops working ") + fmt(when) + (gone ? ". Choose a new time to turn it back on." : ""); }
      else { sel.value = ""; dt.value = ""; note.textContent = ""; }
      dt.hidden = sel.value !== "date";
    };
    var val = function () {
      if (sel.value === "date") return dt.value ? { expiresAt: new Date(dt.value + "T23:59:59").toISOString() } : null;
      return sel.value ? { expiresIn: sel.value } : {};
    };
    var go = function () {
      dt.hidden = sel.value !== "date";
      var v = val(); if (!v || !save) return;
      note.textContent = "Saving…";
      save(v).then(function (r) { show(r && r.expires || null); }, function (e) { note.textContent = ""; show(iso); fail(e); });
    };
    sel.onchange = function () { dt.hidden = sel.value !== "date"; if (sel.value === "date" && !dt.value) { dt.value = ymd(new Date(Date.now() + 7 * 864e5)); } go(); };
    dt.onchange = go;
    show(iso || null);
    return { el: el, val: val, bad: function () { return !val(); } };
  }

  function card(kind, link, cards, start) {
    var view = kind === "view";
    var title = view ? "Can view" : "Can edit";
    var hint = view ? "They can look at the tree, but can't change anything. Good for most family." : "They can add people and change details. Changes save for everyone.";
    var redo = function () { cards.textContent = ""; cards.appendChild(h("p", { class: "fr-note", text: "Working…" })); };
    var top = h("div", { class: "fr-ctop" }, [h("span", { class: "fr-ic", html: view ? ICON.eye : ICON.pen }), h("div", {}, [h("b", { text: title }), h("p", { text: hint })])]);
    var withScope = function (extra) { return Object.assign(start ? { mode: kind, start: start } : { mode: kind }, extra || {}); };
    // plain links (not the older "from a person" ones) can be limited to some people
    var sc = null;
    if (!start && !S.vault) sc = scopeRow(link ? link.scope : linkScope[kind], link ? function (ids) { return post(S.base + "/api/links", withScope({ setScope: true, scope: ids })); } : null);
    var hr = null;
    if (!start && !S.vault) hr = hideRow(link ? link.hide : linkHide[kind], link ? function (v) { return post(S.base + "/api/links", withScope({ setHide: true, hide: v })); } : null, true);
    var scopeOf = function () { if (!sc) return {}; if (sc.bad()) { errBox.textContent = "Tick at least one person, or choose Everyone."; return null; } return Object.assign({ scope: sc.get() }, hr ? { hide: hr.get() } : {}); };
    // "Link lasts": Never, 1 day, 7 days, 30 days or a date. An existing link saves a change at once (that is how to extend it).
    var ex = start ? null : expiryPicker(link && link.expires, link ? function (v) { return post(S.base + "/api/links", withScope(Object.assign({ setExpiry: true }, v))); } : null);
    var exRow = ex && ex.el, exVal = function () { return ex ? ex.val() : {}; };
    var off = function () { redo(); post(S.base + "/api/links", withScope(), "DELETE").then(function () { loadLinks(cards); }, function (e) { fail(e); loadLinks(cards); }); };
    // "New link" keeps who is included; "Create link" uses what was just picked
    var create = function () { var ex1 = scopeOf(); if (!ex1) return; var ev = exVal(); if (!ev) { errBox.textContent = "Pick a date…"; return; } ex1 = Object.assign({}, ex1, ev); linkScope[kind] = null; linkHide[kind] = null; redo(); post(S.base + "/api/links", withScope(ex1)).then(function () { loadLinks(cards); }, function (e) { fail(e); loadLinks(cards); }); };
    var renew = function () { var ev = exVal(); if (!ev) { errBox.textContent = "Pick a date…"; return; } redo(); post(S.base + "/api/links", withScope(Object.assign(link && link.scope ? { scope: link.scope } : {}, link && link.hide ? { hide: link.hide } : {}, ev))).then(function () { loadLinks(cards); }, function (e) { fail(e); loadLinks(cards); }); };
    if (!link) return h("div", { class: "fr-card" }, [top, sc ? sc.el : null, hr ? hr.el : null, exRow, h("div", { class: "fr-acts" }, [btn("Create link", create, "pri")])]);
    var box = linkBox(link.url);
    return h("div", { class: "fr-card on" }, [top, box, start ? null : opensLine(link.opens), exRow, sc ? sc.el : null, hr ? hr.el : null, h("div", { class: "fr-acts" }, [copyBtn(box), qrBtn(link.url, kind, start ? personName(start) : null), btn("New link", renew), btn("Turn off", off, "ghost")])]);
  }

  // One tap: make (or reuse) the view-only link for the whole tree, copy it, and say so. Everything else lives under More options.
  function quickShare(cards, more) {
    var out = h("div", { class: "fr-quick" }), status = h("p", { class: "fr-qnote", role: "status" });
    var go = btn("Share a view link", run, "pri fr-big");
    function showMore() { more.open = true; var c = cards.querySelector(".fr-card"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "start", behavior: "smooth" }); }
    async function getLinks() { var r = await fetch(S.base + "/api/links", { credentials: "same-origin" }); if (!r.ok) throw err("http_" + r.status); return r.json(); }
    async function run() {
      go.disabled = true; status.textContent = "Making your link…"; errBox.textContent = "";
      try {
        var j = await getLinks(), made = !j.view;
        if (made) { await post(S.base + "/api/links", { mode: "view", expiresIn: null }); j = await getLinks(); }
        var url = j.view.url;
        if (S.vault) url += "#k=" + await window.__frVault.linkKey();
        var box = linkBox(url), copied = true;
        try { await navigator.clipboard.writeText(url); } catch (x) { copied = false; }
        var acts = [copyBtn(box)];
        if (navigator.share) acts.push(btn("Send…", function () { navigator.share({ title: "Our family tree", text: "Here is our family tree to look at.", url: url }).catch(function () {}); }));
        acts.push(btn("Change who sees what", showMore, "ghost"));
        var notes = ["Anyone with this link can look at your tree. They can't change anything."];
        if (j.view.scope) notes.push("This link shows only the people you picked.");
        if (j.view.expires) notes.push(exDateText(j.view.expires));
        out.textContent = "";
        out.appendChild(h("div", { class: "fr-qdone" }, [
          h("p", { class: "fr-qok", role: "status", text: copied ? "✓ Link copied. Paste it into a message." : "✓ Your link is ready. Press Copy link." }),
          h("p", { class: "fr-qnote", text: notes.join(" ") }), box, h("div", { class: "fr-acts" }, acts)]));
        loadLinks(cards);
      } catch (e) { go.disabled = false; status.textContent = ""; fail(e); }
    }
    function exDateText(iso) { try { return "It stops working " + new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) + "."; } catch (e) { return ""; } }
    out.appendChild(h("div", { class: "fr-qtop" }, [go, status]));
    out.appendChild(h("p", { class: "fr-qnote", text: "Makes a link that lets people look at your tree but not change it, and copies it for you." }));
    return out;
  }

  function oldFromLinks(from, cards) {
    var wrap = h("div", { class: "fr-card fr-oldfrom" }, [h("b", { text: "Older links from a person" }),
      h("p", { text: "Made from a card before invites could start at a person. They still work. New ones go under Invite someone." })]);
    from.forEach(function (l) {
      var box = linkBox(l.url), body0 = { mode: l.mode, start: l.start };
      var off = btn("Turn off", function () { off.disabled = true; post(S.base + "/api/links", body0, "DELETE").then(function () { loadLinks(cards); }, function (e) { fail(e); loadLinks(cards); }); }, "ghost");
      wrap.appendChild(h("div", { class: "fr-oldl" }, [
        h("p", { class: "fr-start" }, [h("span", { text: l.mode === "edit" ? "Can edit" : "Can view" }), document.createTextNode(" · "), h("span", { text: "Starts at " + personName(l.start) })]),
        box, h("div", { class: "fr-acts" }, [copyBtn(box), off])]));
    });
    return wrap;
  }

  async function loadAsk(cards) {
    var id = askId, body0 = { mode: "ask", start: id }, nm0 = personName(id);
    var redo = function () { cards.textContent = ""; cards.appendChild(h("p", { class: "fr-note", text: "Working…" })); };
    var make = function () { redo(); post(S.base + "/api/links", body0).then(function () { loadAsk(cards); }, function (e) { fail(e); loadAsk(cards); }); };
    var off = function () { redo(); post(S.base + "/api/links", body0, "DELETE").then(function () { loadAsk(cards); }, function (e) { fail(e); loadAsk(cards); }); };
    try {
      var r = await fetch(S.base + "/api/links", { credentials: "same-origin" }); if (!r.ok) throw err("http_" + r.status);
      var j = await r.json(), link = null;
      (j.ask || []).forEach(function (l) { if (l.start === id && !link) link = l; });
      if (askId !== id) return;
      cards.textContent = "";
      var top = h("div", { class: "fr-ctop" }, [h("span", { class: "fr-ic", html: ICON.pen }), h("div", {}, [h("b", { text: "Fill-in link" }), h("p", { text: link ? "Works until " + new Date(link.expires).toLocaleDateString(undefined, { day: "numeric", month: "long" }) + ", or until you turn it off." : "The link works for 30 days. You can turn it off any time." })])]);
      if (!link) { cards.appendChild(h("div", { class: "fr-card" }, [top, h("div", { class: "fr-acts" }, [btn("Create link", make, "pri")])])); return; }
      var box = linkBox(link.url), acts = [copyBtn(box)];
      if (navigator.share) acts.push(btn("Send…", function () { navigator.share({ title: "Your details for our family tree", text: "Could you check your details for our family tree, and answer a few questions about your life?", url: link.url }).catch(function () {}); }));
      var qa = qrBtn(link.url, "ask", nm0); if (qa) acts.push(qa);
      acts.push(btn("New link", make), btn("Turn off", off, "ghost"));
      cards.appendChild(h("div", { class: "fr-card on" }, [top, box, h("div", { class: "fr-acts" }, acts)]));
    } catch (e) { cards.textContent = ""; fail(e); }
  }

  async function loadLinks(cards) {
    try {
      var r = await fetch(S.base + "/api/links", { credentials: "same-origin" }); if (!r.ok) throw err("http_" + r.status);
      var j = await r.json(); cards.textContent = ""; S.openLogOff = !!j.logOff;
      if (S.vault) { // a Vault link carries the tree's key after the "#" (never sent to the site)
        var kk = await window.__frVault.linkKey();
        ["view", "edit"].forEach(function (m) { if (j[m]) j[m].url += "#k=" + kk; });
        j.from = [];
      }
      var from = j.from || [];
      cards.appendChild(card("view", j.view, cards)); cards.appendChild(card("edit", j.edit, cards));
      // links made with the old "Share from here" pop-up (links.start): still working, so they can be copied or turned off
      if (from.length) cards.appendChild(oldFromLinks(from, cards));
    } catch (e) { cards.textContent = ""; fail(e); }
  }

  // ---- "Who is included": limit a link or invite to some people (worker: src/scope.js) ----
  // scopePicker(ids) -> { el, get() }. ids = list of people, or null for everyone. get() returns null (everyone) or a list.
  // The site does the limiting: people left out are never sent to that link, and when someone with edit access saves,
  // their changes are merged into the full tree so nobody outside the list is lost or changed.
  function scopePicker(init, onChange) {
    var st = (window.__tree && window.__tree.state) || {}, all = (st.people || []).filter(function (p) { return p && p.id && !p.c; });
    var P = {}, kids = {}, mates = {};
    all.forEach(function (p) { P[p.id] = p; });
    var add = function (m, a, b) { (m[a] = m[a] || []).indexOf(b) < 0 && m[a].push(b); };
    all.forEach(function (p) { ["f", "m"].forEach(function (k) { if (p[k] && P[p[k]]) add(kids, p[k], p.id); }); });
    (st.fams || []).forEach(function (f) { var ps = (f.p || []).filter(function (x) { return P[x]; }); ps.forEach(function (a) { ps.forEach(function (b) { if (a !== b) add(mates, a, b); }); }); (f.k || []).forEach(function (c) { if (P[c]) ps.forEach(function (a) { add(kids, a, c); }); }); });
    var par = function (id) { var p = P[id]; return p ? [p.f, p.m].filter(function (x) { return x && P[x]; }) : []; };
    var withMates = function (set) { Object.keys(set).forEach(function (id) { (mates[id] || []).forEach(function (m) { set[m] = 1; }); }); return set; };
    var walk = function (id, next) { var seen = {}, stack = [id]; while (stack.length) { var x = stack.pop(); if (seen[x]) continue; seen[x] = 1; next(x).forEach(function (y) { stack.push(y); }); } return seen; };
    var on = {}, boxes = {}, base = selectedPerson() || st.start || (all[0] && all[0].id) || "";
    if (init) init.forEach(function (id) { if (P[id]) on[id] = 1; }); else all.forEach(function (p) { on[p.id] = 1; });
    var nm = function (p) { return p.u ? "Name not recorded" : (p.n || p.k || "No name yet"); };
    var count = h("span", { class: "fr-count", "aria-live": "polite" });
    var grow = h("input", { type: "checkbox", id: "frScAdd" + Math.random().toString(36).slice(2, 7) });
    var sync = function () {
      var n = 0; all.forEach(function (p) { if (on[p.id]) n++; if (boxes[p.id]) boxes[p.id].checked = !!on[p.id]; });
      count.textContent = n === all.length ? "Everyone" : n + " of " + all.length + " people";
      if (onChange) onChange();
    };
    var set = function (ids) { if (!grow.checked) on = {}; Object.keys(ids).forEach(function (id) { if (P[id]) on[id] = 1; }); sync(); };
    var basePick = h("select", { class: "fr-sel", "aria-label": "Quick picks start from" });
    all.slice().sort(function (a, b) { return nm(a).localeCompare(nm(b)); }).forEach(function (p) { var o = h("option", { value: p.id, text: nm(p) }); if (p.id === base) o.selected = true; basePick.appendChild(o); });
    basePick.onchange = function () { base = basePick.value; };
    var side = function (keys) { var o = {}; all.forEach(function (p) { if (keys.indexOf(p.sd || "s") >= 0) o[p.id] = 1; }); return withMates(o); };
    var presets = h("div", { class: "fr-presets", role: "group", "aria-label": "Quick picks" }, [
      btn("Everyone", function () { grow.checked = false; var o = {}; all.forEach(function (p) { o[p.id] = 1; }); set(o); }),
      btn("This person's ancestors", function () { var o = walk(base, par); set(withMates(o)); }),
      btn("This person's descendants", function () { var o = walk(base, function (x) { return kids[x] || []; }); set(withMates(o)); }),
      btn("Your side", function () { set(side(["s", "b"])); }),
      btn("Partner's side", function () { set(side(["z", "b"])); }),
      btn("Close family", function () { var o = {}; o[base] = 1; par(base).forEach(function (x) { o[x] = 1; }); (kids[base] || []).forEach(function (x) { o[x] = 1; }); (mates[base] || []).forEach(function (x) { o[x] = 1; }); par(base).forEach(function (q) { (kids[q] || []).forEach(function (x) { o[x] = 1; }); }); set(o); }),
      btn("No one", function () { on = {}; sync(); }),
    ]);
    var find = h("input", { type: "search", class: "fr-find", placeholder: "Find a name", "aria-label": "Find a name" });
    var list = h("div", { class: "fr-picks fr-scopelist" });
    all.slice().sort(function (a, b) { return nm(a).localeCompare(nm(b)); }).forEach(function (p) {
      var cb = h("input", { type: "checkbox", value: p.id, onchange: function () { if (cb.checked) on[p.id] = 1; else delete on[p.id]; sync(); } });
      boxes[p.id] = cb;
      list.appendChild(h("label", { class: "fr-pick", "data-n": nm(p).toLowerCase() }, [cb, h("span", { text: nm(p) })]));
    });
    find.oninput = function () { var q = find.value.trim().toLowerCase(); list.querySelectorAll("label[data-n]").forEach(function (l) { l.hidden = !!q && l.dataset.n.indexOf(q) < 0; }); };
    var shownAll = h("button", { type: "button", class: "fr-all", text: "Tick all shown", onclick: function () { list.querySelectorAll("label[data-n]:not([hidden]) input").forEach(function (c) { on[c.value] = 1; }); sync(); } });
    var shownNone = h("button", { type: "button", class: "fr-all", text: "Untick all shown", onclick: function () { list.querySelectorAll("label[data-n]:not([hidden]) input").forEach(function (c) { delete on[c.value]; }); sync(); } });
    var el = h("div", { class: "fr-scope" }, [
      h("label", { class: "fr-who" }, [h("span", { text: "Quick picks start from" }), basePick]),
      presets,
      h("label", { class: "fr-pick fr-addpick", for: grow.id }, [grow, h("span", { text: "Add to the people already ticked" })]),
      find, h("div", { class: "fr-gh" }, [count, shownAll, shownNone]), list,
    ]);
    sync();
    return { el: el, count: function () { var n = 0; all.forEach(function (p) { if (on[p.id]) n++; }); return n; }, total: all.length,
      get: function () { var ids = all.filter(function (p) { return on[p.id]; }).map(function (p) { return p.id; }); return ids.length >= all.length ? null : ids; } };
  }
  // a collapsed "Who is included" row: summary + Change. ids = current list (null = everyone). onSave(ids) is optional: with it the
  // picker shows a Save button (changing something that exists already); without it the choice is read later with get().
  function scopeRow(ids, onSave) {
    var total = ((window.__tree && window.__tree.state && window.__tree.state.people) || []).filter(function (p) { return p && !p.c; }).length;
    var cur = ids ? ids.slice() : null, pk = null, box = h("div", { class: "fr-scopebox" });
    var summary = h("span", { class: "fr-scopesum" });
    var note = h("p", { class: "fr-ppnote", role: "status" });
    var label = function () { summary.textContent = cur ? cur.length + " of " + total + " people" : "Everyone"; };
    var change = h("button", { type: "button", class: "fr-all", text: "Change" });
    var row = h("div", { class: "fr-scoperow" }, [h("b", { text: "Who is included" }), summary, change]);
    var hint = h("p", { class: "fr-scopehint", text: "People left out are never sent to this link. Not in the page, not hidden, not at all." });
    change.onclick = function () {
      if (pk) { pk = null; box.textContent = ""; change.textContent = "Change"; return; }
      pk = scopePicker(cur, function () { if (!onSave && pk) { var g = pk.get(); cur = g; label(); } });
      box.textContent = ""; box.appendChild(pk.el); change.textContent = "Close";
      if (onSave) {
        var save = btn("Save who's included", function () {
          if (!pk.count()) { note.textContent = "Tick at least one person."; return; }
          save.disabled = true; note.textContent = "";
          Promise.resolve(onSave(pk.get())).then(function () { cur = pk.get(); label(); pk = null; box.textContent = ""; change.textContent = "Change"; note.textContent = "Saved. It takes effect the next time they open or refresh the tree."; },
            function (e) { fail(e); }).then(function () { save.disabled = false; });
        }, "pri");
        box.appendChild(h("div", { class: "fr-acts" }, [save]));
      }
    };
    label();
    var wrap = h("div", { class: "fr-scopewrap" }, [row, hint, box, note]);
    return { el: wrap, get: function () { return pk ? pk.get() : cur; }, bad: function () { var g = pk ? pk.get() : cur; return !!(pk && !pk.count()) || (g && !g.length); } };
  }
  // ---- Hide details: kinds of details a link or invite never sends (worker src/hide.js) ----
  var HIDE_KINDS = [["dates", "Dates", "birth, death and burial dates"], ["places", "Places", "birthplace, death place, burial place, grave"], ["contact", "Contact details", "email, phone, address, website"], ["notes", "Notes and bio", "notes, short bio, your own fields"], ["photos", "Photos and files", "pictures, documents, stories' files"], ["work", "Work and interests", "job, workplace, interests, cause of death"]];
  function hideNames(list) { return HIDE_KINDS.filter(function (k) { return (list || []).indexOf(k[0]) >= 0; }).map(function (k) { return k[1].toLowerCase(); }).join(", "); }
  // hideRow(ids, onSave, canFollow) -> { el, get() }. ids = list of kinds, or null to follow the tree's default (when canFollow).
  function hideRow(ids, onSave, canFollow) {
    var cur = ids ? ids.slice() : null, open = false, box = h("div", { class: "fr-hidebox" });
    var summary = h("span", { class: "fr-scopesum" }), note = h("p", { class: "fr-ppnote", role: "status" });
    var def = function () { return hideNames(S.hd) || "nothing"; };
    var label = function () { summary.textContent = cur === null ? "Same as the whole tree (" + def() + ")" : cur.length ? hideNames(cur) : "Nothing"; };
    var change = h("button", { type: "button", class: "fr-all", text: "Change" });
    var row = h("div", { class: "fr-scoperow" }, [h("b", { text: "Hidden details" }), summary, change]);
    var hint = h("p", { class: "fr-scopehint", text: "People stay on the tree. These kinds of details are never sent to this link, not in the page and not hidden." });
    var follow = null, boxes = {};
    var read = function () { if (follow && follow.checked) return null; return HIDE_KINDS.filter(function (k) { return boxes[k[0]].checked; }).map(function (k) { return k[0]; }); };
    var build = function () {
      box.textContent = "";
      if (canFollow) { follow = h("input", { type: "checkbox", id: "frHF" + Math.random().toString(36).slice(2, 7) }); follow.checked = cur === null; box.appendChild(h("label", { class: "fr-hidel", for: follow.id }, [follow, h("span", { text: "Same as the whole tree (" + def() + ")" })])); }
      HIDE_KINDS.forEach(function (k) {
        var c = h("input", { type: "checkbox", id: "frH" + k[0] + Math.random().toString(36).slice(2, 7) }); boxes[k[0]] = c;
        c.checked = (cur === null ? S.hd || [] : cur).indexOf(k[0]) >= 0;
        box.appendChild(h("label", { class: "fr-hidel", for: c.id }, [c, h("span", {}, [h("b", { text: k[1] }), h("small", { text: k[2] })])]));
      });
      var sync = function () { HIDE_KINDS.forEach(function (k) { boxes[k[0]].disabled = !!(follow && follow.checked); }); };
      if (follow) follow.onchange = function () { if (!follow.checked) HIDE_KINDS.forEach(function (k) { boxes[k[0]].checked = (S.hd || []).indexOf(k[0]) >= 0; }); sync(); cur = read(); if (!onSave) label(); };
      HIDE_KINDS.forEach(function (k) { boxes[k[0]].onchange = function () { cur = read(); if (!onSave) label(); }; });
      sync();
      if (onSave) {
        var save = btn("Save hidden details", function () {
          save.disabled = true; note.textContent = "";
          Promise.resolve(onSave(read())).then(function () { cur = read(); label(); open = false; box.textContent = ""; change.textContent = "Change"; note.textContent = "Saved. It takes effect the next time they open or refresh the tree."; }, function (e) { fail(e); }).then(function () { save.disabled = false; });
        }, "pri");
        box.appendChild(h("div", { class: "fr-acts" }, [save]));
      }
    };
    change.onclick = function () { open = !open; if (open) { build(); change.textContent = "Close"; } else { if (!onSave) cur = read(); box.textContent = ""; change.textContent = "Change"; label(); } };
    label();
    return { el: h("div", { class: "fr-scopewrap fr-hidewrap" }, [row, hint, box, note]), get: function () { return open ? read() : cur; } };
  }
  var linkScope = { view: null, edit: null }, linkHide = { view: null, edit: null };

  // ---- "People you invited": one invite per relative, each with a role the owner can change or take away ----
  // Stored by the site (GET/POST <base>/api/members, POST/DELETE <base>/api/members/<id>). Relatives open
  // /i/<key>, sign in, press Join, and the tree then opens for them at /t/<id> with their role.
  var ROLES = [
    ["view", "Can view", "Looks at the tree. Sees names and who is related to whom, like a view link."],
    ["own", "Own details", "Changes their own details, plus their husband or wife and their children. Everyone else stays view only."],
    ["edit", "Can edit", "Changes anything in the tree, like an edit link. Their name goes in History."],
  ];
  var ROLE_NAME = { view: "Can view", own: "Own details", edit: "Can edit" };
  var invitePick = null;
  function peopleChoices() {
    var st = window.__tree && window.__tree.state, ps = (st && st.people) || [];
    return ps.filter(function (p) { return p && p.id && !p.c && !p.u && (p.n || p.k); })
      .map(function (p) { return { id: p.id, n: p.n || p.k }; })
      .sort(function (a, b) { return a.n.localeCompare(b.n); });
  }
  function personSelect(cur) {
    var sel = h("select", { class: "fr-sel", "aria-label": "Who they are in the tree" });
    sel.appendChild(h("option", { value: "", text: "Who are they in the tree?" }));
    peopleChoices().forEach(function (p) { var o = h("option", { value: p.id, text: p.n }); if (p.id === cur) o.selected = true; sel.appendChild(o); });
    return sel;
  }
  function startSelect(cur) {
    var sel = h("select", { class: "fr-sel", "aria-label": "Opens the tree at" });
    sel.appendChild(h("option", { value: "", text: "Where the tree usually starts" }));
    peopleChoices().forEach(function (p) { var o = h("option", { value: p.id, text: p.n }); if (p.id === cur) o.selected = true; sel.appendChild(o); });
    return sel;
  }
  function selectedPerson() { var f = window.__fr; var id = f && f.ui && f.ui.sel; return id && f.P && f.P.has(id) ? id : ""; }
  function invites() {
    var wrap = h("section", { class: "fr-inv" });
    wrap.appendChild(h("h3", { text: "Invite relatives" }));
    wrap.appendChild(h("p", { class: "fr-intro", text: "Give each person their own invite and choose what they can do. You can change it or take it away at any time." }));
    memList = h("div", { class: "fr-mems" }, [h("p", { class: "fr-note", text: "Loading…" })]);
    wrap.appendChild(inviteForm(memList));
    loadMembers(memList);
    return wrap;
  }
  // ---- "Sent invites": every invite, filtered as you type ----
  var memList = null, memCount = null, memCache = [], memNew = null, memF = { q: "", role: "all", st: "all", sort: "new" };
  function chips(opts, key, label) {
    var row = h("div", { class: "fr-chips", role: "group", "aria-label": label });
    opts.forEach(function (o) {
      var b = h("button", { type: "button", class: "fr-chip" + (memF[key] === o[0] ? " on" : ""), text: o[1], "aria-pressed": String(memF[key] === o[0]) });
      b.onclick = function () { memF[key] = o[0]; row.querySelectorAll(".fr-chip").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }); renderMembers(); };
      row.appendChild(b);
    });
    return row;
  }
  function sentPanel() {
    var q = h("input", { type: "search", class: "fr-q", placeholder: "Search by name, email or person", "aria-label": "Search invites" });
    q.value = memF.q;
    q.oninput = function () { memF.q = q.value; renderMembers(); };
    var sort = h("select", { class: "fr-sel", "aria-label": "Sort invites" });
    [["new", "Newest first"], ["name", "Name A to Z"], ["used", "Last opened"]].forEach(function (o) { var op = h("option", { value: o[0], text: o[1] }); if (memF.sort === o[0]) op.selected = true; sort.appendChild(op); });
    sort.onchange = function () { memF.sort = sort.value; renderMembers(); };
    memCount = h("span", { class: "fr-count" });
    return h("aside", { class: "fr-col fr-sent", "aria-label": "Sent invites" }, [
      h("div", { class: "fr-senth" }, [h("h3", { text: "Sent invites" }), memCount]),
      q,
      chips([["all", "All"], ["view", "Can view"], ["own", "Own details"], ["edit", "Can edit"]], "role", "Filter by role"),
      h("div", { class: "fr-sentrow" }, [chips([["all", "Any"], ["on", "Link on"], ["off", "Link off"], ["acct", "Has account"]], "st", "Filter by link"), sort]),
      memList || h("div", { class: "fr-mems" }),
    ]);
  }
  function memTitle(m) { return m.label || m.name || (m.email ? m.email.split("@")[0] : "Invite " + new Date(m.created).toLocaleDateString(undefined, { day: "numeric", month: "short" })); }
  function renderMembers() {
    var list = memList; if (!list) return;
    var q = memF.q.trim().toLowerCase();
    var shown = memCache.filter(function (m) {
      if (m.role === "owner") return false;
      if (memF.role !== "all" && m.role !== memF.role) return false;
      if (memF.st === "on" && !m.url) return false;
      if (memF.st === "off" && m.url) return false;
      if (memF.st === "acct" && !m.joined) return false;
      if (!q) return true;
      return [memTitle(m), m.email || "", m.name || "", m.person ? personName(m.person) : "", m.start ? personName(m.start) : ""].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    shown.sort(function (a, b) {
      if (memF.sort === "name") return memTitle(a).localeCompare(memTitle(b));
      if (memF.sort === "used") return String(b.used || "").localeCompare(String(a.used || ""));
      return String(b.created).localeCompare(String(a.created));
    });
    var all = memCache.filter(function (m) { return m.role !== "owner"; });
    if (memCount) memCount.textContent = all.length ? (shown.length === all.length ? all.length + (all.length === 1 ? " invite" : " invites") : shown.length + " of " + all.length) : "";
    list.textContent = "";
    if (!all.length) { list.appendChild(h("p", { class: "fr-note", text: "Nobody invited yet. Invites you create show up here." })); return; }
    if (!shown.length) { list.appendChild(h("p", { class: "fr-note", text: "No invites match." })); return; }
    shown.forEach(function (m) { list.appendChild(memberRow(m, list, m.id === memNew)); });
  }
  function roleRadios(name, cur, onPick) {
    var box = h("div", { class: "fr-roles", role: "radiogroup", "aria-label": "What they can do" });
    ROLES.forEach(function (r) {
      var inp = h("input", { type: "radio", name: name, value: r[0] }); if (r[0] === cur) inp.checked = true;
      inp.onchange = function () { if (inp.checked) onPick(r[0]); };
      box.appendChild(h("label", { class: "fr-role" }, [inp, h("span", {}, [h("b", { text: r[1] }), h("small", { text: r[2] })])]));
    });
    return box;
  }
  function inviteForm(list) {
    var pick = invitePick || { role: "view", person: "" }; invitePick = null;
    var role = pick.role, name = h("input", { type: "text", class: "fr-iname", maxlength: "60", placeholder: "Their name (shows on their invite)", "aria-label": "Their name" });
    // where the link opens the tree: filled in from the card when opened with "Share from here"
    var start = startSelect(pick.start || ""), startRow = h("label", { class: "fr-who" }, [h("span", { text: "Opens the tree at" }), start]);
    var who = personSelect(pick.person || selectedPerson()), whoRow = h("label", { class: "fr-who" }, [h("span", { text: "Who are they in the tree?" }), who]);
    var sync = function () { whoRow.hidden = role !== "own"; };
    if (pick.person && !pick.from) { var pn = personName(pick.person); if (pn) name.value = pn; }
    // typing a name that matches someone in the tree picks them, until the owner picks someone by hand
    var handPicked = !!pick.person;
    who.addEventListener("change", function () { handPicked = true; if (!name.value.trim() && who.value) name.value = personName(who.value); });
    name.addEventListener("input", function () {
      if (handPicked) return;
      var t = name.value.trim().toLowerCase(); if (t.length < 2) return;
      var all = peopleChoices(), hit = all.filter(function (p) { return p.n.toLowerCase() === t; });
      if (!hit.length) hit = all.filter(function (p) { return p.n.toLowerCase().indexOf(t + " ") === 0; });
      if (hit.length === 1) who.value = hit[0].id;
    });
    var sc = scopeRow(null), hr = role === "owner" ? null : hideRow(null, null, true), exp = expiryPicker(null, null);
    var go = btn("Create invite", async function () {
      errBox.textContent = "";
      if (exp.bad()) { errBox.textContent = "Pick a date…"; return; }
      if (sc.bad()) { errBox.textContent = "Tick at least one person, or choose Everyone."; return; }
      if (role === "own" && !who.value) { errBox.textContent = "Pick who they are in the tree, so the site knows which details are theirs."; who.focus(); return; }
      if (exp.bad()) { errBox.textContent = "Pick a date…"; return; }
      go.disabled = true; go.textContent = "Creating…";
      try {
        await post(S.base + "/api/members", Object.assign({ label: name.value, role: role, person: role === "own" ? who.value : null, start: start.value || null, scope: sc.get(), hide: hr ? hr.get() : null }, exp.val()));
        name.value = ""; await loadMembers(list, true);
      } catch (e) { fail(e); }
      go.disabled = false; go.textContent = "Create invite";
    }, "pri");
    var f = h("div", { class: "fr-card fr-invite" }, [h("b", { text: pick.start ? "Share from " + personName(pick.start) : "Invite someone" }), h("p", { text: "The link opens the tree straight away, no account needed. Anyone you pass it to gets the same access, so send it only to them. Remove stops it at once." }), name, startRow, roleRadios("frRole", role, function (r) { role = r; sync(); if (r === "own" && !who.value) who.focus(); }), whoRow, sc.el, exp.el, h("div", { class: "fr-acts" }, [go])]);
    sync();
    return f;
  }
  async function loadMembers(list, newest) {
    try {
      var r = await fetch(S.base + "/api/members", { credentials: "same-origin", cache: "no-store" }); if (!r.ok) throw err("http_" + r.status);
      var j = await r.json(), ms = j.members || [];
      memCache = ms; ownInfo = j; S.openLogOff = !!j.logOff; renderOwners();
      if (newest && ms.length) memNew = ms.reduce(function (a, b) { return String(b.created) > String(a.created) ? b : a; }).id;
      renderMembers();
    } catch (e) { list.textContent = ""; fail(e); }
  }
  function memberRow(m, list, open) {
    var title = memTitle(m);
    var day = function (t) { return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
    var sub = (m.url ? "Link on" + (m.used ? " · last opened " + day(m.used) : " · not opened yet") : "Link off")
      + (m.joined ? " · account " + (m.email || "") + (m.label && m.name && m.label !== m.name ? " (" + m.name + ")" : "") : "");
    if (m.role === "own") sub += " · as " + (m.person ? personName(m.person) : "nobody");
    if (m.scope && m.role !== "owner") sub += " · sees " + m.scope.length + " people";
    var change = async function (patch) {
      errBox.textContent = "";
      try { await post(S.base + "/api/members/" + m.id, patch); await loadMembers(list); } catch (e) { fail(e); loadMembers(list); }
    };
    var roleSel = h("select", { class: "fr-sel", "aria-label": "What " + title + " can do" });
    ROLES.forEach(function (r) { var o = h("option", { value: r[0], text: r[1] }); if (r[0] === m.role) o.selected = true; roleSel.appendChild(o); });
    var who = null;
    roleSel.onchange = function () {
      if (roleSel.value !== "own") { change({ role: roleSel.value }); return; }
      if (m.person) { change({ role: "own", person: m.person }); return; }
      // "Own details" needs to know who they are: ask, then save
      who = personSelect(selectedPerson());
      who.onchange = function () { if (who.value) change({ role: "own", person: who.value }); };
      row.insertBefore(h("label", { class: "fr-who" }, [h("span", { text: "Who are they in the tree?" }), who]), acts);
      who.focus();
    };
    var acts = h("div", { class: "fr-acts" }), box = m.url ? linkBox(m.url) : null;
    var linkAct = function (patch, b) { b.disabled = true; change(patch); };
    if (box) {
      acts.appendChild(copyBtn(box));
      if (navigator.share) acts.appendChild(btn("Send…", function () { navigator.share({ title: "Join our family tree", text: "Here's your invite to our family tree.", url: m.url }).catch(function () {}); }));
      var qm = qrBtn(m.url, "invite", null, title); if (qm) acts.appendChild(qm);
      var nl = btn("New link", function () { linkAct({ newLink: true }, nl); }); nl.title = "Make a fresh link for this person. The old one stops working.";
      var st = btn("Stop link", function () { linkAct({ stopLink: true }, st); }); st.title = "The link stops working." + (m.joined ? " Their account keeps access until you press Remove." : "");
      acts.appendChild(nl); acts.appendChild(st);
    } else {
      var on = btn("Make a new link", function () { linkAct({ newLink: true }, on); }, "pri");
      acts.appendChild(on);
    }
    var rm = btn("Remove", function () {
      if (rm.dataset.sure !== "1") { rm.dataset.sure = "1"; rm.textContent = "Remove? Press again"; setTimeout(function () { rm.dataset.sure = ""; rm.textContent = "Remove"; }, 4000); return; }
      rm.disabled = true;
      post(S.base + "/api/members/" + m.id, {}, "DELETE").then(function () { loadMembers(list); }, function (e) { fail(e); rm.disabled = false; });
    }, "ghost");
    acts.appendChild(rm);
    var whoBox = h("div", { class: "fr-mwho" }, [h("b", { text: title }), h("p", { text: sub })]);
    if (m.start) whoBox.appendChild(h("p", { class: "fr-start" }, [h("span", { class: "fr-pin", html: ICON.pin }), h("span", { text: "Starts at " + personName(m.start) })]));
    var head = h("div", { class: "fr-mtop" }, [whoBox, roleSel]);
    var row = h("div", { class: "fr-card fr-mem" + (m.joined ? "" : " wait") + (open ? " on" : "") }, [head]);
    if (box) { row.appendChild(box); var ol = opensLine(m.opens); if (ol) row.appendChild(ol); }
    if (m.role !== "owner" && m.url) row.appendChild(expiryPicker(m.expires, function (v) { return post(S.base + "/api/members/" + m.id, Object.assign({ setExpiry: true }, v)).then(function (r) { m.expires = r && r.expires || null; return r; }); }).el);
    if (m.role !== "owner") {
      // change where the invite link opens the tree
      var st0 = startSelect(m.start || ""); st0.setAttribute("aria-label", "Where " + title + "'s link opens the tree");
      st0.onchange = function () { change({ start: st0.value || null }); };
      row.appendChild(h("label", { class: "fr-who fr-mstart" }, [h("span", { text: "Opens the tree at" }), st0]));
      row.appendChild(scopeRow(m.scope, function (ids) { return post(S.base + "/api/members/" + m.id, { scope: ids }).then(function () { m.scope = ids; }); }).el);
      row.appendChild(hideRow(m.hide || null, function (v) { return post(S.base + "/api/members/" + m.id, { hide: v }).then(function () { m.hide = v; }); }, true).el);
    }
    row.appendChild(acts);
    return row;
  }

  // ---- link open log: "Opened 3 times, last 2 days ago" lines and the Link activity card (GET/POST <base>/api/opens, src/open-log.js) ----
  function agoText(iso) {
    var m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4));
    if (m < 1) return "just now";
    if (m < 60) return m === 1 ? "1 minute ago" : m + " minutes ago";
    var hr = Math.round(m / 60); if (hr < 24) return hr === 1 ? "1 hour ago" : hr + " hours ago";
    var d = Math.round(hr / 24); return d === 1 ? "1 day ago" : d + " days ago";
  }
  function opensLine(o) {
    if (S.openLogOff) return null;
    return h("p", { class: "fr-opens", text: o && o.n ? (o.n === 1 ? "Opened once, " : "Opened " + o.n + " times, last ") + agoText(o.last) : "Not opened yet" });
  }
  var DEV = { phone: "Phone", tablet: "Tablet", computer: "Computer" };
  function countryName(c) { try { return c ? new Intl.DisplayNames([navigator.language || "en"], { type: "region" }).of(c) : ""; } catch (e) { return c; } }
  function activityCard() {
    var list = h("ul", { class: "fr-actlist" }), note = h("p", { class: "fr-ppnote", role: "status" });
    var box = h("input", { type: "checkbox", id: "frOL" }), days = 90;
    var empty = h("p", { class: "fr-note", text: "No opens yet." });
    var fill = function (j) {
      days = j.days || 90; box.checked = !j.off; S.openLogOff = !!j.off; list.textContent = "";
      if (j.off) { list.appendChild(h("li", { class: "fr-note", text: "Logging is off." })); return; }
      if (!j.recent.length) { list.appendChild(empty); return; }
      j.recent.forEach(function (r) {
        var what = r.what.indexOf("invite:") === 0 ? "Invite" + (r.what.length > 7 ? ": " + r.what.slice(7) : "") : r.what === "edit" ? "Edit link" : "View link";
        var where = [DEV[r.device] || "", countryName(r.country)].filter(Boolean).join(", ");
        list.appendChild(h("li", {}, [h("b", { text: what }), h("span", { text: " " + agoText(r.at) + (where ? " · " + where : "") })]));
      });
    };
    var load = function () { fetch(S.base + "/api/opens", { credentials: "same-origin", cache: "no-store" }).then(function (r) { if (!r.ok) throw err("http_" + r.status); return r.json(); }).then(fill, function () { note.textContent = "Couldn't load link activity."; }); };
    box.addEventListener("change", function () {
      var on = box.checked; box.disabled = true; note.textContent = "";
      post(S.base + "/api/opens", { off: !on }).then(function () { note.textContent = on ? "Logging is on." : "Logging is off and the log was cleared."; load(); },
        function (e) { box.checked = !on; fail(e); }).then(function () { box.disabled = false; });
    });
    load();
    return h("div", { class: "fr-card fr-pp fr-act" }, [
      h("b", { text: "Link activity" }),
      h("p", { text: "When a view link, edit link or invite is opened, the time, the kind of device and the country are noted here. No address or name is stored, and entries are deleted after 90 days." }),
      h("label", { class: "fr-ppl", for: "frOL" }, [box, h("span", { text: "Keep a log of link opens" })]),
      list, note]);
  }

  // ---- privacy: what view links and view-only invites see (POST <base>/api/privacy, worker viewData) ----
  function privacyCard() {
    var box = h("input", { type: "checkbox", id: "frPP" }); box.checked = !!S.pp;
    var note = h("p", { class: "fr-ppnote", role: "status" });
    box.addEventListener("change", function () {
      var on = box.checked; box.disabled = true; note.textContent = "";
      post(S.base + "/api/privacy", { dead: on }).then(function () { S.pp = on ? 1 : 0; note.textContent = "Saved. People with a link see this the next time they open the tree."; },
        function (e) { box.checked = !on; fail(e); }).then(function () { box.disabled = false; });
    });
    return h("div", { class: "fr-card fr-pp" }, [
      h("b", { text: "Privacy" }),
      h("label", { class: "fr-ppl", for: "frPP" }, [box, h("span", { text: "Always show full details of people who have passed away" })]),
      h("p", { text: "View links and view-only invites then see their dates, places, notes and stories. Living people still show only their names." }),
      note,
      (function () { var d = hideRow(S.hd || [], function (v) { return post(S.base + "/api/privacy", { hide: v || [] }).then(function (r) { S.hd = r.hide || []; }); }, false); d.el.querySelector("b").textContent = "Hide from every link and invite"; return d.el; })()]);
  }

  // ---- Vault (end-to-end encrypted tree): the tree is scrambled in this browser (public/site/vault.js; worker vaultTree, vaultSave) ----
  var VK = null;
  // Turning the vault on, replacing its key or turning it off remakes every attached file: fetch it, scramble it (or open it, or
  // re-scramble it with the new key) here, upload the new copy, and swap the new id into the tree text. The site deletes the old copies.
  // mode: "enc" readable -> scrambled; "re" old key -> new key; "dec" scrambled -> readable
  async function convertFiles(text, mode, oldKey, newKey, say) {
    var V = window.__frVault, ids = fileIds(text), map = {}, i = 0;
    var upURL = S.base + "/api/files";
    for (var x = 0; x < ids.length; x++) {
      var id = ids[x];
      say && say((mode === "dec" ? "Opening" : "Scrambling") + " photos and files… " + (++i) + " of " + ids.length);
      var r = await V.rawFetch(S.base + "/api/files/" + id, { credentials: "same-origin" });
      if (!r.ok) continue; // already gone: leave the reference as it was
      var buf = await r.arrayBuffer(), payload, type = "application/octet-stream", name = "file";
      if (mode === "enc") {
        type = (r.headers.get("content-type") || type).split(";")[0];
        var cd = r.headers.get("content-disposition") || "", nm = /filename\*=UTF-8''([^;]+)/.exec(cd); try { name = nm ? decodeURIComponent(nm[1]) : name; } catch (e) {}
        payload = await V.encFile(newKey, buf, type, name);
      } else {
        var d = await V.decFile(oldKey, buf);
        if (mode === "re") payload = await V.encFile(newKey, d.bytes, d.type, d.name);
        else { payload = d.bytes; type = d.type; name = d.name; }
      }
      var up = await V.rawFetch(upURL, { method: "POST", credentials: "same-origin", headers: { "content-type": mode === "dec" ? type : "application/octet-stream", "x-file-name": mode === "dec" ? encodeURIComponent(name) : "file" }, body: payload });
      var j = {}; try { j = await up.json(); } catch (e) {}
      if (!up.ok) throw err(j.error === "quota" ? "There isn't enough file space to remake your photos and files (they are copied first). Remove some files and try again." : j.error === "too_big" ? "A file is too big to remake." : j.error || "http_" + up.status);
      map[id] = j.id;
    }
    var out = text; for (var old in map) out = out.split(old).join(map[old]);
    return { text: out, files: fileIds(out) };
  }
  // Earlier versions and backups were made readable before the vault was on: scramble each one here with the tree key and send it back
  // (worker vaultOld). Every saved version and backup is kept. Nothing is deleted until every one has been scrambled, so a closed tab
  // loses nothing: the next time the owner opens the tree, or presses the button in left menu > Extra-private tree, it carries on where it stopped.
  async function sweepOld(say) {
    var V = window.__frVault, k = await V.treeKey(), failed = 0;
    var get = async function (u) { var r = await fetch(S.base + u, { credentials: "same-origin" }); if (!r.ok) throw err("http_" + r.status); return r; };
    var bl = [], vl = [];
    try { bl = (await (await get("/api/backups")).json()).backups || []; } catch (e) { failed++; }
    try { vl = (await (await get("/api/versions")).json()).versions || []; } catch (e) { failed++; }
    var total = bl.length + vl.length, n = 0, put = function (o) { return post(S.base + "/api/vault/old", o); };
    for (var i = 0; i < bl.length; i++) {
      say && say("Scrambling earlier copies… " + (++n) + " of " + total, n, total);
      try { var t = await (await get("/api/backups/" + bl[i].id)).text(); if (t.indexOf('{"vault":1') !== 0) await put({ kind: "backup", id: bl[i].id, enc: await V.sealWith(k, t) }); }
      catch (e) { if (e.code !== "http_404") failed++; }
    }
    for (var j = 0; j < vl.length; j++) {
      say && say("Scrambling earlier copies… " + (++n) + " of " + total, n, total);
      try { var d = (await (await get("/api/versions/" + vl[j].v)).json()).data; if (d && !d.vault) await put({ kind: "version", v: vl[j].v, enc: await V.sealWith(k, JSON.stringify(d)) }); }
      catch (e) { if (e.code !== "http_404") failed++; }
    }
    if (failed) throw err("Some earlier copies could not be scrambled yet (" + failed + "). Nothing was deleted. Open left menu > Extra-private tree and press Scramble them now to carry on.");
    await put({ done: true });
  }
  // a small progress note while it runs on its own, when an earlier turn-on was interrupted
  function autoSweep() {
    var pill = h("div", { role: "status", style: "position:fixed;left:16px;bottom:16px;z-index:9999;background:var(--card,#fff);color:var(--ink,#222);border:1px solid var(--line,#ccc);border-radius:10px;padding:10px 14px;font:13px Inter,system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.18);max-width:300px" }, [h("div", { text: "Scrambling earlier copies…" }), h("progress", { max: "1", value: "0", style: "width:100%" })]);
    document.body.appendChild(pill);
    sweepOld(function (t, n, total) { pill.firstChild.textContent = t; if (total) pill.lastChild.value = n / total; })
      .then(function () { pill.firstChild.textContent = "Earlier copies are scrambled."; pill.lastChild.remove(); S.vaultOld = 0; setTimeout(function () { pill.remove(); }, 4000); },
        function (e) { pill.firstChild.textContent = e.message && /\s/.test(e.message) ? e.message : "Some earlier copies are still readable. Open left menu > Extra-private tree."; pill.lastChild.remove(); setTimeout(function () { pill.remove(); }, 12000); });
  }
  if (S.vault && S.vaultOld && S.mode === "owner" && S.base && !S.coOwner && S.base.indexOf("/t/") === 0) setTimeout(autoSweep, 3000);
  function fillVault() {
    var V = window.__frVault, st = function () { return window.__tree && window.__tree.state; };
    heading(S.vault ? "Extra-private tree is on" : "Extra-private tree (Vault, end-to-end encrypted)", S.vault
      ? "This tree is scrambled in your browser, so the site holds only unreadable text. Nobody, including the site's owner, can read it without the passphrase, the recovery key or a share link's key."
      : "Scramble this tree with a key only you hold. The site then can't read it, so a leak, a break-in or a court order at the site can't expose it. Everyone you share it with must be sent the key.");
    if (!V || !V.can) { body.appendChild(h("p", { class: "fr-note", text: "This browser can't do the scrambling here. Open the site on https in a current browser." })); return; }
    var twoFa = S.user && S.user.two ? pwField("6-digit code from your app", "one-time-code") : null;
    function authFields() { return [pwField("Your account password", "current-password"), twoFa]; }
    var msg = h("p", { class: "fr-note", role: "status" });
    function explain(e) {
      return e.code === "conflict" ? "The tree changed while you did this. Reload and try again."
        : /[a-z ]{8,}/i.test(e.code || "") && !/^http_/.test(e.code) ? e.code : "That didn't work (" + (e.code || e.message) + "). Please try again.";
    }
    function wipeLocal() { try { if (window.__frDraftClear) window.__frDraftClear(); } catch (e) {} try { forgetOffline(); } catch (e) {} }
    function run(label, fn, cls) {
      var b = btn(label, async function () {
        msg.textContent = ""; errBox.textContent = "";
        b.disabled = true; var was = b.textContent; b.textContent = "Working…";
        try { await fn(); } catch (e) { b.disabled = false; b.textContent = was; msg.textContent = e.message && e.mine ? e.message : explain(e); }
      }, cls || "pri"); return b;
    }
    function mine(t) { var e = new Error(t); e.mine = true; return e; }
    // a new passphrase + recovery key for a tree key: shows the recovery key and waits until it is saved
    function keyForm(action) {
      var p1 = pwField("New passphrase (at least 10 characters)", "new-password"), p2 = pwField("Type it again", "new-password"), pwd = authFields();
      var saved = h("input", { type: "checkbox" }), sure = h("input", { type: "checkbox" }), recBox = h("div"), made = null;
      var form = h("div", { class: "fr-card" }, [p1, p2].concat(pwd.filter(Boolean)));
      var step2 = h("div", { hidden: "hidden" });
      function check() {
        if (p1.value.length < 10) return "Use at least 10 characters. A few ordinary words in a row is a good passphrase.";
        if (p1.value !== p2.value) return "The two passphrases don't match.";
        if (!pwd[0].value) return "Type your account password to confirm.";
        return "";
      }
      var make = run("Make my keys", async function () {
        var bad = check(); if (bad) { make.disabled = false; make.textContent = "Make my keys"; throw mine(bad); }
        if (!VK || VK.action !== action) {
          var tk = action === "change" ? await currentKey() : await V.newTreeKey();
          var rec = V.newRecovery();
          VK = { action: action, tk: tk, rec: rec, keys: await V.makeKeys(p1.value, rec, tk) };
        }
        made = VK;
        recBox.textContent = "";
        var rk = h("input", { type: "text", readonly: "readonly", value: made.rec, "aria-label": "Recovery key", style: "font-family:monospace;font-size:16px;letter-spacing:.04em" });
        rk.addEventListener("focus", function () { rk.select(); });
        recBox.appendChild(h("p", { class: "fr-note", html: "<b>Your recovery key.</b> If you forget the passphrase, this is the only other way in. Write it down or save it in a password manager now. It is not stored anywhere else, and we cannot show it again." }));
        recBox.appendChild(rk);
        recBox.appendChild(h("div", { class: "fr-acts" }, [btn("Copy", function () { rk.select(); try { navigator.clipboard.writeText(made.rec); } catch (e) { document.execCommand("copy"); } }),
          btn("Save as a file", function () { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["Family Remnants Vault recovery key\n\n" + made.rec + "\n\nKeep this somewhere safe. Anyone with it and access to the tree's data can read the tree. Without it and the passphrase, nobody can.\n"], { type: "text/plain" })); a.download = "vault-recovery-key.txt"; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); })]));
        form.hidden = true; make.hidden = true; step2.hidden = false;
      });
      var go = run(action === "on" ? "Turn the Vault on" : action === "rekey" ? "Replace the key" : "Change passphrase", async function () {
        if (!made) throw mine("Press Make my keys first.");
        if (!saved.checked || !sure.checked) { go.disabled = false; go.textContent = go.dataset.l; throw mine("Tick both boxes to continue."); }
        var o = { action: action, base: S.version, password: pwd[0].value, code: twoFa ? twoFa.value : "", vault: made.keys };
        if (action !== "change") {
          var tx = JSON.stringify(st()), say = function (t) { msg.textContent = t; go.textContent = "Working…"; };
          var cv = await convertFiles(tx, action === "on" ? "enc" : "re", action === "on" ? null : await V.treeKey(), made.tk, say);
          o.enc = await V.sealWith(made.tk, cv.text); o.files = cv.files; o.n = (st().people || []).length;
        }
        await post(S.base + "/api/vault", o);
        if (action !== "change") await V.adopt(made.tk);
        VK = null;
        if (action === "on") {
          var bar = h("progress", { max: "1", value: "0", style: "width:100%" }); msg.parentNode.insertBefore(bar, msg);
          try { await sweepOld(function (t, n, total) { msg.textContent = t; go.textContent = "Working…"; if (total) bar.value = n / total; }); } catch (e) { /* the rest carries on from the Vault panel or the next visit */ }
          S.vault = 1;
        }
        wipeLocal(); location.reload();
      });
      go.dataset.l = go.textContent;
      step2.appendChild(recBox);
      step2.appendChild(h("label", { class: "fr-note", style: "display:flex;gap:8px;align-items:flex-start" }, [saved, document.createTextNode("I have saved my recovery key somewhere safe.")]));
      step2.appendChild(h("label", { class: "fr-note", style: "display:flex;gap:8px;align-items:flex-start" }, [sure, document.createTextNode("I understand that if I lose both the passphrase and the recovery key, this tree is gone for good and nobody can get it back.")]));
      step2.appendChild(h("div", { class: "fr-acts" }, [go]));
      return [form, h("div", { class: "fr-acts" }, [make]), step2];
    }
    function currentKey() { return V.treeKey(); }

    if (!S.vault) {
      var L = function (t) { return h("li", { text: t }); };
      body.appendChild(h("h3", { text: "How it changes everyday use" }));
      body.appendChild(h("ul", { class: "fr-note" }, [
        L("Everything is scrambled and unscrambled on your own devices, locally in your browser. The site never receives your passphrase or key, and never holds a readable copy."),
        L("It is a little slower. Opening the tree takes a moment longer (the passphrase is checked slowly on purpose), the tree is decrypted every time you open it, and every save scrambles the whole tree again. Photos, audio and documents are decrypted each time they are shown, so pages with many pictures load more slowly, and very large trees feel it most."),
        L("You type the passphrase when you open the tree on a new device or after closing the tab. Your device forgets the key when the tab closes, or when you press Lock now."),
        L("Relatives need a share link that carries the key, so send it privately. Everyone with that link sees the whole tree. Invites with roles and limits on who sees whom aren't possible."),
        L("Backups and earlier versions are kept, scrambled. Download opens them for you. Weekly backups need Plus, as before."),
      ]));
      body.appendChild(h("h3", { text: "What happens when you turn it on" }));
      body.appendChild(h("ul", { class: "fr-note" }, [
        L("Your existing backups, every saved version and every attached photo and file are scrambled in your browser with the new key and kept. Files are copied first, so you need some free file space for a moment. Switching on can take a while for a tree with a long history, a lot of files or big pictures, because every version, backup and file is scrambled on your device (a progress bar shows how far it has got). If you close the page, it carries on the next time you open the tree and nothing is lost."),
        L("Older versions, comments and suggestions the site holds readable are deleted, and every share link, invite, Ask a relative link and co-owner is switched off."),
        L("Stops working for this tree: hiding living people on links, suggested changes, comments, printed books made by the site, and the offline apps. Copies already in your Google Drive stay as they were. A readable copy of the tree may remain on devices where you opened it before."),
        L("If you lose both the passphrase and the recovery key, the tree and its files are gone for good. Nobody, including us, can reset it."),
      ]));
      keyForm("on").forEach(function (el) { body.appendChild(el); });
      body.appendChild(msg);
      return;
    }
    body.appendChild(h("div", { class: "fr-acts" }, [btn("Lock now", function () { V.forget(); location.reload(); }, "pri")]));
    if (S.vaultOld) { // an earlier turn-on was interrupted, or some copies were left readable
      var sb = btn("Scramble them now", async function () { sb.disabled = true; try { await sweepOld(function (t) { msg.textContent = t; }); S.vaultOld = 0; location.reload(); } catch (e) { sb.disabled = false; msg.textContent = explain(e); } }, "pri");
      body.appendChild(h("div", { class: "fr-card" }, [h("b", { text: S.vaultOld + " earlier copies are still readable on the site" }), h("p", { text: "Some saved versions or backups from before the vault was turned on have not been scrambled yet. This scrambles all of them, and nothing is deleted. If you close the page it carries on next time." }), h("div", { class: "fr-acts" }, [sb])]));
    }
    body.appendChild(h("p", { class: "fr-note", text: "Lock now forgets the key in this tab. Closing the tab does the same." }));
    body.appendChild(h("h3", { text: "Change the passphrase" }));
    body.appendChild(h("p", { class: "fr-note", text: "This also gives you a new recovery key; the old one stops working. It works from a recovery-key sign-in too, if you forgot the passphrase." }));
    keyForm("change").forEach(function (el) { body.appendChild(el); });
    body.appendChild(h("h3", { text: "Replace the tree's key" }));
    body.appendChild(h("p", { class: "fr-note", text: "Do this if a link was passed to someone who shouldn't have it. Every share link stops working, earlier versions are cleared, and you get a new passphrase and recovery key." }));
    keyForm("rekey").forEach(function (el) { body.appendChild(el); });
    var pb = authFields();
    body.appendChild(h("h3", { text: "Turn the Vault off" }));
    body.appendChild(h("p", { class: "fr-note", text: "The tree is stored readable again, so the site can once more share it with limits, back it up and print it. Share links made as a Vault are switched off, and earlier versions and backups are cleared, because only the vault's key could open them. Download any backup you want first." }));
    body.appendChild(h("div", { class: "fr-cards" }, [h("div", { class: "fr-card" }, pb.filter(Boolean))]));
    body.appendChild(h("div", { class: "fr-acts" }, [run("Turn the Vault off", async function () {
      var cv = await convertFiles(JSON.stringify(st()), "dec", await V.treeKey(), null, function (t) { msg.textContent = t; });
      await post(S.base + "/api/vault", { action: "off", base: S.version, password: pb[0].value, code: twoFa ? twoFa.value : "", data: JSON.parse(cv.text), files: cv.files, n: (st().people || []).length });
      V.forget(); S.vault = 0; wipeLocal(); location.reload();
    }, "")]));
    body.appendChild(msg);
  }
  function pwField(label, auto) { return h("input", { type: "password", autocomplete: auto || "off", spellcheck: "false", "aria-label": label, placeholder: label }); }

  // ---- Passphrase lock: the owner types a passphrase to open this tree (worker passLockRoute, lockGate) ----
  function fillLock() {
    var NAMES = { passphrase: "passphrase", pin: "passcode", pattern: "pattern" }, cur = S.plock ? (S.plock === "pin" || S.plock === "pattern" ? S.plock : "passphrase") : "";
    heading("Lock this tree", cur
      ? "This tree asks for its " + NAMES[cur] + " before it opens in your account. While it is locked, share links, invites and co-owner access to it are paused. Turning the lock off brings them back."
      : "Ask for a passphrase, a number passcode or a swipe pattern before this tree opens in your account, for example if others use your device. Share links, invites and co-owner access are paused while it is on, and come back when you turn it off. Nothing is deleted.");
    body.appendChild(h("p", { class: "fr-note", text: "What it does and doesn't do: it keeps people out of this tree, including anyone using your signed-in account or device. It does not scramble the tree on the site, so the site can still read it, and backups and files carry on as normal. If you forget it, your account password turns the lock off." }));
    var twoFa = S.user && S.user.two ? h("input", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "7", placeholder: "6-digit code from your app", "aria-label": "6-digit code from your app" }) : null;
    function pw(label, auto) { return h("input", { type: "password", autocomplete: auto, spellcheck: "false", placeholder: label, "aria-label": label }); }
    var msg = h("p", { class: "fr-note", role: "status" });
    function go(label, fields, act, extra, check, cls) {
      var b = btn(label, async function () {
        msg.textContent = ""; if (check && !check()) return;
        b.disabled = true; var was = b.textContent; b.textContent = "Working…";
        try { await post(S.base + "/api/passlock", Object.assign({ action: act, password: fields.pw.value, code: twoFa ? twoFa.value : "" }, extra ? extra() : {})); location.reload(); }
        catch (e) { b.disabled = false; b.textContent = was; msg.textContent = /[a-z ]{8,}/i.test(e.code || "") && !/^http_/.test(e.code) ? e.code : "That didn't work (" + (e.code || e.message) + "). Please try again."; }
      }, cls || "pri"); return b;
    }
    if (cur) body.appendChild(h("div", { class: "fr-acts" }, [btn("Lock now", function () { post(S.base + "/api/lockout", {}).then(function () { location.reload(); }, function (e) { msg.textContent = "That didn't work (" + (e.code || e.message) + ")."; }); }, "pri")]));
    body.appendChild(h("h3", { text: cur ? "Change the lock" : "Turn it on" }));
    var kind = cur || "passphrase", secret = "", tabs = h("div", { class: "fr-acts", role: "group", "aria-label": "Kind of lock", style: "margin-bottom:14px" }), area = h("div", { class: "fr-card" });
    var p1 = pw("Passphrase (at least 6 characters)", "new-password"), p2 = pw("Type it again", "new-password"), a1 = pw("Your account password", "current-password");
    var tabBtns = {};
    function pick(k) {
      kind = k; secret = ""; msg.textContent = "";
      Object.keys(tabBtns).forEach(function (x) { tabBtns[x].setAttribute("aria-pressed", x === k ? "true" : "false"); tabBtns[x].className = "btn" + (x === k ? " pri" : ""); });
      area.textContent = "";
      if (k === "passphrase") { area.appendChild(p1); area.appendChild(p2); }
      else if (window.FrLock) {
        var box = h("div"); area.appendChild(box);
        FrLock.setup(box, k, function (s) { secret = s; box.textContent = ""; box.appendChild(h("p", { class: "fr-note", text: "✓ " + (k === "pin" ? "Passcode" : "Pattern") + " ready. Confirm with your account password below." })); });
      }
      area.appendChild(a1); if (twoFa) area.appendChild(twoFa);
    }
    ["passphrase", "pin", "pattern"].forEach(function (k) { var b = btn(k === "pin" ? "Passcode" : k === "pattern" ? "Pattern" : "Passphrase", function () { pick(k); }, ""); tabBtns[k] = b; tabs.appendChild(b); });
    body.appendChild(tabs);
    body.appendChild(h("div", { class: "fr-cards" }, [area]));
    var check = function () {
      if (kind === "passphrase") { if (p1.value.length < 6) { msg.textContent = "Use at least 6 characters. A few ordinary words in a row is a good passphrase."; return false; } if (p1.value !== p2.value) { msg.textContent = "The two passphrases don't match."; return false; } }
      else if (!secret) { msg.textContent = kind === "pin" ? "Enter the passcode twice first." : "Draw the pattern twice first."; return false; }
      if (!a1.value) { msg.textContent = "Type your account password to confirm."; return false; } return true;
    };
    body.appendChild(h("div", { class: "fr-acts" }, [go(cur ? "Change the lock" : "Turn the lock on", { pw: a1 }, cur ? "change" : "on", function () { return { kind: kind, passphrase: kind === "passphrase" ? p1.value : secret }; }, check)]));
    pick(kind);
    if (cur) {
      var a2 = pw("Your account password", "current-password");
      body.appendChild(h("h3", { text: "Turn it off" }));
      body.appendChild(h("div", { class: "fr-cards" }, [h("div", { class: "fr-card" }, [a2])]));
      body.appendChild(h("div", { class: "fr-acts" }, [go("Turn the lock off", { pw: a2 }, "off", null, function () { if (!a2.value) { msg.textContent = "Type your account password to confirm."; return false; } return true; }, "")]));
    }
    body.appendChild(msg);
  }

  // ---- Backups: a copy of the tree every week, kept online (worker runBackups; GET/POST <base>/api/backups) ----
  function fmtWhen(iso) { return new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { weekday: "short", day: "numeric", month: "long", year: "numeric" }); }
  function fmtSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function fillBackups() {
    heading("Backups", "Every week the site saves a copy of this tree on its own, kept apart from the tree itself. The newest 8 are kept. Download one to keep on your computer, or load it back with Import or export.");
    var list = h("div", { class: "fr-cards fr-bks" }, [h("p", { class: "fr-note", text: "Loading backups…" })]);
    var now = btn("Back up now", function () {
      now.disabled = true; now.textContent = "Backing up…"; errBox.textContent = "";
      post(S.base + "/api/backups", {}).then(function () { loadBackups(list); },
        function (e) { errBox.textContent = e.code === "too_soon" ? "You just made a backup. Try again in a few minutes." : e.code === "no_storage" ? "Backups aren't switched on for this site yet." : ""; if (!errBox.textContent) fail(e); })
        .then(function () { now.disabled = false; now.textContent = "Back up now"; });
    }, "pri");
    body.appendChild(h("div", { class: "fr-acts" }, [now]));
    body.appendChild(list);
    body.appendChild(h("p", { class: "fr-note", text: "Photos and files stay stored with the tree, so a backup holds everything else: people, details, stories and links between them." }));
    if (S.user) {
      var clouds = h("div", { class: "fr-cards fr-clouds" }, [h("p", { class: "fr-note", text: "Loading…" })]);
      body.appendChild(h("section", { class: "fr-inv fr-cloud-sec" }, [h("h3", { text: "Also copy to Google Drive" }),
        h("p", { class: "fr-intro", text: "Optional. Each backup of this tree is also saved in your Google Drive. The site can only see the files it puts there." }), clouds]));
      loadClouds(clouds);
    }
    loadBackups(list);
  }
  // Google Drive (worker cloudStatus, /cloud/<p>/connect, /api/cloud, /api/cloud/<p>/disconnect)
  var CLOUD_ERR = { reconnect: "Access was taken back or ran out. Press Connect again.", not_ready: "This service isn't set up on the site right now." };
  async function loadClouds(box) {
    try {
      var r = await fetch(S.base + "/api/cloud", { credentials: "same-origin" }); if (!r.ok) throw err("http_" + r.status);
      var j = await r.json(); box.textContent = "";
      j.clouds.forEach(function (c) {
        var info = h("div", { class: "fr-cl-info" }, [h("b", { text: c.name })]), acts = h("div", { class: "fr-acts" });
        if (!c.ready) info.appendChild(h("p", { text: "Not set up on this site yet." }));
        else if (!c.linked) {
          info.appendChild(h("p", { text: "Not connected." }));
          acts.appendChild(btn("Connect", function () { location.href = S.base + "/cloud/" + c.id + "/connect"; }, "pri"));
        } else {
          info.appendChild(h("p", { text: c.label ? "Connected as " + c.label : "Connected" }));
          var chk = h("input", { type: "checkbox", id: "frCl-" + c.id }); chk.checked = c.on;
          chk.addEventListener("change", function () {
            chk.disabled = true;
            post(S.base + "/api/cloud", { provider: c.id, on: chk.checked }).then(function () { loadClouds(box); }, function (e) { chk.checked = !chk.checked; chk.disabled = false; fail(e); });
          });
          info.appendChild(h("label", { class: "fr-ppl", for: "frCl-" + c.id }, [chk, h("span", { text: "Copy this tree's backups here" })]));
          if (c.on && c.error) info.appendChild(h("p", { class: "fr-cl-err", text: CLOUD_ERR[c.error] || "The last copy didn't work. It will try again with the next backup." }));
          else if (c.on && c.last) info.appendChild(h("p", { text: "Last copy: " + fmtWhen(c.last) }));
          var dis = btn("Disconnect", function () {
            if (dis.dataset.sure !== "1") { dis.dataset.sure = "1"; dis.textContent = "Disconnect? Press again"; setTimeout(function () { dis.dataset.sure = ""; dis.textContent = "Disconnect"; }, 4000); return; }
            dis.disabled = true;
            post(S.base + "/api/cloud/" + c.id + "/disconnect", {}).then(function () { loadClouds(box); }, function (e) { dis.disabled = false; fail(e); });
          }, "ghost");
          acts.appendChild(dis);
        }
        box.appendChild(h("div", { class: "fr-card fr-bk fr-cl" + (c.linked && c.on ? " on" : "") }, [info, acts]));
      });
    } catch (e) { box.textContent = ""; fail(e); }
  }
  // back from Google: open Backups and say how it went
  function cloudReturn() {
    var m = /[?&]cloud=(google)-(connected|cancelled|failed)/.exec(location.search);
    if (!m || S.mode !== "owner") return;
    history.replaceState(history.state, "", location.pathname + location.search.replace(/[?&]cloud=[\w-]+/, "").replace(/^&/, "?") + location.hash);
    openBackups();
    var nm = "Google Drive";
    var msg = m[2] === "connected" ? "Connected to " + nm + ". A first copy is there now." : m[2] === "cancelled" ? "Not connected. Nothing was changed." : "Connecting to " + nm + " didn't work. Please try again.";
    var hd = body.querySelector("h2");
    if (hd) hd.parentNode.insertBefore(h("p", { class: "fr-cl-msg" + (m[2] === "connected" ? " ok" : ""), role: "status", text: msg }), hd.nextSibling);
  }
  async function loadBackups(list) {
    try {
      var r = await fetch(S.base + "/api/backups", { credentials: "same-origin" }); if (!r.ok) throw err("http_" + r.status);
      var j = await r.json(); list.textContent = "";
      if (!j.on) { list.appendChild(h("p", { class: "fr-note", text: "Backups aren't switched on for this site yet." })); return; }
      if (!j.backups.length) { list.appendChild(h("p", { class: "fr-note", text: "No backups yet. The first one is made within a day, or press Back up now." })); return; }
      if (j.next) list.appendChild(h("p", { class: "fr-note", text: "Next automatic backup: " + fmtWhen(j.next) + " (only if the tree has changed)." }));
      j.backups.forEach(function (b) {
        var a = h("a", { class: "btn", href: S.base + "/api/backups/" + b.id, download: "", text: "Download" });
        if (S.vault) { // a Vault backup is scrambled: open it here, then save the readable file
          a = btn("Download", async function () {
            a.disabled = true;
            try {
              var rr = await fetch(S.base + "/api/backups/" + b.id, { credentials: "same-origin" }); if (!rr.ok) throw err("http_" + rr.status);
              var plain = await window.__frVault.openText(await rr.text());
              var u = document.createElement("a"); u.href = URL.createObjectURL(new Blob([plain], { type: "application/json" })); u.download = "family-tree-backup-" + String(b.at).slice(0, 10) + ".json"; u.click(); setTimeout(function () { URL.revokeObjectURL(u.href); }, 5000);
            } catch (e) { fail(e); }
            a.disabled = false;
          });
        }
        list.appendChild(h("div", { class: "fr-card fr-bk" }, [
          h("div", {}, [h("b", { text: fmtWhen(b.at) }), h("p", { text: (b.kind === "now" ? "Made by you · " : "Weekly · ") + (b.people || 0) + " people · " + fmtSize(b.size) })]),
          h("div", { class: "fr-acts" }, [a])]));
      });
    } catch (e) { list.textContent = ""; fail(e); }
  }

  // ---- Owners: co-owners, and handing the tree to someone else ----
  // A co-owner (members role "owner") can do everything the owner can, except delete the tree, hand it over, or
  // add and remove co-owners. Their invite needs an account and a yes, and then is used up. Handing over makes
  // someone who already has the tree in their account its main owner, once they accept (src/worker.js).
  var ownBox = null, ownInfo = null, ownForm = "";
  function sayErr(e) { var m = (e && (e.code || e.message)) || ""; if (/\s/.test(m)) errBox.textContent = m; else fail(e); }
  function owners() {
    ownBox = h("div", { class: "fr-owners" }, [h("p", { class: "fr-note", text: "Loading…" })]);
    var wrap = h("section", { class: "fr-inv fr-own-sec" }, [h("h3", { text: "Owners" }), ownBox]);
    if (ownInfo) renderOwners();
    return wrap;
  }
  function who(m) { return m.label || m.name || (m.email ? m.email.split("@")[0] : ""); }
  function renderOwners() {
    if (!ownBox || !ownInfo) return;
    var box = ownBox, j = ownInfo, primary = !!j.primary, refresh = function () { loadMembers(memList || h("div")); };
    box.textContent = "";
    var co = memCache.filter(function (m) { return m.role === "owner" && m.joined; });
    var waiting = memCache.filter(function (m) { return m.role === "owner" && !m.joined; });
    var joined = memCache.filter(function (m) { return m.joined && m.role !== "owner"; });
    box.appendChild(h("p", { class: "fr-intro", text: primary
      ? "Co-owners can change everything and invite relatives. Only you, the main owner, can delete the tree, hand it over, or change co-owners."
      : "You're a co-owner. Only the main owner can delete the tree, hand it over, or change co-owners." }));
    // the main owner and each co-owner
    var list = h("div", { class: "fr-olist" });
    var o = j.owner || {};
    list.appendChild(h("div", { class: "fr-orow" }, [h("div", { class: "fr-mwho" }, [h("b", { text: (o.name || (o.email || "").split("@")[0] || "Owner") + (primary ? " (you)" : "") }), h("p", { text: "Main owner" + (o.email ? " · " + o.email : "") })])]));
    co.forEach(function (m) {
      var mine = S.user && m.email === S.user.email;
      var acts = [];
      if (primary) {
        var rm = btn("Remove", function () {
          if (rm.dataset.sure !== "1") { rm.dataset.sure = "1"; rm.textContent = "Remove? Press again"; setTimeout(function () { rm.dataset.sure = ""; rm.textContent = "Remove"; }, 4000); return; }
          rm.disabled = true; post(S.base + "/api/members/" + m.id, {}, "DELETE").then(refresh, function (e) { sayErr(e); rm.disabled = false; });
        }, "ghost");
        acts.push(rm);
      }
      list.appendChild(h("div", { class: "fr-orow" }, [h("div", { class: "fr-mwho" }, [h("b", { text: who(m) + (mine ? " (you)" : "") }), h("p", { text: "Co-owner" + (m.email ? " · " + m.email : "") })]), h("div", { class: "fr-acts" }, acts)]));
    });
    box.appendChild(list);
    // co-owner invites not yet used: one use, needs an account
    waiting.forEach(function (m) {
      var lb = m.url ? linkBox(m.url) : null, acts = [];
      if (lb) { acts.push(copyBtn(lb)); if (navigator.share) acts.push(btn("Send…", function () { navigator.share({ title: "Co-own our family tree", text: "Here's your invite to co-own our family tree.", url: m.url }).catch(function () {}); })); }
      if (primary) acts.push(btn("Stop link", function (e) { e.target.disabled = true; post(S.base + "/api/members/" + m.id, {}, "DELETE").then(refresh, function (x) { sayErr(x); e.target.disabled = false; }); }, "ghost"));
      box.appendChild(h("div", { class: "fr-card fr-mem wait" }, [h("div", { class: "fr-mwho" }, [h("b", { text: (who(m) || "Co-owner invite") }), h("p", { text: "Co-owner invite · works once · they log in and say yes" })]), lb || h("span"), h("div", { class: "fr-acts" }, acts)]));
    });
    if (!primary) return;
    // add a co-owner: a one-use invite link, or someone who already has the tree in their account
    if (ownForm === "add") box.appendChild(addCoOwner(joined, refresh));
    else if (ownForm === "hand") box.appendChild(handForm(co.concat(joined), refresh));
    var ho = j.handover;
    if (ho) {
      var until = new Date(ho.until).toLocaleDateString(undefined, { day: "numeric", month: "long" });
      box.appendChild(h("div", { class: "fr-card on fr-hand" }, [h("b", { text: "Handing over to " + (ho.name || ho.email.split("@")[0]) }),
        h("p", { text: "Waiting for them to accept, until " + until + ". Nothing changes until they do." + (ho.keep ? " You'll stay on as a co-owner." : " You'll lose access to the tree.") }),
        h("div", { class: "fr-acts" }, [btn("Cancel handover", function (e) { e.target.disabled = true; post(S.base + "/api/handover", {}, "DELETE").then(refresh, function (x) { sayErr(x); e.target.disabled = false; }); }, "ghost")])]));
    }
    if (!ownForm) box.appendChild(h("div", { class: "fr-acts" }, [
      btn("Add a co-owner", function () { ownForm = "add"; errBox.textContent = ""; renderOwners(); }),
      ho ? null : btn("Hand over this tree", function () { ownForm = "hand"; errBox.textContent = ""; renderOwners(); }, "ghost"),
    ].filter(Boolean)));
  }
  function addCoOwner(joined, refresh) {
    var close = function () { ownForm = ""; renderOwners(); };
    var label = h("input", { type: "text", maxlength: "60", placeholder: "Their name", "aria-label": "Their name" });
    var mk = btn("Make co-owner invite", function () {
      if (mk.dataset.sure !== "1") { mk.dataset.sure = "1"; mk.textContent = "Sure? Press again"; setTimeout(function () { mk.dataset.sure = ""; mk.textContent = "Make co-owner invite"; }, 4000); return; }
      mk.disabled = true; errBox.textContent = "";
      post(S.base + "/api/members", { label: label.value, role: "owner" }).then(function () { ownForm = ""; refresh(); }, function (e) { sayErr(e); mk.disabled = false; });
    }, "pri");
    var kids = [h("b", { text: "Add a co-owner" }),
      h("p", { text: "They'll be able to change everything in the tree, make share links, and invite or remove relatives. Only add someone you trust with the whole tree." }),
      label,
      h("p", { class: "fr-note", text: "The invite link works once. They log in (or make a free account) and say yes." }),
      h("div", { class: "fr-acts" }, [mk, btn("Cancel", close, "ghost")])];
    if (joined.length) {
      var sel = h("select", { class: "fr-sel", "aria-label": "Someone who already joined" });
      sel.appendChild(h("option", { value: "", text: "Or pick someone who already joined" }));
      joined.forEach(function (m) { sel.appendChild(h("option", { value: m.id, text: who(m) + (m.email ? " (" + m.email + ")" : "") })); });
      var up = btn("Make co-owner", function () {
        if (!sel.value) { sel.focus(); return; }
        if (up.dataset.sure !== "1") { up.dataset.sure = "1"; up.textContent = "Sure? Press again"; setTimeout(function () { up.dataset.sure = ""; up.textContent = "Make co-owner"; }, 4000); return; }
        up.disabled = true; errBox.textContent = "";
        post(S.base + "/api/members/" + sel.value, { role: "owner" }).then(function () { ownForm = ""; refresh(); }, function (e) { sayErr(e); up.disabled = false; });
      });
      kids.splice(4, 0, h("div", { class: "fr-orow2" }, [sel, up]));
    }
    return h("div", { class: "fr-card fr-invite" }, kids);
  }
  function handForm(people, refresh) {
    var close = function () { ownForm = ""; renderOwners(); };
    if (!people.length) return h("div", { class: "fr-card" }, [h("b", { text: "Hand over this tree" }),
      h("p", { text: "You can hand the tree only to someone who has it in their account. Invite them first (any role), and once they press Add to My trees, come back here." }),
      h("div", { class: "fr-acts" }, [btn("OK", close)])]);
    var sel = h("select", { class: "fr-sel", "aria-label": "New owner" });
    sel.appendChild(h("option", { value: "", text: "Who should own it?" }));
    people.forEach(function (m) { sel.appendChild(h("option", { value: m.id, text: who(m) + (m.email ? " (" + m.email + ")" : "") })); });
    var keep = h("input", { type: "checkbox", checked: "" });
    var pw = h("input", { type: "password", autocomplete: "current-password", placeholder: "Your password", "aria-label": "Your password" });
    var code = S.user && S.user.two ? h("input", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "7", placeholder: "6-digit code from your app", "aria-label": "6-digit code from your app" }) : null;
    var go = btn("Hand over", function () {
      errBox.textContent = "";
      if (!sel.value) { errBox.textContent = "Pick who should own the tree."; sel.focus(); return; }
      if (!pw.value) { errBox.textContent = "Type your password to confirm."; pw.focus(); return; }
      go.disabled = true;
      post(S.base + "/api/handover", { to: sel.value, password: pw.value, code: code ? code.value : "", keep: keep.checked }).then(function () { ownForm = ""; refresh(); }, function (e) { sayErr(e); go.disabled = false; });
    }, "danger solid");
    var kids = [h("b", { text: "Hand over this tree" }),
      h("p", { text: "The person you pick becomes the main owner: they can delete the tree, change co-owners, or hand it on. They have 14 days to accept. Until then nothing changes, and you can cancel." }),
      sel,
      h("label", { class: "fr-check" }, [keep, h("span", { text: "Keep me on as a co-owner" })])];
    if (ownInfo && ownInfo.siteTools) kids.push(h("p", { class: "fr-note fr-warnline", text: "This is the site's main family tree. Its owner also gets the site owner's page for password reset links." }));
    kids.push(pw); if (code) kids.push(code);
    kids.push(h("div", { class: "fr-acts" }, [go, btn("Cancel", close, "ghost")]));
    return h("div", { class: "fr-card fr-hand" }, kids);
  }
  // offered this tree: say yes or no from the tree itself (also on My trees)
  if (S.handover && S.user) (function () {
    var ho = S.handover;
    var bar = h("div", { class: "fr-invbar fr-handbar", role: "status" });
    var close = function () { bar.remove(); };
    var yes = btn("Accept", function () {
      if (yes.dataset.sure !== "1") { yes.dataset.sure = "1"; yes.textContent = "Accept? Press again"; setTimeout(function () { yes.dataset.sure = ""; yes.textContent = "Accept"; }, 4000); return; }
      yes.disabled = true; post("/api/handover/accept", { tree: ho.tree }).then(function (j) { location.href = j.url; }, function (e) { yes.disabled = false; msg.textContent = /\s/.test(e.code || "") ? e.code : "That didn't work. Try again from My trees."; });
    }, "pri");
    var no = btn("Decline", function () { no.disabled = true; post("/api/handover/decline", { tree: ho.tree }).then(close, function () { no.disabled = false; }); }, "ghost");
    var msg = h("p", { text: ho.from + " wants to hand this tree to you. You'd become its main owner." });
    [h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }), h("b", { text: "Take over this tree?" }), msg, h("div", { class: "fr-acts" }, [yes, no])].forEach(function (k) { bar.appendChild(k); });
    bar.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    function place() { var st = document.getElementById("stage"); if (st && !st.contains(bar)) st.appendChild(bar); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(place, 300); }); else setTimeout(place, 300);
  })();

  // ---- side menu ----
  function navBtn(id, icon, label, fn) {
    var b = h("button", { class: "nav", id: id, type: "button", onclick: fn });
    b.innerHTML = icon; b.appendChild(document.createTextNode(label));
    return b;
  }
  function logOut(all) {
    forgetOffline();
    post("/api/logout", all === true ? { all: true } : {}).catch(function () { return {}; }).then(function (j) { location.href = j && j.other ? "/account" : "/"; });
  }
  // Several accounts in one browser: the list of the others, switching, adding, signing one out (worker /api/accounts)
  function switchTo(id) {
    forgetOffline();
    post("/api/accounts/switch", { id: id }).then(function (j) { location.href = j.next || "/account"; }, function () { location.reload(); });
  }
  // the pop-up that asks before switching (fades in and out over a blurred page, like the other pop-ups)
  var swModal = null;
  function confirmSwitch(o, nm) {
    if (swModal) swModal.remove();
    function close() { m.classList.remove("open"); setTimeout(function () { m.remove(); if (swModal === m) swModal = null; }, 200); document.removeEventListener("keydown", key); }
    function key(e) { if (e.key === "Escape") close(); }
    var yes = h("button", { type: "button", class: "btn pri", text: "Switch to this account", onclick: function () { yes.disabled = true; yes.textContent = "Switching…"; switchTo(o.id); } });
    var no = h("button", { type: "button", class: "btn ghost", text: "Cancel", onclick: close });
    var box = h("div", { class: "fr-box fr-swbox", role: "dialog", "aria-modal": "true", "aria-label": "Switch account" }, [
      h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }),
      h("div", { class: "fr-swav", "aria-hidden": "true", text: nm.charAt(0).toUpperCase() }),
      h("h2", { text: "Switch to " + nm + "?" }),
      h("p", { class: "fr-intro", text: o.email }),
      h("p", { class: "fr-intro", text: "You stay signed in to " + S.user.email + " and can switch back any time." }),
      h("div", { class: "fr-acts" }, [yes, no])
    ]);
    var m = h("div", { class: "fr-modal fr-sw", onclick: function (e) { if (e.target === m) close(); } }, [box]);
    swModal = m; document.body.appendChild(m); document.addEventListener("keydown", key);
    requestAnimationFrame(function () { requestAnimationFrame(function () { m.classList.add("open"); yes.focus(); }); });
  }
  function fillAccounts(box) {
    fetch("/api/accounts", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) return;
      box.textContent = "";
      (j.others || []).forEach(function (o) {
        var nm = o.name || o.email.split("@")[0];
        var row = h("div", { class: "fr-acc" });
        var who = h("div", { class: "fr-accgo", title: o.email }, [
          h("span", { class: "fr-av alt", "aria-hidden": "true", text: nm.charAt(0).toUpperCase() }),
          h("span", { class: "fr-accn" }, [h("b", { text: nm }), h("small", { text: o.email })])
        ]);
        var go = h("button", { type: "button", class: "fr-accsw", text: "Switch", title: "Switch to this account", onclick: function () { confirmSwitch(o, nm); } });
        var x = h("button", { type: "button", class: "fr-accx", title: "Sign " + o.email + " out", "aria-label": "Sign " + o.email + " out", text: "✕", onclick: function () {
          x.disabled = true; post("/api/accounts/remove", { id: o.id }).then(function () { fillAccounts(box); }, function () { x.disabled = false; });
        } });
        row.appendChild(who);
        row.appendChild(go); row.appendChild(x); box.appendChild(row);
      });
      if ((j.others || []).length + 1 < (j.max || 5)) box.appendChild(navBtn("addAcctB", ICON.add2, "Add another account", function () { location.href = "/login?add=1"; }));
      if ((j.others || []).length) box.appendChild(navBtn("outAllB", ICON.out, "Log out of all accounts", function () { logOut(true); }));
    }).catch(function () {});
  }
  // Settings > Account (first tab): who is signed in, switching accounts, My trees, apps, security, log out, delete
  function fillAccountTab() {
    var p = document.getElementById("setp-acct"); if (!p || p.getAttribute("data-fr")) return; p.setAttribute("data-fr", "1");
    function sec(title, kids) { return h("section", {}, [h("div", { class: "sth", text: title }) ].concat(kids)); }
    function row(label, note, el) { return h("div", { class: "fr-arow" }, [h("div", {}, [h("b", { text: label }), h("small", { text: note })]), el]); }
    function lnk(t, href, cls, blank) { var a = h("a", { class: "btn " + (cls || "ghost"), href: href, text: t }); if (blank) { a.target = "_blank"; a.rel = "noopener"; } return a; }
    if (!S.user) {
      p.appendChild(sec("Account", [h("p", { class: "fr-anote", text: "You are not signed in. Log in or make a free account to save your tree and find it on any device." }),
        h("div", { class: "acts", style: "margin:0" }, [lnk("Log in or sign up", "/login?next=" + encodeURIComponent(location.pathname), "pri")])]));
      return;
    }
    var nm = displayName();
    p.insertBefore(sec("Signed in", [h("div", { class: "fr-me" }, [h("span", { class: "fr-av big", "aria-hidden": "true", text: nm.charAt(0).toUpperCase() }),
      h("span", { class: "fr-accn" }, [h("b", { text: nm }), h("small", { text: S.user.email })])]), h("div", { class: "acts", style: "margin:12px 0 0" }, [h("button", { type: "button", class: "btn", id: "outSetB", text: "Log out", onclick: function () { logOut(); } })])]), p.firstChild);
    // the name box also keeps the account's own name (the one in the menu); it used to live on My trees
    var wi = document.getElementById("whoI");
    if (wi && !S.offline) {
      if (!wi.value && S.user.name) { wi.value = S.user.name; try { localStorage.setItem("family-archive-name", S.user.name); } catch (e) {} }
      var nt = null;
      wi.addEventListener("input", function () { clearTimeout(nt); nt = setTimeout(function () {
        var v = wi.value.trim().slice(0, 80);
        post("/api/me", { name: v }).then(function () {
          S.user.name = v; var u = document.querySelector(".fr-uname"); if (u) u.textContent = displayName();
        }, function () {});
      }, 700); });
    }
    if (S.offline) {
      p.appendChild(sec("Account", [h("div", { class: "acts", style: "margin:0" }, [h("button", { type: "button", class: "btn", text: "Log out", onclick: function () { logOut(); } })])]));
      return;
    }
    var box = h("div", { class: "fr-accs fr-setaccs" }); fillAccounts(box);
    p.appendChild(sec("Switch accounts", [box]));
    p.appendChild(sec("Your trees", [row("My trees", "Every tree you own or were invited to.", lnk("Open My trees", "/account"))]));
    var inst = h("button", { type: "button", class: "btn ghost", text: "Install app" }); inst.setAttribute("data-install", "");
    p.appendChild(sec("Apps", [row("Get the apps", "Offline apps for phone and computer.", lnk("Download", "/download", "ghost", true)), row("Install to this device", "Add the site to your home screen or dock.", inst)]));
    p.appendChild(sec("Security", [row("2 Factor Authentication", "Ask for a code when you log in.", lnk("Manage", "/security")), row("Recovery code", "Get back in if you lose your password.", lnk("View", "/recovery"))]));
    p.appendChild(sec("Delete account", [h("p", { class: "fr-anote", text: "Delete your account and the trees you own. You'll see exactly what goes before anything is deleted." }),
      h("div", { class: "acts", style: "margin:0" }, [h("a", { class: "btn danger", id: "delAcctB", href: "/account/delete", style: "text-decoration:none", text: "Delete account" })])]));
  }
  function displayName() { return S.user.name || S.user.email.split("@")[0]; }

  // signed out: go to sign up or log in, bringing the starter tree along when something was added to it
  function account(kind) {
    if (S.invite) return inviteAccount(kind);
    if (starter && hasWork()) return toAccount(kind);
    location.href = "/" + kind + "?next=" + encodeURIComponent(location.pathname);
  }
  // signed out: every side-menu page except Family tree, and Tools, are shown but locked
  var LOCKED = '.side .grp.pages .nav:not([data-page="tree"]):not([data-page="home"]), #moreD > summary, #extrasD > summary, #chTop button:not([data-chm="boxes"]), #pmB, #tsB';
  function locked(el) { return !S.user && !!(el && el.closest && el.closest(LOCKED + ", #moreD, #extrasD")); }
  window.__frLocked = locked;
  window.__frAccount = account; // plus.js: the starter tree is full, so ask for an account (their tree comes along)
  function openLocked() { openShare(null, false, true); }
  // signed in without Plus: a click on a Plus-only control shows the same preview, with Get Plus / Not now (plus.js calls this)
  var PLUSPV = [['.nav[data-page="time"]', "time"], ['.nav[data-page="stats"]', "stats"], ["#tsB", "years"], ['.nav[data-page="fan"]', "fan"], ['.nav[data-page="map"]', "map"], ['.nav[data-page="interview"]', "interview"], ["[data-vmrec]", "voice"], ['.nav[data-page="research"]', "research"], ["[data-rcadd]", "recipes"], ["#pmB", "present"], ['.nav[data-page="kids"]', "present"], ["#repB, #shajB", "book"], ["#scanB", "scan"], ["#bulkB", "bulk"], ["#bkB", "backups"], ["#verB", "versions"], ["#ldB", "lines"], ['.nav[data-page="all"]', "all"], ["#relB", "relate"], ["#histB", "hist"], ["#dupB", "dups"], ["#cuB", "customs"], ["#lockB", "lock"]];
  window.__frPlusPreview = function (el) {
    if (!S.user || !el || !el.closest) return false;
    var k = null, i;
    for (i = 0; i < PLUSPV.length && !k; i++) if (el.closest(PLUSPV[i][0])) k = PLUSPV[i][1];
    if (!k) { var b = el.closest("#chTop button"), m = b && ({ rect: "ladder", circ: "ring", star: "burst" })[b.getAttribute("data-chm")]; if (m) k = m; }
    if (!k || !PV[k]) return false;
    lockKey = k; openLocked(); return true;
  };
  if (!S.user) window.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest(LOCKED);
    if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var pg = t.getAttribute("data-page") || ({ rect: "ladder", circ: "ring", star: "burst" })[t.getAttribute("data-chm")] || ({ pmB: "present", tsB: "years" })[t.id];
    lockKey = t.id === "moreD" || t.closest("#moreD") ? "tools" : t.id === "extrasD" || t.closest("#extrasD") ? "extras" : PV[pg] ? pg : null;
    openLocked();
  }, true);
  function markLocked() {
    if (S.user) return;
    var d = document.getElementById("moreD"); if (d) d.open = false;
    var x = document.getElementById("extrasD"); if (x) x.open = false;
    document.querySelectorAll(LOCKED).forEach(function (b) { b.setAttribute("aria-disabled", "true"); b.setAttribute("title", "See what this does"); });
  }

  var EXTRAS = ["map", "interview", "research", "all", "#relB"];
  function fillExtras() {
    var ex = document.getElementById("extrasD"); if (!ex) return;
    // signed in: there is no separate slide-out, regroup() puts these pages straight into the Explore section
    if (S.user) { ex.hidden = true; ex.classList.add("fr-gone"); regroup(); return; }
    var box = ex.querySelector(":scope > .fr-slide") || ex;
    EXTRAS.forEach(function (pg) { var b = pg.charAt(0) === "#" ? document.getElementById(pg.slice(1)) : document.querySelector('.side .nav[data-page="' + pg + '"]'); if (b) box.appendChild(b); });
    ex.hidden = !ex.querySelector(".nav[data-page]");
    if (!S.user) markLocked();
    regroup();
  }

  // Signed in: the left menu is five plain sections instead of two slide-outs full of tools.
  //   (top)  Family tree, Households, Timeline, Files (+ Comments, Requests when they exist)
  //   Explore  (star) Statistics, Fan chart, Lines of descent, Map, Interviews, Research, All families, How are we related?
  //   Review  Missing info and mistakes, Find duplicates, History, Earlier versions
  //   Share  Share with family, Backups, Private tree, Lock
  //   More (slide-out)  Import and export and anything the rarely used add-ons put there
  // The buttons keep their ids and data-page values, so shortcuts, the command palette, the tour and Settings > Side menu still find them.
  // Signed-out visitors keep the old layout (their faded items are previews of what an account unlocks).
  function regroup() {
    if (!S.user) return;
    var pages = document.querySelector(".side .grp.pages"); if (!pages) return;
    var $i = function (id) { return document.getElementById(id); };
    var nav = function (pg) { return pages.querySelector('.nav[data-page="' + pg + '"]') || document.querySelector('.side .nav[data-page="' + pg + '"]'); };
    var head = function (id, text, icon) { var e = $i(id); if (!e) { e = h("h2", { class: "fr-sh", id: id, text: text }); if (icon) e.insertAdjacentHTML("afterbegin", icon); } return e; };
    var EXPL = ["ldB", "map", "interview", "research", "all", "relB"].map(function (k) { return /B$/.test(k) ? $i(k) : nav(k); });
    var top = ["tree", "homes", "time", "files"].map(nav);
    var fixed = ["tree", "homes", "time", "files", "stats", "fan", "gaps"].map(nav).concat(EXPL, ["extrasD", "dupB", "bulkB", "histB", "verB", "shareB", "bkB", "vaultB", "lockB", "frShE", "frShC", "frShS"].map($i));
    // anything else a late add-on put in this list (Comments, Requests, Bulk edit ...) stays under the top group
    var others = Array.prototype.filter.call(pages.children, function (c) { return fixed.indexOf(c) < 0; });
    var order = [].concat(top, others,
      [head("frShE", "Explore", ICON.star), nav("stats"), nav("fan")].concat(EXPL, [$i("extrasD")],
      [
       head("frShC", "Review", ICON.review), nav("gaps"), $i("dupB"), $i("bulkB"), $i("histB"), $i("verB"),
       head("frShS", "Share", ICON.shareS), $i("shareB"), $i("bkB"), $i("vaultB"), $i("lockB")])).filter(Boolean);
    var changed = false;
    order.forEach(function (n, i) { if (pages.children[i] !== n) { pages.insertBefore(n, pages.children[i] || null); changed = true; } });
    // a heading with nothing under it (e.g. no backups for a view link) is hidden
    [["frShE", "stats", "fan", "ldB", "map", "interview", "research", "all", "relB"], ["frShC", "gaps", "dupB", "histB", "verB"], ["frShS", "shareB", "bkB", "vaultB", "lockB"]].forEach(function (g) {
      var hd = $i(g[0]); if (!hd) return;
      hd.hidden = !g.slice(1).some(function (k) { var e = $i(k) || nav(k); return e && !e.hidden && !e.classList.contains("fr-hide"); });
    });
    foldSections(pages);
    return changed;
  }

  // The three headings fold their items away. Closed is the default; each device remembers what it opened.
  // Folding uses a class (not [hidden]) so Quick find, the command palette and Settings > Side menu still see every item.
  // A section holding the page you are on opens by itself.
  var SHKEY = "family-archive-shsec", SHIDS = ["frShE", "frShC", "frShS"];
  function shLoad() { try { return JSON.parse(localStorage.getItem(SHKEY) || "{}") || {}; } catch (e) { return {}; } }
  function shMembers(hd) { var out = [], n = hd.nextElementSibling; while (n && !n.classList.contains("fr-sh")) { out.push(n); n = n.nextElementSibling; } return out; }
  // same slide as the More menu (slideMenu): 240ms, same easing, instant under reduced motion
  function shStill() { return matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("a11yrm"); }
  function mem0(hd) { shMembers(hd).forEach(function (m) { m.style.overflow = ""; }); }
  function shPaint(hd, open, slide) {
    var was = hd.classList.contains("fr-shopen");
    if (hd._shAnim) { if (hd._shTo === open) return; hd._shAnim.forEach(function (a) { a.onfinish = null; a.cancel(); }); hd._shAnim = null; mem0(hd); }
    hd.setAttribute("aria-expanded", open ? "true" : "false");
    hd.classList.toggle("fr-shopen", open);
    var mem = shMembers(hd);
    if (!slide || was === open || shStill()) { mem.forEach(function (m) { m.classList.toggle("fr-shut", !open); }); return; }
    var fin = 0, anims = [];
    mem.forEach(function (m) {
      if (open) m.classList.remove("fr-shut");
      var cs = getComputedStyle(m), hgt = m.offsetHeight;
      if (!hgt) { m.classList.toggle("fr-shut", !open); return; }
      var full = { height: hgt + "px", minHeight: cs.minHeight, opacity: 1, marginTop: cs.marginTop, marginBottom: cs.marginBottom, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom };
      var zero = { height: "0px", minHeight: "0px", opacity: 0, marginTop: "0px", marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px" };
      m.style.overflow = "hidden";
      var a = m.animate(open ? [zero, full] : [full, zero], { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" });
      anims.push(a);
      a.onfinish = function () { m.style.overflow = ""; if (!open) m.classList.add("fr-shut"); if (++fin === anims.length) { hd._shAnim = null; } };
    });
    hd._shAnim = anims.length ? anims : null; hd._shTo = open;
  }
  function foldSections(pages) {
    var st = shLoad();
    SHIDS.forEach(function (id) {
      var hd = document.getElementById(id); if (!hd) return;
      if (!hd.dataset.fold) {
        hd.dataset.fold = "1"; hd.setAttribute("role", "button"); hd.tabIndex = 0;
        hd.insertAdjacentHTML("beforeend", '<span class="fr-shchev" aria-hidden="true">›</span>');
        var flip = function () {
          var cur = shLoad(), open = !hd.classList.contains("fr-shopen");
          cur[id] = open ? 1 : 0; try { localStorage.setItem(SHKEY, JSON.stringify(cur)); } catch (e) {}
          shPaint(hd, open, true);
        };
        hd.addEventListener("click", flip);
        hd.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
      }
      var hasOn = shMembers(hd).some(function (m) { return m.classList.contains("on") || (m.querySelector && m.querySelector(".nav.on")); });
      shPaint(hd, !!st[id] || hasOn);
    });
    if (!pages.dataset.shWatch) {
      pages.dataset.shWatch = "1";
      var again = function () { setTimeout(function () { foldSections(pages); }, 80); };
      document.addEventListener("click", again, true); document.addEventListener("keyup", again, true);
    }
  }

  function build() {
    var save = document.getElementById("save"), tools = document.getElementById("moreD");
    if (!save || !tools || document.getElementById("shareB")) return;
    var sp = document.getElementById("saveP");
    if (sp && S.mode !== "local" && /this browser/.test(enText(sp))) sp.textContent = S.mode === "view" ? "This shared tree is view only. Changes you make stay on this device." : "Changes you save here are kept online for everyone who opens this tree.";

    // "More" becomes "Tools"
    var sum = tools.querySelector("summary");
    sum.childNodes.forEach(function (n) { if (n.nodeType === 3 && /More/.test(enText(n))) n.textContent = "More"; });

    // Tools holds: Share, light/dark, import/export, history, versions, find duplicates
    var share = navBtn("shareB", ICON.share, "Share with family", openShare);
    if (S.offline) share.classList.add("fr-hide"); // the offline apps have no accounts or links to share
    var order = [share].concat(["xB", "histB", "verB", "dupB"].map(function (id) { return document.getElementById(id); }));
    if (S.mode === "owner" && !S.offline) order.splice(2, 0, navBtn("bkB", ICON.backup, "Backups", openBackups));
    if (S.mode === "owner" && !S.offline && S.base && !S.coOwner && S.base.indexOf("/t/") === 0) order.splice(S.vault ? 2 : 3, 0, navBtn("vaultB", ICON.lock, S.vault ? "Extra-private tree (on)" : "Extra-private tree", openVaultPanel));
    if (S.mode === "owner" && !S.offline && S.base && !S.coOwner && !S.vault && S.base.indexOf("/t/") === 0) order.splice(3, 0, navBtn("lockB", ICON.lock, S.plock ? "Lock this tree (on)" : "Lock this tree", openLockPanel));
    order.forEach(function (el) { if (el) tools.appendChild(el); });
    // light/dark lives in Settings (Appearance); birthdays live on the Statistics page
    ["bookB", "newB"].forEach(function (id) { var el = document.getElementById(id); if (el) el.remove(); });
    var mb = document.getElementById("modeB"); if (mb) mb.classList.add("fr-hide");

    // Tools (slide-out) sits in the side menu right below the pages list (under Files).
    // Signed in: Settings lives inside the account menu (name at the bottom left), with My trees and Log out.
    // Edit-link visitors (no account) keep Settings as its own side item at the bottom.
    var pages = document.querySelector(".side .grp.pages");
    if (pages) pages.parentNode.insertBefore(tools, pages.nextSibling);
    tools.classList.add("fr-tools");
    // Extras (slide-out, star) sits just above Tools: Kids view, Map, Interviews and All families
    if (pages) {
      var ex = h("details", { class: "more fr-tools fr-extras", id: "extrasD" }, [h("summary", { class: "nav", html: ICON.star + "More to explore" + '<span class="chev" aria-hidden="true">›</span>' })]);
      try { ex.open = localStorage.getItem("family-archive-extras") !== "shut"; } catch (e) { ex.open = true; }
      ex.addEventListener("toggle", function () { try { localStorage.setItem("family-archive-extras", ex.open ? "open" : "shut"); } catch (e) {} });
      pages.parentNode.insertBefore(ex, tools);
      fillExtras();
      window.addEventListener("fr-late", regroup);
      // add-on scripts (map, interviews, kids view) put their buttons in the pages list later; move them in as they arrive
      new MutationObserver(fillExtras).observe(pages, { childList: true });
    }
    var setB = document.getElementById("setB");
    if (setB) setB.classList.add("fr-set");
    var acct = h("details", { class: "more fr-acct", id: "acctD" });
    if (S.user) {
      var s = h("summary", { class: "nav" }, [h("span", { class: "fr-av", "aria-hidden": "true", text: displayName().charAt(0).toUpperCase() }), h("span", { class: "fr-uname", text: displayName() }), h("span", { class: "chev", "aria-hidden": "true", text: "›" })]);
      s.setAttribute("title", S.user.email);
      save.parentNode.insertBefore(acct, save);
      acct.appendChild(s);
      if (!S.offline) acct.appendChild(h("div", { class: "fr-email", text: S.user.email }));
      if (!S.offline) { var accs = h("div", { class: "fr-accs", id: "acctList" }); acct.appendChild(accs); fillAccounts(accs); }
      if (setB) acct.appendChild(setB);
      if (!S.offline) acct.appendChild(navBtn("treesB", ICON.trees, "My trees", function () { location.href = "/account"; }));
      // "Install app" shows only where this browser can install the site (install.js handles the click)
      if (!S.offline) {
      var inst = navBtn("instB", ICON.install, "Install app", function () {}); inst.setAttribute("data-install", ""); acct.appendChild(inst);
      acct.appendChild(navBtn("dlB", ICON.install, "Get the apps", function () { window.open("/download", "_blank", "noopener"); }));
      acct.appendChild(navBtn("outB", ICON.out, "Log out", function () { logOut(); }));
      }
      fillAccountTab();
    } else {
      if (setB) save.parentNode.insertBefore(setB, save);
      fillAccountTab();
      var login = navBtn("loginB", ICON.login, S.invite ? "Create a free account" : "Log in or sign up", function () {
        if (S.invite) return inviteAccount("signup");
        if (starter && hasWork()) return toAccount("login"); // their tree comes with them
        location.href = "/login?next=" + encodeURIComponent(location.pathname);
      });
      login.classList.add("fr-login");
      save.parentNode.insertBefore(login, save);
      // the other pages and Tools stay in the menu, faded with a padlock (share.css); this note sits right under them
      var hint = h("button", { type: "button", class: "fr-more", onclick: function () { lockKey = null; openLocked(); } }, [
        h("b", { text: "Free with an account" }),
        h("span", { text: "Log in or create a free account to use these features." }),
        h("u", { text: "Log in or sign up" })]);
      tools.parentNode.insertBefore(hint, tools.nextSibling);
    }

    // "Family archive" becomes "Family Remnants" with the logo
    var brand = document.querySelector(".side .brand");
    // the logo and name open the front page (not in the offline apps, which have no site to open)
    var home = S.offline ? "span" : "a", hl = S.offline ? {} : { href: "/", title: "Family Remnants front page" };
    if (brand && !brand.querySelector(".fr-logo")) {
      brand.childNodes.forEach(function (n) { if (n.nodeType === 3 && /Family archive/i.test(enText(n))) n.replaceWith(h(home, Object.assign({ class: "fr-bname", text: "Family Remnants" }, hl))); });
      brand.insertBefore(h(home, Object.assign({ class: "fr-logo", "aria-label": "Family Remnants front page" }, hl), [h("img", { src: "/logo.svg", alt: "" })]), brand.firstChild);
      brand.classList.add("fr-brand");
    }
    var mt = document.querySelector(".mbar .mt");
    if (mt) { mt.textContent = "Family Remnants"; mt.insertBefore(h("span", { class: "fr-mlogo", "aria-hidden": "true" }, [h("img", { src: "/logo.svg", alt: "" })]), mt.firstChild); if (!S.offline) { var ma = h("a", { href: "/", class: "fr-mhome", title: "Family Remnants front page" }); while (mt.firstChild) ma.appendChild(mt.firstChild); mt.appendChild(ma); } }
    if (/^Family archive/i.test(document.title)) document.title = "Family Remnants";

    var days = document.querySelector(".side .grp.days");
    if (days) days.classList.add("fr-hide");
    var view = document.getElementById("view");
    if (view) {
      var addDays = function () {
        var st = view.querySelector(".stats2"), src = document.getElementById("bdays");
        if (!st || !src || view.querySelector(".fr-bdays")) return;
        var month = new Date().toLocaleString("en-GB", { month: "long" });
        var c = h("div", { class: "scard fr-bdays" }, [h("h3", { text: "Birthdays in " + month })]);
        var list = h("div", { class: "fr-blist" }); list.innerHTML = src.innerHTML; c.appendChild(list);
        st.insertBefore(c, st.firstChild);
      };
      new MutationObserver(addDays).observe(view, { childList: true });
      addDays();
    }

    if (starter && !S.offline) makeMine();
  }

  // ---- "Make this mine": a button by Reset view on the blank tree ----
  function makeMine() {
    var label = "Make this mine";
    var place = function () {
      var bar = document.querySelector("#view .head .chips.tcol");
      if (!bar || bar.querySelector(".fr-mine")) return;
      var b = h("button", { type: "button", class: "btn pri fr-mine", title: S.user ? "Save this tree to your account" : "Create a free account and keep this tree in it" }, [h("span", { html: ICON.keep }), label]);
      b.addEventListener("click", go);
      // side by side with Reset view (the column above them keeps room for the light/dark button)
      var reset = bar.querySelector("[data-reset]"), row = h("div", { class: "fr-row" }, [b]);
      bar.insertBefore(row, reset || null);
      if (reset) row.appendChild(reset);
    };
    var view = document.getElementById("view");
    if (view) new MutationObserver(place).observe(view, { childList: true, subtree: true });
    place();
    document.documentElement.classList.add("fr-starter");

    function go() {
      if (!S.user) return toAccount("signup");
      saving(window.__tree && window.__tree.state || pageData());
    }
    // just signed up or logged in from "Make this mine": save their tree straight away
    if (S.user && /[?&]save=1/.test(location.search)) {
      history.replaceState(null, "", "/start");
      var data = stashed() || (window.__tree && window.__tree.state) || pageData();
      setTimeout(function () { saving(data); }, 50);
    }
  }
  var veil;
  function saving(data) {
    if (!veil) { veil = h("div", { class: "fr-modal fr-saving", role: "alertdialog", "aria-modal": "true", "aria-live": "polite" }, [h("div", { class: "fr-box" })]); document.body.appendChild(veil); }
    var box = veil.firstChild; box.textContent = "";
    box.appendChild(h("h2", { text: "Saving your tree" }));
    box.appendChild(h("p", { class: "fr-intro", text: "Putting everything you've added into your account. This takes a moment." }));
    box.appendChild(h("div", { class: "fr-bar", "aria-hidden": "true" }, [h("span")]));
    void veil.offsetWidth; veil.classList.add("open");
    saveOnline(data).catch(function (e) {
      box.textContent = "";
      box.appendChild(h("h2", { text: "Your tree isn't saved yet" }));
      box.appendChild(h("p", { class: "fr-intro", text: e.code === "too_many_trees" ? "Your account already has 50 trees. Delete one in My trees, then come back here: this tree is still kept on this device." : "Something went wrong (" + (e.code || e.message) + "). Your tree is still kept on this device, so nothing is lost." }));
      box.appendChild(h("div", { class: "fr-acts" }, [
        e.code === "too_many_trees" ? h("a", { class: "btn pri", href: "/account", text: "My trees" }) : btn("Try again", function () { saving(data); }, "pri"),
        btn("Not now", function () { veil.classList.remove("open"); }, "ghost"),
      ]));
    });
  }

  // redraw any "Space used" bar on screen (spaceBar comes from the tree page)
  function spaceRefresh() {
    if (!window.__fr || typeof window.__fr.spaceBar !== "function") return;
    document.querySelectorAll(".spc").forEach(function (el) { var t = document.createElement("div"); t.innerHTML = window.__fr.spaceBar(); if (t.firstChild) el.replaceWith(t.firstChild); });
  }

  // ---- view-only links: no editing at all ----
  var EDIT = "[data-ivopen],[data-ivpq],[data-edit],[data-addfor],[data-qpick],.qa,[data-fill],[data-cfedit],[data-story],[data-deldoc],[data-fdel],[data-fyes],[data-merge],[data-dupskip],[data-remove],[data-confirmremove],[data-redo],[data-undoto],[data-verto],[data-verask],[data-verdel],#xB,#histB,#verB,#dupB,#saveB,#toastU,[data-qjx],[data-ctx]:not([data-ctx=details]):not([data-ctx=relate]):not([data-ctx=root])";
  if (S.mode === "view") {
    document.documentElement.classList.add("fr-ro");
    var stop = function (e) {
      var t = e.target;
      if (t && t.closest && t.closest(EDIT)) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    ["click", "dblclick", "pointerdown", "keydown"].forEach(function (k) {
      window.addEventListener(k, function (e) {
        if (k === "keydown") {
          // no undo/redo shortcuts on a view-only tree
          if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }
          return;
        }
        stop(e);
      }, true);
    });
    window.addEventListener("submit", function (e) {
      if (e.target && e.target.matches && e.target.matches("form[data-form]")) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    var ro = function () {
      var t = document.getElementById("saveT"), sp = document.getElementById("saveP");
      if (t) t.textContent = "View only";
      if (sp) sp.textContent = "You can look around this tree, but you can't change anything.";
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ro); else ro();
  }


  // ---- opened from an invite link: who they are, and an optional free account to keep the tree in My trees ----
  function inviteAccount(kind) {
    var q = "?next=" + encodeURIComponent(S.base + "?join=1") + (kind === "signup" && S.invite && S.invite.name ? "&name=" + encodeURIComponent(S.invite.name) : "");
    location.href = "/" + kind + q;
  }
  if (S.invite && S.base) (function () {
    var KEY = "family-remnants-invite-bar:" + S.base;
    // back from making an account (or logging in) for this invite: add the tree to it straight away
    if (S.user && /[?&]join=1(&|$)/.test(location.search)) { post(S.base + "/accept", {}).then(function (j) { location.replace(j.url); }, function () { history.replaceState(null, "", S.base); }); return; }
    try { if (localStorage.getItem(KEY)) return; } catch (e) {}
    var first = (S.invite.name || "").split(" ")[0];
    var can = S.role === "edit" ? "You can edit the whole tree." : S.role === "own" ? "You can edit your own details, your husband or wife, and your children." : "You can look around the tree.";
    var close = function () { try { localStorage.setItem(KEY, "1"); } catch (e) {} bar.remove(); };
    var acts = S.user
      ? [btn("Add to My trees", function (e) { e.target.disabled = true; post(S.base + "/accept", {}).then(function (j) { location.href = j.url; }, function () { e.target.disabled = false; e.target.textContent = "Couldn't add it. Try again"; }); }, "pri")]
      : [btn("Create a free account", function () { inviteAccount("signup"); }, "pri"), btn("Log in", function () { inviteAccount("login"); })];
    acts.push(btn("Not now", close, "ghost"));
    var bar = h("div", { class: "fr-invbar", role: "status" }, [
      h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }),
      h("b", { text: first ? "Welcome, " + first : "Welcome" }),
      h("p", { text: can + (S.user ? " Add it to your account to find it again in My trees." : " No account needed. Make a free one to find this tree again in My trees, on any device.") }),
      h("div", { class: "fr-acts" }, acts),
    ]);
    bar.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    function place() { var st = document.getElementById("stage"); if (st && !st.contains(bar)) st.appendChild(bar); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(place, 300); }); else setTimeout(place, 300);
  })();

  // ---- invited with "own details": only their own corner of the tree can be changed ----
  // The page hides what they can't change (OWN/roFor in the page) and the site refuses it on save
  // (src/own-merge.js). This stops tools that change the whole tree, and any edit button for someone else.
  if (S.mode === "own") {
    document.documentElement.classList.add("fr-own");
    var NOPE = "#xB,#verB,#dupB,[data-merge],[data-dupskip],[data-verto],[data-verask],[data-verdel],[data-undoto],[data-qjx]";
    var ownStop = function (e) {
      var t = e.target; if (!t || !t.closest) return;
      var el = t.closest(EDIT); if (!el) return;
      var bad = !!t.closest(NOPE);
      if (!bad) {
        var d = t.closest("#dbody"), id = el.getAttribute("data-addfor") || el.getAttribute("data-cid") || el.getAttribute("data-remove") || el.getAttribute("data-confirmremove") || el.getAttribute("data-qpick") || (d && d.getAttribute("data-pid"));
        bad = !!(id && window.__fr && window.__fr.ownOK && !window.__fr.ownOK(id));
      }
      if (bad) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    ["click", "dblclick", "pointerdown"].forEach(function (k) { window.addEventListener(k, ownStop, true); });
  }

  // ---- "Start my tree from here" (right-click a card on a view, edit or owner link) ----
  // 1. a message explains what happens, 2. the visitor ticks which people to bring, 3. not signed in: they create an
  // account (or log in) and come back here, 4. the site makes the new tree from the people picked, starting at that card.
  // The site does the copying (POST <base>/api/fork), so a view link can only ever copy what it already shows.
  if (S.base && !S.offline && (S.mode === "view" || S.mode === "edit" || S.mode === "own" || S.mode === "owner")) (function () {
    var KEY = "family-remnants-fork", DAY = 864e5;
    var fm, fbody, ferr, lastF;
    function st() { return (window.__tree && window.__tree.state) || pageData(); }
    function nameOf(p) { return !p ? "" : p.u ? "Name not recorded" : (p.n || p.k || "No name yet"); }
    function firstOf(p) { return nameOf(p).split(" ")[0]; }

    // who is who, as seen from the card picked
    function groups(data, start) {
      var P = {}, kids = {}, mates = {};
      (data.people || []).forEach(function (p) { if (p && p.id && !p.c) P[p.id] = p; });
      var add = function (m, a, b) { (m[a] = m[a] || []).indexOf(b) < 0 && m[a].push(b); };
      Object.keys(P).forEach(function (id) { ["f", "m"].forEach(function (k) { var q = P[id][k]; if (q && P[q]) add(kids, q, id); }); });
      (data.fams || []).forEach(function (f) { var ps = (f.p || []).filter(function (x) { return P[x]; }); ps.forEach(function (a) { ps.forEach(function (b) { if (a !== b) add(mates, a, b); }); }); });
      var par = function (id) { var p = P[id]; return p ? [p.f, p.m].filter(function (x) { return x && P[x]; }) : []; };
      var ch = function (id) { return kids[id] || []; };
      var sp = function (id) { return mates[id] || []; };
      var sib = function (id) { var o = []; par(id).forEach(function (q) { ch(q).forEach(function (c) { if (c !== id && o.indexOf(c) < 0) o.push(c); }); }); return o; };
      var flat = function (ids, fn) { var o = []; ids.forEach(function (x) { fn(x).forEach(function (y) { if (o.indexOf(y) < 0) o.push(y); }); }); return o; };
      var seen = {}, out = [];
      var put = function (key, label, ids) { ids = ids.filter(function (x, i) { return P[x] && !seen[x] && ids.indexOf(x) === i; }); ids.forEach(function (x) { seen[x] = key; }); if (ids.length) out.push({ key: key, label: label, ids: ids }); };
      var me = [start], spouse = sp(start), parents = par(start), sibs = sib(start), children = ch(start);
      var gp = flat(parents, par), gk = flat(children, ch);
      put("me", "Starting card", me);
      put("sp", "Husband or wife", spouse);
      put("par", "Parents", parents.concat(flat(parents, sp)));
      put("sib", "Brothers and sisters", sibs);
      put("kid", "Children", children);
      put("gp", "Grandparents", gp.concat(flat(gp, sp)));
      put("gk", "Grandchildren", gk);
      var up = [], st2 = parents.slice(); while (st2.length) { var x = st2.pop(); if (up.indexOf(x) >= 0) continue; up.push(x); st2 = st2.concat(par(x)); }
      var down = [], st3 = children.slice(); while (st3.length) { var y = st3.pop(); if (down.indexOf(y) >= 0) continue; down.push(y); st3 = st3.concat(ch(y)); }
      put("anc", "Earlier generations", up);
      put("des", "Later generations", down);
      var au = flat(parents, sib);
      put("au", "Aunts and uncles", au);
      put("nn", "Nieces and nephews", flat(sibs, ch));
      put("cou", "Cousins", flat(au, ch));
      put("law", "In-laws", flat(spouse, par).concat(flat(spouse, sib), flat(sibs, sp), flat(children, sp), flat(au, sp)));
      // everyone else who is linked to the card somehow, nearest first
      var rest = [], dist = {}, fr = [start]; dist[start] = 0;
      while (fr.length) { var nx = []; fr.forEach(function (a) { par(a).concat(ch(a), sp(a)).forEach(function (b) { if (dist[b] == null) { dist[b] = dist[a] + 1; nx.push(b); rest.push(b); } }); }); fr = nx; }
      put("more", "Further family", rest);
      put("other", "Not linked to this card", Object.keys(P));
      return { P: P, list: out, up: up, down: down };
    }

    function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || "null"); return o && o.base === S.base && Date.now() - o.at < DAY ? o : null; } catch (e) { return null; } }
    function drop() { try { localStorage.removeItem(KEY); } catch (e) {} }

    function ensure() {
      if (!fm) {
        ferr = h("p", { class: "fr-err", role: "status" });
        fbody = h("div", { class: "fr-mbody" });
        var box = h("div", { class: "fr-box fr-forkbox", role: "dialog", "aria-modal": "true", "aria-labelledby": "frForkH" }, [
          h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }), fbody, ferr,
        ]);
        fm = h("div", { class: "fr-modal", onclick: function (e) { if (e.target === fm) close(); } }, [box]);
        document.body.appendChild(fm);
        document.addEventListener("keydown", function (e) { if (e.key === "Escape" && fm.classList.contains("open")) close(); });
      }
    }
    function open() {
      ensure();
      if (!fm.classList.contains("open")) lastF = document.activeElement;
      fm.classList.add("open");
      setTimeout(function () { var b = fm.querySelector(".fr-acts .btn.pri"); (b || fm.querySelector(".fr-x")).focus(); }, 30);
    }
    function close() { fm && fm.classList.remove("open"); if (lastF && lastF.focus) lastF.focus(); }

    // step 1: what happens
    function intro(id) {
      var data = st(), p = (data.people || []).filter(function (q) { return q.id === id; })[0];
      if (!p) return;
      var who = nameOf(p);
      ensure(); fbody.innerHTML = ""; ferr.textContent = "";
      fbody.appendChild(h("h2", { id: "frForkH", text: "Start your own tree from " + who }));
      fbody.appendChild(h("p", { class: "fr-intro", text: S.mode === "owner" ? "You'll get a separate new tree to build on. This tree stays exactly as it is." : "You'll get your own copy to build on. This tree stays exactly as it is, and its owner won't see your changes." }));
      fbody.appendChild(h("ol", { class: "fr-steps" }, [
        h("li", { text: "Pick which people to bring with you." }),
        h("li", { text: S.user ? "Your new tree opens in your account, starting from " + who + "." : "Create a free account (or log in)." }),
        S.user ? null : h("li", { text: "Your new tree opens straight away, starting from " + who + "." }),
      ]));
      fbody.appendChild(h("p", { class: "fr-note", text: S.mode === "view"
        ? "From a view-only link, only names and how people are related are copied."
        : "Names, dates, places and notes are copied for the people you pick. Files, the change history and saved versions are never copied." }));
      fbody.appendChild(h("div", { class: "fr-acts" }, [btn("Choose people", function () { chooser(id); }, "pri"), btn("Cancel", close, "ghost")]));
      open();
    }

    // step 2: tick who to keep
    function chooser(id) {
      var data = st(), g = groups(data, id), on = {}, boxes = {};
      fbody.innerHTML = ""; ferr.textContent = "";
      fbody.appendChild(h("h2", { id: "frForkH", text: "Who should come with you?" }));
      fbody.appendChild(h("p", { class: "fr-intro", text: "Tick the people to keep. You can add more people to your tree later." }));
      var count = h("span", { class: "fr-count", "aria-live": "polite" });
      var setAll = function (ids, v) { ids.forEach(function (x) { if (x === id) return; on[x] = v; if (boxes[x]) boxes[x].checked = v; }); sync(); };
      var only = function (ids) { setAll(Object.keys(g.P), false); setAll(ids, true); };
      var shown = function () { var o = []; document.querySelectorAll("#world .box[data-id]").forEach(function (b) { o.push(b.dataset.id); }); return o; };
      var close1 = function () { var o = []; g.list.forEach(function (gr) { if (/^(me|sp|par|sib|kid)$/.test(gr.key)) o = o.concat(gr.ids); }); return o; };
      var line = function () { var o = []; g.list.forEach(function (gr) { if (/^(me|sp|par|kid|gp|gk|anc|des)$/.test(gr.key)) o = o.concat(gr.ids); }); return o; };
      fbody.appendChild(h("div", { class: "fr-presets", role: "group", "aria-label": "Quick picks" }, [
        btn("Close family", function () { only(close1()); }),
        btn("Straight up and down", function () { only(line()); }),
        shown().length ? btn("Everyone on screen", function () { only(shown()); }) : null,
        btn("Everyone", function () { setAll(Object.keys(g.P), true); }),
        btn("Just this card", function () { only([]); }),
      ]));
      var filt = h("input", { type: "search", class: "fr-find", placeholder: "Find a name", "aria-label": "Find a name", oninput: function () {
        var q = filt.value.trim().toLowerCase();
        list.querySelectorAll("label[data-n]").forEach(function (l) { l.hidden = !!q && l.dataset.n.indexOf(q) < 0; });
        list.querySelectorAll(".fr-grp").forEach(function (gr) { gr.hidden = !gr.querySelector("label[data-n]:not([hidden])"); });
      } });
      fbody.appendChild(filt);
      var list = h("div", { class: "fr-picks" });
      g.list.forEach(function (gr) {
        var all = h("button", { type: "button", class: "fr-all", text: gr.key === "me" ? "" : "All", onclick: function () { var v = !gr.ids.every(function (x) { return on[x]; }); setAll(gr.ids, v); } });
        var sec = h("div", { class: "fr-grp" }, [h("div", { class: "fr-gh" }, [h("b", { text: gr.label + " (" + gr.ids.length + ")" }), gr.key === "me" ? null : all])]);
        gr.ids.forEach(function (x) {
          var p = g.P[x], cb = h("input", { type: "checkbox", value: x, onchange: function () { on[x] = cb.checked; sync(); } });
          if (x === id) { cb.checked = true; cb.disabled = true; }
          boxes[x] = cb;
          sec.appendChild(h("label", { class: "fr-pick", "data-n": nameOf(p).toLowerCase() }, [cb, h("span", { text: nameOf(p) })]));
        });
        list.appendChild(sec);
      });
      fbody.appendChild(list);
      var go = btn(S.user ? "Make my tree" : "Next: create account", function () { finish(id, on, go); }, "pri");
      fbody.appendChild(h("div", { class: "fr-acts fr-forkacts" }, [go, btn("Back", function () { intro(id); }, "ghost"), count]));
      function sync() { var n = 1; for (var k in on) if (on[k] && k !== id) n++; count.textContent = n + (n === 1 ? " person" : " people"); }
      only(close1());
    }

    function finish(id, on, go) {
      var ids = Object.keys(on).filter(function (k) { return on[k]; });
      var job = { base: S.base, start: id, ids: ids, at: Date.now() };
      if (!S.user) {
        job.go = true; save(job);
        location.href = "/signup?next=" + encodeURIComponent(S.base + "?fork=1");
        return;
      }
      go.disabled = true; go.textContent = "Making your tree…";
      make(job).catch(function (e) { go.disabled = false; go.textContent = "Make my tree"; ferr.textContent = why(e); });
    }
    function why(e) {
      return e.code === "too_many_trees" ? "Your account already has 50 trees. Delete one from My trees, then try again."
        : e.code === "bad_start" ? "That card isn't in this tree any more. Close this and pick another."
        : "That didn't work (" + (e.code || e.message) + "). Please try again.";
    }
    async function make(job) {
      var j = await post(S.base + "/api/fork", { start: job.start, ids: job.ids });
      drop();
      location.href = j.url;
    }

    // back from signing up: carry on making the tree
    if (S.user) { var job = load(); if (job && job.go) {
      var run = function () {
        ensure(); fbody.innerHTML = ""; open();
        fbody.appendChild(h("h2", { id: "frForkH", text: "Making your tree…" }));
        fbody.appendChild(h("p", { class: "fr-intro", text: "Copying the people you picked into your account. This only takes a moment." }));
        make(job).catch(function (e) {
          drop(); fbody.innerHTML = "";
          fbody.appendChild(h("h2", { id: "frForkH", text: "Your tree wasn't made" }));
          ferr.textContent = why(e);
          fbody.appendChild(h("div", { class: "fr-acts" }, [btn("Try again", function () { save(job); location.reload(); }, "pri"), btn("Close", close, "ghost")]));
        });
      };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
    } }
    if (/[?&]fork=1/.test(location.search)) try { history.replaceState(history.state, "", location.pathname); } catch (e) {}

    // the same thing as a button in the details pane, for phones and tablets that have no right-click
    var addBtn = function () {
      var r = document.querySelector("#dbody .acts [data-relate]"), acts = r && r.parentNode;
      if (!acts || acts.querySelector(".fr-forkd")) return;
      var id = r.dataset.relate, p = (st().people || []).filter(function (q) { return q.id === id; })[0];
      if (!p || p.c) return;
      acts.appendChild(h("button", { type: "button", class: "btn fr-forkd", text: "Start my tree from here", onclick: function () { intro(id); } }));
    };
    var watchD = function () { var d = document.getElementById("dbody"); if (!d) return; new MutationObserver(addBtn).observe(d, { childList: true, subtree: true }); addBtn(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchD); else watchD();

    // add the item to a card's right-click menu (the menu that starts with "Open details")
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (n) {
        if (n.id !== "ctx" || !n.querySelector) return;
        var id = n.dataset.pid; if (!id || n.querySelector(".fr-fork")) return;
        var p = (st().people || []).filter(function (q) { return q.id === id; })[0];
        if (!p || p.c) return;
        n.appendChild(h("button", { type: "button", role: "menuitem", class: "fr-fork", text: "Start my tree from here", onclick: function (e) { e.stopPropagation(); n.remove(); intro(id); } }));
        var r = n.getBoundingClientRect(); if (r.bottom > innerHeight - 8) n.style.top = Math.max(8, innerHeight - r.height - 8) / ((window.__uiz && window.__uiz()) || 1) + "px";
      }); });
    }).observe(document.body || document.documentElement, { childList: true });
  })();

  // ---- owners: "Ask them to fill in" on a card's right-click menu and in the details pane ----
  if (S.mode === "owner" && S.base && !S.offline) (function () {
    var person = function (id) { var ps = (window.__tree && window.__tree.state && window.__tree.state.people) || []; for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return ps[i]; return null; };
    var askable = function (p) { return !!p && !p.c && !p.d && !p.dd; }; // only living people can fill in their own details
    var addBtn = function () {
      var r = document.querySelector("#dbody .acts [data-relate]"), acts = r && r.parentNode;
      if (!acts || acts.querySelector(".fr-askd")) return;
      var id = r.dataset.relate; if (!askable(person(id))) return;
      acts.appendChild(h("button", { type: "button", class: "btn fr-askd", text: "Ask them to fill in", title: "Send a link where they fill in their own details", onclick: function () { window.__askFill(id); } }));
    };
    var watchD = function () { var d = document.getElementById("dbody"); if (!d) return; new MutationObserver(addBtn).observe(d, { childList: true, subtree: true }); addBtn(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchD); else watchD();
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (n) {
        if (n.id !== "ctx" || !n.querySelector) return;
        var id = n.dataset.pid; if (!id || n.querySelector(".fr-ask")) return;
        if (!askable(person(id))) return;
        n.appendChild(h("button", { type: "button", role: "menuitem", class: "fr-ask", text: "Ask them to fill in", onclick: function (e) { e.stopPropagation(); n.remove(); window.__askFill(id); } }));
        var r = n.getBoundingClientRect(); if (r.bottom > innerHeight - 8) n.style.top = Math.max(8, innerHeight - r.height - 8) / ((window.__uiz && window.__uiz()) || 1) + "px";
      }); });
    }).observe(document.body || document.documentElement, { childList: true });
  })();

  // ---- remember where you were in the tree, so any device opens it the same way ----
  if (S.user && S.base) (function () {
    var sent = JSON.stringify(S.view || null), t = 0;
    var push = function (keep) {
      if (!window.__tree) return;
      var v = window.__tree.view, j = JSON.stringify(v);
      if (j === sent) return; sent = j;
      fetch("/api/me/view", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", keepalive: !!keep, body: JSON.stringify({ base: S.base, view: v }) }).catch(function () {});
    };
    var later = function () { clearTimeout(t); t = setTimeout(push, 1200); };
    ["click", "keyup", "popstate"].forEach(function (k) { window.addEventListener(k, later); });
    window.addEventListener("pagehide", function () { clearTimeout(t); push(true); });
  })();

  // ---- edit links: ask the visitor's name before they can change anything ----
  var NAME_KEY = "family-archive-name";
  function myName() { try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; } }
  if (S.user && S.user.name && !myName()) { try { localStorage.setItem(NAME_KEY, S.user.name); } catch (e) {} }
  // the site asks for the name before the tree opens (a cookie for this link); keep the page's copy in step with it
  if (S.mode === "edit" && !S.user) (function () {
    var m = document.cookie.match(/(?:^|;\s*)fr_name=([^;]*)/), v = "";
    try { v = m ? decodeURIComponent(m[1]) : ""; } catch (e) {}
    if (v && !myName()) { try { localStorage.setItem(NAME_KEY, v); } catch (e) {} }
  })();

  // ---- offline mode (public/sw.js): tree pages keep a copy in this browser and open with no signal ----
  // After each sync, and each change that comes in from someone else, the tree goes to the service
  // worker, so the kept page opens with the newest copy this browser has seen. Logging out clears it.
  var OFFLINE_CACHES = ["fr-pages-v1", "fr-static-v1"];
  function keepOffline(version, text) {
    if (S.plock || S.vault) return; // a locked tree is not kept for offline use, and a Vault tree is never kept readable
    try { var c = navigator.serviceWorker && navigator.serviceWorker.controller; if (c && S.base) c.postMessage({ type: "tree", base: S.base, version: version, data: text }); } catch (e) {}
  }
  function forgetOffline() {
    try { var c = navigator.serviceWorker && navigator.serviceWorker.controller; if (c) c.postMessage({ type: "clear" }); } catch (e) {}
    try { if (window.caches) OFFLINE_CACHES.forEach(function (k) { caches.delete(k); }); } catch (e) {}
  }
  if (S.base && !S.offline && "serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }

  // ---- live updates: edits saved from any other open copy appear here without a reload ----
  // Every few seconds (while the tab is visible) the page asks the site for the
  // tree's version. When someone else has saved, it folds their tree into this
  // one with a three-way merge against the copy this page last had from the
  // site: their changes come in, changes made here that haven't synced yet are
  // kept (and then sync on top), and where you're looking stays put.
  var same = function (a, b) { return a === b || JSON.stringify(a) === JSON.stringify(b); };
  var isObj = function (x) { return !!x && typeof x === "object" && !Array.isArray(x); };
  // people match by id, families by their pair of partners, change-log lines by time + text
  function keyOf(x) {
    if (!isObj(x)) return null;
    if (typeof x.id === "string" && x.id) return "i" + x.id;
    if (Array.isArray(x.p)) return "p" + x.p.slice().sort().join(",");
    if (typeof x.t === "string" && typeof x.m === "string") return "l" + x.t + "|" + x.m;
    return null;
  }
  function keyMap(a) {
    var out = {};
    for (var i = 0; i < a.length; i++) { var k = keyOf(a[i]); if (k === null || Object.prototype.hasOwnProperty.call(out, k)) return null; out[k] = a[i]; }
    return out;
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  // <merge-core>
  // Three-way merge of the tree: b = the copy both sides started from, m = this page, t = the site's newer copy.
  // Each fact (a person's field, a family, a log line) merges on its own, so edits to different facts never collide.
  // When both sides changed the SAME fact to different values, this page's value stays (so saving never stalls) and the
  // clash is written to cs, if given, so the person can pick (the "Two versions of this fact" screen). Nothing is dropped
  // without being reported: a change on one side that the other side removed is kept.
  function merge3(b, m, t, path, cs) {
    if (same(m, b)) return t;
    if (same(t, b) || same(m, t)) return m;
    path = path || [];
    if (isObj(m) && isObj(t)) {
      var bb = isObj(b) ? b : {}, out = {}, k;
      for (k in t) if (has(t, k)) { var r = merge3(bb[k], m[k], t[k], path.concat([["o", k]]), cs); if (r !== undefined) out[k] = r; }
      for (k in m) if (has(m, k) && !has(t, k)) { var r2 = merge3(bb[k], m[k], undefined, path.concat([["o", k]]), cs); if (r2 !== undefined) out[k] = r2; }
      return out;
    }
    if (Array.isArray(m) && Array.isArray(t)) {
      var B = keyMap(Array.isArray(b) ? b : []), M = keyMap(m), T = keyMap(t);
      if (B && M && T) {
        var list = [], seen = {};
        t.forEach(function (x) {
          var k = keyOf(x); seen[k] = 1;
          if (has(M, k)) list.push(merge3(B[k], M[k], x, path.concat([["a", k]]), cs));
          else if (!(has(B, k) && same(B[k], x))) list.push(x); // new there, or changed there after being removed here: keep it
        });
        m.forEach(function (x) {
          var k = keyOf(x); if (seen[k]) return;
          if (has(B, k) && same(B[k], x)) return; // removed there, untouched here
          list.push(x);
        });
        return list;
      }
    }
    if (cs) cs.push({ path: path, base: b, mine: m, theirs: t });
    return m; // both changed the very same thing: the change made on this page stays until someone picks
  }
  // walk a conflict path (["o", key] into an object, ["a", key] into a list of people/families/log lines)
  function pathGet(root, path) {
    var cur = root;
    for (var i = 0; i < path.length; i++) {
      var st = path[i];
      if (st[0] === "o") { if (!isObj(cur) || !has(cur, st[1])) return { ok: false }; cur = cur[st[1]]; }
      else { if (!Array.isArray(cur)) return { ok: false }; var hit; for (var j = 0; j < cur.length; j++) if (keyOf(cur[j]) === st[1]) { hit = cur[j]; break; } if (hit === undefined) return { ok: false }; cur = hit; }
    }
    return { ok: true, value: cur };
  }
  // put val (undefined = remove) at path in root; false when the thing it sits in is gone
  function pathSet(root, path, val) {
    if (!path.length) return false;
    var par = pathGet(root, path.slice(0, -1)); if (!par.ok) return false;
    var c = par.value, last = path[path.length - 1];
    if (last[0] === "o") { if (!isObj(c)) return false; if (val === undefined) delete c[last[1]]; else c[last[1]] = val; return true; }
    if (!Array.isArray(c)) return false;
    for (var j = 0; j < c.length; j++) if (keyOf(c[j]) === last[1]) { if (val === undefined) c.splice(j, 1); else c[j] = val; return true; }
    if (val !== undefined) c.push(val);
    return true;
  }
  // "Keep both" for text: the two values one after the other (a short value joins with " / ", long notes on separate lines)
  function bothValue(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return undefined;
    if (!a) return b; if (!b) return a;
    if (a.indexOf(b) >= 0) return a; if (b.indexOf(a) >= 0) return b;
    return a + (a.length > 40 || b.length > 40 || /\n/.test(a + b) ? "\n\n" : " / ") + b;
  }
  // </merge-core>
  var copy = function (x) { return JSON.parse(JSON.stringify(x)); };

  // ---- "Two versions of this fact": when two people changed the same fact, ask which to keep ----
  // The page's own value stays on screen (so saving never stalls); the other value waits here, kept on this device,
  // until someone picks: keep mine, keep theirs, or keep both (text only). Nothing is lost before they choose.
  var lastEditAt = 0;
  var cflt = (function () {
    var KEY = "family-remnants-conflicts-" + (S.base || ""), list = [], box = null, veil = null, changed = null, listeners = [];
    try { list = (JSON.parse(localStorage.getItem(KEY) || "[]") || []).filter(function (c) { return c && Array.isArray(c.path); }); } catch (e) { list = []; }
    function save() { try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list)); else localStorage.removeItem(KEY); } catch (e) {} }
    function notify() { save(); listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
    var LBL = { n: "Name", k: "Known as", ns: "Other spellings", s: "Sex", b: "Birth date", pl: "Birth place", dd: "Death date", dp: "Death place", nt: "Notes", st: "Status" };
    function who(c) {
      var st = window.__tree && window.__tree.state, p0 = c.path[0], p1 = c.path[1], f = c.path[2];
      if (p0 && p0[1] === "people" && p1 && p1[0] === "a") {
        var id = p1[1].slice(1), p = null; ((st && st.people) || []).forEach(function (x) { if (x && x.id === id) p = x; });
        return { name: p && p.n && !p.u ? p.n : "Someone in the tree", field: f ? (LBL[f[1]] || f[1]) : "Details" };
      }
      return { name: p0 && p0[1] === "fams" ? "A family" : "The tree", field: (c.path[c.path.length - 1] || [])[1] ? (LBL[c.path[c.path.length - 1][1]] || String(c.path[c.path.length - 1][1])) : "Details" };
    }
    function val(c, k) { return has(c, k) ? c[k] : undefined; }
    function fmt(v) { if (v === undefined || v === null || v === "") return null; if (typeof v === "string") return v; var t = JSON.stringify(v); return t.length > 180 ? t.slice(0, 177) + "…" : t; }
    function when(at) { var d = new Date(at); return at && !isNaN(d) ? d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""; }
    function drop(c) { var i = list.indexOf(c); if (i >= 0) list.splice(i, 1); }
    function pick(c, how) {
      var tr = window.__tree, st = tr && tr.state;
      if (st) {
        var next = copy(st), v = how === "theirs" ? val(c, "theirs") : how === "both" ? bothValue(val(c, "mine"), val(c, "theirs")) : val(c, "mine");
        if (pathSet(next, c.path, v === undefined ? undefined : copy(v))) { tr.replace(next); if (changed) changed(); }
      }
      drop(c); notify(); render();
    }
    function side(title, text, by, at) {
      var shown = fmt(text);
      return h("div", { class: "fr-cv-side" }, [
        h("div", { class: "fr-cv-h", text: title }),
        h("div", { class: "fr-cv-val" + (shown === null ? " none" : ""), text: shown === null ? "(removed)" : shown }),
        h("div", { class: "fr-cv-by", text: (by + (when(at) ? " · " + when(at) : "")) })
      ]);
    }
    function card(c) {
      var w = who(c), mine = val(c, "mine"), theirs = val(c, "theirs");
      var acts = [btn("Keep mine", function () { pick(c, "mine"); }), btn("Keep theirs", function () { pick(c, "theirs"); })];
      if (bothValue(mine, theirs) !== undefined) acts.push(btn("Keep both", function () { pick(c, "both"); }));
      return h("div", { class: "fr-cv-card" }, [
        h("div", { class: "fr-cv-what" }, [h("b", { text: w.name }), h("span", { text: " · " + w.field })]),
        h("div", { class: "fr-cv-cols" }, [side("Your version", mine, "You", c.myAt), side("Their version", theirs, c.by || "Someone else", c.at)]),
        h("div", { class: "fr-acts" }, acts)
      ]);
    }
    function close() { if (veil) { veil.remove(); veil = null; document.removeEventListener("keydown", key); } }
    function key(e) { if (e.key === "Escape") close(); }
    function render() {
      if (!list.length) { close(); return; }
      if (!veil) {
        box = h("div", { class: "fr-box fr-cvbox", role: "dialog", "aria-modal": "true", "aria-label": "Two versions of this fact" });
        veil = h("div", { class: "fr-modal fr-cv", onclick: function (e) { if (e.target === veil) close(); } }, [box]);
        document.body.appendChild(veil); document.addEventListener("keydown", key);
        requestAnimationFrame(function () { requestAnimationFrame(function () { if (veil) veil.classList.add("open"); }); });
      }
      box.textContent = "";
      box.appendChild(h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }));
      box.appendChild(h("h2", { text: "Two versions of this fact" }));
      box.appendChild(h("p", { class: "fr-intro", text: "You and someone else changed this at the same time. Pick which to keep. Nothing is lost until you choose." }));
      list.forEach(function (c) { box.appendChild(card(c)); });
      box.appendChild(h("div", { class: "fr-acts" }, [btn("Decide later", close)]));
    }
    return {
      count: function () { return list.length; },
      open: render,
      onChange: function (f) { listeners.push(f); },
      onEdit: function (f) { changed = f; },
      // cs from merge3, who/when the other version came from
      add: function (cs, info) {
        cs.forEach(function (c) {
          var rec = { path: c.path, by: info.by || "", at: info.at || "", myAt: info.myAt || 0 };
          if (c.mine !== undefined) rec.mine = c.mine; if (c.theirs !== undefined) rec.theirs = c.theirs;
          var same1 = null; list.forEach(function (o) { if (JSON.stringify(o.path) === JSON.stringify(c.path)) same1 = o; });
          if (same1) { var keep = has(same1, "mine") ? same1.mine : undefined; drop(same1); if (keep !== undefined) rec.mine = keep; else delete rec.mine; } // the first "mine" stays the one that was really typed here
          list.push(rec);
        });
        notify(); render();
      },
      describe: function (info) { list.forEach(function (c) { if (!c.by) c.by = info.by || ""; if (!c.at) c.at = info.at || ""; }); notify(); if (veil) render(); },
    };
  })();

  var live = null;
  if (S.base && (S.mode === "owner" || S.mode === "edit" || S.mode === "view" || S.mode === "own")) live = (function () {
    var el = document.getElementById("family-data"), server = null;
    try { server = JSON.parse(el ? el.textContent : "null"); } catch (e) {}
    var EVERY = 4000, timer = 0, asking = false, stopped = false, incoming = null, typedAt = 0, down = false;
    var me = {
      busy: function () { return false; },       // the auto-sync below fills these in
      applied: function () {},
      saved: function (data) { server = copy(data); },
      // "own details" members: the site kept only the changes their role allows; take its copy, keep any newer edits
      take: function (j, sent) { server = copy(sent); incoming = { version: j.version, data: j.data, by: "", force: true }; apply(); },
      now: function () { clearTimeout(timer); ask(); },
      srv: function () { return server; },
      tell: function (t) { tell(t); },
      // a draft left on this device from before the tree moved on (edits made offline, reopened after others saved): merge it into the newest copy
      rebase: function (d) {
        var cs = [], merged = copy(merge3(d.srv, d.data, window.__tree.state, [], cs));
        window.__tree.replace(merged);
        return cs;
      },
    };
    window.addEventListener("input", function () { typedAt = Date.now(); }, true);
    window.addEventListener("pointerdown", function () { down = true; }, true);
    ["pointerup", "pointercancel"].forEach(function (k) { window.addEventListener(k, function () { down = false; }, true); });
    // don't pull the page out from under someone mid-drag or mid-word
    function hold() {
      if (down || Date.now() - typedAt < 1500 || me.busy()) return true;
      var a = document.activeElement, v = document.getElementById("view");
      return !!(a && v && v.contains(a) && a.matches && a.matches("input,textarea,select,[contenteditable]"));
    }
    function later(ms) { clearTimeout(timer); if (!stopped) timer = setTimeout(ask, ms || EVERY); }
    async function ask() {
      if (stopped) return;
      if (document.hidden) return; // picks up again when the tab is shown
      if (asking || me.busy()) return later(1500);
      asking = true;
      var wait = EVERY;
      try {
        var r = await fetch(S.base + "/api/latest?v=" + encodeURIComponent(S.version), { credentials: "same-origin", cache: "no-store" });
        if (r.status === 401 || r.status === 403 || r.status === 404) { stopped = true; return; }
        if (!r.ok) throw err("http_" + r.status);
        var j = await r.json();
        if (j.data && S.vault) j.data = await window.__frVault.openText(j.data); // open what the site holds
        if (j.data && j.version > S.version) { incoming = j; apply(); }
      } catch (e) { wait = 15000; }
      finally { asking = false; later(wait); }
    }
    function apply() {
      if (!incoming || !window.__tree || !window.__tree.replace || !server) return;
      if (hold()) { setTimeout(apply, 700); return; }
      var j = incoming; incoming = null;
      if (j.version <= S.version && !j.force) return;
      var theirs; try { theirs = JSON.parse(j.data); } catch (e) { return; }
      var base = server;
      var cs = [], merged = copy(merge3(base, window.__tree.state, theirs, [], cs));
      var fix = function (snap) { try { return JSON.stringify(merge3(base, JSON.parse(snap), theirs)); } catch (e) { return snap; } };
      server = theirs; S.version = j.version;
      keepOffline(j.version, String(j.data));
      try { window.__tree.replace(merged, fix); }
      finally { me.applied(j); } // keep syncing even if the page trips while redrawing
      var msg = j.force ? "You can change only your own details, your husband or wife, and your children. That change was put back." : whatChanged(base, theirs, j.by);
      setTimeout(function () { tell(msg); }, 60); // after the redraw has put the Synced pill back
      if (cs.length && !j.force) cflt.add(cs, { by: j.by, at: j.at, myAt: lastEditAt });
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) me.now(); });
    window.addEventListener("focus", function () { me.now(); });
    window.addEventListener("online", function () { me.now(); }); // back from offline: catch up straight away
    // ---- a small note above the Synced pill: who changed what ----
    function nameOf(p) { return p && !p.u && !p.c && p.n ? p.n : "someone"; }
    function whatChanged(b, t, by) {
      var who = by || "Someone", B = {}, T = {}, add = [], chg = [], del = [];
      ((b && b.people) || []).forEach(function (p) { if (p && p.id) B[p.id] = p; });
      ((t && t.people) || []).forEach(function (p) { if (p && p.id) { T[p.id] = p; if (!B[p.id]) add.push(p); else if (!same(B[p.id], p)) chg.push(p); } });
      for (var id in B) if (has(B, id) && !T[id]) del.push(B[id]);
      var n = add.length + chg.length + del.length;
      if (!n) return same(b, t) ? "" : who + " updated the tree";
      if (n > 1) {
        var bits = [];
        if (add.length) bits.push("added " + (add.length === 1 ? nameOf(add[0]) : add.length + " people"));
        if (chg.length) bits.push("changed " + (chg.length === 1 ? nameOf(chg[0]) : chg.length + " people"));
        if (del.length) bits.push("removed " + (del.length === 1 ? nameOf(del[0]) : del.length + " people"));
        return who + " " + bits.join(", ");
      }
      if (add.length) return who + " added " + nameOf(add[0]);
      if (del.length) return who + " removed " + nameOf(del[0]);
      return who + " changed " + nameOf(chg[0]);
    }
    var note = null, noteT = 0;
    function tell(text) {
      if (!text) return;
      var st = document.getElementById("stage"); if (!st) return;
      if (!note || !st.contains(note)) {
        note = h("div", { class: "fr-live", role: "status", "aria-live": "polite" });
        note.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
        st.appendChild(note);
      }
      // sit just above the Synced pill (view links have no pill: take its place)
      var pl = st.querySelector(".fr-sync");
      if (pl && pl.offsetParent === st) { note.style.left = pl.offsetLeft + "px"; note.style.bottom = (st.clientHeight - pl.offsetTop + 6) + "px"; }
      else { note.style.left = ""; note.style.bottom = ""; note.classList.add("solo"); }
      note.textContent = text; note.title = text;
      void note.offsetWidth; note.classList.add("show");
      clearTimeout(noteT); noteT = setTimeout(function () { note.classList.remove("show"); }, 5000);
    }
    function start() { later(EVERY); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
    return me;
  })();

  // ---- auto-sync: every edit is saved to the website a moment later ----
  // The page writes its working copy to localStorage on each edit; we watch
  // those writes, post the tree, and show a small "Synced" pill above the zoom
  // buttons. The draft is re-keyed to the copy the site now holds, so edits
  // that hadn't synced yet come back after a reload and sync then.
  if (S.mode === "owner" || S.mode === "edit" || S.mode === "own") (function () {
    var LS = DRAFT_KEYS[0], ls = window.localStorage;
    var hashOf = function (t) { var x = 0; for (var i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) | 0; return String(x); };
    var el = document.getElementById("family-data");
    var curBase = el ? hashOf(el.textContent) : "";
    var timer = 0, busy = false, again = false, stuck = false, pending = false, pill = null, label = "Synced", tone = "ok", canReload = false, conflicts = 0;
    if (live) {
      live.busy = function () { return busy; };
      // someone else's save just came in: carry on syncing anything made here that isn't saved yet
      live.applied = function (j) {
        curBase = hashOf(String(j.data).replace(/</g, "\\u003c"));
        if (pending || again) { draft(); schedule(); return; }
        try { removeItem(LS); } catch (e) {}
        if (window.__tree) window.__tree.saved();
        if (stuck) return;
        show("Synced", "ok");
      };
    }
    document.documentElement.classList.add("fr-auto");

    var setItem = ls.setItem.bind(ls), removeItem = ls.removeItem.bind(ls), setItemAny = Storage.prototype.setItem, removeItemAny = Storage.prototype.removeItem; // the bound pair writes to localStorage only: sessionStorage must go through the originals
    var getState = function () { return window.__tree ? window.__tree.state : null; }; // the page's tree
    var draft = function () {
      var o = { base: curBase, data: getState(), dirty: 1, at: lastEditAt };
      // the copy of the site's tree this one grew from: lets edits made offline be merged into a newer tree after a reload, not dropped
      try { setItem(LS, JSON.stringify(Object.assign({ srv: live ? live.srv() : undefined }, o))); } catch (e) { try { setItem(LS, JSON.stringify(o)); } catch (e2) {} }
    };
    Storage.prototype.setItem = function (k, v) {
      if (this === ls && DRAFT_KEYS.indexOf(k) >= 0) { LS = k; pending = true; lastEditAt = Date.now(); draft(); schedule(); return; }
      return setItemAny.call(this, k, v);
    };
    Storage.prototype.removeItem = function (k) {
      if (this === ls && DRAFT_KEYS.indexOf(k) >= 0) { LS = k; pending = true; lastEditAt = Date.now(); draft(); schedule(); return; } // undo back to the start is still a change
      return removeItemAny.call(this, k);
    };
    function schedule() { if (stuck) return; show(navigator.onLine === false ? "Offline. Changes kept on this device" : "Saving…", navigator.onLine === false ? "off" : "busy"); clearTimeout(timer); timer = setTimeout(sync, 700); }
    // offline mode: say so on the pill, and sync the moment the connection comes back
    window.addEventListener("offline", function () { if (!stuck) show(pending || busy ? "Offline. Changes kept on this device" : "Offline", "off"); });
    window.addEventListener("online", function () {
      if (stuck) return;
      if (pending || again) { clearTimeout(timer); show("Saving…", "busy"); timer = setTimeout(sync, 300); }
      else if (!busy) show("Synced", "ok");
    });

    async function sync() {
      if (busy) { again = true; return; }
      var data = getState(); if (!data) return;
      busy = true; again = false; pending = false;
      var text = JSON.stringify(data);
      try {
        var j = await post(S.base + "/api/save", await saveBody(data, { who: myName() }));
        S.version = j.version; curBase = hashOf(text.replace(/</g, "\\u003c")); conflicts = 0;
        keepOffline(j.version, text);
        if (j.files && S.files) { S.files.used = j.files.used; spaceRefresh(); } // the space bar follows deletes, undos and restores
        if (live) live.saved(data);
        if (window.__tree) window.__tree.saved();
        if (pending || again) draft(); else { try { removeItem(LS); } catch (e) {} }
        show("Synced", "ok");
        if (j.trimmed && j.data && live && live.take) live.take(j, data);
      } catch (e) {
        pending = true;
        if (e.code === "need_name") { stuck = true; draft(); location.reload(); return; } // asks for the name, then the unsynced edits come back
        if (e.code === "conflict" && live && ++conflicts < 5) { show("Saving…", "busy"); busy = false; live.now(); return; } // fold their changes in, then save on top
        if (e.code === "conflict") { stuck = true; show("Someone else changed this tree", "bad", true); }
        else if (e.code === "unvaulted") { stuck = true; show("This tree's vault was changed", "bad", true); }
        else if (e.code === "http_401" || e.code === "http_403" || e.code === "not_writer") { stuck = true; show("You can't save to this tree", "bad"); }
        else if (navigator.onLine === false) { show("Offline. Changes kept on this device", "off"); clearTimeout(timer); timer = setTimeout(sync, 30000); } // the "online" event below syncs as soon as signal is back
        else { show("Not synced. Retrying…", "bad"); clearTimeout(timer); timer = setTimeout(sync, 5000); }
      }
      busy = false;
      if (again && !stuck) { clearTimeout(timer); timer = setTimeout(sync, 300); }
    }

    // The pill says one of four things: Synced, Saving, Offline, or Needs attention (a failed save, or two versions of a fact waiting for a choice)
    function show(text, kind, reload) {
      label = text; tone = kind; canReload = !!reload;
      if (!pill) return;
      var n = cflt.count(), warn = n && (kind === "ok" || kind === "off" || kind === "busy");
      if (warn) kind = "warn";
      pill.className = "fr-sync " + kind;
      pill.innerHTML = "";
      pill.appendChild(h("span", { class: "fr-dot", "aria-hidden": "true" }));
      if (warn) {
        pill.appendChild(h("b", { text: "Needs attention" }));
        pill.appendChild(h("button", { type: "button", text: "Review", onclick: function () { cflt.open(); } }));
        return;
      }
      if (kind === "bad") { pill.appendChild(h("b", { text: "Needs attention" })); pill.appendChild(document.createTextNode(" · ")); }
      pill.appendChild(document.createTextNode(text));
      if (reload) pill.appendChild(h("button", { type: "button", text: "Reload", onclick: function () { location.reload(); } }));
    }
    cflt.onChange(function () { show(label, tone, canReload); });
    // a pick on the "Two versions" screen is a change like any other: save it
    cflt.onEdit(function () { pending = true; lastEditAt = Date.now(); draft(); schedule(); });
    function place() {
      var st = document.getElementById("stage");
      if (!st || st.querySelector(".fr-sync")) return;
      pill = h("div", { class: "fr-sync", role: "status", "aria-live": "polite" });
      pill.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
      if (navigator.onLine === false && tone === "ok") { label = "Offline"; tone = "off"; }
      st.appendChild(pill); show(label, tone, canReload);
    }
    function start() {
      var view = document.getElementById("view");
      if (view) new MutationObserver(place).observe(view, { childList: true, subtree: true });
      place();
      // edits left over from last time (or from before this page synced) go up now
      // (the family page and every other tree keep their draft under different keys: look under both)
      DRAFT_KEYS.forEach(function (k) {
        var d = null; try { d = JSON.parse(ls.getItem(k) || "null"); } catch (e) {}
        if (d && d.base === curBase && d.data && !pending) { LS = k; pending = true; schedule(); }
      });
      // edits kept from an older copy of the tree (made offline, then others saved before this page opened again):
      // merge them into the newest copy instead of dropping them, and ask about any fact both sides changed
      var old = window.__frStale; window.__frStale = null;
      if (old && live && old.srv && old.data && !pending && window.__tree) {
        LS = old.key || LS;
        var cs = []; try { cs = live.rebase(old); } catch (e) { cs = null; }
        if (cs) {
          pending = true; lastEditAt = old.at || lastEditAt; draft(); schedule();
          live.tell("Your changes from before were added to the latest tree");
          if (cs.length) {
            cflt.add(cs, { by: "", at: "", myAt: old.at || 0 });
            fetch(S.base + "/api/latest?v=0", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.version === S.version) cflt.describe({ by: j.by, at: j.at }); }, function () {});
          }
        }
      }
    }
    window.addEventListener("beforeunload", function (e) {
      if (!pending && !busy && !again) return;
      clearTimeout(timer); sync(); e.preventDefault(); e.returnValue = "";
    });
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  })();

  // ---- comments on a person: relatives leave a note or a correction without changing the record ----
  // Owners and edit links see every comment (details pane, plus "Comments" in the side menu with a count of open ones)
  // and can mark one done. View links can leave comments and see only their own (the site sends them nothing else).
  // Stored by the site (GET/POST <base>/api/comments, POST <base>/api/comments/<id> {action: done|open|delete}).
  if (S.base && (S.mode === "owner" || S.mode === "edit" || S.mode === "view" || S.mode === "own")) (function () {
    var TK = "family-remnants-comment-key", NK = "family-archive-name";
    var manage = S.mode === "owner" || S.mode === "edit", owner = S.mode === "owner";
    var list = [], loaded = false, showDone = {}, drafts = {};
    function key() {
      var k = ""; try { k = localStorage.getItem(TK) || ""; } catch (e) {}
      if (!/^[A-Za-z0-9_-]{20,80}$/.test(k)) { var b = crypto.getRandomValues(new Uint8Array(24)); k = btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); try { localStorage.setItem(TK, k); } catch (e) {} }
      return k;
    }
    async function call(path, body) {
      var r = await fetch(S.base + path, { method: body ? "POST" : "GET", headers: Object.assign({ "x-fr-token": key() }, body ? { "content-type": "application/json" } : {}), credentials: "same-origin", body: body ? JSON.stringify(body) : undefined });
      var j = {}; try { j = await r.json(); } catch (e) {}
      if (!r.ok) throw err(j.error || "http_" + r.status);
      return j;
    }
    function st() { return (window.__tree && window.__tree.state) || pageData(); }
    /* an entry merged into another (state.mg {oldId: keptId}) keeps its comments on the person it was merged into */
    function alias(id) { var m = st().mg || {}, n = 0; while (id && m[id] && !person(id) && n++ < 50) id = m[id]; return id; }
    function person(id) { return (st().people || []).filter(function (q) { return q.id === id; })[0]; }
    function nameOf(id) { var p = person(id); return !p ? "Someone no longer in the tree" : p.u ? "Name not recorded" : (p.n || p.k || "No name yet"); }
    function myName() { if (S.user) return S.user.name || S.user.email.split("@")[0]; try { return localStorage.getItem(NK) || ""; } catch (e) { return ""; } }
    function when(iso) {
      var d = new Date(iso), s = (Date.now() - d.getTime()) / 1000;
      if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago"; if (s < 86400) return Math.floor(s / 3600) + " h ago";
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
    }
    function forPerson(id) { return list.filter(function (c) { return c.person === id; }); }
    function openCount() { return list.filter(function (c) { return !c.done && person(c.person); }).length; }
    async function refresh() {
      try { var j = await call("/api/comments"), next = (j.comments || []).map(function (c) { c.person = alias(c.person); return c; }), same = loaded && JSON.stringify(next) === JSON.stringify(list); list = next; loaded = true; if (!same) paint(); else if (modal && modal.classList.contains("open")) fillAll(); } catch (e) {}
    }
    function act(c, action, b) {
      if (b) b.disabled = true;
      call("/api/comments/" + c.id, { action: action }).then(function () {
        if (action === "delete") list = list.filter(function (x) { return x.id !== c.id; });
        else { c.done = action === "done" ? new Date().toISOString() : null; c.doneBy = action === "done" ? myName() : null; }
        paint();
      }, function () { if (b) { b.disabled = false; b.textContent = "Try again"; } });
    }
    function item(c) {
      var acts = h("div", { class: "fr-cma" });
      if (manage) acts.appendChild(h("button", { type: "button", class: "fr-cmb", text: c.done ? "Reopen" : "Mark done", onclick: function (e) { act(c, c.done ? "open" : "done", e.target); } }));
      if (owner || c.mine) {
        var del = h("button", { type: "button", class: "fr-cmb fr-cmdel", text: "Delete", onclick: function (e) {
          if (!del.dataset.sure) { del.dataset.sure = "1"; del.textContent = "Delete for good?"; setTimeout(function () { if (del.isConnected) { delete del.dataset.sure; del.textContent = "Delete"; } }, 4000); return; }
          act(c, "delete", e.target);
        } });
        acts.appendChild(del);
      }
      return h("div", { class: "fr-cmi" + (c.done ? " done" : "") + (c.kind === "fix" ? " fix" : "") }, [
        h("div", { class: "fr-cmh" }, [
          h("b", { text: c.by }),
          c.kind === "fix" ? h("span", { class: "fr-cmt", text: "Correction" }) : null,
          c.done ? h("span", { class: "fr-cmt ok", text: "Done" }) : null,
          h("time", { datetime: c.at, title: new Date(c.at).toLocaleString("en-GB"), text: when(c.at) }),
        ]),
        h("p", { class: "fr-cmx", text: c.body }),
        acts.childNodes.length ? acts : null,
      ]);
    }
    function form(id) {
      var ta = h("textarea", { rows: "3", maxlength: "2000", placeholder: manage ? "Add a note for the family" : "Leave a note, or say what needs fixing", "aria-label": "Your comment" });
      ta.value = drafts[id] || "";
      ta.addEventListener("input", function () { drafts[id] = ta.value; });
      var fix = h("input", { type: "checkbox" });
      var nm = !S.user && S.mode === "view" ? h("input", { type: "text", class: "fr-cmname", maxlength: "60", placeholder: "Your name", "aria-label": "Your name", value: myName(), autocomplete: "name" }) : null;
      var msg = h("p", { class: "fr-cmmsg", "aria-live": "polite" });
      var go = h("button", { type: "submit", class: "btn pri", text: "Post" });
      var f = h("form", { class: "fr-cmf", novalidate: "" }, [ta, nm, h("div", { class: "fr-cmrow" }, [h("label", { class: "fr-cmfix" }, [fix, h("span", { text: "This is a correction" })]), go]), msg]);
      f.addEventListener("submit", function (e) {
        e.preventDefault(); e.stopPropagation();
        var text = ta.value.trim(); if (!text) { ta.focus(); return; }
        var name = nm ? nm.value.trim() : "";
        if (nm && name.length < 2) { msg.textContent = "Add your name, so the family knows who wrote it."; nm.focus(); return; }
        if (nm) try { localStorage.setItem(NK, name); } catch (x) {}
        go.disabled = true; msg.textContent = "";
        call("/api/comments", { person: id, body: text, kind: fix.checked ? "fix" : "note", name: name }).then(function (j) {
          drafts[id] = ""; list.push(j.comment); paint();
          var m = document.querySelector("#dbody .fr-cm .fr-cmmsg");
          if (m && !manage) m.textContent = "Thanks. The people who look after this tree will see it.";
        }, function (x) {
          go.disabled = false;
          msg.textContent = x.code === "need_name" ? "Add your name first." : x.code === "too_many" ? "That's a lot of comments in a short time. Try again in a few minutes." : x.code === "not_saved_yet" ? "This person isn't saved online yet. Wait until the tree says Synced, then try again." : x.code === "too_long" ? "That's too long. Keep it under 2,000 characters." : "That didn't post. Please try again.";
        });
      });
      return f;
    }
    function section(id) {
      var mine = forPerson(id), open = mine.filter(function (c) { return !c.done; }), done = mine.filter(function (c) { return c.done; });
      var box = h("section", { class: "fr-cm", "data-cmfor": id, "aria-label": "Comments" });
      box.appendChild(h("h3", {}, ["Comments", open.length ? h("span", { class: "fr-cmn", text: String(open.length) }) : null]));
      if (!mine.length) box.appendChild(h("p", { class: "fr-cmnone", text: manage ? "No comments yet. A comment is a note on a person's card, like “this photo is from 1962”. Anyone with access can read it, and it never changes the tree. To suggest a fix to a fact, use Requests instead." : "Spotted something wrong or missing? Leave a note for the people who look after this tree. Only they, and you, will see it." }));
      open.forEach(function (c) { box.appendChild(item(c)); });
      if (done.length) {
        var t = h("button", { type: "button", class: "fr-cmtog", text: (showDone[id] ? "Hide " : "Show ") + done.length + " done", onclick: function () { showDone[id] = !showDone[id]; paint(); } });
        box.appendChild(t);
        if (showDone[id]) done.forEach(function (c) { box.appendChild(item(c)); });
      }
      box.appendChild(form(id));
      return box;
    }
    // the details pane: a Comments section right below its buttons
    var painting = false;
    function place(force) {
      if (painting) return;
      var r = document.querySelector("#dbody .acts [data-relate]"), acts = r && r.parentNode;
      if (!acts) return;
      var id = r.dataset.relate, p = person(id), cur = document.querySelector("#dbody .fr-cm");
      if (!p || p.c) { if (cur) cur.remove(); return; }
      if (cur && cur.dataset.cmfor === id && !force) return;
      painting = true;
      try {
        var ae = document.activeElement, keepFocus = cur && ae && cur.contains(ae) && ae.tagName === "TEXTAREA";
        var s = section(id);
        if (cur) cur.replaceWith(s); else acts.parentNode.insertBefore(s, acts.nextSibling);
        if (keepFocus) { var ta = s.querySelector("textarea"); if (ta) { ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; } }
      } finally { painting = false; }
    }
    // the side menu: "Comments" with the number still open (owners and edit links)
    var nav = null, navN = null, modal = null, mbody = null, lastF = null;
    function addNav() {
      if (!manage || nav) return;
      var pages = document.querySelector(".side .grp.pages"); if (!pages) return;
      navN = h("span", { class: "ct fr-cmct" });
      nav = h("button", { type: "button", class: "nav", id: "cmB", onclick: openAll }, []);
      nav.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>Comments';
      nav.appendChild(navN);
      var rel = document.getElementById("relB");
      pages.insertBefore(nav, rel && rel.parentNode === pages ? rel.nextSibling : null);
    }
    function openAll() {
      if (!modal) {
        mbody = h("div");
        var box = h("div", { class: "fr-box fr-cmbox", role: "dialog", "aria-modal": "true", "aria-label": "Comments" }, [h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "×", onclick: closeAll }), mbody]);
        modal = h("div", { class: "fr-modal", onclick: function (e) { if (e.target === modal) closeAll(); } }, [box]);
        document.body.appendChild(modal);
        document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal.classList.contains("open")) closeAll(); });
      }
      lastF = document.activeElement; fillAll(); modal.classList.add("open");
      var app = document.querySelector(".app"); if (app) app.classList.remove("mopen");
      refresh();
      setTimeout(function () { var x = modal.querySelector(".fr-x"); x && x.focus(); }, 30);
    }
    function closeAll() { if (modal) modal.classList.remove("open"); if (lastF && lastF.focus) lastF.focus(); }
    var allDone = false;
    function fillAll() {
      if (!mbody) return;
      mbody.textContent = "";
      mbody.appendChild(h("h2", { text: "Comments" }));
      var shown = list.filter(function (c) { return person(c.person) && (allDone || !c.done); });
      var nDone = list.filter(function (c) { return c.done && person(c.person); }).length;
      mbody.appendChild(h("p", { class: "fr-sub", text: shown.length ? "Notes that relatives left on people's cards. Anyone with access can read them, and they never change the tree. Newest first." : loaded ? (nDone ? "Nothing open. Every comment has been marked done." : "No comments yet. A comment is a note on a person's card, like “this photo is from 1962”. Anyone with access can read it, and it never changes the tree. To suggest a fix to a fact, use Requests instead.") : "Loading…" }));
      if (loaded && !list.length) mbody.appendChild(h("div", { class: "fr-acts", style: "margin-top:12px" }, [btn("Share a view link", function () { closeAll(); openShare(null); }, "pri")]));
      var by = {}, order = [];
      shown.slice().reverse().forEach(function (c) { if (!by[c.person]) { by[c.person] = []; order.push(c.person); } by[c.person].push(c); });
      order.forEach(function (id) {
        var g = h("div", { class: "fr-cmg" }, [h("div", { class: "fr-cmgh" }, [h("b", { text: nameOf(id) }), h("button", { type: "button", class: "fr-cmb", text: "Go to person", onclick: function () { closeAll(); if (window.__tree && window.__tree.go) window.__tree.go(id); } })])]);
        by[id].forEach(function (c) { g.appendChild(item(c)); });
        mbody.appendChild(g);
      });
      if (nDone) mbody.appendChild(h("div", { class: "fr-acts", style: "margin-top:12px" }, [btn(allDone ? "Hide done comments" : "Show " + nDone + " done", function () { allDone = !allDone; fillAll(); }, "ghost")]));
    }
    function paint() {
      if (navN) { var n = openCount(); navN.textContent = n ? String(n) : ""; nav.setAttribute("aria-label", "Comments" + (n ? ", " + n + " open" : "")); }
      place(true);
      if (modal && modal.classList.contains("open")) fillAll();
    }
    function start() {
      addNav();
      var d = document.getElementById("dbody");
      if (d) new MutationObserver(function () { place(false); }).observe(d, { childList: true, subtree: true });
      refresh();
      // pick up comments others leave: every minute while the page is open and visible
      setInterval(function () { if (document.visibilityState === "visible") refresh(); }, 60000);
      document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") refresh(); });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  })();

  // ---- slide-out menus: the account menu shuts itself after a pick or a click elsewhere; Tools stays open until closed ----
  // keep = true: stays open until its own heading is clicked again (Tools); the open state is remembered by the page
  function slideMenu(d, keep) {
    if (!d || d.dataset.slide) return; d.dataset.slide = "1";
    var sum = d.querySelector("summary"), wrap = h("div", { class: "fr-slide" });
    Array.prototype.slice.call(d.children).forEach(function (c) { if (c !== sum) wrap.appendChild(c); });
    d.appendChild(wrap);
    if (!keep) d.open = false;
    var anim = null, still = function () { return matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("a11yrm"); };
    var run = function (from, to, done) {
      if (anim) anim.cancel();
      if (still()) { done && done(); return; }
      anim = wrap.animate([{ height: from + "px", opacity: from ? 1 : 0 }, { height: to + "px", opacity: to ? 1 : 0 }], { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" });
      anim.onfinish = function () { anim = null; done && done(); };
    };
    var open = function () { if (d.open) return; d.open = true; d.classList.add("fr-opening"); run(0, wrap.scrollHeight, function () { d.classList.remove("fr-opening"); }); };
    var shut = function () { if (!d.open || d.classList.contains("fr-closing")) return; d.classList.add("fr-closing"); run(wrap.offsetHeight, 0, function () { d.open = false; d.classList.remove("fr-closing"); }); };
    sum.addEventListener("click", function (e) { e.preventDefault(); if (d.open && !d.classList.contains("fr-closing")) shut(); else { d.classList.remove("fr-closing"); open(); } });
    if (keep) return;
    wrap.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("button,a")) setTimeout(shut, 60); });
    // close only on a real tap outside: a swipe or scroll that starts outside the menu (a fast flick up the panel) must not shut it
    var dn = null;
    document.addEventListener("pointerdown", function (e) { dn = d.open && !d.contains(e.target) ? { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId } : null; }, true);
    document.addEventListener("pointermove", function (e) { if (dn && e.pointerId === dn.id && Math.abs(e.clientX - dn.x) + Math.abs(e.clientY - dn.y) > 10) dn = null; }, true);
    document.addEventListener("pointercancel", function () { dn = null; }, true);
    document.addEventListener("pointerup", function (e) { var t = dn; dn = null; if (t && e.pointerId === t.id && d.open && !d.contains(e.target) && Date.now() - t.t < 600) shut(); }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && d.open && d.contains(document.activeElement)) { shut(); sum.focus(); } });
  }
  function slideTools() { slideMenu(document.getElementById("acctD")); slideMenu(document.getElementById("extrasD"), true); slideMenu(document.getElementById("moreD"), true); }

  // view links with "show full details of people who have passed away": the details pane shows dates, places,
  // notes and stories for the selected person when the site sent them (it sends them only for people who have passed away)
  function ppWatch() {
    if (S.mode !== "view" || !S.pp) return;
    var ppT = 0, BASIC = { id: 1, n: 1, s: 1, sd: 1, f: 1, m: 1, u: 1, c: 1, tw: 1, fr: 1 };
    var upd = function () {
      var t = window.__tree, v = t && t.view, id = v && v.sel, ps = (t && t.state && t.state.people) || [], full = false;
      for (var i = 0; i < ps.length; i++) if (ps[i].id === id) { for (var k in ps[i]) if (!BASIC[k]) { full = true; break; } break; }
      document.documentElement.classList.toggle("fr-ppsel", full);
      // cards: dates show only on the cards of people the site sent in full (living people's cards stay names only)
      var css = "";
      for (var j = 0; j < ps.length; j++) for (var q in ps[j]) if (!BASIC[q]) { if (/^[\w-]+$/.test(ps[j].id)) css += 'html.fr-lite #world .box[data-id="' + ps[j].id + '"] .ln,'; break; }
      css = css ? css.slice(0, -1) + "{display:block!important}" : "";
      var st = document.getElementById("frPPcss") || document.head.appendChild(h("style", { id: "frPPcss" }));
      if (st.textContent !== css) st.textContent = css;
    };
    var d = document.getElementById("dbody");
    if (d) new MutationObserver(upd).observe(d, { childList: true, subtree: true });
    var w = document.getElementById("world");
    if (w) new MutationObserver(function () { clearTimeout(ppT); ppT = setTimeout(upd, 120); }).observe(w, { childList: true });
    upd();
  }

  // details pane: a visitor is told which kinds of details this link leaves out (so blank fields aren't a puzzle); the owner sees what their default hides
  function hideNote() {
    var list = S.mode === "owner" ? S.hd : S.hid;
    if (!list || !list.length) return;
    var d = document.getElementById("dbody"); if (!d) return;
    var put = function () {
      if (d.querySelector(".fr-hidnote") || !d.firstElementChild) return;
      var p = h("p", { class: "fr-hidnote", text: S.mode === "owner" ? "Links and invites don't show " + hideNames(list) + " (see Share)." : "The owner keeps " + hideNames(list) + " private on this link." });
      d.insertBefore(p, d.firstChild);
    };
    new MutationObserver(put).observe(d, { childList: true });
    put();
  }

  // "Made with Family Remnants": a small sign-up pill for signed-out visitors on view/edit share links and invites
  function madeWith() {
    if (S.user || (S.mode !== "view" && S.mode !== "edit")) return;
    try { if (sessionStorage.getItem("fr-mw-x")) return; } catch (e) {}
    var a = document.createElement("div"); a.className = "fr-mw";
    a.innerHTML = '<a href="/signup?ref=badge" data-i18n-skip><span class="fr-mwm" aria-hidden="true">\u2766</span><span><b>Made with Family Remnants</b><small>Create your own private family tree</small></span></a><button type="button" aria-label="Close">\u2715</button>';
    a.querySelector("button").onclick = function () { a.remove(); try { sessionStorage.setItem("fr-mw-x", "1"); } catch (e) {} };
    document.body.appendChild(a);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { madeWith(); build(); slideTools(); markLocked(); ppWatch(); hideNote(); cloudReturn(); }); else { madeWith(); build(); slideTools(); markLocked(); ppWatch(); hideNote(); cloudReturn(); }
  window.addEventListener("fr-late", function () { fillExtras(); markLocked(); }); // add-ons that load after the tree (late.js)
  window.addEventListener("load", function () { fillExtras(); markLocked(); }); // add-on pages (the map) put their buttons in later
})();
