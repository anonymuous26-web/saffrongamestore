import { Router } from "express";
import { logEvent } from "../lib/logger.js";

const router = Router();

/**
 * POST /api/analytics/pageview
 * Privacy-preserving, DPDP-consent-gated page view & load-speed telemetry.
 * Stores no PII, IP addresses, or user identifiers.
 */
router.post("/pageview", (req, res) => {
  const body = req.body || {};
  const rawPath = typeof body.path === "string" ? body.path.trim() : "/";
  const safePath = rawPath.startsWith("/") ? rawPath.slice(0, 120) : "/";
  const loadMs = Number.isFinite(Number(body.loadMs))
    ? Math.max(0, Math.min(60000, Math.round(Number(body.loadMs))))
    : null;
  const ttfbMs = Number.isFinite(Number(body.ttfbMs))
    ? Math.max(0, Math.min(60000, Math.round(Number(body.ttfbMs))))
    : null;

  logEvent("info", "analytics_pageview", {
    path: safePath,
    loadMs,
    ttfbMs,
  });

  return res.status(204).end();
});

export default router;
