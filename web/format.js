// The Format menu: the same commands and shortcuts as Typora's.
// Each command wraps the selection (or the word at the cursor) in markdown, or
// takes the wrapping off if it's already there, so pressing it twice undoes it.

import { EditorState, Decoration, ViewPlugin, RangeSetBuilder } from "./vendor/codemirror.js";
import { curlRange } from "./quotes.js";

// The bundled editor doesn't name its selection maker, so take it from an empty state.
const EditorSelection = EditorState.create().selection.constructor;

// name: [opening marker, closing marker]. Typora writes these same markers.
export const WRAPS = {
  strong: ["**", "**"],
  emphasis: ["*", "*"],
  underline: ["<u>", "</u>"],
  code: ["`", "`"],
  math: ["$", "$"],
  strike: ["~~", "~~"],
  comment: ["<!-- ", " -->"],
};

// Keys as Typora has them. "Mod" is ⌘ on a Mac.
export const KEYS = [
  { key: "Mod-b", run: "strong" }, { key: "Mod-i", run: "emphasis" }, { key: "Mod-u", run: "underline" },
  { key: "Ctrl-`", run: "code" }, { key: "Ctrl-m", run: "math" }, { key: "Ctrl-Shift-`", run: "strike" }, { key: "Ctrl-~", run: "strike" },
  { key: "Ctrl--", run: "comment" }, { key: "Mod-k", run: "link" }, { key: "Ctrl-Mod-i", run: "image" }, { key: "Mod-\\", run: "clear" },
];

// "**" around a word must not be mistaken for "*" around "*word*": for emphasis, the marker
// next to the text must be a single star (or a triple, meaning bold and italic).
function wrappedBy(doc, from, to, [a, b], name) {
  const before = doc.sliceString(Math.max(0, from - a.length - 1), from);
  const after = doc.sliceString(to, to + b.length + 1);
  if (!before.endsWith(a) || !after.startsWith(b)) return false;
  if (name === "emphasis") {
    const extraBefore = before.length > a.length && before[before.length - a.length - 1] === "*";
    const extraAfter = after.length > b.length && after[b.length] === "*";
    const doubleBefore = doc.sliceString(Math.max(0, from - 3), from) === "***";
    if ((extraBefore || extraAfter) && !doubleBefore) return false;
  }
  return true;
}

function inside(text, [a, b], name) {
  if (text.length < a.length + b.length || !text.startsWith(a) || !text.endsWith(b)) return false;
  if (name === "emphasis" && text.startsWith("**") && !text.startsWith("***")) return false;
  return true;
}

// The range a command works on: the selection, or the word at the cursor.
function target(state, range) {
  if (!range.empty) return range;
  const w = state.wordAt(range.head);
  return w || range;
}

export function toggle(view, name) {
  const pair = WRAPS[name];
  const { state } = view;
  const tr = state.changeByRange(range => {
    const r = target(state, range);
    const text = state.sliceDoc(r.from, r.to);
    const [a, b] = pair;
    if (wrappedBy(state.doc, r.from, r.to, pair, name)) {
      // Markers just outside: take them off.
      return { changes: [{ from: r.from - a.length, to: r.from }, { from: r.to, to: r.to + b.length }],
        range: EditorSelection.range(r.from - a.length, r.to - a.length) };
    }
    if (inside(text, pair, name)) {
      // The selection includes the markers: take them off.
      return { changes: { from: r.from, to: r.to, insert: text.slice(a.length, text.length - b.length) },
        range: EditorSelection.range(r.from, r.to - a.length - b.length) };
    }
    if (r.empty) {
      // Nothing to wrap: put the markers in and the cursor between them.
      return { changes: { from: r.from, insert: a + b }, range: EditorSelection.cursor(r.from + a.length) };
    }
    return { changes: [{ from: r.from, insert: a }, { from: r.to, insert: b }],
      range: EditorSelection.range(r.from + a.length, r.to + a.length) };
  });
  view.dispatch(state.update(tr, { scrollIntoView: true, userEvent: "input.format" }));
  view.focus();
  return true;
}

// ⌘K: [selected text](), with the cursor where the address goes.
export function link(view) {
  const { state } = view;
  view.dispatch(state.changeByRange(range => {
    const r = target(state, range), text = state.sliceDoc(r.from, r.to);
    const m = text.match(/^\[(.*)\]\((.*)\)$/);
    if (m) return { changes: { from: r.from, to: r.to, insert: m[1] }, range: EditorSelection.range(r.from, r.from + m[1].length) };
    const insert = `[${text}]()`;
    return { changes: { from: r.from, to: r.to, insert }, range: EditorSelection.cursor(r.from + insert.length - 1) };
  }), { scrollIntoView: true, userEvent: "input.format" });
  view.focus();
  return true;
}

// ⌃⌘I: ![description](), with the cursor where the picture's file or address goes.
export function image(view) {
  const { state } = view;
  view.dispatch(state.changeByRange(range => {
    const text = state.sliceDoc(range.from, range.to), insert = `![${text}]()`;
    return { changes: { from: range.from, to: range.to, insert }, range: EditorSelection.cursor(range.from + insert.length - 1) };
  }), { scrollIntoView: true, userEvent: "input.format" });
  view.focus();
  return true;
}

// ⌘\: takes every Format marker off the selected text (or the word at the cursor).
const CLEAR = /\*\*\*|\*\*|(?<![\w*])\*(?!\s)|(?<=\S)\*(?![\w*])|~~|<\/?u>|<!--\s?|\s?-->|`|\$/g;
export function clear(view) {
  const { state } = view;
  view.dispatch(state.changeByRange(range => {
    let r = target(state, range);
    // Reach out to markers that sit just outside the selection.
    const line = state.doc.lineAt(r.from);
    const left = state.sliceDoc(line.from, r.from).match(/(\*{1,3}|~~|<u>|<!--\s?|`|\$)+$/);
    const right = state.sliceDoc(r.to, line.to).match(/^(\*{1,3}|~~|<\/u>|\s?-->|`|\$)+/);
    const from = r.from - (left ? left[0].length : 0), to = r.to + (right ? right[0].length : 0);
    const plain = state.sliceDoc(from, to).replace(CLEAR, "");
    return { changes: { from, to, insert: plain }, range: EditorSelection.range(from, from + plain.length) };
  }), { scrollIntoView: true, userEvent: "input.format" });
  view.focus();
  return true;
}

// Turns every straight quote in this text curly, as one step for Undo.
export function curl(view) {
  const changes = curlRange(view.state.doc, 0, view.state.doc.length);
  if (changes.length) view.dispatch({ changes, userEvent: "tidy" });
  view.focus();
  return true;
}

export function format(view, name) {
  if (!view) return false;
  if (name === "link") return link(view);
  if (name === "image") return image(view);
  if (name === "clear") return clear(view);
  if (name === "curl") return curl(view);
  return WRAPS[name] ? toggle(view, name) : false;
}

// Shows underline, strike, code, math and comments the way Typora does: the text styled,
// the markers faint on the line you're on and hidden elsewhere. (Bold and italics are drawn in editor.js.)
const STYLES = [
  [/<u>(.+?)<\/u>/g, 3, 4, "fmt-u"],
  [/~~(.+?)~~/g, 2, 2, "fmt-s"],
  [/`([^`]+?)`/g, 1, 1, "fmt-code"],
  [/(?<![\\$])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g, 1, 1, "fmt-math"],
  [/<!--\s?(.*?)\s?-->/g, null, null, "fmt-comment"],
];
const hidden = Decoration.replace({});
const faint = Decoration.mark({ class: "md-mark" });
const marks = {};
const markOf = c => (marks[c] ||= Decoration.mark({ class: c }));

function build(view) {
  const found = [];
  const doc = view.state.doc;
  const active = new Set();
  if (view.hasFocus) for (const r of view.state.selection.ranges)
    for (let n = doc.lineAt(r.from).number; n <= doc.lineAt(r.to).number; n++) active.add(n);
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const line = doc.lineAt(pos);
      const show = active.has(line.number);
      for (const [re, a, b, cls] of STYLES) {
        for (const m of line.text.matchAll(re)) {
          const s = line.from + m.index, e = s + m[0].length;
          if (a === null) { found.push([s, e, [[s, e, markOf(cls)]]]); continue; }
          found.push([s, e, [[s, s + a, show ? faint : hidden], [s + a, e - b, markOf(cls)], [e - b, e, show ? faint : hidden]]]);
        }
      }
      pos = line.to + 1;
    }
  }
  // One style per stretch of text: where two overlap, the one that starts first wins.
  found.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  const bld = new RangeSetBuilder();
  let end = -1;
  for (const [s, e, parts] of found) {
    if (s < end) continue;
    for (const [f, t, d] of parts) if (t > f) bld.add(f, t, d);
    end = e;
  }
  return bld.finish();
}

export const formatStyles = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = build(view); }
  update(u) { if (u.docChanged || u.viewportChanged || u.selectionSet || u.focusChanged) this.decorations = build(u.view); }
}, { decorations: v => v.decorations });
