// Voice memories: record someone telling a story, right in the browser, and keep it on their card.
// A recording is a story with an audio file: { id, t, fk, fn, fs, ft, vm: 1, du: seconds }, stored in the
// account's file space like any other file (20 MB per account). Without online storage (the starter tree
// at /start) a short recording is kept inside the tree instead (fd, up to 300 KB).
// Shown in the details pane as "Voice memories" with a player. Reaches the tree through window.__fr.
(function () {
  var S = window.__SITE || {}, F = window.__fr;
  if (S.mode === "view" || !F || !F.docs) return;
  var esc = F.esc, MAX_SEC = 600, LOCAL_KB = 300;
  var isAudio = function (d) { return !!(d && (d.vm || /^audio\//.test(d.ft || "") || /^data:audio\//.test(d.fd || ""))); };
  var mmss = function (s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  var MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function when(d) { var t = parseInt(String(d.id || "").slice(1), 36); if (!(t > 1e12 && t < 4e12)) return ""; var x = new Date(t); return x.getDate() + " " + MN[x.getMonth()] + " " + x.getFullYear(); }
  var canRec = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

  F.docs.push({
    own: isAudio,
    html: function (id) {
      var p = F.P.get(id), vs = ((p && p.docs) || []).filter(isAudio);
      if (!vs.length && F.RO) return "";
      var h = '<div class="rel docs vm-sec"><h3>Voice memories</h3>';
      h += vs.map(function (d) {
        var url = F.fileUrl(d), meta = [d.du ? mmss(d.du) : "", when(d) ? "recorded " + when(d) : ""].filter(Boolean).join(" · ");
        return '<div class="vm-item"><div class="vm-top"><b>' + esc(d.t || "Voice memory") + "</b>" + (meta ? "<span>" + esc(meta) + "</span>" : "") + "</div>" +
          (url ? '<audio controls preload="none" src="' + esc(url) + '"></audio>' : '<p class="vm-off">This recording only opens for the tree\'s owner and edit links.</p>') +
          (F.RO ? "" : '<div class="vm-acts">' + (url ? '<a href="' + esc(url) + '" download="' + esc(d.fn || "voice-memory") + '">Download</a>' : "") + '<button type="button" class="lnk" data-deldoc="' + esc(id + "|" + d.id) + '">Remove</button></div>') + "</div>";
      }).join("");
      if (!F.RO) h += '<button type="button" class="lnk add" data-vmrec="' + esc(id) + '">+ Record a voice memory</button>';
      return h + "</div>";
    }
  });

  // ---- the recorder ----
  var R = null; // { id, rec, stream, chunks, t0, timer, blob, type, du, ctx, an }
  function mime() {
    var list = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
    for (var i = 0; i < list.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i];
    return "";
  }
  function limit() { return F.fileSpace() ? MAX_SEC : 45; }
  // o (optional, from interview.js): { t: title to start with, iq: interview question id, q: the question to show, done(), back() }
  function openRec(id, o) {
    cleanup();
    var p = F.P.get(id); if (!p) return;
    o = o || {};
    R = { id: id, o: o };
    var sp = F.fileSpace();
    F.openG((o.q ? '<h2>Record their answer</h2><p class="iv-recq">' + esc(o.q) + '</p><p>For ' + esc(F.label(p)) + '. ' : '<h2>Record a voice memory</h2><p>For ' + esc(F.label(p)) + '. Ask them to tell a story in their own words: how they met, where they grew up, a recipe, a song. ') + (sp ? "Up to 10 minutes; the recording goes in your online storage." : "Up to 45 seconds here; make an account for longer recordings.") + '</p>' +
      '<div class="vm-rec" id="vmRec"><button type="button" class="vm-big" id="vmGo" aria-label="Start recording"' + (canRec ? "" : " disabled") + '><i></i></button><div class="vm-info"><b id="vmT">0:00</b><span id="vmS">' + (canRec ? "Press the red button to start." : "This browser can't record. Upload a recording instead.") + '</span><div class="vm-lvl" aria-hidden="true">' + new Array(24).join("<i></i>") + "</div></div></div>" +
      '<audio controls id="vmPrev" hidden></audio>' +
      '<form class="ed" id="vmF" data-own="1" novalidate><label>Title<input type="text" name="t" maxlength="80" placeholder="For example: The day we arrived" value="' + esc(o.t || "") + '"></label>' +
      '<p class="vm-up">Or <label class="lnk">upload a recording<input type="file" id="vmFile" accept="audio/*" hidden></label> you already have.</p>' + F.spaceBar() +
      '<div class="err" id="vmErr"></div><div class="acts"><button class="btn pri" type="submit" id="vmSave" disabled>Save</button><button class="btn" type="button" data-gclose="1">Cancel</button></div></form>');
  }
  function status(t) { var s = document.getElementById("vmS"); if (s) s.textContent = t; }
  function start() {
    if (!R) return; var err = document.getElementById("vmErr"); if (err) err.textContent = "";
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
      if (!R || !document.getElementById("vmRec")) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      var type = mime(), rec;
      try { rec = new MediaRecorder(stream, Object.assign(type ? { mimeType: type } : {}, { audioBitsPerSecond: F.fileSpace() ? 48000 : 32000 })); } catch (e) { rec = new MediaRecorder(stream); }
      R.stream = stream; R.rec = rec; R.chunks = []; R.blob = null; R.t0 = Date.now();
      rec.ondataavailable = function (e) { if (e.data && e.data.size) R.chunks.push(e.data); };
      rec.onstop = function () {
        if (!R) return;
        R.type = (rec.mimeType || type || "audio/webm").split(";")[0];
        R.blob = new Blob(R.chunks, { type: R.type }); R.du = Math.round((Date.now() - R.t0) / 1000);
        var a = document.getElementById("vmPrev"); if (a) { a.src = URL.createObjectURL(R.blob); a.hidden = false; }
        var sv = document.getElementById("vmSave"); if (sv) sv.disabled = false;
        status("Listen back, give it a title, then Save. Or record again.");
        releaseMic();
      };
      rec.start(1000);
      try { var C = window.AudioContext || window.webkitAudioContext; R.ctx = new C(); var src = R.ctx.createMediaStreamSource(stream); R.an = R.ctx.createAnalyser(); R.an.fftSize = 256; src.connect(R.an); } catch (e) {}
      var go = document.getElementById("vmGo"); go.classList.add("on"); go.setAttribute("aria-label", "Stop recording");
      document.getElementById("vmPrev").hidden = true; document.getElementById("vmSave").disabled = true;
      status("Recording… press the button again to stop.");
      R.timer = setInterval(tick, 100);
    }, function () {
      var err = document.getElementById("vmErr"); if (err) err.textContent = "The microphone isn't available. Allow microphone access for this site in your browser, then try again.";
    });
  }
  function tick() {
    if (!R || !R.rec) return;
    if (!document.getElementById("vmRec")) { cleanup(); return; } // the window was closed
    var s = (Date.now() - R.t0) / 1000, T = document.getElementById("vmT");
    if (T) T.textContent = mmss(s) + " / " + mmss(limit());
    if (R.an) {
      var a = new Uint8Array(R.an.fftSize); R.an.getByteTimeDomainData(a);
      var m = 0; for (var i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - 128));
      var bars = document.querySelectorAll(".vm-lvl i"), on = Math.round(Math.min(1, m / 64) * bars.length);
      bars.forEach(function (b, j) { b.classList.toggle("on", j < on); });
    }
    if (s >= limit()) stop();
  }
  function stop() {
    if (!R || !R.rec) return;
    clearInterval(R.timer); R.timer = 0;
    if (R.rec.state !== "inactive") R.rec.stop();
    var go = document.getElementById("vmGo"); if (go) { go.classList.remove("on"); go.setAttribute("aria-label", "Record again"); }
    document.querySelectorAll(".vm-lvl i").forEach(function (b) { b.classList.remove("on"); });
  }
  function releaseMic() {
    if (!R) return;
    if (R.stream) R.stream.getTracks().forEach(function (t) { t.stop(); });
    if (R.ctx) try { R.ctx.close(); } catch (e) {}
    R.stream = null; R.ctx = null; R.an = null;
  }
  function cleanup() {
    if (!R) return;
    clearInterval(R.timer);
    if (R.rec && R.rec.state !== "inactive") { R.rec.onstop = null; try { R.rec.stop(); } catch (e) {} }
    releaseMic(); R = null;
  }
  function fromFile(file) {
    if (!R || !file) return;
    if (!/^audio\//.test(file.type)) { document.getElementById("vmErr").textContent = "That isn't a sound file."; return; }
    if (R.rec && R.rec.state !== "inactive") stop();
    R.blob = file; R.type = file.type; R.fname = file.name; R.du = 0;
    var a = document.getElementById("vmPrev"); a.src = URL.createObjectURL(file); a.hidden = false;
    a.onloadedmetadata = function () { if (R && isFinite(a.duration)) R.du = Math.round(a.duration); };
    var t = document.querySelector("#vmF [name=t]"); if (t && !t.value) t.value = file.name.replace(/\.[^.]+$/, "").slice(0, 80);
    document.getElementById("vmSave").disabled = false; status("Listen back, give it a title, then Save.");
  }
  async function save(form) {
    if (!R || !R.blob) return;
    var p = F.P.get(R.id); if (!p) return;
    var err = function (t) { document.getElementById("vmErr").textContent = t; };
    var title = (form.querySelector("[name=t]").value || "").trim().slice(0, 80) || "Voice memory";
    var ext = /mp4|m4a|aac/.test(R.type) ? "m4a" : /ogg/.test(R.type) ? "ogg" : /mpeg|mp3/.test(R.type) ? "mp3" : /wav/.test(R.type) ? "wav" : "webm";
    var d0 = new Date(), fn = R.fname || ("voice-memory-" + d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0") + "." + ext);
    var doc = { id: "D" + Date.now().toString(36), t: title, vm: 1 };
    if (R.o && R.o.iq) doc.iq = R.o.iq;
    if (R.du) doc.du = R.du;
    var sp = F.fileSpace(), btn = document.getElementById("vmSave");
    if (sp) {
      if (R.blob.size > sp.max) return err("That recording is over " + F.mbTxt(sp.max) + ". Record a shorter one.");
      if (sp.used + R.blob.size > sp.cap) return err("There isn't enough space left (" + F.mbTxt(sp.used) + " of " + F.mbTxt(sp.cap) + " used). Remove a file you don't need first.");
      btn.disabled = true; btn.textContent = "Uploading…";
      try {
        var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": R.type || "audio/webm", "x-file-name": encodeURIComponent(fn) }, body: R.blob });
        var j = await r.json().catch(function () { return {}; });
        if (!r.ok) throw Object.assign(new Error(j.error || "upload"), { j: j });
        doc.fk = j.id; doc.fs = j.size; doc.ft = j.type; doc.fn = fn; sp.used = j.used;
      } catch (x) {
        btn.disabled = false; btn.textContent = "Save";
        var c = x.message;
        return err(c === "quota" ? "There isn't enough space left (" + F.mbTxt(x.j.used) + " of " + F.mbTxt(x.j.cap) + " used). Remove a file you don't need first." : c === "too_big" ? "That recording is over " + F.mbTxt(sp.max) + "." : c === "need_name" ? "Reload the page and give your name first." : "The recording did not upload. Check your connection and try again.");
      }
    } else {
      if (R.blob.size > LOCAL_KB * 1024) return err("That recording is over " + LOCAL_KB + " KB. Make an account to keep longer recordings.");
      doc.fd = await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(""); }; fr.readAsDataURL(R.blob); });
      doc.fn = fn; doc.ft = R.type;
      if (!doc.fd) return err("The recording could not be read. Try again.");
    }
    var before = F.snapshot(), id = R.id, o = R.o || {};
    p.docs = p.docs || []; p.docs.push(doc);
    cleanup();
    if (o.done) { F.commit((o.iq ? "Recorded an interview answer for " : "Added a voice memory for ") + F.label(p), before); o.done(doc); return; }
    F.closeG(); F.commit("Added a voice memory for " + F.label(p), before); F.showPane(); F.openDrawer(id);
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("[data-vmrec]"))) { openRec(b.dataset.vmrec); return; }
    if (t.closest("#vmGo")) { if (R && R.rec && R.rec.state === "recording") stop(); else start(); return; }
    if (R && t.closest("[data-gclose]") && R.o && R.o.back) { var back = R.o.back; cleanup(); e.stopImmediatePropagation(); back(); return; }
    if (R && (t.closest("[data-gclose]") || t.closest("#gX"))) cleanup();
  }, true);
  window.__frVoice = { open: openRec, can: canRec, isAudio: isAudio };
  // Chrome's own recordings carry no length, so the player shows no time: one jump to the end finds it
  document.addEventListener("loadedmetadata", function (e) {
    var a = e.target; if (!a || a.tagName !== "AUDIO" || !a.closest || !a.closest(".vm-item, #vmRec, #gBody") || a.duration !== Infinity) return;
    var back = function () { a.removeEventListener("durationchange", back); a.currentTime = 0; };
    a.addEventListener("durationchange", back); a.currentTime = 1e101;
  }, true);
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "vmFile") fromFile(e.target.files[0]); });
  document.addEventListener("submit", function (e) { if (e.target && e.target.id === "vmF") { e.preventDefault(); save(e.target); } });

  var css = document.createElement("style");
  css.textContent = [
    ".vm-item{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:4px 0;font-size:13.5px}",
    ".vm-top{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:10px;align-items:baseline}",
    ".vm-top b{font-weight:600}",
    ".vm-top span{color:var(--mute);font-size:12px}",
    ".vm-acts a{color:var(--fern)}",
    ".vm-item audio{display:block;width:100%;height:36px;margin-top:6px}",
    ".vm-off{margin:6px 0 0;color:var(--mute);font-size:12.5px}",
    ".vm-acts{display:flex;gap:12px;align-items:center;margin-top:6px;font-size:12.5px}",
    ".rel.vm-sec .vm-acts .lnk{display:inline;width:auto;min-height:0;margin:0;padding:0;border-radius:0;font:12.5px Inter,system-ui,sans-serif;color:var(--fern);text-decoration:underline}",
    ".rel.vm-sec .vm-acts .lnk:hover{background:none}",
    ".vm-rec{display:flex;align-items:center;gap:18px;margin:6px 0 14px;padding:16px;border:1px solid var(--frame);border-radius:12px;background:var(--paper)}",
    ".vm-big{flex:none;width:64px;height:64px;border-radius:50%;border:2px solid var(--frame);background:var(--card);display:grid;place-items:center;cursor:pointer}",
    ".vm-big:disabled{opacity:.5;cursor:not-allowed}",
    ".vm-big i{width:26px;height:26px;border-radius:50%;background:#c2412d;transition:border-radius .2s,width .2s,height .2s}",
    ".vm-big.on{border-color:#c2412d;animation:vmPulse 1.6s ease-in-out infinite}",
    ".vm-big.on i{width:20px;height:20px;border-radius:4px}",
    "@keyframes vmPulse{50%{box-shadow:0 0 0 7px color-mix(in srgb,#c2412d 22%,transparent)}}",
    "@media (prefers-reduced-motion:reduce){.vm-big.on{animation:none}}",
    ".vm-info{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}",
    ".vm-info b{font:600 22px/1 'Source Serif 4',Georgia,serif;font-variant-numeric:tabular-nums;color:var(--ink)}",
    ".vm-info span{color:var(--mute);font-size:13px}",
    ".vm-lvl{display:flex;gap:3px;height:14px;align-items:flex-end;margin-top:2px}",
    ".vm-lvl i{flex:1;max-width:8px;height:100%;border-radius:2px;background:var(--line)}",
    ".vm-lvl i.on{background:var(--fern)}",
    "#vmPrev{display:block;width:100%;margin:0 0 12px}#vmPrev[hidden]{display:none}",
    ".vm-up{margin:4px 0 10px;font-size:13px;color:var(--mute)}",
    ".vm-up .lnk{color:var(--fern);text-decoration:underline;cursor:pointer;display:inline}"
  ].join("\n");
  document.head.appendChild(css);
})();
