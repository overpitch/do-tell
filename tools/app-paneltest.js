// Run like app-selftest.js, on a copy only. Checks each panel's title, width and ✕ button in the Mac app.
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50 && !(window.tell && tell.ready()); i++) await sleep(100);
const $ = i => document.getElementById(i), out = [];
const top = () => Math.round($("title").getBoundingClientRect().top);
window.scrollTo(0, 900); await sleep(300);
for (const k of ["table", "lists", "analysis"]) {
  const was = top();
  $("show-" + k).click(); await sleep(400);
  const el = $(k), x = el.querySelector(".close"), r = x.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === x;
  const line = `${el.querySelector("h2").textContent}: shown ${!el.hidden}, ${Math.round(el.offsetWidth)} of ${document.documentElement.clientWidth} wide, text column ${$("editor").offsetWidth}, ✕ reachable ${hit}`;
  x.click(); await sleep(300);
  out.push(`${line}, closed ${el.hidden}, box unticked ${!$("show-" + k).checked}, place kept ${top() === was}`);
}
return out.join("\n");
