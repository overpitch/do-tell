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
ok("lines that aren't part of a bullet are counted, not added", p.skipped === 2);
ok("a ticked bullet comes in as fixed", p.items[2].state === "fixed" && p.items[0].state === "open");
ok("a bullet that runs on is one defect", p.items[2].text.endsWith("It carries on to a second line."));
const lines = d.parsePaste("first thing\n\nsecond thing\n");
ok("with no bullets, each line is one", lines.items.length === 2 && lines.skipped === 0);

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
console.log(bad ? bad + " failed" : "all ok"); process.exitCode = bad ? 1 : 0;
