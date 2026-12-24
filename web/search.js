// The rules for searching chapters, with no page parts, so they can be checked on their own.

// Text made ready for comparing: curly quotes straight, "…" as three dots, any run of blank space as one space,
// and the * of italics and bold left out, so a phrase is found whether or not a word in it is in italics.
// Paragraphs stay apart: a phrase never runs from one into the next. map[i] is where character i came from.
function fold(s, caps, stars) {
  let out = "";
  const map = [];
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (c === "*" && !stars) continue;
    if (c === "\n" || c === "\r") c = "\n";
    else if (/\s/.test(c)) { if (/\s/.test(out[out.length - 1] || "")) continue; c = " "; }
    else if (c === "“" || c === "”") c = '"';
    else if (c === "‘" || c === "’") c = "'";
    else if (c === "…") c = "...";
    else if (!caps) c = c.toLowerCase();
    for (let k = 0; k < c.length; k++) { out += c[k]; map.push(i); }
  }
  return { out, map };
}

const letter = c => !!c && /[\p{L}\p{N}]/u.test(c);

// Every place the words are in the text: [{ from, to }], in order.
// Spaces typed before or after the words count: "medic " isn't found in "medical".
// caps: capitals have to match. whole: only whole words, so "Frank" isn't found in "frankly" (but is in "Frank's").
export function findAll(text, query, { caps = false, whole = false } = {}) {
  const stars = query.includes("*"), q = fold(query, caps, stars).out;
  if (!q.trim()) return [];
  const { out, map } = fold(text, caps, stars), found = [];
  for (let i = out.indexOf(q); i >= 0;) {
    const end = i + q.length;
    const ok = !whole || (!(letter(q[0]) && letter(out[i - 1])) && !(letter(q[q.length - 1]) && letter(out[end])));
    if (ok) found.push({ from: map[i], to: map[end - 1] + 1 });
    i = out.indexOf(q, ok ? end : i + 1);
  }
  return found;
}

// The words around a match, for the list of results: { before, match, after }, from the same paragraph,
// cut at whole words, with "…" where something was left out and markdown's marks taken away.
export function around(text, { from, to }, left = 45, right = 80) {
  const start = from ? text.lastIndexOf("\n", from - 1) + 1 : 0;
  let end = text.indexOf("\n", to);
  if (end < 0) end = text.length;
  const clean = s => s.replace(/\*+|\[\[|\]\]/g, "").replace(/\s+/g, " ");
  let before = clean(text.slice(start, from)).trimStart(), after = clean(text.slice(to, end)).trimEnd();
  if (before.length > left) before = "…" + before.slice(-left).replace(/^\S*\s/, "");
  if (after.length > right) after = after.slice(0, right).replace(/\s\S*$/, "") + "…";
  return { before, match: clean(text.slice(from, to)), after };
}
