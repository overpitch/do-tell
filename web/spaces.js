// One space between sentences: the rule for a space being typed. No page or editor here, so it can be checked on its own.

// The end of a sentence: . ? ! or …, then any closing quotes, brackets, italic or bold marks, or a closing tag (</u>).
const ENDED = /[.?!…](?:[”’"'»)\]*_~]|<\/\w+>)*( *)$/;
// A list number on its own ("1.", "a.", "iv.") isn't a sentence.
const LIST_NUMBER = /^[ \t]*(?:\d{1,3}|[A-Za-z]|[ivx]{1,5}|[IVX]{1,5})\. *$/;

// before and after: the line's text on each side of the space being typed.
// "type": let it in. "drop": there's a space already. "step": there's one just ahead, so move past it instead.
export function spaceTyped(before, after) {
  const m = ENDED.exec(before);
  if (!m || LIST_NUMBER.test(before)) return "type";
  if (m[1]) return "drop";
  return after.startsWith(" ") ? "step" : "type";
}

// The extra spaces between sentences already in a text, as pieces to delete ({from, to}), in order.
// Spaces at the end of a line stay: markdown reads two of them as a line break.
const EXTRA = /[.?!…](?:[”’"'»)\]*_~]|<\/\w+>)* ( +)(?=\S)/g;
export function extraSpaces(text) {
  const out = [];
  for (const m of text.matchAll(EXTRA)) {
    const end = m.index + m[0].length;
    if (!LIST_NUMBER.test(text.slice(text.lastIndexOf("\n", m.index) + 1, end))) out.push({ from: end - m[1].length, to: end });
  }
  return out;
}
export function oneSpaced(text) {
  let out = "", at = 0;
  for (const c of extraSpaces(text)) { out += text.slice(at, c.from); at = c.to; }
  return out + text.slice(at);
}
