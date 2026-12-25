import express from "express";
import { requireWebhookSignature } from "../lib/webhookAuth.js";
import { logEvent } from "../lib/logger.js";

const router = express.Router();

// POST /api/webhooks/events
// Requires valid HMAC-SHA256 signature verified against the raw request body.
router.post(
  "/events",
  express.raw({ type: "application/json", limit: "256kb" }),
  requireWebhookSignature("WEBHOOK_SECRET"),
  (req, res) => {
    let payload = {};
    try {
      payload = JSON.parse(req.body.toString("utf8"));
    } catch {
      return res.status(400).json({ error: "Invalid JSON payload." });
    }

    logEvent("info", "webhook_verified", {
      eventType: String(payload?.event || "unknown").slice(0, 80),
    });

    return res.json({ ok: true, received: true });
  }
);

export default router;
