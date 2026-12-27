// node tools/wiki-found.mjs <book folder> <found.json> [--write]
// Puts what was read in the chapters on the wiki's pages, under "What's known". The reading is done by someone else
// (Claude, when asked); this checks it and files it. found.json is a list of
//   { "page": "Mara Voss", "label": "Hair", "quote": "her red braid", "chapter": "Fog" }
//   { "page": "Mara Voss", "check": "“her red braid” in Fog, but “her black hair” in Harbor" }
// Every quote has to be in its chapter word for word. Your own lines are never changed, and a quote you took off
// doesn't come back. Quotes from last time that were edited out of their chapter since are cleared away. Without --write it only says what it would do. With it, the old Wiki.md is copied to Do Tell's
// folder in Application Support first. Save in Do Tell before running it: an open wiki then shows the new facts by itself.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chapterList, splitChapter } from "../web/book.js";
import { addFound, headingFor } from "../web/bible.js";

const [folder, list, flag] = process.argv.slice(2);
if (!folder || !list || (flag && flag !== "--write")) { console.log("node tools/wiki-found.mjs <book folder> <found.json> [--write]"); process.exit(2); }
const read = f => readFileSync(join(folder, f), "utf8"), FILE = "Wiki.md";
if (!existsSync(join(folder, FILE))) { console.log(`There's no ${FILE} in that folder yet.`); process.exit(1); }
const files = readdirSync(folder).filter(f => f.endsWith(".md")).map(f => f.slice(0, -3));
const paths = chapterList(files, existsSync(join(folder, "Index.md")) ? read("Index.md") : null, "").chapters, names = paths.map(p => p.split("/").pop());
const chapters = paths.map((p, i) => ({ title: headingFor(names[i], names), text: splitChapter(read(p + ".md")).body }));

const before = read(FILE), { text, added, left, gone } = addFound(before, JSON.parse(readFileSync(list, "utf8")), chapters);
for (const { item, why } of left) console.log(`left out (${why}): ${item.page}: ${item.check || `${item.label}: ${item.quote} [${item.chapter}]`}`);
console.log(`${added.length} to add, ${left.length} left out, ${gone} to clear away because the chapter has changed`);
if (flag && text !== before) {
  const keep = join(homedir(), "Library/Application Support/Tell/wiki-backups");
  mkdirSync(keep, { recursive: true });
  const copy = join(keep, `Wiki ${new Date().toISOString().replace(/[:.]/g, "-")}.md`);
  writeFileSync(copy, before);
  if (read(FILE) !== before) { console.log(`${FILE} was changed meanwhile, so nothing was written. Run this again.`); process.exit(1); }
  writeFileSync(join(folder, FILE), text);
  console.log(`Written. The file as it was: ${copy}`);
}
