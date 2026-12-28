// The wiki: a page for each character, group, place, event and thing in the book, the chapters each one is named in,
// and a few checks of its facts against the chapters. Like Search, it borrows the tools column while it's open.
// Everything is kept in one plain text file in the book's folder, "Wiki.md" (see bible.js), saved by itself
// like everything else, and made the first time there's something to save in it. It never changes a chapter.

import * as B from "./bible.js";
import { suggestions } from "./harvest.js";
import { api } from "./api.js";
import { dot, couldNot, askOver, failed } from "./autosave.js";
import { around } from "./search.js";
import { popMenu, showDialog } from "./dialog.js";
import { setMarks, marksChanged, showMark } from "./marks.js";
import { makePlainState, makeView } from "./editor.js";
import { setNameWords } from "./bookwords.js";
import { EditorView } from "./vendor/codemirror.js";

const FILE = "Wiki.md";
const OLD_FILE = "Story Bible.md";   // what the file was called at first
const FEW = 5;         // new names listed before "more"
const KIND = { character: "Character", group: "Group", place: "Place", event: "Event", thing: "Thing" };
let ctx = null;        // { view(), current(), chapters(), text(path), openChapter(path), changed(), marks(), status(text), saveAll(), open(), close() } from app.js
let open = false;
let text = "", saved = "", hash = null;   // the file's text now, as last saved, and the saved file's fingerprint (null: no file)
let conflict = null;   // { hash } when another app changed the file while there are unsaved changes here
let ready = false;     // false until the file has been read, so it can't be written over unread
let page = null;       // the name of the page that's open, or null for the list
let about = null;      // the editor for what's written about it
const fixed = new Map();   // names offered wrongly and put right: what was offered -> what you typed
let everyChapter = false, allNew = false;   // the box of new names: where it looks, and whether all of them are listed
let merged = null;     // { before, after, say }: the last merge, which can be undone until something else changes
let timer = 0;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nameOf = p => p.split("/").pop();
const names = () => ctx.chapters().map(nameOf);
const times = n => (n === 1 ? "once" : n === 2 ? "twice" : `${n.toLocaleString("en-US")} times`);
const listed = a => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

export const bibleView = () => about;
export const bibleUnsaved = () => ready && text !== saved;

// ---------- what the file and the chapters say, worked out once for each change ----------
let parsed = null, parsedFrom = null;
function bible() { if (parsedFrom !== text) { parsed = B.parseBible(text); parsedFrom = text; } return parsed; }
const thisPage = () => (page === null ? null : B.findPage(bible(), page));
let finder = null, finderKey = null, seen = new Map();   // path -> { text, hits, ages }, for these names
function findNames() {
  const key = bible().pages.map(p => [p.kind, p.name, ...p.also].join("\t")).join("\n");
  if (finderKey !== key) { finderKey = key; finder = B.nameFinder(bible().pages); seen = new Map(); }
  return finder;
}
function look(path) {
  const find = findNames(), t = ctx.text(path), had = seen.get(path);
  if (had && had.text === t) return had;
  const people = new Set(bible().pages.filter(p => p.kind === "character").map(p => p.name)), hits = new Map();
  for (const h of find(t)) { if (!hits.has(h.page)) hits.set(h.page, []); hits.get(h.page).push(h); }
  const now = { text: t, hits, ages: B.agesIn(t, find, n => people.has(n)) };
  seen.set(path, now);
  return now;
}
// The chapters as one page sees them, in book order.
function chaptersFor(p) {
  const all = names(), added = new Set(p.alsoIn.map(t => B.chapterOf(t, all)));
  return ctx.chapters().map((path, i) => {
    const name = all[i], l = look(path), hits = l.hits.get(p.name) || [];
    return { path, name, n: i + 1, title: B.headingFor(name, all), label: `${i + 1} ${B.titleOf(name)}`, hits, named: hits.length,
      text: l.text, added: added.has(name) && !hits.length, ages: l.ages.filter(a => a.page === p.name), ...B.chapterYear(bible(), name, all, l.text) };
  });
}
// How often the open page's name is in a chapter, for the chapter list.
export function namedIn(path) {
  const p = open && thisPage(), hits = p && look(path).hits.get(p.name);
  return hits ? hits.length : 0;
}

// ---------- starting, saving, and other apps' changes ----------
export async function initBible(c) {
  ctx = c;
  about = makeView($("bible-about"));
  events();
  let r = await api.read(FILE);
  if (r.status === 404 || (r.status === 200 && !r.exists)) {
    // A book from before the wiki had this name: its file is renamed, with everything in it.
    const old = await api.read(OLD_FILE);
    if (old.status === 200 && old.exists) {
      const m = await api.rename([[OLD_FILE, FILE]]);
      r = m.status === 200 ? await api.read(FILE) : { status: m.status, error: `“${OLD_FILE}” couldn't be renamed to it. ${m.error || ""}` };
    }
  }
  if (r.status === 200 && r.exists) {
    const t = B.upgrade(r.text), w = t !== r.text && await api.write(FILE, t, r.hash);
    if (w && w.status === 200) r = { ...r, text: t, hash: w.hash };
  }
  if (r.status !== 200 && r.status !== 404) { $("bible-new").innerHTML = `<p class="hint said">Do Tell couldn't read “${FILE}”: ${esc(r.error || "unknown problem")}</p>`; return; }
  ready = true;
  load(r);
}
function load(r) {
  text = saved = r.exists ? r.text : "";
  hash = r.exists ? r.hash : null;
  conflict = null;
  if (page !== null && !thisPage()) page = null;
  acceptNames();
  fill();
  render();
}
const acceptNames = () => setNameWords([...new Set(bible().pages.flatMap(p => [p.name, ...p.also]).flatMap(n => n.split(/\s+/)))]);

export async function saveBible() {
  if (!bibleUnsaved()) return false;
  if (conflict && !askOver(`“${FILE}” was changed in another app after you started changing it here.\n\nSave your version over it? (Cancel keeps both: your changes stay here, unsaved.)`)) { failed("Wiki"); return false; }
  const t = text, w = await api.write(FILE, t, conflict ? conflict.hash : hash);
  if (w.status === 200) { saved = t; hash = w.hash; conflict = null; }
  else if (w.status === 409) { conflict = { hash: w.hash ?? null }; failed("Wiki"); ctx.status("Wiki not saved: it was changed in another app"); }
  else couldNot(`Do Tell couldn't save “${FILE}”: ${w.error || "unknown problem"}\nYour text is still here, unsaved.`, "Wiki");
  refreshBibleMark();
  return w.status === 200;
}
export async function watchBible() {
  if (!ready) return;
  const h = (await api.hashes([FILE])).hashes[FILE];
  if (h === undefined || (h === hash && !conflict) || (conflict && conflict.hash === h && bibleUnsaved())) return;
  if (h === hash) { conflict = null; refreshBibleMark(); return; }
  if (bibleUnsaved()) { conflict = { hash: h }; refreshBibleMark(); return; }
  const r = h === null ? { exists: false } : await api.read(FILE);
  if ((h !== null && !r.exists) || bibleUnsaved()) return;   // gone again, or changed here meanwhile: look again next time
  if (saved) api.keep(FILE, saved);
  load(r);
  ctx.changed();
}
// After chapters are renamed: from and to are all their names before and after, in the same order.
export async function chaptersRenamed(from, to) {
  if (!ready) return;
  const t = B.renameChapters(text, from, to), clean = !bibleUnsaved();
  if (t === text) return;
  text = t;
  if (clean) await saveBible();
}

// Every change goes through here. `quiet` is for typing: the boxes are left alone, and the rest catches up in a moment.
function change(t, quiet) {
  if (t === text || !ready) return;
  text = t;
  if (quiet) { clearTimeout(timer); timer = setTimeout(render, 500); } else { acceptNames(); fill(); render(); }
  refreshBibleMark();
  ctx.changed();
}

// ---------- drawing ----------
export function setBibleOpen(on) {
  if (!ctx || open === on) return;
  open = on;
  if (!on) clearTimeout(timer);
  showMark("bible", on);
  showMark("biblenow", on);
  const v = ctx.view();
  if (v) v.dispatch({ effects: marksChanged.of(null) });
  if (on) { fill(); render(); }
}
export function refreshBibleMark() {
  if (!open) return;
  $("bible-name").textContent = "Wiki" + (conflict ? "  ⚠" : dot(bibleUnsaved(), "Wiki"));
  $("bible-back").textContent = "‹ All pages" + (conflict ? "  ⚠" : dot(bibleUnsaved(), "Wiki"));
  for (const el of document.querySelectorAll(".bible-clash")) el.hidden = !conflict;
}
// Looks again: the open chapter, the chapters' text or their order changed.
export function refreshBible() { if (open) render(); }

function render() {
  if (!ctx || !open || !ready || !ctx.view() || !ctx.current()) return;
  clearTimeout(timer);
  const p = thisPage();
  $("bible-all").hidden = !!p;
  $("bible-page").hidden = !p;
  if (p) renderPage(p); else renderList();
  mark(p);
  refreshBibleMark();
  ctx.marks();
}
// In the open chapter: every name with a quiet line under it, or the open page's name colored.
function mark(p) {
  const { hits } = look(ctx.current());
  ctx.view().dispatch({ effects: setMarks.of({ bible: p ? [] : [...hits.values()].flat().sort((a, b) => a.from - b.from), biblenow: p ? hits.get(p.name) || [] : [] }) });
}

// One small square per chapter, filled where the name is; thin bars in a book with more than a dozen.
function strip(chapters) {
  const many = chapters.length > 12, where = chapters.filter(c => c.named || c.added).map(c => c.label);
  return `<span class="strip${many ? " many" : ""}" role="img" aria-label="${esc(where.length ? "In " + listed(where) : "Not named in any chapter")}">` + chapters.map(c =>
    `<i class="${c.named ? "on" : c.added ? "added" : ""}" title="${esc(c.label)}: ${c.named ? "named " + times(c.named) : c.added ? "there, not named" : "not named"}">${many ? "" : c.named || c.added ? c.n : "·"}</i>`).join("") + "</span>";
}
const plain = s => s.replace(/\*+|<\/?u>/g, "");

const AT_ONCE = 5;     // similar pages listed at a time
function renderAlike(b) {
  for (const e of document.querySelectorAll(".bible-merged")) {
    e.hidden = !merged || merged.after !== text;
    e.innerHTML = e.hidden ? "" : `${esc(merged.say)} <button class="link" data-undo-merge>Undo</button>`;
  }
  pairs = B.similarPages(b);
  $("bible-alike").innerHTML = !pairs.length ? "" : `<div class="bible-box"><div class="head"><span>Similar names</span></div>` + pairs.slice(0, AT_ONCE).map(([p, q], i) =>
    `<div class="newname" data-i="${i}"><span class="words"><button class="link" data-page="${esc(p.name)}">${esc(p.name)}</button> <span>and</span> <button class="link" data-page="${esc(q.name)}">${esc(q.name)}</button></span><button class="btn" data-merge>Merge…</button><button class="btn" data-differ>Not the Same</button></div>`).join("") +
    (pairs.length > AT_ONCE ? `<p class="hint">${pairs.length - AT_ONCE} more after these.</p>` : "") + "</div>";
}
let pairs = [];

function renderList() {
  const b = bible(), here = ctx.text(ctx.current()), book = ctx.chapters().map(p => ctx.text(p));
  renderAlike(b);
  const fresh = B.newNames(everyChapter ? book : [here], book, b), shown = allNew ? fresh : fresh.slice(0, FEW);
  likes = shown.map(n => B.similarTo(b, fixed.get(n.name) || n.name));
  $("bible-new").innerHTML = `<div class="bible-box"><div class="head"><span>${everyChapter ? "New names in the whole book" : "New names in this chapter"}</span><button class="link" data-every>${everyChapter ? "This chapter only" : "Look in every chapter"}</button></div>` +
    (fresh.length ? "" : `<p class="hint">None. Names that don't have a page yet show here.</p>`) +
    shown.map((n, i) => {
      const w = around(n.sample.line, n.sample, 14, 26);
      return `<div class="newname" data-i="${i}"><span class="words" title="${esc(n.sample.line.slice(0, 300))}"><strong data-fix title="Click to change the name before adding it">${esc(fixed.get(n.name) || n.name)}</strong> <span>${esc(w.before + w.match + w.after)}</span></span><button class="btn" data-add>Add</button><button class="btn" data-not>Not a Name</button></div>` + (likes[i] ? `<div class="newname alike" data-i="${i}"><span class="words"><span>Looks like</span> ${esc(likes[i].name)}</span><button class="btn" data-same>Merge</button><button class="btn" data-differ>Not the Same</button></div>` : "");
    }).join("") +
    (fresh.length > FEW ? `<button class="link" data-more>${allNew ? "Show fewer" : `Show ${fresh.length - FEW} more`}</button>` : "") + "</div>";
  freshNames = shown;
  let h = "";
  for (const [kind, title] of B.KINDS) {
    const pages = B.byName(b.pages.filter(p => p.kind === kind));
    if (!pages.length) continue;
    h += `<h3>${title}</h3>` + pages.map(p => {
      const cs = chaptersFor(p), wrong = B.checks(p, cs).length;
      return `<button class="bible-row" data-page="${esc(p.name)}"><span class="who"><strong>${esc(p.name)}</strong><small>${esc(plain(p.about.split("\n")[0]) || p.known.map(k => k.value).filter(Boolean).join(", "))}</small></span>` +
        (wrong ? `<span class="tocheck">${wrong} to check</span>` : "") + strip(cs) + `</button>`;
    }).join("");
  }
  $("bible-list").innerHTML = h || `<p>No pages yet. Add one from the names above, or with “Add a Page…”.</p>`;
}
let freshNames = [], likes = [], hitChapters = [], wrongs = [];

// The parts of a page you type in. Filled when a page opens or changes some other way, never while you're typing in them.
function fill() {
  const p = thisPage();
  if (!p || !about) return;
  for (const [id, v] of [["bible-when", p.when], ["bible-born", p.born], ["bible-died", p.died]]) if ($(id).value.trim() !== v) $(id).value = v;
  fillKnown(p);
  if (about.page !== p.name || about.state.doc.toString().replace(/^(?:[ \t]*\n)+|\s+$/g, "") !== p.about) {
    about.page = p.name;
    about.setState(makePlainState(p.about, { styled: true, onSave: () => ctx.saveAll(),
      onChange: () => { if (page !== null) change(B.setAbout(text, page, about.state.doc.toString()), true); } }));
  }
}

// What's known: a line to write in for each fact, and under it what the chapters say, word for word.
let quotes = [];
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
// The quotes whose words are still in their chapter, in book order. One that was edited away isn't shown, and comes
// back if the words do.
function liveQuotes(p) {
  const all = names(), paths = ctx.chapters();
  return p.found.map(f => {
    const n = all.indexOf(B.chapterOf(f.chapter, all)), at = n >= 0 && B.findQuote(ctx.text(paths[n]), f.quote);
    return at ? { f, n, path: paths[n], at } : null;
  }).filter(Boolean).sort((x, y) => x.n - y.n);
}
function fillKnown(p) {
  quotes = liveQuotes(p);
  const el = $("bible-known"), usual = p.kind === "character" ? B.USUAL : [], labels = usual.slice();
  for (const { label } of [...p.known, ...quotes.map(q => q.f)]) if (!labels.some(l => same(l, label))) labels.push(label);
  const key = [p.name, ...labels].join("\n");
  if (el.key !== key) {
    el.key = key;
    el.innerHTML = labels.map(l => `<div class="known" data-label="${esc(l)}"><label><span>${esc(l)}</span><textarea rows="1" autocomplete="off"></textarea></label><div class="quotes"></div></div>`).join("");
  }
  for (const row of el.children) {
    const box = row.querySelector("textarea"), k = p.known.find(k => same(k.label, row.dataset.label)), v = k ? k.value : "";
    if (box.value.replace(/\s+/g, " ").trim() !== v) box.value = v;
  }
}
function renderKnown(p) {
  fillKnown(p);
  for (const row of $("bible-known").children) {
    const label = row.dataset.label, k = p.known.find(k => same(k.label, label)), mine = quotes.map((q, i) => ({ ...q, i })).filter(q => same(q.f.label, label));
    row.querySelector(".quotes").innerHTML = mine.map(({ f, i }) => `<div class="quote" data-i="${i}"><small>${esc(f.chapter)}</small>` +
      `<button class="to" data-to title="Go to the passage">“${esc(f.quote)}”</button>` +
      (!(k && k.value.includes(f.quote)) ? `<button class="link" data-use title="Add these words to your own line">Use</button>` : "") +
      `<button class="icon" data-drop aria-label="Take this quote off" title="Take this quote off">×</button></div>`).join("") +
      (k && !k.value && !mine.length ? `<button class="link" data-drop-fact>Take “${esc(label)}” off</button>` : "");
  }
  $("bible-known-hint").hidden = !quotes.length;
}

function renderPage(p) {
  renderAlike(bible());
  const cs = chaptersFor(p), person = p.kind === "character", label = c => `<strong>${esc(c.label)}</strong>`;
  $("bible-title").textContent = p.name;
  $("bible-kind").value = p.kind;
  $("bible-also").innerHTML = p.also.map((a, i) => `<span class="tag">${esc(a)}<button data-drop="${i}" aria-label="Take off ${esc(a)}" title="Take this name off">×</button></span>`).join("") + `<button class="link" data-add-name>Add another name…</button>`;
  const alone = [...B.shortNames(bible().pages)].filter(([, to]) => to === p.name).map(([w]) => `“${w}”`);
  $("bible-short").hidden = !alone.length;
  $("bible-short").textContent = `${listed(alone)} alone ${alone.length > 1 ? "count" : "counts"} too.`;
  $("bible-facts").hidden = $("bible-check-hint").hidden = !person;
  $("bible-event").hidden = p.kind !== "event";
  $("bible-travels").checked = p.travels;
  const odd = [p.born, p.died].filter(v => v && B.yearOf(v) === null);
  $("bible-unread").hidden = !odd.length;
  $("bible-unread").textContent = odd.length ? `Do Tell can't read ${listed(odd.map(v => `“${v}”`))} as a year, so it isn't checked. A year looks like 30 BC, 9 AD or 1910.` : "";
  renderKnown(p);
  wrongs = B.checks(p, cs);
  const n = wrongs.length;
  $("bible-warnings").innerHTML = n ? `<h3>${n === 1 ? "One thing" : n === 2 ? "Two things" : n + " things"} to check</h3>` + wrongs.map((w, i) => {
    const c = w.chapters[0], name = esc(p.name);
    const say = w.kind === "said" ? esc(w.say) : w.kind === "order" ? `${name} died in ${esc(w.died)}, which is before the year of birth, ${esc(w.born)}.`
      : w.kind === "age" ? `${label(c)} gives ${name}'s age as ${w.rough ? "about " : ""}${w.age}. Born in ${esc(p.born)}, ${name} would be ${w.old > 0 ? w.old - 1 + " or " : ""}${w.old} in ${esc(w.year)}.`
      : `${name} ${w.kind === "died" ? "died" : "was born"} in ${esc(w.year)}, but is in ${listed(w.chapters.map(c => `${label(c)} (${esc(c.year)})`))}.`;
    return `<div class="bible-warn" data-i="${i}"><div>${say}</div>` + (w.kind === "order" ? "" :
      `<div class="links">${w.kind === "said" ? "" : `<button class="link" data-go>${w.kind === "age" ? "Go to the Passage" : "Go to " + esc(c.label)}</button>`}<button class="link" data-fine>Not a Problem</button></div>`) + "</div>";
  }).join("") : "";
  hitChapters = cs.filter(c => c.named || c.added);
  $("bible-where").textContent = `Named in ${cs.filter(c => c.named).length} of ${cs.length} chapters`;
  $("bible-hits").innerHTML = hitChapters.map((c, i) => {
    const w = c.named && around(ctx.text(c.path), c.hits[0], 34, 60);
    const year = !person ? "" : `${c.year ? esc(c.year) : "No year"} · `, set = person && (c.byHand || !c.year);
    return `<div class="bible-hit" data-i="${i}"><span class="ch-info">${label(c)}<small>${year}${c.named ? "named " + times(c.named) : "not named"}</small>` +
      (set ? `<button class="link" data-year>${c.byHand ? "Change its year…" : "Set its year…"}</button>` : "") + `</span>` +
      (w ? `<button class="to" data-to>${esc(w.before)}<mark>${esc(w.match)}</mark>${esc(w.after)}</button>`
        : `<span class="grow">Added by you. <button class="link" data-out>Take it off</button></span>`) + "</div>";
  }).join("");
  $("bible-also-in").hidden = hitChapters.length === cs.length;
}

// ---------- what the buttons do ----------
function openPage(name) {
  page = name;
  fill();
  render();
  $("bible").scrollTop = 0;
}
function events() {
  const el = $("bible"), on = (id, what, f) => $(id).addEventListener(what, f);
  for (const b of document.querySelectorAll(".bible-close")) b.addEventListener("click", () => ctx.close());
  el.addEventListener("keydown", e => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    if (page !== null) back(); else ctx.close();
  });
  on("bible-back", "click", back);
  on("bible-add", "click", e => addMenu(e.target, async kind => {
    const r = await showDialog({ title: `New page: ${KIND[kind].toLowerCase()}`, text: "The name as the chapters use it most. Other names can be added on the page.", input: { placeholder: "Name" }, buttons: [{ label: "Add", value: "ok", kind: "primary" }] });
    const name = r.button && r.input.replace(/\s+/g, " ").trim();
    if (!name) return;
    const had = B.pageNamed(bible(), name);
    if (!had) change(B.addPage(text, kind, name));
    openPage(had ? had.name : name);
  }));
  on("bible-new", "click", e => {
    if (e.target.closest("[data-every]")) { everyChapter = !everyChapter; allNew = false; return render(); }
    if (e.target.closest("[data-more]")) { allNew = !allNew; return render(); }
    const row = e.target.closest(".newname"), n = row && freshNames[+row.dataset.i];
    if (!n) return;
    if (e.target.closest("[data-not]")) { change(B.addNotName(text, n.name)); ctx.status(`“${n.name}” won't be offered again. To undo that, take it off the end of “${FILE}”`); }
    if (e.target.closest("[data-add]")) addFound(e.target, n);
    if (e.target.closest("[data-fix]")) fixName(n);
    const like = likes[+row.dataset.i], name = fixed.get(n.name) || n.name;
    if (e.target.closest("[data-differ]")) change(B.addNotSame(text, name, like.name));
    if (e.target.closest("[data-same]")) mergeName(like.name, name);
  });
  on("bible-alike", "click", e => {
    const to = e.target.closest("[data-page]"), row = e.target.closest(".newname"), two = row && pairs[+row.dataset.i];
    if (to) return openPage(to.dataset.page);
    if (two && e.target.closest("[data-differ]")) change(B.addNotSame(text, two[0].name, two[1].name));
    if (two && e.target.closest("[data-merge]")) askMerge(e.target, two[0].name, two[1].name);
  });
  el.addEventListener("click", e => {
    if (!e.target.closest("[data-undo-merge]") || !merged || merged.after !== text) return;
    const { before } = merged;
    merged = null;
    change(before);
  });
  on("bible-merge", "click", e => {
    const p = thisPage(), others = B.byName(bible().pages.filter(q => q !== p));
    if (!others.length) return ctx.status("There's no other page to merge with yet");
    others.sort((x, y) => (y.kind === p.kind) - (x.kind === p.kind));
    popMenu(e.target, others.map(q => ({ label: q.name, run: () => askMerge($("bible-merge"), p.name, q.name) })));
  });
  on("bible-list", "click", e => { const r = e.target.closest("[data-page]"); if (r) openPage(r.dataset.page); });
  on("bible-kind", "change", e => change(B.setKind(text, page, e.target.value)));
  on("bible-rename", "click", rename);
  on("bible-remove", "click", async () => {
    const name = page, r = await showDialog({ title: `Remove the page for “${name}”?`, text: "Its facts and everything written on it go. The chapters aren't changed.", buttons: [{ label: "Remove", value: "ok", kind: "danger" }] });
    if (!r.button) return;
    page = null;
    change(B.removePage(text, name));
  });
  on("bible-also", "click", async e => {
    const p = thisPage(), drop = e.target.closest("[data-drop]");
    if (drop) return change(B.setFacts(text, page, "Also called", p.also.filter((_, i) => i !== +drop.dataset.drop)));
    if (!e.target.closest("[data-add-name]")) return;
    const r = await showDialog({ title: `Another name for “${p.name}”`, text: "A short name, a full name, a nickname or a title. It counts as the same one everywhere.", input: { placeholder: "Name" }, buttons: [{ label: "Add", value: "ok", kind: "primary" }] });
    if (r.button && r.input) addName(p.name, r.input);
  });
  for (const [id, fact] of [["bible-when", "When"], ["bible-born", "Born"], ["bible-died", "Died"]]) on(id, "input", e => change(B.setFacts(text, page, fact, [e.target.value]), true));
  on("bible-travels", "change", e => change(B.setFacts(text, page, "Moves through time", e.target.checked ? ["yes"] : [])));
  on("bible-known", "input", e => { const row = e.target.closest(".known"); if (row) change(B.setKnown(text, page, row.dataset.label, e.target.value), true); });
  on("bible-known", "keydown", e => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();   // each fact is one line, so Return goes to the next
    const all = [...$("bible-known").querySelectorAll("textarea")], next = all[all.indexOf(e.target) + 1];
    if (next) next.focus();
  });
  on("bible-known", "click", e => {
    const row = e.target.closest(".known"), q = e.target.closest(".quote"), f = q && quotes[+q.dataset.i];
    if (e.target.closest("[data-drop-fact]")) return change(B.dropKnown(text, page, row.dataset.label));
    if (!f) return;
    if (e.target.closest("[data-to]")) go(f.path, f.at);
    if (e.target.closest("[data-drop]")) change(B.dropFound(text, page, f.f));
    if (e.target.closest("[data-use]")) {
      const had = thisPage().known.find(k => same(k.label, row.dataset.label));
      change(B.setKnown(text, page, row.dataset.label, [had && had.value, f.f.quote].filter(Boolean).join("; ")));
      row.querySelector("textarea").focus();
    }
  });
  on("bible-add-fact", "click", async () => {
    const name = page, r = await showDialog({ title: "Another fact", text: "What to call it, such as Voice, Scar, Drives or Afraid of. You write the fact itself on the page.", input: { placeholder: "Name of the fact" }, buttons: [{ label: "Add", value: "ok", kind: "primary" }] });
    const label = r.button && r.input.replace(/[:“”\s]+/g, " ").trim();
    if (!label || page !== name) return;
    if (!thisPage().known.some(k => same(k.label, label))) change(B.setKnown(text, name, label, ""));
    const row = [...$("bible-known").children].find(d => same(d.dataset.label, label));
    if (row) row.querySelector("textarea").focus();
  });
  // A click in the blank space under the text puts the cursor at its end.
  on("bible-about", "mousedown", e => {
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    about.dispatch({ selection: { anchor: about.state.doc.length } });
    about.focus();
  });
  on("bible-warnings", "click", e => {
    const box = e.target.closest(".bible-warn"), w = box && wrongs[+box.dataset.i];
    if (!w) return;
    if (e.target.closest("[data-fine]")) change(B.setFacts(text, page, "Not a problem", [...thisPage().fine, ...w.keys]));
    if (e.target.closest("[data-go]")) { const c = w.chapters[0]; go(c.path, w.kind === "age" ? w : c.hits[0]); }
  });
  on("bible-hits", "click", e => {
    const row = e.target.closest(".bible-hit"), c = row && hitChapters[+row.dataset.i];
    if (!c) return;
    if (e.target.closest("[data-to]")) go(c.path, c.hits[0]);
    if (e.target.closest("[data-year]")) askYear(c);
    if (e.target.closest("[data-out]")) change(B.setFacts(text, page, "Also in", thisPage().alsoIn.filter(t => B.chapterOf(t, names()) !== c.name)));
  });
  on("bible-also-in", "click", e => {
    const p = thisPage();
    popMenu(e.target, chaptersFor(p).filter(c => !c.named && !c.added).map(c => ({ label: c.label, run: () => change(B.setFacts(text, p.name, "Also in", [...p.alsoIn, c.title])) })));
  });
}
function back() { page = null; render(); $("bible").scrollTop = 0; }
// A name from the box of new names, as you corrected it if you did.
function addFound(anchor, n) {
  const name = fixed.get(n.name) || n.name;
  addMenu(anchor, async kind => {
    const other = B.pageNamed(bible(), name);
    if (other) return taken(name, other);
    change(B.addPage(text, kind, name, name === n.name ? n.also : n.also.filter(w => name.split(" ").includes(w))));
    ctx.status(`Added a page for “${name}”`);
  }, name, () => fixName(n));
}
// The box offered only part of a name, or too much: type the right one, then say what it is.
async function fixName(n) {
  const w = around(n.sample.line, n.sample, 60, 60);
  const r = await showDialog({ title: "Change the name", text: `Found in: “${(w.before + w.match + w.after).trim()}” Type the whole name as the chapters have it.`, input: { value: fixed.get(n.name) || n.name }, buttons: [{ label: "Next", value: "ok", kind: "primary" }] });
  const name = r.button && r.input.replace(/\s+/g, " ").trim();
  if (!name) return;
  if (name === n.name) fixed.delete(n.name); else fixed.set(n.name, name);
  render();
  const i = freshNames.findIndex(f => f.name === n.name), row = i >= 0 && document.querySelector(`.newname[data-i="${i}"] [data-add]`);
  if (row) addFound(row, freshNames[i]);
}
// What kind of page, or, for a name found in the text, whose other name it is.
function addMenu(anchor, run, name, fix) {
  const pages = B.byName(bible().pages);
  popMenu(anchor, [...Object.entries(KIND).map(([k, label]) => ({ label, run: () => run(k) })),
    ...(fix || (name && pages.length) ? ["-"] : []), ...(fix ? [{ label: "Change the Name First…", run: fix }] : []),
    ...(name && pages.length ? [{ label: "Another Name for…", run: () => popMenu(anchor.isConnected ? anchor : $("bible-new"), pages.map(p => ({ label: p.name, run: () => addName(p.name, name) }))) }] : [])]);
}
// Two pages into one: the only question is which name it goes by.
function askMerge(anchor, a, b) {
  popMenu(anchor, [[a, b], [b, a]].map(([keep, drop]) => ({ label: `Call it “${keep}”`, run: () => {
    const was = text, after = B.mergePages(text, keep, drop);
    if (after === was) return;
    merged = { before: was, after, say: `Merged “${drop}” into “${keep}”.` };
    if (page !== null) page = keep;
    change(after);
  } })));
}
// A new name that's another name for a page there is.
async function mergeName(to, name) {
  const was = text;
  await addName(to, name);
  if (text === was) return;
  merged = { before: was, after: text, say: `“${name}” is now another name for “${to}”.` };
  render();
}
async function addName(to, name) {
  const p = B.findPage(bible(), to), other = B.pageNamed(bible(), name);
  if (other) { if (other !== p) await taken(name, other); return; }
  change(B.setFacts(text, to, "Also called", [...p.also, name]));
}
const taken = (name, other) => showDialog({ title: `“${name}” is already on another page`, text: `It belongs to the page for “${other.name}”. Take it off there first.`, buttons: [{ label: "OK", value: "ok", kind: "primary" }] });
async function rename() {
  const old = page, r = await showDialog({ title: `Rename “${old}”`, text: "Only the page's name changes. The chapters aren't changed.", input: { value: old }, buttons: [{ label: "Rename", value: "ok", kind: "primary" }] });
  const name = r.button && r.input.replace(/\s+/g, " ").trim();
  if (!name || name === old) return;
  const other = B.pageNamed(bible(), name);
  if (other && other.name !== old) return taken(name, other);
  const t = B.renamePage(text, old, name);
  page = about.page = name;
  change(t);
}
async function askYear(c) {
  for (let value = c.byHand ? c.year : "", again = false; ;) {
    const r = await showDialog({ title: `What year is “${B.titleOf(c.name)}” set in?`, input: { value, placeholder: "Year" }, buttons: [{ label: "Set", value: "ok", kind: "primary" }],
      text: (again ? `Do Tell can't read “${value}” as a year. ` : "") + "Such as 30 BC, 9 AD or 1910. It's kept in the wiki, not in the chapter, and counts for every page." + (c.byHand ? " Leave it empty to take it off." : "") });
    if (!r.button) return;
    value = r.input; again = true;
    if (!value || B.yearOf(value) !== null) return change(B.setYear(text, c.name, names(), value));
  }
}
// Opens the chapter if need be, and selects the words in the middle of the page.
let going = false;
async function go(path, at) {
  if (going) return;
  going = true;
  const asked = ctx.finds();
  try {
    if (path !== ctx.current()) await ctx.openChapter(path);
    if (asked !== ctx.finds()) return;   // ⌘F was pressed while the chapter opened: the cursor stays in the search box
    const v = ctx.view();
    if (path !== ctx.current() || !at || at.to > v.state.doc.length) return;
    v.dispatch({ selection: { anchor: at.from, head: at.to }, effects: EditorView.scrollIntoView(at.from, { y: "center" }) });
    v.focus();
  } finally { going = false; }
}

// ---------- what a chapter says, for the step "Update the Wiki" on the 1st Draft tab ----------
// Everything the step needs. Nothing is put on a page until it's added there.
export const wikiStep = {
  ready: () => ready,
  // who: Map(quote -> page), who you said it is.
  list(path, who) {
    const all = names(), t = ctx.text(path);
    return suggestions(t, B.headingFor(nameOf(path), all), bible(), findNames(), who);
  },
  // Every character, the ones named in the chapter first: [[names], [names]].
  people(path) {
    const { hits } = look(path), who = B.byName(bible().pages.filter(p => p.kind === "character")).map(p => p.name);
    return [who.filter(n => hits.has(n)), who.filter(n => !hits.has(n))];
  },
  noPage: path => B.newNames([ctx.text(path)], ctx.chapters().map(p => ctx.text(p)), bible()).length,
  add(path, s) {
    const title = B.headingFor(nameOf(path), names()), r = B.addFound(text, [{ page: s.page, label: s.label, quote: s.quote, chapter: title }], [...ctx.chapters().map(p => ({ title: B.headingFor(nameOf(p), names()), text: ctx.text(p) }))]);
    return this.put(r.added.length ? r.text : text);
  },
  skip(path, s) { return this.put(B.skipQuote(text, s.quote, B.headingFor(nameOf(path), names()))); },
  // Changes the wiki, and gives back what undoes it for as long as nothing else has changed since.
  put(t) {
    const before = text;
    change(t);
    return before === text ? null : { live: () => text === t, undo: () => { if (text === t) change(before); } };
  },
  go(path, quote) { return go(path, B.findQuote(ctx.text(path), quote)); },
  open(name) { ctx.open(); if (name) openPage(name); else if (page !== null) back(); },
};

// ---------- the card: right-click a name in the chapter ----------
let card = null;
export function showCard(e, view) {
  if (!ready || !bible().pages.length) return false;
  const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
  if (pos === null) return false;
  const line = view.state.doc.lineAt(pos), hit = findNames()(line.text).find(h => pos >= line.from + h.from && pos <= line.from + h.to);
  if (!hit) return false;
  // With more than the name selected, the usual menu (Cut, Copy…) is what's wanted.
  const s = view.state.selection.main;
  if (!s.empty && pos >= s.from && pos <= s.to && (s.from < line.from + hit.from || s.to > line.from + hit.to)) return false;
  e.preventDefault();
  closeCard();
  const p = B.findPage(bible(), hit.page), cs = chaptersFor(p), n = B.checks(p, cs).length;
  const words = plain(p.about), short = words.length > 320 ? words.slice(0, 320).replace(/\s\S*$/, "") + "…" : words;
  const facts = p.kind === "event" ? p.when : p.kind !== "character" ? "" : [p.born && "born " + p.born, p.died && "died " + p.died].filter(Boolean).join(", ");
  // Your own words for each fact, or what the chapters say where you haven't written any.
  const order = l => (B.USUAL.findIndex(u => same(u, l)) + 1) || 99;
  const live = liveQuotes(p).map(q => q.f), known = [...new Set([...p.known, ...live].map(k => k.label.toLowerCase()))].sort((x, y) => order(x) - order(y)).map(l => {
    const k = p.known.find(k => k.label.toLowerCase() === l), f = live.filter(f => f.label.toLowerCase() === l);
    return k && k.value ? `<dt>${esc(k.label)}</dt><dd>${esc(k.value)}</dd>` : f.length ? `<dt>${esc(f[0].label)}</dt><dd>${f.map(f => `“${esc(f.quote)}” <small>${esc(f.chapter)}</small>`).join("<br>")}</dd>` : "";
  }).join("");
  card = document.createElement("div");
  card.className = "bible-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", p.name);
  card.innerHTML = `<h4>${esc(p.name)}</h4><p class="kind">${KIND[p.kind]}${facts ? " · " + esc(facts) : ""}</p>` + (known ? `<dl>${known}</dl>` : "") + (short ? `<p class="about">${esc(short)}</p>` : "") +
    (n ? `<p><span class="tocheck">${n} to check</span></p>` : "") + `<div>Named in ${cs.filter(c => c.named).length} of ${cs.length} chapters</div>${strip(cs)}<button class="btn">Open This Page</button>`;
  document.body.append(card);
  card.style.left = Math.max(8, Math.min(e.clientX - 14, innerWidth - card.offsetWidth - 8)) + "px";
  const below = e.clientY + 16;
  card.style.top = Math.max(8, below + card.offsetHeight + 8 > innerHeight ? e.clientY - card.offsetHeight - 16 : below) + "px";
  card.querySelector(".btn").addEventListener("click", () => { closeCard(); ctx.open(); openPage(p.name); });
  setTimeout(() => { document.addEventListener("pointerdown", outside, true); document.addEventListener("keydown", escape, true); document.addEventListener("scroll", closeCard, true); });
  return true;
}
const outside = e => { if (card && !card.contains(e.target)) closeCard(); };
const escape = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); } closeCard(); };
function closeCard() {
  if (card) card.remove();
  card = null;
  document.removeEventListener("pointerdown", outside, true);
  document.removeEventListener("keydown", escape, true);
  document.removeEventListener("scroll", closeCard, true);
}
