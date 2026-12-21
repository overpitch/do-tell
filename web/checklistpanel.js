// The 1st Draft tab (the checklist): the steps a chapter goes through before it can be called a first draft, with a tick
// box for each, for the open chapter. The steps are the author's own, the same for every chapter and book,
// kept with Do Tell's settings and changed right on the tab. The ticks are kept in "First Draft Checklist.md"
// in the book's folder (see checklist.js), saved with ⌘S like everything else, and made the first time
// there's a tick to save.

import * as C from "./checklist.js";
import { api } from "./api.js";
import { renameHeadings } from "./todo.js";

const PREF = "checklist-steps";
const FILE = C.FILE;
let ctx = null;        // { current(), chapters(), label(path), changed(), status(text) } from app.js
let open = false;
let template = C.DEFAULT_STEPS, steps = C.stepsOf(C.DEFAULT_STEPS);
let text = "", saved = "", hash = null;   // the ticks now, as last saved, and the saved file's fingerprint (null: no file)
let conflict = null;   // { hash } when another app changed the file while there are unsaved ticks here
let ready = false;     // false until the file has been read, so it can't be written over unread
let editingSteps = false;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nameOf = p => p.split("/").pop();
const names = () => ctx.chapters().map(nameOf);

export const checklistUnsaved = () => ready && text !== saved;

export async function initChecklist(c) {
  ctx = c;
  const p = await api.prefRead(PREF);
  if (p.status === 200 && p.exists) { template = p.text.replace(/\r\n/g, "\n"); steps = C.stepsOf(template); }
  const r = await api.read(FILE);
  if (r.exists) { text = saved = r.text; hash = r.hash; }
  ready = true;
  $("checklist-steps").addEventListener("click", e => {
    const row = e.target.closest(".item");
    if (row && ctx.current()) tick(+row.dataset.i);
  });
  $("checklist-steps").addEventListener("keydown", e => {
    const row = e.target.closest(".item");
    if (row && (e.key === "Enter" || e.key === " ") && !e.target.closest("button")) { e.preventDefault(); tick(+row.dataset.i); }
  });
  $("checklist-change").addEventListener("click", () => editSteps(true));
  $("checklist-cancel").addEventListener("click", () => editSteps(false));
  $("checklist-done").addEventListener("click", () => keepSteps());
  $("checklist-template").addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editSteps(false); } });
}

export function setChecklistOpen(on) { open = on; $("checklist").hidden = !on; if (on) render(); }
// Another chapter was opened, or the chapters were moved or renamed.
export function refreshChecklist() { if (ctx && ready && !editingSteps) render(); }
export function refreshChecklistMark() {
  if (!open) return;
  $("checklist-name").textContent = "1st Draft" + (conflict ? "  ⚠" : checklistUnsaved() ? " •" : "");
  $("checklist-clash").hidden = !conflict;
}
// For the chapter list: { done, of } steps for a chapter, or null if it has none ticked yet.
export function checklistOf(path) {
  if (!ready || !steps.length) return null;
  const t = C.ticksOf(text, nameOf(path), names(), steps), done = t.filter(Boolean).length;
  return done ? { done, of: steps.length } : null;
}

function tick(i) {
  const ch = nameOf(ctx.current()), now = C.ticksOf(text, ch, names(), steps);
  text = C.setTick(text, ch, names(), steps, i, !now[i]);
  if (conflict && text === saved) watchChecklist();
  render();
  ctx.changed();
}

function editSteps(on) {
  editingSteps = on;
  $("checklist-edit").hidden = !on;
  $("checklist-change").hidden = on;
  if (on) {
    const b = $("checklist-template");
    b.value = template;
    b.style.height = "auto"; b.style.height = Math.min(360, b.scrollHeight + 4) + "px";
    b.focus();
  }
  render();
}
// The new steps are kept at once, as a setting. A step reworded in the same place keeps its ticks.
async function keepSteps() {
  const t = $("checklist-template").value.replace(/\r\n/g, "\n"), next = C.stepsOf(t);
  if (!next.length) { $("checklist-said").textContent = "The list needs at least one step."; $("checklist-said").hidden = false; return; }
  const w = await api.prefWrite(PREF, t);
  if (w.status !== 200) { alert("Do Tell couldn't keep the new steps: " + (w.error || "unknown problem") + "\nYour wording is still in the box."); return; }
  const was = steps;
  template = t; steps = next;
  const moved = C.renameSteps(text, was, steps);
  if (moved !== text) { text = moved; ctx.changed(); }
  editSteps(false);
}

function render() {
  if (!open || !ready) return;
  refreshChecklistMark();
  $("checklist-said").hidden = true;
  const cur = ctx.current(), list = $("checklist-steps"), count = $("checklist-count");
  $("checklist-sub").textContent = `The steps every chapter goes through. When all are ticked, the chapter is a first draft.`;
  if (!cur) { count.textContent = "Open a chapter to see its checklist."; count.classList.remove("done"); list.innerHTML = ""; return; }
  const ticks = C.ticksOf(text, nameOf(cur), names(), steps), done = ticks.filter(Boolean).length, first = C.allDone(ticks);
  count.textContent = first ? `${ctx.label(cur)}: first draft` : `${ctx.label(cur)}: ${done} of ${steps.length} done`;
  count.classList.toggle("done", first);
  list.classList.toggle("dim", editingSteps);
  list.innerHTML = steps.map((st, i) => {
    const tip = ticks[i] ? "Done. Click to untick it." : "Tick this when it's done for this chapter";
    return `<div class="defect item${ticks[i] ? " fixed" : ""}" data-i="${i}">` +
      `<button class="box" role="checkbox" aria-checked="${ticks[i]}" aria-label="${esc(tip)}" title="${esc(tip)}"${editingSteps ? " disabled" : ""}></button>` +
      `<div class="what"><p class="words"><span class="num">${i + 1}.</span> ${esc(st)}</p></div></div>`;
  }).join("");
}

// ---------- the file ----------
// Saves the ticks if they've changed, never over a newer version without asking. Resolves to true if saved.
export async function saveChecklist() {
  if (!checklistUnsaved()) return false;
  if (conflict && !confirm(`“${FILE}” was changed in another app after you ticked steps here.\n\nSave your version over it? (Cancel keeps both: your ticks stay here, unsaved.)`)) return false;
  const t = text, w = await api.write(FILE, t, conflict ? conflict.hash : hash);
  if (w.status === 200) { saved = t; hash = w.hash; conflict = null; }
  else if (w.status === 409) { conflict = { hash: w.hash ?? null }; ctx.status("1st Draft checklist not saved: it was changed in another app"); }
  else alert(`Do Tell couldn't save “${FILE}”: ${w.error || "unknown problem"}\nYour ticks are still here, unsaved.`);
  refreshChecklistMark();
  return w.status === 200;
}
// Picks up changes made in another app, or marks a clash if there are unsaved ticks here.
export async function watchChecklist() {
  if (!ready) return;
  const h = (await api.hashes([FILE])).hashes[FILE];
  if (h === undefined || (h === hash && !conflict) || (conflict && conflict.hash === h && checklistUnsaved())) return;
  if (h === hash) { conflict = null; refreshChecklistMark(); return; }
  if (checklistUnsaved()) { conflict = { hash: h }; refreshChecklistMark(); return; }
  const r = h === null ? { exists: false } : await api.read(FILE);
  if (checklistUnsaved()) return;   // ticked here while the file was being read: look again next time
  text = saved = r.exists ? r.text : "";
  hash = r.exists ? r.hash : null;
  conflict = null;
  render();
  ctx.changed();
}
// After chapters are renamed: from and to are all their names before and after, in the same order.
export async function checklistRenamed(from, to) {
  if (!ready) return;
  const t = renameHeadings(text, from, to), clean = !checklistUnsaved();
  if (t === text) return;
  text = t;
  if (clean) await saveChecklist();
}
