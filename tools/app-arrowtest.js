// Run like app-selftest.js, on a copy only. Checks the arrow keys that change chapters: alone while the cursor isn't in
// any text, and with ⌃⌘ while typing. Real key presses and clicks, sent by the app.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const app = (name, body) => window.webkit.messageHandlers.tell.postMessage({ name, body });
const KEYS = { left: ["\uF702", 123], right: ["\uF703", 124], esc: ["\u001b", 53] };
const press = async k => { const r = await app("testPress", { chars: KEYS[k][0], code: KEYS[k][1] }); await sleep(350); return r; };
const menuKey = async (key, mods) => { const r = await app("testKey", { key, mods }); await sleep(350); return r.handled; };
const click = async (x, y) => { for (const what of ["down", "up"]) { await app("testMouse", { what, x, y }); await sleep(80); } await sleep(150); };
const $ = id => document.getElementById(id), v = tell.view(), page = document.querySelector("main");
const [A, B, C] = tell.chapters(), last = tell.chapters().at(-1), text = () => v.state.doc.toString();
// The test window never has the keyboard, so the editor's own "am I in use" is always no; this is what it has within the page.
const typing = () => document.activeElement === v.contentDOM;
const at = () => `${tell.current()} | focus: ${document.activeElement.tagName}.${document.activeElement.className}`;
const lay = tell.layout();
if (lay.chapterList) tell.toggleChapterList();
if (lay.tools) tell.toggleTools();
await sleep(200);

// Just opened, nothing clicked.
await tell.openChapter(A); await sleep(300);
const r = await press("right");
ok("the page has the keyboard as soon as the app opens", r.page, JSON.stringify(r));
ok("→ goes to the next chapter, before anything is clicked", tell.current() === B, at());
await press("right"); ok("→ again goes on", tell.current() === C, at());
await press("left"); ok("← goes back", tell.current() === B, at());
await press("left"); await press("left"); ok("← in the first chapter stays there", tell.current() === A, at());
await tell.openChapter(last); await sleep(300); await press("right"); ok("→ in the last chapter stays there", tell.current() === last, at());

// Typing.
await tell.openChapter(B); await sleep(300);
const box = page.getBoundingClientRect(), textAt = [box.left + box.width / 2, box.top + 300];
await click(...textAt);
ok("a click in the text puts the cursor there", typing(), at());
v.dispatch({ selection: { anchor: 20 } }); await sleep(100);
await press("right"); ok("→ while typing moves the cursor", tell.current() === B && v.state.selection.main.head === 21, at() + v.state.selection.main.head);
await press("left"); ok("← while typing moves it back", tell.current() === B && v.state.selection.main.head === 20, at() + v.state.selection.main.head);
await app("testType", { text: "zq" }); await sleep(400);
const edited = text(), was = tell.docs.get(B).savedBody;
ok("typing goes in", edited.slice(20, 22) === "zq", edited.slice(15, 30));
ok("⌃⌘→ while typing goes to the next chapter", await menuKey("\uF703", ["ctrl", "cmd"]) && tell.current() === C, at());
ok("and the cursor is in its text, ready to type", typing(), at());
ok("⌃⌘← goes back", await menuKey("\uF702", ["ctrl", "cmd"]) && tell.current() === B, at());
ok("the unsaved edit is still there, and still unsaved", text() === edited && tell.hasUnsaved() && $("status").textContent.includes("Unsaved"), $("status").textContent);
ok("and so is the cursor's place", v.state.selection.main.head === 22, String(v.state.selection.main.head));
ok("the older keys ⌥⌘] and ⌥⌘[ still work", await menuKey("]", ["alt", "cmd"]) && tell.current() === C && await menuKey("[", ["alt", "cmd"]) && tell.current() === B, at());

// Esc takes the cursor out.
v.dispatch({ selection: { anchor: 5, head: 12 } }); await sleep(100);
await press("esc"); ok("Esc first lets go of a selection", typing() && v.state.selection.main.empty, at());
await press("esc"); ok("then takes the cursor out of the text", !typing(), at());
await app("testType", { text: "j" }); await sleep(300);
ok("a letter typed then goes nowhere", text() === edited, "");
await press("right"); ok("→ now goes to the next chapter", tell.current() === C, at());
const c0 = text(); await app("testType", { text: "j" }); await sleep(300);
ok("and a letter typed there goes nowhere either", text() === c0, "");
await press("left"); ok("← comes back to the unsaved edit", tell.current() === B && text() === edited && tell.hasUnsaved(), at());
await click(...textAt); ok("a click puts the cursor back in the text", typing(), at());

// Places where the arrows have their own work.
tell.find(); await sleep(300);
const box2 = document.activeElement; await press("right");
ok("→ in the Search box stays in this chapter", tell.current() === B && box2.tagName === "INPUT", at());
tell.closeSearch(); tell.toggleTable(); await sleep(300); await press("right");
ok("→ with the Chapter table open stays in this chapter", tell.current() === B, at());
tell.toggleTable(); await sleep(200);
tell.showTab("highlights"); await sleep(200); $("tab-highlights").focus(); await press("right");
ok("→ on the tabs changes the tab, not the chapter", tell.current() === B && tell.layout().tab === "analysis", at());
if (tell.layout().tools) tell.toggleTools();

await tell.save(); await tell.settled(); await sleep(300);
const disk = await app("read", { path: B + ".md" });
ok("saving afterwards writes the edit to its own chapter", (disk.text || JSON.stringify(disk)).includes("zq") && !tell.hasUnsaved(), Object.keys(disk).join());
return out.join("\n");
