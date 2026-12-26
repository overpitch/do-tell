// The Word lists panel: Do Tell's own lists, shared by all your books, as rows of tags.
// Below them, this book's dictionary: the spelling words for this book only (see bookwords.js).
// Click a tag to change it, × to delete it, type in the box to add. Lists can be
// added, renamed, recolored, moved and deleted here too. Every change is saved at once.

import * as L from "./lists.js";
import { showDialog } from "./dialog.js";
import { key } from "./platform.js";

let ctx = null; // {el, groups(), edit(op, opts), exportLists(), dict: {title(), words(), add(words), remove(word), export(), import()}}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const SHOW = 40; // tags shown before "…and N more"
const opened = new Set(); // lists whose every tag is shown

export function initLists(c) {
  ctx = c;
  const el = ctx.el;
  el.addEventListener("click", async e => {
    const t = e.target;
    const gEl = t.closest("[data-list]"), g = gEl && gEl.dataset.list;
    if (t.closest("#new-list")) {
      const r = await showDialog({ title: "New list", text: "Pick a name; you can add words once it's made.", input: { placeholder: "List name" }, buttons: [{ label: "Create", value: "ok", kind: "primary" }] });
      if (r.button && r.input) ctx.edit(x => L.newList(x, r.input));
      return;
    }
    if (t.closest("#export-lists")) return ctx.exportLists();
    if (t.closest("#export-dict")) return ctx.dict.export();
    if (t.closest("#import-dict")) return ctx.dict.import();
    const dictDel = t.closest(".dict [data-del]");
    if (dictDel) return ctx.dict.remove(dictDel.closest(".tag").dataset.w);
    if (t.closest(".dict [data-more-tags]")) { opened.add(":dict"); return render(); }
    const del = t.closest("[data-del]");
    if (del) { const tag = del.closest(".tag"); return ctx.edit(x => (tag.dataset.ex ? L.removeExcept(x, g, tag.dataset.w) : L.removeWord(x, g, tag.dataset.w))); }
    if (t.closest("[data-more-tags]")) { opened.add(g + (t.closest(".except") ? ":ex" : "")); return render(); }
    const act = t.closest("[data-act]");
    if (act) {
      const a = act.dataset.act;
      if (a === "up" || a === "down") return ctx.edit(x => L.moveList(x, g, a === "up" ? -1 : 1));
      if (a === "rename") {
        const r = await showDialog({ title: `Rename “${g}”`, input: { value: g }, buttons: [{ label: "Rename", value: "ok", kind: "primary" }] });
        if (r.button && r.input) ctx.edit(x => L.renameList(x, g, r.input));
        return;
      }
      if (a === "delete") {
        const n = ctx.groups().find(x => x.name === g).words.length;
        const r = await showDialog({ title: `Delete the list “${g}”?`,
          text: (n ? `Its ${n} ${n === 1 ? "word goes" : "words go"} with it, and this can't be undone.` : "It has no words yet.") + " Export… first if you want to keep a copy.",
          buttons: [{ label: "Delete List", value: "del", kind: "danger" }] });
        if (r.button === "del") ctx.edit(x => L.deleteList(x, g));
        return;
      }
    }
    const sw = t.closest(".swatch.big");
    if (sw) return colors(sw, g);
    const tag = t.closest(".tag[data-w]");
    if (tag && !tag.querySelector("input") && !tag.dataset.ex) return startEdit(tag, g);
  });
  el.addEventListener("change", e => {
    const ly = e.target.closest("input[data-ly]");
    if (ly) ctx.edit(x => L.setLy(x, ly.dataset.ly, ly.checked));
  });
  el.addEventListener("keydown", e => {
    const dictAdd = e.target.closest("input[data-add-dict]");
    if (dictAdd && e.key === "Enter") {
      e.preventDefault();
      const v = dictAdd.value; dictAdd.value = "";
      return ctx.dict.add(v);
    }
    const add = e.target.closest("input[data-add], input[data-add-ex]");
    if (!add || e.key !== "Enter") return;
    e.preventDefault();
    // Several at once is fine: "glanc*, peer*" adds two.
    const words = add.value.split(",").map(w => w.trim()).filter(Boolean);
    const g = add.dataset.add || add.dataset.addEx, fn = add.dataset.add ? L.addWord : L.addExcept;
    add.value = "";
    ctx.edit(x => words.reduce((acc, w) => { const r = fn(acc.groups, g, w); return { groups: r.groups, changed: acc.changed || r.changed, note: r.note || acc.note }; },
      { groups: x, changed: false }), { focus: (add.dataset.add ? "add:" : "ex:") + g });
  });
}

function colors(sw, g) {
  document.querySelectorAll(".colors").forEach(c => c.remove());
  const cur = ctx.groups().find(x => x.name === g).color.toLowerCase();
  const box = document.createElement("div");
  box.className = "colors";
  box.innerHTML = L.SWATCHES.map(c => `<span data-c="${c}" class="${c === cur ? "on" : ""}" style="background:${c}" title="${c}"></span>`).join("");
  const group = sw.closest(".group");
  group.appendChild(box);
  box.style.top = sw.getBoundingClientRect().bottom - group.getBoundingClientRect().top + 6 + "px";
  box.style.left = sw.getBoundingClientRect().left - group.getBoundingClientRect().left - 4 + "px";
  const close = ev => { if (!box.contains(ev.target)) { box.remove(); document.removeEventListener("pointerdown", close, true); } };
  setTimeout(() => document.addEventListener("pointerdown", close, true));
  box.addEventListener("click", ev => {
    const c = ev.target.closest("[data-c]");
    if (!c) return;
    box.remove(); document.removeEventListener("pointerdown", close, true);
    ctx.edit(x => L.setColor(x, g, c.dataset.c));
  });
}

function startEdit(tag, g) {
  const old = tag.dataset.w;
  tag.innerHTML = `<input value="${esc(old)}" size="${Math.max(4, old.length + 1)}">`;
  const input = tag.querySelector("input");
  input.focus(); input.select();
  let done = false;
  const finish = save => {
    if (done) return; done = true;
    const v = input.value.trim();
    if (save && v !== old) ctx.edit(x => L.renameWord(x, g, old, v));
    else render();
  };
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    if (e.key === "Escape") { e.preventDefault(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
}

function tags(words, key, ex, tip = "Click to change") {
  words = words.slice().sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }));   // always A to Z, capitals ignored
  const all = opened.has(key) || words.length <= SHOW + 5;
  const shown = all ? words : words.slice(0, SHOW);
  return shown.map(w => `<span class="tag" data-w="${esc(w)}"${ex ? ' data-ex="1"' : ` title="${tip}"`}>${esc(w)}<button data-del title="Remove">×</button></span>`).join("") +
    (all ? "" : `<button class="link" data-more-tags>…and ${words.length - SHOW} more</button>`);
}

// This book's dictionary: a section of its own, because it belongs to the book and is about spelling, not colors.
function dictionary() {
  const words = ctx.dict.words();
  return `<section class="dict" id="dict"><h3>This Book's Dictionary <small>${words.length} ${words.length === 1 ? "word" : "words"} · spelling, for “${esc(ctx.dict.title())}” only</small>` +
    `<span class="act"><button class="link" id="import-dict" title="Add the words from another book's dictionary, or any list of words">Import…</button>` +
    `<button class="link" id="export-dict" title="Save a copy of this list, to import into another book">Export…</button></span></h3>` +
    `<p class="hint">The spell check accepts these words in this book and in no other. They are never colored. Capitals don't matter, and “optio” also covers “optio's”. ` +
    `Right-click an underlined word in the text to add it, or type here and press Return (commas for several). Names with a page in the Wiki are accepted too, without being listed here.</p>` +
    `<div class="tags">${words.length ? tags(words, ":dict", false, "In this book's dictionary") : ""}<input data-add-dict="1" placeholder="add a word…" size="14" spellcheck="false"></div>` +
    `<p class="hint">Kept in “Book Dictionary.md” in the book's folder. Export… saves a copy; in a sequel, Import… adds its words to the ones already there.</p></section>`;
}

export function render(focus) {
  if (!ctx || ctx.el.hidden) return;
  const groups = ctx.groups().slice();
  if (!groups.some(g => g.name === L.MY_WORDS)) groups.push({ name: L.MY_WORDS, color: "#b8ecf2", words: [], ly: null, advanced: [], isNew: true });
  let h = `<div class="tools"><button id="new-list">+ New List</button><button id="export-lists" title="Save a copy of these lists as a Review Patterns.md file">Export…</button>` +
    `<span class="hint">${ctx.about ? ctx.about() + " " : ""}Click a word to change it, × to remove it, or type in a box and press Return. A * at the end matches any ending, so hesitat* finds hesitate and hesitated. ` +
    `Right-click a word in the text (or press ${key("mod+shift+M")}) to put it in “${L.MY_WORDS}”.</span></div><div class="groups">`;
  groups.forEach((g, i) => {
    const count = g.words.length + (g.ly ? " + every “-ly” word" : "");
    h += `<div class="group" data-list="${esc(g.name)}"><h3><span class="swatch big" title="Change this list's color" style="background:${esc(g.color)}"></span>${esc(g.name)} <small>${count}</small>` +
      (g.isNew ? "" : `<span class="act"><button class="link" data-act="up" title="Move this list up"${i === 0 ? " disabled" : ""}>↑</button><button class="link" data-act="down" title="Move this list down"${i === groups.length - 1 || groups[i + 1].isNew ? " disabled" : ""}>↓</button>` +
      `<button class="link" data-act="rename">Rename</button><button class="link" data-act="delete">Delete</button></span>`) + `</h3>`;
    h += `<div class="tags">${tags(g.words, g.name, false)}<input data-add="${esc(g.name)}" placeholder="add a word…" size="14"></div>`;
    if (g.ly || g.name === "Adverbs") {
      h += `<label class="switch lysw"><input type="checkbox" data-ly="${esc(g.name)}"${g.ly ? " checked" : ""}><i></i> Also every word ending in “-ly”${g.ly ? ", except these:" : ""}</label>`;
      if (g.ly) h += `<div class="tags except">${tags(g.ly.except, g.name + ":ex", true)}<input data-add-ex="${esc(g.name)}" placeholder="add an exception…" size="16"></div>`;
    }
    if (g.advanced.length) h += `<p class="hint">Also ${g.advanced.length} advanced pattern${g.advanced.length > 1 ? "s" : ""}, kept as ${g.advanced.length > 1 ? "they were" : "it was"}. Export… shows ${g.advanced.length > 1 ? "them" : "it"} as “regex:” lines.</p>`;
    if (g.name === L.MY_WORDS) h += `<p class="hint">Your own words to catch and cut. Separate from the spelling dictionary.</p>`;
    if (g.isNew) h += `<p class="hint">Adding a word creates this list.</p>`;
    h += `</div>`;
  });
  ctx.el.querySelector(".panel-body").innerHTML = h + `</div>` + dictionary();
  if (focus) {
    const i = focus.indexOf(":"), kind = focus.slice(0, i), g = focus.slice(i + 1);
    if (kind === "dict") return ctx.el.querySelector("input[data-add-dict]")?.focus();
    const inp = [...ctx.el.querySelectorAll(kind === "add" ? "input[data-add]" : "input[data-add-ex]")].find(x => (x.dataset.add || x.dataset.addEx) === g);
    if (inp) inp.focus();
  }
}
