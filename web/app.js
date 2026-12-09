// Tell: the page that ties everything together. It finds the chapters, keeps
// one editor per open chapter, saves safely, and watches for changes made in
// other apps.

import { api } from "./api.js";
import { parsePatterns, chapterStats } from "./analysis.js";
import { splitChapter, joinChapter, parseIndex, chapterList } from "./book.js";
import { makeState, makeView, setGroups, refresh, undo, redo, openSearchPanel } from "./editor.js";
import { setSpelling, spellRefresh } from "./spelling.js";
import { sentences, rhythm, wordList } from "./analytics.js";
import { initPanel, runAnalysis, setPanelOpen, resetFocus } from "./panel.js";
import { initLists, render as renderLists } from "./listspanel.js";
import { addWord, MY_WORDS } from "./wordlists.js";

const $ = id => document.getElementById(id);
const POLL_MS = 1500;
const PATTERN_PLACES = ["Review Patterns.md", "QA/Review Patterns.md", "../Review Patterns.md", "../QA/Review Patterns.md"];

const book = { name: "", title: "", folder: "", chapters: [], indexPath: null, indexHash: null,
  patternsPath: null, patternsHash: null, fileList: "" };
const docs = new Map(); // chapter path -> chapter record
let groups = [];
let current = null;
let view = null;
let busy = false;       // true while saving, so the watcher doesn't trip over our own save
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
  return Object.assign(st, { sents: r.count, sentMean: r.mean, sentSd: r.sd, wordList: wordList(body) });
}

function bodyOf(d) { const s = stateOf(d); return s ? s.doc.toString() : d.savedBody; }
function isDirty(d) { const s = stateOf(d); return s ? s.doc.toString() !== d.savedBody : false; }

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
  book.fileList = root.slice().sort().join("\n");
  return list;
}

async function loadPatterns() {
  for (const p of PATTERN_PLACES) {
    const r = await api.read(p);
    if (r.exists) {
      book.patternsPath = p; book.patternsHash = r.hash; book.patternsText = r.text;
      const parsed = parsePatterns(r.text);
      groups = parsed.groups;
      setGroups(groups);
      return parsed.problems;
    }
  }
  book.patternsPath = null; book.patternsHash = null; book.patternsText = null;
  groups = []; setGroups(groups);
  return [];
}

async function loadChapter(path) {
  const r = await api.read(file(path));
  if (!r.exists) return null;
  const parts = splitChapter(r.text);
  const d = docs.get(path) || { path, state: null, conflict: null, scroll: 0 };
  Object.assign(d, { raw: r.text, hash: r.hash, parts, savedBody: parts.body });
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
  document.title = book.title + " · Tell";
  setNote(list, problems);
  buildToggles();
  fillChapterMenu();
  renderTable();
  if (api.native) setSpelling((await api.spellingOn()).on !== false);
  view = makeView($("editor"));
  initLists({ el: $("lists"), text: () => book.patternsText, path: () => book.patternsPath, edit: editLists });
  $("lists").hidden = store.get("show-lists") !== "1";
  renderLists();
  initPanel({ el: $("analysis"), view: () => view, store, addWord: w => addMyWord(w),
    otherLists: () => book.chapters.filter(p => p !== current && docs.get(p)).map(p => docs.get(p).stats.wordList) });
  setPanelOpen(store.get("show-analysis") === "1");
  const last = store.get("last:" + book.folder);
  await openChapter(book.chapters.includes(last) ? last : book.chapters[0]);
  setInterval(watch, POLL_MS);
}

function setNote(list, problems = []) {
  const where = list.usedIndex ? `in the order from ${book.indexPath}` : "in file-name order (no Longform Index.md found)";
  const pat = book.patternsPath ? `The word lists come from “${book.patternsPath.split("/").pop()}”${book.patternsPath.startsWith("../") ? " in the folder above the book" : ""}.`
    : "No “Review Patterns.md” was found next to this book, so only dialog can be highlighted.";
  lastNote = `“${book.title}”: ${book.chapters.length} chapters, ${where}. ${pat} ` +
    "Tick a box to show that color. ⌘S saves. In the table, the number in brackets is per 1,000 words; the reading grade is the approximate Flesch-Kincaid estimate.";
  $("note").textContent = lastNote + (problems.length ? " " + problems.join(" ") : "");
}

// ---------- tick boxes ----------
function buildToggles() {
  const t = $("toggles");
  let html = '<label><input type="checkbox" data-c="only-dialog"> Dialog only (fade the narration)</label>' +
    '<label><input type="checkbox" data-c="on-dlg"> <span class="chip" style="background:var(--dlg)">Dialog and inner monologue</span></label>';
  let css = "";
  groups.forEach(g => {
    html += `<label><input type="checkbox" data-c="on-${g.cls}" data-default="1"> <span class="chip" style="background:var(--${g.cls})">${esc(g.name)}</span></label>`;
    css += `:root{--${g.cls}:${g.color}}\nbody.on-${g.cls} #editor .${g.cls}{background:var(--${g.cls});color:#1d1d1f}\n`;
  });
  css += "body.on-dlg #editor .dlg{color:#1d1d1f}\n";
  $("group-colors").textContent = css;
  t.innerHTML = html;
  // remove stale group classes (if the lists file changed)
  [...document.body.classList].filter(c => /^on-g\d+$/.test(c)).forEach(c => document.body.classList.remove(c));
  t.querySelectorAll("input[data-c]").forEach(b => {
    const key = b.dataset.c === "only-dialog" || b.dataset.c === "on-dlg" ? b.dataset.c
      : "on-" + groups[+b.dataset.c.slice(4)].name; // remembered by name, so reordering the lists is harmless
    const saved = store.get(key);
    b.checked = saved !== null ? saved === "1" : !!b.dataset.default;
    document.body.classList.toggle(b.dataset.c, b.checked);
    b.addEventListener("change", () => {
      document.body.classList.toggle(b.dataset.c, b.checked);
      store.set(key, b.checked ? "1" : "0");
    });
  });
}

// ---------- chapter menu and table ----------
function label(p) {
  const d = docs.get(p);
  return nameOf(p) + (d && d.conflict ? "  ⚠" : d && isDirty(d) ? "  •" : "");
}

function fillChapterMenu() {
  const s = $("chapter");
  s.innerHTML = book.chapters.map(p => `<option value="${esc(p)}">${esc(label(p))}</option>`).join("");
  if (current) s.value = current;
}

function refreshMenuLabels() {
  for (const o of $("chapter").options) o.textContent = label(o.value);
}

function row(name, st, cls, link) {
  const per = c => (1000 * c / Math.max(1, st.words)).toFixed(1);
  return `<tr class="${cls}"><td>${link ? `<a href="#" data-open="${esc(link)}">${esc(name)}</a>` : esc(name)}</td>` +
    `<td>${st.words.toLocaleString("en-US")}</td><td>${st.grade.toFixed(1)}</td>` +
    `<td>${st.sentMean.toFixed(1)}</td><td>${st.sentSd == null ? "" : "±" + st.sentSd.toFixed(1)}</td>` +
    st.counts.map(c => `<td>${c} <small>(${per(c)})</small></td>`).join("") + "</tr>";
}

function renderTable() {
  const el = $("table");
  el.hidden = !$("show-table").checked;
  if (el.hidden) return;
  let h = "<table><tr><th>Chapter</th><th>Words</th><th>Reading grade</th><th>Average sentence</th><th>Variety</th>" +
    groups.map(g => `<th>${esc(g.name)}</th>`).join("") + "</tr>";
  const tot = { words: 0, counts: groups.map(() => 0), gradeW: 0, sents: 0, sentWords: 0 };
  for (const p of book.chapters) {
    const d = docs.get(p);
    if (!d) continue;
    h += row(nameOf(p), d.stats, p === current ? "current" : "", p);
    tot.words += d.stats.words; tot.gradeW += d.stats.grade * d.stats.words;
    tot.sents += d.stats.sents; tot.sentWords += d.stats.sentMean * d.stats.sents;
    d.stats.counts.forEach((c, i) => (tot.counts[i] += c));
  }
  h += row("Whole book", { words: tot.words, grade: tot.gradeW / Math.max(1, tot.words), counts: tot.counts,
    sentMean: tot.sentWords / Math.max(1, tot.sents), sentSd: null }, "total");
  el.querySelector(".panel-body").innerHTML = h + "</table>";
}

let statsTimer = null;
function scheduleStats() {
  clearTimeout(statsTimer);
  statsTimer = setTimeout(() => {
    const d = docs.get(current);
    if (!d) return;
    d.stats = statsFor(bodyOf(d));
    renderTable();
    showStatus();
    runAnalysis();
  }, 350);
}

// ---------- status line ----------
let statusExtra = "";
function showStatus(extra) {
  if (extra !== undefined) statusExtra = extra;
  const d = docs.get(current);
  if (!d) return;
  const dirty = isDirty(d);
  const st = $("status");
  st.className = "status" + (dirty ? " dirty" : "");
  api.notify("unsaved", [...docs.values()].some(isDirty));
  st.textContent = `${d.stats.words.toLocaleString("en-US")} words · ` +
    (d.conflict ? "Changed in another app, see above" : dirty ? "Unsaved changes" : statusExtra || "Saved");
  refreshMenuLabels();
}

// ---------- opening a chapter ----------
async function openChapter(path) {
  if (!path) return;
  const old = docs.get(current);
  if (old && view) { old.state = view.state; old.scroll = window.scrollY; }
  let d = docs.get(path) || await loadChapter(path);
  if (!d) return;
  if (!d.state) d.state = makeState(d.savedBody, {
    eol: d.parts.eol,
    onSave: () => save(path),
    onChange: () => { scheduleStats(); showStatus(""); },
  });
  current = path;
  view.setState(d.state);
  store.set("last:" + book.folder, path);
  $("chapter").value = path;
  $("title").textContent = $("analysis-chapter").textContent = nameOf(path);
  place = null;
  showNotes(d);
  renderTable();
  showStatus("");
  showBanner();
  resetFocus();
  runAnalysis();
  requestAnimationFrame(() => window.scrollTo(0, d.scroll || 0));
}

// ---------- saving ----------
async function save(path = current) {
  const d = docs.get(path);
  if (!d || busy) return;
  if (d.conflict) { showBanner(); return; }
  if (!isDirty(d)) { showStatus("Saved (nothing changed)"); return; }
  busy = true;
  showStatus("Saving…");
  const body = bodyOf(d);
  const text = joinChapter(d.parts, body);
  try {
    const r = await api.write(file(path), text, d.hash);
    if (r.status === 200) {
      Object.assign(d, { raw: text, hash: r.hash, savedBody: body });
      if (path === current) showStatus("Saved " + clock());
    } else if (r.status === 409) {
      await enterConflict(d);
    } else {
      alert("Tell couldn't save “" + nameOf(path) + "”: " + (r.error || "unknown problem") + "\nYour text is still here, unsaved.");
      showStatus("Not saved");
    }
  } catch (e) {
    alert("Tell couldn't reach the helper to save. Is the Tell window (python3 tell.py) still running?\nYour text is still here, unsaved.");
    showStatus("Not saved");
  } finally {
    busy = false;
  }
}

async function saveAll() {
  for (const p of book.chapters) { const d = docs.get(p); if (d && isDirty(d) && !d.conflict) await save(p); }
}

// ---------- changes made in other apps ----------
async function enterConflict(d) {
  const r = await api.read(file(d.path));
  d.conflict = r.exists ? { raw: r.text, hash: r.hash } : { raw: "", hash: null, gone: true };
  if (d.path === current) { showBanner(); showStatus(); } else refreshMenuLabels();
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
  if (d.path === current && view) { view.dispatch({ changes }); d.state = view.state; }
  else d.state = st.update({ changes }).state;
}

function takeDisk(d, raw, hash) {
  const parts = splitChapter(raw);
  Object.assign(d, { raw, hash, parts, savedBody: parts.body, conflict: null });
  replaceText(d, parts.body);
  d.stats = statsFor(parts.body);
  showNotes(d);
}

function showNotes(d) {
  if (d.path !== current) return;
  $("notes").hidden = !d.parts.notes;
  $("notes-text").textContent = d.parts.notes.replace(/^\[NOTES\]\s*/, "");
}

function showBanner() {
  const b = $("banner");
  const d = docs.get(current);
  if (!d || !d.conflict) { b.hidden = true; b.innerHTML = ""; return; }
  const gone = d.conflict.gone;
  b.hidden = false;
  b.innerHTML = `<div class="inner"><strong>“${esc(nameOf(d.path))}” was ${gone ? "deleted or renamed" : "changed"} in another app</strong> while you had unsaved edits here. Nothing has been saved over it. Which version do you want?<br>` +
    `<button id="keep-mine">Keep my version (save it now)</button>` +
    (gone ? "" : `<button id="take-theirs">Use the other version (⌘Z gets mine back)</button><button id="show-theirs">Show the other version</button>`) +
    `<pre id="theirs" hidden></pre></div>`;
  $("keep-mine").onclick = () => keepMine(d);
  if (!gone) {
    $("take-theirs").onclick = () => { takeDisk(d, d.conflict.raw, d.conflict.hash); showBanner(); renderTable(); showStatus("Using the version from the other app"); };
    $("show-theirs").onclick = () => {
      const pre = $("theirs");
      pre.hidden = !pre.hidden;
      pre.textContent = splitChapter(d.conflict.raw).body.trim();
    };
  }
}

async function keepMine(d) {
  // Keep my text, but take the frontmatter and [NOTES] from the newer file, since Tell never edits those.
  const r = await api.read(file(d.path));
  if (r.exists) d.parts = splitChapter(r.text);
  d.hash = r.exists ? r.hash : null;
  d.conflict = null;
  d.savedBody = null; // force a save
  showBanner();
  showNotes(d);
  await save(d.path);
}

async function reloadPatterns() {
  const problems = await loadPatterns();
  for (const d of docs.values()) d.stats = statsFor(bodyOf(d));
  buildToggles();
  if (view) view.dispatch({ effects: refresh.of(null) });
  renderTable();
  renderLists();
  runAnalysis();
  $("note").textContent = lastNote + (problems.length ? " " + problems.join(" ") : "");
}

// Change the word lists file. `op` gets the file's current text and returns {text, changed, note}.
// If Obsidian or Typora saved the file a moment ago, the change is simply redone on the newer text.
async function editLists(op) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const path = book.patternsPath || "Review Patterns.md";
    const cur = await api.read(path);
    const r = op(cur.exists ? cur.text : "# Review Patterns\n");
    if (!r.changed) { if (r.note) showStatus(r.note); renderLists(); return false; }
    const w = await api.write(path, r.text, cur.exists ? cur.hash : null);
    if (w.status === 200) { await reloadPatterns(); showStatus("Word lists saved " + clock()); return true; }
    if (w.status !== 409) { alert("Tell couldn't save the word lists: " + (w.error || "unknown problem")); renderLists(); return false; }
  }
  alert("The word lists file keeps changing in another app, so Tell left it alone. Try again in a moment.");
}

// ⇧⌘M: add the selected text (or the word at the cursor) to "Words to avoid".
function addMyWord(word) {
  if (!word && view) {
    const sel = view.state.selection.main;
    const range = sel.empty ? view.state.wordAt(sel.head) : sel;
    word = range ? view.state.sliceDoc(range.from, range.to) : "";
  }
  word = (word || "").replace(/[*_“”"]/g, "").trim();
  if (!word) { showStatus("Select a word or phrase first, then press ⇧⌘M"); return; }
  if (word.length > 60) { showStatus("That selection is too long for a word list"); return; }
  editLists(x => addWord(x, MY_WORDS, word)).then(saved => { if (saved) showStatus(`Added “${word}” to ${MY_WORDS}`); });
}

async function watch() {
  if (busy) return;
  try {
    const paths = book.chapters.map(file);
    if (book.indexPath) paths.push(book.indexPath);
    if (book.patternsPath) paths.push(book.patternsPath);
    const { hashes } = await api.hashes(paths);
    if (busy) return;

    // Word lists changed: recolor everything.
    if (book.patternsPath && hashes[book.patternsPath] !== book.patternsHash) {
      await reloadPatterns();
      showStatus("Word lists reloaded " + clock());
    }

    // Chapter order or file list changed.
    let listChanged = book.indexPath && hashes[book.indexPath] !== book.indexHash;
    if (!book.indexPath || !book.patternsPath) {
      const root = (await api.list("")).files.slice().sort().join("\n");
      if (root !== book.fileList) listChanged = true;
    }
    if (listChanged) {
      const list = await loadChapterList();
      if (!book.patternsPath) await loadPatterns().then(() => { buildToggles(); view.dispatch({ effects: refresh.of(null) }); });
      for (const p of book.chapters) if (!docs.has(p)) await loadChapter(p);
      setNote(list);
      fillChapterMenu();
      renderTable();
    }

    // Chapters changed on disk.
    for (const p of book.chapters) {
      const d = docs.get(p);
      const h = hashes[file(p)];
      if (!d || h === undefined || h === d.hash) continue;
      if (d.conflict && d.conflict.hash === h) continue;
      if (h === null) { if (isDirty(d) || p === current) await enterConflict(d); continue; }
      const r = await api.read(file(p));
      if (!r.exists) continue;
      if (isDirty(d)) {
        const parts = splitChapter(r.text);
        if (parts.body === d.savedBody) {
          // Only the frontmatter or [NOTES] changed: take those, keep your unsaved edits, no need to ask.
          Object.assign(d, { raw: r.text, hash: r.hash, parts });
          showNotes(d);
        } else await enterConflict(d);
        continue;
      }
      takeDisk(d, r.text, r.hash);
      if (p === current) showStatus("Reloaded " + clock() + ", changed in another app");
      renderTable();
    }
  } catch (e) {
    showStatus("Can't reach the Tell helper. Is it still running?");
  }
}

// ---------- wiring ----------
$("chapter").addEventListener("change", e => openChapter(e.target.value));
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
$("save").onclick = () => save();

// The three panels sit above the chapter. Opening one brings it into view; closing it
// (its own Close button, the box in the top bar, or the menu) takes you back to where you were in the text.
let place = null;   // how far into the text you were when a panel was opened
const barHeight = () => document.querySelector(".bar").offsetHeight;
const textTop = () => $("title").getBoundingClientRect().top;
function panelBox(id, panel, show) {
  const box = $(id), el = $(panel);
  box.checked = store.get(id) === "1";
  box.addEventListener("change", () => {
    store.set(id, box.checked ? "1" : "0");
    const before = textTop();
    if (box.checked) {
      if (place === null && before < barHeight()) place = before;
      show(true);
      window.scrollBy(0, el.getBoundingClientRect().top - barHeight() - 8);
    } else {
      const r = el.getBoundingClientRect(), looking = r.bottom > barHeight() && r.top < innerHeight;
      show(false);
      // Looking at the panel: back to your place in the text. Already reading further down: the text stays put.
      if (looking && place !== null) window.scrollBy(0, textTop() - place);
      else if (!looking) window.scrollBy(0, textTop() - before);
      place = null;
    }
  });
}
panelBox("show-table", "table", () => renderTable());
panelBox("show-lists", "lists", on => { $("lists").hidden = !on; renderLists(); });
panelBox("show-analysis", "analysis", on => setPanelOpen(on));
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => toggleBox(b.dataset.close)));
new ResizeObserver(() => document.documentElement.style.setProperty("--bar-h", barHeight() + "px")).observe(document.querySelector(".bar"));

$("table").addEventListener("click", e => {
  const a = e.target.closest("a[data-open]");
  if (a) { e.preventDefault(); openChapter(a.dataset.open); window.scrollTo(0, 0); }
});
window.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    e.altKey ? saveAll() : save();
  }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "m") { e.preventDefault(); addMyWord(); }
});
// Right-click: tell the Mac app which word or phrase was clicked, so its menu can offer "Flag … as a Word to Avoid".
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
}, true);
window.addEventListener("beforeunload", e => {
  if ([...docs.values()].some(isDirty)) { e.preventDefault(); e.returnValue = ""; }
});

// For the Mac app (and for testing): a small set of commands it can call.
function toggleBox(c) {
  const b = document.querySelector(`input[data-c="${c}"]`) || $(c);
  if (b) { b.checked = !b.checked; b.dispatchEvent(new Event("change")); }
}
const step = n => { const i = book.chapters.indexOf(current) + n; if (i >= 0 && i < book.chapters.length) openChapter(book.chapters[i]); };

// For the Mac app's menus (and for testing): a small set of commands it can call.
window.tell = { save, saveAll, openChapter, hasUnsaved: () => [...docs.values()].some(isDirty),
  chapters: () => book.chapters, current: () => current, docs, book,
  undo: () => view && undo(view), redo: () => view && redo(view),
  find: () => view && openSearchPanel(view),
  next: () => step(1), prev: () => step(-1),
  toggleDialogOnly: () => toggleBox("only-dialog"), toggleDialog: () => toggleBox("on-dlg"),
  toggleTable: () => toggleBox("show-table"),
  toggleAnalysis: () => toggleBox("show-analysis"),
  toggleLists: () => toggleBox("show-lists"),
  addMyWord: word => addMyWord(word),
  view: () => view, ready: () => !!(view && current),
  setSpelling: on => { setSpelling(on); if (view) view.dispatch({ effects: [spellRefresh.of(null), refresh.of(null)] }); } };

start().catch(e => {
  $("note").textContent = "Tell couldn't open this book: " + e.message;
  console.error(e);
});
