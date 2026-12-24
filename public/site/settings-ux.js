/* Settings dialog usability layer (Dec 22): loaded late by late.js, edits nothing in the tree script, only tidies the #modal markup.
 *  - (Deep links #settings/<tab>/<option> are settings-find.js; this file only opens an Accessibility group when a link points inside it.)
 *  - The long explanations behind a small "i" so each row stays one line (any <small> without an id, and the p.thn/p.pfn note under a heading).
 *  - The current choice on the right of a heading that sits over a segmented choice (Tree direction, Appearance ...), kept up to date.
 *  - Accessibility groups (details.sgrp) get a short "2 on" summary on the right.
 *  - Focus stays inside the dialog and goes back to where it was on close.
 *  - Footer with "Reset this tab" and "Reset everything" (asks first), which press every section's own Reset button.
 *  - Phone: Settings is a full-height bottom sheet with the tab bar kept in view; bigger touch targets for coarse pointers.
 * Text added here is all in the i18n dictionaries (public/site/i18n/*.json). */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var M = $("modal"); if (!M || M.__ux) return; M.__ux = 1;
  var T = function (s) { try { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; } catch (e) { return s; } };
  var F = function () { return window.__fr || {}; };

  /* ---------- styles ---------- */
  var css = [
    /* one heading style on every tab: bold line with a rule, Reset (and the current choice) on the right */
    "#modal .sthr,#modal .sth:has(>.sv){display:flex;flex-wrap:nowrap;align-items:center;justify-content:flex-start;column-gap:8px;white-space:normal}",
    "#modal .sthr .rsb{order:2;margin-inline-start:auto}",
    "#modal .sth:has(>.sv)>.ib{order:0}",
    "#modal .sthr .sv~.rsb{margin-inline-start:8px}",
    "#modal .sv{order:1;margin-inline-start:auto;font-size:12.5px;font-weight:500;color:var(--mute);max-width:32%;min-width:0;flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        
    "#modal .sthr:has(.ix.ixo),#modal .sth:has(>.sv):has(.ix.ixo){flex-wrap:wrap}",
    "#modal .sth .ix.ixo{order:5;flex:1 0 100%;font-weight:400;font-size:12px;letter-spacing:0;line-height:1.4}",
    /* the i button */
    "#modal .ib{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-inline-start:6px;padding:0;border:1px solid var(--line);border-radius:50%;background:none;color:var(--mute);font:italic 600 11px/1 'Source Serif 4',serif;cursor:pointer;vertical-align:1px;flex:none;position:relative}",
    "#modal .ib::after{content:'';position:absolute;inset:-8px}",
    "#modal .ib:hover,#modal .ib[aria-expanded=true]{color:var(--ink);border-color:var(--mute)}",
    "#modal .ib[aria-expanded=true]{background:color-mix(in srgb,var(--fern) 12%,transparent)}",
    "#modal .ib:focus-visible{outline:2px solid var(--fern);outline-offset:2px}",
    "#modal .ix:not(.ixo){display:none!important}",
    "#modal .stp small:not(.ix){display:block;margin-top:1px}",
    "#modal .ix.ixo{display:block;margin-top:3px}",
    "#modal .stp .ib{font-style:italic}",
    /* accessibility groups */
    "#modal #setp-a11y{column-count:1}",
    "#modal details.sgrp{border-bottom:1px solid var(--line);break-inside:avoid;padding:0 0 4px}",
    "#modal details.sgrp:last-of-type{border-bottom:0}",
    "#modal details.sgrp>summary{display:flex;align-items:center;gap:8px;padding:10px 0;cursor:pointer;font-weight:600;font-size:14px;color:var(--ink);list-style:none;min-height:24px}",
    "#modal details.sgrp>summary::-webkit-details-marker{display:none}",
    "#modal details.sgrp>summary::before{content:'';width:7px;height:7px;border-right:2px solid var(--mute);border-bottom:2px solid var(--mute);transform:rotate(-45deg);transition:transform .15s;flex:none;margin-inline-end:3px}",
    "#modal details.sgrp[open]>summary::before{transform:rotate(45deg)}",
    "#modal details.sgrp>summary:focus-visible{outline:2px solid var(--fern);outline-offset:2px;border-radius:6px}",
    "#modal details.sgrp>summary .sv{margin-inline-start:auto}",
    "#modal details.sgrp[open]>summary{padding-bottom:4px}",
    "[dir=rtl] #modal details.sgrp>summary::before,#modal[dir=rtl] details.sgrp>summary::before{transform:rotate(135deg)}",
    "[dir=rtl] #modal details.sgrp[open]>summary::before{transform:rotate(45deg)}",
    "@media(prefers-reduced-motion:reduce){#modal details.sgrp>summary::before{transition:none}}",
    /* footer */
    "#modal .setfoot{position:sticky;bottom:-24px;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:14px -24px -24px;padding:10px 24px calc(12px + env(safe-area-inset-bottom));background:var(--card);border-top:1px solid var(--line);border-radius:0 0 16px 16px}",
    "#modal .setfoot .btn{height:34px;font-size:13px}",
    "#modal .setfoot .sfq{flex:1 1 100%;font-size:13px;color:var(--ink);margin:0}",
    "#modal .setfoot .sfd{margin-inline-start:auto}",
    "#modal .setfoot[hidden]{display:none}",
    /* phone: full-height bottom sheet, tab bar stays put, bigger targets */
    "@media(max-width:600px){",
    " #modal,html.has-ptab #modal{left:0!important;right:0;top:auto!important;bottom:0;width:100vw!important;max-width:none;height:100dvh;max-height:100dvh!important;border-radius:16px 16px 0 0;transform:translateY(100%)!important;opacity:1;transition:transform .25s ease,visibility 0s .25s;visibility:hidden;padding-bottom:calc(14px + env(safe-area-inset-bottom));overscroll-behavior:contain}",
    " #modal.open,html.has-ptab #modal.open{transform:none!important;visibility:visible;transition:transform .25s ease,visibility 0s}",
    " #modal.drag{transition:none}",
    " #modal{display:flex;flex-direction:column}",
    " #modal>*{flex:none}",
    " #modal .setfoot{margin-top:auto}",
    " #modal #setX{z-index:4}",
    " #modal #setH{cursor:default;touch-action:auto;position:sticky;top:-14px;z-index:3;background:var(--card)}",
    " #modal .setabs,html.has-ptab #modal .setabs{top:30px;z-index:3;margin-bottom:8px}",
    " #modal .setfoot{margin:14px -14px -14px;padding-inline:14px;bottom:-14px;border-radius:0}",
    "}",
    "@media(max-width:600px) and (prefers-reduced-motion:reduce){#modal,#modal.open{transition:none!important}}",
    "@media(pointer:coarse),(max-width:600px){",
    " #modal .setabs button,html.has-ptab #modal .setabs button{min-height:44px;padding-inline:14px}",
    " #modal .stp,html.has-ptab #modal .stp{min-height:48px}",
    " #modal .stc,html.has-ptab #modal .stp input[type=checkbox]{width:26px!important;height:26px!important}",
    " #modal .seg button{min-height:44px}",
    " #modal .rsb,#modal .sthr .rsb{min-height:36px;padding:4px 14px}",
    " #modal .ib{width:24px;height:24px;font-size:13px}",
    " #modal details.sgrp>summary{min-height:44px}",
    " #modal .setfoot .btn{height:44px}",
    " #modal #setX{width:44px;height:44px}",
    "}"
  ].join("\n");
  var st = document.createElement("style"); st.id = "frSetUx"; st.textContent = css; document.head.appendChild(st);

  /* ---------- the little "i" ---------- */
  function addInfo(host, targets, before) {
    if (host.querySelector(":scope>.ib, :scope>div>.ib") && host.__ixd) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "ib"; b.textContent = "i";
    b.setAttribute("aria-label", T("More information")); b.setAttribute("aria-expanded", "false");
    targets.forEach(function (t) { t.classList.add("ix"); });
    b.__t = targets;
    var parent = before ? before.parentNode : host;
    parent.insertBefore(b, before || null);
    host.__ixd = 1;
  }
  function buildInfo() {
    M.querySelectorAll(".setp:not(#setp-keys) .stp").forEach(function (row) {
      if (row.__ixd) return; var d = row.firstElementChild; if (!d || d.tagName !== "DIV") { row.__ixd = 1; return; }
      var sm = [].filter.call(d.children, function (c) { return c.tagName === "SMALL" && !c.id && (c.textContent || "").trim(); });
      /* a short note stays visible under the setting (one plain line); only long ones go behind the "i" */
      if (sm.length && sm.every(function (c) { return (c.textContent || "").trim().length <= 90; })) { row.__ixd = 1; return; }
      if (sm.length) addInfo(row, sm, sm[0]); else row.__ixd = 1;
    });
    M.querySelectorAll(".setp:not(#setp-keys) .sth, .setp:not(#setp-keys) .thh").forEach(function (h) {
      if (h.__ixd) return;
      var sm = [].filter.call(h.children, function (c) { return c.tagName === "SMALL" && !c.id && (c.textContent || "").trim(); });
      var p = h.nextElementSibling; if (p && p.classList.contains("sfhint")) p = p.nextElementSibling;
      if (p && p.matches("p.thn,p.pfn")) sm.push(p);
      if (!sm.length) { h.__ixd = 1; return; }
      var first = sm[0].parentNode === h ? sm[0] : null;
      addInfo(h, sm, first);
      if (!first) { var ib = h.querySelector(":scope>.ib"); var rs = h.querySelector(":scope>.rsb"); if (ib && rs) h.insertBefore(ib, rs); }
    });
  }
  M.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".ib"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var on = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(on));
    b.__t.forEach(function (t) { t.classList.toggle("ixo", on); });
  }, true);

  /* ---------- current choice on the right of a heading ---------- */
  function headOf(seg) {
    for (var n = seg.previousElementSibling; n; n = n.previousElementSibling) if (n.matches(".sth,.thh")) return n;
    return null;
  }
  function chip(h) {
    var c = h.querySelector(":scope>.sv");
    if (!c) { c = document.createElement("span"); c.className = "sv"; c.setAttribute("aria-live", "polite"); var rs = h.querySelector(":scope>.rsb"); h.insertBefore(c, rs || null); }
    return c;
  }
  function setChip(h, txt) { var c = chip(h); if (c.textContent !== txt) c.textContent = txt; }
  function paintValues() {
    M.querySelectorAll(".setp:not(#setp-keys) .seg").forEach(function (seg) {
      var h = headOf(seg); if (!h) return;
      var on = seg.querySelector("button[aria-pressed=true]");
      if (!on) { var c0 = h.querySelector(":scope>.sv"); if (c0) c0.remove(); return; }
      setChip(h, (on.textContent || "").replace(/\s+/g, " ").trim());
    });
    M.querySelectorAll("details.sgrp").forEach(function (d) {
      var n = d.querySelectorAll("input.stc:checked").length + (d.querySelector("[data-acv][aria-pressed=true]:not([data-acv=none])") ? 1 : 0);
      var s = d.firstElementChild, c = s.querySelector(":scope>.sv");
      if (!n) { if (c) c.remove(); return; }
      if (!c) { c = document.createElement("span"); c.className = "sv"; s.appendChild(c); }
      var txt = T("On") + (n > 1 ? " · " + n : ""); if (c.textContent !== txt) c.textContent = txt;
    });
  }

  /* ---------- footer: Reset this tab / Reset everything ---------- */
  var foot = document.createElement("div"); foot.className = "setfoot"; M.appendChild(foot);
  var pending = null;
  function curTab() { var t = M.querySelector("[data-settab][aria-selected=true]"); return t ? t.dataset.settab : "look"; }
  function resetsIn(root) {
    return [].slice.call(root.querySelectorAll("[data-rs],[data-pr],[data-lsreset],[data-kball]:not([disabled])"));
  }
  var footKey = "";
  function drawFoot() {
    var tab = curTab(), panel = $("setp-" + tab), has = panel && resetsIn(panel).length > 0;
    var key = tab + "|" + (pending || "") + "|" + (has ? 1 : 0); if (key === footKey && foot.firstChild) return; footKey = key;
    foot.innerHTML = "";
    function btn(txt, cls, fn) { var b = document.createElement("button"); b.type = "button"; b.className = "btn" + (cls ? " " + cls : ""); b.textContent = T(txt); b.addEventListener("click", fn); foot.appendChild(b); return b; }
    if (pending) {
      var q = document.createElement("p"); q.className = "sfq"; q.setAttribute("role", "alert");
      q.textContent = T(pending === "all" ? "Put every setting on every tab back to its default?" : "Put every setting on this tab back to its default?"); foot.appendChild(q);
      var y = btn("Yes, reset", "pri", function () { run(pending); pending = null; drawFoot(); }); btn("Cancel", "", function () { pending = null; drawFoot(); });
      y.focus(); return;
    }
    foot.hidden = false;
    if (has) btn("Reset this tab", "", function () { pending = "tab"; drawFoot(); foot.querySelector(".pri").focus(); });
    var all = btn("Reset everything", "sfd", function () { pending = "all"; drawFoot(); foot.querySelector(".pri").focus(); });
    if (!has) all.classList.add("sfd");
  }
  function run(kind) {
    footKey = "";
    var roots = kind === "all" ? [].slice.call(M.querySelectorAll(".setp")) : [$("setp-" + curTab())];
    roots.forEach(function (r) { if (r) resetsIn(r).forEach(function (b) { try { b.click(); } catch (e) {} }); });
    setTimeout(refresh, 60);
  }
  M.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-settab]")) { pending = null; setTimeout(drawFoot, 0); } });

  /* open sections that hold a place Settings is sent to (a closed group would hide it) */
  if (window.__frGo && !window.__frGo.__ux) {
    var go0 = window.__frGo;
    window.__frGo = function (sel) { try { var el = typeof sel === "string" ? document.querySelector(sel) : sel; if (el && M.contains(el)) openDetails(el); } catch (e) {} return go0.apply(this, arguments); };
    window.__frGo.__ux = 1;
  }

  /* ---------- focus: trapped while open, back to where it was on close ---------- */
  var opener = null, was = false;
  function focusables() {
    return [].filter.call(M.querySelectorAll("a[href],button,input,select,textarea,summary,[tabindex]"), function (el) {
      if (el.disabled || el.tabIndex < 0 || el.closest("[hidden]") || el.type === "hidden") return false;
      return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Tab" || !M.classList.contains("open")) return;
    var f = focusables(); if (!f.length) return;
    var a = document.activeElement, i = f.indexOf(a);
    if (!M.contains(a)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); return; }
    if (e.shiftKey && (i === 0 || i < 0)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
  }, true);
  document.addEventListener("focusin", function (e) {
    if (!M.classList.contains("open") || M.contains(e.target)) return;
    if (e.target.closest && e.target.closest(".modal.open,#frShare,.fr-dlg,[role=dialog][aria-hidden=false],.toast,#toast")) return;
    var f = focusables(); if (f[0]) f[0].focus();
  });
  function onState() {
    var open = M.classList.contains("open");
    if (open && !was) {
      opener = document.activeElement && document.activeElement !== document.body && !M.contains(document.activeElement) ? document.activeElement : null;
      pending = null; footKey = ""; refresh();
    } else if (!open && was) {
      pending = null; var o = opener; opener = null;
      if (!o && M.contains(document.activeElement)) try { document.activeElement.blur(); } catch (e) {}
      if (o && document.contains(o) && o.focus) setTimeout(function () { if (!document.querySelector(".modal.open")) try { o.focus(); } catch (e) {} }, 30);
    }
    was = open;
  }

  /* ---------- keep everything in step ---------- */
  var busy = false, tq = 0, mo;
  function refresh() {
    if (busy) return; busy = true;
    try { buildInfo(); paintValues(); drawFoot(); } catch (e) { console.error(e); }
    if (mo) mo.takeRecords();
    busy = false;
  }
  function later() { if (tq) return; tq = requestAnimationFrame(function () { tq = 0; if (M.classList.contains("open")) refresh(); }); }
  mo = new MutationObserver(function (recs) {
    if (busy) return;
    for (var i = 0; i < recs.length; i++) if (recs[i].target === M && recs[i].attributeName === "class") { onState(); break; }
    if (M.classList.contains("open")) later();
  });
  mo.observe(M, { attributes: true, attributeFilter: ["class", "aria-pressed", "aria-selected", "open"], childList: true, subtree: true });
  M.addEventListener("click", function () { setTimeout(later, 60); });
  M.addEventListener("change", later);
  onState(); if (M.classList.contains("open")) refresh();
})();
