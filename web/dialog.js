// Small in-page dialogs and pop-up menus, drawn the same way in the Mac app and in a browser.

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// showDialog({title, text, list: [html], input: {value, placeholder}, area: {value, label}, check: {label, checked},
//             fields: [{name, label, value, rows, hint}], buttons: [{label, value, kind: "primary" | "danger"}]})
// area is a box for several lines, where Return starts a new line.
// fields are labeled boxes; one with rows takes several lines. cancel: another word for the Cancel button.
// Resolves to {button, input, area, check, fields: {name: text}}; button is null if cancelled (Esc or Cancel).
export function showDialog(o) {
  return new Promise(resolve => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    const buttons = o.buttons || [{ label: "OK", value: "ok", kind: "primary" }];
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
      <h4>${esc(o.title)}</h4>${o.text ? `<p>${esc(o.text)}</p>` : ""}
      ${o.list ? `<ul>${o.list.map(l => `<li>${l}</li>`).join("")}</ul>` : ""}
      ${o.input ? `<input class="modal-input" value="${esc(o.input.value || "")}" placeholder="${esc(o.input.placeholder || "")}">` : ""}
      ${o.area ? `<textarea class="modal-area" rows="12" spellcheck="false" aria-label="${esc(o.area.label)}">${esc(o.area.value)}</textarea>` : ""}
      ${(o.fields || []).map((f, i) => `<label class="modal-field"><b>${esc(f.label)}</b>${f.hint ? `<small>${esc(f.hint)}</small>` : ""}${f.rows
        ? `<textarea class="modal-area" data-f="${i}" rows="${f.rows}" spellcheck="false">${esc(f.value || "")}</textarea>`
        : `<input type="text" class="modal-input" data-f="${i}" spellcheck="false" value="${esc(f.value || "")}">`}</label>`).join("")}
      ${o.check ? `<label class="modal-check"><input type="checkbox"${o.check.checked ? " checked" : ""}> <span>${esc(o.check.label)}</span></label>` : ""}
      <div class="modal-btns"><button data-v="">${esc(o.cancel || "Cancel")}</button>${buttons.map((b, i) => `<button data-i="${i}" class="${b.kind || ""}">${esc(b.label)}</button>`).join("")}</div></div>`;
    document.body.appendChild(wrap);
    const input = o.input && wrap.querySelector(".modal-input"), area = o.area && wrap.querySelector(".modal-area"), check = wrap.querySelector(".modal-check input");
    const done = b => {
      wrap.remove();
      document.removeEventListener("keydown", key, true);
      resolve({ button: b ? b.value : null, input: input ? input.value.trim() : null, area: area ? area.value : null, check: check ? check.checked : null,
        fields: Object.fromEntries([...wrap.querySelectorAll("[data-f]")].map(el => [o.fields[+el.dataset.f].name, el.value])) });
    };
    const main = buttons.find(b => b.kind === "primary") || buttons[buttons.length - 1];
    const key = e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(null); }
      if (e.key === "Enter" && main.kind !== "danger" && e.target.tagName !== "TEXTAREA") { e.preventDefault(); e.stopPropagation(); done(main); }
    };
    document.addEventListener("keydown", key, true);
    wrap.addEventListener("click", e => {
      const btn = e.target.closest(".modal-btns button");
      if (btn) done(btn.dataset.i == null ? null : buttons[+btn.dataset.i]);
      else if (e.target === wrap) done(null);
    });
    (input || area || wrap.querySelector("[data-f]") || wrap.querySelector(".modal-btns ." + (main.kind || "x")) || wrap.querySelector(".modal-btns button:last-child")).focus();
    if (input) input.select();
  });
}

// About: the app's picture, its name and its version (once), at a size that's easy to read without being loud.
// Drawn by the page, so it is the same on every computer. Close, Return, Esc or a click outside closes it.
// o.zoom is how far the page is zoomed (1.25 = 125%); the window is shrunk by as much, so it never grows with the text.
let aboutOpen = null;
export function showAbout(o) {
  if (aboutOpen) aboutOpen();
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `<div class="modal about" role="dialog" aria-modal="true" aria-label="About ${esc(o.name)}">
    ${o.icon ? `<img src="${esc(o.icon)}" alt="">` : ""}
    <h4>${esc(o.name)}</h4>${o.version ? `<p class="version">Version ${esc(o.version)}</p>` : ""}
    ${o.text ? `<p>${esc(o.text)}</p>` : ""}
    <div class="modal-btns"><button class="primary">Close</button></div></div>`;
  if (o.zoom > 0) wrap.querySelector(".about").style.setProperty("--k", String(1 / o.zoom));
  const img = wrap.querySelector("img");
  if (img) img.addEventListener("error", () => img.remove());   // no picture is better than a broken one
  document.body.appendChild(wrap);
  const key = e => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); close(); } };
  const close = () => { wrap.remove(); document.removeEventListener("keydown", key, true); aboutOpen = null; };
  aboutOpen = close;
  document.addEventListener("keydown", key, true);
  wrap.addEventListener("click", e => { if (e.target === wrap || e.target.closest("button")) close(); });
  wrap.querySelector("button").focus();
}

// A pop-up menu: items [{label, key, run, disabled}], {note} for a line of explanation, or "-" for a line. It opens under an element,
// or at a point {x, y} (a right-click). Drawn by the page, so it is the same menu in every shell.
let openMenu = null;
export function popMenu(anchor, items) {
  closeMenu();
  const m = document.createElement("div");
  m.className = "pop";
  m.setAttribute("role", "menu");
  m.innerHTML = items.map((it, i) => it === "-" ? "<hr>" : it.note ? `<p>${esc(it.note)}</p>` :
    `<div data-i="${i}" role="menuitem" class="${it.disabled ? "off" : ""}">${esc(it.label)}${it.key ? `<span class="k">${esc(it.key)}</span>` : ""}</div>`).join("");
  document.body.appendChild(m);
  const point = !(anchor instanceof Element);
  const r = point ? { left: anchor.x, right: anchor.x, bottom: anchor.y } : anchor.getBoundingClientRect();
  const left = point ? r.left : r.right - m.offsetWidth;
  m.style.top = Math.max(8, Math.min(r.bottom + (point ? 0 : 4), innerHeight - m.offsetHeight - 8)) + "px";
  m.style.left = Math.max(8, Math.min(left, innerWidth - m.offsetWidth - 8)) + "px";
  m.addEventListener("click", e => {
    const d = e.target.closest("[data-i]");
    if (!d || d.classList.contains("off")) return;
    closeMenu();
    items[+d.dataset.i].run();
  });
  m.addEventListener("contextmenu", e => e.preventDefault());
  openMenu = m;
  setTimeout(() => document.addEventListener("pointerdown", outside, true));
}
function outside(e) { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }
export function closeMenu() {
  if (openMenu) openMenu.remove();
  openMenu = null;
  document.removeEventListener("pointerdown", outside, true);
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && openMenu) { e.preventDefault(); closeMenu(); } });
