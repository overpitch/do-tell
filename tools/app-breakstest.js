// Run like app-selftest.js, on a fresh copy only. Checks that paragraphs always keep the blank line between them:
// typing, Backspace and Delete, pasting, opening a chapter, saving, and the [NOTES] line. All text here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const { api } = await import("./api.js");
const { splitChapter } = await import("./book.js");
const v = tell.view(), text = () => v.state.doc.toString(), head = () => v.state.selection.main.head;
const set = (t, at = t.length) => v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t }, selection: { anchor: at } });
const is = (what, want, at) => ok(what, text() === want && (at === undefined || head() === at), JSON.stringify(text()) + " " + head());
const type = async s => { v.focus(); await sleep(40); for (const c of s) { document.execCommand("insertText", false, c); await sleep(20); } await sleep(40); };
const press = async (key, mods = {}) => { v.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, keyCode: { Enter: 13, Backspace: 8, Delete: 46 }[key], bubbles: true, cancelable: true, ...mods })); await sleep(40); };
const paste = async t => { const d = new DataTransfer(); d.setData("text/plain", t); v.contentDOM.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); await sleep(80); };

// Typing.
set("One.\n"); await type("Two."); is("typing on the last, empty line", "One.\n\nTwo.", 10);
set("One.\n\nThree.", 5); await type("Two."); is("typing on the thin line between two paragraphs", "One.\n\nTwo.\n\nThree.", 10);
set("One."); await press("Enter"); await type("Two."); is("Return", "One.\n\nTwo.", 10);
set("One.\n\nThree.", 4); await press("Enter"); await type("Two."); is("Return in the middle", "One.\n\nTwo.\n\nThree.", 10);
set("One."); await press("Enter"); await press("Enter"); await type("Two."); is("Return twice is still a scene break", "One.\n\n\nTwo.");

// Taking a break out: all of it or none of it.
set("One.\n\nTwo.", 6); await press("Backspace"); is("Backspace joins two paragraphs in one press", "One.Two.", 4);
set("One.\n\nTwo.", 4); await press("Delete"); is("so does Delete", "One.Two.", 4);
set("One.\n\nThree.", 4); await press("Enter"); await press("Backspace"); is("Backspace takes back one Return", "One.\n\nThree.", 4);
set("One."); await press("Enter"); await press("Backspace"); await type(" Two."); is("and typing goes on in the paragraph", "One. Two.");
set("One.\n\n\nTwo.", 7); await press("Backspace"); is("a scene break becomes a paragraph break first", "One.\n\nTwo.", 6);
set("One.\n\nTwo.", 6); await sleep(700); await press("Backspace"); tell.undo(); is("one Undo brings the break back", "One.\n\nTwo.");
set("One.\n\nTwo.\n\nThree.", 0); v.dispatch({ selection: { anchor: 5, head: 11 } }); await press("Backspace");
is("deleting a stretch never leaves half a break", "One.\n\nThree.");

// ⇧Return is a break made on purpose.
set("One"); await press("Enter", { shiftKey: true }); await type("two"); is("⇧Return stays one line break", "One  \ntwo");
set("One"); await press("Enter", { shiftKey: true }); await press("Backspace"); is("and Backspace takes all of it out", "One", 3);
set("**Rome**\n**Noon**\n\nOne.", 16); v.dispatch({ changes: { from: 15, to: 16 }, selection: { anchor: 15 }, userEvent: "delete.backward" }); await type("*");
is("editing a date line leaves the date lines together", "**Rome**\n**Noon**\n\nOne.");

// Pasting.
set(""); await paste("One.\nTwo.\nThree."); is("pasted paragraphs", "One.\n\nTwo.\n\nThree.", 18);
set("One.\n\nFour.", 5); await paste("Two.\nThree."); is("pasted on the thin line", "One.\n\nTwo.\n\nThree.\n\nFour.");
set(""); await paste("The rain came down\nand took the road"); is("pasted verse is left", "The rain came down\nand took the road");
set(""); await paste("One.\n\nTwo."); is("pasted with blank lines already", "One.\n\nTwo.");

// Opening a chapter that has some: quietly, with nothing shown as unsaved, and written with the next ⌘S.
const [A, B] = tell.chapters().filter(p => p !== tell.current());
const read = p => api.read(p + ".md"), status = () => document.getElementById("status").textContent;
await tell.save(); await sleep(200);
let f = await read(A);
const top = "---\na: b\nc: d.\n---\n", rest = "[NOTES]\n\nx.\ny.\n";
await api.write(A + ".md", top + "**Rome**\n**Noon**\n\nOne.\nTwo.\n\n- a.\n- b.\n\n" + rest, f.hash);
await sleep(3000);
await tell.openChapter(A); await sleep(300);
const mended = "**Rome**\n**Noon**\n\nOne.\n\nTwo.\n\n- a.\n- b.\n\n";
is("opening puts them in", mended);
ok("nothing shows as unsaved", !status().includes("Unsaved") && !tell.hasUnsaved() && !tell.unsavedNames().length, status());
f = await read(A);
await api.write(A + ".md", f.text.replace("Two.", "Two more."), f.hash);
await sleep(3500);
is("a change from another app loads without a question", mended.replace("Two.", "Two more."));
ok("no banner", document.getElementById("banner").hidden);
await tell.save(); await sleep(200);
f = await read(A);
ok("saving writes them, and leaves the rest of the file alone", f.text === top + mended.replace("Two.", "Two more.") + rest, JSON.stringify(f.text));
await sleep(3000);
ok("still no question", document.getElementById("banner").hidden);

// The [NOTES] line.
v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: "One." }, userEvent: "input" });
await tell.save(); await sleep(200);
ok("the notes never stick to the chapter's last line", (await read(A)).text === top + "One.\n\n" + rest, JSON.stringify((await read(A)).text));
f = await read(B);
await api.write(B + ".md", "One. [NOTES]\n\nx.\ny.\n", f.hash); await sleep(3000);
await tell.openChapter(B); await sleep(300);
const notes = () => tell.notesView().state.doc.toString();
ok("notes stuck to the last line go back to their box on opening", text().trim() === "One." && notes() === "x.\ny.\n", JSON.stringify([text(), notes()]));
ok("without showing as unsaved", !tell.hasUnsaved(), status());
await tell.save(); await sleep(200);
f = await read(B);
ok("and the file has them once", f.text.split("[NOTES]").length === 2 && splitChapter(f.text).notes === "x.\ny.\n", JSON.stringify(f.text));
v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: "One. [NOTES]\n\nz.\n\n" }, userEvent: "input" }); await tell.save(); await sleep(300);
ok("one typed into the chapter moves what follows to the box, above the notes already there", text().trim() === "One." && notes().startsWith("z.") && notes().endsWith("x.\ny.\n"), JSON.stringify([text(), notes()]));
return out.join("\n");
