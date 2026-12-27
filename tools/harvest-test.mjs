// node tools/harvest-test.mjs : what a chapter says about its characters, found by plain rules, and what may clash.
// Made-up text only.
import * as B from "../web/bible.js";
import * as H from "../web/harvest.js";
let bad = 0;
const is = (what, got, want) => { const g = JSON.stringify(got), y = g === JSON.stringify(want); if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + what + (y ? "" : `\n  got  ${g}\n  want ${JSON.stringify(want)}`)); };
let t = B.addPage(B.addPage(B.addPage("", "character", "Mara Voss"), "character", "Ray Dunn"), "character", "Tobin");
t = B.addPage(t, "place", "Quillix");
const see = (text, x = t, title = "Fog") => { const b = B.parseBible(x); return H.suggestions(text, title, b, B.nameFinder(b.pages)); };
const got = (text, x) => see(text, x).map(s => `${s.page || "?"} | ${s.label} | ${s.quote}`);

is("what's set beside a name", got("Mara Voss, the harbor pilot, waved. Tobin was a cook. His sister Mara laughed."), ["Mara Voss | Work | the harbor pilot", "Tobin | Work | a cook", "Mara Voss | Family | His sister Mara"].filter(Boolean));
is("someone saying who they are", got("“I’m Ray Dunn, and I’m the night watchman here.”\n\n“I am Mara Voss, keeper of the north light.”"), ["Ray Dunn | Work | I’m the night watchman here", "Mara Voss | Work | keeper of the north light"]);
is("a full stop in a title doesn't cut it short", got("Tobin, the man Mr. Dunn sent, waited."), ["Tobin | Work | the man Mr. Dunn sent"]);
is("spoken to isn't described", got("“Ray, the boat is late,” said Tobin."), []);
is("ages", got("Mara Voss was in her early 30s. Tobin, fifty-ish, slept.\n\nRay sat down. He was about 40 years old."), ["Mara Voss | Age | Mara Voss was in her early 30s", "Tobin | Age | fifty-ish", "Ray Dunn | Age | He was about 40 years old"]);
is("not an age at another time", got("When Mara was ten years old, it snowed."), []);
is("looks and build", got("Mara tied her red braid. She had green eyes.\n\nTobin was a tall man with a gray beard."), ["Mara Voss | Looks | Mara tied her red braid", "Mara Voss | Eyes | She had green eyes", "Tobin | Looks | a tall man with a gray beard"]);
is("“her” isn't a man just named", got("Ray rubbed his neck. He sighed. He shut his book.\n\nHer dark hair was wet."), ["? | Looks | Her dark hair was wet"]);
is("someone the text doesn't name", got("“Late again,” said a bald man in a coat. Mara and Ray looked up."), ["? | Looks | a bald man in a coat"]);
is("ordinary things aren't people", got("A tall ship passed Quillix. A heavy door shut. It was a pretty short walk. A nurse swept the hair off the floor."), []);
is("date lines are left out", got("**Quillix, Tobin, the 40 years old**\n\nRain."), []);

const text = "Tobin was a tall man with curly black hair. Mara, a baker in her late 30s, waved.";
let u = B.setKnown(B.addFound(t, [{ page: "Tobin", label: "Looks", quote: "his bald head", chapter: "Harbor" }], [{ title: "Harbor", text: "Tobin scratched his bald head." }]).text, "Mara Voss", "Age", "52");
is("what may clash says with what", see(text, u).map(s => [s.page, s.clash && s.clash.words, s.clash && s.clash.chapter]), [["Tobin", "his bald head", "Harbor"], ["Mara Voss", "52", undefined]]);
is("and comes first", see("Ray was a cook. " + text, u).map(s => !!s.clash), [true, true, false]);
const one = see(text)[0], added = B.addFound(t, [{ page: one.page, label: one.label, quote: one.quote, chapter: "Fog" }], [{ title: "Fog", text }]);
is("one that's added isn't suggested again", [added.added.length, see(text, added.text).length], [1, see(text).length - 1]);
is("nor one that's skipped", see(text, B.skipQuote(t, one.quote, "Fog")).length, see(text).length - 1);
is("nor the same words in another chapter", see("Tobin was a tall man with curly black hair.", added.text, "Harbor"), []);
is("skipped quotes are a part of the file, once each", B.skipQuote(B.skipQuote(t, "a cook", "Fog"), "a cook", "Fog").endsWith("## Skipped\n\n- “a cook”, in Fog\n"), true);
is("and follow a renamed chapter", B.parseBible(B.renameChapters(B.skipQuote(t, "a cook", "Fog"), ["01 Fog"], ["01 Mist"])).skipped, [{ quote: "a cook", chapter: "Mist" }]);

const c = (k, a, b) => H.clashes(k, a, b);
is("ages that can't both be", [c("Age", "early 30s", "50-ish"), c("Age", "a man of 34 years old", "in her mid-30s"), c("Age", "thirty-one years old", "early thirties"), c("Age", "young", "in his sixties"), c("Age", "34", "the older soldier")], [true, false, false, true, false]);
is("hair", [c("Looks", "her red braid", "her black hair"), c("Looks", "gray hair", "a silver beard"), c("Looks", "a red cap", "black hair"), c("Looks", "balding", "gray curls")], [true, false, false, true]);
is("eyes and build", [c("Eyes", "blue eyes", "her green eyes"), c("Build", "a fat man", "a skinny man"), c("Build", "tall", "tall and thin"), c("Work", "a cook", "a pilot")], [true, true, false, false]);
process.exit(bad ? 1 : 0);
