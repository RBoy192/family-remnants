/* Right-click a person: "Add a file…" (loaded by siteTag in src/worker.js, also inside the Windows and Android apps).
 * Pick one or more files and they are saved straight into that person's Stories and documents, the same place
 * "Add a story or document" puts them. With online storage (the website, and the apps once logged in) the file goes to
 * the account's file space; otherwise a small file (up to 300 KB) is kept inside the tree. A picture added this way
 * also becomes the photo on the person's card, exactly like one added from the story form. */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || window.__frAddFile) return;
  window.__frAddFile = true;
  var S = window.__SITE || {};
  var LOCAL_KB = 300;

  function add(m) {
    if (!m || !m.dataset || !m.dataset.pid || m.querySelector("[data-afile]")) return;
    var id = m.dataset.pid;
    if (S.mode === "view" || F.RO || !F.ownOK(id)) return;
    var b = document.createElement("button");
    b.type = "button"; b.setAttribute("role", "menuitem"); b.setAttribute("data-afile", id); b.textContent = "Add a file…";
    var more = m.querySelector(':scope > .ctxsubw[data-grp="more"]'), story = m.querySelector(':scope > button[data-ctx="story"]');
    m.insertBefore(b, more || story || null);
  }
  new MutationObserver(function (list) {
    list.forEach(function (r) { [].forEach.call(r.addedNodes, function (n) { if (n.id === "ctx") add(n); }); });
  }).observe(document.body, { childList: true });

  function read(file) {
    return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { ok(""); }; r.readAsDataURL(file); });
  }
  async function save(id, file) {
    var p = F.P.get(id); if (!p) return;
    var fd = "", fk = "", fs = 0, ft = "", space = F.fileSpace();
    if (space) {
      if (file.size > space.max) throw new Error("That file is over " + F.mbTxt(space.max) + ". Share it by link instead.");
      if (space.used + file.size > space.cap) throw new Error("There isn't enough space left (" + F.mbTxt(space.used) + " of " + F.mbTxt(space.cap) + " used).");
      var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": file.type || "application/octet-stream", "x-file-name": encodeURIComponent(file.name) }, body: file });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error === "quota" ? "There isn't enough space left in your file storage." : j.error === "too_big" ? "That file is too big. Share it by link instead." : j.error === "offline" || r.status === 503 ? "You are offline. Try again when you are connected." : "The file could not be saved.");
      fk = j.id; fs = j.size; ft = j.type; space.used = j.used;
    } else {
      if (file.size > LOCAL_KB * 1024) throw new Error("That file is over " + LOCAL_KB + " KB. Log in so files go to your online storage, or share it by link.");
      fd = await read(file);
      if (!fd) throw new Error("The file could not be read.");
    }
    var before = F.snapshot(), title = file.name.replace(/\.[^.]{1,6}$/, "").slice(0, 80) || "File";
    p.docs = p.docs || [];
    p.docs.push(Object.assign({ id: "D" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), t: title }, fk ? { fk: fk, fn: file.name, fs: fs, ft: ft } : { fd: fd, fn: file.name }));
    F.commit("Added a file for " + F.label(p), before);
  }
  function pick(id) {
    var inp = document.createElement("input");
    inp.type = "file"; inp.multiple = true; inp.style.cssText = "position:fixed;left:-9999px";
    document.body.appendChild(inp);
    inp.addEventListener("change", async function () {
      var files = [].slice.call(inp.files || []); inp.remove();
      if (!files.length) return;
      F.toast(files.length > 1 ? "Adding " + files.length + " files…" : "Adding " + files[0].name + "…");
      var done = 0;
      for (var i = 0; i < files.length; i++) {
        try { await save(id, files[i]); done++; } catch (e) { F.toast(files[i].name + ": " + (e && e.message || "could not be added")); }
      }
      if (done) { F.showPane(); F.openDrawer(id); F.toast(done > 1 ? done + " files added" : "File added"); }
    });
    inp.click();
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("[data-afile]");
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var id = b.getAttribute("data-afile"); F.hideCtx(); pick(id);
  }, true);
})();
