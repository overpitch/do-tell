// Run like app-selftest.js, on a copy only. Checks the borders on either side of the page: dragging it with the mouse,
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

// The border between the chapter list and the page.
const L = () => Math.round(box($("chapters")).width), first = () => Math.abs(box(page).left - box($("chapters")).right) < 1 && joined();
async function dragList(by, steps = 6) {
  const x = box($("split-list")).left + 5, y = 400;
  await mouse("down", x, y);
  for (let i = 1; i <= steps; i++) { await mouse("drag", x + by * i / steps, y); await sleep(20); }
  await mouse("up", x + by, y); await sleep(700);
}
const inside = () => [...$("chapters").querySelectorAll("*")].filter(x => x.checkVisibility() && box(x).width && !x.closest("svg") && box(x).right > box($("chapters")).right + 1).map(x => x.id || x.className || x.tagName);
await show("highlights");
const tools = wide(), here = tell.current();
ok("the chapter list starts at its usual width", L() === 232 && first(), L());
await dragList(80);
ok("dragging its border right widens the list, and leaves the tools alone", L() === 312 && wide() === tools && first(), L() + " " + wide());
ok("its width is remembered", localStorage.getItem("tell-width-names") === "312", localStorage.getItem("tell-width-names"));
await show("breakdown");
ok("it's the same in every tab, and everything still fits", L() === 312 && first() && box(page).width >= 359, L() + " " + box(page).width);
await show("highlights");
$("toggle-list").click(); await sleep(300);
ok("hiding a widened list gives the page all its room", Math.abs(box(page).left) < 1 && !box($("split-list")).width, box(page).left);
$("toggle-list").click(); await sleep(300);
ok("and it comes back as wide as it was", L() === 312 && first(), L());
await dragList(900);
ok("the list stops before the page or the tools get too narrow", L() <= 380 && L() > 312 && box(page).width >= 359 && wide() >= 312 && first(), L() + " " + box(page).width + " " + wide());
await dragList(-900);
ok("and never gets too narrow itself", L() === 180 && !inside().length && first(), L() + " " + inside().slice(0, 3));
const twice = async () => { $("split-list").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); await sleep(500); };
const names = () => [...document.querySelectorAll("#chapter-list .name")], cut = () => names().filter(n => n.scrollWidth > n.clientWidth).map(n => n.textContent);
// A long name in place of the first one, and one count beside it.
const long = "The Night the Harbor Lights Went Out"; names()[1].textContent = long;
await twice();
const fit = L();
ok("a double-click fits the chapter names", fit > 232 && fit < 380 && !cut().length && first(), fit + " " + cut());
ok("and remembers that width", localStorage.getItem("tell-width-names") === fit + " fit", localStorage.getItem("tell-width-names"));
const row = names()[1].closest(".ch"); row.classList.add("current"); row.querySelector(".mark").textContent = "•"; await sleep(100);
ok("the name still fits in bold with the unsaved dot", !cut().length, cut());
row.classList.remove("current"); row.querySelector(".mark").textContent = "";
$("chapters").style.width = fit - 60 + "px"; await sleep(100);
ok("and there's little room to spare", cut().length > 0, names()[1].clientWidth);
$("chapters").style.width = "";
await twice();
ok("a second double-click goes back to its usual width", L() === 232 && !localStorage.getItem("tell-width-names"), L());
names()[1].textContent = long;
await twice();
ok("a third fits the names again", L() === fit, L());
await dragList(-60); await twice();
ok("after dragging, a double-click fits the names", L() === fit, L());
await twice();
ok("and the next goes back to the usual width", L() === 232, L());
// A list long enough to scroll at one width and not at the other must still go back and forth between the same two.
const spacer = document.createElement("div"); $("chapter-list").append(spacer);
spacer.style.height = $("chapter-list").clientHeight - spacer.offsetTop + $("chapter-list").offsetTop - 20 + "px";
const seen = [];
for (let i = 0; i < 6; i++) { await twice(); seen.push(L()); }
ok("double-clicks always switch between two widths", new Set(seen).size === 2 && seen[1] === 232 && seen[5] === 232, seen);
spacer.remove();
names().forEach(n => { n.textContent = "Dusk"; }); await twice();
ok("short names make a narrower list", L() < 232 && L() >= 180 && !cut().length, L());
await twice();
ok("and back to the usual width", L() === 232, L());
for (const t of ["defects", "checklist", "todo"]) {
  await show(t); await twice();
  ok(`no name is cut short on ${t}`, !cut().length, L() + " " + cut());
  await twice();
}
await show("highlights");
$("split-list").focus();
$("split-list").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })); await sleep(200);
ok("→ on it widens the list, and doesn't change chapters", L() === 248 && tell.current() === here, L());
$("split-list").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })); await sleep(200);
ok("← narrows it again", L() === 232, L());
return out.join("\n");
