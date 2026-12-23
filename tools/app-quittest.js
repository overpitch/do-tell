// Run like app-selftest.js, on a copy only. Edits two chapters, presses ⌘S and chooses Quit straight away.
// Do Tell should quit by itself, with no question and no "TEST RESULT", and both files should end in QUIT-MARK.
// If it stays open asking about unsaved changes, that's a failure (close it by hand).
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const native = body => window.webkit.messageHandlers.tell.postMessage(body);
for (const p of tell.chapters().slice(0, 2)) {
  await tell.openChapter(p);
  const v = tell.view(); v.dispatch({ changes: { from: v.state.doc.length, insert: "\n\nQUIT-MARK" } });
}
await sleep(300);
native({ name: "testKey", body: { key: "s", mods: ["cmd"] } });
native({ name: "testMenu", body: { path: ["Do Tell", "Quit Do Tell"] } });
return "KEEP waiting to quit";
