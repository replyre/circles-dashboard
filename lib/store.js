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

/* ---------- notes ----------
   NOTES_KEY: hash of current notes, field = "<period>|<section>", value = JSON note
   LOG_KEY:   append-only list of every save; entry id = list position + 1 */
const NOTES_KEY = "circles:notes";
const LOG_KEY = "circles:notes:log";
const NOTES_FILE = path.join(__dirname, "..", "data", "notes.json");

async function redisTx(cmds) {
  const r = await fetch(REDIS_URL.replace(/\/+$/, "") + "/multi-exec", {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  const out = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(out)) throw new Error("Redis error: " + ((out && out.error) || r.status));
  const bad = out.find(x => x && x.error);
  if (bad) throw new Error("Redis error: " + bad.error);
  return out.map(x => x.result);
}

const readNotesFile = () => (fs.existsSync(NOTES_FILE) ? JSON.parse(fs.readFileSync(NOTES_FILE, "utf8")) : { notes: {}, log: [] });
const writeNotesFile = o => { fs.mkdirSync(path.dirname(NOTES_FILE), { recursive: true }); fs.writeFileSync(NOTES_FILE, JSON.stringify(o)); };

async function getNotes() {
  if (mode() === "redis") {
    const flat = (await redis(["HGETALL", NOTES_KEY])) || [];
    const out = {};
    for (let i = 0; i < flat.length; i += 2) out[flat[i]] = JSON.parse(flat[i + 1]);
    return out;
  }
  return readNotesFile().notes;
}

/** note = null deletes it. Saves the note and appends the log entry together; returns the log id. */
async function saveNote(key, note, logEntry) {
  if (mode() === "redis") {
    const write = note ? ["HSET", NOTES_KEY, key, JSON.stringify(note)] : ["HDEL", NOTES_KEY, key];
    const [, len] = await redisTx([write, ["RPUSH", LOG_KEY, JSON.stringify(logEntry)]]);
    return len;
  }
  const o = readNotesFile();
  if (note) o.notes[key] = note; else delete o.notes[key];
  o.log.push(logEntry);
  writeNotesFile(o);
  return o.log.length;
}

/** Log entries with id > after (ids start at 1). */
async function getNotesLog(after = 0, limit = 500) {
  let rows;
  if (mode() === "redis") rows = ((await redis(["LRANGE", LOG_KEY, String(after), String(after + limit - 1)])) || []).map(s => JSON.parse(s));
  else rows = readNotesFile().log.slice(after, after + limit);
  return rows.map((e, i) => ({ id: after + i + 1, ...e }));
}

module.exports = { saveSnapshot, loadSnapshot, getNotes, saveNote, getNotesLog };
