// Pasting a list copied from a web page or a chat. Browsers leave a real list's own numbers and bullets out of the
// plain text they copy, so "1. Mend the gate" arrives as just "Mend the gate" and can't be told from ordinary
// writing. The page's own version of what was copied still says what's a list, so the numbers are put back from it.

const BLOCK = /^(?:P|DIV|H[1-6]|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|MAIN|TABLE|TR|HR|DL|DT|DD|FIGURE)$/;
const SKIP = /^(?:SCRIPT|STYLE|TEMPLATE|TITLE|BUTTON|NOSCRIPT)$/;

// Copied HTML as plain text, one line to a paragraph, with every list item's number or bullet in front of it.
// Returns null when there's no list in it (the ordinary plain text is then as good or better).
export function listText(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  if (!doc.querySelector("li")) return null;
  const lines = [];
  let cur = "", mark = "", indent = "";
  const flush = () => {
    const t = cur.replace(/\s+/g, " ").trim();
    cur = "";
    if (!t) return;
    lines.push((mark || indent) + t);
    mark = "";
  };
  const walk = (node, pre) => {
    if (node.nodeType === 3) {
      if (!pre) { cur += node.data; return; }
      node.data.split("\n").forEach((s, i) => { if (i) flush(); cur += s; });
      return;
    }
    if (node.nodeType !== 1 || SKIP.test(node.tagName)) return;
    const tag = node.tagName;
    if (tag === "BR") return flush();
    if (tag === "INPUT") { if (node.type === "checkbox") cur += node.hasAttribute("checked") ? "[x] " : "[ ] "; return; }
    if (tag === "OL" || tag === "UL") {
      flush();
      let n = node.hasAttribute("start") ? parseInt(node.getAttribute("start"), 10) || 0 : 1;
      const outer = indent;
      mark = "";
      for (const c of node.childNodes) {
        if (c.nodeType !== 1 || c.tagName !== "LI") { indent = outer; walk(c, false); flush(); continue; }
        if (tag === "OL" && c.hasAttribute("value")) n = parseInt(c.getAttribute("value"), 10) || n;
        mark = outer + (tag === "OL" ? `${n++}. ` : "- ");
        indent = outer + "   ";
        c.childNodes.forEach(k => walk(k, false));
        flush();
      }
      indent = outer; mark = "";
      return;
    }
    const block = BLOCK.test(tag) || tag === "LI";
    if (block) flush();
    node.childNodes.forEach(k => walk(k, pre || tag === "PRE"));
    if (block) flush(); else if (tag === "TD" || tag === "TH") cur += " ";
  };
  walk(doc.body, false);
  flush();
  return lines.join("\n");
}

// Makes a text box keep the numbers and bullets of a list pasted into it.
export function keepListMarks(box) {
  box.addEventListener("paste", e => {
    const t = e.clipboardData && listText(e.clipboardData.getData("text/html"));
    if (!t) return;
    e.preventDefault();
    if (!document.execCommand("insertText", false, t)) box.setRangeText(t, box.selectionStart, box.selectionEnd, "end");
  });
}
