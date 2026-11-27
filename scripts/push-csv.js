// Does what the Apps Script does, but from two CSV files: sends them to /api/sync.
// Use it to load a snapshot locally, or to test a deployed /api/sync.
//
//   node scripts/push-csv.js data/main.csv data/sg.csv            (to http://localhost:3000)
//   node scripts/push-csv.js data/main.csv data/sg.csv https://<app>.vercel.app
//
// Reads SYNC_SECRET from the environment or .env.local.
const fs = require("fs");
const path = require("path");

const [mainCsv, sgCsv, base = "http://localhost:3000"] = process.argv.slice(2);
if (!mainCsv || !sgCsv) {
  console.error("Usage: node scripts/push-csv.js <main.csv> <sg.csv> [base-url]");
  process.exit(1);
}

if (!process.env.SYNC_SECRET) {
  const env = path.join(__dirname, "..", ".env.local");
  if (fs.existsSync(env)) {
    const m = fs.readFileSync(env, "utf8").match(/^SYNC_SECRET=(.*)$/m);
    if (m) process.env.SYNC_SECRET = m[1].trim();
  }
}

function parseCSV(t) {
  const rows = []; let row = [], f = "", q = false;
  t = t.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows;
}

(async () => {
  const tabs = { main: parseCSV(fs.readFileSync(mainCsv, "utf8")), sg: parseCSV(fs.readFileSync(sgCsv, "utf8")) };
  const r = await fetch(base.replace(/\/+$/, "") + "/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Sync-Secret": process.env.SYNC_SECRET || "" },
    body: JSON.stringify({ tabs }),
  });
  console.log(r.status, await r.text());
  process.exit(r.ok ? 0 : 1);
})();
