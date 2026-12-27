// Run like app-selftest.js, on a fresh copy only. Checks saving by itself: everything reaches its file without ⌘S, nothing being
// typed is disturbed, another app's changes are never lost or written over, and an earlier version can be brought back.
// Takes about two minutes. All the text typed here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : ": " + more));
const { api } = await import("./api.js");
let asked = 0, alerts = []; window.confirm = () => { asked++; return true; }; window.alert = m => { alerts.push(m); };
const $ = id => document.getElementById(id), status = () => $("status").textContent;
const disk = async p => (await api.read(p + ".md")).text, native = body => window.webkit.messageHandlers.tell.postMessage(body);
const add = (v, t) => v.dispatch({ changes: { from: v.state.doc.length, insert: t } });
const until = async (f, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return true; await sleep(60); } return false; };
const theirs = async (p, f) => { const r = await api.read(p + ".md"); return api.write(p + ".md", f(r.text), r.hash); };
const v = tell.view(), doc = () => v.state.doc.toString();
const [A, B, C] = tell.chapters().slice(1, 4), sheetOf = p => p + " - cbs";
let writes = 0; const write = api.write; api.write = (...a) => { writes++; return write(...a); };
tell.autosave(true);

// ---------- typing without a pause, with saves going on underneath ----------
await tell.openChapter(A); await sleep(800);
const before = doc(), on0 = await disk(A);
v.dispatch({ changes: { from: 0, insert: "\n\n" }, selection: { anchor: 0 } }); v.focus(); await sleep(100);
ok("the check can type", document.activeElement === v.contentDOM);
const typed = "The ferry came in late and the rope was wet, so Ines waited by the post until the crew had gone up to eat.";
await native({ name: "testType", body: { text: typed, gap: 130 } });
let sawDot = false, moved = false, mid = false;
for (const end = Date.now() + 130 * typed.length + 600; Date.now() < end;) {
  await sleep(50);
  const head = v.state.selection.main.head;
  if (doc().slice(0, head) !== typed.slice(0, head)) moved = true;
  if (document.querySelector(".ch.current .mark").textContent) sawDot = true;
  const t = await disk(A); if (t !== on0 && t.includes("The ferry came") && !t.includes("up to eat")) mid = true;
}
ok("a save comes even while you type without stopping", mid);
ok("the cursor stays with the typing, and no letter is lost", !moved && doc().startsWith(typed) && v.state.selection.main.head === typed.length, doc().slice(0, 130));
ok("no dot comes and goes in the chapter list", !sawDot);
ok("after a pause it's all in the file", await until(async () => (await disk(A)).includes(typed)));
ok("the status bar says so", await until(() => /^[\d,]+ words · .*Saved \d/.test(status())), status());
ok("nothing is left unsaved", !tell.hasUnsaved());
writes = 0; await sleep(3500); ok("and with nothing to save, nothing is written", writes === 0, writes);
for (let i = 0; i < 40 && doc() !== before; i++) tell.undo();
ok("Undo still goes all the way back", doc() === before);
ok("and what Undo brings back is saved too", await until(async () => !(await disk(A)).includes("The ferry came")));

// ---------- things a save does, while you're in the middle of them ----------
v.dispatch({ changes: { from: 0, insert: "The old baker sold her a loafs, and it was warm.\n\nThe cart stood by the gate.\n\n" }, selection: { anchor: 3 } }); v.focus();
tell.showTab("defects"); await sleep(400);
if ($("defects-paste").hidden) $("defects-open-paste").click();
$("defects-text").value = '- "sold her a loafs" should be "sold her a loaf."'; $("defects-add").click();
ok("a defect added is saved by itself", await until(async () => (await disk(sheetOf(A))).includes("a loafs")));
v.focus();
const at = doc().indexOf("a loafs"); v.dispatch({ changes: { from: at + 6, to: at + 7 }, selection: { anchor: at + 6 }, userEvent: "delete" });
await until(async () => (await disk(A)).includes("a loaf, and")); await sleep(700);
ok("a defect just fixed stays while you're still in its paragraph", (await disk(sheetOf(A))).includes("a loafs") && $("defects-list").textContent.includes("a loafs"));
v.dispatch({ selection: { anchor: doc().indexOf("The cart") + 2 } });
ok("and once you leave it, it goes from the tab and the file, with no ⌘S", await until(async () => !(await disk(sheetOf(A))).includes("a loafs")));

tell.notesView().dispatch({ changes: { from: 0, to: tell.notesView().state.doc.length, insert: "" } }); await sleep(2600);
v.focus(); const end = doc().length; v.dispatch({ changes: { from: end, insert: "\n\n[NOTES]\n\nAsk about the ro" }, selection: { anchor: end + 25 } });
await until(async () => (await disk(A)).includes("Ask about the ro")); await sleep(500);
ok("notes started in the chapter's text stay put while you type them", doc().endsWith("Ask about the ro") && v.state.selection.main.head === end + 25);
add(v, "pe"); await until(async () => (await disk(A)).includes("about the rope")); await sleep(300);
ok("and are in the file once, under one heading", (await disk(A)).split("[NOTES]").length === 2 && doc().endsWith("rope"));
$("notes-editor").querySelector(".cm-content").focus();
ok("they go to their own box when you leave the text", await until(() => !doc().includes("[NOTES]") && tell.notesView().state.doc.toString().trim() === "Ask about the rope"), tell.notesView().state.doc.toString());
ok("with the file still right", (await disk(A)).split("[NOTES]").length === 2);

tell.showTab("todo"); await sleep(300); $("todo-text").value = "Mend the sail"; $("todo-add").click();
ok("a to-do is saved by itself", await until(async () => ((await disk("To Do")) || "").includes("Mend the sail")));
$("todo-lists").querySelector(".words").click(); await sleep(100);
const box = $("todo-lists").querySelector("textarea"); box.value = "Mend the big sa"; add(v, "\n\nAnother line.");
await until(async () => (await disk(A)).includes("Another line.")); await sleep(300);
ok("one being reworded stays open, as you left it", $("todo-lists").querySelector("textarea") === box && box.value === "Mend the big sa" && (await disk("To Do")).includes("Mend the sail"));
box.value = "Mend the big sail"; box.blur();
ok("and is saved when you've finished", await until(async () => (await disk("To Do")).includes("Mend the big sail")));

tell.showTab("breakdown"); await sleep(500); add(tell.sheetView(), "\nSHEET-MARK");
tell.showTab("themes"); await sleep(300); add(tell.themesView(), "THEME-MARK\n");
tell.showTab("prep"); await sleep(300); add(tell.prepView(), "PREP-MARK\n");
ok("the sheet, Themes and Prep save by themselves", await until(async () => (await disk(sheetOf(A))).includes("SHEET-MARK") && ((await disk("Themes")) || "").includes("THEME-MARK") && ((await api.prefRead("prep")).text || "").includes("PREP-MARK")));
add(v, "\n\nLeaving now."); await tell.openChapter(B);
ok("going to another chapter saves the one you left at once", await until(async () => (await disk(A)).includes("Leaving now."), 900));
ok("no question came up in any of that", asked === 0 && alerts.length === 0, alerts.join());

// ---------- another app ----------
await until(() => !tell.hasUnsaved()); const old = await disk(B), mine = "Ines counted the boats again and came up one short.";
v.focus(); v.dispatch({ changes: { from: 0, insert: mine + "\n\n" }, selection: { anchor: 5 } });
await until(async () => (await disk(B)).includes(mine));
await theirs(B, t => t + "\n\nA line from another app.");
ok("another app's change comes in, with yours still there", await until(() => doc().includes("A line from another app.")) && doc().includes(mine) && $("banner").hidden);
const mine2 = "Nobody on the quay would say where the last one went."; v.dispatch({ changes: { from: 0, insert: mine2 + "\n\n" } });
await until(async () => (await disk(B)).includes(mine2));
await theirs(B, () => old + "\n\nAn older copy with one new line.");
ok("another app saving an older copy over your words: asked, not lost", await until(() => !$("banner").hidden) && doc().includes(mine2) && $("banner").textContent.includes("missing changes you made here"), $("banner").textContent);
add(v, "\n\nTyped meanwhile."); await sleep(3000);
ok("and nothing is saved over theirs meanwhile", (await disk(B)).endsWith("An older copy with one new line.") && document.querySelector(".ch.current .mark").textContent === "⚠", status());
$("keep-mine").click();
ok("Keep my version saves yours", await until(async () => { const t = await disk(B); return t.includes(mine2) && t.includes("Typed meanwhile."); }) && $("banner").hidden && !tell.hasUnsaved());
const kept = await Promise.all((await api.versions(B + ".md")).list.map(async x => (await api.versionRead(B + ".md", x.id)).text));
ok("and theirs is among the earlier versions", kept.some(t => t.endsWith("An older copy with one new line.")), kept.length);

tell.showTab("themes"); await sleep(300); asked = 0;
await theirs("Themes", t => t + "THEIRS\n"); add(tell.themesView(), "MINE\n"); await sleep(4500);
ok("a clash in Themes never puts up a question by itself", asked === 0 && (await disk("Themes")).endsWith("THEIRS\n"), "asked " + asked);
ok("the status bar names it", status().includes("Not saved: Themes") && $("themes-name").textContent.includes("⚠"), status());
await native({ name: "testKey", body: { key: "s", mods: ["cmd"] } });
ok("⌘S asks, and on a yes saves yours", await until(async () => (await disk("Themes")).endsWith("MINE\n")) && asked === 1 && !tell.hasUnsaved(), asked + " " + status());

// ---------- when saving fails ----------
const works = api.write; api.write = async () => ({ status: 500, error: "the disk is full" });
add(v, "\n\nFull disk."); await sleep(2800); add(v, " More."); await sleep(2800);
ok("a save that fails is reported once", alerts.length === 1 && alerts[0].includes("the disk is full"), alerts.join(" | "));
ok("and stays on show", status().includes("Not saved: ") && document.querySelector(".ch.current .mark").textContent === "•", status());
api.write = works;
ok("it's tried again by itself", await until(async () => (await disk(B)).includes("Full disk. More."), 18000) && await until(() => !status().includes("Not saved")), status());

// ---------- earlier versions ----------
await tell.openChapter(C); await sleep(2500);
const whole = doc(); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: "Oops." } });
await until(async () => (await disk(C)).startsWith("Oops."));
await native({ name: "testMenu", body: { path: ["File", "Earlier Versions…"] } });
ok("File ▸ Earlier Versions… opens", await until(() => document.querySelector(".versions .times [data-n]")));
await until(() => document.querySelector(".versions .text p"));
ok("the whole chapter is there, marked as gone", document.querySelectorAll(".versions .text .gone").length > 5);
document.querySelector(".versions [data-act=back]").click();
ok("bringing it back puts it in the chapter", await until(() => doc() === whole), doc().length + " " + whole.length);
ok("and in the file", await until(async () => (await disk(C)).includes(whole.slice(0, 200))));
tell.undo(); ok("Undo takes that back", doc() === "Oops."); tell.redo(); await sleep(2500);
await theirs("To Do", () => "# To Do\n\n- [ ] Only this\n"); await sleep(2500);
tell.versions(); await until(() => document.querySelector(".versions .times [data-n]"));
const sel = document.querySelector(".versions select"); sel.value = [...sel.options].find(o => o.textContent === "To Do").value; sel.dispatchEvent(new Event("change"));
await until(() => document.querySelector(".versions .text")?.textContent.includes("Mend the big sail"));
document.querySelector(".versions [data-act=back]").click();
ok("a list another app replaced can be brought back", await until(async () => (await disk("To Do")).includes("Mend the big sail")));

// ---------- moving chapters while a save is under way ----------
add(v, "\n\nMoving."); const saving = tell.save(), n = tell.chapters().indexOf(C), had = (await api.versions(C + ".md")).list.length;
const did = await tell.moveChapter(n, n - 1); await saving;
ok("a move isn't lost when a save is under way", did === true && tell.chapters().indexOf(tell.current()) === n - 1);
ok("and the earlier versions go along to the new name", (await api.versions(tell.current() + ".md")).list.length >= had && had > 0, had);
add(v, " And on."); ok("saving goes on under the new name", await until(async () => (await disk(tell.current())).endsWith("Moving. And on.")));
ok("no other question or message came up", asked === 1 && alerts.length === 1, asked + " " + alerts.join(" | "));
const names = await api.list(""); ok("and nothing extra is in the book's folder", !names.files.some(f => /version|\d{10}/.test(f)), names.files.join());
return out.join("\n");
