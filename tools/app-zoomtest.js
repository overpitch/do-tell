// Run like app-selftest.js, on a copy only. Checks zoom in, out and reset from the zoom box's buttons.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], pct = () => document.querySelector("#zoombox .pct")?.textContent;
const w0 = document.documentElement.clientWidth;
const send = z => window.webkit.messageHandlers.tell.postMessage({ name: "notify", body: { what: "zoom", value: z } });
send("in"); await sleep(400); out.push("in: " + pct() + ", page narrower: " + (document.documentElement.clientWidth < w0));
send("in"); await sleep(400); out.push("in again: " + pct());
send("out"); send("out"); send("out"); await sleep(400); out.push("out x3: " + pct());
send("reset"); await sleep(400); out.push("reset: " + pct() + ", width back: " + (document.documentElement.clientWidth === w0));
// The keys, through the app's real menus: the usual ones (⌘= ⌘- ⌘0) and Typora's (with Shift).
const press = (key, mods, chars) => window.webkit.messageHandlers.tell.postMessage({ name: "testKey", body: { key, mods, chars } });
const keys = [];
for (const [label, key, mods, chars, want] of [["⌘=", "=", ["cmd"], "=", "110%"], ["⌘-", "-", ["cmd"], "-", "100%"], ["⌘- again", "-", ["cmd"], "-", "90%"], ["⌘0", "0", ["cmd"], "0", "100%"],
    ["⇧⌘=", "=", ["cmd", "shift"], "+", "110%"], ["⇧⌘-", "-", ["cmd", "shift"], "_", "100%"], ["⇧⌘- again", "-", ["cmd", "shift"], "_", "90%"], ["⇧⌘0", "0", ["cmd", "shift"], ")", "100%"]]) {
  const r = await press(key, mods, chars); await sleep(300);
  keys.push(`${pct() === want && r.handled ? "ok" : "FAIL"} ${label} -> ${pct()}${r.handled ? "" : " (not a menu key)"}`);
}
out.push(keys.join("\n"));
out.push("box shown: " + document.getElementById("zoombox").classList.contains("on"));
await sleep(3000); out.push("box faded: " + !document.getElementById("zoombox").classList.contains("on"));
return out.join("\n");
