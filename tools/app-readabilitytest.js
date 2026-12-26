// Run like app-selftest.js, on a fresh copy only. Checks the yellow and red hard-to-read sentences:
// drawn as you type, their two switches and counts, beside listed words and while the narration is faded.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const $$ = s => [...document.querySelectorAll(s)], sw = k => document.querySelector(`input[data-c="read-${k}"]`);
const HARD = "Garden little yellow bright window around garden little yellow bright window around garden table under green little window.";
const VERY = "Garden little suddenly bright window around garden little yellow bright window around garden little yellow bright window around garden little yellow bright window.";
const text = `Short one. ${HARD} Short again.\n\n${VERY}\n`;
const read = k => $$("#editor .sent-" + k).map(e => e.textContent).join("");
const color = e => getComputedStyle(e).backgroundColor, bare = "rgba(0, 0, 0, 0)";
const count = k => document.querySelector(`[data-read="${k}"]`).textContent;

tell.showTab("highlights");
const v = tell.view();
v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } }); await sleep(100);
ok("yellow covers just the hard sentence, at once", read("hard") === HARD, read("hard"));
ok("red covers the very hard one", read("very") === VERY, read("very"));
await sleep(600);
ok("the counts follow", count("hard") === "1" && count("very") === "1", count("hard") + " " + count("very"));
ok("both start switched on", sw("hard").checked && sw("very").checked);
const listed = e => /\bg\d+\b/.test(e.className);
const plain = k => $$(`#editor .sent-${k} .nar`).find(e => !listed(e));
ok("and are colored, differently", color(plain("hard")) !== bare && color(plain("very")) !== bare && color(plain("hard")) !== color(plain("very")));
sw("hard").click();
ok("switching yellow off leaves red", color(plain("hard")) === bare && color(plain("very")) !== bare);
sw("hard").click();
const words = $$("#editor .sent-hard .nar, #editor .sent-very .nar").filter(listed);
ok("listed words keep their own color, with an outline", words.length > 0 && words.every(e => color(e) !== color(plain("very")) && color(e) !== color(plain("hard")) && getComputedStyle(e).boxShadow !== "none"), words.length + " found");
tell.toggleDialogOnly();
ok("the color fades with the narration", $$("#editor .sent-hard .nar").every(e => getComputedStyle(e).opacity === "0.13") && color(document.querySelector("#editor .sent-hard")) === bare);
tell.toggleDialogOnly();
v.dispatch({ changes: { from: text.indexOf(HARD) + 40, insert: ". " } }); await sleep(100);
ok("splitting the sentence clears its yellow", read("hard") === "", read("hard"));
return out.join("\n");
