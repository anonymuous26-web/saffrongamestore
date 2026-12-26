const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://saffrongamestore.vercel.app"
).replace(/\/+$/, "");

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

async function fetchGameEntries() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${API_URL}/api/games?limit=100`, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.games) ? data.games : [];
    return list
      .filter((g) => g?.id)
      .map((g) => ({
        url: `${SITE_URL}/games/${encodeURIComponent(g.id)}`,
        lastModified: new Date(),
        changeFrequency: "weekly",
        priority: 0.8,
      }));
  } catch {
    return [];
  }
}

export default async function sitemap() {
  const now = new Date();
  const staticRoutes = [
    "",
    "/explore",
    "/support",
    "/contact",
    "/privacy-policy",
    "/terms",
    "/refund-policy",
    "/data-security",
  ].map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "" || route === "/explore" ? "daily" : "monthly",
    priority: route === "" ? 1.0 : route === "/explore" ? 0.9 : 0.6,
  }));

  const gameRoutes = await fetchGameEntries();
  return [...staticRoutes, ...gameRoutes];
}
