// Run like app-selftest.js, on a copy only. Checks the border between the page and the tools: dragging it with the mouse,
// its limits, what is remembered, the double-click and the arrow keys. Real clicks and drags, sent by the app.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const $ = i => document.getElementById(i), out = [], ok = (what, yes, extra = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + extra));
const box = el => el.getBoundingClientRect(), W = document.documentElement.clientWidth, page = document.querySelector("main");
const mouse = (what, x, y) => window.webkit.messageHandlers.tell.postMessage({ name: "testMouse", body: { what, x, y } });
const wide = () => Math.round(box($("tools")).width);
async function drag(by, steps = 6) {
  const x = box($("split")).left + 5, y = 400;
  await mouse("down", x, y);
  for (let i = 1; i <= steps; i++) { await mouse("drag", x + by * i / steps, y); await sleep(20); }
  await mouse("up", x + by, y); await sleep(700);
}
const show = async t => { tell.showTab(t); await sleep(500); };
const joined = () => Math.abs(box(page).right - box($("tools")).left) < 1 && Math.abs(box($("tools")).right - W) < 1;

await show("highlights");
const usual = wide();
ok("the tools start narrow", usual === 388, usual);
await drag(-100);
ok("dragging the border left widens the tools", Math.abs(wide() - usual - 100) <= 1 && joined(), wide());
ok("letting go ends the drag", !document.body.classList.contains("sizing"));
await show("analysis");
ok("the other tabs you read have the same width", Math.abs(wide() - usual - 100) <= 1, wide());
await show("breakdown");
const write = wide();
ok("the tabs you write in keep their own width", write >= 522 && write <= 540, write);
await drag(60);
ok("and it can be dragged too", Math.abs(wide() - write + 60) <= 1, wide());
await show("design");
const half = wide();
ok("Design is still split evenly", Math.abs(box($("questions")).width - box($("sheet")).width) <= 2, box($("questions")).width + " " + box($("sheet")).width);
await drag(80);
ok("Design's border drags as well", Math.abs(wide() - half + 80) <= 1 && Math.abs(box($("questions")).right - box($("tools")).left) < 1, wide());
await show("highlights");
ok("each width is remembered", Math.abs(wide() - usual - 100) <= 1
  && ["read", "write", "design"].every(k => parseInt(localStorage.getItem("tell-width-" + k), 10) > 0), wide());

// The limits.
await drag(-1200);
ok("the page never gets too narrow", Math.abs(box(page).width - 360) <= 1 && joined(), box(page).width);
ok("the width that fits is the one remembered", parseInt(localStorage.getItem("tell-width-read"), 10) === wide(), localStorage.getItem("tell-width-read"));
await drag(1200);
ok("nor do the tools", wide() === 312, wide());
for (const t of ["highlights", "analysis", "defects", "checklist", "todo"]) {
  await show(t);
  const el = $(t), r = box(el).right;
  const past = [...el.querySelectorAll("*")].filter(x => x.checkVisibility() && box(x).width && !x.closest("svg") && box(x).right > r + 1);
  ok(`${t} fits at the narrowest`, el.scrollWidth <= el.clientWidth && !past.length, past.slice(0, 3).map(x => x.id || x.className || x.tagName).join());
}
await show("highlights");

// Double-click: the usual width.
$("split").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); await sleep(500);
ok("a double-click goes back to the usual width", wide() === usual && !localStorage.getItem("tell-width-read"), wide());

// The keyboard.
const was = tell.current();
$("split").focus();
$("split").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })); await sleep(200);
ok("← on the border widens the tools, and doesn't change chapters", wide() === usual + 16 && tell.current() === was, wide());
$("split").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })); await sleep(200);
ok("→ narrows them again", wide() === usual, wide());

// A plain click changes nothing, and the text stays where it was.
const v = tell.view();
v.dispatch({ selection: { anchor: 20 } }); v.focus();
await drag(0, 1);
ok("a click on the border changes nothing", wide() === usual && document.activeElement === v.contentDOM && v.state.selection.main.head === 20, document.activeElement.tagName);
page.scrollTop = Math.round((page.scrollHeight - page.clientHeight) / 2); await sleep(500);
const at = v.lineBlockAtHeight(box(page).top + 4 - v.documentTop).from;
await drag(-200);
const b = v.lineBlockAt(at), y = v.documentTop + b.top - box(page).top, off = y > 0 ? y : y + b.height < 0 ? y + b.height : 0;
ok("your place in the text is kept while dragging", Math.abs(off) <= 34, Math.round(off));
$("toggle-tools").click(); await sleep(300);
ok("with the tools hidden the border is gone", !box($("split")).width);
$("toggle-tools").click(); await sleep(300);
return out.join("\n");
