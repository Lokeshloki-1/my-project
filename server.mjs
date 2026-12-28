// The portfolio's backend on your own computer or tablet. Needs Node.js 18 or newer, nothing else.
//   1. put  GEMINI_API_KEY=your-key  in a file named .env next to this file
//   2. run  node server.mjs   and open the link it shows
// It runs the same code as Netlify (netlify/functions). Only this device can open it.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = fs.existsSync(path.join(here, "portfolio", "index.html")) ? path.join(here, "portfolio") : here;

// the key: from .env (some apps save it as .env.txt), read afresh so a new key works without a restart
function readKey() {
  for (const name of [".env", ".env.txt"]) {
    try {
      const m = /^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(.*)$/m.exec(fs.readFileSync(path.join(here, name), "utf8").replace(/^\uFEFF/, ""));
      const k = m && m[1].trim().replace(/^["'“”]+|["'“”]+$/g, "");
      if (k) return k;
    } catch {}
  }
  return process.env.GEMINI_API_KEY || "";
}
globalThis.Netlify = { env: { get: (n) => (n === "GEMINI_API_KEY" ? readKey() : process.env[n]) } };

const api = {
  "/api/ask": (await import("./netlify/functions/ask.mjs")).default,
  "/api/voice": (await import("./netlify/functions/voice.mjs")).default,
};
const { checkKey, hasKey } = await import("./netlify/lib/gemini.mjs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".wasm": "application/wasm", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".bin": "application/octet-stream" };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (api[url.pathname]) {
      const body = [];
      for await (const c of req) body.push(c);
      const r = await api[url.pathname](new Request(url, { method: req.method, headers: req.headers, body: body.length ? Buffer.concat(body) : undefined }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    // only the website's own files, never .env or the backend
    const name = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    const file = path.join(site, name), type = TYPES[path.extname(name)];
    if (!type || !/^((robot|hands|lusy|voice)\/)?[\w-][\w.-]*$/.test(name) || !fs.existsSync(file)) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "content-type": type, "cache-control": "no-cache" });
    res.end(fs.readFileSync(file));
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); }
});

let port = +process.env.PORT || 3000;
server.on("error", (e) => {
  if (e.code === "EADDRINUSE" && port < 3010) return server.listen(++port, "127.0.0.1");
  console.error(e.message); process.exit(1);
});
server.on("listening", async () => {
  console.log(`\n  Open this in Chrome:  http://localhost:${port}\n`);
  if (!hasKey()) return console.log("  KEY: not found. Make a file named .env next to server.mjs with:  GEMINI_API_KEY=your-key\n");
  const r = await checkKey();
  console.log(r.status === 200 ? "  KEY: works. Tap the face and talk.\n" : r.status === 504 ? "  KEY: found, but Gemini can't be reached. Check the internet.\n" : `  KEY: Gemini did not accept it (${r.message || r.status})\n`);
});
server.listen(port, "127.0.0.1");
