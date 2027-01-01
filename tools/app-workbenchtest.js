// Run like app-selftest.js, on a copy only. Checks the Workbench layout in the Mac app:
// the three columns, the tabs, the two hide buttons, the chapter list and the two big panels.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const $ = i => document.getElementById(i), out = [], ok = (what, yes, extra = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + extra));
const box = el => el.getBoundingClientRect(), shown = el => !!el && getComputedStyle(el).display !== "none" && box(el).width > 0;
const page = document.querySelector("main"), W = document.documentElement.clientWidth;
const has = c => document.body.classList.contains(c);

// The three columns sit side by side and don't overlap.
tell.showTab("highlights"); await sleep(300);
let l = box($("chapters")), m = box(page), t = box($("tools"));
ok("chapters, page and tools sit side by side", l.left === 0 && Math.abs(l.right - m.left) < 1 && Math.abs(m.right - t.left) < 1 && Math.abs(t.right - W) < 1, JSON.stringify([l.right, m.left, m.right, t.left, W]));
ok("the manuscript page fits its column", box($("editor")).right <= m.right && box($("editor")).left >= m.left);
const strip = document.querySelector(".tabs"), tabEls = [...strip.querySelectorAll("[data-tab]")];
ok("the tabs run down the window's right edge, one under the other", Math.abs(box(strip).right - W) < 1 && tabEls.every((b, i) => !i || box(b).top >= box(tabEls[i - 1]).bottom) && tabEls.every(b => b.querySelector("svg")));
ok("all the tabs fit in their strip", strip.scrollHeight <= strip.clientHeight && tabEls.every(b => b.scrollWidth <= b.clientWidth)
  && [...document.querySelectorAll(".tabs [data-tab]")].map(b => b.textContent).join(" ") === "Themes Design Prep Breakdown 1st Draft Highlights Analysis Defects To Do Threads Purgatory");

// The menu's keys follow the order of the tabs: ⌥⌘1 is the first tab, and so on, as each tab's tip says.
for (const [i, b] of [...document.querySelectorAll(".tabs [data-tab]")].slice(0, 9).entries()) {   // the last two, Threads and Purgatory, have letters (app-threadstest.js, app-purgatorytest.js)
  await window.webkit.messageHandlers.tell.postMessage({ name: "testKey", body: { key: String(i + 1), mods: ["cmd", "alt"] } }); await sleep(300);
  ok(`key ${i + 1} shows ${b.textContent}`, tell.layout().tab === b.dataset.tab && b.title.endsWith(`⌥⌘${i + 1})`), tell.layout().tab + " " + b.title);
}
tell.showTab("highlights"); await sleep(300);

// Each tab shows its own pane, and only that one.
const panes = { highlights: "highlights", analysis: "analysis", breakdown: "sheet", design: "sheet" };
for (const tab of Object.keys(panes)) {
  $("tab-" + tab).click(); await sleep(400);
  const only = ["highlights", "analysis", "sheet"].filter(p => shown($(p))).join("+");
  ok(`${tab} tab shows its pane`, only === panes[tab] && tell.layout().tab === tab && $("tab-" + tab).getAttribute("aria-selected") === "true", only);
  if (tab === "design") ok("on Design the chapter steps aside: questions left, sheet right", !shown(page) && shown($("questions"))
    && Math.abs(box($("questions")).left - box($("chapters")).right) < 1 && Math.abs(box($("questions")).right - box($("tools")).left) < 1);
  else ok(`on ${tab} the chapter stays`, shown(page));
}
$("tab-highlights").click(); await sleep(300);

// Highlights: a switch per word list, with this chapter's count, All and None, and a list shown alone.
const rows = [...document.querySelectorAll("#toggles .row")].filter(r => r.querySelector("[data-solo]"));
ok("one row per word list, each with a count", rows.length === tell.book.lists.length + (tell.book.lists.some(g => g.name === "Words to avoid") ? 0 : 1) && rows.every(r => /^\d/.test(r.querySelector(".n").textContent)));
document.querySelector("[data-all='0']").click();
ok("None turns every list off", ![...document.body.classList].some(c => /^on-g\d+$/.test(c)));
document.querySelector("[data-all='1']").click();
rows[1].querySelector("[data-solo]").click();
ok("clicking a list's name shows it alone", has("on-g1") && [...document.body.classList].filter(c => /^on-g\d+$/.test(c)).length === 1);
rows[1].querySelector("[data-solo]").click();
ok("clicking it again brings the others back", [...document.body.classList].filter(c => /^on-g\d+$/.test(c)).length === rows.length);
tell.toggleDialogOnly();
ok("Fade the narration follows the menu command", has("only-dialog") && document.querySelector("input[data-c='only-dialog']").checked);
const fadeBox = c => document.querySelector(`input[data-c='${c}']`);
const faint = c => { const e = [...document.querySelectorAll("#editor ." + c)]; return e.length > 0 && e.every(x => getComputedStyle(x).opacity === "0.13"); };
const clear = c => { const e = [...document.querySelectorAll("#editor ." + c)]; return e.length > 0 && e.every(x => getComputedStyle(x).opacity === "1"); };
ok("Fade the narration fades only the narration", faint("nar") && clear("dlg"));
fadeBox("only-narration").click();
ok("Fade the dialog fades only the dialog, and turns the other switch off", faint("dlg") && clear("nar") && !fadeBox("only-dialog").checked && !has("only-dialog"));
fadeBox("only-dialog").click();
ok("and the other way round", faint("nar") && clear("dlg") && !fadeBox("only-narration").checked && !has("only-narration"));
fadeBox("only-dialog").click();
ok("with both off, nothing is faded", clear("nar") && clear("dlg"));

// Changing tabs changes the page's width; the line you were reading stays at the top.
const v = tell.view();
// (The paragraph rewraps at the new width, so "kept" means the paragraph that was at the top edge still crosses it, give or take a line.)
const topLine = () => v.lineBlockAtHeight(box(page).top + 4 - v.documentTop).from;
page.scrollTop = 900; await sleep(400);
const was = topLine();
const drift = () => { const b = v.lineBlockAt(was), y = v.documentTop + b.top - box(page).top; return y > 0 ? y : y + b.height < 0 ? y + b.height : 0; };
const kept = () => Math.abs(drift()) <= 34;
$("tab-breakdown").click(); await sleep(600);
ok("the tools column widens for Breakdown", box($("tools")).width > t.width);
ok("your place in the text is kept when the column widens", kept(), `off by ${Math.round(drift())}px`);
out.push("     (off by " + Math.round(drift()) + "px)");
$("tab-design").click(); await sleep(400); $("tab-highlights").click(); await sleep(600);
ok("and after Design and back", kept(), `off by ${Math.round(drift())}px`);
out.push("     (off by " + Math.round(drift()) + "px)");
page.scrollTop = Math.round((page.scrollHeight - page.clientHeight) / 2); await sleep(400);   // mid-chapter, away from the end, where there is nothing left to scroll
const was2 = topLine(), drift2 = () => { const b = v.lineBlockAt(was2), y = v.documentTop + b.top - box(page).top; return y > 0 ? y : y + b.height < 0 ? y + b.height : 0; };
$("tab-breakdown").click(); await sleep(600); const d1 = drift2();
$("toggle-list").click(); await sleep(600); const d2 = drift2();
$("toggle-list").click(); $("tab-highlights").click(); await sleep(600);
ok("and further down the chapter, through a tab change and hiding the chapter list", Math.abs(d1) <= 34 && Math.abs(d2) <= 34 && Math.abs(drift2()) <= 34, `off by ${Math.round(d1)}, ${Math.round(d2)}, ${Math.round(drift2())}px`);
out.push("     (off by " + [d1, d2, drift2()].map(Math.round).join(", ") + "px)");

// The hide buttons.
$("toggle-tools").click(); await sleep(300);
ok("the tools column hides, and the page takes its room", !shown($("tools")) && Math.abs(box(page).right - W) < 1 && $("toggle-tools").title === "Show the tools");
$("toggle-list").click(); await sleep(300);
ok("the chapter list hides too", !shown($("chapters")) && box(page).left === 0 && $("toggle-list").title === "Show the chapter list");
$("toggle-tools").click(); $("toggle-list").click(); await sleep(300);
ok("both come back", shown($("tools")) && shown($("chapters")) && tell.layout().tab === "highlights");
tell.toggleAnalysis(); await sleep(200);
const a1 = tell.layout().tab;
tell.toggleAnalysis(); await sleep(200);
ok("a tab's menu command shows it, and again puts the tools away", a1 === "analysis" && tell.layout().tools === false);
tell.toggleHighlights(); await sleep(200);

// The chapter list.
const chRows = () => [...document.querySelectorAll("#chapter-list .ch")];
ok("one row per chapter, with its word count", chRows().length === tell.chapters().length && chRows().every(r => /\d/.test(r.querySelector(".n").textContent)));
chRows()[2].click(); await sleep(500);
ok("clicking a chapter opens it", tell.current() === tell.chapters()[2] && chRows()[2].classList.contains("current") && $("chapter-name").textContent.includes("Briefing"));
ok("the Highlights counts follow the open chapter", rows.length && document.querySelector("#toggles [data-count='0']").textContent === String(tell.docs.get(tell.current()).stats.counts[0]));
const r3 = box(chRows()[3]);
const native = await Promise.race([window.webkit.messageHandlers.tell.postMessage({ name: "testRightClick", body: { x: r3.left + 60, y: r3.top + 12 } }), sleep(1500).then(() => null)]);
await sleep(300);
const pop = document.querySelector(".pop");
ok("right-clicking a chapter opens Do Tell's own menu, not the system's", !native && !!pop && pop.textContent.includes("Rename") && pop.textContent.includes("Move to Trash"), JSON.stringify(native));
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sleep(100);
ok("Esc closes that menu", !document.querySelector(".pop"));
tell.view().dispatch({ changes: { from: 0, insert: "X" } }); await sleep(100);
ok("an unsaved chapter gets a dot in the list", chRows()[2].querySelector(".mark").textContent === "•");
tell.view().dispatch({ changes: { from: 0, to: 1, insert: "" } }); await sleep(100);
ok("and loses it when the edit is undone", chRows()[2].querySelector(".mark").textContent === "");

// The two big panels open over the work area and close with their ✕ or Esc.
for (const [k, opener] of [["table", "open-table"], ["lists", "open-lists"]]) {
  $(opener).click(); await sleep(400);
  const el = $(k), x = el.querySelector(".close"), r = box(x);
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === x;
  ok(`${el.querySelector("h2").textContent} opens over the work area`, shown(el) && Math.abs(box(el).width - W) < 1 && hit && el.querySelector(".panel-body").children.length > 0);
  x.click(); await sleep(200);
  ok(`its ✕ closes it`, !shown(el) && tell.layout().over === null);
  k === "table" ? tell.toggleTable() : tell.toggleLists(); await sleep(200);
  document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sleep(200);
  ok(`the menu command opens it and Esc closes it`, !shown(el));
}
$("open-table").click(); await sleep(300);
document.querySelector("#table a[data-open]").click(); await sleep(500);
ok("a chapter's name in the table opens it and closes the table", tell.current() === tell.chapters()[0] && !shown($("table")));
return out.join("\n");
