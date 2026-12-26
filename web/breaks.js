// Paragraph breaks. In markdown a blank line separates paragraphs; with only a single line break between them, Do Tell
// still shows two paragraphs but other apps run them together. The rules for finding those places and putting the blank
// line in, with no page or editor here, so they can be checked on their own.

// Lines that belong with the ones beside them, so their whole stretch is left alone: lists, quotes, tables, code, HTML blocks, comments, footnotes.
const BLOCK = /^(?: {4}|\t| {0,3}(?:[-*+•]\s+\S|\d{1,3}[.)]\s+\S|>|\||```|~~~|%%|\$\$|\[\^?[^\]]+\]:|<(?!\/?(?:u|i|b|em|strong|s|del|sub|sup|mark|span|small|br|a)\b)[/!a-z]))/i;
const HEADING = /^ {0,3}#{1,6}\s+\S/;
const RULE = /^ {0,3}(?:(?:-\s*){2,}|(?:\*\s*){3,}|(?:_\s*){3,}|=+)\s*$/;   // a rule, or the line under a heading
const BOLD_LINE = /^\*\*[^*]+\*\*$/;             // a date line, which sits right above the next one
const HARD = /(?: {2,}|\\|<br\s*\/?>)\r?$/i;      // a line break made on purpose (⇧Return)
const FINISHED = /[.?!…:—–](?:["'”’»)\]*_~]|<\/\w+>)*\s*$/;   // how a paragraph ends, and a line of verse or of wrapped text usually doesn't

const filled = s => s.trim() !== "";
const fence = s => /^ {0,3}(?:```|~~~)/.test(s);

// Two lines with text, one right under the other: should there be a blank line between them?
export function needsBlank(a, b) {
  return filled(a) && filled(b) && !HARD.test(a) && !BOLD_LINE.test(a.trim()) &&
    ![a, b].some(s => BLOCK.test(s) || HEADING.test(s) || RULE.test(s) || s.includes("[NOTES]"));
}

// Where a text is missing them, in order: each is the place of the single line break, where one more goes in.
// Only where it's plainly paragraphs: in a stretch of lines, every one before a break has to end like a paragraph.
// wide: text being pasted, where one long line is enough to show it's neither verse nor wrapped text.
export function missingBlanks(text, { wide = false } = {}) {
  const out = [];
  let lines = [], pos = 0, inFence = false;
  const flush = () => {
    if (lines.length > 1 && !lines.some(l => BLOCK.test(l.text))) {
      const spots = lines.slice(0, -1).filter((l, i) => needsBlank(l.text, lines[i + 1].text));
      if (spots.every(l => FINISHED.test(l.text)) || (wide && lines.some(l => l.text.length > 120))) out.push(...spots.map(l => l.end));
    }
    lines = [];
  };
  for (const raw of text.split("\n")) {
    if (raw.includes("[NOTES]")) { if (filled(raw)) lines.push({ text: raw, end: pos }); break; }   // the notes are never touched
    if (fence(raw)) inFence = !inFence;
    if (inFence || !filled(raw)) { if (fence(raw)) lines.push({ text: raw, end: pos }); flush(); }
    else lines.push({ text: raw, end: pos + raw.length - (raw.endsWith("\r") ? 1 : 0) });
    pos += raw.length + 1;
  }
  flush();
  return out;
}
export function withBlanks(text) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  let out = "", at = 0;
  for (const p of missingBlanks(text)) { out += text.slice(at, p) + eol; at = p; }
  return out + text.slice(at);
}
