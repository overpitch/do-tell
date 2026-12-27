// Run like app-selftest.js, on a copy only. Checks File ▸ Print by printing to PDF files (never to a printer).
// Leaves them in /tmp/tell-print-*.pdf (or the folder in window.PRINT_TO) to look at. Made-up details only.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, extra = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + extra));
const { api } = await import("./api.js");
const dir = window.PRINT_TO || "/tmp", box = () => document.querySelector(".modal"), press = l => [...box().querySelectorAll("button")].find(b => b.textContent === l).click();

// The first time, it asks what the title page says. Cancel prints nothing.
let p = tell.print("book", { saveTo: dir + "/tell-print-no.pdf" }); await sleep(300);
ok("asks for the title page the first time", !!box() && box().querySelectorAll("[data-f]").length === 3);
ok("the title is filled in", box().querySelector("[data-f='1']").value === tell.book.title);
press("Cancel");
ok("Cancel prints nothing and keeps nothing", (await p) === undefined && !(await api.prefRead("print")).exists);
p = tell.print("book", { saveTo: dir + "/tell-print-book.pdf" }); await sleep(300);
const set = (i, v) => { box().querySelector(`[data-f='${i}']`).value = v; };
set(0, "Pat Doe\n1 Any Road\nSomewhere, CA 90000\n(555) 555-0100\npat@example.com"); set(1, tell.book.title + "\nA Novel by Pat Doe"); set(2, "Doe / Short Title /");
const area = box().querySelector("[data-f='0']");
area.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
ok("Return in the address starts a line, it doesn't close the box", !!box());
press("Continue");
const whole = await p;
ok("the whole book prints", whole.status === 200 && whole.pages > tell.chapters().length, JSON.stringify(whole));
const kept = JSON.parse((await api.prefRead("print")).text);
ok("the details are kept, with no slash at the end", Object.values(kept.books)[0].header === "Doe / Short Title");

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
ok("Title Page and Header shows what was kept", box().querySelector("[data-f='0']").value.startsWith("Pat Doe"));
press("Cancel");
return out.join("\n") + `\nbook ${whole.pages}, double ${two.pages}, chapter ${one.pages}`;
