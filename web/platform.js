// Words that differ between computers, kept in one place: how a shortcut is written
// (⌘S on a Mac, Ctrl+S on Windows and Linux) and what the Trash and the file browser are called.
// The rest of the page asks here instead of spelling out Mac symbols.

const ua = (typeof navigator !== "undefined" && (navigator.platform || navigator.userAgent)) || "";
export const isMac = /Mac|iPhone|iPad/i.test(ua);
export const isWindows = /Win/i.test(ua);

const NAMES = { up: "↑", down: "↓", left: "←", right: "→" };

// key("mod+S") is "⌘S" on a Mac and "Ctrl+S" elsewhere. Parts: mod, alt, shift, then the key itself.
export function key(combo, mac = isMac) {
  const parts = combo.split("+"), last = parts.pop();
  const has = p => parts.some(x => x.toLowerCase() === p);
  const k = NAMES[last.toLowerCase()] || (last.length === 1 ? last.toUpperCase() : last);
  if (mac) return (has("alt") ? "⌥" : "") + (has("shift") ? "⇧" : "") + (has("mod") ? "⌘" : "") + k;
  return [has("mod") && "Ctrl", has("alt") && "Alt", has("shift") && "Shift", k].filter(Boolean).join("+");
}

// Is the main shortcut key held? ⌘ on a Mac, Ctrl elsewhere.
export const modKey = e => (isMac ? e.metaKey : e.ctrlKey);

export const TRASH = isWindows ? "Recycle Bin" : "Trash";
export const FILES = isMac ? "Finder" : isWindows ? "File Explorer" : "your file manager";
