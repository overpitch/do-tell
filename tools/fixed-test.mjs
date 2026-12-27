// Which defects count as fixed, once the chapter changes. All made-up text. Run: node tools/fixed-test.mjs

const d = await import("../web/defects.js"), f = await import("../web/fixed.js");
let bad = 0; const ok = (w, y, more = "") => { if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + w + (y ? "" : ": " + JSON.stringify(more))); };
// What becomes of a defect when the chapter goes from one text to another.
const go = (defect, before, after, elsewhere) => { const rec = f.look(defect, d.prepare(before), null); return f.judge(defect, d.prepare(after), rec, elsewhere); };
const is = (what, want, ...a) => { const r = go(...a); ok(what, r.is === want, r); };
const pad = s => `Mara woke early. ${s} The baker waved from his door.`;

is("nothing changed: still open", "open", `"a loafs" should be "a loaf."`, pad("He sold her a loafs."), pad("He sold her a loafs."));
is("the wrong word fixed: gone", "fixed", `"a loafs" should be "a loaf."`, pad("He sold her a loafs."), pad("He sold her a loaf."));
is("fixed in the author's own way: gone too", "fixed", `"a loafs" should be "a loaf."`, pad("He sold her a loafs."), pad("He sold her bread."));
is("the suggested wording being in the chapter already doesn't hold it back", "fixed", `"the the bell": "the bell"`, pad("She heard the the bell. Then the bell stopped."), pad("She heard the bell. Then the bell stopped."));
is("a comma added", "fixed", `"Thank you Mara for" should be "Thank you, Mara, for"`, pad("“Thank you Mara for coming.”"), pad("“Thank you, Mara, for coming.”"));
is("a comma asked for after a word", "fixed", `"the old baker said": comma after "said"`, pad("Then the old baker said come in."), pad("Then the old baker said, come in."));
is("a missing full stop", "fixed", `"The lantern swung twice" has no full stop.`, pad("The lantern swung twice Its light was weak."), pad("The lantern swung twice. Its light was weak."));
is("a missing word", "fixed", `"roll it into thin rope" is missing "a."`, pad("She would roll it into thin rope."), pad("She would roll it into a thin rope."));
is("a capital letter", "fixed", `"No northern baker" should be "No Northern baker."`, pad("No northern baker came."), pad("No Northern baker came."));
is("…but only when that's what was wrong", "open", `"The stove touched the wall" can't work: the stove is outside.`, pad("The stove touched the wall."), pad("In the dark the stove touched the wall."));
is("changing some other word of a long quote isn't a fix", "open", `"counted the loafs on the long table" should be "counted the loaves on the long table"`, pad("He counted the loafs on the long table."), pad("He counted the loafs on the short table."));
is("every misspelling has to go", "open", `Spelling: "recieve", "seperate".`, pad("They recieve seperate loaves."), pad("They receive seperate loaves."));
is("and then it does", "fixed", `Spelling: "recieve", "seperate".`, pad("They recieve seperate loaves."), pad("They receive separate loaves."));
is("one that quotes nothing is never judged", "open", "The middle sags.", pad("x"), pad("y"));
is("only a suggestion is quoted: never judged", "open", `The baker never says the bell is cracked. Add "It has a crack in it" to his speech.`, pad("x"), pad("y"));
is("quoted loosely, so never found: stays", "open", `"He counted every loaf on his long table" is dull.`, pad("He counted each loaf on that long table."), pad("He counted each loaf on that long table."));
is("words from another chapter: stays", "open", `"the bell tower burned down that winter" clashes with this.`, pad("x"), pad("x"), () => true);
is("nothing like it anywhere, from the start: gone", "fixed", `"a purple wagon full of singing goats" is silly.`, pad("x"), pad("x"));
is("a pair of spellings: changing one place leaves the clash", "open", `"the Bell house" against "the bell house by the river": pick one capitalization.`, "In the Bell house. In the bell house by the river. To the Bell house.", "In a Bell house. In the bell house by the river. To the Bell house.");
is("one capitalization left: gone", "fixed", `"the Bell house" against "the bell house by the river": pick one capitalization.`, "In the Bell house. In the bell house by the river.", "In the bell house. In the bell house by the river.");
is("an emptied chapter proves nothing", "open", `"a loafs" should be "a loaf."`, pad("a loafs"), "\n");

const two = `The cart is outside but it keeps coming in: "the cart by the stove," "the cart under the window." One line about the door would do. The marker "**(fix the cart###)**" is still in there.`;
let r = go(two, pad("She saw the cart by the stove and the cart under the window."), pad("She saw the cart by the stove and the cart under the window."));
ok("a sentence that's no longer true is dropped, the rest kept word for word", r.is === "part" && r.text === two.slice(0, two.indexOf(" The marker")) && r.dropped.startsWith("The marker"), r);
is("until the rest is fixed too", "fixed", two, pad("She saw the cart by the stove and the cart under the window."), pad("She saw the stove."));
r = go(`"a loafs" should be "a loaf." Also the scene ends too soon.`, pad("a loafs"), pad("a loaf"));
ok("a separate point that can't be checked stays", r.is === "part" && r.text === "Also the scene ends too soon.", r);

// Taking out and putting back, exactly.
const list = `- [ ] "one" is odd. <!-- at: one -->\n- [x] (kept) two\n  runs on\n- [ ] three\n`;
for (const i of [0, 1, 2]) ok(`defect ${i + 1} goes back exactly as it was`, d.insertDefect(d.removeDefects(list, [i]), i, d.linesOf(list, i)) === list, d.insertDefect(d.removeDefects(list, [i]), i, d.linesOf(list, i)));
ok("the last one left can be put back too", d.insertDefect("", 0, ["- [ ] a"]) === "- [ ] a\n");
ok("shortening keeps the place set by hand", d.rewordDefect(list, 0, "short") === list.replace(`"one" is odd.`, "short"));
console.log(bad ? `${bad} FAILED` : "all ok");
