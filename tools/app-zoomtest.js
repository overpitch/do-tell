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
out.push("box shown: " + document.getElementById("zoombox").classList.contains("on"));
await sleep(3000); out.push("box faded: " + !document.getElementById("zoombox").classList.contains("on"));
return out.join("\n");
