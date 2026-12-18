// Checks for the To Do list rules, with made-up text. Run: node tools/todo-test.mjs
import * as T from "../web/todo.js";
let bad = 0;
const ok = (what, yes) => { console.log((yes ? "ok   " : "FAIL ") + what); if (!yes) bad++; };
const is = (what, a, b) => { ok(what, a === b); if (a !== b) console.log("  got  " + JSON.stringify(a) + "\n  want " + JSON.stringify(b)); };

const names = ["01 Harbor", "02 The Lamp", "03 Storm"];
let t = T.addItems("", null, [{ text: "Check the tides" }]);
is("a new file starts with its title", t, "# To Do\n\n- [ ] Check the tides\n");
t = T.addItems(t, "The Lamp", [{ text: "Name the keeper" }, { text: "ask Ann", depth: 1 }]);
is("a chapter gets its heading", t, "# To Do\n\n- [ ] Check the tides\n\n## The Lamp\n\n- [ ] Name the keeper\n   - [ ] ask Ann\n");
t = T.addItems(t, null, [{ text: "Pick a title" }]);
is("general ones go above the chapters", t, "# To Do\n\n- [ ] Check the tides\n- [ ] Pick a title\n\n## The Lamp\n\n- [ ] Name the keeper\n   - [ ] ask Ann\n");
is("depth and order", T.allItems(t).map(x => x.i + ":" + x.depth + x.text).join("|"), "0:0Check the tides|1:0Pick a title|2:0Name the keeper|3:1ask Ann");
is("ticked", T.setDone(t, 1, true), t.replace("[ ] Pick", "[x] Pick"));
is("ticked and opened again is the same text", T.setDone(T.setDone(t, 3, true), 3, false), t);
is("reworded", T.setText(t, 3, " ask  Bea "), t.replace("Ann", "Bea"));
const moved = T.moveItem(t, 0, "Storm");
is("moved to a chapter", moved, "# To Do\n\n- [ ] Pick a title\n\n## The Lamp\n\n- [ ] Name the keeper\n   - [ ] ask Ann\n\n## Storm\n\n- [ ] Check the tides\n");
is("moved back, and the empty heading goes", T.moveItem(moved, 3, null), "# To Do\n\n- [ ] Pick a title\n- [ ] Check the tides\n\n## The Lamp\n\n- [ ] Name the keeper\n   - [ ] ask Ann\n");
is("steps move with their to-do", T.moveItem(t, 2, null), "# To Do\n\n- [ ] Check the tides\n- [ ] Pick a title\n- [ ] Name the keeper\n   - [ ] ask Ann\n");
is("a step moved alone is no longer indented", T.moveItem(t, 3, "Storm").split("\n").slice(-4).join("\n"), "## Storm\n\n- [ ] ask Ann\n");
is("the only general one moved away", T.moveItem("# To Do\n\n- [ ] a\n", 0, "Storm"), "# To Do\n\n## Storm\n\n- [ ] a\n");
is("removing takes its steps", T.removeItems(t, [2]), "# To Do\n\n- [ ] Check the tides\n- [ ] Pick a title\n");
is("a finished one with an open step isn't cleared", T.finished(T.setDone(T.setDone(t, 2, true), 0, true)).join(), "0");

// A file written by hand.
const hand = "My notes\r\n\r\n* plain bullet\r\n  runs on\r\n\r\nSome words.\r\n\r\n## 02 The Lamp\r\nA remark.\r\n1. [X] numbered\r\n\r\n## Research\r\n- [ ] ships\r\n";
const secs = T.parseTodo(hand);
is("hand-written: sections", secs.map(s => s.name + ":" + s.items.map(i => i.text + (i.done ? "!" : "")).join(",")).join("|"), "null:plain bullet runs on|02 The Lamp:numbered!|Research:ships");
is("hand-written: only the ticked line changes", T.setDone(hand, 0, true), hand.replace("* plain", "* [x] plain"));
is("hand-written: a remark keeps its heading", T.removeItems(hand, [1]), hand.replace("1. [X] numbered\r\n", ""));
ok("hand-written: adding keeps everything that was there", T.addItems(hand, null, [{ text: "new" }]).replace("- [ ] new\r\n\r\n", "") === hand);
is("an item added after words gets a blank line", T.addItems("# To Do\n\nWords.\n", null, [{ text: "a" }]), "# To Do\n\nWords.\n\n- [ ] a\n");
is("no title, heading first", T.addItems("## Storm\n\n- [ ] b\n", null, [{ text: "a" }]), "- [ ] a\n\n## Storm\n\n- [ ] b\n");

// Chapters.
is("heading leaves the number off", T.headingFor("02 The Lamp", names), "The Lamp");
is("unless two share a name", T.headingFor("02 Storm", ["02 Storm", "03 Storm"]), "02 Storm");
is("a heading finds its chapter", ["The Lamp", "02 The Lamp", "07 the lamp", "Research"].map(h => T.chapterOf(h, names)).join(), "02 The Lamp,02 The Lamp,02 The Lamp,");
is("renumbering changes nothing", T.renameHeadings(t, names, ["02 Harbor", "01 The Lamp", "03 Storm"]), t);
is("renaming a chapter renames its heading", T.renameHeadings(t, names, ["01 Harbor", "02 The Lantern", "03 Storm"]), t.replace("The Lamp", "The Lantern"));
is("two chapters swapping names", T.renameHeadings("## A\n\n- a\n\n## B\n\n- b\n", ["1 A", "2 B"], ["1 B", "2 A"]), "## B\n\n- a\n\n## A\n\n- b\n");

// The box.
is("plain lines", JSON.stringify(T.parseTyped("one\n\ntwo\n").items.map(x => x.text)), '["one","two"]');
const p = T.parseTyped("Notes:\n• first\n   • step\n      • deeper\n• [x] second\n  goes on\n");
is("bullets and steps", p.items.map(x => x.depth + x.text + (x.done ? "!" : "")).join("|") + " " + p.skipped, "0first|1step|2deeper|0second goes on! 1");
console.log(bad ? bad + " FAILED" : "all ok");
process.exit(bad ? 1 : 0);
