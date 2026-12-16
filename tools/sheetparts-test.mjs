// Breakdown questions: a sheet file splits into sheet + questions and joins back byte for byte.

const m = await import("../web/sheetparts.js");
const fs = await import("fs");
let bad = 0; const ok = (w, y) => { if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + w); };
const dir = new URL("../test-book/The Falconer's Wife/", import.meta.url).pathname.replace(/%20/g, " ");
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(" - cbs.md"))) {
  const t = fs.readFileSync(dir + f, "utf8"), r = m.splitSheet(t);
  ok(f + " round-trips, no questions", m.joinSheet(r.head, r.block, r.tail) === t && r.block === null);
  const head = t, q = m.DEFAULT_QUESTIONS, full = head + m.questionsBlock(head) + q, r2 = m.splitSheet(full);
  ok(f + " with questions splits back", r2.head === head && r2.tail === q && m.joinSheet(r2.head, r2.block, r2.tail) === full);
}
const crlf = "a\r\n\r\n&nbsp;\r\n\r\n# Breakdown Questions\r\n\r\n1. x\r\n";
const r3 = m.splitSheet(crlf);
ok("CRLF", r3.head === "a\r\n" && r3.tail === "1. x\r\n" && m.joinSheet(r3.head, r3.block, r3.tail) === crlf);
const top = "\n# Breakdown Questions\n1. q\n";
const r4 = m.splitSheet(top); ok("heading near top", r4.head === "" && r4.tail === "1. q\n");
const r5 = m.splitSheet("x\n# Breakdown Questions"); ok("heading last line", r5.head === "x\n" && r5.tail === "");
console.log(bad ? bad + " failed" : "all ok"); process.exitCode = bad ? 1 : 0;
