// Run like app-selftest.js, on a fresh copy only. Checks that a fixed defect leaves the Defects tab by itself, that
// nothing else in the sheet's file changes, and that Undo brings it back. All the text typed here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : ": " + more));
const { api } = await import("./api.js");
const $ = id => document.getElementById(id), rows = () => [...document.querySelectorAll("#defects-list .defect .what p:first-child")].map(p => p.textContent);
const p = tell.chapters()[1], sp = p + " - cbs.md", file = async () => (await api.read(sp)).text;
await tell.openChapter(p); tell.showTab("defects"); await sleep(400);
const v = tell.view(), doc = () => v.state.doc.toString();
const swap = (a, b) => { const i = doc().indexOf(a); v.dispatch({ changes: { from: i, to: i + a.length, insert: b }, selection: { anchor: i + b.length }, userEvent: "input" }); };
const away = () => v.dispatch({ selection: { anchor: v.state.doc.length } });
v.dispatch({ changes: { from: 0, insert: "The old baker sold her a loafs, and nobody came to recieve her.\n\nThe cart stood by the purple stove. (fix the cart###)\n\nThe bell was a rain coat of winter.\n\n" } });
const list = [`"sold her a loafs" should be "sold her a loaf."`, `The cart is outside in winter: "stood by the purple stove." The marker "(fix the cart###)" is still in there.`,
  `"a rain coat of winter" should be "a raincoat of winter."`, `Spelling: "recieve".`, `The middle sags.`];
const paste = async () => { if ($("defects-paste").hidden) $("defects-open-paste").click(); $("defects-text").value = list.map(x => "- " + x).join("\n"); $("defects-add").click(); await sleep(300); };
await paste(); await tell.save(); await sleep(400);
const start = await file();
ok("nothing goes while the wording is all there", rows().length === 5 && $("defects-gone").hidden && list.every(x => start.includes("- [ ] " + x + "\n")), rows().join(" / "));

swap("a loafs", "a loaf"); await sleep(700);
ok("a defect stays while the cursor is still in its paragraph", rows().length === 5);
away(); await sleep(500);
ok("and goes when the cursor leaves it", rows().length === 4 && !rows().join().includes("loafs") && $("defects-count").textContent === "4 of 4 open", rows().join(" / "));
ok("the tab says so, with a way back", !$("defects-gone").hidden && $("defects-gone").textContent.startsWith("Fixed, so taken off the list: “".slice(0, 29)) && !!$("defects-gone").querySelector("button"));
ok("the chapter list counts it out", document.querySelector(".ch.current .todo").textContent === "4");
ok("the file isn't touched before a save", await file() === start);
await tell.save(); await sleep(400);
ok("a save takes that one line out and changes nothing else", await file() === start.replace("- [ ] " + list[0] + "\n", "") && !tell.hasUnsaved());
tell.undo(); await sleep(700);
ok("Undo brings the defect back, in its place", rows().length === 5 && rows()[0].includes("loafs"), rows().join(" / "));
await tell.save(); await sleep(400);
ok("and the file is as it was", await file() === start);

swap("recieve", "receive"); await tell.save(); await sleep(500);
ok("saving counts as done with it, wherever the cursor is", rows().length === 4 && !(await file()).includes("recieve"), rows().join(" / "));
swap(" (fix the cart###)", ""); away(); await sleep(700);
ok("a sentence that's no longer true goes, the rest of its defect stays", rows().length === 4 && rows().includes(`The cart is outside in winter: "stood by the purple stove."`), rows().join(" / "));
tell.showTab("highlights"); await sleep(200);
swap("rain coat", "raincoat"); await tell.save(); await sleep(400);
let now = await file();
ok("it works with the tab put away too", !now.includes("rain coat") && now.includes(`- [ ] The cart is outside in winter: "stood by the purple stove."\n`) && !now.includes("The marker"));
tell.showTab("defects"); await sleep(300);
await paste();
ok("pasting the same list again brings back only what isn't fixed", rows().length === 3 && !/recieve|rain coat|The marker/.test(rows().join()) && rows().join().includes("loafs"), rows().join(" / ") + $("defects-said").textContent);
ok("and says what was left out", $("defects-said").textContent.includes("3 you already fixed were left out."), $("defects-said").textContent);

$("defects-gone").querySelector("button").click(); await sleep(300);
ok("Put It Back puts the last one back", rows().join().includes("rain coat"), rows().join(" / "));
await tell.save(); await sleep(400);
ok("and it stays put from then on", rows().join().includes("rain coat") && (await file()).includes(list[2]));

// Ticking works on the right one while a fixed one is out of sight but still in the file.
swap("a loafs", "a loaf"); away(); await sleep(700);
const n = rows().findIndex(t => t === "The middle sags.");
document.querySelectorAll("#defects-list .defect .box")[n].click(); await sleep(300);
await tell.save(); await sleep(400);
now = await file();
ok("ticking another one ticks the right one", now.includes("- [x] The middle sags.\n") && !now.includes("loafs") && (now.match(/- \[x\]/g) || []).length === 1, now.slice(now.indexOf("# Defects")));

// Fixed in another app: gone here at once, with nothing to save.
let c = await api.read(p + ".md");
await api.write(p + ".md", c.text.replace("stood by the purple stove", "stood by the door"), c.hash); await sleep(2800);
ok("a fix made in another app counts, and isn't an unsaved change", !rows().join().includes("purple") && !tell.hasUnsaved(), rows().join(" / "));
ok("no other part of the sheet has changed", (await file()).startsWith(start.slice(0, start.indexOf("# Defects"))));
await tell.openChapter(tell.chapters()[2]); await sleep(300); await tell.openChapter(p); await sleep(400);
ok("coming back to the chapter, it's still gone", !rows().join().includes("purple"));
await sleep(400);
const log = JSON.parse((await api.prefRead("defects-seen")).text);
ok("what was seen and fixed is remembered", Object.keys(log.removed).length >= 3 && Object.keys(log.stay).length === 1);
return out.join("\n");
