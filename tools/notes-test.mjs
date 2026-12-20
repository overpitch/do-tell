// The [NOTES] section: split off from the chapter, edited on its own, put back exactly.
// Run: node tools/notes-test.mjs   (made-up text only; this repo is public)
import { splitChapter, joinChapter } from "../web/book.js";

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } };
const same = (a, b, m) => ok(a === b, m + "\n  got  " + JSON.stringify(a) + "\n  want " + JSON.stringify(b));

const samples = [
  "The gate creaked.\n\n\n[NOTES]\n\nIDEA: \"A line I liked.\" [Someone]\n",
  "---\ntitle: x\n---\nBody text.\n[NOTES]\nfirst\nsecond",
  "Body.\r\n\r\n[NOTES]\r\n\r\nnote one\r\n",
  "Body.\n[NOTES] same-line note\nmore\n",
  "Body.\n[NOTES]",
  "No notes at all.\n",
  "\uFEFFBody.\n\n[NOTES]\n\nx\n",
];
for (const t of samples) { const p = splitChapter(t); same(joinChapter(p, p.body), t, "round trip"); }

let p = splitChapter(samples[0]);
same(p.body, "The gate creaked.\n\n\n", "body stops before [NOTES]");
same(p.notes, "IDEA: \"A line I liked.\" [Someone]\n", "notes text, without the marker or blank lines");
same(joinChapter(p, p.body, "Changed.\n"), "The gate creaked.\n\n\n[NOTES]\n\nChanged.\n", "edited notes go back under the marker");
same(joinChapter(p, p.body, ""), "The gate creaked.\n\n\n[NOTES]\n\n", "emptied notes keep the marker");

p = splitChapter("Body.\n[NOTES] same-line note\nmore\n");
same(p.notes, "same-line note\nmore\n", "text on the [NOTES] line itself is editable");

p = splitChapter("No notes at all.\n");
same(joinChapter(p, p.body, ""), "No notes at all.\n", "no notes typed: file unchanged");
same(joinChapter(p, p.body, "  "), "No notes at all.\n", "only spaces typed: nothing added");
same(joinChapter(p, p.body, "New idea."), "No notes at all.\n\n[NOTES]\n\nNew idea.", "first notes add a [NOTES] section after a blank line");
p = splitChapter("Ends without newline");
same(joinChapter(p, p.body, "n"), "Ends without newline\n\n[NOTES]\n\nn", "blank line added after a last line with no newline");
p = splitChapter("A\r\n");
same(joinChapter(p, p.body, "n"), "A\r\n\r\n[NOTES]\r\n\r\nn", "Windows line endings kept");
const again = splitChapter(joinChapter(p, p.body, "n"));
same(again.body, "A\r\n\r\n", "after adding notes, the chapter splits the same way");

console.log(fails ? fails + " failed" : "notes-test: all passed");
process.exit(fails ? 1 : 0);
