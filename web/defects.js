// The pure part of the Defects list: a chapter's list of things to fix, each one open, fixed, or
// kept as is (the author disagrees, and keeps the passage). No editor or files here, so it can be tested alone.
//
// The list is kept as plain text under "# Defects" in the chapter's breakdown sheet file, one
// bullet for each defect, as a checklist Typora and Obsidian also show with tick boxes:
//   - [ ] an open one
//   - [x] a fixed one
//   - [x] (kept) one that is kept as is
// Only the lines that change are rewritten. Anything else typed under the heading is left alone.

const ITEM = /^([ \t]{0,3})([-*+]|\d+[.)])([ \t]+)(?:\[([ xX])\][ \t]+)?(.*)$/;
const KEPT = /^\(kept\)[ \t]*/i;
const eolOf = t => (t.includes("\r\n") ? "\r\n" : "\n");

// The defects in a list's text, in order: { at, n, state, text, anchor }. at and n say which lines hold it;
// anchor is the wording of a place set by hand (see setAnchor), or "".
export function parseDefects(text) {
  const lines = (text || "").split(/\r?\n/), items = [];
  let cur = null;
  lines.forEach((line, i) => {
    const m = ITEM.exec(line);
    if (m && m[5].trim()) {
      const ticked = !!m[4] && m[4] !== " ";
      cur = { at: i, n: 1, state: !ticked ? "open" : KEPT.test(m[5]) ? "kept" : "fixed", text: m[5].replace(KEPT, "").trim() };
      items.push(cur);
    } else if (cur && line.trim() && !/^#/.test(line) && cur.at + cur.n === i) {
      cur.n++; cur.text += " " + line.trim();     // a bullet that runs on to the next line
    } else cur = null;
  });
  for (const d of items) { d.anchor = anchorOf(d.text); d.text = withoutAnchor(d.text).trim(); }
  return items;
}
export const countOpen = text => parseDefects(text).filter(d => d.state === "open").length;

const lineFor = (state, text, indent = "", bullet = "-", gap = " ") =>
  `${indent}${bullet}${gap}[${state === "open" ? " " : "x"}] ${state === "kept" ? "(kept) " : ""}${text}`;

// The list's text with defect number i set to "open", "fixed" or "kept".
export function setState(text, i, state) {
  const it = parseDefects(text)[i];
  if (!it) return text;
  const lines = text.split(/\r?\n/), m = ITEM.exec(lines[it.at]);
  lines[it.at] = lineFor(state, m[5].replace(KEPT, ""), m[1], m[2], m[3]);
  return lines.join(eolOf(text));
}
// The list's text without the defects numbered in which (an array of numbers).
export function removeDefects(text, which) {
  const items = parseDefects(text), drop = new Set();
  for (const i of which) if (items[i]) for (let k = 0; k < items[i].n; k++) drop.add(items[i].at + k);
  return text.split(/\r?\n/).filter((_, i) => !drop.has(i)).join(eolOf(text));
}
// The list's text with more defects at the end. list: [{ text, state, run }]. Ones already in the list are left out.
// One that an earlier version saved with the line after it stuck on the end (run, see parsePaste) counts as already
// there, and loses the stuck-on part. Returns { text, added, already }.
export function addDefects(text, list, eol) {
  text = text || "";
  eol = eol || eolOf(text);
  const key = s => s.replace(/\s+/g, " ").trim().toLowerCase();
  const have = new Map(parseDefects(text).map(d => [key(d.text), d]));
  const fresh = [], lines = text.split(/\r?\n/);
  let trimmed = false;
  for (const d of list) {
    const k = key(d.text), stuck = d.run && have.get(key(d.run));
    if (!k || have.has(k)) continue;
    if (stuck && stuck.at !== undefined) {
      const extra = d.run.slice(d.text.length).replace(/\s+/g, " "), at = lines[stuck.at].lastIndexOf(extra);
      if (at > 0) { lines[stuck.at] = lines[stuck.at].slice(0, at) + lines[stuck.at].slice(at + extra.length); trimmed = true; }
      have.set(k, stuck);
      continue;
    }
    have.set(k, {});
    fresh.push(lineFor(d.state || "open", d.text.replace(/\s+/g, " ").trim()));
  }
  if (trimmed) text = lines.join(eolOf(text));
  const body = text.replace(/\s+$/, "");
  return { text: fresh.length ? (body ? body + eol : "") + fresh.join(eol) + eol : text, added: fresh.length, already: list.length - fresh.length };
}

// A pasted list, in whatever shape it came: each bullet or number is one defect. With none at all, each line is one.
// Returns { items: [{ text, state, run }], left, first }. left: the lines that belong to no bullet (headings, an
// introduction, closing remarks), so they can be shown and none is lost without a word. first: the number the list
// starts at, or 0 when it isn't numbered. run: the defect with the left-out lines straight after it stuck on the end,
// which is how it was saved before those were told apart.
const BULLET = /^\s*(?:[-*+•·‣◦▪–—]|(\d+)[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
export function parsePaste(text) {
  const lines = (text || "").split(/\r?\n/).map(raw => {
    const m = BULLET.exec(raw);
    return { raw, t: raw.trim(), m: m && m[3].trim() ? m : null };
  });
  const bulleted = lines.filter(l => l.m).length;
  if (!bulleted) return { items: lines.filter(l => l.t).map(l => ({ text: l.t, state: "open" })), left: [], first: 0 };
  const longest = Math.max(...lines.map(l => l.raw.trimEnd().length));
  const bulletNext = i => { while (++i < lines.length) if (lines[i].t) return !!lines[i].m; return false; };
  // Does line i carry on the line above it? Yes if it's set in, starts with a small letter, or was only broken
  // because the text is wrapped at a fixed width and its first word didn't fit above. A short line with no full stop
  // before the next bullet is a heading.
  const carriesOn = i => {
    const { raw, t } = lines[i], above = lines[i - 1].raw.trimEnd().length;
    if (/^\s/.test(raw) || /^\p{Ll}/u.test(t)) return true;
    if (t.length <= 60 && !/[.!?…]["”'’)]*$/.test(t) && bulletNext(i)) return false;
    return longest >= 50 && longest <= 100 && above + 1 + t.split(/\s/)[0].length > longest;
  };
  // Some lists give most bullets a line of explanation under them; then those lines are part of the bullets.
  const under = lines.filter((l, i) => i && l.t && !l.m && lines[i - 1].m && !carriesOn(i)).length;
  const explained = under >= 2 && under * 2 >= bulleted;
  const items = [], left = [];
  let last = null, open = false, touching = false, first = 0;   // open: the next line may carry on the last bullet
  lines.forEach(({ raw, t, m }, i) => {
    if (!t) { open = touching = false; return; }
    if (m) {
      const ticked = !!m[2] && m[2] !== " ", rest = m[3].trim();
      last = { text: rest.replace(KEPT, ""), state: !ticked ? "open" : KEPT.test(rest) ? "kept" : "fixed" };
      if (!items.length) first = Number(m[1]) || 0;
      items.push(last);
      open = touching = true;
    } else if (open ? explained || carriesOn(i) : last && !touching && /^(?:\t| {2,})/.test(raw)) {
      last.text += " " + t;                 // the second kind is a paragraph set in under its bullet, after a blank line
      open = touching = true;
    } else {
      left.push(t);
      if (touching) last.run = (last.run || last.text) + " " + t;
      else last = null;
      open = false;
    }
  });
  return { items, left, first };
}

// ---------- finding the quoted passage in the chapter ----------
// The wording in quotes in a defect: [{ from, to, phrase }], where from and to are places in the defect's text
// (quote marks included). Straight or curly quotes, in any mix.
export function quotesIn(text) {
  const out = [], re = /["“]([^"“”]{2,300}?)["”]/g;
  let m;
  while ((m = re.exec(text))) out.push({ from: m.index, to: m.index + m[0].length, phrase: m[1] });
  return out;
}

// Text made plain for comparing: curly quotes straight, "…" as three dots, any run of blank space as one space.
// bare also drops * and _ (markdown's italic and bold marks). map[i] is where character i came from.
export function plain(s, bare) {
  let out = "";
  const map = [];
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (c === "“" || c === "”") c = '"';
    else if (c === "‘" || c === "’") c = "'";
    else if (c === "…") c = "...";
    else if (c === " ") c = " ";
    if (bare && (c === "*" || c === "_")) continue;
    if (/\s/.test(c)) { if (out && out[out.length - 1] !== " ") { out += " "; map.push(i); } continue; }
    for (const ch of c) { out += ch; map.push(i); }
  }
  return { out, map, low: null };
}
// Gets a chapter's text ready for locate (do this once, then look up as many phrases as you like).
export function prepare(doc) { return { doc, kept: plain(doc, false), bare: plain(doc, true) }; }

// Where a quoted phrase is in the chapter: { from, to }, or null if it isn't there.
// Forgiving about curly or straight quotes, spacing, capitals, italics marks, a "…" where the quote was cut
// short, and a full stop or comma at the end. It has to match whole words.
export function locate(hay, phrase) {
  const pieces = (bare) => {
    let n = plain(phrase, bare).out.trim();
    // "…" in a quote means words were left out there: look for the longest stretch between them.
    const parts = n.split(/\.{3,}/).map(s => s.trim()).filter(Boolean);
    n = parts.sort((a, b) => b.length - a.length)[0] || "";
    return [n, n.replace(/[.,;:!?]+$/, "")].filter((s, i, a) => s.length >= 2 && a.indexOf(s) === i);
  };
  // Whole words only: "on his chest" is not found inside "on his chests".
  const word = c => !!c && /[\p{L}\p{N}]/u.test(c);
  const whole = (t, i, n) => !(word(n[0]) && word(t[i - 1])) && !(word(n[n.length - 1]) && word(t[i + n.length]));
  const first = (t, n) => { for (let i = t.indexOf(n); i >= 0; i = t.indexOf(n, i + 1)) if (whole(t, i, n)) return i; return -1; };
  const find = (h, n) => {
    let i = first(h.out, n);
    if (i < 0) { h.low ||= h.out.toLowerCase(); i = first(h.low, n.toLowerCase()); }
    return i < 0 ? null : { from: h.map[i], to: h.map[i + n.length - 1] + 1 };
  };
  for (const n of pieces(false)) { const r = find(hay.kept, n); if (r) return r; }
  for (const n of pieces(true)) { const r = find(hay.bare, n); if (r) return r; }
  return null;
}

// ---------- when the wording isn't found as quoted: the closest place ----------
// Some defects quote nothing ("The baker should count the loaves only once."), and some quote wording
// that has since been changed. For those, the closest place is the sentence that shares the most telling
// words with the defect: words that are rare in the chapter count for more than common ones, and two of them
// side by side count extra. Small words (the, and, she…) don't count at all.
export const SMALL = new Set(("a an and are as at be been but by can could did do does for from had has have he her hers him his " +
  "i if in into is it its me my no not now of on onto or our out she should so than that the their them then there these they " +
  "this those to too up upon us was we were what when where which while who will with would you your read reads should be " +
  "one some just also still very more here said says word words line sentence passage text chapter " +
  "go goes went gone get gets got after before over off down back again first next last now any all each other").split(" "));
const stem = w => {
  w = w.replace(/['’]s$/, "").replace(/['’]/g, "");
  if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
  if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
  if (w.length > 4 && /es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
  return w;
};
export const wordsOf = s => (s.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || []).filter(w => w.length > 1 && !SMALL.has(w)).map(stem);

// The chapter's sentences, as places in its text: [{ from, to, words }]. Kept on the prepared chapter.
export function sentences(hay) {
  if (hay.sentences) return hay.sentences;
  const doc = hay.doc, out = [], re = /[^.!?\n]+(?:[.!?]+["”’)*_]*|\n|$)/g;
  let m;
  while ((m = re.exec(doc))) {
    if (!m[0]) { re.lastIndex++; continue; }
    let from = m.index, to = m.index + m[0].length;
    while (from < to && /\s/.test(doc[from])) from++;
    while (to > from && /\s/.test(doc[to - 1])) to--;
    const words = wordsOf(doc.slice(from, to));
    if (words.length) out.push({ from, to, words });
  }
  const df = new Map();
  for (const s of out) for (const w of new Set(s.words)) df.set(w, (df.get(w) || 0) + 1);
  hay.weight = w => (df.has(w) ? Math.log((out.length + 1) / df.get(w)) : 0);
  return (hay.sentences = out);
}

// The sentence in the chapter closest to what a defect says: { from, to, score, share }, or null when the defect
// doesn't match any one place well enough (a note about the whole chapter, say). Quoted wording, if any, is what's looked for; the rest of the
// defect only if the quotes give nothing to go on.
export function closest(hay, text) {
  const qs = quotesIn(text || "").map(q => q.phrase).join(" … ");
  const tries = qs ? [qs, text] : [text];
  const list = sentences(hay);
  for (const t of tries) {
    const want = wordsOf(t);
    if (!want.length) continue;
    const set = new Set(want), pairs = new Set();
    for (let i = 1; i < want.length; i++) pairs.add(want[i - 1] + " " + want[i]);
    // A defect may sum up a few sentences, so up to three in a row are tried together; a word counts once.
    // The fewest sentences that score the most win.
    let best = null;
    for (let i = 0; i < list.length; i++) {
      const seen = new Set();
      let score = 0, last = -1;
      for (let k = i; k < Math.min(i + 3, list.length) && list[k].from - list[i].from < 700; k++) {
        const s = list[k];
        let mine = 0;
        for (const w of new Set(s.words)) if (set.has(w) && !seen.has(w)) { seen.add(w); mine += hay.weight(w); }
        for (let j = 1; j < s.words.length; j++) if (pairs.has(s.words[j - 1] + " " + s.words[j])) mine += 1;
        if (k === i && !mine) break;
        if (!mine) continue;
        score += mine; last = k;
        if (!best || score > best.score + 1e-9) best = { from: list[i].from, to: list[last].to, score };
      }
    }
    // How much of what the defect says was found: each of its telling words counts by its weight (a word the
    // chapter doesn't have at all counts as the rarest). A note about the whole chapter finds little of itself.
    if (best) {
      const top = Math.log(list.length + 1);
      let all = 0;
      for (const w of set) all += hay.weight(w) || top;
      best.share = best.score / (all + pairs.size * 0.5);
    }
    // A weak match is no match: the defect is likely about the whole chapter, so it has no one place.
    if (best && best.score >= 2 && (best.share >= 0.3 || (best.share >= 0.2 && best.score >= 7))) return best;
  }
  return null;
}

// ---------- a place set by hand ----------
// When the author shows a defect its place, a short stretch of the chapter's wording is kept at the end of the
// defect's line as a note Typora and Obsidian don't show:  <!-- at: the wording -->
const AT = /[ \t]*<!--[ \t]*at:[ \t]*([\s\S]*?)[ \t]*-->/i;
// A defect marked as being about the whole chapter keeps "whole chapter" there instead, and is never placed.
export const WHOLE = "whole chapter";
export const anchorOf = text => { const m = AT.exec(text || ""); return m ? m[1].replace(/\s+/g, " ").trim() : ""; };
export const withoutAnchor = text => (text || "").replace(AT, "");
// Wording fit to keep as a place: on one line, without "--" (which would end the note), at most about 15 words.
export function anchorWording(s) {
  let w = String(s || "").replace(/\s+/g, " ").replace(/-{2,}/g, "—").trim();
  if (w.length > 120) w = w.slice(0, 120).replace(/\s+\S*$/, "");
  return w;
}
// The list's text with defect number i's place set to wording (or taken away, when wording is empty).
export function setAnchor(text, i, wording) {
  const it = parseDefects(text)[i];
  if (!it) return text;
  const lines = text.split(/\r?\n/);
  for (let k = it.at; k < it.at + it.n; k++) lines[k] = lines[k].replace(AT, "");
  const w = anchorWording(wording), last = it.at + it.n - 1;
  if (w) lines[last] = lines[last].replace(/\s+$/, "") + ` <!-- at: ${w} -->`;
  return lines.join(eolOf(text));
}

// ---------- taking a defect off, and putting it back exactly as it was ----------
// What a defect is known by, whatever its place, its spacing or its capitals.
export const keyOf = text => withoutAnchor(text).replace(/\s+/g, " ").trim().toLowerCase();
// Defect number i's own lines in the file.
export function linesOf(text, i) {
  const it = parseDefects(text)[i];
  return it ? text.split(/\r?\n/).slice(it.at, it.at + it.n) : [];
}
// The list's text with lines put in as defect number i (at the end, if the list is shorter now).
export function insertDefect(text, i, lines) {
  const eol = eolOf(text), items = parseDefects(text), all = text.split(/\r?\n/);
  const last = items[items.length - 1], at = items[i] ? items[i].at : last ? last.at + last.n : 0;
  all.splice(at, 0, ...lines);
  const out = all.join(eol);
  return out.endsWith("\n") ? out : out + eol;
}
// The list's text with defect number i's lines replaced.
export function replaceDefect(text, i, lines) {
  const it = parseDefects(text)[i], all = text.split(/\r?\n/);
  if (!it) return text;
  all.splice(it.at, it.n, ...lines);
  return all.join(eolOf(text));
}
// The list's text with defect number i saying something shorter; its tick and its place are kept.
export function rewordDefect(text, i, words) {
  const it = parseDefects(text)[i];
  if (!it) return text;
  const m = ITEM.exec(text.split(/\r?\n/)[it.at]);
  return replaceDefect(text, i, [lineFor(it.state, words, m[1], m[2], m[3]) + (it.anchor ? ` <!-- at: ${it.anchor} -->` : "")]);
}
