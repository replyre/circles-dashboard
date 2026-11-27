// POST /api/sync: called by the Apps Script in the sheet. Saves the latest tab data.
// Protected by the SYNC_SECRET shared with the Apps Script (header X-Sync-Secret).
const { json, readJson, safeEqual } = require("../lib/http");
const { saveSnapshot } = require("../lib/store");

const isGrid = v => Array.isArray(v) && v.every(r => Array.isArray(r));

module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "POST only" });
  if (!process.env.SYNC_SECRET) return json(res, 500, { error: "SYNC_SECRET is not set on the server." });
  if (!safeEqual(req.headers["x-sync-secret"], process.env.SYNC_SECRET)) return json(res, 401, { error: "Bad sync secret" });

  try {
    const body = await readJson(req);
    const tabs = body && body.tabs;
    if (!tabs || !isGrid(tabs.main) || !isGrid(tabs.sg)) return json(res, 400, { error: "Expected { tabs: { main: [[...]], sg: [[...]] } }" });

    // Cells as strings, same as a CSV export, so the dashboard parser sees what it always saw
    const clean = g => g.map(r => r.map(c => (c == null ? "" : String(c))));
    const snap = { syncedAt: new Date().toISOString(), tabs: { main: clean(tabs.main), sg: clean(tabs.sg) } };
    await saveSnapshot(snap);

    json(res, 200, { ok: true, syncedAt: snap.syncedAt, rows: { main: snap.tabs.main.length, sg: snap.tabs.sg.length } });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: e.message });
  }
};
