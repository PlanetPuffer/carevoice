// Serves the GitHub Pages build the way Pages does: under /carevoice/, with 404.html for unknown paths.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../apps/web/dist-pages", import.meta.url));
const BASE = "/carevoice/";
const PORT = Number(process.env.PAGES_PORT ?? 4173);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
};

function send(res, status, file) {
  res.writeHead(status, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (path === "/carevoice") {
    res.writeHead(301, { Location: BASE }).end();
    return;
  }
  if (path.startsWith(BASE)) {
    let file = join(ROOT, normalize(path.slice(BASE.length)));
    if (file.startsWith(ROOT) && existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (file.startsWith(ROOT) && existsSync(file)) return send(res, 200, file);
  }
  send(res, 404, join(ROOT, "404.html"));
}).listen(PORT, () => console.log(`Serving the Pages build at http://localhost:${PORT}${BASE}`));
