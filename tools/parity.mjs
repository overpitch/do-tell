// Checks that Tell colors and counts exactly what review.py does.
// Usage: node tools/parity.mjs "<book folder>" "<Review Patterns.md>"
// It runs the untouched copy of review.py (tools/review_reference.py) in a
// temporary folder, then rebuilds the same page from Tell's JavaScript and
// compares every paragraph's colored spans and every table number.
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, copyFileSync, existsSync } from "fs";
import { execFileSync } from "child_process";
import { join, dirname, basename } from "path";
import { tmpdir } from "os";
import { fileURLToPath } from "url";
import { parsePatterns, analyzeParagraph, chapterStats, unwiki } from "../web/analysis.js";
import { splitChapter, chapterList } from "../web/book.js";

const here = dirname(fileURLToPath(import.meta.url));
const [bookDir, patternsFile] = process.argv.slice(2);
const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "tell-parity-"));
mkdirSync(join(tmp, "QA/review"), { recursive: true });
copyFileSync(join(here, "review_reference.py"), join(tmp, "QA/review/review.py"));
copyFileSync(patternsFile, join(tmp, "QA/Review Patterns.md"));
const out = join(tmp, "ref.html");
execFileSync("python3", [join(tmp, "QA/review/review.py"), bookDir, out]);
const ref = readFileSync(out, "utf8");

const { groups } = parsePatterns(readFileSync(patternsFile, "utf8"));
const files = readdirSync(bookDir).filter(f => f.endsWith(".md")).map(f => f.slice(0, -3));
const indexText = existsSync(join(bookDir, "Index.md")) ? readFileSync(join(bookDir, "Index.md"), "utf8") : null;
const { chapters } = chapterList(files, indexText, basename(bookDir));

const escH = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
function render(par) {
  const a = analyzeParagraph(par, groups);
  if (a.dateline) return `<p class="dateline">${escH(par.replace(/^\*+|\*+$/g, ""))}</p>`;
  const key = i => { const s = [...a.cls[i]].sort(); if (!a.cls[i].has("dlg")) s.push("nar"); return s.join(" "); };
  let o = "", i = 0;
  while (i < par.length) {
    if (a.hide[i]) { i++; continue; }
    let j = i; const k = key(i);
    while (j < par.length && !a.hide[j] && key(j) === k) j++;
    o += `<span class="${k}">${escH(par.slice(i, j))}</span>`;
    i = j;
  }
  return "<p>" + o + "</p>";
}
// Python sorts class names by code point; JS default sort does too.

let bad = 0, pars = 0;
for (const name of chapters) {
  const raw = readFileSync(join(bookDir, name + ".md"), "utf8");
  const body = splitChapter(raw).body;
  const ps = unwiki(body).text.split("\n").map(p => p.trim()).filter(Boolean);
  const mine = ps.map(render);
  const start = ref.indexOf(`<h2 id="${escH(name)}">`);
  const end = ref.indexOf("<h2 id=", start + 5);
  const refPars = ref.slice(start, end < 0 ? ref.indexOf("</main>") : end).split("\n").slice(1).filter(l => l.startsWith("<p"));
  for (let i = 0; i < Math.max(mine.length, refPars.length); i++) {
    pars++;
    if (mine[i] !== refPars[i]) {
      bad++;
      if (bad <= 5) console.log(`DIFFERENT in ${name}, paragraph ${i + 1}:\n  review.py: ${(refPars[i] || "").slice(0, 300)}\n  Tell:      ${(mine[i] || "").slice(0, 300)}`);
    }
  }
  const st = chapterStats(body, groups);
  const rowRe = new RegExp(`<tr><td><a href="#${escH(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">[^<]*</a></td><td>([\\d,]+)</td><td>(-?[\\d.]+)</td>((?:<td>\\d+ <small>\\([\\d.]+\\)</small></td>)*)</tr>`);
  const m = ref.match(rowRe);
  const refCounts = [...m[3].matchAll(/<td>(\d+) /g)].map(x => +x[1]);
  const ok = +m[1].replace(/,/g, "") === st.words && m[2] === st.grade.toFixed(1) && refCounts.join() === st.counts.join();
  if (!ok) bad++;
  console.log(`${ok ? "same" : "DIFFERENT"}  ${name}: words ${st.words} (review.py ${m[1]}), grade ${st.grade.toFixed(1)} (${m[2]}), counts ${st.counts.join("/")} (${refCounts.join("/")})`);
}
console.log(`\n${pars} paragraphs compared. ${bad ? bad + " differences." : "Everything matches review.py."}`);
process.exit(bad ? 1 : 0);
