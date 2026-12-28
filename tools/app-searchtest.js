// Run like app-selftest.js, on a fresh copy only. Checks Search: every chapter or only the open one,
// going to a result, unsaved changes, and that the tab that was there comes back. Made-up words only.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, extra = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + extra));
const { api } = await import("./api.js");
const $ = id => document.getElementById(id), shown = el => el.getClientRects().length > 0;
const press = (el, key, more = {}) => el.dispatchEvent(new KeyboardEvent("keydown", { key, code: more.code || key, bubbles: true, cancelable: true, ...more }));
const type = async t => { $("search-text").value = t; $("search-text").dispatchEvent(new Event("input", { bubbles: true })); await sleep(250); };
const add = async t => { const v = tell.view(); v.dispatch({ changes: { from: v.state.doc.length, insert: t } }); await sleep(100); };
const picked = () => { const s = tell.view().state; return s.sliceDoc(s.selection.main.from, s.selection.main.to); };
const count = () => $("search-count").textContent, rows = () => [...document.querySelectorAll("#search-list .hit")];
const badges = () => [...document.querySelectorAll("#chapter-list .ch .todo")].map(e => shown(e) ? e.textContent : "");
const inView = () => { const el = document.querySelector("#editor .an-findnow"), m = document.querySelector("main").getBoundingClientRect(); if (!el) return false; const r = el.getBoundingClientRect(); return r.top >= m.top && r.bottom <= m.bottom; };
const [A, B, C] = tell.chapters();

// Three chapters with a made-up name in them, none of it saved.
await tell.openChapter(A); await add("\n\nZorblat ran. Nobody saw Zorblat’s hat.\n");
await tell.openChapter(C); await add("\n\nThe *zorblat* zorblatted.\n");
await tell.openChapter(B); await sleep(300);
tell.showTab("analysis"); await sleep(300);

const m = await webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["Edit", "Search Chapters…"] } });
await sleep(400);
ok("the Edit menu opens the search, ready to type", m.found && shown($("search")) && !shown($("analysis")) && document.activeElement === $("search-text"));
ok("all chapters to begin with, and the page still in view", $("search-all").checked && shown($("editor")) && tell.layout().tab === "search");
const place = tell.view().state.selection.main.head;
await type("zorblat");
ok("finds it in every chapter, unsaved or not", count() === "4 in 2 chapters" && rows().length === 4, count());
ok("the chapter list says how many each has", badges()[0] === "2" && badges()[1] === "" && badges()[2] === "2", badges().join());
ok("looking moves nothing", tell.current() === B && tell.view().state.selection.main.head === place);
ok("the results show the words around it", rows()[1].textContent.includes("Nobody saw Zorblat’s hat."), rows()[1].textContent);

rows()[1].click(); await sleep(500);
ok("a click opens the chapter at the words", tell.current() === A && picked() === "Zorblat" && inView() && count() === "2 of 4", `${tell.current()} ${picked()} ${count()}`);
ok("both are colored in the page", document.querySelectorAll("#editor .an-find").length === 1 && document.querySelectorAll("#editor .an-findnow").length === 1);
ok("and the cursor is in the chapter", tell.view().hasFocus || document.activeElement === tell.view().contentDOM);
press(tell.view().contentDOM, "g", { metaKey: true, code: "KeyG", keyCode: 71 }); await sleep(500);
ok("⌘G goes on into the next chapter that has it", tell.current() === C && picked() === "zorblat" && count() === "3 of 4" && inView(), `${tell.current()} ${count()}`);
$("search-text").focus();
press($("search-text"), "Enter"); await sleep(500);
ok("Return goes to the next, and stays in the box", count() === "4 of 4" && document.activeElement === $("search-text"), count());
press($("search-text"), "Enter"); await sleep(500);
ok("and round to the first again", tell.current() === A && count() === "1 of 4", count());
press($("search-text"), "Enter", { shiftKey: true }); await sleep(500);
ok("Shift-Return goes back", tell.current() === C && count() === "4 of 4", count());

await type("zorblat ");
ok("a space typed after the word counts", rows().length === 2 && rows().every(r => /zorblat $/i.test(r.querySelector("mark").textContent)), count());
await type("zorblat");
$("search-whole").click(); await sleep(200);
ok("whole words only", rows().length === 3, count());
$("search-caps").click(); await type("Zorblat");
ok("match capitals", rows().length === 2 && count().startsWith("2 in 1 chapter"), count());
$("search-whole").click(); $("search-caps").click(); await sleep(200);

$("search-here").click(); await sleep(200);
ok("this chapter only", rows().length === 2 && count().startsWith("2 in Chapter 3"), count());
ok("only its number shows in the list", badges().filter(Boolean).join() === "2" && badges()[2] === "2", badges().join());
await tell.openChapter(B); await sleep(300);
ok("another chapter picked: that one is searched", count().startsWith("Not found in Chapter 2") && $("search-next").disabled, count());
await add("\n\nA zorblat.\n"); await sleep(500);
ok("typing in the chapter keeps the count up to date", count().startsWith("1 in Chapter 2"), count());

press($("search-text"), "Escape"); await sleep(400);
ok("Esc puts it away and brings the tab back", !shown($("search")) && shown($("analysis")) && tell.layout().tab === "analysis" && !document.querySelector("#editor .an-find"));
tell.showTab("design"); await sleep(400);
$("open-search").click(); await sleep(400);
ok("from Design, the chapter comes back into view", shown($("search")) && shown($("editor")) && !shown($("questions")));
ok("and it remembers where to look", $("search-here").checked);
$("search-close").click(); await sleep(400);
ok("then Design again", shown($("questions")) && !shown($("search")));
tell.showTab("highlights"); tell.toggleTools(); await sleep(300);
tell.find(); await sleep(300);
ok("works with the tools hidden", shown($("search")));
tell.closeSearch(); await sleep(300);
ok("and hides them again after", !shown($("tools")));
tell.find(); await sleep(200); document.querySelector('[data-tab="highlights"]').click(); await sleep(300);
ok("clicking a tab leaves the search", !shown($("search")) && shown($("highlights")));
// Words selected in the chapter are ready to look for.
const v = tell.view(), at = v.state.doc.toString().lastIndexOf("zorblat");
v.focus(); v.dispatch({ selection: { anchor: at - 2, head: at + 7 } });
await webkit.messageHandlers.tell.postMessage({ name: "testFront", body: {} }); await sleep(200);
const front = document.hasFocus();   // the editor counts as focused only while the window is in front
press(v.contentDOM, "f", { metaKey: true, code: "KeyF", keyCode: 70 }); await sleep(300);
if (!front) out.push("SKIPPED ⌘F looks for the selected words: the test window wasn't in front");
else ok("⌘F looks for the selected words", !v.hasFocus && $("search-text").value === "A zorblat" && !document.querySelector("#editor .cm-search"), $("search-text").value);
$("search-all").click(); await type("e");
ok("a very common letter lists only the first 300", rows().length === 300 && $("search-list").textContent.includes("Only the first 300"));
$("search-text").value = "the"; const t0 = performance.now(); tell.find(); const took = performance.now() - t0;   // timed directly: a window behind others has slow timers
ok("quick", took < 300, `${Math.round(took)} ms`);
tell.closeSearch(); tell.findReplace(); await sleep(300);
ok("find and replace is still there for one chapter", !!document.querySelector("#editor .cm-search [name=replace]"));
ok("nothing was saved by any of this", tell.hasUnsaved() && !(await api.read(A + ".md")).text.includes("Zorblat"));
return out.join("\n");
