// The Threads tab: the book's loose threads, the questions the story has raised and not yet answered. It works like the Defects
// tab, but there's one list for the whole book. Paste a list or type one, then tick each thread when it's tied up, or leave it
// loose on purpose. A chapter number in a thread goes to that chapter, at the place the thread is about: the words it quotes;
// else a place set by hand; else the closest match, marked as a guess so it can be set.
// The list is one plain text file in the book's folder, "Loose Threads.md" (see threads.js), saved by itself like everything else.

import * as T from "./threads.js";
import { setState, removeDefects, parsePaste, quotesIn, prepare, locate, closest } from "./defects.js";
import { api } from "./api.js";
import { dot, couldNot, askOver, failed } from "./autosave.js";
import { setMarks, marksChanged, showMark } from "./marks.js";
import { EditorView } from "./vendor/codemirror.js";
import { popMenu } from "./dialog.js";
import { keepListMarks } from "./pastelist.js";

const FILE = "Loose Threads.md", NAME = "Loose Threads";
let ctx = null;        // { view(), current(), chapters(), text(path), label(path), openChapter(path), finds(), store, changed(), marks(), status(text) }
let open = false;
let text = "", saved = "", hash = null;   // the list now, as last saved, and the saved file's fingerprint (null: no file)
let conflict = null;   // { hash } when another app changed the file while there are unsaved changes here
let ready = false;     // false until the file has been read, so it can't be written over unread
let rows = [];         // what's listed now: [{ state, text, places, quotes: [{ from, to, phrase, at }], refs, cites, pins }]
let editing = null;    // the number of the thread being reworded
let guessed = null;    // { i, path, none }: the thread whose last click went to a closest match, or (none) found no place in the chapter
let said = "", before = null;   // what the last change did, and the text to put back if it's undone
let left = [];         // the lines the last "Add" left out
let pasting = false, going = false;
let drag = null;       // a thread being pressed or dragged: { i, y, id, row, text, rows, to, pointer }
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nameOf = p => p.split("/").pop();
const names = () => ctx.chapters().map(nameOf);

export const threadsUnsaved = () => ready && text !== saved;

export async function initThreads(c) {
  ctx = c;
  const r = await api.read(FILE);
  if (r.exists) { text = saved = r.text; hash = r.hash; }
  ready = true;
  const list = $("threads-list");
  list.addEventListener("click", e => {
    const row = e.target.closest(".defect"), on = s => e.target.closest(s);
    if (!row || on("textarea") || (drag && drag.rows)) return;
    const i = +row.dataset.i, d = rows[i];
    if (on(".box")) return change(setState(text, i, d.state === "open" ? "fixed" : "open"));
    if (on(".more")) return menu(i, on(".more"));
    if (on("[data-act='keep']")) return change(setState(text, i, "kept"));
    if (on("[data-act='edit']")) return edit(i);
    if (on("[data-act='pin']")) return pin(i);
    if (on("[data-act='unguess']")) { guessed = null; return render(); }
    if (!on(".what p") || on(".guess")) return;
    if (on("[data-c]")) return go(i, ctx.chapters()[+on("[data-c]").dataset.c]);
    go(i, null, on("[data-q]") && d.quotes[+on("[data-q]").dataset.q].at);
  });
  list.addEventListener("keydown", e => {
    const q = e.target.closest("[data-q],[data-c]");
    if (q && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); q.click(); }
  });
  list.addEventListener("contextmenu", e => {
    const row = e.target.closest(".defect");
    if (row && !e.target.closest("textarea")) { e.preventDefault(); menu(+row.dataset.i, { x: e.clientX, y: e.clientY }); }
  });
  dragRows(list);
  keepListMarks($("threads-text"));
  $("threads-left").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.act === "hide") { left = []; said = ""; before = null; return render(); }
    const all = b.dataset.act === "all", i = +b.dataset.i, r = T.addThreads(text, (all ? left : [left[i]]).map(t => ({ text: t })));
    left = all ? [] : left.filter((_, k) => k !== i);
    change(r.text, r.added ? `Added ${r.added}.` : "Already in the list.", false);
  });
  $("threads-open-paste").addEventListener("click", () => { pasting = true; said = ""; before = null; left = []; render(); $("threads-text").focus(); });
  $("threads-cancel").addEventListener("click", () => { pasting = false; $("threads-text").value = ""; render(); });
  $("threads-add").addEventListener("click", add);
  $("threads-said").addEventListener("click", e => { if (e.target.closest("button") && before !== null) change(before); });
  $("threads-clear").addEventListener("click", () => {
    const which = rows.map((d, i) => (d.state === "fixed" ? i : -1)).filter(i => i >= 0);
    change(removeDefects(text, which), `Removed ${which.length} tied up.`);
  });
  for (const [id, pref, on] of [["threads-show-handled", "threads-hide-handled", "0"], ["threads-only-here", "threads-only-here", "1"]])
    $(id).addEventListener("change", e => { ctx.store.set(pref, e.target.checked ? on : on === "1" ? "0" : "1"); render(); });
}

export function setThreadsOpen(on) {
  open = on;
  $("threads").hidden = !on;
  showMark("thread", on);
  const v = ctx.view();
  if (v) v.dispatch({ effects: marksChanged.of(null) });
  if (on) refreshThreads(); else commit();
}

// ---------- finding what the threads are about ----------
const lookups = new Map();   // chapter -> its text ready for looking things up, made again only when the text changes
function hay(path) {
  const t = ctx.text(path), h = lookups.get(path);
  if (h && h.doc === t) return h;
  const n = prepare(t);
  lookups.set(path, n);
  return n;
}
const find = (phrase, paths) => { for (const path of paths) { const at = locate(hay(path), phrase); if (at) return { path, ...at }; } return null; };

// Looks everything up again: another chapter opened, or a chapter's text or the chapters' order changed.
export function refreshThreads() {
  if (!ctx || !ready || !open || !ctx.view() || !ctx.current()) return;
  const all = ctx.chapters(), ns = names();
  rows = T.parseThreads(text).map(d => {
    const refs = T.refsIn(d.text, ns), cites = T.chaptersIn(d.text, ns).map(k => all[k]);
    const order = [...cites, ...all.filter(p => !cites.includes(p))];   // the chapters it names are looked in first
    return { ...d, refs, cites, quotes: quotesIn(d.text).map(q => ({ ...q, at: find(q.phrase, order) })), pins: d.places.map(w => find(w, order)).filter(Boolean) };
  });
  // In the open chapter: the words each open thread quotes, or the place set by hand.
  const here = ctx.current(), marks = rows.filter(d => d.state === "open").map(d => placeIn(d, here)).filter(Boolean);
  ctx.view().dispatch({ effects: setMarks.of({ thread: marks.map(({ from, to }) => ({ from, to })) }) });
  if (editing === null) render();
}
// Where in one chapter a thread is known to be: a place set by hand comes before a quote, or null.
const placeIn = (d, path) => d.pins.find(p => p.path === path) || (d.quotes.map(q => q.at && q.at.path === path ? q.at : locateIn(q.phrase, d, path)).find(Boolean)) || null;
const locateIn = (phrase, d, path) => (d.cites.includes(path) ? find(phrase, [path]) : null);

// How many open threads name a chapter, for the chapter list.
let counted = null, counts = new Map();
export function openThreads(path) {
  if (!ready) return 0;
  const ns = names(), k = text + "\n" + ns.join("\n");
  if (counted !== k) {
    counted = k; counts = new Map();
    for (const d of T.parseThreads(text)) if (d.state === "open") for (const c of T.chaptersIn(d.text, ns)) counts.set(ns[c], (counts.get(ns[c]) || 0) + 1);
  }
  return counts.get(nameOf(path)) || 0;
}

// Goes to thread i's place: at if given (a quote that was clicked), else its place in the chapter asked for, else in the
// first chapter where it has one. With nothing known, the closest match, which is said to be a guess.
async function go(i, path, at) {
  if (going) return;
  const d = rows[i], look = path ? [path] : d.cites.length ? d.cites : ctx.chapters();
  let guess = false;
  if (!at) for (const p of look) if ((at = placeIn(d, p))) break;
  if (!at && !path) at = d.pins[0] || (d.quotes.find(q => q.at) || {}).at;
  if (!at) {
    const words = T.withoutNotes(d.text);
    for (const p of look) { const c = closest(hay(p), words); if (c && (!at || c.share > at.share)) at = { path: p, ...c }; }
    guess = !!at;
  }
  const to = at ? at.path : path || d.cites[0];
  if (!to) return;
  going = true;
  const asked = ctx.finds();
  try {
    if (to !== ctx.current()) await ctx.openChapter(to);
    if (asked !== ctx.finds() || !open || to !== ctx.current()) return;   // ⌘F was pressed, or you've gone somewhere else
    guessed = guess || !at ? { i, path: to, none: !at } : null;
    render();
    const v = ctx.view();
    if (!at || at.to > v.state.doc.length) return;
    v.dispatch({ selection: { anchor: at.from, head: at.to }, effects: EditorView.scrollIntoView(at.from, { y: "center" }) });
    v.focus();
  } finally { going = false; }
}
// Sets thread i's place in the open chapter to what's selected there. Its places in other chapters stay.
function pin(i) {
  const v = ctx.view(), sel = v.state.selection.main, words = v.state.sliceDoc(sel.from, sel.to).trim(), here = ctx.current();
  if (!words) return ctx.status("Select the words in the chapter where this thread is, then try again.");
  guessed = null;
  change(T.setPlaces(text, i, [...rows[i].places.filter(w => !locate(hay(here), w)), words]));
}

// ---------- changing the list ----------
// An unsaved change until the next save. With a message, it can be undone from the tab (unless undo is false).
function change(t, message = "", undo = true) {
  before = message && undo ? text : null;
  said = message;
  text = t;
  if (conflict && text === saved) watchThreads();
  refreshThreads();
  ctx.changed();
}
function add() {
  const box = $("threads-text"), p = parsePaste(box.value);
  if (!p.items.length) { said = "Nothing to add yet. Paste or type a list above, one thread to a line."; before = null; render(); return box.focus(); }
  const r = T.addThreads(text, p.items), n = p.left.length;
  left = p.left;
  box.value = "";
  pasting = false;
  change(r.text, (r.added ? `Added ${r.added}.` : "Nothing new to add.") +
    (r.already ? ` ${r.already === 1 ? "1 was" : r.already + " were"} already in the list.` : "") +
    (n ? ` ${n === 1 ? "This line has" : `These ${n} lines have`} no number or bullet, so ${n === 1 ? "it was" : "they were"} left out.` : ""), false);
}
// ---------- putting the threads in your own order ----------
function move(i, to) { guessed = null; change(T.moveThread(text, i, to)); }
const listed = () => [...$("threads-list").querySelectorAll(".thread")];
// Drag a thread to move it. A press that doesn't travel is an ordinary click. Near the top or bottom of the tab, the list
// scrolls along. Esc leaves everything as it was.
function dragRows(list) {
  const pane = $("threads");
  const aim = () => {
    const { rows: rs, pointer } = drag;
    let to = rs.findIndex(r => { const b = r.getBoundingClientRect(); return pointer < b.top + b.height / 2; });
    if (to < 0) to = rs.length;
    drag.to = to;
    rs.forEach((r, k) => { r.classList.toggle("drop-before", k === to); r.classList.toggle("drop-after", to === rs.length && k === rs.length - 1); });
  };
  const scroll = () => {
    if (!drag || !drag.rows) return;
    const b = pane.getBoundingClientRect(), up = b.top + 48 - drag.pointer, down = drag.pointer - (b.bottom - 48);
    const by = up > 0 ? -Math.min(14, 2 + up / 4) : down > 0 ? Math.min(14, 2 + down / 4) : 0;
    if (by) { pane.scrollTop += by; aim(); }
  };
  const end = drop => {
    if (!drag) return;
    const d = drag;
    clearInterval(d.timer);
    if (!d.rows) { drag = null; return; }
    setTimeout(() => { if (drag === d) drag = null; refreshThreads(); });   // after the click that the end of a drag makes
    for (const r of d.rows) r.classList.remove("lift", "drop-before", "drop-after");
    if (!drop || text !== d.text) return;   // Esc, or another app changed the list meanwhile
    const at = d.to < d.rows.length ? +d.rows[d.to].dataset.i : +d.rows[d.rows.length - 1].dataset.i + 1;
    move(d.i, at);
  };
  list.addEventListener("pointerdown", e => {
    const row = e.target.closest(".thread");
    if (!row || e.button !== 0 || editing !== null || e.target.closest("button,textarea")) return;
    drag = { i: +row.dataset.i, y: e.clientY, id: e.pointerId, row, text, rows: null };
  });
  window.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.rows) {
      if (Math.abs(e.clientY - drag.y) < 6) return;
      if (!drag.row.isConnected) drag.row = listed().find(r => +r.dataset.i === drag.i);   // redrawn since the press
      if (!drag.row || text !== drag.text) { drag = null; return; }
      drag.rows = listed();
      drag.row.classList.add("lift");
      drag.timer = setInterval(scroll, 16);
    }
    drag.pointer = e.clientY;
    aim();
  });
  window.addEventListener("pointerup", () => end(true));
  window.addEventListener("pointercancel", () => end(false));
  window.addEventListener("keydown", e => { if (e.key === "Escape" && drag && drag.rows) { e.preventDefault(); e.stopPropagation(); end(false); } }, true);
}
function menu(i, anchor) {
  commit();
  const seen = listed().map(r => +r.dataset.i), k = seen.indexOf(i);   // up and down go past the ones that show
  const d = rows[i], set = state => () => change(setState(text, i, state));
  popMenu(anchor, [
    { label: "Tied Up", disabled: d.state === "fixed", run: set("fixed") },
    { label: "Leave Loose", disabled: d.state === "kept", run: set("kept") },
    { label: "Open Again", disabled: d.state === "open", run: set("open") }, "-",
    { label: "Move to Top", disabled: i === 0, run: () => move(i, 0) },
    { label: "Move Up", disabled: k <= 0, run: () => move(i, seen[k - 1]) },
    { label: "Move Down", disabled: k < 0 || k === seen.length - 1, run: () => move(i, seen[k + 1] + 1) },
    { label: "Move to Bottom", disabled: i === rows.length - 1, run: () => move(i, rows.length) }, "-",
    { label: "Change the Wording", run: () => edit(i) },
    { label: "Set Place to the Selection in the Chapter", run: () => pin(i) },
    { label: "Forget the Places Set for It", disabled: !d.places.length, run: () => { guessed = null; change(T.setPlaces(text, i, [])); } }, "-",
    { label: "Remove from the List", run: () => { guessed = null; change(removeDefects(text, [i]), "Removed."); } },
  ]);
}
// Rewording a thread in place: Return or a click elsewhere keeps it, Esc doesn't.
function edit(i) {
  commit();
  editing = i;
  render();
  const b = $("threads-list").querySelector("textarea");
  if (!b) { editing = null; return; }
  const fit = () => { b.style.height = "auto"; b.style.height = b.scrollHeight + "px"; };
  fit();
  b.addEventListener("input", fit);
  b.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); commit(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editing = null; refreshThreads(); }
  });
  b.addEventListener("blur", () => commit());
  b.focus();
  b.setSelectionRange(b.value.length, b.value.length);
}
function commit() {
  if (editing === null) return;
  const b = $("threads-list").querySelector("textarea"), i = editing;
  editing = null;
  const t = b ? T.reword(text, i, b.value) : text;
  if (t !== text) change(t); else refreshThreads();
}

// ---------- drawing ----------
export function refreshThreadsMark() {
  if (!open) return;
  $("threads-name").textContent = NAME + (conflict ? "  ⚠" : dot(threadsUnsaved(), NAME));
  $("threads-clash").hidden = !conflict;
}
// A thread's words, with what can be clicked: the wording it quotes and the chapters it names.
function wordsOf(d) {
  const spots = d.quotes.map((q, j) => ({ ...q, j })).concat(d.refs.filter(r => !d.quotes.some(q => r.from < q.to && r.to > q.from))).sort((a, b) => a.from - b.from);
  let h = "", at = 0;
  for (const s of spots) {
    h += esc(d.text.slice(at, s.from));
    const w = esc(d.text.slice(s.from, s.to));
    h += s.chapters ? `<span class="chref" data-c="${s.chapters[0]}" role="link" tabindex="0" title="Go to ${esc(ctx.label(ctx.chapters()[s.chapters[0]]))}">${w}</span>`
      : s.at ? `<span class="q" data-q="${s.j}" role="link" tabindex="0" title="Go to this in ${esc(ctx.label(s.at.path))}">${w}</span>`
      : `<span class="gone" title="This wording isn't in the book now. Click to go to the closest match.">${w}</span>`;
    at = s.to;
  }
  return h + esc(d.text.slice(at));
}
function render() {
  if (!open || !ready || (drag && drag.rows)) return;
  const total = rows.length, n = s => rows.filter(d => d.state === s).length, todo = n("open"), tied = n("fixed"), kept = n("kept");
  const hide = ctx.store.get("threads-hide-handled") === "1", only = ctx.store.get("threads-only-here") === "1", here = ctx.current();
  refreshThreadsMark();
  $("threads-count").textContent = !total ? "No loose threads are listed yet." : todo ? `${todo} of ${total} still loose` : `All ${total} handled: ${tied} tied up, ${kept} left loose`;
  $("threads-count").classList.toggle("done", total > 0 && !todo);
  let shown = 0;
  $("threads-list").innerHTML = rows.map((d, i) => {
    if (i !== editing && ((hide && d.state !== "open") || (only && !d.cites.includes(here)))) return "";
    shown++;
    const tip = d.state === "fixed" ? "Tied up. Click to open it again." : d.state === "kept" ? "Left loose. Click to open it again." : "Tick this when it's tied up";
    const note = guessed && guessed.i === i && guessed.path === here
      ? `<p class="guess">${guessed.none ? "No place for this was found in the chapter. To give it one," : "This is the closest match, not an exact one. If it's the wrong place,"} select the right words in the chapter, then <button class="link" data-act="pin">Set Place to the Selection</button>. <button class="link" data-act="unguess">Hide</button></p>` : "";
    return `<div class="defect thread ${d.state}" data-i="${i}">` +
      `<button class="box" role="checkbox" aria-checked="${{ open: "false", fixed: "true", kept: "mixed" }[d.state]}" aria-label="${tip}" title="${tip}"></button>` +
      `<div class="what">` + (i === editing ? `<textarea rows="1" aria-label="The thread's wording">${esc(d.text)}</textarea>` : `<p title="Click to go to this in the chapter">${wordsOf(d)}</p>${note}` +
        (d.state === "kept" ? `<span class="tag">Left loose</span> ` : d.state === "open" ? `<button class="link" data-act="keep" title="You mean to leave this one open">Leave loose</button> ` : "") +
        `<button class="link" data-act="edit" title="Change the wording, or the chapters it names">Edit</button>`) + `</div>` +
      `<button class="more" aria-label="More for this thread" title="More">⋯</button></div>`;
  }).join("") || (total ? `<p class="hint">${only ? `None to show for ${esc(ctx.label(here))}.` : "None to show."}</p>` : "");
  $("threads-here-row").hidden = !total;
  $("threads-order").hidden = total < 2;
  $("threads-only-here").checked = only;
  $("threads-handled-row").hidden = total === todo;
  $("threads-show-handled").checked = !hide;
  $("threads-clear").hidden = !tied;
  $("threads-clear").textContent = `Remove the ${tied === 1 ? "one that's" : tied + " that are"} tied up`;
  const box = pasting || !total;
  $("threads-paste").hidden = !box;
  $("threads-open-paste").hidden = box;
  $("threads-cancel").hidden = !total;
  $("threads-said").innerHTML = esc(said) + (before !== null ? ` <button class="link">Undo</button>` : "");
  $("threads-said").hidden = !said;
  $("threads-left").hidden = !left.length;
  $("threads-left").innerHTML = left.map((t, i) => `<div class="leftout"><p>${esc(t)}</p><button class="link" data-act="one" data-i="${i}">Add</button></div>`).join("") +
    `<p>${left.length > 1 ? `<button class="link" data-act="all">Add All ${left.length}</button> · ` : ""}<button class="link" data-act="hide">Leave ${left.length === 1 ? "It" : "Them"} Out</button></p>`;
  ctx.marks();
}

// ---------- the file ----------
// Saves the list if it has changed, never over a newer version without asking. Resolves to true if it was saved.
// typing: a save that comes by itself. A thread that's being reworded is left open, and saved once that's done.
export async function saveThreads(typing) {
  if (!typing) commit();
  if (!threadsUnsaved()) return false;
  if (conflict && !askOver(`“${FILE}” was changed in another app after you started changing the list here.\n\nSave your version over it? (Cancel keeps both: your changes stay here, unsaved.)`)) { failed(NAME); return false; }
  const t = text, w = await api.write(FILE, t, conflict ? conflict.hash : hash);
  if (w.status === 200) { saved = t; hash = w.hash; conflict = null; }
  else if (w.status === 409) { conflict = { hash: w.hash ?? null }; failed(NAME); ctx.status(NAME + " not saved: it was changed in another app"); }
  else couldNot(`Do Tell couldn't save “${FILE}”: ${w.error || "unknown problem"}\nYour list is still here, unsaved.`, NAME);
  refreshThreadsMark();
  return w.status === 200;
}
// Picks up changes made in another app, or marks a clash if there are unsaved changes here.
export async function watchThreads() {
  if (!ready || editing !== null) return;
  const h = (await api.hashes([FILE])).hashes[FILE];
  if (h === undefined || (h === hash && !conflict) || (conflict && conflict.hash === h && threadsUnsaved())) return;
  if (h === hash) { conflict = null; refreshThreadsMark(); return; }
  if (threadsUnsaved()) { conflict = { hash: h }; refreshThreadsMark(); return; }
  const r = h === null ? { exists: false } : await api.read(FILE);
  if (threadsUnsaved() || editing !== null) return;   // changed here while the file was being read: look again next time
  if (saved) api.keep(FILE, saved);
  text = saved = r.exists ? r.text : "";
  hash = r.exists ? r.hash : null;
  conflict = null; said = ""; before = null; guessed = null;
  refreshThreads();
  ctx.changed();
}
// After chapters are moved, renamed, added or taken out: the numbers in the threads follow their chapters (see followChapters).
export function threadsFollow(was, now, become) {
  if (!ready) return;
  commit();
  const t = T.followChapters(text, was, now, become);
  if (t === text) return;
  text = t; before = null; said = "";
  ctx.changed();
}
