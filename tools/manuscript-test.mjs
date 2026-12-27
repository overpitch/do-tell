// node tools/manuscript-test.mjs: the printed manuscript's paragraphs. Made-up text only.
import { runs, chapterBlocks, wholeBook, oneChapter, about, contactOf, authorFrom, surname } from "../web/manuscript.js";
let bad = 0;
const is = (what, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) bad++; console.log(a === b ? "ok   " + what : `FAIL ${what}\n  got  ${a}\n  want ${b}`); };
const texts = bs => bs.map(b => b.runs.map(r => r[0]).join(""));

is("italics and bold", runs("A *b* **c** ***d*** e"), [["A ", ""], ["b", "i"], [" ", ""], ["c", "b"], [" ", ""], ["d", "bi"], [" e", ""]]);
is("bold inside italics", runs("*He **ran** off*"), [["He ", "i"], ["ran", "bi"], [" off", "i"]]);
is("bold at the end of italics", runs("*He **ran***"), [["He ", "i"], ["ran", "bi"]]);
is("a star by itself, and one with a backslash", runs("2 * 3 \\*x\\*"), [["2 * 3 *x*", ""]]);
is("underline, strike", runs("<u>a</u> ~~b~~"), [["a", "u"], [" ", ""], ["b", "s"]]);
is("a_b_c isn't italic, _this_ is", runs("a_b_c _this_"), [["a_b_c ", ""], ["this", "i"]]);
is("curly quotes, dashes, dots", runs(`"No--wait..." it's---`), [["“No–wait…” it’s—", ""]]);
is("links", runs("[[Page|name]] [[Other]] [x](http://e.com)"), [["name Other x", ""]]);

const ch = "---\na: b\n---\n**Rome, May**\n**Noon**\n\nFirst *one*.\n\nSecond  one <!-- hidden -->here.\n\n\nAfter a break.\n\n\n\n[NOTES]\n\nSecret.\n";
const bs = chapterBlocks(ch, "Chapter 3");
is("a chapter, in order, without notes, comments or frontmatter", texts(bs), ["Chapter 3", "Rome, May", "Noon", "", "First one.", "Second one here.", "#", "After a break."]);
is("the heading and the break are centered, the rest indented", bs.map(b => b.align[0] + b.indent), ["c0", "c0", "c0", "l0", "l0.5", "l0.5", "c0", "l0.5"]);
is("no date line", texts(chapterBlocks("Go.\n", "Chapter 1")), ["Chapter 1", "", "Go."]);
is("a # or *** line is one break", texts(chapterBlocks("A.\n\n\n#\n\n\nB.\n\n***\n\nC.", "")), ["A.", "#", "B.", "#", "C."]);
const H = "**A town**\n**T minus 9**\n**A day, a year. Late.**", shape = t => chapterBlocks(t, "C").slice(1).map(b => b.align[0] + b.runs.map(r => r[0] + r[1]).join("|"));
const both = ["cA town", "cT minus 9", "cA day, a year. Late.", "l", "lOne.", "c#", "cA town", "cT minus 9", "cA day, a year. Late.", "l", "lTwo."];
for (const [what, h] of [["one under another", H], ["with Return between them", H.replace(/\n/g, "\n\n")], ["with Shift-Return", H.replace(/\n/g, "  \n")], ["with stray spaces", H.replace(/\n/g, " \n")]])
  for (const gap of ["\n\n", "\n\n\n", "\n\n\n\n\n"]) is(`a header at the top and at a second scene, ${what}, ${gap.length - 1} empty`, shape(h + gap + "One.\n\n\n" + h + gap + "Two."), both);
is("a header after a # line", shape("One.\n\n#\n\n**B**\n\nTwo."), ["l", "lOne.", "c#", "cB", "l", "lTwo."]);
is("text right under a header", shape("**B**\nOne."), ["cB", "l", "lOne."]);
is("a bold line in the text is no header", shape("One.\n\n**Stop.**\n\nTwo."), ["l", "lOne.", "lStop.b", "lTwo."]);
is("Windows line ends", texts(chapterBlocks("A.\r\n\r\n\r\nB.\r\n", "")), ["A.", "#", "B."]);
is("a stray line break is closed up, one made on purpose stays", texts(chapterBlocks("He went\nhome.\n\nRoses  \nred\\\nblue", "")), ["He went home.", "Roses\nred\nblue"]);
is("paragraphs missing their blank line are still paragraphs", texts(chapterBlocks("He ran.\nShe ran.", "")), ["He ran.", "She ran."]);
is("an empty chapter", texts(chapterBlocks("", "Chapter 1")), ["Chapter 1", ""]);

const book = wholeBook({ front: ["“Quote.”\n\n— Someone, *Book*"], chapters: ["One.", "Two."], page: { contact: "Pat Doe\n1 Road\n\n", titles: "Title\n\nA Novel" } });
is("the book's parts", book.map(p => p.kind), ["title", "front", "chapter", "chapter"]);
is("the title page", [book[0].contact, book[0].titles, book[0].foot], [["Pat Doe", "1 Road"], ["Title", "A Novel"], "about 1,000 words"]);
is("the quote's source is at the right", book[1].blocks.map(b => b.align + b.inset), ["left1", "right1"]);
is("one chapter keeps its number, with no title page", texts(oneChapter("Hi.", 7)[0].blocks), ["Chapter 7", "", "Hi."]);
is("word count", about(13424), "about 13,000 words");
const who = { name: "Pat Doe", address: "1 Road\nTown, CA 90000", phone: "(555) 555-0100", email: "pat@example.com" };
is("the author's details, as lines", contactOf(who), "Pat Doe\n1 Road\nTown, CA 90000\n(555) 555-0100\npat@example.com");
is("and back from one box", authorFrom(contactOf(who)), who);
is("parts left empty leave no gap", contactOf({ name: "Pat Doe", address: "", email: "p@e.com" }), "Pat Doe\np@e.com");
is("surnames", ["Pat Doe", "Pat Q. Doe, Jr.", "Pat Doe III", "Pat", ""].map(surname), ["Doe", "Doe", "Doe", "Pat", ""]);
process.exit(bad ? 1 : 0);
