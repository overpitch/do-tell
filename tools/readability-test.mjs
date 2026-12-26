// Hard-to-read sentences: node tools/readability-test.mjs
// The first part uses Hemingway's cutoffs, grades 10 and 14: the expected answers are what hemingwayapp.com
// showed for the same sentences on 2026-12-25. The last part checks Do Tell's own, 14 and 18.
import * as read from "../web/readability.js";
import { sentences } from "../web/analytics.js";
const HEMINGWAY = [10, 14];
const difficulty = s => read.difficulty(s, HEMINGWAY), hardSentences = t => read.hardSentences(t, HEMINGWAY);
let bad = 0;
const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + name + (ok ? "" : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`)); };
const levels = t => hardSentences(t).map(s => s.level);
const G = "Garden little yellow bright window", G8 = G + " green brown table", g8 = G8.toLowerCase();

is("just under grade 10", difficulty("Garden table under house after green brown table under house after green brown table."), "");
is("rounds up to grade 10", difficulty("Garden little under house after green brown table under house after green brown table."), "hard");
is("just under grade 14", difficulty(`${G} around garden little yellow bright window around garden table.`), "hard");
is("rounds up to grade 14", difficulty(`${G} around garden little yellow bright window around garden little.`), "very");
is("13 long words are never marked", difficulty("Morning kitchen yellow bright window around garden little yellow bright window around garden."), "");
is("a digit counts as a letter", difficulty("Garden table under house after green brown table under house after green brown tabl4e."), "hard");
is("an apostrophe doesn't", difficulty("Garden table under house after green brown table under house after green brown tab’le."), "");
is("a dash separates words", difficulty(`${G} around brown—garden little yellow bright window around brown.`), "hard");
is("a hyphen doesn't", difficulty(`${G} around yellow-window garden little yellow bright window around.`), "");
is("an ellipsis with no spaces separates words", [difficulty(`${G} around brown...garden little yellow bright window around brown.`), difficulty(`${G} around brown…garden little yellow bright window around brown.`)], ["hard", "hard"]);
is("U.S. inside a name doesn't end a sentence", hardSentences(`The U.S. ${G8}, ${g8}.`).length, 1);
is("U.S. before a new sentence does", sentences("They flew back to the U.S. He slept.").length, 2);
is("U.S. at the end of a line does", sentences("They flew back to the U.S.\nHe slept.").length, 2);
is("the answer No. ends a sentence", sentences("She shook her head. No. We stay.").length, 3);
is("No. 7 doesn't", sentences("He lived at No. 7 for years.").length, 1);
is("a closing quote ends a sentence", levels(`“${G8}?” ${g8}.`), []);
is("a comma and a quote don't", levels(`“${G8},” ${g8}.`), ["hard"]);
is("a colon doesn't", levels(`${G8}: ${g8}.`), ["hard"]);
is("three periods do", levels(`${G8}... ${g8}.`), []);
is("the single … character doesn't", levels(`${G8}… ${g8}.`), ["hard"]);
is("Lt. doesn't", levels(`Lt. ${G} around garden little under house after green brown table.`), ["hard"]);
is("no period at the end", levels(`${G} around garden little yellow bright window around garden table`), ["hard"]);
is("italics marks make no difference", difficulty("*Garden* little under house after green brown table under house after green brown *table*."), "hard");
is("nothing to read", [difficulty(""), read.hardCounts("\n\n**12 May**\n")], ["", { hard: 0, very: 0 }]);
const two = `Short one. ${G} around garden little yellow bright window around garden little. Short again.`;
const s = hardSentences("First.\n\n" + two)[0];
is("the mark covers just that sentence", ("First.\n\n" + two).slice(s.from, s.to), `${G} around garden little yellow bright window around garden little.`);

// Do Tell's cutoffs. n long words of 5 letters each: the grade is 23.55 + n / 2 - 21.43.
const long = n => Array(n).fill("green").join(" ") + ".";
is("grade 13 isn't marked", read.difficulty(long(22)), "");
is("grade 14 is yellow", read.difficulty(long(23)), "hard");
is("grade 17 is yellow", read.difficulty(long(30)), "hard");
is("grade 18 is red", read.difficulty(long(31)), "very");
is("counts", read.hardCounts(`Short one. ${long(23)} ${long(31)}\n\n${long(22)} ${long(40)}`), { hard: 1, very: 2 });
process.exit(bad ? 1 : 0);
