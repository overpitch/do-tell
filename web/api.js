// How the page talks to whatever reads and writes the files: the Python
// helper (tell.py) in a browser, or the Mac app later. Both answer the same
// five questions, so the rest of the page doesn't care which one it has.

async function call(name, body) {
  const r = await fetch("/api/" + name, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Tell": "1", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, ...data };
}

export const api = {
  info: () => call("info"),
  list: path => call("list", { path }),
  read: path => call("read", { path }),
  hashes: paths => call("hashes", { paths }),
  // Resolves to {status: 200, hash} or {status: 409, hash} when the file changed on disk.
  write: (path, text, base) => call("write", { path, text, base }),
};
