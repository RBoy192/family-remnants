/* Document scanner for familyremnants.com tree pages (loaded by siteTag in src/worker.js).
 * Photograph a birth, marriage or death certificate or a passport page; the words are read ON THIS DEVICE with
 * Tesseract.js (vendored at /site/vendor/tesseract: the engine, plus English, Arabic, Persian and Urdu models, loaded
 * only when someone scans). The picture is never sent anywhere for reading. The page then suggests names, dates and
 * places; nothing is saved until the person ticks what to fill in and presses "Fill in". The photo is kept with the
 * person's documents only if they leave "Keep the photo" ticked (it then goes to the tree's file storage like any file).
 * Entry points: Tools > "Scan a document", and "Scan a certificate" in a person's details pane (records.js).
 */
(function () {
  "use strict";
  var F = window.__fr;
  if (!F || !F.pages || !document.getElementById("view")) return;
  var S = window.__SITE || {};
  if (S.mode === "view") return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return F.esc(String(s == null ? "" : s)); };
  var BASE = location.origin + "/site/vendor/tesseract/";
  /* [value, label, site language]. Value = Tesseract models joined by "+" (anything after "#" only keeps values apart).
     Each model is a separate file in /site/vendor/tesseract/lang, downloaded only when that language is picked. */
  var LANGS = [["eng", "English", "en"], ["ara+eng", "Arabic (with English)", "ar"], ["fas+eng", "Persian (with English)", "fa"], ["urd+eng", "Urdu (with English)", "ur"],
    ["ara", "Arabic only"], ["fas", "Persian only"], ["urd", "Urdu only"],
    ["amh+eng", "Amharic (with English)", "am"], ["ben+eng", "Bengali (with English)", "bn"], ["chi_sim+eng", "Chinese, Simplified (with English)", "zh-Hans"],
    ["chi_tra+eng", "Chinese, Traditional (with English)", "zh-Hant-HK"], ["fra", "French", "fr"], ["deu", "German", "de"], ["eng#ha", "Hausa (read with the English reader: ɓ, ɗ and ƙ may come out as plain letters)", "ha"],
    ["hin+eng", "Hindi (with English)", "hi"], ["ind", "Indonesian", "id"], ["jpn+eng", "Japanese (with English)", "ja"], ["kor+eng", "Korean (with English)", "ko"],
    ["mar+eng", "Marathi (with English)", "mr"], ["eng#pcm", "Nigerian Pidgin (read with the English reader)", "pcm"], ["por", "Portuguese", "pt"],
    ["urd+eng#pa", "Punjabi, Shahmukhi (read with the Urdu reader)", "pa-Arab"], ["rus+eng", "Russian (with English)", "ru"], ["spa", "Spanish", "es"],
    ["swa", "Swahili", "sw"], ["tgl", "Tagalog", "tl"], ["tam+eng", "Tamil (with English)", "ta"], ["tel+eng", "Telugu (with English)", "te"],
    ["tha+eng", "Thai (with English)", "th"], ["tur", "Turkish", "tr"], ["vie", "Vietnamese", "vi"]];
  var models = function (v) { return String(v).split("#")[0].split("+"); };
  /* The offline apps carry only the English, Arabic, Persian and Urdu models (the other languages would add ~35 MB to every install).
     For any other language the app fetches that one model from the website the first time (needs a connection); Tesseract then keeps it on the device. */
  var LOCAL_MODELS = /^(eng|ara|fas|urd)$/;
  var langBase = function (lang) { var S0 = window.__SITE || {}; return S0.offline && S0.ocrRemote && models(lang).some(function (m) { return !LOCAL_MODELS.test(m); }) ? S0.ocrRemote : BASE + "lang"; };
  var LOCAL_KB = 300;

  var css = document.createElement("style");
  css.setAttribute("data-keep", "");
  css.id = "scanCSS";
  css.textContent = [
    ".sc-intro{margin:0 0 14px;color:var(--mute);font-size:14px;line-height:1.5}",
    ".sc-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:0 0 14px}",
    ".sc-row label.btn{cursor:pointer}",
    ".sc-lab{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mute);margin:0 0 14px}",
    ".sc-lab select,.sc-lab input{height:40px;border:1px solid var(--line);border-radius:9px;padding:0 10px;background:var(--card);color:var(--ink);font:inherit;max-width:100%}",
    ".sc-pic{position:relative;display:flex;justify-content:center;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px;margin:0 0 12px}",
    ".sc-pic canvas{max-width:100%;max-height:46vh;height:auto;border-radius:4px;box-shadow:0 2px 10px rgb(16 24 40/.15)}",
    ".sc-bar{height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:6px 0 4px}",
    ".sc-bar i{display:block;height:100%;width:0;background:var(--fern);transition:width .2s}",
    ".sc-st{font-size:13px;color:var(--mute);min-height:18px}",
    ".sc-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:18px}",
    "@media(max-width:760px){.sc-grid{grid-template-columns:1fr}#scRes{order:-1}.sc-thumb{max-height:110px}.sc-txt{min-height:140px}}",
    ".sc-txt{width:100%;min-height:220px;border:1px solid var(--line);border-radius:9px;padding:10px;background:var(--bg);color:var(--ink);font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;resize:vertical}",
    ".sc-thumb{max-width:100%;max-height:160px;border-radius:6px;border:1px solid var(--line);display:block;margin:0 0 10px}",
    ".sc-f{display:grid;grid-template-columns:22px minmax(0,1fr);gap:3px 6px;align-items:center;margin:0 0 10px}",
    ".sc-f input[type=text]{grid-column:2}",
    ".sc-f input[type=text]{height:36px;border:1px solid var(--line);border-radius:8px;padding:0 9px;background:var(--card);color:var(--ink);font:inherit;width:100%;min-width:0}",
    ".sc-f .l{font-size:13px}",
    ".sc-f .now{grid-column:2;font-size:12px;color:var(--mute)}",
    ".sc-who{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:0 0 14px;background:var(--card)}",
    ".sc-who b{font:600 15px 'Source Serif 4',Georgia,serif}",
    ".sc-hits{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}",
    ".sc-hits button{height:32px;padding:0 12px;border-radius:16px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;font-size:13px}",
    ".sc-hits button:hover{border-color:var(--fern)}",
    ".sc-dates{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px;font-size:12.5px;color:var(--mute)}",
    ".sc-dates span{border:1px solid var(--line);border-radius:12px;padding:2px 9px;color:var(--ink);background:var(--card)}",
    ".sc-drop{border:2px dashed var(--line);border-radius:12px;padding:14px;text-align:center;color:var(--mute);font-size:14px;transition:border-color .15s,background .15s,color .15s}",
    ".sc-drop.over{border-color:var(--fern);background:color-mix(in srgb,var(--fern) 12%,transparent);color:var(--ink)}",
    ".sc-drop b{color:var(--ink);font-weight:600}",
    ".sc-err{color:light-dark(#b42318,#f97066);font-size:13px;min-height:18px}",
    ".sc-h4{margin:12px 0 6px;font-size:12px;color:var(--mute);text-transform:uppercase;letter-spacing:.05em;font-weight:600}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- state of one scan ---------- */
  var R = null; // { id, lang, img (canvas), rot, text, ex (extracted), file }
  function defLang() {
    var l = ""; try { l = localStorage.getItem("family-archive-scanlang") || ""; } catch (e) {}
    if (LANGS.some(function (x) { return x[0] === l; })) return l;
    var ui = ""; try { ui = localStorage.getItem("family-archive-lang") || ""; } catch (e) {}
    var hit = LANGS.find(function (x) { return x[2] && x[2] === ui; });
    return hit ? hit[0] : "eng";
  }

  function open(id) {
    R = { id: id && F.P.has(id) ? id : null, lang: defLang(), rot: 0 };
    var p = R.id ? F.P.get(R.id) : null;
    F.openG("<h2>Scan a document</h2><div id='scTop'>"
      + "<p class='sc-intro'>Take a photo of a birth, marriage or death certificate, or a passport page. The words are read here on your device: the picture is not sent anywhere unless you choose to keep it with their documents. You check everything before anything is filled in.</p>"
      + (p ? "<div class='sc-who'><span style='color:var(--mute);font-size:12.5px'>Document about</span><br><b data-i18n-skip>" + esc(F.label(p)) + "</b></div>" : "")
      + "<label class='sc-lab'>Language on the document<select id='scLang'>" + LANGS.map(function (l) { return "<option value='" + l[0] + "'" + (l[0] === R.lang ? " selected" : "") + ">" + l[1] + "</option>"; }).join("") + "</select></label><p class='sc-intro' style='margin-top:-8px;font-size:12.5px'>Printed documents read best. Handwriting, stamps and faded copies are often missed, so check what it finds. Some languages take a little longer the first time while their reader downloads.</p>"
      + "<div class='sc-row'><label class='btn pri'>Take a photo<input type='file' id='scCam' accept='image/*' capture='environment' hidden></label><label class='btn'>Choose a picture<input type='file' id='scFile' accept='image/*' hidden></label></div>"
      + "<div class='sc-drop' id='scDrop'>Drop a picture here<span class='nokeys-h'>, or paste one with <b>Ctrl+V</b></span></div></div>"
      + "<div id='scStep'></div>", true);
  }

  /* ---------- drop and paste (while this dialog is open) ---------- */
  var scOpen = function () { return R && $("scTop") && $("gmodal").classList.contains("open"); };
  var dropOn = function (on) { var z = $("scDrop"); if (z) z.classList.toggle("over", on); };
  var isFiles = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, "Files") >= 0; };
  document.addEventListener("dragover", function (e) { if (!scOpen() || !isFiles(e)) return; e.preventDefault(); dropOn(true); });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) dropOn(false); });
  document.addEventListener("drop", function (e) {
    if (!scOpen() || !isFiles(e)) return;
    e.preventDefault(); dropOn(false);
    var fl = e.dataTransfer.files; if (fl && fl.length) loadFile(fl[0]);
  });
  document.addEventListener("paste", function (e) {
    if (!scOpen()) return;
    var a = document.activeElement; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "file") return;
    var fl = e.clipboardData && e.clipboardData.files; if (!fl || !fl.length) return;
    e.preventDefault(); loadFile(fl[0]);
  });

  /* ---------- picture ---------- */
  function loadFile(file) {
    if (file && (/pdf/i.test(file.type || "") || /\.pdf$/i.test(file.name || ""))) { stepMsg("PDFs can't be read here yet. Take a screenshot or photo of the page and use that."); return; }
    if (!file || !/^image\//.test(file.type || "image/")) { stepMsg("That isn't a picture. Choose a photo of the document."); return; }
    R.file = file; R.rot = 0;
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () { R.src = im; drawPic(); URL.revokeObjectURL(url); };
    im.onerror = function () { stepMsg("That picture couldn't be opened. Try a JPEG or PNG photo."); URL.revokeObjectURL(url); };
    im.src = url;
  }
  function stepMsg(t) { var s = $("scStep"); if (s) s.innerHTML = "<p class='sc-err'>" + esc(t) + "</p>"; }
  function canvasFrom(im, rot, max) {
    var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, max / Math.max(w, h));
    w = Math.round(w * k); h = Math.round(h * k);
    var c = document.createElement("canvas"), sw = rot % 180 ? h : w, sh = rot % 180 ? w : h;
    c.width = sw; c.height = sh;
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, sw, sh);
    x.translate(sw / 2, sh / 2); x.rotate(rot * Math.PI / 180); x.drawImage(im, -w / 2, -h / 2, w, h);
    return c;
  }
  function drawPic() {
    var s = $("scStep"); if (!s || !R || !R.src) return;
    R.img = canvasFrom(R.src, R.rot, 2600);
    s.innerHTML = "<div class='sc-pic' id='scPic'></div>"
      + "<div class='sc-row'><button class='btn' type='button' data-scrot='-90'>↺ Turn left</button><button class='btn' type='button' data-scrot='90'>↻ Turn right</button><button class='btn pri' type='button' id='scGo'>Read the document</button></div>"
      + "<div class='sc-bar' id='scBar' hidden><i></i></div><div class='sc-st' id='scSt'>Turn the picture until the writing is the right way up, then press Read the document.</div>";
    var view = canvasFrom(R.src, R.rot, 1200); $("scPic").appendChild(view);
  }

  /* ---------- reading (Tesseract.js, on this device) ---------- */
  var libP = null, worker = null, workerLang = "";
  function lib() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (libP) return libP;
    libP = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = BASE + "tesseract.min.js"; s.async = true;
      s.onload = function () { window.Tesseract ? ok(window.Tesseract) : no(new Error("load")); };
      s.onerror = function () { libP = null; no(new Error("load")); };
      document.head.appendChild(s);
    });
    return libP;
  }
  function prog(f, t) {
    var b = $("scBar"), st = $("scSt"); if (b) { b.hidden = false; b.firstChild.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + "%"; }
    if (st && t) st.textContent = t;
  }
  async function read() {
    var go = $("scGo"); if (go) go.disabled = true;
    var lang = R.lang;
    try {
      prog(0.02, "Getting the reader ready (the first time takes a little longer)…");
      var T = await lib();
      if (!worker || workerLang !== lang) {
        if (worker) { try { await worker.terminate(); } catch (e) {} worker = null; }
        worker = await T.createWorker(models(lang), 1, {
          workerPath: BASE + "worker.min.js", corePath: BASE + "core", langPath: langBase(lang), gzip: true,
          logger: function (m) {
            if (!m) return;
            if (m.status === "recognizing text") prog(0.35 + 0.65 * (m.progress || 0), "Reading the words…");
            else if (/load|initializ/i.test(m.status || "")) prog(0.05 + 0.3 * (m.progress || 0), "Getting the reader ready (the first time takes a little longer)…");
          }
        });
        workerLang = lang;
      }
      prog(0.35, "Reading the words…");
      var r = await worker.recognize(prep(R.img));
      R.text = (r && r.data && r.data.text || "").trim();
      prog(1, "");
      results();
    } catch (x) {
      if (go) go.disabled = false;
      var st = $("scSt"); if (st) st.innerHTML = "<span class='sc-err'>The document couldn't be read on this device. Check your connection (the reader is downloaded the first time) and try again.</span>";
    }
  }
  /* greyscale and a gentle contrast stretch help the reader with phone photos */
  function prep(c) {
    try {
      var x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height), a = d.data, lo = 255, hi = 0, i, g;
      for (i = 0; i < a.length; i += 16) { g = a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114; if (g < lo) lo = g; if (g > hi) hi = g; }
      var k = hi - lo > 40 ? 255 / (hi - lo) : 1;
      for (i = 0; i < a.length; i += 4) { g = (a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114 - lo) * k; g = g < 0 ? 0 : g > 255 ? 255 : g; a[i] = a[i + 1] = a[i + 2] = g; }
      var o = document.createElement("canvas"); o.width = c.width; o.height = c.height; o.getContext("2d").putImageData(d, 0, 0); return o;
    } catch (e) { return c; }
  }

  /* ---------- finding names, dates and places in the words ---------- */
  var EN_M = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  var AR_M = [["كانون الثاني", 0], ["كانون الثانى", 0], ["شباط", 1], ["آذار", 2], ["اذار", 2], ["نيسان", 3], ["أيار", 4], ["ايار", 4], ["حزيران", 5], ["تموز", 6], ["آب", 7], ["اب", 7], ["أيلول", 8], ["ايلول", 8], ["تشرين الأول", 9], ["تشرين الاول", 9], ["تشرين الثاني", 10], ["تشرين الثانى", 10], ["كانون الأول", 11], ["كانون الاول", 11],
    ["يناير", 0], ["فبراير", 1], ["مارس", 2], ["أبريل", 3], ["ابريل", 3], ["مايو", 4], ["يونيو", 5], ["يوليو", 6], ["أغسطس", 7], ["اغسطس", 7], ["سبتمبر", 8], ["أكتوبر", 9], ["اكتوبر", 9], ["نوفمبر", 10], ["ديسمبر", 11]];
  /* month names in other Latin-script languages (and Turkish), turned into English before the date reader sees them */
  var MON_X = [["enero", 0], ["febrero", 1], ["marzo", 2], ["abril", 3], ["mayo", 4], ["junio", 5], ["julio", 6], ["agosto", 7], ["septiembre", 8], ["setiembre", 8], ["octubre", 9], ["noviembre", 10], ["diciembre", 11],
    ["janvier", 0], ["février", 1], ["fevrier", 1], ["mars", 2], ["avril", 3], ["mai", 4], ["juin", 5], ["juillet", 6], ["août", 7], ["aout", 7], ["septembre", 8], ["octobre", 9], ["novembre", 10], ["décembre", 11], ["decembre", 11],
    ["januar", 0], ["jänner", 0], ["februar", 1], ["märz", 2], ["maerz", 2], ["juni", 5], ["juli", 6], ["oktober", 9], ["dezember", 11],
    ["janeiro", 0], ["fevereiro", 1], ["março", 2], ["marco", 2], ["maio", 4], ["junho", 5], ["julho", 6], ["setembro", 8], ["outubro", 9], ["novembro", 10], ["dezembro", 11],
    ["ocak", 0], ["şubat", 1], ["subat", 1], ["mart", 2], ["nisan", 3], ["mayıs", 4], ["mayis", 4], ["haziran", 5], ["temmuz", 6], ["ağustos", 7], ["agustos", 7], ["eylül", 8], ["eylul", 8], ["ekim", 9], ["kasım", 10], ["kasim", 10], ["aralık", 11], ["aralik", 11],
    ["januari", 0], ["februari", 1], ["maret", 2], ["juni", 5], ["juli", 6], ["agustus", 7], ["oktober", 9], ["desember", 11], ["septiembre", 8]];
  function months(t) {
    return t.replace(/(\d{1,2})\.?\s+(?:de\s+)?([A-Za-zÀ-ÿçğışöüÇĞİŞÖÜ]{3,})\.?\s+(?:de\s+)?(\d{4})/g, function (all, d, w, y) {
      var lw = w.toLowerCase(), hit = MON_X.find(function (m) { return m[0] === lw; });
      return hit ? d + " " + EN_M[hit[1]] + " " + y : all;
    });
  }
  function digits(s) { return String(s).replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x660); }).replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x6F0); }).replace(/[٫٬]/g, "/"); }
  /* Hijri (lunar) or Solar Hijri (Iranian) date to the everyday calendar, using the browser's own calendars */
  function fromCal(cal, y, m, d) {
    try {
      var fmt = new Intl.DateTimeFormat("en-u-ca-" + cal + "-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
      var gy = cal === "persian" ? y + 621 : Math.round(y * 0.970224 + 621.5643), t = Date.UTC(gy - 1, 0, 1);
      for (var i = 0; i < 3 * 366; i++, t += 864e5) {
        var ps = fmt.formatToParts(new Date(t)), o = {};
        ps.forEach(function (p) { o[p.type] = p.value; });
        if (+String(o.year).replace(/\D/g, "") === y && +o.month === m && +o.day === (d || 1)) {
          var g = new Date(t); return F.normDate((d ? g.getUTCDate() + " " : "") + EN_M[g.getUTCMonth()].replace(/^./, function (c) { return c.toUpperCase(); }) + " " + g.getUTCFullYear());
        }
      }
    } catch (e) {}
    return "";
  }
  function findDates(s, lang) {
    var t = months(digits(s)), out = [], seen = {};
    var push = function (raw, v, note) { if (!v || seen[v]) return; var D = F.dParts(v); if (!D) return; var y = new Date().getFullYear(); if (D.y < 1600 || D.y > y + 1) return; seen[v] = 1; out.push({ raw: raw.trim(), v: v, note: note || "" }); };
    var m, re;
    re = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\b/g; while ((m = re.exec(t))) cal(m[0], +m[3], +m[2], +m[1]);
    re = /\b(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/g; while ((m = re.exec(t))) cal(m[0], +m[1], +m[2], +m[3]);
    re = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})\b/gi; while ((m = re.exec(t))) push(m[0], F.normDate(m[1] + " " + m[2] + " " + m[3]));
    re = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi; while ((m = re.exec(t))) push(m[0], F.normDate(m[2] + " " + m[1] + " " + m[3]));
    AR_M.forEach(function (am) {
      var r = new RegExp("(\\d{1,2})\\s*(?:من\\s*)?" + am[0] + "\\s*(?:سنة|عام)?\\s*(\\d{4})", "g"), x;
      while ((x = r.exec(t))) push(x[0], F.normDate(x[1] + " " + EN_M[am[1]] + " " + x[2]));
    });
    function cal(raw, y, mo, d) {
      if (mo > 12 && d <= 12) { var k = mo; mo = d; d = k; }
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return;
      if (y >= 1290 && y <= 1460) {
        var persian = /fas/.test(lang) && y < 1420, g = fromCal(persian ? "persian" : "islamic-umalqura", y, mo, d);
        if (g) push(raw, g, persian ? "Solar Hijri " + raw.trim() : "Hijri " + raw.trim());
        return;
      }
      push(raw, F.normDate(y + "-" + mo + "-" + d));
    }
    return out;
  }
  var LAB = {
    n: /^(?:nombre(?:\s+completo)?|apellidos?|nom(?:\s+complet)?|prénoms?|vorname|nachname|familienname|nome(?:\s+completo)?|ad[ıi](?:\s+soyad[ıi])?|soyad[ıi]|nama(?:\s+lengkap)?|full\s+name|name\s+of\s+(?:child|deceased|the\s+deceased|person)|name\s+in\s+full|given\s+names?|forenames?|name|surname|الاسم(?:\s+الكامل|\s+الثلاثي|\s+الرباعي)?|اسم\s+المتوفى|اسم\s+المولود|نام(?:\s+و\s+نام\s+خانوادگی)?|نام\s+کامل)(?=$|[\s:\-–.])\s*[:\-–.]?\s*/i,
    b: /^(?:fecha\s+de\s+nacimiento|date\s+de\s+naissance|n[ée]e?\s+le|geburtsdatum|geboren\s+am|data\s+de\s+nascimento|do[ğg]um\s+tarihi|tanggal\s+lahir|tarehe\s+ya\s+kuzaliwa|date\s+of\s+birth|birth\s*date|d\.?\s*o\.?\s*b\.?|born(?:\s+on)?|تاريخ\s+(?:الولادة|الميلاد)|تاریخ\s+تولد|تاریخ\s+پیدائش)\s*[:\-–.]?\s*/i,
    pl: /^(?:lugar\s+de\s+nacimiento|lieu\s+de\s+naissance|geburtsort|local\s+de\s+nascimento|naturalidade|do[ğg]um\s+yeri|tempat\s+lahir|mahali\s+pa\s+kuzaliwa|place\s+of\s+birth|birth\s*place|born\s+(?:at|in)|محل\s+(?:الولادة|الميلاد)|مكان\s+(?:الولادة|الميلاد)|محل\s+تولد|جائے\s+پیدائش|مقام\s+پیدائش)\s*[:\-–.]?\s*/i,
    dd: /^(?:fecha\s+de\s+(?:defunci[oó]n|fallecimiento)|date\s+de\s+d[ée]c[èe]s|sterbedatum|gestorben\s+am|data\s+de\s+(?:[oó]bito|falecimento)|[öo]l[üu]m\s+tarihi|tanggal\s+(?:wafat|meninggal)|date\s+of\s+death|death\s*date|died(?:\s+on)?|تاريخ\s+الوفاة|تاریخ\s+(?:فوت|وفات))\s*[:\-–.]?\s*/i,
    dp: /^(?:lugar\s+de\s+(?:defunci[oó]n|fallecimiento)|lieu\s+de\s+d[ée]c[èe]s|sterbeort|local\s+de\s+(?:[oó]bito|falecimento)|[öo]l[üu]m\s+yeri|tempat\s+(?:wafat|meninggal)|place\s+of\s+death|died\s+(?:at|in)|محل\s+الوفاة|مكان\s+الوفاة|محل\s+(?:فوت|وفات)|مقام\s+وفات)\s*[:\-–.]?\s*/i,
    f: /^(?:nombre\s+del\s+padre|padre|nom\s+du\s+p[èe]re|p[èe]re|vater|nome\s+do\s+pai|baba\s+ad[ıi]|nama\s+ayah|jina\s+la\s+baba|father'?s?\s+(?:full\s+)?name|name\s+of\s+father|father|اسم\s+الأب|اسم\s+الاب|الأب|الاب|نام\s+پدر|ولدیت|والد\s+کا\s+نام)(?=$|[\s:\-–.])\s*[:\-–.]?\s*/i,
    m: /^(?:nombre\s+de\s+la\s+madre|madre|nom\s+de\s+la\s+m[èe]re|m[èe]re|mutter|nome\s+da\s+m[ãa]e|ana\s+ad[ıi]|anne\s+ad[ıi]|nama\s+ibu|jina\s+la\s+mama|mother'?s?\s+(?:full\s+|maiden\s+)?name|name\s+of\s+mother|mother|اسم\s+الأم|اسم\s+الام|الأم|الام|نام\s+مادر|والدہ\s+کا\s+نام)(?=$|[\s:\-–.])\s*[:\-–.]?\s*/i,
    md: /^(?:fecha\s+de\s+matrimonio|date\s+(?:du|de)\s+mariage|heiratsdatum|eheschlie[ßs]ung|data\s+do\s+casamento|evlenme\s+tarihi|tanggal\s+(?:pernikahan|nikah)|date\s+of\s+marriage|marriage\s+date|married\s+on|تاريخ\s+(?:الزواج|عقد\s+الزواج)|تاریخ\s+(?:ازدواج|عقد)|تاریخ\s+نکاح)\s*[:\-–.]?\s*/i,
    mp: /^(?:lugar\s+de\s+matrimonio|lieu\s+(?:du|de)\s+mariage|heiratsort|local\s+do\s+casamento|evlenme\s+yeri|tempat\s+(?:pernikahan|nikah)|place\s+of\s+marriage|married\s+at|مكان\s+الزواج|محل\s+(?:الزواج|ازدواج)|مقام\s+نکاح)\s*[:\-–.]?\s*/i
  };
  var DATEF = { b: 1, dd: 1, md: 1 };
  function clean(v) { return String(v || "").replace(/[|_~*#=<>«»"“”]+/g, " ").replace(/\s{2,}/g, " ").replace(/^[\s:\-–.,]+|[\s:\-–.,]+$/g, "").trim(); }
  function extract(text, lang) {
    var lines = digits(text).split(/\r?\n/).map(clean).filter(function (l) { return l.length > 1; }), ex = { lines: lines, dates: findDates(text, lang) };
    var ORDER = ["f", "m", "b", "pl", "dd", "dp", "md", "mp", "n"];
    lines.forEach(function (l, i) {
      var used = false;
      ORDER.forEach(function (k) {
        if (ex[k] || used) return;
        var m = l.match(LAB[k]); if (!m) return; used = true;
        var v = clean(l.slice(m[0].length));
        if (v.length < 2 && lines[i + 1]) v = lines[i + 1];
        if (DATEF[k]) { var ds = findDates(v, lang); if (ds.length) ex[k] = ds[0].v; else if (/\d{4}/.test(v)) ex[k] = F.normDate(v.slice(0, 40)); return; }
        if (/\d{3,}/.test(v)) return; // a number (certificate no.), not a name or place
        ex[k] = v.slice(0, 80);
      });
    });
    var all = text.toLowerCase();
    ex.kind = /death|deceased|defunci|d[ée]c[èe]s|sterbe|[óo]bito|falecimento|[öo]l[üu]m|kematian|wafat|وفاة|متوفى|فوت|وفات/.test(all) ? "Death certificate" : /marriage|married|matrimonio|mariage|heirat|ehe|casamento|evlen|nikah|pernikahan|زواج|ازدواج|نکاح/.test(all) ? "Marriage certificate" : /birth|nacimiento|naissance|geburt|nascimento|do[ğg]um|kelahiran|lahir|kuzaliwa|ولادة|ميلاد|تولد|پیدائش/.test(all) ? "Birth certificate" : /passport|pasaporte|passeport|reisepass|passaporte|pasaport|paspor|جواز|گذرنامه|پاسپورٹ/.test(all) ? "Passport" : "Document";
    /* no labelled date: a birth certificate's first date is usually the birth; a death certificate's latest, the death */
    if (!ex.b && !ex.dd && ex.dates.length) {
      var sorted = ex.dates.slice().sort(function (a, b) { var A = F.dParts(a.v), B = F.dParts(b.v); return (A.y * 400 + (A.m || 0) * 32 + (A.d || 0)) - (B.y * 400 + (B.m || 0) * 32 + (B.d || 0)); });
      if (ex.kind === "Birth certificate" || ex.kind === "Passport") ex.b = sorted[0].v;
      else if (ex.kind === "Death certificate") ex.dd = sorted[sorted.length - 1].v;
    }
    return ex;
  }

  /* ---------- the results: tick what to fill in ---------- */
  function rowsFor(p) {
    var ex = R.ex, out = [], fam = function (k) { var q = p && p[k] && F.P.get(p[k]); return q && !q.c ? q : null; };
    var add = function (k, lab, cur, dl, extra) { out.push({ k: k, lab: lab, v: ex[k] || "", cur: cur || "", dl: dl, x: extra || null }); };
    add("n", "Name", p ? (p.u ? "" : p.n) : "", "scL");
    add("b", "Date of birth", p && p.b, "scD");
    add("pl", "Birth place", p && p.pl, "scL");
    add("dd", "Date of death", p && p.dd, "scD");
    add("dp", "Death place", p && p.dp, "scL");
    var fa = fam("f"), mo = fam("m");
    if (fa) add("f", "Father's name", fa.u ? "" : F.label(fa), "scL", fa.id);
    if (mo) add("m", "Mother's name", mo.u ? "" : F.label(mo), "scL", mo.id);
    var sp = p ? F.partners(p.id).filter(function (q) { var x = F.P.get(q); return x && !x.c; }) : [];
    if (sp.length && (ex.md || ex.mp || R.ex.kind === "Marriage certificate")) {
      var fm = F.famOf(p.id, sp[0]) || {};
      add("md", "Marriage date", fm.md, "scD", sp[0]); add("mp", "Marriage place", fm.mp, "scL", sp[0]);
    }
    return out;
  }
  function results() {
    var s = $("scStep"); if (!s) return;
    R.ex = extract(R.text || "", R.lang);
    var top = $("scTop"); if (top) top.hidden = true;
    var thumb = canvasFrom(R.src, R.rot, 900).toDataURL("image/jpeg", 0.8);
    s.innerHTML = "<div class='sc-grid'><div><img class='sc-thumb' alt='The scanned document' src='" + thumb + "'>"
      + "<div class='sc-h4'>Words found</div><textarea class='sc-txt' id='scTxt' data-i18n-skip spellcheck='false' aria-label='Words found on the document'>" + esc(R.text || "") + "</textarea>"
      + "<div class='sc-row' style='margin-top:6px'><button class='btn' type='button' id='scRe'>Look again in these words</button><button class='btn ghost' type='button' id='scNew'>Scan another picture</button></div></div>"
      + "<div id='scRes'></div></div>";
    fillRes();
  }
  function fillRes() {
    var box = $("scRes"); if (!box) return;
    var p = R.id ? F.P.get(R.id) : null, ex = R.ex, h = "";
    if (!(R.text || "").trim()) h += "<p class='sc-err'>No words were found. Try a sharper, brighter photo taken straight on, or pick the document's language above and read it again.</p>";
    h += "<div class='sc-who'>";
    if (p) h += "<span style='color:var(--mute);font-size:12.5px'>Filling in details for</span><br><b data-i18n-skip>" + esc(F.label(p)) + "</b> <button type='button' class='lnk' data-scwho='' style='border:0;background:none;color:var(--fern);cursor:pointer;font-size:13px'>Change</button>";
    else {
      var hits = ex.n ? F.findPeople(ex.n).filter(function (q) { return !q.c && !q.u && F.ownOK(q.id); }).slice(0, 6) : [];
      h += "<span style='font-size:13.5px'>Who is this document about?</span><input id='scQ' type='search' class='rc-in' style='margin:6px 0 0' placeholder='Search by name' autocomplete='off' aria-label='Search by name'><div class='sc-hits' id='scHits'>" + hitBtns(hits) + "</div>";
    }
    h += "</div>";
    if (ex.dates.length) h += "<div class='sc-h4'>Dates found</div><div class='sc-dates'>" + ex.dates.slice(0, 8).map(function (d) { return "<span" + (d.note ? " title='" + esc(d.note) + "'" : "") + ">" + esc(d.v) + (d.note ? " · " + esc(d.note) : "") + "</span>"; }).join("") + "</div>";
    if (p) {
      var rows = rowsFor(p);
      h += "<form data-own='1' id='scF'><div class='sc-h4'>Tick what to fill in</div>"
        + rows.map(function (r, i) {
          var dateBad = (r.k === "b" || r.k === "dd" || r.k === "md") && r.cur && !F.dParts(r.cur);
          var on = r.v && r.v !== r.cur && (!r.cur || dateBad) ? " checked" : "";
          return "<div class='sc-f'><input type='checkbox' name='on' value='" + i + "'" + on + " aria-label='Fill in " + esc(r.lab) + "'><span class='l'>" + esc(r.lab) + "</span><input type='text' name='v" + i + "' value='" + esc(r.v) + "' list='" + r.dl + "' data-i18n-skip autocomplete='off'>"
            + (r.cur ? "<span class='now'><span>Now:</span> <span data-i18n-skip>" + esc(r.cur) + "</span></span>" : "") + "</div>";
        }).join("")
        + "<datalist id='scD'>" + ex.dates.map(function (d) { return "<option value='" + esc(d.v) + "'>"; }).join("") + "</datalist>"
        + "<datalist id='scL'>" + ex.lines.slice(0, 80).map(function (l) { return "<option value='" + esc(l.slice(0, 80)) + "'>"; }).join("") + "</datalist>"
        + "<label class='chk' style='display:flex;gap:8px;align-items:center;margin:12px 0 4px;font-size:13.5px'><input type='checkbox' name='keep' checked> Keep the photo with their documents as</label>"
        + "<input type='text' class='rc-in' name='dt' value='" + esc(ex.kind) + "' aria-label='Title for the photo' style='margin:2px 0 10px'>"
        + "<p class='sc-err' id='scErr'></p><div class='acts'><button class='btn pri' type='submit'>Fill in</button><button class='btn' type='button' data-gclose='1'>Cancel</button></div></form>";
    }
    box.innerHTML = h;
  }
  function hitBtns(list) { return list.map(function (q) { return "<button type='button' data-scpick='" + esc(q.id) + "' data-i18n-skip>" + esc(F.label(q)) + "</button>"; }).join(""); }

  async function save(f) {
    var p = R && R.id ? F.P.get(R.id) : null; if (!p) return;
    if (!F.ownOK(p.id)) { F.toast("You can only change your own details"); return; }
    var rows = rowsFor(p), on = [].slice.call(f.querySelectorAll("input[name=on]:checked")).map(function (c) { return +c.value; });
    var keep = f.elements.keep && f.elements.keep.checked, err = $("scErr");
    if (!on.length && !keep) { if (err) err.textContent = "Tick at least one thing to fill in."; return; }
    var doc = null;
    if (keep) {
      try { doc = await photoDoc(f.elements.dt.value); } catch (x) { if (err) err.textContent = x.message; return; }
    }
    var before = F.snapshot(), done = [];
    on.forEach(function (i) {
      var r = rows[i], v = (f.elements["v" + i].value || "").trim(); if (!r || !v) return;
      if (r.k === "b" || r.k === "dd" || r.k === "md") v = F.normDate(v);
      if (r.k === "f" || r.k === "m") { var q = F.P.get(r.x); if (q && F.ownOK(q.id)) { q.n = v; delete q.u; done.push(r.lab); } return; }
      if (r.k === "md" || r.k === "mp") {
        var fm = F.famOf(p.id, r.x); if (!fm) { fm = { p: [p.id, r.x], k: [] }; F.state.fams.push(fm); }
        fm[r.k] = v; done.push(r.lab); return;
      }
      if (r.k === "n") { p.n = v; delete p.u; } else p[r.k] = v;
      if (r.k === "dd") p.d = 1;
      done.push(r.lab);
    });
    if (doc) { p.docs = p.docs || []; p.docs.push(doc); }
    if (!done.length && !doc) { if (err) err.textContent = "Nothing to fill in: the ticked boxes are empty."; return; }
    var id = p.id; F.closeG(); cleanup();
    F.commit((done.length ? "Filled in details for " + F.label(p) + " from a scanned document" : "Added a scanned document for " + F.label(p)), before);
    F.showPane(); F.openDrawer(id);
  }
  async function photoDoc(title) {
    var c = canvasFrom(R.src, R.rot, 1800), sp = F.fileSpace(), q = 0.82, blob;
    var toBlob = function (q) { return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/jpeg", q); }); };
    blob = await toBlob(q);
    var d0 = new Date(), fn = "scan-" + d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0") + ".jpg";
    var doc = { id: "D" + Date.now().toString(36), t: String(title || "Document").trim().slice(0, 80) || "Document" };
    if (sp) {
      if (blob.size > sp.max) throw new Error("The photo is too big to keep.");
      if (sp.used + blob.size > sp.cap) throw new Error("There isn't enough space left (" + F.mbTxt(sp.used) + " of " + F.mbTxt(sp.cap) + " used). Untick Keep the photo, or remove a file you don't need first.");
      var r = await fetch(S.base + "/api/files", { method: "POST", credentials: "same-origin", headers: { "content-type": "image/jpeg", "x-file-name": encodeURIComponent(fn) }, body: blob });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error === "quota" ? "There isn't enough space left. Untick Keep the photo, or remove a file you don't need first." : "The photo did not upload. Check your connection, or untick Keep the photo.");
      doc.fk = j.id; doc.fs = j.size; doc.ft = j.type; doc.fn = fn; sp.used = j.used;
    } else {
      /* kept inside the tree on this browser: shrink it until it fits */
      for (var tries = 0; blob && blob.size > LOCAL_KB * 1024 && tries < 6; tries++) { var k = Math.sqrt(LOCAL_KB * 1024 / blob.size) * 0.92; var c2 = document.createElement("canvas"); c2.width = Math.max(200, Math.round(c.width * k)); c2.height = Math.max(200, Math.round(c.height * k)); c2.getContext("2d").drawImage(c, 0, 0, c2.width, c2.height); c = c2; blob = await toBlob(0.75); }
      if (!blob || blob.size > LOCAL_KB * 1024) throw new Error("The photo is too big to keep here. Untick Keep the photo.");
      doc.fd = await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(""); }; fr.readAsDataURL(blob); });
      doc.fn = fn; doc.ft = "image/jpeg";
    }
    return doc;
  }
  function cleanup() { if (worker) { var w = worker; worker = null; workerLang = ""; setTimeout(function () { w.terminate().catch(function () {}); }, 0); } }

  /* ---------- events ---------- */
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !R) return;
    if (t.id === "scCam" || t.id === "scFile") { if (t.files && t.files[0]) loadFile(t.files[0]); t.value = ""; return; }
    if (t.id === "scLang") { R.lang = t.value; try { localStorage.setItem("family-archive-scanlang", R.lang); } catch (x) {} if (R.text != null && R.src) { drawPic(); } }
  });
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return; var b;
    if (t.closest("#scanB")) { open(null); return; }
    if (!R) return;
    if ((b = t.closest("[data-scrot]"))) { R.rot = (R.rot + +b.dataset.scrot + 360) % 360; drawPic(); return; }
    if (t.closest("#scGo")) { read(); return; }
    if (t.closest("#scRe")) { var ta = $("scTxt"); R.text = ta ? ta.value : R.text; R.ex = extract(R.text || "", R.lang); fillRes(); return; }
    if (t.closest("#scNew")) { R.text = null; R.src = null; var s = $("scStep"); if (s) s.innerHTML = ""; var top = $("scTop"); if (top) top.hidden = false; return; }
    if ((b = t.closest("[data-scpick]"))) { if (F.P.has(b.dataset.scpick)) { R.id = b.dataset.scpick; fillRes(); } return; }
    if (t.closest("[data-scwho]")) { R.id = null; fillRes(); return; }
    if (t.closest("[data-gclose]") || t.closest("#gX")) { R = null; cleanup(); }
  });
  document.addEventListener("input", function (e) {
    var t = e.target; if (!t || t.id !== "scQ" || !R) return;
    var v = t.value.trim(), box = $("scHits"); if (!box) return;
    box.innerHTML = v.length < 2 ? "" : hitBtns(F.findPeople(v).filter(function (q) { return !q.c && !q.u && F.ownOK(q.id); }).slice(0, 8));
  });
  document.addEventListener("submit", function (e) { if (e.target && e.target.id === "scF") { e.preventDefault(); save(e.target); } });

  /* Tools menu button, after Print a report */
  function addButton() {
    if (document.getElementById("scanB")) return;
    var x = document.getElementById("repB") || document.getElementById("posterB") || document.getElementById("xB"); if (!x) return;
    var b = document.createElement("button");
    b.className = "nav"; b.type = "button"; b.id = "scanB";
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 9h8M8 12h8M8 15h5"/></svg>Scan a document';
    x.parentNode.insertBefore(b, x.nextSibling);
  }
  addButton(); setTimeout(addButton, 0); setTimeout(addButton, 400);
  window.__frScan = { open: open, extract: function (t, l) { return extract(t, l || "eng"); }, findDates: findDates };
  /* the details pane may already be open: draw its "Scan a certificate" link */
  setTimeout(function () { var dv = F.dview; if (dv && dv.id && dv.mode === "view" && F.P.has(dv.id)) F.openDrawer(dv.id, "view", undefined, true); }, 0);
})();
