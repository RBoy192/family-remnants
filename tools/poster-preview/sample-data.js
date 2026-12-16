// Invented sample family (no real names) for previews.
(function (g) {
  var M = ["Alaric","Benedict","Cassius","Dorian","Emeric","Felix","Gideon","Horatio","Ignatius","Jasper","Leopold","Lucian","Magnus","Nathaniel","Octavian","Peregrine","Quentin","Rupert","Sebastian","Tobias","Ulysses","Valentine","Wendell","Ambrose","Barnaby","Cornelius","Edmund","Florian","Godfrey","Hugo","Ivo","Laurence","Matthias","Oswin","Percival","Roland","Silas","Thaddeus","Anselm","Bertram"];
  var F = ["Adelaide","Beatrix","Clementine","Delphine","Eleanora","Florence","Genevieve","Henrietta","Imogen","Juliet","Leonora","Marguerite","Ophelia","Philippa","Rosalind","Seraphina","Theodora","Vivienne","Winifred","Arabella","Celeste","Esme","Isadora","Lavinia","Mirabel","Odette","Perpetua","Rowena","Sabine","Tabitha","Ursula","Wilhelmina","Aurelia","Cordelia","Evangeline","Honora","Lucinda","Octavia","Rosamund","Sylvie"];
  var S = ["Ashcombe","Bellweather","Carrow","Davenant","Ellingham","Fairleigh","Grantham","Holloway","Islington","Kenward","Lindqvist","Marchetti","Northcote","Oakhurst","Pemberly","Quillfeather","Radcliffe","Stanmore","Thistlewood","Underwood","Vasquez","Whitlock","Yardley","Abernathy","Blackwood","Castellane","Dunmore","Everleigh","Fenwick","Galloway","Harrowgate","Ingleby","Jessamy","Kingsley","Lockwood","Merriweather","Nightingale","Ormsby","Prescott","Rosewarne","Sinclair","Tremaine","Vance","Wyndham","Albright","Beaumont","Corrigan","Delacroix","Fairfax","Greenhalgh","Hawthorne","Ivers","Kestrel","Langley","Montrose","Norwood","Ostrander","Penhallow","Ravenscroft","Sterling","Trevelyan","Valmont","Westbrook","Ashdown"];
  g.samplePeople = function (gens, seed) {
    var r = (function (a) { return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(seed || 11);
    var P = {}, mi = 0, fi = 0, si = 1, last = 1 << (gens + 1);
    P[1] = { first: "Elowen", last: "Ashcombe", b: 1991, sex: "f" };
    for (var n = 2; n < last; n++) {
      var c = P[n >> 1], male = n % 2 === 0;
      var b = c.b - Math.round(24 + r() * 12);
      var p = { b: b, sex: male ? "m" : "f", first: male ? M[(mi++ * 7 + 3) % M.length] : F[(fi++ * 11 + 5) % F.length] };
      p.last = male ? c.last : S[si++ % S.length];
      if (male && c.sex === "f") p.last = c.last;
      var d = b + Math.round(58 + r() * 36); if (d < 2025) p.d = d;
      P[n] = p;
    }
    // fathers carry the child's surname, so a mother's father carries her maiden name
    for (var k = 2; k < last; k++) if (k % 2 === 0) P[k].last = P[k >> 1].last;
    Object.keys(P).forEach(function (k) { var p = P[k]; p.yrs = p.d ? p.b + " – " + p.d : "b. " + p.b; });
    return P;
  };
})(typeof window !== "undefined" ? window : globalThis);
