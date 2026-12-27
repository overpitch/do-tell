// Run like app-printtest.js, on a copy only. Checks headers, at the top of a chapter and at a second scene: typed with
// Return, on screen in and out of manuscript format, saved, and printed (to PDF files only). All text here is made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const { api } = await import("./api.js");
const v = tell.view(), text = () => v.state.doc.toString();
const type = async s => { v.focus(); await sleep(40); for (const c of s) { document.execCommand("insertText", false, c); await sleep(5); } await sleep(40); };
const press = async key => { v.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, keyCode: 13, bubbles: true, cancelable: true })); await sleep(40); };
const LONG = "The fourth day after the harvest moon, in the year of the consulship of Marcus Somebody Longname and Quintus Another Longername. Late afternoon.";
const H = ["A Hill Town, in the Province", "T minus 30 days", LONG];

// Typed as anyone would: Return after each line, twice for the scene break.
v.dispatch({ changes: { from: 0, to: v.state.doc.length } });
const header = async () => { for (const [i, l] of H.entries()) { if (i) await press("Enter"); await type(`**${l}**`); } await press("Enter"); };
await header(); await type("One ran."); await press("Enter"); await press("Enter"); await header(); await type("Two sat.");
const typed = "\n\n", tight = "\n", make = nl => { const h = H.map(l => `**${l}**`).join(nl); return `${h}\n\n\nOne ran.\n\n\n${h}\n\n\nTwo sat.\n\n**Stop.**\n\nThree.\n`; };
ok("typing leaves both headers in place", text().split("**" + H[1] + "**").length === 3 && text().endsWith("Two sat."), JSON.stringify(text()));

// Each row of words on the page: is it centered, or where does it start?
const rows = () => [...v.contentDOM.querySelectorAll(".cm-line")].filter(l => l.textContent.trim()).map(l => {
  const box = l.getBoundingClientRect(), css = getComputedStyle(l), r = document.createRange(); r.selectNodeContents(l);
  const by = new Map(); for (const q of r.getClientRects()) if (q.width > 1) { const k = Math.round(q.top); const o = by.get(k); by.set(k, o ? [Math.min(o[0], q.left), Math.max(o[1], q.right)] : [q.left, q.right]); }
  const mid = (box.left + parseFloat(css.paddingLeft) + box.right - parseFloat(css.paddingRight)) / 2;
  return { t: l.textContent, lines: by.size, centered: [...by.values()].every(([a, b]) => Math.abs((a + b) / 2 - mid) < 4), bold: +css.fontWeight > 500, indent: css.textIndent, align: css.textAlign };
});
const wasMs = document.body.classList.contains("ms");
for (const m of [true, false]) {
  document.body.classList.toggle("ms", m);
  for (const [how, nl] of [["one under another", tight], ["with Return between", typed]]) {
    const t = make(nl);
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t }, selection: { anchor: t.length } }); await sleep(200);
    const all = rows(), heads = all.filter(r => H.includes(r.t)), where = `${m ? "manuscript" : "ordinary"} view, ${how}`;
    ok(`six centered header lines, none indented (${where})`, heads.length === 6 && heads.every(r => r.centered && r.indent === "0px"), JSON.stringify(all));
    ok(`the long date wraps, centered (${where})`, heads.filter(r => r.t === LONG).every(r => r.lines > 1 && r.centered), JSON.stringify(heads));
    if (m) ok(`plain, not bold (${where})`, heads.every(r => !r.bold));
    if (m) ok(`a bold line in the text isn't a header (${where})`, all.find(r => r.t === "Stop.").align === "left");
    if (m) ok(`one # and no more (${where})`, v.contentDOM.querySelectorAll(".blank-break").length === 1);
  }
}
document.body.classList.toggle("ms", wasMs);

// Saved and opened again, letter for letter.
for (const nl of [tight, typed]) {
  const t = make(nl), here = tell.current(), other = tell.chapters().find(p => p !== here);
  v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } });
  await tell.save(); await sleep(200);
  ok("saved as typed", (await api.read(here + ".md")).text === t);
  await tell.openChapter(other); await sleep(200); await tell.openChapter(here); await sleep(200);
  ok("and the same when opened again", tell.view().state.doc.toString() === t && !tell.hasUnsaved());
}
await api.prefWrite("author", JSON.stringify({ name: "Pat Doe", address: "", phone: "", email: "" }));
const dir = window.PRINT_TO || "/tmp";
const go = async (n, to) => {
  const t = make(tight).replace("One ran.", "One ran.\n\n" + "Filler.\n\n".repeat(n).trim());
  tell.view().dispatch({ changes: { from: 0, to: tell.view().state.doc.length, insert: t } });
  const p = tell.print("chapter", { saveTo: `${dir}/tell-header-${to}.pdf` }); await sleep(400);
  const b = [...document.querySelectorAll(".modal button")].find(b => b.textContent === "Continue"); if (b) b.click();
  return p;
};
ok("prints", (await go(1, "short")).status === 200);
ok("prints, with the second header near the foot of a page", (await go(6, "foot")).status === 200);
return out.join("\n");
