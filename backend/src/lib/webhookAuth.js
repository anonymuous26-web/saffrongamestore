import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies an HMAC-SHA256 webhook signature against the raw request buffer.
 * Accepts header `x-nexus-signature` or `x-signature-256` (hex or `sha256=<hex>`).
 */
export function verifyHmacSignature(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader || !rawBody) return false;

  const provided = String(signatureHeader)
    .trim()
    .replace(/^sha256=/i, "");
  if (!/^[a-f0-9]{64}$/i.test(provided)) {
    return false;
  }

  const expectedHex = createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const providedBuf = Buffer.from(provided, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(providedBuf, expectedBuf);
}

export function requireWebhookSignature(secretEnvName = "WEBHOOK_SECRET") {
  return (req, res, next) => {
    const secret = process.env[secretEnvName] || "";
    if (!secret) {
      return res.status(503).json({ error: "Webhook verification not configured." });
    }

    const sig =
      req.headers["x-nexus-signature"] || req.headers["x-signature-256"];
    if (!Buffer.isBuffer(req.body) || !verifyHmacSignature(req.body, sig, secret)) {
      return res.status(401).json({ error: "Invalid webhook signature." });
    }

    return next();
  };
}
