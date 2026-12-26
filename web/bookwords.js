// The book's own dictionary: names and terms the spell check should accept in this book only.
// Kept as a plain list, one word per line, in "Book Dictionary.md" in the book's folder. Do Tell makes
// the file the first time a word is added. It has nothing to do with the word lists (patterns to color).

import { api } from "./api.js";

export const FILE = "Book Dictionary.md";
const TITLE = "# Book Dictionary";

// ---------- the rules (pure, so they can be tested alone) ----------
const bare = w => w.normalize("NFC").replace(/[’ʼ]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
// Capitals don't matter ("optio" also covers "Optio"), and neither does a possessive ('s).
export const baseOf = w => bare(w).replace(/'s$/i, "");
const keyOf = w => baseOf(w).toLowerCase();

// Every word in the file. Headings are skipped; bullets, commas and several words on a line are all fine.
export function parseWords(text) {
  const out = new Map();
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    for (const w of line.split(/[\s,;]+/)) { const b = bare(w); if (b && !out.has(keyOf(b))) out.set(keyOf(b), b); }
  }
  return [...out.values()];
}
// The file with one more word at the end; everything already there is left as it is.
export function withWord(text, word) {
  const w = baseOf(word);
  if (!w || parseWords(text).some(x => keyOf(x) === keyOf(w))) return text;
  const eol = /\r\n/.test(text) ? "\r\n" : "\n";
  if (!text.trim()) return TITLE + eol + eol + "- " + w + eol;
  return text + (/\n$/.test(text) ? "" : eol) + "- " + w + eol;
}
// A fresh file from an edited list, in alphabetical order.
export function fromList(typed) {
  const words = parseWords(typed).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  return TITLE + "\n\n" + words.map(w => "- " + w + "\n").join("");
}

// ---------- this book's list ----------
let keys = new Set(), text = "", hash = null, changed = () => {};

// Names that have a page in the Story Bible are accepted too, without being added to the file.
let names = [], nameKeys = new Set();
export function setNameWords(list) {
  if (list.join("\n") === names.join("\n")) return;
  names = list; nameKeys = new Set(list.map(keyOf)); changed();
}
export const acceptedWords = () => [...bookWords(), ...names];
export const isBookWord = w => nameKeys.has(keyOf(w)) || (keys.size > 0 && (keys.has(keyOf(w)) || keys.has(bare(w).toLowerCase())));
export const bookWords = () => parseWords(text);

function use(t, h) { text = t; hash = h; keys = new Set(parseWords(t).flatMap(w => [keyOf(w), w.toLowerCase()])); changed(); }
async function load() {
  const r = await api.read(FILE);
  use(r.exists ? r.text : "", r.exists ? r.hash : null);
}
// onChange runs whenever the list changes, so the underlines can be redrawn.
export async function initBookWords(onChange) { changed = onChange; await load(); }

// Adding a word saves straight away, on top of whatever is in the file at that moment.
export async function addBookWord(word) {
  for (let tries = 0; tries < 3; tries++) {
    await load();
    const t = withWord(text, word);
    if (t === text) return { status: 200 };
    const r = await api.write(FILE, t, hash);
    if (r.status === 200) { use(t, r.hash); return r; }
    if (r.status !== 409) return r;
  }
  return { status: 409, error: "another app keeps changing the file" };
}
// Saves an edited list, unless the file has changed since `base` was read (then: status 409).
export async function saveBookWords(typed, base) {
  const t = fromList(typed), r = await api.write(FILE, t, base);
  if (r.status === 200) use(t, r.hash); else if (r.status === 409) await load();
  return r;
}
export async function readBookWords() { await load(); return { words: bookWords(), base: hash }; }
// Picks up changes made in another app.
export async function watchBookWords() {
  const h = (await api.hashes([FILE])).hashes[FILE];
  if (h !== undefined && h !== hash) await load();
}
