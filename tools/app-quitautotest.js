// Run like app-quittest.js, on a copy only. Edits two chapters and a chapter's notes and chooses Quit straight away, with no ⌘S.
// Do Tell should quit by itself, with no question and no "TEST RESULT", and both files should end in QUIT-MARK.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
tell.autosave(true);
for (const p of tell.chapters().slice(0, 2)) {
  await tell.openChapter(p);
  const v = tell.view(); v.dispatch({ changes: { from: v.state.doc.length, insert: "\n\nQUIT-MARK" } });
}
window.webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["Do Tell", "Quit Do Tell"] } });
return "KEEP waiting to quit";
