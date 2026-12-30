import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import http from "node:http";
import express from "express";

process.env.NODE_ENV = "test";

import app from "../src/server.js";
import { evaluateCoupon } from "../src/lib/couponEngine.js";
import { rateLimit } from "../src/lib/rateLimit.js";
import { apiTimeout } from "../src/lib/timeoutMiddleware.js";
import { brotliCompression } from "../src/lib/brotliMiddleware.js";
import { getCached, setCached } from "../src/lib/cache.js";
import {
  CircuitOpenError,
  getCircuitBreaker,
} from "../src/lib/circuitBreaker.js";
import { enqueueJob, getQueueStats } from "../src/lib/jobQueue.js";
import {
  getCampaignStatus,
  resolveActiveSeasonalCampaign,
  validateCampaign,
} from "../src/lib/seasonalEngine.js";

function startServer(expressApp) {
  return new Promise((resolve) => {
    const server = http.createServer(expressApp);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test("GET /api/health returns 200 with security headers, requestId, and p95 latency", async () => {
  const { server, baseUrl } = await startServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get("x-request-id"));
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.ok(res.headers.get("ratelimit-limit"));

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, "nexus-backend");
    assert.equal(typeof body.latency.p95Ms, "number");
  } finally {
    server.close();
  }
});

test("Protected customer and admin endpoints reject unauthenticated requests with 401", async () => {
  const { server, baseUrl } = await startServer(app);
  try {
    const endpoints = [
      { method: "GET", path: "/api/orders/mine" },
      { method: "POST", path: "/api/orders", body: { items: [] } },
      { method: "GET", path: "/api/admin/dashboard" },
      { method: "GET", path: "/api/admin/orders" },
      { method: "GET", path: "/api/metrics" },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { "Content-Type": "application/json" } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      assert.equal(
        res.status,
        401,
        `Expected 401 for ${ep.method} ${ep.path}, got ${res.status}`
      );
    }
  } finally {
    server.close();
  }
});

test("Path traversal and NoSQL injection payloads are blocked or sanitized", async () => {
  const { server, baseUrl } = await startServer(app);
  try {
    const traversalRes = await fetch(`${baseUrl}/api/games/..%2Fsecret`);
    assert.equal(traversalRes.status, 400);

    const authEmptyRes = await fetch(`${baseUrl}/api/auth/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: { $ne: null } }),
    });
    assert.equal(authEmptyRes.status, 400);
  } finally {
    server.close();
  }
});

test("Rate limiter blocks bursts with 429 Too Many Requests", async () => {
  const testApp = express();
  testApp.use(rateLimit({ windowMs: 60_000, max: 2, keyPrefix: "rl:test" }));
  testApp.get("/ping", (_req, res) => res.json({ ok: true }));

  const { server, baseUrl } = await startServer(testApp);
  try {
    const r1 = await fetch(`${baseUrl}/ping`);
    const r2 = await fetch(`${baseUrl}/ping`);
    const r3 = await fetch(`${baseUrl}/ping`);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
  } finally {
    server.close();
  }
});

test("API timeout middleware returns 504 when a handler hangs", async () => {
  const testApp = express();
  testApp.use(apiTimeout(60));
  testApp.get("/hang", (_req, _res) => {
    // intentionally never responds
  });

  const { server, baseUrl } = await startServer(testApp);
  try {
    const res = await fetch(`${baseUrl}/hang`);
    assert.equal(res.status, 504);
    const body = await res.json();
    assert.match(body.error, /timed out/i);
  } finally {
    server.close();
  }
});

test("Brotli compression middleware compresses large JSON payloads", async () => {
  const testApp = express();
  testApp.use(brotliCompression());
  testApp.get("/large", (_req, res) => {
    res.json({ items: Array.from({ length: 100 }, (_, i) => ({ id: i, title: "Grand Theft Auto V" })) });
  });

  const { server, baseUrl } = await startServer(testApp);
  try {
    const res = await fetch(`${baseUrl}/large`, {
      headers: { "Accept-Encoding": "br" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-encoding"), "br");
    const data = await res.json();
    assert.equal(data.items.length, 100);
  } finally {
    server.close();
  }
});

test("Cache setCached/getCached stores and retrieves values cleanly", async () => {
  await setCached("test:key", { ok: true, count: 42 }, 30);
  const val = await getCached("test:key");
  assert.deepEqual(val, { ok: true, count: 42 });
});

test("Coupon engine enforces percent caps, flat discounts, min spend, and per-user limits", () => {
  const pctDoc = {
    exists: true,
    id: "SAVE20",
    data: () => ({
      code: "SAVE20",
      discountType: "percent",
      discountPercent: 20,
      maxDiscountAmount: 150,
      minOrderAmount: 500,
      maxUsesPerUser: 1,
      isActive: true,
    }),
  };

  const tooLow = evaluateCoupon({
    couponDoc: pctDoc,
    submittedCode: "SAVE20",
    subtotal: 300,
    userRedemptionCount: 0,
  });
  assert.equal(tooLow.ok, false);

  const valid = evaluateCoupon({
    couponDoc: pctDoc,
    submittedCode: "SAVE20",
    subtotal: 1000,
    userRedemptionCount: 0,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.discountAmount, 150);

  const overUserLimit = evaluateCoupon({
    couponDoc: pctDoc,
    submittedCode: "SAVE20",
    subtotal: 1000,
    userRedemptionCount: 1,
  });
  assert.equal(overUserLimit.ok, false);
});

test("CircuitBreaker opens after threshold failures and fails fast with 503", async () => {
  const breaker = getCircuitBreaker("test-svc", {
    failureThreshold: 2,
    resetTimeoutMs: 80,
  });
  breaker.reset();

  await assert.rejects(() =>
    breaker.exec(async () => {
      throw new Error("downstream down");
    })
  );
  await assert.rejects(() =>
    breaker.exec(async () => {
      throw new Error("downstream down");
    })
  );

  assert.equal(breaker.getState(), "OPEN");
  await assert.rejects(
    () => breaker.exec(async () => "ok"),
    (err) => err instanceof CircuitOpenError && err.status === 503
  );

  await new Promise((r) => setTimeout(r, 95));
  const recovered = await breaker.exec(async () => "recovered");
  assert.equal(recovered, "recovered");
  assert.equal(breaker.getState(), "CLOSED");
});

test("Background job queue executes jobs asynchronously and retries failures", async () => {
  let attempts = 0;
  let completed = false;

  enqueueJob("test-retry-job", async () => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error("transient error");
    }
    completed = true;
  }, { maxRetries: 2 });

  for (let i = 0; i < 30 && !completed; i += 1) {
    await new Promise((r) => setTimeout(r, 30));
  }

  assert.equal(completed, true);
  assert.equal(attempts, 2);
  assert.ok(getQueueStats().completed >= 1);
});

test("GET /api/games serves Redis/memory cached catalog responses and analytics returns 204", async () => {
  await setCached(
    "games:list:5::::0",
    {
      games: [{ id: "g1", title: "Sample Game", price: 999 }],
      hasMore: false,
      nextCursor: null,
    },
    60
  );

  const { server, baseUrl } = await startServer(app);
  try {
    const cachedRes = await fetch(`${baseUrl}/api/games?limit=5`);
    assert.equal(cachedRes.status, 200);
    assert.equal(cachedRes.headers.get("x-cache"), "HIT");
    const body = await cachedRes.json();
    assert.equal(body.games.length, 1);
    assert.equal(body.hasMore, false);

    const analyticsRes = await fetch(`${baseUrl}/api/analytics/pageview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: "/", loadMs: 120, ttfbMs: 15 }),
    });
    assert.equal(analyticsRes.status, 204);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Webhook endpoint enforces HMAC-SHA256 signature verification", async () => {
  const prevSecret = process.env.WEBHOOK_SECRET;
  process.env.WEBHOOK_SECRET = "test-webhook-secret-123";
  const { server, baseUrl } = await startServer(app);
  try {
    const payload = JSON.stringify({ event: "payment.verified" });

    const invalidRes = await fetch(`${baseUrl}/api/webhooks/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-nexus-signature": "0".repeat(64),
      },
      body: payload,
    });
    assert.equal(invalidRes.status, 401);

    const validSig = createHmac("sha256", process.env.WEBHOOK_SECRET)
      .update(payload)
      .digest("hex");
    const validRes = await fetch(`${baseUrl}/api/webhooks/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-nexus-signature": `sha256=${validSig}`,
      },
      body: payload,
    });
    assert.equal(validRes.status, 200);
    const body = await validRes.json();
    assert.equal(body.ok, true);
  } finally {
    if (prevSecret === undefined) delete process.env.WEBHOOK_SECRET;
    else process.env.WEBHOOK_SECRET = prevSecret;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Seasonal engine handles recurring Dec-Jan boundary, overlap priority, validation, and admin-only preview", async () => {
  const xmas = {
    id: "xmas-2026",
    festivalType: "christmas",
    enabled: true,
    mode: "auto",
    useRecurringDates: true,
    timezone: "Asia/Kolkata",
    priority: 10,
  };
  const newYear = {
    id: "ny-2027",
    festivalType: "new_year",
    enabled: true,
    mode: "auto",
    useRecurringDates: true,
    timezone: "Asia/Kolkata",
    priority: 10,
    showCountdown: true,
  };

  // Dec 25, 2026 12:00 IST -> Christmas active
  const xmasNow = new Date("2026-12-25T06:30:00Z");
  assert.equal(getCampaignStatus(xmas, xmasNow), "active");
  assert.equal(resolveActiveSeasonalCampaign([xmas, newYear], xmasNow)?.id, "xmas-2026");

  // Jan 1, 2027 10:00 IST -> New Year active across year boundary; recurring xmas is scheduled for Dec 2027, fixed 2026 xmas is expired
  const nyNow = new Date("2027-01-01T04:30:00Z");
  assert.equal(getCampaignStatus(newYear, nyNow), "active");
  assert.equal(getCampaignStatus(xmas, nyNow), "scheduled");
  assert.equal(
    getCampaignStatus(
      {
        ...xmas,
        useRecurringDates: false,
        startAt: "2026-12-24T00:00",
        endAt: "2026-12-26T23:59",
      },
      nyNow
    ),
    "expired"
  );
  assert.equal(resolveActiveSeasonalCampaign([xmas, newYear], nyNow)?.id, "ny-2027");

  // Overlap resolution by priority, and preview excluded for public
  const diwaliLow = {
    id: "diwali-low",
    festivalType: "diwali",
    enabled: true,
    mode: "auto",
    startAt: "2026-11-01T00:00",
    endAt: "2026-11-10T23:59",
    timezone: "Asia/Kolkata",
    priority: 5,
  };
  const navratriHigh = {
    id: "navratri-high",
    festivalType: "navratri",
    enabled: true,
    mode: "auto",
    startAt: "2026-11-01T00:00",
    endAt: "2026-11-10T23:59",
    timezone: "Asia/Kolkata",
    priority: 20,
  };
  const holiPreview = {
    id: "holi-preview",
    festivalType: "holi",
    enabled: true,
    mode: "preview",
    startAt: "2026-11-01T00:00",
    endAt: "2026-11-10T23:59",
    timezone: "Asia/Kolkata",
    priority: 99,
  };

  const overlapNow = new Date("2026-11-05T10:00:00Z");
  assert.equal(
    resolveActiveSeasonalCampaign([diwaliLow, navratriHigh, holiPreview], overlapNow)?.id,
    "navratri-high"
  );
  assert.equal(
    resolveActiveSeasonalCampaign([diwaliLow, navratriHigh, holiPreview], overlapNow, {
      includePreviewId: "holi-preview",
    })?.id,
    "holi-preview"
  );

  // Validation rejects missing or inverted dates for configurable festivals
  assert.ok(validateCampaign({ festivalType: "holi", displayName: "Holi", enabled: true, mode: "auto" }));
  assert.ok(
    validateCampaign({
      festivalType: "diwali",
      displayName: "Diwali",
      enabled: true,
      mode: "auto",
      startAt: "2026-11-10T10:00",
      endAt: "2026-11-09T10:00",
    })
  );

  // Admin storefront write rejects unauthenticated requests
  const { server, baseUrl } = await startServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/admin/storefront`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disableAllSeasonal: true }),
    });
    assert.equal(res.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
