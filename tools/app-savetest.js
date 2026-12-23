// Run like app-selftest.js, on a copy only. Checks that ⌘S saves everything with unsaved changes, not only the
// open chapter, never writes over a newer version on disk, and says so when something couldn't be saved.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more) => out.push((yes ? "ok   " : "FAIL ") + what + (yes || !more ? "" : ": " + more));
const { api } = await import("./api.js");
const $ = id => document.getElementById(id), md = p => p.endsWith(".md") ? p : p + ".md";
const disk = async p => (await api.read(md(p))).text;
const add = (v, t) => v.dispatch({ changes: { from: v.state.doc.length, insert: t } });
const native = body => window.webkit.messageHandlers.tell.postMessage(body);
const chapters = tell.chapters().slice(0, 3), [A, B, C] = chapters;

// Something unsaved in three chapters, a chapter's notes, a sheet, Themes, Prep and the sheet template.
for (const p of chapters) { await tell.openChapter(p); add(tell.view(), "\n\nMARK-" + chapters.indexOf(p)); }
add(tell.notesView(), "\nNOTE-MARK");
tell.showTab("breakdown"); await sleep(500); add(tell.sheetView(), "\nSHEET-MARK\n");
tell.showTab("themes"); await sleep(300); add(tell.themesView(), "THEME-MARK\n");
tell.showTab("prep"); await sleep(300); add(tell.prepView(), "PREP-MARK\n");
ok("all of it counts as unsaved", tell.unsavedNames().length === 6, tell.unsavedNames().join(", "));
await native({ name: "testKey", body: { key: "s", mods: ["cmd"] } }); await sleep(800);
ok("one ⌘S leaves nothing unsaved", !tell.hasUnsaved(), tell.unsavedNames().join(", "));
ok("and says so", /Saved \d/.test($("status").textContent), $("status").textContent);
for (const p of chapters) ok("chapter " + (chapters.indexOf(p) + 1) + " is in its file", (await disk(p)).includes("MARK-" + chapters.indexOf(p)));
ok("with its notes", (await disk(C)).includes("NOTE-MARK"));
ok("the sheet too", (await disk(C.replace(/\.md$/, "") + " - cbs")).includes("SHEET-MARK"));
ok("Themes and Prep too", (await disk("Themes")).includes("THEME-MARK") && (await api.prefRead("prep")).text.includes("PREP-MARK"));

tell.editTemplate(); await sleep(500); add(tell.sheetView(), "TEMPLATE-MARK\n"); await sleep(100);
ok("an edited template counts as unsaved", tell.hasUnsaved(), tell.unsavedNames().join(", "));
await tell.save();
ok("⌘S saves it as well", !tell.hasUnsaved() && ((await api.prefRead("sheet-template")).text || "").includes("TEMPLATE-MARK"));

// Two presses at once, and typing between them: both are kept.
tell.showTab("highlights"); await tell.openChapter(A);
add(tell.view(), "\nFIRST"); const one = tell.save(); add(tell.view(), "\nSECOND"); const two = tell.save(); await one; await two;
ok("pressing ⌘S twice quickly saves both edits", (await disk(A)).endsWith("FIRST\nSECOND") || (await disk(A)).includes("FIRST\nSECOND"));
ok("nothing left over", !tell.hasUnsaved());

// Another app changes a chapter that isn't on screen, just before ⌘S.
add(tell.view(), "\nMINE-A"); await tell.openChapter(B); add(tell.view(), "\nMINE-B");
const r = await api.read(md(A)); await api.write(md(A), r.text + "\nTHEIRS", r.hash);
await tell.save();
const a = await disk(A);
ok("a newer version of another chapter is never written over", a.includes("THEIRS") && !a.includes("MINE-A"));
ok("your edit to it is kept", tell.unsavedNames().length === 1);
ok("the open chapter is saved all the same", (await disk(B)).includes("MINE-B"));
ok("and the status bar names the one that wasn't", $("status").textContent.includes("Not saved: "), $("status").textContent);
await tell.openChapter(A);
ok("opening it asks which version to keep", !$("banner").hidden && !!$("keep-mine"));
$("keep-mine").click(); await sleep(500);
ok("Keep my version saves it", (await disk(A)).includes("MINE-A") && !tell.hasUnsaved(), tell.unsavedNames().join(", "));
return out.join("\n");
