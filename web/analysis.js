// Pattern matching and chapter statistics.
// This is a faithful JavaScript copy of the rules in review.py, so the editor
// colors and counts exactly what Pattern Review does. No page or editor code
// here, so it can also be tested on its own.

// ---------- turning Python-style patterns into JavaScript ones ----------
// Python treats accented letters (é, ü) as letters; JavaScript's \w and \b
// don't, so we spell those out explicitly.
const L = "\\p{L}\\p{N}_";
const WORD = `[${L}]`;
const BOUNDARY = `(?:(?<=[${L}])(?![${L}])|(?<![${L}])(?=[${L}]))`;
const NONBOUNDARY = `(?:(?<=[${L}])(?=[${L}])|(?<![${L}])(?![${L}]))`;
const SYNTAX = "^$\\.*+?()[]{}|/";

export function pyToJs(src) {
  let out = "", inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\" && i + 1 < src.length) {
      const n = src[++i];
      if (n === "b" && !inClass) out += BOUNDARY;
      else if (n === "B" && !inClass) out += NONBOUNDARY;
      else if (n === "w") out += inClass ? L : WORD;
      else if (n === "W" && !inClass) out += `[^${L}]`;
      else if (n === "A") out += "^";
      else if (n === "Z") out += "$";
      else if (/[A-Za-z0-9]/.test(n) || SYNTAX.includes(n) || (inClass && n === "-")) out += "\\" + n;
      else out += n === "-" ? "-" : n; // Python allows escaping any punctuation; JS (u mode) doesn't
      continue;
    }
    if (!inClass && src.startsWith("(?P<", i)) { out += "(?<"; i += 3; continue; }
    if (!inClass && src.startsWith("(?P=", i)) {
      const end = src.indexOf(")", i);
      out += "\\k<" + src.slice(i + 4, end) + ">"; i = end; continue;
    }
    if (c === "[" && !inClass) { inClass = true; out += c; if (src[i + 1] === "^") { out += "^"; i++; } if (src[i + 1] === "]") { out += "\\]"; i++; } continue; }
    if (c === "]" && inClass) inClass = false;
    out += c;
  }
  return out;
}

// Listed words that follow each other share one "is this the start of a word?" test, so it's made once
// at each place in the text and not once per word: with a thousand words that's many times faster.
// It finds exactly what testing each word by itself would, and the order of the words still counts.
function together(parts) {
  const out = [];
  for (const p of parts) {
    if (p.raw !== undefined) { out.push(pyToJs(p.raw)); continue; }
    // Beside a letter the full test isn't needed: there just mustn't be another letter next to it.
    const start = LETTER_FIRST.test(p.word) ? `(?<!${WORD})` : BOUNDARY, end = LETTER_LAST.test(p.word) ? `(?!${WORD})` : BOUNDARY;
    const last = out[out.length - 1];
    if (last && last.start === start && last.end === end) last.words.push(pyToJs(p.word));
    else out.push({ start, end, words: [pyToJs(p.word)] });
  }
  return out.map(o => o.words ? `${o.start}(?:${o.words.join("|")})${o.end}` : o).join("|");
}
const LETTER_FIRST = new RegExp(`^${WORD}`, "u"), LETTER_LAST = new RegExp(`(?:^|[^\\\\])${WORD}(?:\\\\w\\*)?$`, "u");

function compile(parts) {
  try { return new RegExp(together(parts), "giu"); }
  catch (e) {
    try { return new RegExp(parts.map(p => p.raw ?? "\\b" + p.word + "\\b").join("|"), "gi"); } catch (e2) { return null; }
  }
}

// ---------- the word lists file ----------
// "## Name | color" starts a group. Words or phrases separated by commas or
// new lines. A trailing * matches any ending. "regex:" lines are raw patterns.
// Lines starting ">" are comments.
export function parsePatterns(text) {
  const groups = [];
  const problems = [];
  for (let line of (text || "").split(/\r?\n/)) {
    line = line.trim();
    const m = line.match(/^##\s+(.+?)\s*\|\s*(\S+)\s*$/);
    if (m) { groups.push({ name: m[1], color: m[2], parts: [] }); continue; }
    if (!groups.length || !line || line.startsWith(">") || line.startsWith("#")) continue;
    const g = groups[groups.length - 1];
    if (line.toLowerCase().startsWith("regex:")) { g.parts.push({ raw: line.slice(6).trim() }); continue; }
    for (let w of line.replace(/^-+/, "").split(",")) {
      w = w.trim();
      if (!w) continue;
      // Same as Python: escape, then * means "any ending" and a space means "any spacing".
      let e = w.replace(/[.*+?^${}()|[\]\\\/\-#&~ ]/g, "\\$&");
      e = e.replace(/\\\*/g, "\\w*").replace(/\\ /g, "\\s+");
      g.parts.push({ word: e });
    }
  }
  groups.forEach((g, i) => {
    g.cls = "g" + i;
    g.re = g.parts.length ? compile(g.parts) : null;
    if (g.parts.length && !g.re) problems.push(`The "${g.name}" list has a pattern that couldn't be read.`);
  });
  return { groups, problems };
}

// ---------- one paragraph ----------
const DIALOG = /[“"][^“”"]*(?:[”"]|$)/g;
const ITALIC = /(?<!\*)\*(?!\*)([^*\n]+?)\*(?!\*)/g;
const DATELINE = /^\*\*[^*]+\*\*$/;

// [[target|shown]] -> shown, like review.py. Returns the cleaned text plus,
// for each kept character, where it sat in the original.
export function unwiki(s) {
  if (!s.includes("[[")) return { text: s, map: null };
  let text = "", map = [], last = 0;
  for (const m of s.matchAll(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g)) {
    for (let i = last; i < m.index; i++) { text += s[i]; map.push(i); }
    const start = m.index + 2 + (m[1] ? m[1].length : 0);
    for (let i = 0; i < m[2].length; i++) { text += m[2][i]; map.push(start + i); }
    last = m.index + m[0].length;
  }
  for (let i = last; i < s.length; i++) { text += s[i]; map.push(i); }
  return { text, map };
}

// Analyse one (already trimmed) paragraph. Returns per-character class sets,
// which characters are markdown markers to keep quiet, and pattern counts.
export function analyzeParagraph(par, groups) {
  const n = par.length;
  if (DATELINE.test(par)) {
    const hide = new Array(n).fill(false);
    hide[0] = hide[1] = hide[n - 1] = hide[n - 2] = true;
    return { dateline: true, cls: null, hide, counts: null };
  }
  const cls = Array.from({ length: n }, () => new Set());
  const hide = new Array(n).fill(false);
  const counts = groups.map(() => 0);
  for (const m of par.matchAll(DIALOG))
    for (let i = m.index; i < m.index + m[0].length; i++) cls[i].add("dlg");
  for (const m of par.matchAll(ITALIC)) {
    const s = m.index, e = m.index + m[0].length;
    hide[s] = hide[e - 1] = true;
    for (let i = s + 1; i < e - 1; i++) { cls[i].add("dlg"); cls[i].add("ital"); }
  }
  for (let i = 0; i < n; i++) if (par[i] === "*") hide[i] = true;
  groups.forEach((g, gi) => {
    if (!g.re) return;
    for (const m of par.matchAll(g.re)) {
      if (!m[0].length) continue;
      counts[gi]++;
      for (let i = m.index; i < m.index + m[0].length; i++) cls[i].add(g.cls);
    }
  });
  return { dateline: false, cls, hide, counts };
}

// ---------- chapter statistics (word count, reading grade, counts) ----------
function syllables(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  let n = (w.match(/[aeiouy]+/g) || []).length;
  if (w.endsWith("e") && !w.endsWith("le") && !w.endsWith("ee") && n > 1) n--;
  return Math.max(1, n);
}

// Python's str.strip() also removes a few characters JS trim() keeps, and vice versa;
// for prose these agree.
export function chapterStats(body, groups) {
  const pars = unwiki(body).text.split("\n").map(p => p.trim()).filter(Boolean);
  const counts = groups.map(() => 0);
  for (const p of pars) {
    const a = analyzeParagraph(p, groups);
    if (a.counts) a.counts.forEach((c, i) => (counts[i] += c));
  }
  const text = pars.filter(p => !p.startsWith("**")).join(" ");
  const words = text.match(/[A-Za-z’']+/g) || [];
  const sents = Math.max(1, (text.match(/[.!?]+[”"’']?(?:\s|$)/g) || []).length);
  const nw = Math.max(1, words.length);
  const syl = words.reduce((s, w) => s + syllables(w), 0);
  const grade = 0.39 * nw / sents + 11.8 * syl / nw - 15.59;
  return { words: words.length, grade, counts };
}
