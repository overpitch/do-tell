// Search (⌘F): finds a word or phrase in every chapter of the book, or only in the chapter that's open.
// It takes the place of the tab on the right while it's in use, so the chapter list and the page stay in view.
// It looks at the chapters as they are now, unsaved changes included, and never changes any text.

import { findAll, around } from "./search.js";
import { setMarks, marksChanged, showMark } from "./marks.js";
import { EditorView } from "./vendor/codemirror.js";

const MOST = 300;    // results listed at once; the counts and "next" always cover them all
let ctx = null;      // { view(), current(), chapters(), text(path), label(path), openChapter(path), store, changed(), close() } from app.js
let open = false;
let found = [];      // [{ path, hits: [{ from, to }] }], only the chapters that have some, in book order
let now = null;      // the match last gone to: { path, from, to }
let timer = 0, going = false;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const count = n => n.toLocaleString("en-US");

const query = () => $("search-text").value;
const hereOnly = () => ctx.store.get("search-here") === "1";
const options = () => ({ caps: ctx.store.get("search-caps") === "1", whole: ctx.store.get("search-whole") === "1" });
const total = () => found.reduce((n, c) => n + c.hits.length, 0);
export const foundIn = path => { const c = open && found.find(c => c.path === path); return c ? c.hits.length : 0; };

export function initSearch(c) {
  ctx = c;
  const box = $("search-text");
  box.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { now = null; refreshSearch(); }, 120); });
  $("search").addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); ctx.close(); }
    if (e.key === "Enter" && e.target === box && !e.isComposing) { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
  });
  for (const [id, here] of [["search-all", "0"], ["search-here", "1"]])
    $(id).addEventListener("change", () => { ctx.store.set("search-here", here); refreshSearch(); });
  for (const id of ["search-whole", "search-caps"])
    $(id).addEventListener("change", e => { ctx.store.set(id, e.target.checked ? "1" : "0"); refreshSearch(); });
  $("search-next").addEventListener("click", () => step(1));
  $("search-prev").addEventListener("click", () => step(-1));
  $("search-close").addEventListener("click", () => ctx.close());
  $("search-list").addEventListener("click", e => {
    const b = e.target.closest("[data-c]");
    if (b) go(found[+b.dataset.c].path, +b.dataset.i, true);
  });
}

export function setSearchOpen(on) {
  if (!ctx || open === on) return;
  open = on;
  showMark("find", on);
  showMark("findnow", on);
  const v = ctx.view();
  if (v) v.dispatch({ effects: marksChanged.of(null) });
  if (on) refreshSearch(); else { clearTimeout(timer); now = null; }
}

// Puts the cursor in the search box, with the words selected in the chapter (if a few are) ready to look for.
export function focusSearch() {
  const v = ctx.view(), box = $("search-text"), sel = v.state.selection.main;
  if (!sel.empty && v.hasFocus && !(now && now.from === sel.from && now.to === sel.to)) {
    const words = v.state.sliceDoc(sel.from, sel.to).replace(/\*/g, "").trim();
    if (words && words.length <= 80 && !/[\r\n]/.test(words)) box.value = words;
  }
  box.focus();   // before anything that takes time or could go wrong
  box.select();
  refreshSearch();
}

// Looks again: after the words, the choices, the open chapter or any chapter's text changed.
export function refreshSearch() {
  if (!ctx || !open || !ctx.view() || !ctx.current()) return;
  clearTimeout(timer);
  const here = hereOnly(), opt = options(), q = query();
  $(here ? "search-here" : "search-all").checked = true;
  $("search-whole").checked = opt.whole;
  $("search-caps").checked = opt.caps;
  found = (here ? [ctx.current()] : ctx.chapters()).map(path => ({ path, hits: findAll(ctx.text(path), q, opt) })).filter(c => c.hits.length);
  if (now && place(now) < 0) now = null;
  mark();
  render();
  ctx.changed();
}
// Which of its chapter's matches this is, or -1.
const place = m => { const c = found.find(c => c.path === m.path); return c ? c.hits.findIndex(h => h.from === m.from && h.to === m.to) : -1; };

// The open chapter's matches are colored in the page, the one last gone to more strongly.
function mark() {
  const c = found.find(c => c.path === ctx.current());
  const on = now && now.path === ctx.current() ? now : null;
  ctx.view().dispatch({ effects: setMarks.of({ find: c ? c.hits.filter(h => !on || h.from !== on.from) : [], findnow: on ? [{ from: on.from, to: on.to }] : [] }) });
}

function summary() {
  const n = total();
  if (!query().trim()) return "";
  const where = hereOnly() ? ctx.label(ctx.current()) : null;
  if (!n) return where ? `Not found in ${where}` : "Not found in any chapter";
  if (now) {
    let before = 0;
    for (const c of found) { if (c.path === now.path) break; before += c.hits.length; }
    return `${count(before + place(now) + 1)} of ${count(n)}`;
  }
  return where ? `${count(n)} in ${where}` : `${count(n)} in ${found.length} ${found.length === 1 ? "chapter" : "chapters"}`;
}

function render() {
  const n = total();
  $("search-count").textContent = summary();
  $("search-next").disabled = $("search-prev").disabled = !n;
  let left = MOST, h = "";
  found.forEach((c, k) => {
    if (left <= 0) return;
    h += `<h3>${esc(ctx.label(c.path))}<span class="n">${count(c.hits.length)}</span></h3>`;
    const text = ctx.text(c.path);
    c.hits.slice(0, left).forEach((m, i) => {
      const w = around(text, m), on = now && now.path === c.path && now.from === m.from;
      h += `<button class="hit${on ? " on" : ""}" data-c="${k}" data-i="${i}"${on ? ' aria-current="true"' : ""}>${esc(w.before)}<mark>${esc(w.match)}</mark>${esc(w.after)}</button>`;
    });
    left -= c.hits.length;
  });
  if (n > MOST) h += `<p class="hint">Only the first ${MOST} are listed. Next and Previous go through all ${count(n)}.</p>`;
  $("search-list").innerHTML = h;
}

// The next match after the cursor (or the one before it), going on into the next chapter and round to the start again.
export function step(dir) {
  if (!open) return false;
  refreshSearch();   // the words may have been typed only a moment ago
  if (!found.length || going) return true;
  const paths = ctx.chapters(), at = paths.indexOf(ctx.current());
  const { from, to } = ctx.view().state.selection.main;
  const mine = found.find(c => c.path === ctx.current());
  if (mine) {
    const i = dir > 0 ? mine.hits.findIndex(h => h.from >= to) : mine.hits.findLastIndex(h => h.to <= from);
    if (i >= 0) { go(mine.path, i); return true; }
  }
  const next = dir > 0 ? found.find(c => paths.indexOf(c.path) > at) || found[0]
    : found.findLast(c => paths.indexOf(c.path) < at) || found[found.length - 1];
  go(next.path, dir > 0 ? 0 : next.hits.length - 1);
  return true;
}

// Goes to a chapter's match number i: opens the chapter if need be, and selects the words in the middle of the page.
// The cursor goes into the page only when asked (a click), so Return can be pressed again and again in the box.
async function go(path, i, enter = false) {
  if (going) return;
  going = true;
  const asked = ctx.finds();
  try {
    if (path !== ctx.current()) await ctx.openChapter(path);
    if (asked !== ctx.finds()) return;   // ⌘F was pressed while the chapter opened: the cursor stays in the box
    if (!open || path !== ctx.current()) return;
    const c = found.find(c => c.path === path), m = c && c.hits[Math.min(i, c.hits.length - 1)], v = ctx.view();
    if (!m) return;
    now = { path, ...m };
    v.dispatch({ selection: { anchor: m.from, head: m.to }, effects: EditorView.scrollIntoView(m.from, { y: "center" }) });
    if (enter) v.focus();
    mark();
    render();
    const row = $("search-list").querySelector(".hit.on");
    if (row) row.scrollIntoView({ block: "nearest" });
  } finally { going = false; }
}
