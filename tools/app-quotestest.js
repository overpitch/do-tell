// Run like app-selftest.js, on a copy only. Checks Format ▸ Smart Quotes and Make Straight Quotes Curly:
// real key presses, several characters at once, pasting, corrections, Undo, and the switch. All text here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const app = (name, body) => window.webkit.messageHandlers.tell.postMessage({ name, body });
const menu = title => app("testMenu", { path: ["Format", title] });
const v = tell.view(), text = (w = v) => w.state.doc.toString();
const set = (t, at = t.length) => v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t }, selection: { anchor: at } });
const is = (what, want, w = v) => ok(what, text(w) === want, JSON.stringify(text(w)));
const press = async s => { v.focus(); await sleep(60); await app("testType", { text: s, gap: 8 }); await sleep(s.length * 8 + 400); };
const put = async (s, w = v) => { w.focus(); await sleep(60); document.execCommand("insertText", false, s); await sleep(80); };
const paste = async s => { const d = new DataTransfer(); d.setData("text/plain", s); v.contentDOM.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); await sleep(100); };

set(""); await press(`"I can't," he said. "But I-" She'd gone.`);
is("real key presses", "“I can’t,” he said. “But I-” She’d gone.");
ok("the cursor is at the end", v.state.selection.main.head === v.state.doc.length);
set("I going", 1); await put("'m");
is("an apostrophe that arrives with the next letter", "I’m going");
ok("the cursor is after what was put in", v.state.selection.main.head === 3, v.state.selection.main.head);
set(""); await put(`"They'll know."`); is("a whole sentence at once", "“They’ll know.”");
set("say xx now"); v.dispatch({ selection: { anchor: 4, head: 6 } }); await put(`"`); is("typed over selected text", "say “ now");
set("One. "); await paste(`"It's late," she said.  "Go."\n\n'Tis.`);
is("pasted text", "One. “It’s late,” she said. “Go.”\n\n’Tis.");
tell.undo(); is("Undo takes the paste back in one step", "One. ");
set("dont go"); v.dispatch({ changes: { from: 0, to: 4, insert: "don't" }, userEvent: "input.complete" });
is("a correction", "don’t go");
set("one two"); v.dispatch({ selection: { anchor: 0, head: 3 } }); tell.format("underline"); is("Format commands still work", "<u>one</u> two");

// The menu item: straight quotes that are already there.
const old = `"We can't," she said.\n\n“It's “fine,” he said. "But I—"\n`;
set(old, 5); is("quotes already there are left alone", old);
ok("the menu has the item", (await menu("Make Straight Quotes Curly")).found); await sleep(250);
is("it turns them all", `“We can’t,” she said.\n\n“It’s “fine,” he said. “But I—”\n`);
ok("the cursor stays put", v.state.selection.main.head === 5);
tell.undo(); is("Undo takes it back in one step", old);
// (The hidden test window never has the keyboard, so the notes are named here rather than found by where the cursor is.)
const { format } = await import("./format.js");
const n = tell.notesView(); n.dispatch({ changes: { from: 0, to: n.state.doc.length, insert: `It's "so".` } });
format(n, "curl"); await sleep(60);
is("in the notes, it does the notes", "It’s “so”.", n); is("and leaves the chapter", old);

await menu("Smart Quotes"); await sleep(250);
set(""); await put(`"It's"`); await paste(` "It's"`); is("switched off, quotes stay as typed", `"It's" "It's"`);
await menu("Smart Quotes"); await sleep(250);
return out.join("\n");
