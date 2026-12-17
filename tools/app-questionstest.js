// Run like app-selftest.js, on a copy only. Checks the Scene Design questions (the Design tab): kept at the
// bottom of the sheet's file, shown beside the sheet, saved without touching the rest of the sheet.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes) => out.push((yes ? "ok   " : "FAIL ") + what);
const { api } = await import("./api.js");
const has = c => document.body.classList.contains(c);
tell.showTab("highlights");

// An existing sheet with no questions: they're added when the panel opens, as an unsaved edit.
const p = tell.chapters()[2], sp = p + " - cbs.md";
await tell.openChapter(p); await sleep(300);
const before = (await api.read(sp)).text;
ok("the sheet starts with no questions", !before.includes("# Scene Design"));
tell.toggleQuestions(); await sleep(400);
const qv = tell.questionsView();
ok("the questions panel shows the questions", has("show-questions") && qv.state.doc.toString().startsWith("For each scene:"));
ok("adding them counts as unsaved", tell.hasUnsaved());
ok("the chapter steps aside: questions left, sheet right", getComputedStyle(document.querySelector("main")).display === "none" && has("show-sheet")
  && Math.abs(document.getElementById("questions").getBoundingClientRect().left - document.getElementById("chapters").getBoundingClientRect().right) < 2
  && Math.abs(document.getElementById("questions").getBoundingClientRect().right - document.getElementById("sheet").getBoundingClientRect().left) < 2);
ok("the panel is titled with the chapter", /^Scene Design - Chapter 3, /.test(document.getElementById("questions-name").textContent));
const at = qv.state.doc.toString().indexOf("(should be your POV)") + "(should be your POV)".length;
qv.dispatch({ changes: { from: at, insert: " ANSWER-ONE" } });
await tell.save(); await sleep(200);
let r = await api.read(sp);
ok("save keeps the sheet exactly and puts the questions below it", r.text.startsWith(before) && r.text.includes("\n# Scene Design\n") && r.text.includes("POV) ANSWER-ONE"));
ok("nothing unsaved after saving", !tell.hasUnsaved());

// The sheet panel shows only the part above the questions; editing it leaves the answers alone.
const sv = tell.sheetView();
ok("the sheet panel stops above the questions", sv.state.doc.toString() === before.slice(0, sv.state.doc.length) && !sv.state.doc.toString().includes("Scene Design") && !sv.state.doc.toString().includes("&nbsp;\n\n&nbsp;\n\n&nbsp;"));
const pov = sv.state.doc.toString().indexOf("POV - ") + 6;
sv.dispatch({ changes: { from: pov, insert: "SHEET-EDIT" } });
await tell.save(); await sleep(200);
r = await api.read(sp);
ok("a sheet edit saves with the answers intact", r.text.includes("POV - SHEET-EDIT") && r.text.includes("POV) ANSWER-ONE") && r.text.indexOf("SHEET-EDIT") < r.text.indexOf("# Scene Design"));

// Changed in another app (Typora): both panels reload.
await api.write(sp, r.text.replace("ANSWER-ONE", "TYPORA-ANSWER"), r.hash);
await sleep(2500);
ok("a change made in Typora reloads in the questions panel", qv.state.doc.toString().includes("TYPORA-ANSWER") && !tell.hasUnsaved());

// A brand-new sheet gets the questions at the bottom.
const p2 = tell.chapters()[3], sp2 = p2 + " - cbs.md";
await api.trash(sp2);
await tell.openChapter(p2); await sleep(500);
r = await api.read(sp2);
ok("a new sheet has the sheet template, then the questions far below", r.exists && r.text.startsWith("# Chapter Breakdown Sheet - Chapter 4") && /(&nbsp;\n\n){8}# Scene Design\n\nFor each scene:/.test(r.text));
ok("its questions show without any unsaved edit", qv.state.doc.toString().startsWith("For each scene:") && !tell.hasUnsaved());

// The questions template: edited in the questions panel; the next new sheet uses it.
await tell.editQuestionsTemplate(); await sleep(300);
ok("the template opens in the questions panel", document.getElementById("questions-name").textContent.startsWith("Scene Design template") && qv.state.doc.toString().startsWith("For each scene:"));
qv.dispatch({ changes: { from: 0, insert: "TEMPLATE-EDIT " } });
document.getElementById("questions-done").click(); await sleep(400);
const p3 = tell.chapters()[4], sp3 = p3 + " - cbs.md";
await api.trash(sp3);
await tell.openChapter(p3); await sleep(500);
r = await api.read(sp3);
ok("the next new sheet uses the edited template", r.text.includes("# Scene Design\n\nTEMPLATE-EDIT For each scene:"));

tell.toggleQuestions(); await sleep(200);
ok("leaving Design brings the chapter back, on the tab you came from", getComputedStyle(document.querySelector("main")).display !== "none" && !has("show-sheet"));
return out.join("\n");
