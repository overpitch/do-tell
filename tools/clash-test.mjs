// Checks for when another app's version of a chapter has lost what you wrote (web/clash.js), with made-up text.
// Run: node tools/clash-test.mjs
import { losesEdits, notIn } from "../web/clash.js";
let bad = 0;
const ok = (what, yes) => { console.log((yes ? "ok   " : "FAIL ") + what); if (!yes) bad++; };
const A = "The lamp went out over the harbor.", B = "Nobody on the quay spoke for a while.", C = "Then the bell rang twice.";
const B2 = "Nobody on the quay dared to speak until the tide had turned.", NEW = "Ines counted the boats again and came up one short.";
const t = (...p) => p.join("\n\n") + "\n";
const base = t(A, B, C);
ok("nothing changed here: any other version is fine", !losesEdits(base, base, t(A, "Something else entirely.", C)));
ok("their version has your new paragraph", !losesEdits(base, t(A, B, NEW, C), t("The lamp died over the harbor.", B, NEW, C)));
ok("their version is from before your new paragraph", losesEdits(base, t(A, B, NEW, C), t("The lamp died over the harbor.", B, C)));
ok("their version puts back a paragraph you reworded", losesEdits(base, t(A, B2, C), t(A, B, C + " Three times.")));
ok("their version puts back a paragraph you took out", losesEdits(base, t(A, C), base));
ok("they reworded your new paragraph", !losesEdits(base, t(A, B, NEW, C), t(A, B, "Ines counted the boats once more and came up one short.", C)));
ok("they split it in two", !losesEdits(base, t(A, B, NEW, C), t(A, B, "Ines counted the boats again.", "She came up one short.", C)));
ok("they took your new paragraph out: asked about", losesEdits(base, t(A, B, NEW, C), base));
ok("spaces and line ends don't matter", !losesEdits(base, t(A, B, NEW, C), t(A, B, NEW.replace(" ", "  "), C).replace(/\n/g, "\r\n")));
const gone = notIn(t(A, B), t(A, B2));
ok("which lines of an earlier version are different now", !gone(A) && gone(B) && !gone(""));
process.exit(bad ? 1 : 0);
