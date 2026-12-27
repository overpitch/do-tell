// The pure part of taking fixed defects off the list by themselves. No editor or files here, so it can be tested alone.
//
// A defect is fixed when the wording it complains about is no longer in the chapter. "Not found" alone doesn't
// prove that: a defect may also quote a suggested replacement, words from another chapter, or wording that never
// matched. So the wording is first seen in the chapter as it stands (look), and only what was seen and has since
// gone counts as fixed (judge). A defect with no such wording is never judged, and waits for its author's tick.

import { quotesIn, plain, locate, wordsOf, sentences, SMALL } from "./defects.js";

// ---------- what each quote in a defect is for ----------
// A quote that proposes new wording comes after words like these, or before words like those.
const PROPOSES = /(?:should (?:be|read)|would (?:be|read)|could (?:be|say|read)|reads? better as|better as|better|needs? to be|make it|change (?:it )?to|(?:is|are) missing|missing|spelling is|use|try|add|put|say|write|as in)\s*:?\s*$/i;
const PROPOSED = /^\s*(?:would |also )?(?:fits?|works?|(?:reads|is|works) better(?! as)|keeps|avoids|removes|says what)\b/i;
// Quotes inside quotes can pair up wrongly; such a defect is judged only by wording seen in the chapter, and never cut.
const tangled = text => (text.match(/["“”]/g) || []).length % 2 === 1 || quotesIn(text).some(q => /^[\s:;,]|\s$/.test(q.phrase));
const letters = s => /[\p{L}\p{N}]/u.test(s);

// The defect's quotes, each with its part: "wrong" (the wording complained about), "new" (a suggestion), or
// "word" (a word singled out from a longer quote in the same defect).
export function roles(text) {
  const qs = quotesIn(text).map(q => ({ ...q, role: "wrong" }));
  qs.forEach((q, i) => {
    const prev = qs[i - 1], before = text.slice(prev ? prev.to : 0, q.from), after = text.slice(q.to);
    if (!letters(q.phrase)) q.role = "word";
    else if (PROPOSES.test(before) || PROPOSED.test(after)) q.role = "new";
    else if (prev && /:\s*$/.test(before) && !/[.!?;]\s/.test(before)) q.role = "new";       // "this": "that"
    else if (prev && prev.role === "new" && /^\s*(?:or|and)\s*$/.test(before)) q.role = "new";
  });
  // "(dusk)" or "(evening)" fits: the first is a suggestion too.
  for (let i = qs.length - 2; i >= 0; i--)
    if (qs[i].role === "wrong" && qs[i + 1].role === "new" && /^\s*or\s*$/.test(text.slice(qs[i].to, qs[i + 1].from))) qs[i].role = "new";
  const low = s => " " + words(s, {}).toLowerCase() + " ";
  for (const q of qs) if (q.role === "wrong" && qs.some(o => o !== q && o.role === "wrong" && o.phrase.length > q.phrase.length && low(o.phrase).includes(low(q.phrase)))) q.role = "word";
  return qs;
}

// ---------- comparing, as strictly as the defect calls for ----------
// how: { caps, punct, marks }: whether capitals, punctuation, and the * and _ of italics matter to this defect.
const CAPS = /\bcapital|\blower ?case|\bupper ?case/i;
const PUNCT = /\b(?:comma|period|full stop|question mark|exclamation|quot(?:e|es|ation)\b|colon|semicolon|dash|punctuation|apostrophe|hyphen)/i;
const LACKS = /\b(?:missing|needs?|no|without|lacks?|add|after|before)\b/i;
const MARKS = /\bitalic|\basterisk|\bmarkers?\b/i;
function words(s, how) {
  let t = plain(s, !how.marks).out;
  if (!how.punct) t = t.replace(/[^\p{L}\p{N}'\-*_#]+/gu, " ").replace(/(^|\s)['\-]+|['\-]+(?=\s|$)/g, "$1");
  if (!how.caps) t = t.toLowerCase();
  return t.replace(/\s+/g, " ").trim();
}
const inWord = c => !!c && /[\p{L}\p{N}]/u.test(c);
// Every place n is found in the chapter as whole words; each as the punctuation touching it, before and after.
function places(hay, n, how) {
  const k = `${+!!how.caps}${+!!how.punct}${+!!how.marks}`;
  const t = ((hay.ways ||= {})[k] ??= words(hay.doc, how)), out = [];
  for (let i = n ? t.indexOf(n) : -1; i >= 0; i = t.indexOf(n, i + 1)) {
    const a = t[i - 1], b = t[i + n.length];
    if ((inWord(n[0]) && inWord(a)) || (inWord(n[n.length - 1]) && inWord(b))) continue;
    out.push((a && !/[\s\p{L}\p{N}]/u.test(a) ? a : "") + "|" + (b && !/[\s\p{L}\p{N}]/u.test(b) ? b : ""));
  }
  return out;
}
const pieceOf = phrase => phrase.split(/…|\.{3,}/).map(s => s.trim()).sort((a, b) => b.length - a.length)[0] || "";
const bareEnd = s => s.replace(/[.,;:!?]+$/, "");

// The part of the wrong wording that the suggested wording changes, with a word on each side. So editing some
// other word of a long quote doesn't pass for a fix.
function core(x, y) {
  const a = bareEnd(x).split(" "), b = bareEnd(y).split(" "), n = Math.min(a.length, b.length);
  let p = 0, s = 0;
  while (p < n && a[p] === b[p]) p++;
  while (s < n - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  if (!p && !s) return "";
  const c = a.slice(Math.max(0, p - 1), a.length - s + 1);
  return c.length > 1 && c.length < a.length ? c.join(" ") : "";
}

// Words the defect quotes with and without a capital ("Pick one"): [["Bell", "bell"], …]
function mixedCaps(text) {
  if (!CAPS.test(text) && !/\bpick one\b/i.test(text)) return [];
  const by = new Map();
  for (const q of roles(text)) if (q.role !== "new") for (const w of q.phrase.match(/[\p{L}\p{N}]+/gu) || []) {
    const l = w.toLowerCase();
    if (!SMALL.has(l)) by.set(l, (by.get(l) || new Set()).add(w));
  }
  return [...by.values()].filter(s => s.size > 1).map(s => [...s]);
}
const bothWays = (hay, pairs) => pairs.some(p => p.filter(w => places(hay, w, { caps: true }).length).length > 1);

// Notes what a defect's wording looks like in the chapter now: { q: [what was seen for each quote], caps }.
// rec is what was noted before; anything already seen stays as it was. Returns rec itself when there's nothing new.
export function look(text, hay, rec) {
  const qs = roles(text), had = (rec && rec.q) || [], q = qs.map((_, i) => had[i] || 0);
  let news = false;
  qs.forEach((x, i) => {
    if (x.role !== "wrong" || q[i]) return;
    const y = qs[i + 1] && qs[i + 1].role === "new" && !/…|\.{3}/.test(qs[i + 1].phrase) ? qs[i + 1].phrase : "";
    const piece = pieceOf(x.phrase), same = f => y && f(bareEnd(piece)) === f(bareEnd(y));
    const how = { marks: MARKS.test(text) || undefined };
    if (CAPS.test(text) || same(s => words(s, how))) how.caps = true;
    if (PUNCT.test(text) || same(s => words(s, { ...how, caps: true }))) how.punct = true;
    for (const full of [words(piece, how), bareEnd(words(piece, how))]) {
      const at = places(hay, full, how);
      if (!at.length) continue;
      const c = y ? core(full, words(y, how)) : "";
      q[i] = { how, n: c && places(hay, c, how).length === 1 ? c : full };
      // "… wants a comma behind it": then what counts is the punctuation next to it.
      if (how.punct && at.length === 1 && LACKS.test(text)) q[i].by = at[0];
      news = true;
      break;
    }
  });
  const pairs = rec && rec.caps ? [] : mixedCaps(text), caps = (rec && rec.caps) || (pairs.length && bothWays(hay, pairs)) || false;
  if (!news && caps === ((rec && rec.caps) || false)) return rec || null;
  return { q, caps };
}
const there = (hay, s) => { const at = places(hay, s.n, s.how); return s.by === undefined ? at.length > 0 : at.includes(s.by); };

// Wording never seen in the chapter: is it certain that nothing like it is there? It must be long enough to tell,
// share few words with any passage (it may only have been quoted loosely), and not come from another chapter.
function certainlyGone(phrase, hay, elsewhere) {
  const want = new Set(wordsOf(phrase)), all = (phrase.match(/[\p{L}\p{N}]+/gu) || []).length;
  if (all < 4 || want.size < 3 || locate(hay, phrase)) return false;
  const list = sentences(hay);
  for (let i = 0; i < list.length; i++) {
    const near = new Set([...list[i].words, ...(list[i + 1] ? list[i + 1].words : [])]);
    if ([...want].filter(w => near.has(w)).length >= want.size * 0.6) return false;
  }
  return !elsewhere(phrase);
}

// A defect's sentences, as places in its text. A full stop inside a quote doesn't end one, unless it's the quote's last.
function sentencesOf(text) {
  const qs = quotesIn(text), out = [], re = /[.!?…]["”'’)*_]*\s+(?=["“'‘(*\p{Lu}\p{N}])/gu;
  let from = 0, m;
  while ((m = re.exec(text))) {
    const end = m.index + m[0].length;
    if (qs.some(q => m.index >= q.from && m.index + m[0].trimEnd().length < q.to)) continue;
    out.push({ from, to: end }); from = end;
  }
  out.push({ from, to: text.length });
  return out;
}
// Sentences that only make sense together: then none is dropped on its own.
const TIED = /\b(?:both|either|neither|clash|contradict\w*|twice|inconsistent|pick one|the same)\b/i;

// Is a defect fixed, given what was seen of it (rec, from look)? elsewhere(phrase) says whether another chapter has it.
// Returns { is: "open" }, { is: "fixed" }, or { is: "part", text, dropped }: some of its sentences are out of date,
// and text is the defect without them.
export function judge(text, hay, rec, elsewhere = () => false) {
  const open = { is: "open" };
  if (!hay.doc.trim()) return open;
  if (rec && rec.caps) return bothWays(hay, mixedCaps(text)) ? open : { is: "fixed" };
  if (mixedCaps(text).length) return open;
  const qs = roles(text), parts = sentencesOf(text), knotted = tangled(text);
  // Each part starts at a sentence that quotes something wrong; plain sentences after it explain it.
  const groups = [];
  for (const s of parts) {
    const mine = qs.map((q, i) => ({ q, s: rec && rec.q[i] })).filter(x => x.q.role === "wrong" && x.q.from >= s.from && x.q.from < s.to);
    const claims = /\bstill (?:in|there|here|on|says?|reads?)\b/i.test(text.slice(s.from, s.to));
    const seen = mine.filter(x => x.s), unseen = mine.filter(x => !x.s);
    const gone = x => !knotted && ((claims && !locate(hay, x.q.phrase)) || certainlyGone(x.q.phrase, hay, elsewhere));
    let is = "";
    if (seen.some(x => there(hay, x.s))) is = "live";
    else if (seen.length) is = "gone";
    else if (unseen.length) is = unseen.every(gone) ? "gone" : "unsure";
    if (!is && /^(?:also|separately|another)\b/i.test(text.slice(s.from, s.to))) is = "live";
    if (is || !groups.length) groups.push({ from: s.from, to: s.to, is }); else groups[groups.length - 1].to = s.to;
  }
  const gone = groups.filter(g => g.is === "gone");
  if (!gone.length) return open;
  if (!groups.some(g => g.is === "live")) {
    // A sentence that couldn't be checked holds the defect back, unless something it says was seen and has gone.
    return groups.some(g => g.is === "unsure") && !(rec && rec.q.some(Boolean)) ? open : { is: "fixed" };
  }
  if (knotted || TIED.test(text.replace(/["“][^"“”]*["”]/g, ""))) return open;
  const cut = (keep) => groups.filter(g => (g.is === "gone") !== keep).map(g => text.slice(g.from, g.to)).join("").trim();
  return { is: "part", text: cut(true), dropped: cut(false) };
}
// Does the chapter hold any of the wording a defect complains about?
export const stillThere = (text, hay) => { const r = look(text, hay, null); return !!r && (r.caps || r.q.some(Boolean)); };
