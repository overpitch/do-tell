// Grammar marks: a blue wavy underline where Harper (see grammar-worker.js) thinks there's a mistake, such as "it's" for "its".
// Right-click one for what's wrong, the suggested change, and ways to stop marking it. Only the paragraphs on screen are
// checked. It's drawn by the page, so it works the same in every shell.

import { ViewPlugin, Decoration, StateEffect, EditorView } from "./vendor/codemirror.js";
import { api } from "./api.js";
import { isBookWord } from "./bookwords.js";
import { popMenu } from "./dialog.js";
import { misspelledAt, moreSelected } from "./spelling.js";
import { ignoreKey, ignoreKeys, falseAlarm, changeFor, likeText } from "./grammar-rules.js";

const PREF = "grammar";
export const grammarRefresh = StateEffect.define();
const cache = new Map();   // paragraph -> what Harper found in it
let enabled = false, off = new Set(), ignored = new Set(), say = () => {}, flagWord = () => {}, redraw = () => {};

// ---------- the checker, started the first time it's needed ----------
let worker = null, broken = false, nextId = 1, words = [];
const waiting = new Map();
function ask(body) {
  if (!worker) {
    worker = new Worker(new URL("./grammar-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) data.error ? w.reject(new Error(data.error)) : w.resolve(data); };
    worker.onerror = e => {
      broken = true;   // the checker couldn't start: carry on without it, and say so once
      for (const w of waiting.values()) w.reject(new Error(e.message || "the checker stopped"));
      waiting.clear();
      say("The grammar check couldn't start");
    };
    if (words.length) ask({ words }).catch(() => {});
  }
  return new Promise((resolve, reject) => { const id = nextId++; waiting.set(id, { resolve, reject }); worker.postMessage({ id, ...body }); });
}

// ---------- settings: kept with Do Tell's own, never in the book's folder ----------
// o: {status, flagWord, redraw}
export async function initGrammar(o) {
  say = o.status; flagWord = o.flagWord; redraw = o.redraw;
  const r = await api.prefRead(PREF);
  try { const p = JSON.parse(r.text || "{}"); off = new Set(p.off); ignored = new Set(p.ignored); } catch (e) { /* unreadable: start again */ }
}
async function keep() {
  redraw();
  const w = await api.prefWrite(PREF, JSON.stringify({ off: [...off], ignored: [...ignored] }));
  if (w.status !== 200) say("Do Tell couldn't save that grammar choice");
}
export const hiddenGrammar = () => ({ kinds: off.size, places: ignored.size });
export function restoreGrammar() { off.clear(); ignored.clear(); return keep(); }
export function setGrammar(on) { enabled = on; redraw(); }
// Names in the book's dictionary: Harper treats them as words it knows.
export function setGrammarWords(list) {
  if (list.join("\n") === words.join("\n")) return;
  words = list;
  if (!worker) return;
  ask({ words }).then(() => { cache.clear(); redraw(); }).catch(() => {});
}

const shown = (rule, keys) => !off.has(rule) && !keys.some(k => ignored.has(k));
const wanted = (text, h) => !falseAlarm(text, h) && !isBookWord(text.slice(h.from, h.to)) && shown(h.rule, ignoreKeys(text, h));

// ---------- drawing ----------
const plugin = ViewPlugin.fromClass(class {
  constructor(view) { this.view = view; this.marks = []; this.typingAt = -1; this.build(); this.schedule(); }
  update(u) {
    for (const t of u.transactions) {
      if (t.docChanged) this.typingAt = t.isUserEvent("input.type") ? t.newSelection.main.head : -1;
      else if (t.selection) this.typingAt = -1;
    }
    const asked = u.transactions.some(t => t.effects.some(e => e.is(grammarRefresh)));
    // Until a changed paragraph has been checked again, its marks move along with their words.
    if (u.docChanged) this.marks = this.marks.filter(m => !u.changes.touchesRange(m.from, m.to))
      .map(m => ({ ...m, from: u.changes.mapPos(m.from, 1), to: u.changes.mapPos(m.to, -1) }));
    if (u.docChanged || u.viewportChanged || u.selectionSet || asked) this.build();
    if (u.docChanged || u.viewportChanged || asked) this.schedule();
  }
  destroy() { clearTimeout(this.timer); this.dead = true; }
  lines() {
    const doc = this.view.state.doc, out = new Map();
    for (const { from, to } of this.view.visibleRanges)
      for (let pos = from; pos <= to;) { const l = doc.lineAt(pos); if (l.text.trim()) out.set(l.from, l); pos = l.to + 1; }
    return [...out.values()];
  }
  build() {
    const marks = [];
    if (enabled) for (const line of this.lines()) {
      const found = cache.get(line.text);
      if (found) { for (const h of found) if (h.to > h.from && wanted(line.text, h)) marks.push({ from: line.from + h.from, to: line.from + h.to, title: h.message, rule: h.rule, keys: ignoreKeys(line.text, h) }); }
      // Not checked again yet (it changed, or the dictionary did): keep its old marks, unless they've been ignored since.
      else marks.push(...this.marks.filter(m => m.from >= line.from && m.to <= line.to && shown(m.rule, m.keys)));
    }
    this.marks = marks;
    // Nothing is marked while you're still typing it.
    this.decorations = Decoration.set(marks.filter(m => m.to !== this.typingAt)
      .map(m => Decoration.mark({ class: "grammar", attributes: { title: m.title } }).range(m.from, m.to)), true);
  }
  schedule() {
    clearTimeout(this.timer);
    if (enabled && !broken) this.timer = setTimeout(() => this.check(), 500);
  }
  async check() {
    const lines = [...new Set(this.lines().map(l => l.text))].filter(t => !cache.has(t));
    if (this.dead || !lines.length) return;
    const list = words;
    try {
      const r = await ask({ lines });
      if (list !== words) return this.schedule();   // the dictionary changed meanwhile
      if (cache.size > 20000) cache.clear();
      lines.forEach((t, i) => cache.set(t, r.results[i]));
      if (!this.dead) this.view.dispatch({ effects: grammarRefresh.of(null) });
    } catch (e) { console.error("grammar check:", e); }
  }
}, { decorations: v => v.decorations });

// ---------- right-click ----------
const menu = EditorView.domEventHandlers({
  contextmenu(e, view) {
    if (!enabled) return false;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (pos == null || misspelledAt(view, pos)) return false;   // a misspelled word gets the spelling menu
    const line = view.state.doc.lineAt(pos), text = line.text;
    const hit = (cache.get(text) || []).find(h => pos >= line.from + h.from && pos <= line.from + h.to && wanted(text, h));
    if (!hit || moreSelected(view, pos, line.from + hit.from, line.from + hit.to)) return false;
    e.preventDefault();
    const word = text.slice(hit.from, hit.to);
    const fix = f => ({ label: f.kind === "remove" ? `Remove “${word.trim()}”` : f.kind === "insert" ? `Add “${likeText(f.text, text).trim()}” after it` : `Change to “${likeText(f.text, text)}”`,
      run: () => {
        if (view.state.sliceDoc(line.from, line.to) !== text) return;   // the paragraph changed while the menu was open
        const c = changeFor(text, hit, f, line.from);
        view.dispatch({ changes: c, selection: { anchor: c.from + c.insert.length }, userEvent: "input.complete" });
        view.focus();
      } });
    popMenu({ x: e.clientX, y: e.clientY }, [
      { note: hit.message }, ...(hit.fixes.length ? ["-", ...hit.fixes.map(fix)] : []), "-",
      { label: "Ignore in This Sentence", run: () => { ignored.add(ignoreKey(text, hit)); keep(); say("This won't be marked again in this sentence"); } },
      { label: "Never Mark This Kind of Mistake", run: () => { off.add(hit.rule); keep(); say("This kind of mistake won't be marked again (Edit ▸ Grammar brings it back)"); } },
      ...(word.length <= 60 ? ["-", { label: `Flag “${word}” as a Word to Avoid`, run: () => flagWord(word) }] : []),
    ]);
    return true;
  },
});

export const grammar = [plugin, menu];
