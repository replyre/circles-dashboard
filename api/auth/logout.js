// GET /api/auth/logout
const { redirect } = require("../../lib/http");
const { clearSessionCookie } = require("../../lib/session");

module.exports = (req, res) => redirect(res, "/login.html?e=out", [clearSessionCookie(req)]);
