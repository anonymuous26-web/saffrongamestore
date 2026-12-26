import "dotenv/config";
import path from "node:path";
import { pathToFileURL } from "node:url";
import express from "express";
import cors from "cors";
import { brotliCompression } from "./lib/brotliMiddleware.js";
import { getCacheBackendInfo } from "./lib/cache.js";
import { rateLimit } from "./lib/rateLimit.js";
import {
  preventDbInjection,
  securityHeaders,
} from "./lib/sanitizeMiddleware.js";
import { logEvent, structuredLogging } from "./lib/logger.js";
import { getLatencyMetrics, recordRequestMetric } from "./lib/metrics.js";
import { apiTimeout } from "./lib/timeoutMiddleware.js";
import { requireAdmin } from "./lib/adminAuthorization.js";
import { getAllCircuitBreakersStatus } from "./lib/circuitBreaker.js";
import { getQueueStats } from "./lib/jobQueue.js";

import authRouter from "./routes/auth.js";
import chatRouter from "./routes/chat.js";
import webhooksRouter from "./routes/webhooks.js";
import gamesRouter from "./routes/games.js";
import marqueeRouter from "./routes/marquee.js";
import storefrontRouter from "./routes/storefront.js";
import bundlesRouter from "./routes/bundles.js";
import promosRouter from "./routes/promos.js";
import ordersRouter from "./routes/orders.js";
import reviewsRouter from "./routes/reviews.js";
import supportRouter from "./routes/support.js";
import alertsRouter from "./routes/alerts.js";
import analyticsRouter from "./routes/analytics.js";

import adminAccessRouter from "./routes/admin/access.js";
import adminDashboardRouter from "./routes/admin/dashboard.js";
import adminGamesRouter from "./routes/admin/games.js";
import adminInventoryRouter from "./routes/admin/inventory.js";
import adminMarqueeRouter from "./routes/admin/marquee.js";
import adminStorefrontRouter from "./routes/admin/storefront.js";
import adminBundlesRouter from "./routes/admin/bundles.js";
import adminCouponsRouter from "./routes/admin/coupons.js";
import adminCloudinaryRouter from "./routes/admin/cloudinary.js";
import adminOrdersRouter from "./routes/admin/orders.js";
import adminPaymentSubmissionsRouter from "./routes/admin/paymentSubmissions.js";
import adminReviewsRouter from "./routes/admin/reviews.js";
import adminSupportRouter from "./routes/admin/support.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(structuredLogging(recordRequestMetric));
app.use(apiTimeout(Number(process.env.API_TIMEOUT_MS) || 15_000));
app.use(securityHeaders());
app.use((req, res, next) => {
  const proto = req.headers["x-forwarded-proto"];
  const host = String(req.headers.host || "");
  const isLocal =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");
  if (process.env.NODE_ENV === "production" && proto === "http" && !isLocal) {
    return res.redirect(308, `https://${host}${req.originalUrl}`);
  }
  return next();
});
app.use(rateLimit({ windowMs: 60_000, max: 120, keyPrefix: "rl:api" }));

const allowedOrigins = String(
  process.env.FRONTEND_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000")
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server / curl requests without an Origin header,
      // or requests from configured frontend origins.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error(`Origin ${origin} is not allowed by CORS.`);
      err.status = 403;
      return callback(err);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
      "Idempotency-Key",
      "X-Request-Id",
    ],
    exposedHeaders: ["Content-Disposition", "X-Request-Id"],
  })
);

app.use(brotliCompression());

// /api/chat and /api/webhooks parse raw bytes directly for byte limits / HMAC verification.
app.use("/api/chat", chatRouter);
app.use("/api/webhooks", webhooksRouter);

app.use(express.json({ limit: "1mb" }));
app.use(preventDbInjection());

// Handle malformed JSON payloads gracefully.
app.use((err, _req, res, next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid request body." });
  }
  return next(err);
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "nexus-backend" });
});

app.get("/api/health", (_req, res) => {
  const latency = getLatencyMetrics();
  res.json({
    ok: true,
    service: "nexus-backend",
    workerPid: process.pid,
    cache: getCacheBackendInfo(),
    latency: {
      p50Ms: latency.p50Ms,
      p95Ms: latency.p95Ms,
      p99Ms: latency.p99Ms,
      slowRequests: latency.slowRequests,
    },
    circuitBreakers: getAllCircuitBreakersStatus(),
    queue: getQueueStats(),
  });
});

app.get("/api/metrics", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  return res.json({
    ok: true,
    workerPid: process.pid,
    cache: getCacheBackendInfo(),
    circuitBreakers: getAllCircuitBreakersStatus(),
    queue: getQueueStats(),
    ...getLatencyMetrics(),
  });
});

const strictLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  keyPrefix: "rl:strict",
  message: "Too many requests on this action. Please wait a minute and retry.",
});

// Public & customer routes
app.use("/api/auth", strictLimiter, authRouter);
app.use("/api/games", gamesRouter);
app.use("/api/marquee", marqueeRouter);
app.use("/api/storefront", storefrontRouter);
app.use("/api/bundles", bundlesRouter);
app.use("/api/promos", strictLimiter, promosRouter);
app.use("/api/orders", strictLimiter, ordersRouter);
app.use("/api/reviews", strictLimiter, reviewsRouter);
app.use("/api/support", strictLimiter, supportRouter);
app.use("/api/alerts", strictLimiter, alertsRouter);
app.use("/api/analytics", strictLimiter, analyticsRouter);

// Admin routes
// Note: /api/admin/payment-submissions/access must come before /:orderId inside paymentSubmissionsRouter
app.use("/api/admin/payment-submissions", adminAccessRouter);
app.use("/api/admin/payment-submissions", adminPaymentSubmissionsRouter);
app.use("/api/admin/dashboard", adminDashboardRouter);
app.use("/api/admin/games", adminGamesRouter);
app.use("/api/admin/inventory", adminInventoryRouter);
app.use("/api/admin/marquee", adminMarqueeRouter);
app.use("/api/admin/storefront", adminStorefrontRouter);
app.use("/api/admin/bundles", adminBundlesRouter);
app.use("/api/admin/coupons", adminCouponsRouter);
app.use("/api/admin/cloudinary-signature", adminCloudinaryRouter);
app.use("/api/admin/orders", adminOrdersRouter);
app.use("/api/admin/reviews", adminReviewsRouter);
app.use("/api/admin/support", adminSupportRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

app.use((err, req, res, _next) => {
  if (err?.status === 403) {
    return res.status(403).json({ error: "CORS origin not allowed." });
  }
  logEvent("error", "Unhandled backend error", {
    requestId: req?.requestId || null,
    path: req?.originalUrl || req?.url,
    error: err?.message || String(err),
  });
  return res.status(500).json({ error: "Internal server error." });
});

const isEntryPoint =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint && process.env.NODE_ENV !== "test") {
  const server = app.listen(PORT, () => {
    logEvent("info", `Nexus Gaming backend listening on http://localhost:${PORT}`);
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

export default app;
