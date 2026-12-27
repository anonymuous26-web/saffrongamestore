import express from "express";
import { adminAuth } from "../lib/firebaseAdmin.js";
import { rateLimit } from "../lib/rateLimit.js";

const router = express.Router();
const authRateLimiter = rateLimit({
  windowMs: 60_000,
  max: 15,
  keyPrefix: "rl:auth",
});

const SESSION_COOKIE_NAME = "nexus_session";
const SESSION_EXPIRES_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

function getCookieOptions(req) {
  const isHttps =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: Boolean(isHttps),
    sameSite: isHttps ? "none" : "lax",
    path: "/",
    maxAge: SESSION_EXPIRES_MS,
  };
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

// POST /api/auth/session
router.post("/session", authRateLimiter, async (req, res) => {
  try {
    let idToken =
      typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "";

    if (!idToken && typeof req.headers?.authorization === "string") {
      const match = req.headers.authorization.match(/^Bearer\s+(\S+)$/i);
      if (match) idToken = match[1];
    }

    if (!idToken) {
      return res.status(400).json({ error: "Missing ID token." });
    }

    const decoded = await adminAuth.verifyIdToken(idToken, true);
    if (!decoded?.uid) {
      return res.status(401).json({ error: "Invalid ID token." });
    }

    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: SESSION_EXPIRES_MS,
    });

    res.cookie(SESSION_COOKIE_NAME, sessionCookie, getCookieOptions(req));
    return res.json({ ok: true, uid: decoded.uid });
  } catch (error) {
    console.error("Create session cookie failed:", error?.message || error);
    return res.status(401).json({ error: "Could not establish secure session." });
  }
});

// POST /api/auth/logout
router.post("/logout", authRateLimiter, async (req, res) => {
  try {
    const cookies = parseCookies(req.headers?.cookie);
    const sessionCookie = cookies[SESSION_COOKIE_NAME];
    if (sessionCookie) {
      try {
        const decoded = await adminAuth.verifySessionCookie(sessionCookie);
        if (decoded?.sub) {
          await adminAuth.revokeRefreshTokens(decoded.sub);
        }
      } catch {}
    }

    const opts = getCookieOptions(req);
    delete opts.maxAge;
    res.clearCookie(SESSION_COOKIE_NAME, opts);
    return res.json({ ok: true });
  } catch {
    return res.json({ ok: true });
  }
});

export default router;
