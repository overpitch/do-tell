// Working out which files are chapters, in what order, and splitting a chapter
// file into the part you edit and the parts Tell must leave alone.

// ---------- chapter file: frontmatter / body / [NOTES] ----------
// The frontmatter (--- ... --- at the very top) is set aside and put back byte for byte on save.
// Everything after a line starting "[NOTES]" is the chapter's notes: editable in its own box
// below the chapter, but kept out of the word counts and highlights. `notesHead` is the
// "[NOTES]" marker and the blank lines after it, kept as they were.
export function splitChapter(raw) {
  let head = "", rest = raw;
  const bom = rest.startsWith("\uFEFF") ? "\uFEFF" : "";
  rest = rest.slice(bom.length);
  const fm = rest.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  if (fm) { head = fm[0]; rest = rest.slice(head.length); }
  let notesHead = "", notes = "";
  // The marker starts a line. One stuck to the end of the chapter's last line (an older Do Tell could leave it there)
  // counts as well, and joinChapter puts it back on a line of its own.
  const nm = rest.match(/(?:^|(?<=\S[ \t]*)(?=\[NOTES\][ \t]*\r?$))\[NOTES\][ \t]*(?:(?:\r?\n[ \t]*(?=\r?\n))*\r?\n)?/m);
  if (nm) { notesHead = nm[0]; notes = rest.slice(nm.index + nm[0].length); rest = rest.slice(0, nm.index); }
  const eol = /\r\n/.test(raw) ? "\r\n" : "\n";
  return { head: bom + head, body: rest, notesHead, notes, eol };
}

// Puts a chapter file back together. A chapter that had no [NOTES] section gets one,
// after a blank line, only once there's some notes text to keep.
export function joinChapter(parts, body, notes = parts.notes) {
  let notesHead = parts.notesHead;
  if (!notesHead && notes.trim()) {
    const eol = parts.eol;
    const gap = body === "" ? "" : body.endsWith(eol + eol) ? "" : body.endsWith(eol) ? eol : eol + eol;
    return parts.head + body + gap + "[NOTES]" + eol + eol + notes;
  }
  if (!notesHead) return parts.head + body;
  // The marker has to start a line of its own, or the notes would be taken for part of the chapter next time.
  const own = body === "" || body.endsWith("\n") ? "" : parts.eol + parts.eol;
  return parts.head + body + own + notesHead + notes;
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
    name === "Index" || name === "Review Patterns" || name === "To Do" || name === "Loose Threads" || name === "Purgatory" || name === "Themes" || name === "Book Dictionary" || name === "First Draft Checklist" || name === "Wiki" || name === "Story Bible";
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
