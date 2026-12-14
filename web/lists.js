// Do Tell's own word lists: one set shared by every book, kept by Do Tell itself
// (in ~/Library/Application Support/Tell/word-lists.json), not inside any book.
//
// Stored as plain data: [{name, color, words: [...], ly: {except: [...]} | null, advanced: [...]}].
// toMarkdown() turns it into the old "Review Patterns.md" layout, which is what the
// highlighter reads (so the colors match review.py exactly) and what Export… writes.

export const MY_WORDS = "Words to avoid";
const OLD_NAME = "My words";
export const SWATCHES = ["#ffe58a", "#ffc9a8", "#c9f0c0", "#e3d4ff", "#ffc4e1", "#b8ecf2", "#ffd1d1", "#d7e8c8", "#f5d7a1", "#cfd8ff"];

const LY = /^\\b\(\?!\(\?:([^)]*)\)\\b\)\[A-Za-z\]\{2,\}ly\\b$/;
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const clean = w => String(w).replace(/[\r\n,]+/g, " ").replace(/\s+/g, " ").trim();
const copy = data => JSON.parse(JSON.stringify(data));

// ---------- reading and writing ----------
export function fromMarkdown(text) {
  const groups = [];
  for (let line of (text || "").split(/\r?\n/)) {
    line = line.trim();
    const h = line.match(/^##\s+(.+?)\s*\|\s*(\S+)\s*$/);
    if (h) { groups.push({ name: h[1] === OLD_NAME ? MY_WORDS : h[1], color: h[2], words: [], ly: null, advanced: [] }); continue; }
    const g = groups[groups.length - 1];
    if (!g || g.closed || !line || line.startsWith(">")) continue;
    if (line.startsWith("#")) { g.closed = true; continue; }
    if (line.toLowerCase().startsWith("regex:")) {
      const re = line.slice(6).trim(), m = re.match(LY);
      if (m && !g.ly) g.ly = { except: m[1].split("|").filter(Boolean) };
      else g.advanced.push(re);
      continue;
    }
    for (const w of line.replace(/^-+/, "").split(",")) { const c = clean(w); if (c && !g.words.some(x => same(x, c))) g.words.push(c); }
  }
  groups.forEach(g => delete g.closed);
  return groups;
}

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function toMarkdown(groups) {
  const out = ["# Review Patterns", "",
    "> Exported from Do Tell. Do Tell keeps its own copy of these lists and does not read this file.",
    "> A line \"## Name | color\" starts a group. Words are separated by commas; a * at the end matches any ending. \"regex:\" lines are raw patterns.", ""];
  for (const g of groups) {
    out.push(`## ${g.name} | ${g.color}`);
    // The "-ly" rule comes first, as it did in the lists file, so the colors fall the same way.
    if (g.ly) out.push(`regex: \\b(?!(?:${g.ly.except.map(w => escRe(w.toLowerCase())).join("|")})\\b)[A-Za-z]{2,}ly\\b`);
    for (const r of g.advanced) out.push("regex: " + r);
    if (g.words.length) out.push(g.words.join(", "));
    out.push("");
  }
  return out.join("\n");
}

export function parseStore(text) {
  try {
    const j = JSON.parse(text);
    if (j && Array.isArray(j.groups)) return j.groups.map(g => ({ name: String(g.name), color: String(g.color || SWATCHES[0]),
      words: (g.words || []).map(String), ly: g.ly ? { except: (g.ly.except || []).map(String) } : null, advanced: (g.advanced || []).map(String),
      ...(Array.isArray(g.lyOff) ? { lyOff: g.lyOff.map(String) } : {}) }));
  } catch {}
  return null;
}
export const toStore = groups => JSON.stringify({ about: "Do Tell's word lists, shared by all your books. Edit them in Do Tell's Word lists panel.", version: 1, groups }, null, 2) + "\n";

// ---------- changes (each returns {groups, changed, note}) ----------
const find = (groups, name) => groups.find(g => g.name === name);
const result = (groups, changed, note) => ({ groups, changed, note });

export function addWord(groups, name, word) {
  word = clean(word);
  if (!word) return result(groups, false, "Nothing to add.");
  groups = copy(groups);
  let g = find(groups, name);
  if (!g) { g = { name, color: name === MY_WORDS ? "#b8ecf2" : nextColor(groups), words: [], ly: null, advanced: [] }; groups.push(g); }
  if (g.words.some(w => same(w, word))) return result(groups, false, `“${word}” is already in ${name}.`);
  g.words.push(word);
  return result(groups, true);
}
export function removeWord(groups, name, word) {
  groups = copy(groups);
  const g = find(groups, name), n = g ? g.words.length : 0;
  if (g) g.words = g.words.filter(w => !same(w, word));
  return result(groups, !!g && g.words.length !== n);
}
export function renameWord(groups, name, oldWord, newWord) {
  newWord = clean(newWord);
  if (!newWord) return removeWord(groups, name, oldWord);
  groups = copy(groups);
  const g = find(groups, name);
  if (!g) return result(groups, false);
  if (!same(oldWord, newWord) && g.words.some(w => same(w, newWord))) return removeWord(groups, name, oldWord);
  g.words = g.words.map(w => (same(w, oldWord) ? newWord : w));
  return result(groups, true);
}
const nextColor = groups => SWATCHES.find(c => !groups.some(g => g.color.toLowerCase() === c)) || SWATCHES[groups.length % SWATCHES.length];

export function newList(groups, name) {
  name = clean(name).replace(/\|/g, "/");
  if (!name) return result(groups, false);
  if (find(groups, name)) return result(groups, false, `There is already a list called “${name}”.`);
  return result([...copy(groups), { name, color: nextColor(groups), words: [], ly: null, advanced: [] }], true);
}
export function renameList(groups, name, to) {
  to = clean(to).replace(/\|/g, "/");
  if (!to || to === name) return result(groups, false);
  if (find(groups, to)) return result(groups, false, `There is already a list called “${to}”.`);
  groups = copy(groups);
  find(groups, name).name = to;
  return result(groups, true);
}
export const deleteList = (groups, name) => result(copy(groups).filter(g => g.name !== name), true);
export function setColor(groups, name, color) {
  groups = copy(groups);
  find(groups, name).color = color;
  return result(groups, true);
}
export function moveList(groups, name, by) {
  groups = copy(groups);
  const i = groups.findIndex(g => g.name === name), j = i + by;
  if (i < 0 || j < 0 || j >= groups.length) return result(groups, false);
  groups.splice(j, 0, groups.splice(i, 1)[0]);
  return result(groups, true);
}
export function setLy(groups, name, on) {
  groups = copy(groups);
  const g = find(groups, name);
  // Turning it back on remembers the exceptions it had.
  if (on) g.ly = { except: (g.lyOff || DEFAULT_EXCEPT).slice() };
  else { g.lyOff = g.ly ? g.ly.except : null; g.ly = null; }
  return result(groups, true);
}
export function addExcept(groups, name, word) {
  word = clean(word).toLowerCase();
  groups = copy(groups);
  const g = find(groups, name);
  if (!word || !g.ly || g.ly.except.some(w => same(w, word))) return result(groups, false);
  if (!/^[a-z'-]+$/.test(word)) return result(groups, false, "An exception is a single word.");
  g.ly.except.push(word);
  return result(groups, true);
}
export function removeExcept(groups, name, word) {
  groups = copy(groups);
  const g = find(groups, name);
  if (!g.ly) return result(groups, false);
  g.ly.except = g.ly.except.filter(w => !same(w, word));
  return result(groups, true);
}

// ---------- the starter set, for someone with no lists yet ----------
const DEFAULT_EXCEPT = ["family", "families", "anomaly", "only", "early", "supply", "reply", "apply", "rely", "imply", "comply", "multiply", "fly", "belly", "bully", "rally", "ally", "jelly", "july", "italy", "assembly", "ugly", "holy", "silly", "lonely", "lovely", "lively", "friendly", "elderly", "deadly", "costly", "likely", "unlikely", "daily", "weekly", "monthly", "yearly", "orderly", "sly", "ply"];
export const STARTER = [
  { name: "Filtering words", color: "#ffe58a", ly: null, advanced: [], words: ["saw", "see", "sees", "seeing", "seen", "heard", "hear", "hears", "hearing", "felt", "feel", "feels", "feeling", "noticed", "notice", "notices", "realized", "realize", "realizes", "watched", "watch", "watches", "watching", "looked", "look", "looks", "looking", "seemed", "seem", "seems", "wondered", "wonder", "wonders", "thought", "knew", "decided", "smelled", "tasted"] },
  { name: "Redundant motions", color: "#ffc9a8", ly: null, advanced: [], words: ["mov*", "gaz*", "shift*", "turn*"] },
  { name: "Stage direction", color: "#c9f0c0", ly: null, advanced: [], words: ["before", "again", "and then", "then"] },
  { name: "Adverbs", color: "#ffc4e1", ly: { except: DEFAULT_EXCEPT }, advanced: [], words: ["very", "quite", "rather", "almost", "somewhat", "just"] },
  { name: MY_WORDS, color: "#b8ecf2", ly: null, advanced: [], words: [] },
];
