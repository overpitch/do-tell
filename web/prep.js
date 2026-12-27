// The Prep tab: the author's own notes on how to get ready to write, there to read whenever they're
// wanted, and edited right where they show. One text for every chapter and every book, kept with
// Do Tell's settings, not in the book. It's plain text, saved exactly as typed, by itself like the rest.

import { api } from "./api.js";
import { makePlainState, makeView } from "./editor.js";
import { dot, couldNot } from "./autosave.js";

const PREF = "prep";
// What the tab holds until it's first edited.
export const DEFAULT_PREP = `# Pre-writing PROCESS

- Spend 3-5 minutes "becoming" the character.
   - Close eyes
   - Know the char's motivation
   - Feel:
      - motivation
      - desires
      - Fears
      - What the situation is
- Feel the environment
   - Temperature
   - Smelling things
   - Hearing things
   - Tasting
- Character opens eyes (my eyes stay closed)
   - Scene is frozen
   - Start walking around looking at stuff
      - Look at what that guy's wearing
      - Look at where that thing is at
      - Look at the architecture
- Reset: now become the character and start writing.
`;

let ctx = null;      // { changed(), saveAll() } from app.js
let view = null, saved = null;   // saved stays null if the text couldn't be read, so it can't be written over
const $ = id => document.getElementById(id);

export const prepView = () => view;
const textNow = () => view.state.doc.toString();
export const prepUnsaved = () => saved !== null && textNow() !== saved;

export async function initPrep(c) {
  ctx = c;
  view = makeView($("prep-editor"));
  const r = await api.prefRead(PREF);
  if (r.status !== 200) { $("prep-sub").textContent = "Do Tell couldn't read your Prep notes: " + (r.error || "unknown problem"); return; }
  const text = (r.exists ? r.text : DEFAULT_PREP).replace(/\r\n/g, "\n");
  saved = text;
  view.setState(makePlainState(text, { onSave: () => ctx.saveAll(), onChange: () => { refresh(); ctx.changed(); } }));
  refresh();
}

export const refreshPrep = () => { if (saved !== null) refresh(); };
function refresh() {
  $("prep-name").textContent = "Prep" + dot(prepUnsaved(), "Prep");
  $("prep-sub").textContent = `Your notes for getting ready to write, the same for every chapter and book. Click in the text to change it.`;
}

// Saves the notes if they've changed. Resolves to true if something was saved.
export async function savePrep() {
  if (!prepUnsaved()) return false;
  const text = textNow(), w = await api.prefWrite(PREF, text);
  if (w.status === 200) saved = text;
  else couldNot("Do Tell couldn't save your Prep notes: " + (w.error || "unknown problem") + "\nYour text is still here, unsaved.", "Prep");
  refresh();
  return w.status === 200;
}
