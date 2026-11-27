// Where the latest sheet snapshot lives.
// - On Vercel: Upstash Redis (add it from the Vercel Marketplace; it sets the env vars).
// - Locally with no Redis env vars: data/snapshot.json on disk.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const KEY = "circles:snapshot";
const FILE = path.join(__dirname, "..", "data", "snapshot.json");

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd) {
  const r = await fetch(REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.error) throw new Error("Redis error: " + (out.error || r.status));
  return out.result;
}

function mode() {
  if (REDIS_URL && REDIS_TOKEN) return "redis";
  if (process.env.VERCEL) throw new Error("No storage configured. Add Upstash Redis to this Vercel project.");
  return "file";
}

async function saveSnapshot(snap) {
  const text = JSON.stringify(snap);
  if (mode() === "redis") {
    // gzip keeps a large sheet well under Redis request limits
    await redis(["SET", KEY, zlib.gzipSync(text).toString("base64")]);
  } else {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, text);
  }
}

async function loadSnapshot() {
  if (mode() === "redis") {
    const v = await redis(["GET", KEY]);
    return v ? JSON.parse(zlib.gunzipSync(Buffer.from(v, "base64")).toString("utf8")) : null;
  }
  return fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : null;
}

module.exports = { saveSnapshot, loadSnapshot };
