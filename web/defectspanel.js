// The Defects tab: the open chapter's list of things to fix. Paste a list in (from an editor, a reader,
// or an AI you asked to proofread), then tick each defect off as fixed, or mark it "kept as is" when you
// disagree and are leaving the passage alone. The count at the top says how many are still open.
// Wording in quotes is looked up in the chapter: click it to go there.
// The list itself is plain text at the bottom of the chapter's breakdown sheet file (see defects.js and sheet.js).

import { parseDefects, setState, removeDefects, addDefects, parsePaste, quotesIn, prepare, locate } from "./defects.js";
import { defectsText, setDefectsText, sheetUnsaved } from "./sheet.js";
import { setMarks, marksChanged, showMark } from "./marks.js";
import { EditorView } from "./vendor/codemirror.js";
import { popMenu } from "./dialog.js";

let ctx = null;      // { el, view(), current(), label(path), store, changed() } from app.js
let open = false;
let rows = [];       // what's listed now: [{ state, text, quotes: [{ from, to, phrase, at }] }]
let said = "";       // what the last "Add" did, shown under the box
let pasting = false; // the box for pasting a list is open
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function initDefects(c) {
  ctx = c;
  const list = $("defects-list");
  list.addEventListener("click", e => {
    const row = e.target.closest(".defect");
    if (!row) return;
    const i = +row.dataset.i, d = rows[i];
    if (e.target.closest(".box")) return change(i, d.state === "open" ? "fixed" : "open");
    if (e.target.closest("[data-act='keep']")) return change(i, "kept");
    if (e.target.closest(".more")) return menu(i, e.target.closest(".more"));
    const q = e.target.closest("[data-q]");
    goTo(q ? d.quotes[+q.dataset.q] : d.quotes.find(x => x.at));
  });
  list.addEventListener("keydown", e => {
    const q = e.target.closest("[data-q]");
    if (q && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); q.click(); }
  });
  list.addEventListener("contextmenu", e => {
    const row = e.target.closest(".defect");
    if (row) { e.preventDefault(); menu(+row.dataset.i, { x: e.clientX, y: e.clientY }); }
  });
  $("defects-open-paste").addEventListener("click", () => { pasting = true; said = ""; render(); $("defects-text").focus(); });
  $("defects-cancel").addEventListener("click", () => { pasting = false; $("defects-text").value = ""; render(); });
  $("defects-add").addEventListener("click", add);
  $("defects-clear").addEventListener("click", clearHandled);
  $("defects-show-handled").addEventListener("change", e => { ctx.store.set("defects-hide-handled", e.target.checked ? "0" : "1"); render(); });
}

// The marks in the chapter show only while the Defects tab is open.
export function setDefectsOpen(on) {
  open = on;
  $("defects").hidden = !on;
  showMark("defect", on);
  const v = ctx.view();
  if (v) v.dispatch({ effects: marksChanged.of(null) });
  if (on) refreshDefects();
}

// Reads the open chapter's list again and looks its quoted wording up in the chapter as it is now.
export function refreshDefects() {
  const v = ctx && ctx.view(), path = ctx && ctx.current();
  if (!open || !v || !path) return;
  const hay = prepare(v.state.doc.toString());
  rows = parseDefects(defectsText(path) || "").map(d => ({ ...d, quotes: quotesIn(d.text).map(q => ({ ...q, at: locate(hay, q.phrase) })) }));
  // In the chapter: the first quoted wording of each defect that is still open.
  const marks = rows.filter(d => d.state === "open" && d.quotes[0] && d.quotes[0].at).map(d => d.quotes[0].at);
  v.dispatch({ effects: setMarks.of({ defect: marks }) });
  render();
}
// Just the heading: its • comes and goes as the list is changed and saved.
export function refreshDefectsMark() {
  if (!open || !ctx.current()) return;
  $("defects-name").textContent = "Defects - " + ctx.label(ctx.current()) + (sheetUnsaved(ctx.current()) ? " •" : "");
}

function render() {
  const total = rows.length, left = rows.filter(d => d.state === "open").length;
  const fixed = rows.filter(d => d.state === "fixed").length, kept = total - left - fixed;
  const hide = ctx.store.get("defects-hide-handled") === "1";
  refreshDefectsMark();
  $("defects-count").textContent = !total ? "No defects are listed for this chapter."
    : left ? `${left} of ${total} open`
    : `All ${total} handled: ${fixed} fixed, ${kept} kept as is`;
  $("defects-count").classList.toggle("done", total > 0 && !left);
  $("defects-list").innerHTML = rows.map((d, i) => {
    if (hide && d.state !== "open") return "";
    let h = "", at = 0;
    d.quotes.forEach((q, j) => {
      h += esc(d.text.slice(at, q.from));
      const words = esc(d.text.slice(q.from, q.to));
      h += q.at ? `<span class="q" data-q="${j}" role="link" tabindex="0" title="Go to this in the chapter">${words}</span>`
        : `<span class="gone" title="This wording isn't in the chapter now">${words}</span>`;
      at = q.to;
    });
    h += esc(d.text.slice(at));
    const box = d.state === "fixed" ? ["true", "Fixed. Click to open it again."] : d.state === "kept" ? ["mixed", "Kept as is. Click to open it again."] : ["false", "Tick this when you've fixed it"];
    return `<div class="defect ${d.state}" data-i="${i}">` +
      `<button class="box" role="checkbox" aria-checked="${box[0]}" aria-label="${box[1]}" title="${box[1]}"></button>` +
      `<div class="what"><p>${h}</p>` +
      (d.state === "open" ? `<button class="link" data-act="keep" title="You disagree, or you're leaving this passage as it is">Keep as is</button>`
        : d.state === "kept" ? `<span class="tag">Kept as is</span>` : "") + `</div>` +
      `<button class="more" aria-label="More for this defect" title="More">⋯</button></div>`;
  }).join("");
  const handled = total - left;
  $("defects-handled-row").hidden = !handled;
  $("defects-show-handled").checked = !hide;
  $("defects-clear").hidden = !handled;
  $("defects-clear").textContent = `Remove the ${plural(handled, "handled one")} from the list`;
  const box = pasting || !total;
  $("defects-paste").hidden = !box;
  $("defects-open-paste").hidden = box;
  $("defects-cancel").hidden = !total;
  $("defects-said").textContent = said;
  $("defects-said").hidden = !said;
  ctx.changed();
}

// Selects the wording in the chapter and brings it into view.
function goTo(q) {
  const v = ctx.view();
  if (!v || !q || !q.at) return;
  v.dispatch({ selection: { anchor: q.at.from, head: q.at.to }, effects: EditorView.scrollIntoView(q.at.from, { y: "center" }) });
  v.focus();
}

function write(text) { setDefectsText(ctx.current(), text); refreshDefects(); }
function change(i, state) { write(setState(defectsText(ctx.current()) || "", i, state)); }
function menu(i, anchor) {
  const d = rows[i];
  popMenu(anchor, [
    { label: "Fixed", disabled: d.state === "fixed", run: () => change(i, "fixed") },
    { label: "Keep as Is", disabled: d.state === "kept", run: () => change(i, "kept") },
    { label: "Open Again", disabled: d.state === "open", run: () => change(i, "open") }, "-",
    { label: "Remove from the List", run: () => write(removeDefects(defectsText(ctx.current()) || "", [i])) },
  ]);
}
function add() {
  const box = $("defects-text"), p = parsePaste(box.value);
  if (!p.items.length) { said = "Nothing to add yet. Paste or type a list above, one defect to a line."; return render(); }
  const r = addDefects(defectsText(ctx.current()) || "", p.items);
  said = (r.added ? `Added ${r.added}.` : "Nothing new to add.") +
    (r.already ? ` ${r.already === 1 ? "1 was" : r.already + " were"} already in the list.` : "") +
    (p.skipped ? ` ${plural(p.skipped, "line")} that ${p.skipped === 1 ? "wasn't" : "weren't"} part of a bullet ${p.skipped === 1 ? "was" : "were"} left out.` : "");
  box.value = "";
  pasting = false;
  write(r.text);
}
function clearHandled() {
  const which = rows.map((d, i) => (d.state === "open" ? -1 : i)).filter(i => i >= 0);
  if (!which.length || !confirm(`Remove the ${plural(which.length, "handled defect")} from this chapter's list?\n\nThe open ones stay.`)) return;
  write(removeDefects(defectsText(ctx.current()) || "", which));
}
// When another chapter opens, start clean.
export function resetDefects() { said = ""; pasting = false; if ($("defects-text")) $("defects-text").value = ""; }
