// GET /api/notes-log?after=N: for the Apps Script (X-Sync-Secret header).
// Returns log entries after id N plus the current notes as plain text, so the
// script can append to the "Log" tab and rebuild the "Current notes" tab.
const { json, query, safeEqual } = require("../lib/http");
const { getNotes, getNotesLog } = require("../lib/store");
const { htmlToText } = require("../lib/text");

module.exports = async (req, res) => {
  if (!process.env.SYNC_SECRET) return json(res, 500, { error: "SYNC_SECRET is not set on the server." });
  if (!safeEqual(req.headers["x-sync-secret"], process.env.SYNC_SECRET)) return json(res, 401, { error: "Bad sync secret" });

  try {
    const after = Math.max(0, parseInt(query(req).after, 10) || 0);
    const entries = await getNotesLog(after);
    const notes = await getNotes();
    const current = Object.entries(notes).map(([key, n]) => ({
      key, section: key.split("|").slice(2).join("|"), cur: n.cur, cmp: n.cmp,
      at: new Date(n.at).toISOString(), by: n.by, byName: n.byName, wh: htmlToText(n.wh), na: htmlToText(n.na),
    })).sort((a, b) => (a.at < b.at ? 1 : -1));
    json(res, 200, { entries, current });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: e.message });
  }
};
