// Working out which files are chapters, in what order, and splitting a chapter
// file into the part you edit and the parts Tell must leave alone.

// ---------- chapter file: frontmatter / body / [NOTES] ----------
// The frontmatter (--- ... --- at the very top) and everything from a line
// starting "[NOTES]" onward are set aside and put back byte for byte on save.
export function splitChapter(raw) {
  let head = "", rest = raw;
  const bom = rest.startsWith("\uFEFF") ? "\uFEFF" : "";
  rest = rest.slice(bom.length);
  const fm = rest.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  if (fm) { head = fm[0]; rest = rest.slice(head.length); }
  let notes = "";
  const nm = rest.match(/^\[NOTES\]/m);
  if (nm) { notes = rest.slice(nm.index); rest = rest.slice(0, nm.index); }
  const eol = /\r\n/.test(raw) ? "\r\n" : "\n";
  return { head: bom + head, body: rest, notes, eol };
}

export function joinChapter(parts, body) {
  return parts.head + body + parts.notes;
}

// ---------- Longform Index.md ----------
// Reads the "scenes:" list (and "sceneFolder:" / "ignoredFiles:") from the
// frontmatter. Returns null if the file isn't a Longform index.
export function parseIndex(text) {
  const fm = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm || !/^\s*longform\s*:/m.test(fm[1])) return null;
  const lines = fm[1].split(/\r?\n/);
  const out = { scenes: [], ignored: [], sceneFolder: "/", title: null };
  let list = null, listIndent = -1;
  for (const line of lines) {
    const indent = line.match(/^\s*/)[0].length;
    const item = line.match(/^\s*-\s+(.*?)\s*$/);
    if (list && item && indent >= listIndent) { list.push(unquote(item[1].replace(/^(?:-\s+)+/, ""))); continue; }
    list = null;
    const kv = line.match(/^(\s*)([A-Za-z_]+)\s*:\s*(.*?)\s*$/);
    if (!kv) continue;
    const [, , key, val] = kv;
    if (key === "scenes") { list = out.scenes; listIndent = indent; }
    else if (key === "ignoredFiles") { list = out.ignored; listIndent = indent; }
    else if (key === "sceneFolder") out.sceneFolder = unquote(val) || "/";
    else if (key === "title" && val) out.title = unquote(val);
  }
  return out;
}

function unquote(s) {
  s = s.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1);
  return s;
}

// Files that are never chapters.
export function isSkipped(name) {
  return name.startsWith("00_") || /\s-\scbs$/i.test(name) ||
    name === "Index" || name === "Review Patterns" || name === "To Do" || name === "Book Dictionary";
}

// Natural sort, so "2 Deal" comes before "10 Wake".
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// files: names of .md files in the book folder (without ".md").
// indexText: contents of Index.md, or null.
// Returns { title, folder, chapters: [names], usedIndex }.
export function chapterList(files, indexText, folderName) {
  const idx = indexText ? parseIndex(indexText) : null;
  if (idx) {
    const folder = idx.sceneFolder.replace(/^\/+|\/+$/g, "");
    const have = new Set(files.map(f => (folder ? folder + "/" : "") + f));
    const chapters = idx.scenes
      .filter(n => !isSkipped(n))
      .map(n => (folder ? folder + "/" : "") + n)
      .filter(n => have.has(n));
    return { title: idx.title || folderName, folder, chapters, usedIndex: true };
  }
  const chapters = files.filter(f => !isSkipped(f)).sort(collator.compare);
  return { title: folderName, folder: "", chapters, usedIndex: false };
}
