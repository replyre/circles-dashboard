// GET /api/auth/callback: Google sends the visitor back here after sign-in.
// Lets them in only if their Google Workspace domain is in ALLOWED_DOMAINS.
const { redirect, cookie, origin, query, parseCookies, safeEqual } = require("../../lib/http");
const { createSessionCookie, allowedDomains } = require("../../lib/session");

module.exports = async (req, res) => {
  const q = query(req);
  const clearState = cookie(req, "cd_state", "", 0);
  const fail = code => redirect(res, `/login.html?e=${code}`, [clearState]);

  try {
    if (q.error) return fail("cancelled");
    if (!q.code || !safeEqual(q.state, parseCookies(req).cd_state)) return fail("state");

    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: q.code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${origin(req)}/api/auth/callback`,
        grant_type: "authorization_code",
      }),
    });
    const tok = await r.json();
    if (!r.ok || !tok.id_token) {
      console.error("Token exchange failed", tok);
      return fail("google");
    }

    // The ID token came straight from Google's token endpoint over TLS, so reading its
    // claims without re-verifying the signature is acceptable (per Google's docs).
    const c = JSON.parse(Buffer.from(tok.id_token.split(".")[1], "base64url").toString("utf8"));
    const okIssuer = c.iss === "https://accounts.google.com" || c.iss === "accounts.google.com";
    if (!okIssuer || c.aud !== process.env.GOOGLE_CLIENT_ID || c.exp < Date.now() / 1000) return fail("google");

    const email = String(c.email || "").toLowerCase();
    const domain = email.split("@")[1];
    // hd is only present for Google Workspace accounts, and proves the org owns the account.
    // Checking it (not just the email text) blocks personal Google accounts that use a work address.
    const inOrg = c.email_verified && allowedDomains().includes(domain) && String(c.hd || "").toLowerCase() === domain;
    if (!inOrg) return fail("denied");

    redirect(res, "/", [clearState, createSessionCookie(req, { email, name: c.name || email })]);
  } catch (e) {
    console.error(e);
    fail("google");
  }
};
