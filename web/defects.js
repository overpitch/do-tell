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

// The defects in a list's text, in order: { at, n, state, text }. at and n say which lines hold it.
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
// The list's text with more defects at the end. list: [{ text, state }]. Ones already in the list are left out.
// Returns { text, added, already }.
export function addDefects(text, list, eol) {
  text = text || "";
  eol = eol || eolOf(text);
  const key = s => s.replace(/\s+/g, " ").trim().toLowerCase();
  const have = new Set(parseDefects(text).map(d => key(d.text)));
  const fresh = [];
  for (const d of list) { const k = key(d.text); if (!k || have.has(k)) continue; have.add(k); fresh.push(lineFor(d.state || "open", d.text.replace(/\s+/g, " ").trim())); }
  const body = text.replace(/\s+$/, "");
  return { text: fresh.length ? (body ? body + eol : "") + fresh.join(eol) + eol : text, added: fresh.length, already: list.length - fresh.length };
}

// A pasted list, in whatever shape it came: each bullet is one defect. With no bullets at all, each line is one.
// Returns { items: [{ text, state }], skipped }: skipped counts the lines that were not part of any bullet.
const BULLET = /^\s*(?:[-*+•·‣◦▪–—]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
export function parsePaste(text) {
  const lines = (text || "").split(/\r?\n/), bulleted = lines.some(l => BULLET.test(l) && BULLET.exec(l)[2].trim());
  const items = [];
  let cur = null, skipped = 0;
  for (const line of lines) {
    const t = line.trim(), m = BULLET.exec(line);
    if (!t) { cur = null; continue; }
    if (m && m[2].trim()) {
      const ticked = !!m[1] && m[1] !== " ", rest = m[2].trim();
      cur = { text: rest.replace(KEPT, ""), state: !ticked ? "open" : KEPT.test(rest) ? "kept" : "fixed" };
      items.push(cur);
    } else if (!bulleted) items.push({ text: t, state: "open" });
    else if (cur) cur.text += " " + t;
    else skipped++;
  }
  return { items, skipped };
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
function plain(s, bare) {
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
