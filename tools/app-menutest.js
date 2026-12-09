// Run like app-selftest.js, on a copy only. Real right-clicks in the Mac app:
// checks the "Flag … as a Word to Avoid" item and that choosing it saves the word.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
await tell.openChapter(tell.chapters()[0]); await sleep(500);
const { api } = await import("./api.js");
const { readLists } = await import("./wordlists.js");
const v = tell.view(), out = [];
const click = async (x, y) => {
  const r = await Promise.race([window.webkit.messageHandlers.tell.postMessage({ name: "testRightClick", body: { x, y } }), sleep(5000).then(() => ({ titles: ["NO MENU"] }))]);
  await sleep(1000);
  return r.titles.slice(0, 14).join(" / ");
};
const at = text => v.coordsAtPos(v.state.doc.toString().indexOf(text) + 2);
let c = at("announced the time");
out.push("word: " + await click(c.left + 2, c.top + 8));
const p = v.state.doc.toString().indexOf("rocket launch");
v.focus(); v.dispatch({ selection: { anchor: p, head: p + 13 } }); await sleep(300);
c = at("rocket launch");
out.push("phrase: " + await click(c.left + 2, c.top + 8));
c = document.getElementById("note").getBoundingClientRect();
out.push("outside the text: " + await click(c.left + 20, c.top + 8));
c = at("announced the time");
out.push("same word again: " + await click(c.left + 2, c.top + 8) + " -> " + document.getElementById("status").textContent);
const q = v.state.doc.toString().indexOf("clipped and precise.") + 20;
v.dispatch({ changes: { from: q, insert: " Wordz here." } }); await sleep(900);
c = at("Wordz here");
out.push("misspelled word: " + await click(c.left + 2, c.top + 8));
const f = await api.read(tell.book.patternsPath);
out.push("Words to avoid in file: " + JSON.stringify(readLists(f.text).find(g => g.name === "Words to avoid")?.words));
return out.join("\n");
