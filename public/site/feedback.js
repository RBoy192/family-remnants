/* Send feedback (loaded by siteTag in src/worker.js on tree pages, and by the /feedback page).
 * One small dialog: pick Idea / Problem / Praise, write a message, optionally leave a reply email, Send.
 * It sends only those fields plus the name of the page you are on (a short word such as "tree") to POST /api/feedback;
 * the Worker adds the site version. Never any tree data, names or links.
 * Opens from: any element with data-fr-feedback (left menu button, Settings > General, footers), window.__frFeedback.open(),
 * and the Ctrl/Cmd+K palette (it reads the left-menu button added here).
 * Also draws the same form straight into #fbMount on the /feedback page (front page and sign-in footers link there).
 */
(function () {
  "use strict";
  if (window.__frFeedback) return;
  var S = window.__SITE || {};
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  var KINDS = [["idea", "Idea"], ["problem", "Problem"], ["praise", "Praise"]];
  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.textContent = [
    ".fbk-scrim{position:fixed;inset:0;z-index:400;background:rgb(10 14 20/.45);display:flex;align-items:center;justify-content:center;padding:16px}",
    ".fbk-box{zoom:var(--uiz,1);width:min(460px,100%);max-height:calc(100vh / var(--uiz,1) - 32px);overflow:auto;background:var(--card,#fff);color:var(--ink,#1f2328);border:1px solid var(--line,#e4e7eb);border-radius:14px;box-shadow:0 24px 70px rgb(10 14 20/.35);padding:22px;font:15px/1.5 Inter,system-ui,sans-serif}",
    ".fbk-in .fbk-box{zoom:1;width:100%;max-height:none;box-shadow:none;border-radius:8px}",
    ".fbk-box h2{margin:0 0 4px;font:600 21px/1.25 'Source Serif 4',Georgia,serif}",
    ".fbk-box p{margin:0 0 14px;color:var(--muted,var(--mute,#5b636e));font-size:14px}",
    ".fbk-chips{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px;padding:0;border:0}",
    ".fbk-chips label{position:relative}.fbk-chips input{position:absolute;opacity:0;inset:0;cursor:pointer}",
    ".fbk-chips span{display:inline-flex;align-items:center;height:36px;padding:0 14px;border:1px solid var(--line,#e4e7eb);border-radius:999px;background:var(--panel,var(--field,#fff));font-weight:600;font-size:14px;cursor:pointer}",
    ".fbk-chips input:checked+span{background:var(--fern,#2f5a46);border-color:var(--fern,#2f5a46);color:var(--fernink,var(--fern-ink,#fff))}",
    ".fbk-chips input:focus-visible+span{outline:2px solid var(--fern,#2f5a46);outline-offset:2px}",
    ".fbk-box label.fbk-l{display:block;margin:0 0 12px;font-weight:600;font-size:13.5px}",
    ".fbk-box textarea,.fbk-box input[type=email]{display:block;width:100%;margin-top:5px;padding:10px 12px;border:1px solid var(--line,#e4e7eb);border-radius:8px;background:var(--panel,var(--field,#fff));color:var(--ink,#1f2328);font:400 15px/1.45 Inter,system-ui,sans-serif;box-sizing:border-box}",
    ".fbk-box textarea{min-height:120px;resize:vertical}",
    ".fbk-box small{display:block;margin-top:4px;color:var(--muted,var(--mute,#5b636e));font-weight:400;font-size:12.5px}",
    ".fbk-hp{position:absolute!important;inset-inline-start:-9999px!important;width:1px;height:1px;overflow:hidden}",
    ".fbk-note{font-size:12.5px!important;margin:0 0 14px!important}",
    ".fbk-err{min-height:18px;margin:0 0 8px!important;color:var(--err,#b3261e)!important;font-size:13.5px!important}",
    ".fbk-acts{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}",
    ".fbk-acts button,.fbk-acts a{display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 18px;border-radius:8px;border:1px solid var(--line,#e4e7eb);background:var(--card,#fff);color:var(--ink,#1f2328);font:600 14px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:none}",
    ".fbk-acts .pri{background:var(--fern,#2f5a46);border-color:var(--fern,#2f5a46);color:var(--fernink,var(--fern-ink,#fff))}",
    ".fbk-acts button:disabled{opacity:.55;cursor:default}",
    ".fbk-thanks{text-align:center;padding:8px 0}"
  ].join("\n");
  document.head.appendChild(css);

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "text") e.textContent = attrs[k]; else if (k === "onclick") e.onclick = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { e.appendChild(c); });
    return e;
  }
  function pageName() {
    var F = window.__fr;
    if (F && F.ui && typeof F.ui.page === "string" && F.ui.page) return F.ui.page;
    var q = /[?&]from=([A-Za-z0-9_-]{1,30})/.exec(location.search);
    if (q) return q[1];
    var p = location.pathname.split("/")[1] || "home";
    return /^[a-z-]{1,24}$/.test(p) && !/^(t|s|i|claim|reset)$/.test(p) ? p : "site";
  }

  /* the form; onDone() closes the dialog (or goes home on the /feedback page) */
  function buildForm(onDone, doneLabel) {
    var opened = Date.now(), kind = "idea", uid = "fbk" + Math.random().toString(36).slice(2, 7);
    var chips = el("fieldset", { "class": "fbk-chips" }, [el("legend", { "class": "fbk-hp", text: T("What kind of feedback is it?") })]);
    KINDS.forEach(function (k) {
      var r = el("input", { type: "radio", name: uid, value: k[0] });
      if (k[0] === kind) r.checked = true;
      r.onchange = function () { kind = k[0]; };
      chips.appendChild(el("label", {}, [r, el("span", { text: T(k[1]) })]));
    });
    var msg = el("textarea", { maxlength: "2000", required: "required", placeholder: T("What would make Family Remnants better?") });
    var em = el("input", { type: "email", autocomplete: "email", maxlength: "200", placeholder: "name@example.com" });
    var hp = el("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
    var err = el("p", { "class": "fbk-err", role: "alert" });
    var send = el("button", { type: "submit", "class": "pri", text: T("Send") });
    var cancel = el("button", { type: "button", text: T("Cancel"), onclick: function () { onDone(false); } });
    var form = el("form", { novalidate: "novalidate" }, [
      el("h2", { text: T("Send feedback") }),
      el("p", { text: T("Tell us what to improve. A real person reads every message.") }),
      chips,
      el("label", { "class": "fbk-l" }, [document.createTextNode(T("Your message")), msg]),
      el("label", { "class": "fbk-l" }, [document.createTextNode(T("Reply email (optional)")), em, el("small", { text: T("Only if you would like an answer.") })]),
      el("div", { "class": "fbk-hp" }, [hp]),
      el("p", { "class": "fbk-note", text: T("Only your message, the page you are on and the app version are sent. Nothing from your tree.") }),
      err,
      el("div", { "class": "fbk-acts" }, [cancel, send])
    ]);
    form.onsubmit = function (e) {
      e.preventDefault(); err.textContent = "";
      if (msg.value.trim().length < 3) { err.textContent = T("Write a few words first."); msg.focus(); return; }
      send.disabled = true;
      fetch("/api/feedback", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: kind, message: msg.value, email: em.value, page: pageName(), website: hp.value, t: Date.now() - opened }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok) { err.textContent = T(x.j.error || "Something went wrong. Try again."); send.disabled = false; return; }
          form.replaceWith(el("div", { "class": "fbk-thanks" }, [
            el("h2", { text: T("Thank you") }),
            el("p", { text: T("Your feedback was sent.") }),
            el("div", { "class": "fbk-acts", style: "justify-content:center" }, [el("button", { type: "button", "class": "pri", text: T(doneLabel || "Close"), onclick: function () { onDone(true); } })])
          ]));
        }, function () { err.textContent = T("Could not send. Check your connection and try again."); send.disabled = false; });
    };
    form._focus = function () { msg.focus(); };
    return form;
  }

  var scrim = null, from = null;
  function close() {
    if (!scrim) return;
    scrim.remove(); scrim = null; document.removeEventListener("keydown", onKey, true);
    if (from && from.focus) { try { from.focus(); } catch (e) {} }
  }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab" && scrim) {
      var f = scrim.querySelectorAll("button:not(:disabled),input:not([tabindex='-1']),textarea,a[href]");
      if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }
  function open() {
    if (scrim) return;
    from = document.activeElement;
    var form = buildForm(function () { close(); });
    var box = el("div", { "class": "fbk-box", role: "dialog", "aria-modal": "true", "aria-label": T("Send feedback") }, [form]);
    scrim = el("div", { "class": "fbk-scrim" }, [box]);
    scrim.addEventListener("mousedown", function (e) { if (e.target === scrim) close(); });
    document.body.appendChild(scrim);
    document.addEventListener("keydown", onKey, true);
    form._focus();
  }
  window.__frFeedback = { open: open };

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-fr-feedback]") : null;
    if (!t || S.offline) return;
    e.preventDefault();
    open();
  });

  /* the /feedback page: the same form, drawn in place */
  var mount = document.getElementById("fbMount");
  if (mount) {
    mount.classList.add("fbk-in");
    var form = buildForm(function (sent) { location.href = sent ? "/" : (document.referrer && new URL(document.referrer).origin === location.origin ? document.referrer : "/"); }, "Back to the site");
    mount.appendChild(el("div", { "class": "fbk-box" }, [form]));
    return;
  }

  /* the left-menu button (tree pages): in the account menu when signed in, else right under Settings */
  if (S.offline || !document.getElementById("view")) return;
  var tries = 0;
  function place() {
    if (document.getElementById("fbB")) return true;
    var acct = document.getElementById("acctD"), setB = document.getElementById("setB");
    if (!acct && !setB) return false;
    var b = el("button", { "class": "nav", id: "fbB", type: "button", "data-fr-feedback": "1" });
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
    b.appendChild(document.createTextNode(T("Send feedback")));
    var out = document.getElementById("outB");
    if (acct) { if (out && out.parentNode === acct) acct.insertBefore(b, out); else acct.appendChild(b); }
    else setB.parentNode.insertBefore(b, setB.nextSibling);
    return true;
  }
  var iv = setInterval(function () { if (place() || ++tries > 40) clearInterval(iv); }, 250);
  window.addEventListener("fr-late", place);
})();
