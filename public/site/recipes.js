// Family recipes (a Plus feature): a recipe on a person's card, with a photo of the handwritten card.
// A recipe is a story document { id, t, rc: 1, ing, x (method), fr (who it is from), sv (serves), fk/fn/fs/ft or fd (the photo) }.
// Shown in the details pane as "Family recipes". Reaches the tree through window.__fr, like voice.js.
(function () {
  "use strict";
  var S = window.__SITE || {}, F = window.__fr;
  if (!F || !F.docs) return;
  var esc = F.esc, LOCAL_KB = 300;
  var isRc = function (d) { return !!(d && d.rc); };
  var nl = function (s) { return esc(s).replace(/\n/g, "<br>"); };

  F.docs.push({
    own: isRc,
    html: function (id) {
      var p = F.P.get(id), rs = ((p && p.docs) || []).filter(isRc);
      if (!rs.length && (F.RO || S.mode === "view")) return "";
      var h = '<div class="rel docs rc-sec"><h3>Family recipes</h3>';
      h += rs.map(function (d) {
        var url = (d.fk || d.fd) ? F.fileUrl(d) : "", meta = [d.fr ? "From " + d.fr : "", d.sv ? "Serves " + d.sv : ""].filter(Boolean).join(" · ");
        return '<details class="doc rc-item"><summary>' + esc(d.t || "Recipe") + "</summary>" +
          (meta ? '<p class="rc-meta">' + esc(meta) + "</p>" : "") +
          (url ? '<a class="rc-card" href="' + esc(url) + '" target="_blank" rel="noopener"><img src="' + esc(url) + '" alt="' + esc("Recipe card: " + (d.t || "")) + '" loading="lazy"></a>' : (d.fk ? '<p class="rc-meta">The card photo only opens for the tree\'s owner and edit links.</p>' : "")) +
          (d.ing ? "<h4>Ingredients</h4><p>" + nl(d.ing) + "</p>" : "") +
          (d.x ? "<h4>Method</h4><p>" + nl(d.x) + "</p>" : "") +
          (F.RO ? "" : '<div class="dl"><button type="button" class="lnk" data-rcedit="' + esc(id + "|" + d.id) + '">Edit</button><button type="button" class="lnk" data-deldoc="' + esc(id + "|" + d.id) + '">Remove</button></div>') + "</details>";
      }).join("");
      if (!F.RO && S.mode !== "view") h += '<button type="button" class="lnk add" data-rcadd="' + esc(id) + '">+ Add a family recipe</button>';
      return h + "</div>";
    }
  });

  var cur = null; // { id, doc|null, file }
  function open(id, did) {
    var p = F.P.get(id); if (!p) return;
    var d = did ? (p.docs || []).filter(function (x) { return x.id === did; })[0] : null;
    cur = { id: id, doc: d || null, file: null };
    var v = function (k) { return d && d[k] ? esc(d[k]) : ""; };
    F.openG('<h2>' + (d ? "Edit recipe" : "Add a family recipe") + '</h2><p>For ' + esc(F.label(p)) + '. Type it out, or just add a photo of the handwritten card, or both.</p>' +
      '<form class="ed" id="rcF" data-own="1" novalidate>' +
      '<label>Name of the dish<input type="text" name="t" maxlength="80" placeholder="For example: Sunday stew" value="' + v("t") + '"></label>' +
      '<label>Whose recipe is it?<input type="text" name="fr" maxlength="80" placeholder="For example: Grandma\'s kitchen" value="' + v("fr") + '"></label>' +
      '<label>Serves<input type="text" name="sv" maxlength="20" value="' + v("sv") + '"></label>' +
      '<label>Ingredients<textarea name="ing" rows="5" maxlength="4000" placeholder="One per line">' + (d && d.ing ? esc(d.ing) : "") + '</textarea></label>' +
      '<label>Method<textarea name="x" rows="6" maxlength="8000">' + (d && d.x ? esc(d.x) : "") + '</textarea></label>' +
      '<label>Photo of the recipe card' + (d && (d.fk || d.fd) ? " (leave empty to keep the current one)" : "") + '<input type="file" name="f" accept="image/*"></label>' +
      (F.fileSpace() ? F.spaceBar() : "") +
      '<div class="err" id="rcErr"></div><div class="acts"><button class="btn pri" type="submit" id="rcSave">Save</button><button class="btn" type="button" data-gclose="1">Cancel</button></div></form>');
  }
  function readUrl(file) { return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { ok(""); }; r.readAsDataURL(file); }); }
  async function save(form) {
    if (!cur) return;
    var p = F.P.get(cur.id); if (!p) return;
    var err = function (t) { document.getElementById("rcErr").textContent = t; var b = document.getElementById("rcSave"); if (b) { b.disabled = false; b.textContent = "Save"; } };
    var g = function (n) { return (form.querySelector("[name=" + n + "]").value || "").trim(); };
    var file = form.querySelector("[name=f]").files[0];
    var f = { t: g("t").slice(0, 80), fr: g("fr").slice(0, 80), sv: g("sv").slice(0, 20), ing: g("ing").slice(0, 4000), x: g("x").slice(0, 8000) };
    if (!f.t) return err("Give the dish a name.");
    if (!f.ing && !f.x && !file && !(cur.doc && (cur.doc.fk || cur.doc.fd))) return err("Add the ingredients, the method or a photo of the card.");
    var btn = document.getElementById("rcSave"); btn.disabled = true; btn.textContent = "Saving…";
    var ph = null, sp = F.fileSpace();
    if (file) {
      if (!/^image\//.test(file.type)) return err("That isn't a picture.");
      if (sp) {
        if (file.size > sp.max) return err("That photo is over " + F.mbTxt(sp.max) + ".");
        if (sp.used + file.size > sp.cap) return err("There isn't enough space left (" + F.mbTxt(sp.used) + " of " + F.mbTxt(sp.cap) + " used).");
        try {
          var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": file.type, "x-file-name": encodeURIComponent(file.name) }, body: file });
          var j = await r.json().catch(function () { return {}; });
          if (!r.ok) return err(j.error === "quota" ? "There isn't enough space left in your file storage." : "The photo did not upload. Check your connection and try again.");
          ph = { fk: j.id, fs: j.size, ft: j.type, fn: file.name }; sp.used = j.used;
        } catch (e) { return err("The photo did not upload. Check your connection and try again."); }
      } else {
        if (file.size > LOCAL_KB * 1024) return err("That photo is over " + LOCAL_KB + " KB. Make an account to keep bigger photos.");
        var fd = await readUrl(file); if (!fd) return err("The photo could not be read.");
        ph = { fd: fd, fn: file.name, ft: file.type };
      }
    }
    var before = F.snapshot(), id = cur.id, d = cur.doc;
    p.docs = p.docs || [];
    if (d) { Object.assign(d, f); if (ph) { delete d.fk; delete d.fd; Object.assign(d, ph); } }
    else p.docs.push(Object.assign({ id: "D" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), rc: 1 }, f, ph || {}));
    cur = null;
    F.closeG(); F.commit((d ? "Edited a recipe for " : "Added a recipe for ") + F.label(p), before); F.showPane(); F.openDrawer(id);
  }
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest("[data-rcadd]"))) { open(b.dataset.rcadd); return; }
    if ((b = t.closest("[data-rcedit]"))) { var a = b.dataset.rcedit.split("|"); open(a[0], a[1]); return; }
  }, true);
  document.addEventListener("submit", function (e) { if (e.target && e.target.id === "rcF") { e.preventDefault(); save(e.target); } });

  var css = document.createElement("style");
  css.textContent = [
    ".rc-item{margin:4px 0}.rc-item h4{margin:10px 0 2px;font:600 12px Inter,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--mute)}",
    ".rc-meta{color:var(--mute);font-size:12.5px;margin:4px 0}",
    ".rc-card{display:block;margin:6px 0}.rc-card img{display:block;max-width:100%;border:1px solid var(--frame);border-radius:8px}",
    "#rcF textarea{width:100%;font:inherit}"
  ].join("\n");
  document.head.appendChild(css);
})();
