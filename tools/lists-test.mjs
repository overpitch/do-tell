// Checks Tell's own word lists: node tools/lists-test.mjs
// The lists copied from Review Patterns.md must color every paragraph exactly as the file did.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as L from "../web/lists.js";
import { parsePatterns, chapterStats } from "../web/analysis.js";
import { splitChapter } from "../web/book.js";

const md = readFileSync(new URL("../test-book/Review Patterns.md", import.meta.url), "utf8");
const groups = L.fromMarkdown(md);
assert.deepEqual(groups.map(g => g.name), ["Filtering words", "Redundant motions", "Stage direction", "Prepositions", "Adverbs"]);
const adv = groups.find(g => g.name === "Adverbs");
assert.ok(adv.ly && adv.ly.except.includes("squiggly") && adv.advanced.length === 0);
assert.deepEqual(adv.words, ["very", "quite", "rather", "almost", "somewhat", "just"]);

// Same counts in every chapter, from the original file and from Tell's copy.
const back = L.toMarkdown(L.parseStore(L.toStore(groups)));
const a = parsePatterns(md).groups, b = parsePatterns(back).groups;
const dir = new URL("../test-book/The Falconer's Wife/", import.meta.url);
let n = 0;
for (const f of readdirSync(dir).filter(f => f.endsWith(".md"))) {
  const body = splitChapter(readFileSync(new URL(encodeURIComponent(f), dir), "utf8")).body;
  assert.deepEqual(chapterStats(body, b).counts, chapterStats(body, a).counts, f);
  n++;
}
// Round trip is stable.
assert.equal(L.toMarkdown(L.fromMarkdown(back)), back);

// Changes.
let r = L.addWord(groups, L.MY_WORDS, "a beat");
assert.ok(r.changed && r.groups.at(-1).name === L.MY_WORDS && r.groups.at(-1).color === "#b8ecf2");
assert.equal(groups.length, 5, "original untouched");
r = L.addWord(r.groups, L.MY_WORDS, "A Beat"); assert.ok(!r.changed);
r = L.newList(groups, "Clichés"); assert.ok(r.changed && r.groups.at(-1).color === "#b8ecf2");
r = L.renameList(r.groups, "Clichés", "Stock phrases"); assert.equal(r.groups.at(-1).name, "Stock phrases");
r = L.moveList(r.groups, "Stock phrases", -1); assert.equal(r.groups.at(-2).name, "Stock phrases");
r = L.setColor(r.groups, "Adverbs", "#ffd1d1"); assert.equal(r.groups.find(g => g.name === "Adverbs").color, "#ffd1d1");
r = L.setLy(r.groups, "Adverbs", false); assert.equal(r.groups.find(g => g.name === "Adverbs").ly, null);
r = { groups: L.parseStore(L.toStore(r.groups)) };
r = L.setLy(r.groups, "Adverbs", true); assert.ok(r.groups.find(g => g.name === "Adverbs").ly.except.includes("squiggly"));
r = L.addExcept(r.groups, "Adverbs", "Holly"); assert.ok(r.groups.find(g => g.name === "Adverbs").ly.except.includes("holly"));
{ const g = parsePatterns(L.toMarkdown(r.groups)).groups, i = g.findIndex(x => x.name === "Adverbs");
  assert.equal(chapterStats("He ran quickly past Holly and the family.\n", g).counts[i], 1); }
r = L.deleteList(r.groups, "Stock phrases"); assert.ok(!r.groups.some(g => g.name === "Stock phrases"));
r = L.fromMarkdown("## My words | #abc\nfoo\n"); assert.equal(r[0].name, L.MY_WORDS);
assert.equal(parsePatterns(L.toMarkdown(L.STARTER)).problems.length, 0);
console.log(`lists: all checks passed (${n} chapter files color the same)`);
