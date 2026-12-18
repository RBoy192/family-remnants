/* Lock pads for a tree's lock: a number passcode (PIN pad) or a swipe pattern (3x3 dots).
   Used by the My trees page, the locked-tree page, Tools > Passphrase lock and the apps.
   FrLock.mount(box, kind, done)  -> shows a pad; done(secret) gets the secret the worker checks.
   FrLock.setup(box, kind, done)  -> asks twice ("again to confirm") and only then calls done(secret).
   Secrets: a PIN is its digits ("1234"); a pattern is "pattern:0-1-2-5" (dots numbered 0..8, row by row). */
(function () {
  if (window.FrLock) return;
  var CSS = ".frl{display:flex;flex-direction:column;align-items:center;gap:10px;margin:8px 0;user-select:none;-webkit-user-select:none}" +
    ".frl-msg{margin:0;min-height:1.4em;font-size:14px;color:var(--muted,#5b636e);text-align:center}" +
    ".frl-msg.bad{color:var(--err,#a33)}" +
    ".frl-dots{display:flex;gap:10px;min-height:16px;margin:2px 0 4px}" +
    ".frl-dots i{width:13px;height:13px;border-radius:50%;border:2px solid var(--fern,#2f5a46);display:block}" +
    ".frl-dots i.on{background:var(--fern,#2f5a46)}" +
    ".frl-keys{display:grid;grid-template-columns:repeat(3,64px);gap:10px}" +
    ".frl-keys button{height:56px;border-radius:50%;border:1px solid var(--line,#e4e7eb);background:var(--card,#fff);color:var(--ink,#1f2328);font:500 22px Inter,system-ui,sans-serif;cursor:pointer;padding:0;width:64px;margin:0}" +
    ".frl-keys button:active{background:var(--fern,#2f5a46);color:var(--fern-ink,#fff)}" +
    ".frl-keys button.fn{font-size:15px;border-color:transparent;background:none;color:var(--muted,#5b636e)}" +
    ".frl-keys button.ok{background:var(--fern,#2f5a46);border-color:var(--fern,#2f5a46);color:var(--fern-ink,#fff);font-size:20px}" +
    ".frl-keys button:disabled{opacity:.35}" +
    ".frl-grid{position:relative;width:216px;height:216px;touch-action:none;border:1px solid var(--line,#e4e7eb);border-radius:14px;background:var(--card,#fff)}" +
    ".frl-grid svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}" +
    ".frl-grid .nd{position:absolute;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center}" +
    ".frl-grid .nd b{width:14px;height:14px;border-radius:50%;background:var(--muted,#5b636e);opacity:.6;display:block;transition:transform .12s}" +
    ".frl-grid .nd.on b{background:var(--fern,#2f5a46);opacity:1;transform:scale(1.5)}" +
    ".frl-grid.bad .nd.on b{background:var(--err,#a33)}" +
    ".frl-grid line,.frl-grid polyline{stroke:var(--fern,#2f5a46);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;fill:none;opacity:.8}" +
    ".frl-grid.bad polyline{stroke:var(--err,#a33)}";
  function css() { if (document.getElementById("frl-css")) return; var s = document.createElement("style"); s.id = "frl-css"; s.textContent = CSS; document.head.appendChild(s); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function pin(box, done, opt) {
    var val = "", wrap = el("div", "frl"), dots = el("div", "frl-dots"), msg = el("p", "frl-msg", opt.hint || ""), keys = el("div", "frl-keys");
    msg.setAttribute("role", "status");
    function draw() {
      dots.textContent = ""; for (var i = 0; i < Math.max(4, val.length); i++) { var d = el("i"); if (i < val.length) d.className = "on"; dots.appendChild(d); }
      ok.disabled = val.length < 4;
    }
    function add(n) { if (val.length < 12) { val += n; draw(); } }
    function back() { val = val.slice(0, -1); draw(); }
    function send() { if (val.length < 4) return; var v = val; val = ""; draw(); done(v); }
    var ok = el("button", "ok", "✓"); ok.type = "button"; ok.setAttribute("aria-label", "Done");
    "123456789".split("").forEach(function (n) { var b = el("button", "", n); b.type = "button"; b.onclick = function () { add(n); }; keys.appendChild(b); });
    var bk = el("button", "fn", "⌫"); bk.type = "button"; bk.setAttribute("aria-label", "Delete last digit"); bk.onclick = back;
    var z = el("button", "", "0"); z.type = "button"; z.onclick = function () { add("0"); };
    ok.onclick = send;
    keys.appendChild(bk); keys.appendChild(z); keys.appendChild(ok);
    wrap.appendChild(msg); wrap.appendChild(dots); wrap.appendChild(keys); box.appendChild(wrap);
    wrap.tabIndex = -1;
    wrap.addEventListener("keydown", function (e) {
      if (/^\d$/.test(e.key)) { add(e.key); e.preventDefault(); } else if (e.key === "Backspace") { back(); e.preventDefault(); } else if (e.key === "Enter") { send(); e.preventDefault(); }
    });
    draw();
    return { say: function (t, bad) { msg.textContent = t; msg.className = "frl-msg" + (bad ? " bad" : ""); }, reset: function () { val = ""; draw(); }, el: wrap, focus: function () { wrap.focus({ preventScroll: true }); } };
  }

  function pattern(box, done, opt) {
    var wrap = el("div", "frl"), msg = el("p", "frl-msg", opt.hint || ""), grid = el("div", "frl-grid");
    msg.setAttribute("role", "status");
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), line = document.createElementNS(NS, "polyline");
    svg.setAttribute("viewBox", "0 0 216 216"); svg.appendChild(line); grid.appendChild(svg);
    var nodes = [], seq = [], drawing = false, cur = null, lock = false;
    for (var i = 0; i < 9; i++) {
      var n = el("div", "nd"), x = 36 + (i % 3) * 72, y = 36 + Math.floor(i / 3) * 72;
      n.style.left = (x - 22) + "px"; n.style.top = (y - 22) + "px"; n.appendChild(el("b")); n.dataset.i = i; grid.appendChild(n); nodes.push({ e: n, x: x, y: y });
    }
    function pts() { var p = seq.map(function (i) { return nodes[i].x + "," + nodes[i].y; }); if (cur) p.push(cur.x + "," + cur.y); line.setAttribute("points", p.join(" ")); }
    function pos(ev) { var r = grid.getBoundingClientRect(); return { x: (ev.clientX - r.left) * 216 / r.width, y: (ev.clientY - r.top) * 216 / r.height }; }
    function hit(p) { for (var i = 0; i < 9; i++) { var dx = p.x - nodes[i].x, dy = p.y - nodes[i].y; if (dx * dx + dy * dy < 26 * 26 && seq.indexOf(i) < 0) return i; } return -1; }
    function clear() { seq = []; cur = null; nodes.forEach(function (n) { n.e.classList.remove("on"); }); grid.classList.remove("bad"); pts(); }
    function take(i) { if (i < 0) return; seq.push(i); nodes[i].e.classList.add("on"); }
    grid.addEventListener("pointerdown", function (ev) { if (lock) return; clear(); drawing = true; try { grid.setPointerCapture(ev.pointerId); } catch (e) {} var p = pos(ev); take(hit(p)); cur = p; pts(); ev.preventDefault(); });
    grid.addEventListener("pointermove", function (ev) { if (!drawing) return; var p = pos(ev); take(hit(p)); cur = p; pts(); });
    function end() {
      if (!drawing) return; drawing = false; cur = null; pts();
      if (seq.length < 4) { grid.classList.add("bad"); api.say("Join at least 4 dots.", true); lock = true; setTimeout(function () { lock = false; clear(); }, 800); return; }
      var s = "pattern:" + seq.join("-"); lock = true; setTimeout(function () { lock = false; clear(); }, 500); done(s);
    }
    grid.addEventListener("pointerup", end); grid.addEventListener("pointercancel", end);
    wrap.appendChild(msg); wrap.appendChild(grid); box.appendChild(wrap);
    var api = { say: function (t, bad) { msg.textContent = t; msg.className = "frl-msg" + (bad ? " bad" : ""); if (bad) { grid.classList.add("bad"); setTimeout(function () { grid.classList.remove("bad"); }, 800); } }, reset: clear, el: wrap, focus: function () {} };
    return api;
  }

  var FrLock = {
    kinds: { passphrase: "Passphrase", pin: "Passcode", pattern: "Pattern" },
    mount: function (box, kind, done, opt) { css(); box.textContent = ""; return (kind === "pattern" ? pattern : pin)(box, done, opt || {}); },
    setup: function (box, kind, done) {
      css(); box.textContent = ""; var first = null, p;
      function ask(s) {
        if (first == null) { first = s; p.reset(); p.say(kind === "pattern" ? "Draw it again to confirm." : "Enter it again to confirm."); return; }
        if (first !== s) { first = null; p.reset(); p.say("Those didn't match. Start again.", true); return; }
        done(s);
      }
      p = (kind === "pattern" ? pattern : pin)(box, ask, { hint: kind === "pattern" ? "Draw a pattern joining at least 4 dots." : "Choose 4 to 12 digits, then press ✓." });
      return p;
    },
  };
  window.FrLock = FrLock;
})();
