// Run like app-selftest.js, on a copy only. Checks the Format commands in the Mac app.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const v = tell.view(), out = [];
const run = (t, a, b, name) => { v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t }, selection: { anchor: a, head: b } }); tell.format(name); return v.state.doc.toString(); };
const ok = (what, got, want) => out.push((got === want ? "ok   " : "FAIL ") + what + (got === want ? "" : ` (got ${got})`));
ok("Emphasis", run("He ran fast.", 3, 6, "emphasis"), "He *ran* fast.");
ok("Strong", run("He ran fast.", 3, 6, "strong"), "He **ran** fast.");
ok("Strong again takes it off", (tell.format("strong"), v.state.doc.toString()), "He ran fast.");
ok("Underline", run("He ran fast.", 3, 6, "underline"), "He <u>ran</u> fast.");
ok("Strike", run("He ran fast.", 3, 6, "strike"), "He ~~ran~~ fast.");
ok("Hyperlink", run("He ran fast.", 3, 6, "link"), "He [ran]() fast.");
ok("Clear Format", run("He ***ran*** fast.", 6, 9, "clear"), "He ran fast.");
v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: tell.docs.get(tell.current()).savedBody } });
return out.join("\n");
