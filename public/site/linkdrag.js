/* Press a card and drag a line to another card to link two people.
   Drag starts as soon as the pointer moves a few pixels; a still press is a click (mouse) or the long-press menu (phone).
   A quick press, a click, a plain drag of the background and the long-press menu are untouched.
   Applies the link the same way the Add form does for someone already in the tree, so history, undo and sync work. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !F.P) { document.addEventListener("DOMContentLoaded", function () { if (window.__fr && window.__fr.P) boot(); }); } else boot();

  function boot() {
    F = window.__fr;
    if (F.RO || window.__linkdrag) return;
    window.__linkdrag = true;
    var SLOP = 8, CARD = ".box[data-id]:not(.ghost):not(.add)", CARDQ = "#world .box[data-id]:not(.ghost):not(.add), #chV .ch-n[data-id]";
    var st = null, svg = null, line = null, pop = null;

    function cid(c) { return (c && c._ldid) || (c && c.dataset.id); }
    function cardAt(x, y) {
      var els = document.elementsFromPoint(x, y);
      for (var i = 0; i < els.length; i++) { var c = els[i].closest && els[i].closest(CARDQ); if (c) { var pe = els[i].closest("#chV [data-pid]"); c._ldid = pe ? pe.getAttribute("data-pid") : null; return c; } if (els[i].closest && els[i].closest(".ctx,.drawer,.ld-pop,.modal")) return null; }
      return null;
    }
    function center(b) { var r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    function editable(id) { return F.P.has(id) && F.ownOK(id); }
    function clearMarks() { document.querySelectorAll(".ld-armed,.ld-target,.ld-bad").forEach(function (e) { e.classList.remove("ld-armed", "ld-target", "ld-bad"); }); }
    function stop() {
      if (st) { clearTimeout(st.t); st = null; }
      clearMarks(); document.documentElement.classList.remove("ld-on");
      if (svg) { svg.remove(); svg = null; line = null; }
    }
    function eatClick() {
      var eat = function (ev) { if (ev.target.closest && ev.target.closest(".ld-pop")) return; ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener("click", eat, true);
      setTimeout(function () { document.removeEventListener("click", eat, true); }, 400);
    }

    document.addEventListener("pointerdown", function (e) {
      if (pop && !pop.contains(e.target)) closePop();
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      var b = e.target.closest && e.target.closest(CARDQ);
      if (!b) return; var pe0 = e.target.closest("#chV [data-pid]"); b._ldid = pe0 ? pe0.getAttribute("data-pid") : null; if (!editable(cid(b))) return;
      stop();
      st = { id: cid(b), box: b, x: e.clientX, y: e.clientY, armed: true, on: false, touch: e.pointerType !== "mouse" };
    }, true);

    document.addEventListener("pointermove", function (e) {
      if (!st || !e.isPrimary) return;
      var moved = Math.hypot(e.clientX - st.x, e.clientY - st.y);
      if (!st.on) {
        if (moved <= (st.touch ? SLOP : 5)) return;
        if (document.querySelector(".ctx")) { stop(); return; }
        st.on = true; document.documentElement.classList.add("ld-on");
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("class", "ld-svg");
        line = document.createElementNS("http://www.w3.org/2000/svg", "path"); svg.appendChild(line);
        var dot = document.createElementNS("http://www.w3.org/2000/svg", "circle"); dot.setAttribute("r", "6"); svg.appendChild(dot); st.dot = dot;
        document.body.appendChild(svg);
      }
      e.preventDefault();
      var c = center(st.box), t = cardAt(e.clientX, e.clientY), tx = e.clientX, ty = e.clientY;
      clearMarks(); st.box.classList.add("ld-armed");
      st.over = null;
      if (t && cid(t) !== st.id) {
        var ok = editable(cid(t));
        t.classList.add(ok ? "ld-target" : "ld-bad");
        if (ok) { st.over = t; var tc = center(t); tx = tc.x; ty = tc.y; }
      }
      var dx = tx - c.x, dy = ty - c.y, bend = Math.min(60, Math.hypot(dx, dy) / 4);
      line.setAttribute("d", "M" + c.x + " " + c.y + " Q" + (c.x + tx) / 2 + " " + ((c.y + ty) / 2 - bend) + " " + tx + " " + ty);
      st.dot.setAttribute("cx", tx); st.dot.setAttribute("cy", ty);
    }, true);

    function finish(e, cancel) {
      if (!st || (e && !e.isPrimary)) return;
      var s = st, over = s.over;
      if (s.on) eatClick();
      var x = e ? e.clientX : 0, y = e ? e.clientY : 0;
      stop();
      if (s.on && !cancel && over && F.P.has(cid(over))) openPop(s.id, cid(over), x, y);
    }
    document.addEventListener("pointerup", function (e) { finish(e, false); }, true);
    document.addEventListener("pointercancel", function (e) { finish(e, true); }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (st) stop(); if (pop) closePop(); } }, true);
    // while a line is being drawn, nothing else should select text or open menus
    document.addEventListener("selectstart", function (e) { if (st && st.on) e.preventDefault(); }, true);
    document.addEventListener("contextmenu", function (e) { if (st && st.on) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

    /* ---------- the question ---------- */
    function closePop() { if (pop) { pop.remove(); pop = null; } }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    var TYPES = [["", "Birth"], ["step", "Step"], ["adopt", "Adoptive"], ["foster", "Foster"]];
    var STAT = [["mar", "Married"], ["civ", "Civil partnership"], ["rel", "Religious marriage only"], ["cus", "Customary marriage"], ["eng", "Engaged"], ["par", "Partners, not married"], ["sep", "Separated"], ["div", "Divorced"], ["ann", "Annulled"], ["wid", "Widowed"]];

    function openPop(a, b, x, y) {
      closePop();
      var A = F.P.get(a), B = F.P.get(b), na = F.label(A), nb = F.label(B);
      pop = document.createElement("div"); pop.className = "ld-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "How are they related?");
      var opts = [["parent", nb + " is " + na + "’s parent"], ["child", nb + " is " + na + "’s child"], ["partner", na + " and " + nb + " are partners"], ["sibling", na + " and " + nb + " are siblings"]];
      pop.innerHTML = '<h4>How are they related?</h4><div class="ld-opts">' + opts.map(function (o, i) { return '<label><input type="radio" name="ldr" value="' + o[0] + '"' + (i ? "" : " checked") + '><span>' + esc(o[1]) + "</span></label>"; }).join("") + '</div><div class="ld-more"></div><div class="ld-err" role="alert"></div><div class="ld-acts"><button type="button" class="btn pri" data-ld="go">Link them</button><button type="button" class="btn" data-ld="no">Cancel</button></div>';
      document.body.appendChild(pop);
      var more = pop.querySelector(".ld-more"), err = pop.querySelector(".ld-err");
      function sel(name, label, list, v) { return "<label>" + label + '<select name="' + name + '">' + list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>"; }
      function role() { return pop.querySelector("input[name=ldr]:checked").value; }
      function fill() {
        var r = role(), h = "";
        if (r === "parent") h = sel("lt", "Type of parent", TYPES, "");
        else if (r === "child") {
          var ps = F.partners(a).filter(function (q) { return F.P.has(q) && q !== b; });
          h = sel("lt", "Type of child", TYPES, "") + (ps.length ? sel("o", "Other parent", ps.map(function (q) { return [q, F.label(F.P.get(q))]; }).concat([["", "Not recorded"]]), ps.length === 1 ? ps[0] : "") : "");
        } else if (r === "partner") h = sel("st", "Relationship", STAT, "mar");
        more.innerHTML = h; err.textContent = "";
      }
      pop.addEventListener("change", function (e) { if (e.target.name === "ldr") fill(); });
      pop.addEventListener("click", function (e) {
        var t = e.target.closest("[data-ld]"); if (!t) return;
        if (t.dataset.ld === "no") { closePop(); return; }
        var v = {}; more.querySelectorAll("select").forEach(function (s) { v[s.name] = s.value; });
        var res = apply(role(), a, b, v);
        if (res.err) { err.textContent = res.err; return; }
        closePop();
      });
      fill();
      var w = pop.offsetWidth, h2 = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
      if (vw > 900) { pop.style.left = Math.max(8, Math.min(x + 12, vw - w - 8)) + "px"; pop.style.top = Math.max(8, Math.min(y + 12, vh - h2 - 8)) + "px"; }
      var f = pop.querySelector("input:checked"); if (f) f.focus({ preventScroll: true });
    }

    /* ---------- applying the link (same rules as the Add form for someone already in the tree) ---------- */
    function ancestors(id) { var seen = new Set(), st2 = [id]; while (st2.length) { var c = F.P.get(st2.pop()); if (!c) continue; [c.f, c.m].forEach(function (q) { if (q && !seen.has(q)) { seen.add(q); st2.push(q); } }); } return seen; }
    function famWith(S, x, y) { return S.fams.find(function (f) { return f.p.includes(x) && (y ? f.p.includes(y) : f.p.length === 1); }); }
    function addKid(S, x, y, kid) { var fam = x && y ? famWith(S, x, y) : famWith(S, x || y); if (!fam) { fam = { p: [x, y].filter(Boolean), k: [] }; S.fams.push(fam); } if (!fam.k.includes(kid)) fam.k.push(kid); }
    function nid() { return "N" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

    /* par becomes a parent of kid. type: "", step, adopt, foster. other: optional second parent id */
    function setParent(S, kid, par, type, other) {
      var K = F.P.get(kid), Pp = F.P.get(par);
      var slot = Pp.s === "F" ? "m" : Pp.s === "M" ? "f" : (!K.f ? "f" : "m");
      if (K[slot]) {
        if (K[slot] === par) return "They are already linked that way.";
        return F.label(K) + " already has a " + (slot === "f" ? "father" : "mother") + " recorded. Open their card to change that.";
      }
      if (K.f === par || K.m === par) return "They are already linked that way.";
      if (par === kid || ancestors(par).has(kid)) return "That would make someone their own ancestor.";
      var os = slot === "f" ? "m" : "f";
      if (other && !K[os]) { var O = F.P.get(other); if (O && other !== kid && !ancestors(other).has(kid)) K[os] = other; }
      K[slot] = par;
      var sk = slot + "t"; if (type) K[sk] = type; else delete K[sk];
      var oth = K[os];
      if (oth) {
        var fam = S.fams.find(function (x) { return x.p.includes(oth) && x.p.includes(par); }) || S.fams.find(function (x) { return x.p.includes(oth) && x.p.length === 1; });
        if (fam) { if (!fam.p.includes(par)) fam.p.push(par); if (!fam.k.includes(kid)) fam.k.push(kid); } else S.fams.push({ p: [oth, par], k: [kid] });
      } else addKid(S, par, null, kid);
      return "";
    }

    function apply(r, a, b, v) {
      var S = F.state, before = F.snapshot(), A = F.P.get(a), B = F.P.get(b), msg = "", e = "";
      if (!A || !B || a === b) return { err: "Pick two different people." };
      if (r === "parent") { e = setParent(S, a, b, v.lt, null); msg = "Linked " + F.label(B) + " as a parent of " + F.label(A); }
      else if (r === "child") { e = setParent(S, b, a, v.lt, v.o); msg = "Linked " + F.label(B) + " as a child of " + F.label(A); }
      else if (r === "partner") {
        var fam = S.fams.find(function (x) { return x.p.includes(a) && x.p.includes(b); });
        if (fam) e = "They are already partners.";
        else {
          fam = { p: [a, b], k: [] }; S.fams.push(fam);
          var k = v.st; if (!k || k === "mar") delete fam.st; else fam.st = k;
          if (["sep", "div", "ann", "wid"].indexOf(k) >= 0) fam.x = 1;
          // children one of them has with no second parent recorded can be shared later from their card
          msg = "Linked " + F.label(A) + " and " + F.label(B) + " as partners";
        }
      } else if (r === "sibling") {
        var ap = A.f || A.m, bp = B.f || B.m;
        if ((A.f && A.f === B.f) || (A.m && A.m === B.m)) e = "They are already siblings.";
        else if (ap && bp) e = "They each have different parents recorded. Link their parents instead.";
        else {
          var src = ap ? A : bp ? B : null, dst = src === A ? B : src === B ? A : null;
          if (!src) {
            var ph = { id: nid() + "P", n: "", s: "M", u: 1, sd: A.sd === "b" ? "s" : A.sd }; S.people.push(ph);
            A.f = ph.id; B.f = ph.id; addKid(S, ph.id, null, a); addKid(S, ph.id, null, b);
          } else {
            if (ancestors(src.id).has(dst.id) || ancestors(dst.id).has(src.id)) e = "That would make someone their own ancestor.";
            else {
              var fa = src.f && F.P.has(src.f) ? src.f : null, mo = src.m && F.P.has(src.m) ? src.m : null;
              if (fa) dst.f = fa; if (mo) dst.m = mo;
              addKid(S, fa, mo, dst.id);
            }
          }
          msg = "Linked " + F.label(A) + " and " + F.label(B) + " as siblings";
        }
      }
      if (e) return { err: e };
      S.fams = S.fams.filter(function (x) { return x.p.length > 1 || x.k.length; });
      F.commit(msg, before);
      return {};
    }
  }
})();
