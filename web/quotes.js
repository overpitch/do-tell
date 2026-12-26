// Smart quotes: which way each straight " or ' should turn. No page or editor here, so it can be checked on its own.

// Quotes in these places are code, not writing, and stay straight: <tags> and comments, `code`, and a link's address.
const CODE = /<[^<>\n]*>|`[^`\n]*`|\]\([^)\n]*\)/g;
// Italic, bold and strike markers, and tags, are looked past to find the character that decides.
const MARKERS = /(?:[*_~]|<\/?\w+>)+$/;
// Words that start with an apostrophe because letters are left out: ’em, ’tis, ’90s. These need a closing mark.
const CLIPPED = /^(?:em|tis|twas|twere|til|cause|cuz|bout|round|neath|n|\d\ds?)(?![\w])/i;

function turn(q, before, after) {
  const prev = before.replace(MARKERS, "").slice(-1);
  const single = q === "'";
  if (single && !/\w/.test(prev) && CLIPPED.test(after)) return "’";
  let opening = prev === "" || /[\s(\[{“‘"']/.test(prev);
  // After a dash it's either: “But I—” ends a line of dialog, while —“Go!” starts one. An open quote gets closed.
  if (/[—–-]/.test(prev)) opening = single ? before.lastIndexOf("‘") <= before.lastIndexOf("’")
    : before.lastIndexOf("“") <= before.lastIndexOf("”");
  return single ? (opening ? "‘" : "’") : (opening ? "“" : "”");
}

// The straight quotes in one line (or paragraph) between from and to, as [place, curly mark], in order.
export function curlLine(line, from = 0, to = line.length) {
  const code = [...line.matchAll(CODE)].map(m => [m.index, m.index + m[0].length]);
  const out = [];
  let text = line;
  for (let i = from; i < to; i++) {
    if ((line[i] !== '"' && line[i] !== "'") || code.some(([a, b]) => i >= a && i < b)) continue;
    const c = turn(line[i], text.slice(0, i), line.slice(i + 1));
    out.push([i, c]);
    text = text.slice(0, i) + c + text.slice(i + 1);   // the next one is judged by this one as it now is
  }
  return out;
}

// The same for a stretch of an editor's text (anything with lineAt), as changes to make.
export function curlRange(doc, from, to) {
  const out = [];
  for (let pos = from; pos <= to;) {
    const line = doc.lineAt(pos);
    for (const [i, c] of curlLine(line.text, Math.max(0, from - line.from), Math.min(line.text.length, to - line.from)))
      out.push({ from: line.from + i, to: line.from + i + 1, insert: c });
    pos = line.to + 1;
  }
  return out;
}
