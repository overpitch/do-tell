// The pure part of the Loose Threads list: questions the story has raised and not yet answered, for the whole book. Each one
// is open, tied up, or left loose on purpose. No editor, page or files here, so it can be tested alone.
//
// The list is one plain text file, "Loose Threads.md", in the book's folder, written the way a Defects list is (defects.js):
//   # Loose Threads
//
//   - [ ] an open one. (ch 3, 12)
//   - [x] one that's tied up
//   - [x] (kept) one that's left loose on purpose
// The chapters a thread names are part of its words: "(ch 3, 12)", "(chapters 2-4)", "(ch Wake)" or "see ch 3". A number is the
// chapter's place in the book, so when chapters move the numbers are changed to follow them.

import { parseDefects, addDefects, rewordDefect, linesOf, replaceDefect, anchorWording } from "./defects.js";
import { titleOf } from "./chapters.js";
import { chapterOf } from "./todo.js";

const TITLE = "# Loose Threads";
const APART = " || ";   // between the places set by hand, one for each chapter
const eolOf = t => (t.includes("\r\n") ? "\r\n" : "\n");

// [{ at, n, state, text, places }]: as parseDefects, with every place set by hand.
export const parseThreads = text => parseDefects(text).map(d => ({ ...d, places: d.anchor ? d.anchor.split(APART) : [] }));

// The list's text with more threads at the end. Returns { text, added, already }.
export function addThreads(text, list) {
  text = text || "";
  if (parseDefects(text).length) return addDefects(text, list);
  const eol = eolOf(text), r = addDefects("", list, eol);
  return r.added ? { ...r, text: (text.trimEnd() || TITLE) + eol + eol + r.text } : { ...r, text };
}
export function reword(text, i, words) {
  const it = parseDefects(text)[i];
  words = words.replace(/\s+/g, " ").trim();
  return it && words && words !== it.text ? rewordDefect(text, i, words) : text;
}
// The list's text with thread number i moved to just before thread number to (or after the last one, when to is how many there are).
export function moveThread(text, i, to) {
  const items = parseDefects(text), it = items[i], last = items[items.length - 1];
  if (!it || to < 0 || to > items.length || to === i || to === i + 1) return text;
  const lines = text.split(/\r?\n/), block = lines.slice(it.at, it.at + it.n), at = to < items.length ? items[to].at : last.at + last.n;
  lines.splice(at, 0, ...block);
  lines.splice(it.at + (at <= it.at ? it.n : 0), it.n);
  return lines.join(eolOf(text));
}
// The list's text with thread number i's places set to these stretches of wording.
export function setPlaces(text, i, places) {
  const it = parseDefects(text)[i];
  if (!it) return text;
  const t = rewordDefect(text, i, it.text), line = linesOf(t, i)[0].replace(/[ \t]*<!--[ \t]*at:[\s\S]*?-->/i, "");
  const list = places.map(anchorWording).filter(Boolean);
  return replaceDefect(t, i, [line + (list.length ? ` <!-- at: ${list.join(APART)} -->` : "")]);
}

// ---------- the chapters a thread names ----------
const NOTE = /\((?:chapters?|chaps?|chs?)\b\.?\s*([^()]+)\)/gi;
const BARE = /\b(?:chapters?|chaps?|chs?)\b\.?\s*(\d+(?!\d)(?:\s*(?:,\s*and\b|,|&|-|–|\band\b|\bto\b)\s*\d+(?!\s*[\p{L}\d]))*)/giu;
const RANGE = /^(\d+)\s*(?:-|–|—|to)\s*(\d+)$/i;

// names: every chapter's file name, in the book's order. Returns [{ from, to, chapters, named }]: where each number, range or
// name is in the text, and which chapters it means (their places in names). Ones that mean no chapter are left out.
export function refsIn(text, names) {
  const out = [], used = [];
  const one = (from, s) => {
    const lead = /^\s*(?:(?:chapters?|chaps?|chs?)\b\.?\s*(?=\d))?/i.exec(s)[0].length, t = s.slice(lead).trimEnd(), at = from + lead;
    if (!t) return true;
    const r = RANGE.exec(t), a = r ? +r[1] : /^\d+$/.test(t) ? +t : 0, b = r ? +r[2] : a;
    if (a) {
      const chapters = [];
      for (let n = a; n <= b && n <= names.length; n++) chapters.push(n - 1);
      if (chapters.length) out.push({ from: at, to: at + t.length, chapters, named: false });
      return true;
    }
    const c = chapterOf(t, names);
    if (c) out.push({ from: at, to: at + t.length, chapters: [names.indexOf(c)], named: true });
    return !!c;
  };
  // Commas first, so a chapter called "Bread and Salt" is still found; what's left is parted at "and".
  const list = (from, s, splits) => {
    const re = new RegExp(splits[0], "gi");
    let at = 0, m;
    const piece = to => { const p = s.slice(at, to); if (!one(from + at, p) && splits[1]) list(from + at, p, splits.slice(1)); };
    while ((m = re.exec(s))) { piece(m.index); at = m.index + m[0].length; }
    piece(s.length);
  };
  for (const re of [NOTE, BARE]) for (const m of text.matchAll(re)) {
    if (used.some(u => m.index < u.to && m.index + m[0].length > u.from)) continue;
    used.push({ from: m.index, to: m.index + m[0].length });
    list(m.index + m[0].lastIndexOf(m[1]), m[1], ["[,;]", "\\band\\b|\\bor\\b|&"]);
  }
  return out.sort((a, b) => a.from - b.from);
}
// The chapters a thread names, as places in names, each once.
export const chaptersIn = (text, names) => [...new Set(refsIn(text, names).flatMap(r => r.chapters))];
// A thread's words without its "(ch 3, 12)", for finding what it's about.
export const withoutNotes = text => text.replace(NOTE, " ");

// After chapters are moved, renamed, added or taken out: the list's text with every thread still naming the same chapters.
// was: their names before, in order. now: their names after. become: what each old name is called now (undefined if it's gone).
// A chapter that's no longer in the book is named by its title, so nothing is lost and no number points at the wrong one.
export function followChapters(text, was, now, become) {
  const place = was.map(n => { const b = become(n); return b === undefined ? -1 : now.indexOf(b); });
  parseDefects(text).forEach((d, i) => {
    let words = d.text;
    for (const r of refsIn(d.text, was).reverse()) {
      let s;
      if (r.named) { const j = place[r.chapters[0]]; s = j < 0 ? null : titleOf(now[j]); if (s === titleOf(was[r.chapters[0]])) s = null; }
      else {
        const left = r.chapters.map(k => place[k]).filter(j => j >= 0).sort((a, b) => a - b);
        const gone = r.chapters.filter(k => place[k] < 0).map(k => titleOf(was[k]));
        const row = left.length > 1 && left[left.length - 1] - left[0] === left.length - 1;
        s = [...(row ? [`${left[0] + 1}-${left[left.length - 1] + 1}`] : left.map(j => j + 1)), ...gone].join(", ");
        if (r.chapters.every(k => place[k] === k)) s = null;
      }
      if (s !== null) words = words.slice(0, r.from) + s + words.slice(r.to);
    }
    if (words !== d.text) text = rewordDefect(text, i, words);
  });
  return text;
}
