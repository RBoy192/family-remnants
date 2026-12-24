/* Quick tour: 9 short chapters that point at the real buttons, plus a "What's new" run.
   Opened from Settings > Account ("Show the tour again") and on a first visit.
   The page's own tour(i) hands over to window.__frTour when this file has loaded. */
(function () {
  "use strict";
  var F = window.__fr; if (!F || window.__frTour) return;
  var S = window.__SITE || {};
  var KEY = "family-archive-tour2", OLD = "family-archive-tour", NEWV = 5;
  var TOUCH = matchMedia("(pointer: coarse)").matches, MAC = /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent || "");
  var MOD = MAC ? "⌘" : "Ctrl";
  var $ = function (s) { return document.querySelector(s); };
  function w(desk, phone) { return TOUCH ? phone : desk; }
  function k(s) { return "<kbd>" + s + "</kbd>"; }
  function small() { return innerWidth <= 900; }
  function uiz() { if (!document.documentElement.classList.contains("uiz")) return 1; var z = typeof window.__uiz === "function" ? +window.__uiz() : +getComputedStyle(document.documentElement).getPropertyValue("--uiz"); return z > 0 ? z : 1; }

  /* ---- who is looking ---- */
  function view() { return S.mode === "view" || S.role === "view" || (F.RO && !F.OWN); }
  function own() { return !!F.OWN || S.role === "own"; }
  function owner() { return S.mode === "owner"; }
  function local() { return !S.mode || S.mode === "local"; }
  function lite() { return document.documentElement.classList.contains("fr-lite"); }
  function full() { return !lite(); }

  /* ---- finding things on the page ---- */
  function shown(el) { if (!el) return false; var r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; }
  function boxes() { return Array.prototype.filter.call(document.querySelectorAll("#world .box[data-id]:not(.ghost)"), shown); }
  function mainBox() { var b = boxes(); var id = F.ui && F.ui.sel; return b.filter(function (x) { return x.dataset.id === id; })[0] || b.filter(function (x) { return x.classList.contains("focus"); })[0] || b[0] || null; }
  function otherBox() { var m = mainBox(), b = boxes(); return b.filter(function (x) { return x !== m && x.dataset.id !== (m && m.dataset.id); })[0] || m; }
  function nm(el) { var id = el && el.dataset.id, p = id && F.P && F.P.get(id); return p ? F.esc(String(p.n || "").split(" ")[0] || "them") : "them"; }
  function treePage() { if (F.ui && F.ui.page !== "tree") { var b = $('.side [data-page="tree"]'); if (b) b.click(); } }
  function closeAll() { try { chartBack(); } catch (e) {} try { F.closeSettings && F.closeSettings(); } catch (e) {} try { F.hideCtx && F.hideCtx(); } catch (e) {} try { F.closeG(); } catch (e) {} var a = $(".app"); if (a) a.classList.remove("mopen"); }
  function menu() { if (small()) { var a = $(".app"); if (a && !a.classList.contains("mopen")) { var m = document.getElementById("mMenu"); if (m) m.click(); } } }
  function unfold(el) { var hd = el; while (hd && !(hd.classList && hd.classList.contains("fr-sh"))) hd = hd.previousElementSibling; if (hd && !hd.classList.contains("fr-shopen")) hd.click(); }
  function inTools(id) { return function () { menu(); var el = document.getElementById(id); var d = el && el.closest("details"); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest("details"); } unfold(el); }; }
  function sideNav(page) { return function () { return $('.side [data-page="' + page + '"]'); }; }
  function settings(tab, sel) { return { pre: function () { openSet(tab); }, at: function () { return sel ? $(sel) : $(".setabs"); } }; }
  function lorg() { var s = $("#setp-tree [data-lorg]"); s = s && s.closest(".seg"); if (!s) return null; var h = s.previousElementSibling; return [h && h.classList.contains("sth") ? h : s, s]; }
  function rangeOf(els) { els = els.filter(Boolean); if (!els.length) return null; var r = els.map(function (e) { return e.getBoundingClientRect(); }); var L = Math.min.apply(0, r.map(function (x) { return x.left; })), T = Math.min.apply(0, r.map(function (x) { return x.top; })), R = Math.max.apply(0, r.map(function (x) { return x.right; })), B = Math.max.apply(0, r.map(function (x) { return x.bottom; })); return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T, el: els[0] }; }
  function visRows() { var r = document.querySelectorAll(".side .rch"); if (!r.length) return null; var head = r[0].parentElement && r[0].parentElement.previousElementSibling; var all = Array.prototype.slice.call(r); var g = r[0].closest(".grp,section,div"); return rangeOf((head && head.textContent.trim() === "Visibility" ? [head] : []).concat(all)); }
  function nv() { return Array.prototype.filter.call(document.querySelectorAll(".side .nav, .side summary"), function (e) { return window.__frLocked && window.__frLocked(e); }); }
  function lang() { var g = document.getElementById("langG"), m = document.getElementById("langM"); return shown(g) ? g : shown(m) ? m : null; }
  function canInstall() { try { return !!(window.__frInstall && window.__frInstall.can && window.__frInstall.can()); } catch (e) { return false; } }
  function reveal(sel) { try { if (window.__frSS) window.__frSS.reveal(sel); } catch (e) {} }
  function openSet(tab) { var a = $(".app"); if (a) a.classList.remove("mopen"); if (F.openSettings) F.openSettings(tab); }
  function notView() { return !view(); }
  var tourChart = false;
  function charts() { return !!(F.chartOpen && document.getElementById("chTop")); }
  function openChart(style) { return function () { treePage(); if (!F.chartOpen) return; if (!(F.chartStyle && F.chartStyle())) { try { F.chartOpen(style || "rect"); tourChart = true; } catch (e) {} } }; }
  function chartBack() { if (!tourChart) return; tourChart = false; var b = $('#chTop [data-chm="boxes"]'); if (b) b.click(); }
  function tbEv() { return $("#tbEv"); }
  function click(sel) { return function () { var el = typeof sel === "function" ? sel() : $(sel); if (el) el.click(); }; }
  function dbl(el) { if (el) el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true })); }

  /* ---- the chapters ---- */
  var CH = [
    { t: "Getting around the tree", s: "Open and fold branches, details, zoom, search", steps: [
      { t: "Welcome", b: function () { return "<p>This tour walks you through the family archive in " + ["", "one short chapter", "two short chapters", "three short chapters", "four short chapters", "five short chapters", "six short chapters", "seven short chapters", "eight short chapters", "nine short chapters"][chapters().length] + ", about a minute each. Every step points at the real button. Press <b>Show me</b> when you want it done for you.</p><p>You can stop at any time, and pick it up again from <b>Settings › General</b>.</p>"; } },
      { t: "Open and fold a branch", pre: treePage, at: otherBox,
        b: function (el) { return "<p>" + w("<b>Click</b>", "<b>Tap</b>") + " a name to open their relatives around them. " + w("Click", "Tap") + " the same name again to fold them away.</p>"; },
        tryit: function (el) { return "Try it: " + w("click", "tap") + " <b>" + nm(el) + "</b>."; }, show: ["Show me", function (el) { if (el) el.click(); }] },
      { t: "Details and the quick menu", pre: treePage, at: mainBox,
        b: function () { return "<p>" + w("<b>Double-click</b> a name", "<b>Tap</b> a name that is already picked") + " to open their details: dates, places, notes, stories and photos. Everything there can be changed in place.</p><p>" + w("<b>Right-click</b>", "<b>Press and hold</b>") + " a name for the quick menu: <b>Edit details</b>, <b>Add…</b> a parent, sibling, partner or child, share from here, mark as passed away and more.</p>"; },
        show: ["Open details", function (el) { dbl(el); }] },
      { t: "Zoom, move, Fit and Reset view", pre: treePage, at: function () { return $(".stage .zoom"); },
        b: function () { return w("<p><b>Scroll</b> to zoom, <b>drag</b> to move around. The <b>Fit</b> button shows the whole tree at once.</p>", "<p><b>Pinch</b> to zoom and <b>drag</b> to move around. The <b>Fit</b> button shows the whole tree at once.</p>") + "<p><b>Reset view</b> at the top always takes you back to where the tree starts.</p>"; },
        show: ["Fit the tree", click("[data-fit]")] },
      { t: "Rename your tree", nw: 5, only: owner, need: "#treeTitle.renh", pre: treePage, at: function () { return $("#treeTitle"); },
        b: function () { return "<p>" + w("<b>Click</b>", "<b>Tap</b>") + " the tree's title, the big name at the top of the tree, and type the new name right there. Press <b>Enter</b> or click away to save it, or <b>Esc</b> to cancel.</p><p>The same name shows on <b>My trees</b> and under the logo in the side panel.</p>"; } },
      { t: w("Search, then walk with the arrow keys", "Search by name"), need: "#q", pre: menu, at: function () { return shown($("#q")) ? $("#q") : $(".mbar [aria-label*='earch']"); },
        b: function () { return "<p>Type any part of a name. Search also finds nicknames, other spellings and names that only sound alike.</p>" + w("<p>On the tree, the " + k("←") + " " + k("→") + " " + k("↑") + " " + k("↓") + " keys walk from one relative to the next.</p>", ""); } },
      { t: "Quick find", nw: 3, need: "#kpB", pre: menu, at: function () { return document.getElementById("kpB"); },
        b: function () { return "<p>Type a name to find a person, or the name of a page or tool to jump straight to it. Quick find also runs commands, such as opening Settings or switching between light and dark.</p>" + w("<p>Shortcut: " + k(MOD + "+K") + " from anywhere.</p>", ""); },
        show: ["Open Quick find", click("#kpB")] },
      { t: "The bar along the bottom", nw: 4, only: function () { return TOUCH; }, need: ".ptab", pre: function () { closeAll(); treePage(); }, at: function () { return $(".ptab"); },
        b: function () { return "<p>On a phone, the bar along the bottom has Tree, Search, a big Add button, People and Menu.</p>"; } },
      { t: "The View button", nw: 4, only: function () { return TOUCH; }, need: "#pvB", pre: function () { closeAll(); treePage(); }, at: function () { return document.getElementById("pvB"); },
        b: function () { return "<p>View keeps Reset view, Years, Present and Saved views together in one place.</p>"; } },
      { t: "Press and hold, then the round +", nw: 4, only: function () { return TOUCH && notView(); }, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>Press and hold a card for its menu. The round + that follows the picked card adds a relative in a few taps. Swipe in from the left edge to go back.</p>"; } },
      { t: "Cards with a photo", nw: 4, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>A person with a saved photo gets a bookplate card, with their picture in a panel beside the name. In dark mode the cards take a soft grey tint, so they stay easy to read.</p>"; } },
      { t: "Boxes, Ladder, Ring or Starburst", nw: 4, need: "#chTop", pre: function () { closeAll(); treePage(); }, at: function () { var t = document.getElementById("chTop"); return t && t.offsetWidth ? t : (document.getElementById("pvB") || t); },
        b: function () { return "<p>The switcher at the top right shows the same family four ways. Boxes is the usual tree of cards. Ladder lines everyone up in columns by generation, Ring wraps the generations around the couple, and Starburst fans the branches out.</p><p>In the other three, every person is a name pill with their photo if there is one.</p>"; },
        show: ["Show me Ladder", function () { var b = $('#chTop [data-chm="rect"]'); if (b) b.click(); tourChart = true; }] },
      { t: "Choose who to show", nw: 4, need: "#chTop", only: function () { return !!F.chartOpen; }, pre: openChart("rect"), at: function () { return $(".ch-bar"); },
        b: function () { return "<p>Pick a person or a couple, then Side and Generations to say how far to build. Everyone shows every relation in all generations at once; press it again to go back.</p><p>For a couple, each partner's family sits on their own side: the first partner's to the left, the other's to the right.</p>"; } },
      { t: "The Key for each layout", nw: 4, need: "#chTop", only: function () { return !!F.chartOpen; }, pre: openChart("rect"), at: function () { return document.getElementById("chKey") || $(".ch-bar"); },
        b: function () { return "<p>The Key explains the lines, colours and marks in whichever layout you are looking at. Fold it away when you do not need it. The same tools as Boxes work here: search, double-click for details, and the slash that disconnects a line.</p>"; } },
      { t: "Faded items with a padlock", only: lite, pre: menu, at: function () { return rangeOf(nv()); },
        b: function () { return "<p>Faded items with a padlock need a free account. Sign up or log in, and your tree comes with you.</p>"; } }
    ] },
    { t: "Seeing more at once", s: w("Shift-click, how far the tree reaches, big families", "How far the tree reaches, big families, saved views"), steps: [
      { t: "Shift-click keeps every open branch", nw: 1, only: function () { return !TOUCH; }, pre: treePage, at: otherBox,
        b: function () { return "<p>A normal " + w("click", "tap") + " opens a person and tidies away branches you opened before. Hold <b>Shift</b> as you click, and everything already open stays open, so you can follow two families side by side.</p>"; },
        tryit: function (el) { return TOUCH ? "" : "Try it: hold " + k("Shift") + " and click <b>" + nm(el) + "</b>."; } },
      { t: "Seeing more on a phone", only: function () { return TOUCH; }, need: ".side .rch", pre: function () { closeAll(); menu(); }, at: visRows,
        b: function () { return "<p>Phones have no Shift key, so a tap tidies away branches you opened before.</p><p>To keep more on screen, raise these numbers. To come back to a view you like, use Saved views.</p>"; } },
      { t: "Choose how far the tree reaches", nw: 3, need: ".side .rch", pre: function () { closeAll(); menu(); }, at: visRows,
        b: function () { return "<p>These three numbers set how many generations show above and below the person you picked, and how many steps out to the side.</p><ul><li><span class=\"n\">0</span><span>Set any of them to <b>0</b> to hide that direction: 0 up hides parents, 0 down hides children, 0 sideways hides siblings.</span></li><li><span class=\"n\">↔</span><span>The Min and Max buttons jump straight to the fewest or the most, so you do not have to press the arrows again and again.</span></li></ul><p>A tree starts at 2 up, 1 down and 1 sideways. Raise the numbers any time to see more.</p>"; },
        tryit: function () { return "Try it: press Min on Generations down."; } },
      { t: "Large families: pick a layout", nw: 1, pre: function () { openSet("tree"); }, at: function () { var l = lorg(); return l && rangeOf(l); },
        b: function () { return "<ul><li><span class=\"n\">1</span><span><b>Zig-zag</b> sets every second sibling half a step lower, so big families stay narrow.</span></li><li><span class=\"n\">2</span><span><b>One row</b> keeps each family side by side.</span></li><li><span class=\"n\">3</span><span><b>Compact chart</b> uses small boxes, with each ancestor straight above their own child.</span></li></ul><p>Your choice is kept on this device. Try each one and compare.</p>"; } },
      { t: "Open all the way down", nw: 3, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>" + w("Right-click", "Press and hold") + " someone who has children and choose Open all the way down. Every child, grandchild and great-grandchild opens at once, and the tree stays where it was. Choose Open all the way up to do the same for every parent, grandparent and great-grandparent.</p>"; } },
      { t: "Watch the family grow: Years", nw: 3, need: "#tsB", pre: function () { closeAll(); treePage(); }, at: function () { return document.getElementById("tsB"); },
        b: function () { return "<p>The Years button adds a slider under the tree. Drag it, or press play, and only the people alive in that year stay lit.</p>"; },
        show: ["Open Years", click("#tsB")] },
      { t: "How long ago each generation was", nw: 3, need: "#genRail .ya", pre: function () { closeAll(); treePage(); }, at: function () { return document.querySelector("#genRail .ya"); },
        b: function () { return "<p>Under each Gen number on the left, a small note says about how many years ago that generation was born. A ≈ means it is an estimate, because nobody on that row has a birth year yet.</p>"; } },
      { t: "Colour each generation", nw: 2, need: "#genC", pre: function () { openSet("tree"); }, at: function () { return $("#genC") && $("#genC").closest("label"); },
        b: function () { return "<p>Gives each generation its own soft tint, so you can tell them apart at a glance.</p>"; } },
      { t: "Focus on this branch", nw: 2, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>" + w("Right-click a name and choose Focus on this branch. Everyone outside that branch fades, so one family stands out.", "Press and hold a name and choose Focus on this branch. Everyone outside that branch fades, so one family stands out.") + "</p><p>To leave the focus and see everyone again, press the Everyone button above the tree.</p>"; } },
      { t: "Everyone, in one press", nw: 4, need: "#tbEv", pre: function () { closeAll(); treePage(); }, at: tbEv,
        b: function () { return "<p>The Everyone button opens every card on the tree at once. Press it again to go back to the view you had. It also ends Focus on this branch.</p>"; } },
      { t: "Saved views", nw: 2, need: "#vtB", pre: function () { closeAll(); treePage(); }, at: function () { return document.getElementById("vtB"); },
        b: function () { return "<p>Save the tree as it looks now, then come back to it with one tap.</p>" + w("<p>Keys 1 to 9 jump to your first nine views, and ? lists every shortcut. You can change them under Settings, Account, Shortcut keys.</p>", ""); },
        show: ["Open Saved views", click("#vtB")] },
      { t: "Blood relatives only, and turning the tree over", pre: function () { openSet("tree"); reveal("#setp-tree [data-ldir]"); }, at: function () { return rangeOf([$("#setp-tree [data-ldir]") && $("#setp-tree [data-ldir]").closest(".seg"), $("#bloodC") && $("#bloodC").closest("label")]); },
        b: function () { return "<p><b>Blood relatives only</b> hides in-laws' families; husbands and wives still stand beside their partner.</p><p><b>Ancestors below</b> turns the tree over, so it grows upward from you like roots.</p>"; } }
    ] },
    { t: "Adding and fixing people", s: w("Add relatives, Delete with Undo, merge duplicates", "Add, remove and merge relatives"), steps: [
      { t: "Add a parent, child, partner or sibling", only: notView, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>" + w("Right-click", "Press and hold") + " a name and choose who to add, or use the buttons at the bottom of their details. Fill in what you know; the rest can wait.</p>" + (own() ? "<p>You can add and change your own details, your partner and your children.</p>" : ""); } },
      { t: "Link someone who is already there", only: notView, pre: treePage,
        b: function () { return "<p>As you type a name, the archive suggests people already in the tree. Pick <b>Link</b> instead of making a copy, and both families join up.</p><p>Adding a partner also asks whether they are the other parent of any children.</p>"; } },
      { t: "Hold and drag to link", nw: 4, only: function () { return notView() && !own(); }, pre: function () { closeAll(); treePage(); }, at: otherBox,
        b: function () { return "<p>" + w("Press and hold a card, then drag", "Press a card, hold, then drag") + " a line onto another card to link two relatives. You are asked how they are related before anything changes, and it can be undone.</p>"; } },
      { t: "Delete key, with an 8-second Undo", nw: 1, only: function () { return notView() && !TOUCH; }, pre: treePage, at: mainBox,
        b: function () { return "<p>Pick a person and press " + k(MAC ? "Delete or ⌫" : "Delete") + ". They are removed at once, and a note counts down from 8. Press <b>Undo</b> before it runs out and they come back with every link intact.</p><p>Missed it? " + k(MOD + "+Z") + " still brings them back.</p>"; } },
      { t: "Remove someone", only: function () { return notView() && TOUCH; }, pre: treePage, at: mainBox,
        b: function () { return "<p>Press and hold a name and choose Remove from tree. You are asked first, so nothing goes by accident.</p><p>Changed your mind? History and undo in the menu brings them back.</p>"; } },
      { t: "Undo and redo", need: "#histB", only: notView, pre: inTools("histB"), at: function () { return document.getElementById("histB"); },
        b: function () { return w("<p>" + k(MOD + "+Z") + " undoes your last change and " + k(MOD + "+Y") + " puts it back. <b>History</b> lists every change, who made it and when.</p>", "<p>History and undo in the menu undoes your last change, or goes further back. It lists every change, who made it and when.</p>"); } },
      { t: "Find duplicates and the merge helper", nw: 1, need: "#dupB", only: function () { return notView() && !own(); }, pre: inTools("dupB"), at: function () { return document.getElementById("dupB"); },
        b: function () { return "<p><b>Find duplicates</b> lists people who might be entered twice. <b>Show on tree</b> lights both up, and the <b>merge helper</b> puts them side by side so you pick which name, dates and notes to keep.</p><p>Nothing is ever merged on its own: two relatives can share a name.</p>"; },
        show: ["Open Find duplicates", click("#dupB")] },
      { t: "Start my tree from here", nw: 4, only: function () { return full() && !!S.mode && S.mode !== "local"; }, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>" + w("Right-click", "Press and hold") + " a person and choose Start my tree from here. It copies that person and their relatives into a new tree of your own, which you can change freely. The original is not touched.</p>"; } },
      { t: "Suggest a change", nw: 2, only: function () { return full() && (view() || own()) && !!S.mode && S.mode !== "local"; }, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>Spotted a wrong date or a missing child? Open their details and choose Suggest a change. The owner of the tree looks it over and approves it.</p><p>Your suggestions are listed under the buttons, with the answer.</p>"; } }
    ] },
    { t: "Stories, photos and places", s: "Files, photo tags, voice memories, the map", only: full, steps: [
      { t: "Stories and files", need: '.side [data-page="files"]', pre: function () { closeAll(); menu(); }, at: sideNav("files"),
        b: function () { return "<p>Each person's details have a <b>Stories and documents</b> section for notes, letters, certificates and photos. <b>Files</b> gathers everything in one place.</p>" + (local() ? "" : "<p>A bar shows how much of your space is used.</p>"); },
        show: ["Open Files", click(sideNav("files"))] },
      { t: "Drop or paste a file", nw: 4, only: notView, need: '.side [data-page="files"]', pre: function () { closeAll(); menu(); var b = sideNav("files")(); if (b) b.click(); }, at: function () { return document.getElementById("fDrop") || sideNav("files")(); },
        b: function () { return "<p>Drag a photo or document onto the Files page, or paste one with " + k(MOD + "+V") + ". You are asked who it is for, and it opens ready to save as a story. The same works in Scan a document.</p>"; } },
      { t: "Working with the Files list", nw: 4, only: notView, need: '.side [data-page="files"]', pre: function () { closeAll(); menu(); var b = sideNav("files")(); if (b) b.click(); }, at: function () { return document.querySelector("[data-ftree]") || sideNav("files")(); },
        b: function () { return "<p>A name in the list opens that person on the tree. Pictures show a small thumbnail, and hovering over one shows it larger. " + w("Click", "Tap") + " a file's title to rename it.</p>"; } },
      { t: "Interview questions", nw: 2, need: '.side [data-page="interview"]', only: notView, pre: menu, at: sideNav("interview"),
        b: function () { return "<p>36 ready-made questions to ask older relatives. Type the answers or record them, and each one is saved as a story.</p><p>You can also send the questions with an Ask a relative link.</p>"; },
        show: ["Open Interview questions", click(sideNav("interview"))] },
      { t: "Tag faces in a photo", only: function () { return !view(); },
        b: function () { return "<p>Open a photo in someone's details and choose <b>Tag people</b>, then draw a box around each face. Tagged people get an <b>In photos</b> strip with their face picked out.</p>"; } },
      { t: "Record a voice memory", only: function () { return !view(); },
        b: function () { return "<p>In someone's details, choose <b>+ Record a voice memory</b>. Ask them to tell a story in their own words: how they met, where they grew up, a recipe, a song. Up to 10 minutes.</p>"; } },
      { t: "The map of places", need: '.side [data-page="map"]', pre: function () { menu(); unfold($('.side [data-page="map"]')); }, at: sideNav("map"),
        b: function () { return "<p>The map pins every birthplace, marriage, home town, and place of death and burial in the tree, so you can see where the family came from.</p>"; },
        show: ["Open the map", click(sideNav("map"))] },
      { t: "Grave details and headstones", nw: 3, only: function () { return !view(); }, pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>For someone who has passed away, open their details and choose Edit grave details. Add the cemetery, plot, inscription and a headstone photo, and drop a pin on the map.</p><p>Graves then show as their own layer on the map and as a mark on the timeline.</p>"; } },
      { t: "Explore", nw: 3, need: "#extrasD, #frShE", pre: menu, at: function () { return document.getElementById("frShE") || document.getElementById("extrasD"); },
        b: function () { return "<p>Explore keeps the less everyday pages together: Statistics, Fan chart, Lines of descent, Map, Interview questions, All families and How are we related. Click the heading to open or fold it.</p>"; } }
    ] },
    { t: "Exploring the family", s: "Relationships, On this day, fan chart and more", only: full, steps: [
      { t: "How are we related?", need: "#relB", pre: function () { closeAll(); inTools("relB")(); }, at: function () { return document.getElementById("relB"); },
        b: function () { return "<p>Pick any two people and the archive names the relationship, such as second cousin or great-aunt, then <b>lights up the line</b> that joins them on the tree.</p>"; },
        show: ["Try it", click("#relB")] },
      { t: "On this day", need: ".otd", pre: function () { closeAll(); treePage(); }, at: function () { return $(".otd"); },
        b: function () { return "<p>Above the tree, a small strip shows birthdays, anniversaries and remembrance days that fall today.</p>"; } },
      { t: "Lines of descent", nw: 3, need: "#ldB", pre: function () { closeAll(); inTools("ldB")(); }, at: function () { return document.getElementById("ldB"); },
        b: function () { return "<p>Pick an ancestor and a descendant and see every route that joins them. When cousins married there is more than one, and each route can be lit up on the tree.</p>"; },
        show: ["Open Lines of descent", click("#ldB")] },
      { t: "Present on a big screen", nw: 4, need: "#pmB", pre: function () { closeAll(); treePage(); }, at: function () { return document.getElementById("pmB"); },
        b: function () { return "<p>Present is made for showing the family on a TV. Nothing can be changed while it runs, but you can still move around, open cards, set Visibility and switch between the Ladder, Ring and Starburst layouts.</p>"; } },
      { t: "The fan chart", need: '.side [data-page="fan"]', pre: menu, at: sideNav("fan"),
        b: function () { return "<p>The fan chart spreads up to five generations of ancestors around one person. " + w("Double-click", "Double-tap") + " anyone to put them in the middle.</p>"; },
        show: ["Open the fan chart", click(sideNav("fan"))] },
      { t: "Timeline, Statistics, Households and All families", need: '.side [data-page="time"]', pre: menu, at: function () { return rangeOf([sideNav("homes")(), sideNav("stats")(), sideNav("time")(), sideNav("all")()]); },
        b: function () { return "<ul><li><span class=\"n\">·</span><span><b>Timeline</b>: births, marriages and passings in order.</span></li><li><span class=\"n\">·</span><span><b>Statistics</b>: names, birthdays, places, lifespans.</span></li><li><span class=\"n\">·</span><span><b>Households</b> and <b>All families</b>: each family on its own.</span></li></ul>"; } },
      { t: "Missing info and mistakes", need: '.side [data-page="gaps"]', only: function () { return !view(); }, pre: menu, at: sideNav("gaps"),
        b: function () { return "<p><b>Missing info and mistakes</b> has two halves. On the left, who is still missing a birth date, a place or a parent. On the right, dates that can't be right and places written in more than one way.</p>"; },
        show: ["Open Missing info and mistakes", click(sideNav("gaps"))] }
    ] },
    { t: "Sharing with family", s: "Invites with roles, links, ask a relative, comments", only: function () { return full() && (owner() || local()); }, steps: [
      { t: "Invite relatives with a role", nw: 1, pre: function () { closeAll(); inTools("shareB")(); }, at: function () { return document.getElementById("shareB"); },
        b: function () { return (local() ? "<p>Sharing works once your tree is saved to a free account.</p>" : "") + "<p>In <b>Share › Invite relatives</b>, type a relative's name and choose what they may do:</p><ul><li><span class=\"n\">1</span><span><b>View</b>: look around, without private details.</span></li><li><span class=\"n\">2</span><span><b>Own details</b>: fill in themselves, their partner and children.</span></li><li><span class=\"n\">3</span><span><b>Edit</b>: change anything. Their name goes in History.</span></li></ul>"; },
        show: ["Open Share", click("#shareB")] },
      { t: "View and edit links", pre: inTools("shareB"), at: function () { return document.getElementById("shareB"); },
        b: function () { return "<p>For a quick share, send a <b>view link</b> or an <b>edit link</b>. View links never show dates, places, notes or files. Make a new link at any time and the old one stops working.</p>"; } },
      { t: "Share from here", pre: function () { closeAll(); treePage(); }, at: mainBox,
        b: function () { return "<p>" + w("Right-click", "Press and hold") + " a person and choose <b>Share from here</b>. The link opens the tree at that person, which is handy for one branch of the family.</p>"; } },
      { t: "Ask a relative to fill in", pre: treePage, at: mainBox,
        b: function () { return "<p>Choose <b>Ask them to fill in</b> from the quick menu. They get a short form with only their own details, and what they send lands straight in the tree.</p>"; } },
      { t: "QR codes", nw: 2, only: owner,
        b: function () { return "<p>Every link and invite has a QR code beside it. Print it on a card, and relatives open the tree by pointing their phone camera at it.</p><p>A person's details have one too.</p>"; } },
      { t: "Suggestions from relatives", nw: 2, need: "#rqB", pre: menu, at: function () { return document.getElementById("rqB"); },
        b: function () { return "<p>Relatives who can only view can still suggest a fix, like a corrected date. Each one waits in Requests until you approve or reject it. Approving it changes the tree. For a plain note, use Comments instead.</p>"; } },
      { t: "Who is included", nw: 4, only: owner, pre: inTools("shareB"), at: function () { return document.getElementById("shareB"); },
        b: function () { return "<p>Every view link, edit link and invite has a Who is included choice. Leave it on everyone, or pick just the people that link or relative may see. The limit is kept by the server, so hidden people never reach their device.</p>"; } },
      { t: "Show passed-away relatives in full", nw: 2, only: owner, pre: inTools("shareB"), at: function () { return document.getElementById("shareB"); },
        b: function () { return "<p>In Share, you can let view links show relatives who have passed away in full: dates, places and stories. Living people always stay private.</p>"; } },
      { t: "Comments and live updates", pre: menu, at: function () { return document.getElementById("cmB"); },
        b: function () { return "<p>Anyone with the tree can leave a <b>comment</b>, which is a note on a person's card, such as a memory or “this photo is from 1962”. A comment never changes the tree. To suggest a fix to a fact, use Requests instead.</p><p>Changes from others appear while you watch, with a small note saying who changed what.</p>"; } }
    ] },
    { t: "Printing and keeping", s: "Reports, family book, export", only: function () { return full() && !view(); }, steps: [
      { t: "Print a report", nw: 1, need: "#repB", pre: function () { closeAll(); inTools("repB")(); }, at: function () { return document.getElementById("repB"); },
        b: function () { return "<p>Three reports, ready to print or save as a PDF: a <b>family group sheet</b>, a <b>descendants list</b> and an <b>ancestors chart</b>. Pick the paper size, from A5 to Tabloid.</p>"; },
        show: ["Open reports", click("#repB")] },
      { t: "A wall poster", need: "#posterB", pre: inTools("posterB"), at: function () { return document.getElementById("posterB"); },
        b: function () { return "<p>Turn the tree into a poster in ten styles, from heirloom to modern, at sizes up to A0 or your own size. Save it as a PDF or picture for printing.</p>"; },
        show: ["Open Wall poster", click("#posterB")] },
      { t: "The family book", need: "#bookB", pre: inTools("bookB"), at: function () { return document.getElementById("bookB"); },
        b: function () { return "<p>The family book puts everyone on printable pages, for one side, one branch or the whole family. Preview it before you download.</p>"; } },
      { t: "Import or export", only: function () { return !own(); }, need: "#xB", pre: inTools("xB"), at: function () { return document.getElementById("xB"); },
        b: function () { return "<p>Save the tree as GEDCOM for other family tree programs, a spreadsheet, a picture or a full backup. Or bring people in from a GEDCOM or spreadsheet.</p><p>Tick <b>keep living people private</b> to leave out their dates and details.</p>"; } }
    ] },
    { t: "Your safety net", s: "History, going back, offline", only: full, steps: [
      { t: "History: who changed what", need: "#histB", only: function () { return !view(); }, pre: function () { closeAll(); inTools("histB")(); }, at: function () { return document.getElementById("histB"); },
        b: function () { return "<p><b>History</b> keeps a list of every change, with who made it and when, so nothing goes missing quietly.</p>"; },
        show: ["Open History", click("#histB")] },
      { t: "Go back to an earlier version", only: function () { return !view() && !own(); }, need: "#verB", pre: inTools("verB"), at: function () { return document.getElementById("verB"); },
        b: function () { return "<p>Made a mess? <b>Saved versions</b> and History can put the whole tree back the way it was at an earlier time. Going back is itself undoable.</p>"; } },
      { t: "Weekly backups", nw: 2, need: "#bkB", only: owner, pre: inTools("bkB"), at: function () { return document.getElementById("bkB"); },
        b: function () { return "<p>Every week a backup of your tree is kept, the last eight of them. Download one at any time, or press Back up now.</p>"; },
        show: ["Open Backups", click("#bkB")] },
      { t: "A refresh keeps your place", nw: 4, only: function () { return !local(); },
        b: function () { return "<p>Reloading the page keeps the page you were on, the open menus and side pane, the Settings tab, and the chart layout you chose.</p>"; } },
      { t: "It keeps working offline", only: function () { return !local(); },
        b: function () { return "<p>Lost your connection? The tree still opens and any changes are kept on this device. They are sent as soon as you are back online.</p>"; } }
    ] },
    { t: "Make it yours", s: "Settings tabs, themes, accessibility, your name", steps: [
      { t: "Settings, in tabs", pre: function () { closeAll(); openSet("look"); }, at: function () { return $(".stabs") || $(".setabs"); },
        b: function () { return "<p><b>Basics</b> holds the few settings most people change, <b>Look</b> the colours, size and accessibility, <b>Tree</b> how the tree is drawn, and <b>Account</b> everything else. Search finds any setting." + w(" Drag the Settings heading to move it out of the way while you watch the tree change.", "") + "</p>"; } },
      { t: "Your own shortcut keys", need: "#sett-keys", only: function () { return !TOUCH; }, pre: function () { openSet("keys"); }, at: function () { return $("#setp-keys"); },
        b: function () { return "<p>The Shortcut keys section, under Account, lists every single-key shortcut, such as U for UI size and L for light or dark. Press a key button, then the key you would rather use. A warning shows if two share one, and Reset all puts the originals back.</p>"; } },
      { t: "Themes for light and dark", pre: function () { openSet("look"); reveal("#setp-look [data-sk=theme]"); }, at: function () { return $("#setp-look [data-sk=theme]") || $("#setp-look section"); },
        b: function () { return "<p>Choose light, dark or follow your device, then pick a colour theme for each. <b>UI size</b> makes menus and buttons bigger or smaller.</p>"; } },
      { t: "Large print", nw: 3, need: "#a11yL", pre: function () { openSet("look"); reveal("#a11yL"); }, at: function () { return $("#a11yL") && $("#a11yL").closest("label"); },
        b: function () { return "<p>Turn on Large print for bigger text and larger buttons in every menu, pane and dialog. For the tree itself, raise Text size under Tree.</p>"; } },
      { t: "Accessibility", pre: function () { openSet("look"); reveal("#setp-a11y [data-sk=a11y]"); }, at: function () { return $("#setp-a11y [data-sk=a11y]") || $("#setp-a11y"); },
        b: function () { return "<p>Colour modes for colour blindness, high contrast and the other comfort options all live together here, and work with every theme.</p>"; } },
      { t: "Phone comforts", nw: 4, only: function () { return TOUCH; }, pre: function () { openSet("gen"); }, at: function () { return $("#setp-gen"); },
        b: function () { return "<p>On a phone, Settings also holds an app lock with a passcode, a Data saver that keeps photos behind a tap, and a True black dark theme for OLED screens. View › Phone gestures replays the gesture tips.</p>"; } },
      { t: "Your language", nw: 2, pre: function () { closeAll(); }, at: lang,
        b: function () { return "<p>Pick from 33 languages with the globe button. Names, places and stories stay exactly as the family typed them.</p>"; } },
      { t: "Install app", nw: 2, only: canInstall, pre: function () { closeAll(); menu(); var b = document.getElementById("instB"); var d = b && b.closest("details"); if (d) d.open = true; }, at: function () { return document.getElementById("instB"); },
        b: function () { return "<p>One tap to open your tree, full screen, even with no signal.</p>"; },
        show: ["Install app", function () { try { window.__frInstall.open(); } catch (e) {} }] },
      { t: "Your name, and this tour", pre: function () { openSet("gen"); }, at: function () { return rangeOf([$("#whoI"), $("#tourB")]); },
        b: function () { return "<p>Add your name so History shows who made each change. Come back to this tour here any time.</p><p>That's everything. Enjoy the archive.</p>"; } }
    ] }
  ];
  var SHORT = { "Shift-click keeps every open branch": "Shift-click keeps branches open", "Choose how far the tree reaches": "Visibility goes down to 0", "Large families: pick a layout": "Compact chart and other layouts", "Delete key, with an 8-second Undo": "Delete key with Undo", "Find duplicates and the merge helper": "Merge helper", "Invite relatives with a role": "Invite relatives with a role", "Print a report": "Print a report", "Colour each generation": "Generation colours", "Focus on this branch": "Focus on this branch", "Saved views": "Saved views", "Suggest a change": "Suggest a change", "Interview questions": "Interview questions", "QR codes": "QR codes", "Suggestions from relatives": "Requests", "Show passed-away relatives in full": "Passed-away relatives in full", "Weekly backups": "Weekly backups", "Your language": "28 languages", "Install app": "Install app", "Quick find": "Quick find", "Watch the family grow: Years": "Years slider", "How long ago each generation was": "Years ago on each generation", "Lines of descent": "Lines of descent", "Grave details and headstones": "Grave details", "Extras": "Extras menu", "Large print": "Large print", "The bar along the bottom": "Phone tab bar", "The View button": "Phone View button", "Press and hold, then the round +": "Round + on phones", "Cards with a photo": "Bookplate cards", "Boxes, Ladder, Ring or Starburst": "Four chart layouts", "Choose who to show": "Chart Side, Generations, Everyone", "The Key for each layout": "Key for every layout", "Everyone, in one press": "Everyone button", "Hold and drag to link": "Hold and drag to link", "Start my tree from here": "Start my tree from here", "Drop or paste a file": "Drop or paste files", "Working with the Files list": "Files list thumbnails", "Who is included": "Which relatives a link shows", "A refresh keeps your place": "Refresh keeps your place", "Present on a big screen": "Present mode", "Phone comforts": "Phone comforts" };
  function news() { return newsRun().map(function (n) { return "<span>" + (SHORT[n.s.t] || n.s.t) + "</span>"; }).join(" · "); }

  /* ---- saved progress ---- */
  function get() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
  /* first-time visitors started on this version: no "What's new" box and no New badges for them, until a later batch of features (NEWV goes up) */
  (function () { var st = get(), old = null; try { old = localStorage.getItem(OLD); } catch (e) {} if (!old && !st.seen && !st.fresh) try { localStorage.setItem(KEY, JSON.stringify(Object.assign(st, { fresh: NEWV }))); } catch (e) {} })();
  function fresh() { return (get().fresh || 0) >= NEWV; }
  function put(o) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(get(), o))); localStorage.setItem(OLD, "1"); } catch (e) {} }

  /* ---- which steps this person sees ---- */
  function chapters() { return CH.map(function (c, i) { var st = c.steps.filter(ok); return { i: i, t: c.t, s: c.s, steps: st, on: (!c.only || c.only()) && st.length > 0 }; }).filter(function (c) { return c.on; }); }
  function there(sel) { var el = document.querySelector(sel); if (!el) return false; if (window.__frLocked && window.__frLocked(el)) return false; for (var e = el; e && e.nodeType === 1; e = e.parentElement) { if (e.hidden && e.tagName !== "DETAILS") return false; if (getComputedStyle(e).display === "none") return false; } return true; }
  function ok(s) { return (!s.only || s.only()) && (!s.need || there(s.need)); }
  var SEEN0 = (get().seen || 0); /* what this person had seen when the page opened */
  function newsRun() { var from = SEEN0 >= NEWV ? NEWV - 1 : SEEN0, out = []; chapters().forEach(function (c) { c.steps.forEach(function (s) { if (s.nw && s.nw > from) out.push({ c: c, s: s }); }); }); return out; }

  /* ---- drawing ---- */
  var css = [
    ".frt-spot{position:fixed;z-index:96;border-radius:12px;box-shadow:0 0 0 2px var(--fern),0 0 0 7px color-mix(in srgb,var(--fern) 22%,transparent),0 0 0 200vmax rgb(14 16 34/.46);pointer-events:none;transition:left .2s,top .2s,width .2s,height .2s}",
    ".frt-dim{position:fixed;inset:0;z-index:96;background:rgb(14 16 34/.46)}",
    ".frt-card{position:fixed;z-index:97;width:min(372px,calc(100vw - 24px));box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 22px 50px rgb(16 24 40/.28);padding:16px 18px 10px;font:14px Inter,system-ui,sans-serif;animation:fadein .2s ease}",
    ".frt-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase;color:var(--mute);font-weight:600}",
    ".frt-top b{color:var(--fern);font-weight:600}",
    ".frt-bar{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:3px;margin:9px 0 12px}",
    ".frt-bar i{height:4px;border-radius:2px;background:var(--line);overflow:hidden;position:relative}",
    ".frt-bar i.d{background:var(--fern)}.frt-bar i.c::after{content:'';position:absolute;inset:0;width:var(--p);background:var(--fern)}",
    ".frt-card h3{margin:0 0 6px;font:600 20px/1.25 'Source Serif 4',Georgia,serif}",
    ".frt-card p{margin:0 0 10px;color:var(--mute);font-size:13.5px;line-height:1.5}.frt-card p b{color:var(--ink)}",
    ".frt-card ul{margin:0 0 10px;padding:0;list-style:none;font-size:13.5px;line-height:1.45}",
    ".frt-card li{display:flex;gap:9px;margin:0 0 6px}",
    ".frt-card li .n{flex:none;width:20px;height:20px;border-radius:50%;background:var(--sel);color:var(--fern);font:600 11.5px/20px Inter,sans-serif;text-align:center}",
    ".frt-card kbd,.frt-try kbd{font:600 11.5px Inter,sans-serif;padding:1px 6px;border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;background:var(--card);color:var(--ink)}",
    ".frt-try{margin:2px 0 12px;padding:8px 10px;border-radius:9px;background:var(--panel);font-size:12.5px;line-height:1.9}",
    ".frt-new{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:99px;background:color-mix(in srgb,var(--zochre) 16%,transparent);color:var(--zochre);font:600 10.5px Inter,sans-serif;letter-spacing:.04em;text-transform:uppercase;vertical-align:3px}",
    ".frt-acts{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:10px}.frt-acts .sp{flex:1}",
    ".frt-links{display:flex;justify-content:space-between;margin-top:4px}",
    ".frt-links button{background:none;border:0;color:var(--mute);font:12.5px Inter,sans-serif;padding:6px 0;cursor:pointer}.frt-links button:hover{color:var(--ink);text-decoration:underline}",
    ".frt-pick{position:fixed;z-index:97;left:50%;top:50%;transform:translate(-50%,-50%);width:min(640px,calc(100vw - 24px));max-height:calc(100vh - 24px);box-sizing:border-box;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 30px 70px rgb(16 24 40/.32);padding:26px 28px 20px;font:14px Inter,system-ui,sans-serif}",
    ".frt-pick h2{margin:0;font:600 26px 'Source Serif 4',Georgia,serif}.frt-pick .sub{margin:4px 0 16px;color:var(--mute)}",
    ".frt-wn{border:1px solid color-mix(in srgb,var(--zochre) 40%,var(--line));background:color-mix(in srgb,var(--zochre) 7%,var(--card));border-radius:12px;padding:12px 14px;margin:0 0 16px;display:flex;gap:14px;align-items:center}",
    ".frt-wn div{flex:1}.frt-wn b{font:600 16px 'Source Serif 4',serif}.frt-wn small{display:block;color:var(--mute);font-size:12.5px;margin-top:2px;line-height:1.45}",
    ".frt-ch{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 16px}",
    ".frt-ch button{display:flex;gap:11px;align-items:flex-start;text-align:left;border:1px solid var(--line);border-radius:11px;padding:10px 12px;background:var(--card);color:var(--ink);font:inherit;cursor:pointer}",
    ".frt-ch button:hover{border-color:var(--leaf)}",
    ".frt-ch .num{flex:none;width:26px;height:26px;border-radius:50%;border:1.5px solid var(--leaf);color:var(--fern);font:600 13px/23px 'Source Serif 4',serif;text-align:center;box-sizing:border-box}",
    ".frt-ch .done .num{background:var(--fern);border-color:var(--fern);color:var(--fernink)}",
    ".frt-ch b{display:block;font:600 14.5px 'Source Serif 4',serif}.frt-ch small{display:block;color:var(--mute);font-size:12px;margin-top:2px;line-height:1.4}",
    ".frt-foot{display:flex;align-items:center;flex-wrap:wrap;gap:10px;border-top:1px solid var(--line);padding-top:14px}.frt-foot .sp{flex:1}.frt-foot small{color:var(--mute)}",
    ".frt-hi{position:fixed;right:24px;bottom:24px;z-index:75;width:min(340px,calc(100vw - 32px));box-sizing:border-box;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 44px rgb(16 24 40/.22);padding:16px 18px 12px;font:14px Inter,system-ui,sans-serif;animation:fadein .25s ease}",
    ".frt-hi h3{margin:0 0 4px;font:600 18px 'Source Serif 4',serif}.frt-hi p{margin:0 0 12px;color:var(--mute);font-size:13.5px}.frt-hi .acts{display:flex;gap:8px}",
    "html.uiz .frt-card,html.uiz .frt-pick,html.uiz .frt-hi{zoom:var(--uiz)}",
    "@media (max-width:640px){.frt-ch{grid-template-columns:1fr}.frt-pick{padding:20px 18px 16px}.frt-wn{flex-direction:column;align-items:stretch}.frt-hi{left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));width:auto}}"
  ].join("\n");
  function addCSS() { if (document.getElementById("frtCSS")) return; var s = document.createElement("style"); s.id = "frtCSS"; s.textContent = css; document.head.appendChild(s); }

  var run = null, spot = null, card = null, dim = null, timer = 0, lastFocus = null;
  function clear() { [spot, card, dim].forEach(function (e) { if (e) e.remove(); }); spot = card = dim = null; clearInterval(timer); var p = document.getElementById("frtPick"); if (p) p.remove(); var h = document.getElementById("frtHi"); if (h) h.remove(); }
  function end() { clear(); run = null; document.removeEventListener("keydown", keys, true); if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {} }

  function keys(e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); var pickOpen = document.getElementById("frtPick"); if (pickOpen) put({ seen: NEWV }); end(); if (!pickOpen) closeAll(); }
  }
  function start() { lastFocus = document.activeElement; document.removeEventListener("keydown", keys, true); document.addEventListener("keydown", keys, true); }

  /* the chapter menu */
  function picker() {
    addCSS(); clear(); run = null; start();
    var st = get(), done = st.done || [], cs = chapters();
    dim = document.createElement("div"); dim.className = "frt-dim"; dim.onclick = function () { put({ seen: NEWV }); end(); }; document.body.appendChild(dim);
    var k = document.createElement("div"); k.className = "frt-pick"; k.id = "frtPick"; k.setAttribute("role", "dialog"); k.setAttribute("aria-modal", "true"); k.setAttribute("aria-labelledby", "frtPH");
    var resume = st.at && cs.some(function (c) { return c.i === st.at[0]; });
    var nws = fresh() ? 0 : newsRun().length;
    k.innerHTML = "<h2 id=\"frtPH\">Take the tour</h2><p class=\"sub\">" + (["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][cs.length] || String(cs.length)) + " short chapter" + (cs.length === 1 ? "" : "s") + ", about a minute each. Do them in order or jump to the one you need. Each step points at the real button, and <b>Show me</b> does it for you.</p>"
      + (nws ? "<div class=\"frt-wn\"><div><b>" + ((st.seen || 0) < NEWV && localStorage.getItem(OLD) ? "What's new since your last visit" : "What's new lately") + "</b><small>" + news() + "</small></div><button class=\"btn pri\" type=\"button\" data-frt=\"news\">See what's new</button></div>" : "")
      + "<div class=\"frt-ch\">" + cs.map(function (c, n) { var d = done.indexOf(c.i) >= 0; return "<button type=\"button\" data-frt=\"ch\" data-c=\"" + c.i + "\" class=\"" + (d ? "done" : "") + "\"><span class=\"num\">" + (d ? "✓" : n + 1) + "</span><span><b>" + c.t + "</b><small>" + c.s + "</small></span></button>"; }).join("") + "</div>"
      + (lite() ? "<p class=\"sub\" style=\"margin-top:-4px\">Sign in for stories, photos, the map, sharing and printing. The tour grows with you.</p>" : "") + "<div class=\"frt-foot\">" + (resume ? "<button class=\"btn pri\" type=\"button\" data-frt=\"resume\">Carry on where you stopped</button><button class=\"btn\" type=\"button\" data-frt=\"begin\">Start from the beginning</button>" : "<button class=\"btn pri\" type=\"button\" data-frt=\"begin\">Start from the beginning</button>") + "<button class=\"btn ghost\" type=\"button\" data-frt=\"close\">Not now</button><span class=\"sp\"></span><small>Find it again in Settings › General</small></div>";
    k.addEventListener("click", function (e) {
      var b = e.target.closest("[data-frt]"); if (!b) return; var a = b.dataset.frt;
      if (a === "close") { put({ seen: NEWV }); end(); }
      else if (a === "news") { put({ seen: NEWV }); go({ news: newsRun(), i: 0 }); }
      else if (a === "begin") { go({ c: cs[0].i, i: 0, all: 1 }); }
      else if (a === "resume") { go({ c: st.at[0], i: st.at[1] || 0, all: 1 }); }
      else if (a === "ch") { go({ c: +b.dataset.c, i: 0 }); }
    });
    document.body.appendChild(k);
    closeAll();
    setTimeout(function () { var f = k.querySelector(".btn.pri"); if (f) f.focus(); }, 30);
  }

  /* one step */
  function cur() {
    if (run.news) { var n = run.news[run.i]; if (!n) return null; return { ch: n.c, s: n.s, label: "What's new", pos: run.i + 1, of: run.news.length }; }
    var cs = chapters(), c = cs.filter(function (x) { return x.i === run.c; })[0]; if (!c) return null; var s = c.steps[run.i]; if (!s) return null;
    return { ch: c, s: s, label: "Chapter " + (cs.indexOf(c) + 1), pos: run.i + 1, of: c.steps.length, cs: cs };
  }
  function go(r) { run = r; put({ seen: NEWV }); draw(); }
  function next() {
    if (run.news) { run.i++; if (run.i >= run.news.length) return finish(); return draw(); }
    var cs = chapters(), c = cs.filter(function (x) { return x.i === run.c; })[0];
    run.i++;
    if (!c || run.i >= c.steps.length) {
      var st = get(), done = st.done || []; if (c && done.indexOf(c.i) < 0) done.push(c.i);
      var n = cs[cs.indexOf(c) + 1];
      if (run.all && n) { put({ done: done, at: [n.i, 0] }); run.c = n.i; run.i = 0; }
      else { put({ done: done, at: null }); return n && !run.all ? picker() : finish(); }
    } else put({ at: [run.c, run.i] });
    draw();
  }
  function back() {
    if (run.i > 0) { run.i--; return draw(); }
    if (run.news) return picker();
    var cs = chapters(), c = cs.filter(function (x) { return x.i === run.c; })[0], p = cs[cs.indexOf(c) - 1];
    if (!p) return picker(); run.c = p.i; run.i = p.steps.length - 1; draw();
  }
  function finish() { put({ at: null, seen: NEWV }); closeAll(); end(); try { F.toast("Tour finished. Find it again in Settings › Account."); } catch (e) {} }

  function bar(x) {
    if (run.news) { var h = ""; for (var j = 0; j < x.of; j++) h += "<i class=\"" + (j < run.i ? "d" : j === run.i ? "c" : "") + "\" style=\"--p:100%\"></i>"; return "<div class=\"frt-bar\" style=\"--n:" + x.of + "\">" + h + "</div>"; }
    var n = x.cs.length, at = x.cs.indexOf(x.ch), out = "";
    for (var i = 0; i < n; i++) out += "<i class=\"" + (i < at ? "d" : i === at ? "c" : "") + "\" style=\"--p:" + Math.round(x.pos / x.of * 100) + "%\"></i>";
    return "<div class=\"frt-bar\" style=\"--n:" + n + "\">" + out + "</div>";
  }

  function draw() {
    addCSS(); clear(); var x = cur(); if (!x) return finish();
    var s = x.s; try { if (s.pre) s.pre(); } catch (e) {}
    card = document.createElement("div"); card.className = "frt-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-labelledby", "frtH"); card.setAttribute("aria-live", "polite");
    document.body.appendChild(card);
    setTimeout(function () { place(true); }, 260);
    function fill() {
      var el = target(s), last = run.news ? run.i === run.news.length - 1 : (!run.all ? x.pos === x.of : x.pos === x.of && x.cs.indexOf(x.ch) === x.cs.length - 1);
      var tr = s.tryit ? s.tryit(el) : "";
      card.innerHTML = "<div class=\"frt-top\"><span><b>" + x.label + "</b> · <span>" + x.ch.t + "</span></span><span>" + x.pos + " of " + x.of + "</span></div>" + bar(x)
        + "<h3 id=\"frtH\">" + s.t + (s.nw === NEWV && !run.news && !fresh() ? "<span class=\"frt-new\">New</span>" : "") + "</h3>" + s.b(el) + (tr ? "<div class=\"frt-try\">" + tr + "</div>" : "")
        + "<div class=\"frt-acts\"><button class=\"btn ghost\" type=\"button\" data-frt=\"back\">Back</button>" + (s.show ? "<button class=\"btn\" type=\"button\" data-frt=\"show\">" + s.show[0] + "</button>" : "") + "<span class=\"sp\"></span><button class=\"btn pri\" type=\"button\" data-frt=\"next\">" + (last ? "Done" : run.all && x.pos === x.of ? "Next chapter" : "Next") + "</button></div>"
        + "<div class=\"frt-links\"><button type=\"button\" data-frt=\"menu\">All chapters</button><button type=\"button\" data-frt=\"end\">Close tour</button></div>";
    }
    fill();
    card.addEventListener("click", function (e) {
      var b = e.target.closest("[data-frt]"); if (!b) return; var a = b.dataset.frt;
      if (a === "next") next(); else if (a === "back") back(); else if (a === "menu") picker();
      else if (a === "end") { closeAll(); end(); }
      else if (a === "show") { try { s.show[1](target(s)); } catch (err) {} setTimeout(function () { place(false); }, 450); }
    });
    timer = setInterval(function () { place(false); }, 250);
    setTimeout(function () { var f = card && card.querySelector("[data-frt=next]"); if (f) f.focus({ preventScroll: true }); }, 30);
  }
  function target(s) { if (!s.at) return null; try { return s.at(); } catch (e) { return null; } }
  function rectOf(t) { if (!t) return null; var r = t.getBoundingClientRect ? t.getBoundingClientRect() : t; if (!r || r.width < 2 || r.height < 2) return null; if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return null; return r; }
  function place(scroll) {
    if (!card || !run) return; var x = cur(); if (!x) return;
    var t = target(x.s);
    var se = t && (t.scrollIntoView ? t : t.el); if (scroll && se && se.getBoundingClientRect) { var rr = t.scrollIntoView ? se.getBoundingClientRect() : t; if (rr.top < 0 || rr.bottom > innerHeight * (innerWidth <= 640 ? 0.55 : 1)) { try { se.scrollIntoView({ block: innerWidth <= 640 ? "start" : "center" }); } catch (e) {} t = target(x.s); } }
    var r = rectOf(t), pad = 8, z = uiz();
    if (r) {
      var L = Math.max(r.left, pad + 4), R = Math.min(r.right, innerWidth - pad - 4), T = Math.max(r.top, pad + 4), B = Math.min(r.bottom, innerHeight - pad - 4);
      if (dim) { dim.remove(); dim = null; }
      if (!spot) { spot = document.createElement("div"); spot.className = "frt-spot"; document.body.appendChild(spot); }
      spot.style.left = (L - pad) + "px"; spot.style.top = (T - pad) + "px"; spot.style.width = (R - L + pad * 2) + "px"; spot.style.height = (B - T + pad * 2) + "px";
      r = { left: L - pad, top: T - pad, right: R + pad, bottom: B + pad };
    } else {
      if (spot) { spot.remove(); spot = null; }
      if (!dim) { dim = document.createElement("div"); dim.className = "frt-dim"; document.body.insertBefore(dim, card); }
    }
    var cw = card.offsetWidth * z, chh = card.offsetHeight * z, gap = 18, left, top;
    if (innerWidth <= 640) {
      left = 12; top = innerHeight - chh - 12;
      if (r && r.bottom > top - 8 && r.top > chh + 24) top = 12;
      card.style.width = ((innerWidth - 24) / z) + "px";
    } else if (!r) { left = (innerWidth - cw) / 2; top = (innerHeight - chh) / 2; }
    else {
      var cx = (r.top + r.bottom) / 2 - chh / 2;
      if (innerWidth - r.right >= cw + gap + 12) { left = r.right + gap; top = cx; }
      else if (r.left >= cw + gap + 12) { left = r.left - gap - cw; top = cx; }
      else if (innerHeight - r.bottom >= chh + gap + 12) { left = (r.left + r.right) / 2 - cw / 2; top = r.bottom + gap; }
      else if (r.top >= chh + gap + 12) { left = (r.left + r.right) / 2 - cw / 2; top = r.top - gap - chh; }
      else { left = innerWidth - cw - 16; top = innerHeight - chh - 16; }
    }
    left = Math.max(12, Math.min(left, innerWidth - cw - 12)); top = Math.max(12, Math.min(top, innerHeight - chh - 12));
    card.style.left = (left / z) + "px"; card.style.top = (top / z) + "px";
  }

  /* a small note for people who took the old tour */
  function hello() {
    addCSS(); if (document.getElementById("frtHi") || run) return;
    var h = document.createElement("div"); h.className = "frt-hi"; h.id = "frtHi"; h.setAttribute("role", "dialog"); h.setAttribute("aria-labelledby", "frtHiH");
    var n = newsRun().length; if (!n) return put({ seen: NEWV });
    h.innerHTML = "<h3 id=\"frtHiH\">" + n + " new things to try</h3><p>The archive has learned a few tricks since your last visit. A short tour shows you each one.</p><div class=\"acts\"><button class=\"btn pri\" type=\"button\" data-frt=\"news\">Show me what's new</button><button class=\"btn ghost\" type=\"button\" data-frt=\"later\">Not now</button></div>";
    h.addEventListener("click", function (e) { var b = e.target.closest("[data-frt]"); if (!b) return; put({ seen: NEWV }); h.remove(); if (b.dataset.frt === "news") { start(); go({ news: newsRun(), i: 0 }); } });
    document.body.appendChild(h);
  }

  function auto() {
    if (window.__frOnboard && window.__frOnboard.active) return;
    var st = get(), old = null; try { old = localStorage.getItem(OLD); } catch (e) {}
    if (!st.seen && (fresh() || !old)) return picker();
    if ((st.seen || 0) < NEWV && !fresh()) hello();
  }

  window.__frTour = { open: function () { picker(); }, auto: auto, chapters: CH, newsRun: newsRun };
})();
