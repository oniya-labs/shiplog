import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";

// Load .env if present (zero dependencies)
const envFile = path.join(rootDir, ".env");
if (fs.existsSync(envFile)) {
  for (const raw of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (k && !(k in process.env)) process.env[k] = v;
  }
}

// Always run in Database Mode: Turso when TURSO_DATABASE_URL is set, local SQLite (oniya.db) otherwise
if (!process.env.ONIYA_DB && !process.env.TURSO_DATABASE_URL && !process.env.MONGODB_URI && !process.env.DATABASE_URL && !process.env.UPSTASH_REDIS_REST_URL) {
  process.env.ONIYA_DB = "sqlite";
  process.env.ONIYA_SQLITE_PATH ||= path.join(rootDir, "oniya.db");
}

const activeDriver = process.env.TURSO_DATABASE_URL
  ? "turso"
  : process.env.MONGODB_URI
    ? "mongodb"
    : process.env.DATABASE_URL
      ? "postgres"
      : process.env.ONIYA_DB || "sqlite";

let apiMod = null;
const getApi = async () => (apiMod ||= (await import("../dist/api.js")).default);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${host}:${port}`);

  if (url.pathname.startsWith("/api/")) {
    try {
      const api = await getApi();
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length && req.method !== "GET" && req.method !== "HEAD" ? Buffer.concat(chunks) : undefined;
      const webReq = new Request(url, { method: req.method, headers: req.headers, body });
      const webRes = await api.fetch(webReq);
      res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));
      res.end(Buffer.from(await webRes.arrayBuffer()));
    } catch (err) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  let reqPath = decodeURIComponent(url.pathname);
  if (reqPath === "/") reqPath = "/index.html";

  const filePath = path.resolve(distDir, "." + reqPath);
  if (!filePath.startsWith(distDir)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      return res.end("Not Found");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": "no-cache",
    });
    res.end(data);
  });
});

server.listen(port, host, () => {
  console.log(`ShipLog running at http://${host}:${port}/ (db=${activeDriver})`);
  if (activeDriver === "sqlite" && !process.env.TURSO_DATABASE_URL) {
    console.log("Tip: Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env to connect to Turso Cloud.");
  }
});
