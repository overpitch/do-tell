// Run like app-selftest.js, on a fresh copy only. ⌘F, then typing at once, with real key presses: every letter has to
// land in the search box and none in the book, wherever the cursor was. Made-up words only.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const T0 = Date.now();
const out = [], ok = (what, yes, extra = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + extra));
const app = (name, body = {}) => webkit.messageHandlers.tell.postMessage({ name, body });
const $ = id => document.getElementById(id), box = $("search-text");
let late = 0;
const WORD = "zorblat";
const [A, B] = tell.chapters();
await tell.openChapter(A); await sleep(500);
await app("testFront"); await sleep(200);
out.push("the page takes its window for the one in front: " + document.hasFocus());
const cms = () => [...document.querySelectorAll(".cm-content")];
const all = () => [tell.view().state.doc.toString(), ...cms().map(c => c.textContent), ...[...document.querySelectorAll("input[type=text], input:not([type]), textarea")].filter(e => e !== box).map(e => e.value)].join("\n");
async function check(what, before, opts = {}) {
  if (Date.now() - T0 > 80000) { if (!late++) out.push("FAIL ran out of time at: " + what); return; }
  tell.closeSearch(); await sleep(40);
  box.value = "";
  await before(); await sleep(opts.wait ?? 60);
  const was = tell.view().state.doc.toString(), from = document.activeElement;
  const r = await app("testFind", { text: WORD, ...opts });
  for (let i = 0; i < 20 && box.value !== WORD; i++) await sleep(50);
  await sleep(opts.gap ? 400 : 80);
  const a = document.activeElement, stray = tell.view().state.doc.toString() !== was && !opts.moves || all().includes(WORD);
  ok(what, box.value === WORD && a === box && !stray,
    JSON.stringify({ box: box.value, stray, first: r.page, from: from.id || from.className, now: a.id || a.className }));
  if (all().includes(WORD)) { tell.undo(); await sleep(100); }
}
const page = () => { const v = tell.view(); v.focus(); v.dispatch({ selection: { anchor: 40 } }); };
for (const menu of [false, true]) {   // the page takes the key itself; or it comes by way of the menu bar
  const by = menu ? " (menu)" : "";
  await check("cursor in the chapter" + by, page, { menu });
  await check("search already open, cursor back in the chapter" + by, async () => { tell.find(); await sleep(60); page(); }, { menu });
  await check("search already open, cursor in its box" + by, async () => { tell.find(); await sleep(60); }, { menu });
  await check("words there already are typed over" + by, async () => { tell.find(); box.value = "older words"; page(); }, { menu });
  await check("no cursor anywhere" + by, async () => { page(); await sleep(50); document.activeElement.blur(); getSelection().removeAllRanges(); }, { menu });
  await check("the keyboard outside the page" + by, page, { menu, away: true });
  for (const t of document.querySelectorAll(".tabs [data-tab]")) {
    const tab = t.dataset.tab;
    await check(`${tab} showing` + by, async () => { tell.showTab(tab); await sleep(60); if (tab !== "design") page(); }, { menu });
    // Every writing box and text field that tab has.
    tell.closeSearch(); tell.showTab(tab); await sleep(60);
    const boxes = [...document.querySelectorAll(".cm-content, input[type=text], textarea")].filter(e => e !== box && e !== tell.view().contentDOM && e.getClientRects().length && !e.disabled);
    for (let i = 0; i < Math.min(boxes.length, 3); i++) await check(`${tab}, typing in its box ${i + 1}` + by, async () => { tell.showTab(tab); await sleep(60); const e = boxes[i].isConnected ? boxes[i] : null; (e || page()) && e.focus(); }, { menu });
  }
  tell.showTab("highlights");
  await check("wiki showing" + by, async () => { tell.openBible(); await sleep(60); page(); }, { menu });
  tell.closeBible();
  await check("the chapter's own find bar in use" + by, async () => { page(); tell.findReplace(); }, { menu });
  await check("the word lists showing" + by, async () => { $("open-lists").click(); }, { menu });
  await check("the chapter table showing" + by, async () => { $("open-table").click(); }, { menu });
  // The one that used to type over the chapter: the click's own cursor arrived after ⌘F, once the chapter had opened.
  await check("a result in another chapter clicked just before" + by, async () => {
    tell.find(); box.value = "the"; box.dispatchEvent(new Event("input", { bubbles: true })); await sleep(250);
    [...document.querySelectorAll("#search-list h3")].at(tell.current() === A ? 1 : 0).nextElementSibling.click();
  }, { menu, wait: 0, moves: true, gap: 60 });
  await check("a chapter being changed to" + by, async () => { page(); tell.openChapter(tell.current() === A ? B : A); }, { menu, wait: 0, moves: true });
}
tell.closeSearch(); await sleep(60);
const notes = [...document.querySelectorAll(".cm-content")].find(c => c !== tell.view().contentDOM && c.getClientRects().length);
if (notes) {
  notes.focus(); await sleep(60); tell.findReplace(); await sleep(100);
  ok("⌥⌘F in a writing box opens that box's own find bar", !!notes.closest(".cm-editor").querySelector(".cm-search") && document.activeElement.closest(".cm-editor") === notes.closest(".cm-editor"));
}
return out.join("\n");
