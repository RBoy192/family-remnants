// QR codes (made in the browser by the vendored qrcode-generator, MIT, public/site/vendor/qrcode; no outside service):
// 1. Every link in Share and Collaborate (view and edit links, "Share from here" links, fill-in links and each
//    invite in Sent invites) has a "QR code" button: show it, download it as PNG or SVG, or print it.
// 2. Owners get a "QR code" button in a person's details pane: a printable card with their name that opens the
//    tree at them, view only, for a photo frame or a memorial. It uses that person's "Share from here" view link
//    (made on request), so it can be turned off or replaced there.
// share.js calls window.__qr.button(url, kind, title) for the Share dialog's buttons.
(function () {
  var S = window.__SITE || {};
  function T(s) { return window.__i18n ? window.__i18n.t(s) : s; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") el.textContent = attrs[k]; else if (k === "html") el.innerHTML = attrs[k]; else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]); else el.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function btn(label, fn, cls) { return h("button", { type: "button", class: "btn" + (cls ? " " + cls : ""), text: label, onclick: fn }); }
  var ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h3v3M20 20v.01"/></svg>';

  // ---- the library, loaded the first time a QR code is needed ----
  var lib = null;
  function load() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (lib) return lib;
    lib = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = "/site/vendor/qrcode/qrcode.js";
      s.onload = function () { window.qrcode ? ok(window.qrcode) : no(new Error("qr")); };
      s.onerror = function () { lib = null; no(new Error("qr")); };
      document.head.appendChild(s);
    });
    return lib;
  }
  // the dark squares of a QR code for this text (error correction M: still scans with a scuff or a fold)
  function matrix(text) {
    var q = window.qrcode(0, "M"); q.addData(text, "Byte"); q.make();
    var n = q.getModuleCount(), m = [];
    for (var r = 0; r < n; r++) { var row = []; for (var c = 0; c < n; c++) row.push(q.isDark(r, c)); m.push(row); }
    return m;
  }
  // an SVG of the code with the standard 4-square quiet zone; one path, so it stays crisp at any size
  function svgOf(m, px, ink) {
    var n = m.length, size = n + 8, d = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (m[r][c]) d += "M" + (c + 4) + " " + (r + 4) + "h1v1h-1z";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '"' + (px ? ' width="' + px + '" height="' + px + '"' : "") + ' shape-rendering="crispEdges"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path fill="' + (ink || "#14171c") + '" d="' + d + '"/></svg>';
  }
  function pngOf(m, px) {
    var n = m.length, size = n + 8, cell = Math.max(1, Math.floor(px / size)), cv = document.createElement("canvas");
    cv.width = cv.height = cell * size;
    var g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = "#14171c";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (m[r][c]) g.fillRect((c + 4) * cell, (r + 4) * cell, cell, cell);
    return cv;
  }
  function slug(s) { return String(s || "qr").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "qr"; }
  function save(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---- what each kind of code says ----
  function st() { return (window.__tree && window.__tree.state) || {}; }
  function treeTitle() { var t = st().title; return t && String(t).trim() ? String(t).trim() : T("Our family tree"); }
  function person(id) { return (st().people || []).filter(function (p) { return p.id === id; })[0]; }
  function years(p) {
    var y = function (s) { var m = String(s || "").match(/\d{4}/); return m ? m[0] : ""; };
    var b = y(p.b), d = y(p.dd);
    return b && d ? b + " – " + d : b ? T("Born") + " " + b : d ? T("Died") + " " + d : "";
  }
  var KIND = {
    view: { label: "Can view", line: "Scan to see our family tree" },
    edit: { label: "Can edit", line: "Scan to add to our family tree" },
    invite: { label: "Invite", line: "Scan to join our family tree" },
    ask: { label: "Fill-in link", line: "Scan to fill in your details" },
    person: { label: "Family tree", line: "Scan to see them in our family tree" },
  };

  // ---- the QR code window ----
  var modal, body, lastF;
  function shell() {
    if (modal) return;
    body = h("div", { class: "fr-qrb" });
    var box = h("div", { class: "fr-box fr-qrbox", role: "dialog", "aria-modal": "true", "aria-labelledby": "frQrH" }, [h("button", { type: "button", class: "fr-x", "aria-label": "Close", text: "✕", onclick: close }), body]);
    modal = h("div", { class: "fr-modal fr-qrm", onclick: function (e) { if (e.target === modal) close(); } }, [box]);
    document.body.appendChild(modal);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal.classList.contains("open")) { e.stopPropagation(); close(); } }, true);
  }
  function show() { lastF = document.activeElement; modal.classList.add("open"); setTimeout(function () { var x = modal.querySelector(".fr-x"); x && x.focus(); }, 30); }
  function close() { if (modal) modal.classList.remove("open"); if (lastF && lastF.focus && document.contains(lastF)) lastF.focus(); }

  // o = { url, kind: view|edit|invite|ask|person, title (big line), sub (small line under it), file (download name) }
  function open(o) {
    shell(); body.textContent = "";
    body.appendChild(h("h2", { id: "frQrH", text: T("QR code") }));
    body.appendChild(h("p", { class: "fr-intro", text: o.kind === "edit" ? "Anyone who scans this can change the tree, so only show it to people you trust." : o.kind === "invite" ? "Scanning it opens their invite. Anyone who scans it gets the same access, so keep it to them." : o.kind === "person" ? "Scanning it opens the tree at this person. Print it for a photo frame, an album or a memorial." : "Point a phone camera at it to open the link. Print it, or save it as a picture to send." }));
    var art = h("div", { class: "fr-qrart", "aria-busy": "true" }, [h("p", { class: "fr-note", text: T("Loading…") })]);
    body.appendChild(art);
    show();
    load().then(function () {
      var m = matrix(o.url), k = KIND[o.kind] || KIND.view, file = slug(o.file || o.title || "family-tree") + "-qr";
      art.removeAttribute("aria-busy"); art.textContent = "";
      var pic = h("div", { class: "fr-qrpic", role: "img", "aria-label": T("QR code") + ": " + o.url, html: svgOf(m) });
      art.appendChild(pic);
      art.appendChild(h("div", { class: "fr-qrcap" }, [h("b", { text: o.title || treeTitle() }), o.sub ? h("span", { text: o.sub }) : null, h("small", { text: o.url })]));
      var size = h("select", { class: "fr-sel", "aria-label": "Printed size" });
      [["s", "Small, 5 cm (for a frame)"], ["m", "Medium, 9 cm"], ["l", "Large, 15 cm"]].forEach(function (x) { var op = h("option", { value: x[0], text: x[1] }); if (x[0] === "m") op.selected = true; size.appendChild(op); });
      body.appendChild(h("div", { class: "fr-acts fr-qracts" }, [
        btn("Print", function () { printIt(m, o, k, size.value); }, "pri"),
        btn("Download PNG", function () { pngOf(m, 1200).toBlob(function (b) { if (b) save(b, file + ".png"); }); }),
        btn("Download SVG", function () { save(new Blob([svgOf(m, 600)], { type: "image/svg+xml" }), file + ".svg"); }),
        btn("Copy link", function (e) { var t = e.target; (navigator.clipboard ? navigator.clipboard.writeText(o.url) : Promise.reject()).then(function () { t.textContent = T("Copied!"); setTimeout(function () { t.textContent = T("Copy link"); }, 1600); }, function () {}); }, "ghost"),
      ]));
      body.appendChild(h("label", { class: "fr-qrsize" }, [h("span", { text: "Printed size" }), size]));
      if (window.__i18n) window.__i18n.scan(body);
    }, function () { art.removeAttribute("aria-busy"); art.textContent = ""; art.appendChild(h("p", { class: "fr-err", text: "The QR code couldn't be made. Check your connection and try again." })); });
  }

  // ---- printing: a card on plain paper, light colours whatever theme the page is in ----
  var emblem = "";
  function loadEmblem() {
    if (emblem) return Promise.resolve();
    return fetch("/logo.svg").then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var i = t.indexOf("<svg"); if (i < 0) return;
      emblem = t.slice(i).replace(/url\(#gold\)/g, "#a9844a").replace(/<metadata[\s\S]*?<\/metadata>/g, "").replace(/\s(width|height)="\d+"/g, "").replace("<svg ", '<svg aria-hidden="true" class="em" ');
    }).catch(function () {});
  }
  var FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">';
  function printIt(m, o, k, sz) {
    loadEmblem().then(function () {
      var cm = sz === "s" ? 5 : sz === "l" ? 15 : 9, big = cm >= 9;
      var dir = document.documentElement.getAttribute("dir") === "rtl" || /^(ar|ur|fa|pa-Arab|sd|ks)$/.test((window.__i18n && window.__i18n.lang) || "") ? "rtl" : "ltr";
      var css = "@page{size:A4;margin:16mm}*{box-sizing:border-box}html,body{margin:0;background:#fff;color:#1d2228;-webkit-print-color-adjust:exact;print-color-adjust:exact}"
        + "body{font-family:Inter,'Helvetica Neue',Arial,sans-serif;display:flex;justify-content:center;padding-top:" + (big ? "18mm" : "6mm") + "}"
        + ".card{width:" + (cm + (big ? 3.6 : 2)) + "cm;border:.6pt solid #cdbf9f;outline:2.4pt solid #f4efe4;outline-offset:-4pt;padding:" + (big ? "9mm 9mm 8mm" : "4mm 4mm 3.5mm") + ";text-align:center;background:#fffdf8}"
        + ".em{display:block;width:" + (big ? 12 : 7) + "mm;height:auto;margin:0 auto " + (big ? 3 : 1.5) + "mm}"
        + ".kind{font-size:" + (big ? 8 : 5.5) + "pt;letter-spacing:.18em;text-transform:uppercase;color:#2f6b4f;font-weight:600}"
        + "h1{font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:" + (big ? (cm >= 15 ? 26 : 19) : 10.5) + "pt;line-height:1.15;margin:" + (big ? 1.5 : .6) + "mm 0 0}"
        + ".sub{font-family:'Source Serif 4',Georgia,serif;font-size:" + (big ? 11 : 7) + "pt;color:#5b6168;margin-top:" + (big ? 1 : .4) + "mm}"
        + ".qr{width:" + cm + "cm;height:" + cm + "cm;margin:" + (big ? 5 : 2.2) + "mm auto " + (big ? 4 : 1.8) + "mm}.qr svg{width:100%;height:100%;display:block}"
        + ".line{font-size:" + (big ? 10 : 6.5) + "pt;color:#1d2228;font-weight:500}.url{font-size:" + (big ? 7 : 4.5) + "pt;color:#7a8087;margin-top:1.4mm;word-break:break-all}";
      var html = "<!DOCTYPE html><html lang=\"" + esc((window.__i18n && window.__i18n.lang) || "en") + "\" dir=\"" + dir + "\"><head><meta charset=\"utf-8\"><title>" + esc(o.title || treeTitle()) + "</title>" + FONTS + "<style>" + css + "</style></head><body><div class=\"card\">"
        + emblem + '<div class="kind">' + esc(T(k.label)) + "</div><h1>" + esc(o.title || treeTitle()) + "</h1>" + (o.sub ? '<div class="sub">' + esc(o.sub) + "</div>" : "")
        + '<div class="qr">' + svgOf(m, 0, "#14171c") + '</div><div class="line">' + esc(T(k.line)) + '</div><div class="url">' + esc(o.url) + "</div></div>"
        + "<script>addEventListener('load',function(){(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){print()},300)})})<\/script></body></html>";
      var url = URL.createObjectURL(new Blob([html], { type: "text/html" })), w = window.open(url, "_blank");
      if (!w) { var a = document.createElement("a"); a.href = url; a.download = slug(o.title) + "-qr.html"; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    });
  }

  // ---- the button share.js puts beside each link ----
  function button(url, kind, title, sub) {
    var b = h("button", { type: "button", class: "btn fr-qrbtn", title: "Show a QR code for this link", onclick: function () { open({ url: url, kind: kind, title: title || treeTitle(), sub: sub }); } });
    b.innerHTML = ICON; b.appendChild(document.createTextNode("QR code"));
    return b;
  }

  // ---- a person's QR code (owners): their "Share from here" view link ----
  async function linksFor(id) {
    var r = await fetch(S.base + "/api/links", { credentials: "same-origin", cache: "no-store" }); if (!r.ok) throw new Error("http_" + r.status);
    var j = await r.json(); return (j.from || []).filter(function (l) { return l.start === id && l.mode === "view"; })[0] || null;
  }
  function personQr(id) {
    var p = person(id); if (!p) return;
    var name = p.n || p.k || T("No name yet"), sub = years(p);
    shell(); body.textContent = "";
    body.appendChild(h("h2", { id: "frQrH", text: T("QR code") }));
    var msg = h("p", { class: "fr-note", text: T("Loading…") }); body.appendChild(msg); show();
    linksFor(id).then(function (l) {
      if (l) { open({ url: l.url, kind: "person", title: name, sub: sub, file: name }); return; }
      body.textContent = "";
      body.appendChild(h("h2", { id: "frQrH", text: T("QR code") }));
      body.appendChild(h("p", { class: "fr-intro", text: T("A printable QR code that opens the tree at {0}, for a photo frame, an album or a memorial.").replace("{0}", name) }));
      body.appendChild(h("p", { class: "fr-note", text: "It uses a view-only link that starts at this person. Whoever scans it sees names and how people are related, not dates or notes. You can turn it off any time in Share from here." }));
      var go = btn("Create QR code", function () {
        go.disabled = true; go.textContent = T("Working…");
        fetch(S.base + "/api/links", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ mode: "view", start: id }) })
          .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return linksFor(id); })
          .then(function (l2) { if (!l2) throw new Error("none"); open({ url: l2.url, kind: "person", title: name, sub: sub, file: name }); },
            function () { go.disabled = false; go.textContent = T("Create QR code"); err.textContent = T("That didn't work. If this person was just added, wait until the tree says Synced, then try again."); });
      }, "pri");
      var err = h("p", { class: "fr-err", role: "status" });
      body.appendChild(h("div", { class: "fr-acts" }, [go])); body.appendChild(err);
      if (window.__i18n) window.__i18n.scan(body);
    }, function () { msg.textContent = T("That didn't work. Please try again."); });
  }
  // the details pane button
  function addBtn() {
    var r = document.querySelector("#dbody .acts [data-relate]"), acts = r && r.parentNode;
    if (!acts || acts.querySelector(".fr-qrd")) return;
    var id = r.dataset.relate, p = person(id); if (!p || p.c) return;
    var b = h("button", { type: "button", class: "btn fr-qrd", title: "A printable QR code that opens the tree at this person", onclick: function () { personQr(id); } });
    b.innerHTML = ICON; b.appendChild(document.createTextNode("QR code"));
    acts.appendChild(b);
  }

  var CSS = ".fr-qrbox{width:min(460px,100%)}"
    + ".fr-qrart{display:flex;flex-direction:column;align-items:center;gap:12px;margin:4px 0 16px}"
    + ".fr-qrpic{width:min(250px,70vw);aspect-ratio:1;background:#fff;border-radius:12px;padding:6px;box-shadow:0 0 0 1px var(--line)}.fr-qrpic svg{display:block;width:100%;height:100%}"
    + ".fr-qrcap{text-align:center;display:flex;flex-direction:column;gap:2px;max-width:100%}.fr-qrcap b{font:600 18px/1.25 'Source Serif 4',Georgia,serif}.fr-qrcap span{color:var(--mute);font-size:13px}.fr-qrcap small{color:var(--mute);font-size:11.5px;word-break:break-all;margin-top:2px}"
    + ".fr-qracts{justify-content:center}"
    + ".fr-qrsize{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:12px;font-size:13px;color:var(--mute)}"
    + ".fr-qrsize .fr-sel{height:34px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);padding:0 8px;font:13px Inter,system-ui,sans-serif}"
    + ".fr-qrbtn,.fr-qrd{display:inline-flex;align-items:center;gap:6px}.fr-qrd{color:var(--fern)!important;font-weight:600}"
    + ".fr-qrm{z-index:1010}";
  function start() {
    document.head.appendChild(h("style", { text: CSS }));
    if (S.mode === "owner" && S.base) {
      var d = document.getElementById("dbody");
      if (d) { new MutationObserver(addBtn).observe(d, { childList: true, subtree: true }); addBtn(); }
    }
  }
  window.__qr = { open: open, button: button, person: personQr };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
