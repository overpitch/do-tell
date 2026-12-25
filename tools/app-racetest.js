// Run like app-selftest.js, on a fresh copy only. Do Tell looks for changes made by other apps every second or
// so. A save that lands in the middle of that look must not be taken for another app's: no false "changed in
// another app", no question, nothing left unsaved. The look is slowed down here so the two always meet.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : ": " + more));
const { api } = await import("./api.js");
let asked = 0; window.confirm = () => { asked++; return false; };
const add = (v, t) => v.dispatch({ changes: { from: v.state.doc.length, insert: t } });
const A = tell.chapters()[1], sheet = A + " - cbs.md";
await tell.openChapter(A); tell.showTab("breakdown"); await sleep(600);
await tell.save();

const look = api.hashes, read = api.read;
let looking = null, slow = null;   // which file's look to slow down
api.hashes = async paths => {
  const r = await look(paths);
  if (slow && paths.includes(slow)) { looking && looking(); await sleep(700); }
  return r;
};
const during = file => Promise.race([new Promise(r => { looking = r; slow = file; }), sleep(5000)]);

for (const [name, file, edit] of [["sheet", sheet, () => add(tell.sheetView(), "\nMADE-UP LINE")], ["chapter", A + ".md", () => add(tell.view(), "\n\nMade-up line.")]]) {
  asked = 0;
  edit(); await during(file); slow = null;   // the look has read the disk, but hasn't compared yet
  const saved = tell.save(); await sleep(150);
  await saved; edit(); await sleep(1000);    // typing on, straight after the save
  await tell.save(); await tell.save(); await sleep(200);
  ok(`${name}: saving during a look for changes raises no false clash`, asked === 0 && !tell.hasUnsaved(), `asked ${asked} times; unsaved: ${tell.unsavedNames().join(", ")}`);
  ok(`${name}: both edits are in the file`, (await read(file)).text.split(/MADE-UP LINE|Made-up line/).length === 3);
}

// Typing in a sheet while Do Tell is reading another app's version of it: a real clash, and the typing is kept.
const r = await read(sheet);
await api.write(sheet, r.text + "\nTHEIRS\n", r.hash);
const reading = new Promise(res => { api.read = async p => { const x = await read(p); if (p === sheet) { res(); await sleep(500); } return x; }; });
await Promise.race([reading, sleep(5000)]); add(tell.sheetView(), "\nTYPED MEANWHILE"); await sleep(1200); api.read = read;
ok("typing while another app's version is being read isn't lost", tell.sheetView().state.doc.toString().includes("TYPED MEANWHILE"));
await sleep(1800); await tell.save();
ok("and that real clash is asked about, with their version left alone", asked === 1 && (await read(sheet)).text.includes("THEIRS"), `asked ${asked} times`);
return out.join("\n");
