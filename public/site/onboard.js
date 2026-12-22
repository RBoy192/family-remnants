/* First-run onboarding (loaded by siteTag in src/worker.js after tour.js).
 * A brand-new tree (one person still called "Your name", no families) opens on a full-screen step-by-step page:
 * your name, your birthday, your mother, your father. A card beside the form fills in as you type. At the end the
 * answers are written into the tree as one normal change (so Undo and saving work as usual) and the page falls away.
 * Skip is on every step and keeps whatever was typed. Closing it (or finishing) is remembered per tree in
 * localStorage "fr-onb:<tree>", so it never nags twice and a new tree gets its own run (also a second tree in an
 * account that already has one: it runs the same name / mother / father steps, with the signed-in name filled in, but
 * skips the language / size / colour box when an earlier tree on this device already ran it).
 * window.__frOnboard.active is true while it is open; tour.js / phone-tour.js hold their first-visit pop-up back. */
(function () {
  "use strict";
  var F = window.__fr, S = window.__SITE || {};
  if (!F || window.__frOnboard) return;
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var KEY = "fr-onb:" + (S.base || "start");
  function seen() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
  function mark() { try { localStorage.setItem(KEY, "1"); } catch (e) {} }
  /* An earlier tree on this device already ran the intro: language, menu size and colours are device-wide settings that
     person already chose, so a second or later tree skips the "few quick choices" box (and keeps their saved size). */
  function repeatRun() { try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf("fr-onb:") === 0 && k !== KEY) return true; } } catch (e) {} return false; }
  var REPEAT = repeatRun();
  var st = F.state, me = st && st.people && st.people.find(function (p) { return p.id === st.start; });
  var blank = st && st.people.length === 1 && !(st.fams || []).length && me && (me.n || "").trim() === "Your name" && !me.u;
  var allowed = (S.mode === "owner" || S.mode === "local") && !S.invite && !S.limited && !S.role && !F.RO;
  window.__frOnboard = { active: false };
  if (!blank || !allowed || seen()) return;
  window.__frOnboard.active = true;

  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var EX = { d: 1 + Math.floor(Math.random() * 28), y: 1990 + Math.floor(Math.random() * 16) };
  var A = { n: (REPEAT && S.user && S.user.name) || "", d: "", m: "", y: "", mn: "", fn: "", md: false, fd: false }, step = 0, root;
  var css = document.createElement("style");
  css.textContent = ".fro{position:fixed;inset:0;z-index:9500;background:var(--paper,var(--bg));color:var(--ink);font:15px/1.5 Inter,system-ui,sans-serif;overflow:auto;animation:froin .35s ease}"
    + "@keyframes froin{from{opacity:0}to{opacity:1}}@keyframes frostep{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}"
    + ".fro.out{opacity:0;transition:opacity .45s;pointer-events:none}"
    + ".fro-skip{position:absolute;top:max(14px,env(safe-area-inset-top));right:20px;z-index:2;background:none;border:0;color:var(--mute);font:14px Inter,sans-serif;text-decoration:underline;cursor:pointer;padding:6px 0}"
    + ".fro-main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:56px 20px}"
    + ".fro-brand{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}.fro-brand img{height:190px;width:auto;display:block;margin:-22px 0 -30px;filter:brightness(.8) saturate(1.35) contrast(1.1)}"
    + ".fro-title{font:600 60px/1.1 'Source Serif 4',Georgia,serif;letter-spacing:.02em;background:linear-gradient(90deg,#A8741F,#CF9B4A);-webkit-background-clip:text;background-clip:text;color:transparent}"
    + ".fro.dk .fro-brand img{filter:none}.fro.dk .fro-title{background-image:linear-gradient(90deg,#FBE6BC,#DBA764)}"
    + ".fro-dots{display:flex;gap:8px;justify-content:center;margin:26px auto 0;width:min(440px,90vw)}.fro-dots b{flex:1;height:4px;border-radius:9px;background:var(--line);transition:background .4s}.fro-dots b.on{background:var(--fern)}"
    + ".fro-stage{display:flex;align-items:flex-start;justify-content:center;gap:56px;padding:40px 0 0;width:100%;min-height:340px}"
    + ".fro-panel{width:min(440px,100%)}.fro-step{animation:frostep .5s ease}"
    + ".fro h1{font:600 34px/1.15 'Source Serif 4',Georgia,serif;margin:0 0 10px;color:var(--ink)}.fro p.sub{color:var(--mute);margin:0 0 24px}"
    + ".fro label{display:block;font-size:12px;color:var(--mute);margin:0 0 6px;letter-spacing:.04em;text-transform:uppercase}"
    + ".fro input,.fro select{width:100%;height:auto;font:600 22px 'Source Serif 4',Georgia,serif;background:var(--card);color:var(--ink);border:1.5px solid var(--line);border-radius:12px;padding:14px 16px;outline:none}"
    + ".fro input:focus,.fro select:focus{border-color:var(--fern);box-shadow:0 0 0 4px color-mix(in srgb,var(--fern) 18%,transparent)}"
    + ".fro-row{display:flex;gap:10px}.fro-row>div{flex:1}.fro-row>div.m{flex:1.7}"
    + ".fro-go{margin-top:22px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}"
    + ".fro-btn{background:var(--fern);color:var(--fernink);border:0;border-radius:10px;padding:12px 22px;font:600 15px Inter,sans-serif;cursor:pointer}.fro-ghost{background:none;border:0;color:var(--mute);font:inherit;cursor:pointer;padding:12px 6px}"
    + ".fro-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.fro-chip{border:1px solid var(--line);background:var(--card);border-radius:99px;padding:6px 13px;font:13px Inter,sans-serif;color:var(--mute);cursor:pointer}.fro-chip.on{border-color:var(--fern);color:var(--fern)}"
    + ".fro-hint{margin-top:16px;font-size:13px;color:var(--mute)}"
    + ".fro-live{width:230px;text-align:center}.fro-live small{display:block;color:var(--mute);margin-bottom:12px;font-size:12px;letter-spacing:.05em;text-transform:uppercase}"
    + ".fro-stack{display:flex;flex-direction:column;align-items:center}.fro-par{display:flex;gap:14px;overflow:hidden;max-height:0;opacity:0;transition:max-height .6s,opacity .6s}.fro-par.on{max-height:120px;opacity:1}"
    + ".fro-stem{width:2px;height:0;background:var(--line);transition:height .5s}.fro-stem.on{height:22px}"
    + ".fro-pc{background:var(--card);border:1.5px solid var(--line);border-top:4px solid var(--sblue);border-radius:14px;padding:14px 10px;min-height:80px;width:158px}.fro-pc.me{width:200px;min-height:92px;border-top-color:var(--fern);padding:16px 14px}.fro-pc.m{border-top-color:var(--zochre)}"
    + ".fro-pc b{display:block;font:600 16px 'Source Serif 4',Georgia,serif;min-height:22px;overflow-wrap:anywhere}.fro-pc.me b{font-size:19px}.fro-pc.empty b{color:var(--line)}.fro-stone{margin-left:7px;vertical-align:-2px;color:var(--mute)}.fro-pc em{font-style:normal;color:var(--mute);font-size:13px}"
    + ".fro-coach{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:9400;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:16px 20px;width:min(560px,92vw);box-shadow:0 10px 40px #0003;font:14px/1.5 Inter,sans-serif;animation:frostep .6s .5s both}"
    + ".fro-coach b{display:block;font:600 18px 'Source Serif 4',Georgia,serif;margin-bottom:4px}.fro-coach span{color:var(--mute)}.fro-coach .qs{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}"
    + ".fro-coach .qs button{border:1px solid var(--fern);color:var(--fern);background:none;border-radius:99px;padding:6px 13px;font:13px Inter,sans-serif;cursor:pointer}.fro-coach .x{position:absolute;top:8px;right:10px;border:0;background:none;color:var(--mute);font-size:20px;cursor:pointer;line-height:1}"
    + "@keyframes frop{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--fern) 55%,transparent)}50%{box-shadow:0 0 0 7px color-mix(in srgb,var(--fern) 0%,transparent)}}"
    + ".fro-pulse{border-radius:12px;outline:2px solid var(--fern);outline-offset:6px}.fro-pb{border-color:var(--fern)!important;color:var(--fern)!important;animation:frop 1.3s ease-in-out infinite}"
    + ".fro-ah{font:13px/1.4 Inter,sans-serif;color:var(--fern);margin:0 0 8px}"
    + ".fro-sc{position:fixed;inset:0;z-index:9500;background:rgba(15,20,18,.35);display:flex;align-items:center;justify-content:center;padding:16px;animation:froin .3s ease}.fro-sc.out{opacity:0;transition:opacity .3s}"
    + ".fro-sb{width:min(520px,100%);max-height:calc(100vh - 32px);overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:18px;padding:26px 26px 22px;box-shadow:0 20px 60px #0004;font:14px/1.5 Inter,system-ui,sans-serif;animation:frostep .4s ease}"
    + ".fro-sb h2{font:600 26px/1.2 'Source Serif 4',Georgia,serif;margin:6px 0 6px}.fro-sb p{color:var(--mute);margin:0 0 16px}.fro-sb .fro-go{margin-top:20px}.fro-lbl{font-size:12.5px;color:var(--mute);margin:16px 0 6px}"
    + ".fro-sdots{display:flex;gap:6px}.fro-sdots b{width:22px;height:4px;border-radius:9px;background:var(--line)}.fro-sdots b.on{background:var(--fern)}"
    + "@media(max-width:700px){.fro-live{display:none}.fro h1{font-size:27px}.fro-main{padding:max(52px,calc(env(safe-area-inset-top) + 36px)) 20px 40px}.fro-brand img{height:120px;margin:-14px 0 -20px}.fro-title{font-size:38px}.fro-skip{font-size:13px;right:14px;top:max(12px,env(safe-area-inset-top))}.fro-dots{margin-top:18px}.fro-stage{padding-top:28px;min-height:290px}.fro-coach{bottom:10px;padding:12px 14px}}";
  document.head.appendChild(css);

  var STONE = "<svg class=\"fro-stone\" viewBox=\"0 0 16 20\" width=\"13\" height=\"16\" aria-label=\"" + T("Passed away") + "\" role=\"img\"><path d=\"M2 19V8a6 6 0 0 1 12 0v11z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"/><path d=\"M8 6v6M5.5 8.5h5\" stroke=\"currentColor\" stroke-width=\"1.4\"/></svg>";
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function first() { return (A.n.split(/\s+/)[0]) || T("friend"); }
  function bday() {
    var y = (A.y || "").replace(/\D/g, "").slice(0, 4); if (y.length !== 4 || +y > NOW || +y < 1850) return "";
    var d = (A.d || "").replace(/\D/g, ""), m = A.m;
    return [m && d ? +d : "", m, y].filter(Boolean).join(" ");
  }
  var STEPS = [
    function () { return "<h1>" + T("Let's start your family tree.") + "</h1><div style=\"height:14px\"></div><label for=\"fro-n\">" + T("What's your name?") + "</label><input id=\"fro-n\" data-k=\"n\" placeholder=\"" + esc(T("Your full name")) + "\" autocomplete=\"off\" value=\"" + esc(A.n) + "\"><div class=\"fro-lbl\" style=\"margin-top:20px\">" + T("When's your birthday?") + " <span style=\"opacity:.7\">(" + T("optional") + ")</span></div><div class=\"fro-row\"><div><label for=\"fro-d\">" + T("Day") + "</label><input id=\"fro-d\" data-k=\"d\" inputmode=\"numeric\" placeholder=\"" + EX.d + "\" value=\"" + esc(A.d) + "\"></div><div class=\"m\"><label for=\"fro-m\">" + T("Month") + "</label><select id=\"fro-m\" data-k=\"m\"><option value=\"\">—</option>" + MONTHS.map(function (m) { return "<option value=\"" + m + "\"" + (A.m === m ? " selected" : "") + ">" + T(m) + "</option>"; }).join("") + "</select></div><div><label for=\"fro-y\">" + T("Year") + "</label><input id=\"fro-y\" data-k=\"y\" inputmode=\"numeric\" placeholder=\"" + EX.y + "\" value=\"" + esc(A.y) + "\"></div></div><div id=\"fro-err\" role=\"alert\" style=\"display:none;color:#b3261e;font-size:13px;margin-top:12px\"></div><div class=\"fro-go\"><button class=\"fro-btn\" data-next type=\"button\">" + T("Continue") + "</button></div>"; },
    function () { return "<h1>" + T("Who's your mother?") + "</h1><input id=\"fro-mn\" data-k=\"mn\" aria-label=\"" + esc(T("Mother's name")) + "\" placeholder=\"" + esc(T("Her name")) + "\" autocomplete=\"off\" value=\"" + esc(A.mn) + "\"><div class=\"fro-chips\"><button class=\"fro-chip" + (A.md ? " on" : "") + "\" data-dead=\"md\" type=\"button\">" + T("She has passed away") + "</button></div><div class=\"fro-go\"><button class=\"fro-btn\" data-next type=\"button\">" + T("Continue") + "</button><button class=\"fro-ghost\" data-next type=\"button\">" + T("Skip for now") + "</button></div>"; },
    function () { return "<h1>" + T("And your father?") + "</h1><input id=\"fro-fn\" data-k=\"fn\" aria-label=\"" + esc(T("Father's name")) + "\" placeholder=\"" + esc(T("His name")) + "\" autocomplete=\"off\" value=\"" + esc(A.fn) + "\"><div class=\"fro-chips\"><button class=\"fro-chip" + (A.fd ? " on" : "") + "\" data-dead=\"fd\" type=\"button\">" + T("He has passed away") + "</button></div><div class=\"fro-go\"><button class=\"fro-btn\" data-next type=\"button\">" + T("Grow my tree") + "</button><button class=\"fro-ghost\" data-next type=\"button\">" + T("Skip for now") + "</button></div><div class=\"fro-hint\">" + T("Next: you'll see your tree with them already in place.") + "</div>"; }
  ];

  function build() {
    root = document.createElement("div"); root.className = "fro"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", T("Start your family tree"));
    root.innerHTML = "<button class=\"fro-skip\" type=\"button\" data-skip>" + T("Skip, show me the tree") + "</button><div class=\"fro-main\"><div class=\"fro-brand\"><img src=\"/logo.svg\" alt=\"\"><div class=\"fro-title\">Family Remnants</div></div><div class=\"fro-dots\"><b></b><b></b><b></b></div>"
      + "<div class=\"fro-stage\"><div class=\"fro-panel\" id=\"fro-p\"></div><div class=\"fro-live\" aria-hidden=\"true\"><small>" + T("Your tree so far") + "</small><div class=\"fro-stack\"><div class=\"fro-par\" id=\"fro-par\"><div class=\"fro-pc\" id=\"fro-pf\"><b></b></div><div class=\"fro-pc m\" id=\"fro-pm\"><b></b></div></div><div class=\"fro-stem\" id=\"fro-stem\"></div><div class=\"fro-pc me\"><b id=\"fro-ln\"></b><em id=\"fro-lb\"></em></div></div></div></div>" + "</div>";
    document.body.appendChild(root);
    try { var m = getComputedStyle(root).backgroundColor.match(/\d+/g); if (m && (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) < 110) root.classList.add("dk"); } catch (x) {}
    root.addEventListener("input", function (e) { var k = e.target.dataset && e.target.dataset.k; if (k) { if (k === "d" || k === "y") e.target.value = clean(k, e.target.value); A[k] = e.target.value; bdErr(""); live(); } });
    root.addEventListener("change", function (e) { var k = e.target.dataset && e.target.dataset.k; if (k) { A[k] = e.target.value; if (k === "m") { var d = root.querySelector("#fro-d"); if (d) { d.value = A.d = clean("d", d.value); } } bdErr(""); live(); } });
    root.addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t) return;
      if (t.hasAttribute("data-skip")) return finish();
      if (t.hasAttribute("data-next")) return next();
      if (t.dataset.dead) { A[t.dataset.dead] = !A[t.dataset.dead]; t.classList.toggle("on", A[t.dataset.dead]); live(); }
    });
    root.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName !== "BUTTON") { e.preventDefault(); next(); } else if (e.key === "Escape") finish(); });
    show(0);
  }
  function show(n) {
    step = n; var p = root.querySelector("#fro-p"); p.innerHTML = "<div class=\"fro-step\">" + STEPS[n]() + "</div>";
    [].forEach.call(root.querySelectorAll(".fro-dots b"), function (b, i) { b.classList.toggle("on", i <= n); });
    live(); var f = p.querySelector("input"); if (f) try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
  }
  /* only real dates: day 1 to the month's length, year 1850 to this year (a 4-digit year is checked as it is typed) */
  var NOW = new Date().getFullYear();
  function dim() { var m = MONTHS.indexOf(A.m), y = +A.y; if (m < 0) return 31; if (m === 1) return (y && A.y.length === 4 ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) : true) ? 29 : 28; return [3, 5, 8, 10].indexOf(m) >= 0 ? 30 : 31; }
  function clean(k, v) {
    v = String(v).replace(/\D/g, "");
    if (k === "d") { v = v.slice(0, 2); if (v && (+v > dim() || +v === 0 && v.length === 2)) v = v.slice(0, -1); }
    else { v = v.slice(0, 4); if (v.length === 4 && (+v > NOW || +v < 1850)) v = v.slice(0, 3); }
    return v;
  }
  function bdErr(t) { var e = root.querySelector("#fro-err"); if (e) { e.textContent = t; e.style.display = t ? "block" : "none"; } }
  function validBd() { var y = A.y, d = +A.d; if (y && (y.length !== 4 || +y > NOW || +y < 1850)) return false; if (A.d && (!d || d > dim())) return false; return true; }
  function okBirthday() {
    if (step !== 0) return true;
    var d = +A.d, y = A.y;
    if (y && (y.length !== 4 || +y > NOW || +y < 1850)) { bdErr(T("Please enter a real year, from 1850 to") + " " + NOW + "."); return false; }
    if (A.d && (!d || d > dim())) { bdErr(T("That day doesn't exist in that month.")); return false; }
    return true;
  }
  function next() { if (!okBirthday()) return; if (step < 2) show(step + 1); else finish(); }
  function live() {
    var q = function (id) { return root.querySelector(id); };
    q("#fro-ln").textContent = A.n.trim() || T("Your name"); q("#fro-lb").textContent = bday() ? T("born") + " " + bday() : "";
    var pm = q("#fro-pm"), pf = q("#fro-pf");
    pm.querySelector("b").innerHTML = esc(A.mn.trim() || T("Mother")) + (A.md ? STONE : ""); pm.classList.toggle("empty", !A.mn.trim());
    pf.querySelector("b").innerHTML = esc(A.fn.trim() || T("Father")) + (A.fd ? STONE : ""); pf.classList.toggle("empty", !A.fn.trim());
    var cb = root.querySelector(".fro-btn[data-next]"); if (cb && step === 0) { var bad = !validBd(); cb.disabled = bad; cb.style.opacity = bad ? ".45" : ""; cb.style.cursor = bad ? "not-allowed" : ""; }
    q("#fro-par").classList.toggle("on", step >= 1); q("#fro-stem").classList.toggle("on", step >= 1);
  }

  function finish() {
    mark(); window.__frOnboard.active = false;
    var name = A.n.trim();
    /* signed in: the account takes the name too (sign-up no longer asks for it) */
    if (name && S.user && !S.user.name) { try { fetch("/api/me", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name }) }); } catch (e) {} }
    var mn = A.mn.trim(), fn = A.fn.trim(), b = bday();
    if (name || mn || fn) {
      var cur = F.state, who = cur.people.find(function (p) { return p.id === cur.start; });
      if (who && cur.people.length === 1) {
        var before = F.snapshot();
        if (name) who.n = name;
        if (b) who.b = F.normDate ? F.normDate(b) : b;
        var nid = function () { return "N" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
        var mk = function (role, nm, dead) {
          var np = { id: nid(), n: nm, s: role === "m" ? "F" : "M", sd: who.sd };
          if (dead) np.d = 1; cur.people.push(np); who[role] = np.id; return np.id;
        };
        var f = fn && mk("f", fn, A.fd), m = mn && mk("m", mn, A.md);
        if (f || m) cur.fams.push({ p: [f, m].filter(Boolean), k: [who.id] });
        F.commit(name ? "Started " + name + "'s tree" : "Started your tree", before, true);
      }
    }
    root.classList.add("out"); setTimeout(function () { root.remove(); }, 480);
    var had = !!(name || mn || fn);
    setTimeout(function () { setup(function () { if (had) coach(); }); }, 350);
  }
  /* The groups are found by their buttons' data attributes, not their aria-labels, which are translated. */
  /* Setup box over the tree: UI size first, then colour / theme. The buttons are copies of the ones in Settings, so the
     page's own click handlers (data-uiz, data-theme, data-pal) change the look live and remember it on this device. */
  function setup(done) {
    var src = function (sel) { var e = document.querySelector(sel); return e ? e.cloneNode(true) : null; };
    var sz = src(".uizs"), ap = src("[role=group]:has([data-theme])"), pg = src("[role=group]:has([data-pal^=\"l:\"])"), dk = src("[role=group]:has([data-pal^=\"d:\"])");
    if (REPEAT || !sz || !ap || !pg || !dk) return done();
    var sc = document.createElement("div"); sc.className = "fro-sc"; sc.setAttribute("role", "dialog"); sc.setAttribute("aria-modal", "true"); sc.setAttribute("aria-label", T("A few quick choices"));
    var box = document.createElement("div"); box.className = "fro-sb"; sc.appendChild(box); document.body.appendChild(sc);
    function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
    function page(n) {
      box.innerHTML = ""; box.className = "fro-sb";
      var dots = h("div", "fro-sdots", "<b class=\"on\"></b><b" + (n > 0 ? " class=\"on\"" : "") + "></b><b" + (n > 1 ? " class=\"on\"" : "") + "></b>"); box.appendChild(dots);
      if (n === 0) {
        box.appendChild(h("h2", "", T("Choose your language")));
        box.appendChild(h("p", "", T("This is the language the site shows in. You can change it later in Settings.")));
        if (window.__i18n && window.__i18n.select) { var ls = window.__i18n.select(); ls.id = "fro-lang"; box.appendChild(ls); }
      } else if (n === 1) {
        box.appendChild(h("h2", "", T("How big should things look?")));
        box.appendChild(h("p", "", T("This sizes the menus and panels. The tree keeps its own zoom. You can change it later in Settings.")));
        box.appendChild(sz);
      } else {
        box.appendChild(h("h2", "", T("Pick your colours")));
        box.appendChild(h("p", "", T("Light, dark, or a mix. Tap to try one, the page changes behind this box.")));
        ap.style.marginBottom = "4px"; box.appendChild(ap);
        box.appendChild(h("div", "fro-lbl", T("Page colour"))); box.appendChild(pg);
        box.appendChild(h("div", "fro-lbl", T("Dark colour"))); box.appendChild(dk);
      }
      var go = h("div", "fro-go"), b = h("button", "fro-btn", n > 1 ? T("Done") : T("Next")); b.type = "button"; b.onclick = function () { if (n > 1) end(); else page(n + 1); };
      var sk = h("button", "fro-ghost", T("Skip")); sk.type = "button"; sk.onclick = end; go.appendChild(b); go.appendChild(sk); box.appendChild(go);
      b.focus();
    }
    function end() { sc.classList.add("out"); setTimeout(function () { sc.remove(); done(); }, 300); }
    sc.addEventListener("keydown", function (e) { if (e.key === "Escape") end(); });
    /* the box always opens on 100%, even if this device had another size saved; the person picks from there */
    page(0);
    var d100 = sz.querySelector("[data-uiz=\"1\"]"); if (d100 && d100.getAttribute("aria-pressed") !== "true") d100.click();
  }
  /* Opens the details pane on you (even when it is tucked away), scrolls to "Add a relative" and pulses the Sibling and Spouse buttons until one is used. */
  function showAdd() {
    var id = F.state.start;
    try { F.select(id, true); } catch (x) {}
    try { F.openDrawer(id); F.showPane(); } catch (x) {}
    var live = true, scrolled = false, t0 = Date.now();
    function apply() {
      var box = document.querySelector("#dbody .addrel"); if (!box || box.classList.contains("fro-pulse")) return;
      box.classList.add("fro-pulse");
      [].forEach.call(box.querySelectorAll("button"), function (b) { if (/sibling|spouse/i.test(b.getAttribute("data-role") || "")) b.classList.add("fro-pb"); });
      var hint = document.createElement("div"); hint.className = "fro-ah"; hint.textContent = T("Pick Sibling to add a brother or sister, or Spouse to add a partner."); box.insertBefore(hint, box.querySelector(".ar"));
      if (!scrolled) { scrolled = true; try { box.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (x) { box.scrollIntoView(); } }
    }
    /* the pane can redraw itself just after opening, so the highlight is put back until the person picks one (or 20 seconds pass) */
    var iv = setInterval(function () { if (!live || Date.now() - t0 > 20000) return stop(); apply(); }, 250);
    function stop() {
      live = false; clearInterval(iv);
      [].forEach.call(document.querySelectorAll(".fro-pulse"), function (e) { e.classList.remove("fro-pulse"); });
      [].forEach.call(document.querySelectorAll(".fro-pb"), function (e) { e.classList.remove("fro-pb"); });
      [].forEach.call(document.querySelectorAll(".fro-ah"), function (e) { e.remove(); });
    }
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#dbody .addrel button")) stop(); }, true);
  }
  function coach() {
    var c = document.createElement("div"); c.className = "fro-coach"; c.setAttribute("role", "status");
    c.innerHTML = "<button class=\"x\" type=\"button\" aria-label=\"" + esc(T("Close")) + "\">×</button><b>" + T("Welcome,") + " " + esc(first()) + ". " + T("This is your tree.") + "</b><span>" + T("Add more people from the details pane, or try something first:") + "</span><div class=\"qs\"><button type=\"button\" data-a=\"add\">" + T("Add a sibling or partner") + "</button><button type=\"button\" data-a=\"tour\">" + T("Take the 1-minute tour") + "</button></div>";
    c.addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t) return;
      if (t.dataset.a === "add") showAdd();
      else if (t.dataset.a === "tour" && window.__frTour) window.__frTour.open();
      c.remove();
    });
    document.body.appendChild(c);
    setTimeout(function () { if (c.parentNode) c.remove(); }, 45000);
  }
  build();
})();
