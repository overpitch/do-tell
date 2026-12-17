// Run like app-selftest.js, on a copy only. Checks breakdown sheets: made when missing, shown, saved with ⌘S's save.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes) => out.push((yes ? "ok   " : "FAIL ") + what);
const p = tell.chapters()[1];
const read = path => new Promise(res => window.webkit.messageHandlers.tell.postMessage({ name: "read", body: { path } }).then(res));
await tell.openChapter(p); await sleep(300);
let r = await read(p + " - cbs.md");
// (The test book's sheets start with a frontmatter block, so look for the heading anywhere near the top.)
ok("the chapter has a breakdown sheet", r.exists && r.text.includes("# Chapter Breakdown"));
tell.toggleSheet(); await sleep(300);
const sv = tell.sheetView();
ok("the Breakdown tab shows it", document.body.classList.contains("show-sheet") && tell.layout().tab === "breakdown" && sv.state.doc.toString().includes("# Chapter Breakdown"));
sv.dispatch({ changes: { from: sv.state.doc.toString().indexOf("POV - ") + 6, insert: "Test" } });
ok("an edit counts as unsaved", tell.hasUnsaved() && tell.unsavedNames().some(n => n.endsWith(" - cbs")));
await tell.save(); await sleep(200);
r = await read(p + " - cbs.md");
ok("save writes it", r.text.includes("POV - Test") && !tell.hasUnsaved());
tell.toggleSheet();
return out.join("\n");
