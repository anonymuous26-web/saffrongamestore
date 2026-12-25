const MAX_SAMPLES = 1000;
const samples = [];
const routeStats = new Map();

let totalRequests = 0;
let totalErrors = 0;
let slowRequests = 0;

export function recordRequestMetric(routePath, durationMs, statusCode) {
  totalRequests += 1;
  if (statusCode >= 500) totalErrors += 1;
  if (durationMs >= 1000) slowRequests += 1;

  samples.push(durationMs);
  if (samples.length > MAX_SAMPLES) {
    samples.shift();
  }

  const key = String(routePath || "/").slice(0, 120);
  const prev = routeStats.get(key) || { count: 0, errors: 0, samples: [] };
  prev.count += 1;
  if (statusCode >= 500) prev.errors += 1;
  prev.samples.push(durationMs);
  if (prev.samples.length > 200) prev.samples.shift();
  routeStats.set(key, prev);
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return Math.round(sorted[idx] * 100) / 100;
}

export function getLatencyMetrics() {
  const sorted = [...samples].sort((a, b) => a - b);
  const avgMs =
    sorted.length > 0
      ? Math.round(
          (sorted.reduce((sum, v) => sum + v, 0) / sorted.length) * 100
        ) / 100
      : 0;

  const slowestRoutes = [...routeStats.entries()]
    .map(([path, stat]) => {
      const s = [...stat.samples].sort((a, b) => a - b);
      return {
        path,
        count: stat.count,
        errors: stat.errors,
        p95Ms: percentile(s, 95),
      };
    })
    .sort((a, b) => b.p95Ms - a.p95Ms)
    .slice(0, 8);

  return {
    totalRequests,
    totalErrors,
    slowRequests,
    sampleCount: sorted.length,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    avgMs,
    slowestRoutes,
  };
}
