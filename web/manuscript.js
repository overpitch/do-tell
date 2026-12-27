// The printed manuscript (File ▸ Print): turns the chapters into pages' worth of paragraphs, laid out the way the
// manuscript export (Smooth/export/build.py) does it. Text only, no page or printer here, so it can be checked on its
// own. The shell (main.swift) breaks these into lines and pages and prints them.
//
// The result is a list of parts, each starting on a new page:
//   {kind: "title", contact: [lines], titles: [lines], foot}      no page number
//   {kind: "front", blocks}                                       no page number (an opening quote)
//   {kind: "chapter", blocks}                                     numbered from 1, with the running header
// A block is one paragraph: {runs: [[text, style]...], align, indent, inset}. style is any of the letters b, i, u, s, c
// (bold, italic, underline, strike, code); indent (first line) and inset (both sides) are in inches; "\n" is a line break.

import { curlLine } from "./quotes.js";
import { splitChapter } from "./book.js";
import { withBlanks } from "./breaks.js";

// ---------- one paragraph's markdown ----------
const HIDE = 0xE000;   // a character written with a backslash is parked here, so it isn't taken for a marker
const show = s => s.replace(/[\uE000-\uE07F]/g, c => String.fromCharCode(c.charCodeAt(0) - HIDE));
const STYLES = [
  ["c", /`([^`\n]+)`/],
  ["bi", /\*\*\*(?![\s*])([^*]+?)(?<!\s)\*\*\*/],
  ["b", /\*\*(?![\s*])((?:\*(?!\*)[^*]+\*|[^*])+?)(?<!\s)\*\*/],
  ["i", /\*(?![\s*])((?:\*\*(?!\*)[^*]+\*\*|[^*])+?)(?<!\s)\*/],
  ["b", /(?<![\w_])__(?![\s_])([^]+?)(?<!\s)__(?![\w_])/],
  ["i", /(?<![\w_])_(?![\s_])([^]+?)(?<!\s)_(?![\w_])/],
  ["s", /~~(?!\s)([^]+?)(?<!\s)~~/],
  ["u", /<u>([^]*?)<\/u>/i],
  ["b", /<(?:b|strong)>([^]*?)<\/(?:b|strong)>/i],
  ["i", /<(?:i|em)>([^]*?)<\/(?:i|em)>/i],
];
export function runs(text) {
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!~<>$"'|])/g, (m, c) => String.fromCharCode(HIDE + c.charCodeAt(0)));
  for (const [i, c] of curlLine(text)) text = text.slice(0, i) + c + text.slice(i + 1);
  text = text.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, "").replace(/\[([^\]\n]+)\]\([^)\n]*\)/g, "$1")
    .replace(/\.\.\./g, "…").replace(/---/g, "—").replace(/--/g, "–");
  const out = [];
  const add = (t, style) => {
    t = show(t.replace(/<\/?[a-z][^<>\n]*>/gi, ""));
    if (!t) return;
    const last = out[out.length - 1];
    if (last && last[1] === style) last[0] += t; else out.push([t, style]);
  };
  const walk = (t, style) => {
    while (t) {
      let best = null;
      for (const [s, re] of STYLES) { const m = re.exec(t); if (m && (!best || m.index < best.m.index)) best = { s, m }; }
      if (!best) return add(t, style);
      const { s, m } = best;
      add(t.slice(0, m.index), style);
      const inner = [...new Set(style + s)].sort().join("");
      if (s === "c") add(m[1], inner); else walk(m[1], inner);
      t = t.slice(m.index + m[0].length);
    }
  };
  walk(text, "");
  return out;
}

// ---------- a chapter ----------
const block = (text, more = {}) => ({ runs: typeof text === "string" ? runs(text) : text, align: "left", indent: 0, inset: 0, ...more });
const SCENE = () => block([["#", ""]], { align: "center" });
export const RULE = /^(?:\\?#|(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;   // a line of its own that means a scene break
const LIST = /^[ \t]*(?:[-*+•]|\d{1,3}[.)])[ \t]+\S/;

// The chapter's own text: no frontmatter, notes or comments, and one space wherever there are several. A line break made
// on purpose (⇧Return) is kept, as "\" at the end of its line; any other inside a paragraph is a stray one, closed up later.
export function clean(raw) {
  return withBlanks(splitChapter(raw).body.replace(/\r\n/g, "\n")).replace(/<!--[^]*?-->/g, "").replace(/(\S) {2,}(?=\S)/g, "$1 ")
    .replace(/(\S) {2,}(?=\n[ \t]*\S)/g, "$1\\").replace(/<br\s*\/?>[ \t]*\n?/gi, "\\\n")
    .replace(/[ \t]+$/gm, "").replace(/^\n+|\s+$/g, "");
}

const joined = lines => lines.map(l => l.trim()).join("\n").replace(/\\\n|\n/g, m => (m === "\n" ? " " : "\n")).replace(/\\$/, "");

export function chapterBlocks(raw, heading) {
  const text = clean(raw);
  const out = heading ? [block([[heading, ""]], { align: "center" })] : [];
  // A header is lines bold from end to end, at the top or right after a scene break: centered and plain, then one empty
  // line. editor.js shows them by the same rule. keep: stays on the same page as what follows it.
  let scene = false, begun = false, head = !!heading;
  // Two or more empty lines in a row are a scene break, as is a line with only "#" or "***".
  text.split(/(\n(?:[ \t]*\n)+)/).forEach((p, i) => {
    if (i % 2) { if (p.split("\n").length > 3) scene = true; return; }
    if (!p.trim()) return;
    if (RULE.test(p.trim())) { scene = true; return; }
    let lines = p.split("\n");
    let n = 0;   // how many of its lines are a header
    if (!begun || scene || head) while (n < lines.length && HEADER.test(lines[n].trim())) n++;
    const broke = scene && begun && !head;
    if (broke) out.push({ ...SCENE(), ...(n && { keep: true }) });
    scene = false; begun = true;
    if (n) {
      for (const l of lines.slice(0, n)) out.push(block(l.trim().match(HEADER)[1].trim(), { align: "center", keep: true }));
      head = true;
      lines = lines.slice(n);
      if (!lines.length) return;
      p = lines.join("\n");
    }
    if (head) out.push(block([], { keep: true }));
    head = false;
    const h = p.match(/^ {0,3}#{1,6}[ \t]+([^\n]*?)[ \t]*#*$/);
    if (h) out.push(block(runs(h[1]).map(([t, s]) => [t, s.includes("b") ? s : "b" + s])));
    else if (lines.every(l => LIST.test(l))) for (const l of lines) out.push(block(l.trim().replace(/^[-*+][ \t]+/, "• "), { indent: .5 }));
    else if (lines.every(l => /^ {0,3}>/.test(l))) out.push(block(joined(lines.map(l => l.replace(/^ {0,3}>[ \t]?/, ""))), { inset: .5 }));
    else out.push(block(joined(lines), { indent: .5 }));
  });
  if (head) out.push(block([]));
  return out;
}

// The opening quote, from the book's "00_" files: set in an inch on each side, with its source (a line that starts with a dash) at the right.
function frontBlocks(raw) {
  let source = false;
  return clean(raw).split("\n").map(l => l.trim()).filter(Boolean).map(l => {
    if (!/^[-—–]/.test(l)) return block(l, { inset: 1 });
    l = l.replace(/^[-—–]+\s*/, "");
    if (!source) l = "— " + l;
    source = true;
    return block(l, { inset: 1, align: "right" });
  });
}

const HEADER = /^\*\*([^*\n]+)\*\*\\?$/;   // one line of a header; the "\\" is a ⇧Return after it
const TOP = /^(?:\*\*[^*\n]+\*\*\\?(?:\n(?:[ \t]*\n)?|$))+/;   // the header at the top
const wordsIn = raw => (clean(raw).replace(TOP, "").match(/\S+/g) || []).length;   // as the export counts: without them
export const about = n => `about ${Math.max(1000, Math.round(n / 1000) * 1000).toLocaleString("en-US")} words`;
const linesOf = s => String(s || "").split("\n").map(l => l.trim());
const trimmed = list => { while (list.length && !list[list.length - 1]) list.pop(); return list; };

// The whole book. front: texts of the "00_" files; chapters: texts, in order; page: {contact, titles} as typed.
export function wholeBook({ front, chapters, page }) {
  const words = [...front, ...chapters].reduce((n, t) => n + wordsIn(t), 0);
  return [{ kind: "title", contact: trimmed(linesOf(page.contact)), titles: linesOf(page.titles).filter(Boolean), foot: about(words) },
    ...front.map(t => ({ kind: "front", blocks: frontBlocks(t) })).filter(p => p.blocks.length),
    ...chapters.map((t, i) => ({ kind: "chapter", blocks: chapterBlocks(t, "Chapter " + (i + 1)) }))];
}
// One chapter by itself: no title page, and its pages numbered from 1.
export const oneChapter = (raw, n) => [{ kind: "chapter", blocks: chapterBlocks(raw, "Chapter " + n) }];

// ---------- the author, from Settings: {name, address, phone, email} ----------
// The top left of the title page.
export const contactOf = a => [a.name, a.address, a.phone, a.email].filter(t => t && t.trim()).join("\n");
// The same, from a name and address typed in one box: the first line is the name.
export function authorFrom(text) {
  const [name = "", ...rest] = text.split("\n").map(l => l.trim()).filter(Boolean), a = { name, address: "", phone: "", email: "" }, address = [];
  for (const l of rest) {
    if (!a.email && /^\S+@\S+$/.test(l)) a.email = l;
    else if (!a.phone && /^[+(\d][\d\s().+-]{6,}$/.test(l)) a.phone = l;
    else address.push(l);
  }
  return { ...a, address: address.join("\n") };
}
// For the running header: "Pat Q. Doe, Jr." is Doe. Only a first guess, which the author can change.
export const surname = name => name.replace(/,.*$/, "").trim().split(/\s+/).filter(w => !/^(?:jr|sr|i{2,3}|iv)\.?$/i.test(w)).pop() || "";
