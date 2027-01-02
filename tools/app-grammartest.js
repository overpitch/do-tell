// Run like app-selftest.js, on a copy only. Checks the grammar marks and their right-click menu. The words typed here are made up.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const { api } = await import("./api.js");
const v = tell.view(), $$ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
// One mark can be drawn in pieces when a word-list color covers part of it ("could " and "of"): join the pieces that touch.
const marked = () => {
  const out = [];
  let end = -1;
  for (const e of all("#editor .grammar")) {
    const from = v.posAtDOM(e, 0), t = e.textContent;
    if (from === end) out[out.length - 1] += t; else out.push(t);
    end = from + t.length;
  }
  return out;
};
const until = async (f, ms = 8000) => { const t = performance.now(); while (performance.now() - t < ms) { if (f()) return Math.round(performance.now() - t); await sleep(50); } return 0; };
const P1 = "“The lamp lost it’s glow,” said the zorvath.", P2 = "She could of told me. The dog wagged it's tail.";
v.dispatch({ changes: { from: 0, insert: P1 + "\n\n" + P2 + "\n\n" }, selection: { anchor: 0 } });
$$("main").scrollTop = 0;
const took = await until(() => marked().length >= 3);
out.push("first marks after " + took + " ms");
ok("its/it's is marked, with curly and straight marks", marked().slice(0, 3).join("|") === "it’s|could of|it's", marked().join("|"));
if (!took) return out.join("\n");
ok("with the reason on hover", /possessive/i.test($$("#editor .grammar").title), $$("#editor .grammar").title);
const look = getComputedStyle($$("#editor .grammar"));
ok("wavy and not red", look.textDecorationStyle === "wavy" && !/224, 38, 43/.test(look.textDecorationColor), look.textDecoration);
const click = text => {
  const at = v.state.doc.toString().indexOf(text), c = v.coordsAtPos(at + 2);
  const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: c.left + 1, clientY: (c.top + c.bottom) / 2 });
  document.elementFromPoint(c.left + 1, (c.top + c.bottom) / 2).dispatchEvent(e);
  return e.defaultPrevented;
};
const items = () => all(".pop [data-i]"), choose = label => items().find(i => i.textContent === label).click();
ok("right-click opens Do Tell's menu", click("it’s glow") && !!$$(".pop"));
out.push("menu: " + $$(".pop p").textContent + " / " + items().map(i => i.textContent).join(" / "));
choose("Change to “its”"); await sleep(900);
ok("the change is made", v.state.doc.line(1).text === "“The lamp lost its glow,” said the zorvath.", v.state.doc.line(1).text);
ok("and the mark goes", marked()[0] === "could of", marked().join("|"));
tell.undo(); await sleep(900);
ok("undo brings both back", v.state.doc.line(1).text === P1 && marked()[0] === "it’s", marked().join("|"));
click("it’s glow"); choose("Ignore in This Sentence"); await sleep(300);
ok("ignored there only", marked().slice(0, 2).join("|") === "could of|it's", marked().join("|"));
v.dispatch({ changes: { from: v.state.doc.line(1).to, insert: " He left." } }); await sleep(1500);
ok("still ignored after the paragraph changes", marked()[0] === "could of", marked().join("|"));
v.dispatch({ changes: { from: 0, to: 2, insert: "“Then t" } }); await sleep(1500);
ok("and after a word further off in its sentence changes", marked()[0] === "could of", v.state.doc.line(1).text + " " + marked().join("|"));
v.dispatch({ changes: { from: 0, to: 7, insert: "“T" } }); await sleep(300);
v.dispatch({ changes: { from: v.state.doc.line(3).to, insert: " You guys are early. He hid it, but their three dogs barked." } }); await sleep(1500);
ok("“you guys” isn't marked", !marked().includes("guys"), marked().join("|"));
ok("nor “He hid it” or “their three dogs”", !marked().some(m => /hid|their/.test(m)), marked().join("|"));
click("could of"); choose("Never Mark This Kind of Mistake"); await sleep(300);
ok("that kind is off", marked()[0] === "it's", marked().join("|"));
const p = await api.prefRead("grammar");
ok("kept with Do Tell's own settings, without the text", /"off":\["ModalOf"\]/.test(p.text) && !/lamp/.test(p.text), p.text);
const pick = path => window.webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path } });
await pick(["Edit", "Grammar", "Mark Ignored Grammar Again…"]); await sleep(300);
out.push("asks: " + ($$(".modal p") || {}).textContent);
$$(".modal .primary").click(); await sleep(400);
ok("both come back", marked().slice(0, 3).join("|") === "it’s|could of|it's", marked().join("|"));
await pick(["Edit", "Grammar", "Check Grammar While Typing"]); await sleep(300);
ok("the Edit menu turns it off", !marked().length && tell.flag("grammar") === false);
await pick(["Edit", "Grammar", "Check Grammar While Typing"]); await sleep(300);
ok("and on", marked().length >= 3);
await tell.addBookWord("zorvath"); await sleep(1200);
ok("the marks survive a new dictionary word", marked().slice(0, 3).join("|") === "it’s|could of|it's", marked().join("|"));
// Typing: no mark until the word is finished.
const end = v.state.doc.line(3).to;
for (let i = 0, s = " We should of"; i < s.length; i++) v.dispatch({ changes: { from: end + i, insert: s[i] }, selection: { anchor: end + i + 1 }, userEvent: "input.type" });
await sleep(1200);
ok("not while it's being typed", !marked().includes("should of"), marked().join("|"));
v.dispatch({ changes: { from: end + 13, insert: " gone." }, selection: { anchor: end + 19 }, userEvent: "input.type" }); await sleep(1200);
ok("but once it is", marked().includes("should of"), marked().join("|"));
// More chapters: how many marks, and how long the page is held up.
let worst = 0, n = 0, last = performance.now();
const tick = setInterval(() => { const t = performance.now(); worst = Math.max(worst, t - last - 20); last = t; }, 20);
for (const c of tell.chapters().slice(1, 4)) { await tell.openChapter(c); await sleep(1500); n += marked().length; }
clearInterval(tick);
out.push(`three more chapters opened: ${n} marks on screen, longest pause ${Math.round(worst)} ms`);
return out.join("\n");
