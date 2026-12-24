// Checks the sentence reader behind Tools > Paste a paragraph (public/site/paste.js). Invented names only.
//   node tools/paste-check.mjs        exit 1 if a case reads differently from what is listed here
import fs from "node:fs";
import vm from "node:vm";
const box = { __pasteExports: {} };
box.globalThis = box;
vm.runInNewContext(fs.readFileSync(new URL("../public/site/paste.js", import.meta.url), "utf8"), box);
const { parseText } = box.__pasteExports;
const show = (r) => ({
  people: r.people.map((p) => p.name + (p.sex ? "(" + p.sex + ")" : "") + JSON.stringify(p.f)).join(" | "),
  couples: r.couples.map((c) => `${c.a.name}+${c.b.name}${c.md ? " " + c.md : ""}${c.mp ? " @" + c.mp : ""}`).join("; "),
  kids: r.kids.map((k) => `${k.child.name}<-${k.a.name}${k.b ? "&" + k.b.name : ""}`).join("; "),
  unparsed: r.unparsed.join(" | "),
});
const CASES = [
  ["Jan Rowe (1921-1994) married Mia Hale in June 1950 in Springfield. They had three children: Tom, Ann and Lee. Tom was born on 4 May 1952 and died in 2010.",
    { couples: "Jan Rowe+Mia Hale June 1950 @Springfield", kids: "Tom<-Jan Rowe&Mia Hale; Ann<-Jan Rowe&Mia Hale; Lee<-Jan Rowe&Mia Hale", unparsed: "", has: ['"b":"4 May 1952"', '"dd":"2010"', '"b":"1921"'] }],
  ["In 1950, Omar Reed married Nora Lane. He was born in 1925 in Basra and died in 1999 at the age of 74 of cancer. She was born in 1930.",
    { couples: "Omar Reed+Nora Lane 1950", unparsed: "", has: ["Omar Reed(M)", "Nora Lane(F)", '"pl":"Basra"', '"cd":"cancer"', '"dd":"1999"'] }],
  ["Kim Doe, son of Al Doe and Bea Doe, was born in 1960. Kim has a son named Max and a daughter, Zoe.",
    { kids: "Kim Doe<-Al Doe&Bea Doe; Max<-Kim Doe; Zoe<-Kim Doe", unparsed: "", has: ["Kim Doe(M)", "Max(M)", "Zoe(F)", '"b":"1960"'] }],
  ["Pat Moss had 2 sons and a daughter: Ned, Ole and Pia. Gone to the shops.",
    { kids: "Ned<-Pat Moss; Ole<-Pat Moss; Pia<-Pat Moss", unparsed: "Gone to the shops." }],
  ["Lena Ford was born between 1900 and 1902 in the village of Oak Hill. Her father was Ray Hart. Lena's mother was Joy Hart.",
    { couples: "Ray Hart+Joy Hart", kids: "Lena Ford<-Ray Hart&Joy Hart", has: ['"pl":"the village of Oak Hill"'] }],
  ["Wang Lei married Li Na around 1948. Their son Wang Wei was born in the 1950s. He died young.",
    { couples: "Wang Lei+Li Na around 1948", kids: "Wang Wei<-Wang Lei&Li Na", unparsed: "young" }],
  ["John Smith married Mary O'Neil-Brown, daughter of Pat O'Neil and Sue Brown, in 1960. Dr. Anne Lee was born 3rd March 1900.",
    { kids: "Mary O'Neil-Brown<-Pat O'Neil&Sue Brown", has: ['"ti":"Dr"', "John Smith+Mary O'Neil-Brown 1960"] }],
  ["أحمد married ليلى in 1950 in Basra. They had two sons, عمر and سامي.",
    { couples: "أحمد+ليلى 1950 @Basra", kids: "عمر<-أحمد&ليلى; سامي<-أحمد&ليلى" }],
  ["Nothing here is about people at all.", { people: "", unparsed: "Nothing here is about people at all." }],
];
let bad = 0;
for (const [text, want] of CASES) {
  const got = show(parseText(text, (s) => s)), all = Object.values(got).join("\n");
  for (const [k, v] of Object.entries(want)) {
    if (k === "has") { for (const x of v) if (!(all + "\n" + got.couples).includes(x)) { bad++; console.log("MISSING", JSON.stringify(x), "in:", text); } }
    else if (got[k] !== v) { bad++; console.log("DIFF", k, "\n  want:", v, "\n  got: ", got[k], "\n  in:", text); }
  }
}
console.log(bad ? bad + " problem(s)" : "paste reader: " + CASES.length + " cases ok");
process.exit(bad ? 1 : 0);
