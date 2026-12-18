// Run like app-selftest.js, on a copy only. Checks the To Do tab: general to-dos and ones filed under a chapter,
// kept in "To Do.md" in the book's folder. All the text typed here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes) => out.push((yes ? "ok   " : "FAIL ") + what);
const { api } = await import("./api.js");
const { titleOf } = await import("./chapters.js");
const $ = id => document.getElementById(id), shown = el => !!el && el.getClientRects().length > 0;
const F = "To Do.md", disk = async () => (await api.read(F)).text;
const row = t => [...document.querySelectorAll("#todo-lists .item")].find(r => r.querySelector(".words")?.textContent === t);
const under = t => { let e = row(t); while (e && e.tagName !== "H3") e = e.previousElementSibling; return e && e.textContent; };
const pick = async label => { const m = [...document.querySelectorAll(".pop [role=menuitem]")].find(x => x.textContent === label); m.click(); await sleep(120); };
const more = async t => { row(t).querySelector(".more").click(); await sleep(120); };
const add = async (t, btn = "todo-add") => { $("todo-text").value = t; $(btn).click(); await sleep(120); };

const start = await api.read(F);
ok("the copy has no To Do file to begin with", !start.exists);
await tell.openChapter(tell.chapters()[1]); await sleep(200);
const chapters = tell.chapters().slice(), name = p => titleOf(p.split("/").pop());
tell.showTab("highlights"); tell.toggleTodo(); await sleep(400);
const bar = document.querySelector(".tabs");
ok("the tab opens beside the chapter, and all the tabs fit", tell.layout().tab === "todo" && shown($("todo")) && shown($("editor")) && $("tab-todo").textContent === "To Do"
  && document.querySelector(".tabs button").getBoundingClientRect().left >= $("tools").getBoundingClientRect().left + 8 && bar.scrollWidth <= bar.clientWidth);
ok("empty to begin with", $("todo-count").textContent === "Nothing on the list yet." && !tell.hasUnsaved());

await add("Check the tides");
$("todo-text").value = "Pick a title"; $("todo-text").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await sleep(120);
await add("- Name the keeper\n   - ask Ann", "todo-add-here");
ok("added to General, by button and by Return", under("Check the tides") === "General" && under("Pick a title") === "General");
ok("added to this chapter, with a step under it", /^Chapter 2, /.test(under("Name the keeper")) && row("ask Ann").getBoundingClientRect().left === row("Name the keeper").getBoundingClientRect().left && parseFloat(getComputedStyle(row("ask Ann")).paddingLeft) > 10);
ok("counted, and counts as unsaved", $("todo-count").textContent === "4 of 4 still to do" && tell.hasUnsaved() && tell.unsavedNames().includes("To Do"));
const badge = i => document.querySelectorAll(".ch")[i].querySelector(".todo");
ok("the chapter list shows how many", badge(1).textContent === "2" && shown(badge(1)) && badge(0).textContent === "");
ok("nothing is written before saving", !(await api.read(F)).exists);
await tell.save(); await sleep(200);
ok("saved as a plain checklist", (await disk()) === `# To Do\n\n- [ ] Check the tides\n- [ ] Pick a title\n\n## ${name(chapters[1])}\n\n- [ ] Name the keeper\n   - [ ] ask Ann\n` && !tell.hasUnsaved());
await sleep(2500);
ok("the file isn't taken for a chapter", tell.chapters().join() === chapters.join() && !document.querySelector('[data-add-book="To Do"]'));

await more("Check the tides"); await pick("Move to This Chapter");
ok("moved from General to this chapter", /^Chapter 2, /.test(under("Check the tides")));
$("todo-said").querySelector("button").click(); await sleep(120);
ok("and undone", under("Check the tides") === "General" && !tell.hasUnsaved());
await more("Check the tides"); await pick("Move to Another Chapter…");
ok("every chapter is offered", document.querySelectorAll(".pop [role=menuitem]").length === chapters.length);
document.querySelectorAll(".pop [role=menuitem]")[2].click(); await sleep(120);
ok("moved to another chapter, still in sight", /^Chapter 3, /.test(under("Check the tides")) && badge(2).textContent === "1");
$("todo-show-all").click(); await sleep(120);
ok("the other chapters' can be hidden", !row("Check the tides") && row("Name the keeper"));
await tell.openChapter(chapters[2]); await sleep(300);
ok("opening that chapter shows its own", /^Chapter 3, /.test(under("Check the tides")) && !row("Name the keeper"));
$("todo-show-all").click(); await sleep(120);
await more("Check the tides"); await pick("Move to General");
ok("and moved back to General", under("Check the tides") === "General");

row("Pick a title").querySelector(".box").click(); await sleep(120);
ok("ticked", row("Pick a title").classList.contains("fixed") && $("todo-count").textContent === "3 of 4 still to do");
$("todo-show-done").click(); await sleep(120);
ok("finished ones can be hidden", !row("Pick a title"));
$("todo-show-done").click(); await sleep(120);
row("ask Ann").querySelector(".words").click();   // no wait here: another window taking the focus would close the box
let b = $("todo-lists").querySelector("textarea");
b.value = "ask Bea"; await tell.save(); await sleep(200);
ok("reworded in place, and saving keeps it", !!row("ask Bea") && (await disk()).includes("   - [ ] ask Bea\n") && (await disk()).includes("- [x] Pick a title\n"));
$("todo-clear").click(); await sleep(120);
ok("finished ones cleared out", !row("Pick a title") && $("todo-said").textContent.startsWith("Removed 1 finished."));
await tell.save(); await sleep(200);

// Changed in Typora.
let r = await api.read(F);
await api.write(F, r.text + "\n## Research\n\n- [ ] old ships\n", r.hash); await sleep(3500);
ok("a change made in another app shows up, under its own heading", under("old ships") === "Research");
await add("mine");
r = await api.read(F);
await api.write(F, r.text.replace("old ships", "older ships"), r.hash); await sleep(3500);
ok("a clash is marked and nothing is lost", $("todo-name").textContent.includes("⚠") && shown($("todo-clash")) && !!row("mine") && (await disk()).includes("older ships"));
const ask = window.confirm; let asked = 0;
window.confirm = () => { asked++; return false; };
await tell.save(); await sleep(200);
ok("saving asks first, and Cancel writes nothing", asked === 1 && (await disk()).includes("older ships") && tell.hasUnsaved());
window.confirm = () => true;
await tell.save(); await sleep(200);
window.confirm = ask;
ok("saying yes saves this version", (await disk()).includes("- [ ] mine\n") && !tell.hasUnsaved() && $("todo-name").textContent === "To Do");

// Moving chapters.
await tell.moveChapter(1, 0); await sleep(800);
ok("after a chapter moves, its to-dos follow", /^Chapter 1, /.test(under("Name the keeper")) && badge(0).textContent === "2");
ok("and the file didn't need changing", (await disk()).includes(`## ${name(chapters[1])}\n`));
tell.toggleTodo(); await sleep(150);
ok("the same key again puts it away", !tell.layout().tools);
tell.showTab("highlights");
return out.join("\n");
