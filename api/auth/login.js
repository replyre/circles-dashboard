// GET /api/auth/login: send the visitor to Google sign-in.
const crypto = require("crypto");
const { redirect, cookie, origin, json } = require("../../lib/http");
const { allowedDomains } = require("../../lib/session");

module.exports = (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) return json(res, 500, { error: "GOOGLE_CLIENT_ID is not set." });

  const state = crypto.randomBytes(24).toString("base64url");
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${origin(req)}/api/auth/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  const domains = allowedDomains();
  if (domains.length === 1) p.set("hd", domains[0]); // pre-selects the work account in Google's picker

  redirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${p}`, [cookie(req, "cd_state", state, 600)]);
};
