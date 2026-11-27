// /api/notes: shared commentary for signed-in users.
//   GET  -> { notes: { "<period>|<section>": note } }
//   POST { key, section, cur, cmp, wh, na } -> saves (empty wh + na deletes) and logs who did it
const { json, readJson } = require("../lib/http");
const { getUser } = require("../lib/session");
const { getNotes, saveNote } = require("../lib/store");
const { htmlToText } = require("../lib/text");

const MAX_HTML = 50000;
const str = (v, max) => (typeof v === "string" && v.length <= max ? v : null);

module.exports = async (req, res) => {
  try {
    const user = getUser(req);
    if (!user) return json(res, 401, { error: "signin" });

    if (req.method === "GET") return json(res, 200, { notes: await getNotes() });
    if (req.method !== "POST") return json(res, 405, { error: "GET or POST" });

    const b = await readJson(req);
    const key = str(b.key, 300), section = str(b.section, 200), cur = str(b.cur || "", 100), cmp = str(b.cmp || "", 100);
    const wh = str(b.wh || "", MAX_HTML), na = str(b.na || "", MAX_HTML);
    if (!key || !section || cur == null || cmp == null || wh == null || na == null) return json(res, 400, { error: "Invalid note" });

    const at = Date.now();
    const empty = !htmlToText(wh) && !htmlToText(na);
    // HTML is stored as typed; the dashboard sanitises it (allow-list) every time it is shown
    const note = empty ? null : { wh, na, fmt: "html", at, cur, cmp, by: user.email, byName: user.name };
    const id = await saveNote(key, note, {
      at: new Date(at).toISOString(), by: user.email, byName: user.name,
      action: empty ? "cleared" : "saved", key, section, cur, cmp,
      wh: htmlToText(wh), na: htmlToText(na),
    });

    json(res, 200, { ok: true, logId: id, note });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: e.message });
  }
};
