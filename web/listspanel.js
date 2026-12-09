// The Word lists panel: every group in Review Patterns.md as a row of tags.
// Click a tag to change it, × to delete it, type in the box to add.
// Each change is saved straight to the file and the colors update at once.

import { readLists, addWord, removeWord, renameWord, MY_WORDS } from "./wordlists.js";

let ctx = null; // {el, text(), path(), edit(op)}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function initLists(c) {
  ctx = c;
  const el = ctx.el;
  el.addEventListener("click", e => {
    const del = e.target.closest("[data-del]");
    if (del) { const t = del.closest("[data-g]"); return ctx.edit(x => removeWord(x, t.dataset.g, t.dataset.w)); }
    const tag = e.target.closest(".tag[data-w]");
    if (tag && !tag.querySelector("input")) return startEdit(tag);
  });
  el.addEventListener("keydown", e => {
    const add = e.target.closest("input[data-add]");
    if (add && e.key === "Enter") {
      e.preventDefault();
      // Several at once is fine: "glanc*, peer*" adds two.
      const words = add.value.split(",").map(w => w.trim()).filter(Boolean);
      const g = add.dataset.add;
      add.value = "";
      ctx.edit(x => words.reduce((acc, w) => { const r = addWord(acc.text, g, w); return { text: r.text, changed: acc.changed || r.changed, note: r.note || acc.note }; },
        { text: x, changed: false }));
    }
  });
}

function startEdit(tag) {
  const g = tag.dataset.g, old = tag.dataset.w;
  tag.innerHTML = `<input value="${esc(old)}" size="${Math.max(4, old.length + 1)}">`;
  const input = tag.querySelector("input");
  input.focus(); input.select();
  let done = false;
  const finish = save => {
    if (done) return; done = true;
    const v = input.value.trim();
    if (save && v !== old) ctx.edit(x => renameWord(x, g, old, v));
    else render();
  };
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    if (e.key === "Escape") { e.preventDefault(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
}

export function render() {
  if (!ctx || ctx.el.hidden) return;
  const text = ctx.text();
  const groups = text == null ? [] : readLists(text);
  if (!groups.some(g => g.name === MY_WORDS)) groups.push({ name: MY_WORDS, color: "#b8ecf2", words: [], regex: [], isNew: true });
  const path = ctx.path() || "Review Patterns.md";
  const where = path.startsWith("../") ? " (in the folder above the book)" : path.includes("/") ? ` (in ${esc(path.split("/").slice(0, -1).join("/"))})` : " (in the book folder)";
  let h = `<p class="hint">These are the lists in <b>Review Patterns.md</b>${where}. Pattern Review uses the same file. ` +
    `Click a word to change it, × to remove it, or type in a box and press Return to add (a * at the end matches any ending, so hesitat* finds hesitate and hesitated). ` +
    `To flag a word from the text, right-click it or press ⇧⌘M; it goes into “${MY_WORDS}”.</p><div class="groups">`;
  for (const g of groups) {
    h += `<div class="group"><h3><span class="swatch" style="background:${esc(g.color)}"></span>${esc(g.name)} <small>${g.words.length} ${g.words.length === 1 ? "entry" : "entries"}</small></h3><div class="tags">`;
    h += g.words.map(w => `<span class="tag" data-g="${esc(g.name)}" data-w="${esc(w)}" title="Click to change">${esc(w)}<button data-del title="Remove">×</button></span>`).join("");
    h += `<input data-add="${esc(g.name)}" placeholder="add a word…" size="14"></div>`;
    if (g.regex.length) h += `<p class="hint">Also ${g.regex.length} advanced pattern${g.regex.length > 1 ? "s" : ""} (“regex:” lines), which you can change in the file itself.</p>`;
    if (g.name === MY_WORDS) h += `<p class="hint">Your own words to catch and cut. Tell highlights them in every chapter. This is separate from the spelling dictionary.</p>`;
    if (g.isNew) h += `<p class="hint">This list doesn't exist yet. Adding a word creates it at the end of the file.</p>`;
    h += `</div>`;
  }
  ctx.el.querySelector(".panel-body").innerHTML = h + `</div>`;
}
