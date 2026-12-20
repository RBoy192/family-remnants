// Offline app glue, shared by the desktop program (Tauri) and the Android app (Capacitor).
// Loaded before every add-on (see app/tools/build-www.mjs). There is no server here:
//  1. website /api calls get a quick "offline" answer instead of a slow failure,
//  2. "download" links (backup, GEDCOM, reports) are saved through the device's own save dialog / share sheet,
//  3. web links open in the person's own browser.
(function () {
  var root = document.documentElement;
  root.classList.add("fr-offline-app");

  // ---- 1. the website, when signed in to sync (app-sync.js); otherwise no server ----
  // Signed in, the page behaves like the website's own tree page for that tree: it is handed the website's copy, and its
  // saves, live updates, history and comments go to familyremnants.com with the sign-in token. The newest copy is kept
  // on the device (fr-app-tree), so the tree opens and edits with no signal and catches up when the connection is back.
  var LINK_KEY = "fr-app-link", TREE_KEY = "fr-app-tree", SERVER = (function () { try { return localStorage.getItem("fr-app-server") || "https://familyremnants.com"; } catch (e) { return "https://familyremnants.com"; } })();
  var link = null, cache = null;
  try { link = JSON.parse(localStorage.getItem(LINK_KEY) || "null"); cache = JSON.parse(localStorage.getItem(TREE_KEY) || "null"); } catch (e) {}
  if (link && !(link.token && link.treeId && cache && cache.id === link.treeId && typeof cache.text === "string")) link = null;
  window.__frLink = link;
  if (link) {
    var S0 = window.__SITE;
    S0.mode = "owner"; S0.base = "/t/" + link.treeId; S0.version = cache.version;
    S0.user = { email: link.email || "", name: link.name || link.email || "Account" };
    // Plus: the cached answer from the last time this account was online; refreshed below, reloads if it changed
    var cachedPlus = false; try { cachedPlus = localStorage.getItem("fr-app-plus:" + String(link.email || "").toLowerCase()) === "1"; } catch (e) {}
    if (cachedPlus) S0.plus = { on: true, lock: {}, people: 50, start: 0, early: [], invites: 10 };
    window.__frTreeText = cache.text.replace(/</g, "\\u003c"); // the same escaping the website uses, so edits made offline line up with it
  }
  function keep(version, text) {
    if (!link || !(version > 0) || typeof text !== "string") return;
    try { localStorage.setItem(TREE_KEY, JSON.stringify({ id: link.treeId, version: version, text: text })); } catch (e) {}
  }
  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var u = null; try { u = new URL(url, location.href); } catch (e) {}
    if (!u || u.origin !== location.origin || !/^\/(api|t)\//.test(u.pathname)) return realFetch(input, init);
    var offline = function () { return Promise.resolve(new Response(JSON.stringify({ error: "offline" }), { status: 503, headers: { "content-type": "application/json" } })); };
    if (!link || (u.pathname.indexOf("/t/") === 0 && u.pathname.indexOf("/t/" + link.treeId) !== 0)) return offline();
    var headers = new Headers((init && init.headers) || (input && input.headers) || {});
    headers.set("authorization", "Bearer " + link.token);
    var opts = { method: (init && init.method) || (input && input.method) || "GET", headers: headers, body: init && init.body, credentials: "omit", cache: "no-store" };
    var save = /\/api\/save$/.test(u.pathname) && opts.method === "POST", sent = null;
    if (save) { try { sent = JSON.parse(opts.body); } catch (e) {} }
    return realFetch(SERVER + u.pathname + u.search, opts).then(function (res) {
      if (res.status === 401 && !/\/api\/app\//.test(u.pathname)) { try { window.dispatchEvent(new CustomEvent("fr-app-signed-out")); } catch (e) {} }
      // the tree has a passphrase lock and this sign-in hasn't opened it (or it timed out): app-sync.js asks for the passphrase
      if (res.status === 403 && /^\/t\//.test(u.pathname)) res.clone().json().then(function (j) { if (j && j.error === "tree_locked") window.dispatchEvent(new CustomEvent("fr-app-tree-locked")); }).catch(function () {});
      if (res.ok && /\/api\/(save|latest)$/.test(u.pathname)) {
        res.clone().json().then(function (j) {
          if (save && sent && sent.data && j && j.version) keep(j.version, JSON.stringify(sent.data));
          else if (j && j.data && j.version) keep(j.version, typeof j.data === "string" ? j.data : JSON.stringify(j.data));
        }).catch(function () {});
      }
      return res;
    });
  };
  // ---- 1b. pictures and files of a linked tree ----
  // The tree page points photos at <tree>/api/files/<id>. On the website the browser fetches them with its cookie; here the
  // address would hit the app itself, and an <img> can't send the sign-in token. So each such address is fetched with the
  // token (same fetch as everything else), kept on this device for offline use, and shown from there.
  if (link) {
    var FILE_PATH = new RegExp("^/t/" + link.treeId + "/api/files/[a-f0-9]{32}$"), FILE_SEL = '[src^="/t/' + link.treeId + '/api/files/"]';
    var fileUrls = {};
    var fileBlob = async function (path) {
      var store = null; try { store = window.caches && (await caches.open("fr-app-files")); } catch (e) {}
      var key = location.origin + path;
      var hit = null; try { hit = store && (await store.match(key)); } catch (e) {}
      if (hit) return hit.blob();
      var r = await window.fetch(path);
      if (!r.ok) throw new Error("file " + r.status);
      try { if (store) await store.put(key, r.clone()); } catch (e) {}
      return r.blob();
    };
    var showFile = function (el) {
      var s = el.getAttribute("src") || "";
      if (!FILE_PATH.test(s)) return;
      var p = fileUrls[s] || (fileUrls[s] = fileBlob(s).then(function (b) { return URL.createObjectURL(b); }));
      p.then(function (u) { if (el.getAttribute("src") === s) el.setAttribute("src", u); }).catch(function () { delete fileUrls[s]; });
    };
    var scanFiles = function (root) {
      if (root.nodeType !== 1) return;
      if (root.matches && root.matches(FILE_SEL)) showFile(root);
      if (root.querySelectorAll) [].forEach.call(root.querySelectorAll(FILE_SEL), showFile);
    };
    new MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.type === "attributes") showFile(m.target);
        else [].forEach.call(m.addedNodes, scanFiles);
      });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    document.addEventListener("DOMContentLoaded", function () { scanFiles(document.documentElement); });
    // how much of the account's file space is used (the page shows file features only when it knows this)
    window.fetch("/t/" + link.treeId + "/api/files/usage").then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.cap) window.__SITE.files = j; }).catch(function () {});
    window.fetch("/api/app/plan").then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || typeof j.plus !== "boolean") return;
      var k = "fr-app-plus:" + String(link.email || "").toLowerCase(), was = localStorage.getItem(k) === "1";
      localStorage.setItem(k, j.plus ? "1" : "0");
      if (was !== j.plus) location.reload();
    }).catch(function () {});
    window.__frFilePath = function (href) { try { var u = new URL(href, location.href); return u.origin === location.origin && FILE_PATH.test(u.pathname) ? u.pathname : ""; } catch (e) { return ""; } };
  }

  // ---- 2. saving files ----
  var T = window.__TAURI__, C = window.Capacitor;
  var onAndroid = !!(C && C.isNativePlatform && C.isNativePlatform());
  // the page only gets Capacitor's native bridge (no registerPlugin), so native plugins come from Capacitor.Plugins
  function plug(name) { return C.registerPlugin ? C.registerPlugin(name) : C.Plugins[name]; }
  function b64(bytes) {
    var s = "", step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return btoa(s);
  }
  function toast(msg) {
    var t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;background:#1f2a24;color:#fff;padding:10px 16px;border-radius:10px;font:500 14px Inter,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3);max-width:88vw";
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3500);
  }
  async function saveFile(name, bytes, mime) {
    if (T && T.dialog && T.fs) {
      var dot = name.lastIndexOf("."), ext = dot > 0 ? name.slice(dot + 1) : "";
      var path = await T.dialog.save({ defaultPath: name, filters: ext ? [{ name: ext.toUpperCase() + " file", extensions: [ext] }] : [] });
      if (!path) return;
      await T.fs.writeFile(path, bytes);
      toast("Saved to " + path);
      return;
    }
    if (onAndroid) {
      var FS = plug("Filesystem"), SH = plug("Share");
      var r = await FS.writeFile({ path: name, data: b64(bytes), directory: "CACHE", recursive: true });
      await SH.share({ title: name, url: r.uri, dialogTitle: "Save or send " + name });
      return;
    }
    // a plain browser (testing): the normal download
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], { type: mime || "application/octet-stream" })); a.download = name; a.setAttribute("data-native", "1");
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  window.__frSaveFile = saveFile;
  // open a web address in the person's own browser; if that is refused, put it on the clipboard and say so
  window.__frOpenUrl = function (u) {
    function fail() {
      try { navigator.clipboard.writeText(u).catch(function () {}); } catch (e) {}
      toast("Couldn't open your browser. The link is copied: " + u);
    }
    try {
      var p;
      if (T && T.opener) p = T.opener.openUrl(u);
      else if (onAndroid) {
        // the in-app browser tab first; if the phone refuses, hand the address to the system (which opens the real browser)
        p = plug("Browser").open({ url: u }).catch(function () { window.location.href = u; });
      }
      else { window.open(u, "_blank"); return; }
      if (p && p.catch) p.catch(fail);
    } catch (e) { fail(); }
  };
  // an attached document of a linked tree: fetch it with the token and save it, instead of navigating to an address the app can't serve
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    var path = a && window.__frFilePath && window.__frFilePath(a.getAttribute("href"));
    if (!path || !(T || onAndroid)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var name = a.getAttribute("download") || (a.textContent || "").trim().replace(/[\\/:*?"<>|]+/g, " ").slice(0, 80) || "file";
    window.fetch(path).then(function (r) { if (!r.ok) throw new Error("file " + r.status); return r.arrayBuffer().then(function (ab) { return saveFile(name, new Uint8Array(ab), r.headers.get("content-type") || ""); }); })
      .catch(function (err) { toast("Could not open the file: " + (err && err.message || err)); });
  }, true);
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("a[download]");
    if (!a || a.getAttribute("data-native") || !(T || onAndroid)) return;
    var href = a.getAttribute("href") || "";
    if (!/^(blob:|data:)/.test(href)) return;
    e.preventDefault(); e.stopPropagation();
    var name = a.getAttribute("download") || "family-tree.json";
    fetch(href).then(function (r) { return r.blob(); }).then(function (b) { return b.arrayBuffer().then(function (ab) { return saveFile(name, new Uint8Array(ab), b.type); }); })
      .catch(function (err) { toast("Could not save the file: " + (err && err.message || err)); });
  }, true);

  // ---- 3. web links ----
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var href = a.href || "";
    if (!/^https?:\/\//i.test(href) || href.indexOf(location.origin) === 0) return;
    if (T || onAndroid) { e.preventDefault(); window.__frOpenUrl(href); }
  }, true);


  // ---- 4. print pages ----
  // Reports, posters and QR sheets open as a new window and print themselves. A native window can't do that
  // here (no pop-ups on the phone, none wanted on the desktop), so the page opens in a full-screen sheet on top
  // of the tree, with Print (desktop) and Save as web page (any device; open it in a browser to print on a phone).
  var realOpen = window.open ? window.open.bind(window) : null;
  window.open = function (url) {
    if (!(T || onAndroid)) return realOpen ? realOpen.apply(null, arguments) : null;
    if (url && !/^(blob:|about:blank)/.test(url)) {
      if (/^https?:/i.test(url)) window.__frOpenUrl(url);
      return null;
    }
    var wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;inset:0;z-index:99998;display:flex;flex-direction:column;background:#e9e6df";
    var bar = document.createElement("div");
    bar.style.cssText = "display:flex;gap:8px;align-items:center;padding:8px 12px;padding-top:max(8px,env(safe-area-inset-top));background:#1f2a24;color:#fff;font:500 14px Inter,system-ui,sans-serif";
    function btn(label, fn) { var b = document.createElement("button"); b.type = "button"; b.textContent = label; b.style.cssText = "border:0;border-radius:8px;padding:8px 14px;font:inherit;background:#fff;color:#1f2a24;cursor:pointer"; b.addEventListener("click", fn); bar.appendChild(b); return b; }
    var frame = document.createElement("iframe");
    frame.style.cssText = "flex:1;border:0;background:#fff;width:100%";
    function close() { wrap.remove(); }
    btn("Close", close);
    if (!onAndroid) btn("Print", function () { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { toast("Printing is not available here. Use Save as web page."); } });
    btn(onAndroid ? "Share or save" : "Save as web page", function () {
      var d = frame.contentDocument; if (!d) return;
      var html = "<!DOCTYPE html>" + d.documentElement.outerHTML;
      var title = (d.title || "family-tree").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "family-tree";
      saveFile(title + ".html", new TextEncoder().encode(html), "text/html").catch(function (e) { toast("Could not save: " + (e && e.message || e)); });
    });
    wrap.appendChild(bar); wrap.appendChild(frame); document.body.appendChild(wrap);
    if (url) frame.src = url;
    var w = frame.contentWindow;
    try { w.close = close; } catch (e) {}
    return w;
  };

  // ---- wording ----
  document.addEventListener("DOMContentLoaded", function () {
    var sp = document.getElementById("saveP");
    if (sp) sp.textContent = "Your tree is kept on this device. Use Import or export to save a copy.";
  });
})();
