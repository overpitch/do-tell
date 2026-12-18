// The pure part of breakdown sheets: splitting a sheet's file into the sheet, its questions and its
// defects list, and the starting questions. No editor or files here, so it can be tested on its own.

// The starting questions: Dave's "For each scene" list, his wording and nesting.
export const DEFAULT_QUESTIONS = "For each scene:\n\n1. Who has the most to lose?  (“who is bleeding?”)\n   a.\t(should be your POV)\n2. What will the reader learn?\n3. What is POV’s Want in this scene\n   a.\tWhat does the POV want in the next 15 minutes? (not long-term...this scene)\n4. What is the Wall obstacle?\n   •\tThe Goal and the Obstacle have to sit on the person with the most to lose.\n5. Emotional\n   a.\tTrack #1: what does the POV feel?\n   b.\tTrack #2: what do I want the reader to feel?\n6. Pick a Setting\n   a.\tNot “what does the place look like”, but more: “what is this place doing to the one with the most to lose?”\n   b.\tPick a location <u>that makes your character’s job harder</u>\n7. How can you Increase tension?\n   a.\tLever #1: Withhold\n      i.\tCharacter knows something the reader doesn’t OR\n      ii.\tReader knows something the character doesn’t\n   b.\tLever #2: The ticking clock\n      i.\tGive the scene a deadline\n   c.\tLever #3: Crank the Want & Wall\n      i.\tMake it harder right when it matters more\n      ii.\tSomebody who needs it more, just when the odds worsened\n      iii.\t“engine of dread”\n   d.\tLever #4: Slow down\n      i.\tStretch it\n      ii.\tLet her hand sit on the doorknob for a whole sentence\n";

// ---------- a sheet file into the sheet and its questions ----------
// "# Scene Design"; sheets made before the rename say "# Breakdown Questions", which still counts.
const QHEAD = /^# (?:Scene Design|Breakdown Questions)\b[^\r\n]*(?:\r?\n|$)/m;
const SPACER = /^[ \t]*(?:&nbsp;)?[ \t]*$/;
// "# Defects": the chapter's list of things to fix, kept in the same file (see defects.js).
const DHEAD = /^# Defects\b[^\r\n]*(?:\r?\n|$)/m;
// Where a heading's block starts and ends: the blank and "&nbsp;" lines just above it (never above floor),
// the heading, and the blank lines just below it.
function bounds(text, m, floor) {
  let j = m.index;
  while (j > floor) {
    const ls = j >= 2 ? text.lastIndexOf("\n", j - 2) + 1 : 0;
    if (ls < floor || !SPACER.test(text.slice(ls, j - 1).replace(/\r$/, ""))) break;
    j = ls;
  }
  let k = m.index + m[0].length, mm;
  while ((mm = /^[ \t]*\r?\n/.exec(text.slice(k)))) k += mm[0].length;
  return [j, k];
}
// { head, block, tail, dblock, dtail, dfirst }: joinSheet of these is always the whole text, byte for byte.
// block and tail are the Scene Design heading and answers (null if there are none); dblock and dtail are the
// Defects heading and list (null if there is none); dfirst says the defects come before the questions.
export function splitSheet(text) {
  const q = QHEAD.exec(text), d = DHEAD.exec(text);
  if (!q && !d) return { head: text, block: null, tail: null, dblock: null, dtail: null, dfirst: false };
  const first = !d || (q && q.index < d.index) ? q : d, second = first === q ? d : q;
  const [j1, k1] = bounds(text, first, 0);
  const [j2, k2] = second ? bounds(text, second, k1) : [text.length, text.length];
  const a = { block: text.slice(j1, k1), tail: text.slice(k1, j2) };
  const b = second ? { block: text.slice(j2, k2), tail: text.slice(k2) } : { block: null, tail: null };
  const [qq, dd] = first === q ? [a, b] : [b, a];
  return { head: text.slice(0, j1), block: qq.block, tail: qq.tail, dblock: dd.block, dtail: dd.tail, dfirst: first === d && !!q };
}
// The blank space and heading put between a sheet and its questions: far enough down to stay out of the way.
export const questionsBlock = (head, eol = "\n") =>
  (head && !head.endsWith("\n") ? eol : "") + eol + ("&nbsp;" + eol + eol).repeat(8) + "# Scene Design" + eol + eol;
// The same for a defects list: a little space, then its heading. before is everything above it in the file.
export const defectsBlock = (before, eol = "\n") =>
  (before && !before.endsWith("\n") ? eol : "") + eol + ("&nbsp;" + eol + eol).repeat(3) + "# Defects" + eol + eol;
export function joinSheet(head, block, tail, dblock = null, dtail = null, dfirst = false) {
  const q = (block ?? "") + (tail ?? ""), d = (dblock ?? "") + (dtail ?? "");
  return head + (dfirst ? d + q : q + d);
}

