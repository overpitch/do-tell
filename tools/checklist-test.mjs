// Checks for the first-draft checklist rules, with made-up text. Run: node tools/checklist-test.mjs
import * as C from "../web/checklist.js";
let bad = 0;
const ok = (what, yes) => { console.log((yes ? "ok   " : "FAIL ") + what); if (!yes) bad++; };
const is = (what, a, b) => { ok(what, a === b); if (a !== b) console.log("  got  " + JSON.stringify(a) + "\n  want " + JSON.stringify(b)); };

const names = ["01 Harbor", "02 The Lamp", "03 Storm"];
const steps = C.stepsOf(C.DEFAULT_STEPS);
is("the seven starting steps, numbers left off", steps.length + "|" + steps[0] + "|" + steps[5] + "|" + steps[6], "7|What do things look like?|Ask AI to list the defects, then repair each|Update the Wiki");
ok("the one Do Tell helps with is known by its wording", C.isWikiStep(steps[6]) && C.isWikiStep(" update  the wiki") && !C.isWikiStep(steps[0]));
is("bullets, tick boxes and blank lines in the template", C.stepsOf("- [x] One\n\n* Two  words\n3) Three\n").join("|"), "One|Two words|Three");

is("nothing ticked to begin with", C.ticksOf("", "02 The Lamp", names, steps).join(), "false,false,false,false,false,false,false");
is("unticking with no file changes nothing", C.setTick("", "02 The Lamp", names, steps, 1, false), "");
let t = C.setTick("", "02 The Lamp", names, ["Look", "Feel", "Dialog"], 1, true);
is("the first tick writes the chapter's steps", t, "# First Draft Checklist\n\n## The Lamp\n\n- [ ] Look\n- [x] Feel\n- [ ] Dialog\n");
const three = ["Look", "Feel", "Dialog"];
is("read back", C.ticksOf(t, "02 The Lamp", names, three).join(), "false,true,false");
is("another chapter is untouched", C.ticksOf(t, "03 Storm", names, three).join(), "false,false,false");
t = C.setTick(t, "03 Storm", names, three, 0, true);
is("a second chapter gets its own heading", t, "# First Draft Checklist\n\n## The Lamp\n\n- [ ] Look\n- [x] Feel\n- [ ] Dialog\n\n## Storm\n\n- [x] Look\n- [ ] Feel\n- [ ] Dialog\n");
is("unticked: only that line changes", C.setTick(t, "02 The Lamp", names, three, 1, false), t.replace("[x] Feel", "[ ] Feel"));
let all = t;
for (const i of [0, 2]) all = C.setTick(all, "02 The Lamp", names, three, i, true);
ok("all ticked is a first draft", C.allDone(C.ticksOf(all, "02 The Lamp", names, three)) && !C.allDone(C.ticksOf(all, "03 Storm", names, three)));
ok("no steps is never a first draft", !C.allDone([]));

// A step added to the template later goes at the end of a chapter's list when ticked.
const four = [...three, "Read aloud"];
is("a new step starts unticked", C.ticksOf(t, "02 The Lamp", names, four).join(), "false,true,false,false");
is("and is added when ticked", C.setTick(t, "02 The Lamp", names, four, 3, true).split("## Storm")[0], "# First Draft Checklist\n\n## The Lamp\n\n- [ ] Look\n- [x] Feel\n- [ ] Dialog\n- [x] Read aloud\n\n");
// Matching ignores capitals and spacing; the file keeps the chapter's number-free heading through moves.
is("matched by wording, not exact spacing", C.ticksOf("## The Lamp\n- [X] feel \n", "02 The Lamp", names, three).join(), "false,true,false");
is("a heading with the number still counts", C.ticksOf("## 02 The Lamp\n- [x] Look\n", "02 The Lamp", names, three).join(), "true,false,false");

// Rewording a step keeps its ticks.
const reworded = ["Look", "Feelings", "Dialog"];
const r = C.renameSteps(t, three, reworded);
is("reworded in every chapter", r, t.replaceAll("] Feel\n", "] Feelings\n"));
is("and still ticked", C.ticksOf(r, "02 The Lamp", names, reworded).join(), "false,true,false");
is("nothing reworded, nothing changed", C.renameSteps(t, three, [...three, "More"]), t);
is("steps swapped around aren't renamed", C.renameSteps(t, three, ["Feel", "Look", "Dialog"]), t);

// A file written by hand keeps everything else.
const hand = "# First Draft Checklist\r\n\r\nMy remarks.\r\n\r\n## The Lamp\r\n\r\n- [ ] Look\r\n- [ ] Feel\r\n";
is("hand-written: only the ticked line changes", C.setTick(hand, "02 The Lamp", names, three, 0, true), hand.replace("[ ] Look", "[x] Look"));

console.log(bad ? `\n${bad} FAILED` : "\nall passed");
process.exit(bad ? 1 : 0);
