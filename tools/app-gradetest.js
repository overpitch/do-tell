// Run like app-selftest.js, on a copy only. Checks that the reading grade in the status bar keeps up
// with typing, and that a chapter left right after an edit doesn't keep its old numbers.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const status = () => document.getElementById("status").textContent;
const [A, B] = tell.chapters();
const LONG = "\n\n" + "Extraordinarily complicated institutional considerations ".repeat(60) + "ended.\n";
const add = () => { const v = tell.view(); v.dispatch({ changes: { from: v.state.doc.length, insert: LONG } }); };
const stats = p => tell.docs.get(p).stats;
const shown = p => `Reading grade ${stats(p).grade.toFixed(1)}`;

await tell.openChapter(A); await sleep(600);
ok("the status bar shows the grade", status().includes(shown(A)), status());
const g0 = stats(A).grade, s0 = status();
add(); await sleep(900);
ok("the grade follows typing, unsaved", stats(A).grade > g0 && status() !== s0 && status().includes(shown(A)), status());

const w1 = stats(A).words;
add(); await tell.openChapter(B); await sleep(900);
ok("a chapter left at once has its new numbers", stats(A).words === w1 + 241, `${w1} -> ${stats(A).words}`);
document.getElementById("open-table").click(); await sleep(200);
const cells = [...document.querySelectorAll("#table tr[data-i]")][0].children;
ok("and so does the Chapter table", cells[3].textContent === stats(A).words.toLocaleString("en-US") && cells[4].textContent === stats(A).grade.toFixed(1), cells[4].textContent);
ok("the status bar is about the chapter now open", status().includes(shown(B)), status());
await tell.openChapter(A); await sleep(300);
const v = tell.view(); v.dispatch({ changes: { from: 0, to: v.state.doc.length } }); await sleep(900);
ok("an empty chapter shows no grade", status().startsWith("0 words · Unsaved"), status());
return out.join("\n");
