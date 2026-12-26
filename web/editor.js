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
import { grammar } from "./grammar.js";
import { analysisMarks } from "./marks.js";
import { readability } from "./readability.js";
import { spaceTyped, oneSpaced } from "./spaces.js";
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

// One space between sentences: a second one typed after a sentence is quietly left out.
// (app.js takes out the ones already in the chapter when it opens.)
let oneSpace = true;
export function setOneSpace(on) { oneSpace = on; }
function sentenceSpace(view, from, to, text) {
  if (!oneSpace || text !== " " || view.state.selection.ranges.length > 1) return false;
  const { doc } = view.state;
  const what = spaceTyped(doc.sliceString(doc.lineAt(from).from, from), doc.sliceString(to, doc.lineAt(to).to));
  if (what === "type") return false;
  // Any selected text the space was typed over still goes.
  view.dispatch({ changes: { from, to }, selection: { anchor: from + (what === "step" ? 1 : 0) }, userEvent: "input.type", scrollIntoView: true });
  return true;
}
const pastedSpaces = EditorView.clipboardInputFilter.of(text => oneSpace ? oneSpaced(text) : text);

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
// Blank lines, read the way your manuscript export (Smooth/export/build.py) reads them:
// - the one blank line markdown needs between paragraphs: drawn thin (no gap on a manuscript page);
// - two or more in a row: a scene break, which manuscript format shows as a centered "#";
// - right after the bold dateline lines at the top: one empty line, ending the heading;
// - at the very start or end of the chapter: nothing.
// Outside manuscript format, every blank line past the first shows at full height.
const DATELINE = /^\*\*[^*]+\*\*$/;
const blank = (doc, n) => !doc.line(n).text.trim();
// Is line n one of the bold dateline lines at the top of the chapter?
function topDateline(doc, n) {
  if (!DATELINE.test(doc.line(n).text.trim())) return false;
  let seen = false;
  for (let k = 1; k < n; k++) {
    if (blank(doc, k)) { if (seen) return false; continue; }
    if (!DATELINE.test(doc.line(k).text.trim())) return false;
    seen = true;
  }
  return true;
}
// What a blank line is: "sep", "extra" (full height), "break" (the "#" line), "gap" (after the heading), "edge".
function blankKind(doc, n) {
  let s = n, e = n;
  while (s > 1 && blank(doc, s - 1)) s--;
  while (e < doc.lines && blank(doc, e + 1)) e++;
  if (s === 1 || e === doc.lines) return "edge";
  if (topDateline(doc, s - 1)) return n === s ? "gap" : "edge";
  if (n === s) return "sep";
  return n === s + 1 ? (e > s ? "break" : "sep") : "extra";
}
// The first paragraph of the chapter, or after the heading or a scene break, isn't indented.
function firstParagraph(doc, n) {
  if (n === 1) return true;
  if (!blank(doc, n - 1)) return topDateline(doc, n - 1);
  const k = blankKind(doc, n - 1);
  return k === "edge" || k === "gap" || k === "break" || k === "extra";
}
const ms = () => document.body.classList.contains("ms");
// Lines drawn thin, which the arrow keys step over.
function isSeparator(doc, line) {
  if (line.text.trim()) return false;
  const k = blankKind(doc, line.number);
  return k === "sep" || (ms() && (k === "extra" || k === "edge"));
}
const blankMarks = {};
const blankDeco = k => (blankMarks[k] ||= Decoration.line({ class: "blank-" + k }));
const firstLine = Decoration.line({ class: "first" });
const topLine = Decoration.line({ class: "top" });

function decorateLine(line, showMarks, b, doc) {
  const raw = line.text;
  if (!raw.trim()) {
    if (!showMarks) { const k = blankKind(doc, line.number); b.add(line.from, line.from, k === "sep" ? blankLine : blankDeco(k)); }
    return;
  }
  if (firstParagraph(doc, line.number)) b.add(line.from, line.from, firstLine);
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
  if (a.dateline && topDateline(doc, line.number)) b.add(line.from, line.from, topLine);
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
// onMenu(event, view) answers a right-click that spelling and grammar left alone, with true if it did.
// onFind opens the book's search; onNext(1 or -1) goes to its next or previous match, and answers false when it isn't open.
export function makeState(text, { eol = "\n", onSave, onChange, onFind, onNext, onMenu }) {
  return EditorState.create({
    doc: text,
    extensions: [
      EditorState.lineSeparator.of(eol),
      highlightSpecialChars(),
      history(),
      search({ top: true }),
      keymap.of([
        { key: "Mod-s", preventDefault: true, run: () => { onSave(); return true; } },
        { key: "Mod-f", preventDefault: true, run: () => { onFind(); return true; } },
        { key: "Mod-g", run: () => onNext(1), shift: () => onNext(-1) },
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
      grammar,
      EditorView.domEventHandlers({ contextmenu: (e, v) => onMenu(e, v) }),
      analysisMarks,
      EditorView.updateListener.of(u => { if (u.docChanged) onChange(u); }),
      highlighter,
      readability,
      formatStyles,
      EditorView.inputHandler.of(smartQuote),
      EditorView.inputHandler.of(sentenceSpace),
      pastedSpaces,
    ],
  });
}

// In plain notes, markdown's own marks (# before a heading, **, &nbsp;) are shown faintly, never hidden.
const PLAIN_MARKS = /^#{1,6}\s|\*\*|&nbsp;/g;
const faintMark = Decoration.mark({ class: "md-mark" });
const headingLine = Decoration.line({ class: "plain-h" });

// Lists and indenting in plain notes. A line that starts with a number, a letter or a bullet ("1.", "a.", "ii)",
// "-", "•") is a list item and is shown one stop in. Blank space at the start of any line moves it in further:
// one stop for each tab, or for each three spaces (two or four count as one). Lines that wrap line up under
// their own text. This is only how the sheet is drawn: the file holds exactly what was typed.
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx", "xxi"];
const LIST = /^([ \t]*)((?:\d{1,3}|[A-Za-z]|[ivx]{1,5}|[IVX]{1,5})[.)]|[-*+•◦▪])([ \t]+|$)/;
const STOP = "   ";   // what Tab adds: three spaces, which is also what nests a numbered item in Typora
export function stopsOf(lead) {
  let tabs = 0, spaces = 0;
  for (const c of lead) c === "\t" ? tabs++ : spaces++;
  return tabs + (spaces < 2 ? 0 : Math.max(1, Math.round(spaces / 3)));
}
const leadMark = Decoration.mark({ class: "lead" }), listMark = Decoration.mark({ class: "li-mark" });
const lineDeco = {};
const indentLine = (list, d) => (lineDeco[list + d] ||= Decoration.line({ class: list ? "li" : "ind", attributes: { style: "--d:" + d } }));

// Tab moves the line (or every line selected) one stop in; Shift-Tab moves it one stop back out.
function indentLines(view, dir) {
  const { state } = view, changes = [], seen = new Set();
  for (const r of state.selection.ranges) {
    for (let pos = r.from; ;) {
      const line = state.doc.lineAt(pos);
      if (!seen.has(line.number)) {
        seen.add(line.number);
        if (dir > 0) { if (line.text.trim() || r.empty) changes.push({ from: line.from, insert: STOP }); }
        else { const m = /^(?:\t| {1,3})/.exec(line.text); if (m) changes.push({ from: line.from, to: line.from + m[0].length }); }
      }
      if (line.to >= r.to) break;
      pos = line.to + 1;
    }
  }
  // One numbered item on its own takes the number that fits where it lands: the next one after the item above
  // it at its new level, or the first ("1.", "a.", "i.") if it starts a new list there.
  if (changes.length === 1 && seen.size === 1) {
    const line = state.doc.lineAt(changes[0].from), m = LIST.exec(line.text);
    const lead = m && (dir > 0 ? STOP + m[1] : m[1].slice(changes[0].to - changes[0].from));
    const mk = m && /[.)]$/.test(m[2]) ? markerAt(state.doc, line.number, stopsOf(lead), m[2]) : null;
    if (mk && mk !== m[2]) changes.push({ from: line.from + m[1].length, to: line.from + m[1].length + m[2].length, insert: mk });
  }
  if (changes.length) view.dispatch(state.update({ changes, userEvent: dir > 0 ? "input.indent" : "delete.dedent", scrollIntoView: true }));
  return true;
}
// The marker for a numbered item at line n once it sits depth stops in.
function markerAt(doc, n, depth, mk) {
  for (let i = n - 1; i >= 1; i--) {
    const t = doc.line(i).text, m = LIST.exec(t);
    if (!t.trim()) break;
    const d = stopsOf(m ? m[1] : /^[ \t]*/.exec(t)[0]);
    if (d < depth) break;
    if (d === depth && m) return /[.)]$/.test(m[2]) ? nextMarker(m[2]) : mk;
  }
  const [, w, end] = /^(.*?)([.)])$/.exec(mk), low = w.toLowerCase();
  const first = /^\d+$/.test(w) ? "1" : ROMAN.includes(low) ? "i" : "a";
  return (w === low ? first : first.toUpperCase()) + end;
}
// The next marker in a list: 1. then 2., a. then b., ii. then iii.; a bullet stays a bullet.
export function nextMarker(mk) {
  const m = /^(.*?)([.)])$/.exec(mk);
  if (!m) return mk;
  const [, w, end] = m, low = w.toLowerCase(), r = ROMAN.indexOf(low);
  if (/^\d+$/.test(w)) return (+w + 1) + end;
  if (r >= 0 && r + 1 < ROMAN.length) { const n = ROMAN[r + 1]; return (w === low ? n : n.toUpperCase()) + end; }
  if (/^[A-Ya-y]$/.test(w)) return String.fromCharCode(w.charCodeAt(0) + 1) + end;
  return mk;
}
// Enter at the end of a list item starts the next one, with its number. Enter on an item with nothing in it ends the list.
function listEnter(view) {
  const { state } = view, sel = state.selection.main;
  if (state.selection.ranges.length > 1 || !sel.empty) return false;
  const line = state.doc.lineAt(sel.head), m = LIST.exec(line.text);
  if (!m || sel.head < line.from + m[0].length) return false;
  if (!line.text.slice(m[0].length).trim()) {
    view.dispatch(state.update({ changes: { from: line.from, to: line.to }, selection: { anchor: line.from }, userEvent: "delete", scrollIntoView: true }));
    return true;
  }
  const insert = state.lineBreak + m[1] + nextMarker(m[2]) + (m[3] || " ");
  view.dispatch(state.update({ changes: { from: sel.head, insert }, selection: { anchor: sel.head + insert.length }, userEvent: "input", scrollIntoView: true }));
  return true;
}
const plainMarks = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = this.build(view); }
  update(u) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
  build(view) {
    const b = new RangeSetBuilder();
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to;) {
        const line = view.state.doc.lineAt(pos);
        if (/^#{1,6}\s/.test(line.text)) b.add(line.from, line.from, headingLine);
        const li = LIST.exec(line.text), lead = li ? li[1] : /^[ \t]*/.exec(line.text)[0];
        if (line.text.trim() && (li || stopsOf(lead))) {
          b.add(line.from, line.from, indentLine(li ? 1 : 0, stopsOf(lead)));
          if (lead) b.add(line.from, line.from + lead.length, leadMark);
          if (li) b.add(line.from + lead.length, line.from + li[0].length, listMark);
        }
        for (const m of line.text.matchAll(PLAIN_MARKS)) b.add(line.from + m.index, line.from + m.index + m[0].length, faintMark);
        pos = line.to + 1;
      }
    }
    return b.finish();
  }
}, { decorations: v => v.decorations });

// For plain text that's read more than edited (the Themes tab): bold and italics drawn as such, their markers
// faint on the line you're on and hidden elsewhere, as in the chapter. formatStyles adds underline and the rest.
const BOLD_ITALIC = /(\*{3})(?![\s*])([^*]+?)(?<!\s)\*{3}(?!\*)|(\*{2})(?![\s*])(.+?)(?<!\s)\*{2}(?!\*)|(?<![\w*])(\*)(?![\s*])([^*]+?)(?<!\s)\*(?![\w*])/g;
const hiddenMark = Decoration.replace({});
const boldItalic = [null, "ital", "bold", "bold ital"].map(c => c && Decoration.mark({ class: c }));
const styledMarks = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = this.build(view); }
  update(u) { if (u.docChanged || u.viewportChanged || u.selectionSet || u.focusChanged) this.decorations = this.build(u.view); }
  build(view) {
    const b = new RangeSetBuilder(), { state } = view;
    for (const { from, to } of view.visibleRanges) for (let pos = from; pos <= to;) {
      const line = state.doc.lineAt(pos);
      const here = view.hasFocus && state.selection.ranges.some(r => r.from <= line.to && r.to >= line.from);
      for (const m of line.text.matchAll(BOLD_ITALIC)) {
        const n = (m[1] || m[3] || m[5]).length, s = line.from + m.index, e = s + m[0].length, mark = here ? faintMark : hiddenMark;
        b.add(s, s + n, mark); b.add(s + n, e - n, boldItalic[n]); b.add(e - n, e, mark);
      }
      pos = line.to + 1;
    }
    return b.finish();
  }
}, { decorations: p => p.decorations });

// A plain text editor, for breakdown sheets and templates: your notes exactly as written,
// no pattern colors, no hidden markers, no paragraph tricks. Spelling, smart quotes and one space between sentences still apply.
// styled: bold, italics and underline are drawn, with their markers hidden (see styledMarks above).
export function makePlainState(text, { eol = "\n", onSave, onChange, styled = false }) {
  return EditorState.create({
    doc: text,
    extensions: [
      EditorState.lineSeparator.of(eol),
      history(),
      search({ top: true }),
      keymap.of([
        { key: "Mod-s", preventDefault: true, run: () => { onSave(); return true; } },
        ...KEYS.map(k => ({ key: k.key, preventDefault: true, run: v => format(v, k.run) })),
        { key: "Tab", preventDefault: true, run: v => indentLines(v, 1) },
        { key: "Shift-Tab", preventDefault: true, run: v => indentLines(v, -1) },
        { key: "Enter", run: listEnter },
        ...searchKeymap, ...historyKeymap, ...defaultKeymap,
      ]),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ spellcheck: nativeSpelling ? "false" : "true", autocorrect: "off", autocapitalize: "sentences" }),
      spelling,
      EditorView.updateListener.of(u => { if (u.docChanged) onChange(u); }),
      EditorView.inputHandler.of(smartQuote),
      EditorView.inputHandler.of(sentenceSpace),
      plainMarks,
      styled ? [styledMarks, formatStyles] : [],
    ],
  });
}

export function makeView(parent) {
  return new EditorView({ parent });
}
