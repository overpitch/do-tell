// The Defects list: reading a pasted list, keeping it as a checklist in the sheet's file, and finding quoted
// wording in a chapter. All made-up text. Run: node tools/defects-test.mjs

const d = await import("../web/defects.js");
const s = await import("../web/sheetparts.js");
let bad = 0; const ok = (w, y) => { if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + w); };

// A pasted list, in loose shapes.
const pasted = `Here is what I found in the chapter:

* "The lantern swung twice" has no full stop.
* Spelling: "lite", "recieve" and "seperate".
- [x] “Where is the keys?" should be "Where are…".
  It carries on to a second line.
• "a three foot sized box" would read better as "a three-foot box".
1. "*Nobody. She said it aloud…" has stray italic marks.

A closing remark.`;
const p = d.parsePaste(pasted);
ok("each bullet is one defect, whatever the bullet", p.items.length === 5);
ok("lines that aren't part of a bullet are counted, not added", p.left.join("|") === "Here is what I found in the chapter:|A closing remark.");
ok("a ticked bullet comes in as fixed", p.items[2].state === "fixed" && p.items[0].state === "open");
ok("a bullet that runs on is one defect", p.items[2].text.endsWith("It carries on to a second line."));
const lines = d.parsePaste("first thing\n\nsecond thing\n");
ok("with no bullets, each line is one", lines.items.length === 2 && lines.left.length === 0);

// A numbered list in sections, with an introduction, headings and closing notes that have no numbers.
const long = `The opening works now.
Start with these

1. "The cart" is red here and blue later. Pick one, because a reader who has just seen it will certainly notice the change.
2. Mara leaves twice.

Wrong words
3. "the the bell": "the bell"
4. "a loafs": "a loaf"
Punctuation
5. "Stop" needs a full stop.
One for Dawn: the baker has three sons there.
Shall I fix 3 to 5?`;
const sec = d.parsePaste(long);
ok("every number is one defect, and headings aren't stuck onto the one before", sec.items.length === 5 && ["the change.", "leaves twice.", '"the bell"', '"a loaf"', "full stop."].every((w, k) => sec.items[k].text.endsWith(w)));
ok("every other line is handed back to be shown", sec.left.join("|") === "The opening works now.|Start with these|Wrong words|Punctuation|One for Dawn: the baker has three sons there.|Shall I fix 3 to 5?" && sec.first === 1);
// The same list as a browser copies it: the first part's own numbers are gone.
const bare = d.parsePaste(long.replace(/^[12]\. /gm, ""));
ok("items that lost their numbers are handed back too, with where the numbers start", bare.items.length === 3 && bare.first === 3 && bare.left.includes("Mara leaves twice."));
// What an earlier version made of it: headings and closing notes stuck onto the item before.
let old = '- [ ] "the the bell": "the bell"\n- [x] "a loafs": "a loaf" Punctuation <!-- at: a loafs -->\n- [ ] "Stop" needs a full stop. One for Dawn: the baker has three sons there. Shall I fix 3 to 5?\n';
const again = d.addDefects(old, sec.items), now = d.parseDefects(again.text);
ok("pasting it again adds only what was missing", again.added === 2 && again.already === 3 && now.length === 5);
ok("and takes off what was stuck on, keeping the tick and the place", now[1].text === '"a loafs": "a loaf"' && now[1].state === "fixed" && now[1].anchor === "a loafs" && now[2].text === '"Stop" needs a full stop.');
const wrapped = d.parsePaste("- The bell rings before anybody has pulled the rope, and\n  Mara hears it.\n- The baker says he has counted every loaf on the table but\nMara saw him stop at nine.\n- Too long.");
ok("text wrapped at a fixed width stays with its bullet", wrapped.items.length === 3 && wrapped.left.length === 0 && wrapped.items[1].text.endsWith("but Mara saw him stop at nine."));
const expl = d.parsePaste("1. The bell\nIt rings too early.\n2. The cart\nIt changes color.\n");
ok("a line of explanation under each number stays with it", expl.items.length === 2 && expl.items[1].text === "The cart It changes color." && !expl.left.length);

// The list as text in the file.
let text = d.addDefects("", p.items).text;
ok("saved as a checklist", text.startsWith('- [ ] "The lantern swung twice" has no full stop.\n- [ ] Spelling:') && text.includes("\n- [x] “Where is the keys?"));
ok("reads back the same", JSON.stringify(d.parseDefects(text).map(x => [x.text, x.state])) === JSON.stringify(p.items.map(x => [x.text, x.state])));
ok("pasting the same list again adds nothing", d.addDefects(text, p.items).added === 0 && d.addDefects(text, p.items).already === 5 && d.addDefects(text, p.items).text === text);
text = d.setState(text, 1, "kept");
ok("kept as is, in words anyone can read", text.includes('\n- [x] (kept) Spelling: "lite"') && d.parseDefects(text)[1].state === "kept" && d.parseDefects(text)[1].text.startsWith("Spelling:"));
text = d.setState(text, 0, "fixed");
ok("three still open", d.countOpen(text) === 2 && d.parseDefects(text).length === 5);
ok("open again", d.parseDefects(d.setState(text, 1, "open"))[1].state === "open" && !d.setState(text, 1, "open").includes("(kept)"));
ok("removing takes just those lines", d.parseDefects(d.removeDefects(text, [0, 1])).length === 3 && d.removeDefects(text, [0, 1]).startsWith("- [x] “Where is the keys?"));
// Typora's own way of writing a list, and a note typed under the heading, are left alone.
const typora = "A note I typed myself.\r\n\r\n* [ ] one\r\n\r\n* [x] two\r\n";
ok("only the line that changes is rewritten", d.setState(typora, 0, "fixed") === "A note I typed myself.\r\n\r\n* [x] one\r\n\r\n* [x] two\r\n");
ok("nothing listed, nothing open", d.countOpen("") === 0 && d.countOpen(null) === 0);

// Finding quoted wording in a chapter.
const chapter = `Chapter 3

The lantern swung twice Its lite was the color of weak tea, and nobody came to recieve her.

“Where is the keys?” she asked. On the boxes there were labels, and on the box nearest her, a name.

*Nobody. She said it aloud and felt foolish.* A three  foot sized
box sat by the door.`;
const hay = d.prepare(chapter);
const at = q => { const r = d.locate(hay, q); return r && chapter.slice(r.from, r.to); };
const q0 = d.quotesIn(p.items[0].text), q2 = d.quotesIn(p.items[2].text);
ok("the wording in quotes is picked out", q0.length === 1 && q0[0].phrase === "The lantern swung twice" && d.quotesIn(p.items[1].text).length === 3);
ok("curly and straight quotes can be mixed", q2.length === 2 && q2[0].phrase === "Where is the keys?" && q2[1].phrase === "Where are…");
ok("found as written", at("The lantern swung twice") === "The lantern swung twice" && at("lite") === "lite");
ok("found whatever the capitals or spacing", at("a three foot sized box") === "A three  foot sized\nbox");
ok("found with a full stop the chapter doesn't have", at("The lantern swung twice.") === "The lantern swung twice");
ok("a quote cut short with … is found up to the cut", at("*Nobody. She said it aloud…") === "*Nobody. She said it aloud");
ok("italic marks don't get in the way", at("She said it aloud and felt foolish. A three") === "She said it aloud and felt foolish.* A three");
ok("whole words only", at("on the box") === "on the box" && chapter.indexOf("on the box nearest") === d.locate(hay, "on the box").from && at("seperate") === null && at("lit") === null);

// In the sheet's file: under "# Defects" at the bottom, with everything above it byte for byte.
const sheet = "# Chapter Breakdown Sheet - Chapter 3, Made Up\n\nPOV - \n\nReversals:\n\n1. \n2. \n";
const questions = sheet + s.questionsBlock(sheet) + "For each scene:\n\n1. Who?\n";
for (const [name, base] of [["a sheet", sheet], ["a sheet with Scene Design", questions], ["a sheet with Windows line ends", sheet.replace(/\n/g, "\r\n")]]) {
  const eol = base.includes("\r\n") ? "\r\n" : "\n", list = text.replace(/\n/g, eol);
  const full = base + s.defectsBlock(base, eol) + list, r = s.splitSheet(full), was = s.splitSheet(base);
  ok(name + ": the defects split off, the rest is as it was", r.dtail === list && r.head === was.head && r.block === was.block && r.tail === was.tail && !r.dfirst);
  ok(name + ": joins back byte for byte", s.joinSheet(r.head, r.block, r.tail, r.dblock, r.dtail, r.dfirst) === full);
  ok(name + ": without the list it is the file it was", s.joinSheet(r.head, r.block, r.tail) === base);
}
const moved = sheet + s.defectsBlock(sheet) + text + s.questionsBlock("x\n") + "1. Who?\n", m = s.splitSheet(moved);
ok("defects moved above Scene Design by hand still split and join", m.dfirst && m.dtail === text && m.tail === "1. Who?\n" && s.joinSheet(m.head, m.block, m.tail, m.dblock, m.dtail, m.dfirst) === moved);

// When the wording isn't there: the closest place, and a place set by hand.
const story = `The cart came up the hill at dawn. Mara unhooked the brass bell from the gate.

Nobody spoke at breakfast. The baker counted loaves on the long table, then counted them again.

Later the cart went back down the hill, empty, and the brass bell rang twice behind it.`;
const sh = d.prepare(story), near = t => { const r = d.closest(sh, t); return r && story.slice(r.from, r.to); };
ok("a defect with no quotes goes to the sentence it's about", near("The baker should count the loaves only once.") === "The baker counted loaves on the long table, then counted them again.");
ok("a quote that was since changed goes to the sentence closest to it", near('"Mara unhooks the bell from the gates" is in the wrong tense.') === "Mara unhooked the brass bell from the gate.");
ok("words rare in the chapter count for more than common ones", near("The cart and the bell: the bell rang twice.") === "Later the cart went back down the hill, empty, and the brass bell rang twice behind it.");
ok("a defect about a few sentences takes them together", near("The cart comes up at dawn, then Mara and the bell.") === "The cart came up the hill at dawn. Mara unhooked the brass bell from the gate.");
ok("nothing in common, no place", d.closest(sh, "Spelling of 'recieve'.") === null && d.closest(sh, "") === null);
let pinned = d.setAnchor("- [ ] first\n- [ ] second\n  runs on\n", 1, "the baker  counted -- loaves\n");
ok("a place set by hand is kept at the end of the defect, out of sight", pinned === "- [ ] first\n- [ ] second\n  runs on <!-- at: the baker counted — loaves -->\n");
ok("and read back apart from the defect's words", d.parseDefects(pinned)[1].anchor === "the baker counted — loaves" && d.parseDefects(pinned)[1].text === "second runs on" && d.parseDefects(pinned)[0].anchor === "");
ok("ticking it keeps the place", d.parseDefects(d.setState(pinned, 1, "fixed"))[1].anchor === "the baker counted — loaves");
ok("setting it again replaces it; empty takes it away", d.setAnchor(pinned, 1, "x y") === "- [ ] first\n- [ ] second\n  runs on <!-- at: x y -->\n" && d.setAnchor(pinned, 1, "") === "- [ ] first\n- [ ] second\n  runs on\n");
ok("a defect with a place set isn't added twice", d.addDefects(pinned, [{ text: "second runs on" }]).added === 0);
ok("a note about the whole chapter has no place", d.closest(sh, "The pacing drags; the ending needs more tension and the stakes are unclear.") === null);
ok("a defect can be marked as about the whole chapter", d.parseDefects(d.setAnchor("- [ ] pacing\n", 0, d.WHOLE))[0].anchor === d.WHOLE);
ok("long wording is cut to about 15 words", d.anchorWording("word ".repeat(60)).length <= 120);
console.log(bad ? bad + " failed" : "all ok"); process.exitCode = bad ? 1 : 0;
