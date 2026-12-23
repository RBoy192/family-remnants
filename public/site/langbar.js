/* "View this site in <your language>?" bar for visitors whose browser speaks a language we have.
 * Shown once, in that language, at the bottom of the page. Yes switches (front pages move to /<language>/..., the app
 * swaps its words in place); No thanks, switching and using the language picker all stop it for good.
 * Only the visitor's own browser setting is read (navigator.languages); nothing is sent anywhere. */
(function () {
  "use strict";
  var DONE = "family-archive-langbar", KEY = "family-archive-lang";
  // code: [question, yes, no], each written in that language; rtl codes listed after
  var T = {
    "zh-Hans": ["要用简体中文查看本站吗？", "切换", "不用了"],
    hi: ["इस साइट को हिन्दी में देखें?", "हाँ", "नहीं, धन्यवाद"],
    es: ["¿Ver este sitio en español?", "Sí", "No, gracias"],
    ar: ["هل تريد عرض هذا الموقع بالعربية؟", "نعم", "لا، شكرًا"],
    fr: ["Voir ce site en français ?", "Oui", "Non merci"],
    bn: ["এই সাইটটি বাংলায় দেখবেন?", "হ্যাঁ", "না, ধন্যবাদ"],
    pt: ["Ver este site em português?", "Sim", "Não, obrigado"],
    id: ["Lihat situs ini dalam bahasa Indonesia?", "Ya", "Tidak, terima kasih"],
    ur: ["کیا اس سائٹ کو اردو میں دیکھنا چاہتے ہیں؟", "جی ہاں", "نہیں، شکریہ"],
    ru: ["Открыть сайт на русском?", "Да", "Нет, спасибо"],
    de: ["Diese Seite auf Deutsch ansehen?", "Ja", "Nein, danke"],
    ja: ["このサイトを日本語で表示しますか？", "はい", "いいえ"],
    pcm: ["You wan see dis site for Pidgin?", "Yes", "No, thank you"],
    mr: ["ही साइट मराठीत पाहायची?", "हो", "नको, धन्यवाद"],
    vi: ["Xem trang này bằng tiếng Việt?", "Có", "Không, cảm ơn"],
    te: ["ఈ సైట్‌ను తెలుగులో చూడాలనుకుంటున్నారా?", "అవును", "వద్దు, ధన్యవాదాలు"],
    sw: ["Tazama tovuti hii kwa Kiswahili?", "Ndiyo", "Hapana, asante"],
    ha: ["Kallon wannan shafin da Hausa?", "Eh", "A'a, na gode"],
    tr: ["Bu siteyi Türkçe görüntülemek ister misiniz?", "Evet", "Hayır, teşekkürler"],
    "pa-Arab": ["کیہ تسیں ایہہ سائٹ پنجابی وچ ویکھنا چاہندے او؟", "ہاں", "نہیں، شکریہ"],
    tl: ["Tingnan ang site na ito sa Tagalog?", "Oo", "Hindi, salamat"],
    ta: ["இந்தத் தளத்தைத் தமிழில் பார்க்கவா?", "ஆம்", "வேண்டாம், நன்றி"],
    "zh-Hant-HK": ["要用繁體中文（粵語）瀏覽本網站嗎？", "切換", "不用了，謝謝"],
    fa: ["این سایت را به فارسی ببینید؟", "بله", "نه، متشکرم"],
    ko: ["이 사이트를 한국어로 보시겠어요?", "예", "아니요"],
    am: ["ይህን ጣቢያ በአማርኛ ማየት ይፈልጋሉ?", "አዎ", "አይ፣ አመሰግናለሁ"],
    th: ["ดูเว็บไซต์นี้เป็นภาษาไทยไหม", "ใช่", "ไม่ ขอบคุณ"],
    it: ["Vuoi vedere questo sito in italiano?", "Sì", "No, grazie"],
    pl: ["Wyświetlić tę stronę po polsku?", "Tak", "Nie, dziękuję"],
    nl: ["Deze site in het Nederlands bekijken?", "Ja", "Nee, bedankt"],
    uk: ["Переглянути цей сайт українською?", "Так", "Ні, дякую"],
    ms: ["Lihat laman web ini dalam Bahasa Melayu?", "Ya", "Tidak, terima kasih"],
    he: ["לצפות באתר בעברית?", "כן", "לא, תודה"],
    el: ["Προβολή αυτού του ιστότοπου στα Ελληνικά;", "Ναι", "Όχι, ευχαριστώ"],
    ro: ["Vezi acest site în română?", "Da", "Nu, mulțumesc"],
    cs: ["Zobrazit tento web v češtině?", "Ano", "Ne, děkuji"],
    sv: ["Visa den här webbplatsen på svenska?", "Ja", "Nej tack"],
    gu: ["ગુજરાતીમાં આ સાઇટ જોવી છે?", "હા", "ના, આભાર"],
    kn: ["ಈ ಸೈಟ್ ಅನ್ನು ಕನ್ನಡದಲ್ಲಿ ನೋಡಬೇಕೇ?", "ಹೌದು", "ಬೇಡ, ಧನ್ಯವಾದಗಳು"],
    ml: ["ഈ സൈറ്റ് മലയാളത്തിൽ കാണണോ?", "അതെ", "വേണ്ട, നന്ദി"],
    ne: ["यो साइट नेपालीमा हेर्ने?", "हो", "होइन, धन्यवाद"],
    si: ["මෙම අඩවිය සිංහලෙන් බලන්නද?", "ඔව්", "නැහැ, ස්තූතියි"],
    my: ["ဤဝဘ်ဆိုဒ်ကို မြန်မာဘာသာဖြင့် ကြည့်မလား။", "ဟုတ်ကဲ့", "မလိုပါ၊ ကျေးဇူးတင်ပါတယ်"],
    km: ["មើលគេហទំព័រនេះជាភាសាខ្មែរឬទេ?", "បាទ/ចាស", "ទេ អរគុណ"],
    jv: ["Delengen situs iki nganggo basa Jawa?", "Ya", "Ora, matur nuwun"],
    ps: ["دا سایټ په پښتو وګورئ؟", "هو", "نه، مننه"],
    ckb: ["ئەم ماڵپەڕە بە کوردی ببینە؟", "بەڵێ", "نەخێر، سوپاس"],
    ka: ["გსურთ ამ საიტის ქართულად ნახვა?", "დიახ", "არა, გმადლობთ"],
    mn: ["Энэ сайтыг монголоор үзэх үү?", "Тийм", "Үгүй, баярлалаа"],
    tg: ["Ин сайтро ба забони тоҷикӣ бинед?", "Бале", "Не, ташаккур"],
    tk: ["Bu sahypany türkmen dilinde görmek isleýärsiňizmi?", "Hawa", "Ýok, sag boluň"],
    ky: ["Бул сайтты кыргызча көрөсүзбү?", "Ооба", "Жок, рахмат"],
    ug: ["بۇ تور بەتنى ئۇيغۇرچە كۆرەمسىز؟", "ھەئە", "ياق، رەھمەت"],
    or: ["ଏହି ସାଇଟ୍ ଓଡ଼ିଆରେ ଦେଖିବେ କି?", "ହଁ", "ନା, ଧନ୍ୟବାଦ"],
    as: ["এই ছাইটখন অসমীয়াত চাব নে?", "হয়", "নহয়, ধন্যবাদ"],
    sd: ["هي سائيٽ سنڌيءَ ۾ ڏسندا؟", "ها", "نه، مهرباني"],
    mai: ["की अहाँ ई साइट मैथिलीमे देखए चाहैत छी?", "हँ", "नहि, धन्यवाद"],
    kok: ["ही साय्ट कोंकणींत पळोवपाक जाय?", "होय", "न्हय, धन्यवाद"],
    bo: ["དྲ་ཚིགས་འདི་བོད་སྐད་ཐོག་ནས་ལྟ་འདོད་དམ།", "ལྟ་འདོད།", "མི་འདོད། ཐུགས་རྗེ་ཆེ།"],
    sat: ["इ साइट सान्ताली रे ञेल मे?", "हय", "बाङ, जोहार"],
    ks: ["کیا توہہِ چھوو یہ سایٹ کٲشرٕ منز وُچھن؟", "آو", "نہ، شکریہ"],
    kk: ["Бұл сайтты қазақша көргіңіз келе ме?", "Иә", "Жоқ, рахмет"],
    uz: ["Bu saytni oʻzbek tilida koʻrasizmi?", "Ha", "Yoʻq, rahmat"],
    az: ["Bu sayta Azərbaycan dilində baxmaq istəyirsiniz?", "Bəli", "Xeyr, təşəkkür edirəm"],
    hy: ["Դիտե՞լ այս կայքը հայերենով:", "Այո", "Ոչ, շնորհակալություն"],
    bs: ["Prikazati ovu stranicu na bosanskom?", "Da", "Ne, hvala"],
    da: ["Se dette websted på dansk?", "Ja", "Nej tak"],
    nb: ["Vis dette nettstedet på norsk?", "Ja", "Nei takk"],
    fi: ["Näytetäänkö sivusto suomeksi?", "Kyllä", "Ei kiitos"],
    hu: ["Megtekinti az oldalt magyarul?", "Igen", "Nem, köszönöm"],
    bg: ["Да се покаже ли сайтът на български?", "Да", "Не, благодаря"],
    sr: ["Прегледати овај сајт на српском?", "Да", "Не, хвала"],
    hr: ["Prikazati ovu stranicu na hrvatskom?", "Da", "Ne, hvala"],
    sk: ["Zobraziť túto stránku v slovenčine?", "Áno", "Nie, ďakujem"],
    ca: ["Vols veure aquest lloc en català?", "Sí", "No, gràcies"],
    lt: ["Peržiūrėti šią svetainę lietuviškai?", "Taip", "Ne, ačiū"],
    sl: ["Ogledate si to spletno mesto v slovenščini?", "Da", "Ne, hvala"],
    lv: ["Skatīt šo vietni latviski?","Jā","Nē, paldies"],
    et: ["Kas näidata seda saiti eesti keeles?","Jah","Ei, aitäh"],
    sq: ["Ta shfaqim këtë faqe në shqip?","Po","Jo, faleminderit"],
    mk: ["Да се прикаже ли сајтот на македонски?","Да","Не, благодарам"],
    is: ["Viltu skoða vefinn á íslensku?","Já","Nei takk"],
    ga: ["An bhfuil fonn ort an suíomh seo a fheiceáil as Gaeilge?","Tá","Níl, go raibh maith agat"],
    cy: ["Gweld y wefan hon yn Gymraeg?","Ie","Na, diolch"],
    eu: ["Webgune hau euskaraz ikusi nahi duzu?","Bai","Ez, eskerrik asko"],
    gl: ["Queres ver este sitio en galego?","Si","Non, grazas"],
    mt: ["Tixtieq tara dan is-sit bil-Malti?","[personal-removed]","Le, grazzi"],
    be: ["Паказаць гэты сайт па-беларуску?","Так","Не, дзякуй"],
    lb: ["Dëse Site op Lëtzebuergesch weisen?","Jo","Neen, merci"],
    "sr-Latn": ["Prikazati ovaj sajt na srpskom (latinica)?","Da","Ne, hvala"],
    yi: ["צו ווײַזן דעם זײַט אױף ייִדיש?","יאָ","ניין, אַ דאַנק"],
    "es-419": ["¿Ver este sitio en español latinoamericano?","Sí","No, gracias"],
    "pt-PT": ["Ver este site em português europeu?","Sim","Não, obrigado"],
    ht: ["Wè sit sa a an Kreyòl ayisyen?","Wi","Non, mèsi"],
    qu: ["Kay p'anqata Runasimipi qhawarinkichu?","Arí","Manan, yusulpayki"],
    gn: ["Ehecha ko tenda Avañe'ẽme?","Héẽ","Nahániri, aguyje"],
    jam: ["Yuh waan si dis sait inna Patwa?","Yes","No, tenk yuh"],
    nah: ["¿Cuix ticnequi ticitta inin tlahcuilolamatl ipan nahuatlahtolli?","Quemah","Amo, tlazohcamati"],
    af: ["Wil jy hierdie webwerf in Afrikaans sien?", "Ja", "Nee, dankie"],
    yo: ["Ṣé o fẹ́ wo ojúlé yìí ní èdè Yorùbá?", "Bẹ́ẹ̀ ni", "Rárá, ẹ ṣé"],
    ig: ["Ị chọrọ ileba saịtị a n'asụsụ Igbo?", "Ee", "Mba, daalụ"],
    zu: ["Ungathanda ukubona le webhusayithi ngesiZulu?", "Yebo", "Cha, ngiyabonga"],
    so: ["Ma rabtaa inaad degelkan ku aragto Soomaali?", "Haa", "Maya, mahadsanid"],
    om: ["Marsariitii kana Afaan Oromootiin ilaaluu barbaadduu?","Eeyyee","Lakki, galatoomaa"],
    ti: ["እዚ ድሕረ-ገጽ ብትግርኛ ክትርእዮ ትደሊ ዶ?","እወ","ኣይፋል፣ የቐንየልና"],
    sn: ["Unoda kutarisa webhusaiti iyi muchiShona here?","Hongu","Kwete, ndatenda"],
    xh: ["Ungathanda ukubona le sayithi ngesiXhosa?","Ewe","Hayi, enkosi"],
    wo: ["Ndax bëgg nga gis site bi ci Wolof?","Waaw","Déedéet, jërëjëf"],
    rw: ["Wifuza kureba uru rubuga mu Kinyarwanda?","Yego","Oya, murakoze"],
    ln: ["Olingi komona site oyo na Lingála?","Iyo","Te, matondi"],
    ak: ["Wopɛ sɛ wohwɛ saet yi wɔ Akan mu anaa?","[personal-removed]","Daabi, medaase"],
    mg: ["Te hijery amin'ny teny Malagasy ve ity tranonkala ity?","Eny","Tsia, misaotra"],
    st: ["Na u batla ho sheba sebaka sena ka Sesotho?","Ee","Che, kea leboha"],
    tn: ["A o batla go bona websaete eno ka Setswana?","Ee","Nnyaa, ke a leboga"],
    ny: ["Kodi mukufuna kuona tsambali mu Chichewa?","Inde","Ayi, zikomo"],
    mi: ["Kei te hiahia koe ki te tiro i tēnei pae tukutuku ki te reo Māori?", "Āe", "Kāo, mauruuru"],
    sm: ["E te manaʻo e vaʻai i lenei saite i le gagana Sāmoa?", "Ioe", "Leai, faʻafetai"],
    haw: ["Makemake ʻoe e nānā i kēia pūnaewele ma ka ʻōlelo Hawaiʻi?", "ʻAe", "ʻAʻole, mahalo"],
    to: ["Te ke fie sio ki he uepisaiti ni ʻi he lea faka-Tonga?", "ʻIo", "ʻIkai, malō"],
    fj: ["O inaki mo raica na wepsaiti oqo ena vosa vakaviti?", "Io", "Sega, vinaka"],
    ceb: ["Gusto ba nimo tan-awon kini nga website sa Cebuano?", "Oo", "Dili, salamat"],
    ilo: ["Kayatmo kadi a kitaen daytoy a website iti Ilokano?", "Wen", "Saan, agyamanak"],
    hmn: ["Koj puas xav saib lub vev xaib no ua lus Hmoob?", "Yog", "Tsis yog, ua tsaug"],
    lo: ["ທ່ານຕ້ອງການເບິ່ງເວັບໄຊນີ້ເປັນພາສາລາວບໍ?", "ແມ່ນ", "ບໍ່, ຂອບໃຈ"]
  };
  var RTL = { ar: 1, ur: 1, "pa-Arab": 1, fa: 1, ps: 1, ckb: 1, ug: 1, sd: 1, ks: 1, yi: 1 };

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // browser language tag -> one of our codes, "en" for English, or "" for one we don't have
  function match(tag) {
    var t = String(tag || "").toLowerCase().replace(/_/g, "-"), p = t.split("-")[0];
    if (p === "en") return "en";
    if (p === "zh" || p === "yue") {
      if (p === "yue" || /-(hk|mo)$/.test(t) || /-hant/.test(t) && /-hk/.test(t)) return "zh-Hant-HK";
      return /-(hans|cn|sg)/.test(t) || t === "zh" ? "zh-Hans" : "";
    }
    if (p === "pa") return /-(arab|pk)/.test(t) ? "pa-Arab" : "";
    if (p === "fil") return "tl";
    if (p === "es" && /-(419|mx|ar|cl|co|pe|ve|ec|gt|cu|bo|do|hn|py|sv|ni|cr|pa|uy|pr|us)$/.test(t)) return "es-419";
    if (p === "pt" && /-(pt|ao|mz|cv|gw|st|tl)$/.test(t)) return "pt-PT";
    if (p === "sr" && /-latn/.test(t)) return "sr-Latn";
    if (p === "nb" || p === "nn") return "";
    for (var c in T) if (c.toLowerCase() === p) return c;
    return "";
  }
  // the first language in the browser's own order that we know; if that is English, say nothing
  function wanted() {
    var l = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
    for (var i = 0; i < l.length; i++) { var c = match(l[i]); if (c) return c === "en" ? "" : c; }
    return "";
  }

  function init() {
    if (get(DONE)) return;
    var front = !!document.querySelector("details.langd"), app = !!(window.__i18n && window.__i18n.set);
    if (!front && !app) return;
    var want = wanted();
    if (!want || !T[want]) return;
    var cur = "en";
    if (front) { cur = match(document.documentElement.lang) || "en"; }
    else { if (get(KEY) || window.__i18n.lang !== "en") return; }
    if (cur === want) return;

    var path = location.pathname, m = /^\/([a-z]{2,3}(?:-[a-z0-9]{2,4}){0,2})(\/.*)?$/.exec(path.toLowerCase());
    var isLangPath = !!m && m[1] !== "en" && !!document.querySelector('link[rel="alternate"][hreflang="' + (match(m[1]) || m[1]) + '"]');
    var base = isLangPath ? (m[2] || "/") : path;
    var slug = want.toLowerCase();

    var tx = T[want], bar = document.createElement("div");
    bar.className = "fr-langbar"; bar.setAttribute("role", "region"); bar.lang = want; bar.dir = RTL[want] ? "rtl" : "ltr";
    bar.setAttribute("aria-label", tx[0]);
    var q = document.createElement("span"), y = document.createElement("button"), n = document.createElement("button");
    y.type = n.type = "button"; q.textContent = tx[0]; y.textContent = tx[1]; n.textContent = tx[2];
    y.className = "fr-lb-y"; n.className = "fr-lb-n";
    bar.appendChild(q); bar.appendChild(y); bar.appendChild(n);
    var st = document.createElement("style");
    st.textContent = ".fr-langbar{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:9000;width:max-content;display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px);padding:10px 14px;border:1px solid var(--line,#cfd3d6);border-radius:14px;background:var(--card,#fff);color:var(--ink,#1f2328);box-shadow:0 6px 24px rgba(0,0,0,.18);font:500 14px/1.35 Inter,system-ui,sans-serif}" +
      ".fr-langbar button{font:inherit;min-height:36px;padding:0 14px;border-radius:9px;cursor:pointer;border:1px solid var(--line,#cfd3d6);background:none;color:inherit}" +
      ".fr-langbar .fr-lb-y{background:var(--fern,#2f5d3a);border-color:var(--fern,#2f5d3a);color:var(--fernink,var(--fern-ink,#fff))}" +
      ".fr-langbar button:focus-visible{outline:2px solid var(--fern,#2f5d3a);outline-offset:2px}" +
      "body:has([aria-modal=true],.fro,.fro-sc) .fr-langbar{display:none}" +
      "@media(max-width:520px){.fr-langbar>span{flex:1 1 100%;text-align:center}}" +
      "@media(max-width:900px){.fr-langbar.fr-app{bottom:calc(76px + env(safe-area-inset-bottom,0px))}}";
    if (app) bar.classList.add("fr-app");
    function close() { set(DONE, "1"); bar.remove(); st.remove(); }
    n.onclick = close;
    y.onclick = function () {
      set(DONE, "1");
      if (front) { set(KEY, want); location.href = "/" + slug + (base === "/" ? "/" : base) + location.search; }
      else { y.disabled = true; window.__i18n.set(want).then(close, function () { y.disabled = false; }); }
    };
    // picking a language by hand means the question is answered
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".langl a[data-lang]")) set(DONE, "1"); }, true);
    window.addEventListener("fr-lang", close);
    // the first-run screens have their own language step: leave them alone
    setTimeout(function () {
      if (get(DONE) || document.querySelector(".fro, .fro-sc")) return;
      document.head.appendChild(st); document.body.appendChild(bar);
    }, app ? 1500 : 0);
  }
  if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
})();
