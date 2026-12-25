const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeValue(value, depth = 0) {
  if (depth > 12) return null;

  if (typeof value === "string") {
    // Strip null bytes, inline script tags, and javascript: URIs
    return value
      .replace(/\0/g, "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/javascript\s*:/gi, "");
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (value && typeof value === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      // Prevent prototype pollution and NoSQL operator injection ($gt, $ne, $where, etc.)
      if (FORBIDDEN_KEYS.has(k) || k.startsWith("$")) {
        continue;
      }
      clean[k] = sanitizeValue(v, depth + 1);
    }
    return clean;
  }

  return value;
}

/**
 * Sets defensive HTTP security headers on all backend responses.
 */
export function securityHeaders() {
  return (_req, res, next) => {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()"
    );
    return next();
  };
}

/**
 * Sanitizes req.body and req.query against NoSQL operator injection,
 * prototype pollution, and null bytes, and blocks path traversal in params.
 */
export function preventDbInjection() {
  return (req, res, next) => {
    if (req.body && typeof req.body === "object") {
      req.body = sanitizeValue(req.body);
    }
    if (req.query && typeof req.query === "object") {
      req.query = sanitizeValue(req.query);
    }

    const rawPath = req.originalUrl || req.url || "";
    if (rawPath.includes("\0") || rawPath.includes("..")) {
      return res.status(400).json({ error: "Invalid request path." });
    }

    return next();
  };
}
