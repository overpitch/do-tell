// Run like app-selftest.js, on a fresh copy only. Checks that everything the Analysis tab finds can be clicked
// through to its place in the text: words, openings, same-length runs, close repeats, repeated openings.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const RUN = "The garden window stood quietly near water. The yellow window opened slowly beside trees. A garden table waited patiently under clouds. Some empty chairs leaned sadly against walls.";
const RUN2 = "Seven green bottles rolled loudly across floors. Every wooden shelf creaked gently above lanterns. Many silver spoons rattled wildly inside drawers. Nobody ever noticed anything strange about kitchens.";
const FAR = "Rain fell. ".repeat(3) + "Nobody came for a very long time, though the lamp was lit and the road was dry and every gate in the valley had been left standing open for them since dawn.";
const text = `${RUN}\n\n${FAR}\n\n${RUN2}\n\nIt rained. It stopped.\n\nThe window broke.\n`;
const v = tell.view(), sel = () => v.state.selection.main, picked = () => text.slice(sel().from, sel().to);
const now = () => $$("#editor .an-now").map(e => e.textContent).join("|");
const said = () => ($(".stepper .n") || {}).textContent;
const click = async s => {
  const e = $(s);
  if (!e) return ok("there is " + s, false);
  e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
  await sleep(60);
};

tell.showTab("analysis");
v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text }, selection: { anchor: 0 } }); await sleep(700);
ok("nothing is stepped through at first", !$(".stepper"));

const word = '[data-kind="word"][data-w="window"]';
await click(word);
ok("a word goes to its first place", picked() === "window" && sel().from === text.indexOf("window"), picked() + sel().from);
ok("the bar counts", said() === "1 of 3", said());
ok("that place is marked, and the others outlined", now() === "window" && $$("#editor .an-focus").length >= 3, now());
await click(word);
ok("again goes to the next", sel().from === text.indexOf("window", text.indexOf("window") + 1) && said() === "2 of 3", said());
await click('[data-step="1"]');
ok("the bar's next too", sel().from === text.lastIndexOf("window") && said() === "3 of 3", said());
await click('[data-step="1"]');
ok("round to the first", said() === "1 of 3", said());
await click('[data-step="-1"]');
ok("and back round to the last", said() === "3 of 3", said());
v.dispatch({ selection: { anchor: text.indexOf("The yellow") } });
await click(word);
ok("it counts from the cursor once that is moved", said() === "2 of 3", said());

await click('[data-kind="open"][data-w="the"]');
ok("an opening goes to the next sentence that starts with it", picked() === "The" && said() === "3 of 3", picked() + said());

const flat = $('[data-mark="flat"]').checked;
await click('[data-kind="flat"]');
ok("runs: round to the first, cursor at its start with nothing selected", sel().empty && sel().from === 0 && said() === "1 of 2", sel().from + " " + said());
ok("the whole run is marked", now().replace(/\|/g, "").length > RUN.length - 8, now());
ok("the switch wasn't touched", $('[data-mark="flat"]').checked === flat);
ok("its underline shows even with the switch off", $$("#editor .an-flat").length > 0);
await click('[data-kind="flat"]');
ok("runs: the next one", sel().from === text.indexOf(RUN2) && said() === "2 of 2", sel().from + " " + said());

v.dispatch({ selection: { anchor: 0 } });
await click('[data-kind="echo"]:not([data-w])');
ok("close repeats: both words marked, nothing selected", sel().empty && now() === "garden|garden", now());
await click('[data-kind="echo"][data-w="window"]');
ok("one word's close repeats", now() === "window|window" && said() === "1 of 1", now() + said());

await click('[data-kind="repeat"]');
ok("repeated openings: both openings marked", /^(\w+)\|\1$/.test(now()), now());

const at = sel().from;
v.dispatch({ changes: { from: 0, insert: "Oh. " } }); await sleep(600);
ok("typing earlier in the chapter keeps the marks and the bar", !!$(".stepper") && /^(\w+)\|\1$/.test(now()) && sel().from === at + 4, now());
v.dispatch({ changes: { from: 0, to: 4, insert: "" } }); await sleep(600);

$(word).focus(); $(word).click(); await sleep(60);
ok("from the keyboard, the button keeps the focus", document.activeElement === $(word));
$(word).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await sleep(60);
ok("Esc takes the marks away", !$(".stepper") && !now() && !$$("#editor .an-focus").length);
await click(word); await click("[data-done]");
ok("so does ✕", !$(".stepper") && !now());
await click(word); tell.showTab("highlights"); await sleep(60);
ok("and leaving the tab", !now() && !$$("#editor .an-focus").length);
return out.join("\n");
