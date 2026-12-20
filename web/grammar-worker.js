// Runs Harper, the grammar checker (web/vendor/harper), in the background so typing never waits for it.
// Everything happens on this computer: Harper is a file beside this one, and no text is sent anywhere.

import { LocalLinter } from "./vendor/harper/index.js";
import { slimBinary } from "./vendor/harper/slimBinary.js";
import { rulesOff, plain, tidy } from "./grammar-rules.js";

const KINDS = ["replace", "remove", "insert"];   // Harper's SuggestionKind, in order
const linter = new LocalLinter({ binary: slimBinary });

const namesIn = c => c.settings.flatMap(s => s.Group ? namesIn(s.Group.child) : s.Bool ? [s.Bool.name] : s.OneOfMany.names);
const ready = (async () => {
  await linter.setup();
  const config = await linter.getLintConfig(), groups = {};
  for (const s of (await linter.getStructuredLintConfig()).settings) if (s.Group) groups[s.Group.label] = namesIn(s.Group.child);
  for (const r of rulesOff(groups, Object.keys(config))) config[r] = false;
  await linter.setLintConfig(config);
})();

async function check(text) {
  const found = [];
  for (const [rule, lints] of Object.entries(await linter.organizedLints(plain(text)))) {
    for (const l of lints) {
      const s = l.span();
      found.push({ rule, from: s.start, to: s.end, message: tidy(l.message()),
        fixes: l.suggestions().slice(0, 5).map(x => ({ kind: KINDS[x.kind()], text: x.get_replacement_text() })) });
      s.free(); l.free();
    }
  }
  return found.sort((a, b) => a.from - b.from || a.to - b.to);
}

// One request at a time, in order. {id, lines} -> {id, results}; {id, words} -> the book's dictionary has changed.
let queue = ready;
onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      if (data.words) { await linter.clearWords(); if (data.words.length) await linter.importWords(data.words); postMessage({ id: data.id }); return; }
      const results = [];
      for (const t of data.lines) results.push(await check(t));
      postMessage({ id: data.id, results });
    } catch (e) { postMessage({ id: data.id, error: String(e) }); }
  });
  queue.catch(e => postMessage({ id: data.id, error: String(e) }));
};
