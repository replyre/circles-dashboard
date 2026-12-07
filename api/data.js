// GET /api/data: the latest sheet snapshot, for signed-in Circles users only.
const { json } = require("../lib/http");
const { getUser } = require("../lib/session");
const { loadSnapshot, getNotes } = require("../lib/store");

module.exports = async (req, res) => {
  try {
    const user = getUser(req);
    if (!user) return json(res, 401, { error: "signin" });

    const [snap, notes] = await Promise.all([loadSnapshot(), getNotes()]);
    if (!snap) return json(res, 503, { error: "No data yet. In the sheet, run Dashboard > Sync now." });

    // sheets: every synced tab, keyed by its tab id (gid); the hub hands each one to the views
    json(res, 200, { user: { email: user.email, name: user.name }, syncedAt: snap.syncedAt, sheets: snap.sheets || {}, notes });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: e.message });
  }
};
