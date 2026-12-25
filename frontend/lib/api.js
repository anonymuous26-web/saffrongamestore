export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export function apiUrl(path) {
  if (!path) return API_BASE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith("/")
    ? `${API_BASE_URL}${path}`
    : `${API_BASE_URL}/${path}`;
}

export async function fetchWithTimeout(
  pathOrUrl,
  options = {},
  timeoutMs = 15_000
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(apiUrl(pathOrUrl), {
      ...options,
      signal: options.signal || controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

const inflightJson = new Map();
const shortCacheJson = new Map();

/**
 * Deduplicate identical in-flight GET requests and reuse short-lived responses
 * so simultaneous mounts (Navbar + Home + Explore) never trigger duplicate calls.
 */
export async function fetchJsonDeduped(pathOrUrl, ttlMs = 15_000) {
  const url = apiUrl(pathOrUrl);
  const now = Date.now();
  const cached = shortCacheJson.get(url);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }
  if (inflightJson.has(url)) {
    return inflightJson.get(url);
  }

  const promise = (async () => {
    try {
      const res = await fetchWithTimeout(url, { method: "GET" });
      if (!res.ok) return null;
      const data = await res.json();
      if (ttlMs > 0) {
        shortCacheJson.set(url, { data, expiresAt: Date.now() + ttlMs });
      }
      return data;
    } catch {
      return null;
    } finally {
      inflightJson.delete(url);
    }
  })();

  inflightJson.set(url, promise);
  return promise;
}
