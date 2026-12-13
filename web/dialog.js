// Small in-page dialogs and pop-up menus, drawn the same way in the Mac app and in a browser.

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// showDialog({title, text, list: [html], input: {value, placeholder}, check: {label, checked},
//             buttons: [{label, value, kind: "primary" | "danger"}]})
// Resolves to {button, input, check}; button is null if cancelled (Esc or Cancel).
export function showDialog(o) {
  return new Promise(resolve => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    const buttons = o.buttons || [{ label: "OK", value: "ok", kind: "primary" }];
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
      <h4>${esc(o.title)}</h4>${o.text ? `<p>${esc(o.text)}</p>` : ""}
      ${o.list ? `<ul>${o.list.map(l => `<li>${l}</li>`).join("")}</ul>` : ""}
      ${o.input ? `<input class="modal-input" value="${esc(o.input.value || "")}" placeholder="${esc(o.input.placeholder || "")}">` : ""}
      ${o.check ? `<label class="modal-check"><input type="checkbox"${o.check.checked ? " checked" : ""}> <span>${esc(o.check.label)}</span></label>` : ""}
      <div class="modal-btns"><button data-v="">Cancel</button>${buttons.map((b, i) => `<button data-i="${i}" class="${b.kind || ""}">${esc(b.label)}</button>`).join("")}</div></div>`;
    document.body.appendChild(wrap);
    const input = wrap.querySelector(".modal-input"), check = wrap.querySelector(".modal-check input");
    const done = b => {
      wrap.remove();
      document.removeEventListener("keydown", key, true);
      resolve({ button: b ? b.value : null, input: input ? input.value.trim() : null, check: check ? check.checked : null });
    };
    const main = buttons.find(b => b.kind === "primary") || buttons[buttons.length - 1];
    const key = e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(null); }
      if (e.key === "Enter" && main.kind !== "danger") { e.preventDefault(); e.stopPropagation(); done(main); }
    };
    document.addEventListener("keydown", key, true);
    wrap.addEventListener("click", e => {
      const btn = e.target.closest(".modal-btns button");
      if (btn) done(btn.dataset.i == null ? null : buttons[+btn.dataset.i]);
      else if (e.target === wrap) done(null);
    });
    (input || wrap.querySelector(".modal-btns ." + (main.kind || "x")) || wrap.querySelector(".modal-btns button:last-child")).focus();
    if (input) input.select();
  });
}

// A pop-up menu under an element: items [{label, key, run, disabled}] or "-" for a line.
let openMenu = null;
export function popMenu(anchor, items) {
  closeMenu();
  const m = document.createElement("div");
  m.className = "pop";
  m.innerHTML = items.map((it, i) => it === "-" ? "<hr>" :
    `<div data-i="${i}" class="${it.disabled ? "off" : ""}">${esc(it.label)}${it.key ? `<span class="k">${esc(it.key)}</span>` : ""}</div>`).join("");
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.top = Math.min(window.scrollY + r.bottom + 4, window.scrollY + innerHeight - m.offsetHeight - 8) + "px";
  m.style.left = Math.max(8, window.scrollX + r.right - m.offsetWidth) + "px";
  m.addEventListener("click", e => {
    const d = e.target.closest("[data-i]");
    if (!d || d.classList.contains("off")) return;
    closeMenu();
    items[+d.dataset.i].run();
  });
  openMenu = m;
  setTimeout(() => document.addEventListener("pointerdown", outside, true));
}
function outside(e) { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }
export function closeMenu() {
  if (openMenu) openMenu.remove();
  openMenu = null;
  document.removeEventListener("pointerdown", outside, true);
}
document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
