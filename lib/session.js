// Signed session cookie (HMAC-SHA256). No database needed.
const crypto = require("crypto");
const { parseCookies, cookie, safeEqual } = require("./http");

const NAME = "cd_session";
const MAX_AGE = 7 * 24 * 3600; // 7 days

const b64 = s => Buffer.from(s).toString("base64url");
const sig = data => crypto.createHmac("sha256", secret()).update(data).digest("base64url");

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ characters).");
  return s;
}

// Local-only escape hatch so the dashboard can be built before Google sign-in exists.
// Ignored on Vercel, so production always requires sign-in.
function authDisabled() {
  return process.env.AUTH_DISABLED === "1" && !process.env.VERCEL;
}

function allowedDomains() {
  return String(process.env.ALLOWED_DOMAINS || "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
}

function createSessionCookie(req, user) {
  const data = b64(JSON.stringify({ ...user, exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  return cookie(req, NAME, `${data}.${sig(data)}`, MAX_AGE);
}

function clearSessionCookie(req) {
  return cookie(req, NAME, "", 0);
}

function getUser(req) {
  if (authDisabled()) return { email: "local-dev", name: "Local dev" };
  const raw = parseCookies(req)[NAME];
  if (!raw) return null;
  const [data, s] = raw.split(".");
  if (!data || !s || !safeEqual(s, sig(data))) return null;
  try {
    const u = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!u.exp || u.exp < Date.now() / 1000) return null;
    // Re-check the domain so removing a domain from ALLOWED_DOMAINS takes effect at once
    const domain = String(u.email || "").split("@")[1];
    if (!allowedDomains().includes(domain)) return null;
    return u;
  } catch {
    return null;
  }
}

module.exports = { createSessionCookie, clearSessionCookie, getUser, allowedDomains, authDisabled };
