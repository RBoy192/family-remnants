/* Hover a relationship line to get an X that severs it; unconnected cards get a red border until acknowledged.
   Works from the cards on screen (#world .box) and the family data, so it never touches the line drawing code.
   Severing goes through commit(), so history and the Undo toast work as usual. */
(function () {
  "use strict";
  function boot() {
    var F = window.__fr; if (!F || !F.P) return setTimeout(boot, 300);
    if (F.RO || window.__sever) return; window.__sever = true;
    var world = null, layer = null, xb = null, cands = [], pinned = false, busy = false, hideT = 0;

    function pron(p) { return p && p.s === "M" ? "his" : p && p.s === "F" ? "her" : "their"; }
    F.pron = pron;
    function num(s) { return parseFloat(s) || 0; }
    function boxes() {
      var m = new Map(); if (!world) return m;
      world.querySelectorAll(".box[data-id]:not(.ghost):not(.add)").forEach(function (el) {
        var id = el.dataset.id; if (m.has(id) || !F.P.has(id)) return;
        m.set(id, { id: id, el: el, x: num(el.style.left), y: num(el.style.top), w: num(el.style.width), h: num(el.style.height) });
      });
      return m;
    }
    function cam() { var t = world ? new DOMMatrix(getComputedStyle(world).transform) : null; return t ? { z: t.a || 1, x: t.e, y: t.f } : { z: 1, x: 0, y: 0 }; }

    function connected(id) {
      var p = F.P.get(id);
      if (F.parents(id).length || F.partners(id).length || F.children(id).length) return true;
      if ((p.fr || []).length) return true;
      for (var q of F.state.people) if ((q.fr || []).indexOf(id) >= 0) return true;
      return false;
    }

    function build() {
      world = document.getElementById("world");
      if (!world || world.querySelector(".sv-layer")) return;
      var bx = boxes(); cands = [];
      layer = document.createElement("div"); layer.className = "sv-layer"; world.appendChild(layer);
      xb = document.createElement("button"); xb.type = "button"; xb.className = "sv-x"; xb.hidden = true;
      xb.setAttribute("aria-label", "Disconnect"); xb.innerHTML = "&times;"; layer.appendChild(xb);
      var arr = Array.from(bx.values()), n = F.P.size;
      // partner lines: two cards side by side on one row
      arr.forEach(function (a) { arr.forEach(function (b) {
        if (a === b || a.x >= b.x || Math.abs(a.y - b.y) > 4) return;
        var gap = b.x - (a.x + a.w); if (gap < -1 || gap > 44) return;
        if (F.partners(a.id).indexOf(b.id) < 0 || !F.ownOK(a.id) || !F.ownOK(b.id)) return;
        cands.push({ k: "p", a: a.id, b: b.id, x: a.x + a.w + gap / 2, y: a.y + a.h / 2, t: "Disconnect " + F.label(F.P.get(a.id)) + " and " + F.label(F.P.get(b.id)) });
      }); });
      // the short line above (or, tree turned upside down, below) each child
      arr.forEach(function (c) {
        var p = F.P.get(c.id), ps = [p.f, p.m].filter(function (q) { return q && F.P.has(q) && bx.has(q); });
        if (!ps.length || !F.ownOK(c.id)) return;
        var below = ps.every(function (q) { return bx.get(q).y > c.y; });
        cands.push({ k: "c", a: c.id, x: c.x + c.w / 2, y: below ? c.y + c.h + 11 : c.y - 11, t: "Disconnect " + F.label(p) + " from " + pron(p) + " parents" });
      });
      // on a touch screen a tap near a card snaps to the card, so the lines around the selected person simply carry their X
      if (window.matchMedia("(hover: none)").matches) {
        var sel = F.ui && F.ui.sel;
        cands.forEach(function (k) {
          var P = F.P.get(k.a);
          if (!(k.a === sel || k.b === sel || (k.k === "c" && P && (P.f === sel || P.m === sel)))) return;
          var b = document.createElement("button"); b.type = "button"; b.className = "sv-x"; b.title = k.t; b.setAttribute("aria-label", k.t); b.innerHTML = "&times;";
          b.style.left = k.x + "px"; b.style.top = k.y + "px"; b.style.setProperty("--sv", 1 / cam().z); paint(b, k); b._k = k; layer.appendChild(b);
        });
      }
      // unconnected cards
      if (n > 1) arr.forEach(function (c) {
        var p = F.P.get(c.id); if (p.u || p.c || p.nc || connected(c.id) || !F.ownOK(c.id)) return;
        c.el.classList.add("sv-nc");
        var tag = document.createElement("div"); tag.className = "sv-tag"; tag.style.left = c.x + c.w / 2 + "px"; tag.style.top = c.y + "px";
        tag.innerHTML = "<span>No connections</span><button type=\"button\" data-ack=\"" + c.id + "\">Got it</button>";
        layer.appendChild(tag);
      });
    }

    /* colour of the drawn line the X sits on, so the X matches it */
    function paint(b, k) {
      if (k._c === undefined) {
        var sel = k.k === "p" ? "svg.links path.mar" : "svg.links path.kid", best = null, bd = 1e9;
        if (world) world.querySelectorAll(sel).forEach(function (p) { var L; try { L = p.getTotalLength(); } catch (_) { return; } var st = Math.max(5, L / 50); for (var s = 0; s <= L; s += st) { var q = p.getPointAtLength(s), d = Math.hypot(q.x - k.x, q.y - k.y); if (d < bd) { bd = d; best = p; } } });
        k._c = best && bd < 40 ? getComputedStyle(best).stroke : ""; k._w = best && bd < 40 ? parseFloat(getComputedStyle(best).strokeWidth) || 2 : 2;
      }
      if (k._c) b.style.setProperty("--svc", k._c); else b.style.removeProperty("--svc");
      b.style.setProperty("--svw", Math.max(2, Math.min(4, k._w || 2)) + "px");
    }
    function near(cx, cy, r) {
      var c = cam(), st = document.getElementById("stage").getBoundingClientRect();
      var wx = (cx - st.left - c.x) / c.z, wy = (cy - st.top - c.y) / c.z, best = null, bd = r / c.z;
      cands.forEach(function (k) { var d = Math.hypot(k.x - wx, k.y - wy); if (d < bd) { bd = d; best = k; } });
      return best;
    }
    function show(k) {
      clearTimeout(hideT); if (!xb) return;
      paint(xb, k); xb._k = k; xb.hidden = false; xb.title = k.t; xb.setAttribute("aria-label", k.t);
      var c = cam(); xb.style.left = k.x + "px"; xb.style.top = k.y + "px"; xb.style.setProperty("--sv", 1 / c.z);
    }
    function hide(d) { clearTimeout(hideT); hideT = setTimeout(function () { if (xb && !pinned && !xb.matches(":hover")) { xb.hidden = true; xb._k = null; } }, d || 0); }

    document.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse" || e.buttons || !world || !xb || pinned) return;
      if (!e.target.closest || !e.target.closest("#stage") || e.target.closest(".box,.sv-tag")) { hide(120); return; }
      if (e.target === xb) return;
      var k = near(e.clientX, e.clientY, 24); if (k) show(k); else hide(120);
    });
    var down = null;
    document.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest(".sv-x,.sv-tag")) { e.stopPropagation(); return; }   /* keep the page from starting a pan, which would swallow the click */
      if (pinned) { pinned = false; if (xb) xb.hidden = true; }
      down = e.pointerType !== "mouse" && e.target.closest && e.target.closest("#stage") ? { x: e.clientX, y: e.clientY } : null;
    }, true);
    document.addEventListener("pointerup", function (e) {
      if (!down || !world || !xb) return; var d = down; down = null;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || e.target.closest(".box")) return;
      var k = near(e.clientX, e.clientY, 34); if (k) { pinned = true; show(k); setTimeout(function () { pinned = false; hide(0); }, 4000); }
    }, true);

    function sever(k) {
      var S = F.state, before = F.snapshot(), a = F.P.get(k.a), msg;
      if (k.k === "c") {
        var cut = [a.f, a.m].filter(Boolean);
        delete a.f; delete a.m; delete a.ft; delete a.mt; delete a.nc;
        S.fams.forEach(function (f) { f.k = f.k.filter(function (x) { return x !== a.id; }); });
        // an unnamed placeholder parent left with no children goes away too
        cut.forEach(function (q) { var P = F.P.get(q); if (P && P.u && !P.n && !S.people.some(function (x) { return x.f === q || x.m === q; })) { S.people = S.people.filter(function (x) { return x.id !== q; }); S.fams.forEach(function (f) { f.p = f.p.filter(function (x) { return x !== q; }); }); } });
        S.fams = S.fams.filter(function (f) { return f.p.length > 1 || f.k.length; });
        msg = "Disconnected " + F.label(a) + " from " + pron(a) + " parents";
      } else {
        var b = F.P.get(k.b), shared = S.people.some(function (x) { return (x.f === a.id && x.m === b.id) || (x.f === b.id && x.m === a.id); }) || S.fams.some(function (f) { return f.p.indexOf(a.id) >= 0 && f.p.indexOf(b.id) >= 0 && f.k.length; });
        if (shared) { F.toast(F.label(a) + " and " + F.label(b) + " have children together, so they stay linked as parents. Disconnect a child first."); return; }
        S.fams = S.fams.filter(function (f) { return !(f.p.indexOf(a.id) >= 0 && f.p.indexOf(b.id) >= 0); });
        delete a.nc; delete b.nc;
        msg = "Disconnected " + F.label(a) + " and " + F.label(b);
      }
      F.commit(msg, before);
    }

    F.severLink = sever;
    /* a slash cut through the line asks first: "Disconnect A and B?" */
    var ask = null;
    function closeAsk() { if (ask) { ask.remove(); ask = null; } }
    function severAsk(k, x, y) {
      closeAsk(); var d = document.createElement("div"); d.className = "sv-ask"; d.setAttribute("role", "alertdialog");
      d.innerHTML = "<p></p><div><button type=\"button\" data-no>Cancel</button><button type=\"button\" class=\"go\" data-yes>Disconnect</button></div>";
      d.querySelector("p").textContent = (k.t || "Disconnect") + "?"; document.body.appendChild(d); ask = d;
      var w = d.offsetWidth, h = d.offsetHeight, l = Math.max(8, Math.min(x - w / 2, innerWidth - w - 8)), t = y + 22; if (t + h > innerHeight - 8) t = Math.max(8, y - h - 22);
      d.style.left = l + "px"; d.style.top = t + "px"; d.querySelector("[data-no]").focus();
      d.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; e.stopPropagation(); closeAsk(); if (b.hasAttribute("data-yes")) sever(k); });
    }
    F.severAsk = severAsk;
    document.addEventListener("pointerdown", function (e) { if (ask && !ask.contains(e.target)) closeAsk(); }, true);
    document.addEventListener("keydown", function (e) { if (ask && e.key === "Escape") { e.stopPropagation(); closeAsk(); } }, true);
    document.addEventListener("click", function (e) {
      var x = e.target.closest && e.target.closest(".sv-x");
      if (x && x._k) { e.preventDefault(); e.stopPropagation(); var k = x._k, r = x.getBoundingClientRect(); x.hidden = true; x._k = null; pinned = false; severAsk(k, r.left + r.width / 2, r.top + r.height / 2); return; }
      var ack = e.target.closest && e.target.closest("[data-ack]");
      if (ack) { e.preventDefault(); e.stopPropagation(); var p = F.P.get(ack.dataset.ack); if (!p) return; var before = F.snapshot(); p.nc = 1; F.commit("Noted that " + F.label(p) + " has no connections yet", before, true); }
    }, true);

    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#world .box")) setTimeout(function () { var l = document.querySelector(".sv-layer"); if (l) l.remove(); again(); }, 60); });
    // keep the layer in step with every redraw of the tree
    function again() { if (busy) return; busy = true; setTimeout(function () { busy = false; try { build(); } catch (_) {} }, 0); }
    new MutationObserver(function () { var w = document.getElementById("world"); if (w && !w.querySelector(".sv-layer")) again(); }).observe(document.body, { childList: true, subtree: true });
    again();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
