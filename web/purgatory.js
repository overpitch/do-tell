// The pure part of Purgatory: passages cut from the chapters that might be wanted again. Each one is kept whole, with the
// chapter it came from, when it was cut, and the words on either side of it, so it can go back where it was.
//
// They're kept in one text file, "Purgatory.md", in the book's folder, newest first:
//   # Purgatory
//
//   ## Gate, cut December 31, 2026 at 4:12 PM
//   <!-- {"chapter":"Gate","cut":"2026-12-31T16:12:00.000Z",…} -->
//
//   The passage, exactly as it was.
//
// A passage: { chapter, cut, whole, gap: [before, after], before: [words…], after: [words…], body }. whole: it was entire paragraphs.
// gap: how many line breaks were on each side. pad: for words from inside a paragraph, the spaces that went with them. before and after: the words that were next to it, the nearest first (see cutting).
// Everything here works on text with "\n" line ends.

const TITLE = "# Purgatory";
const HEAD = /^## [^\n]*\n+<!-- (\{.*\}) -->[ \t]*$/gm;
const REACH = 90;   // how many characters of the words on each side are remembered

// ---------- the file ----------
// Returns { head, items }. head: anything written above the first passage by hand, kept as it is.
export function parsePurgatory(text) {
  const t = text.replace(/\r\n/g, "\n"), found = [];
  for (const m of t.matchAll(HEAD)) {
    try {
      const d = JSON.parse(m[1]);
      if (typeof d.chapter === "string" && typeof d.cut === "string") found.push({ at: m.index, end: m.index + m[0].length, d });
    } catch { /* not one of ours: part of the passage above it */ }
  }
  const list = v => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x) : []);
  return {
    head: t.slice(0, found.length ? found[0].at : t.length).replace(/^# Purgatory[ \t]*(\n|$)/, "").trim(),
    items: found.map(({ end, d }, i) => ({ chapter: d.chapter, cut: d.cut, whole: d.whole !== false, gap: Array.isArray(d.gap) ? d.gap.map(n => Math.max(0, +n || 0)) : [2, 2],
      ...(d.whole === false ? { pad: [0, 1].map(k => (Array.isArray(d.pad) && typeof d.pad[k] === "string" ? d.pad[k] : "")) } : {}),
      before: list(d.before), after: list(d.after), body: t.slice(end, i + 1 < found.length ? found[i + 1].at : t.length).replace(/^\n+|\n+$/g, "") })),
  };
}
export function writePurgatory({ head, items }, when = cutAt) {
  const one = ({ body, ...d }) => `## ${d.chapter || "A chapter"}, cut ${when(d.cut)}\n<!-- ${JSON.stringify(d).replace(/--/g, "-\\u002d").replace(/>/g, "\\u003e")} -->\n\n${body}\n`;
  return [TITLE + "\n", ...(head ? [head + "\n"] : []), ...items.map(one)].join("\n");
}
export function cutAt(iso) {
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) + " at " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\u202f/g, " ");
}

const keyOf = x => x.cut + "\n" + x.body;
export const sameItem = (a, b) => keyOf(a) === keyOf(b);
export const withItem = (p, x) => (p.items.some(y => sameItem(x, y)) ? p : { ...p, items: [x, ...p.items].sort((a, b) => (a.cut < b.cut ? 1 : a.cut > b.cut ? -1 : 0)) });
export const withoutItem = (p, x) => ({ ...p, items: p.items.filter(y => !sameItem(x, y)) });
// Another app changed the file while there were changes here: both sets of changes. was: the file as both of them knew it.
export function mergePurgatory(was, mine, theirs) {
  const has = (p, x) => p.items.some(y => sameItem(x, y));
  let r = { head: theirs.head, items: theirs.items.filter(x => has(mine, x) || !has(was, x)).map(x => mine.items.find(y => sameItem(x, y)) || x) };
  for (const x of mine.items) if (!has(was, x)) r = withItem(r, x);
  return r;
}

// ---------- cutting ----------
const isBlank = c => c === undefined || /\s/.test(c);
const evenStars = s => (s.replace(/^[ \t]*\*{3,}[ \t]*$/gm, "").match(/\*/g) || []).length % 2 === 0;
// What goes when from–to is cut from text: { from, to, insert, item }, or null when there are no words in it.
// item is the passage without its chapter and time. others: what's in Purgatory from the same chapter.
// Whole paragraphs take the blank lines around them along, but a scene break beside them stays.
export function cutting(text, from, to, others = []) {
  let s = from, e = to;
  while (s < e && isBlank(text[s])) s++;
  while (e > s && isBlank(text[e - 1])) e--;
  if (s === e) return null;
  const lineFrom = text.lastIndexOf("\n", s - 1) + 1, lineTo = text.indexOf("\n", e) < 0 ? text.length : text.indexOf("\n", e);
  // The * of italics and bold are hidden on the page, so a selection that looks like all of a paragraph can leave one out.
  const S = /^[\s*_]*$/.test(text.slice(lineFrom, s)) ? lineFrom : s, E = /^[\s*_]*$/.test(text.slice(e, lineTo)) ? lineTo : e;
  [s, e] = [[S, E], [S, e], [s, E]].find(([a, b]) => evenStars(text.slice(a, b))) || [s, e];
  const whole = s === lineFrom && e === lineTo, body = text.slice(s, e);
  let a = s, b = e;
  if (whole) { while (a > 0 && text[a - 1] === "\n") a--; while (b < text.length && text[b] === "\n") b++; }
  else if ((s === 0 || isBlank(text[s - 1])) && isBlank(text[e])) {
    // Words from inside a paragraph: one space is left where they were, and none at either end of the line.
    if (e < lineTo) while (text[b] === " ") b++; else while (a > lineFrom && text[a - 1] === " ") a--;
  }
  const near = { before: tail(text.slice(0, a), whole), after: start(text.slice(b), whole) };
  const list = v => (v ? [v] : []);
  if (!whole) return { from: a, to: b, insert: "", item: { whole, gap: [0, 0], pad: [text.slice(a, s), text.slice(e, b)], before: list(near.before), after: list(near.after), body } };
  // A neighbor cut earlier comes first in the list of words beside this one, so passages that stood next to each other
  // go back in the right order, whichever is put back first.
  let before = list(near.before), after = list(near.after);
  for (const o of others) {
    if (!o.whole) continue;
    if (o.after[0] === start(body, true)) before = [...new Set([tail(o.body, true), ...o.before, ...before])];
    if (o.before[0] === tail(body, true)) after = [...new Set([start(o.body, true), ...o.after, ...after])];
  }
  // Between two paragraphs: whichever gap was wider. At the chapter's top or end: what was there.
  const gap = [s - a, b - e], insert = a === 0 ? text.slice(0, s) : b === text.length ? text.slice(e) : "\n".repeat(Math.max(...gap));
  return { from: a, to: b, insert, item: { whole, gap, before, after, body } };
}
// The last and the first words of a stretch of text, from no further than its last or first line.
function tail(t, whole) {
  const line = t.slice(t.lastIndexOf("\n") + 1);
  return (whole ? line.trimEnd() : line).slice(-REACH);
}
function start(t, whole) {
  const i = t.indexOf("\n"), line = i < 0 ? t : t.slice(0, i);
  return (whole ? line.trimEnd() : line).slice(0, REACH);
}

// ---------- putting back ----------
function places(text, words, ok) {
  const at = [];
  for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) if (ok(i)) at.push(i);
  return at;
}
// The words beside a passage, and when those are a neighbor that was cut later and is still in Purgatory, the words beside that one.
function reach(words, others, way, edge) {
  const all = [...words];
  for (let i = 0; i < all.length && i < 50; i++) for (const o of others) if (o.whole && edge(o) === all[i]) for (const w of o[way]) if (!all.includes(w)) all.push(w);
  return all;
}
// Where a passage goes back to in its chapter's text: { from, to, insert, at, end }, or null when the words that were
// beside it aren't there any more (or are there twice, so it can't be told which is meant). at and end: where it'll be afterwards.
export function home(text, x, others = []) {
  if (x.whole) x = { ...x, before: reach(x.before, others, "before", o => tail(o.body, true)), after: reach(x.after, others, "after", o => start(o.body, true)) };
  const ends = i => /^[ \t]*(\n|$)/.test(text.slice(i, i + 200)), begins = i => i === 0 || text[i - 1] === "\n";
  // Words shorter than what's remembered were a whole line, and only count as one.
  const isBefore = (i, w) => !x.whole || (ends(i + w.length) && (w.length >= REACH || begins(i)));
  const isAfter = (i, w) => !x.whole || (begins(i) && (w.length >= REACH || ends(i + w.length)));
  // Every place those words are: [how near they were, where the gap begins or ends].
  const befores = x.before.flatMap((w, k) => places(text, w, i => isBefore(i, w)).map(i => [k, i + w.length]));
  const afters = x.after.flatMap((w, k) => places(text, w, i => isAfter(i, w)).map(i => [k, i]));
  const pairs = befores.flatMap(([, a]) => afters.filter(([, b]) => a <= b && !text.slice(a, b).trim()).map(([, b]) => [a, b]));
  if (pairs.length > 1) return null;
  const only = list => list.find(([k]) => list.filter(y => y[0] === k).length === 1) || null;
  const b = pairs.length ? [0, pairs[0][0]] : only(befores), a = pairs.length ? null : only(afters);
  if (!b && !a) return null;
  const first = b && (!a || b[0] <= a[0]), at = first ? b[1] : a[1];
  return x.whole ? between(text, at, x, first) : made(at, at, x.pad[0], x, x.pad[1]);
}
const made = (from, to, pre, x, post) => ({ from, to, insert: pre + x.body + post, at: from + pre.length, end: from + pre.length + x.body.length });
const nl = n => "\n".repeat(n);
// Whole paragraphs, into the gap after the line that i is in, or (not after) the gap before it.
function between(text, i, x, after) {
  let a = i, b = i;
  if (after) { while (a < text.length && text[a] !== "\n") a++; b = a; while (text[b] === "\n") b++; }
  else { while (text[b - 1] !== "\n" && b > 0) b--; a = b; while (a > 0 && text[a - 1] === "\n") a--; }
  const gap = x.gap.map(n => Math.max(n, 1)), run = b - a;
  if (a === 0) return made(b, b, "", x, nl(Math.max(gap[1], 2)));
  if (b === text.length) return made(a, a, nl(Math.max(gap[0], 2)), x, "");
  // The gap is as it was left: back to the two it was made from. Otherwise it stays, and a new one is added.
  if (run === Math.max(...gap)) return made(a, b, nl(gap[0]), x, nl(gap[1]));
  return after ? made(a, a, nl(Math.max(gap[0], 2)), x, "") : made(b, b, "", x, nl(Math.max(gap[1], 2)));
}
// At the cursor instead. Whole paragraphs never split one: they go after the paragraph the cursor is in, or before it when
// the cursor is at its very start. Words from inside a paragraph go exactly there.
export function atCursor(text, pos, x) {
  if (!x.whole) {
    const pre = pos > 0 && !/[\s“‘(*—]/.test(text[pos - 1]) ? " " : "", post = /[\p{L}\p{N}“‘(]/u.test(text[pos] || "") ? " " : "";
    return made(pos, pos, pre, x, post);
  }
  const plain = { ...x, gap: [2, 2] }, from = text.lastIndexOf("\n", pos - 1) + 1, to = (text.indexOf("\n", pos) + 1 || text.length + 1) - 1;
  if (pos === 0 && text.slice(0, to).trim()) return made(0, 0, "", x, nl(2));
  if (text.slice(from, to).trim()) return between(text, pos === from ? from : to, plain, pos !== from);
  // On a blank line: between the paragraphs on either side. A scene break stays, above or below depending on where in it the cursor is.
  let a = pos, b = pos;
  while (a > 0 && isBlank(text[a - 1])) a--;
  while (b < text.length && isBlank(text[b])) b++;
  if (a === 0) return made(0, b, "", x, b < text.length ? nl(2) : "");
  if (b === text.length) return made(a, b, nl(2), x, "\n");
  const run = (text.slice(a, b).match(/\n/g) || []).length, above = (text.slice(a, from).match(/\n/g) || []).length;
  return above > 1 ? made(a, b, nl(Math.max(run, 2)), x, nl(2)) : made(a, b, nl(2), x, nl(Math.max(run, 2)));
}

// The chapters were moved or renamed: the passages follow. become(name) is a chapter's new name.
export const followNames = (p, become) => ({ ...p, items: p.items.map(x => { const n = become(x.chapter); return n && n !== x.chapter ? { ...x, chapter: n } : x; }) });
