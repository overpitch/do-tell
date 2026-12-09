// Run by: Tell.app/Contents/MacOS/Tell <book copy> --test-script tools/app-selftest.js
// Checks the Mac app's file reading, saving and clash handling. Use only on a copy.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [];
const { api } = await import("./api.js");
const view = tell.view();
const path = tell.current() + ".md";
// 1. type, save, check the file
const line = view.state.doc.toString().indexOf("clipped and precise.") + "clipped and precise.".length;
view.dispatch({ changes: { from: line, insert: " APPTEST" } });
out.push("unsaved after typing: " + tell.hasUnsaved());
await tell.save();
let disk = await api.read(path);
out.push("saved text on disk: " + disk.text.includes("precise. APPTEST"));
out.push("unsaved after save: " + tell.hasUnsaved());
// 2. another app changes the file while we have unsaved edits
await api.write(path, disk.text.replace("A red LED clock", "A red LED clock (OTHER APP)"), disk.hash);
view.dispatch({ changes: { from: line, insert: " MORE" } });
await sleep(2500);
await tell.save();
disk = await api.read(path);
out.push("other app's version kept on disk: " + disk.text.includes("(OTHER APP)") + ", mine not written over it: " + !disk.text.includes("MORE"));
out.push("clash banner shown: " + !document.getElementById("banner").hidden);
// 3. refuse to write outside the book folder
const bad = await api.write("../../evil.md", "x", null);
out.push("write outside book refused: " + (bad.status === 403));
return out.join("\n");
