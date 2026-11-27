// Local server: serves /public and runs the /api functions the same way Vercel does.
// Run: npm run dev   then open http://localhost:3000
const http = require("http");
const fs = require("fs");
const path = require("path");

// Load .env.local / .env (simple KEY=value lines)
for (const f of [".env.local", ".env"]) {
  const p = path.join(__dirname, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, "public");
const API = path.join(__dirname, "api");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname.startsWith("/api/")) {
    const file = path.normalize(path.join(API, url.pathname.slice(5) + ".js"));
    if (!file.startsWith(API) || !fs.existsSync(file)) { res.writeHead(404); return res.end("No such API"); }
    try {
      await require(file)(req, res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) { res.writeHead(500); res.end(String(e.message)); }
    }
    return;
  }

  let file = path.normalize(path.join(ROOT, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": (TYPES[path.extname(file)] || "application/octet-stream") + "; charset=utf-8" });
    res.end(data);
  });
}).listen(PORT, () => {
  console.log(`Circles dashboard: http://localhost:${PORT}`);
  if (process.env.AUTH_DISABLED === "1") console.log("  Sign-in is OFF (AUTH_DISABLED=1, local only)");
});
