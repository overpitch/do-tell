// Do Tell: the page that ties everything together. It finds the chapters, keeps
// one editor per open chapter, saves safely, and watches for changes made in
// other apps. It also runs the Workbench: the chapter list on the left, the page
// in the middle, and the tools on the right (Highlights, Analysis, Breakdown, Design).

import { api } from "./api.js";
import { parsePatterns, chapterStats } from "./analysis.js";
import { splitChapter, joinChapter, parseIndex, chapterList } from "./book.js";
import { extraSpaces, oneSpaced } from "./spaces.js";
import { missingBlanks, withBlanks } from "./breaks.js";
import { makeState, makePlainState, makeView, setGroups, setSmartQuotes, setOneSpace, refresh, undo, redo, openSearchPanel } from "./editor.js";
import { setSpelling, spellRefresh } from "./spelling.js";
import { initGrammar, setGrammar, setGrammarWords, grammarRefresh, hiddenGrammar, restoreGrammar } from "./grammar.js";
import { sentences, rhythm, wordList } from "./analytics.js";
import { hardCounts } from "./readability.js";
import { initPanel, runAnalysis, setPanelOpen, resetFocus } from "./panel.js";
import { initLists, render as renderLists } from "./listspanel.js";
import * as L from "./lists.js";
import { numbered, unnumbered, looksNumbered, titleOf, setScenes, unignore, ignore, newIndex, renamesFor, notInBook, sheetOf, isSheetText } from "./chapters.js";
import { showDialog, popMenu, showAbout } from "./dialog.js";
import { key, modKey, isMac, TRASH } from "./platform.js";
import { format } from "./format.js";
import { initDefects, setDefectsOpen, refreshDefects, refreshDefectsMark, resetDefects, settleDefects, fixedDefects, defectsTyped, defectsCursor } from "./defectspanel.js";
import { initThreads, setThreadsOpen, refreshThreads, refreshThreadsMark, openThreads, saveThreads, watchThreads, threadsUnsaved, threadsFollow } from "./threadspanel.js";
import { initPurgatory, setPurgatoryOpen, refreshPurgatory, refreshPurgatoryMark, sentFrom, canSend, sendToPurgatory, savePurgatory, watchPurgatory, purgatoryUnsaved, purgatoryFollow } from "./purgatorypanel.js";
import { initTodo, setTodoOpen, refreshTodo, refreshTodoMark, openTodos, saveTodo, watchTodo, todoUnsaved, todoRenamed } from "./todopanel.js";
import { initChecklist, setChecklistOpen, refreshChecklist, refreshChecklistMark, checklistOf, saveChecklist, watchChecklist, checklistUnsaved, checklistRenamed } from "./checklistpanel.js";
import { wikiStep, initBible, setBibleOpen, refreshBible, refreshBibleMark, namedIn, saveBible, watchBible, bibleUnsaved, chaptersRenamed as bibleRenamed, showCard, bibleView } from "./biblepanel.js";
import { initBookWords, acceptedWords, addBookWord, removeBookWord, importBookWords, exportedBookWords, bookWords, watchBookWords, baseOf, FILE as DICTIONARY } from "./bookwords.js";
import { initPrep, savePrep, prepUnsaved, prepView, refreshPrep } from "./prep.js";
import { initThemes, saveThemes, watchThemes, themesUnsaved, themesView, refreshThemes } from "./themes.js";
import { openDefects, syncHeadings, refreshHeaders, initSheet, ensureSheet, isBlankSheet, showSheet, saveSheets, watchSheets, unsavedSheets, saveTemplates, unsavedTemplates, renamed as sheetsRenamed, editTemplate, closeTemplate, editingTemplate, sheetView, questionsView } from "./sheet.js";
import { steadyMouse } from "./steady.js";
import { initAutosave, setAutosave, autosaving, soon, quietly, couldNot, failed, takeFailed, setStuck, stuckNames } from "./autosave.js";
import { losesEdits } from "./clash.js";
import { showVersions } from "./versions.js";
import { wholeBook, oneChapter, contactOf, authorFrom, surname } from "./manuscript.js";
import { initSearch, setSearchOpen, focusSearch, refreshSearch, step as stepSearch, foundIn } from "./searchpanel.js";

const $ = id => document.getElementById(id);
const POLL_MS = 1500;
// Where an old "Review Patterns.md" may be, to copy the word lists from once (it is only read, never changed).
const PATTERN_PLACES = ["Review Patterns.md", "QA/Review Patterns.md", "../Review Patterns.md", "../QA/Review Patterns.md"];
const LISTS = "word-lists";

const book = { name: "", title: "", folder: "", chapters: [], indexPath: null, indexHash: null,
  lists: [], listsFrom: null, fileList: "" };
const docs = new Map(); // chapter path -> chapter record
let groups = [];
let current = null;
let view = null;
let notesView = null; // the open chapter's [NOTES] section, below the chapter
let busy = false;       // true while saving or moving chapters, so the watcher doesn't start then
let moving = false;     // true while chapters are being moved or renamed, so a second move doesn't start
let watching = false;   // true while the watcher looks at the disk: saving and moving wait for it to finish, or it
                        // could take our own save for another app's
const watcherDone = async () => { while (watching) await new Promise(r => setTimeout(r, 15)); };
let lastNote = "";

// ---------- small helpers ----------
const file = p => p + ".md";
const nameOf = p => p.split("/").pop();
const clock = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const store = {
  get: k => { try { return localStorage.getItem("tell-" + k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem("tell-" + k, v); } catch {} },
};
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// The open chapter's live text is in the editor; other chapters keep theirs in d.state.
function stateOf(d) { return d.path === current && view ? view.state : d.state; }
// Everything the chapter table needs: review.py's numbers plus sentence length and variety.
function statsFor(body) {
  const st = chapterStats(body, groups);
  const r = rhythm(sentences(body));
  return Object.assign(st, { sents: r.count, sentMean: r.mean, sentSd: r.sd, wordList: wordList(body), read: hardCounts(body) });
}

function bodyOf(d) { const s = stateOf(d); return s ? s.doc.toString() : d.savedBody; }
// The chapter's notes (everything after "[NOTES]"), edited in their own box below the chapter.
function notesStateOf(d) { return d.path === current && notesView ? notesView.state : d.notesState; }
function notesOf(d) { const s = notesStateOf(d); return s ? s.doc.toString() : d.savedNotes; }
const bodyDirty = d => { const s = stateOf(d); return s ? s.doc.toString() !== d.savedBody : false; };
const notesDirty = d => { const s = notesStateOf(d); return s ? s.doc.toString() !== d.savedNotes : false; };
// Blank lines missing between paragraphs are put in when a chapter opens (breaks.js). It looks the same and says nothing about
// the writing, so it's never shown or asked about as an unsaved change: it's simply written along with the next save.
const onlyBlanks = d => d.savedBody !== null && bodyOf(d) === withBlanks(d.savedBody);
function isDirty(d) { return (bodyDirty(d) && !onlyBlanks(d)) || notesDirty(d); }
// One space between sentences: the open chapter is shown with the extra ones taken out. That leaves it
// unsaved, like any edit, until the next save. It isn't your own edit, though, so it never causes a clash with another app.
const tidied = body => withBlanks(flag("onespace") ? oneSpaced(body) : body);
const bodyEdited = d => bodyDirty(d) && !onlyBlanks(d) && !(d.savedBody !== null && bodyOf(d) === withBlanks(oneSpaced(d.savedBody)));
function addBlanks(d) {
  const st = stateOf(d);
  if (!st) return;
  const changes = missingBlanks(st.doc.toString()).map(from => ({ from, insert: st.lineBreak }));
  if (!changes.length) return;
  if (d.path === current && view) view.dispatch({ changes, userEvent: "tidy" }); else d.state = st.update({ changes, userEvent: "tidy" }).state;
}
function tidyChapter() {
  if (!view || !docs.get(current)) return;
  addBlanks(docs.get(current));
  if (!flag("onespace")) return;
  const changes = extraSpaces(view.state.doc.toString());
  if (changes.length) view.dispatch({ changes, userEvent: "tidy" });   // its own step for Undo, never joined to your typing
}

// ---------- loading the book ----------
async function findIndex(rootFiles) {
  const tryRead = async name => {
    const r = await api.read(name + ".md");
    return r.exists && parseIndex(r.text) ? { path: name + ".md", text: r.text, hash: r.hash } : null;
  };
  if (rootFiles.includes("Index")) { const r = await tryRead("Index"); if (r) return r; }
  for (const f of rootFiles) {
    if (f === "Index") continue;
    const r = await tryRead(f);
    if (r) return r;
  }
  return null;
}

async function loadChapterList() {
  const root = (await api.list("")).files;
  const idx = await findIndex(root);
  book.indexPath = idx ? idx.path : null;
  book.indexHash = idx ? idx.hash : null;
  let files = root;
  if (idx) {
    const folder = parseIndex(idx.text).sceneFolder.replace(/^\/+|\/+$/g, "");
    if (folder) files = (await api.list(folder)).files;
  }
  const list = chapterList(files, idx ? idx.text : null, book.name);
  book.title = list.title;
  book.chapters = list.chapters;
  book.sceneDir = list.folder;
  book.fileList = root.slice().sort().join("\n");
  return list;
}

// Do Tell's own word lists. The first time, they're copied from this book's Review Patterns.md
// (or Do Tell's starter set if there is none); after that Do Tell keeps them itself.
async function loadPatterns() {
  const r = await api.prefRead(LISTS);
  let lists = r.exists ? L.parseStore(r.text) : null;
  if (!lists) {
    book.listsFrom = "starter";
    for (const p of PATTERN_PLACES) {
      const f = await api.read(p);
      if (f.exists && L.fromMarkdown(f.text).length) { lists = L.fromMarkdown(f.text); book.listsFrom = p; break; }
    }
    if (!lists) lists = L.STARTER;
    await api.prefWrite(LISTS, L.toStore(lists));
  }
  return useLists(lists);
}
function useLists(lists) {
  book.lists = lists;
  // "Words to avoid" always gets a tick box, even before its first word (it's saved with that word).
  const shown = lists.some(g => g.name === L.MY_WORDS) ? lists
    : [...lists, { name: L.MY_WORDS, color: "#b8ecf2", words: [], ly: null, advanced: [] }];
  const parsed = parsePatterns(L.toMarkdown(shown));
  groups = parsed.groups;
  setGroups(groups);
  return parsed.problems;
}

async function loadChapter(path) {
  const r = await api.read(file(path));
  if (!r.exists) return null;
  const parts = splitChapter(r.text);
  const d = docs.get(path) || { path, state: null, conflict: null, scroll: 0 };
  Object.assign(d, { raw: r.text, hash: r.hash, parts, savedBody: parts.body, savedNotes: parts.notes, base: r.text });
  d.stats = statsFor(parts.body);
  docs.set(path, d);
  return d;
}

async function start() {
  const info = await api.info();
  book.name = info.name; book.folder = info.folder;
  const list = await loadChapterList();
  const problems = await loadPatterns();
  await Promise.all(book.chapters.map(loadChapter));
  await findOutside();
  document.title = book.title + " · Do Tell";
  $("book-title").textContent = book.title;
  setNote(list, problems);
  buildToggles();
  renderTable();
  if (api.native) setSpelling((await api.spellingOn()).on !== false);
  view = makeView($("editor"));
  notesView = makeView($("notes-editor"));
  initLists({ el: $("lists"), groups: () => book.lists, edit: editLists, exportLists, about: () => {
    // Where the lists came from, said once, in the Word lists panel.
    const from = book.listsFrom;
    return !from ? "These lists are Do Tell's own, kept on this computer and shared by all your books."
      : from === "starter" ? "Do Tell started you off with these lists. They're kept on this computer and shared by all your books."
      : `Do Tell copied these lists from “Review Patterns.md”${from.startsWith("../") ? " in the folder above the book" : ""} and keeps them itself from now on, shared by all your books. That file is no longer read or changed.`;
  }, dict: { title: () => book.title, words: bookWords, add: addDictionaryWords, remove: removeDictionaryWord, export: exportDictionary, import: importDictionary } });
  renderLists();
  initSheet({ chapterLabel: p => { const n = book.chapters.indexOf(p) + 1, name = nameOf(p).replace(/^\d+[\s_.-]+/, ""); return n ? `Chapter ${n}, ${name}` : name; },
    status: t => showStatus(t), changed: edited, saveAll: () => save(),
    editTemplate: kind => editTemplateOn(kind), afterTemplate: () => { if (current) showSheet(current); },
    defectsChanged: () => { refreshDefects(); refreshMarks(); } });
  await initDefects({ view: () => view, current: () => current, store, changed: () => refreshMarks(), edited: soon, status: t => showStatus(t),
    others: path => book.chapters.filter(p => p !== path && docs.has(p)).map(p => bodyOf(docs.get(p))),
    label: p => { const n = book.chapters.indexOf(p) + 1, name = nameOf(p).replace(/^\d+[\s_.-]+/, ""); return n ? `Chapter ${n}, ${name}` : name; } });
  await initTodo({ current: () => current, chapters: () => book.chapters, store, changed: edited, status: t => showStatus(t),
    label: p => { const n = book.chapters.indexOf(p) + 1; return `Chapter ${n}, ${titleOf(nameOf(p))}`; } });
  await initThreads({ view: () => view, current: () => current, chapters: () => book.chapters.filter(p => docs.has(p)), openChapter: openForSearch, finds: () => finds, store,
    text: p => tidied(bodyOf(docs.get(p)).replace(/\r\n/g, "\n")), changed: edited, marks: () => refreshMarks(), status: t => showStatus(t),
    label: p => { const n = book.chapters.indexOf(p) + 1; return `Chapter ${n}, ${titleOf(nameOf(p))}`; } });
  await initPurgatory({ view: () => view, current: () => current, chapters: () => book.chapters.filter(p => docs.has(p)), openChapter: openForSearch, finds: () => finds, store,
    text: p => tidied(bodyOf(docs.get(p)).replace(/\r\n/g, "\n")), changed: edited, marks: () => refreshMarks(), status: t => showStatus(t),
    label: p => { const n = book.chapters.indexOf(p) + 1; return `Chapter ${n}, ${titleOf(nameOf(p))}`; } });
  await initChecklist({ wiki: wikiStep, current: () => current, chapters: () => book.chapters, changed: edited, status: t => showStatus(t),
    label: p => { const n = book.chapters.indexOf(p) + 1; return `Chapter ${n}, ${titleOf(nameOf(p))}`; } });
  await initPrep({ changed: edited, saveAll: () => save() });
  await initThemes({ changed: edited, saveAll: () => save(), status: t => showStatus(t) });
  initPanel({ el: $("analysis"), view: () => view, store, addWord: w => addMyWord(w),
    otherLists: () => book.chapters.filter(p => p !== current && docs.get(p)).map(p => docs.get(p).stats.wordList) });
  initSearch({ view: () => view, current: () => current, chapters: () => book.chapters.filter(p => docs.has(p)), store, openChapter: openForSearch, finds: () => finds,
    // As the chapter will be once it's open: one kind of line end, and one space between sentences.
    text: p => tidied(bodyOf(docs.get(p)).replace(/\r\n/g, "\n")),
    label: p => { const n = book.chapters.indexOf(p) + 1; return n ? `Chapter ${n}, ${titleOf(nameOf(p))}` : titleOf(nameOf(p)); },
    changed: () => refreshMarks(), close: closeSearch });
  await initBible({ view: () => view, current: () => current, chapters: () => book.chapters.filter(p => docs.has(p)), openChapter: openForSearch, finds: () => finds,
    text: p => tidied(bodyOf(docs.get(p)).replace(/\r\n/g, "\n")),
    changed: edited, marks: () => refreshMarks(), status: t => showStatus(t), saveAll: () => save(), open: openBible, close: closeBible });
  await initGrammar({ status: t => showStatus(t), flagWord: w => addMyWord(w), redraw: redrawGrammar });
  await initBookWords(redrawSpelling);
  panelsReady = true;
  initAutosave(() => save("auto"));
  if (info.testing) setAutosave(false);   // each automated check turns it on when that's what it's about
  view.contentDOM.addEventListener("blur", () => { if (docs.get(current)?.marker) soon(0); });
  window.addEventListener("blur", () => { if (hasUnsaved()) soon(0); });   // going to another app: it finds your latest words
  applyLayout();
  const last = store.get("last:" + book.folder);
  await openChapter(book.chapters.includes(last) ? last : book.chapters[0]);
  await inTurn(() => syncHeadings(book.chapters));   // in turn, so a save can't meet it halfway
  refreshMarks();
  setInterval(watch, POLL_MS);
  if (api.native && !info.testing) firstRun();
}

function setNote(list = { usedIndex: !!book.indexPath }, problems = []) {
  const where = list.usedIndex ? `in the order from ${book.indexPath}` : "in file-name order (no Longform Index.md found)";
  // Which book and what order: said in the Chapter table. Above the text, only problems show.
  lastNote = `“${book.title}”: ${book.chapters.length} chapters, ${where}.`;
  $("note").textContent = problems.join(" ");
}

// ---------- the Highlights tab: one switch per kind of color ----------
// The switches only turn CSS rules on and off, so flipping one is instant.
const FADES = ["only-dialog", "only-narration"];   // fade the narration, fade the dialog: at most one is on
const boxKey = b => (!b.dataset.c.startsWith("on-g") ? b.dataset.c
  : "on-" + groups[+b.dataset.c.slice(4)].name);   // remembered by name, so reordering the lists is harmless
function setBox(b, on) {
  b.checked = on;
  document.body.classList.toggle(b.dataset.c, on);
  store.set(boxKey(b), on ? "1" : "0");
}
const listBoxes = () => [...$("toggles").querySelectorAll('input[data-c^="on-g"]')];
let soloBack = null;   // which lists were on before one was shown alone

function buildToggles() {
  const t = $("toggles");
  let html = `<h3 class="sect">Dialog</h3>` +
    `<label class="row switch"><span class="name">Fade the narration</span><input type="checkbox" data-c="only-dialog"><i></i></label>` +
    `<label class="row switch"><span class="name">Fade the dialog</span><input type="checkbox" data-c="only-narration"><i></i></label>` +
    `<p class="hint">Dialog is text in quotes, and inner monologue is text in italics. Fading the narration leaves only those easy to read. Fading the dialog does the opposite. Turning one on turns the other off.</p>` +
    `<h3 class="sect">Sentences</h3>` +
    [["hard", "Hard to read"], ["very", "Very hard to read"]].map(([k, name]) =>
      `<label class="row switch"><span class="dot" style="background:var(--read-${k})"></span><span class="name">${name}</span>` +
      `<span class="n" data-read="${k}" title="How many sentences this chapter has"></span><input type="checkbox" data-c="read-${k}" data-default="1"><i></i></label>`).join("") +
    `<p class="hint">Marks unusually long sentences, by how long the sentence is and how long its words are. Sentences under 14 words are never marked.</p>` +
    `<h3 class="sect">Word lists<span class="links"><button class="link" data-all="1" title="Color every list">All</button><button class="link" data-all="0" title="Color none of the lists">None</button></span></h3>`;
  let css = "";
  groups.forEach((g, i) => {
    html += `<div class="row"><span class="dot" style="background:var(--${g.cls})"></span>` +
      `<button class="link name" data-solo="${i}" title="Show “${esc(g.name)}” alone. Click it again to bring the others back.">${esc(g.name)}</button>` +
      `<span class="n" data-count="${i}" title="How many this chapter has"></span>` +
      `<label class="switch" title="Color “${esc(g.name)}” in the text"><input type="checkbox" data-c="on-${g.cls}" data-default="1" aria-label="${esc(g.name)}"><i></i></label></div>`;
    css += `:root{--${g.cls}:${g.color}}\nbody.on-${g.cls} #editor .${g.cls}{background:var(--${g.cls});color:#1d1d1f}\n`;
    // Inside a sentence marked yellow or red, a thin outline keeps the word clear whatever its color.
    css += `body.on-${g.cls}.read-hard #editor .sent-hard .${g.cls},body.on-${g.cls}.read-very #editor .sent-very .${g.cls}{box-shadow:inset 0 0 0 1px rgba(0,0,0,.4)}\n`;
  });
  html += `<p class="hint">The numbers count this chapter. Click a list's name to show that list alone.</p>` +
    `<button class="btn" id="open-lists" title="Add, change or remove words and lists">Edit word lists…</button>`;
  $("group-colors").textContent = css;
  t.innerHTML = html;
  soloBack = null;
  // remove stale group classes (if the lists changed)
  [...document.body.classList].filter(c => /^on-g\d+$/.test(c)).forEach(c => document.body.classList.remove(c));
  t.querySelectorAll("input[data-c]").forEach(b => {
    const saved = store.get(boxKey(b));
    b.checked = saved !== null ? saved === "1" : !!b.dataset.default;
    document.body.classList.toggle(b.dataset.c, b.checked);
  });
  renderCounts();
}
$("toggles").addEventListener("change", e => {
  const b = e.target.closest("input[data-c]");
  if (!b) return;
  setBox(b, b.checked);
  if (b.checked && FADES.includes(b.dataset.c))
    FADES.filter(c => c !== b.dataset.c).forEach(c => setBox($("toggles").querySelector(`input[data-c="${c}"]`), false));
  if (b.dataset.c.startsWith("on-g")) soloBack = null;
});
$("toggles").addEventListener("click", e => {
  const all = e.target.closest("[data-all]"), solo = e.target.closest("[data-solo]");
  if (all) { soloBack = null; listBoxes().forEach(b => setBox(b, all.dataset.all === "1")); }
  if (solo) {
    const boxes = listBoxes(), mine = boxes[+solo.dataset.solo];
    const alone = mine.checked && boxes.every(b => b === mine || !b.checked);
    if (alone) { const back = soloBack; boxes.forEach((b, i) => setBox(b, back ? back[i] : true)); soloBack = null; }
    else { soloBack = boxes.map(b => b.checked); boxes.forEach(b => setBox(b, b === mine)); }
  }
  if (e.target.closest("#open-lists")) setOver("lists");
});
// Beside each list: how many of its words the open chapter has.
function renderCounts() {
  const d = docs.get(current);
  $("toggles").querySelectorAll("[data-count]").forEach(el => {
    const c = d && d.stats.counts[+el.dataset.count];
    el.textContent = c == null ? "" : c.toLocaleString("en-US");
  });
  $("toggles").querySelectorAll("[data-read]").forEach(el => { el.textContent = d ? d.stats.read[el.dataset.read].toLocaleString("en-US") : ""; });
}

// ---------- the chapter list (left) ----------
// The dot is for changes that aren't saved. While Do Tell saves by itself, that's only when a save has failed.
const mark = p => { const d = docs.get(p); return d && d.conflict ? "⚠" : d && isDirty(d) && (!autosaving() || stuckNames().includes(nameOf(p))) ? "•" : ""; };
let press = null;   // a chapter row being pressed or dragged in the list

function renderChapterList() {
  if (press) return;
  const el = $("chapter-list");
  const focused = document.activeElement && document.activeElement.closest && document.activeElement.closest("#chapter-list .ch");
  const focusedPath = focused && focused.dataset.open;
  let total = 0;
  let h = book.chapters.map((p, i) => {
    const d = docs.get(p), words = d ? d.stats.words : 0, m = mark(p);
    total += words;
    return `<div class="ch${p === current ? " current" : ""}" data-i="${i}" data-open="${esc(p)}" tabindex="0" role="button" title="${esc(nameOf(p))}"${p === current ? ' aria-current="true"' : ""}>` +
      `<span class="num">${i + 1}</span><span class="name">${esc(titleOf(nameOf(p)))}</span><span class="mark"${m ? ` title="${m === "•" ? "Unsaved changes" : "Changed in another app"}"` : ""}>${m}</span>` +
      `<span class="todo"></span>` +
      `<span class="n">${words.toLocaleString("en-US")}</span>` +
      `<button class="more" data-more="${i}" tabindex="-1" aria-label="Move, rename or remove this chapter" title="Move, rename or remove this chapter">⋯</button></div>`;
  }).join("");
  h += `<p class="hint">Drag a chapter to move it. Right-click one, or click its ⋯, to rename or remove it.</p>`;
  if (book.outside && book.outside.length) h += `<h3 class="sect">Not in the book</h3>` +
    book.outside.map(n => `<div class="out"><span>${esc(n)}</span><button class="btn" data-add-book="${esc(n)}" title="Make this file the book's last chapter (asks first)">Put in Book</button></div>`).join("") +
    `<p class="hint">Files in this folder that Index.md doesn't list.</p>`;
  el.innerHTML = h;
  $("book-words").textContent = `Whole book: ${total.toLocaleString("en-US")} words`;
  if (focusedPath) { const again = [...el.querySelectorAll(".ch")].find(r => r.dataset.open === focusedPath); if (again) again.focus(); }
}
// The dot for unsaved changes (or ⚠ for a clash) beside each chapter; cheap enough to run as you type.
function refreshMarks() {
  for (const r of $("chapter-list").querySelectorAll(".ch[data-open]")) {
    const m = mark(r.dataset.open), el = r.querySelector(".mark");
    if (el.textContent !== m) { el.textContent = m; el.title = m === "•" ? "Unsaved changes" : m ? "Changed in another app" : ""; }
    // How many defects are still open in the chapter, or to-dos on the To Do tab, or how far through the
    // checklist it is on the Checklist tab, or the loose threads that name it, or what it has in Purgatory (the style sheet shows this only on those tabs).
    const tasks = shownTab() === "todo", todo = r.querySelector(".todo");
    let t, tip, n;
    if (shownTab() === "checklist") {
      const c = checklistOf(r.dataset.open), first = !!c && c.done === c.of;
      n = c ? 1 : 0; t = !c ? "" : first ? "✓" : `${c.done}/${c.of}`;
      tip = !c ? "" : first ? "First draft: every step done" : `${c.done} of ${c.of} steps done`;
      todo.classList.toggle("first", first);
    } else if (shownTab() === "search") {
      n = foundIn(r.dataset.open); t = n ? n.toLocaleString("en-US") : "";
      tip = n ? `Found ${t} ${n === 1 ? "time" : "times"} in this chapter` : "";
      todo.classList.remove("first");
    } else if (shownTab() === "threads") {
      n = openThreads(r.dataset.open); t = n ? String(n) : "";
      tip = n ? `${n} loose thread${n === 1 ? "" : "s"}` : "";
      todo.classList.remove("first");
    } else if (shownTab() === "purgatory") {
      n = sentFrom(r.dataset.open); t = n ? String(n) : "";
      tip = n ? `${n} passage${n === 1 ? "" : "s"} in Purgatory` : "";
      todo.classList.remove("first");
    } else if (shownTab() === "bible") {
      n = namedIn(r.dataset.open); t = n ? n.toLocaleString("en-US") : "";
      tip = n ? `Named ${t} ${n === 1 ? "time" : "times"} in this chapter` : "";
      todo.classList.remove("first");
    } else {
      n = tasks ? openTodos(r.dataset.open) : openDefects(r.dataset.open) - fixedDefects(r.dataset.open); t = n ? String(n) : "";
      tip = n ? `${n} ${tasks ? "to-do" : "open defect"}${n === 1 ? "" : "s"}` : "";
      todo.classList.remove("first");
    }
    // A class, not the style sheet's :empty: the Mac's web engine doesn't notice when that changes.
    if (todo.textContent !== t) { todo.textContent = t; todo.classList.toggle("some", !!n); }
    if (todo.title !== tip) todo.title = tip;
  }
}

// A chapter's menu: from its ⋯, a right-click, or the Menu key. Drawn by the page, so it's the same on every computer.
function chapterMenu(i, anchor) {
  const name = chapterNames()[i], last = chapterNames().length - 1, mine = book.chapters[i] === current;
  popMenu(anchor, [
    { label: "Move Up", key: mine ? key("mod+alt+up") : "", disabled: i === 0, run: () => moveChapter(i, i - 1) },
    { label: "Move Down", key: mine ? key("mod+alt+down") : "", disabled: i === last, run: () => moveChapter(i, i + 1) }, "-",
    { label: "Rename…", run: () => renameChapter(name) },
    { label: "New Chapter After This", run: () => newChapter(i) }, "-",
    { label: "Remove from Book", run: () => removeFromBook(name) },
    { label: `Move to ${TRASH}…`, run: () => trashChapter(name) },
  ]);
}

function listEvents() {
  const el = $("chapter-list");
  let dragged = false;
  el.addEventListener("click", e => {
    if (dragged) { dragged = false; return; }
    const more = e.target.closest("[data-more]");
    if (more) return chapterMenu(+more.dataset.more, more);
    const add = e.target.closest("[data-add-book]");
    if (add) return askAddToBook(add.dataset.addBook);
    const r = e.target.closest(".ch[data-open]");
    if (r) openChapter(r.dataset.open);
  });
  el.addEventListener("keydown", e => {
    const r = e.target.closest(".ch[data-open]");
    if (!r || e.target !== r) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openChapter(r.dataset.open); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? r.nextElementSibling : r.previousElementSibling;
      if (next && next.classList.contains("ch")) next.focus();
    }
    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); chapterMenu(+r.dataset.i, r); }
  });
  el.addEventListener("contextmenu", e => {
    const r = e.target.closest(".ch[data-i]");
    if (!r) return;
    e.preventDefault();
    chapterMenu(+r.dataset.i, { x: e.clientX, y: e.clientY });
  });
  // Drag a row to move its chapter. A press that doesn't travel is an ordinary click.
  el.addEventListener("pointerdown", e => {
    const r = e.target.closest(".ch[data-i]");
    if (!r || e.button !== 0 || e.target.closest("button") || moving) return;
    press = { from: +r.dataset.i, y: e.clientY, row: r, id: e.pointerId, rows: null, to: null };
  });
  el.addEventListener("pointermove", e => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.rows) {
      if (Math.abs(e.clientY - press.y) < 6) return;
      press.rows = [...el.querySelectorAll(".ch[data-i]")];
      press.row.classList.add("lift");
      try { press.row.setPointerCapture(press.id); } catch {}
    }
    const { rows } = press;
    let to = rows.length;
    for (let k = 0; k < rows.length; k++) { const b = rows[k].getBoundingClientRect(); if (e.clientY < b.top + b.height / 2) { to = k; break; } }
    press.to = to;
    rows.forEach((r, k) => { r.classList.toggle("drop-before", k === to); r.classList.toggle("drop-after", to === rows.length && k === rows.length - 1); });
  });
  window.addEventListener("pointerup", () => {
    if (!press) return;
    const { from, to, rows } = press;
    press = null;
    if (!rows) return;
    dragged = true; setTimeout(() => (dragged = false));
    if (to == null || to === from || to === from + 1) return renderChapterList();
    moveChapter(from, to > from ? to - 1 : to);
  });
  window.addEventListener("pointercancel", () => { if (press) { press = null; renderChapterList(); } });
}

// ---------- the Chapter table: every chapter's numbers, side by side ----------
function row(name, st, cls, link, i) {
  // An empty chapter (no words yet) has no grade, sentence length or rate: show a dash, not a made-up number.
  const empty = !st.words, dash = "–";
  const per = c => (1000 * c / Math.max(1, st.words)).toFixed(1);
  return `<tr class="${cls}"${i == null ? "" : ` data-i="${i}"`}><td class="grip"${i == null ? "" : ' title="Drag to move this chapter"'}>${i == null ? "" : "⠿"}</td><td class="num">${i == null ? "" : i + 1}</td>` +
    `<td>${link ? `<a href="#" data-open="${esc(link)}">${esc(name)}</a>` : esc(name)}</td>` +
    `<td>${st.words.toLocaleString("en-US")}</td><td>${empty ? dash : st.grade.toFixed(1)}</td>` +
    `<td>${empty ? dash : st.sentMean.toFixed(1)}</td><td>${st.sentSd == null ? "" : empty ? dash : "±" + st.sentSd.toFixed(1)}</td>` +
    st.counts.map(c => empty ? `<td>${dash}</td>` : `<td title="${c} in all, ${per(c)} per 1,000 words">${c} <small>(${per(c)})</small></td>`).join("") +
    `<td class="more">${i == null ? "" : `<button data-more="${i}" title="Move, rename or remove this chapter">⋯</button>`}</td></tr>`;
}

// Called whenever the chapters or their numbers change: redraws the chapter list, the counts
// on the Highlights tab, and the table itself if it is open.
function renderTable() {
  const el = $("table");
  api.notify("numbered", isNumbered());
  renderChapterList();
  renderCounts();
  refreshSearch();
  refreshBible();
  refreshThreads();
  refreshPurgatory();
  if (el.hidden || dragging) return;
  let h = `<div class="tools"><button data-act="new-chapter" title="Add a chapter after the one you're reading">+ New Chapter</button>` +
    `<label class="switch" title="Keep a number in front of every chapter's file name, matching its place in the book"><input type="checkbox" id="numbered"${isNumbered() ? " checked" : ""}><i></i> Number the file names</label>` +
    `<span class="hint">${esc(lastNote)} Drag ⠿ to move a chapter${isNumbered() ? "; the numbers update by themselves" : ""}.</span></div>`;
  h += "<table><tr><th class=\"grip\"></th><th class=\"num\">No.</th><th>Chapter</th><th>Words</th><th>Reading grade</th><th>Average sentence</th><th>Variety</th>" +
    groups.map(g => `<th>${esc(g.name)}</th>`).join("") + "<th></th></tr>";
  const tot = { words: 0, counts: groups.map(() => 0), gradeW: 0, sents: 0, sentWords: 0 };
  for (const [i, p] of book.chapters.entries()) {
    const d = docs.get(p);
    if (!d) continue;
    h += row(nameOf(p), d.stats, p === current ? "current" : "", p, i);
    tot.words += d.stats.words; tot.gradeW += d.stats.grade * d.stats.words;
    tot.sents += d.stats.sents; tot.sentWords += d.stats.sentMean * d.stats.sents;
    d.stats.counts.forEach((c, i) => (tot.counts[i] += c));
  }
  h += row("Whole book", { words: tot.words, grade: tot.gradeW / Math.max(1, tot.words), counts: tot.counts,
    sentMean: tot.sentWords / Math.max(1, tot.sents), sentSd: null }, "total");
  h += "</table>";
  h += `<p class="hint table-key">In the word-list columns, the first number is how many the chapter has and the small one in parentheses is that count per 1,000 words, so long and short chapters compare fairly. Reading grade is the approximate Flesch-Kincaid school grade.</p>`;
  if (book.outside && book.outside.length) h += `<div class="outside"><h3>Not in the book</h3>` +
    book.outside.map(n => `<div class="row"><span>${esc(n)}</span><button data-add-book="${esc(n)}">Put in Book</button></div>`).join("") +
    `<p class="hint">Files in this folder that Index.md doesn't list. Breakdown sheets and “00_” files never show here.</p></div>`;
  el.querySelector(".panel-body").innerHTML = h;
}

let statsTimer = null;
function scheduleStats() {
  clearTimeout(statsTimer);
  statsTimer = setTimeout(() => {
    statsTimer = null;
    const d = docs.get(current);
    if (!d) return;
    d.stats = statsFor(bodyOf(d));
    renderTable();
    showStatus();
    runAnalysis();
    refreshDefects();
  }, 350);
}
// Leaving a chapter before that short wait is over: bring its numbers up to date now.
function finishStats() {
  if (statsTimer === null) return;
  clearTimeout(statsTimer);
  statsTimer = null;
  const d = docs.get(current);
  if (d) d.stats = statsFor(bodyOf(d));
}

// ---------- status line ----------
const hasUnsaved = () => [...docs.values()].some(isDirty) || unsavedSheets().length > 0 || prepUnsaved() || themesUnsaved() || todoUnsaved() || threadsUnsaved() || purgatoryUnsaved() || checklistUnsaved() || bibleUnsaved() || unsavedTemplates().length > 0;
let statusExtra = "";
function showStatus(extra) {
  if (extra !== undefined) statusExtra = extra;
  const d = docs.get(current);
  if (!d) return;
  const unsaved = hasUnsaved(), stuck = unsaved && autosaving() && stuckNames().length ? unsavedNames().filter(n => stuckNames().includes(n)) : [];
  const dirty = autosaving() ? stuck.length > 0 : isDirty(d);
  const st = $("status");
  st.className = "status" + (dirty ? " dirty" : "");
  api.notify("unsaved", unsaved);
  api.notify("stuck", autosaving() ? stuck.length > 0 : unsaved);   // the dot in the window's close button
  st.textContent = `${d.stats.words.toLocaleString("en-US")} words · ` +
    (d.stats.words ? `Reading grade ${d.stats.grade.toFixed(1)} · ` : "") +
    (d.conflict ? "Changed in another app, see the top of the page" : !autosaving() ? (dirty ? "Unsaved changes" : statusExtra || "Saved")
      : stuck.length ? "Not saved: " + stuck.join(", ") : unsaved && !statusExtra ? "Saving…" : statusExtra || "Saved");
  refreshMarks();
  refreshDefectsMark();
  refreshTodoMark();
  refreshThreadsMark();
  refreshPurgatoryMark();
  refreshChecklistMark();
  refreshBibleMark();
}

// Something was changed: say so, and save it soon.
function edited() { showStatus(""); soon(); }

// ---------- opening a chapter ----------
async function openChapter(path) {
  if (!path) return;
  let d = docs.get(path) || await loadChapter(path);
  if (!d) return;
  finishStats();
  const old = docs.get(current);
  if (old && view) { old.state = view.state; old.notesState = notesView.state; old.scroll = pageScroll(); }
  if (!d.state) d.state = makeState(tidied(d.savedBody), {
    eol: d.parts.eol,
    onSave: () => save(),
    onChange: () => { d.touched = true; defectsTyped(); scheduleStats(); edited(); },
    onMove: defectsCursor,
    onFind: () => openSearch(), onNext: dir => stepSearch(dir), onMenu: showCard,
  });
  if (!d.notesState) d.notesState = makePlainState(d.savedNotes, {
    eol: d.parts.eol,
    onSave: () => save(),
    onChange: () => { edited(); showNotes(d); },
  });
  current = path;
  view.setState(d.state);
  notesView.setState(d.notesState);
  tidyChapter();   // a chapter opened before, and changed since by another app or with the switch off
  store.set("last:" + book.folder, path);
  setTitle(path);
  showNotes(d);
  renderTable();
  showStatus("");
  showBanner();
  resetFocus();
  runAnalysis();
  setPageScroll(d.scroll || 0);
  const here = $("chapter-list").querySelector(".ch.current");
  if (here) here.scrollIntoView({ block: "nearest" });
  // Every chapter has a breakdown sheet: made from the template if it's missing.
  if (sheetOpen() || questionsOpen()) await showSheet(path); else await ensureSheet(path);
  resetDefects();
  refreshDefects();
  refreshTodo();
  refreshChecklist();
  refreshMarks();
  soon(0);   // the chapter you came from is saved at once
}

// ---------- saving ----------
// Save a Copy As… (Mac app): the open chapter, frontmatter and [NOTES] included, to a file you pick.
// The chapter in the book stays where it is.
async function saveCopy() {
  const d = docs.get(current);
  if (!d) return;
  const r = await api.exportText(nameOf(current) + ".md", joinChapter(d.parts, bodyOf(d), notesOf(d)));
  if (r.status === 200) showStatus("Copy saved");
  else if (r.status !== 204) alert("Do Tell couldn't save the copy: " + (r.error || "unknown problem"));
}

// ---------- earlier versions ----------
// File ▸ Earlier Versions…: what Do Tell kept of this chapter, and of the book's other files, to look at or bring back.
async function versions() {
  if (!current || document.querySelector(".modal-wrap")) return;
  if (autosaving()) await save("leave");
  const d = docs.get(current), mine = file(current), sheet = sheetOf(current) + ".md", PREP = "pref:prep";
  const live = () => joinChapter(d.parts, bodyOf(d), notesOf(d));
  const picked = await showVersions({
    files: [mine, sheet, "Themes.md", "Wiki.md", "To Do.md", "Loose Threads.md", "Purgatory.md", "First Draft Checklist.md"].map(path => ({ label: nameOf(path).replace(/\.md$/, ""), path })).concat({ label: "Prep", path: PREP }),
    now: async path => path === mine ? live() : path === PREP ? prepView().state.sliceDoc() : (await api.read(path)).text || "",
  });
  if (!picked) return;
  const { path, text, label } = picked, undoes = path === mine || path === PREP;
  const say = () => showStatus(`Brought back the version from ${label}${undoes ? `. ${key("mod+Z")} undoes it` : ""}`);
  if (path === mine) {
    if (d.conflict) return showBanner();
    await api.keep(path, live());
    // An ordinary edit, so Undo takes it back. What Do Tell doesn't show (the block at the top of the file) stays as it is now.
    const parts = splitChapter(text);
    replaceText(d, tidied(parts.body)); replaceNotes(d, parts.notes);
    return say();
  }
  if (path === PREP) {
    const v = prepView();
    await api.keep(path, v.state.sliceDoc());
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
    return say();
  }
  // The other files: written the way another app would, and picked up the same way.
  const left = unsavedNames();
  if (left.length) return showStatus("Not brought back, because these have changes that aren't saved: " + left.join(", "));
  let ok = false;
  await inTurn(async () => {
    const r = await api.read(path);
    if (r.exists) await api.keep(path, r.text);
    const w = await api.write(path, text, r.exists ? r.hash : null);
    ok = w.status === 200;
    if (!ok) alert("Do Tell couldn't bring that version back: " + (w.error || "unknown problem"));
  });
  if (ok) { await watch(); say(); }
}

// ---------- Settings: who the author is ----------
// Typed once, on the first run or in Do Tell ▸ Settings…, and used by every book. Kept on this computer, never in a book's folder.
async function readPref(name) {
  const r = await api.prefRead(name);
  try { return (r.exists && JSON.parse(r.text)) || null; } catch { return null; }
}
async function keepPref(name, value) {
  const w = await api.prefWrite(name, JSON.stringify(value, null, 1));
  if (w.status !== 200) alert("Do Tell couldn't keep that: " + (w.error || "unknown problem"));
}
async function author() {
  const a = await readPref("author");
  if (a) return a;
  // The first version with printing kept the name and address in one box, with the title page.
  const old = ((await readPref("print")) || {}).contact;
  return old && old.trim() ? authorFrom(old) : null;
}
// why: "first" on the first run, "print" when printing needs the name, nothing from the menu. Resolves to the details, or null if put off.
async function settings(why) {
  if (document.querySelector(".modal-wrap")) return null;
  const now = (await author()) || {};
  const a = await showDialog({
    title: why === "first" ? "Welcome to Do Tell" : "Settings",
    text: why === "first" ? "Who is the author? This goes on the title page when you print a manuscript. You can change it any time in Do Tell ▸ Settings…"
      : "The author, as shown on the title page of a printed manuscript. Kept on this Mac and used for all your books.",
    fields: [
      { name: "name", label: "Author’s name", value: now.name },
      { name: "address", label: "Address", rows: 3, value: now.address },
      { name: "phone", label: "Phone", value: now.phone },
      { name: "email", label: "Email", value: now.email },
    ], cancel: why === "first" ? "Not Now" : "Cancel", buttons: [{ label: why === "print" ? "Continue" : "Save", value: "ok", kind: "primary" }] });
  if (a.button !== "ok") { if (why === "first") await keepPref("author", now); return null; }   // put off: not asked again at the next start
  const next = Object.fromEntries(Object.entries(a.fields).map(([k, v]) => [k, v.trim()]));
  await keepPref("author", next);
  return next;
}
async function firstRun() { if (!(await readPref("author"))) await settings("first"); }

// ---------- printing (Mac app) ----------
// File ▸ Print Manuscript… and Print This Chapter…: in manuscript format, with the edits you haven't saved yet.
// The author comes from Settings. This book's title and header are asked once, then remembered on this computer.
async function titlePage(ask, who) {
  const kept = (await readPref("print")) || {}, mine = (kept.books || {})[book.folder];
  if (mine && !ask) return mine;
  const name = (who && who.name) || "";
  const a = await showDialog({ title: "Title Page and Header", text: `For printing “${book.title}”. Your name and address come from Do Tell ▸ Settings…`,
    fields: [
      { name: "titles", label: "Title", hint: "One line for each", rows: 2, value: mine ? mine.titles : book.title + (name ? "\nA Novel by " + name : "") },
      { name: "header", label: "Top of every page", hint: "Usually Surname / Short Title. The page number is added after it.",
        value: mine ? mine.header : name ? `${surname(name)} / ${book.title}` : "" },
    ], buttons: [{ label: ask ? "Save" : "Continue", value: "ok", kind: "primary" }] });
  if (a.button !== "ok") return null;
  const own = { titles: a.fields.titles, header: a.fields.header.trim().replace(/\s*\/$/, "") };
  await keepPref("print", { books: { ...kept.books, [book.folder]: own } });
  return own;
}
async function printDetails() {
  let who = await author();
  if (!who || !who.name) who = await settings("print");
  else if (!(await readPref("author"))) await keepPref("author", who);   // from the older place, before that one is rewritten
  const page = who && await titlePage(false, who);
  return page && { ...page, contact: contactOf(who) };
}
async function editTitlePage() {
  if (document.querySelector(".modal-wrap")) return;
  const who = await author();
  if (who && !(await readPref("author"))) await keepPref("author", who);
  await titlePage(true, who);
}
let printing = false;
async function printOut(what, extra = {}) {   // what: "book", or "chapter" for the one that's open
  if (printing || !current || document.querySelector(".modal-wrap")) return;
  printing = true;
  try {
    const page = await printDetails();
    if (!page) return;
    const chapters = book.chapters.filter(p => docs.has(p));
    let parts;
    if (what === "chapter") parts = oneChapter(bodyOf(docs.get(current)), book.chapters.indexOf(current) + 1);
    else {
      // The opening quote: the "00_" files, in Index.md's order (or by name).
      const idx = book.indexPath ? await api.read(book.indexPath) : null;
      const names = (idx && idx.exists ? parseIndex(idx.text).scenes : (await api.list(book.sceneDir)).files.sort()).filter(n => n.startsWith("00_"));
      const front = (await Promise.all(names.map(n => api.read(file((book.sceneDir ? book.sceneDir + "/" : "") + n))))).filter(r => r.exists).map(r => r.text);
      parts = wholeBook({ front, chapters: chapters.map(p => bodyOf(docs.get(p))), page });
    }
    const r = await api.print({ parts, header: page.header, font: flag("courier") ? "Courier New" : "Times New Roman",
      whole: what !== "chapter", title: what === "chapter" ? titleOf(nameOf(current)) : book.title, ...extra });
    if (r.status !== 200 && r.status !== 204) alert("Do Tell couldn't print: " + (r.error || "unknown problem"));
    return r;
  } finally { printing = false; }
}
const unsavedNames = () => [...docs.values()].filter(isDirty).map(d => nameOf(d.path)).concat(unsavedSheets().map(s => nameOf(s.path).replace(/\.md$/, "")), prepUnsaved() ? ["Prep"] : [], themesUnsaved() ? ["Themes"] : [], todoUnsaved() ? ["To Do"] : [], threadsUnsaved() ? ["Loose Threads"] : [], purgatoryUnsaved() ? ["Purgatory"] : [], checklistUnsaved() ? ["1st Draft"] : [], bibleUnsaved() ? ["Wiki"] : [], unsavedTemplates());

// The Prep notes, the book's themes, the To Do list, the loose threads, Purgatory, the checklist's ticks and the wiki. Resolves to true if any was saved.
async function saveExtras(typing) { const a = await savePrep(), b = await saveTodo(typing), c = await saveChecklist(), d = await saveThemes(), e = await saveBible(), f = await saveThreads(typing), g = await savePurgatory(); return a || b || c || d || e || f || g; }

// A save takes in everything with unsaved changes: every chapter and its notes, the breakdown sheets, and the lists above.
// Saves run one at a time, so pressing ⌘S twice, or quitting straight after it, never trips over a save under way.
// There are three ways to save:
//   "auto": by itself, a moment after a change (autosave.js). You may be in the middle of a word, so nothing you're typing in is touched.
//   "leave": quitting, closing or changing books. Everything is finished off, and still nothing is asked.
//   "now": ⌘S. The same, and it also asks about a file that another app has changed.
const HOW = ["auto", "leave", "now"];
let saving = Promise.resolve(), waiting = null, how = 0;   // the last save asked for; one that hasn't started yet, and which way it goes
function inTurn(work) {
  const run = saving.then(async () => {
    while (busy) await new Promise(r => setTimeout(r, 30));   // chapters are being moved or renamed: wait for that
    busy = true;
    await watcherDone();
    try { return await work(); }
    finally { busy = false; }
  }).catch(e => {
    console.error(e);
    alert("Do Tell couldn't reach the helper to save. Is the Do Tell window (python3 tell.py) still running?\nYour text is still here, unsaved.");
    showStatus("Not saved");
  });
  saving = run;
  return run;
}
function save(way = "now") {
  how = Math.max(how, HOW.indexOf(way));
  if (!waiting) waiting = inTurn(() => {
    const w = HOW[how];
    waiting = null; how = 0;
    if (w === "now") return saveEverything(w);
    return quietly(() => saveEverything(w).catch(e => {
      console.error(e);
      couldNot("Do Tell couldn't save. Your text is still here, unsaved.");
      setStuck(unsavedNames());
      showStatus();
    }), w === "auto");
  });
  return waiting;
}
// Resolves once any save under way has finished (or after a few seconds, so quitting can't get stuck on one).
const settled = () => Promise.race([saving, new Promise(r => setTimeout(r, 5000))]);
// Before quitting, closing or opening another book: saves what's left, and resolves to the names of anything that couldn't be.
async function finish() {
  if (autosaving()) await Promise.race([save("leave"), new Promise(r => setTimeout(r, 5000))]); else await settled();
  return unsavedNames();
}

const refreshPanelMarks = () => { refreshHeaders(); refreshPrep(); refreshThemes(); };   // the others are redrawn with the status bar

async function saveEverything(way) {
  const auto = way === "auto";
  const before = unsavedNames().length;
  const open = docs.get(current);
  for (const d of [...docs.values()].sort((a, b) => (b === open) - (a === open))) {
    const had = d.touched || isDirty(d) || (d === open && !auto);
    await saveChapter(d, way);
    if (!had || d.conflict || isDirty(d)) continue;
    // Fixed defects leave the list with this save, but not ones in the paragraph you're still typing in.
    const typing = auto && d.path === current;
    settleDefects(d.path, bodyOf(d), typing);
    if (!typing) d.touched = false;
  }
  const sheetsSaved = unsavedSheets().length > 0 && await saveSheets();
  const extrasSaved = await saveExtras(auto);
  await saveTemplates();
  // Say so if anything couldn't be saved, since it may not be on screen.
  const left = unsavedNames(), changed = before > left.length || sheetsSaved || extrasSaved;
  if (way !== "now") {
    // Typed again meanwhile isn't a failure: that's saved in a moment. Only a clash or an error is.
    const missed = takeFailed();
    setStuck(left.filter(n => missed.has(n)));
    if (changed && /^(Saved|Not saved|$)/.test(statusExtra)) showStatus("Saved " + clock()); else showStatus();
    refreshPanelMarks();
    return;
  }
  takeFailed();
  setStuck(left);
  refreshPanelMarks();
  showStatus(left.length ? "Not saved: " + left.join(", ") : before || changed ? "Saved " + clock() : "Saved (nothing changed)");
}

// Saves one chapter if it has changed, never over a newer version on disk.
async function saveChapter(d, way = "now") {
  if (d.conflict) { failed(nameOf(d.path)); if (d.path === current) showBanner(); return; }
  const typing = way === "auto" && d.path === current && document.activeElement === view.contentDOM;
  // Also when only the [NOTES] line has to be put right (see splitChapter): that isn't shown as unsaved either.
  if (!bodyDirty(d) && !notesDirty(d) && (typing || !d.marker) && joinChapter(d.parts, d.savedBody, d.savedNotes) === d.raw) return;
  if (!typing) addBlanks(d);
  const body = bodyOf(d), notes = notesOf(d);
  const text = joinChapter(d.parts, body, notes);
  const r = text === d.raw ? { status: 200, hash: d.hash } : await api.write(file(d.path), text, d.hash);
  if (r.status === 200) {
    // A [NOTES] marker put in the chapter's own text: what follows it is the notes, and goes to their own box. That waits while
    // you're typing in the chapter. The file is right already.
    const marker = !!splitChapter(body).notesHead;
    Object.assign(d, { raw: text, hash: r.hash, savedBody: body, savedNotes: notes, marker });
    if (marker && (typing || bodyOf(d) !== body || notesOf(d) !== notes)) { if (!typing) soon(); return; }
    // Split again: a chapter that just got its first notes now has a [NOTES] heading.
    d.parts = splitChapter(text);
    if (marker) { takeDisk(d, text, r.hash); d.marker = false; }
  } else if (r.status === 409) {
    // By itself: another app has just changed the file. The look for changes (watch) comes in a moment and sorts it out.
    if (way === "now" && isDirty(d)) await enterConflict(d);   // with nothing of yours in it, the newer version is simply loaded (see watch)
  } else {
    couldNot("Do Tell couldn't save “" + nameOf(d.path) + "”: " + (r.error || "unknown problem") + "\nYour text is still here, unsaved.", nameOf(d.path));
  }
}

// ---------- changes made in other apps ----------
async function enterConflict(d) {
  const r = await api.read(file(d.path));
  d.conflict = r.exists ? { raw: r.text, hash: r.hash } : { raw: "", hash: null, gone: true };
  if (d.path === current) { showBanner(); showStatus(); } else refreshMarks();
}

// Replace the editor text with what's on disk. Done as an ordinary edit, so ⌘Z can bring your words back.
function replaceText(d, body) {
  // Only the part that actually differs is replaced, so your cursor and scroll stay put.
  const st = stateOf(d);
  if (!st) return;
  const old = st.doc.toString();
  let a = 0;
  while (a < old.length && a < body.length && old[a] === body[a]) a++;
  let b = 0;
  while (b < old.length - a && b < body.length - a && old[old.length - 1 - b] === body[body.length - 1 - b]) b++;
  const changes = { from: a, to: old.length - b, insert: body.slice(a, body.length - b) };
  if (d.path === current && view) { view.dispatch({ changes }); d.state = view.state; refreshDefects(true); }
  else d.state = st.update({ changes }).state;
}

// The same for the notes box.
function replaceNotes(d, notes) {
  const st = notesStateOf(d);
  if (!st) return;
  const old = st.doc.toString();
  if (old === notes) return;
  const changes = { from: 0, to: old.length, insert: notes };
  if (d.path === current && notesView) { notesView.dispatch({ changes }); d.notesState = notesView.state; }
  else d.notesState = st.update({ changes }).state;
}

function takeDisk(d, raw, hash) {   // when it's another app's version, the caller sets d.base too
  const parts = splitChapter(raw);
  Object.assign(d, { raw, hash, parts, savedBody: parts.body, savedNotes: parts.notes, conflict: null });
  replaceText(d, d.path === current ? tidied(parts.body) : parts.body);
  replaceNotes(d, parts.notes);
  d.stats = statsFor(parts.body);
  showNotes(d);
}

// The notes box is always there, so notes can be added to any chapter. A chapter with no
// notes gets a [NOTES] section in its file only once something is typed in the box.
function showNotes(d) {
  if (d.path !== current) return;
  $("notes").classList.toggle("empty", !d.parts.notesHead && !notesOf(d).trim());
}

function showBanner() {
  const b = $("banner");
  const d = docs.get(current);
  if (!d || !d.conflict) { b.hidden = true; b.innerHTML = ""; return; }
  const gone = d.conflict.gone, lost = d.conflict.lost;
  b.hidden = false;
  b.innerHTML = `<div class="inner"><strong>“${esc(nameOf(d.path))}” was ${gone ? "deleted or renamed" : "changed"} in another app</strong>${lost ? ", and its version is missing changes you made here. Yours are still on this page." : " while you were changing it here. Nothing has been saved over it."} Which version do you want?<br>` +
    `<button id="keep-mine">Keep my version (save it now)</button>` +
    (gone ? "" : `<button id="take-theirs">Use the other version (${key("mod+Z")} gets mine back)</button><button id="show-theirs">Show the other version</button>`) +
    `<pre id="theirs" hidden></pre></div>`;
  $("keep-mine").onclick = () => keepMine(d);
  if (!gone) {
    $("take-theirs").onclick = () => { api.keep(file(d.path), joinChapter(d.parts, bodyOf(d), notesOf(d))); d.base = d.conflict.raw; takeDisk(d, d.conflict.raw, d.conflict.hash); showBanner(); renderTable(); showStatus("Using the version from the other app"); };
    $("show-theirs").onclick = () => {
      const pre = $("theirs");
      pre.hidden = !pre.hidden;
      const p = splitChapter(d.conflict.raw);
      pre.textContent = p.body.trim() + (p.notesHead ? "\n\n[NOTES]\n\n" + p.notes.trim() : "");
    };
  }
}

async function keepMine(d) {
  // Keep my chapter and my notes, but take the frontmatter from the newer file, since Do Tell doesn't show it.
  const r = await api.read(file(d.path));
  if (r.exists) { d.parts = splitChapter(r.text); await api.keep(file(d.path), r.text); }
  d.hash = r.exists ? r.hash : null;
  d.conflict = null;
  d.raw = null;
  d.savedBody = null; // force a save
  d.savedNotes = null;
  showBanner();
  showNotes(d);
  await inTurn(() => saveChapter(d));
  if (!isDirty(d)) d.base = d.raw;
  showStatus(isDirty(d) ? "Not saved" : "Saved " + clock());
}

async function reloadPatterns(focus) {
  const problems = await loadPatterns();
  for (const d of docs.values()) d.stats = statsFor(bodyOf(d));
  buildToggles();
  if (view) view.dispatch({ effects: refresh.of(null) });
  renderTable();
  renderLists(focus);
  runAnalysis();
  $("note").textContent = problems.join(" ");
}

// Change the word lists. `op` gets the lists as saved and returns {groups, changed, note}.
async function editLists(op, { focus } = {}) {
  const cur = await api.prefRead(LISTS);
  const r = op((cur.exists && L.parseStore(cur.text)) || book.lists);
  if (!r.changed) { if (r.note) showStatus(r.note); renderLists(focus); return false; }
  const w = await api.prefWrite(LISTS, L.toStore(r.groups));
  if (w.status !== 200) { alert("Do Tell couldn't save the word lists: " + (w.error || "unknown problem")); renderLists(focus); return false; }
  book.listsFrom = null;
  await reloadPatterns(focus);
  setNote({ usedIndex: !!book.indexPath });
  showStatus("Word lists saved " + clock());
  return true;
}

// Export…: a copy of the lists in the old Review Patterns.md layout, for keeping or sharing.
async function exportLists() {
  const text = L.toMarkdown(book.lists);
  if (api.native) {
    const r = await api.exportText("Review Patterns.md", text);
    if (r.status === 200) showStatus("Exported the word lists " + clock());
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    a.download = "Review Patterns.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}

// ⇧⌘M (Ctrl+Shift+M): add the selected text (or the word at the cursor) to "Words to avoid".
function addMyWord(word) {
  if (!word && view) {
    const sel = view.state.selection.main;
    const range = sel.empty ? view.state.wordAt(sel.head) : sel;
    word = range ? view.state.sliceDoc(range.from, range.to) : "";
  }
  word = (word || "").replace(/[*_“”"]/g, "").trim();
  if (!word) { showStatus(`Select a word or phrase first, then press ${key("mod+shift+M")}`); return; }
  if (word.length > 60) { showStatus("That selection is too long for a word list"); return; }
  editLists(x => L.addWord(x, L.MY_WORDS, word)).then(saved => { if (saved) showStatus(`Added “${word}” to ${L.MY_WORDS}`); });
}

// Grammar marks (grammar.js): drawn in the chapter only, not in the breakdown sheets or notes.
function redrawGrammar() { if (view) view.dispatch({ effects: grammarRefresh.of(null) }); }
async function restoreIgnoredGrammar() {
  const { kinds, places } = hiddenGrammar(), n = (c, one, many) => c + " " + (c === 1 ? one : many);
  if (!kinds && !places) { await showDialog({ title: "Nothing is being ignored", text: "The grammar check is already marking everything it finds." }); return; }
  const what = [places && n(places, "ignored place", "ignored places"), kinds && n(kinds, "kind of mistake you turned off", "kinds of mistake you turned off")].filter(Boolean).join(" and ");
  const r = await showDialog({ title: "Mark Ignored Grammar Again?", text: `This brings back ${what}.`, buttons: [{ label: "Mark Again", value: "ok", kind: "primary" }] });
  if (r.button) await restoreGrammar();
}

// The book's own dictionary (Book Dictionary.md): words the spell check accepts in this book only.
function redrawSpelling() {
  setGrammarWords(acceptedWords());
  // A change made in another app shows in the Word lists at once, unless you're typing in them.
  if (over === "lists" && !(document.activeElement?.matches("input") && $("lists").contains(document.activeElement))) renderLists();
  for (const v of [view, notesView, sheetView(), questionsView(), prepView(), themesView(), bibleView()]) if (v) v.dispatch({ effects: spellRefresh.of(null) });
}
async function addToDictionary(word) {
  const r = await addBookWord(word);
  if (r.status === 200) showStatus(`Added “${baseOf(word)}” to this book's dictionary`);
  else alert(`Do Tell couldn't save “${DICTIONARY}”: ${r.error || "unknown problem"}`);
}
// Edit ▸ Spelling ▸ This Book's Dictionary…: the Word lists panel, at the dictionary.
function editDictionary() {
  if (over !== "lists") setOver("lists");
  const d = $("dict");
  if (d) { d.scrollIntoView({ block: "start" }); d.querySelector("input[data-add-dict]").focus(); }
}
const dictionaryProblem = r => alert(`Do Tell couldn't save “${DICTIONARY}”: ${r.error || "unknown problem"}`);
async function addDictionaryWords(typed) {
  const r = await importBookWords(typed);
  if (r.status !== 200) return dictionaryProblem(r);
  renderLists("dict:");
  if (r.added.length || r.already) showStatus(r.added.length ? `Added ${r.added.length === 1 ? "“" + r.added[0] + "”" : r.added.length + " words"} to this book's dictionary` : "Already in this book's dictionary");
}
async function removeDictionaryWord(word) {
  const r = await removeBookWord(word);
  if (r.status !== 200) return dictionaryProblem(r);
  renderLists();
  showStatus(`Took “${word}” out of this book's dictionary`);
}
// Export…: a copy for another book (a sequel) to import.
async function exportDictionary() {
  const text = exportedBookWords(), name = `${book.title} - Book Dictionary.md`;
  if (!api.native) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  const r = await api.exportText(name, text);
  if (r.status === 200) showStatus("Exported this book's dictionary " + clock());
  else if (r.status !== 204) alert("Do Tell couldn't save the copy: " + (r.error || "unknown problem"));
}
// Import…: adds the words from another book's dictionary (or any list of words) to this one's. Nothing is taken out.
async function importDictionary() {
  const f = await api.importText();
  if (f.status === 204) return;
  if (f.status !== 200) return alert("Do Tell couldn't read that file: " + (f.error || "unknown problem"));
  const r = await importBookWords(f.text);
  if (r.status !== 200) return dictionaryProblem(r);
  renderLists();
  const n = (c, one) => c + " " + (c === 1 ? one : one + "s");
  showStatus(!r.added.length && !r.already ? `No words found in “${f.name}”`
    : `Imported from “${f.name}”: ${n(r.added.length, "new word")}` + (r.already ? `, ${r.already} already here` : ""));
}

async function watch() {
  if (busy || watching) return;
  watching = true;
  try {
    const paths = book.chapters.map(file);
    if (book.indexPath) paths.push(book.indexPath);
    const { hashes } = await api.hashes(paths);
    if (busy) return;

    // Chapter order or the files in the folder changed (in Obsidian, Finder…).
    let listChanged = book.indexPath && hashes[book.indexPath] !== book.indexHash;
    const root = (await api.list("")).files.slice().sort().join("\n");
    if (root !== book.fileList) listChanged = true;
    if (listChanged && !busy) {
      const was = chapterNames();
      await refreshBook();
      threadsFollow(was, chapterNames(), n => chapterNames().includes(n) ? n : undefined);
    }

    // Chapters changed on disk.
    for (const p of book.chapters) {
      const d = docs.get(p);
      const h = hashes[file(p)];
      if (!d || h === undefined || h === d.hash) continue;
      if (d.conflict && d.conflict.hash === h) continue;
      if (h === null) { if (isDirty(d) || p === current) await enterConflict(d); continue; }
      const r = await api.read(file(p));
      if (!r.exists || busy) continue;
      const parts = splitChapter(r.text);
      // Your changes are already in the file, so nothing need be unsaved, but the other app has put older text back over them: ask.
      if (losesEdits(d.base, joinChapter(d.parts, d.savedBody ?? "", d.savedNotes ?? ""), r.text)) {
        api.keep(file(p), d.raw);
        Object.assign(d, { savedBody: parts.body, savedNotes: parts.notes, conflict: { raw: r.text, hash: r.hash, lost: true } });
        if (p === current) { showBanner(); showStatus(); } else refreshMarks();
        continue;
      }
      if (bodyEdited(d) || notesDirty(d)) {
        const bodyNew = parts.body !== d.savedBody, notesNew = parts.notes !== d.savedNotes;
        if ((bodyNew && bodyEdited(d)) || (notesNew && notesDirty(d))) { await enterConflict(d); continue; }
        // The other app changed only parts you haven't touched here (the frontmatter, or the chapter
        // while you edit the notes, or the other way round): take those, keep your unsaved edits.
        Object.assign(d, { raw: r.text, hash: r.hash, parts, base: r.text });
        if (bodyNew) { d.savedBody = parts.body; replaceText(d, p === current ? tidied(parts.body) : parts.body); d.stats = statsFor(parts.body); }
        if (notesNew) { d.savedNotes = parts.notes; replaceNotes(d, parts.notes); }
        showNotes(d);
        if (p === current) showStatus(); else refreshMarks();
        renderTable();
        soon();
        continue;
      }
      api.keep(file(p), d.raw);
      d.base = r.text;
      takeDisk(d, r.text, r.hash);
      if (p === current) showStatus("Reloaded " + clock() + ", changed in another app");
      renderTable();
    }
    if (!busy) await watchSheets();
    if (!busy) await watchTodo();
    if (!busy) await watchThreads();
    if (!busy) await watchPurgatory();
    if (!busy) await watchChecklist();
    if (!busy) await watchThemes();
    if (!busy) await watchBible();
    await watchBookWords();
  } catch (e) {
    showStatus("Can't reach the Do Tell helper. Is it still running?");
  } finally { watching = false; }
}

// ---------- managing chapters (Chapter table) ----------
// Index.md keeps the order. Every change: rename files if needed (all or nothing),
// then rewrite only the scenes list of Index.md, then reload the list.
const dirPrefix = () => (book.sceneDir ? book.sceneDir + "/" : "");
const chapterNames = () => book.chapters.map(nameOf);
const numberKey = () => "numbered:" + book.folder;
function isNumbered() {
  const s = store.get(numberKey());
  return s === null ? looksNumbered(chapterNames()) : s === "1";
}
const folderFiles = async () => (await api.list(book.sceneDir || "")).files;

async function applyChapters(order, { label, renameTo = new Map(), numberedNow = isNumbered(), unignoreNames = [], ignoreNames = [] } = {}) {
  if (moving) return false;
  moving = true;
  while (busy) await new Promise(r => setTimeout(r, 15));   // a save is under way: a moment
  busy = true;
  await watcherDone();
  try {
    const before = chapterNames();
    let names = order.map(n => renameTo.get(n) || n);
    if (numberedNow) names = numbered(names);
    const files = await folderFiles();
    const { pairs, problem } = renamesFor(order, names, files);
    if (problem) { await showDialog({ title: "Do Tell can't do that", text: `Renaming would go wrong: ${problem}. Nothing was changed.`, buttons: [{ label: "OK", value: "ok", kind: "primary" }] }); return false; }
    const md = n => dirPrefix() + n + ".md";
    if (pairs.length) {
      const r = await api.rename(pairs.map(([a, b]) => [md(a), md(b)]));
      if (r.status !== 200) { alert("Do Tell couldn't rename the chapter files: " + (r.error || "unknown problem") + "\nNothing was changed."); return false; }
      sheetsRenamed(pairs.map(([a, b]) => [md(a), md(b)]));
    }
    // Index.md: only its scenes list changes. If another app saved it a moment ago, redo the change on the newer text.
    const old = new Set(before);
    const indexPath = book.indexPath || "Index.md";
    let wrote = false;
    for (let attempt = 0; attempt < 3 && !wrote; attempt++) {
      const cur = await api.read(indexPath);
      let text = cur.exists && parseIndex(cur.text) ? setScenes(cur.text, names, n => old.has(n)) : newIndex(book.title || book.name, names);
      for (const n of unignoreNames) text = unignore(text, n);
      for (const n of ignoreNames) text = ignore(text, n);
      const w = await api.write(indexPath, text, cur.exists ? cur.hash : null);
      if (w.status === 200) wrote = true;
      else if (w.status !== 409) break;
    }
    if (!wrote) {
      if (pairs.length) { await api.rename(pairs.map(([a, b]) => [md(b), md(a)])); sheetsRenamed(pairs.map(([a, b]) => [md(b), md(a)])); }
      alert("Do Tell couldn't update " + indexPath + ", so it put everything back as it was.");
      return false;
    }
    await todoRenamed(order, names);
    threadsFollow(before, names, n => names[order.indexOf(n)]);
    purgatoryFollow(n => names[order.indexOf(n)]);
    await checklistRenamed(order, names);
    await bibleRenamed(order, names);
    // Open chapters follow their files to the new names.
    const moved = new Map(pairs.filter(([a]) => old.has(a) || order.includes(a)).map(([a, b]) => [dirPrefix() + a, dirPrefix() + b]));
    for (const [a, b] of moved) {
      const d = docs.get(a);
      if (!d) continue;
      docs.delete(a); d.path = b; docs.set(b, d);
      if (current === a) { current = b; store.set("last:" + book.folder, b); }
    }
    store.set(numberKey(), numberedNow ? "1" : "0");
    await refreshBook();
    showStatus(label ? label + " " + clock() : "");
    return true;
  } finally {
    busy = moving = false;
  }
}

// Reload the chapter list after a change, keeping open chapters and unsaved edits.
async function refreshBook() {
  const list = await loadChapterList();
  for (const p of book.chapters) if (!docs.has(p)) await loadChapter(p);
  for (const [p, d] of docs) if (!book.chapters.includes(p) && !isDirty(d)) docs.delete(p);
  await findOutside();
  setNote(list);
  const cur = docs.get(current);
  if (!book.chapters.includes(current)) {
    // The chapter you're in went away (renamed or deleted elsewhere). With unsaved edits, stay and ask; otherwise move on.
    if (cur && (isDirty(cur) || cur.conflict)) { if (!cur.conflict) await enterConflict(cur); }
    else await openChapter(book.chapters[0]);
  } else setTitle(current);
  renderTable();
  await syncHeadings(book.chapters);
  refreshTodo();
  refreshChecklist();
}

// Files beside the chapters that aren't in the book (breakdown sheets never count).
async function findOutside() {
  const names = notInBook(await folderFiles(), chapterNames());
  const out = [];
  for (const n of names) {
    const r = await api.read(dirPrefix() + n + ".md");
    if (r.exists && !isSheetText(r.text)) out.push(n);
  }
  book.outside = out;
}

const nothingUnsaved = async (names, doing) => {
  if (autosaving()) await save("leave");
  const dirty = names.filter(n => { const d = docs.get(dirPrefix() + n); return d && (isDirty(d) || d.conflict); });
  if (!dirty.length) return true;
  await showDialog({ title: `Save “${dirty[0]}” first`, text: `It has changes that aren't saved. Save them (${key("mod+S")}) or undo them, then ${doing} again.`, buttons: [{ label: "OK", value: "ok", kind: "primary" }] });
  return false;
};

function moveChapter(from, to) {
  const order = chapterNames();
  if (from === to || from < 0 || from >= order.length) return;
  const [n] = order.splice(from, 1);
  order.splice(Math.max(0, Math.min(to, order.length)), 0, n);
  return applyChapters(order, { label: `Moved “${titleOf(n)}”.` });
}

async function newChapter(after) {
  const r = await showDialog({ title: "New chapter", text: isNumbered() ? "Its number is added for you." : "This becomes the file name.",
    input: { placeholder: "Chapter name" }, buttons: [{ label: "Create", value: "ok", kind: "primary" }] });
  const title = r.button && r.input.replace(/[\\/:]/g, "-").replace(/\.md$/i, "").trim();
  if (!title) return;
  const order = chapterNames();
  const pos = after == null ? order.length : after + 1;
  const draft = order.slice(); draft.splice(pos, 0, title);
  const name = isNumbered() ? numbered(draft)[pos] : title;
  const files = await folderFiles();
  if (files.includes(name)) { await showDialog({ title: `“${name}” already exists`, text: "Pick another name.", buttons: [{ label: "OK", value: "ok", kind: "primary" }] }); return; }
  const w = await api.write(dirPrefix() + name + ".md", "", null);
  if (w.status !== 200) { alert("Do Tell couldn't create the chapter: " + (w.error || "unknown problem")); return; }
  order.splice(pos, 0, name);
  if (await applyChapters(order, { label: `Added “${title}”.` })) {
    if (docs.has(dirPrefix() + name)) openChapter(dirPrefix() + name);
  }
}

// The button under Not in the book. It asks first: one stray click there once put a set-aside draft in a novel.
async function askAddToBook(name) {
  const r = await showDialog({ title: `Put “${name}” in the book as chapter ${chapterNames().length + 1}?`,
    text: "It goes at the end" + (isNumbered() ? ", and its file name gets a number" : "") + ". To take it out again, choose Remove from Book from its ⋯.",
    buttons: [{ label: "Put in Book", value: "ok", kind: "primary" }] });
  if (r.button === "ok") return addToBook(name);
}

function addToBook(name) {
  return applyChapters([...chapterNames(), name], { label: `Added “${titleOf(name)}”.`, unignoreNames: [name] });
}

async function removeFromBook(name) {
  if (!(await nothingUnsaved([name], "remove it"))) return;
  const label = `Removed “${titleOf(name)}” from the book; the file is still in the folder.`;
  if (!(await applyChapters(chapterNames().filter(n => n !== name), { label, ignoreNames: [name] }))) return;
  // Its breakdown sheet goes too, but only while nothing has been written in it.
  if (!(await isBlankSheet(dirPrefix() + name))) return true;
  const t = await api.trash(dirPrefix() + sheetOf(name) + ".md");
  if (t.status === 200) showStatus(`${label} Its blank breakdown sheet went to the ${TRASH}.`);
  return true;
}

async function trashChapter(name) {
  if (!(await nothingUnsaved([name], `move it to the ${TRASH}`))) return;
  const files = await folderFiles(), sheet = sheetOf(name), hasSheet = files.includes(sheet);
  const r = await showDialog({ title: `Move “${name}” to the ${TRASH}?`,
    text: "It comes out of the book" + (isNumbered() ? ", and the chapters after it are renumbered" : "") + `. You can put it back from the ${TRASH}${isMac ? " in Finder" : ""}.`,
    check: hasSheet ? { label: `Also move its breakdown sheet, “${sheet}.md”, to the ${TRASH}`, checked: false } : null,
    buttons: [{ label: `Move to ${TRASH}`, value: "trash", kind: "danger" }] });
  if (r.button !== "trash") return;
  const t = await api.trash(dirPrefix() + name + ".md");
  if (t.status !== 200) { alert(`Do Tell couldn't move it to the ${TRASH}: ` + (t.error || "unknown problem")); return; }
  if (hasSheet && r.check) await api.trash(dirPrefix() + sheet + ".md");
  docs.delete(dirPrefix() + name);
  await applyChapters(chapterNames().filter(n => n !== name), { label: `Moved “${titleOf(name)}” to the ${TRASH}${hasSheet && r.check ? ", with its breakdown sheet" : ""}.` });
}

async function renameChapter(name) {
  const r = await showDialog({ title: `Rename “${name}”`, text: isNumbered() ? "Its number stays as it is." : null,
    input: { value: titleOf(name) }, buttons: [{ label: "Rename", value: "ok", kind: "primary" }] });
  const title = r.button && r.input.replace(/[\\/:]/g, "-").replace(/\.md$/i, "").trim();
  if (!title || title === titleOf(name)) return;
  return applyChapters(chapterNames(), { label: `Renamed “${titleOf(name)}” to “${title}”.`, renameTo: new Map([[name, title]]) });
}

async function setNumbering(on) {
  const order = chapterNames(), to = on ? numbered(order) : unnumbered(order);
  const pairs = order.map((n, i) => [n, to[i]]).filter(([a, b]) => a !== b);
  if (pairs.length) {
    const shown = pairs.slice(0, 8).map(([a, b]) => `${esc(a)} → <b>${esc(b)}</b>`);
    if (pairs.length > 8) shown.push(`<span class="mut">…and ${pairs.length - 8} more</span>`);
    const r = await showDialog({ title: on ? `Number ${pairs.length} chapter files?` : `Take the numbers off ${pairs.length} chapter files?`,
      text: "Do Tell renames these files and their breakdown sheets, and updates Index.md to match.",
      list: shown, buttons: [{ label: `Rename ${pairs.length} Chapter${pairs.length > 1 ? "s" : ""}`, value: "ok", kind: "primary" }] });
    if (r.button !== "ok") { renderTable(); return; }
  }
  await applyChapters(order, { label: on ? "Numbered the file names." : "Took the numbers off the file names.", numberedNow: on,
    renameTo: new Map(order.map((n, i) => [n, to[i]])) });
}

// The Chapter menu (in the app's menu bar) acts on the chapter you're reading.
function chapterCommand(what) {
  const i = book.chapters.indexOf(current), name = nameOf(current || "");
  if (what === "new") return newChapter(i < 0 ? null : i);
  if (i < 0) return;
  if (what === "up") return moveChapter(i, i - 1);
  if (what === "down") return moveChapter(i, i + 1);
  if (what === "rename") return renameChapter(name);
  if (what === "remove") return removeFromBook(name);
  if (what === "trash") return trashChapter(name);
  if (what === "numbering") return setNumbering(!isNumbered());
}

// The table's controls: grips, ⋯ menus, New Chapter, the numbering switch, Not in the book.
let dragging = null;
function tableEvents() {
  const el = $("table");
  el.addEventListener("click", e => {
    const more = e.target.closest("[data-more]");
    if (more) return chapterMenu(+more.dataset.more, more);
    if (e.target.closest('[data-act="new-chapter"]')) return chapterCommand("new");
    const add = e.target.closest("[data-add-book]");
    if (add) return askAddToBook(add.dataset.addBook);
  });
  el.addEventListener("change", e => { if (e.target.id === "numbered") setNumbering(e.target.checked); });
  el.addEventListener("pointerdown", e => {
    const grip = e.target.closest("td.grip");
    if (!grip || moving) return;
    e.preventDefault();
    const rows = [...el.querySelectorAll("tr[data-i]")];
    dragging = { from: +grip.parentElement.dataset.i, to: null, rows };
    grip.parentElement.classList.add("lift");
    grip.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", e => {
    if (!dragging) return;
    const { rows } = dragging;
    let to = rows.length;
    for (let k = 0; k < rows.length; k++) { const r = rows[k].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { to = k; break; } }
    dragging.to = to;
    rows.forEach((r, k) => { r.classList.toggle("drop-before", k === to); r.classList.toggle("drop-after", to === rows.length && k === rows.length - 1); });
  });
  const end = () => {
    if (!dragging) return;
    const { from, to } = dragging;
    dragging = null;
    if (to == null || to === from || to === from + 1) return renderTable();
    moveChapter(from, to > from ? to - 1 : to);
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", () => { dragging = null; renderTable(); });
}

// ---------- the Workbench: which columns show, which tab, and the two big panels ----------
// In the order the work goes: getting ready to write, then the first draft's steps and the tools they use, then the two lists for the whole book and what was cut from it.
const TABS = ["themes", "design", "prep", "breakdown", "checklist", "highlights", "analysis", "defects", "todo", "threads", "purgatory"];
const pageEl = document.querySelector("main");
const ui = { tab: "highlights", back: "highlights", backHidden: false, hideList: false, hideTools: false, search: false, bible: false };
let over = null;        // the big panel open over the work area: "table", "lists" or none
let panelsReady = false;   // a menu key pressed while the book is still loading is remembered and shown once it has
let pagePlace = 0;      // how far down the page you were when Design moved it aside
let designPlace = null; // and the line that was at the top then
{
  // What was showing last time. The first time, carry over what the old tick boxes had open.
  const tab = store.get("tab"), back = store.get("tab-back");
  ui.tab = TABS.includes(tab) ? tab : store.get("show-questions") === "1" ? "design" : store.get("show-sheet") === "1" ? "breakdown"
    : store.get("show-analysis") === "1" ? "analysis" : "highlights";
  if (TABS.includes(back) && back !== "design") ui.back = back;
  ui.hideList = store.get("hide-list") === "1";
  ui.hideTools = store.get("hide-tools") === "1";
}
// Search (⌘F) and the wiki borrow the tools column: "search" or "bible" while one is open, and what was there comes back after.
const shownTab = () => (ui.search ? "search" : ui.bible ? "bible" : ui.hideTools ? null : ui.tab);
// The layout is all body classes, so the style sheet does the arranging.
function layoutClasses() {
  const tab = shownTab(), b = document.body;
  b.classList.toggle("hide-list", ui.hideList);
  b.classList.toggle("hide-tools", !tab);
  b.classList.toggle("tab-search", tab === "search");
  $("search").hidden = tab !== "search";
  b.classList.toggle("tab-bible", tab === "bible");
  $("bible").hidden = tab !== "bible";
  for (const t of TABS) b.classList.toggle("tab-" + t, tab === t);
  b.classList.toggle("show-sheet", tab === "breakdown" || tab === "design");
  b.classList.toggle("show-questions", tab === "design");
  $("highlights").hidden = tab !== "highlights";
  $("defects").hidden = tab !== "defects";
  $("todo").hidden = tab !== "todo";
  $("threads").hidden = tab !== "threads";
  $("purgatory").hidden = tab !== "purgatory";
  $("checklist").hidden = tab !== "checklist";
}
layoutClasses();
steadyMouse();   // an accidental press while scrolling selects nothing (steady.js)
const sheetOpen = () => document.body.classList.contains("show-sheet");
const questionsOpen = () => document.body.classList.contains("show-questions");
// The page scrolls inside its own column. While Design has moved it aside, its place is kept in pagePlace.
const pageScroll = () => (questionsOpen() ? pagePlace : pageEl.scrollTop);
function setPageScroll(y) {
  if (questionsOpen()) pagePlace = y;
  else requestAnimationFrame(() => { pageEl.scrollTop = y; });
}
// When a column opens, closes or changes width the text reflows. These two keep the line you were
// reading at the top of the page: takePlace notes it before the change, putPlace scrolls back to it after.
function takePlace() {
  if (!view || !current || questionsOpen() || pageEl.scrollTop < 4) return null;
  const top = pageEl.getBoundingClientRect().top;
  const block = view.lineBlockAtHeight(top - view.documentTop);
  // How far through that paragraph the top edge was, as a share of its height: the paragraph is taller or
  // shorter once the page's width changes, so a distance in pixels would land on the wrong line.
  return { path: current, from: block.from, part: (top - view.documentTop - block.top) / Math.max(1, block.height) };
}
// The editor re-measures its lines a little after a change (sometimes a few frames later), which moves
// the text again, so the place is watched and put back for about half a second, until it stays put.
// Scrolling, clicking or typing in the page meanwhile means you've taken over, and it lets go.
let placing = null;   // the place being put back right now
function putPlace(a, until = performance.now() + 600) {
  placing = a;
  if (!a) return;
  let ran = false;
  const step = () => {
    if (ran || placing !== a) return;   // each step runs once; a newer change takes over
    ran = true;
    if (questionsOpen() || a.path !== current || a.from > view.state.doc.length) { placing = null; return; }
    const top = pageEl.getBoundingClientRect().top, block = view.lineBlockAt(a.from);
    const off = view.documentTop + block.top + a.part * block.height - top;
    if (Math.abs(off) > 0.5) pageEl.scrollTop += off;
    if (performance.now() < until) putPlace(a, until); else placing = null;
  };
  requestAnimationFrame(step);
  setTimeout(step, 60);   // in case the window is covered and frames are held back
}
for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) pageEl.addEventListener(type, () => { placing = null; }, { passive: true, capture: true });

function applyLayout() {
  if (!panelsReady) return layoutClasses();
  const tab = shownTab(), wasDesign = questionsOpen();
  // If the last change is still settling, keep aiming for the place it was keeping.
  const place = wasDesign ? designPlace : placing && placing.path === current ? placing : takePlace();
  if (tab === "design" && !wasDesign) { pagePlace = pageEl.scrollTop; designPlace = place; }
  layoutClasses();
  setPanelOpen(tab === "analysis");
  setDefectsOpen(tab === "defects");
  setTodoOpen(tab === "todo");
  setThreadsOpen(tab === "threads");
  setPurgatoryOpen(tab === "purgatory");
  setChecklistOpen(tab === "checklist");
  setSearchOpen(tab === "search");
  setBibleOpen(tab === "bible");
  $("open-bible").setAttribute("aria-pressed", tab === "bible" ? "true" : "false");
  refreshMarks();
  if (wasDesign && tab !== "design") pageEl.scrollTop = pagePlace;
  if (tab !== "design") putPlace(place);
  for (const t of document.querySelectorAll(".tabs [data-tab]")) {
    const on = t.dataset.tab === tab;
    t.setAttribute("aria-selected", on ? "true" : "false");
    t.tabIndex = on || (!TABS.includes(tab) && t.dataset.tab === ui.tab) ? 0 : -1;
  }
  const say = (id, shown, what) => { const el = $(id), t = (shown ? "Hide " : "Show ") + what; el.title = t; el.setAttribute("aria-label", t); el.setAttribute("aria-pressed", shown ? "true" : "false"); };
  say("toggle-list", !ui.hideList, "the chapter list");
  say("toggle-tools", !!tab, "the tools");
  if (sheetOpen() && current) showSheet(current);
  if (!sheetOpen() && editingTemplate("sheet")) closeTemplate("sheet");
  if (!questionsOpen() && editingTemplate("questions")) closeTemplate("questions");
  if (view) view.requestMeasure();
}
function saveLayout() {
  store.set("tab", ui.tab); store.set("tab-back", ui.back);
  store.set("hide-list", ui.hideList ? "1" : "0"); store.set("hide-tools", ui.hideTools ? "1" : "0");
}
function showTab(tab) {
  if (!TABS.includes(tab)) return;
  // Design moves the chapter aside; remember what to go back to.
  if (tab === "design" && shownTab() !== "design") { if (ui.tab !== "design") ui.back = ui.tab; ui.backHidden = ui.hideTools; }
  ui.tab = tab; ui.hideTools = false; ui.search = ui.bible = false;
  saveLayout(); applyLayout();
}
// For the menus and their keys: the same command shows a tab, and used again puts it away.
function toggleTab(tab) {
  if (shownTab() !== tab) return showTab(tab);
  if (tab === "design") { ui.tab = ui.back; ui.hideTools = ui.backHidden; }   // the chapter comes back
  else ui.hideTools = true;
  saveLayout(); applyLayout();
}
function setTools(on) { ui.search = ui.bible = false; ui.hideTools = !on; saveLayout(); applyLayout(); }
function setList(on) { ui.hideList = !on; saveLayout(); applyLayout(); }
// Whatever else happens, the cursor ends up in the search box: what's typed next must never go into the chapter.
let finds = 0;   // how many times the search was asked for, so a chapter still opening then won't take the cursor back
function openSearch() {
  if (!view || !current || !panelsReady || document.querySelector(".modal-wrap")) return;
  finds++;
  try {
    if (over) setOver(null);
    if (!ui.search) { ui.search = true; applyLayout(); }
  } finally { focusSearch(); }
}
function closeSearch() {
  if (!ui.search) return;
  ui.search = false;
  applyLayout();
  if (view && !questionsOpen()) view.focus();
}
function openBible() {
  if (!view || !current || !panelsReady) return;
  if (over) setOver(null);
  if (shownTab() !== "bible") { ui.search = false; ui.bible = true; applyLayout(); }
}
function closeBible() {
  if (!ui.bible) return;
  ui.bible = false;
  applyLayout();
  if (view && !questionsOpen()) view.focus();
}
const toggleBible = () => (shownTab() === "bible" ? closeBible() : openBible());
// Opens a chapter for a search result, and waits until its page has settled where it was left, so going to the words comes last.
async function openForSearch(path) {
  await openChapter(path);
  await new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 120); });
}
async function editTemplateOn(kind) {
  if (kind === "questions") { if (!questionsOpen()) showTab("design"); }
  else if (!sheetOpen()) showTab("breakdown");
  await editTemplate(kind);
}
// The Chapter table and the Word lists open over the work area, one at a time; ✕ or Esc closes.
function setOver(which) {
  over = which || null;
  $("table").hidden = over !== "table";
  $("lists").hidden = over !== "lists";
  if (over === "table") renderTable();
  if (over === "lists") renderLists();
  if (over) $(over).querySelector(".close").focus();
  else if (view && !questionsOpen()) view.focus();
}
const toggleOver = which => setOver(over === which ? null : which);

tableEvents();
listEvents();
// Each tab's tip names its key (the app's View menu has the same ones, in the same order). There are nine number keys, so the tenth tab has a letter.
document.querySelectorAll(".tabs [data-tab]").forEach((t, i) => { t.title = `${t.textContent} (${key(i < 9 ? "mod+alt+" + (i + 1) : t.dataset.tab === "threads" ? "mod+shift+T" : "mod+shift+D")})`; });
document.querySelector(".tabs").addEventListener("click", e => { const t = e.target.closest("[data-tab]"); if (t) showTab(t.dataset.tab); });
document.querySelector(".tabs").addEventListener("keydown", e => {
  const on = e.key === "ArrowDown" || e.key === "ArrowRight";
  if (e.metaKey || e.ctrlKey || e.altKey || !(on || e.key === "ArrowUp" || e.key === "ArrowLeft")) return;
  const i = TABS.indexOf(e.target.dataset.tab), next = TABS[(i + (on ? 1 : TABS.length - 1)) % TABS.length];
  e.preventDefault();
  showTab(next);
  $("tab-" + next).focus();
});
// ---------- the borders on either side of the page ----------
// Drag one, or focus it and use ← and →; a double-click goes back to the usual width (on the chapter list's border it goes back and forth
// between that and just wide enough for every name). The chapter list has one width. The tabs you
// write in (and the wiki), the tabs you read, and Design each remember their own. The style sheet has the usual widths and the limits.
const widthKind = () => { const t = shownTab(); return t === "design" ? "design" : ["themes", "prep", "breakdown", "bible"].includes(t) ? "write" : "read"; };
function setWidth(kind, px) {   // no width: back to the usual one
  const place = placing && placing.path === current ? placing : takePlace();
  if (px) document.body.style.setProperty(`--${kind}-w`, px + "px"); else document.body.style.removeProperty(`--${kind}-w`);
  if (view) view.requestMeasure();
  putPlace(place);
}
for (const kind of ["names", "read", "write", "design"]) {
  const px = parseInt(store.get("width-" + kind), 10);
  if (px > 0) document.body.style.setProperty(`--${kind}-w`, px + "px");
}
// The narrowest the chapter list can be with every name in full: with the open chapter's name in bold, the dot for unsaved changes,
// and the widest count that Defects, 1st Draft, To Do, Threads or Purgatory would show beside each one, so that no tab or edit cuts a name short.
function namesFit() {
  const el = $("chapter-list"), rows = [...el.querySelectorAll(".ch[data-open]")], were = [];
  if (!rows.length) return 0;
  for (const r of rows) {
    const p = r.dataset.open, c = checklistOf(p), todo = r.querySelector(".todo");
    were.push(todo.textContent);
    todo.textContent = [openDefects(p) - fixedDefects(p), openTodos(p), openThreads(p), sentFrom(p), c ? (c.done === c.of ? "✓" : `${c.done}/${c.of}`) : ""]
      .map(n => n ? String(n) : "").reduce((a, b) => b.length > a.length ? b : a);
  }
  el.classList.add("fitting");
  const widest = Math.max(...rows.map(r => r.getBoundingClientRect().width));
  el.classList.remove("fitting");
  rows.forEach((r, i) => { r.querySelector(".todo").textContent = were[i]; });
  const s = getComputedStyle(el), col = $("chapters"), px = Math.ceil(widest + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + col.offsetWidth - col.clientWidth);
  col.style.width = px + "px";   // at that width, does the list need a scrollbar? (Not at the width it has now: a narrower one wraps more.)
  const bar = el.offsetWidth - el.clientWidth;
  col.style.width = "";
  return px + bar;
}
// split: the border; column: what it makes wider; way: 1 if moving right widens it, -1 if moving left does; kindOf: which width it sets;
// fit: a second width, which a double-click goes to unless the last one did
function dragBorder(split, column, way, kindOf, fit) {
  const width = () => Math.round(column.getBoundingClientRect().width);
  const keep = (kind, how = "") => {   // what fits is what's remembered, not how far past the limit the mouse went
    const px = width();
    document.body.style.setProperty(`--${kind}-w`, px + "px");
    store.set("width-" + kind, px + how);
  };
  let drag = null;
  split.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    e.preventDefault();   // the cursor stays where it was in the text
    drag = { id: e.pointerId, x: e.clientX, from: width(), kind: kindOf(), moved: false };
    split.setPointerCapture(e.pointerId);
    split.classList.add("held");
    document.body.classList.add("sizing");
  });
  const follow = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const by = way * (e.clientX - drag.x);
    if (!drag.moved && Math.abs(by) < 3) return;
    drag.moved = true;
    setWidth(drag.kind, Math.max(1, Math.round(drag.from + by)));
  };
  split.addEventListener("pointermove", follow);
  split.addEventListener("pointerup", follow);   // where it was let go, even if the last move never arrived
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) keep(drag.kind);
    drag = null;
    split.classList.remove("held");
    document.body.classList.remove("sizing");
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) split.addEventListener(type, end);
  split.addEventListener("dblclick", () => {
    const kind = kindOf(), snug = fit && !/fit$/.test(store.get("width-" + kind) || "") ? fit() : 0;
    if (snug) { setWidth(kind, snug); keep(kind, " fit"); return; }
    store.set("width-" + kind, "");
    setWidth(kind);
  });
  split.addEventListener("keydown", e => {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const kind = kindOf();
    setWidth(kind, width() + way * (e.key === "ArrowRight" ? 16 : -16));
    keep(kind);
  });
}
dragBorder($("split"), $("tools"), -1, widthKind);
dragBorder($("split-list"), $("chapters"), 1, () => "names", namesFit);
$("toggle-list").onclick = () => setList(ui.hideList);
$("toggle-tools").onclick = () => setTools(!shownTab());
$("open-search").onclick = openSearch;
$("open-bible").onclick = toggleBible;
$("open-bible").title = `A page for each character, group, place, event and thing (${key("mod+shift+B")})`;
$("open-search").title = `Search every chapter, or only this one (${key("mod+F")})`;
$("search-next").title = `The next one (${key("mod+G")})`;
$("search-prev").title = `The one before (${key("mod+shift+G")})`;
$("new-chapter").onclick = () => chapterCommand("new");
$("open-table").onclick = () => setOver("table");
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => setOver(null)));
window.addEventListener("keydown", e => {
  if (e.key !== "Escape" || !over || e.defaultPrevented || (e.target.closest && e.target.closest("input, .modal-wrap, .colors"))) return;
  e.preventDefault();
  setOver(null);
});
// The find bar at the top of the open chapter, which can also replace. With the cursor in the notes, a breakdown sheet,
// Themes or another writing box, it's that box's own.
function findReplace() {
  if (!view || !current) return;
  const box = !over && focusedView();
  if (box && box !== view) return void openSearchPanel(box);
  if (over) setOver(null);
  if (questionsOpen()) toggleTab("design");
  openSearchPanel(view);
}
const inBox = () => { const a = document.activeElement; return !!a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && a.type === "text")); };
const focusedView = () => [notesView, sheetView(), questionsView(), prepView(), themesView(), bibleView()].find(v => v && v.hasFocus) || view;

$("table").addEventListener("click", e => {
  const a = e.target.closest("a[data-open]");
  if (a) { e.preventDefault(); setOver(null); openChapter(a.dataset.open); }
});
// ⌘F searches the chapters and ⌥⌘F opens the find bar, wherever the cursor is: caught before any writing box sees the key,
// because each has a find bar of its own that would take it.
window.addEventListener("keydown", e => {
  if (!modKey(e) || e.shiftKey || (isMac && e.ctrlKey) || e.code !== "KeyF") return;
  e.preventDefault(); e.stopPropagation();
  e.altKey ? findReplace() : openSearch();
}, true);
window.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    if (e.defaultPrevented) return;   // already saved from the text box you're typing in
    e.preventDefault();
    save();
  }
  if (modKey(e) && !e.defaultPrevented && !e.altKey && e.key.toLowerCase() === "g" && stepSearch(e.shiftKey ? -1 : 1)) e.preventDefault();
  if (modKey(e) && !e.defaultPrevented && e.shiftKey && !e.altKey && e.code === "KeyB") { e.preventDefault(); toggleBible(); }
  if (modKey(e) && !e.defaultPrevented && e.shiftKey && !e.altKey && e.code === "KeyT") { e.preventDefault(); toggleTab("threads"); }
  if (modKey(e) && !e.defaultPrevented && e.shiftKey && !e.altKey && e.code === "KeyD") { e.preventDefault(); toggleTab("purgatory"); }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "m") { e.preventDefault(); addMyWord(); }
  // ⌥⌘↑ / ⌥⌘↓ (Ctrl+Alt+↑ / ↓ off the Mac): move the chapter you're reading.
  if (modKey(e) && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    chapterCommand(e.key === "ArrowUp" ? "up" : "down");
  }
});
// ← and → alone go to the previous and next chapter, but only while you aren't typing: in any text box, and in the
// chapter's own text, they move the cursor as always. Esc takes the cursor out of the chapter's text (once it has
// closed whatever else it closes), and a click puts it back. While typing, the Chapter menu's ⌃⌘← and ⌃⌘→ do the same.
window.addEventListener("keydown", e => {
  if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  if (!view || !current || over || document.querySelector(".modal-wrap, .pop")) return;
  if (e.key === "Escape" && document.activeElement === view.contentDOM) {
    e.preventDefault();
    view.contentDOM.blur();
    getSelection().removeAllRanges();   // or the next letter typed would still go into the text, and the cursor with it
    return;
  }
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const a = document.activeElement;
  if (a && (a.isContentEditable || a.closest("input, textarea, select, [role=tab]"))) return;
  e.preventDefault();
  if (!e.repeat) step(e.key === "ArrowRight" ? 1 : -1);   // one chapter for each press, however long it's held
});
// Right-click in the text: tell the app which word or phrase was clicked, so its menu can offer "Flag … as a Word to Avoid".
window.addEventListener("contextmenu", e => {
  let word = "";
  if (view && view.contentDOM.contains(e.target)) {
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    const sel = view.state.selection.main;
    const range = pos == null ? null : !sel.empty && pos >= sel.from && pos <= sel.to ? sel : view.state.wordAt(pos);
    if (range) word = view.state.sliceDoc(range.from, range.to).replace(/[*_“”"]/g, "").trim();
    if (word.length > 60 || word.includes("\n")) word = "";
  }
  api.notify("contextWord", word);
  // And what "Send to Purgatory" would take: what's selected, when the click is in it, or else the paragraph that was clicked.
  clicked = null;
  const v = textAt(e.target), s = v && (pressed && pressed.v === v ? pressed.sel : v.state.selection.main);
  pressed = null;
  if (v) {
    const pos = v.posAtCoords({ x: e.clientX, y: e.clientY }, false), mine = !s.empty && pos >= s.from && pos <= s.to, { from, to } = mine ? s : v.state.doc.lineAt(pos);
    if (canSend(v, from, to)) clicked = { v, doc: v.state.doc, from, to, title: mine ? "Send to Purgatory" : "Send This Paragraph to Purgatory" };
  }
  api.notify("contextCut", clicked ? clicked.title : "");
}, true);
// The selection is noted as the button goes down, because the Mac then selects the word under the pointer by itself.
let pressed = null, clicked = null;
const textAt = el => [view, notesView].find(v => v && v.contentDOM.contains(el)) || null;
window.addEventListener("mousedown", e => {
  const v = e.button === 2 || (e.button === 0 && e.ctrlKey) ? textAt(e.target) : null;
  pressed = v && { v, sel: v.state.selection.main };
}, true);
function sendClicked() {
  const c = clicked;
  clicked = null;
  if (c && c.v.state.doc === c.doc) sendToPurgatory(c.v, c.from, c.to, c.v === notesView);
}
// From the Edit menu or the button in the tab: only what's selected, never a paragraph you may not be looking at.
function sendSelected() {
  if (!view || !current || over || questionsOpen()) return;
  const v = notesView.hasFocus ? notesView : view, s = v.state.selection.main;
  sendToPurgatory(v, s.from, s.to, v === notesView);
}
$("purgatory-send").addEventListener("click", sendSelected);
window.addEventListener("beforeunload", e => {
  if ([...docs.values()].some(isDirty)) { e.preventDefault(); e.returnValue = ""; }
});

// The chapter's heading: its file name, or in manuscript format "Chapter N" as the export writes it.
function setTitle(p) {
  const n = book.chapters.indexOf(p) + 1;
  $("title").innerHTML = `<span class="file">${esc(nameOf(p))}</span><span class="chap">${n ? "Chapter " + n : esc(nameOf(p))}</span>`;
  $("chapter-name").textContent = nameOf(p);
}

// ---------- page settings: manuscript format, its font, smart quotes, one space between sentences ----------
// Each is remembered on this computer and shown as a checkmark in the app's menus.
const FLAGS = { ms: true, courier: false, smart: true, onespace: true, grammar: true };
const flag = name => { const v = store.get("flag-" + name); return v === null ? FLAGS[name] : v === "1"; };
function applyFlags() {
  for (const name of Object.keys(FLAGS)) {
    const on = flag(name);
    if (name === "smart") setSmartQuotes(on); else if (name === "onespace") setOneSpace(on); else if (name === "grammar") setGrammar(on); else document.body.classList.toggle(name, on);
    api.notify("flag-" + name, on);
  }
  if (view) view.requestMeasure();
}
function toggleFlag(name) {
  if (!(name in FLAGS)) return;
  store.set("flag-" + name, flag(name) ? "0" : "1");
  applyFlags();
  if (name === "onespace") tidyChapter();
}
applyFlags();

// ---------- zoom: a small box at the top right, as in Typora ----------
let zoomTimer = 0;
function showZoom(pct, z) {
  let el = $("zoombox");
  if (!el) {
    el = document.createElement("div");
    el.id = "zoombox";
    el.innerHTML = '<span class="pct"></span><button data-z="out" title="Zoom Out">−</button><button data-z="in" title="Zoom In">+</button><button data-z="reset" class="reset" title="Actual Size">Reset</button>';
    for (const [z, k] of [["out", "-"], ["in", "="], ["reset", "0"]]) el.querySelector(`[data-z="${z}"]`).title += ` (${key("mod+shift+" + k)})`;
    el.addEventListener("click", e => { const b = e.target.closest("[data-z]"); if (b) api.notify("zoom", b.dataset.z); });
    el.addEventListener("mouseenter", () => clearTimeout(zoomTimer));
    el.addEventListener("mouseleave", () => hideZoomSoon());
    document.body.append(el);
  }
  el.querySelector(".pct").textContent = pct + "%";
  el.style.zoom = String(1 / z);  // stays the same size however far the page is zoomed
  el.classList.add("on");
  hideZoomSoon();
}
function hideZoomSoon() { clearTimeout(zoomTimer); zoomTimer = setTimeout(() => $("zoombox")?.classList.remove("on"), 2500); }
// The zoom keys, in case the menu doesn't catch them first: Typora's (with Shift) and the usual ones
// (⌘+ ⌘- ⌘0, or Ctrl off the Mac). In a plain browser the usual ones are left to the browser's own zoom.
addEventListener("keydown", e => {
  if (!modKey(e) || e.altKey || (isMac && e.ctrlKey)) return;
  if (!e.shiftKey && !api.native) return;
  const z = { Equal: "in", NumpadAdd: "in", Minus: "out", NumpadSubtract: "out", Digit0: "reset", Numpad0: "reset" }[e.code];
  if (z) { e.preventDefault(); api.notify("zoom", z); }
});

function toggleBox(c) {
  const b = document.querySelector(`input[data-c="${c}"]`);
  if (b) { b.checked = !b.checked; b.dispatchEvent(new Event("change", { bubbles: true })); }
}
const step = n => { const i = book.chapters.indexOf(current) + n; if (i >= 0 && i < book.chapters.length) openChapter(book.chapters[i]); };

// For the app's menus (and for testing): a small set of commands the shell can call.
// The Mac app calls these today; the Windows and Linux app will call the same ones.
// About Do Tell: the shell passes its version and how far the page is zoomed; the picture is put beside the page when the app is built.
// Just the picture, the name and the version: no tagline and no license line (Dave's choice; the license is undecided).
window.tell = { about: (version, zoom) => showAbout({ name: "Do Tell", version, zoom, icon: "icon.png" }),
  save: () => save(), saveAll: () => save(), settled, finish, autosave: setAutosave, versions, openChapter, hasUnsaved,
  chapters: () => book.chapters, current: () => current, docs, book,
  // In a one-line box or a list being typed, undo what was typed there, never the chapter's text.
  undo: () => inBox() ? document.execCommand("undo") : view && undo(focusedView()), redo: () => inBox() ? document.execCommand("redo") : view && redo(focusedView()),
  find: openSearch, findReplace, closeSearch, toggleBible, openBible, closeBible, bibleView,
  next: () => step(1), prev: () => step(-1),
  toggleDialogOnly: () => toggleBox("only-dialog"),
  toggleTable: () => toggleOver("table"), toggleLists: () => toggleOver("lists"),
  toggleHighlights: () => toggleTab("highlights"), toggleAnalysis: () => toggleTab("analysis"),
  toggleChapterList: () => setList(ui.hideList), toggleTools: () => setTools(!shownTab()),
  showTab, layout: () => ({ tab: shownTab(), remembered: ui.tab, chapterList: !ui.hideList, tools: !!shownTab(), over }),
  addMyWord: word => addMyWord(word),
  addBookWord: word => addToDictionary(word), editDictionary,
  restoreGrammar: restoreIgnoredGrammar,
  format: name => format(focusedView(), name), toggleFlag, flag, showZoom, saveCopy, unsavedNames,
  print: printOut, editTitlePage, settings, firstRun,
  toggleSheet: () => toggleTab("breakdown"), sheetView,
  editTemplate: () => editTemplateOn("sheet"),
  toggleQuestions: () => toggleTab("design"), questionsView,
  toggleDefects: () => toggleTab("defects"),
  toggleTodo: () => toggleTab("todo"),
  toggleThreads: () => toggleTab("threads"),
  togglePurgatory: () => toggleTab("purgatory"), sendToPurgatory: sendSelected, sendClicked,
  toggleChecklist: () => toggleTab("checklist"),
  togglePrep: () => toggleTab("prep"), prepView,
  toggleThemes: () => toggleTab("themes"), themesView,
  editQuestionsTemplate: () => editTemplateOn("questions"),
  chapterCommand, moveChapter, newChapter, addToBook, removeFromBook, trashChapter, renameChapter, setNumbering, isNumbered,
  view: () => view, notesView: () => notesView, ready: () => !!(view && current),
  setSpelling: on => { setSpelling(on); if (view) view.dispatch({ effects: [spellRefresh.of(null), refresh.of(null)] }); } };

start().catch(e => {
  $("note").textContent = "Do Tell couldn't open this book: " + e.message;
  console.error(e);
});
