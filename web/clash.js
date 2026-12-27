// Has another app's version of a chapter lost what you wrote here? Because Do Tell saves by itself, an app (or an AI) that read
// the chapter a while ago and saves it now can put the old text back over words that are already in the file. Nothing is
// unsaved then, so that has to be noticed from the texts themselves. Paragraphs are compared, not letters.
// No page or editor here, so the rules can be checked on their own.

const lines = t => new Set(t.split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean));
const words = l => new Set(l.toLowerCase().match(/[\p{L}\p{N}’']+/gu) || []);
const shared = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.max(1, Math.min(a.size, b.size)); };

// base: the chapter before you changed it here. mine: as last saved here. theirs: what the other app saved.
// True if a paragraph you had changed or taken out is back as it was, or one you wrote is gone. One the other app has only
// reworked (or split in two) doesn't count: it still shares most of its words.
export function losesEdits(base, mine, theirs) {
  const b = lines(base), m = lines(mine), t = lines(theirs);
  for (const l of b) if (!m.has(l) && t.has(l)) return true;
  const fresh = [...t].filter(l => !m.has(l)).map(words);
  for (const l of m) if (!b.has(l) && !t.has(l)) { const w = words(l); if (!fresh.some(f => shared(w, f) >= 0.5)) return true; }
  return false;
}
// For showing an earlier version: which of its lines aren't in the text as it is now.
export function notIn(text, now) { const n = lines(now); return l => !!l.trim() && !n.has(l.replace(/\s+/g, " ").trim()); }
