// Analysis marks in the text: same-length runs, close repeats, back-to-back
// openings, and the word you picked in the analysis panel. They're drawn as
// underlines and outlines, so they sit alongside the pattern colors.
// The Defects tab marks its passages the same way (kind "defect"), and so does the Threads tab (kind "thread").

import { ViewPlugin, Decoration, StateEffect } from "./vendor/codemirror.js";

export const setMarks = StateEffect.define();     // value: {kind: [{from, to}], ...}; kinds not named keep their marks
export const marksChanged = StateEffect.define(); // which kinds are shown changed
const shown = new Set();
export function showMark(kind, on) { on ? shown.add(kind) : shown.delete(kind); }
export function isShown(kind) { return shown.has(kind); }

const deco = {};
const decoFor = kind => (deco[kind] ||= Decoration.mark({ class: "an-" + kind }));

export const analysisMarks = ViewPlugin.fromClass(class {
  constructor() { this.marks = {}; this.decorations = Decoration.none; }
  update(u) {
    let dirty = false;
    if (u.docChanged) {
      // Keep marks on the right words while you type, until the analysis catches up.
      for (const k in this.marks)
        this.marks[k] = this.marks[k].map(r => ({ from: u.changes.mapPos(r.from, 1), to: u.changes.mapPos(r.to, -1) }))
          .filter(r => r.to > r.from);
      dirty = true;
    }
    for (const t of u.transactions) for (const e of t.effects) {
      if (e.is(setMarks)) { this.marks = { ...this.marks, ...e.value }; dirty = true; }
      if (e.is(marksChanged)) dirty = true;
    }
    if (dirty) this.build(u.state.doc.length);
  }
  build(len) {
    const all = [];
    for (const k in this.marks) if (shown.has(k))
      for (const r of this.marks[k]) if (r.to <= len) all.push(decoFor(k).range(r.from, r.to));
    this.decorations = Decoration.set(all, true);
  }
}, { decorations: v => v.decorations });
