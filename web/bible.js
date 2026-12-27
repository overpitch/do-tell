// The pure part of the wiki: no editor, page or files here, so it can be tested alone.
//
// The whole wiki is one plain text file, "Wiki.md", in the book's folder, which reads as
// ordinary notes in Typora: a part for each kind of page, and a heading for each page.
//   # Wiki
//
//   ## Characters
//
//   ### Mara Voss
//
//   - Also called: Mara
//   - Also called: Captain Voss
//   - Born: 1910
//   - Died: 1944
//   - Moves through time: yes
//   - Known: Hair: red, going gray        (what you know about her, in your words)
//   - Found: Hair: “her red braid”, in Fog  (what a chapter says, word for word)
//   - Also in: Harbor                     (a chapter without the name in it, added by hand)
//   - To check: “her red braid” in Fog, but “her black hair” in Harbor
//   - Not a problem: died in 1944, but in Harbor (1950)
//   - Not needed: Hair: “a loose hair”, in Fog   (a quote you took off, so it isn't added again)
//
//   Anything written about her.
//
//   ## Chapter years
//
//   - Harbor: 1950
//
//   ## Not names
//
//   - Tuesday Club
//
//   ## Not the same
//
//   - Mara Voss / Maria Voss            (two names that look alike but aren't to be merged)
//
//   ## Skipped
//
//   - “a tall ship”, in Fog             (suggested from a chapter, and skipped: see harvest.js)
// Chapters go by their name without its number, so moving them never makes it wrong.
// Only the lines that change are rewritten. Anything else typed in the file is left alone.

import { titleOf } from "./chapters.js";
import { headingFor, chapterOf } from "./todo.js";

export const KINDS = [["character", "Characters"], ["group", "Groups"], ["place", "Places"], ["event", "Events"], ["thing", "Things"]];
const YEARS = "Chapter years", NOT_NAMES = "Not names", NOT_SAME = "Not the same", SKIPPED = "Skipped";
const SKIP = /^“(.+)”, in (.+)$/;
const FACTS = ["Also called", "When", "Born", "Died", "Moves through time", "Known", "Found", "Also in", "To check", "Not a problem", "Not needed"];
// The facts every character's page has a place for. Any other can be added by name.
export const USUAL = ["Age", "Build", "Looks", "Eyes", "Work", "Family"];
const FOUND = /^([^:“”]+): “(.+)”, in (.+)$/;
const foundLine = f => `${f.label}: “${f.quote}”, in ${f.chapter}`;
const FACT = new RegExp(`^[-*+][ \\t]+(${FACTS.join("|")}):[ \\t]*(.*?)[ \\t]*$`, "i");
const BULLET = /^[-*+][ \t]+(.*?)[ \t]*$/;
const HEAD = /^(#{1,3})[ \t]+(.*?)[ \t]*$/;
const low = s => s.toLowerCase();
const eolOf = t => (t.includes("\r\n") ? "\r\n" : "\n");
const linesOf = t => (t || "").split(/\r?\n/);
const tidy = s => String(s).replace(/\s+/g, " ").trim();
// Groups were called Organizations at first, and the wiki the Story Bible: files from then still read right.
const kindOf = part => { const k = KINDS.find(k => low(k[1]) === low(part) || (k[0] === "group" && low(part) === "organizations")); return k ? k[0] : null; };

// What's written about someone can hold anything, so a line that would read as a heading or a fact gets a \ in
// front of it in the file, which is how markdown says "just text". It's taken off again on the way back.
const guard = (line, first) => (/^\\*#{1,3}[ \t]/.test(line) || (first && FACT.test(line.replace(/^\\+/, ""))) ? "\\" + line : line);
const unguard = line => (/^\\+(#{1,3}[ \t]|[-*+][ \t])/.test(line) ? line.slice(1) : line);

// { pages, years: Map(chapter title -> year as typed), notNames: [..], notSame: [[name, name], ..], skipped: [{ quote, chapter }], parts }
// Each page: { name, kind, also, when, born, died, travels, known: [{ label, value }],
// found and unneeded: [{ label, quote, chapter }], toCheck, alsoIn, fine, about, at, end, facts: [{ at, key, value }], aboutAt }.
export function parseBible(text) {
  const lines = linesOf(text), parts = [], pages = [], years = new Map(), notNames = [], notSame = [], skipped = [];
  let part = null, page = null;
  const endPage = at => { if (page) { page.end = at; page = null; } }, endPart = at => { endPage(at); if (part) part.end = at; };
  lines.forEach((line, at) => {
    const h = HEAD.exec(line);
    if (h && h[1].length < 3) { endPart(at); part = null; if (h[1].length === 2) parts.push(part = { name: h[2], kind: kindOf(h[2]), at, end: lines.length }); return; }
    if (h && part && part.kind && h[2]) { endPage(at); pages.push(page = { name: h[2], kind: part.kind, at, end: lines.length }); return; }
    const b = part && BULLET.exec(line);
    if (!b) return;
    if (low(part.name) === low(YEARS)) { const m = /^(.*):[ \t]*(.*)$/.exec(b[1]); if (m && m[2]) years.set(m[1].trim(), m[2]); }
    else if (low(part.name) === low(NOT_NAMES)) notNames.push(b[1]);
    else if (low(part.name) === low(NOT_SAME)) { const two = b[1].split(" / "); if (two.length === 2) notSame.push(two.map(tidy)); }
    else if (low(part.name) === low(SKIPPED)) { const m = SKIP.exec(b[1]); if (m) skipped.push({ quote: m[1], chapter: m[2] }); }
  });
  for (const p of pages) {
    Object.assign(p, { also: [], when: "", born: "", died: "", travels: false, known: [], found: [], unneeded: [], toCheck: [], alsoIn: [], fine: [], facts: [], about: "" });
    let k = p.at + 1;
    while (k < p.end && !lines[k].trim()) k++;
    for (let m; k < p.end && (m = FACT.exec(lines[k])); k++) {
      const key = FACTS.find(f => low(f) === low(m[1])), value = m[2], f = FOUND.exec(value);
      if ((key === "Found" || key === "Not needed") && !f) break;   // not one of these after all, so it's part of About
      p.facts.push({ at: k, key, value });
      if (!value) continue;
      if (key === "Also called") p.also.push(value);
      if (key === "When") p.when = value;
      if (key === "Born") p.born = value;
      if (key === "Died") p.died = value;
      if (key === "Moves through time") p.travels = /^(yes|true)$/i.test(value);
      if (key === "Known") {
        const [, label, v] = /^([^:]+):[ \t]*(.*)$/.exec(value) || [0, "Other", value], had = p.known.find(k => low(k.label) === low(tidy(label)));
        if (had) had.value = [had.value, v].filter(Boolean).join("; "); else p.known.push({ label: tidy(label), value: v });
      }
      if (f && key === "Found") p.found.push({ label: tidy(f[1]), quote: f[2], chapter: f[3] });
      if (f && key === "Not needed") p.unneeded.push({ label: tidy(f[1]), quote: f[2], chapter: f[3] });
      if (key === "To check") p.toCheck.push(value);
      if (key === "Also in") p.alsoIn.push(value);
      if (key === "Not a problem") p.fine.push(value);
    }
    let a = k, z = p.end;
    while (a < z && !lines[a].trim()) a++;
    while (z > a && !lines[z - 1].trim()) z--;
    p.aboutAt = [a, z];
    p.about = lines.slice(a, z).map(unguard).join("\n");
  }
  return { pages, years, notNames, notSame, skipped, parts, lines };
}
// A file from before those names changed, with today's headings. Nothing else in it is touched.
export function upgrade(text) {
  let part = false;   // only the title above the first part is the wiki's own
  return text.split("\n").map(line => {
    const h = HEAD.exec(line.replace(/\r$/, "")), cr = line.endsWith("\r") ? "\r" : "";
    if (!h) return line;
    if (h[1] === "##") { part = true; if (low(h[2]) === "organizations") return "## Groups" + cr; }
    if (h[1] === "#" && !part && h[2] === "Story Bible") return "# Wiki" + cr;
    return line;
  }).join("\n");
}
export const findPage = (b, name) => b.pages.find(p => low(p.name) === low(name));
// The page that has this name, as its title or as another name for it.
export const pageNamed = (b, name) => b.pages.find(p => [p.name, ...p.also].some(n => low(n) === low(tidy(name))));

const finish = (lines, eol) => lines.join(eol).replace(/\s+$/, "") + eol;

// Adds lines at the end of a part ("## …"), making the part if it's new. Parts are kept in their usual order.
function addToPart(text, name, add, list) {
  const eol = eolOf(text || "");
  if (!(text || "").trim()) text = "# Wiki" + eol;
  const lines = linesOf(text.replace(/\s+$/, "")), b = parseBible(lines.join("\n")), part = b.parts.find(p => low(p.name) === low(name) || (p.kind && p.kind === kindOf(name)));
  if (part) {
    let k = part.end;
    while (k > part.at + 1 && !lines[k - 1].trim()) k--;
    const joined = list && BULLET.test(lines[k - 1]);
    lines.splice(k, part.end - k, ...(joined ? [] : [""]), ...add, ...(part.end < lines.length ? [""] : []));
  } else {
    const order = [...KINDS.map(k => k[1]), YEARS, NOT_NAMES, NOT_SAME, SKIPPED].map(low), mine = order.indexOf(low(name));
    const next = b.parts.find(p => order.indexOf(low(p.name)) > mine);
    if (next) lines.splice(next.at, 0, "## " + name, "", ...add, "");
    else lines.push("", "## " + name, "", ...add);
  }
  return finish(lines, eol);
}
// Takes out lines from .. to-1, and any blank lines they leave doubled up.
function cut(text, from, to) {
  const eol = eolOf(text), lines = linesOf(text);
  lines.splice(from, to - from);
  while (from > 0 && from < lines.length && !lines[from].trim() && !lines[from - 1].trim()) lines.splice(from, 1);
  return finish(lines, eol);
}

// Pages from A to Z by the name shown, for every list of them. José goes with Jose, and "Dock 9" before "Dock 10".
// The file keeps the order it has.
const AZ = new Intl.Collator("en", { numeric: true });
export const byName = pages => [...pages].sort((x, y) => AZ.compare(x.name, y.name));
export function addPage(text, kind, name, also = []) {
  name = tidy(name);
  if (!name || pageNamed(parseBible(text), name)) return text;
  const part = KINDS.find(k => k[0] === kind)[1];
  return addToPart(text, part, ["### " + name, ...(also.length ? ["", ...also.map(a => "- Also called: " + tidy(a))] : [])]);
}
export function removePage(text, name) {
  const p = findPage(parseBible(text), name);
  return p ? cut(text, p.at, p.end) : text;
}
export function renamePage(text, name, to) {
  const b = parseBible(text), p = findPage(b, name), other = pageNamed(b, to);
  to = tidy(to);
  if (!p || !to || (other && other !== p)) return text;
  const lines = linesOf(text);
  lines[p.at] = "### " + to;
  text = lines.join(eolOf(text));
  // A name that was one of its other names isn't listed twice.
  return setFacts(text, to, "Also called", p.also.filter(a => low(a) !== low(to)));
}
export function setKind(text, name, kind) {
  const b = parseBible(text), p = findPage(b, name);
  if (!p || p.kind === kind) return text;
  const block = b.lines.slice(p.at, p.end);
  while (block.length && !block[block.length - 1].trim()) block.pop();
  return addToPart(cut(text, p.at, p.end), KINDS.find(k => k[0] === kind)[1], block);
}
// Sets every line of one fact: Born and Died have one value or none, the others can have several.
export function setFacts(text, name, key, values) {
  const p = findPage(parseBible(text), name);
  if (!p) return text;
  values = values.map(tidy).filter(Boolean);
  const mine = p.facts.filter(f => f.key === key);
  if (mine.map(f => f.value).join("\n") === values.join("\n")) return text;
  const lines = linesOf(text), others = p.facts.filter(f => f.key !== key).map(f => ({ key: f.key, line: lines[f.at] }));
  const after = others.findIndex(o => FACTS.indexOf(o.key) > FACTS.indexOf(key)), at = after < 0 ? others.length : after;
  const facts = others.map(o => o.line);
  facts.splice(at, 0, ...values.map(v => `- ${key}: ${v}`));
  const about = lines.slice(...p.aboutAt), block = [lines[p.at], "", ...facts, ...(facts.length && about.length ? [""] : []), ...about];
  while (!block[block.length - 1].trim()) block.pop();
  lines.splice(p.at, p.end - p.at, ...block, ...(p.end < lines.length ? [""] : []));
  return finish(lines, eolOf(text));
}
// What you know: one line for each fact, by its label. An empty one goes, unless you added it by name: that waits
// to be filled in until dropKnown takes it off.
const usual = label => USUAL.findIndex(u => low(u) === low(label));
const putKnown = (text, p, known) => setFacts(text, p.name, "Known", known.map(k => `${k.label}: ${tidy(k.value)}`));
export function setKnown(text, name, label, value) {
  const p = findPage(parseBible(text), name);
  label = tidy(tidy(label).replace(/[:“”]/g, " "));
  if (!p || !label) return text;
  const known = p.known.map(k => ({ ...k })), had = known.find(k => low(k.label) === low(label));
  if (had) had.value = value; else known.push({ label, value });
  const place = k => (usual(k.label) < 0 ? USUAL.length : usual(k.label));
  return putKnown(text, p, known.filter(k => tidy(k.value) || usual(k.label) < 0).sort((a, b) => place(a) - place(b)));
}
export function dropKnown(text, name, label) {
  const p = findPage(parseBible(text), name);
  return p ? putKnown(text, p, p.known.filter(k => low(k.label) !== low(label))) : text;
}
// Takes a quote off a page, and keeps it from being added again.
export function dropFound(text, name, f) {
  const p = findPage(parseBible(text), name);
  if (!p) return text;
  text = setFacts(text, name, "Found", p.found.map(foundLine).filter(l => l !== foundLine(f)));
  return setFacts(text, name, "Not needed", [...p.unneeded.map(foundLine), foundLine(f)]);
}
// Where a quote is in a chapter, as { from, to }, or null. Line breaks, italics and the shape of quote marks don't count.
export function findQuote(text, quote) {
  const any = "\\**", rx = [...tidy(quote.replace(/\*/g, ""))].map(c => /[\p{L}\p{N}]/u.test(c) ? c : any + (c === " " ? "\\s+" : /['’‘]/.test(c) ? "['’‘]" : /["“”]/.test(c) ? "[\"“”]" :
    c.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")) + any).join("").replace(/^\\\*\*|\\\*\*$/g, "");
  const m = rx && new RegExp(`(?<![${letter}])${rx}(?![${letter}])`, "u").exec(text);
  return m ? { from: m.index, to: m.index + m[0].length } : null;
}
const quotesIn = s => [...s.matchAll(/“([^“”]+)”/g)].map(m => m[1]);
// Adds what was read in the chapters to the pages. items: [{ page, label, quote, chapter }] or [{ page, check }], where
// check says in a sentence what doesn't agree. chapters: [{ title, text }]. A quote that isn't in its chapter word for
// word is left out, and so is one that's there already or was taken off. Nothing you wrote is touched.
// Quotes filed before that have since been edited out of their chapter are cleared away first.
// Returns { text, added: [item], left: [{ item, why }], gone: how many were cleared }.
export function addFound(text, items, chapters) {
  let gone = 0;
  for (const p of parseBible(text).pages) {
    const found = p.found.filter(f => chapters.some(c => low(c.title) === low(f.chapter) && findQuote(c.text, f.quote)));
    const check = p.toCheck.filter(t => quotesIn(t).every(q => chapters.some(c => findQuote(c.text, q))));
    gone += p.found.length - found.length + p.toCheck.length - check.length;
    text = setFacts(setFacts(text, p.name, "Found", found.map(foundLine)), p.name, "To check", check);
  }
  const added = [], left = [], key = f => low(f.chapter + "\t" + f.quote.replace(/[*'’‘"“”]/g, ""));
  for (const item of items) {
    const no = why => left.push({ item, why }), p = pageNamed(parseBible(text), item.page || "");
    if (!p) { no("no page has this name"); continue; }
    if (item.check) {
      const say = tidy(item.check);
      if (!quotesIn(say).length || !quotesIn(say).every(q => chapters.some(c => findQuote(c.text, q)))) no("a passage it quotes isn't in the chapters");
      else if ([...p.toCheck, ...p.fine].some(t => low(t) === low(say))) no("already there");
      else { text = setFacts(text, p.name, "To check", [...p.toCheck, say]); added.push(item); }
      continue;
    }
    const c = chapters.find(c => low(c.title) === low(item.chapter || "")), label = tidy((item.label || "").replace(/[:“”]/g, " "));
    const f = c && { label: USUAL[usual(label)] || label, quote: tidy((item.quote || "").replace(/\*/g, "")), chapter: c.title };
    if (!c) no("no chapter has this name");
    else if (!f.label || !f.quote || !findQuote(c.text, f.quote)) no("not in the chapter word for word");
    else if (p.found.some(o => key(o) === key(f))) no("already there");
    else if (p.unneeded.some(o => key(o) === key(f))) no("you took it off");
    else { text = setFacts(text, p.name, "Found", [...p.found, f].map(foundLine)); added.push(item); }
  }
  return { text, added, left, gone };
}
export function setAbout(text, name, about) {
  const p = findPage(parseBible(text), name);
  if (!p) return text;
  const words = linesOf(about.replace(/^(?:[ \t]*\r?\n)+|\s+$/g, ""));
  if (words.join("\n") === p.about) return text;
  const lines = linesOf(text), facts = p.facts.map(f => lines[f.at]);
  const add = words.join("").trim() ? words.map((l, i) => guard(l, i === 0)) : [];
  const block = [lines[p.at], ...(facts.length ? ["", ...facts] : []), ...(add.length ? ["", ...add] : [])];
  lines.splice(p.at, p.end - p.at, ...block, ...(p.end < lines.length ? [""] : []));
  return finish(lines, eolOf(text));
}
export function addNotName(text, name) {
  return parseBible(text).notNames.some(n => n === name) ? text : addToPart(text, NOT_NAMES, ["- " + tidy(name)], true);
}
// A suggestion that isn't wanted, so it isn't made again.
export function skipQuote(text, quote, chapter) {
  return parseBible(text).skipped.some(s => s.quote === tidy(quote) && low(s.chapter) === low(chapter)) ? text : addToPart(text, SKIPPED, [`- “${tidy(quote)}”, in ${chapter}`], true);
}
const refused = (b, x, y) => b.notSame.some(t => (low(t[0]) === low(x) && low(t[1]) === low(y)) || (low(t[0]) === low(y) && low(t[1]) === low(x)));
export function addNotSame(text, x, y) {
  return refused(parseBible(text), x, y) ? text : addToPart(text, NOT_SAME, [`- ${tidy(x)} / ${tidy(y)}`], true);
}
// Two pages made into one, called `keep`. Everything on both is kept: names, chapters and what's written. Where
// both have a date and they differ, the page keeps its own and the other's is written at the end of About.
export function mergePages(text, keep, drop) {
  const b = parseBible(text), k = findPage(b, keep), d = findPage(b, drop);
  if (!k || !d || k === d) return text;
  const union = (...all) => { const had = new Set(); return all.filter(v => !had.has(low(v)) && had.add(low(v))); };
  const notes = [];
  let t = removePage(text, d.name);
  t = setFacts(t, k.name, "Also called", union(k.name, ...k.also, d.name, ...d.also).slice(1));
  for (const [key, mine, other] of [["When", k.when, d.when], ["Born", k.born, d.born], ["Died", k.died, d.died]]) {
    if (!mine && other) t = setFacts(t, k.name, key, [other]);
    if (mine && other && low(mine) !== low(other)) notes.push(`${key}: ${other} (from the page for ${d.name})`);
  }
  if (d.travels && !k.travels) t = setFacts(t, k.name, "Moves through time", ["yes"]);
  let known = k.known;
  for (const o of d.known) {
    const mine = known.find(m => low(m.label) === low(o.label));
    if (!mine || !mine.value) known = [...known.filter(m => m !== mine), o];
    else if (o.value && low(o.value) !== low(mine.value)) notes.push(`${o.label}: ${o.value} (from the page for ${d.name})`);
  }
  for (const o of known) t = setKnown(t, k.name, o.label, o.value);
  for (const [key, all] of [["Found", [...k.found, ...d.found].map(foundLine)], ["To check", [...k.toCheck, ...d.toCheck]], ["Not needed", [...k.unneeded, ...d.unneeded].map(foundLine)]]) t = setFacts(t, k.name, key, union(...all));
  t = setFacts(t, k.name, "Also in", union(...k.alsoIn, ...d.alsoIn));
  t = setFacts(t, k.name, "Not a problem", union(...k.fine, ...d.fine));
  return setAbout(t, k.name, [k.about, d.about === k.about ? "" : d.about, notes.join("\n")].filter(Boolean).join("\n\n"));
}

// ---------- names that look alike ----------
const fold = s => low(tidy(s).normalize("NFD").replace(/\p{M}/gu, "")).replace(/['’]s?(?![\p{L}])|[^\p{L}\p{N}]+/gu, " ").replace(/^ *the /, "").trim();
// One letter added, left out or changed.
function oneOff(a, b) {
  if (a.length > b.length) [a, b] = [b, a];
  if (b.length - a.length > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(a.length === b.length ? i + 1 : i) === b.slice(i + 1);
}
// How alike two names are: 1 for the same but for accents, capitals or marks, 2 for likely, 0 for not.
export function alike(x, y, person) {
  const plain = s => { const w = fold(s).split(" "); const k = person ? w.filter(v => !TITLE.test(v)) : w; return k.length ? k : w; };
  if (fold(x) === fold(y)) return 1;
  let a = plain(x), b = plain(y);
  if (a.join(" ") === b.join(" ")) return 1;
  if (a.length > b.length) [a, b] = [b, a];
  // "Mara" and "Mara Voss", or "Seventh Watch" and "Seventh Watch Company".
  if (a.length < b.length) return (person || a.length > 1) && a.every(w => b.includes(w)) ? 2 : sameLast(a, b, person);
  const off = a.map((w, i) => i).filter(i => a[i] !== b[i]);
  if (off.length === 1 && Math.min(a[off[0]].length, b[off[0]].length) > 4 && !/\d/.test(a[off[0]] + b[off[0]]) && oneOff(a[off[0]], b[off[0]])) return 2;
  return sameLast(a, b, person);
}
// "Ray Sorley", "R. Sorley" and "Raymond Sorley".
function sameLast(a, b, person) {
  if (!person || a.length < 2 || a[a.length - 1] !== b[b.length - 1]) return 0;
  const [f, g] = [a[0], b[0]];
  return f.startsWith(g) || g.startsWith(f) || f.slice(0, 4) === g.slice(0, 4) ? 2 : 0;
}
const likeness = (name, p, person) => Math.min(...[p.name, ...p.also].map((n, i) => { const r = alike(name, n, person); return r === 1 || (r && (!i || n.includes(" "))) ? r : 9; }));
// Pairs of pages that may be about the same one, the surest first: [[page, page], ..].
export function similarPages(b) {
  const out = [];
  b.pages.forEach((p, i) => b.pages.slice(i + 1).forEach(q => {
    if (low(p.name) === low(q.name) || refused(b, p.name, q.name)) return;
    const r = Math.min(likeness(p.name, q, p.kind === "character"), likeness(q.name, p, p.kind === "character"));
    if (r === 1 || (r === 2 && p.kind === q.kind)) out.push([p, q, r]);
  }));
  return out.sort((x, y) => x[2] - y[2]).map(o => o.slice(0, 2));
}
// The page that a new name looks like, or null.
export function similarTo(b, name) {
  let best = null, least = 9;
  for (const p of b.pages) { const r = refused(b, name, p.name) ? 9 : likeness(name, p, p.kind === "character"); if (r < least) { least = r; best = p; } }
  return best;
}

// A chapter's year as set by hand; an empty one takes it off.
export function setYear(text, chapter, names, year) {
  const title = headingFor(chapter, names), eol = eolOf(text || ""), part = parseBible(text).parts.find(p => low(p.name) === low(YEARS));
  year = tidy(year);
  if (part) {
    const lines = linesOf(text);
    for (let k = part.at + 1; k < part.end; k++) {
      const b = BULLET.exec(lines[k]), m = b && /^(.*):[ \t]*(.*)$/.exec(b[1]);
      if (!m || chapterOf(m[1].trim(), names) !== chapter) continue;
      if (year) { lines[k] = `- ${title}: ${year}`; return lines.join(eol); }
      const only = !lines.slice(part.at + 1, part.end).some((l, i) => part.at + 1 + i !== k && l.trim());
      return only ? cut(text, part.at, part.end) : cut(text, k, k + 1);
    }
  }
  return year ? addToPart(text, YEARS, [`- ${title}: ${year}`], true) : text;
}

// After chapters are renamed: from and to are all their names before and after, in the same order.
export function renameChapters(text, from, to) {
  const b = parseBible(text), lines = b.lines.slice();
  let changed = false;
  const now = title => { const old = chapterOf(title, from), k = from.indexOf(old); return !old ? title : headingFor(to[k], to); };
  const put = (at, line) => { if (lines[at] !== line) { lines[at] = line; changed = true; } };
  // In a sentence, a chapter's name comes right after a quote: “her red braid” in Fog.
  const moved = new Map(from.map((f, i) => [headingFor(f, from), headingFor(to[i], to)]).filter(([x, y]) => x !== y));
  const said = moved.size && new RegExp(`(” in )(${[...moved.keys()].sort((x, y) => y.length - x.length).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?=[.,;]|$| (?:but|and)(?![${letter}]))`, "gu");
  for (const p of b.pages) for (const f of p.facts) {
    const q = (f.key === "Found" || f.key === "Not needed") && FOUND.exec(f.value);
    if (q) put(f.at, `- ${f.key}: ${foundLine({ label: q[1], quote: q[2], chapter: now(q[3]) })}`);
    if (said && (f.key === "To check" || f.key === "Not a problem")) put(f.at, lines[f.at].replace(said, (m, a, t) => a + moved.get(t)));
    if (f.key === "Also in") put(f.at, "- Also in: " + now(f.value));
    if (f.key === "Not a problem") { const m = FINE.exec(f.value); if (m) put(f.at, `- Not a problem: ${m[1]}${now(m[2])}${m[3]}`); }
  }
  const part = b.parts.find(p => low(p.name) === low(YEARS));
  if (part) for (let k = part.at + 1; k < part.end; k++) {
    const l = BULLET.exec(lines[k]), m = l && /^(.*):[ \t]*(.*)$/.exec(l[1]);
    if (m) put(k, `- ${now(m[1].trim())}: ${m[2]}`);
  }
  const skips = b.parts.find(p => low(p.name) === low(SKIPPED));
  if (skips) for (let k = skips.at + 1; k < skips.end; k++) {
    const l = BULLET.exec(lines[k]), m = l && SKIP.exec(l[1]);
    if (m) put(k, `- “${m[1]}”, in ${now(m[2])}`);
  }
  return changed ? lines.join(eolOf(text)) : text;
}

// ---------- names in the text ----------
const letter = "\\p{L}\\p{N}";
const formRx = f => tidy(f).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]").replace(/ /g, "\\s+");
// Titles, which go before a name without being part of it.
const TITLE = /^(?:mr|mrs|ms|miss|mx|dr|doctor|prof|professor|sir|dame|lord|lady|madam|father|mother|brother|sister|uncle|aunt|captain|capt|major|colonel|col|general|gen|lieutenant|lt|sergeant|sgt|corporal|private|admiral|commander|officer|detective|inspector|agent|director|president|senator|governor|judge|king|queen|prince|princess|saint|st|jr|sr|ii|iii|iv)$/i;
// The single words of a character's names: "Mara Voss" is also "Mara", and "Dr. Voss". Not one that's on a page
// in its own right, and one that two characters share is nobody's: Map(word -> page's name, or null when shared).
export function shortNames(pages) {
  const out = new Map(), whole = new Set(pages.flatMap(p => [p.name, ...p.also]).map(n => low(tidy(n).replace(/’/g, "'"))));
  for (const p of pages) if (p.kind === "character") for (const n of [p.name, ...p.also]) {
    const words = tidy(n).replace(/’/g, "'").split(/\s+/).map(w => w.replace(/^[^\p{L}]+|[^\p{L}\p{N}]+$/gu, ""));
    if (words.length > 1) for (const w of words) if (w.length > 1 && /^\p{Lu}/u.test(w) && !TITLE.test(w) && !NEVER.has(low(w)) && !whole.has(low(w))) out.set(w, out.has(w) && out.get(w) !== p.name ? null : p.name);
  }
  return out;
}
// Finds every page's names. Capitals count, so a man called Will isn't found in "he will", but a name in all
// capitals is found too, and so is a term written small ("optio") at the start of a sentence.
// The longest name wins: "Mara Voss" is one mention, not two.
export function nameFinder(pages) {
  const owner = new Map(), forms = [];
  const own = (form, p) => { const k = form.replace(/’/g, "'").replace(/\s+/g, " "); if (!owner.has(k)) { owner.set(k, p.name); forms.push(form); } };
  for (const p of pages) for (const raw of [p.name, ...p.also]) {
    const n = tidy(raw);
    if (!n) continue;
    own(n, p);
    if (n.length > 1) own(n.toUpperCase(), p);
    if (/^\p{Ll}/u.test(n)) own(n[0].toUpperCase() + n.slice(1), p);
  }
  if (!forms.length) return () => [];
  // One word of a longer name is looser, so it's left alone beside another capitalized word ("Marcus Bell" isn't
  // Marcus Voss), and at the start of a sentence if the text also has it as an ordinary word ("Will you come?").
  const short = new Map();
  for (const [w, page] of shortNames(pages)) if (page) for (const f of [w, w.toUpperCase()]) if (!owner.has(f)) { owner.set(f, page); short.set(f, page); forms.push(f); }
  const loose = (text, m) => {
    const before = text.slice(Math.max(0, m.index - 60), m.index), after = text.slice(m.index + m[0].length, m.index + m[0].length + 60);
    if (/^[ \u00a0]+\p{Lu}/u.test(after)) return false;
    const prev = /([\p{L}\p{N}'’-]+)\.?[ \u00a0]+$/u.exec(before);
    if (prev && /^\p{Lu}/u.test(prev[1]) && !/[.][ \u00a0]+$/.test(before) && !TITLE.test(prev[1]) && !NEVER.has(low(prev[1]))) return false;
    if (/[\p{L}\p{N},;][ \u00a0]+$/u.test(before) || (prev && TITLE.test(prev[1]))) return true;
    return !new RegExp(`(?<![${letter}])${formRx(low(m[0]))}(?![${letter}])`, "u").test(text);
  };
  const rx = new RegExp(`(?<![${letter}])(?:${forms.sort((a, b) => b.length - a.length).map(formRx).join("|")})(?![${letter}])`, "gu");
  return text => [...text.matchAll(rx)].map(m => ({ from: m.index, to: m.index + m[0].length, page: owner.get(m[0].replace(/’/g, "'").replace(/\s+/g, " ")), m })).filter(h => h.page && (!short.has(h.m[0].replace(/’/g, "'")) || loose(text, h.m))).map(({ from, to, page }) => ({ from, to, page }));
}

// ---------- names that have no page yet ----------
// Words that are capitalized without being anyone's name.
const COMMON = new Set(("I I'm I'll I'd I've Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December " +
  "Mr Mrs Ms Miss Dr Sir Madam Lord Lady Mister Mom Dad Mum God Jesus Christ Christmas Easter Bible TV OK Okay AD BC CE BCE AM PM Yes No " +
  "American British English French German Italian Spanish Russian Chinese Japanese Roman Romans Greek Greeks Latin European African Asian Indian Irish Scottish Welsh Dutch Jewish Christian Christians Muslim Catholic Americans Germans Internet " +
  "The A An And But Or So If It He She They We You His Her Their My Your Our This That These Those There Here What Who Why How When Where Is Are Was Were Do Did Not").split(" ").map(low));
// These are never part of a name, wherever they stand: "Dr Voss" is Voss. The rest of the list can be, as in "Greek Street".
const NEVER = new Set([...COMMON].filter(w => !/^(american|british|english|french|german|italian|spanish|russian|chinese|japanese|roman|greek|latin|european|african|asian|indian|irish|scottish|welsh|dutch|jewish|christian|muslim|catholic|internet|bible|christmas|easter|god|lady|lord)$/.test(w)));
// Ordinary words that begin a place's name even at the start of a sentence, and ones that go on with "of": "Bank of Dunmore".
const PLACE = /^(fort|port|mount|lake|cape|camp|saint|st|new|san|santa|north|south|east|west)$/i;
const BODY = /^(department|bureau|office|ministry|council|university|college|house|institute|cent(?:er|re)|board|bank|church|order|society|academy|school|court|army|legion|bay|gulf|city|isle|director|secretary|president|king|queen|duke|joint chiefs)$/i;
const CAP = "\\p{Lu}[\\p{L}\\p{N}]*(?:['’-]\\p{Lu}[\\p{L}\\p{N}]*)*";
const RUN = new RegExp(`(?<![${letter}'’])${CAP}(?:[ \\u00a0]+(?:of (?:the )?)?${CAP})*(?![${letter}])(?!['’](?!s(?![${letter}]))[\\p{Ll}])`, "gu");
const bare = s => s.replace(/\*/g, "");
// Lines set in bold at the top of a chapter say where and when it is, not who is in it.
const isDateLine = l => /^\*\*[^*]+\*\*$/.test(l.trim());

// Likely names in these texts, most used first: [{ name, also, count, sample }]. `book` is every chapter's text:
// a word that's also written small somewhere in it is an ordinary word that happened to start a sentence.
export function newNames(texts, book, b) {
  const small = new Set(), alone = new Map(), found = new Map(), mid = new Set(), full = new Map();
  for (const t of book) for (const m of t.matchAll(/(?<![\p{L}\p{N}'’])\p{Ll}[\p{L}'’]*/gu)) small.add(m[0].replace(/['’]s$/, ""));
  const known = nameFinder(b.pages), parts = shortNames(b.pages), people = new Set(b.pages.filter(p => p.kind === "character").map(p => p.name)), skip = new Set(b.notNames.map(low));
  const ordinary = w => COMMON.has(low(w)) || small.has(low(w));
  // Each run of capitalized words in a line. "of" holds one together only after a word like "Bank" or "Department".
  const runs = line => [...line.matchAll(RUN)].flatMap(m => {
    const out = [];
    let at = m.index, words = [];
    for (const t of m[0].matchAll(/[^ \u00a0]+/g)) {
      const last = words[words.length - 1];
      if (t[0] === "of" && !BODY.test(last) && !small.has(low(last))) { out.push({ at, words }); words = []; continue; }
      if (!words.length && /^\p{Ll}/u.test(t[0])) continue;
      if (!words.length) at = m.index + t.index;
      words.push(t[0]);
    }
    return [...out, { at, words }].filter(r => r.words.length);
  });
  const wholes = new Set();   // names of several words seen inside a sentence, where a capital is never by chance
  // `first` only gathers those; the second time round does the rest.
  const scan = (t, mine, first) => {
    for (const raw of t.split("\n")) {
      if (isDateLine(raw)) continue;
      const line = bare(raw), taken = known(line);
      for (const m of runs(line)) {
        const over = taken.filter(k => k.from < m.at + m.words.join(" ").length && k.to > m.at);
        // A page called only "Mara" doesn't hide "Mara Voss", which may well be her whole name.
        const longer = over.length === 1 && people.has(over[0].page) && over[0].from === m.at && over[0].to === m.at + m.words[0].length && m.words.length > 1;
        if (over.length && !longer) continue;
        // Inside a sentence: after a word or a comma, or a nickname in quotes right after a name: Rosa "Finch" Adair.
        const before = line.slice(0, m.at), starts = !/(?:[\p{L}\p{N},;)’'—–-][ \u00a0]*|[\p{L}\p{N}][ \u00a0]+["“‘']|(?<![\p{L}])(?:Dr|Mr|Mrs|Ms|Prof|Capt|Col|Gen|Lt|Sgt)\.[ \u00a0]+)$/u.test(before);
        const words = m.words.slice(), key = () => words.join(" ").replace(/’/g, "'");
        const drop = () => { do words.shift(); while (words.length && /^\p{Ll}/u.test(words[0])); };
        let sure = !starts;   // is its capital certainly there because it's a name?
        while (words.length && NEVER.has(low(words[0]))) { drop(); sure = true; }
        // An ordinary word that only starts the sentence isn't part of the name: "Then Mara". But "Fort Dunmore" is whole.
        if (!sure && words.length > 1 && ordinary(words[0]) && !wholes.has(key()) && !(PLACE.test(words[0]) && !ordinary(words[1]))) { drop(); sure = true; }
        while (words.length && NEVER.has(low(words[words.length - 1]))) { words.pop(); while (words.length && /^\p{Ll}/u.test(words[words.length - 1])) words.pop(); }
        if (!words.length || (words.length === 1 && (words[0].length < 2 || ordinary(words[0])))) continue;
        if (words.every(w => /^[\p{Lu}\p{N}'’-]+$/u.test(w)) && words.join("").length > 6 && words.length > 1) continue;   // a sign or a shout in capitals
        // "Mara" when there's a page for Mara Voss, and "Doctor Voss".
        if (parts.has(words[words.length - 1].replace(/’/g, "'")) && words.slice(0, -1).every(w => TITLE.test(w))) continue;
        if (longer && (words.length < 2 || words[0] !== m.words[0])) continue;
        const name = words.join(" "), k = key();
        if (first) { if (sure && words.length > 1) wholes.add(k); continue; }
        // A lone word that opens a quotation, after a comma, is offered: it's more often a name than not.
        if (sure || (words.length === 1 && /,[ \u00a0]+["“‘']$/.test(before))) mid.add(k);
        (words.length > 1 ? full : alone).set(k, name);
        if (!mine) continue;
        const f = found.get(k) || { name, count: 0, sample: null };
        f.count++;
        if (!f.sample) { const at = line.indexOf(words[0], m.at); f.sample = { line, from: at, to: at + name.length }; }
        found.set(k, f);
      }
    }
  };
  for (const t of book) scan(t, false, true);
  for (const t of texts) scan(t, true);
  for (const t of book) if (!texts.includes(t)) scan(t, false);
  // "Mara" goes with "Mara Voss" when only one full name in the book has a Mara in it.
  const homes = w => [...full.keys()].filter(n => n.split(" ").includes(w));
  const out = [];
  for (const [k, f] of found) {
    if (skip.has(low(f.name)) || (!k.includes(" ") && (!mid.has(k) || (homes(k).length === 1 && found.has(homes(k)[0]))))) continue;
    const also = k.includes(" ") ? k.split(" ").filter(w => alone.has(w) && mid.has(w) && homes(w).length === 1 && !pageNamed(b, w)) : [];
    out.push({ ...f, also, count: f.count + also.reduce((n, w) => n + (found.get(w) ? found.get(w).count : 0), 0) });
  }
  return out.sort((x, y) => y.count - x.count);
}

// ---------- years ----------
// "30 BC", "AD 9", "c. 1910", "44 B.C." or "2025" as a number that can be compared (there is no year 0), or null.
export function yearOf(s) {
  const m = /^(?:c\.?|ca\.?|about|around)?\s*(?:(A\.?D\.?|C\.?E\.?)\s*)?(\d{1,4})\s*(B\.?\s?C\.?(?:\s?E\.?)?|A\.?\s?D\.?|C\.?\s?E\.?)?$/i.exec(tidy(s || ""));
  if (!m || !+m[2]) return null;
  return m[3] && /^b/i.test(m[3]) ? 1 - +m[2] : +m[2];
}
const ERA = /(?<![\p{L}\p{N}])(?:(?:AD|A\.D\.|CE)\s?\d{1,4}|\d{1,4}\s?(?:BCE|BC|B\.C\.|AD|A\.D\.|CE))(?![\p{L}\p{N}])/u;
// The year in a chapter's date line: the bold lines at its top. A plain four-digit number counts too, but not a time.
export function yearIn(text) {
  for (const l of text.split("\n")) {
    if (!l.trim()) continue;
    if (!isDateLine(l)) return null;
    const m = ERA.exec(l) || /(?<![\p{L}\p{N}:.,])(?:1\d|2\d)\d\d(?![\p{L}\p{N}:]|,\d|\s*(?:hours|hrs|a\.?m|p\.?m))/iu.exec(l);
    if (m) return m[0];
  }
  return null;
}

// ---------- the checks ----------
const ONES = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const WORDS = `(?:(?:${TENS.join("|")})(?:[- ](?:${ONES.slice(0, 9).join("|")}))?|${[...ONES].reverse().join("|")})`;
const numberOf = s => {
  if (/^\d+$/.test(s)) return +s;
  return low(s).split(/[- ]/).reduce((n, w) => n + (TENS.includes(w) ? (TENS.indexOf(w) + 2) * 10 : ONES.indexOf(w) + 1), 0);
};
const NUM = `(\\d{1,3}|${WORDS})`, ROUGH = "(?:(about|around|almost|nearly|roughly|perhaps|maybe|some|over|under|barely)\\s+)?";
const PERSON = "(?:man|woman|boy|girl|soldier|widow|widower|senator|doctor|slave|child|male|female|farmer|sailor|officer|student|mother|father|daughter|son)";
const AGES = [
  new RegExp(`${ROUGH}\\b${NUM} years old\\b`, "gi"),
  new RegExp(`${ROUGH}\\b${NUM}[- ]years?[- ]old (?:\\w+ )?${PERSON}\\b`, "gi"),
  new RegExp(`\\b(?:aged|at the age of|age) ${ROUGH}${NUM}\\b`, "gi"),
];
// Someone's age at another time ("when he was ten years old") says nothing about this chapter.
const OTHER_TIME = /\b(when|since|until|before|after|by the time|had been|had turned|used to|if|as though|would be|will be|once|ago|back then|remember\w*|as a (?:boy|girl|child))\b/i;

// Ages given in a chapter, each with the page it's about: [{ page, age, rough, year, from, to }]. The person is the
// one named in the same sentence, or, after "he", "she" or "they", the only one named in the sentence before.
export function agesIn(text, find, isPerson) {
  const out = [], names = find(text).filter(n => isPerson(n.page));
  for (const p of text.matchAll(/[^\n]+/g)) {
    if (isDateLine(p[0])) continue;
    let last = [];
    for (const s of p[0].matchAll(/(?:[^.!?…]|\.(?=\S))+[.!?…]*["”’']*\s*|[.!?…]+/g)) {
      const from = p.index + s.index, to = from + s[0].length, here = names.filter(n => n.from >= from && n.to <= to);
      for (const rx of AGES) for (const m of s[0].matchAll(rx)) {
        const at = from + m.index, lead = s[0].slice(0, m.index);
        if (OTHER_TIME.test(lead) || out.some(a => a.from < at + m[0].length && a.to > at)) continue;
        const before = here.filter(n => n.to <= at), who = new Set((before.length ? before : here).map(n => n.page));
        const said = /^[\s"“‘'*]*(?:he|she|they)\b/i.test(s[0]) && !before.length ? new Set(last.map(n => n.page)) : who;
        if (said.size !== 1) continue;
        const era = ERA.exec(s[0]);
        out.push({ page: [...said][0], age: numberOf(m[2]), rough: !!m[1], year: era ? era[0] : null, from: at, to: at + m[0].length });
      }
      if (s[0].trim()) last = here;
    }
  }
  return out.filter(a => a.age > 0);
}

// What doesn't add up on a page. chapters: [{ title, label, text, year (as written, or null), named (how often), added, ages }].
// Each: { key, kind, text parts, go: { chapter, from, to } }. Ones marked "Not a Problem" are left out.
const FINE = /^((?:born|died) in .*?, but in |age \d+ in )(.*)( \([^()]*\))$/;
export function checks(page, chapters) {
  const fine = new Set(page.fine.map(low));
  // A disagreement someone read and noted goes by itself once a passage it quotes is no longer in any chapter.
  const out = page.toCheck.filter(t => !fine.has(low(t)) && quotesIn(t).every(q => chapters.some(c => findQuote(c.text || "", q)))).map(say => ({ kind: "said", keys: [say], chapters: [], say }));
  if (page.kind !== "character") return out;
  const born = yearOf(page.born), died = yearOf(page.died);
  const isFine = k => fine.has(low(k)), y = c => yearOf(c.year);
  if (born !== null && died !== null && died < born) out.push({ kind: "order", keys: [], chapters: [], born: page.born, died: page.died });
  if (!page.travels) for (const [kind, at, wrong] of [["died", died, c => y(c) > died], ["born", born, c => y(c) < born]]) {
    if (at === null) continue;
    const key = c => `${kind} in ${page[kind]}, but in ${c.title} (${c.year})`;
    const bad = chapters.filter(c => (c.named || c.added) && y(c) !== null && wrong(c) && !isFine(key(c)));
    if (bad.length) out.push({ kind, year: page[kind], keys: bad.map(key), chapters: bad });
  }
  if (born !== null) for (const c of chapters) for (const a of c.ages || []) {
    // Someone who moves through time has no one age in a chapter's year, unless the sentence says which year it means.
    const year = a.year || (page.travels ? null : c.year), n = yearOf(year), key = `age ${a.age} in ${c.title} (${year})`;
    if (n === null || isFine(key)) continue;
    // The birthday may not have come round yet that year; "about 40" is given a few years either way.
    const old = n - born, slack = a.rough ? 3 : 0;
    if (old < 0 || (a.age >= old - 1 - slack && a.age <= old + slack)) continue;
    out.push({ kind: "age", keys: [key], chapters: [c], age: a.age, rough: a.rough, year, old, from: a.from, to: a.to });
  }
  return out;
}
// The year each chapter is set in: set by hand, or else read from its date line.
export function chapterYear(b, chapter, names, text) {
  for (const [title, year] of b.years) if (chapterOf(title, names) === chapter) return { year, byHand: true };
  return { year: yearIn(text), byHand: false };
}
export { titleOf, headingFor, chapterOf };
