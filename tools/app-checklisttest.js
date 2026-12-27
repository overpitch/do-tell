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
ok("the starting seven steps, none ticked", rows().length === 7 && ticked() === "0000000" && /^Chapter 2, .*: 0 of 7 done$/.test($("checklist-count").textContent));

rows()[0].click(); await sleep(100);
rows()[3].querySelector(".box").click(); await sleep(100);
ok("ticked by clicking the step or its box", ticked() === "1001000" && /2 of 7 done$/.test($("checklist-count").textContent));
ok("the chapter list shows how far it's got", badge(1).textContent === "2/7" && shown(badge(1)) && !shown(badge(0)));
ok("counts as unsaved, and nothing is written before saving", tell.unsavedNames().includes("1st Draft") && !(await api.read(F)).exists);
await tell.save(); await sleep(200);
const want = `# First Draft Checklist\n\n## ${name(chapters[1])}\n\n- [x] What do things look like?\n- [ ] What do they feel like? (Emotions)\n` +
  `- [ ] Does the dialog move the scene without any narration at all?\n- [x] Sentence-by-sentence, filter for phrases and words\n- [ ] Reading level\n- [ ] Ask AI to list the defects, then repair each\n- [ ] Update the Wiki\n`;
ok("saved as a plain checklist", (await disk()) === want && !tell.hasUnsaved());
await sleep(2500);
ok("the file isn't taken for a chapter", tell.chapters().join() === chapters.join() && !document.querySelector('[data-add-book="First Draft Checklist"]'));

await tell.openChapter(chapters[2]); await sleep(300);
ok("another chapter starts with none ticked", ticked() === "0000000");
for (let i = 0; i < 7; i++) { rows()[i].click(); await sleep(60); }
ok("all ticked is a first draft", $("checklist-count").textContent.endsWith(": first draft") && $("checklist-count").classList.contains("done")
  && badge(2).textContent === "✓" && badge(2).classList.contains("first"));
rows()[5].click(); await sleep(60);
ok("unticking one takes it back", /6 of 7 done$/.test($("checklist-count").textContent) && badge(2).textContent === "6/7");
rows()[5].click(); await sleep(60);
await tell.save(); await sleep(200);

// The step that reads the chapter for the wiki, with made-up people.
const v = tell.view(), was = v.state.doc.toString(), put = async t => { v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); await sleep(100); };
const wiki = "# Wiki\n\n## Characters\n\n### Zorbla Voss\n\n- Known: Looks: her long red braid\n\n### Tarn Quombly\n";
await api.write("Wiki.md", wiki, null); await sleep(2500);
await put("Zorbla Voss, the harbor pilot, tied back her black hair. Tarn slept.\n\n“Late again,” said a bald man in a coat.\n");
const facts = () => [...document.querySelectorAll(".fact")], fact = t => facts().find(f => f.textContent.includes(t)), press = async (el, what) => { el.querySelector(`[data-${what}]`).click(); await sleep(150); };
const box = () => document.querySelector(".harvest");
rows()[6].click(); await sleep(60);
await press(box(), "readwiki");
ok("reading the chapter doesn't tick the step", ticked()[6] === "0" && facts().length === 3);
ok("what may clash comes first, and says with what", facts()[0].classList.contains("clash") && /black hair/.test(facts()[0].textContent) && facts()[0].textContent.includes("The wiki has “her long red braid”"));
ok("someone the text doesn't name can't be added yet", !!fact("a bald man") && !fact("a bald man").querySelector("[data-add]") && fact("a bald man").querySelector("[data-who]").textContent === "Who is it?");
await press(fact("a bald man"), "who"); [...document.querySelectorAll(".pop [data-i]")].find(d => d.textContent === "Tarn Quombly").click(); await sleep(150);
ok("until you say who it is", fact("a bald man").querySelector("[data-who]").textContent === "Tarn Quombly" && !!fact("a bald man").querySelector("[data-add]"));
await press(fact("a bald man"), "to"); await sleep(300);
const sel = v.state.selection.main;
ok("a click on the quote goes to it", v.state.sliceDoc(sel.from, sel.to) === "a bald man in a coat");
await press(fact("a bald man"), "add");
await press(fact("harbor pilot"), "skip");
ok("Add and Skip take them off the list", facts().length === 1 && /^Skipped/.test(box().querySelector(".said").textContent));
await press(box(), "undo");
ok("Undo brings the last one back", facts().length === 2 && !!fact("harbor pilot"));
await press(fact("harbor pilot"), "add"); await press(facts()[0], "skip");
ok("through the list, the step is ticked", !facts().length && ticked()[6] === "1" && /Nothing new/.test(box().textContent));
ok("nothing is written before saving", (await api.read("Wiki.md")).text === wiki && tell.unsavedNames().includes("Wiki"));
await tell.save(); await sleep(300);
const w = (await api.read("Wiki.md")).text, ch = name(chapters[2]);
ok("then it's in the wiki, with your own line as it was", w.includes(`- Known: Looks: her long red braid\n- Found: Work: “the harbor pilot”, in ${ch}\n`) && w.includes(`### Tarn Quombly\n\n- Found: Looks: “a bald man in a coat”, in ${ch}\n`) && /## Skipped\n\n- “[^”]*black hair”, in /.test(w));
await tell.openChapter(chapters[1]); await sleep(300);
ok("another chapter has to be asked for", !facts().length && !!box().querySelector("[data-readwiki]"));
await tell.openChapter(chapters[2]); await sleep(300);
await put(was); await tell.save(); await sleep(200);

// Changing the steps.
$("checklist-change").click(); await sleep(100);
ok("the steps open for changing", shown($("checklist-template")) && $("checklist-template").value.startsWith("1. What do things look like?") && !shown($("checklist-change")));
$("checklist-template").value = "1. What do things look like?\n2. What does it smell like?\n3. Does the dialog move the scene without any narration at all?\n4. Sentence-by-sentence, filter for phrases and words\n5. Reading level\n6. Ask AI to list the defects, then repair each\n7. Update the Wiki\n8. Read it aloud\n";
$("checklist-done").click(); await sleep(300);
ok("the new steps show, numbered", rows().length === 8 && rows()[7].textContent.includes("8. Read it aloud") && !shown($("checklist-template")));
ok("a reworded step keeps its ticks, and a new step starts unticked", ticked() === "11111110" && /7 of 8 done$/.test($("checklist-count").textContent) && badge(2).textContent === "7/8");
ok("the reworded step is changed in the file, waiting for a save", (await disk()).includes("] What do they feel like?") && tell.hasUnsaved());
await tell.save(); await sleep(200);
ok("and saved", !(await disk()).includes("What do they feel like?") && (await disk()).includes("- [x] What does it smell like?"));
const pref = await api.prefRead("checklist-steps");
ok("the steps are kept as a setting", pref.exists && pref.text.includes("8. Read it aloud"));
$("checklist-change").click(); await sleep(100);
$("checklist-template").value = "\n  \n"; $("checklist-done").click(); await sleep(150);
ok("an empty list is refused", shown($("checklist-said")) && shown($("checklist-template")));
$("checklist-cancel").click(); await sleep(100);
ok("Cancel leaves the steps alone", rows().length === 8 && !shown($("checklist-template")));
rows()[7].click(); await sleep(60);
ok("ticking the new step makes a first draft again", $("checklist-count").textContent.endsWith(": first draft"));
await tell.save(); await sleep(200);

// Changed in Typora.
let r = await api.read(F);
await api.write(F, r.text.replace(`## ${name(chapters[1])}\n\n- [x] What do things look like?`, `## ${name(chapters[1])}\n\n- [ ] What do things look like?`), r.hash); await sleep(3500);
await tell.openChapter(chapters[1]); await sleep(300);
ok("a change made in another app shows up", ticked().startsWith("0") && badge(1).textContent === "1/8");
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
ok("after a chapter moves, its ticks follow", badge(0).textContent === "2/8" && (await disk()).includes(`## ${name(chapters[1])}\n`));
const p = tell.renameChapter(tell.chapters()[2].split("/").pop()); await sleep(150);
document.querySelector(".modal-input").value = "Renamed Here"; await click("Rename"); await p; await sleep(800);
ok("after a rename, the heading follows", (await disk()).includes("## Renamed Here\n") && badge(2).textContent === "✓");
tell.toggleChecklist(); await sleep(150);
ok("the same key again puts it away", !tell.layout().tools);
tell.showTab("highlights");
return out.join("\n");
