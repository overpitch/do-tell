// node tools/bible-test.mjs : the wiki's rules: its file, finding names, years and the checks. Made-up text only.
import * as B from "../web/bible.js";
let bad = 0;
const is = (what, got, want) => { const g = JSON.stringify(got), y = g === JSON.stringify(want); if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + what + (y ? "" : `\n  got  ${g}\n  want ${JSON.stringify(want)}`)); };

// ---------- the file ----------
let t = B.addPage("", "character", "Mara Voss", ["Mara"]);
is("the first page makes the file", t, "# Wiki\n\n## Characters\n\n### Mara Voss\n\n- Also called: Mara\n");
t = B.addPage(t, "thing", "Lantern"); t = B.addPage(t, "place", "Dunmore"); t = B.addPage(t, "character", "Tobin");
is("parts keep their order", t.split("\n").filter(l => l.startsWith("#")), ["# Wiki", "## Characters", "### Mara Voss", "### Tobin", "## Places", "### Dunmore", "## Things", "### Lantern"]);
is("a name already on a page isn't added twice", B.addPage(t, "place", "mara"), t);
t = B.setFacts(t, "Mara Voss", "Died", ["1944"]); t = B.setFacts(t, "Mara Voss", "Born", ["1910"]);
t = B.setAbout(t, "Mara Voss", "Runs the ferry.\n\nHates fog.\n");
const page = n => B.findPage(B.parseBible(t), n);
is("facts and what's written about her", [page("Mara Voss").born, page("Mara Voss").died, page("Mara Voss").about], ["1910", "1944", "Runs the ferry.\n\nHates fog."]);
is("facts are in order in the file", t.includes("- Also called: Mara\n- Born: 1910\n- Died: 1944\n\nRuns the ferry.\n\nHates fog.\n\n### Tobin"), true);
const tricky = "- Born: in a storm\n## Not a heading\n\\# odd\n### nor this\n- a list";
t = B.setAbout(t, "Tobin", tricky);
is("writing that looks like headings or facts comes back as typed", [page("Tobin").about, page("Tobin").born, B.parseBible(t).pages.length], [tricky, "", 4]);
t = B.setFacts(t, "Tobin", "Born", ["1900"]);
is("and still does with a fact added", [page("Tobin").about, page("Tobin").born], [tricky, "1900"]);
is("setting the same thing changes nothing", [B.setAbout(t, "Tobin", tricky) === t, B.setFacts(t, "Tobin", "Born", ["1900"]) === t], [true, true]);
const u = B.setAbout(B.setFacts(t, "Tobin", "Born", []), "Tobin", "");
is("emptied again", u.includes("### Tobin\n\n## Places"), true);
is("renamed to one of its other names", B.findPage(B.parseBible(B.renamePage(t, "Mara Voss", "Mara")), "Mara").also, []);
is("not renamed to another page's name", B.renamePage(t, "Tobin", "Mara"), t);
const k = B.parseBible(B.setKind(t, "Lantern", "place"));
is("moved to another kind", k.pages.map(p => p.name + ":" + p.kind), ["Mara Voss:character", "Tobin:character", "Dunmore:place", "Lantern:place"]);
const org = B.addPage(t, "group", "Harbor Board");
is("a group goes between characters and places", org.split("\n").filter(l => l.startsWith("## ")), ["## Characters", "## Groups", "## Places", "## Things"]);
is("and a page can become one, keeping what's on it", [B.findPage(B.parseBible(B.setKind(t, "Tobin", "group")), "Tobin")].map(p => [p.kind, p.about, p.born]), [["group", tricky, "1900"]]);
is("removed", B.parseBible(B.removePage(t, "Tobin")).pages.map(p => p.name), ["Mara Voss", "Dunmore", "Lantern"]);
const own = "Notes of mine first.\n\n# Wiki\n\nIntro.\n\n## Weather\n\n- It rains\n\n## Characters\n\nCast below.\n\n### Ann\nTall.\n";
const o = B.setFacts(B.addPage(own, "place", "Hill"), "Ann", "Born", ["1950"]);
is("anything else in the file stays", ["Notes of mine first.", "Intro.", "## Weather\n\n- It rains", "Cast below.", "Tall."].every(s => o.includes(s)) && B.parseBible(o).pages.length === 2, true);
const w = B.setFacts("# Wiki\r\n\r\n## Characters\r\n\r\n### Ann\r\n\r\nTall.\r\n", "Ann", "Born", ["1950"]);
is("Windows line ends are kept", w.replace(/\r\n/g, "").includes("\n"), false);

// ---------- chapters ----------
const names = ["01 Harbor", "02 Fog", "03 Fog Bank"];
let y = B.setYear(t, "01 Harbor", names, "1950"); y = B.setYear(y, "02 Fog", names, "1951"); y = B.setYear(y, "01 Harbor", names, "1952");
is("years by chapter", [...B.parseBible(y).years], [["Harbor", "1952"], ["Fog", "1951"]]);
is("a year taken off", [...B.parseBible(B.setYear(y, "02 Fog", names, "")).years], [["Harbor", "1952"]]);
is("the last one takes its heading with it", B.setYear(B.setYear(y, "02 Fog", names, ""), "01 Harbor", names, ""), t);
y = B.setFacts(y, "Tobin", "Also in", ["Fog"]);
y = B.setFacts(y, "Tobin", "Not a problem", ["died in 1944, but in Fog (1951)", "age 40 in Fog (1951)"]);
const r = B.parseBible(B.renameChapters(y, names, ["01 Harbor", "02 Mist", "03 Fog Bank"]));
is("a renamed chapter is followed", [[...r.years], B.findPage(r, "Tobin").alsoIn, B.findPage(r, "Tobin").fine],
  [[["Harbor", "1952"], ["Mist", "1951"]], ["Mist"], ["died in 1944, but in Mist (1951)", "age 40 in Mist (1951)"]]);
is("moving chapters changes nothing", B.renameChapters(y, names, ["02 Harbor", "01 Fog", "03 Fog Bank"]), y);

// ---------- names ----------
const pages = [{ name: "Mara Voss", also: ["Mara", "O'Dell"] }, { name: "Will", also: [] }, { name: "ferryman", also: [] }, { name: "Mar", also: [] }];
const f = B.nameFinder(pages), s = "Mara Voss saw Will. He will go, said MARA’s son. Ferryman! O’Dell left Marathon with the ferryman. *Mara* *Will*";
is("names, whole words, capitals count", f(s).map(m => s.slice(m.from, m.to) + ">" + m.page), ["Mara Voss>Mara Voss", "Will>Will", "MARA>Mara Voss", "Ferryman>ferryman", "O’Dell>Mara Voss", "ferryman>ferryman", "Mara>Mara Voss", "Will>Will"]);
is("no pages, no names", B.nameFinder([])("Mara"), []);
const c1 = "**Dunmore Quay, 1950**\n\nThen Mara Voss ran. Rain fell. “This is Yates, our cook,” said Mara. She met Yates on Tuesday. The rain fell on Dunmore, and Mara slept.\n\nNobody cared. DANGER KEEP OUT read the sign.";
const c2 = "Old Harl Pike sat with Tom Pike. He was old and then nobody spoke.";
const e = B.parseBible("");
is("new names, with their short forms", B.newNames([c1], [c1, c2], e).map(n => [n.name, n.also, n.count]), [["Mara Voss", ["Mara"], 3], ["Yates", [], 2], ["Dunmore", [], 1]]);
const offered = (...lines) => B.newNames(lines, lines, e).map(n => n.name).sort();
is("a whole name, though its words are ordinary ones elsewhere", offered("The Harbor's Night Watch came in.", "Night Watch rules are strict.", "His night was a long watch."), ["Harbor", "Night Watch"]);
is("Fort, Lake and so on belong to the name", offered("We drove to Fort Dunmore.", "Fort Dunmore was shut.", "They held the fort."), ["Fort Dunmore"]);
is("a word that only starts the sentence doesn't", offered("Then Mara left.", "And then Mara sat."), ["Mara"]);
is("'of' inside a name", offered("She worked at the Bank of Dunmore for years.", "He knew the Office of Harbor Lights."), ["Bank of Dunmore", "Office of Harbor Lights"]);
is("but not between two names", offered("It was Mara of Dunmore."), ["Dunmore", "Mara"]);
is("a title isn't part of a name", offered("We met Dr Voss today."), ["Voss"]);
is("nor is one with a period", offered("“Yes, Dr. Voss?”"), ["Voss"]);
is("a nickname in quotes", offered("Rosa “Finch” Adair came in.").includes("Finch"), true);
const cast = names => B.parseBible(names.reduce((x, n) => B.addPage(x, "character", n), "")), left = (b, ...l) => B.newNames(l, l, b).map(n => n.name), at = (b, l) => B.nameFinder(b.pages)(l).map(h => l.slice(h.from, h.to) + "=" + h.page);
const leo = cast(["Ned Sorley"]);
is("a character's first and last names aren't offered again", left(leo, "“Yes, Dr. Sorley?”", "“Call me Ned, please.”", "Then Doctor Sorley sat by Ned."), []);
is("and they count as mentions", at(leo, "“Yes, Dr. Sorley?” Ned Sorley sat. “Call me Ned.” SORLEY!"), ["Sorley=Ned Sorley", "Ned Sorley=Ned Sorley", "Ned=Ned Sorley", "SORLEY=Ned Sorley"]);
is("but not in someone else's name", [at(leo, "We saw Ned Quill there."), left(leo, "We saw Ned Quill there.")], [[], ["Ned Quill"]]);
is("a last name two characters share is neither's, and isn't offered", [at(cast(["Ned Sorley", "Ada Sorley"]), "It was Sorley and Ada."), left(cast(["Ned Sorley", "Ada Sorley"]), "It was Sorley and Ada.")], [["Ada=Ada Sorley"], []]);
const ned = cast(["Ned"]);
is("a page with only a first name still gets the full name offered", [left(ned, "We saw Ned Sorley there.", "Ned Sorley, or Ned, or Sorley.", "It was Ned."), B.similarTo(ned, "Ned Sorley").name], [["Ned Sorley"], "Ned"]);
is("a page of its own comes first", at(cast(["Ned Sorley", "Ned"]), "I saw Ned."), ["Ned=Ned"]);
is("an ordinary word isn't the name", at(cast(["Will Sorley"]), "Will you come? I will. He saw Will."), ["Will=Will Sorley"]);
is("only for characters", at(B.parseBible(B.addPage("", "group", "Night Watch")), "The Night fell."), []);
const likes = (person, ...two) => B.alike(two[0], two[1], person);
is("names alike but for accents or marks", [likes(true, "Zoé Sorley", "Zoe Sorley"), likes(false, "The Night Watch", "Night-Watch")], [1, 1]);
is("likely the same person", [["Ned", "Ned Sorley"], ["Ray Sorley", "Raymond Sorley"], ["R. Sorley", "Ray Sorley"], ["Dr. Sorley", "Ned Sorley"], ["Ned Sorley", "Ned Sorely"]].map(t => likes(true, ...t)), [2, 2, 2, 2, 0]);
is("one letter off", [likes(true, "Mara Dunmore", "Mara Dunmoor"), likes(true, "Mara Dunmore", "Mara Dunmor"), likes(false, "Quillian", "Quillians")], [0, 2, 2]);
is("not the same", [likes(true, "Ned Sorley", "Ada Sorley"), likes(false, "Building B", "Building C"), likes(false, "Harbor", "Harbor Board"), likes(true, "Ned", "Ted")], [0, 0, 0, 0]);
let twin = B.parseBible("").pages.length ? "" : "# Wiki\n\n## Characters\n\n### Zoé Sorley\n\n- Also called: Zoé\n- Born: 1900\n- Also in: Harbor\n\nTall.\n\n### Mara Voss\n\n### Zoe Sorley\n\n- Also called: Zo\n- Born: 1901\n- Died: 1950\n- Moves through time: yes\n- Also in: Quay\n- Not a problem: died in 1950, but in Quay (1960)\n\nShort.\n\n\\### A line like a heading\n";
const same = x => B.similarPages(B.parseBible(x)).map(t => t.map(p => p.name).join(" ~ "));
is("pages that look alike", same(twin), ["Zoé Sorley ~ Zoe Sorley"]);
const one = B.mergePages(twin, "Zoé Sorley", "Zoe Sorley"), z = B.findPage(B.parseBible(one), "Zoé Sorley");
is("a merge keeps every name, chapter and fact", [z.also, z.born, z.died, z.travels, z.alsoIn, z.fine], [["Zoé", "Zoe Sorley", "Zo"], "1900", "1950", true, ["Harbor", "Quay"], ["died in 1950, but in Quay (1960)"]]);
is("and all that's written, with a date that differed", z.about, "Tall.\n\nShort.\n\n### A line like a heading\n\nBorn: 1901 (from the page for Zoe Sorley)");
is("leaving one page, and the others alone", B.parseBible(one).pages.map(p => p.name), ["Zoé Sorley", "Mara Voss"]);
is("the other way round", B.parseBible(B.mergePages(twin, "Zoe Sorley", "Zoé Sorley")).pages.map(p => [p.name, p.born]), [["Mara Voss", ""], ["Zoe Sorley", "1901"]]);
is("nothing to merge", [B.mergePages(twin, "Zoé Sorley", "Nobody"), B.mergePages(twin, "Zoé Sorley", "Zoé Sorley")], [twin, twin]);
const apart = B.addNotSame(twin, "Zoe Sorley", "Zoé Sorley");
is("'Not the same' is kept in the file, once", [same(apart), B.addNotSame(apart, "Zoé Sorley", "Zoe Sorley") === apart, /## Not the same\n\n- Zoe Sorley \/ Zoé Sorley\n$/.test(apart)], [[], true, true]);
is("a new name that looks like a page's", [B.similarTo(B.parseBible(twin), "Zoë Sorley"), B.similarTo(B.parseBible(twin), "Maria Quill")].map(p => p && p.name), ["Zoé Sorley", null]);
is("not the ones that have a page or were turned down", B.newNames([c1], [c1, c2], B.parseBible(B.addNotName(t, "Yates"))).map(n => n.name), []);

// ---------- years ----------
is("years as numbers", ["30 BC", "AD 9", "9 AD", "9", "c. 1910", "44 B.C.", "1 BC", "", "spring", "0"].map(B.yearOf), [-29, 9, 9, 9, 1910, -43, 0, null, null, null]);
is("a chapter's year from its date line", ["**Rome, 18 October, 9 AD**\n**T minus 10 minutes**\n\nText", "**8 April**\n\n**Dunmore, 1950**\nText", "**8 April (9:02 am)**\n\nIn 1950 he", "**1930 hours**\nx", "In 1950", "**AD 9**"].map(B.yearIn), ["9 AD", "1950", null, null, null, "AD 9"]);

// ---------- the checks ----------
const find = B.nameFinder([{ name: "Mara", also: [] }, { name: "Tobin", also: [] }]);
const ages = x => B.agesIn(x, find, () => true).map(a => [a.page, a.age, a.rough, a.year]);
is("an age in the same sentence", ages("Mara was forty-five years old."), [["Mara", 45, false, null]]);
is("and in the one after, with the year it means", ages("They want Tobin. He's about 28 years old, a cook in 9 AD."), [["Tobin", 28, true, "9 AD"]]);
is("written with hyphens", ages("Mara, a 45-year-old woman, sat. Tobin, aged 12, ran."), [["Mara", 45, false, null], ["Tobin", 12, false, null]]);
is("an age at some other time doesn't count", ages("When Mara was ten years old she ran. Mara drank a 30-year-old wine."), []);
is("nor one that could be either's", ages("Mara met Tobin. He was 30 years old."), []);
const P = x => ({ name: "Mara", kind: "character", born: "", died: "", travels: false, toCheck: [], fine: [], ...x });
const ch = [{ title: "Harbor", year: "1940", named: 2, ages: [] }, { title: "Fog", year: "1950", named: 1, ages: [{ page: "Mara", age: 45, rough: false, year: null }] }, { title: "End", year: "1950", named: 0, added: true }, { title: "Later", year: null, named: 4 }];
const seen = p => B.checks(p, ch).map(c => [c.kind, c.chapters.map(c => c.title)]);
is("named after dying, or there without being named", seen(P({ died: "1944" })), [["died", ["Fog", "End"]]]);
is("named before being born", seen(P({ born: "1945" })), [["born", ["Harbor"]], ["age", ["Fog"]]]);
is("an age that doesn't fit", seen(P({ born: "1910" })), [["age", ["Fog"]]]);
is("either side of a birthday fits", [seen(P({ born: "1905" })), seen(P({ born: "1904" })), seen(P({ born: "1903" })).length], [[], [], 1]);
is("someone who moves through time isn't checked by chapter", seen(P({ born: "1910", died: "1944", travels: true })), []);
is("died before being born", seen(P({ born: "1910", died: "1900", travels: true })), [["order", []]]);
const said = B.checks(P({ died: "1944" }), ch)[0].keys;
is("not a problem, until the facts change", [seen(P({ died: "1944", fine: said })), seen(P({ died: "1943", fine: said })).length], [[], 1]);
is("a year that can't be read is left alone", seen(P({ died: "in the war" })), []);

const fair = B.setFacts(B.addPage(t, "event", "Lantern Fair"), "Lantern Fair", "When", ["every October"]);
is("an event goes between places and things", fair.split("\n").filter(l => l.startsWith("## ")), ["## Characters", "## Places", "## Events", "## Things"]);
is("and keeps when it is", [B.findPage(B.parseBible(fair), "Lantern Fair")].map(p => [p.kind, p.when]), [["event", "every October"]]);
is("which goes again when it's emptied", B.setFacts(fair, "Lantern Fair", "When", [""]), B.addPage(t, "event", "Lantern Fair"));

// Files from when the wiki was the Story Bible and groups were Organizations.
const early = "# Story Bible\n\n## Characters\n\n### Ann\n\n\\# Story Bible\n\n## Organizations\n\n### Harbor Board\n\nMeets on Mondays.\n";
is("an early file still reads", B.parseBible(early).pages.map(p => [p.name, p.kind]), [["Ann", "character"], ["Harbor Board", "group"]]);
is("a new group joins the old part", B.addPage(early, "group", "Rope Guild").split("\n").filter(l => /^##/.test(l)), ["## Characters", "### Ann", "## Organizations", "### Harbor Board", "### Rope Guild"]);
is("brought up to date, only the two headings change", B.upgrade(early), early.replace("# Story Bible", "# Wiki").replace("## Organizations", "## Groups"));
is("line endings are kept", B.upgrade("# Story Bible\r\n\r\n## Organizations\r\n"), "# Wiki\r\n\r\n## Groups\r\n");
is("and a current file is left alone", B.upgrade(t), t);

// ---------- what's known ----------
{
const texts = [{ title: "Harbor", text: "She shook out her black\nhair. “*Red*, once,” said Mara’s aunt. She wore a red cap." }, { title: "Fog", text: "Mara tied her red braid. A loose hair fell." }];
const on = (x, n = "Mara Voss") => B.findPage(B.parseBible(x), n);
let v = B.addPage("", "character", "Mara Voss", ["Mara"]);
v = B.setKnown(B.setKnown(B.setKnown(v, "Mara Voss", "Limp", ""), "Mara Voss", "looks", "red: going  gray"), "Mara Voss", "Age", "34");
is("facts are lines in the file, the usual ones first", v.split("\n").filter(l => l.startsWith("- Known")), ["- Known: Age: 34", "- Known: looks: red: going gray", "- Known: Limp:"]);
is("and read back", on(v).known, [{ label: "Age", value: "34" }, { label: "looks", value: "red: going gray" }, { label: "Limp", value: "" }]);
is("a usual one goes when emptied, one you named stays until it's taken off", [on(B.setKnown(v, "Mara Voss", "Age", " ")).known.length, on(B.setKnown(v, "Mara Voss", "Limp", "")).known.length, on(B.dropKnown(v, "Mara Voss", "limp")).known.length], [2, 3, 2]);
const say = "“her red braid” in Fog, but “her black hair” in Harbor";
const items = [{ page: "Mara", label: "looks", quote: "her red braid", chapter: "Fog" }, { page: "Mara", label: "Looks", quote: "her black hair", chapter: "harbor" }, { page: "Mara", label: "Looks", quote: "\"Red, once,\" said Mara's aunt", chapter: "Harbor" },
  { page: "Mara", label: "Looks", quote: "her blue hair", chapter: "Fog" }, { page: "Nobody", label: "Looks", quote: "her red braid", chapter: "Fog" }, { page: "Mara", label: "Looks", quote: "her red braid", chapter: "Nowhere" }, { page: "Mara", check: say }, { page: "Mara", check: "“her blue hair” in Fog" }];
const r = B.addFound(v, items, texts), w2 = r.text;
is("only quotes that are in their chapter are added", [r.added.length, r.left.map(l => l.why)], [4, ["not in the chapter word for word", "no page has this name", "no chapter has this name", "a passage it quotes isn't in the chapters"]]);
is("and what you wrote stays as it was", on(w2).known, on(v).known);
is("a second time adds nothing", B.addFound(w2, items, texts).text, w2);
const off = B.dropFound(w2, "Mara Voss", on(w2).found[0]);
is("one taken off doesn't come back", [on(off).found.length, B.addFound(off, items, texts).text === off], [2, true]);
const later = B.addFound(w2, [], [{ title: "Harbor", text: "" }, texts[1]]);
is("ones edited out of their chapter are cleared away", [later.gone, on(later.text).found.map(f => f.quote), on(later.text).toCheck, on(later.text).known.length], [3, ["her red braid"], [], 3]);
is("a quote is found over a line break, but not inside a word", [B.findQuote(texts[0].text, "black hair"), B.findQuote("a redder cap", "red")], [{ from: 18, to: 28 }, null]);
const said = (x, cs) => B.checks(on(x), cs.map(c => ({ ...c, year: null, named: 1 }))).map(c => c.say);
is("a disagreement shows while both passages are there", [said(w2, texts), said(w2, texts.slice(1))], [[say], []]);
is("and not once it's not a problem", [said(B.setFacts(w2, "Mara Voss", "Not a problem", [say]), texts), B.addFound(B.setFacts(B.setFacts(w2, "Mara Voss", "To check", []), "Mara Voss", "Not a problem", [say]), items, texts).added.length], [[], 0]);
const moved = on(B.renameChapters(w2, ["01 Fog", "02 Harbor"], ["01 Harbor", "02 Quay"]));
is("renamed chapters are followed, even ones that trade names", [moved.found.map(f => f.chapter), moved.toCheck], [["Harbor", "Quay", "Quay"], ["“her red braid” in Harbor, but “her black hair” in Quay"]]);
let two = B.setKnown(B.setKnown(B.addPage(w2, "character", "Maria Vos"), "Maria Vos", "Age", "36"), "Maria Vos", "Eyes", "green");
two = on(B.mergePages(B.addFound(two, [{ page: "Maria Vos", label: "Looks", quote: "A loose hair", chapter: "Fog" }], texts).text, "Mara Voss", "Maria Vos"));
is("merging keeps both pages' facts and quotes", [two.known.map(k => k.label + "=" + k.value), two.found.length, two.about], [["Age=34", "looks=red: going gray", "Eyes=green", "Limp="], 4, "Age: 36 (from the page for Maria Vos)"]);
const odd = "- Found: a coin\n- Known: nothing";
is("writing that only looks like a fact stays writing", [on(B.setAbout(w2, "Mara Voss", odd)).about, B.parseBible("## Characters\n\n### Ann\n\n- Found: a coin\n").pages[0].about], [odd, "- Found: a coin"]);
}
{
  const file = ["zed", "José Quill", "Dock 10", "Jose Abel", "Ámbar", "Dock 9", "Bram", "Joseph"].reduce((t, n) => B.addPage(t, "character", n), ""), pages = B.parseBible(file).pages;
  is("pages from A to Z, whatever the accents and capitals", B.byName(pages).map(p => p.name).join(), "Ámbar,Bram,Dock 9,Dock 10,Jose Abel,José Quill,Joseph,zed");
  is("and the file's own order is left alone", pages[0].name, "zed");
}
process.exit(bad ? 1 : 0);
