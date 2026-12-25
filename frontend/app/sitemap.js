const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://nexusgaming.in";

export default function sitemap() {
  const now = new Date();
  const routes = [
    "",
    "/explore",
    "/support",
    "/contact",
    "/privacy-policy",
    "/terms",
    "/refund-policy",
    "/data-security",
  ];

  return routes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "" || route === "/explore" ? "daily" : "monthly",
    priority: route === "" ? 1.0 : route === "/explore" ? 0.9 : 0.6,
  }));
}
