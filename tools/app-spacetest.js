// Run like app-selftest.js, on a copy only. Checks Format ▸ One Space Between Sentences: typing, opening a
// chapter, changes from another app, pasting, and the switch. All text here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const { api } = await import("./api.js");
const { splitChapter } = await import("./book.js");
const v = tell.view(), text = (w = v) => w.state.doc.toString();
const set = (t, at = t.length) => v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t }, selection: { anchor: at } });
// Real typing, one character at a time, through the browser's own editing.
const type = async (s, w = v) => { w.focus(); await sleep(60); for (const c of s) { document.execCommand("insertText", false, c); await sleep(25); } await sleep(60); };
const menu = () => window.webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["Format", "One Space Between Sentences"] } });
const status = () => document.getElementById("status").textContent;
const [A, B] = tell.chapters().filter(p => p !== tell.current());
const read = p => api.read(p + ".md");

set("");
await type("He ran.  Then he sat.   Why?  No!  ");
ok("typed double spaces become one", text() === "He ran. Then he sat. Why? No! ", JSON.stringify(text()));
ok("the cursor is at the end", v.state.selection.main.head === v.state.doc.length);
set("He ran. Then", 7); await type(" ");
ok("a space typed before the one that's there just moves past it", text() === "He ran. Then" && v.state.selection.main.head === 8, JSON.stringify(text()));
set("One, "); await type(" two");
ok("only after a sentence", text() === "One,  two", JSON.stringify(text()));

// Pasting.
set("");
const dt = new DataTransfer(); dt.setData("text/plain", "He ran.  Then he sat.");
v.contentDOM.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); await sleep(100);
ok("pasted text is tidied", text() === "He ran. Then he sat.", JSON.stringify(text()));

// Opening a chapter that has some. "Another app" puts them in the file.
let f = await read(A);
await api.write(A + ".md", "He ran.  Then he sat.  \n\n“Go.”  She went,  slowly.\n\n[NOTES]\n\nOne.  Two.\n", f.hash);
await sleep(3000);
await tell.openChapter(A); await sleep(400);
const clean = "He ran. Then he sat.  \n\n“Go.” She went,  slowly.\n\n";
ok("opening takes them out", text() === clean, JSON.stringify(text()));
ok("the notes are left alone", text(tell.notesView()) === "One.  Two.\n", JSON.stringify(text(tell.notesView())));
ok("the file hasn't changed yet", (await read(A)).text.includes("He ran.  Then"));
ok("and it shows as unsaved", status().includes("Unsaved"), status());

// Another app changes the file before it's saved: it reloads, with no clash.
f = await read(A);
await api.write(A + ".md", f.text.replace("slowly.", "slowly.  Then she stopped."), f.hash);
await sleep(3500);
ok("a change from another app reloads without a question", text() === clean.replace("slowly.", "slowly. Then she stopped.") && document.getElementById("banner").hidden, JSON.stringify(text()));
// But with a real edit here too, it must ask.
v.dispatch({ changes: { from: 0, insert: "Mine. " } });
f = await read(A);
const theirs = f.text.replace("stopped", "waited");
await api.write(A + ".md", theirs, f.hash);
await sleep(3500);
ok("with a real edit here it still asks", !document.getElementById("banner").hidden && (await read(A)).text === theirs);
document.getElementById("take-theirs").click(); await sleep(300);
await tell.save(); await sleep(300);
const saved = splitChapter((await read(A)).text);
ok("saving writes the tidy chapter", saved.body === clean.replace("slowly.", "slowly. Then she waited."), JSON.stringify(saved.body));
ok("and the notes as they were", saved.notes === "One.  Two.\n", JSON.stringify(saved.notes));

// The switch.
await menu(); await sleep(200);
ok("the menu turns it off", !tell.flag("onespace"));
set(""); await type("He ran.  Then");
ok("off: two spaces stay", text() === "He ran.  Then", JSON.stringify(text()));
await tell.openChapter(B); await tell.openChapter(A); await sleep(300);
ok("off: opening leaves them", text() === "He ran.  Then", JSON.stringify(text()));
await menu(); await sleep(200);
ok("on again: the open chapter is tidied", tell.flag("onespace") && text() === "He ran. Then", JSON.stringify(text()));
tell.undo();
ok("which Undo can take back", text() === "He ran.  Then", JSON.stringify(text()));
return out.join("\n");
