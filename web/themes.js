// The Themes tab: what the book is about, in the author's own words, there to read beside any chapter
// and edited right where it shows. Each book has its own, in one plain text file in the book's folder,
// "Themes.md", saved exactly as typed by itself like everything else. The file is made the first time
// there's something to save in it.

import { api } from "./api.js";
import { dot, couldNot, askOver, failed } from "./autosave.js";
import { makePlainState, makeView } from "./editor.js";

const FILE = "Themes.md";
let ctx = null;        // { changed(), saveAll(), status(text) } from app.js
let view = null, saved = "", hash = null;   // the text as last saved, and the saved file's fingerprint (null: no file)
let ready = false;     // false until the file has been read, so it can't be written over unread
let conflict = null;   // { hash } when another app changed the file while there are unsaved changes here
const $ = id => document.getElementById(id);

export const themesView = () => view;
const textNow = () => view.state.sliceDoc();   // with the file's own line endings
export const themesUnsaved = () => ready && textNow() !== saved;

export async function initThemes(c) {
  ctx = c;
  view = makeView($("themes-editor"));
  // A click in the blank space below the text puts the cursor at its end, so an empty page can be typed in.
  $("themes-editor").addEventListener("mousedown", e => {
    if (e.target !== e.currentTarget || !ready || e.offsetX >= e.currentTarget.clientWidth) return;
    e.preventDefault();
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    view.focus();
  });
  const r = await api.read(FILE);
  if (r.status !== 200 && r.status !== 404) { $("themes-sub").textContent = `Do Tell couldn't read “${FILE}”: ` + (r.error || "unknown problem"); return; }
  ready = true;
  load(r);
}

function load(r) {
  saved = r.exists ? r.text : "";
  hash = r.exists ? r.hash : null;
  conflict = null;
  view.setState(makePlainState(saved, { eol: saved.includes("\r\n") ? "\r\n" : "\n", styled: true,
    onSave: () => ctx.saveAll(), onChange: () => { refresh(); ctx.changed(); } }));
  refresh();
}

export const refreshThemes = () => { if (ready) refresh(); };
function refresh() {
  $("themes-name").textContent = "Themes" + (conflict ? "  ⚠" : dot(themesUnsaved(), "Themes"));
  $("themes-sub").textContent = conflict ? `“${FILE}” was changed in another app while you were changing it here. Your changes are kept, but not saved. File ▸ Save Now asks which version to keep.`
    : `This book's themes, the same beside every chapter. Click below to write or change them. They're kept in “${FILE}” in the book's folder.`;
}

// Saves the themes if they've changed, never over a newer version without asking. Resolves to true if they were saved.
export async function saveThemes() {
  if (!themesUnsaved()) return false;
  if (conflict && !askOver(`“${FILE}” was changed in another app after you started changing it here.\n\nSave your version over it? (Cancel keeps both: your changes stay here, unsaved.)`)) { failed("Themes"); return false; }
  const text = textNow(), w = await api.write(FILE, text, conflict ? conflict.hash : hash);
  if (w.status === 200) { saved = text; hash = w.hash; conflict = null; }
  else if (w.status === 409) { conflict = { hash: w.hash ?? null }; failed("Themes"); ctx.status("Themes not saved: the file was changed in another app"); }
  else couldNot(`Do Tell couldn't save “${FILE}”: ${w.error || "unknown problem"}\nYour text is still here, unsaved.`, "Themes");
  refresh();
  return w.status === 200;
}

// Picks up changes made in another app, or marks a clash if there are unsaved changes here.
export async function watchThemes() {
  if (!ready) return;
  const h = (await api.hashes([FILE])).hashes[FILE];
  if (h === undefined || (h === hash && !conflict) || (conflict && conflict.hash === h && themesUnsaved())) return;
  if (h === hash) { conflict = null; refresh(); return; }
  if (themesUnsaved()) { conflict = { hash: h }; refresh(); return; }
  const r = h === null ? { exists: false } : await api.read(FILE);
  if ((h !== null && !r.exists) || themesUnsaved()) return;   // gone again, or changed here meanwhile: look again next time
  if (saved) api.keep(FILE, saved);
  load(r);
  ctx.changed();
}
