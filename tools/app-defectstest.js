// Run like app-selftest.js, on a copy only. Checks the Defects tab: a pasted list becomes a checklist kept at the
// bottom of the chapter's breakdown sheet file; each defect is open, fixed or kept as is; quoted wording is found
// in the chapter. Also checks lists and indenting in the breakdown sheet. All the text typed here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes) => out.push((yes ? "ok   " : "FAIL ") + what);
const { api } = await import("./api.js");
const $ = id => document.getElementById(id), rows = () => [...document.querySelectorAll("#defects-list .defect")];
const shown = el => !!el && el.getClientRects().length > 0;

const p = tell.chapters()[1], sp = p + " - cbs.md";
await tell.openChapter(p); await sleep(300);
tell.showTab("highlights");
const v = tell.view();
v.dispatch({ changes: { from: 0, insert: "The lantern swung twice Its lite was the color of weak tea, and nobody came to recieve her.\n\n" } });
await tell.save(); await sleep(300);
const sheetBefore = (await api.read(sp)).text;

// The tab.
tell.toggleDefects(); await sleep(400);
ok("Defects opens from its command, and all the tabs fit", tell.layout().tab === "defects" && shown($("defects")) && $("tab-defects").getAttribute("aria-selected") === "true"
  && document.querySelector(".tabs button").getBoundingClientRect().left >= $("tools").getBoundingClientRect().left + 8);
ok("titled with the chapter", /^Defects - Chapter 2, /.test($("defects-name").textContent));
ok("an empty list says so and offers the box to paste into", $("defects-count").textContent === "No defects are listed for this chapter." && shown($("defects-text")) && !shown($("defects-open-paste")));

// Pasting a list.
$("defects-text").value = `Notes on this chapter:\n\n* "The lantern swung twice" has no full stop.\n* Spelling: "lite", "recieve" and "seperate".\n* “Its lite was the colour" should be "Its light was the color".\n* The middle sags.\n`;
$("defects-add").click(); await sleep(400);
ok("each bullet becomes a defect", rows().length === 4 && $("defects-count").textContent === "4 of 4 open");
ok("it says what it added and what it left out", $("defects-said").textContent === "Added 4. This line has no number or bullet, so it was left out." && $("defects-left").querySelector(".leftout p").textContent === "Notes on this chapter:");
$("defects-left").querySelector("[data-act=hide]").click(); await sleep(150);
ok("the left-out line can be put away", !shown($("defects-left")));
const marks = r => [...r.querySelectorAll(".q,.gone")].map(q => (q.classList.contains("q") ? "F" : "m")).join("");
ok("wording in quotes is found in the chapter, or shown as not there", rows().map(marks).join(",") === "F,FFm,mm,");
ok("open defects' passages are underlined in the chapter", [...document.querySelectorAll("#editor .an-defect")].map(e => e.textContent).join("|") === "The lantern swung twice|lite");
ok("the chapter list shows how many are open", document.querySelector(".ch.current .todo").textContent === "4" && shown(document.querySelector(".ch.current .todo")));
ok("adding counts as unsaved", tell.hasUnsaved() && $("defects-name").textContent.endsWith(" •"));
await tell.save(); await sleep(300);
let r = await api.read(sp);
ok("saved at the bottom of the sheet's file, the sheet above untouched", r.text.startsWith(sheetBefore) && /\n# Defects\n\n- \[ \] "The lantern swung twice" has no full stop\.\n- \[ \] Spelling: /.test(r.text.slice(sheetBefore.length)) && !tell.hasUnsaved() && !$("defects-name").textContent.endsWith("•"));

// Going to a passage.
rows()[1].querySelectorAll(".q")[1].click(); await sleep(200);
let sel = v.state.selection.main;
ok("clicking quoted wording selects it in the chapter", v.state.sliceDoc(sel.from, sel.to) === "recieve");
rows()[0].querySelector(".what p").click(); await sleep(200);
sel = v.state.selection.main;
ok("clicking a defect goes to its first passage", v.state.sliceDoc(sel.from, sel.to) === "The lantern swung twice");
// Fixing it in the chapter: the wording is no longer found.
v.dispatch({ changes: { from: v.state.doc.toString().indexOf("recieve"), to: v.state.doc.toString().indexOf("recieve") + 7, insert: "receive" } });
await sleep(700);
ok("once fixed in the chapter, the wording shows as not there", marks(rows()[1]) === "Fmm");

// A defect whose wording isn't there goes to the closest match, says it's a guess, and can be given its place by hand.
rows()[2].querySelector(".what p").click(); await sleep(200);
sel = v.state.selection.main;
ok("clicking a defect whose quotes aren't found goes to the closest sentence", v.state.sliceDoc(sel.from, sel.to).startsWith("The lantern swung twice Its lite was the color of weak tea"));
ok("and says it's only the closest match", shown(rows()[2].querySelector(".guess")) && !rows()[0].querySelector(".guess"));
const tea = v.state.doc.toString().indexOf("weak tea");
v.dispatch({ selection: { anchor: tea, head: tea + 8 } });
rows()[2].querySelector("[data-act=pin]").click(); await sleep(300);
ok("Set Place takes away the guess note", !rows()[2].querySelector(".guess") && rows()[2].querySelector(".what p").title.length > 0);
v.dispatch({ selection: { anchor: 0 } });
rows()[2].querySelector(".what p").click(); await sleep(200);
sel = v.state.selection.main;
ok("from then on, clicking it goes there, with no guess", v.state.sliceDoc(sel.from, sel.to) === "weak tea" && !rows()[2].querySelector(".guess"));
v.dispatch({ selection: { anchor: 5 } });
rows()[3].querySelector(".what p").click(); await sleep(200);
ok("a note about the whole chapter goes nowhere and says nothing", v.state.selection.main.from === 5 && v.state.selection.main.empty && !rows()[3].querySelector(".guess"));

// Fixed, kept as is, open again.
rows()[0].querySelector(".box").click(); await sleep(150);
rows()[3].querySelector("[data-act=keep]").click(); await sleep(150);
ok("ticking marks it fixed; Keep as is marks it kept", rows().map(x => x.className.replace("defect ", "")).join(",") === "fixed,open,open,kept" && $("defects-count").textContent === "2 of 4 open");
ok("a fixed defect's passage is no longer underlined; a place set by hand is", [...document.querySelectorAll("#editor .an-defect")].map(e => e.textContent).join("|") === "lite|weak tea");
ok("the chapter list follows", document.querySelector(".ch.current .todo").textContent === "2");
await tell.save(); await sleep(300);
r = await api.read(sp);
ok("saved as a checklist any markdown app can read", r.text.includes("weak tea -->\n") && r.text.includes('\n- [x] "The lantern swung twice" has no full stop.\n') && r.text.includes("\n- [x] (kept) The middle sags.\n") && r.text.includes('\n- [ ] Spelling: "lite"'));
rows()[1].querySelector(".box").click(); await sleep(100); rows()[2].querySelector(".box").click(); await sleep(150);
ok("all handled says so", $("defects-count").textContent === "All 4 handled: 3 fixed, 1 kept as is" && document.querySelector(".ch.current .todo").textContent === "");
rows()[2].querySelector(".box").click(); await sleep(150);
ok("a tick box opens a defect again", $("defects-count").textContent === "1 of 4 open");
$("defects-show-handled").click(); await sleep(150);
ok("the handled ones can be hidden", rows().length === 1 && $("defects-count").textContent === "1 of 4 open");
$("defects-show-handled").click(); await sleep(150);
await tell.save(); await sleep(300);

// Ticked in Typora: the list reloads.
r = await api.read(sp);
await api.write(sp, r.text.replace("- [ ] “Its lite", "- [x] “Its lite"), r.hash);
await sleep(2500);
ok("a tick made in another app shows here", $("defects-count").textContent === "All 4 handled: 3 fixed, 1 kept as is" && !tell.hasUnsaved());

// The marks and the counts show only on this tab.
tell.showTab("highlights"); await sleep(300);
ok("off the Defects tab, nothing is underlined and the chapter list is as before", !document.querySelector("#editor .an-defect") && !shown(document.querySelector(".ch.current .todo")));

// Another chapter has its own list; coming back finds this one as it was.
await tell.openChapter(tell.chapters()[2]); tell.showTab("defects"); await sleep(400);
ok("another chapter starts with no defects", $("defects-count").textContent === "No defects are listed for this chapter.");
await tell.openChapter(p); await sleep(400);
ok("and this chapter's list is still here", rows().length === 4);

// The breakdown sheet and Scene Design never show the list, and keep saving around it.
tell.showTab("design"); await sleep(500);
const sv = tell.sheetView(), qv = tell.questionsView();
ok("the sheet and Scene Design don't show the defects", !sv.state.doc.toString().includes("Defects") && !qv.state.doc.toString().includes("# Defects") && !qv.state.doc.toString().includes("lantern"));
await tell.save(); await sleep(300);
r = await api.read(sp);
ok("Scene Design goes in above the defects", r.text.startsWith(sheetBefore) && r.text.indexOf("# Scene Design") > 0 && r.text.indexOf("# Scene Design") < r.text.indexOf("# Defects") && r.text.trimEnd().endsWith("- [x] (kept) The middle sags."));

// Removing: the handled ones go; with none left, the heading goes too and the file is as it was above.
tell.showTab("defects"); await sleep(300);
const realConfirm = window.confirm; window.confirm = () => true;
$("defects-clear").click(); await sleep(200);
window.confirm = realConfirm;
await tell.save(); await sleep(300);
r = await api.read(sp);
ok("with every defect removed the heading goes too", rows().length === 0 && !r.text.includes("# Defects") && r.text.startsWith(sheetBefore) && r.text.includes("# Scene Design"));

// ---------- a list copied from a web page, whose numbers aren't in the plain text ----------
{
  const { listText } = await import("./pastelist.js");
  const html = `<p>The opening works.<br>Start here</p><ol><li><p>The <b>bell</b> rings twice.</p></li><li><p>The cart is red, then blue.</p><p>Pick one.</p></li></ol><p>Words<br>3. "a loafs": "a loaf"<br>4. "the the": "the"<br>One for Dawn: three sons.</p>`;
  ok("the numbers are put back", listText(html) === `The opening works.\nStart here\n1. The bell rings twice.\n2. The cart is red, then blue.\n   Pick one.\nWords\n3. "a loafs": "a loaf"\n4. "the the": "the"\nOne for Dawn: three sons.`);
  ok("bullets, inner lists, starting numbers and tick boxes too", listText(`<ol start="5"><li>five<ul><li>under</li></ul></li><li>six</li></ol><ul><li><input type="checkbox" checked> done</li></ul>`) === "5. five\n   - under\n6. six\n- [x] done");
  ok("text with no list in it is left to the ordinary paste", listText("<p>1. one</p>") === null && listText("") === null);
  await tell.openChapter(tell.chapters()[3]); tell.showTab("defects"); await sleep(400);
  const box = $("defects-text"), clip = new DataTransfer();
  clip.setData("text/html", html); clip.setData("text/plain", "plain");
  box.focus();
  box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: clip, bubbles: true, cancelable: true }));
  ok("pasting into the box keeps the numbers", box.value === listText(html));
  $("defects-add").click(); await sleep(300);
  ok("every number is added, and the other lines are shown", $("defects-count").textContent === "4 of 4 open" && $("defects-left").querySelectorAll(".leftout").length === 4);
  $("defects-left").querySelectorAll("[data-act=one]")[3].click(); await sleep(200);
  ok("a left-out line can be added after all", $("defects-count").textContent === "5 of 5 open" && rows()[4].textContent.includes("One for Dawn") && $("defects-left").querySelectorAll(".leftout").length === 3);
  await tell.save();
  await tell.openChapter(p); await sleep(400);
}

// ---------- lists and indenting in the breakdown sheet ----------
tell.showTab("breakdown"); await sleep(400);
const press = (key, shift) => sv.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, shiftKey: !!shift, bubbles: true, cancelable: true }));
const type = t => sv.dispatch(sv.state.replaceSelection(t));
const end = sv.state.doc.length;
sv.dispatch({ changes: { from: end, insert: "\nMade-up list:\n\n1. " }, selection: { anchor: end + "\nMade-up list:\n\n1. ".length } });
sv.focus();
type("first"); press("Enter"); type("second"); press("Enter"); press("Tab"); type("under second"); press("Enter"); type("also under");
press("Enter"); press("Tab"); type("deeper"); press("Enter"); press("Tab", true); press("Tab", true); type("back out"); press("Enter"); press("Enter");
await sleep(300);
ok("Enter numbers the next item; Tab and Shift-Tab move it in and out and renumber it", sv.state.doc.toString().endsWith("1. first\n2. second\n   1. under second\n   2. also under\n      1. deeper\n3. back out\n"));
const lineEl = t => [...document.querySelectorAll("#sheet-editor .cm-line")].find(l => l.textContent.trim() === t);
const left = t => { const m = lineEl(t).querySelector(".li-mark"), r2 = document.createRange(); r2.selectNodeContents(m); return r2.getBoundingClientRect().left - $("sheet-editor").querySelector(".cm-content").getBoundingClientRect().left; };
const a = left("1. first"), b = left("1. under second"), c = left("1. deeper");
ok("a numbered item sits in from the edge, and each level sits further in", a > 20 && b - a > 20 && Math.abs((c - b) - (b - a)) < 2);
const st = sv.state.doc.toString(), from = st.indexOf("1. first"), to = st.indexOf("3. back out") + 4;
sv.dispatch({ selection: { anchor: from, head: to } }); press("Tab");
ok("Tab moves every selected line in", sv.state.doc.toString().endsWith("   1. first\n   2. second\n      1. under second\n      2. also under\n         1. deeper\n   3. back out\n"));
press("Tab", true);
ok("Shift-Tab moves them back", sv.state.doc.toString().endsWith("1. first\n2. second\n   1. under second\n   2. also under\n      1. deeper\n3. back out\n"));
await tell.save(); await sleep(300);
r = await api.read(sp);
ok("the sheet saves exactly what was typed", r.text.includes("\nMade-up list:\n\n1. first\n2. second\n   1. under second\n   2. also under\n      1. deeper\n3. back out\n") && !tell.hasUnsaved());
tell.showTab("highlights");
return out.join("\n");
