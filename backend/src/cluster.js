import cluster from "node:cluster";
import os from "node:os";
import { logEvent } from "./lib/logger.js";

const workersCount = Math.max(
  1,
  Number(process.env.WEB_CONCURRENCY) || Math.min(4, os.cpus().length)
);

if (cluster.isPrimary) {
  logEvent("info", `Starting Nexus backend cluster with ${workersCount} workers`, {
    primaryPid: process.pid,
    workersCount,
  });

  for (let i = 0; i < workersCount; i += 1) {
    cluster.fork();
  }

  let shuttingDown = false;

  cluster.on("exit", (worker, code, signal) => {
    if (shuttingDown) return;
    logEvent("warn", "Worker exited unexpectedly; respawning", {
      workerPid: worker.process.pid,
      code,
      signal,
    });
    cluster.fork();
  });

  const shutdown = () => {
    shuttingDown = true;
    for (const id of Object.keys(cluster.workers || {})) {
      cluster.workers[id]?.process.kill("SIGTERM");
    }
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
} else {
  await import("./server.js");
}
