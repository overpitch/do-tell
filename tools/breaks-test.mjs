// node tools/breaks-test.mjs : the rules for the blank line between paragraphs. Made-up text only.
import { withBlanks, missingBlanks, needsBlank } from "../web/breaks.js";
import { splitChapter, joinChapter } from "../web/book.js";
let bad = 0;
const is = (what, got, want) => { const y = got === want; if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + what + (y ? "" : ` (got ${JSON.stringify(got)})`)); };
const same = (what, t) => is(what, withBlanks(t), t);
is("two paragraphs", withBlanks("He ran.\nShe sat.\n"), "He ran.\n\nShe sat.\n");
is("dialog, and a stray space at the end", withBlanks("“Go.” \n“No.”\n\nHe went."), "“Go.” \n\n“No.”\n\nHe went.");
is("three in a row", withBlanks("One.\nTwo!\n*Three?*\nFour"), "One.\n\nTwo!\n\n*Three?*\n\nFour");
is("Windows line ends", withBlanks("One.\r\nTwo.\r\n"), "One.\r\n\r\nTwo.\r\n");
is("doing it twice changes nothing more", withBlanks(withBlanks("One.\nTwo.")), "One.\n\nTwo.");
is("after the date lines", withBlanks("**Rome**\n**Noon**\n\nOne.\nTwo."), "**Rome**\n**Noon**\n\nOne.\n\nTwo.");
same("paragraphs and scene breaks as they should be", "One.\n\nTwo.\n\n\nThree.\n");
same("date lines", "**Rome, 9 AD**\n**T minus 10**\n\nOne.\n");
same("a second scene's header", "One.\n\n\n**Rome**\n**T minus 10**\n**A day. Late.**\n\n\nTwo.\n");
same("a break made on purpose, with spaces", "One.  \nTwo.");
same("a break made on purpose, with a backslash", "One.\\\nTwo.");
same("verse", "The rain came down\nand took the road,\nand took the town.");
same("wrapped text", "He walked to the gate and stopped.\nThen he went on until the road\nturned north.");
same("a list", "He had:\n- a hat.\n- a coat.");
same("a numbered list", "1. One.\n2. Two.");
same("a heading", "# One.\nHe ran.");
same("a quote", "> One.\n> Two.");
same("a table", "| a. |\n|---|\n| b. |");
same("code", "```\nOne.\nTwo.\n```");
same("a line under a heading", "One.\n---");
same("a comment", "<!-- One.\nTwo. -->");
is("underlined words at the start", withBlanks("One.\n<u>Two</u> ran."), "One.\n\n<u>Two</u> ran.");
same("notes stuck to a line, and what follows them", "One. [NOTES]\nTwo.\nThree.");
is("pasted: one long line shows they're paragraphs", missingBlanks("A title\n" + "word ".repeat(40) + "\nEnd", { wide: true }).length, 2);
is("pasted: verse is left", missingBlanks("The rain came down\nand took the road", { wide: true }).length, 0);
is("typed: any two lines", needsBlank("One,", "two"), true);
// The [NOTES] line never ends up at the end of the chapter's last line.
let p = splitChapter("One.\n\n[NOTES]\n\nn\n");
is("trailing lines deleted", joinChapter(p, "One."), "One.\n\n[NOTES]\n\nn\n");
is("an empty chapter", joinChapter(p, ""), "[NOTES]\n\nn\n");
// A marker stuck to the end of a line is still the marker, and nothing is lost putting it right.
for (const [what, t, notes, want] of [
  ["stuck", "One.\n\n*Two.*[NOTES]\n\nx.\ny.", "x.\ny.", "One.\n\n*Two.*\n\n[NOTES]\n\nx.\ny."],
  ["stuck, extra blank lines", "One.[NOTES] \n\n\n\nx.\n", "x.\n", "One.\n\n[NOTES] \n\n\n\nx.\n"],
  ["stuck, and another further down", "One.[NOTES]\n\nx.\n\n[NOTES]\n\ny.\n", "x.\n\n[NOTES]\n\ny.\n", "One.\n\n[NOTES]\n\nx.\n\n[NOTES]\n\ny.\n"],
  ["stuck, Windows", "One.[NOTES]\r\n\r\nx.\r\n", "x.\r\n", "One.\r\n\r\n[NOTES]\r\n\r\nx.\r\n"],
  ["stuck, nothing after it", "One.[NOTES]", "", "One.\n\n[NOTES]"],
]) { p = splitChapter(t); is(what + ": the notes", p.notes, notes); is(what + ": the file", joinChapter(p, p.body), want); }
is("the word in the middle of a sentence isn't the marker", splitChapter("He wrote [NOTES] on it.\n").notesHead, "");
process.exit(bad ? 1 : 0);
