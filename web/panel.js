// The Analysis tab: sentence rhythm, most-used words, sentence openings.
// It updates as you type (shortly after you pause) and can mark what it finds
// in the text. Click a bar in the rhythm chart to jump to that sentence. Click a
// word, an opening or a count to go to the next place it occurs, and again for the
// one after; a small bar at the bottom says which one it is and steps both ways.

import { sentences, rhythm, wordList, properNouns, counts, overused, echoes, openings } from "./analytics.js";
import { setMarks, marksChanged, showMark } from "./marks.js";
import { EditorView } from "./vendor/codemirror.js";

let ctx = null;      // {el, view(), otherLists(), store}
let focus = null;    // what is being stepped through: {kind: "word" | "open" | "flat" | "echo" | "repeat", w, now}
                     // w: the word (null for all of them); now: the place last gone to, {from, to}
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
    const by = e.target.closest("[data-step]");
    if (by) return step(+by.dataset.step, e.detail > 0);
    if (e.target.closest("[data-done]")) return clearFocus();
    const b = e.target.closest("[data-kind]");
    if (!b) return;
    e.preventDefault();   // a count sits inside its switch's label
    const kind = b.dataset.kind, w = b.dataset.w || null;
    if (!focus || focus.kind !== kind || focus.w !== w) focus = { kind, w, now: null };
    step(1, e.detail > 0);
  });
  ctx.el.addEventListener("keydown", e => {
    if (e.key === "Escape" && focus) { e.preventDefault(); clearFocus(); }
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
  // Runs being stepped through show their own underline, even with their switch off.
  for (const k of KINDS) showMark(k, open && (ctx.store.get("mark-" + k) === "1" || (k === "flat" && !!focus && focus.kind === "flat")));
  showMark("focus", open && !!focus);
  showMark("now", open && !!focus);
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

function clearFocus() {
  focus = null;
  runAnalysis();
}

// Every place of the kind being stepped through, in order: {from, to, spans}. spans are the words to
// point out (both words of a close repeat, say); from and to take in the whole place.
function placesOf({ sents, r, ech, op, list }) {
  if (!focus) return [];
  const { kind, w } = focus;
  const span = x => ({ from: x.from, to: x.to }), firstOf = s => ({ from: s.firstFrom, to: s.firstTo });
  const place = spans => ({ from: spans[0].from, to: spans[spans.length - 1].to, spans });
  if (kind === "word") return list.filter(t => t.w === w).map(t => place([span(t)]));
  if (kind === "open") return sents.filter(s => s.first === w).map(s => place([firstOf(s)]));
  if (kind === "flat") return r.runs.map(([a, b]) => place(sents.slice(a, b + 1).map(span)));
  if (kind === "echo") return ech.filter(e => !w || e.w === w).map(e => place([span(e.a), span(e.b)])).sort((a, b) => a.from - b.from || a.to - b.to);
  return op.repeats.map(i => place([firstOf(sents[i - 1]), firstOf(sents[i])]));
}
// Where a place is after the text was changed: typing above it pushes it along.
function moved(p, before, after) {
  if (before === after) return p;
  const most = Math.min(before.length, after.length);
  let same = 0;   // how much of the end is unchanged
  while (same < most && before[before.length - 1 - same] === after[after.length - 1 - same]) same++;
  const by = p.from >= before.length - same ? after.length - before.length : 0;
  return { from: p.from + by, to: p.to + by };
}
const nowAt = places => focus && focus.now ? places.findIndex(p => p.from === focus.now.from && p.to === focus.now.to) : -1;

// Goes to the next place (or the one before), counting from the cursor, and round to the start again.
// A single word is selected. For anything longer the cursor only goes to its start, so typing can't replace it.
function step(dir, enter) {
  const v = ctx.view();
  if (!v || !focus) return;
  runAnalysis();   // the text may have changed only a moment ago
  const places = last.places, n = places.length;
  if (!n) return;
  const at = nowAt(places), sel = v.state.selection.main;
  let i;
  if (at >= 0 && sel.from === focus.now.from) i = (at + dir + n) % n;
  else if (dir > 0) i = Math.max(0, places.findIndex(p => p.from >= sel.from));
  else { i = places.findLastIndex(p => p.from < sel.from); if (i < 0) i = n - 1; }
  const p = places[i];
  focus.now = { from: p.from, to: p.to };
  v.dispatch({ selection: { anchor: p.from, head: p.spans.length > 1 || focus.kind === "flat" ? p.from : p.to },
    effects: EditorView.scrollIntoView(p.from, { y: "center" }) });
  runAnalysis();
  // A click puts the cursor in the page; from the keyboard, stay on the button so Return goes on to the next.
  if (enter) v.focus();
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
  if (focus && focus.now && last) focus.now = moved(focus.now, last.body, body);
  const places = placesOf({ sents, r, ech, op, list }), at = nowAt(places);
  if (at < 0 && focus) focus.now = null;
  const marks = {
    flat: r.runs.flatMap(([a, b]) => sents.slice(a, b + 1).map(span)),
    echo: ech.flatMap(e => [span(e.a), span(e.b)]),
    open: op.repeats.flatMap(i => [firstOf(sents[i - 1]), firstOf(sents[i])]),
    focus: focus && focus.kind !== "flat" ? places.flatMap(p => p.spans) : [],
    now: at >= 0 ? places[at].spans : [],
  };
  applyShown();
  v.dispatch({ effects: setMarks.of(marks) });
  last = { sents, r, over, ech, op, body, places, at, others: others.length };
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
  // The number is a button that goes to the next one.
  const goTo = { flat: "flat", echo: "echo", open: "repeat" };
  const mark = (k, text, n) => `<label class="row switch"><span class="name">${text} <span class="key an-${k}">like this</span></span>${n ? `<button class="go${isFocus(goTo[k], null)}" data-kind="${goTo[k]}" title="Go to the next one" aria-label="${n}, go to the next one">${n} ›</button>` : `<span class="n">0</span>`}` +
    `<input type="checkbox" data-mark="${k}"${ctx.store.get("mark-" + k) === "1" ? " checked" : ""}><i></i></label>`;
  const isFocus = (kind, w) => focus && focus.kind === kind && focus.w === w ? " on" : "";
  const quote = s => esc(last.body.slice(s.from, s.to).replace(/\*/g, "").slice(0, 70));
  let h = `<h3>Sentence rhythm</h3>`;
  h += sents.length ? `<p>${sents.length} sentences, averaging ${r.mean.toFixed(1)} words. Shortest ${r.min}, longest ${r.max}. ` +
    `Variety ±${r.sd.toFixed(1)} words: the higher this is, the less flat the rhythm tends to read.</p>` + chart(sents, r, last.body) +
    `<p class="hint">Each bar is one sentence, in order; the line is the average. Blue bars are same-length runs, amber bars are sentences of 30 words or more. Click a bar to go to that sentence.</p>` +
    mark("flat", "Mark same-length runs", r.runs.length) +
    `<p class="hint">A run is 4 or more sentences in a row within 3 words of each other. Click the number to go to the next one.</p>`
    : `<p>No sentences yet.</p>`;

  h += `<h3>Most-used words</h3>`;
  h += over.length ? `<div class="chips">` + over.map(o =>
    `<button data-kind="word" data-w="${esc(o.w)}" class="chip-btn${isFocus("word", o.w)}">${esc(o.w)} <b>${o.n}</b>` +
    (o.onlyHere ? ` <small>only in this chapter</small>` : o.ratio && o.ratio >= 2 ? ` <small>×${o.ratio.toFixed(1)}</small>` : "") +
    `<span class="plus" data-plus="${esc(o.w)}" title="Flag “${esc(o.w)}” as a word to avoid">+</span></button>`).join("") + `</div>` : `<p>No word is used three or more times yet.</p>`;
  h += `<p class="hint">Leaves out short common words and names. Click a word to go to the next place it's used in this chapter, or its + to flag it as a word to avoid${others ? "; “×2” means twice as often as in the other chapters" : ""}.</p>`;
  h += mark("echo", "Mark close repeats", ech.length);
  h += `<p class="hint">A close repeat is the same word again within 40 words.${ech.length ? " Click the number to go through them all, or a word for just its own:" : ""}</p>`;
  if (ech.length) {
    const byWord = new Map();
    ech.forEach(e => byWord.set(e.w, (byWord.get(e.w) || 0) + 1));
    h += `<div class="chips">` + [...byWord].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, n]) =>
      `<button data-kind="echo" data-w="${esc(w)}" class="chip-btn${isFocus("echo", w)}">${esc(w)} <b>${n}</b></button>`).join("") + `</div>`;
  }

  h += `<h3>Sentence openings</h3>`;
  h += op.common.length ? `<div class="chips">` + op.common.map(o =>
    `<button data-kind="open" data-w="${esc(o.w)}" class="chip-btn${isFocus("open", o.w)}">${esc(o.w.charAt(0).toUpperCase() + o.w.slice(1))}… <b>${o.n}</b> <small>${Math.round(o.share * 100)}%</small></button>`).join("") + `</div>`
    : `<p>No opening word is used three or more times.</p>`;
  h += `<p class="hint">The words that most often start a sentence, with the share of all sentences. Click one to go to the next sentence that starts with it.</p>`;
  h += mark("open", "Mark repeated openings", op.repeats.length);
  h += `<p class="hint">Back-to-back sentences that start with the same word. Click the number to go to the next pair.` +
    (op.repeats.length ? ` First one: “${quote(last.sents[op.repeats[0] - 1])}” then “${quote(last.sents[op.repeats[0]])}”.` : "") + `</p>`;
  h += `<p class="hint">The marks show in the text while this tab is open.</p>`;
  if (focus) h += stepper();
  // Drawing it again would lose the button the keyboard is on, so find the same one afterwards.
  const had = ctx.el.contains(document.activeElement) ? document.activeElement : null;
  const same = had && ["data-kind", "data-w", "data-step", "data-mark"].filter(a => had.hasAttribute(a)).map(a => `[${a}="${CSS.escape(had.getAttribute(a))}"]`).join("");
  ctx.el.querySelector(".panel-body").innerHTML = h;
  const again = same && ctx.el.querySelector(same);
  if (again) again.focus({ preventScroll: true });
}

// The bar at the bottom while something is being stepped through: what, which one of how many, back, on, done.
function stepper() {
  const { kind, w } = focus, n = last.places.length;
  const what = { word: `“${esc(w)}”`, open: `Starts with “${esc(w)}”`, flat: "Same-length runs", echo: w ? `Close repeats of “${esc(w)}”` : "Close repeats", repeat: "Repeated openings" }[kind];
  const off = n ? "" : " disabled";
  return `<div class="stepper"><span class="what">${what}</span><span class="n" aria-live="polite">${last.at >= 0 ? `${last.at + 1} of ${n}` : n}</span>` +
    `<button class="btn" data-step="-1" title="The one before" aria-label="The one before"${off}>‹</button>` +
    `<button class="btn" data-step="1" title="The next one" aria-label="The next one"${off}>›</button>` +
    `<button class="btn" data-done title="Take the marks away (Esc)" aria-label="Take the marks away">✕</button></div>`;
}
