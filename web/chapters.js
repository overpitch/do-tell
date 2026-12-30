// Managing the book's chapters: their order in Index.md and their file names.
// Everything here works on text and names only; app.js does the reading and writing.

import { parseIndex, isSkipped } from "./book.js";

// ---------- numbers in file names ----------
const NUMBER = /^(\d+)\s+(?=\S)/;
export const hasNumber = name => NUMBER.test(name);
export const titleOf = name => name.replace(NUMBER, "");

// Every chapter numbered, in order: "01 Deal", "02 Wake"… (three digits past 99 chapters).
export function numbered(names) {
  const width = Math.max(2, String(names.length).length);
  return names.map((n, i) => String(i + 1).padStart(width, "0") + " " + titleOf(n));
}
export const unnumbered = names => names.map(titleOf);

// Is this book numbered now? Yes when every chapter starts with a number.
export const looksNumbered = names => names.length > 0 && names.every(hasNumber);

// ---------- Index.md ----------
const ITEM = /^(\s*-\s+(?:-\s+)*)(.*?)\s*$/;

function unquote(s) {
  s = s.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1);
  return s;
}
// Quote a name only when YAML would misread it.
function yamlName(n) {
  return /^[\s'"\-[\]{}!&*?|>%@`#,]|[:#]\s|:$|\s$/.test(n) ? JSON.stringify(n) : n;
}

// Finds the lines of a list under `key:` in the frontmatter: {start, end, indent, items:[{line, name}]}.
function findList(lines, fmEnd, key) {
  for (let i = 1; i < fmEnd; i++) {
    const m = lines[i].match(/^(\s*)([A-Za-z_]+)\s*:\s*(.*?)\s*$/);
    if (!m || m[2] !== key) continue;
    const indent = m[1].length, items = [];
    let j = i + 1;
    while (j < fmEnd) {
      const it = lines[j].match(ITEM);
      if (!it || lines[j].match(/^\s*/)[0].length < indent) break;
      items.push({ line: lines[j], prefix: it[1], name: unquote(it[2]) });
      j++;
    }
    return { keyLine: i, start: i + 1, end: j, indent, inline: m[3], items };
  }
  return null;
}

function frontmatter(text) {
  const eol = /\r\n/.test(text) ? "\r\n" : "\n";
  const lines = text.split(eol);
  if (!/^﻿?---\s*$/.test(lines[0])) return null;
  const fmEnd = lines.findIndex((l, i) => i > 0 && /^---\s*$/.test(l));
  return fmEnd > 0 ? { eol, lines, fmEnd } : null;
}

// Puts `chapters` (names as written in Index.md, in the new order) into the scenes list.
// Entries that aren't chapters ("00_Opening Quote", anything Tell doesn't manage) keep their places.
// Lines whose name hasn't changed are kept exactly as they were written.
// isChapter(name) says which existing entries are chapters Tell manages.
export function setScenes(text, chapters, isChapter) {
  const fm = frontmatter(text);
  if (!fm) throw new Error("Index.md has no frontmatter");
  const { lines, eol } = fm;
  const list = findList(lines, fm.fmEnd, "scenes");
  if (!list) throw new Error("Index.md has no scenes list");
  const slots = list.items.map((it, k) => (isChapter(it.name) ? k : -1)).filter(k => k >= 0);
  const fallback = (list.items[0] && list.items[0].prefix) || " ".repeat(list.indent + 2) + "- ";
  const queue = chapters.slice(), out = [];
  const emit = (prefix, name, old) => out.push(old && old.name === name ? old.line : prefix + yamlName(name));
  const last = slots.length ? slots[slots.length - 1] : list.items.length - 1;
  list.items.forEach((it, k) => {
    if (isChapter(it.name)) { if (queue.length) emit(it.prefix, queue.shift(), it); }
    else out.push(it.line);
    if (k === last) while (queue.length) emit(slots.length ? it.prefix : fallback, queue.shift());
  });
  while (queue.length) emit(fallback, queue.shift());
  if (!out.length) { lines[list.keyLine] = lines[list.keyLine].replace(/:\s*.*$/, ": []"); }
  else if (list.inline) lines[list.keyLine] = lines[list.keyLine].replace(/:\s*.*$/, ":");
  lines.splice(list.start, list.end - list.start, ...out);
  return lines.join(eol);
}

// Takes a name off the ignoredFiles list (when that file is added to the book).
export function unignore(text, name) {
  const fm = frontmatter(text);
  if (!fm) return text;
  const list = findList(fm.lines, fm.fmEnd, "ignoredFiles");
  if (!list) return text;
  const k = list.items.findIndex(it => it.name === name);
  if (k < 0) return text;
  fm.lines.splice(list.start + k, 1);
  if (list.items.length === 1) fm.lines[list.keyLine] = fm.lines[list.keyLine].replace(/:\s*.*$/, ": []");
  return fm.lines.join(fm.eol);
}

// Puts a name on the ignoredFiles list (when that file is taken out of the book), so Longform doesn't offer it as a new scene.
export function ignore(text, name) {
  const fm = frontmatter(text);
  if (!fm) return text;
  const { lines, eol } = fm, list = findList(lines, fm.fmEnd, "ignoredFiles");
  if (!list || list.items.some(it => it.name === name)) return text;
  const last = list.items[list.items.length - 1];
  const out = [...list.items.map(it => it.line), ((last && last.prefix) || " ".repeat(list.indent + 2) + "- ") + yamlName(name)];
  if (list.inline) lines[list.keyLine] = lines[list.keyLine].replace(/:\s*.*$/, ":");
  lines.splice(list.start, list.end - list.start, ...out);
  return lines.join(eol);
}

// A new Longform index, for a book that has none yet.
export function newIndex(title, chapters) {
  return ["---", "longform:", "  format: scenes", "  title: " + yamlName(title), "  workflow: Default Workflow",
    "  sceneFolder: /", "  scenes:", ...chapters.map(c => "    - " + yamlName(c)), "  ignoredFiles: []", "---", ""].join("\n");
}

// ---------- chapter breakdown sheets ----------
// A sheet sits beside its chapter, named like it with " - cbs" added.
export const sheetOf = name => name + " - cbs";
export const isSheetName = name => /\s-\scbs$/i.test(name);
export const isSheetText = text => /^﻿?---\r?\n[\s\S]*?^type:\s*["']?chapter-breakdown["']?\s*$[\s\S]*?^---/m.test(text);

// Files in the folder that could be chapters but aren't in the book.
export function notInBook(files, chapters) {
  const inBook = new Set(chapters);
  return files.filter(f => !inBook.has(f) && !isSkipped(f) && !isSheetName(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

// The renames that turn `from` names into `to` names, with each chapter's sheet alongside.
// files: every name in the folder. Returns {pairs: [[old, new]...], problem}.
export function renamesFor(from, to, files) {
  const have = new Set(files), pairs = [];
  from.forEach((f, i) => {
    if (f === to[i]) return;
    pairs.push([f, to[i]]);
    if (have.has(sheetOf(f))) pairs.push([sheetOf(f), sheetOf(to[i])]);
  });
  const leaving = new Set(pairs.map(p => p[0]));
  const seen = new Set();
  for (const [, n] of pairs) {
    if (seen.has(n)) return { pairs, problem: `two chapters would both be called “${n}”` };
    seen.add(n);
    if (have.has(n) && !leaving.has(n)) return { pairs, problem: `a file called “${n}” is already in the folder` };
  }
  return { pairs, problem: null };
}

export { parseIndex };
