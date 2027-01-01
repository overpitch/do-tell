// Checks for Purgatory's rules, with made-up text:  node tools/purgatory-test.mjs
import * as P from "../web/purgatory.js";
let bad = 0;
const eq = (what, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log("FAIL", what, "\n  got ", a, "\n  want", b); } else console.log("ok  ", what); };
const put = (t, c) => t.slice(0, c.from) + c.insert + t.slice(c.to);
const cut = (t, words, others = []) => { const i = t.indexOf(words), c = P.cutting(t, i, i + words.length, others); return { left: put(t, c), item: { chapter: "Gate", cut: "x", ...c.item } }; };
const T = "**Gate. Noon.**\n\nOne fox ran.\n\nTwo owls sat. They *never* spoke. Night fell.\n\n\nThree bees hummed.\n\n*Four moths, he thought.*\n\nFive ants marched.\n";
const paras = T.trim().split(/\n+/);

for (const p of paras) { const { left, item } = cut(T, p); eq(`out and back: ${p.slice(0, 12)}`, [left.includes(p), put(left, P.home(left, item))], [false, T]); eq("  no leftover gap", /\n{4}/.test(left), false); }
eq("between two paragraphs, one gap is left", cut(T, "One fox ran.").left.startsWith("**Gate. Noon.**\n\nTwo owls"), true);
eq("a scene break beside it stays", cut(T, "Three bees hummed.").left.includes("Night fell.\n\n\n*Four"), true);
eq("several at once", (() => { const { left, item } = cut(T, "One fox ran.\n\nTwo owls sat. They *never* spoke. Night fell."); return [left.startsWith("**Gate. Noon.**\n\n\nThree"), put(left, P.home(left, item)) === T]; })(), [true, true]);
eq("a selection that misses the hidden *", cut(T, "Four moths, he thought.").item.body, "*Four moths, he thought.*");
eq("a selection with blank lines around it", (() => { const i = T.indexOf("\n\nOne fox"), c = P.cutting(T, i, i + 16); return [c.item.body, c.item.whole]; })(), ["One fox ran.", true]);
eq("only blank lines: nothing to cut", P.cutting(T, 15, 17), null);

for (const w of ["They *never* spoke.", "Two owls sat.", "Night fell.", "owls", "fell"]) { const { left, item } = cut(T, w); eq(`words inside a paragraph: ${w}`, [item.whole, /  |\. \n/.test(left), put(left, P.home(left, item)) === T], [false, false, true]); }
eq("from the middle of one into another", (() => { const { left, item } = cut(T, "ran.\n\nTwo owls"); return [left.includes("One fox sat. They"), put(left, P.home(left, item)) === T]; })(), [true, true]);

// Neighbors cut one after another go back in order, whichever comes first.
const order = (ws, back) => { let t = T, its = []; for (const w of ws) { const r = cut(t, w, its); t = r.left; its.unshift(r.item); }
  for (const w of back) { const x = its.find(i => i.body === w); its = its.filter(i => i !== x); t = put(t, P.home(t, x, its)); } return t; };
const A = paras[1], B = paras[2], C = paras[3], perms = [[A, B, C], [A, C, B], [B, A, C], [B, C, A], [C, A, B], [C, B, A]];
eq("three neighbors, cut and put back in every order", perms.flatMap(c => perms.map(b => order(c, b).trim().split(/\n+/).join("|") === paras.join("|"))).every(Boolean), true);

const one = cut(T, "One fox ran.");
eq("the paragraph above was changed", put(one.left.replace("Noon", "Dusk"), P.home(one.left.replace("Noon", "Dusk"), one.item)), T.replace("Noon", "Dusk"));
eq("the paragraph below was changed", put(one.left.replace("owls sat", "owls stood"), P.home(one.left.replace("owls sat", "owls stood"), one.item)), T.replace("owls sat", "owls stood"));
eq("both were changed: not guessed", P.home(one.left.replace("Noon", "Dusk").replace("owls sat", "owls stood"), one.item), null);
eq("something new was written between them", put(one.left.replace("\n\nTwo", "\n\nNew.\n\nTwo"), P.home(one.left.replace("\n\nTwo", "\n\nNew.\n\nTwo"), one.item)), T.replace("ran.\n\n", "ran.\n\nNew.\n\n"));

const at = (t, words, off = 0, x = one.item) => put(t, P.atCursor(t, t.indexOf(words) + off, x));
eq("cursor inside a paragraph: after it", at("Aa bb.\n\nCc dd.\n", "bb"), "Aa bb.\n\nOne fox ran.\n\nCc dd.\n");
eq("cursor at the start of one: before it", [at("Aa bb.\n\nCc dd.\n", "Cc"), at("Aa bb.\n\nCc dd.\n", "Aa")], ["Aa bb.\n\nOne fox ran.\n\nCc dd.\n", "One fox ran.\n\nAa bb.\n\nCc dd.\n"]);
eq("cursor at the very end", [at("Aa.\n", "Aa.", 3), at("Aa.\n", "Aa.", 4), at("Aa.", "Aa.", 3), P.atCursor("", 0, one.item).insert], ["Aa.\n\nOne fox ran.\n", "Aa.\n\nOne fox ran.\n", "Aa.\n\nOne fox ran.", "One fox ran."]);
eq("cursor on a blank line", at("Aa.\n\nCc.\n", "\nCc", 0), "Aa.\n\nOne fox ran.\n\nCc.\n");
eq("cursor in a scene break", [at("Aa.\n\n\nCc.\n", "\n\n\nCc", 1), at("Aa.\n\n\nCc.\n", "\n\n\nCc", 2)], ["Aa.\n\nOne fox ran.\n\n\nCc.\n", "Aa.\n\n\nOne fox ran.\n\nCc.\n"]);
eq("words go in with spaces", at("Aa bb.", " bb", 0, { ...cut(T, "owls").item }), "Aa owls bb.");

const items = [cut(T, B).item, cut(T, "They *never* spoke.").item, { ...one.item, body: "A -- dash --> and\n\n## Not a heading\n\n\n> “quote”", before: ["a --> b"] }].map((x, i) => ({ ...x, chapter: "Gate & Co", cut: new Date(2026, 11, 31, 16, 12, 9 - i).toISOString() }));
const file = P.writePurgatory({ head: "", items });
eq("the file reads back the same", P.parsePurgatory(file), { head: "", items });
eq("and with Windows line ends", P.parsePurgatory(file.replace(/\n/g, "\r\n")).items.length, 3);
eq("written again it doesn't change", P.writePurgatory(P.parsePurgatory(file)), file);
eq("it can be read anywhere", file.startsWith("# Purgatory\n\n## Gate & Co, cut December 31, 2026 at 4:12 PM\n<!-- {"), true);
eq("text added by hand at the top stays", P.parsePurgatory(P.writePurgatory({ head: "My note.", items })).head, "My note.");
eq("empty or missing", [P.parsePurgatory(""), P.parsePurgatory("# Purgatory\n")], [{ head: "", items: [] }, { head: "", items: [] }]);

const p = l => ({ head: "", items: l.map(i => items[i]) }), got = (a, b, c) => P.mergePurgatory(p(a), p(b), p(c)).items.map(x => items.indexOf(x));
eq("changes made in two places are both kept", [got([0, 1], [0, 1, 2], [0]), got([0, 1], [1], [0, 1, 2]), got([], [0], [1]), got([0], [0], [])], [[0, 2], [1, 2], [0, 1], []]);
eq("a renamed chapter", P.followNames(p([0]), n => (n === "Gate & Co" ? "Door" : n)).items[0].chapter, "Door");
console.log(bad ? `\n${bad} FAILED` : "\nall good");
process.exit(bad ? 1 : 0);
