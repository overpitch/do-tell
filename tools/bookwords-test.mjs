// Checks the rules for the book's dictionary, with made-up text: node tools/bookwords-test.mjs
globalThis.window = {};   // the file half of the module asks whether it runs in the app; only the rules are checked here
const { parseWords, withWord, fromList, baseOf } = await import("../web/bookwords.js");
let bad = 0;
const is = (what, a, b) => { const y = JSON.stringify(a) === JSON.stringify(b); if (!y) bad++; console.log((y ? "ok   " : "FAIL ") + what + (y ? "" : `: ${JSON.stringify(a)} not ${JSON.stringify(b)}`)); };
is("possessives and quotes are dropped", ["optio's", "Optio’s", "“optio”", "O'Brien"].map(baseOf), ["optio", "Optio", "optio", "O'Brien"]);
is("a new file", withWord("", "optio’s"), "# Book Dictionary\n\n- optio\n");
is("added at the end, the rest untouched", withWord("# Mine\r\nfoo,  bar", "optio"), "# Mine\r\nfoo,  bar\r\n- optio\r\n");
is("not added twice, whatever the capitals", withWord("- Optio\n", "optio"), "- Optio\n");
is("bullets, commas and plain lines", parseWords("# The Title\n- optio\n* pilum, gladius\n\nFoo bar\n- Optio"), ["optio", "pilum", "gladius", "Foo", "bar"]);
is("an edited list is sorted", fromList("pilum\nAquila\n\npilum"), "# Book Dictionary\n\n- Aquila\n- pilum\n");
console.log(bad ? bad + " failed" : "all ok");
process.exit(bad ? 1 : 0);
