// The To Do tab: things to do for the book as a whole, then those filed under the open chapter.
// A to-do can be moved from the general list to a chapter, to another chapter, or back.
// The list is one plain text file in the book's folder, "To Do.md" (see todo.js). It's saved by itself like
// everything else, and is made the first time there's something to save in it.

import { keepListMarks } from "./pastelist.js";
import * as T from "./todo.js";
import { api } from "./api.js";
import { dot, couldNot, askOver, failed } from "./autosave.js";
import { popMenu } from "./dialog.js";
import { key } from "./platform.js";

const FILE = "To Do.md";
let ctx = null;        // { current(), chapters(), label(path), store, changed(), status(text) } from app.js
let open = false;
let text = "", saved = "", hash = null;   // the list now, as last saved, and the saved file's fingerprint (null: no file)
let conflict = null;   // { hash } when another app changed the file while there are unsaved changes here
let ready = false;     // false until the file has been read, so it can't be written over unread
let editing = null;    // the number of the to-do being reworded
let said = "", before = null;   // what the last change did, and the text to put back if it's undone
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nameOf = p => p.split("/").pop();
const names = () => ctx.chapters().map(nameOf);
const here = () => (ctx.current() ? nameOf(ctx.current()) : null);
const pathOf = name => ctx.chapters().find(p => nameOf(p) === name);

export const todoUnsaved = () => ready && text !== saved;

export async function initTodo(c) {
  ctx = c;
  const r = await api.read(FILE);
  if (r.exists) { text = saved = r.text; hash = r.hash; }
  ready = true;
  const box = $("todo-text");
  keepListMarks(box);
  $("todo-add").addEventListener("click", () => add(null));
  $("todo-add-here").addEventListener("click", () => add(here()));
  // Return adds to the general list; Shift-Return starts a new line.
  box.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); add(null); } });
  box.addEventListener("input", fitBox);
  $("todo-lists").addEventListener("click", e => {
    const row = e.target.closest(".item");
    if (!row) return;
    const i = +row.dataset.i;
    if (e.target.closest(".box")) return change(T.setDone(text, i, !item(i).done));
    if (e.target.closest(".more")) return menu(i, e.target.closest(".more"));
    if (e.target.closest(".words")) edit(i);
  });
  $("todo-lists").addEventListener("keydown", e => {
    if (e.target.closest(".words") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); edit(+e.target.closest(".item").dataset.i); }
  });
  $("todo-lists").addEventListener("contextmenu", e => {
    const row = e.target.closest(".item");
    if (row && !e.target.closest("textarea")) { e.preventDefault(); menu(+row.dataset.i, { x: e.clientX, y: e.clientY }); }
  });
  $("todo-said").addEventListener("click", e => { if (e.target.closest("button") && before !== null) { const t = before; change(t); } });
  $("todo-clear").addEventListener("click", () => {
    const which = T.finished(text);
    change(T.removeItems(text, which), `Removed ${which.length} finished.`);
  });
  for (const [id, pref] of [["todo-show-done", "todo-hide-done"], ["todo-show-all", "todo-only-here"]])
    $(id).addEventListener("change", e => { ctx.store.set(pref, e.target.checked ? "0" : "1"); render(); });
}

export function setTodoOpen(on) { open = on; $("todo").hidden = !on; if (on) render(); else commit(); }
// Another chapter was opened, or the chapters were moved or renamed.
export function refreshTodo() { if (ctx && ready) { if (editing === null) render(); } }
export function refreshTodoMark() {
  if (!open) return;
  $("todo-name").textContent = "To Do" + (conflict ? "  ⚠" : dot(todoUnsaved(), "To Do"));
  $("todo-clash").hidden = !conflict;
}
// How many of a chapter's to-dos aren't finished, for the chapter list.
let counted = null, counts = new Map();
export function openTodos(path) {
  if (!ready) return 0;
  const ns = names(), k = text + "\n" + ns.join("\n");
  if (counted !== k) {
    counted = k; counts = new Map();
    for (const s of T.parseTodo(text)) {
      const c = T.chapterOf(s.name, ns);
      if (c) counts.set(c, (counts.get(c) || 0) + s.items.filter(d => !d.done).length);
    }
  }
  return counts.get(nameOf(path)) || 0;
}

const item = i => T.allItems(text)[i];
// Changes the list: an unsaved change until the next save. With a message, it can be undone from the tab.
function change(t, message = "") {
  before = message ? text : null;
  said = message;
  text = t;
  if (conflict && text === saved) watchTodo();
  render();
  ctx.changed();
}
// The section a chapter's to-dos go in: the heading it already has in the file, or a new one.
function sectionFor(chapter) {
  if (chapter === null) return null;
  const s = T.parseTodo(text).find(x => T.chapterOf(x.name, names()) === chapter);
  return s ? s.name : T.headingFor(chapter, names());
}

function add(chapter) {
  const box = $("todo-text"), p = T.parseTyped(box.value);
  if (!p.items.length) { said = "Type a to-do first."; before = null; render(); box.focus(); return; }
  const t = T.addItems(text, sectionFor(chapter), p.items);
  box.value = "";
  fitBox();
  change(t);
  if (p.items.length > 1 || p.skipped) {
    said = `Added ${p.items.length}.` + (p.skipped ? ` ${p.skipped === 1 ? "1 line that wasn't part of a bullet was" : p.skipped + " lines that weren't part of a bullet were"} left out.` : "");
    render();
  }
  box.focus();
}
function fitBox() { const b = $("todo-text"); b.style.height = "auto"; b.style.height = Math.min(220, b.scrollHeight + 2) + "px"; }

function menu(i, anchor) {
  commit();
  const sec = T.parseTodo(text).find(s => s.items.some(d => d.i === i)), at = T.chapterOf(sec.name, names()), cur = here();
  const move = chapter => change(T.moveItem(text, i, sectionFor(chapter)), `Moved to ${chapter === null ? "General" : ctx.label(pathOf(chapter))}.`);
  popMenu(anchor, [
    { label: "Change the Wording", run: () => edit(i) }, "-",
    { label: "Move to This Chapter", disabled: !cur || at === cur, run: () => move(cur) },
    { label: "Move to Another Chapter…", disabled: names().length < 2, run: () => popMenu(anchor, names().map(n => ({ label: ctx.label(pathOf(n)), disabled: n === at, run: () => move(n) }))) },
    { label: "Move to General", disabled: sec.name === null, run: () => move(null) }, "-",
    { label: "Remove from the List", run: () => change(T.removeItems(text, [i]), "Removed.") },
  ]);
}

// Rewording a to-do in place: Return or a click elsewhere keeps it, Esc doesn't.
function edit(i) {
  commit();
  editing = i;
  render();
  const b = $("todo-lists").querySelector("textarea");
  if (!b) { editing = null; return; }
  const fit = () => { b.style.height = "auto"; b.style.height = b.scrollHeight + "px"; };
  fit();
  b.addEventListener("input", fit);
  b.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); commit(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editing = null; render(); }
  });
  b.addEventListener("blur", () => commit());
  b.focus();
  b.setSelectionRange(b.value.length, b.value.length);
}
function commit() {
  if (editing === null) return;
  const b = $("todo-lists").querySelector("textarea"), i = editing;
  editing = null;
  const t = b ? T.setText(text, i, b.value) : text;
  if (t !== text) change(t); else render();
}

function rowsFor(items, hide) {
  return items.map(d => {
    if (hide && d.done && d.i !== editing && !items.some(o => o.at > d.at && o.at < d.end && !o.done)) return "";
    const tip = d.done ? "Done. Click to open it again." : "Tick this when it's done";
    return `<div class="defect item${d.done ? " fixed" : ""}" data-i="${d.i}" style="--d:${Math.min(d.depth, 5)}">` +
      `<button class="box" role="checkbox" aria-checked="${d.done}" aria-label="${tip}" title="${tip}"></button>` +
      `<div class="what">${d.i === editing ? `<textarea rows="1" aria-label="The to-do's wording">${esc(d.text)}</textarea>`
        : `<p class="words" tabindex="0" role="button" title="Click to change the wording">${esc(d.text)}</p>`}</div>` +
      `<button class="more" aria-label="Move or remove this to-do" title="Move or remove">⋯</button></div>`;
  }).join("");
}
function render() {
  if (!open || !ready) return;
  const secs = T.parseTodo(text), ns = names(), cur = here();
  const hide = ctx.store.get("todo-hide-done") === "1", all = ctx.store.get("todo-only-here") !== "1";
  const items = secs.flatMap(s => s.items), left = items.filter(d => !d.done).length;
  refreshTodoMark();
  $("todo-count").textContent = !items.length ? "Nothing on the list yet." : left ? `${left} of ${items.length} still to do` : `All ${items.length} done`;
  $("todo-count").classList.toggle("done", items.length > 0 && !left);
  // General, then the open chapter, then the rest of the chapters in the book's order, then headings that name no chapter.
  const groupOf = s => T.chapterOf(s.name, ns);
  const part = (title, list, empty) => {
    const rows = rowsFor(list, hide);
    return `<h3 class="sect">${esc(title)}</h3>` + (rows || (empty ? `<p class="hint">${list.length ? "All done." : empty}</p>` : `<p class="hint">All done.</p>`));
  };
  const of = c => secs.filter(s => s.name !== null && groupOf(s) === c).flatMap(s => s.items);
  let h = part("General", secs[0].items, "Nothing here yet.");
  if (cur) h += part(ctx.label(ctx.current()), of(cur), "Nothing for this chapter.");
  const others = ns.filter(n => n !== cur && of(n).length);
  if (all) for (const n of others) h += part(ctx.label(pathOf(n)), of(n));
  for (const s of secs) if (s.name !== null && !groupOf(s) && s.items.length) h += part(s.name, s.items);
  $("todo-lists").innerHTML = h;
  $("todo-all-row").hidden = !others.length;
  $("todo-show-all").checked = all;
  const n = T.finished(text).length;
  $("todo-done-row").hidden = !items.some(d => d.done);
  $("todo-show-done").checked = !hide;
  $("todo-clear").hidden = !n;
  $("todo-clear").textContent = `Remove the ${n === 1 ? "finished one" : n + " finished ones"} from the list`;
  $("todo-add-here").disabled = !cur;
  $("todo-said").innerHTML = esc(said) + (before !== null ? ` <button class="link">Undo</button>` : "");
  $("todo-said").hidden = !said;
}

// ---------- the file ----------
// Saves the list if it has changed, never over a newer version without asking. Resolves to true if it was saved.
// typing: a save that comes by itself. A to-do that's being reworded is left open, and saved once that's done.
export async function saveTodo(typing) {
  if (!typing) commit();
  if (!todoUnsaved()) return false;
  if (conflict && !askOver(`“${FILE}” was changed in another app after you started changing the list here.\n\nSave your version over it? (Cancel keeps both: your changes stay here, unsaved.)`)) { failed("To Do"); return false; }
  const t = text, w = await api.write(FILE, t, conflict ? conflict.hash : hash);
  if (w.status === 200) { saved = t; hash = w.hash; conflict = null; }
  else if (w.status === 409) { conflict = { hash: w.hash ?? null }; failed("To Do"); ctx.status("To Do not saved: it was changed in another app"); }
  else couldNot(`Do Tell couldn't save “${FILE}”: ${w.error || "unknown problem"}\nYour list is still here, unsaved.`, "To Do");
  refreshTodoMark();
  return w.status === 200;
}
// Picks up changes made in another app, or marks a clash if there are unsaved changes here.
export async function watchTodo() {
  if (!ready || editing !== null) return;
  const h = (await api.hashes([FILE])).hashes[FILE];
  if (h === undefined || (h === hash && !conflict) || (conflict && conflict.hash === h && todoUnsaved())) return;
  if (h === hash) { conflict = null; refreshTodoMark(); return; }
  if (todoUnsaved()) { conflict = { hash: h }; refreshTodoMark(); return; }
  const r = h === null ? { exists: false } : await api.read(FILE);
  if (todoUnsaved() || editing !== null) return;   // changed here while the file was being read: look again next time
  if (saved) api.keep(FILE, saved);
  text = saved = r.exists ? r.text : "";
  hash = r.exists ? r.hash : null;
  conflict = null; said = ""; before = null;
  render();
  ctx.changed();
}
// After chapters are renamed: from and to are all their names before and after, in the same order.
export async function todoRenamed(from, to) {
  if (!ready) return;
  commit();
  const t = T.renameHeadings(text, from, to), clean = !todoUnsaved();
  if (t === text) return;
  text = t; before = null; said = "";
  if (clean) await saveTodo();
}
