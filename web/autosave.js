// Saving by itself. Every change calls soon(): the save comes once you've paused for a moment, or after a few seconds
// if you don't pause. app.js does the saving. This file holds the timing, and how a save that nobody asked for behaves:
// it never puts a question on the screen, and it reports a real failure once, not every few seconds.

const PAUSE = 2000, LONGEST = 10000, RETRY = 15000;

let on = true;        // automated checks turn it off to look at what's unsaved
let run = null;       // does the save (app.js)
let timer = 0, since = 0;
let quiet = false;    // a save that nobody asked for is under way
let troubles = [], told = false;
let misses = new Set();   // the names of what this save couldn't save
let stuck = [];       // the names of what the last save couldn't save

export const autosaving = () => on;
export function initAutosave(save) { run = save; }
export function setAutosave(yes) { on = yes; if (!on) { clearTimeout(timer); since = 0; } }

export function soon(wait = PAUSE) {
  if (!on || !run) return;
  const now = Date.now();
  since ||= now;
  clearTimeout(timer);
  timer = setTimeout(() => { since = 0; run(); }, Math.max(0, Math.min(wait, since + LONGEST - now)));
}

// Runs a save's work quietly, then says so (once) if something went wrong, and tries again in a while.
// tell: false when what's left unsaved is about to be asked about anyway (quitting).
export async function quietly(work, tell = true) {
  quiet = true; troubles = [];
  try { return await work(); }
  finally {
    quiet = false;
    const now = troubles;
    troubles = [];
    if (!now.length) told = false;
    else {
      soon(RETRY);
      if (tell && !told) { told = true; setTimeout(() => alert(now.join("\n\n") + "\n\nDo Tell keeps trying.")); }
    }
  }
}
// A save that failed: said at once if you asked for the save.
export function couldNot(message, name) { if (name) misses.add(name); if (quiet) troubles.push(message); else alert(message); }
// A file that wasn't saved because another app has changed it.
export function failed(name) { misses.add(name); }
export function takeFailed() { const m = misses; misses = new Set(); return m; }
// "Save yours over the other app's version?" is only asked when you save by hand.
export const askOver = question => !quiet && confirm(question);

export function setStuck(names) { stuck = names; }
export const stuckNames = () => stuck;
// The • beside a name. While Do Tell saves by itself it would come and go as you type, so it shows only when something can't be saved.
export const dot = (unsaved, name) => (unsaved && (!on || stuck.includes(name)) ? " •" : "");
