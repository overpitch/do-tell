#!/usr/bin/env python3
"""Tell's small helper: opens the editor page in your browser and lets it read
and save the chapter files of one book folder.

Usage:  python3 tell.py "<book folder>"  [--port 8790] [--no-browser]

Safety rules it follows:
- It only answers this computer (not the network), and only the Tell page.
- It saves only .md files inside the book folder. It never changes an old
  "Review Patterns.md": Tell copies the word lists from it once and then keeps
  its own.
- It reads .md files in the book folder and the folder above it, nothing else.
- It renames chapter files and moves them to the Trash only inside the book
  folder, when you ask in the Chapter table.
- Tell's own settings (the word lists) live in ~/Library/Application Support/Tell.
- A save is refused if the file on disk has changed since Tell last read it,
  so a newer version written by Typora or Obsidian is never silently replaced.
  The page then asks you what to do.

The Mac app will do these same jobs itself; this helper is for using Tell in a
browser until then (and stays useful for testing).
"""
import argparse, hashlib, http.server, json, os, re, sys, threading, time, webbrowser
from urllib.parse import urlparse

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")


def digest(data: bytes) -> str:
    return hashlib.sha1(data).hexdigest()


PREFS = os.path.expanduser("~/Library/Application Support/Tell")


def atomic_write(p, data, mode_from=None):
    tmp = os.path.join(os.path.dirname(p), "." + os.path.basename(p) + ".tell-saving")
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    try:
        os.chmod(tmp, os.stat(mode_from or p).st_mode & 0o7777)
    except FileNotFoundError:
        pass
    os.replace(tmp, p)  # all-or-nothing: the file is never left half written


class Book:
    def __init__(self, folder, prefs=PREFS):
        self.prefs = prefs
        self.folder = os.path.realpath(folder)
        self.parent = os.path.dirname(self.folder)
        self.cache = {}  # path -> (mtime_ns, size, hash)
        self.lock = threading.Lock()
        self.mine = {}   # file -> what Tell itself last wrote there

    def resolve(self, rel, for_write=False):
        """Turn a path relative to the book folder into a real path, or None if not allowed."""
        if not isinstance(rel, str) or not rel.endswith(".md") or "\0" in rel:
            return None
        p = os.path.realpath(os.path.join(self.folder, rel))
        # Reading: the book folder and the folder above it (where an old word lists file may be). Saving: the book folder only.
        root = self.folder if for_write else self.parent
        if not (p == root or p.startswith(root + os.sep)):
            return None
        return p

    def hash_of(self, p):
        try:
            st = os.stat(p)
        except FileNotFoundError:
            return None
        c = self.cache.get(p)
        if c and c[0] == st.st_mtime_ns and c[1] == st.st_size:
            return c[2]
        with open(p, "rb") as f:
            h = digest(f.read())
        self.cache[p] = (st.st_mtime_ns, st.st_size, h)
        return h

    # ---- API ----
    def info(self):
        return {"name": os.path.basename(self.folder), "folder": self.folder}

    def list(self, rel):
        p = os.path.realpath(os.path.join(self.folder, rel or "."))
        if not (p == self.folder or p.startswith(self.folder + os.sep)) or not os.path.isdir(p):
            return {"files": []}
        names = [n[:-3] for n in os.listdir(p) if n.endswith(".md") and not n.startswith(".")]
        return {"files": names}

    def read(self, rel):
        p = self.resolve(rel)
        if not p or not os.path.isfile(p):
            return {"exists": False}
        with open(p, "rb") as f:
            data = f.read()
        return {"exists": True, "text": data.decode("utf-8", errors="replace"), "hash": digest(data)}

    def hashes(self, paths):
        out = {}
        for rel in paths:
            p = self.resolve(rel)
            out[rel] = self.hash_of(p) if p else None
        return {"hashes": out}

    def write(self, rel, text, base):
        p = self.resolve(rel, for_write=True)
        if not p:
            return 403, {"error": "Tell only saves chapter files in the book folder."}
        with self.lock:
            current = self.hash_of(p) if os.path.exists(p) else None
            if current != base:
                return 409, {"error": "changed on disk", "hash": current}
            self.keep_before(p, self.version_key(rel), text.encode("utf-8"))
            atomic_write(p, text.encode("utf-8"))
            self.cache.pop(p, None)
            self.mine[p] = digest(text.encode("utf-8"))
            return 200, {"hash": self.hash_of(p)}

    def chapter_path(self, rel):
        """A chapter file inside the book folder (never the word lists file)."""
        p = self.resolve(rel, for_write=True)
        return p if p and (p.startswith(self.folder + os.sep)) else None

    def rename(self, pairs):
        """Renames files in one go: pairs [[old, new], ...]. All or nothing."""
        if not isinstance(pairs, list) or not pairs:
            return 400, {"error": "nothing to rename"}
        moves = []
        for pr in pairs:
            if not (isinstance(pr, list) and len(pr) == 2):
                return 400, {"error": "bad request"}
            a, b = self.chapter_path(pr[0]), self.chapter_path(pr[1])
            if not a or not b:
                return 403, {"error": "Tell only renames files inside the book folder."}
            moves.append((a, b))
        sources = {a for a, _ in moves}
        with self.lock:
            for a, b in moves:
                if not os.path.isfile(a):
                    return 409, {"error": f"“{os.path.basename(a)}” isn't there any more"}
                if os.path.exists(b) and b not in sources:
                    return 409, {"error": f"“{os.path.basename(b)}” already exists"}
            # Two steps through temporary names, so swaps like 04↔05 can't collide.
            done = []
            try:
                for i, (a, _) in enumerate(moves):
                    t = os.path.join(os.path.dirname(a), f".tell-renaming-{i}-{os.path.basename(a)}")
                    os.rename(a, t); done.append((a, t))
                for (a, t), (_, b) in zip(list(done), moves):
                    os.rename(t, b); done[done.index((a, t))] = (a, b)
            except OSError as e:
                for a, cur in reversed(done):
                    try: os.rename(cur, a)
                    except OSError: pass
                return 500, {"error": str(e)}
            self.cache.clear()
            self.rename_versions(moves)
            return 200, {}

    def trash(self, rel):
        p = self.chapter_path(rel)
        if not p or not os.path.isfile(p):
            return 404, {"error": "not found"}
        bin_ = os.path.expanduser("~/.Trash")
        name = os.path.basename(p)
        dest = os.path.join(bin_, name)
        if os.path.exists(dest):
            stem, ext = os.path.splitext(name)
            dest = os.path.join(bin_, f"{stem} {time.strftime('%H.%M.%S')}{ext}")
        os.rename(p, dest)
        self.cache.pop(p, None)
        return 200, {}

    def pref_path(self, name):
        return os.path.join(self.prefs, name + ".json") if isinstance(name, str) and re.fullmatch(r"[a-z-]{1,40}", name) else None

    def pref_read(self, name):
        p = self.pref_path(name)
        if not p or not os.path.isfile(p):
            return {"exists": False}
        with open(p, encoding="utf-8") as f:
            return {"exists": True, "text": f.read()}

    def pref_write(self, name, text):
        p = self.pref_path(name)
        if not p or not isinstance(text, str):
            return 400, {"error": "bad request"}
        os.makedirs(self.prefs, exist_ok=True)
        if name == "prep":
            self.keep_before(p, "pref:prep", text.encode("utf-8"))
        atomic_write(p, text.encode("utf-8"))
        self.mine[p] = digest(text.encode("utf-8"))
        return 200, {}

    # ---- earlier versions: the same rules and the same places as in the Mac app (main.swift) ----
    def version_key(self, rel):
        if rel == "pref:prep":
            return rel
        p = self.resolve(rel, for_write=True)
        return os.path.relpath(p, self.folder) if p else None

    def version_dir(self, key):
        top = os.path.join(self.prefs, "versions")
        if key == "pref:prep":
            return os.path.join(top, "prep")
        return os.path.join(top, os.path.basename(self.folder) + " " + digest(self.folder.encode("utf-8"))[:8], key.replace(os.sep, ":" if os.name != "nt" else "~"))

    def versions(self, key):
        d = self.version_dir(key)
        return sorted(int(n[:-3]) for n in (os.listdir(d) if os.path.isdir(d) else []) if re.fullmatch(r"\d+\.md", n))

    def keep_version(self, data, key, at):
        d, had = self.version_dir(key), self.versions(key)
        path = lambda i: os.path.join(d, f"{i}.md")
        if not data:
            return
        if had:
            with open(path(had[-1]), "rb") as f:
                if f.read() == data:
                    return
        i = int(at * 1000)
        while i in had:
            i += 1
        try:
            os.makedirs(d, exist_ok=True)
            atomic_write(path(i), data)
        except OSError as e:
            print("Couldn't keep an earlier version:", e)
            return
        # Older than two weeks: only the last of each day stays.
        old = [i for i in had if i / 1000 < time.time() - 14 * 86400]
        for a, b in zip(old, old[1:]):
            if time.localtime(a / 1000)[:3] == time.localtime(b / 1000)[:3]:
                os.remove(path(a))

    def keep_before(self, p, key, new):
        if not os.path.isfile(p):
            return
        with open(p, "rb") as f:
            now = f.read()
        saved, had = os.stat(p).st_mtime, self.versions(key)
        if now != new and (digest(now) != self.mine.get(p) or not had or saved - had[-1] / 1000 > 600 or len(now) - len(new) > 300):
            self.keep_version(now, key, saved)

    def rename_versions(self, moves):
        on = []
        for n, (a, b) in enumerate(moves):
            old = self.version_dir(os.path.relpath(a, self.folder))
            if os.path.isdir(old):
                tmp = os.path.join(os.path.dirname(old), f".renaming-{n}")
                os.rename(old, tmp)
                on.append((tmp, self.version_dir(os.path.relpath(b, self.folder))))
        for tmp, to in on:
            os.makedirs(to, exist_ok=True)
            for f in os.listdir(tmp):
                os.replace(os.path.join(tmp, f), os.path.join(to, f))
            os.rmdir(tmp)

    def version_api(self, what, req):
        key = self.version_key(req.get("path"))
        if what == "versions":
            return 200, {"list": [{"id": str(i), "time": i} for i in self.versions(key)] if key else []}
        if what == "versionRead":
            p = os.path.join(self.version_dir(key), f"{req.get('id')}.md") if key and re.fullmatch(r"\d+", str(req.get("id"))) else None
            if not p or not os.path.isfile(p):
                return 200, {"exists": False}
            with open(p, "rb") as f:
                return 200, {"exists": True, "text": f.read().decode("utf-8", errors="replace")}
        if not key or not isinstance(req.get("text"), str):
            return 400, {"error": "bad request"}
        with self.lock:
            self.keep_version(req["text"].encode("utf-8"), key, time.time())
        return 200, {}


TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm"}


def make_handler(book, port):
    allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def send(self, code, body, ctype="application/json"):
            if isinstance(body, (dict, list)):
                body = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype if ctype.endswith("wasm") else ctype + "; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def guard(self):
            # Refuse requests from other web pages and from other machines.
            if self.headers.get("Host") not in allowed_hosts:
                self.send(403, {"error": "wrong host"}); return False
            if self.path.startswith("/api/") and self.headers.get("X-Tell") != "1":
                self.send(403, {"error": "not from Tell"}); return False
            return True

        def do_GET(self):
            if not self.guard():
                return
            path = urlparse(self.path).path
            if path == "/api/info":
                return self.send(200, book.info())
            if path == "/":
                path = "/index.html"
            f = os.path.realpath(os.path.join(WEB, path.lstrip("/")))
            if not f.startswith(WEB + os.sep) or not os.path.isfile(f):
                return self.send(404, {"error": "not found"})
            with open(f, "rb") as fh:
                self.send(200, fh.read(), TYPES.get(os.path.splitext(f)[1], "application/octet-stream"))

        def do_POST(self):
            if not self.guard():
                return
            try:
                n = int(self.headers.get("Content-Length", 0))
                req = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self.send(400, {"error": "bad request"})
            path = urlparse(self.path).path
            if path == "/api/list":
                return self.send(200, book.list(req.get("path", "")))
            if path == "/api/read":
                return self.send(200, book.read(req.get("path")))
            if path == "/api/hashes":
                return self.send(200, book.hashes(req.get("paths", [])))
            if path == "/api/write":
                code, body = book.write(req.get("path"), req.get("text", ""), req.get("base"))
                return self.send(code, body)
            if path == "/api/rename":
                return self.send(*book.rename(req.get("pairs")))
            if path == "/api/trash":
                return self.send(*book.trash(req.get("path")))
            if path == "/api/prefRead":
                return self.send(200, book.pref_read(req.get("name")))
            if path == "/api/prefWrite":
                return self.send(*book.pref_write(req.get("name"), req.get("text")))
            if path in ("/api/keep", "/api/versions", "/api/versionRead"):
                return self.send(*book.version_api(path[5:], req))
            self.send(404, {"error": "not found"})

    return H


def main():
    ap = argparse.ArgumentParser(description="Open a folder of markdown chapters in Tell.")
    ap.add_argument("folder")
    ap.add_argument("--port", type=int, default=8790)
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--prefs", default=PREFS, help="where Tell keeps its settings (for testing)")
    a = ap.parse_args()
    if not os.path.isdir(a.folder):
        sys.exit("Not a folder: " + a.folder)
    book = Book(a.folder, a.prefs)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), make_handler(book, a.port))
    url = f"http://localhost:{a.port}/"
    print(f"Tell is open at {url} for “{book.info()['name']}”. Leave this window open; press Ctrl-C to stop.")
    if not a.no_browser:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
