// Editing the word lists file (Review Patterns.md) from inside Tell.
// Every change is a small edit to the text of the file: the word is added to,
// changed in, or removed from the line it's on. Comments, regex lines, blank
// lines and the order of everything else stay exactly as they were.

// The author's own list of words to catch and cut. Nothing to do with the spelling dictionary.
export const MY_WORDS = "Words to avoid";
const OLD_NAME = "My words"; // what this list was first called
export const MY_WORDS_COLOR = "#b8ecf2";

const HEADER = /^\s*##\s+(.+?)\s*\|\s*(\S+)\s*$/;

// Groups with the words on each line, and where those lines are.
export function readLists(text) {
  const lines = text.split("\n");
  const groups = [];
  lines.forEach((raw, i) => {
    const line = raw.replace(/\r$/, "");
    const t = line.trim();
    const h = line.match(HEADER);
    if (h) { groups.push({ name: h[1], color: h[2], header: i, end: i, wordLines: [], regex: [] }); return; }
    const g = groups[groups.length - 1];
    if (!g) return;
    if (t.startsWith("#")) { g.closed = true; return; }   // another heading ends the group
    if (g.closed) return;
    g.end = i;
    if (!t || t.startsWith(">")) return;
    if (t.toLowerCase().startsWith("regex:")) { g.regex.push(t.slice(6).trim()); return; }
    const words = t.replace(/^-+/, "").split(",").map(w => w.trim()).filter(Boolean);
    if (words.length) g.wordLines.push({ i, words });
  });
  for (const g of groups) g.words = g.wordLines.flatMap(l => l.words);
  return groups;
}

const eolOf = text => (/\r\n/.test(text) ? "\r\n" : "\n");
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

function setLine(text, i, words) {
  const eol = eolOf(text);
  const lines = text.split(eol);
  const prefix = (lines[i].match(/^\s*-?\s*/) || [""])[0];
  if (words.length) lines[i] = prefix + words.join(", ");
  else lines.splice(i, 1);
  return lines.join(eol);
}

function clean(word) {
  return word.replace(/[\r\n,]+/g, " ").replace(/\s+/g, " ").trim();
}

function renameOldList(text) {
  const groups = readLists(text), old = groups.find(g => g.name === OLD_NAME);
  if (!old || groups.some(g => g.name === MY_WORDS)) return text;
  const lines = text.split("\n");
  lines[old.header] = lines[old.header].replace(OLD_NAME, MY_WORDS);
  return lines.join("\n");
}

// Adds a word (or phrase) to a group, creating the group at the end of the file if needed.
// Returns {text, changed, note}.
export function addWord(text, groupName, word, color = MY_WORDS_COLOR) {
  word = clean(word);
  if (!word) return { text, changed: false, note: "Nothing to add." };
  if (groupName === MY_WORDS) text = renameOldList(text);
  const groups = readLists(text);
  const g = groups.find(x => x.name === groupName);
  const eol = eolOf(text);
  if (!g) {
    const sep = text.endsWith(eol) ? "" : eol;
    return { text: text + sep + eol + `## ${groupName} | ${color}` + eol + word + eol, changed: true };
  }
  if (g.words.some(w => same(w, word))) return { text, changed: false, note: `“${word}” is already in ${groupName}.` };
  if (g.wordLines.length) {
    const last = g.wordLines[g.wordLines.length - 1];
    return { text: setLine(text, last.i, [...last.words, word]), changed: true };
  }
  const lines = text.split(eol);
  lines.splice(g.end + 1, 0, word);
  return { text: lines.join(eol), changed: true };
}

export function removeWord(text, groupName, word) {
  const g = readLists(text).find(x => x.name === groupName);
  const line = g && g.wordLines.find(l => l.words.some(w => same(w, word)));
  if (!line) return { text, changed: false };
  return { text: setLine(text, line.i, line.words.filter(w => !same(w, word))), changed: true };
}

export function renameWord(text, groupName, oldWord, newWord) {
  newWord = clean(newWord);
  if (!newWord) return removeWord(text, groupName, oldWord);
  const g = readLists(text).find(x => x.name === groupName);
  const line = g && g.wordLines.find(l => l.words.some(w => same(w, oldWord)));
  if (!line) return { text, changed: false };
  if (!same(oldWord, newWord) && g.words.some(w => same(w, newWord)))
    return removeWord(text, groupName, oldWord); // the new spelling is already there
  return { text: setLine(text, line.i, line.words.map(w => (same(w, oldWord) ? newWord : w))), changed: true };
}
