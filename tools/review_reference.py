"""Build the pattern review page: the manuscript with worrisome patterns colored.

Usage: python3 review.py "<vault>/100_Manuscript/The Falconer's Wife" "<output .html>" [chapter name ...]

- Chapter order comes from the `scenes:` list in Index.md, read fresh each run.
- The patterns come from "Review Patterns.md" in the folder above this script.
- Chapter files are only read, never changed.
- With chapter names after the output path, only those chapters are shown.
"""
import os, re, sys, html, json, datetime

V, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
HERE = os.path.dirname(os.path.abspath(__file__))
PATTERNS = os.path.join(os.path.dirname(HERE), "Review Patterns.md")

# ---------- patterns file ----------
# "## Name | color" starts a group. Under it, words or phrases separated by
# commas or new lines. A trailing * matches any ending (gaz* = gaze, gazed, gazing).
# A line starting "regex:" is a raw regular expression. Lines starting ">" are comments.
groups = []
for line in open(PATTERNS, encoding="utf-8").read().splitlines():
    line = line.strip()
    m = re.match(r"^##\s+(.+?)\s*\|\s*(\S+)\s*$", line)
    if m:
        groups.append({"name": m.group(1), "color": m.group(2), "parts": []})
    elif not groups or not line or line.startswith((">", "#")):
        continue
    elif line.lower().startswith("regex:"):
        groups[-1]["parts"].append(line[6:].strip())
    else:
        for w in [w.strip() for w in line.lstrip("-").split(",") if w.strip()]:
            w = re.escape(w).replace(r"\*", r"\w*").replace(r"\ ", r"\s+")
            groups[-1]["parts"].append(r"\b" + w + r"\b")
for i, g in enumerate(groups):
    g["cls"] = "g%d" % i
    g["re"] = re.compile("|".join(g["parts"]), re.I) if g["parts"] else None

# ---------- chapters ----------
idx = open(os.path.join(V, "Index.md"), encoding="utf-8").read()
block = re.search(r"\n\s*scenes:\n((?:[ \t]+- .*\n)+)", idx).group(1)
names = [re.match(r"^[ \t]+- (.+?)\s*$", l).group(1) for l in block.splitlines()]
names = [n for n in names if not n.startswith("00_")]
if ONLY:
    missing = [n for n in ONLY if n not in names]
    if missing:
        sys.exit("Not in Index.md: " + ", ".join(missing))
    names = [n for n in names if n in ONLY]

def load(name):
    t = open(os.path.join(V, name + ".md"), encoding="utf-8").read()
    t = re.sub(r"^---\n.*?\n---\n", "", t, flags=re.S)
    t = re.sub(r"\[NOTES\].*", "", t, flags=re.S)
    t = re.sub(r"\[\[([^\]|]*\|)?([^\]]*)\]\]", r"\2", t)
    return [p.strip() for p in t.split("\n") if p.strip()]

DIALOG = re.compile(r'[“"][^“”"]*(?:[”"]|$)')
ITALIC = re.compile(r"(?<!\*)\*(?!\*)([^*\n]+?)\*(?!\*)")

def syllables(w):
    w = re.sub(r"[^a-z]", "", w.lower())
    if not w:
        return 0
    n = len(re.findall(r"[aeiouy]+", w))
    if w.endswith("e") and not w.endswith(("le", "ee")) and n > 1:
        n -= 1
    return max(1, n)

def render(par, counts):
    """Return HTML for one paragraph; add to counts."""
    if re.fullmatch(r"\*\*[^*]+\*\*", par):          # dateline
        return '<p class="dateline">%s</p>' % html.escape(par.strip("*"))
    n = len(par)
    cls = [set() for _ in range(n)]
    hide = [False] * n
    for m in DIALOG.finditer(par):
        for i in range(m.start(), m.end()):
            cls[i].add("dlg")
    for m in ITALIC.finditer(par):
        hide[m.start()] = hide[m.end() - 1] = True
        for i in range(m.start(1), m.end(1)):
            cls[i].update(("dlg", "ital"))
    for i, c in enumerate(par):                       # leftover bold markers
        if c == "*" and not hide[i]:
            hide[i] = True
    for g in groups:
        if not g["re"]:
            continue
        for m in g["re"].finditer(par):
            if m.end() > m.start():
                counts[g["cls"]] += 1
                for i in range(m.start(), m.end()):
                    cls[i].add(g["cls"])
    out, i = [], 0
    while i < n:
        if hide[i]:
            i += 1
            continue
        j = i
        while j < n and not hide[j] and cls[j] == cls[i]:
            j += 1
        c = sorted(cls[i]) if "dlg" in cls[i] else sorted(cls[i]) + ["nar"]
        out.append('<span class="%s">%s</span>' % (" ".join(c), html.escape(par[i:j])))
        i = j
    return "<p>" + "".join(out) + "</p>"

rows, body = [], []
for name in names:
    pars = load(name)
    counts = {g["cls"]: 0 for g in groups}
    htmlpars = [render(p, counts) for p in pars]
    text = " ".join(p for p in pars if not p.startswith("**"))
    words = re.findall(r"[A-Za-z’']+", text)
    sents = max(1, len(re.findall(r"[.!?]+[”\"’']?(?:\s|$)", text)))
    nw = max(1, len(words))
    grade = 0.39 * nw / sents + 11.8 * sum(syllables(w) for w in words) / nw - 15.59
    rows.append((name, len(words), grade, counts))
    body.append('<h2 id="%s">%s</h2>\n%s' % (html.escape(name), html.escape(name), "\n".join(htmlpars)))

# ---------- page ----------
css = "".join("body.on-%s .%s{background:var(--%s)}\n" % (g["cls"], g["cls"], g["cls"]) for g in groups)
vars_ = "".join("--%s:%s;" % (g["cls"], g["color"]) for g in groups)
toggles = '<label><input type="checkbox" data-c="only-dialog"> Dialog only (fade the narration)</label>\n'
toggles += '<label><input type="checkbox" data-c="on-dlg"> <span class="chip" style="background:var(--dlg)">Dialog and inner monologue</span></label>\n'
for g in groups:
    toggles += '<label><input type="checkbox" data-c="on-%s" checked> <span class="chip" style="background:var(--%s)">%s</span></label>\n' % (
        g["cls"], g["cls"], html.escape(g["name"]))
table = "<table><tr><th>Chapter</th><th>Words</th><th>Reading grade</th>" + "".join(
    "<th>%s</th>" % html.escape(g["name"]) for g in groups) + "</tr>\n"
for name, nw, grade, counts in rows:
    table += '<tr><td><a href="#%s">%s</a></td><td>%s</td><td>%.1f</td>' % (html.escape(name), html.escape(name), format(nw, ","), grade)
    table += "".join("<td>%d <small>(%.1f)</small></td>" % (counts[g["cls"]], 1000 * counts[g["cls"]] / max(1, nw)) for g in groups)
    table += "</tr>\n"
table += "</table>"

page = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pattern Review</title>
<style>
:root{--bg:#fbfaf7;--fg:#1d1d1f;--mut:#6b6b70;--line:#d9d6cf;--link:#0b57d0;--dlg:#cfe3ff;%(vars)s}
a{color:var(--link)}
body{background:var(--bg);color:var(--fg);font:18px/1.7 Georgia,'Times New Roman',serif;margin:0}
main{max-width:46rem;margin:0 auto;padding:1rem 16px 6rem}
h1{font-size:1.5rem}h2{margin-top:3rem;border-top:1px solid var(--line);padding-top:1rem}
.note,table,.bar{font:14px/1.5 -apple-system,Helvetica,Arial,sans-serif}
.note{color:var(--mut)}
.bar{position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);padding:.5rem 16px;display:flex;flex-wrap:wrap;gap:.3rem 1rem;z-index:2}
.chip{padding:0 .35em;border-radius:3px;color:#1d1d1f}
.scroll{overflow-x:auto}table{border-collapse:collapse;margin:1rem 0}
th,td{border:1px solid var(--line);padding:.25rem .5rem;text-align:right}
th:first-child,td:first-child{text-align:left}small{color:var(--mut)}
p{margin:0 0 .9em}.dateline{font-weight:bold;text-align:center}
.ital{font-style:italic}span{border-radius:2px}
body.on-dlg .dlg{background:var(--dlg);color:#1d1d1f}
%(css)sbody[class*="on-g"] span[class*="g"]:not(.nar):not(.dlg),body span{}
body.only-dialog .nar{opacity:.13}
@media (prefers-color-scheme:dark){:root{--bg:#1c1c1e;--fg:#e8e6e1;--mut:#9a9aa0;--line:#3a3a3e;--link:#8ab4f8}
%(darkfix)s}
</style></head><body class="%(bodycls)s">
<div class="bar">%(toggles)s<label><input type="checkbox" id="auto"> Reload this page every 5 seconds</label></div>
<main>
<h1>Pattern Review</h1>
<p class="note">Built %(when)s from the chapter files. Tick a box to show that color. The lists are in “Review Patterns.md”. In the table, the number in brackets is how many per 1,000 words, so chapters of different lengths can be compared. Reading grade is the Flesch-Kincaid estimate and is approximate.</p>
<div class="scroll">%(table)s</div>
%(body)s
</main>
<script>
// Tick boxes are remembered in this browser, so a reload keeps them.
function get(k){try{return localStorage.getItem('pr-'+k)}catch(e){return null}}
function put(k,v){try{localStorage.setItem('pr-'+k,v)}catch(e){}}
document.querySelectorAll('input[data-c]').forEach(function(b){
  var saved=get(b.dataset.c);
  if(saved!==null){b.checked=saved==='1'}
  document.body.classList.toggle(b.dataset.c,b.checked);
  b.addEventListener('change',function(){
    document.body.classList.toggle(b.dataset.c,b.checked);put(b.dataset.c,b.checked?'1':'0');
  });
});
var auto=document.getElementById('auto');
auto.checked=get('auto')==='1';
auto.addEventListener('change',function(){put('auto',auto.checked?'1':'0')});
setInterval(function(){if(auto.checked){location.reload()}},5000);
</script></body></html>
""" % {
    "vars": vars_, "css": css,
    "darkfix": "".join("body.on-%s .%s{color:#1d1d1f}\n" % (g["cls"], g["cls"]) for g in groups),
    "bodycls": " ".join("on-" + g["cls"] for g in groups),
    "toggles": toggles, "table": table, "body": "\n".join(body),
    "when": datetime.datetime.now().strftime("%Y-%m-%d at %I:%M:%S %p"),
}
page = page.replace('body[class*="on-g"] span[class*="g"]:not(.nar):not(.dlg),body span{}\n', "")
open(OUT, "w", encoding="utf-8").write(page)
for name, nw, grade, counts in rows:
    print(name, nw, "grade %.1f" % grade, {g["name"]: counts[g["cls"]] for g in groups})
