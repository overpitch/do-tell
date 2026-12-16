// Breakdown sheets: "<chapter> - cbs.md", the author's freeform notes for a chapter.
// Do Tell shows the open chapter's sheet in a panel on the right and lets you edit it as plain
// text. It never reshapes a sheet: it saves exactly what you typed, nothing more.
// A chapter with no sheet gets one, copied from Do Tell's own template (kept with its settings).

import { api } from "./api.js";
import { makePlainState, makeView } from "./editor.js";
import { sheetOf } from "./chapters.js";

const TEMPLATE = "sheet-template";
// The starting template: the vault's Chapter Breakdown Sheet Template, without the block at the top.
export const DEFAULT_TEMPLATE = "# Chapter Breakdown\n\n&nbsp;\n\nPOV - \n\nSynopsis - \n\nMajor Theme Question - ?\n\n" +
  "Theme Answer Proven (Y/N) - \n\nMinor Themes - \n\nTurn (Revelation/Action) - \n\nMain Hook - How will.....?\n\n" +
  "Reason for this Chapter - \n\nPOV's Mental State - \n\nPOV's Goal/Driving Force - \n\nSetting Start/Finish - \n\n" +
  "Season/Time/Weather - \n\nCharacters In Scene - \n\nDriving Conflict - \n\nResolution - \n\nReader Questions - \n\n" +
  "Plot Points of Chapter:\n\n1. \n\nReversals:\n\n1. \n2. \n";

let ctx = null;        // { status(text), changed() } from app.js
let view = null;
const sheets = new Map();  // sheet file path -> { path, hash, saved, state, conflict }
let shown = null;          // path of the sheet in the panel, or TEMPLATE while editing the template
let template = null;       // { saved, state } while editing the template

const $ = id => document.getElementById(id);
const eolOf = t => (t.includes("\r\n") ? "\r\n" : "\n");
const textOf = s => (s.state ? s.state.doc.toString() : s.saved);
export const sheetPath = chapterPath => sheetOf(chapterPath) + ".md";
export const isDirtySheet = s => !!s.state && s.state.doc.toString() !== s.saved;
export const unsavedSheets = () => [...sheets.values()].filter(isDirtySheet);

export function initSheet(c) {
  ctx = c;
  view = makeView($("sheet-editor"));
  $("sheet-close").addEventListener("click", () => ctx.close());
  $("sheet-done").addEventListener("click", () => closeTemplate());
}

function stateFor(s, text) {
  return makePlainState(text, { eol: eolOf(text), onSave: () => ctx.saveAll(), onChange: () => { refreshHeader(); ctx.changed(); } });
}

// Reads Do Tell's template, starting from the built-in one the first time.
export async function templateText() {
  const r = await api.prefRead(TEMPLATE);
  return r.exists ? r.text : DEFAULT_TEMPLATE;
}

// The sheet's heading names its chapter: "# Chapter Breakdown Sheet - Chapter 11, Wake".
// Only that one line is ever changed by Do Tell, and only where a sheet has a "# Chapter Breakdown…" heading.
const HEADING = /^# Chapter Breakdown\b.*$/m;
export const headingFor = label => "# Chapter Breakdown Sheet - " + label;
export const withHeading = (text, label) => text.replace(HEADING, headingFor(label));
export const sameApartFromHeading = (a, b) => a.replace(HEADING, "#") === b.replace(HEADING, "#");

// Brings every sheet's heading up to date (after chapters move, are renamed, added or removed).
// A sheet with unsaved edits gets the new heading in the editor, saved with your next ⌘S.
export async function syncHeadings(chapterPaths) {
  let changed = 0;
  for (const cp of chapterPaths) {
    const path = sheetPath(cp), want = headingFor(ctx.chapterLabel(cp));
    const s = sheets.get(path);
    if (s && !s.gone) {
      if (shown === path) s.state = view.state;
      const text = textOf(s), m = text.match(HEADING);
      if (!m || m[0] === want) continue;
      const tr = s.state.update({ changes: { from: m.index, to: m.index + m[0].length, insert: want } });
      if (!isDirtySheet(s) && !s.conflict) {
        const w = await api.write(path, tr.state.doc.toString(), s.hash);
        if (w.status !== 200) continue;
        Object.assign(s, { hash: w.hash, saved: tr.state.doc.toString() });
      }
      if (shown === path) { view.dispatch({ changes: tr.changes, addToHistory: false }); s.state = view.state; }
      else s.state = tr.state;
      changed++;
      continue;
    }
    const r = await api.read(path);
    if (!r.exists) continue;
    const m = r.text.match(HEADING);
    if (!m || m[0] === want) continue;
    const w = await api.write(path, withHeading(r.text, ctx.chapterLabel(cp)), r.hash);
    if (w.status === 200) changed++;
  }
  refreshHeader();
  return changed;
}

// Makes sure the chapter has a sheet (makes one from the template if not); loads it. Returns the sheet.
export async function ensureSheet(chapterPath) {
  const path = sheetPath(chapterPath);
  let s = sheets.get(path);
  if (s && !s.gone) return s;
  let r = await api.read(path);
  if (!r.exists) {
    const w = await api.write(path, withHeading(await templateText(), ctx.chapterLabel(chapterPath)), null);
    if (w.status !== 200) { ctx.status(`Couldn't make a breakdown sheet: ${w.error || "unknown problem"}`); return null; }
    ctx.status(`Made a breakdown sheet for ${chapterPath.split("/").pop()}`);
    r = await api.read(path);
    if (!r.exists) return null;
  }
  s = { path, hash: r.hash, saved: r.text, state: null, conflict: null };
  s.state = stateFor(s, r.text);
  sheets.set(path, s);
  return s;
}

// Shows the chapter's sheet in the panel.
export async function showSheet(chapterPath) {
  if (!chapterPath) return;
  if (shown === TEMPLATE) return;   // finish the template first
  remember();
  const s = await ensureSheet(chapterPath);
  if (!s) return;
  shown = s.path;
  view.setState(s.state);
  refreshHeader();
}

function remember() {
  if (shown && shown !== TEMPLATE && sheets.has(shown)) sheets.get(shown).state = view.state;
  if (shown === TEMPLATE && template) template.state = view.state;
}

function refreshHeader() {
  const el = $("sheet-name");
  if (shown === TEMPLATE) {
    el.textContent = "Sheet template" + (template && view.state.doc.toString() !== template.saved ? " •" : "");
    $("sheet-sub").textContent = "Do Tell's own copy. New breakdown sheets start from it. ⌘S saves.";
    return;
  }
  const s = sheets.get(shown);
  if (!s) return;
  if (view.state !== s.state) s.state = view.state;
  el.textContent = "Chapter Breakdown Sheet - " + ctx.chapterLabel(s.path.replace(/ - cbs\.md$/i, "")) + (s.conflict ? "  ⚠" : isDirtySheet(s) ? " •" : "");
  $("sheet-sub").textContent = s.conflict ? "Changed in another app while you had unsaved edits here. Your edits are kept; save to keep them, or close the panel and reopen to see the other version."
    : "Your notes for this chapter. ⌘S saves it with the chapter.";
}

// Saves every sheet with unsaved edits. Never writes over a newer version on disk.
export async function saveSheets() {
  remember();
  if (shown === TEMPLATE) await saveTemplate();
  let ok = true;
  for (const s of sheets.values()) {
    if (!isDirtySheet(s)) continue;
    const text = textOf(s);
    const base = s.conflict ? s.conflict.hash : s.hash;
    if (s.conflict && !s.conflict.confirmed) {
      const yes = confirm(`“${s.path.split("/").pop()}” was changed in another app after you started editing it here.\n\nSave your version over it? (Cancel keeps both: your edits stay here, unsaved.)`);
      if (!yes) { ok = false; continue; }
    }
    const w = await api.write(s.path, text, base);
    if (w.status === 200) Object.assign(s, { hash: w.hash, saved: text, conflict: null });
    else if (w.status === 409) { s.conflict = { hash: w.hash }; ok = false; }
    else { alert(`Do Tell couldn't save “${s.path.split("/").pop()}”: ${w.error || "unknown problem"}`); ok = false; }
  }
  refreshHeader();
  return ok;
}

// Picks up sheets changed on disk (in Typora): reloads them, or marks a clash if you have unsaved edits.
export async function watchSheets() {
  const paths = [...sheets.keys()];
  if (!paths.length) return;
  const { hashes } = await api.hashes(paths);
  for (const s of sheets.values()) {
    const h = hashes[s.path];
    if (h === undefined || h === s.hash || (s.conflict && s.conflict.hash === h)) continue;
    if (h === null) { s.gone = true; continue; }   // renamed or removed: found again by name next time
    if (isDirtySheet(s)) { s.conflict = { hash: h }; refreshHeader(); continue; }
    const r = await api.read(s.path);
    if (!r.exists) continue;
    Object.assign(s, { hash: r.hash, saved: r.text, conflict: null });
    s.state = stateFor(s, r.text);
    if (shown === s.path) { view.setState(s.state); refreshHeader(); ctx.status("Sheet reloaded, changed in another app"); }
  }
}

// After chapters are renamed: sheets are renamed with them, so forget old paths (unsaved edits are kept).
export function renamed(pairs) {
  for (const [from, to] of pairs) {
    const s = sheets.get(from);
    if (!s) continue;
    sheets.delete(from);
    s.path = to; s.gone = false;
    sheets.set(to, s);
    if (shown === from) shown = to;
  }
  refreshHeader();
}

// ---------- the template ----------
export async function editTemplate() {
  remember();
  const text = await templateText();
  template = { saved: text, state: null };
  template.state = makePlainState(text, { onSave: () => saveTemplate(), onChange: () => refreshHeader() });
  shown = TEMPLATE;
  document.body.classList.add("editing-template");
  view.setState(template.state);
  refreshHeader();
  view.focus();
}
async function saveTemplate() {
  if (!template) return;
  const text = view.state.doc.toString();
  const w = await api.prefWrite(TEMPLATE, text);
  if (w.status === 200) { template.saved = text; ctx.status("Sheet template saved"); }
  else alert("Do Tell couldn't save the template: " + (w.error || "unknown problem"));
  refreshHeader();
}
export async function closeTemplate() {
  if (shown !== TEMPLATE) return;
  if (view.state.doc.toString() !== template.saved) await saveTemplate();
  template = null;
  shown = null;
  document.body.classList.remove("editing-template");
  ctx.afterTemplate();
}
export const editingTemplate = () => shown === TEMPLATE;
export const sheetView = () => view;
