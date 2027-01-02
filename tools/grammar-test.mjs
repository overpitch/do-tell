// Checks which grammar mistakes are marked and which aren't, with made-up text: node tools/grammar-test.mjs
import fs from "node:fs";
import { LocalLinter } from "../web/vendor/harper/index.js";
import { slimBinary } from "../web/vendor/harper/slimBinary.js";
import { rulesOff, plain, likeText, sentenceAt, ignoreKey, oldIgnoreKey, ignoreKeys, falseAlarm, changeFor } from "../web/grammar-rules.js";
let bad = 0;
const is = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what + (ok ? "" : ` got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`)); };

is("positions don't move", plain("“It’s ‘so’”"), "\"It's 'so'\"");
is("curly text gets curly suggestions", [likeText("It's", "“No.”"), likeText("It's", "No.")], ["It’s", "It's"]);
const T = "One. The lamp lost it’s glow! Two.", H = { rule: "R", from: 19, to: 23 };
is("the word", T.slice(H.from, H.to), "it’s");
is("its sentence", sentenceAt(T, H.from, H.to), "The lamp lost it’s glow");
is("a mark is known again when the paragraph changes elsewhere", ignoreKey(T, H), ignoreKey("Zero. " + T + " Three.", { rule: "R", from: 25, to: 29 }));
is("but not for another rule", ignoreKey(T, H) === ignoreKey(T, { ...H, rule: "S" }), false);
const L = "One. Late that night the old lamp lost it’s glow for good! Two.", LH = { rule: "R", from: L.indexOf("it’s"), to: L.indexOf("it’s") + 4 };
const L2 = "One. Late that evening the old lamp lost *it's* glow for good, sadly! Two.", LH2 = { rule: "R", from: L2.indexOf("it's"), to: L2.indexOf("it's") + 4 };
is("rewording further off in the sentence keeps it ignored", ignoreKey(L, LH), ignoreKey(L2, LH2));
is("changing the words beside it doesn't", ignoreKey(L, LH) === ignoreKey(L.replace("old lamp", "new lamp"), { ...LH }), false);
is("ignores made before still count", ignoreKeys(T, H)[1], oldIgnoreKey(T, H));
const you = (t, w) => falseAlarm(t, { rule: "PronounVerbAgreement", from: t.indexOf(w), to: t.indexOf(w) + w.length });
is("“you guys” and “you sons of dogs” aren't mistakes", [you("Alright. You guys are tired.", "guys"), you("Stay back, you sons of dogs!", "sons"), you("“You *guys* again.”", "guys")], [true, true, true]);
is("but other pronouns still count", [you("He don’t know.", "don’t"), you("Bayou guys", "guys")], [false, false]);
is("past tenses Harper doesn't know aren't mistakes", [you("He hid it, but they found it.", "hid"), you("She spun round.", "spun"), you("He *strode* off.", "strode")], [true, true, true]);
is("but “He walk” still is", [you("He walk to town.", "walk"), you("She run fast.", "run")], [false, false]);
const fa = (rule, t, w) => falseAlarm(t, { rule, from: t.indexOf(w), to: t.indexOf(w) + w.length });
is("other good sentences Harper marks", [fa("TheirToTheyre", "She fed their three dogs.", "their"), fa("TheirToThere", "A cup in their right.", "their"),
  fa("ProgressiveNeedsBe", "We have rising costs.", "We have"), fa("PossessiveYour", "“You rat. You lied.”", "You"), fa("WrongNegative", "The market falls on the Nones.", "Nones"),
  fa("WhomSubjectOfVerb", "She knew who listens to whom.", "whom")], [true, true, true, true, true, true]);
is("but the mistakes those rules are for still count", [fa("TheirToTheyre", "I think their going home.", "their"), fa("TheirToThere", "Their is a dog.", "Their"), fa("PossessiveYour", "You car is red.", "You"),
  fa("WhomSubjectOfVerb", "the man whom defers to nobody", "whom")], [false, false, false, false]);
is("replace", changeFor(T, H, { kind: "replace", text: "its" }, 100), { from: 119, to: 123, insert: "its" });
is("insert after", changeFor(T, H, { kind: "insert", text: "," }), { from: 23, to: 23, insert: "," });
is("remove", changeFor(T, H, { kind: "remove", text: "" }), { from: 19, to: 23, insert: "" });

// The real checker, with Do Tell's choice of rules.
const web = globalThis.fetch;
globalThis.fetch = async (u, ...a) => String(u).startsWith("file:") ? new Response(fs.readFileSync(new URL(u)), { headers: { "content-type": "application/wasm" } }) : web(u, ...a);
const linter = new LocalLinter({ binary: slimBinary });
const config = await linter.getLintConfig(), groups = {};
const names = c => c.settings.flatMap(s => s.Group ? names(s.Group.child) : s.Bool ? [s.Bool.name] : s.OneOfMany.names);
for (const s of (await linter.getStructuredLintConfig()).settings) if (s.Group) groups[s.Group.label] = names(s.Group.child);
const off = rulesOff(groups, Object.keys(config));
for (const r of off) config[r] = false;
await linter.setLintConfig(config);
console.log(`${off.length} of ${Object.keys(config).length} rules off`);
const marks = async t => (await linter.lint(plain(t))).map(l => l.get_problem_text());
for (const [t, want] of [
  ["“The old lamp lost it’s glow.”", "it's"], ["The dog wagged it's tail.", "it's"], ["She could of told me.", "could of"],
  ["He was taller then her.", "then"], ["They left there coats behind.", "there"], ["The the door opened.", "The the"], ["He ate a apple.", "a"], ["He walk to town.", "walk"],
]) is("marked: " + t, await marks(t), [want]);
for (const t of ["It’s cold, and the dog wants its supper.", "“OK... wait.  Who's there?”", "“She talked for two paragraphs, and this is the first.", "“Shit,” he said. “Get in.”", "The zorvath raised its blade.", "It was a long road to here.", "He snuck in.", "Every one of them came.", "The post leaned a little one way."])
  is("left alone: " + t, await marks(t), []);
process.exit(bad ? 1 : 0);
