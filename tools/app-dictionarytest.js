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
const dict = $$("#dict"), tagWords = () => [...document.querySelectorAll("#dict .tag")].map(t => t.dataset.w);
ok("the Edit menu opens the Word lists at the book's dictionary", m.found && tell.layout().over === "lists" && !!dict && document.activeElement === dict.querySelector("input[data-add-dict]"));
ok("it lists the book's words, A to Z", tagWords().join() === "optiox,pilumq", tagWords().join());
ok("and says it's for this book's spelling only", dict.querySelector("h3").textContent.includes("spelling, for") && dict.textContent.includes("in no other"));
const box = dict.querySelector("input[data-add-dict]");
box.value = "Zedword, alphaq"; box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await sleep(500);
ok("words typed there are added and saved at once", tagWords().join() === "alphaq,optiox,pilumq,Zedword" && (await disk()).endsWith("- Zedword\n- alphaq\n"), tagWords().join());
document.querySelector('#dict .tag[data-w="optiox"] [data-del]').click(); await sleep(500);
ok("× takes a word out, and it's underlined again", !tagWords().includes("optiox") && !(await disk()).includes("optiox") && mine().length === 3, mine().join("|"));
// Import: the file picker can't be driven here, so the same step is run with a made-up exported list.
const B = await import("./bookwords.js");
const r2 = await B.importBookWords("# Book Dictionary\n\n- alphaq\n- Optiox\n- Betaq\n");
await sleep(2000);
ok("importing adds the new words and keeps the rest", r2.added.join() === "Optiox,Betaq" && r2.already === 1 && tagWords().join() === "alphaq,Betaq,Optiox,pilumq,Zedword", tagWords().join());
const exp = B.exportedBookWords();
ok("an export is the whole list, A to Z", exp === "# Book Dictionary\n\n- alphaq\n- Betaq\n- Optiox\n- pilumq\n- Zedword\n", exp);
f = await api.read(F); await api.write(F, f.text + "- othera\n", f.hash); await sleep(3500);
ok("a change made in another app shows in the panel", tagWords().includes("othera"), tagWords().join());
// Every word list shows A to Z too.
const lists = [...document.querySelectorAll("#lists .group > .tags")].map(t => [...t.querySelectorAll(".tag")].map(x => x.dataset.w));   // each list, and each list of exceptions
const sorted = l => l.join("|") === l.slice().sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })).join("|");
ok("every word list is A to Z", lists.length > 3 && lists.every(sorted), lists.filter(l => !sorted(l)).map(l => l.slice(0, 5).join(",")).join(" / "));
return out.join("\n");
