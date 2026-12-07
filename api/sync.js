// POST /api/sync: called by the Apps Script in the sheet. Saves the latest tab data.
// Protected by the SYNC_SECRET shared with the Apps Script (header X-Sync-Secret).
//
// Body (the Apps Script sends it gzipped, because the tabs are several MB):
//   { gz: "<base64 of gzip of JSON>" } where the JSON is { sheets: { "<tab id>": [[...rows...]], ... } }
// The older uncompressed { tabs: { main, sg } } is still accepted.
// Each sync replaces the tabs it sends and keeps the others.
const zlib = require("zlib");
const { json, readJson, safeEqual } = require("../lib/http");
const { saveSnapshot, loadSnapshot } = require("../lib/store");

const isGrid = v => Array.isArray(v) && v.every(r => Array.isArray(r));
// Cells as strings, same as a CSV export, so the dashboard parser sees what it always saw
const clean = g => g.map(r => r.map(c => (c == null ? "" : String(c))));

module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "POST only" });
  if (!process.env.SYNC_SECRET) return json(res, 500, { error: "SYNC_SECRET is not set on the server." });
  if (!safeEqual(req.headers["x-sync-secret"], process.env.SYNC_SECRET)) return json(res, 401, { error: "Bad sync secret" });

  try {
    let body = await readJson(req);
    if (body && typeof body.gz === "string") {
      body = JSON.parse(zlib.gunzipSync(Buffer.from(body.gz, "base64")).toString("utf8"));
    }

    const prev = (await loadSnapshot()) || {};
    const snap = {
      syncedAt: new Date().toISOString(),
      tabs: prev.tabs || { main: [], sg: [] },
      sheets: { ...(prev.sheets || {}) },
    };
    let received = 0;

    if (body && body.sheets && typeof body.sheets === "object" && !Array.isArray(body.sheets)) {
      for (const [id, grid] of Object.entries(body.sheets)) {
        if (!/^\d+$/.test(id) || !isGrid(grid)) return json(res, 400, { error: `Tab ${id}: expected a grid of rows` });
        snap.sheets[id] = clean(grid);
        received++;
      }
    }
    if (body && body.tabs) {
      const tabs = body.tabs;
      if (!isGrid(tabs.main) || !isGrid(tabs.sg)) return json(res, 400, { error: "Expected { tabs: { main: [[...]], sg: [[...]] } }" });
      snap.tabs = { main: clean(tabs.main), sg: clean(tabs.sg) };
      received++;
    }
    if (!received) return json(res, 400, { error: 'Expected { sheets: { "<tab id>": [[...]] } }' });

    await saveSnapshot(snap);
    json(res, 200, {
      ok: true,
      syncedAt: snap.syncedAt,
      rows: Object.fromEntries(Object.entries(snap.sheets).map(([id, g]) => [id, g.length])),
    });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: e.message });
  }
};
