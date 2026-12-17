// Run like app-selftest.js, on a copy only. Chooses Do Tell ▸ About Do Tell from the real menu and checks what shows.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const out = [], ok = (name, pass, extra) => out.push((pass ? "ok   " : "FAIL ") + name + (extra ? "  (" + extra + ")" : ""));
// With the page zoomed to 125%, as a reader might have it: the About window must not grow with the text.
const zoomTo = z => window.webkit.messageHandlers.tell.postMessage({ name: "notify", body: { what: "zoom", value: z } });
await zoomTo("in"); await zoomTo("in"); await sleep(400);
const Z = 1.25;
const r = await window.webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["Do Tell", "About Do Tell"] } });
await sleep(500);
const box = document.querySelector(".modal.about");
ok("the menu item opens the About window", r.found && !!box);
if (box) {
  const text = box.innerText, px = el => parseFloat(getComputedStyle(el).fontSize);
  const versions = text.match(/\d{4}\.\d{2}\.\d{2}/g) || [];
  ok("the version shows once", versions.length === 1 && /Version \d{4}\.\d{2}\.\d{2}\n/.test(text) && !text.includes("("), versions.join(" "));
  const sizes = [...box.querySelectorAll("h4, p, button")].map(e => Math.round(px(e) * Z * 10) / 10), wide = Math.round(box.getBoundingClientRect().width * Z);
  const pic = box.querySelector("img"), picSize = pic ? Math.round(pic.getBoundingClientRect().width * Z) : 0;
  ok("on screen: name 20, version 15, button 13, picture 140, window 330 wide, whatever the zoom", sizes.join(", ") === "20, 15, 13" && picSize === 140 && wide === 330, `${sizes.join(", ")}; picture ${picSize}; ${wide} wide`);
  ok("just the name and the version: no tagline, no license line", text.trim().split(/\n+/).join(" | ") === "Do Tell | Version " + versions[0] + " | Close", text.trim().split(/\n+/).join(" | "));
  const img = box.querySelector("img");
  ok("the picture loads", !!img && img.complete && img.naturalWidth > 0, img ? img.naturalWidth + "px" : "none");
  const b = box.getBoundingClientRect();
  ok("it fits in the window", b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, Math.round(b.width) + "x" + Math.round(b.height));
  await window.webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["Do Tell", "About Do Tell"] } }); await sleep(300);
  ok("choosing it again doesn't stack a second one", document.querySelectorAll(".modal.about").length === 1);
  document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sleep(200);
  ok("Esc closes it", !document.querySelector(".modal.about"));
}
await zoomTo("reset"); await sleep(300);
await window.webkit.messageHandlers.tell.postMessage({ name: "testMenu", body: { path: ["Do Tell", "About Do Tell"] } }); await sleep(300);
const plain = document.querySelector(".modal.about");
ok("the same size with no zoom", !!plain && Math.round(plain.getBoundingClientRect().width) === 330 && Math.round(parseFloat(getComputedStyle(plain.querySelector("h4")).fontSize)) === 20, plain ? Math.round(plain.getBoundingClientRect().width) + " wide, name " + getComputedStyle(plain.querySelector("h4")).fontSize : "none");
if (plain) plain.querySelector("button").click();
return out.join("\n");
