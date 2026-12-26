import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL || "";
const MAX_MEMORY_ENTRIES = 500;

const memoryCache = new Map();
let redisClient = null;
let redisReady = false;

if (REDIS_URL) {
  try {
    redisClient = new Redis(REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      enableOfflineQueue: false,
    });

    redisClient.on("ready", () => {
      redisReady = true;
      console.log("Redis cache connected.");
    });

    redisClient.on("error", (err) => {
      if (redisReady) {
        console.warn("Redis cache error, falling back to memory:", err.message);
      }
      redisReady = false;
    });

    redisClient.connect().catch(() => {
      redisReady = false;
    });
  } catch {
    redisClient = null;
    redisReady = false;
  }
}

function pruneMemoryCache() {
  if (memoryCache.size <= MAX_MEMORY_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) memoryCache.delete(k);
  }
  while (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
}

export async function getCached(key) {
  const entry = memoryCache.get(key);
  if (entry) {
    if (entry.expiresAt > Date.now()) {
      return entry.value;
    }
    memoryCache.delete(key);
  }

  if (redisClient && redisReady) {
    try {
      const raw = await redisClient.get(key);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        pruneMemoryCache();
        memoryCache.set(key, {
          value: parsed,
          expiresAt: Date.now() + 30 * 1000,
        });
        return parsed;
      }
    } catch {}
  }

  return null;
}

export async function setCached(key, value, ttlSeconds = 60) {
  const ttl = Math.max(1, Number(ttlSeconds) || 60);

  if (redisClient && redisReady) {
    try {
      await redisClient.set(key, JSON.stringify(value), "EX", ttl);
    } catch {}
  }

  pruneMemoryCache();
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttl * 1000,
  });
}

export async function delCachedPrefix(prefix) {
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }

  if (redisClient && redisReady) {
    try {
      const keys = await redisClient.keys(`${prefix}*`);
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    } catch {}
  }
}

export function getCacheBackendInfo() {
  return redisClient && redisReady ? "redis" : "memory";
}
