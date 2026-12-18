// The pure part of the To Do list: no editor, page or files here, so it can be tested alone.
//
// The whole list is one plain text file, "To Do.md", in the book's folder: a checklist that Typora and
// Obsidian also show with tick boxes. General to-dos come first, then a heading for each chapter that has any:
//   # To Do
//
//   - [ ] a general one
//   - [x] a finished one
//      - [ ] a smaller step, under the one above
//
//   ## Wake
//
//   - [ ] one for the chapter called Wake
// A chapter's heading is its name without its number, so moving chapters around never makes it wrong.
// Only the lines that change are rewritten. Anything else typed in the file is left alone.

import { titleOf } from "./chapters.js";

const ITEM = /^([ \t]*)([-*+]|\d+[.)])([ \t]+)(?:\[([ xX])\](?:[ \t]+|$))?(.*)$/;
const HEAD = /^(#{1,2})[ \t]+(.*?)[ \t#]*$/;
const eolOf = t => (t.includes("\r\n") ? "\r\n" : "\n");
const widthOf = s => [...s].reduce((w, c) => w + (c === "\t" ? 3 : 1), 0);
const STEP = "   ";

// The list as sections, in the order they're written: [{ name, at, end, items }]. The first one (name null) is the
// general list: everything before the first "## " heading. Lines at .. end-1 belong to the section.
// Each item: { i, at, n, end, depth, done, text }. Lines at .. at+n-1 hold its words; lines at .. end-1 also
// hold the smaller steps under it. i counts through the whole file.
export function parseTodo(text) {
  const lines = (text || "").split(/\r?\n/), sections = [{ name: null, at: 0, end: lines.length, items: [] }];
  let sec = sections[0], cur = null, stack = [], count = 0;
  const close = (line, width) => { while (stack.length && stack[stack.length - 1].width >= width) stack.pop().item.end = line; };
  lines.forEach((line, at) => {
    const h = HEAD.exec(line);
    if (h) {
      close(at, 0); cur = null;
      // The file's own title ("# To Do") isn't a section.
      if (h[1] === "#" && sections.length === 1 && !sec.items.length) return;
      sec.end = at;
      sections.push(sec = { name: h[2], at, end: lines.length, items: [] });
      return;
    }
    const m = ITEM.exec(line);
    if (m && m[5].trim()) {
      const width = widthOf(m[1]);
      close(at, width);
      cur = { i: count++, at, n: 1, end: lines.length, depth: stack.length, done: !!m[4] && m[4] !== " ", text: m[5].trim() };
      stack.push({ item: cur, width });
      sec.items.push(cur);
    } else if (!line.trim()) cur = null;
    else if (cur) { cur.n++; cur.text += " " + line.trim(); }    // a bullet that runs on to the next line
    else if (!/^\s/.test(line)) close(at, 0);                     // ordinary writing between lists
  });
  // Blank lines after an item aren't part of it.
  for (const s of sections) for (const it of s.items) {
    it.end = Math.min(it.end, s.end);
    while (it.end > it.at + it.n && !lines[it.end - 1].trim()) it.end--;
  }
  return sections;
}
export const allItems = text => parseTodo(text).flatMap(s => s.items);

// ---------- which chapter a heading means ----------
// names: every chapter's file name. Its number is left off, unless two chapters have the same name.
export function headingFor(chapter, names) {
  const t = titleOf(chapter);
  return names.filter(n => titleOf(n).toLowerCase() === t.toLowerCase()).length > 1 ? chapter : t;
}
// The chapter a heading names, or null.
export function chapterOf(heading, names) {
  if (heading === null) return null;
  const low = s => s.toLowerCase(), h = low(heading), exact = names.find(n => low(n) === h);
  if (exact) return exact;
  const same = names.filter(n => low(titleOf(n)) === h || low(titleOf(n)) === low(titleOf(heading)));
  return same.length === 1 ? same[0] : null;
}
// After chapters are renamed: from and to are their names before and after, in the same order.
export function renameHeadings(text, from, to) {
  const lines = text.split(/\r?\n/);
  let changed = false;
  for (const s of parseTodo(text)) {
    const old = chapterOf(s.name, from), k = from.indexOf(old);
    if (!old || headingFor(old, from) === headingFor(to[k], to)) continue;
    lines[s.at] = "## " + headingFor(to[k], to);
    changed = true;
  }
  return changed ? lines.join(eolOf(text)) : text;
}

// ---------- changing the list: each takes the file's text and returns the new text ----------
export function setDone(text, i, done) {
  const it = allItems(text)[i];
  if (!it) return text;
  const lines = text.split(/\r?\n/), m = ITEM.exec(lines[it.at]);
  lines[it.at] = `${m[1]}${m[2]}${m[3]}[${done ? "x" : " "}] ${m[5]}`;
  return lines.join(eolOf(text));
}
export function setText(text, i, words) {
  const it = allItems(text)[i];
  words = words.replace(/\s+/g, " ").trim();
  if (!it || !words || words === it.text) return text;
  const lines = text.split(/\r?\n/), m = ITEM.exec(lines[it.at]);
  lines.splice(it.at, it.n, `${m[1]}${m[2]}${m[3]}[${it.done ? "x" : " "}] ${words}`);
  return lines.join(eolOf(text));
}
// Takes items out, along with the smaller steps under them. A chapter's heading goes when nothing is left under it.
export function removeItems(text, which) {
  const items = allItems(text), drop = new Set(), lines = text.split(/\r?\n/);
  for (const i of which) if (items[i]) for (let k = items[i].at; k < items[i].end; k++) drop.add(k);
  for (const s of parseTodo(text)) {
    if (s.name === null || !s.items.some(it => drop.has(it.at))) continue;
    let left = false;
    for (let k = s.at + 1; k < s.end; k++) if (!drop.has(k) && lines[k].trim()) left = true;
    if (!left) for (let k = s.at; k < s.end; k++) drop.add(k);
  }
  const eol = eolOf(text), kept = lines.filter((_, k) => !drop.has(k)).join(eol).replace(/\s+$/, "");
  return kept ? kept + eol : "";
}
// The finished items that can be cleared out: a finished one with an unfinished step under it stays.
export function finished(text) {
  const items = allItems(text);
  return items.filter(it => it.done && !items.some(o => o.at > it.at && o.at < it.end && !o.done)).map(it => it.i);
}
// Puts ready-made lines at the end of a section (null is the general list), making the section if it's new.
function insert(text, name, add) {
  const eol = eolOf(text);
  if (!text.trim()) text = "# To Do" + eol;
  const lines = text.replace(/\s+$/, "").split(/\r?\n/);
  const sections = parseTodo(lines.join("\n"));
  const sec = sections.find(s => (name === null ? s.name === null : s.name !== null && s.name.toLowerCase() === name.toLowerCase()));
  if (!sec) lines.push("", "## " + name, "", ...add);
  else {
    let k = sec.end;
    while (k > sec.at && !lines[k - 1].trim()) k--;
    const last = sec.items[sec.items.length - 1], onList = last && k === last.end;
    lines.splice(k, 0, ...(onList || k === 0 ? [] : [""]), ...add, ...(k === 0 ? [""] : []));
    // A heading right after what was added needs a blank line before it.
    const after = k + add.length + (onList || k === 0 ? 0 : 1);
    if (k && after < lines.length && lines[after].trim()) lines.splice(after, 0, "");
  }
  return lines.join(eol) + eol;
}
// list: [{ text, done, depth }]
export function addItems(text, name, list) {
  const add = list.map(d => `${STEP.repeat(d.depth || 0)}- [${d.done ? "x" : " "}] ${d.text.replace(/\s+/g, " ").trim()}`);
  return add.length ? insert(text || "", name, add) : text;
}
// Moves an item, and the smaller steps under it, to the end of another section.
export function moveItem(text, i, name) {
  const it = allItems(text)[i];
  if (!it) return text;
  const lines = text.split(/\r?\n/), lead = /^[ \t]*/.exec(lines[it.at])[0];
  const block = lines.slice(it.at, it.end).map(l => (l.startsWith(lead) ? l.slice(lead.length) : l.replace(/^[ \t]+/, "")));
  return insert(removeItems(text, [i]), name, block);
}

// What was typed or pasted into the box: each bullet is one to-do, indented ones are smaller steps under the one
// above, and with no bullets each line is one. Returns { items: [{ text, done, depth }], skipped }.
const BULLET = /^(\s*)(?:[-*+•·‣◦▪–—]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
export function parseTyped(text) {
  const lines = (text || "").split(/\r?\n/), items = [];
  const bulleted = lines.some(l => { const m = BULLET.exec(l); return m && m[3].trim(); });
  let cur = null, skipped = 0, stack = [];
  for (const line of lines) {
    const t = line.trim(), m = BULLET.exec(line);
    if (!t) { cur = null; continue; }
    if (m && m[3].trim()) {
      const w = widthOf(m[1]);
      while (stack.length && stack[stack.length - 1] >= w) stack.pop();
      items.push(cur = { text: m[3].trim(), done: !!m[2] && m[2] !== " ", depth: stack.length });
      stack.push(w);
    } else if (!bulleted) items.push({ text: t, done: false, depth: 0 });
    else if (cur) cur.text += " " + t;
    else skipped++;
  }
  return { items, skipped };
}
