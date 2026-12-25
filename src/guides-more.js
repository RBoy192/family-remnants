// More public guides, each written around one long-tail search. Keep real family names out: public pages.
const CTA = `<div class="cta"><p>Ready to try it?</p><div class="ctas"><a class="btn pri" href="/start">Start your family tree</a><a class="btn" href="/signup">Create free account</a></div></div>`;

export const MORE_LINKS = [
  ["move-from-ancestry", "Move your tree from Ancestry"],
  ["family-tree-school-project", "Family tree for a school project"],
  ["multicultural-family-tree", "Arabic and multicultural family trees"],
  ["family-echo-alternative", "A Family Echo alternative"],
  ["view-gedcom-file-online", "Open a GEDCOM file online"],
  ["cousin-chart", "Cousin chart: 1st, 2nd, once removed"],
  ["print-family-tree", "Print your family tree"],
];

export const MORE_LEADS = {
  "move-from-ancestry": "Download your tree from Ancestry and keep your family here, step by step.",
  "family-tree-school-project": "A simple tree in three generations, ready to hand in.",
  "multicultural-family-tree": "Naming customs, original scripts, right-to-left languages and calendars.",
  "family-echo-alternative": "Moving a tree from Family Echo, and what is different.",
  "view-gedcom-file-online": "See what is inside a .ged file without installing software.",
  "cousin-chart": "What first, second and once removed really mean.",
  "print-family-tree": "Charts, descendant lists and a family book, ready to print.",
};

export const MORE_PAGES = {
  "move-from-ancestry": {
    title: "Move Your Family Tree from Ancestry: Download and Import a GEDCOM",
    desc: "How to download your tree from Ancestry as a GEDCOM file and bring it into Family Remnants, what comes across, what doesn't, and why you can keep both.",
    h1: "How to move your family tree from Ancestry",
    lead: "You can keep researching on Ancestry and keep your family's tree somewhere private that you control. Download your tree from Ancestry as a GEDCOM file, then import it here. Your tree on Ancestry stays exactly as it is.",
    body: `
<p><i>Family Remnants is an independent site and is not affiliated with Ancestry. Ancestry's menus change from time to time, so if a button has moved, look for <b>Tree Settings</b> or <b>Export tree</b>.</i></p>
<h2>1. Download your tree from Ancestry</h2>
<ol>
<li>On a computer (the Ancestry mobile app can't export), sign in and open the tree from the <b>Trees</b> menu.</li>
<li>Click the tree's name at the top left and choose <b>Tree Settings</b> (some versions say <b>View tree settings</b>).</li>
<li>Click <b>Export tree</b> and wait while the file is built. A big tree can take a few minutes.</li>
<li>Click <b>Download your GEDCOM file</b>. It saves as a file ending in .ged, sometimes inside a .zip.</li>
</ol>
<p>Only the owner of a tree can export it, and a free Ancestry account can export a tree it owns. Exporting does not change your tree on Ancestry. If you only have edit access to someone else's tree, ask the owner to send you the file.</p>
<h2>2. Bring it into Family Remnants</h2>
<ol>
<li><a href="/signup">Create an account</a>, or open a new tree in the one you have.</li>
<li>Open <b>Tools</b> in the side menu and choose <b>Import or export</b>.</li>
<li>Choose the .ged file, or the .zip as it came.</li>
<li>Read the match check. It lists who is in the file and lets you untick anyone you don't want, and if you are adding to a tree that already has people, it shows who looks like the same person so nobody is doubled.</li>
<li>Confirm. Then look the tree over for anyone who got doubled up.</li>
</ol>
<div class="tip"><p><b>Good to know:</b> importing an Ancestry file is free, and so is exporting your tree back out as GEDCOM whenever you like.</p></div>
<h2>What comes across, and what doesn't</h2>
<p><b>Comes across:</b> names (including married and alternate names), sex, births, deaths, burials, baptisms, marriages and divorces, places, occupations, residences, parents, partners and children (including adopted, step and foster links where Ancestry marks them), and notes you typed into the tree.</p>
<p><b>Does not come across:</b></p>
<ul>
<li><b>Photos and documents.</b> Ancestry's GEDCOM only points at pictures, so the files themselves are not in it. Pictures that are web links come across as links. For the files, save them from each person's gallery on Ancestry and attach them here. Exports that do include the pictures (a .zip from MyHeritage, for example) bring them in when you press Add.</li>
<li><b>Source citations.</b> Citations in the file (the record title, page, repository and your notes) come across as sources on the right fact, such as a birth or a marriage. Ancestry's own record hints and links stay on Ancestry.</li>
<li><b>DNA matches, comments and other members' trees.</b> These stay on Ancestry.</li>
</ul>
<h2>Living people</h2>
<p>Ancestry hides living people from other members, but your own export contains their names and details in full. Once your tree is here, living people can be kept out of anything you share, print or export with the privacy options, and you choose exactly who can see the tree.</p>
<h2>Keep both</h2>
<p>Many people keep doing record research on Ancestry and use Family Remnants for the family's own tree: the stories, photos and relatives who should see it, and nobody else. When you find something new, add it in either place, or export from Ancestry again and use the match check to bring in only what is new.</p>
${CTA}`,
    faq: [
      ["Can I move my tree from Ancestry for free?", "Yes. Downloading your tree from Ancestry is free for the tree's owner, and importing the file into Family Remnants is free too. A free tree has a limit on how many people it holds, and the optional Plus plan removes it."],
      ["Do my photos come across from Ancestry?", "Only as links. A GEDCOM file points at pictures but does not hold them, so save the photos from Ancestry and attach them to each person here. Sources, notes and life events do come across."],
      ["Will my tree on Ancestry change?", "No. Exporting only makes a copy, and your tree on Ancestry stays as it is."],
      ["Are you affiliated with Ancestry?", "No. Family Remnants is an independent site."],
    ],
  },

  "family-tree-school-project": {
    title: "How to Make a Family Tree for a School Project (Free)",
    desc: "Make a family tree for school in minutes: start with yourself, add parents and grandparents, then print or save a picture to hand in. Free, no download.",
    h1: "How to make a family tree for a school project",
    lead: "A school family tree usually needs you, your parents, your grandparents and sometimes aunts, uncles and cousins. Here is the quickest way to make a tidy one, for free and without installing anything.",
    body: `
<h2>Before you start</h2>
<p>Ask a parent or grandparent for the names and birth years of your grandparents. Dates and places are optional, so a tree with only names is still a good tree. If your teacher wants a certain number of generations, check that first.</p>
<h2>Steps</h2>
<ol>
<li>Open a <a href="/start">blank tree</a>. The first card is you: click it and type your name.</li>
<li>Use the buttons around your card to add your <b>parents</b>, then do the same for each of them to add your <b>grandparents</b>.</li>
<li>Add brothers and sisters from your parents' card, and aunts, uncles and cousins the same way.</li>
<li>Click anyone to add a birth year or a photo.</li>
<li>Choose <b>Fit</b> to see everyone at once, then save the tree as a picture or print it from the Tools menu.</li>
</ol>
<h2>Tips for a better grade</h2>
<ul>
<li>Keep it to the generations your teacher asked for. A neat three-generation tree beats a messy ten-generation one.</li>
<li>Add one short story under a person, such as where they grew up or a job they did.</li>
<li>Use the same date style for everyone.</li>
<li>Ask permission before putting living relatives' details on something shared with the class.</li>
</ul>
<p>Your tree stays in your browser until you make an account, so you can try it first. To work on it with a parent, <a href="/guides/share-family-tree-with-relatives">share it with a link</a>.</p>
${CTA}`,
    faq: [
      ["How many generations should a school family tree have?", "Most assignments ask for three: you, your parents and your grandparents. Check your teacher's instructions, then add more if you like."],
      ["Can I print it?", "Yes. You can print the tree, or save it as a picture to put in a document or poster."],
      ["Do I need an account?", "No. You can build the tree first and make a free account later to keep it online."],
    ],
  },

  "multicultural-family-tree": {
    title: "Arabic and Multicultural Family Tree Maker (Names, Scripts, Calendars)",
    desc: "A family tree maker for families whose names don't follow one pattern: patronymics, original scripts, right-to-left languages, other calendars and 33 interface languages. Free.",
    h1: "Family trees for Arabic and multicultural families",
    lead: "Many family tree tools assume a first name, a middle name and one surname that passes from father to child. Plenty of families do not work that way. Family Remnants lets you record names the way your family really uses them.",
    body: `
<h2>Names that don't fit one pattern</h2>
<p>Each person's name can be split into parts: a family name, a naming custom such as a patronymic (son or daughter of), and a clan or tribal name. You can also keep the name in its original script next to the Latin spelling, so a name written in Arabic, Urdu, Persian, Hindi, Chinese or another script sits beside how you spell it in English.</p>
<p>A Name order setting controls whether family names are shown first or last, so the tree reads naturally for your family.</p>
<h2>Right-to-left languages</h2>
<p>The interface comes in 33 languages, including Arabic, Persian, Urdu and Hebrew, and right-to-left languages flip the layout properly. Pick a language with the globe button beside the light and dark switch.</p>
<h2>Kinship words in your language</h2>
<p>Many languages have exact words for relatives that English lacks, such as separate words for a mother's brother and a father's brother. The relationship finder uses those words where the language has them.</p>
<h2>Other calendars</h2>
<p>Dates can be shown beside other world calendars, such as Hijri and Hebrew, and approximate dates like "about 1930", "before 1950" or "spring 1962" are fine for people nobody recorded exactly.</p>
<h2>Places that changed names</h2>
<p>If a town was renamed or a country no longer exists, the tree can show today's name beside the old one, so cousins in a different country can find it on a map.</p>
<h2>Marriages that don't look the same everywhere</h2>
<p>Record civil, religious and customary partnerships, more than one partner, and ties beyond blood such as foster, step and adoptive links. <a href="/guides/family-tree-both-sides">More on both sides of the family</a>.</p>
${CTA}`,
    faq: [
      ["Can I enter names in Arabic script?", "Yes. Every person can have a name in their original script as well as the Latin spelling."],
      ["Does it support right-to-left languages?", "Yes. Arabic, Persian, Urdu and Hebrew switch the whole layout to right-to-left."],
      ["Can I use the Hijri calendar?", "Yes. Dates can be shown beside several world calendars, including Hijri."],
    ],
  },

  "family-echo-alternative": {
    title: "Family Echo Alternative: Free Family Tree Maker with GEDCOM Import",
    desc: "Looking for a Family Echo alternative? Import your tree from a GEDCOM file and keep going in Family Remnants: free to start, sharing and stories.",
    h1: "A Family Echo alternative",
    lead: "If you built a tree in Family Echo and want somewhere else to keep it, or to try a different look, you can bring it across in a few minutes. Family Remnants is free to start and runs in your browser.",
    body: `
<h2>Move your tree across</h2>
<ol>
<li>In Family Echo, export your tree as a GEDCOM (.ged) file.</li>
<li>In Family Remnants, open Tools, then <b>Import or export</b>, and choose the file.</li>
<li>You'll see a match check before anything is added, so people already in your tree aren't duplicated.</li>
</ol>
<p>Imports from Ancestry and MyHeritage exports work the same way. <a href="/guides/import-gedcom">More on GEDCOM</a>, or the <a href="/guides/move-from-ancestry">guide to moving from Ancestry</a>.</p>
<h2>What you get</h2>
<ul>
<li>An hourglass tree that opens on whoever you pick, and a <a href="/guides/family-fan-chart">fan chart</a>.</li>
<li>Both sides of the family drawn in different colours, so in-laws are easy to follow.</li>
<li>Edit and view-only links for <a href="/guides/share-family-tree-with-relatives">relatives</a>, with a history of who changed what.</li>
<li>Stories, photos and documents attached to each person.</li>
<li>Light and dark themes, and 33 languages.</li>
</ul>
<h2>Keep your data portable</h2>
<p>You can export again as GEDCOM, a spreadsheet, a picture or a full backup at any time, so you are never locked in.</p>
${CTA}`,
    faq: [
      ["Is Family Remnants free?", "Yes, it is free to start and there is nothing to install. An optional Plus plan adds more storage, bigger trees and extras."],
      ["Can I take my tree back out?", "Yes. Export as GEDCOM, a spreadsheet, a picture or a full backup whenever you like."],
    ],
  },

  "view-gedcom-file-online": {
    title: "Open and View a GEDCOM File Online, Free (.ged Viewer)",
    desc: "Open a .ged GEDCOM file in your browser and see it as a family tree, a fan chart and a timeline. Free, with no software to install.",
    h1: "How to open a GEDCOM file online",
    lead: "A GEDCOM file (.ged) is the standard way family tree programs swap data. It is plain text, so it is hard to read by eye. You can open it in Family Remnants and see it as a proper tree.",
    body: `
<h2>Open it</h2>
<ol>
<li>Go to <a href="/start">a blank tree</a>.</li>
<li>Open Tools, then <b>Import or export</b>, and choose your .ged file.</li>
<li>Check the match summary and confirm. The tree appears, centred on a person you choose.</li>
</ol>
<h2>What you can do with it</h2>
<ul>
<li>See it as an hourglass tree, a <a href="/guides/family-fan-chart">fan chart</a> or a timeline.</li>
<li>Find mistakes: dates that can't be right, people with no parents, places spelled in more than one way.</li>
<li>Turn it into a spreadsheet, or print a <a href="/guides/print-family-tree">family book</a>.</li>
</ul>
<h2>Where do I get a GEDCOM file?</h2>
<p>Most family tree sites and programs have an export option in their menu, often under Settings or Download. Choose GEDCOM, or .ged.</p>
<p>Your file stays in your browser until you make an account and save the tree.</p>
${CTA}`,
    faq: [
      ["What is a GEDCOM file?", "A plain-text file in a standard format that family tree programs use to move trees between each other. It usually ends in .ged."],
      ["Is my file uploaded anywhere?", "Not until you make an account and save the tree. Until then it stays in your browser."],
    ],
  },

  "cousin-chart": {
    title: "Cousin Chart: First, Second Cousins and Once Removed Explained",
    desc: "What does second cousin or first cousin once removed mean? A plain explanation with a chart, plus how to find the relationship between any two people in your tree.",
    h1: "Cousin chart: first, second and once removed",
    lead: "Cousin names look confusing, but they follow two simple rules. Once you know them you can work out any relationship in your family.",
    body: `
<h2>The two rules</h2>
<ol>
<li>Your <b>cousin degree</b> (first, second, third) is set by the closest ancestors you share: grandparents make you first cousins, great-grandparents make you second cousins, and so on.</li>
<li>The <b>removed</b> number is the difference in generations between the two of you.</li>
</ol>
<h2>Quick table</h2>
<table class="tbl">
<thead><tr><th>Shared ancestor</th><th>Same generation</th><th>One generation apart</th></tr></thead>
<tbody>
<tr><td>Grandparents</td><td>First cousins</td><td>First cousins once removed</td></tr>
<tr><td>Great-grandparents</td><td>Second cousins</td><td>Second cousins once removed</td></tr>
<tr><td>Great-great-grandparents</td><td>Third cousins</td><td>Third cousins once removed</td></tr>
</tbody>
</table>
<h2>Examples</h2>
<ul>
<li>Your parent's first cousin is your <b>first cousin once removed</b>.</li>
<li>Your first cousin's child is also your first cousin once removed.</li>
<li>Two people of the same generation who share great-grandparents are <b>second cousins</b>.</li>
</ul>
<h2>Let the tree work it out</h2>
<p>Pick any two people in your tree and the relationship finder tells you how they are related, in your own language, with the path between them highlighted. <a href="/start">Try it on a blank tree</a>.</p>
${CTA}`,
    faq: [
      ["What does once removed mean?", "It means the two people are in different generations. One removed means a generation apart, two removed means two."],
      ["What is the difference between a second cousin and a first cousin once removed?", "Second cousins share great-grandparents and are in the same generation. A first cousin once removed shares grandparents but is a generation apart."],
    ],
  },

  "print-family-tree": {
    title: "How to Print Your Family Tree: Charts, Lists and a Family Book",
    desc: "Print your family tree as a chart, a descendants list, an ancestors chart or a family book to give at a gathering. Free, from your browser.",
    h1: "How to print your family tree",
    lead: "A printed tree is the best gift at a family gathering. You can print the tree as it looks on screen, or choose a report that is laid out for paper.",
    body: `
<h2>Print what is on screen</h2>
<p>Choose the view you want, then use <b>Print this view</b>. If you only want blood relatives, switch on the in-laws toggle first.</p>
<h2>Reports made for paper</h2>
<p>Under Tools, choose <b>Print a report</b>:</p>
<ul>
<li><b>Group sheet:</b> one page for a couple and their children.</li>
<li><b>Descendants list:</b> everyone who comes from one person, indented by generation.</li>
<li><b>Ancestors chart:</b> everyone above one person.</li>
</ul>
<h2>A family book</h2>
<p>The family book collects everyone with their facts and stories into pages you can print or save as a PDF.</p>
<h2>Save a picture</h2>
<p>You can also save the tree as an image to put on a poster or in a document. See <a href="/how-it-works">how Family Remnants works</a> for the full tour.</p>
${CTA}`,
    faq: [
      ["Can I print a fan chart?", "Yes. Switch to the fan chart and print or save it as a picture."],
      ["Can I print only part of the tree?", "Yes. The reports start from one person you choose."],
    ],
  },
};

// Guides with no translations yet go here: they stay English-only (no /es/... copies, no hreflang, no picker).
// All six guides above are translated into every language, so this is empty.
export const EN_ONLY_PATHS = [];
