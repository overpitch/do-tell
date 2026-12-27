// File ▸ Earlier Versions…: a window with the times Do Tell kept a version of a file, the text of the one you pick, and a
// button to bring it back. The versions are kept with Do Tell's settings, never in the book's folder (main.swift, tell.py).

import { api } from "./api.js";
import { notIn } from "./clash.js";

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const clock = t => t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
function dayOf(t) {
  const start = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), ago = Math.round((start(new Date()) - start(t)) / 864e5);
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : t.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", ...(ago > 300 ? { year: "numeric" } : {}) });
}

// files: [{ label, path }], the first one shown to begin with. now(path) resolves to a file's text as it is at this moment.
// Resolves to { path, text, label } for the version to bring back, or null.
export function showVersions({ files, now }) {
  return new Promise(resolve => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `<div class="modal versions" role="dialog" aria-modal="true" aria-label="Earlier Versions">
      <h4>Earlier Versions</h4>
      <select aria-label="Which file">${files.map((f, i) => `<option value="${i}">${esc(f.label)}</option>`).join("")}</select>
      <div class="both"><div class="times" role="listbox" aria-label="When"></div><div class="text" tabindex="0"></div></div>
      <p class="mut key"></p>
      <div class="modal-btns"><button data-act="close">Close</button><button class="primary" data-act="back" disabled>Bring Back This Version</button></div></div>`;
    document.body.appendChild(wrap);
    const $ = q => wrap.querySelector(q), back = $("[data-act=back]");
    let file = files[0], list = [], picked = null, turn = 0;
    const done = r => { wrap.remove(); document.removeEventListener("keydown", keys, true); resolve(r); };
    async function open(i) {
      const mine = ++turn;
      file = files[i]; picked = null; back.disabled = true;
      const r = await api.versions(file.path);
      if (mine !== turn) return;
      list = (r.list || []).map(v => ({ ...v, at: new Date(v.time) })).sort((a, b) => b.at - a.at);
      let day = "";
      $(".times").innerHTML = list.map((v, n) => {
        const d = dayOf(v.at), head = d === day ? "" : `<h5>${esc(d)}</h5>`;
        day = d;
        return head + `<button role="option" aria-selected="false" data-n="${n}">${esc(clock(v.at))}</button>`;
      }).join("");
      $(".text").innerHTML = ""; $(".key").textContent = "";
      if (list.length) pick(0);
      else $(".text").innerHTML = `<p class="mut">No earlier versions yet. Do Tell starts keeping them with your next change to this file.</p>`;
    }
    async function pick(n) {
      const mine = ++turn, v = list[n], path = file.path;
      const [r, current] = await Promise.all([api.versionRead(path, v.id), now(path)]);
      if (mine !== turn) return;
      if (!r.exists) { $(".text").innerHTML = `<p class="mut">Do Tell couldn't read this version.</p>`; return; }
      wrap.querySelectorAll("[data-n]").forEach(b => b.setAttribute("aria-selected", +b.dataset.n === n ? "true" : "false"));
      const gone = notIn(r.text, current);
      let marked = 0;
      $(".text").innerHTML = r.text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, "").split(/\r?\n/).filter(l => l.trim() && l.trim() !== "&nbsp;")
        .map(l => { const g = gone(l); if (g) marked++; return `<p${g ? ' class="gone"' : ""}>${esc(l)}</p>`; }).join("");
      const first = $(".text .gone");
      $(".text").scrollTop = 0;
      if (first) $(".text").scrollTop = Math.max(0, first.offsetTop - $(".text").offsetTop - 40);
      $(".key").textContent = marked ? "Colored paragraphs aren't in the text now, or read differently there." : "Every paragraph of this version is still in the text now.";
      picked = { path, text: r.text, label: `${dayOf(v.at) === "Today" ? "" : dayOf(v.at) + ", "}${clock(v.at)}` };
      back.disabled = false;
    }
    const keys = e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return done(null); }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && $(".times").contains(document.activeElement)) {
        e.preventDefault();
        const b = [...wrap.querySelectorAll("[data-n]")], to = b[b.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1)];
        if (to) { to.focus(); pick(+to.dataset.n); }
      }
    };
    document.addEventListener("keydown", keys, true);
    $("select").addEventListener("change", e => open(+e.target.value));
    wrap.addEventListener("click", e => {
      const v = e.target.closest("[data-n]");
      if (v) return pick(+v.dataset.n);
      if (e.target === wrap || e.target.closest("[data-act=close]")) return done(null);
      if (e.target.closest("[data-act=back]") && picked) done(picked);
    });
    $("select").focus();
    open(0);
  });
}
