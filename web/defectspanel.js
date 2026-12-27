// The Defects tab: the open chapter's list of things to fix. Paste a list in (from an editor, a reader,
// or an AI you asked to proofread), then tick each defect off as fixed, or mark it "kept as is" when you
// disagree and are leaving the passage alone. The count at the top says how many are still open.
// Click a defect to go to its place in the chapter: the wording it quotes if that's there; else a place the
// author set by hand (Set Place); else the closest match to what it says, marked as a guess so it can be set.
// A defect whose wording has been fixed goes by itself (the rules are in fixed.js; the workings are under
// "fixed ones go by themselves" below).
// The list itself is plain text at the bottom of the chapter's breakdown sheet file (see defects.js and sheet.js).

import { parseDefects, setState, removeDefects, addDefects, parsePaste, quotesIn, prepare, locate, closest, setAnchor, anchorWording, WHOLE, keyOf, linesOf, insertDefect, replaceDefect, rewordDefect } from "./defects.js";
import { look, judge, stillThere } from "./fixed.js";
import { api } from "./api.js";
import { defectsText, setDefectsText, sheetUnsaved } from "./sheet.js";
import { setMarks, marksChanged, showMark } from "./marks.js";
import { EditorView } from "./vendor/codemirror.js";
import { popMenu } from "./dialog.js";
import { keepListMarks } from "./pastelist.js";

let ctx = null;      // { el, view(), current(), label(path), store, changed() } from app.js
let open = false;
let rows = [];       // what's listed now: [{ state, text, anchor, quotes: [{ from, to, phrase, at }], pinned }]
let hay = null;      // the chapter as it was at the last refresh, ready for looking things up
let guessed = -1;    // the defect whose last click went to a closest match (it shows a note saying so)
let said = "";       // what the last "Add" did, shown under the box
let left = [];       // the lines the last "Add" left out, each shown with a way to add it after all
let pasting = false; // the box for pasting a list is open
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export async function initDefects(c) {
  ctx = c;
  const list = $("defects-list");
  list.addEventListener("click", e => {
    const row = e.target.closest(".defect");
    if (!row) return;
    const i = +row.dataset.i, d = rows[i];
    if (e.target.closest(".box")) return change(i, d.state === "open" ? "fixed" : "open");
    if (e.target.closest("[data-act='keep']")) return change(i, "kept");
    if (e.target.closest(".more")) return menu(i, e.target.closest(".more"));
    if (e.target.closest("[data-act='pin']")) return pin(i);
    if (e.target.closest("[data-act='unguess']")) { guessed = -1; return render(); }
    if (!e.target.closest(".what p") || e.target.closest(".guess")) return;
    const q = e.target.closest("[data-q]");
    go(i, q && d.quotes[+q.dataset.q].at ? d.quotes[+q.dataset.q].at : null);
  });
  list.addEventListener("keydown", e => {
    const q = e.target.closest("[data-q]");
    if (q && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); q.click(); }
  });
  list.addEventListener("contextmenu", e => {
    const row = e.target.closest(".defect");
    if (row) { e.preventDefault(); menu(+row.dataset.i, { x: e.clientX, y: e.clientY }); }
  });
  keepListMarks($("defects-text"));
  $("defects-left").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.act === "hide") { left = []; said = ""; return render(); }
    const all = b.dataset.act === "all", i = +b.dataset.i, lines = all ? left : [left[i]];
    left = all ? [] : left.filter((_, k) => k !== i);
    const r = addDefects(settled(ctx.current()), lines.map(text => ({ text })));
    said = r.added ? `Added ${r.added}.` : "Already in the list.";
    write(r.text);
  });
  $("defects-gone").addEventListener("click", e => { if (e.target.closest("button")) putBack(); });
  $("defects-open-paste").addEventListener("click", () => { pasting = true; said = ""; left = []; render(); $("defects-text").focus(); });
  $("defects-cancel").addEventListener("click", () => { pasting = false; $("defects-text").value = ""; render(); });
  $("defects-add").addEventListener("click", add);
  $("defects-clear").addEventListener("click", clearHandled);
  $("defects-show-handled").addEventListener("change", e => { ctx.store.set("defects-hide-handled", e.target.checked ? "0" : "1"); render(); });
  await loadLog();
}

// The marks in the chapter show only while the Defects tab is open.
export function setDefectsOpen(on) {
  open = on;
  $("defects").hidden = !on;
  showMark("defect", on);
  const v = ctx.view();
  if (v) v.dispatch({ effects: marksChanged.of(null) });
  if (on) refreshDefects();
}

// Reads the open chapter's list again and looks its quoted wording up in the chapter as it is now.
// done: the change wasn't typed here (another app made it), so nothing is waited for.
export function refreshDefects(done) {
  const v = ctx && ctx.view(), path = ctx && ctx.current();
  if (!v || !path || defectsText(path) === null) return;
  hay = prepare(v.state.doc.toString());
  check(path, hay, done === true ? null : lineNow(v));
  if (!open) return;
  rows = parseDefects(listNow(path)).map(d => ({ ...d, quotes: quotesIn(d.text).map(q => ({ ...q, at: locate(hay, q.phrase) })),
    whole: d.anchor === WHOLE, pinned: d.anchor && d.anchor !== WHOLE ? locate(hay, d.anchor) : null }));
  // In the chapter: for each defect that is still open, the first quoted wording found, or the place set by hand.
  const marks = rows.filter(d => d.state === "open").map(d => (d.quotes.find(q => q.at) || {}).at || d.pinned).filter(Boolean);
  v.dispatch({ effects: setMarks.of({ defect: marks }) });
  render();
}
// Just the heading: its • comes and goes as the list is changed and saved.
export function refreshDefectsMark() {
  if (!open || !ctx.current()) return;
  $("defects-name").textContent = "Defects - " + ctx.label(ctx.current()) + (sheetUnsaved(ctx.current()) ? " •" : "");
}

function render() {
  const total = rows.length, todo = rows.filter(d => d.state === "open").length;
  const fixed = rows.filter(d => d.state === "fixed").length, kept = total - todo - fixed;
  const hide = ctx.store.get("defects-hide-handled") === "1";
  refreshDefectsMark();
  $("defects-count").textContent = !total ? "No defects are listed for this chapter."
    : todo ? `${todo} of ${total} open`
    : `All ${total} handled: ${fixed} fixed, ${kept} kept as is`;
  $("defects-count").classList.toggle("done", total > 0 && !todo);
  const last = goneNow(ctx.current()).pop();
  $("defects-gone").hidden = !last;
  $("defects-gone").innerHTML = last ? `${last.part ? "No longer true, so taken out" : "Fixed, so taken off the list"}: ${esc(short(last.said))} <button class="link">Put It Back</button>` : "";
  $("defects-list").innerHTML = rows.map((d, i) => {
    if (hide && d.state !== "open") return "";
    let h = "", at = 0;
    d.quotes.forEach((q, j) => {
      h += esc(d.text.slice(at, q.from));
      const words = esc(d.text.slice(q.from, q.to));
      h += q.at ? `<span class="q" data-q="${j}" role="link" tabindex="0" title="Go to this in the chapter">${words}</span>`
        : `<span class="gone" title="This wording isn't in the chapter now. Click to go to the closest match.">${words}</span>`;
      at = q.to;
    });
    h += esc(d.text.slice(at));
    const box = d.state === "fixed" ? ["true", "Fixed. Click to open it again."] : d.state === "kept" ? ["mixed", "Kept as is. Click to open it again."] : ["false", "Tick this when you've fixed it"];
    const note = i === guessed
      ? `<p class="guess">This is the closest match, not an exact one. If it's the wrong place, select the right words in the chapter, then <button class="link" data-act="pin">Set Place to the Selection</button>. <button class="link" data-act="unguess">Hide</button></p>` : "";
    return `<div class="defect ${d.state}" data-i="${i}">` +
      `<button class="box" role="checkbox" aria-checked="${box[0]}" aria-label="${box[1]}" title="${box[1]}"></button>` +
      `<div class="what"><p${d.whole ? ` class="whole"` : ` title="Click to go to this in the chapter"`}>${h}</p>${note}` +
      (d.whole ? `<span class="tag">About the whole chapter</span> ` : "") +
      (d.state === "open" ? `<button class="link" data-act="keep" title="You disagree, or you're leaving this passage as it is">Keep as is</button>`
        : d.state === "kept" ? `<span class="tag">Kept as is</span>` : "") + `</div>` +
      `<button class="more" aria-label="More for this defect" title="More">⋯</button></div>`;
  }).join("");
  const handled = total - todo;
  $("defects-handled-row").hidden = !handled;
  $("defects-show-handled").checked = !hide;
  $("defects-clear").hidden = !handled;
  $("defects-clear").textContent = `Remove the ${plural(handled, "handled one")} from the list`;
  const box = pasting || !total;
  $("defects-paste").hidden = !box;
  $("defects-open-paste").hidden = box;
  $("defects-cancel").hidden = !total;
  $("defects-said").textContent = said;
  $("defects-said").hidden = !said;
  $("defects-left").hidden = !left.length;
  $("defects-left").innerHTML = left.map((t, i) =>
    `<div class="leftout"><p>${esc(t)}</p><button class="link" data-act="one" data-i="${i}">Add</button></div>`).join("") +
    `<p>${left.length > 1 ? `<button class="link" data-act="all">Add All ${left.length}</button> · ` : ""}<button class="link" data-act="hide">Leave ${left.length === 1 ? "It" : "Them"} Out</button></p>`;
  ctx.changed();
}

// Goes to defect i's place in the chapter: at if given (a quote that was clicked), else the first quoted wording
// that's there, else the place set by hand, else the closest match (and says it's a guess).
function go(i, at) {
  const d = rows[i];
  if (d.whole) return;
  let guess = false;
  at ||= (d.quotes.find(q => q.at) || {}).at || d.pinned;
  if (!at && hay) { at = closest(hay, d.text); guess = !!at; }
  const was = guessed;
  guessed = guess ? i : -1;
  if (was !== guessed) render();
  // Nothing close enough: most likely a note about the whole chapter, so it stays where it is.
  if (at) select(at);
}
// Selects a stretch of the chapter and brings it into view.
function select(at) {
  const v = ctx.view();
  if (!v || !at) return;
  v.dispatch({ selection: { anchor: at.from, head: at.to }, effects: EditorView.scrollIntoView(at.from, { y: "center" }) });
  v.focus();
}
// Sets defect i's place to what's selected in the chapter (or, with nothing selected, the sentence the cursor is in).
function pin(i) {
  const v = ctx.view();
  if (!v) return;
  const doc = v.state.doc.toString(), sel = v.state.selection.main;
  let from = sel.from, to = sel.to;
  if (from === to) {
    while (from > 0 && !/[.!?\n]/.test(doc[from - 1])) from--;
    while (to < doc.length && !/[.!?\n]/.test(doc[to])) to++;
    if (to < doc.length && doc[to] !== "\n") to++;
  }
  const words = anchorWording(doc.slice(from, to));
  if (!words) return ctx.status("Select the words in the chapter where this defect is, then try again.");
  guessed = -1;
  write(setAnchor(settled(ctx.current()), i, words));
}

function write(text) { setDefectsText(ctx.current(), text); refreshDefects(); }
function change(i, state) { write(setState(settled(ctx.current()), i, state)); }
function menu(i, anchor) {
  const d = rows[i];
  popMenu(anchor, [
    { label: "Fixed", disabled: d.state === "fixed", run: () => change(i, "fixed") },
    { label: "Keep as Is", disabled: d.state === "kept", run: () => change(i, "kept") },
    { label: "Open Again", disabled: d.state === "open", run: () => change(i, "open") }, "-",
    { label: "Set Place to the Selection in the Chapter", run: () => pin(i) },
    { label: "About the Whole Chapter (No Place)", disabled: d.whole, run: () => { guessed = -1; write(setAnchor(settled(ctx.current()), i, WHOLE)); } },
    { label: "Forget the Place Set for It", disabled: !d.anchor, run: () => { guessed = -1; write(setAnchor(settled(ctx.current()), i, "")); } }, "-",
    { label: "Remove from the List", run: () => write(removeDefects(settled(ctx.current()), [i])) },
  ]);
}
function add() {
  const box = $("defects-text"), p = parsePaste(box.value);
  if (!p.items.length) { said = "Nothing to add yet. Paste or type a list above, one defect to a line."; return render(); }
  // Ones that were fixed and went by themselves don't come back with the same list, unless the wording is back too.
  const fresh = p.items.filter(d => { const was = log.removed[keyOf(d.text)]; return !(was === "part" || (was && !stillThere(d.text, hay))); });
  const before = p.items.length - fresh.length;
  const r = addDefects(settled(ctx.current()), fresh);
  said = (r.added ? `Added ${r.added}.` : "Nothing new to add.") +
    (r.already ? ` ${r.already === 1 ? "1 was" : r.already + " were"} already in the list.` : "") +
    (before ? ` ${before} you already fixed ${before === 1 ? "was" : "were"} left out.` : "") +
    (p.left.length ? ` ${p.left.length === 1 ? "This line has" : `These ${p.left.length} lines have`} no number or bullet, so ${p.left.length === 1 ? "it was" : "they were"} left out.` : "") +
    (p.left.length && p.first > 1 ? ` The numbers start at ${p.first}, so earlier items may be among them.` : "");
  left = p.left;
  box.value = "";
  pasting = false;
  write(r.text);
}
function clearHandled() {
  const which = rows.map((d, i) => (d.state === "open" ? -1 : i)).filter(i => i >= 0);
  if (!which.length || !confirm(`Remove the ${plural(which.length, "handled defect")} from this chapter's list?\n\nThe open ones stay.`)) return;
  write(removeDefects(settled(ctx.current()), which));
}
// When another chapter opens, start clean.
export function resetDefects() { said = ""; left = []; pasting = false; guessed = -1; if ($("defects-text")) $("defects-text").value = ""; }

// ---------- fixed ones go by themselves ----------
// What each open defect's wording looked like in the chapter is noted (log.seen), so that when it's gone, that means
// something. The notes are kept with Do Tell's own settings, not in the book. A fixed defect leaves the tab at once, but
// the sheet's file is only changed with the next save, or when the list is changed by hand: until then it's just
// "found" fixed, and if the words come back (Undo), so does the defect. Ones already taken out are put back then too.
const LOG = "defects-seen";
let log = { seen: {}, removed: {}, stay: {} };  // by keyOf(text). removed: "fixed" or "part". stay: put back by hand, never taken again
const found = new Map();   // chapter -> [{ key, text, is, part, said, ready, line, n }] fixed, but still in the sheet's text
const taken = new Map();   // chapter -> [{ key, text, part, said, at, lines, n }] taken out of the sheet's text since the book was opened
let count = 0, saveLog = null, typedAt = 0;   // typedAt: the line last typed in
const lineNow = v => v.state.doc.lineAt(v.state.selection.main.head).number;
const short = s => (s.length > 90 ? s.slice(0, 90).replace(/\s+\S*$/, "") + "…" : s);

async function loadLog() {
  try {
    const r = await api.prefRead(LOG), was = r.exists ? JSON.parse(r.text) : {};
    for (const k of Object.keys(log)) if (was[k] && typeof was[k] === "object") log[k] = was[k];
  } catch { /* unreadable: start again */ }
}
function keepLog() {
  clearTimeout(saveLog);
  saveLog = setTimeout(() => api.prefWrite(LOG, JSON.stringify(log)).catch(() => {}), 300);
}
const elsewhere = path => {
  let others = null;
  return phrase => (others ||= ctx.others(path).map(prepare)).some(h => locate(h, phrase));
};

// Works out which of a chapter's open defects are fixed. line: the line the cursor is on, or null when the chapter
// isn't being typed in.
function check(path, now, line) {
  const first = !found.has(path), was = found.get(path) || [], away = elsewhere(path);
  // The words are back: so are the defects that went because of them.
  for (const t of (taken.get(path) || []).slice().reverse()) {
    const j = judge(t.text, now, t.rec, away);
    if (now.doc.trim() && (j.is === "open" || (j.is === "part" && !t.part))) restore(path, t);
  }
  const list = [];
  for (const d of parseDefects(defectsText(path) || "")) {
    const key = keyOf(d.text);
    if (d.state !== "open" || log.stay[key]) continue;
    const old = log.seen[key] || null, rec = look(d.text, now, old);
    if (rec !== old) { log.seen[key] = rec; keepLog(); }
    const j = judge(d.text, now, rec, away);
    if (j.is === "open") continue;
    const f = was.find(x => x.key === key && x.is === j.is && x.text === (j.text || ""));
    const at = f ? f.line : first || line === null ? null : typedAt || line;
    list.push({ key, is: j.is, text: j.text || "", part: j.is === "part", said: j.dropped || d.text, line: at,
      ready: (f && f.ready) || line === null || at === null || at !== line, n: f ? f.n : ++count });
  }
  found.set(path, list);
}
export function defectsTyped() { const v = ctx && ctx.view(); if (v) typedAt = lineNow(v); }
// The cursor moved. A defect that's just been fixed waits for it to leave the paragraph, in case it's still being worked on.
export function defectsCursor() {
  const v = ctx && ctx.view(), waiting = found.get(ctx && ctx.current()) || [];
  if (v && waiting.some(f => !f.ready && f.line !== lineNow(v))) { setTimeout(refreshDefects); ctx.edited(); }
}
// The list's text without what's been found fixed. each is called for every defect taken out or shortened.
function listNow(path, each) {
  let text = defectsText(path) || "";
  const ready = (found.get(path) || []).filter(f => f.ready);
  if (!ready.length) return text;
  const items = parseDefects(text);
  for (let i = items.length - 1; i >= 0; i--) {
    const f = items[i].state === "open" && ready.find(x => x.key === keyOf(items[i].text));
    if (!f) continue;
    if (each) each(f, items[i], i, linesOf(text, i));
    text = f.part ? rewordDefect(text, i, f.text) : removeDefects(text, [i]);
  }
  return text;
}
// The same, and from here on it is the sheet's text too (an unsaved change, saved with the chapter).
function settled(path) {
  const out = taken.get(path) || [], old = defectsText(path) || "";
  const text = listNow(path, (f, d, at, lines) => {
    out.push({ key: f.key, text: d.text, part: f.part && f.text, rec: log.seen[f.key] || null, said: f.said, at, lines, n: f.n });
    log.removed[f.key] = f.part ? "part" : "fixed";
    delete log.seen[f.key];
    keepLog();
  });
  if (text !== old) {
    taken.set(path, out);
    found.set(path, found.get(path).filter(f => !f.ready));
    setDefectsText(path, text);
  }
  return text;
}
// Puts a defect that was taken out, or shortened, back as it was.
function restore(path, t) {
  const text = defectsText(path) || "", items = parseDefects(text);
  taken.set(path, taken.get(path).filter(x => x !== t));
  delete log.removed[t.key];
  if (t.rec) log.seen[t.key] = t.rec;
  keepLog();
  if (items.some(d => keyOf(d.text) === t.key)) return;
  if (!t.part) return setDefectsText(path, insertDefect(text, t.at, t.lines));
  const i = items.findIndex(d => keyOf(d.text) === keyOf(t.part));
  if (i >= 0) setDefectsText(path, replaceDefect(text, i, t.lines));
}
const goneNow = path => [...(taken.get(path) || []), ...(found.get(path) || []).filter(f => f.ready)].sort((a, b) => a.n - b.n);
function putBack() {
  const path = ctx.current(), last = goneNow(path).pop();
  if (!last) return;
  log.stay[last.key] = 1;
  keepLog();
  if (last.lines) restore(path, last);
  refreshDefects();
}
// Called by a save, once the chapter itself is saved: what's fixed leaves the sheet's file with it.
// typing: a save that came by itself while you're in the chapter, so one in the paragraph you're still working on stays for now.
export function settleDefects(path, body, typing) {
  if (defectsText(path) === null) return;
  const v = ctx.view();
  check(path, prepare(body), typing && v ? lineNow(v) : null);
  if (!typing) for (const f of found.get(path)) f.ready = true;
  settled(path);
  if (path === ctx.current()) refreshDefects();
}
// How many of a chapter's open defects are fixed but still in its sheet's text, for the chapter list.
export const fixedDefects = path => (found.get(path) || []).filter(f => f.ready && !f.part).length;
