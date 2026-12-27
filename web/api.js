// How the page talks to whatever reads and writes the files: the Mac app when
// it runs inside Tell.app, or the Python helper (tell.py) in a browser. Both
// answer the same questions, so the rest of the page doesn't care which.

const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.tell;

async function call(name, body) {
  if (native) return native.postMessage({ name, body: body || {} });
  if (name.startsWith("spell")) return { status: 404 };
  const r = await fetch("/api/" + name, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Tell": "1", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, ...data };
}

// In a browser: the browser's own file picker.
function pickFile() {
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: ".md,.txt,text/plain,text/markdown" });
    input.addEventListener("change", async () => {
      const f = input.files[0];
      resolve(f ? { status: 200, text: await f.text(), name: f.name } : { status: 204 });
    });
    input.addEventListener("cancel", () => resolve({ status: 204 }));
    input.click();
  });
}

const last = {};

export const api = {
  native: !!native,
  // Mac app only: spelling.
  spell: lines => call("spell", { lines }),
  // base: the word as the book's dictionary would keep it (without 's).
  spellMenu: (word, base, x, y) => call("spellMenu", { word, base, x, y }),
  spellingOn: () => call("spellingOn"),
  info: () => call("info"),
  list: path => call("list", { path }),
  read: path => call("read", { path }),
  hashes: paths => call("hashes", { paths }),
  // Resolves to {status: 200, hash} or {status: 409, hash} when the file changed on disk.
  write: (path, text, base) => call("write", { path, text, base }),
  // Renames files in one step, all or nothing: pairs [[old, new], ...] of .md paths.
  rename: pairs => call("rename", { pairs }),
  // Moves a file to the Mac Trash.
  trash: path => call("trash", { path }),
  // Tell's own settings, kept outside any book (name: letters and dashes).
  prefRead: name => call("prefRead", { name }),
  prefWrite: (name, text) => call("prefWrite", { name, text }),
  // Mac app only: asks where to save a copy of some text (Export…).
  exportText: (name, text) => call("exportText", { name, text }),
  // Mac app only: shows the Mac's print window for a manuscript (manuscript.js). {parts, header, font, title}
  print: job => call("print", job),
  // Asks which file to read in (Import…): resolves to {status: 200, text, name}, or status 204 if cancelled.
  importText: () => native ? call("importText", {}) : pickFile(),
  // Earlier versions, kept with Do Tell's settings, outside the book's folder. Saving keeps them by itself (main.swift);
  // keep() is for a text that's about to be replaced by another app's. path: a .md file in the book, or "pref:prep".
  keep: (path, text) => (text ? call("keep", { path, text }).catch(() => {}) : Promise.resolve()),
  versions: path => call("versions", { path }),
  versionRead: (path, id) => call("versionRead", { path, id }),
  // Tells the Mac app about unsaved edits, and ones that can't be saved (a dot in the window's close button). Ignored in a browser.
  notify: (what, value) => {
    if (!native || ((what === "unsaved" || what === "stuck") && last[what] === value)) return;
    last[what] = value;
    native.postMessage({ name: "notify", body: { what, value } }).catch(() => {});
  },
};
