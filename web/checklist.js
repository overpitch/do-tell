// The pure part of the first-draft checklist: no editor, page or files here, so it can be tested alone.
//
// The steps are the author's own list, the same for every chapter, kept with Do Tell's settings and
// changed from the Checklist tab. Which steps are done for which chapter is kept in one plain text file in
// the book's folder, "First Draft Checklist.md", laid out like "To Do.md" (see todo.js), so Typora shows it
// with tick boxes too:
//   # First Draft Checklist
//
//   ## Wake
//
//   - [x] What do things look like?
//   - [ ] What do they feel like? (Emotions)
// A chapter's heading is its name without its number, so moving chapters never makes it wrong.
// A step is matched by its wording. Only the lines that change are rewritten.

import { parseTodo, chapterOf, headingFor, setDone, setText, addItems } from "./todo.js";

export const FILE = "First Draft Checklist.md";
export const TITLE = "# First Draft Checklist";

// The starting steps: Dave's list, his wording.
export const DEFAULT_STEPS = `1. What do things look like?
2. What do they feel like? (Emotions)
3. Does the dialog move the scene without any narration at all?
4. Sentence-by-sentence, filter for phrases and words
5. Reading level
6. Ask AI to list the defects, then repair each
7. Update the Wiki
`;
// The step Do Tell helps with: it reads the chapter and lists what it says about each character.
export const isWikiStep = step => same(step) === "update the wiki";

const same = s => s.replace(/\s+/g, " ").trim().toLowerCase();

// The steps in the template: one a line, with any number, bullet or tick box in front left off.
export function stepsOf(template) {
  return (template || "").split(/\r?\n/)
    .map(l => l.replace(/^\s*(?:\d+[.)]|[-*+•])\s+/, "").replace(/^\[[ xX]\]\s+/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// The file's section for a chapter, or undefined.
const sectionOf = (text, chapter, names) => parseTodo(text).find(s => s.name !== null && chapterOf(s.name, names) === chapter);

// Which steps are done for a chapter: one true or false for each step, in the steps' order.
export function ticksOf(text, chapter, names, steps) {
  const sec = sectionOf(text || "", chapter, names);
  if (!sec) return steps.map(() => false);
  return steps.map(st => sec.items.some(it => it.done && same(it.text) === same(st)));
}
// "First draft": every step done.
export const allDone = ticks => ticks.length > 0 && ticks.every(Boolean);

// Ticks or unticks one step for a chapter. A chapter's first tick writes all the steps under its heading.
export function setTick(text, chapter, names, steps, i, done) {
  text = text || "";
  const sec = sectionOf(text, chapter, names);
  if (!sec) {
    if (!done) return text;
    if (!text.trim()) text = TITLE + "\n";
    return addItems(text, headingFor(chapter, names), steps.map((st, k) => ({ text: st, done: k === i })));
  }
  const it = sec.items.find(x => same(x.text) === same(steps[i]));
  if (it) return it.done === done ? text : setDone(text, it.i, done);
  return done ? addItems(text, sec.name, [{ text: steps[i], done: true }]) : text;
}

// After the steps are reworded: a step whose wording changed, in the same place in the list, keeps its ticks.
export function renameSteps(text, before, after) {
  if (!text) return text;
  const keep = new Set(after.map(same));
  const map = new Map();
  before.forEach((st, k) => { if (k < after.length && !keep.has(same(st)) && !before.slice(0, k).some(b => same(b) === same(st))) map.set(same(st), after[k]); });
  if (!map.size) return text;
  for (const s of parseTodo(text)) for (const it of s.items) {
    const to = map.get(same(it.text));
    if (to !== undefined) text = setText(text, it.i, to);
  }
  return text;
}
