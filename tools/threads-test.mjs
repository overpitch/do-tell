// Checks for the Loose Threads list rules, with made-up text:  node tools/threads-test.mjs
import * as T from "../web/threads.js";
import { parsePaste, setState } from "../web/defects.js";
let bad = 0;
const eq = (what, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log("FAIL", what, "\n  got ", a, "\n  want", b); } else console.log("ok  ", what); };
const names = ["Gate", "Bread and Salt", "Harbor", "Storm", "Lamp"];
const ch = t => T.chaptersIn(t, names).map(k => k + 1);

eq("one chapter", ch("The key. (ch 3)"), [3]);
eq("several", ch("The key. (ch 1, 4)"), [1, 4]);
eq("a range, and 'and'", [ch("x (chapters 2-4)"), ch("x (chs. 1 and 3)"), ch("x (ch 1, ch 5)")], [[2, 3, 4], [1, 3], [1, 5]]);
eq("without brackets", [ch("See ch 2 for the key"), ch("in chapter 3, 12 men left"), ch("ch 1, 2, and 4.")], [[2], [3], [1, 2, 4]]);
eq("by name, even with 'and' in it", [ch("x (ch Harbor)"), ch("x (ch bread and salt, 4)"), ch("x (ch Gate and Lamp)")], [[3], [2, 4], [1, 5]]);
eq("nothing that isn't a chapter", [ch("He ate 3 figs (4 at most)."), ch("x (ch 9)"), ch("the church 3 miles off"), ch("chapter and verse")], [[], [], [], []]);
eq("where the numbers are", T.refsIn("ab (ch 1, 4)", names).map(r => [r.from, r.to]), [[7, 8], [10, 11]]);

const pasted = parsePaste('1. The key. Who has it? (ch 1)\n2. The debt. She says "by spring." (ch 2, 4)\n3. The lamp. (ch 5)');
let t = T.addThreads("", pasted.items).text;
eq("a new list", t, '# Loose Threads\n\n- [ ] The key. Who has it? (ch 1)\n- [ ] The debt. She says "by spring." (ch 2, 4)\n- [ ] The lamp. (ch 5)\n');
eq("the same list again adds nothing", [T.addThreads(t, pasted.items).added, T.addThreads(t, pasted.items).text === t], [0, true]);
eq("one more", T.addThreads(t, [{ text: "The dog." }]).text, t + "- [ ] The dog.\n");
eq("writing already in the file stays", T.addThreads("# Mine\n\nA note.\n", [{ text: "x" }]).text, "# Mine\n\nA note.\n\n- [ ] x\n");
eq("states", T.parseThreads(setState(setState(t, 0, "fixed"), 1, "kept")).map(d => d.state), ["fixed", "kept", "open"]);

let p = T.setPlaces(t, 1, ["the red door", "by the well"]);
eq("places, one for each chapter", [T.parseThreads(p)[1].places, T.parseThreads(p)[1].text], [["the red door", "by the well"], 'The debt. She says "by spring." (ch 2, 4)']);
eq("rewording keeps them", T.parseThreads(T.reword(p, 1, "The debt.\n(ch 2)")).map(d => [d.text, d.places.length])[1], ["The debt. (ch 2)", 2]);
eq("forgetting them", T.setPlaces(p, 1, []), t);

const order = x => T.parseThreads(x).map(d => d.text[0]).join(""), l = "# L\n\n- [ ] a\n- [x] b\n  more\n- [ ] c <!-- at: x -->\n- [ ] d\n\nend\n";
eq("re-ordered", [T.moveThread(l, 2, 0), T.moveThread(l, 1, 4), T.moveThread(l, 0, 2), T.moveThread(l, 3, 1)].map(order), ["cabd", "acdb", "bacd", "adbc"]);
eq("nothing else in the file moves", T.moveThread(l, 1, 4), "# L\n\n- [ ] a\n- [ ] c <!-- at: x -->\n- [ ] d\n- [x] b\n  more\n\nend\n");
eq("a move that goes nowhere", [T.moveThread(l, 1, 1) === l, T.moveThread(l, 1, 2) === l], [true, true]);
const words = x => T.parseThreads(x).map(d => d.text.match(/\(.*\)/)[0]);
const same = n => n, move = ["Storm", "Gate", "Bread and Salt", "Harbor", "Lamp"];
eq("moved: the numbers follow", words(T.followChapters(t, names, move, same)), ["(ch 2)", "(ch 3, 1)", "(ch 5)"]);
eq("and moved back, nothing is different", T.followChapters(T.followChapters(t, names, move, same), move, names, same), t);
eq("a new chapter in front", words(T.followChapters(t, names, ["New", ...names], same)), ["(ch 2)", "(ch 3, 5)", "(ch 6)"]);
const less = names.filter(n => n !== "Storm"), gone = T.followChapters(t, names, less, n => (n === "Storm" ? undefined : n));
eq("a chapter taken out is named instead", words(gone), ["(ch 1)", "(ch 2, Storm)", "(ch 4)"]);
eq("and is found again once it's back", T.chaptersIn(T.parseThreads(T.followChapters(gone, less, names, same))[1].text, names), [1, 3]);
eq("renamed, by number and by name", words(T.followChapters("- [ ] a (ch 3)\n- [ ] b (ch Harbor)\n", names, names.map(n => (n === "Harbor" ? "Quay" : n)), n => (n === "Harbor" ? "Quay" : n))), ["(ch 3)", "(ch Quay)"]);
const r = "- [ ] a (ch 1-3)\n";
eq("ranges", [words(T.followChapters(r, names, ["New", ...names], same)), words(T.followChapters(r, names, ["Gate", "Storm", "Bread and Salt", "Harbor", "Lamp"], same))], [["(ch 2-4)"], ["(ch 1, 3, 4)"]]);
eq("numbered file names", T.followChapters("- [ ] a (ch 2)\n", ["01 Gate", "02 Lamp"], ["01 Lamp", "02 Gate"], n => ({ "01 Gate": "02 Gate", "02 Lamp": "01 Lamp" })[n]), "- [ ] a (ch 1)\n");
console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
