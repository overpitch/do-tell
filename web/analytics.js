// Author analytics: sentence rhythm, overused words and close repeats, and
// repeated sentence openings. Pure functions (no page code), so they can be
// tested on their own. Positions are offsets into the chapter text, so the
// editor can jump to them and mark them.

const WORD = /[A-Za-z’']+/g;
const DATELINE = /^\*\*[^*]+\*\*$/;

// Short words that carry little meaning; never reported as overused or repeated.
const STOP = new Set((
  "a about above after again against all almost also am an and any are aren't as at be because been before being below " +
  "between both but by can can't could couldn't did didn't do does doesn't doing don't down during each even ever every few for from " +
  "further get got had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how " +
  "i i'd i'll i'm i've if in into is isn't it it's its itself just let's like made make me more most much must my myself no nor not " +
  "now of off oh ok okay on once one only or other ought our ours ourselves out over own really same said say says she she'd she'll " +
  "she's should shouldn't so some still such than that that's the their theirs them themselves then there there's these they " +
  "they'd they'll they're they've this those though through to too two under until up upon us very was wasn't way we we'd we'll " +
  "we're we've well were weren't what what's when where which while who whom why will with won't would wouldn't yeah yes yet you " +
  "you'd you'll you're you've your yours yourself asked replied told back"
).split(" "));

const ABBREV = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|St|Lt|Col|Gen|Sgt|Capt|Maj|Sen|Rep|Gov|Prof|Rev|vs|etc|e\.g|i\.e|Jr|Sr)\.$/;
// "No." is short for "number" only before a digit. After initials such as "U.S." the sentence goes on,
// unless the next word is one that usually starts a new one ("in the U.S. He left.").
const NUMBER = /(?:^|\s)No\.$/, INITIALS = /(?:^|[^A-Za-z])(?:[A-Z]\.){2,}$/;
const STARTER = /^\s+[“"*‘]*(?:I|He|She|It|We|You|They|The|A|An|This|That|These|Those|There|His|Her|Its|Our|My|Your|Their|But|And|So|If|When|Then|What|Who|Why|How|Where|No|Yes|Not|In|On|At|As|For|After|Before)(?![A-Za-z])/;
function goesOn(line, at) {
  const before = line.slice(0, at), after = line.slice(at);
  return ABBREV.test(before) || (NUMBER.test(before) && /^\s+\d/.test(after)) || (INITIALS.test(before) && /^\s+\S/.test(after) && !STARTER.test(after));
}

const norm = w => w.toLowerCase().replace(/’/g, "'").replace(/'s$/, "").replace(/^'+|'+$/g, "");

// ---------- sentences ----------
// Returns [{from, to, words, first, firstFrom, firstTo, dialog}] in document order.
export function sentences(text) {
  const out = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (t && !DATELINE.test(t)) {
      const ends = /[.!?]+(?:\*+)?[”"’')\]]*(?=\s|$)/g;
      let start = 0, m;
      const cut = [];
      while ((m = ends.exec(line))) {
        if (goesOn(line, m.index + 1)) continue;
        cut.push(m.index + m[0].length);
      }
      if (!cut.length || cut[cut.length - 1] < line.trimEnd().length) cut.push(line.trimEnd().length);
      for (const end of cut) {
        const seg = line.slice(start, end);
        const lead = seg.length - seg.trimStart().length;
        const s = { from: lineStart + start + lead, to: lineStart + end };
        const words = [...seg.matchAll(WORD)];
        if (words.length) {
          s.words = words.length;
          s.first = norm(words[0][0]);
          s.firstFrom = lineStart + start + words[0].index;
          s.firstTo = s.firstFrom + words[0][0].length;
          s.dialog = /^[“"*]/.test(seg.trimStart());
          out.push(s);
        }
        start = end;
      }
    }
    lineStart += line.length + 1;
  }
  return out;
}

// ---------- rhythm ----------
// A "same-length run" is 4 or more sentences in a row whose lengths are all
// within 3 words of each other (each at least 6 words long), which can make
// prose sound monotonous.
export function rhythm(sents, { runMin = 4, spread = 3, minWords = 6 } = {}) {
  const n = sents.length;
  if (!n) return { count: 0, mean: 0, sd: 0, min: 0, max: 0, runs: [] };
  const lens = sents.map(s => s.words);
  const mean = lens.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  const runs = [];
  let i = 0;
  while (i < n) {
    let lo = lens[i], hi = lens[i], j = i + 1;
    // Short lines (mostly quick dialog) don't count: runs of those are normal.
    if (lens[i] < minWords) { i++; continue; }
    while (j < n && lens[j] >= minWords && Math.max(hi, lens[j]) - Math.min(lo, lens[j]) <= spread) { lo = Math.min(lo, lens[j]); hi = Math.max(hi, lens[j]); j++; }
    if (j - i >= runMin) { runs.push([i, j - 1]); i = j; } else i++;
  }
  return { count: n, mean, sd, min: Math.min(...lens), max: Math.max(...lens), runs };
}

// ---------- words ----------
// Every word with its position. Proper nouns (words that are almost always
// capitalized mid-sentence, like character names) are left out of the word
// lists, since names are meant to repeat.
export function wordList(text) {
  const out = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    if (!DATELINE.test(line.trim())) {
      for (const m of line.matchAll(WORD)) {
        const before = line.slice(0, m.index).trimEnd();
        const sentenceStart = !before || /[.!?:“"*]$/.test(before);
        out.push({ w: norm(m[0]), from: lineStart + m.index, to: lineStart + m.index + m[0].length,
          cap: /^[A-Z]/.test(m[0]), midCap: /^[A-Z]/.test(m[0]) && !sentenceStart, mid: !sentenceStart });
      }
    }
    lineStart += line.length + 1;
  }
  return out;
}

// Words that look like names: capitalized in at least 80% of the places they
// appear mid-sentence (counted across the whole book when given).
export function properNouns(lists) {
  const mid = new Map(), cap = new Map();
  for (const list of lists) for (const t of list) {
    if (!t.mid) continue;
    mid.set(t.w, (mid.get(t.w) || 0) + 1);
    if (t.midCap) cap.set(t.w, (cap.get(t.w) || 0) + 1);
  }
  const names = new Set();
  for (const [w, n] of mid) if ((cap.get(w) || 0) / n >= 0.8) names.add(w);
  return names;
}

const countable = (t, names) => t.w.length >= 3 && !STOP.has(t.w) && !names.has(t.w);

export function counts(list, names) {
  const c = new Map();
  for (const t of list) if (countable(t, names)) c.set(t.w, (c.get(t.w) || 0) + 1);
  return c;
}

// Most-used words in this chapter, with how that compares with the rest of the book.
// bookCounts/bookWords: totals for the whole book (including this chapter).
export function overused(chCounts, chWords, bookCounts, bookWords, top = 15) {
  const rows = [];
  for (const [w, n] of chCounts) {
    if (n < 3) continue;
    const restN = (bookCounts.get(w) || n) - n, restWords = bookWords - chWords;
    const ratio = restWords > 0 && restN > 0 ? (n / chWords) / (restN / restWords) : null;
    rows.push({ w, n, per1000: 1000 * n / Math.max(1, chWords), ratio, onlyHere: restWords > 0 && restN <= 0 });
  }
  rows.sort((a, b) => b.n - a.n || a.w.localeCompare(b.w));
  return rows.slice(0, top);
}

// Close repeats: the same word again within `gap` words (e.g. "the old door ... the door").
// Returns [{w, a: {from,to}, b: {from,to}}].
export function echoes(list, names, gap = 40) {
  const last = new Map(), out = [];
  list.forEach((t, i) => {
    if (!countable(t, names) || t.w.length < 4) return;
    const p = last.get(t.w);
    if (p !== undefined && i - p <= gap) out.push({ w: t.w, a: list[p], b: t });
    last.set(t.w, i);
  });
  return out;
}

// ---------- openings ----------
// Which words start sentences most often, and back-to-back sentences that
// start with the same word ("He ... He ...").
export function openings(sents, top = 8) {
  const c = new Map();
  for (const s of sents) c.set(s.first, (c.get(s.first) || 0) + 1);
  const common = [...c].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top)
    .map(([w, n]) => ({ w, n, share: n / Math.max(1, sents.length) }));
  const repeats = [];
  for (let i = 1; i < sents.length; i++)
    if (sents[i].first === sents[i - 1].first && !(sents[i].dialog && sents[i - 1].dialog && sents[i].words <= 2))
      repeats.push(i);
  return { common, repeats };
}
