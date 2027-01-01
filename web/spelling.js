// Spelling underlines drawn by Do Tell itself (Mac app only). The page sends the
// visible lines to the app, which asks the Mac's spell checker; Do Tell then
// draws a red dotted underline under each misspelled word. Because Do Tell draws
// them, they show as soon as a chapter opens and stay put while the pattern
// colors are redrawn. In a plain browser, the browser's own checker is used.

import { ViewPlugin, Decoration, StateEffect, RangeSetBuilder, EditorView } from "./vendor/codemirror.js";
import { api } from "./api.js";
import { isBookWord, baseOf } from "./bookwords.js";

export const spellRefresh = StateEffect.define();
const cache = new Map();   // line text -> [[start, length], ...]
let enabled = false;
const mark = Decoration.mark({ class: "misspelt" });

export const nativeSpelling = api.native;
export function setSpelling(on) { enabled = on && api.native; }
export function spellingEnabled() { return enabled; }

const lastByLine = new Map(); // line number -> last result, so marks don't blink while that line is rechecked

function wordsIn(view, line, typingAt) {
  let found = cache.get(line.text);
  if (found) lastByLine.set(line.number, { text: line.text, found });
  else {
    // Not checked yet (you're typing in it): keep the old marks whose words are still in the same place.
    const last = lastByLine.get(line.number);
    if (!last) return [];
    found = last.found.filter(([s, l]) => line.text.slice(s, s + l) === last.text.slice(s, s + l));
  }
  // Don't flag a word while you're still typing it (until you type a space or move away), or one in the book's dictionary.
  return found.filter(([s, l]) => line.from + s + l !== typingAt && !isBookWord(line.text.slice(s, s + l)));
}

const plugin = ViewPlugin.fromClass(class {
  constructor(view) { this.view = view; this.timer = null; this.typingAt = -1; this.decorations = this.build(); this.schedule(); }
  update(u) {
    for (const t of u.transactions) {
      if (t.docChanged) this.typingAt = t.isUserEvent("input.type") ? t.newSelection.main.head : -1;
      else if (t.selection) this.typingAt = -1;
    }
    if (u.docChanged || u.viewportChanged || u.selectionSet || u.focusChanged ||
        u.transactions.some(t => t.effects.some(e => e.is(spellRefresh)))) {
      this.decorations = this.build();
      if (u.docChanged || u.viewportChanged) this.schedule();
    }
  }
  destroy() { clearTimeout(this.timer); this.dead = true; }
  build() {
    const b = new RangeSetBuilder();
    if (!enabled) return b.finish();
    const doc = this.view.state.doc;
    for (const { from, to } of this.view.visibleRanges) {
      for (let pos = from; pos <= to;) {
        const line = doc.lineAt(pos);
        for (const [s, l] of wordsIn(this.view, line, this.typingAt)) b.add(line.from + s, line.from + s + l, mark);
        pos = line.to + 1;
      }
    }
    return b.finish();
  }
  schedule() {
    if (!enabled) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.check(), 250);
  }
  async check() {
    if (this.dead || !enabled) return;
    const doc = this.view.state.doc, want = new Set();
    for (const { from, to } of this.view.visibleRanges)
      for (let pos = from; pos <= to;) { const line = doc.lineAt(pos); if (line.text.trim() && !cache.has(line.text)) want.add(line.text); pos = line.to + 1; }
    if (!want.size) return;
    const lines = [...want];
    try {
      const r = await api.spell(lines);
      if (cache.size > 20000) cache.clear();
      lines.forEach((t, i) => cache.set(t, r.results[i] || []));
      if (!this.dead) this.view.dispatch({ effects: spellRefresh.of(null) });
    } catch (e) { /* the app couldn't check; try again on the next change */ }
  }
}, { decorations: v => v.decorations });

// Is the word at this place underlined as misspelled?
export function misspelledAt(view, pos) {
  if (!enabled) return false;
  const line = view.state.doc.lineAt(pos);
  return (cache.get(line.text) || []).some(([s, l]) => pos >= line.from + s && pos <= line.from + s + l && !isBookWord(line.text.slice(s, s + l)));
}

// Is more than the words from–to selected, with the click in it? Then the usual menu (Cut, Copy, Send to Purgatory…) is what's wanted.
export function moreSelected(view, pos, from, to) {
  const s = view.state.selection.main;
  return !s.empty && pos >= s.from && pos <= s.to && (s.from < from || s.to > to);
}

// Right-click on an underlined word: suggestions, the book's dictionary, the Mac's dictionary, Ignore.
const menu = EditorView.domEventHandlers({
  contextmenu(e, view) {
    if (!enabled) return false;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (pos == null) return false;
    const line = view.state.doc.lineAt(pos);
    const hit = (cache.get(line.text) || []).find(([s, l]) => pos >= line.from + s && pos <= line.from + s + l && !isBookWord(line.text.slice(s, s + l)));
    if (!hit || moreSelected(view, pos, line.from + hit[0], line.from + hit[0] + hit[1])) return false;
    e.preventDefault();
    const from = line.from + hit[0], to = from + hit[1];
    const word = view.state.sliceDoc(from, to);
    api.spellMenu(word, baseOf(word), e.clientX, e.clientY).then(r => {
      if (r.choice === "replace" && view.state.sliceDoc(from, to) === word)
        view.dispatch({ changes: { from, to, insert: r.word }, selection: { anchor: from + r.word.length }, userEvent: "input.complete" });
      else if (r.choice === "ignore" || r.choice === "learn") { cache.clear(); view.plugin(plugin)?.schedule(); }
      else if (r.choice === "book") window.tell.addBookWord(word);
      else if (r.choice === "myword") window.tell.addMyWord(word);
    });
    return true;
  },
});

export const spelling = [plugin, menu];
