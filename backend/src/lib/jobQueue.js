import { randomUUID } from "node:crypto";
import { logEvent } from "./logger.js";

const MAX_CONCURRENCY = Number(process.env.JOB_CONCURRENCY) || 4;
const MAX_HISTORY = 100;

const queue = [];
const jobHistory = [];
let activeWorkers = 0;
let completedCount = 0;
let failedCount = 0;

function recordHistory(entry) {
  jobHistory.unshift(entry);
  if (jobHistory.length > MAX_HISTORY) {
    jobHistory.pop();
  }
}

async function runNext() {
  if (activeWorkers >= MAX_CONCURRENCY || queue.length === 0) {
    return;
  }

  const job = queue.shift();
  activeWorkers += 1;
  const startedAt = Date.now();

  try {
    await job.handler();
    completedCount += 1;
    recordHistory({
      id: job.id,
      name: job.name,
      status: "completed",
      attempts: job.attempts + 1,
      durationMs: Date.now() - startedAt,
      finishedAt: new Date().toISOString(),
    });
  } catch (err) {
    job.attempts += 1;
    if (job.attempts <= job.maxRetries) {
      const delayMs = Math.min(5000, 250 * 2 ** (job.attempts - 1));
      setTimeout(() => {
        queue.push(job);
        runNext();
      }, delayMs);
    } else {
      failedCount += 1;
      recordHistory({
        id: job.id,
        name: job.name,
        status: "failed",
        attempts: job.attempts,
        error: err?.message || String(err),
        finishedAt: new Date().toISOString(),
      });
      logEvent("error", "Background job failed", {
        jobId: job.id,
        jobName: job.name,
        error: err?.message || String(err),
      });
    }
  } finally {
    activeWorkers -= 1;
    setImmediate(runNext);
  }
}

/**
 * Enqueue heavy or non-critical work (audit logs, cache warmups, alerts)
 * so HTTP requests return immediately without blocking the user.
 */
export function enqueueJob(name, handler, { maxRetries = 2 } = {}) {
  const id = randomUUID();
  queue.push({
    id,
    name: String(name || "background-job"),
    handler,
    attempts: 0,
    maxRetries,
    enqueuedAt: new Date().toISOString(),
  });
  setImmediate(runNext);
  return id;
}

export function getQueueStats() {
  return {
    pending: queue.length,
    active: activeWorkers,
    completed: completedCount,
    failed: failedCount,
    recent: jobHistory.slice(0, 10),
  };
}
