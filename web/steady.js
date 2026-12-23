// Keeps an accidental press from selecting half a chapter. A trackpad set to drag with three fingers (or to tap to
// click) can press the button while you only mean to scroll. The editor would then select everything from where the
// press began to wherever the page ended up. So, while the button is down in any of the text editors:
// - a wobble of a pixel or two is still a click, not a drag;
// - scrolling the page lets go of the press. Whatever was selected by then stays as it was.
// Dragging to select, dragging past the edge of the page and Shift-click all work as usual.

const WOBBLE = 3;    // pixels the pointer must move before a press becomes a drag
const SCROLL = 30;   // pixels of scrolling that end the press (less is a finger shifting on the mouse)

export function steadyMouse(win = window) {
  let press = null;   // {x, y, moved, scrolled, over} while the button is down in an editor
  const on = (type, f) => win.addEventListener(type, f, { capture: true, passive: true });
  on("mousedown", e => {
    press = e.button === 0 && e.target.closest?.(".cm-content") ? { x: e.clientX, y: e.clientY, moved: false, scrolled: 0, over: false } : null;
  });
  on("mouseup", () => { press = null; });
  on("mousemove", e => {
    if (!press || !e.buttons) return;
    if (Math.max(Math.abs(e.clientX - press.x), Math.abs(e.clientY - press.y)) >= WOBBLE) press.moved = true;
    if (press.over || !press.moved) e.stopPropagation();   // the editor never hears of it
  });
  on("wheel", e => {
    if (!press || press.over) return;
    press.scrolled += e.deltaY;
    if (Math.abs(press.scrolled) < SCROLL) return;
    const p = press;
    win.document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y }));
    press = p;   // the real button is still down: go on ignoring its moves until it comes up
    p.over = true;
  });
}
