// Run like app-selftest.js, on a copy only. Checks that an accidental press doesn't select a stretch of the chapter
// (web/steady.js), and that selecting on purpose still works. Real mouse events, sent by the app.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const v = tell.view(), page = document.querySelector("main");
// The Mac reports the real button's state, which these made-up events don't change, so it is stood in for here.
let held = 0;
Object.defineProperty(MouseEvent.prototype, "buttons", { get: () => held });
const mouse = async (what, x, y, more = {}) => {
  if (what === "down") held = 1; else if (what === "up") held = 0;
  await window.webkit.messageHandlers.tell.postMessage({ name: "testMouse", body: { what, x, y, ...more } });
  await sleep(80);
};
page.style.bottom = (innerHeight - 600) + "px";   // a page edge that is on screen whatever the window's size
v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: Array.from({ length: 120 }, (_, i) => `Paragraph ${i + 1}. The kettle was on and nobody had come down yet, so she read the letter again.`).join("\n\n") } });
await sleep(400);
const r = page.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 200, edge = r.bottom - 4;
const sel = () => v.state.selection.main, size = () => sel().to - sel().from;
const says = () => JSON.stringify({ anchor: sel().anchor, head: sel().head, scroll: Math.round(page.scrollTop) });
const reset = async () => { v.dispatch({ selection: { anchor: 0 } }); page.scrollTop = 600; await sleep(250); };

await reset(); await mouse("down", x, y); await mouse("up", x, y);
const at = sel().head;
ok("a click puts the cursor there", size() === 0 && at > 0, says());

await reset(); await mouse("down", x, y); await mouse("scroll", x, y, { dy: -900 }); await sleep(200);
const went = page.scrollTop;
await mouse("drag", x + 1, y); await mouse("drag", x + 20, y + 20); await mouse("up", x + 20, y + 20);
ok("scrolling with the button down selects nothing", went > 1000 && size() === 0 && sel().head === at, says());
await mouse("down", x, y); await mouse("drag", x, y + 60); await mouse("up", x, y + 60);
ok("the next drag selects as usual", size() > 20 && size() < 600, says());

await reset(); await mouse("down", x, y); await mouse("drag", x, y + 60);
const some = size();
await mouse("scroll", x, y + 60, { dy: -900 }); await sleep(200); await mouse("drag", x, y + 70); await mouse("up", x, y + 70);
ok("scrolling in the middle of a drag keeps what was selected, no more", some > 20 && size() === some, says());

await reset(); await mouse("down", x, y); await mouse("scroll", x, y, { dy: -8 }); await mouse("drag", x, y + 60); await mouse("up", x, y + 60);
ok("a finger shifting on the mouse doesn't cut a drag short", size() > 20, says());

await reset(); await mouse("down", x, edge); await mouse("drag", x + 1, edge); await sleep(500); await mouse("up", x + 1, edge);
ok("a wobbly click at the page's edge doesn't scroll or select", size() === 0 && page.scrollTop === 600, says());

await reset(); await mouse("down", x, r.bottom - 60); await mouse("drag", x, r.bottom + 20); await sleep(500); await mouse("up", x, r.bottom + 20);
ok("dragging past the edge still scrolls and selects", size() > 100 && page.scrollTop > 620, says());

await reset(); v.dispatch({ selection: { anchor: 50 } }); await mouse("down", x, y, { shift: true }); await mouse("up", x, y, { shift: true });
ok("Shift-click still selects up to the click", sel().from === 50 && size() > 100, says());
return out.join("\n");
