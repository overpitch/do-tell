// Run like app-selftest.js, on a FRESH copy only. Checks the Checklist tab: the first-draft steps for each chapter,
// ticked in "First Draft Checklist.md" in the book's folder. The step wording typed here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes) => out.push((yes ? "ok   " : "FAIL ") + what);
const { api } = await import("./api.js");
const { titleOf } = await import("./chapters.js");
const $ = id => document.getElementById(id), shown = el => !!el && el.getClientRects().length > 0;
const F = "First Draft Checklist.md", disk = async () => (await api.read(F)).text;
const rows = () => [...document.querySelectorAll("#checklist-steps .item")];
const ticked = () => rows().map(r => r.classList.contains("fixed") ? 1 : 0).join("");
const badge = i => document.querySelectorAll(".ch")[i].querySelector(".todo");
const click = async label => { for (let i = 0; i < 40; i++) { const b = [...document.querySelectorAll(".modal button")].find(x => x.textContent.startsWith(label)); if (b) { b.click(); return; } await sleep(50); } throw new Error("no button " + label); };

ok("the copy has no checklist file to begin with", !(await api.read(F)).exists);
const chapters = tell.chapters().slice(), name = p => titleOf(p.split("/").pop());
await tell.openChapter(chapters[1]); await sleep(200);
tell.showTab("highlights"); tell.toggleChecklist(); await sleep(400);
const bar = document.querySelector(".tabs");
ok("the tab opens beside the chapter, and all the tabs fit", tell.layout().tab === "checklist" && shown($("checklist")) && shown($("editor"))
  && document.querySelector(".tabs button").getBoundingClientRect().left >= $("tools").getBoundingClientRect().left + 4 && bar.scrollWidth <= bar.clientWidth
  && [...bar.querySelectorAll("button")].every(b => { const g = document.createRange(); g.selectNodeContents(b.lastChild); return g.getClientRects().length === 1 && b.scrollWidth <= b.clientWidth; }));
ok("the starting six steps, none ticked", rows().length === 6 && ticked() === "000000" && /^Chapter 2, .*: 0 of 6 done$/.test($("checklist-count").textContent));

rows()[0].click(); await sleep(100);
rows()[3].querySelector(".box").click(); await sleep(100);
ok("ticked by clicking the step or its box", ticked() === "100100" && /2 of 6 done$/.test($("checklist-count").textContent));
ok("the chapter list shows how far it's got", badge(1).textContent === "2/6" && shown(badge(1)) && !shown(badge(0)));
ok("counts as unsaved, and nothing is written before saving", tell.unsavedNames().includes("1st Draft") && !(await api.read(F)).exists);
await tell.save(); await sleep(200);
const want = `# First Draft Checklist\n\n## ${name(chapters[1])}\n\n- [x] What do things look like?\n- [ ] What do they feel like? (Emotions)\n` +
  `- [ ] Does the dialog move the scene without any narration at all?\n- [x] Sentence-by-sentence, filter for phrases and words\n- [ ] Reading level\n- [ ] Ask AI to list the defects, then repair each\n`;
ok("saved as a plain checklist", (await disk()) === want && !tell.hasUnsaved());
await sleep(2500);
ok("the file isn't taken for a chapter", tell.chapters().join() === chapters.join() && !document.querySelector('[data-add-book="First Draft Checklist"]'));

await tell.openChapter(chapters[2]); await sleep(300);
ok("another chapter starts with none ticked", ticked() === "000000");
for (let i = 0; i < 6; i++) { rows()[i].click(); await sleep(60); }
ok("all ticked is a first draft", $("checklist-count").textContent.endsWith(": first draft") && $("checklist-count").classList.contains("done")
  && badge(2).textContent === "✓" && badge(2).classList.contains("first"));
rows()[5].click(); await sleep(60);
ok("unticking one takes it back", /5 of 6 done$/.test($("checklist-count").textContent) && badge(2).textContent === "5/6");
rows()[5].click(); await sleep(60);
await tell.save(); await sleep(200);

// Changing the steps.
$("checklist-change").click(); await sleep(100);
ok("the steps open for changing", shown($("checklist-template")) && $("checklist-template").value.startsWith("1. What do things look like?") && !shown($("checklist-change")));
$("checklist-template").value = "1. What do things look like?\n2. What does it smell like?\n3. Does the dialog move the scene without any narration at all?\n4. Sentence-by-sentence, filter for phrases and words\n5. Reading level\n6. Ask AI to list the defects, then repair each\n7. Read it aloud\n";
$("checklist-done").click(); await sleep(300);
ok("the new steps show, numbered", rows().length === 7 && rows()[6].textContent.includes("7. Read it aloud") && !shown($("checklist-template")));
ok("a reworded step keeps its ticks, and a new step starts unticked", ticked() === "1111110" && /6 of 7 done$/.test($("checklist-count").textContent) && badge(2).textContent === "6/7");
ok("the reworded step is changed in the file, waiting for a save", (await disk()).includes("] What do they feel like?") && tell.hasUnsaved());
await tell.save(); await sleep(200);
ok("and saved", !(await disk()).includes("What do they feel like?") && (await disk()).includes("- [x] What does it smell like?"));
const pref = await api.prefRead("checklist-steps");
ok("the steps are kept as a setting", pref.exists && pref.text.includes("7. Read it aloud"));
$("checklist-change").click(); await sleep(100);
$("checklist-template").value = "\n  \n"; $("checklist-done").click(); await sleep(150);
ok("an empty list is refused", shown($("checklist-said")) && shown($("checklist-template")));
$("checklist-cancel").click(); await sleep(100);
ok("Cancel leaves the steps alone", rows().length === 7 && !shown($("checklist-template")));
rows()[6].click(); await sleep(60);
ok("ticking the new step makes a first draft again", $("checklist-count").textContent.endsWith(": first draft"));
await tell.save(); await sleep(200);

// Changed in Typora.
let r = await api.read(F);
await api.write(F, r.text.replace(`## ${name(chapters[1])}\n\n- [x] What do things look like?`, `## ${name(chapters[1])}\n\n- [ ] What do things look like?`), r.hash); await sleep(3500);
await tell.openChapter(chapters[1]); await sleep(300);
ok("a change made in another app shows up", ticked().startsWith("0") && badge(1).textContent === "1/7");
rows()[2].click(); await sleep(60);
r = await api.read(F);
await api.write(F, r.text + "\nA note.\n", r.hash); await sleep(3500);
ok("a clash is marked and the tick is kept", $("checklist-name").textContent.includes("⚠") && shown($("checklist-clash")) && ticked()[2] === "1");
const ask = window.confirm; let asked = 0;
window.confirm = () => { asked++; return false; };
await tell.save(); await sleep(200);
ok("saving asks first, and Cancel writes nothing", asked === 1 && (await disk()).endsWith("A note.\n") && tell.hasUnsaved());
window.confirm = () => true;
await tell.save(); await sleep(200);
window.confirm = ask;
ok("saying yes saves this version", !tell.hasUnsaved() && $("checklist-name").textContent === "1st Draft");

// Moving and renaming chapters.
await tell.moveChapter(1, 0); await sleep(800);
ok("after a chapter moves, its ticks follow", badge(0).textContent === "2/7" && (await disk()).includes(`## ${name(chapters[1])}\n`));
const p = tell.renameChapter(tell.chapters()[2].split("/").pop()); await sleep(150);
document.querySelector(".modal-input").value = "Renamed Here"; await click("Rename"); await p; await sleep(800);
ok("after a rename, the heading follows", (await disk()).includes("## Renamed Here\n") && badge(2).textContent === "✓");
tell.toggleChecklist(); await sleep(150);
ok("the same key again puts it away", !tell.layout().tools);
tell.showTab("highlights");
return out.join("\n");
