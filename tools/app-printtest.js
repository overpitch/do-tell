// Run like app-selftest.js, on a copy only. Checks File ▸ Print by printing to PDF files (never to a printer).
// Leaves them in /tmp/tell-print-*.pdf (or the folder in window.PRINT_TO) to look at. Made-up details only.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, extra = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + extra));
const { api } = await import("./api.js");
const dir = window.PRINT_TO || "/tmp", box = () => document.querySelector(".modal"), press = l => [...box().querySelectorAll("button")].find(b => b.textContent === l).click();

const set = (i, v) => { box().querySelector(`[data-f='${i}']`).value = v; }, got = i => box().querySelector(`[data-f='${i}']`).value;
const menu = path => webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path } });
const kept = async name => { const r = await api.prefRead(name); return r.exists ? JSON.parse(r.text) : null; };

// The first run asks who the author is, once.
let f = tell.firstRun(); await sleep(300);
ok("the first run asks for the author", !!box() && box().querySelector("h4").textContent === "Welcome to Do Tell" && box().querySelectorAll("[data-f]").length === 4);
press("Not Now"); await f; await tell.firstRun();
ok("Not Now puts it off, and it isn't asked again", !box() && !(await kept("author")).name);

// Printing needs a name, so it asks then. Cancel prints nothing.
let p = tell.print("book", { saveTo: dir + "/tell-print-no.pdf" }); await sleep(300);
ok("printing without a name opens Settings", box().querySelector("h4").textContent === "Settings");
press("Cancel");
ok("Cancel prints nothing", (await p) === undefined && !(await kept("print")));

// What an older version kept in one box is taken over.
await api.prefWrite("print", JSON.stringify({ contact: "Old Name\n1 Old Road\nold@example.com", books: {} }));
await api.prefWrite("author", "null");
ok("the menu has Settings…", (await menu(["Do Tell", "Settings…"])).found); await sleep(400);
ok("an older name and address are carried over", got(0) === "Old Name" && got(1) === "1 Old Road" && got(3) === "old@example.com");
set(0, "Pat Doe"); set(1, "1 Any Road\nSomewhere, CA 90000"); set(2, "(555) 555-0100"); set(3, "pat@example.com");
press("Save"); await sleep(300);
ok("Settings are kept", (await kept("author")).name === "Pat Doe" && (await kept("author")).phone === "(555) 555-0100");

p = tell.print("book", { saveTo: dir + "/tell-print-book.pdf" }); await sleep(400);
ok("then it asks for this book's title and header, filled in", got(0) === tell.book.title + "\nA Novel by Pat Doe" && got(1) === "Doe / " + tell.book.title, got(0) + " | " + got(1));
set(1, "Doe / Short Title /");
const area = box().querySelector("[data-f='0']");
area.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
ok("Return in the title starts a line, it doesn't close the box", !!box());
press("Continue");
const whole = await p;
ok("the whole book prints", whole.status === 200 && whole.pages > tell.chapters().length, JSON.stringify(whole));
ok("the details are kept, with no slash at the end", Object.values((await kept("print")).books)[0].header === "Doe / Short Title");

const two = await tell.print("book", { saveTo: dir + "/tell-print-double.pdf", rightHand: true });
ok("doesn't ask again, and right-hand starts add pages", !box() && two.status === 200 && two.pages >= whole.pages, JSON.stringify(two));
ok("A4 paper too", (await tell.print("book", { saveTo: dir + "/tell-print-a4.pdf", paper: "A4" })).status === 200);

// One chapter, with a change that isn't saved.
const v = tell.view(); v.dispatch({ changes: { from: v.state.doc.length, insert: "\n\nZorblat *ran* and ~~hid~~ <u>there</u>.\n" } });
const one = await tell.print("chapter", { saveTo: dir + "/tell-print-chapter.pdf" });
ok("one chapter prints, shorter than the book", one.status === 200 && one.pages < whole.pages, JSON.stringify(one));
ok("printing saves nothing", tell.hasUnsaved());
// The Mac's own print window, see-through, then cancelled.
const w = await tell.print("book", { panel: true, picture: dir + "/tell-print-window.png" });
ok("the print window opens, with the right-hand choice in it", w.shown && w.inWindow, JSON.stringify(w));
ok("ticking it adds the blank pages", w.before === whole.pages && w.after === two.pages, JSON.stringify(w));
const m = await webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["File", "Title Page and Header…"] } });
await sleep(600);
ok("File has Title Page and Header…", m.found);
ok("Title Page and Header shows what was kept", got(1) === "Doe / Short Title");
press("Cancel");
return out.join("\n") + `\nbook ${whole.pages}, double ${two.pages}, chapter ${one.pages}`;
