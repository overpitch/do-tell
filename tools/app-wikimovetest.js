// Run like app-selftest.js, on a fresh copy whose folder holds a "Story Bible.md", as the wiki's file was called at
// first. Checks that opening the book renames it to "Wiki.md" and brings its headings up to date, and nothing else.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
await sleep(300);
const out = [], ok = (what, yes, more = "") => out.push((yes ? "ok   " : "FAIL ") + what + (yes ? "" : " " + more));
const { api } = await import("./api.js");
const $ = id => document.getElementById(id);
const now = await api.read("Wiki.md"), old = await api.read("Story Bible.md");
ok("the file has the new name, and the old one is gone", now.exists && !old.exists);
ok("its headings are today's", /^# Wiki\r?$/m.test(now.text) && !/^# Story Bible|^## Organizations/m.test(now.text));
ok("nothing is left unsaved by it", !tell.unsavedNames().includes("Wiki"));
tell.openBible(); await sleep(400);
const pages = (now.text.match(/^### /gm) || []).length;
ok("every page is listed", pages > 0 && document.querySelectorAll(".bible-row").length === pages, document.querySelectorAll(".bible-row").length + " of " + pages);
ok("under today's names", ![...$("bible-list").querySelectorAll("h3")].some(h => /Organi/.test(h.textContent)));
ok("neither name shows among the chapters", !/Wiki|Story Bible/.test($("chapter-list").textContent));
return out.join("\n");
