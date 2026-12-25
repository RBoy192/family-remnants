/* Arabic-first extras (public/site/arabic.js)
 *  - Settings > Language > "Family words": which Arabic dialect the kin words (son, wife, grandmother ...) are written in.
 *    Standard, Gulf, Iraqi, Levantine, Egyptian, Maghrebi. Only the kin words change (public/site/ar-words.json,
 *    first draft, needs native review); every other word stays Standard. The choice is per device (family-archive-arwords).
 *  - "Default for this family": the tree's owner or editor picks the words everyone opening the tree gets until they choose their own
 *    (state.aw in the tree). i18n.js reads window.__frArDefault.
 * The Arabic dictionary, right-to-left layout, Hijri-first dates and name search live in i18n.js, dates.js and tree.js. */
(function () {
  "use strict";
  var I = function () { return window.__i18n; }, F = function () { return window.__fr; };
  var NAMES = [["std", "Standard (Fusha)"], ["gulf", "Gulf"], ["iraqi", "Iraqi"], ["levant", "Levantine"], ["egypt", "Egyptian"], ["maghreb", "Maghrebi"]];
  function personal() { try { return localStorage.getItem("family-archive-arwords"); } catch (e) { return null; } }
  function opts(sel, first) {
    return (first ? '<option value="">' + first + "</option>" : "") + NAMES.map(function (n) { return '<option value="' + n[0] + '"' + (n[0] === sel ? " selected" : "") + ">" + n[1] + "</option>"; }).join("");
  }
  function canSetDefault() { var f = F(); return !!(f && f.state && !f.RO && f.OWN === null); }
  function sync() { /* the tree's default into i18n.js */
    var f = F(), a = (f && f.state && f.state.aw) || "";
    if (a === (window.__frArDefault || "")) return;
    window.__frArDefault = a;
    if (I() && I().lang === "ar" && personal() === null) I().reload();
  }
  function paint() {
    var ls = document.getElementById("langS"), sec = ls && ls.closest("section"), mine = document.getElementById("arWords");
    if (!sec) return;
    var ar = I() && I().lang === "ar";
    if (!ar) { if (mine) mine.remove(); return; }
    if (mine) return;
    mine = document.createElement("section"); mine.id = "arWords"; mine.setAttribute("data-bsa", "1");
    var p = personal(), cur = p === null ? "" : p, own = canSetDefault();
    mine.innerHTML = '<div class="sth" style="margin-top:14px">Family words</div>'
      + '<p style="margin:0 0 6px;font-size:12.5px;color:var(--mute)">Pick how the family words are written in Arabic: son, wife, grandmother and so on. Only these words change. The word lists are a first draft and still need review by native speakers.</p>'
      + '<select id="arWordsSel" aria-label="Family words" style="min-width:220px">' + opts(cur, "Use the family default") + "</select>"
      + (own ? '<div class="sth" style="margin-top:14px">Default for this family</div><p style="margin:0 0 6px;font-size:12.5px;color:var(--mute)">Everyone who opens this tree sees these words until they choose their own.</p><select id="arWordsDef" aria-label="Default for this family" style="min-width:220px">' + opts((F().state.aw) || "std") + "</select>" : "");
    sec.parentNode.insertBefore(mine, sec.nextSibling);
    if (I() && I().scan) I().scan(mine);
    mine.addEventListener("change", function (e) {
      if (e.target.id === "arWordsSel") I().setWords(e.target.value === "" ? null : e.target.value);
      else if (e.target.id === "arWordsDef") {
        var f = F(), v = e.target.value === "std" ? "" : e.target.value, b = f.snapshot();
        if (v) f.state.aw = v; else delete f.state.aw;
        f.commit("Set the family words for this tree", b);
        sync();
      }
    });
  }
  new MutationObserver(function () { paint(); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("fr-lang", function () { var m = document.getElementById("arWords"); if (m) m.remove(); paint(); });
  window.addEventListener("fr-late", function () { sync(); setTimeout(sync, 1500); });
  sync(); paint();
})();
