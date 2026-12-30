// Checks the Index.md and renaming rules: node tools/chapters-test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../web/chapters.js";
import { parseIndex } from "../web/book.js";

const idx = readFileSync(new URL("../test-book/The Falconer's Wife/Index.md", import.meta.url), "utf8");
const isCh = n => !n.startsWith("00_");
const scenes = t => parseIndex(t).scenes;
const orig = scenes(idx);

// Unchanged list: file is byte for byte the same.
assert.equal(C.setScenes(idx, orig.filter(isCh), isCh), idx);

// Move "04 Deal" after "05 Briefing-2": only those two lines change, 00_ stays on top.
const moved = orig.filter(isCh); moved.splice(3, 2, "05 Briefing-2", "04 Deal");
const t1 = C.setScenes(idx, moved, isCh);
assert.deepEqual(scenes(t1), ["00_Opening Quote", ...moved]);
assert.equal(t1.split("\n").length, idx.split("\n").length);
assert.ok(t1.includes("ignoredFiles:\n    - Satellite Imagery and Sensor Drift"));

// Add and remove.
const t2 = C.setScenes(idx, [...orig.filter(isCh), "11 New One"], isCh);
assert.equal(scenes(t2).at(-1), "11 New One");
const t3 = C.setScenes(idx, orig.filter(isCh).filter(n => n !== "10 Wake"), isCh);
assert.ok(!scenes(t3).includes("10 Wake") && scenes(t3).length === orig.length - 1);
// Names that need quoting survive.
const t4 = C.setScenes(idx, ["Part: One", ...orig.filter(isCh)], isCh);
assert.equal(scenes(t4)[1], "Part: One");

// Unignore.
const t5 = C.unignore(idx, "Satellite Imagery and Sensor Drift");
assert.deepEqual(parseIndex(t5).ignored, []);
assert.ok(t5.includes("ignoredFiles: []"));

// Ignore: the reverse, once only, and safe on a list with names in it or with none at all.
assert.equal(C.ignore(t5, "Satellite Imagery and Sensor Drift"), idx);
assert.equal(C.ignore(idx, "Satellite Imagery and Sensor Drift"), idx);
assert.deepEqual(parseIndex(C.ignore(idx, "Part: One")).ignored, ["Satellite Imagery and Sensor Drift", "Part: One"]);
assert.equal(C.ignore("no frontmatter", "A"), "no frontmatter");

// New index parses.
assert.deepEqual(parseIndex(C.newIndex("Book", ["A", "B"])).scenes, ["A", "B"]);

// Numbering.
assert.deepEqual(C.numbered(["Deal", "07 Wake"]), ["01 Deal", "02 Wake"]);
assert.deepEqual(C.unnumbered(["01 Deal", "Wake", "2024 Plan"]), ["Deal", "Wake", "Plan"]);
assert.equal(C.numbered(Array(100).fill("x"))[0], "001 x");
assert.ok(C.looksNumbered(["01 a", "02 b"]) && !C.looksNumbered(["01 a", "b"]));

// Renames bring the sheet along and catch clashes.
const files = ["04 Deal", "04 Deal - cbs", "05 Briefing-2", "05 Briefing-2 - cbs", "Deal"];
let r = C.renamesFor(["04 Deal", "05 Briefing-2"], ["05 Deal", "04 Briefing-2"], files);
assert.equal(r.problem, null);
assert.deepEqual(r.pairs, [["04 Deal", "05 Deal"], ["04 Deal - cbs", "05 Deal - cbs"], ["05 Briefing-2", "04 Briefing-2"], ["05 Briefing-2 - cbs", "04 Briefing-2 - cbs"]]);
r = C.renamesFor(["04 Deal"], ["Deal"], files);
assert.match(r.problem, /already in the folder/);
r = C.renamesFor(["01 A", "02 A"], ["A", "A"], ["01 A", "02 A"]);
assert.match(r.problem, /both be called/);

// Sheets.
assert.ok(C.isSheetText("---\ntype: chapter-breakdown\nstatus: x\n---\nPOV - x"));
assert.ok(!C.isSheetText("**dateline**\ntext"));
assert.deepEqual(C.notInBook(["01 A", "01 A - cbs", "00_Quote", "Index", "Notes"], ["01 A"]), ["Notes"]);
console.log("chapters: all checks passed");
