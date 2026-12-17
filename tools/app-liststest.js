// Run like app-selftest.js, on a copy only. Checks that the Mac app copies the word lists once,
// keeps them itself, and never changes Review Patterns.md.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const call = (name, body) => window.webkit.messageHandlers.tell.postMessage({ name, body });
const out = [];
const ok = (what, cond) => out.push((cond ? "ok   " : "FAIL ") + what);
const before = (await call("read", { path: "../Review Patterns.md" })).hash;
ok("copied from Review Patterns.md", tell.book.listsFrom === "../Review Patterns.md" && tell.book.lists.length === 5);
const stored = await call("prefRead", { name: "word-lists" });
ok("saved in Tell's own settings", stored.exists && JSON.parse(stored.text).groups.length === 5);
await tell.addMyWord("a beat"); await sleep(300);
ok("flagged word saved in Tell's lists", JSON.parse((await call("prefRead", { name: "word-lists" })).text).groups.at(-1).words.includes("a beat"));
ok("Review Patterns.md not changed", (await call("read", { path: "../Review Patterns.md" })).hash === before);
ok("can't write the old lists file", (await call("write", { path: "../Review Patterns.md", text: "x", base: before })).status === 403);
ok("a switch for Words to avoid on the Highlights tab", [...document.querySelectorAll("#toggles .row .name")].some(c => c.textContent === "Words to avoid"));
return out.join("\n");
