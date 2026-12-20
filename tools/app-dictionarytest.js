// Run like app-selftest.js, on a copy only. Checks the book's dictionary with a real right-click:
// a word added to it loses its underline everywhere in this book. The words typed here are made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const { api } = await import("./api.js");
const F = "Book Dictionary.md", disk = async () => (await api.read(F)).text;
const marked = () => [...document.querySelectorAll("#editor .misspelt")].map(e => e.textContent);
const v = tell.view(), $$ = s => document.querySelector(s);
ok("the copy has no dictionary to begin with", !(await api.read(F)).exists);
const chapters = tell.chapters().join();
v.dispatch({ changes: { from: 0, insert: "The optiox met Optiox by the optiox’s tent near a pilumq today.\n\n" }, selection: { anchor: 0 } });
v.scrollDOM.scrollTop = 0; $$("main").scrollTop = 0; await sleep(1200);
await tell.save(); await sleep(300);   // with unsaved changes, the status line says that instead
const mine = () => marked().filter(w => /optiox|pilumq/i.test(w));
ok("all four are underlined", mine().length === 4, marked().join("|"));
const c = v.coordsAtPos(v.state.doc.toString().indexOf("optiox’s") + 2);
const r = await Promise.race([window.webkit.messageHandlers.tell.postMessage({ name: "testRightClick", body: { x: c.left + 1, y: c.top + 8, pick: "This Book's Dictionary" } }), sleep(5000).then(() => ({ titles: ["NO MENU"] }))]);
await sleep(1000);
out.push("menu: " + r.titles.join(" / "));
ok("the menu offers the word without its 's", r.titles.includes("Add “optiox” to This Book's Dictionary"));
ok("saved at once in the book's folder", (await disk()) === "# Book Dictionary\n\n- optiox\n", await disk());
ok("no longer underlined, capitalized or possessive", mine().join() === "pilumq", mine().join("|"));
ok("and said so", document.getElementById("status").textContent.includes("Added “optiox” to this book's dictionary"));
let f = await api.read(F);
await api.write(F, f.text + "- pilumq\n", f.hash); await sleep(3500);
ok("a word added in another app is picked up", mine().length === 0, mine().join("|"));
ok("the file isn't taken for a chapter", tell.chapters().join() === chapters && !$$('[data-add-book="Book Dictionary"]'));
const m = await window.webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["Edit", "Spelling", "This Book's Dictionary…"] } });
await sleep(400);
const box = $$(".modal-area");
ok("the list opens from the Edit menu", m.found && box && box.value === "optiox\npilumq");
box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
ok("Return in the list doesn't close it", !!$$(".modal-area"));
box.value = "pilumq"; $$(".modal .primary").click(); await sleep(500);
ok("a word taken out is underlined again", mine().length === 3 && (await disk()) === "# Book Dictionary\n\n- pilumq\n", mine().join("|"));
// A clash while the list is open.
tell.editDictionary(); await sleep(300);
f = await api.read(F); await api.write(F, f.text + "- other\n", f.hash);
$$(".modal-area").value = "pilumq\nmine"; $$(".modal .primary").click(); await sleep(400);
ok("a clash asks first and writes nothing", !!$$(".modal-area") && (await disk()).includes("- other") && $$(".modal-area").value === "pilumq\nmine");
$$(".modal-btns button").click(); await sleep(300);
ok("Cancel keeps the other version", (await disk()).includes("- other") && !(await disk()).includes("mine"));
return out.join("\n");
