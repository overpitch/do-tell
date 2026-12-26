// Hard-to-read sentences, marked yellow and red the way Hemingway Editor marks them.
//
// The rule, as published in write-ups of Hemingway's web page and checked against the live page on
// 2026-12-25: a sentence of 14 words or more gets a school grade, the Automated Readability Index, from how
// long its words are and how many it has. Grade 10 to 13 is hard to read, 14 and up is very hard.
// Shorter sentences are never marked. Hemingway may change its rule; nothing here follows it if so.

import { ViewPlugin, Decoration } from "./vendor/codemirror.js";
import { sentences } from "./analytics.js";

const MIN_WORDS = 14, HARD = 10, VERY_HARD = 14;

// "hard", "very" or "" for one sentence. As on Hemingway's page: a hyphenated word is one word, a dash
// separates words, digits count as letters, and apostrophes and other punctuation don't. Not checked there:
// an ellipsis with no spaces around it separates words too, so "one...two" isn't one long word.
export function difficulty(sentence) {
  const shown = sentence.replace(/<\/?[a-z]+>/gi, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
  const words = shown.split(/(?:[\s–—…]|\.{2,})+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
  if (words < MIN_WORDS) return "";
  const letters = shown.match(/[\p{L}\p{N}]/gu).length;
  const grade = Math.round(4.71 * letters / words + 0.5 * words - 21.43);
  return grade >= VERY_HARD ? "very" : grade >= HARD ? "hard" : "";
}

// Every marked sentence in a text: [{from, to, level}].
export function hardSentences(text) {
  return sentences(text).map(s => ({ from: s.from, to: s.to, level: difficulty(text.slice(s.from, s.to)) })).filter(s => s.level);
}

export function hardCounts(text) {
  const all = hardSentences(text), very = all.filter(s => s.level === "very").length;
  return { hard: all.length - very, very };
}

// Drawn as you type, for the lines in view. The switches on the Highlights tab only turn CSS rules on and
// off. Goes after the word-list colors in the editor's list of extensions, so those stay on top.
const deco = { hard: Decoration.mark({ class: "sent-hard" }), very: Decoration.mark({ class: "sent-very" }) };
export const readability = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = this.build(view); }
  update(u) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
  build(view) {
    const marks = [], { doc } = view.state;
    for (const { from, to } of view.visibleRanges) for (let pos = from; pos <= to;) {
      const line = doc.lineAt(pos);
      for (const s of hardSentences(line.text)) marks.push(deco[s.level].range(line.from + s.from, line.from + s.to));
      pos = line.to + 1;
    }
    return Decoration.set(marks, true);
  }
}, { decorations: v => v.decorations });
