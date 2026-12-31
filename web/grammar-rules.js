// Which of Harper's grammar rules Do Tell uses, and the small text rules around them. Pure, so they can be tested alone.
// Harper has about 970 rules, all on to begin with. Do Tell wants mistakes (it's for its, "could of"), not opinions:
// anything about style, spelling, spacing or layout is off, because Do Tell's own word lists and the Mac's spell check do that work,
// and so are the rules that kept marking good sentences in fiction.

const OFF_GROUPS = ["Style and Redundancy", "Initialisms", "Proper Nouns", "Regionalisms and Dialect"];
// In those groups, but about real mistakes ("the the", "an another").
const KEEP = new Set(["RepeatedWords", "AnAnother", "AnotherAn", "QuiteQuiet", "MoreBetter", "AsIfThough"]);
const OFF = [
  // Spelling and compounds: the spell check's job.
  "SpellCheck", "OkToOkay", "SplitWords", "MergeWords", "CompoundNouns", "OpenCompounds", "DisjointPrefixes", "OrthographicConsistency", "PhrasalVerbAsCompoundNoun",
  // Spacing, quotes and dots. A quote left open is normal when someone speaks for several paragraphs.
  "NoFrenchSpaces", "Spaces", "UseEllipsisCharacter", "EllipsisLength", "UnclosedQuotes", "OxfordComma", "Dashes", "QuoteSpacing", "NumericRangeEnDash",
  "DotInitialisms", "IntroCueCommaBeforeThanks", "SentenceCapitalization", "UseTitleCase", "CurrencyPlacement", "FootInchMinuteSecondSymbols", "DegreesKelvinSymbol",
  // What a character may say.
  "AvoidCurses", "BlacklistWhitelist", "Insensitive",
  // Wrong more often than right in a novel: "the road to here", Latin "te" taken for "the".
  "ToTwoToo", "MissingPreposition", "The",
];
// groups: {label: [rule, ...]}, all: every rule's name. Returns the names to switch off.
export function rulesOff(groups, all) {
  const off = new Set(OFF);
  for (const g of OFF_GROUPS) for (const r of groups[g] || []) if (!KEEP.has(r)) off.add(r);
  for (const r of all) if (/^Expand[A-Z]/.test(r)) off.add(r);   // "sec" for "second" and the like
  return all.filter(r => off.has(r));
}

// Harper misses some mistakes written with curly marks (it’s), so it is given straight ones.
// Each is one character for one character: every position stays the same.
export const plain = s => s.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"');
// A suggestion goes into the text with the kind of apostrophe that paragraph uses.
export const likeText = (fix, text) => (/[’“”]/.test(text) ? fix.replace(/'/g, "’") : fix);
// Harper writes `code marks` around the words it talks about.
export const tidy = m => m.replace(/`([^`]*)`/g, "“$1”").replace(/\s+/g, " ").trim();

// The sentence around a mark, roughly: enough to know the same mark again after the paragraph changes elsewhere.
export function sentenceAt(text, from, to) {
  const ends = /[.!?…]/;
  let a = from, b = to;
  while (a > 0 && !ends.test(text[a - 1])) a--;
  while (b < text.length && !ends.test(text[b])) b++;
  return text.slice(a, b).replace(/^[\s"'“”‘’*_]+|[\s"'“”‘’*_]+$/g, "");
}
// A short code for some text; the text itself isn't kept.
function code(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
// Words as the ignore codes see them: straight quotes, no italics or bold marks, single spaces, any case.
const bare = s => plain(s).replace(/[*_]/g, "").replace(/\s+/g, " ").toLowerCase();
// "Ignore in This Sentence" remembers the rule, the marked words and up to three words on each side of them,
// within their sentence. Rewording another part of the sentence, or the paragraph, keeps it ignored.
export function ignoreKey(text, hit) {
  const s = sentenceAt(text, hit.from, hit.to), at = s.indexOf(text.slice(hit.from, hit.to));
  const words = t => bare(t).split(" ").map(w => w.replace(/[^\p{L}\p{N}']/gu, "")).filter(Boolean);   // commas and the like don't count
  const before = words(s.slice(0, Math.max(0, at))).slice(-3).join(" "), after = words(s.slice(at + hit.to - hit.from)).slice(0, 3).join(" ");
  return code([hit.rule, bare(text.slice(hit.from, hit.to)), before, after].join("|"));
}
// Ignores made before 2026-12-31 remembered the whole sentence; they still count.
export const oldIgnoreKey = (text, hit) => code(plain([hit.rule, text.slice(hit.from, hit.to), sentenceAt(text, hit.from, hit.to)].join("|")));
export const ignoreKeys = (text, hit) => [ignoreKey(text, hit), oldIgnoreKey(text, hit)];

// Marks Harper gets wrong in fiction. "You guys are early", "you sons of dogs": a plural noun after "you"
// is taken for a verb that doesn't agree with it.
export function falseAlarm(text, hit) {
  return hit.rule === "PronounVerbAgreement" && /(^|[^\p{L}'])you\s+$/iu.test(bare(text.slice(0, hit.from)));
}
// The edit a suggestion makes, for a paragraph that starts at base.
export function changeFor(text, hit, fix, base = 0) {
  const word = likeText(fix.text, text);
  if (fix.kind === "insert") return { from: base + hit.to, to: base + hit.to, insert: word };
  return { from: base + hit.from, to: base + hit.to, insert: fix.kind === "remove" ? "" : word };
}
