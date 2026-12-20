// Run like app-selftest.js, on a copy only. Checks the [NOTES] box below the chapter: it can be
// edited, it is saved at the end of the chapter file, and changes made in other apps are handled
// safely (never written over). The notes typed here are made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const { api } = await import("./api.js");
const { splitChapter } = await import("./book.js");
const $ = id => document.getElementById(id);
const nv = tell.notesView(), v = tell.view();
const notesText = () => nv.state.doc.toString();
const read = async p => (await api.read(p + ".md"));
const appendNotes = s => nv.dispatch({ changes: { from: nv.state.doc.length, insert: s } });

// Two chapters other than the one open at the start: X gets notes from "another app", Y has none.
const others = tell.chapters().filter(p => p !== tell.current());
let X = null, Y = null;
for (const p of others) {
  const has = splitChapter((await read(p)).text).notesHead;
  if (!has && !X) X = p; else if (!has && !Y) Y = p;
}
ok("found two chapters without notes", X && Y, String([X, Y]));

// 1. Notes added in another app show up, editable, and stay out of the chapter.
let f = await read(X);
const bodyX = f.text;
await api.write(X + ".md", f.text + "\n\n[NOTES]\n\nMade-up note: the lantern idea.\n", f.hash);
await sleep(3000); // the watcher picks it up
await tell.openChapter(X); await sleep(300);
ok("the notes box shows the notes", notesText() === "Made-up note: the lantern idea.\n", JSON.stringify(notesText()));
ok("the notes aren't in the chapter", !v.state.doc.toString().includes("lantern"));
ok("the box is editable", nv.contentDOM.contentEditable === "true");
ok("the old read-only wording is gone", !document.body.textContent.includes("Edit it in Typora or Obsidian"));
const words = tell.docs.get(X).stats.words;

// 2. Edit and save.
nv.dispatch({ changes: { from: "Made-up note: the lantern idea.".length, insert: " EDITED" } });
await sleep(400);
ok("unsaved after typing in the notes", tell.hasUnsaved() && $("status").textContent.includes("Unsaved"), $("status").textContent);
ok("the word count leaves the notes out", tell.docs.get(X).stats.words === words);
await tell.save(); await sleep(200);
f = await read(X);
ok("saved under [NOTES]", f.text === bodyX + "\n\n[NOTES]\n\nMade-up note: the lantern idea. EDITED\n", JSON.stringify(f.text.slice(-80)));
ok("nothing unsaved after saving", !tell.hasUnsaved());

// 3. Another app changes the chapter while my notes edit is unsaved: both are kept, no question.
appendNotes("MINE\n");
await api.write(X + ".md", "OTHERBODY " + f.text, f.hash);
await sleep(3000);
ok("no clash banner", $("banner").hidden);
ok("the chapter text was reloaded", v.state.doc.toString().startsWith("OTHERBODY "));
ok("my unsaved notes are still here", notesText().endsWith("MINE\n"));
await tell.save(); await sleep(200);
f = await read(X);
ok("both changes are in the file", f.text.startsWith("OTHERBODY ") && f.text.endsWith("EDITED\nMINE\n"), JSON.stringify(f.text.slice(-60)));

// 4. Another app changes the notes while my notes edit is unsaved: a clash, nothing written over.
appendNotes("MINE2\n");
await api.write(X + ".md", f.text + "THEIRS\n", f.hash);
await sleep(3000);
ok("clash banner shown", !$("banner").hidden);
await tell.save(); await sleep(200);
f = await read(X);
ok("their notes kept on disk, mine not written over them", f.text.endsWith("THEIRS\n") && !f.text.includes("MINE2"));
$("show-theirs").click();
ok("their version shown includes their notes", $("theirs").textContent.includes("THEIRS"));
$("take-theirs").click(); await sleep(200);
ok("using their version puts their notes in the box", notesText().endsWith("MINE\nTHEIRS\n") && !notesText().includes("MINE2"), JSON.stringify(notesText()));
tell.undo(); // undo is for the chapter; the notes box has its own
ok("banner gone after choosing", $("banner").hidden);

// 5. A chapter with no notes: the box is there, empty; typing in it adds a [NOTES] section.
f = await read(Y);
const bodyY = f.text;
await tell.openChapter(Y); await sleep(300);
ok("empty notes box shown", $("notes").classList.contains("empty") && notesText() === "");
await tell.save(); await sleep(200);
ok("saving with no notes leaves the file alone", (await read(Y)).text === bodyY);
appendNotes("New idea.");
await sleep(200);
ok("no longer marked empty", !$("notes").classList.contains("empty"));
await tell.save(); await sleep(200);
f = await read(Y);
const gap = bodyY.endsWith("\n\n") ? "" : bodyY.endsWith("\n") ? "\n" : "\n\n";
ok("a [NOTES] section is added after the chapter", f.text === bodyY + gap + "[NOTES]\n\nNew idea.", JSON.stringify(f.text.slice(-40)));
appendNotes(" More.");
await tell.save(); await sleep(200);
ok("saving again doesn't add a second [NOTES]", (await read(Y)).text === bodyY + gap + "[NOTES]\n\nNew idea. More.");

// 6. Switching chapters keeps each chapter's notes, unsaved ones too.
appendNotes(" Unsaved.");
await tell.openChapter(X); await sleep(200);
ok("X's notes come back", notesText().endsWith("THEIRS\n"));
await tell.openChapter(Y); await sleep(200);
ok("Y's unsaved notes kept while away", notesText().endsWith("More. Unsaved.") && tell.hasUnsaved());
await tell.save();
return out.join("\n");
