// The text editor itself: CodeMirror (kept in web/vendor so it works offline)
// plus the live coloring. Colors are drawn as plain class names on the text;
// the tick boxes only switch CSS rules on and off, so ticking is instant.

import {
  EditorView, Decoration, ViewPlugin, keymap, highlightSpecialChars,
  EditorState, StateEffect, RangeSetBuilder,
  history, defaultKeymap, historyKeymap, searchKeymap, search, undo, redo, openSearchPanel,
} from "./vendor/codemirror.js";
import { analyzeParagraph, unwiki } from "./analysis.js";
import { spelling, nativeSpelling } from "./spelling.js";
import { analysisMarks } from "./marks.js";
import { KEYS, format, formatStyles } from "./format.js";
export { undo, redo, openSearchPanel };

let groups = [];
export const refresh = StateEffect.define();
export function setGroups(g) { groups = g; }

// Smart quotes: a typed " or ' becomes a curly one, opening or closing by what's before it.
let smart = true;
export function setSmartQuotes(on) { smart = on; }
function smartQuote(view, from, to, text) {
  if (!smart || (text !== '"' && text !== "'")) return false;
  const line = view.state.doc.lineAt(from);
  // Look past italic and bold markers (*"Hello"*) to the character that decides.
  const before = view.state.sliceDoc(line.from, from).replace(/[*_]+$/, "");
  const prev = before.slice(-1);
  const opening = prev === "" || /[\s(\[{\u2014\u2013\-“‘"']/.test(prev);
  const curly = text === '"' ? (opening ? "“" : "”") : (opening ? "‘" : "’");
  view.dispatch({ changes: { from, to, insert: curly }, selection: { anchor: from + 1 }, userEvent: "input.type", scrollIntoView: true });
  return true;
}

const BOLD = /\*\*([^*\n]+?)\*\*/g;
const hidden = Decoration.replace({});
const markCache = new Map();
const mark = cls => {
  if (!markCache.has(cls)) markCache.set(cls, Decoration.mark({ class: cls }));
  return markCache.get(cls);
};
const datelineLine = Decoration.line({ class: "dateline" });
const blankLine = Decoration.line({ class: "blank" });

// Decorations for one line. Markdown markers (* ** [[ ]]) are hidden unless
// the cursor is on that line, where they show faintly, the way Typora does.
// The one blank line markdown needs between paragraphs is drawn thin (manuscript pages have no
// gap there). Any further blank lines are ones you added, and show at full height.
function isSeparator(doc, line) {
  return !line.text.trim() && line.number > 1 && !!doc.line(line.number - 1).text.trim();
}

function decorateLine(line, showMarks, b, doc) {
  const raw = line.text;
  if (!raw.trim()) { if (!showMarks && isSeparator(doc, line)) b.add(line.from, line.from, blankLine); return; }
  const { text, map } = unwiki(raw);
  const lead = text.length - text.trimStart().length;
  const par = text.trim();
  const a = analyzeParagraph(par, groups);
  const rawOf = i => (map ? map[lead + i] : lead + i);

  const cls = new Array(raw.length).fill("");
  const hide = new Array(raw.length).fill(false);
  if (map) { // wiki-link markup that isn't shown text
    const kept = new Set(map);
    for (let j = 0; j < raw.length; j++) if (!kept.has(j)) hide[j] = true;
  }
  const bold = new Array(par.length).fill(false);
  if (!a.dateline) for (const m of par.matchAll(BOLD))
    for (let i = m.index + 2; i < m.index + m[0].length - 2; i++) bold[i] = true;
  for (let i = 0; i < par.length; i++) {
    const j = rawOf(i);
    hide[j] = a.hide[i];
    if (a.dateline) continue;
    const s = [...a.cls[i]].sort();
    if (!a.cls[i].has("dlg")) s.push("nar");
    if (bold[i]) s.push("bold");
    cls[j] = s.join(" ");
  }

  if (a.dateline) b.add(line.from, line.from, datelineLine);
  let j = 0;
  while (j < raw.length) {
    let k = j + 1;
    if (hide[j]) {
      while (k < raw.length && hide[k]) k++;
      b.add(line.from + j, line.from + k, showMarks ? mark("md-mark") : hidden);
    } else {
      while (k < raw.length && !hide[k] && cls[k] === cls[j]) k++;
      if (cls[j]) b.add(line.from + j, line.from + k, mark(cls[j]));
    }
    j = k;
  }
}

function build(view) {
  const b = new RangeSetBuilder();
  const doc = view.state.doc;
  const active = new Set();
  if (view.hasFocus) for (const r of view.state.selection.ranges) {
    const l1 = doc.lineAt(r.from).number, l2 = doc.lineAt(r.to).number;
    for (let n = l1; n <= l2; n++) active.add(n);
  }
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      decorateLine(line, active.has(line.number), b, doc);
      pos = line.to + 1;
    }
  }
  return b.finish();
}

const highlighter = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = build(view); }
  update(u) {
    if (u.docChanged || u.viewportChanged || u.selectionSet || u.focusChanged ||
        u.transactions.some(t => t.effects.some(e => e.is(refresh))))
      this.decorations = build(u.view);
  }
}, { decorations: v => v.decorations });

// Paragraphs, the way Typora treats them. In markdown a blank line separates paragraphs;
// on screen it's drawn thin, so the arrow keys step over it instead of stopping there,
// and Return starts a new paragraph (adding the blank line itself). ⇧Return adds a plain line break.
// The arrow keys: do the usual move, and if it lands on a thin separator line, move again.
const ARROWS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const onBlank = st => st.selection.ranges.length === 1 && st.selection.main.empty && isSeparator(st.doc, st.doc.lineAt(st.selection.main.head));
const skipBlankKeys = defaultKeymap.filter(k => ARROWS.has(k.key) && k.run).map(k => ({
  key: k.key,
  run: view => {
    const start = view.state.selection;
    if (!k.run(view)) return false;
    for (let n = 0; n < 50 && onBlank(view.state); n++) {
      const before = view.state.selection.main.head;
      k.run(view);
      if (view.state.selection.main.head === before) break;  // the start or end of the chapter
    }
    if (onBlank(view.state)) view.dispatch({ selection: start });  // only blank lines that way: stay put
    return true;
  },
}));
function newParagraph(view) {
  const { state } = view;
  if (state.selection.ranges.length > 1) return false;
  const r = state.selection.main;
  if (!state.doc.lineAt(r.from).text.trim()) return false;  // on a blank line: an ordinary Return
  view.dispatch({ changes: { from: r.from, to: r.to, insert: "\n\n" }, selection: { anchor: r.from + 2 }, scrollIntoView: true, userEvent: "input" });
  return true;
}

// Builds a fresh editor state for one chapter's text.
export function makeState(text, { eol = "\n", onSave, onChange }) {
  return EditorState.create({
    doc: text,
    extensions: [
      EditorState.lineSeparator.of(eol),
      highlightSpecialChars(),
      history(),
      search({ top: true }),
      keymap.of([
        { key: "Mod-s", preventDefault: true, run: () => { onSave(); return true; } },
        { key: "Enter", run: newParagraph },
        ...skipBlankKeys,
        { key: "Shift-Enter", run: v => { v.dispatch(v.state.replaceSelection("\n"), { scrollIntoView: true, userEvent: "input" }); return true; } },
        // The Format menu's shortcuts, as in Typora.
        ...KEYS.map(k => ({ key: k.key, preventDefault: true, run: v => format(v, k.run) })),
        ...searchKeymap, ...historyKeymap, ...defaultKeymap,
      ]),
      EditorView.lineWrapping,
      // In the Mac app Tell draws its own spelling underlines (spelling.js); in a browser, the browser does.
      EditorView.contentAttributes.of({ spellcheck: nativeSpelling ? "false" : "true", autocorrect: "off", autocapitalize: "sentences" }),
      spelling,
      analysisMarks,
      EditorView.updateListener.of(u => { if (u.docChanged) onChange(u); }),
      highlighter,
      formatStyles,
      EditorView.inputHandler.of(smartQuote),
    ],
  });
}

export function makeView(parent) {
  return new EditorView({ parent });
}
