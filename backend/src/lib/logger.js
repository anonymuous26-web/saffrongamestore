import { randomUUID } from "node:crypto";

const SLOW_REQUEST_MS = Number(process.env.SLOW_REQUEST_MS) || 1000;

export function logEvent(level, message, fields = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: "nexus-backend",
    message,
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function structuredLogging(recordDurationFn) {
  return (req, res, next) => {
    const startNs = process.hrtime.bigint();
    const requestId =
      typeof req.headers["x-request-id"] === "string" &&
      req.headers["x-request-id"].trim()
        ? req.headers["x-request-id"].trim().slice(0, 64)
        : randomUUID();

    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);

    res.on("finish", () => {
      const durationMs =
        Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 100) /
        100;
      const routePath = req.originalUrl?.split("?")[0] || req.path || "/";

      if (typeof recordDurationFn === "function") {
        recordDurationFn(routePath, durationMs, res.statusCode);
      }

      const level =
        res.statusCode >= 500
          ? "error"
          : durationMs >= SLOW_REQUEST_MS
            ? "warn"
            : "info";

      logEvent(level, level === "warn" ? "Slow API request" : "HTTP request", {
        requestId,
        method: req.method,
        path: routePath,
        status: res.statusCode,
        durationMs,
      });
    });

    return next();
  };
}
