// What a chapter says about its characters, found with plain rules: no AI, nothing leaves the computer. Pure, so it
// can be tested alone. It only suggests: the author adds or skips each one (see checklistpanel.js).
//
// It looks for three things:
//  - words set beside a name: "Mara Voss, the harbor pilot," or "his sister Mara" or "I'm Mara Voss, and I'm the pilot"
//  - ages: "in her early 30s", "fifty-ish", "about 31 years old"
//  - looks and build: "a tall man with a gray beard", "her red braid"
// Who it's about is the name in the same sentence, or, after "he" or "she", the only one named just before. When the
// text doesn't say, the suggestion has no page, and the author is asked who it is.

import { findQuote } from "./bible.js";

const low = s => s.toLowerCase(), words = s => s.split(" ").join("|");
const W = (list, end = "") => new RegExp(`(?<![\\p{L}\\p{N}-])(?:${words(list)})${end}(?![\\p{L}\\p{N}])`, "iu");
const COLOR = "black dark raven brown chestnut blond blonde blonds fair golden red auburn ginger copper gray grey graying greying silver white snowy sandy";
const HAIR = W("hair haired hairline curls curly braid braids ponytail beard bearded mustache moustache stubble bald balding bangs sideburns eyebrows");
const LOOKS = W("freckles freckled scar scars scarred tattoo tattoos tattooed birthmark wrinkles wrinkled dimple dimples complexion skinned glasses spectacles eyeglasses eyepatch limp limps limped clean-shaven unshaven");
const FAIR = new RegExp(`(?<![\\p{L}])(?:handsome|pretty|beautiful|ugly|homely|attractive) (?:\\p{L}+ )?(?:man|woman|boy|girl|guy|fellow|lady|kid|face)(?![\\p{L}])`, "iu");
const EYES = new RegExp(`(?<![\\p{L}])(?:${words(COLOR + " blue green hazel amber pale")})(?:[- ]\\p{L}+)?[- ]eye[sd]?(?![\\p{L}])|(?<![\\p{L}])(?:one-eyed|cross-eyed)(?![\\p{L}])`, "iu");
const BIG = "fat heavy heavyset overweight stout portly plump burly stocky chubby obese", THIN = "thin slim slender skinny gaunt lean wiry bony lanky slight petite";
const BUILD = W(`${BIG} ${THIN} tall taller short muscular athletic broad-shouldered hulking brawny large big huge towering tiny`);
const PERSON = "(?:man|woman|boy|girl|guy|fellow|lady|gentleman|figure|person|kid|teenager|soldier|guard|officer|agent|doctor|nurse|slave|sailor|clerk|stranger)";
const KIN = W("wife husband mother father son daughter sister brother aunt uncle cousin niece nephew grandmother grandfather grandson granddaughter widow widower twin fiancé fiancée stepson stepdaughter stepmother stepfather");
const TENS = "twenties thirties forties fifties sixties seventies eighties nineties";
const DEC = `(?:\\d0['’]?s|${words(TENS)}|teens)`, NUMS = "(?:\\d{1,3}|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)";
const PART = "(?:(?:early|mid|middle|late)(?:[- ]to[- ](?:mid|late))?[- ])?";
const AGE = new RegExp(`(?<![\\p{L}\\p{N}])(?:in (?:his|her|their) ${PART}${DEC}(?:[- ](?:to|or)[- ]${PART}${DEC})?|(?:about |around |almost |nearly |maybe |some )?${NUMS}[- ]years?[- ]old|${NUMS}[- ](?:ish|something)|aged ${NUMS}|(?:middle-aged|elderly|teenaged?))(?![\\p{L}\\p{N}])`, "iu");
const YOUNG = /(?<![\p{L}])(?:young|younger|old|older|elder|eldest|youngest|oldest)(?![\p{L}])/iu;
// Someone's age or looks at another time, or only in someone's mind.
const NOT_NOW = /\b(?:when|since|until|before|by the time|used to|if|as though|as if|would|once|years ago|back then|remember\w*|as a (?:boy|girl|child))\b/i;

const label = s => (AGE.test(s) ? "Age" : EYES.test(s) && !HAIR.test(s) ? "Eyes" : HAIR.test(s) || LOOKS.test(s) || FAIR.test(s) ? "Looks" : BUILD.test(s) ? "Build" : YOUNG.test(s) ? "Age" : KIN.test(s) ? "Family" : "Work");

// ---------- the text, in sentences ----------
const isDateLine = l => /^\*\*[^*]+\*\*$/.test(l.trim());
function sentences(text) {
  const out = [];
  let para = 0;
  for (const p of text.matchAll(/[^\n]+/g)) {
    para++;
    if (isDateLine(p[0]) || /^#/.test(p[0])) continue;
    for (const s of p[0].matchAll(/(?:[^.!?…]|(?<=\b(?:Dr|Mr|Mrs|Ms|Prof|St|Capt|Col|Gen|Lt|Sgt|\p{Lu}))\.|\.(?=[^\s"”’*]))+(?:[.!?…]+["”’'*]*\s*|$)/gu)) {
      if (s[0].trim()) out.push({ from: p.index + s.index, to: p.index + s.index + s[0].length, text: s[0], para });
    }
  }
  return out;
}
// The same text with the full stops of "Mr." and "U.S." taken out, letter for letter, so they don't end anything.
const unstop = t => t.replace(/(?<![\p{L}])(?:Dr|Mr|Mrs|Ms|Prof|St|Capt|Col|Gen|Lt|Sgt|Jr|Sr|\p{Lu})\.(?=\S|[ \u00a0]\S)/gu, m => m.slice(0, -1) + "·");
// Is it a man or a woman, going by "he" and "she" in sentences that name nobody else? Map(page -> "he" or "she").
function sexes(ss, people) {
  const n = new Map(), out = new Map();
  for (const s of ss) {
    const here = new Set(people.filter(h => h.from >= s.from && h.to <= s.to).map(h => h.page));
    if (here.size !== 1) continue;
    const [p] = here, c = n.get(p) || [0, 0];
    c[0] += (s.text.match(/\b(?:he|his|him|himself)\b/gi) || []).length; c[1] += (s.text.match(/\b(?:she|her|hers|herself)\b/gi) || []).length;
    n.set(p, c);
  }
  for (const [p, [he, she]] of n) if (he > 2 * she) out.set(p, "he"); else if (she > 2 * he) out.set(p, "she");
  return out;
}
// Inside quotation marks at this place? Someone else may be talking about someone else.
const spoken = (text, at) => { const line = text.slice(text.lastIndexOf("\n", at - 1) + 1, at); return line.lastIndexOf("“") > line.lastIndexOf("”"); };

// The part of a sentence around a found word that reads alone: from the mark or joining word before it to the one
// after, and no more than a dozen words.
const EDGE = /[,;:—–()“”"]|\.{3}|…| (?:and|but|while|as|who|whose|which|that|when|where|then|said|asked|cleared|looked|turned|walked|stood|sat|leaned|smiled|nodded|shook|raised|started) /gi;
function clause(s, from, to) {
  let a = 0, z = s.length;
  for (const m of s.matchAll(EDGE)) {
    if (m.index + m[0].length <= from) a = m.index + m[0].length;
    else if (m.index >= to) { z = m.index; break; }
  }
  // "gray and thin" or "a scar and a beard": a joining word between two found words doesn't cut there.
  let part = s.slice(a, z);
  const lead = part.length - part.trimStart().length;
  part = part.trim().replace(/[.!?…\s]+$/, "");
  a += lead;
  const said = /^(?:said|asked|answered|replied|announced|called|cried|yelled|whispered|muttered|came|and|but|as|while) /i.exec(part);
  if (said) { a += said[0].length; part = part.slice(said[0].length); }
  const list = [...part.matchAll(/\S+/g)];
  if (list.length > 14) {
    const i = Math.max(0, list.findIndex(w => a + w.index + w[0].length > from) - 6), last = list[Math.min(list.length - 1, i + 12)];
    a += list[i].index; part = part.slice(list[i].index, last.index + last[0].length);
  }
  part = part.replace(/(?: (?:a|an|the|at|of|in|on|to|with|for|from|by|into|his|her|their|its))+$/i, "");
  return { at: a, words: part };
}

// Suggestions from one chapter: [{ page (or null), label, quote, from, to }], in the chapter's order. find is a nameFinder
// for the wiki's pages, and isPerson says which pages are characters.
export function harvest(text, find, isPerson) {
  const out = [], all = find(text), people = all.filter(h => isPerson(h.page) && !isDateLine(text.slice(text.lastIndexOf("\n", h.from) + 1, (text.indexOf("\n", h.from) + 1 || text.length + 1) - 1)));
  const soft = unstop(text), ss = sentences(soft), sex = sexes(ss, people);
  const add = (page, kind, from, words) => {
    const raw = text.slice(from, from + words.length), quote = raw.replace(/\*/g, "").replace(/\s+/g, " ").trim();
    if (quote.length < 4 || quote.split(" ").length > 16) return;
    const to = from + words.length, over = out.find(o => o.from < to && o.to > from && (o.page === page || !o.page || !page));
    if (over) { if (!over.page && page) Object.assign(over, { page, label: kind, quote, from, to }); return; }
    out.push({ page, label: kind, quote, from, to });
  };

  // ---------- beside a name ----------
  const STOP = "(?=[,.;:!?—–()“”\"…]| who | and | but | because | while | when | where | as |$|\\n)";
  for (const h of people) {
    const after = soft.slice(h.to, h.to + 160), before = soft.slice(Math.max(0, h.from - 80), h.from), talking = spoken(text, h.from);
    const called = talking && /“$/.test(before);   // “John, the pilot is late”: spoken to, not described
    // "Mara Voss, the harbor pilot," and "Mara, one of the pilots"
    let m = !called && new RegExp(`^(?: here| speaking)?, ((?:the|a|an|his|her|their|our|one of) (?:[^,.;:!?—–()“”"…\\n]{3,110}?))${STOP}`, "iu").exec(after);
    if (m && !/^(?:the|a|an) (?:moment|minute|second|while|few|bit|little|same|other|way|day|night|first time|next)\b/i.test(m[1])) add(h.page, label(m[1]), h.to + m[0].length - m[1].length, m[1]);
    // "Greg Dunn, Harbor Section Chief." on a sign or in an introduction
    m = /^, ((?:from (?:the )?)?\p{Lu}[\p{L}&-]*(?: (?:of|for|the|and|\p{Lu}[\p{L}&-]*))*(?:, \p{Lu}{2,})?)(?=[.”"])/u.exec(after);
    if (m && talking && !find(m[1]).some(n => isPerson(n.page))) add(h.page, "Work", h.to + 2, m[1]);
    // "I'm Mara Voss, and I'm the pilot" or "and I work for the harbor"
    m = /^[^.!?\n]{0,12}? (?:and )?(I(?:’|'| a)m (?:the|a|an) [^.!?\n”]{3,90}|I work [^.!?\n”]{3,90})/u.exec(after);
    if (m && /(?:I(?:’|'| a)m|name is) $/.test(before)) add(h.page, "Work", h.to + m[0].length - m[1].length, m[1]);
    // "I am Mara Voss, pilot of the second boat"
    m = /^[,!.] ((?!and |but |I |we |the |one )\p{L}[^.!?\n”]{3,90})/u.exec(after);
    if (m && /(?:I(?:’|'| a)m|name is) (?:\p{Lu}[\p{L}’'-]* )*$/u.test(before) && / of /.test(m[1])) add(h.page, "Work", h.to + 2, m[1]);
    // "the harbor pilot, Mara Voss" and "Mara is the pilot"
    m = /(?<![\p{L}])((?:the|our|his|her) (?:[\p{L}’'-]+ ){0,4}[\p{L}’'-]+), $/iu.exec(before);
    if (m && /[.“”"—]\s*$|^$|\b(?:said|asked|announced|from|by|to|with|is|was) $/.test(before.slice(0, m.index).slice(-12)) && !find(m[1]).some(n => isPerson(n.page))) add(h.page, label(m[1]), h.from - m[0].length, m[1]);
    m = new RegExp(`^(?: here)? (?:is|was) ((?:the|a|an|our|my|his|her) [^,.;:!?—–()“”"…\\n]{3,80}?)${STOP}`, "iu").exec(after);
    if (m && !/^(?:a|an|the) (?:bit|little|few|same|one)\b/i.test(m[1])) add(h.page, label(m[1]), h.to + m[0].length - m[1].length, m[1]);
    // "his sister Mara", "the large pilot Mara"
    m = /(?<![\p{L}])((?:[Tt]he|[Hh]is|[Hh]er|[Tt]heir|[Mm]y|[Oo]ur) \p{Ll}[\p{L}-]+ (?:[\p{L}-]+ ){0,2})$/u.exec(before);
    // "the hostage Mara saw" isn't Mara, and nor is "in the dark Mara".
    if (m && !/\b(?:of|with|to|and|at|in|on|for|that|than|when|as|then|but|from|by|while|because|where|if|so|until|before|after|behind|beside|near|past|over|under|around|about|like|toward|towards|is|was|name|closed|opened|dark|night|morning|time|day|end|way|room|thoughts)\b/.test(m[1])
      && (!/^(?:my|our) /i.test(m[1]) || KIN.test(m[1])) && !(/^the /i.test(m[1]) && /^ (?:\p{Ll}+ed|heard|saw|had|was|is|has|knew|took|made|gave|told|found|left|brought|wanted|could|would|might)(?![\p{L}])/u.test(after))) { const s = m[1] + text.slice(h.from, h.to); add(h.page, label(m[1].trim()), h.from - m[1].length, s); }
  }

  // ---------- ages, looks and build ----------
  let last = [], lastPara = 0, talked = [], talkedPara = 0;   // named last in the telling, and in what someone says
  for (const s of ss) {
    const here = people.filter(h => h.from >= s.from && h.to <= s.to), plain = s.text;
    if (s.para > lastPara + 1) last = [];
    const talk = at => spoken(text, s.from + at);
    // Only someone at hand: the one name in the sentence, the nearest before the words, or whoever "she" was just now.
    const wrongSex = (page, own) => sex.has(page) && /^(?:he|his|she|her)$/i.test(own) && sex.get(page) !== (/^sh?e|^her/i.test(own) ? "she" : "he");
    const fits = (page, own) => (page && !(own && wrongSex(page, own)) ? page : null);
    const who = (at, own) => {
      const near = here.filter(h => talk(h.from - s.from) === talk(at)), names = new Set(near.map(h => h.page));
      if (own) { const h = near.filter(h => h.to <= s.from + at).pop(); if (h) return fits(h.page, own); const was = talk(at) ? (talkedPara === s.para ? talked : []) : last; return was.length === 1 && !near.length ? fits(was[0], own) : null; }
      return names.size === 1 ? [...names][0] : null;
    };
    const tests = [["Age", AGE, true], ["Eyes", EYES, true], ["Looks", HAIR, true], ["Looks", LOOKS, true], ["Looks", FAIR, true], ["Build", BUILD, false]];
    for (const [kind, rx, sure] of tests) for (const m of plain.matchAll(new RegExp(rx.source, "giu"))) {
      const to = m.index + m[0].length, c = clause(plain, m.index, to), lead = plain.slice(0, m.index);
      if (NOT_NOW.test(lead) || (talk(m.index) && !sure)) continue;
      const body = new RegExp(`(?<![\\p{L}])${PERSON}(?![\\p{L}])`, "iu").test(c.words), poss = (/(?<![\p{L}])(?:his|her|their|he|she|they)(?![\p{L}])/iu.exec(c.words) || [""])[0];
      // "a tall ship" and "thick black hair on the brush" say nothing about anyone.
      if (kind === "Build" && !new RegExp(`(?:${rx.source})(?:[, -]+(?:\\p{L}+[- ]){0,2})${PERSON}(?![\\p{L}])`, "iu").test(c.words) && !/\b(?:he|she) (?:was|is) /i.test(c.words)) continue;
      if (kind === "Looks" && !body && !poss && !here.length && !talk(m.index)) continue;
      if (/\b(?:my|your|our) /i.test(c.words) || /\bhair (?:shafts?|on the)\b/i.test(c.words)) continue;
      if (kind === "Looks" && /\b(?:his|her) (?:\p{L}+ )?(?:hair|beard)\b/iu.test(c.words) && !W(COLOR + " long short cropped curly thick thinning wavy straight shaved bald braided pulled tied").test(c.words)) continue;
      // "a man with gray curls" is someone not named yet, even with others in the sentence.
      // "A nurse cut her hair" describes someone else than the nurse.
      const st = new RegExp(`(?<![\\p{L}])(?:a|an|the|another) (?:[\\p{L}-]+ ){0,3}${PERSON}(?![\\p{L}])`, "iu").exec(c.words);
      const spot = m.index - c.at, stranger = st && ((spot >= st.index && spot < st.index + st[0].length) || new RegExp("^ (?:with|in|whose|had|has|was|wore|showed)(?![\\p{L}])", "u").test(c.words.slice(st.index + st[0].length)));
      if (kind === "Looks" && !stranger && !poss && (st || !here.length) && !talk(m.index)) continue;
      let page = stranger ? null : who(m.index, poss);
      if (stranger) {
        // The first name after it, set in quotation marks or right behind: 'the man behind the sign "Ray Dunn, Pilot"'.
        const tag = here.find(h => h.from > s.from + to && /(?:placard|badge|name ?tag|sign|label|name ?plate|card|named|called)[^.]*$/i.test(text.slice(s.from + to, h.from)));
        const beside = people.find(h => h.from >= s.from + c.at + c.words.length && /^,? *$/.test(text.slice(s.from + c.at + c.words.length, h.from)));
        page = tag ? tag.page : beside ? beside.page : null;
      }
      add(page, kind, s.from + c.at, c.words);
    }
    // "She was a pilot."
    const is = /^[“\s]*(he|she)(?:’s| is| was) ((?:a|an|the) (?!bit|little|few|lot|moment|same|one|only|first|last)[\p{L}’'-]+(?: [\p{L}’'-]+){0,8}?)(?=[,.;:!?—”…]| who | and | but | because | when | while |$)/iu.exec(plain);
    if (is) { const at = is[0].length - is[2].length, page = who(at, is[1]); if (page) add(page, label(is[2]), s.from + at, is[2]); }
    if (new RegExp(`(?<![\\p{L}])(?:a|the) (?:[\\p{L}-]+ )?(?:man|woman|boy|girl)(?![\\p{L}])`, "iu").test(plain) && !here.length) last = [];
    const inTalk = [...new Set(here.filter(h => spoken(text, h.from)).map(h => h.page))];
    if (inTalk.length) { talked = inTalk; talkedPara = s.para; }
    const named = [...new Set(here.filter(h => !spoken(text, h.from)).map(h => h.page))];
    if (named.length) { last = named; lastPara = s.para; }
    else if (s.para !== lastPara && lastPara && s.para > lastPara) last = last.length === 1 ? last : [];
  }
  return out.sort((x, y) => x.from - y.from);
}

// ---------- what may clash ----------
const numberOf = w => {
  if (/^\d+$/.test(w)) return +w;
  const ones = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "), tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
  return low(w).split(/[- ]/).reduce((n, x) => n + (tens.includes(x) ? (tens.indexOf(x) + 2) * 10 : ones.indexOf(x) + 1), 0);
};
// The ages some words allow, as [least, most], or null: "early 30s" is 30 to 34, "50-ish" is 46 to 55.
export function ageRange(s) {
  s = low(s).replace(/’/g, "'");
  const decs = [...s.matchAll(new RegExp(`(?:(early|mid|middle|late)[- ](?:to[- ](?:mid|late)[- ])?)?(\\d0'?s|${words(TENS)}|teens)`, "g"))];
  if (decs.length) {
    const spans = decs.map(([, part, d]) => { const n = d === "teens" ? 10 : /^\d/.test(d) ? parseInt(d) : (TENS.split(" ").indexOf(d) + 2) * 10; return part === "early" ? [n, n + 4] : /^mid/.test(part || "") ? [n + 3, n + 7] : part === "late" ? [n + 6, n + 9] : [n, n + 9]; });
    return [Math.min(...spans.map(x => x[0])), Math.max(...spans.map(x => x[1]))];
  }
  let m = new RegExp(`(${NUMS})[- ](ish|something)`).exec(s);
  if (m) { const n = numberOf(m[1]); return m[2] === "ish" ? [n - 4, n + 5] : [n, n + 9]; }
  m = new RegExp(`(about |around |almost |nearly |maybe |some )?(?:aged )?(?<![\\p{L}\\p{N}])(${NUMS})(?:[- ]years?[- ]old|$|[;,.])`, "u").exec(s.trim());
  if (m) { const n = numberOf(m[2]), r = m[1] ? 3 : 1; return n ? [n - r, n + r] : null; }
  return /middle-aged/.test(s) ? [40, 62] : /elderly/.test(s) ? [62, 120] : null;
}
const group = (s, sets) => new Set(sets.flatMap((g, i) => (W(g).test(s) ? [i] : [])));
const HUES = ["black dark raven", "brown chestnut", "blond blonde fair golden sandy", "red auburn ginger copper", "gray grey graying greying silver white snowy"];
const apart = (a, b) => a.size && b.size && ![...a].some(x => b.has(x));
// Only the words about the hair itself: "a red cap over black hair" is black.
const hairPart = s => [...s.matchAll(new RegExp(`(?:[\\p{L}-]+ ){0,3}(?:hair(?:ed)?|curls|braids?|beard|ponytail)(?![\\p{L}])(?: (?:was|is) [\\p{L}-]+)?`, "giu"))].map(m => m[0]).join(" ");
// Do two descriptions of the same person not go together? Plain cases only.
export function clashes(kind, a, b) {
  if (kind === "Age") {
    const x = ageRange(a), y = ageRange(b);
    if (x && y) return x[0] > y[1] || y[0] > x[1];
    const young = s => /\byoung\b/i.test(s), old = (s, r) => /\b(?:old man|old woman)\b/i.test(s) || (r && r[0] >= 50);
    return (young(a) && old(b, y)) || (young(b) && old(a, x));
  }
  if (kind === "Eyes") return !!apart(group(a, ["blue", "green", "hazel amber", "brown dark black", "gray grey"]), group(b, ["blue", "green", "hazel amber", "brown dark black", "gray grey"]));
  if (kind === "Build") return !!(apart(group(a, [BIG, THIN]), group(b, [BIG, THIN])) || apart(group(a, ["tall taller towering", "short tiny petite"]), group(b, ["tall taller towering", "short tiny petite"])));
  if (kind === "Looks") {
    const bald = s => W("bald balding").test(s), full = s => /\b(?:curls|curly|braids?|ponytail|long hair|thick (?:\p{L}+ )?hair)\b/iu.test(s);
    return (bald(a) && full(b)) || (bald(b) && full(a)) || !!apart(group(hairPart(a), HUES), group(hairPart(b), HUES));
  }
  return false;
}

// What's new in a chapter, for the author to add or skip: what may clash with the page first, then by who is sure.
// Each: { page, label, quote, from, to, clash: { label, words, chapter } or null }. who: Map(quote -> page), the author's own
// answers to who it's about, which count over the guess.
export function suggestions(text, title, b, find, who = new Map()) {
  const people = new Map(b.pages.filter(p => p.kind === "character").map(p => [p.name, p]));
  const fold = s => low(s).replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, "").replace(/^(?:the|a|an|our|his|her) /, "").trim(), same = (x, y) => low(x) === low(y);
  // What was added or skipped before, wherever in the chapter those words are.
  const done = [...b.pages.flatMap(p => [...p.found, ...p.unneeded]), ...b.skipped].filter(f => same(f.chapter, title)).map(f => findQuote(text, f.quote)).filter(Boolean);
  const gone = new Set([...b.skipped].filter(f => same(f.chapter, title)).map(f => fold(f.quote))), out = [], had = new Set();
  for (const h of harvest(text, find, n => people.has(n))) {
    const s = people.has(who.get(h.quote)) ? { ...h, page: who.get(h.quote) } : h;
    const p = s.page && people.get(s.page), key = fold(s.quote), once = (s.page || "") + "\t" + key;
    if (had.has(once) || gone.has(key) || done.some(d => d.from < s.to && d.to > s.from)) continue;
    had.add(once);
    const notes = p ? [...p.known.map(k => ({ label: k.label, words: k.value })), ...[...p.found, ...p.unneeded].map(f => ({ label: f.label, words: f.quote, chapter: f.chapter }))] : [];
    // Said before in the same words, in any chapter: nothing new for the page.
    if (notes.some(n => fold(n.words).includes(key))) continue;
    const other = p && [...p.known.map(k => ({ label: k.label, words: k.value })), ...p.found.map(f => ({ label: f.label, words: f.quote, chapter: f.chapter }))].find(n => n.words && same(n.label, s.label) && clashes(s.label, n.words, s.quote));
    out.push({ ...s, clash: other || null });
  }
  const rank = s => (s.clash ? 0 : s.page ? 1 : 2);
  return out.sort((x, y) => rank(x) - rank(y) || x.from - y.from);
}
