// node tools/spaces-test.mjs : the rules for one space between sentences. Made-up text only.
import { spaceTyped, extraSpaces, oneSpaced } from "../web/spaces.js";
let bad = 0;
const is = (what, got, want) => { const y = got === want; if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + what + (y ? "" : ` (got ${JSON.stringify(got)})`)); };
for (const end of [".", "?", "!", "…", "...", ".”", "?\"", "!’", ".*", ".**", ".”*", ".)", ".</u>"]) {
  is(`first space after ${end}`, spaceTyped("He ran" + end, ""), "type");
  is(`second space after ${end}`, spaceTyped("He ran" + end + " ", ""), "drop");
  is(`existing ones after ${end}`, oneSpaced(`He ran${end}   Then he sat.`), `He ran${end} Then he sat.`);
}
is("a space just before the one that's there", spaceTyped("He ran.", " Then"), "step");
is("two spaces after a comma are left", spaceTyped("He ran, ", ""), "type");
is("two spaces inside a sentence are left", oneSpaced("He  ran,  fast."), "He  ran,  fast.");
is("a list number is left when typing", spaceTyped("1. ", ""), "type");
is("a list number is left", oneSpaced("Yes.\n1.  One.  Two."), "Yes.\n1.  One. Two.");
is("a line break in markdown is left", oneSpaced("He ran.  \nThen he sat.  "), "He ran.  \nThen he sat.  ");
is("Windows line ends are left", oneSpaced("He ran.  \r\nThen."), "He ran.  \r\nThen.");
is("before italics and quotes", oneSpaced("He ran.  *Now.*  “Go.”"), "He ran. *Now.* “Go.”");
is("nothing to do", extraSpaces("He ran. Then he sat.").length, 0);
process.exit(bad ? 1 : 0);
