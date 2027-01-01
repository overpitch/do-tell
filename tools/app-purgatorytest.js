// Run like app-selftest.js, on a fresh copy only. Checks Purgatory with real right-clicks: passages leave the chapter, wait in
// "Purgatory.md" in the book's folder, and go back. The passages are taken from whatever chapters the copy has.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, extra = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + String(extra).slice(0, 300)));
const { api } = await import("./api.js"), { parsePurgatory } = await import("./purgatory.js");
const post = (name, body) => window.webkit.messageHandlers.tell.postMessage({ name, body });
const $ = id => document.getElementById(id), shown = el => !!el && el.getClientRects().length > 0;
const F = "Purgatory.md", disk = async () => { const r = await api.read(F); return r.exists ? parsePurgatory(r.text).items : []; };
const chapters = tell.chapters().slice(), text = () => tell.view().state.sliceDoc(), v = () => tell.view(), status = () => $("status").textContent;
const rows = () => [...document.querySelectorAll("#purgatory-list .passage")], act = async (r, a) => { if (!r || !r.querySelector(`[data-act=${a}]`)) return ok("there is a button: " + a, false); r.querySelector(`[data-act=${a}]`).click(); await sleep(500); };
const badge = i => document.querySelectorAll(".ch")[i].querySelector(".todo");
// A real right-click on the words at pos. pick: part of the menu item to choose. Replies with the menu's titles.
const rightClick = async (pos, pick, view = v()) => {
  view.dispatch({ effects: view.constructor.scrollIntoView(pos, { y: "center" }) }); if (view !== v()) view.dom.scrollIntoView({ block: "center" }); await sleep(400);
  const c = view.coordsAtPos(pos + 2);
  const r = await Promise.race([post("testRightClick", { x: c.left + 2, y: c.top + 8, pick }), sleep(5000).then(() => ({ titles: ["NO MENU"] }))]);
  await sleep(700);
  return r.titles;
};
// Long plain paragraphs, in neighbors, away from the chapter's top.
const paras = () => { const l = []; for (let n = 1; n <= v().state.doc.lines; n++) { const x = v().state.doc.line(n); if (x.text.trim()) l.push(x); } return l; };

try {   // whatever goes wrong, the checks so far are still reported
await tell.openChapter(chapters[1]); await sleep(500);
const T = text(), P = paras(), at = P.findIndex((p, i) => i > 3 && [0, 1, 2, 3].every(k => P[i + k] && P[i + k].text.length > 60));
const [A, B, C] = P.slice(at, at + 3), bare = p => p.text.trim();
ok("the copy has nothing in Purgatory to begin with", !(await api.read(F)).exists && at > 0);
await post("testKey", { key: "d", mods: ["cmd", "shift"] }); await sleep(400);
const bar = document.querySelector(".tabs");
ok("⇧⌘D shows the tab, beside the chapter", tell.layout().tab === "purgatory" && shown($("purgatory")) && shown($("editor")) && $("tab-purgatory").title.endsWith("⇧⌘D)"), tell.layout().tab);
ok("all the tabs fit", bar.scrollHeight <= bar.clientHeight && $("tab-purgatory").scrollWidth <= $("tab-purgatory").clientWidth, bar.scrollHeight + " " + bar.clientHeight);
ok("empty to begin with", $("purgatory-count").textContent === "Nothing is in Purgatory." && !tell.hasUnsaved());

// Two paragraphs, selected, then right-clicked.
v().focus(); v().dispatch({ selection: { anchor: A.from, head: B.to } }); await sleep(200);
tell.autosave(true);   // the status bar says "Unsaved changes" instead while this is off
let menu = await rightClick(A.from + 20, "Purgatory");
const said = status(), first = await disk(), chapterThen = (await api.read(chapters[1] + ".md")).text; tell.autosave(false);
ok("the right-click menu offers it, with Cut and Copy still there", menu.includes("Send to Purgatory") && menu.includes("Copy"), menu.join(" / "));
ok("both paragraphs leave the chapter", !text().includes(bare(A)) && !text().includes(bare(B)) && text().includes(bare(C)) && text() === T.slice(0, A.from) + T.slice(C.from), text().slice(A.from - 30, A.from + 60));
ok("and are in Purgatory as one passage", rows().length === 1 && $("purgatory-count").textContent === "1 passage" && badge(1).textContent === "1" && shown(badge(1)), rows().length);
ok("on disk at once, before the chapter is saved", first.length === 1 && first[0].body === T.slice(A.from, B.to) && chapterThen.includes(bare(A)), JSON.stringify(first));
ok("the status bar says how to undo it", said.includes("Sent to Purgatory. ⌘Z brings it back"), said);
await tell.save(); await sleep(200);
ok("the chapter is saved without them", !(await api.read(chapters[1] + ".md")).text.includes(bare(A)) && !tell.hasUnsaved());
await sleep(2500);
ok("the file isn't taken for a chapter", tell.chapters().join() === chapters.join() && !document.querySelector('[data-add-book="Purgatory"]'));

tell.undo(); await sleep(400);
ok("undo puts them back and takes them out of Purgatory", text() === T && rows().length === 0, rows().length);
tell.redo(); await sleep(400);
ok("redo sends them again", text() !== T && rows().length === 1);
await tell.openChapter(chapters[0]); await sleep(400);
ok("it can be seen from another chapter", rows().length === 1 && rows()[0].querySelector(".from").textContent.startsWith("Chapter 2,"));
await act(rows()[0], "back"); await sleep(600);
const s = v().state.selection.main;
ok("Put Back opens its chapter and restores it exactly", tell.current() === chapters[1] && text() === T && rows().length === 0, tell.current() + " " + (text() === T));
ok("with the passage selected", v().state.sliceDoc(s.from, s.to) === T.slice(A.from, B.to));
await tell.save(); await sleep(200);
ok("and saved", (await disk()).length === 0 && !tell.hasUnsaved() && (await api.read(chapters[1] + ".md")).text.includes(bare(A)));

// Nothing selected: the paragraph that was clicked. Three, one after another, put back in a different order.
const sent = [];
for (const p of [A, C, B]) {
  v().dispatch({ selection: { anchor: 0 } });
  const pos = text().indexOf(bare(p)); menu = await rightClick(pos + bare(p).indexOf(" ") + 1, "Purgatory");
  sent.push(menu.includes("Send This Paragraph to Purgatory") && !text().includes(bare(p)));
}
ok("with nothing selected, it offers the paragraph that was clicked", sent.every(Boolean), sent.join() + " " + menu.join(" / "));
ok("newest first", rows().length === 3 && rows()[0].textContent.includes(bare(B).replace(/\*/g, "").slice(0, 30)));
for (const p of [C, B, A]) { const r = rows().find(r => r.textContent.includes(bare(p).replace(/\*/g, "").slice(0, 30))); if (r) await act(r, "back"); }
ok("neighbors go back in their own order", text() === T && rows().length === 0, rows().length);

// A few words, and another place than before.
const w = bare(C).split(" ").slice(2, 7).join(" "), wat = T.indexOf(w, C.from);
v().dispatch({ selection: { anchor: wat, head: wat + w.length } }); await sleep(200);
tell.sendToPurgatory(); await sleep(400);
ok("the Edit menu sends the words that are selected", rows().length === 1 && text().length < T.length && !text().slice(wat - 2, wat + 2).includes("  "));
await act(rows()[0], "back");
ok("and they go back into their sentence", text() === T);
v().dispatch({ selection: { anchor: 5 } }); tell.sendToPurgatory(); await sleep(300);
ok("with nothing selected, the Edit menu takes nothing", text() === T && rows().length === 0 && status().includes("Select the passage"), status());
v().dispatch({ selection: { anchor: A.from, head: A.to } }); $("purgatory-send").click(); await sleep(400);
ok("the button in the tab sends too", rows().length === 1 && !text().includes(bare(A)));
await tell.openChapter(chapters[2]); await sleep(400);
const T3 = text(), q = paras()[5]; v().dispatch({ selection: { anchor: q.from + 10 } });
await act(rows()[0], "cursor");
ok("Put at the Cursor puts it after the paragraph the cursor is in, in any chapter", text() === T3.slice(0, q.to) + "\n\n" + bare(A) + T3.slice(q.to) && rows().length === 0);
tell.undo(); await sleep(300);
ok("undo sends it back to Purgatory", text() === T3 && rows().length === 1);

// The words around it have changed.
await tell.openChapter(chapters[1]); await sleep(400);
for (const p of [P[at - 1], B]) { const i = text().indexOf(bare(p)); if (i < 0) { ok("the neighbors are there", false, bare(p)); continue; } v().dispatch({ changes: { from: i, to: i + bare(p).length, insert: "Something else." } }); }
await sleep(900);
ok("when its old place is gone, it says so and offers only the cursor", !rows()[0].querySelector("[data-act=back]") && rows()[0].textContent.includes("has changed"));

// Changes from another app, and a deletion.
await tell.save(); await sleep(200);
const r0 = await api.read(F);
await api.write(F, r0.text + "\n## Elsewhere, cut January 2, 2026 at 1:00 PM\n<!-- {\"chapter\":\"Elsewhere\",\"cut\":\"2026-01-02T21:00:00.000Z\"} -->\n\nA made-up line.\n", r0.hash);
v().dispatch({ selection: { anchor: text().indexOf(bare(C)), head: text().indexOf(bare(C)) + bare(C).length } }); tell.sendToPurgatory(); await sleep(900);
ok("a change from another app and one made here are both kept", rows().length === 3 && (await disk()).length === 3, rows().length + " " + (await disk()).length);
ok("one from a chapter that isn't in the book can still be used", rows()[2].textContent.includes("isn't in the book now") && !!rows()[2].querySelector("[data-act=cursor]"));
$("purgatory-only-here").click(); await sleep(200);
ok("a switch shows only the open chapter's", rows().length === 2);
$("purgatory-only-here").click(); await sleep(200);
await act(rows()[2], "delete"); document.querySelector(".modal-btns button").click(); await sleep(200);
ok("Delete asks, and Cancel keeps it", rows().length === 3);
await act(rows()[2], "delete"); document.querySelector(".modal-btns .danger").click(); await sleep(300);
await tell.save(); await sleep(200);
ok("Delete takes it out for good", rows().length === 2 && (await disk()).length === 2);

// The chapter's notes.
const nv = tell.notesView(); nv.dispatch({ changes: { from: 0, insert: "A spare line kept here.\n\n" } }); await sleep(300);
nv.focus(); nv.dispatch({ selection: { anchor: 0, head: 23 } });
menu = await rightClick(4, "Purgatory", nv);
ok("it works from the Notes box", menu.includes("Send to Purgatory") && rows().length === 3 && rows()[0].textContent.includes("A spare line") && !nv.state.sliceDoc().includes("A spare line"), menu.join(" / "));

// Renamed chapters are followed.
const name = chapters[1].split("/").pop(), before = (await disk()).filter(x => x.chapter === name).length;
await tell.moveChapter(1, 3); await sleep(900); await tell.save(); await sleep(300);
const now = tell.chapters()[3].split("/").pop();
ok("the passages follow a chapter that's moved or renumbered", (await disk()).filter(x => x.chapter === now).length === before && before > 0, name + " " + now + " " + before);
} catch (e) { ok("the checks ran to the end", false, e.message + " " + e.stack); }
return out.join("\n");
