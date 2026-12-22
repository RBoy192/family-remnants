// "Log in to sync" for the desktop program and the Android app (loaded after the page's own add-ons).
// Logged out, the app is fully offline. Logged in, the tree on this device and the same tree on familyremnants.com
// keep each other up to date in both directions: app-offline.js points the page's normal saving, live updates and
// merging at the website, and this file is only the sign-in, the choice of tree, and the way out again.
(function () {
  var SERVER = (function () { try { return localStorage.getItem("fr-app-server") || "https://familyremnants.com"; } catch (e) { return "https://familyremnants.com"; } })();
  var LINK_KEY = "fr-app-link", TREE_KEY = "fr-app-tree";
  var S = window.__SITE || {}, link = window.__frLink || null;
  // Accounts signed in on this device (each with its own token, from its own full log-in, 2 Factor Authentication code included).
  // The device keeps one local tree at a time, so switching account means choosing a tree of that account again.
  var ACC_KEY = "fr-app-accounts";
  function accounts() { try { var a = JSON.parse(localStorage.getItem(ACC_KEY) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return x && x.token && x.email; }) : []; } catch (e) { return []; } }
  function saveAccounts(a) { putLocal(ACC_KEY, JSON.stringify(a.slice(0, 5))); }
  function remember(acc) {
    if (!acc || !acc.token || !acc.email) return;
    var a = accounts().filter(function (x) { return x.email.toLowerCase() !== String(acc.email).toLowerCase(); });
    a.unshift({ token: acc.token, email: acc.email, name: acc.name || "" }); saveAccounts(a);
  }
  function forget(email) { saveAccounts(accounts().filter(function (x) { return x.email !== email; })); }
  var DRAFTS = ["family-remnants-blank-draft-v1", "family-archive-draft-v1"];

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") el.textContent = attrs[k]; else if (k === "html") el.innerHTML = attrs[k]; else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]); else el.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function state() { return window.__tree && window.__tree.state; }
  function hasWork() {
    var st = state();
    return !!(st && ((st.people || []).length > 1 || (st.fams || []).length || (st.people && st.people[0] && st.people[0].n && st.people[0].n !== "Your name")));
  }
  async function call(path, opts, token) {
    opts = opts || {};
    var headers = { "content-type": "application/json" };
    if (token) headers.authorization = "Bearer " + token;
    var r;
    try { r = await fetch(SERVER + path, { method: opts.method || "GET", headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: "omit", cache: "no-store" }); }
    catch (e) { throw Object.assign(new Error("offline"), { offline: true }); }
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw Object.assign(new Error(j.error || "http_" + r.status), { j: j, status: r.status });
    return j;
  }
  // writing a draft straight into localStorage by property, so the page's own sync hook (which watches setItem) doesn't see it
  function putLocal(k, v) { localStorage[k] = v; }
  function dropLocal(k) { delete localStorage[k]; }

  // ---- the dialog ----
  var modal, box, bodyEl, pillSync = function () {};
  function open(render) {
    if (!modal) {
      bodyEl = h("div");
      box = h("div", { class: "fr-box", role: "dialog", "aria-modal": "true", "aria-label": "Sync with familyremnants.com" }, [
        h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }), bodyEl]);
      modal = h("div", { class: "fr-modal fr-sw", onclick: function (e) { if (e.target === modal) close(); } }, [box]);
      document.body.appendChild(modal);
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal.classList.contains("open")) close(); });
    }
    bodyEl.textContent = ""; render(bodyEl);
    modal.classList.add("open"); pillSync();
  }
  function close() { if (modal) modal.classList.remove("open"); pillSync(); }
  var field = function (label, type, id, extra) {
    return h("label", { style: "display:block;margin:0 0 12px;font-size:13px;color:var(--mute)" }, [label,
      h("input", Object.assign({ type: type, id: id, style: "display:block;width:100%;height:40px;margin-top:4px;border:1px solid var(--line);border-radius:8px;padding:0 10px;background:var(--bg);color:var(--ink);font:14px Inter,system-ui,sans-serif" }, extra || {}))]);
  };
  function err(el) { return h("p", { class: "fr-note", style: "color:#b3261e;min-height:18px;margin:6px 0 0;font-size:13px" }); }

  function loginView(root, why, adding, prefill) {
    var e = err(), two = false;
    var email = field("Email", "email", "fsEmail", { autocomplete: "username", value: prefill || (adding ? "" : (link && link.email) || "") });
    var pass = field("Password", "password", "fsPass", { autocomplete: "current-password" });
    var code = field("Code from your authenticator app", "text", "fsCode", { inputmode: "numeric", autocomplete: "one-time-code" }); code.style.display = "none";
    var go = h("button", { type: "button", class: "btn pri", text: "Log in", style: "height:38px;padding:0 18px" });
    async function submit() {
      e.textContent = ""; go.disabled = true; go.textContent = "Logging in…";
      try {
        var res = await call("/api/app/login", { method: "POST", body: { email: email.querySelector("input").value, password: pass.querySelector("input").value, code: two ? code.querySelector("input").value : undefined } });
        if (res.two) { two = true; code.style.display = ""; code.querySelector("input").focus(); e.textContent = "Enter the 6-digit code from your authenticator app."; return; }
        remember(res);
        if (link && !adding && String(res.email).toLowerCase() === String(link.email).toLowerCase()) { // signed in before: just a fresh token for the same tree
          putLocal(LINK_KEY, JSON.stringify(Object.assign({}, link, { token: res.token, email: res.email, name: res.name || link.name })));
          location.reload(); return;
        }
        await chooseView(root, res);
      } catch (x) {
        if (x.j && x.j.two) { two = true; code.style.display = ""; }
        e.textContent = x.offline ? "No internet connection. You can log in when you're back online; the tree keeps working meanwhile." : (x.j && x.j.error) || "That didn't work. Try again.";
      } finally { go.disabled = false; go.textContent = "Log in"; }
    }
    go.addEventListener("click", submit);
    root.addEventListener("keydown", function (ev) { if (ev.key === "Enter") submit(); });
    root.textContent = "";
    root.appendChild(h("h2", { text: why || "Log in to sync" }));
    root.appendChild(h("p", { class: "fr-intro", text: "Use your familyremnants.com account. Your tree stays on this device and keeps working with no internet. When you're online, changes made here and on the website reach each other automatically." }));
    root.appendChild(email); root.appendChild(pass); root.appendChild(code);
    root.appendChild(h("div", { class: "fr-acts" }, [go, adding ? h("button", { type: "button", class: "btn ghost", text: "Cancel", onclick: function () { statusView(root); } }) : h("a", { class: "btn ghost", href: SERVER + "/signup", text: "Create an account" })]));
    root.appendChild(e);
    // accounts already signed in on this device (after a log out): one tap to pick one again
    if (!adding && !link && accounts().length) {
      root.appendChild(h("h3", { text: "Or use an account already on this device", style: "margin:18px 0 6px;font:600 14px Inter,system-ui,sans-serif;color:var(--ink)" }));
      root.appendChild(accountRows(root, accounts(), e));
    }
  }
  // rows of accounts: tap one to switch to it (a tree of that account is chosen next), ✕ signs it out of this device
  function accountRows(root, list, note) {
    var box = h("div", { style: "display:flex;flex-direction:column;gap:6px" });
    list.forEach(function (a) {
      var nm = a.name || a.email.split("@")[0];
      var go = h("button", { type: "button", style: "flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;text-align:left;cursor:pointer", onclick: async function () {
        go.disabled = true; note.textContent = "";
        try { await call("/api/app/trees", {}, a.token); await chooseView(root, a, true); }
        catch (x) {
          if (x.offline) { note.textContent = "No internet connection."; go.disabled = false; return; }
          forget(a.email); loginView(root, "Log in to " + a.email + " again", true, a.email);
        }
      } }, [
        h("span", { "aria-hidden": "true", text: nm.charAt(0).toUpperCase(), style: "flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--fern);color:var(--fernink);font:600 13px Inter,system-ui,sans-serif" }),
        h("span", { style: "min-width:0;display:flex;flex-direction:column;line-height:1.3;overflow:hidden" }, [h("b", { text: nm, style: "font-size:14px;font-weight:600" }), h("small", { text: a.email, style: "color:var(--mute);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" })])]);
      var x = h("button", { type: "button", "aria-label": "Sign " + a.email + " out of this device", title: "Sign out of this device", text: "✕", style: "flex:none;width:36px;height:36px;border:0;border-radius:8px;background:none;color:var(--mute);cursor:pointer", onclick: async function () {
        x.disabled = true; try { await call("/api/app/logout", { method: "POST", body: {} }, a.token); } catch (e) {}
        forget(a.email); row.remove();
      } });
      var row = h("div", { style: "display:flex;align-items:center;gap:4px" }, [go, x]);
      box.appendChild(row);
    });
    return box;
  }

  // A tree with a passphrase lock: type the passphrase (checked by the website for this sign-in), then carry on.
  // Resolves once the website has opened the tree for this sign-in; rejects if the person backs out.
  function askPass(root, token, id) {
    return new Promise(function (resolve, reject) {
      var e = err(), inp = field("Passphrase", "password", "fsPass", { autocomplete: "off", spellcheck: "false" });
      var go = h("button", { type: "button", class: "btn pri", text: "Open the tree", style: "height:38px;padding:0 18px" });
      var back = h("button", { type: "button", class: "btn ghost", text: "Cancel", onclick: function () { reject(new Error("cancelled")); } });
      var pad = h("div"), kind = "passphrase", padApi = null;
      async function send(secret) {
        e.textContent = ""; go.disabled = true;
        try { await call("/t/" + id + "/api/unlock", { method: "POST", body: { passphrase: secret } }, token); resolve(); }
        catch (x) { e.textContent = x.offline ? "No internet connection." : (x.message || "That didn't work."); go.disabled = false; if (padApi) padApi.reset(); }
      }
      function submit() { send(inp.querySelector("input").value); }
      go.addEventListener("click", submit);
      inp.querySelector("input").addEventListener("keydown", function (ev) { if (ev.key === "Enter") submit(); });
      function draw() {
        root.textContent = "";
        root.appendChild(h("h2", { text: "This tree is locked" }));
        root.appendChild(h("p", { class: "fr-intro", text: (kind === "pattern" ? "Draw its pattern" : kind === "pin" ? "Enter its passcode" : "Type its passphrase") + " to open it. If you've forgotten it, turn the lock off on familyremnants.com with your account password." }));
        if (kind === "passphrase" || !window.FrLock) { root.appendChild(inp); root.appendChild(e); root.appendChild(h("div", { class: "fr-acts" }, [go, back])); setTimeout(function () { inp.querySelector("input").focus(); }, 30); }
        else { root.appendChild(pad); root.appendChild(e); root.appendChild(h("div", { class: "fr-acts" }, [back])); padApi = FrLock.mount(pad, kind, send, { hint: kind === "pin" ? "Enter the passcode, then press ✓." : "Draw the pattern." }); }
      }
      draw();
      // which kind of lock is it? (the list of trees says; until it answers the passphrase box shows)
      call("/api/app/trees", {}, token).then(function (r) {
        var t = ((r && r.trees) || []).filter(function (x) { return x.id === id; })[0];
        if (t && (t.lock === "pin" || t.lock === "pattern")) { kind = t.lock; draw(); }
      }, function () {});
    });
  }
  // later on, the website says the tree is locked again (12 hours passed, or Lock now was pressed elsewhere)
  var askingLock = false;
  window.addEventListener("fr-app-tree-locked", function () {
    if (!link || askingLock) return;
    askingLock = true;
    open(function (root) {
      askPass(root, link.token, link.treeId).then(function () { askingLock = false; location.reload(); }, function () { askingLock = false; close(); });
    });
  });

  async function chooseView(root, auth, auto) {
    remember(auth);
    // switching account: build the tree choice out of sight and only show it if something needs the person
    // (a locked tree, no trees yet, or an error); otherwise the page just reloads into the main tree
    var real = root, shown = !auto;
    function reveal() { if (!shown) { shown = true; real.textContent = ""; real.appendChild(root); } }
    if (auto) {
      real.textContent = "";
      real.appendChild(h("p", { class: "fr-intro", text: "Switching to " + (auth.name || auth.email) + "…", style: "text-align:center;margin:28px 0" }));
      root = h("div");
    }
    var trees = [];
    try { trees = (await call("/api/app/trees", {}, auth.token)).trees || []; } catch (x) {}
    var work = hasWork(), pick = work && !trees.length ? "new" : (trees[0] ? trees[0].id : "new");
    var e = err();
    root.textContent = "";
    root.appendChild(h("h2", { text: "Which tree should sync?" }));
    root.appendChild(h("p", { class: "fr-intro", text: "Signed in as " + auth.email + "." }));
    var list = h("div", { style: "display:flex;flex-direction:column;gap:8px;margin:0 0 14px" });
    function row(id, title, sub) {
      // plain rows: the page's generic `.fr-card input` style would stretch a radio button to the full width
      var inp = h("input", { type: "radio", name: "fsTree", value: id, style: "flex:none;width:18px;height:18px;min-width:0;margin:2px 0 0;padding:0;accent-color:var(--fern)" }); if (id === pick) inp.checked = true;
      inp.addEventListener("change", function () { pick = id; });
      list.appendChild(h("label", { style: "display:flex;align-items:flex-start;gap:12px;box-sizing:border-box;width:100%;padding:11px 14px;border:1px solid var(--line);border-radius:12px;background:var(--card);cursor:pointer" }, [inp,
        h("span", { style: "display:block;flex:1;min-width:0;overflow-wrap:anywhere" }, [
          h("b", { text: title, style: "display:block;font-size:14.5px;font-weight:600;color:var(--ink)" }),
          h("span", { text: sub, style: "display:block;margin-top:2px;font-size:12.5px;line-height:1.4;color:var(--mute)" })])]));
    }
    trees.forEach(function (t) { row(t.id, (t.locked ? "🔒 " : "") + t.title, t.people + " people on the website" + (t.locked ? ". Locked: asks for its " + (t.lock === "pin" ? "passcode" : t.lock === "pattern" ? "pattern" : "passphrase") : "")); });
    row("new", "Put this device's tree online as a new tree", work ? "Everything you've entered here is copied to your account." : "Starts an empty tree in your account.");
    root.appendChild(list);
    if (work) root.appendChild(h("p", { class: "fr-intro", text: "If you pick a tree already on the website, this device's current tree is set aside first (kept as a backup on this device) and replaced by that tree." }));
    var go = h("button", { type: "button", class: "btn pri", text: "Start syncing", style: "height:38px;padding:0 18px" });
    go.addEventListener("click", async function () {
      e.textContent = ""; go.disabled = true; go.textContent = "Syncing…";
      try {
        var id = pick, title = "";
        if (id === "new") {
          var made = await call("/api/trees", { method: "POST", body: { data: state() } }, auth.token);
          id = String(made.url || "").split("/")[2]; if (!id) throw new Error("create");
        } else if (work) {
          putLocal("fr-app-backup", JSON.stringify({ at: new Date().toISOString(), data: state() }));
        }
        var cur;
        try { cur = await call("/t/" + id + "/api/latest?v=0", {}, auth.token); }
        catch (x) {
          if (!(x.j && x.j.error === "tree_locked")) throw x;
          reveal(); await askPass(root, auth.token, id); // locked tree: the passphrase first, then the same request again
          cur = await call("/t/" + id + "/api/latest?v=0", {}, auth.token);
        }
        if (!cur.data || !cur.version) throw new Error("load");
        for (var i = 0; i < trees.length; i++) if (trees[i].id === id) title = trees[i].title;
        DRAFTS.forEach(dropLocal);
        putLocal(TREE_KEY, JSON.stringify({ id: id, version: cur.version, text: typeof cur.data === "string" ? cur.data : JSON.stringify(cur.data) }));
        putLocal(LINK_KEY, JSON.stringify({ token: auth.token, email: auth.email, name: auth.name || "", treeId: id, title: title }));
        location.reload();
      } catch (x) {
        reveal();
        if (x.message === "cancelled") { chooseView(root, auth); return; }
        e.textContent = x.offline ? "No internet connection." : "That didn't work (" + ((x.j && x.j.error) || x.message) + "). Try again.";
        go.disabled = false; go.textContent = "Start syncing";
      }
    });
    root.appendChild(h("div", { class: "fr-acts" }, [go]));
    root.appendChild(e);
    // switching account: straight into that account's default (newest) tree, no question
    if (auto && trees.length) go.click(); else reveal();
  }

  // log out of the current account; the tree stays on this device as an ordinary offline tree
  async function logOut() {
    var st = state();
    try { await call("/api/app/logout", { method: "POST", body: {} }, link.token); } catch (x) {}
    forget(link.email); // the other accounts stay on this device
    if (st) putLocal("fr-app-keep", JSON.stringify({ data: st }));
    putLocal(DRAFTS[0], JSON.stringify({ base: S.starterHash, data: st, dirty: 1 }));
    dropLocal(LINK_KEY); dropLocal(TREE_KEY);
    location.reload();
  }

  function statusView(root) {
    root.textContent = "";
    root.appendChild(h("h2", { text: "Synced with familyremnants.com" }));
    root.appendChild(h("p", { class: "fr-intro", text: "Signed in as " + link.email + (link.title ? ", tree “" + link.title + "”" : "") + ". Changes made here reach the website within seconds, and changes made on the website or another device appear here. With no internet, edits wait on this device and sync when you're back online." }));
    remember({ token: link.token, email: link.email, name: link.name });
    var others = accounts().filter(function (a) { return a.email.toLowerCase() !== String(link.email).toLowerCase(); });
    var note = err();
    if (others.length) {
      root.appendChild(h("h3", { text: "Other accounts on this device", style: "margin:14px 0 6px;font:600 14px Inter,system-ui,sans-serif;color:var(--ink)" }));
      root.appendChild(accountRows(root, others, note));
      root.appendChild(h("p", { class: "fr-intro", style: "margin:8px 0 0;font-size:12.5px", text: "This device keeps one tree at a time. Switching opens that account's main tree. The tree you are leaving is safe on the website, and anything not yet synced is set aside as a backup on this device." }));
    }
    if (accounts().length < 5) root.appendChild(h("div", { class: "fr-acts", style: "margin-top:10px" }, [h("button", { type: "button", class: "btn", text: "Add another account", onclick: function () { loginView(root, "Add another account", true); } })]));
    root.appendChild(h("div", { class: "fr-acts", style: "margin-top:10px" }, [h("button", { type: "button", class: "btn", text: "Start a new tree", onclick: function () { newTreeView(root); } })]));
    root.appendChild(note);
    var out = h("button", { type: "button", class: "btn", text: "Log out and keep working offline" });
    out.addEventListener("click", function () { out.disabled = true; logOut(); });
    root.appendChild(h("div", { class: "fr-acts" }, [out]));
  }

  // a brand-new empty tree in the same account; it opens on the first-run intro (name, mother, father, language, size, colours)
  function newTreeView(root) {
    var e = err();
    var yes = h("button", { type: "button", class: "btn pri", text: "Start a new tree" });
    yes.addEventListener("click", async function () {
      yes.disabled = true; yes.textContent = "Starting…"; e.textContent = "";
      try {
        var made = await call("/api/trees", { method: "POST", body: {} }, link.token);
        var nid = String(made.url || "").split("/")[2]; if (!nid) throw new Error("create");
        var cur = await call("/t/" + nid + "/api/latest?v=0", {}, link.token);
        if (!cur.data || !cur.version) throw new Error("load");
        putLocal("fr-app-backup", JSON.stringify({ at: new Date().toISOString(), data: state() }));
        DRAFTS.forEach(dropLocal);
        putLocal(TREE_KEY, JSON.stringify({ id: nid, version: cur.version, text: typeof cur.data === "string" ? cur.data : JSON.stringify(cur.data) }));
        putLocal(LINK_KEY, JSON.stringify({ token: link.token, email: link.email, name: link.name || "", treeId: nid, title: "" }));
        location.reload();
      } catch (x) {
        e.textContent = x.offline ? "No internet connection. Starting a new tree needs to be online." : "That didn't work (" + ((x.j && x.j.error) || x.message) + "). Try again.";
        yes.disabled = false; yes.textContent = "Start a new tree";
      }
    });
    root.textContent = "";
    root.appendChild(h("h2", { text: "Start a new tree?" }));
    root.appendChild(h("p", { class: "fr-intro", text: "A new, empty tree in " + link.email + ". This device keeps one tree at a time, so it switches to the new one. The tree you leave is safe on the website, and anything not yet synced is set aside as a backup on this device." }));
    root.appendChild(h("div", { class: "fr-acts" }, [yes, h("button", { type: "button", class: "btn ghost", text: "Cancel", onclick: close })]));
    root.appendChild(e);
  }
  function openNewTree() { open(function (root) { newTreeView(root); }); }

  function openFromMenu() {
    open(function (root) { if (link) statusView(root); else loginView(root); });
  }

  // ---- the menu entry (the account menu is built by share.js after the page loads) ----
  var ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/></svg>';
  var LOGOUT_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>';
  // other accounts in the side menu: a Switch button and ✕ beside each, and "Add another account"
  function switchConfirm(a) {
    var nm = a.name || a.email.split("@")[0];
    open(function (root) {
      var e = err();
      var yes = h("button", { type: "button", class: "btn pri", text: "Switch to this account" });
      yes.addEventListener("click", async function () {
        yes.disabled = true; yes.textContent = "Switching…"; e.textContent = "";
        try { await call("/api/app/trees", {}, a.token); await chooseView(root, a, true); }
        catch (x) {
          if (x.offline) { e.textContent = "No internet connection. Switching needs to be online."; yes.disabled = false; yes.textContent = "Switch to this account"; return; }
          forget(a.email); renderMenuAccounts(); loginView(root, "Log in to " + a.email + " again", true, a.email);
        }
      });
      root.textContent = "";
      root.appendChild(h("div", { class: "fr-swav", "aria-hidden": "true", text: nm.charAt(0).toUpperCase() }));
      root.appendChild(h("h2", { text: "Switch to " + nm + "?", style: "text-align:center" }));
      root.appendChild(h("p", { class: "fr-intro", style: "text-align:center", text: a.email }));
      root.appendChild(h("p", { class: "fr-intro", style: "text-align:center", text: "This device keeps one tree at a time, so it opens this account's main tree. The tree you leave is safe on the website, and anything not yet synced is set aside as a backup on this device." }));
      root.appendChild(h("div", { class: "fr-acts", style: "justify-content:center" }, [yes, h("button", { type: "button", class: "btn ghost", text: "Cancel", onclick: close })]));
      root.appendChild(e);
    });
  }
  function renderMenuAccounts() {
    var box = document.getElementById("frAppAccs"); if (!box) return;
    box.textContent = "";
    var cur = link ? String(link.email).toLowerCase() : "";
    accounts().filter(function (a) { return a.email.toLowerCase() !== cur; }).forEach(function (a) {
      var nm = a.name || a.email.split("@")[0];
      var row = h("div", { class: "fr-acc" });
      row.appendChild(h("div", { class: "fr-accgo", title: a.email }, [
        h("span", { class: "fr-av alt", "aria-hidden": "true", text: nm.charAt(0).toUpperCase() }),
        h("span", { class: "fr-accn" }, [h("b", { text: nm }), h("small", { text: a.email })])]));
      row.appendChild(h("button", { type: "button", class: "fr-accsw", text: "Switch", title: "Switch to this account", onclick: function () { switchConfirm(a); } }));
      var x = h("button", { type: "button", class: "fr-accx", title: "Sign " + a.email + " out of this device", "aria-label": "Sign " + a.email + " out of this device", text: "✕", onclick: async function () {
        x.disabled = true; try { await call("/api/app/logout", { method: "POST", body: {} }, a.token); } catch (e) {}
        forget(a.email); renderMenuAccounts();
      } });
      row.appendChild(x); box.appendChild(row);
    });
    if (link) {
      var nt = h("button", { class: "nav", id: "newTreeB", type: "button", onclick: openNewTree });
      nt.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
      nt.appendChild(document.createTextNode("New tree")); box.appendChild(nt);
    }
    if (link && accounts().length < 5) {
      var add = h("button", { class: "nav", id: "addAcctB", type: "button", onclick: function () { open(function (root) { loginView(root, "Add another account", true); }); } });
      add.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M18 7v6M15 10h6"/></svg>';
      add.appendChild(document.createTextNode("Add another account")); box.appendChild(add);
    }
  }
  function place() {
    var acct = document.getElementById("acctD");
    if (!acct || document.getElementById("syncB")) return !!document.getElementById("syncB");
    var b = h("button", { class: "nav", id: "syncB", type: "button", onclick: function () { if (link) { b.disabled = true; logOut(); } else openFromMenu(); } });
    b.innerHTML = link ? LOGOUT_ICON : ICON; b.appendChild(document.createTextNode(link ? "Log out" : "Log in to sync"));
    var set = document.getElementById("setB");
    if (set && set.parentNode === acct) acct.insertBefore(b, set.nextSibling); else acct.appendChild(b);
    if (link) remember({ token: link.token, email: link.email, name: link.name });
    var accs = h("div", { class: "fr-accs", id: "frAppAccs" }); acct.insertBefore(accs, b.nextSibling); renderMenuAccounts();
    // the name at the bottom of the side menu says what this device is doing
    var nm = acct.querySelector(".fr-uname"); if (nm && !link) nm.textContent = "This device (offline)";
    if (window.__frPlaceNoti) window.__frPlaceNoti(acct, b);
    return true;
  }
  function start() {
    if (!place()) {
      var mo = new MutationObserver(function () { if (place()) mo.disconnect(); });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    if (location.search.indexOf("sync=1") >= 0) openFromMenu();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();


  // ---- "Update available" ----
  // The site keeps a small file (public/app-version.json, written by the build) with the newest build number.
  // The repository is private, so the app asks familyremnants.com, not GitHub. Tapping the button opens the download page.
  var MY_BUILD = Number(S.build) || 0, update = null;
  // ---- "Update available": download and install the new version from inside the app (no web page) ----
  function platform() {
    var C = window.Capacitor, T = window.__TAURI__;
    if (C && C.isNativePlatform && C.isNativePlatform()) return "android";
    if (T && T.core) return /Windows/i.test(navigator.userAgent) ? "windows" : /Mac/i.test(navigator.userAgent) ? "mac" : "";
    return "";
  }
  var mb = function (n) { return (n / 1048576).toFixed(1) + " MB"; };
  // One update session at a time. Closing the popup never cancels a download: the running view is kept and shown again
  // when the popup is reopened, and a small bar at the bottom of the screen shows the progress meanwhile.
  var upd = null, pill = null;
  pillSync = function () {
    var show = upd && upd.busy && upd.busy() && !(modal && modal.classList.contains("open"));
    if (!show) { if (pill) pill.style.display = "none"; return; }
    if (!pill) {
      pill = h("button", { type: "button", id: "updPill", "aria-label": "Show update progress", style: "position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:99998;display:flex;flex-direction:column;gap:6px;width:min(320px,calc(100vw - 24px));box-sizing:border-box;padding:10px 14px;border:0;border-radius:12px;background:#1f2a24;color:#fff;text-align:left;cursor:pointer;font:500 13px Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.35)", onclick: function () { openUpdate(); } }, [
        h("span", { id: "updPillT", style: "white-space:nowrap;overflow:hidden;text-overflow:ellipsis" }),
        h("span", { style: "display:block;height:6px;border-radius:4px;background:rgba(255,255,255,.25);overflow:hidden" }, [h("span", { id: "updPillB", style: "display:block;height:100%;width:0;background:#fff;transition:width .15s" })])]);
      document.body.appendChild(pill);
    }
    pill.style.display = "flex";
    document.getElementById("updPillT").textContent = upd.text || "Updating…";
    document.getElementById("updPillB").style.width = (upd.pct || 0) + "%";
  };
  function updateView(root) {
    if (upd && upd.busy()) { root.appendChild(upd.wrap); return; }
    var outer = root; root = h("div"); outer.appendChild(root);
    upd = { wrap: root, text: "", pct: 0, busy: function () { return false; } };
    var kind = platform();
    var C = window.Capacitor, T = window.__TAURI__;
    var note = {
      mac: "The installer opens when the download finishes. Drag Family Remnants onto Applications, then open it again.",
      android: "When the download finishes, Android asks you to confirm the install. That one tap can't be skipped for apps installed outside the Play Store. Your tree stays on this phone." }[kind] || "";
    var bar = h("div", { style: "height:10px;border-radius:6px;background:var(--line);overflow:hidden;margin:14px 0 6px;display:none" }, [h("div", { style: "height:100%;width:0;background:var(--fern);transition:width .15s" })]);
    var status = h("p", { class: "fr-note", style: "min-height:20px;margin:6px 0 0;font-size:13px", "aria-live": "polite" });
    var go = h("button", { type: "button", class: "btn", text: "Download and install" });
    var later = h("button", { type: "button", class: "btn ghost", text: "Later", onclick: close });
    var mySess = upd;
    var extra = h("div");
    function say(t, bad) { status.textContent = t; status.style.color = bad ? "#b3261e" : ""; mySess.text = t; pillSync(); }
    function progress(done, total) {
      bar.style.display = "block";
      bar.firstChild.style.width = (total ? Math.min(100, done / total * 100) : 0) + "%"; mySess.pct = total ? Math.min(100, done / total * 100) : 0;
      say("Downloading… " + mb(done) + (total ? " of " + mb(total) : ""));
    }
    root.appendChild(h("h2", { text: "Update available", style: "margin:0 0 6px;font:600 20px var(--serif, Georgia, serif)" }));
    // every change since the installed version, newest first, as bullets (falls back to the one-line note)
    var lines = [];
    (update.log || []).forEach(function (e) { if (Number(e.build) > MY_BUILD) (e.changes || []).forEach(function (c) { if (c && lines.indexOf(c) < 0) lines.push(c); }); });
    if (!lines.length && update.notes) lines.push(update.notes);
    root.appendChild(h("p", { text: "Version 1.0." + update.build + " is ready." + (lines.length ? " What's new:" : ""), style: "margin:0 0 6px;font-size:14px" }));
    if (lines.length) root.appendChild(h("ul", { style: "margin:0 0 10px;padding-left:20px;font-size:13.5px;line-height:1.45;max-height:min(40vh,260px);overflow:auto" }, lines.map(function (c) { return h("li", { text: c.replace(/[. ]+$/, ""), style: "margin:2px 0" }); })));
    if (note) root.appendChild(h("p", { text: note, style: "margin:0;font-size:13px;color:var(--mute)" }));
    if (!kind) { root.appendChild(h("p", { text: "This device can't update itself yet.", style: "color:#b3261e;font-size:13px" })); root.appendChild(h("div", { class: "fr-acts" }, [later])); return; }
    root.appendChild(bar); root.appendChild(status); root.appendChild(extra);
    root.appendChild(h("div", { class: "fr-acts", style: "margin-top:14px" }, [go, later]));
    var busy = false; mySess.busy = function () { return busy; };
    function fail(e) { busy = false; later.textContent = "Later"; pillSync(); go.disabled = false; go.textContent = "Try again"; say((e && e.message) || String(e), true); }
    async function run() {
      if (busy) return; busy = true; go.disabled = true; later.textContent = "Minimise"; extra.textContent = "";
      try {
        say("Checking the new version…");
        var r = await fetch(SERVER + "/download/latest.json?t=" + Date.now(), { cache: "no-store", credentials: "omit" });
        var item = (await r.json())[kind];
        if (!item || !item.sha256 || Number(item.build) < Number(update.build)) throw new Error(kind === "mac" ? "There is no Mac installer for this version yet (Mac builds are made only on request). You can keep using the version you have." : "The new version is still being uploaded to familyremnants.com. Try again in a few minutes.");
        if (kind === "android") {
          var P = C.Plugins.AppUpdate;
          if (!P) throw new Error("This copy of the app can't update itself. Install the newest Android file once by hand.");
          var l = await P.addListener("progress", function (e) { progress(e.done, e.total); });
          try { await P.download({ url: "https://familyremnants.com/download/android", sha256: item.sha256 }); } finally { try { l.remove(); } catch (x) {} }
          async function ready() {
            var ok = await P.canInstall();
            if (!ok.allowed) {
              say("One more step: Android needs your OK for this app to install updates. Turn on \"Allow from this source\", come back, and tap Install.");
              extra.textContent = "";
              extra.appendChild(h("div", { class: "fr-acts", style: "margin-top:10px" }, [
                h("button", { type: "button", class: "btn ghost", text: "Open that setting", onclick: function () { P.allowInstall(); } }),
                h("button", { type: "button", class: "btn", text: "Install", onclick: ready })]));
              return;
            }
            extra.textContent = "";
            say("Installing… confirm it on the next screen.");
            try { await P.install(); } catch (e) { fail(e); }
          }
          go.style.display = "none";
          await ready();
        } else {
          var un = await T.event.listen("update-progress", function (ev) {
            var p = ev.payload || {};
            if (p.stage === "installing" && kind === "windows") {
              // the installer has no window of its own, so this bar is an estimate that eases towards the end;
              // the program closes and reopens by itself when the install is really done
              var t0 = Date.now(); bar.style.display = "block";
              (function tick() {
                if (!busy) return;
                var pc = Math.min(95, 95 * (1 - Math.exp(-(Date.now() - t0) / 9000)));
                bar.firstChild.style.width = pc + "%"; mySess.pct = pc;
                say("Installing… " + Math.round(pc) + "%. The program closes and opens again when it's done.");
                setTimeout(tick, 250);
              })();
            } else if (p.stage === "installing") say("Opening the installer…");
            else progress(p.done || 0, p.total || 0);
          });
          try { await T.core.invoke("install_update", { kind: kind, sha256: item.sha256 }); } finally { try { un(); } catch (x) {} }
          if (kind === "mac") { say("The installer is open. Drag Family Remnants onto Applications, then open it again."); go.style.display = "none"; busy = false; pillSync(); }
        }
      } catch (e) { fail(e); }
    }
    go.addEventListener("click", run);
  }

  function openUpdate() { open(updateView); }
  function showUpdate() {
    var acct = document.getElementById("acctD");
    if (update) banner();
    if (!update || !acct) return;
    var b = document.getElementById("updB");
    if (!b) {
      b = h("button", { class: "nav", id: "updB", type: "button", style: "color:var(--fern);font-weight:600", onclick: openUpdate });
      b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/></svg>';
      b.appendChild(document.createTextNode("Update available"));
      var set = document.getElementById("setB");
      acct.insertBefore(b, set && set.parentNode === acct ? set : (acct.children[1] || null));
    }
    b.title = update.notes ? "New: " + update.notes : "A newer version of the app is ready to install";
    // the account name at the bottom of the side menu shows a dot, so the menu isn't the only clue
    var sum = acct.querySelector("summary");
    if (sum && !sum.querySelector(".fr-upd-dot")) sum.appendChild(h("span", { class: "fr-upd-dot", "aria-hidden": "true", style: "width:8px;height:8px;border-radius:50%;background:var(--fern);margin-left:6px;flex:none" }));
    banner();
  }
  // an overlay near the top of the screen for as long as an update is waiting (✕ hides it until the app is opened again)
  var bannerGone = false;
  function banner() {
    if (!update || bannerGone || document.getElementById("updBanner")) return;
    var t = h("div", { id: "updBanner", role: "status", style: "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;display:flex;gap:12px;align-items:center;box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);background:#1f2a24;color:#fff;padding:10px 10px 10px 18px;border-radius:12px;font:500 14px Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.35)" }, [
      h("span", { text: "Update available" + (update.build ? ": version 1.0." + update.build : ""), style: "min-width:0;flex:1 1 auto;line-height:1.3" }),
      h("button", { type: "button", text: "Update now", style: "flex:none;box-sizing:border-box;width:auto;min-height:40px;border:0;border-radius:10px;padding:0 18px;font:inherit;font-weight:600;background:#fff;color:#1f2a24;cursor:pointer;white-space:nowrap", onclick: function () { t.remove(); openUpdate(); } }),
      h("button", { type: "button", "aria-label": "Hide", text: "✕", style: "flex:none;box-sizing:border-box;width:40px;min-height:40px;border:0;border-radius:10px;padding:0;font:inherit;background:transparent;color:#fff;cursor:pointer;opacity:.8", onclick: function () { bannerGone = true; t.remove(); } })]);
    document.body.appendChild(t);
  }
  // A new version turned up while the app is open: show the update window once per version, without a restart.
  // If another window is open (or an update is already downloading) the banner and menu button stay as the cue.
  var announced = 0;
  function announce() {
    if (!update || announced === Number(update.build)) return;
    if ((modal && modal.classList.contains("open")) || (upd && upd.busy())) return;
    announced = Number(update.build);
    var b = document.getElementById("updBanner"); if (b) b.remove();
    openUpdate();
  }
  async function checkUpdate() {
    if (!MY_BUILD) return "current"; // a local test build has no number
    try {
      var r = await fetch(SERVER + "/app-version.json?t=" + Date.now(), { cache: "no-store", credentials: "omit" });
      var j = await r.json();
      if (j && Number(j.build) > MY_BUILD && /^https:\/\//.test(j.url || "")) { update = j; showUpdate(); maybeOpen(); announce(); return "new"; }
      return "current";
    } catch (e) { /* offline: try again later */ return "offline"; }
  }
  // Settings > General > Check for updates
  window.__frCheckUpdate = function () { return MY_BUILD ? checkUpdate().then(function (r) { if (r === "new") { openUpdate(); } return r; }) : Promise.resolve("current"); };
  // ---- Android: a notification when an update is ready, even with the app closed ----
  var AU = (function () { var C = window.Capacitor; return (C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.AppUpdate) || null; })();
  var wantOpen = false;
  function maybeOpen() { if (wantOpen && update) { wantOpen = false; openUpdate(); } }
  if (AU) {
    // tapped the notification: open straight on the update popup
    AU.takeLaunchFlag().then(function (r) { if (r && r.open) { wantOpen = true; checkUpdate(); } }).catch(function () {});
    AU.addListener("openUpdate", function () { wantOpen = true; checkUpdate(); });
    window.__frPlaceNoti = function (acct, after) {
      if (document.getElementById("notiB")) return;
      var b = h("button", { class: "nav", id: "notiB", type: "button" });
      b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>';
      var label = document.createTextNode("Update notifications");
      b.appendChild(label);
      function paint() { AU.notifyStatus().then(function (st) { label.textContent = "Update notifications: " + (st.on && st.allowed ? "On" : st.on ? "On (allow them in Android settings)" : "Off"); }).catch(function () {}); }
      b.addEventListener("click", function () {
        AU.notifyStatus().then(function (st) { return AU.setNotify({ on: !st.on }); }).then(function () { setTimeout(paint, 600); });
      });
      acct.insertBefore(b, after && after.parentNode === acct ? after.nextSibling : null);
      paint();
    };
    var sb = document.getElementById("syncB"); if (sb) window.__frPlaceNoti(sb.parentNode, sb);
    // the first launches stay quiet; from the second, ask once, in plain words
    setTimeout(function () {
      try {
        var n = Number(localStorage.getItem("fr-noti-launches") || 0) + 1; localStorage.setItem("fr-noti-launches", String(n));
        if (n < 2) return;
      } catch (e) { return; }
      AU.notifyStatus().then(function (st) {
        if (st.asked || (modal && modal.classList.contains("open"))) return;
        open(function (root) {
          root.appendChild(h("h2", { text: "Hear about updates?", style: "margin:0 0 6px;font:600 20px var(--serif, Georgia, serif)" }));
          root.appendChild(h("p", { text: "Family Remnants can show a notification when a new version is ready, even when the app is closed. It checks a few times a day, only when you are online, and never sends anything about your tree. You can switch this off any time in the account menu.", style: "margin:0 0 8px;font-size:14px" }));
          root.appendChild(h("div", { class: "fr-acts", style: "margin-top:12px" }, [
            h("button", { type: "button", class: "btn", text: "Turn on", onclick: function () { AU.setNotify({ on: true }); close(); } }),
            h("button", { type: "button", class: "btn ghost", text: "No thanks", onclick: function () { AU.setNotify({ on: false }); close(); } })]));
        });
      }).catch(function () {});
    }, 9000);
  }
  window.addEventListener("online", checkUpdate);
  // an open app notices a new version within minutes, and straight away when it comes back into view
  var lastCheck = 0;
  function soon() { if (Date.now() - lastCheck > 60e3) { lastCheck = Date.now(); checkUpdate(); } }
  setInterval(function () { if (!document.hidden) soon(); }, 10 * 60e3);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) soon(); });
  window.addEventListener("focus", soon);
  setTimeout(function () { checkUpdate(); setTimeout(showUpdate, 2500); }, 4000);

  // the website says the sign-in no longer works (signed out elsewhere, or the token expired)
  var told = false;
  window.addEventListener("fr-app-signed-out", function () {
    if (told || !link) return; told = true;
    open(function (root) { loginView(root, "Log in again to keep syncing"); });
  });
})();
