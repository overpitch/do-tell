// Breakdown sheets: "<chapter> - cbs.md", the author's freeform notes for a chapter.
// Do Tell shows the open chapter's sheet on the Breakdown tab and lets you edit it as plain
// text. It never reshapes a sheet: it saves exactly what you typed, nothing more.
// A chapter with no sheet gets one, copied from Do Tell's own template (kept with its settings).
//
// Scene Design: the questions the author answers before filling in the sheet. They live at
// the bottom of the same sheet file, under "# Scene Design", below some blank space, and
// show on the Design tab, beside the sheet. The sheet shows only what's above that heading.
// The file is always saved as exactly: sheet part + the blank space and heading + the answers.
//
// Defects: the chapter's list of things to fix (the Defects tab, defectspanel.js) is kept in the same
// file too, under "# Defects" at the very bottom. This file only carries that text and saves it.

import { api } from "./api.js";
import { makePlainState, makeView } from "./editor.js";
import { sheetOf } from "./chapters.js";
import { DEFAULT_QUESTIONS, splitSheet, questionsBlock, defectsBlock, joinSheet } from "./sheetparts.js";
import { countOpen } from "./defects.js";
import { dot, couldNot, askOver, failed } from "./autosave.js";

const TEMPLATE = Symbol("template");
// The starting template: the vault's Chapter Breakdown Sheet Template, without the block at the top.
export const DEFAULT_TEMPLATE = "# Chapter Breakdown\n\n&nbsp;\n\nPOV - \n\nSynopsis - \n\nMajor Theme Question - ?\n\n" +
  "Theme Answer Proven (Y/N) - \n\nMinor Themes - \n\nTurn (Revelation/Action) - \n\nMain Hook - How will.....?\n\n" +
  "Reason for this Chapter - \n\nPOV's Mental State - \n\nPOV's Goal/Driving Force - \n\nSetting Start/Finish - \n\n" +
  "Season/Time/Weather - \n\nCharacters In Scene - \n\nDriving Conflict - \n\nResolution - \n\nReader Questions - \n\n" +
  "Plot Points of Chapter:\n\n1. \n\nReversals:\n\n1. \n2. \n";

const TEMPLATES = {
  sheet: { pref: "sheet-template", def: DEFAULT_TEMPLATE, name: "Sheet template", saved: "Sheet template saved" },
  questions: { pref: "questions-template", def: DEFAULT_QUESTIONS, name: "Scene Design template", saved: "Scene Design template saved" },
};

let ctx = null;        // { status(text), changed(), editTemplate(kind), afterTemplate(kind), chapterLabel(path), saveAll(), defectsChanged() } from app.js
const sheets = new Map();  // sheet file path -> { path, hash, saved, state, block, qstate, dblock, dtail, dfirst, conflict }
const openCounts = new Map();  // sheet file path -> open defects, for sheets that aren't loaded
// The two panels. Each shows one sheet's part (path in .shown), or TEMPLATE while editing its template.
const P = {
  sheet: { el: "sheet", key: "state", view: null, shown: null, template: null },
  questions: { el: "questions", key: "qstate", view: null, shown: null, template: null },
};

const $ = id => document.getElementById(id);
const nameOf = s => s.path.split("/").pop().replace(/\.md$/, "");
const eolOf = t => (t.includes("\r\n") ? "\r\n" : "\n");
const isOpen = kind => document.body.classList.contains(kind === "sheet" ? "show-sheet" : "show-questions");
export const sheetPath = chapterPath => sheetOf(chapterPath) + ".md";

const textWith = (s, head) => joinSheet(head, s.block, s.qstate ? s.qstate.doc.toString() : null, s.dblock, s.dtail, s.dfirst);
const textOf = s => textWith(s, s.state.doc.toString());
export const isDirtySheet = s => !!s.state && textOf(s) !== s.saved;
export const unsavedSheets = () => { remember(); return [...sheets.values()].filter(isDirtySheet); };

export function initSheet(c) {
  ctx = c;
  P.sheet.view = makeView($("sheet-editor"));
  P.questions.view = makeView($("questions-editor"));
  $("sheet-template").addEventListener("click", () => ctx.editTemplate("sheet"));
  $("questions-template").addEventListener("click", () => ctx.editTemplate("questions"));
  $("sheet-done").addEventListener("click", () => closeTemplate("sheet"));
  $("questions-done").addEventListener("click", () => closeTemplate("questions"));
}

function stateFor(text, eol) {
  return makePlainState(text, { eol, onSave: () => ctx.saveAll(), onChange: () => { remember(); refreshHeaders(); ctx.changed(); } });
}
// Loads a sheet's text into its two parts.
function load(s, text) {
  const { head, block, tail, dblock, dtail, dfirst } = splitSheet(text), eol = eolOf(text);
  s.eol = eol;
  s.block = block;
  Object.assign(s, { dblock, dtail, dfirst });
  s.state = stateFor(head, eol);
  s.qstate = tail === null ? null : stateFor(tail, eol);
}
// A sheet with no questions yet gets a fresh copy of the questions template (an unsaved edit).
async function addQuestions(s) {
  if (s.qstate) return;
  const q = await templateText("questions");
  if (s.qstate) return;
  s.block = questionsBlock(s.state.doc.toString(), s.eol);
  s.qstate = stateFor(q.replace(/\r?\n/g, s.eol), s.eol);
}

// Reads one of Do Tell's templates ("sheet" or "questions"), starting from the built-in one the first time.
async function templateText(kind = "sheet") {
  const t = TEMPLATES[kind], r = await api.prefRead(t.pref);
  return r.exists ? r.text : t.def;
}
// What a brand-new sheet holds: the sheet template, then the questions far below it.
async function newSheetText() {
  const head = await templateText("sheet");
  return head + questionsBlock(head) + await templateText("questions");
}

// The sheet's heading names its chapter: "# Chapter Breakdown Sheet - Chapter 11, Wake".
// Only that one line is ever changed by Do Tell, and only where a sheet has a "# Chapter Breakdown…" heading.
const HEADING = /^# Chapter Breakdown\b.*$/m;
export const headingFor = label => "# Chapter Breakdown Sheet - " + label;
export const withHeading = (text, label) => text.replace(HEADING, headingFor(label));

// Loading a sheet and rewriting its heading take turns. Otherwise a chapter opened while the headings are being brought up to
// date could load the text from just before, and Do Tell's own change would look like another app's.
const turns = new Map();
function inTurn(path, work) {
  const run = (turns.get(path) || Promise.resolve()).then(work), done = run.catch(() => {});
  turns.set(path, done);
  done.then(() => { if (turns.get(path) === done) turns.delete(path); });
  return run;
}

// Brings every sheet's heading up to date (after chapters move, are renamed, added or removed).
// A sheet with unsaved edits gets the new heading in the editor, saved with your next save.
export async function syncHeadings(chapterPaths) {
  let changed = 0;
  remember();
  for (const cp of chapterPaths) await inTurn(sheetPath(cp), async () => {
    const path = sheetPath(cp), want = headingFor(ctx.chapterLabel(cp));
    const s = sheets.get(path);
    if (s && !s.gone) {
      const head = s.state.doc.toString(), m = head.match(HEADING);
      if (!m || m[0] === want) return;
      const tr = s.state.update({ changes: { from: m.index, to: m.index + m[0].length, insert: want } });
      if (!isDirtySheet(s) && !s.conflict) {
        const text = textWith(s, tr.state.doc.toString());
        const w = await api.write(path, text, s.hash);
        if (w.status !== 200) return;
        Object.assign(s, { hash: w.hash, saved: text });
      }
      if (P.sheet.shown === path) { P.sheet.view.dispatch({ changes: tr.changes, addToHistory: false }); s.state = P.sheet.view.state; }
      else s.state = tr.state;
      changed++;
      return;
    }
    const r = await api.read(path);
    if (!r.exists) { openCounts.delete(path); return; }
    openCounts.set(path, countOpen(splitSheet(r.text).dtail));   // for the chapter list, while this sheet isn't open
    const m = r.text.match(HEADING);
    if (!m || m[0] === want) return;
    const w = await api.write(path, withHeading(r.text, ctx.chapterLabel(cp)), r.hash);
    if (w.status === 200) changed++;
  });
  refreshHeaders();
  return changed;
}

// Makes sure the chapter has a sheet (makes one from the templates if not); loads it. Returns the sheet.
export const ensureSheet = chapterPath => inTurn(sheetPath(chapterPath), () => loadSheet(chapterPath));
async function loadSheet(chapterPath) {
  const path = sheetPath(chapterPath);
  let s = sheets.get(path);
  if (s && !s.gone) return s;
  let r = await api.read(path);
  if (!r.exists) {
    const w = await api.write(path, withHeading(await newSheetText(), ctx.chapterLabel(chapterPath)), null);
    if (w.status !== 200) { ctx.status(`Couldn't make a breakdown sheet: ${w.error || "unknown problem"}`); return null; }
    ctx.status(`Made a breakdown sheet for ${chapterPath.split("/").pop()}`);
    r = await api.read(path);
    if (!r.exists) return null;
  }
  s = { path, hash: r.hash, saved: r.text, conflict: null };
  load(s, r.text);
  sheets.set(path, s);
  return s;
}

// Is the chapter's sheet still just as Do Tell made it, with nothing written in it? Only its heading may differ.
// A sheet with unsaved edits, or one made from an older template, counts as written in.
export const isBlankSheet = chapterPath => inTurn(sheetPath(chapterPath), async () => {
  const path = sheetPath(chapterPath), s = sheets.get(path);
  remember();
  if (s && !s.gone && (isDirtySheet(s) || s.conflict)) return false;
  const r = await api.read(path), bare = t => withHeading(t, "").replace(/\r\n/g, "\n").trim();
  return !!r.exists && bare(r.text) === bare(await newSheetText());
});

// Shows the chapter's sheet, and its questions, in whichever of the two panels are open.
export async function showSheet(chapterPath) {
  if (!chapterPath) return;
  remember();
  const s = await ensureSheet(chapterPath);
  if (!s) return;
  for (const [kind, p] of Object.entries(P)) {
    if (p.shown === TEMPLATE || !isOpen(kind)) continue;
    if (kind === "questions") await addQuestions(s);
    p.shown = s.path;
    p.view.setState(s[p.key]);
  }
  refreshHeaders();
  ctx.changed();
}

// Copies what's in the panels back into the sheets they show.
function remember() {
  for (const p of Object.values(P)) {
    if (p.shown === TEMPLATE) { if (p.template) p.template.state = p.view.state; continue; }
    const s = p.shown && sheets.get(p.shown);
    if (s && s[p.key]) s[p.key] = p.view.state;
  }
}

export function refreshHeaders() {
  for (const [kind, p] of Object.entries(P)) {
    const title = $(kind + "-name"), sub = $(kind + "-sub");
    if (p.shown === TEMPLATE) {
      title.textContent = TEMPLATES[kind].name + (p.template && p.view.state.doc.toString() !== p.template.saved ? dot(true, TEMPLATES[kind].name) : "");
      sub.textContent = (kind === "sheet" ? "Do Tell's own copy. New breakdown sheets start from it."
        : "Do Tell's own copy. Each new breakdown sheet gets these questions at the bottom.") + " Done goes back to this chapter.";
      continue;
    }
    const s = p.shown && sheets.get(p.shown);
    if (!s) continue;
    const label = ctx.chapterLabel(s.path.replace(/ - cbs\.md$/i, ""));
    const mark = s.conflict ? "  ⚠" : dot(isDirtySheet(s), nameOf(s));
    title.textContent = (kind === "sheet" ? "Chapter Breakdown Sheet - " : "Scene Design - ") + label + mark;
    sub.textContent = s.conflict ? "Changed in another app while you were changing it here. Your changes are kept, but not saved. File ▸ Save Now asks whether to save them over the other version, and undoing them brings the other version in."
      : kind === "sheet" ? "Your notes for this chapter, saved with it."
      : "Answer these before you fill in the sheet. They're kept at the bottom of the sheet's file. The chapter steps aside while you plan, and any other tab brings it back.";
  }
}

// Saves every sheet with unsaved edits. Never writes over a newer version on disk.
export async function saveSheets() {
  remember();
  let ok = true;
  for (const s of sheets.values()) {
    if (!isDirtySheet(s)) continue;
    const text = textOf(s);
    const base = s.conflict ? s.conflict.hash : s.hash;
    if (s.conflict && !s.conflict.confirmed) {
      const yes = askOver(`“${s.path.split("/").pop()}” was changed in another app after you started editing it here.\n\nSave your version over it? (Cancel keeps both: your edits stay here, unsaved.)`);
      if (!yes) { failed(nameOf(s)); ok = false; continue; }
    }
    const w = await api.write(s.path, text, base);
    if (w.status === 200) Object.assign(s, { hash: w.hash, saved: text, conflict: null });
    else if (w.status === 409) { s.conflict = { hash: w.hash }; failed(nameOf(s)); ok = false; }
    else { couldNot(`Do Tell couldn't save “${s.path.split("/").pop()}”: ${w.error || "unknown problem"}`, nameOf(s)); ok = false; }
  }
  refreshHeaders();
  return ok;
}

// Picks up sheets changed on disk (in Typora): reloads them, or marks a clash if you have unsaved edits.
export async function watchSheets() {
  const paths = [...sheets.keys()];
  if (!paths.length) return;
  remember();
  const { hashes } = await api.hashes(paths);
  for (const s of sheets.values()) {
    const h = hashes[s.path];
    // A clash stays until you save your version or undo your edits (then the other version loads).
    if (h === undefined || h === s.hash || (s.conflict && s.conflict.hash === h && isDirtySheet(s))) continue;
    if (h === null) { s.gone = true; continue; }   // renamed or removed: found again by name next time
    if (isDirtySheet(s)) { s.conflict = { hash: h }; refreshHeaders(); continue; }
    const r = await api.read(s.path);
    if (!r.exists) continue;
    remember();
    if (isDirtySheet(s)) continue;   // changed here while the file was being read: look again next time
    api.keep(s.path, s.saved);
    Object.assign(s, { hash: r.hash, saved: r.text, conflict: null });
    load(s, r.text);
    let shownHere = false;
    for (const [kind, p] of Object.entries(P)) {
      if (p.shown !== s.path) continue;
      if (kind === "questions") await addQuestions(s);
      p.view.setState(s[p.key]);
      shownHere = true;
    }
    if (shownHere) { refreshHeaders(); ctx.status("Sheet reloaded, changed in another app"); }
    ctx.defectsChanged();
  }
}

// ---------- the defects list, kept at the bottom of the sheet's file ----------
const loaded = chapterPath => { const s = sheets.get(sheetPath(chapterPath)); return s && !s.gone && s.state ? s : null; };
// The list's text for a chapter ("" if it has none), or null while the chapter's sheet isn't loaded.
export function defectsText(chapterPath) { const s = loaded(chapterPath); return s ? s.dtail || "" : null; }
// Replaces a chapter's list (an unsaved edit, saved with the chapter). An empty list takes its heading away too.
export function setDefectsText(chapterPath, text) {
  const s = loaded(chapterPath);
  if (!s) return false;
  remember();
  if (!text.trim()) { s.dblock = null; s.dtail = null; if (!s.qstate) s.dfirst = false; }
  else {
    if (s.dblock === null) s.dblock = defectsBlock(s.dfirst ? s.state.doc.toString() : textWith({ ...s, dblock: null, dtail: null }, s.state.doc.toString()), s.eol);
    s.dtail = text;
  }
  refreshHeaders();
  ctx.changed();
  return true;
}
export const sheetUnsaved = chapterPath => { const s = loaded(chapterPath); return !!s && isDirtySheet(s); };
// How many of a chapter's defects are still open.
export function openDefects(chapterPath) {
  const s = loaded(chapterPath);
  return s ? countOpen(s.dtail) : openCounts.get(sheetPath(chapterPath)) || 0;
}

// After chapters are renamed: sheets are renamed with them, so forget old paths (unsaved edits are kept).
export function renamed(pairs) {
  for (const [from, to] of pairs) {
    const s = sheets.get(from);
    if (!s) continue;
    sheets.delete(from);
    s.path = to; s.gone = false;
    sheets.set(to, s);
    for (const p of Object.values(P)) if (p.shown === from) p.shown = to;
  }
  refreshHeaders();
}

// ---------- the templates ----------
export async function editTemplate(kind = "sheet") {
  remember();
  const p = P[kind], text = await templateText(kind);
  p.template = { saved: text.replace(/\r\n/g, "\n"), state: null };
  p.template.state = makePlainState(text, { onSave: () => ctx.saveAll(), onChange: () => { refreshHeaders(); ctx.changed(); } });
  p.shown = TEMPLATE;
  $(p.el).classList.add("editing-template");
  p.view.setState(p.template.state);
  refreshHeaders();
  p.view.focus();
}
const templateDirty = kind => P[kind].shown === TEMPLATE && P[kind].view.state.doc.toString() !== P[kind].template.saved;
// The names of the templates open here with unsaved changes, and saving them along with everything else.
export const unsavedTemplates = () => Object.keys(P).filter(templateDirty).map(kind => TEMPLATES[kind].name);
export async function saveTemplates() { for (const kind of Object.keys(P)) if (templateDirty(kind)) await saveTemplate(kind); }
async function saveTemplate(kind) {
  const p = P[kind];
  if (!p.template) return;
  const text = p.view.state.doc.toString();
  const w = await api.prefWrite(TEMPLATES[kind].pref, text);
  if (w.status === 200) { p.template.saved = text; ctx.status(TEMPLATES[kind].saved); }
  else couldNot("Do Tell couldn't save the template: " + (w.error || "unknown problem"), TEMPLATES[kind].name);
  refreshHeaders();
}
export async function closeTemplate(kind = "sheet") {
  const p = P[kind];
  if (p.shown !== TEMPLATE) return;
  if (p.view.state.doc.toString() !== p.template.saved) await saveTemplate(kind);
  p.template = null;
  p.shown = null;
  $(p.el).classList.remove("editing-template");
  ctx.afterTemplate(kind);
}
export const editingTemplate = (kind = "sheet") => P[kind].shown === TEMPLATE;
export const sheetView = () => P.sheet.view;
export const questionsView = () => P.questions.view;
