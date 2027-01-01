// Purgatory: passages cut from the chapters that might be wanted again. Select some paragraphs, right-click, Send to Purgatory:
// they leave the chapter and wait in this tab, until you put them back or delete them. See purgatory.js for the rules and the file.
//
// Sending and putting back are ordinary edits of the chapter, so ⌘Z takes them back, and the list here follows (moved, below).
// A passage is saved here the moment it's sent, before the chapter without it is, so it's never in neither place.

import * as P from "./purgatory.js";
import { api } from "./api.js";
import { dot, couldNot, failed } from "./autosave.js";
import { EditorView, StateEffect, invertedEffects, isolateHistory } from "./vendor/codemirror.js";
import { showDialog } from "./dialog.js";
import { key } from "./platform.js";

const FILE = "Purgatory.md", NAME = "Purgatory", NONE = { head: "", items: [] };
let ctx = null;        // { view(), current(), chapters(), text(path), label(path), openChapter(path), finds(), store, changed(), marks(), status(text) }
let open = false, ready = false;   // ready: the file has been read, so it can't be written over unread
let list = NONE, saved = NONE, hash = null, raw = "";   // what's in Purgatory now, as last saved, and the saved file's fingerprint (null: no file) and text
let going = false;
const whole = new Set();   // the long passages shown in full
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nameOf = p => p.split("/").pop();
const pathOf = x => ctx.chapters().find(p => nameOf(p) === x.chapter);
const others = x => list.items.filter(y => y.chapter === x.chapter && !P.sameItem(x, y));
const plainText = state => state.doc.sliceString(0, state.doc.length, "\n");

export const purgatoryUnsaved = () => ready && P.writePurgatory(list) !== P.writePurgatory(saved);

export async function initPurgatory(c) {
  ctx = c;
  const r = await api.read(FILE);
  if (r.exists) { raw = r.text; hash = r.hash; list = saved = P.parsePurgatory(raw); }
  ready = true;
  $("purgatory-list").addEventListener("click", e => {
    const b = e.target.closest("button"), x = b && list.items[+b.closest(".passage").dataset.i];
    if (!x) return;
    if (b.dataset.act === "back") putBack(x);
    if (b.dataset.act === "cursor") putAtCursor(x);
    if (b.dataset.act === "delete") remove(x);
    if (b.dataset.act === "more") { const k = x.cut + x.body; whole.has(k) ? whole.delete(k) : whole.add(k); render(); }
  });
  $("purgatory-only-here").addEventListener("change", e => { ctx.store.set("purgatory-only-here", e.target.checked ? "1" : "0"); render(); });
}
export function setPurgatoryOpen(on) {
  open = on;
  $("purgatory").hidden = !on;
  if (on) refreshPurgatory();
}
// How many passages came from a chapter, for the chapter list.
export const sentFrom = path => list.items.filter(x => x.chapter === nameOf(path)).length;

// ---------- the link with the chapter's own undo ----------
// Goes along with the edit that takes a passage out of a chapter (back: false) or puts it in again (back: true).
const moved = StateEffect.define();
export const purgatoryLink = [
  invertedEffects.of(tr => tr.effects.filter(e => e.is(moved)).map(e => moved.of({ item: e.value.item, back: !e.value.back }))),
  EditorView.updateListener.of(u => {
    for (const t of u.transactions) for (const e of t.effects) if (e.is(moved)) {
      const { item, back } = e.value;
      list = back ? P.withoutItem(list, item) : P.withItem(list, { ...item, chapter: nameNow(item) });
      if (!back) savePurgatory();   // at once: the chapter is saved a moment later
      ctx.changed();
      render();
    }
  }),
];
// An undo can come after the chapter was renamed: the passage takes the name of the chapter it's undone in.
const nameNow = item => (pathOf(item) || !ctx.current() ? item.chapter : nameOf(ctx.current()));
// c: what purgatory.js worked out. select: where the selection goes afterwards.
function edit(v, c, effect, anchor, head = anchor) {
  v.dispatch({ changes: { from: c.from, to: c.to, insert: c.insert.replace(/\n/g, v.state.lineBreak) }, selection: { anchor, head },
    effects: [moved.of(effect), EditorView.scrollIntoView(anchor, { y: effect.back ? "center" : "nearest" })], annotations: isolateHistory.of("full"), userEvent: "purgatory" });
  v.focus();
}

// ---------- sending ----------
// Is there anything to send between these places?
export const canSend = (v, from, to) => ready && !!P.cutting(plainText(v.state), from, to);
// notes: it's the chapter's notes, not its text, so there's no place to put it back to.
export function sendToPurgatory(v, from, to, notes = false) {
  if (!ready) return;
  const chapter = nameOf(ctx.current()), c = P.cutting(plainText(v.state), from, to, notes ? [] : list.items.filter(x => x.chapter === chapter));
  if (!c) return ctx.status("Select the passage in the chapter first, then send it to Purgatory");
  const item = { chapter, cut: new Date().toISOString(), ...c.item, ...(notes ? { before: [], after: [] } : {}) };
  edit(v, c, { item, back: false }, c.from + c.insert.length);
  ctx.status(`Sent to Purgatory. ${key("mod+Z")} brings it back`);
}

// ---------- putting back ----------
async function putBack(x) {
  const path = pathOf(x);
  if (!path || going) return;
  going = true;
  const asked = ctx.finds();
  try {
    if (path !== ctx.current()) await ctx.openChapter(path);
    if (asked !== ctx.finds() || path !== ctx.current() || !list.items.includes(x)) return;   // you've gone somewhere else meanwhile
    const v = ctx.view(), c = P.home(plainText(v.state), x, others(x));
    if (!c) return render();
    edit(v, c, { item: x, back: true }, c.at, c.end);
    ctx.status(`Put back where it was. ${key("mod+Z")} sends it to Purgatory again`);
  } finally { going = false; }
}
function putAtCursor(x) {
  const v = ctx.view();
  if (!v || going) return;
  const c = P.atCursor(plainText(v.state), v.state.selection.main.head, x);
  edit(v, c, { item: x, back: true }, c.at, c.end);
  ctx.status(`Put in ${ctx.label(ctx.current())}. ${key("mod+Z")} sends it to Purgatory again`);
}
async function remove(x) {
  const words = x.body.replace(/\s+/g, " ").replace(/\*/g, "");
  const a = await showDialog({ title: "Delete this passage?", text: `“${words.length > 160 ? words.slice(0, 160).replace(/\s\S*$/, "") + "…" : words}” It isn't in the chapter, so this is the only copy.`,
    buttons: [{ label: "Delete", value: "ok", kind: "danger" }] });
  if (a.button !== "ok") return;
  list = P.withoutItem(list, x);
  ctx.changed();
  render();
}

// ---------- drawing ----------
export function refreshPurgatoryMark() { if (open) $("purgatory-name").textContent = NAME + dot(purgatoryUnsaved(), NAME); }
const styled = s => esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/\*([^*\n]+)\*/g, "<i>$1</i>");
let drawn = "";
export function refreshPurgatory() { render(); }
function render() {
  if (!open || !ready || !ctx.current()) return;
  const here = nameOf(ctx.current()), only = ctx.store.get("purgatory-only-here") === "1", n = list.items.length, texts = new Map();
  const textOf = p => { if (!texts.has(p)) texts.set(p, ctx.text(p)); return texts.get(p); };
  refreshPurgatoryMark();
  $("purgatory-count").textContent = !n ? "Nothing is in Purgatory." : n === 1 ? "1 passage" : `${n} passages`;
  const h = list.items.map((x, i) => {
    if (only && x.chapter !== here) return "";
    const path = pathOf(x), known = path && P.home(textOf(path), x, others(x)), long = x.body.length > 700, all = whole.has(x.cut + x.body);
    const note = known ? "" : !path ? `“${x.chapter}” isn't in the book now. Click in a chapter where this should go, then Put at the Cursor.`
      : !x.before.length && !x.after.length ? "To use this, click in the chapter where it should go, then Put at the Cursor."
      : "The text around its old place has changed. Click in the chapter where it should go, then Put at the Cursor.";
    return `<div class="passage" data-i="${i}"><p class="from">${esc(path ? ctx.label(path) : x.chapter)} <span>· ${esc(P.cutAt(x.cut))}</span></p>` +
      `<div class="words${long && !all ? " short" : ""}">${x.body.split(/\n+/).map(l => `<p>${styled(l)}</p>`).join("")}</div>` +
      (long ? `<button class="link" data-act="more">${all ? "Show Less" : "Show All of It"}</button>` : "") + (note ? `<p class="hint">${esc(note)}</p>` : "") +
      `<div class="btns">${known ? `<button class="btn" data-act="back" title="Puts it in the chapter again, in the same place">Put Back</button>` : ""}` +
      `<button class="btn" data-act="cursor" title="${x.whole ? "Puts it in the open chapter, after the paragraph your cursor is in" : "Puts it in the open chapter, where your cursor is"}">Put at the Cursor</button>` +
      `<button class="link" data-act="delete">Delete…</button></div></div>`;
  }).join("") || (n ? `<p class="hint">None from ${esc(ctx.label(ctx.current()))}.</p>` : "");
  if (h !== drawn || !$("purgatory-list").firstChild) { drawn = h; $("purgatory-list").innerHTML = h; }   // left alone when it's the same, so words you've selected in it stay selected
  $("purgatory-here-row").hidden = !n;
  $("purgatory-only-here").checked = only;
  ctx.marks();
}

// ---------- the file ----------
// Saves and looks for changes, one at a time. Changes made in another app are put together with the ones here, so there's nothing to ask.
let turn = Promise.resolve();
const inTurn = work => (turn = turn.then(work).catch(e => { console.error(e); failed(NAME); return false; }));
// Resolves to true if it was saved.
export const savePurgatory = () => inTurn(async () => {
  for (let i = 0; i < 4 && purgatoryUnsaved(); i++) {
    const now = list, text = P.writePurgatory(now), w = await api.write(FILE, text, hash);
    if (w.status === 200) { saved = now; raw = text; hash = w.hash; refreshPurgatoryMark(); return true; }
    if (w.status !== 409) { couldNot(`Do Tell couldn't save “${FILE}”: ${w.error || "unknown problem"}\nWhat you sent to Purgatory is still here, unsaved.`, NAME); return false; }
    await take();
  }
  if (purgatoryUnsaved()) failed(NAME);
  return false;
});
async function take() {
  const r = await api.read(FILE), theirs = r.exists ? P.parsePurgatory(r.text) : NONE;
  if (raw) api.keep(FILE, raw);
  list = P.mergePurgatory(saved, list, theirs);
  saved = theirs; hash = r.exists ? r.hash : null; raw = r.exists ? r.text : "";
  render();
  ctx.changed();
}
export const watchPurgatory = () => inTurn(async () => {
  if (!ready) return;
  const h = (await api.hashes([FILE])).hashes[FILE];
  if (h !== undefined && h !== hash) await take();
});
// After chapters are renamed: become(name) is a chapter's new name.
export function purgatoryFollow(become) {
  const names = list.items.map(x => x.chapter).join("\n");
  list = P.followNames(list, become);
  if (list.items.map(x => x.chapter).join("\n") !== names) { ctx.changed(); render(); }
}
