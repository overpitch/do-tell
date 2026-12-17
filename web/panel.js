// The Analysis tab: sentence rhythm, most-used words, sentence openings.
// It updates as you type (shortly after you pause) and can mark what it finds
// in the text. Click a bar in the rhythm chart to jump to that sentence; click
// a word or an opening to mark every place it occurs.

import { sentences, rhythm, wordList, properNouns, counts, overused, echoes, openings } from "./analytics.js";
import { setMarks, marksChanged, showMark } from "./marks.js";
import { EditorView } from "./vendor/codemirror.js";

let ctx = null;      // {el, view(), otherLists(), store}
let focus = null;    // {kind: "word" | "open", w}
let last = null;
const KINDS = ["flat", "echo", "open"];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function initPanel(c) {
  ctx = c;
  ctx.el.addEventListener("click", e => {
    const bar = e.target.closest("[data-i]");
    if (bar && last) return jump(last.sents[+bar.dataset.i]);
    const plus = e.target.closest("[data-plus]");
    if (plus) { e.stopPropagation(); return ctx.addWord(plus.dataset.plus); }
    const w = e.target.closest("[data-w]"), o = e.target.closest("[data-o]");
    if (w || o) {
      const next = w ? { kind: "word", w: w.dataset.w } : { kind: "open", w: o.dataset.o };
      focus = focus && focus.kind === next.kind && focus.w === next.w ? null : next;
      runAnalysis();
    }
  });
  ctx.el.addEventListener("change", e => {
    const k = e.target.dataset.mark;
    if (!k) return;
    ctx.store.set("mark-" + k, e.target.checked ? "1" : "0");
    applyShown();
  });
  applyShown();
}

// Marks show only while the Analysis tab is open.
function applyShown() {
  const open = !ctx.el.hidden;
  for (const k of KINDS) showMark(k, open && ctx.store.get("mark-" + k) === "1");
  showMark("focus", open && !!focus);
  const v = ctx.view();
  if (v) v.dispatch({ effects: marksChanged.of(null) });
}

export function setPanelOpen(open) {
  ctx.el.hidden = !open;
  if (!open) focus = null;
  applyShown();
  if (open) runAnalysis();
}

export function resetFocus() { focus = null; }

function jump(s) {
  const v = ctx.view();
  if (!v || !s) return;
  v.dispatch({ selection: { anchor: s.from, head: s.to }, effects: EditorView.scrollIntoView(s.from, { y: "center" }) });
  v.focus();
}

export function runAnalysis() {
  const v = ctx && ctx.view();
  if (!v) return;
  const body = v.state.doc.toString();
  const sents = sentences(body), r = rhythm(sents), list = wordList(body);
  const others = ctx.otherLists();
  const names = properNouns([list, ...others]);
  const ch = counts(list, names);
  const book = new Map(ch);
  let bookWords = list.length;
  for (const l of others) { bookWords += l.length; for (const [w, n] of counts(l, names)) book.set(w, (book.get(w) || 0) + n); }
  const over = overused(ch, list.length, book, bookWords);
  const ech = echoes(list, names);
  const op = openings(sents);
  const span = x => ({ from: x.from, to: x.to });
  const firstOf = s => ({ from: s.firstFrom, to: s.firstTo });
  const marks = {
    flat: r.runs.flatMap(([a, b]) => sents.slice(a, b + 1).map(span)),
    echo: ech.flatMap(e => [span(e.a), span(e.b)]),
    open: op.repeats.flatMap(i => [firstOf(sents[i - 1]), firstOf(sents[i])]),
    focus: !focus ? [] : focus.kind === "word" ? list.filter(t => t.w === focus.w).map(span)
      : sents.filter(s => s.first === focus.w).map(firstOf),
  };
  showMark("focus", !ctx.el.hidden && !!focus);
  v.dispatch({ effects: setMarks.of(marks) });
  last = { sents, r, over, ech, op, body, others: others.length };
  if (!ctx.el.hidden) render();
}

function chart(sents, r, body) {
  const n = sents.length;
  if (!n) return "";
  const inRun = new Set();
  r.runs.forEach(([a, b]) => { for (let i = a; i <= b; i++) inRun.add(i); });
  const H = 60, cap = 45, w = 4;
  const y = words => H - Math.min(words, cap) * (H / cap);
  let bars = "";
  sents.forEach((s, i) => {
    const preview = ": “" + esc(body.slice(s.from, s.to).replace(/\*/g, "").split(/\s+/).slice(0, 8).join(" ")) + "…”";
    bars += `<rect data-i="${i}" x="${i * w}" y="${y(s.words)}" width="${w - 1}" height="${H - y(s.words)}" class="${inRun.has(i) ? "run" : s.words >= 30 ? "long" : ""}"><title>Sentence ${i + 1}: ${s.words} words${preview}</title></rect>`;
  });
  return `<svg class="rhythm" viewBox="0 0 ${n * w} ${H}" preserveAspectRatio="none" role="img" aria-label="Sentence lengths in order">` +
    `<line x1="0" x2="${n * w}" y1="${y(r.mean)}" y2="${y(r.mean)}" class="avg"/>${bars}</svg>`;
}

function render() {
  const { sents, r, over, ech, op, others } = last;
  // One line per kind of mark: what it marks, how many it found, and its switch.
  const mark = (k, text, n) => `<label class="row switch"><span class="name">${text} <span class="key an-${k}">like this</span></span><span class="n">${n}</span>` +
    `<input type="checkbox" data-mark="${k}"${ctx.store.get("mark-" + k) === "1" ? " checked" : ""}><i></i></label>`;
  const isFocus = (kind, w) => focus && focus.kind === kind && focus.w === w ? " on" : "";
  const quote = s => esc(last.body.slice(s.from, s.to).replace(/\*/g, "").slice(0, 70));
  let h = `<h3>Sentence rhythm</h3>`;
  h += sents.length ? `<p>${sents.length} sentences, averaging ${r.mean.toFixed(1)} words. Shortest ${r.min}, longest ${r.max}. ` +
    `Variety ±${r.sd.toFixed(1)} words: the higher this is, the less flat the rhythm tends to read.</p>` + chart(sents, r, last.body) +
    `<p class="hint">Each bar is one sentence, in order; the line is the average. Blue bars are same-length runs, amber bars are sentences of 30 words or more. Click a bar to go to that sentence.</p>` +
    mark("flat", "Mark same-length runs", r.runs.length) +
    `<p class="hint">A run is 4 or more sentences in a row within 3 words of each other.</p>`
    : `<p>No sentences yet.</p>`;

  h += `<h3>Most-used words</h3>`;
  h += over.length ? `<div class="chips">` + over.map(o =>
    `<button data-w="${esc(o.w)}" class="chip-btn${isFocus("word", o.w)}">${esc(o.w)} <b>${o.n}</b>` +
    (o.onlyHere ? ` <small>only in this chapter</small>` : o.ratio && o.ratio >= 2 ? ` <small>×${o.ratio.toFixed(1)}</small>` : "") +
    `<span class="plus" data-plus="${esc(o.w)}" title="Flag “${esc(o.w)}” as a word to avoid">+</span></button>`).join("") + `</div>` : `<p>No word is used three or more times yet.</p>`;
  h += `<p class="hint">Leaves out short common words and names. Click a word to mark it everywhere in this chapter, or its + to flag it as a word to avoid${others ? "; “×2” means twice as often as in the other chapters" : ""}.</p>`;
  h += mark("echo", "Mark close repeats", ech.length);
  let echoHint = "A close repeat is the same word again within 40 words.";
  if (ech.length) {
    const byWord = new Map();
    ech.forEach(e => byWord.set(e.w, (byWord.get(e.w) || 0) + 1));
    echoHint += ` Most often: ` + [...byWord].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, n]) => `${esc(w)} (${n})`).join(", ") + `.`;
  }
  h += `<p class="hint">${echoHint}</p>`;

  h += `<h3>Sentence openings</h3>`;
  h += op.common.length ? `<div class="chips">` + op.common.map(o =>
    `<button data-o="${esc(o.w)}" class="chip-btn${isFocus("open", o.w)}">${esc(o.w.charAt(0).toUpperCase() + o.w.slice(1))}… <b>${o.n}</b> <small>${Math.round(o.share * 100)}%</small></button>`).join("") + `</div>`
    : `<p>No opening word is used three or more times.</p>`;
  h += `<p class="hint">The words that most often start a sentence, with the share of all sentences. Click one to mark those sentences.</p>`;
  h += mark("open", "Mark repeated openings", op.repeats.length);
  h += `<p class="hint">Back-to-back sentences that start with the same word.` +
    (op.repeats.length ? ` First one: “${quote(last.sents[op.repeats[0] - 1])}” then “${quote(last.sents[op.repeats[0]])}”.` : "") + `</p>`;
  h += `<p class="hint">The marks show in the text while this tab is open.</p>`;
  ctx.el.querySelector(".panel-body").innerHTML = h;
}
