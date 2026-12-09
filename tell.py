#!/usr/bin/env python3
"""Tell's small helper: opens the editor page in your browser and lets it read
and save the chapter files of one book folder.

Usage:  python3 tell.py "<book folder>"  [--port 8790] [--no-browser]

Safety rules it follows:
- It only answers this computer (not the network), and only the Tell page.
- It saves only .md files inside the book folder, plus the word lists file
  ("Review Patterns.md") when you edit the lists in Tell.
- It reads .md files in the book folder and the folder above it (where the
  word lists may live), nothing else.
- A save is refused if the file on disk has changed since Tell last read it,
  so a newer version written by Typora or Obsidian is never silently replaced.
  The page then asks you what to do.

The Mac app will do these same jobs itself; this helper is for using Tell in a
browser until then (and stays useful for testing).
"""
import argparse, hashlib, http.server, json, os, sys, threading, webbrowser
from urllib.parse import urlparse

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")


def digest(data: bytes) -> str:
    return hashlib.sha1(data).hexdigest()


class Book:
    def __init__(self, folder):
        self.folder = os.path.realpath(folder)
        self.parent = os.path.dirname(self.folder)
        self.cache = {}  # path -> (mtime_ns, size, hash)
        self.lock = threading.Lock()

    def resolve(self, rel, for_write=False):
        """Turn a path relative to the book folder into a real path, or None if not allowed."""
        if not isinstance(rel, str) or not rel.endswith(".md") or "\0" in rel:
            return None
        p = os.path.realpath(os.path.join(self.folder, rel))
        # Saving: chapter files in the book folder, plus the word lists file (which may sit beside the book).
        root = self.parent if (not for_write or os.path.basename(p) == "Review Patterns.md") else self.folder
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
            return 403, {"error": "Tell only saves chapter files in the book folder and the word lists file."}
        with self.lock:
            current = self.hash_of(p) if os.path.exists(p) else None
            if current != base:
                return 409, {"error": "changed on disk", "hash": current}
            data = text.encode("utf-8")
            tmp = os.path.join(os.path.dirname(p), "." + os.path.basename(p) + ".tell-saving")
            with open(tmp, "wb") as f:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
            try:
                os.chmod(tmp, os.stat(p).st_mode & 0o7777)
            except FileNotFoundError:
                pass
            os.replace(tmp, p)  # all-or-nothing: the file is never left half written
            self.cache.pop(p, None)
            return 200, {"hash": self.hash_of(p)}


TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml"}


def make_handler(book, port):
    allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def send(self, code, body, ctype="application/json"):
            if isinstance(body, (dict, list)):
                body = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype + "; charset=utf-8")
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
            self.send(404, {"error": "not found"})

    return H


def main():
    ap = argparse.ArgumentParser(description="Open a folder of markdown chapters in Tell.")
    ap.add_argument("folder")
    ap.add_argument("--port", type=int, default=8790)
    ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args()
    if not os.path.isdir(a.folder):
        sys.exit("Not a folder: " + a.folder)
    book = Book(a.folder)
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
