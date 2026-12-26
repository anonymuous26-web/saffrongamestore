import express from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { getCached, setCached } from "../lib/cache.js";
import { serializeFirestoreValue } from "../lib/serialize.js";
import { scoreGameSearch } from "../lib/gameSearch.js";

const router = express.Router();

async function loadAllPublicGamesCached() {
  const cacheKey = "games:all:public";
  const cached = await getCached(cacheKey);
  if (Array.isArray(cached)) {
    return { games: cached, cacheHit: true };
  }

  const snap = await adminDb
    .collection("games")
    .orderBy("createdAt", "desc")
    .get();

  const games = snap.docs
    .map((doc) => ({ id: doc.id, ...serializeFirestoreValue(doc.data()) }))
    .filter((g) => g.draft !== true && g.hidden !== true);

  await setCached(cacheKey, games, 60);
  return { games, cacheHit: false };
}

// GET /api/games?limit=40&cursor=<docId>&platform=...&category=...&featured=true&q=...
router.get("/", async (req, res) => {
  try {
    const rawLimit = Number(req.query.limit) || 40;
    const pageLimit = Math.max(1, Math.min(100, rawLimit));
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor.trim() : "";
    const platform = typeof req.query.platform === "string" ? req.query.platform.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const featured = req.query.featured === "true";
    const searchQ =
      typeof req.query.q === "string"
        ? req.query.q.trim()
        : typeof req.query.search === "string"
          ? req.query.search.trim()
          : "";

    const hasActiveFilter =
      Boolean(searchQ) ||
      (platform && platform.toLowerCase() !== "all") ||
      (category && category.toLowerCase() !== "all") ||
      featured;

    if (hasActiveFilter) {
      const { games: allGames, cacheHit } = await loadAllPublicGamesCached();
      let filtered = allGames;

      if (platform && platform.toLowerCase() !== "all") {
        const pLower = platform.toLowerCase();
        filtered = filtered.filter((g) => {
          const gp = String(g.platform || "PC").toLowerCase();
          return gp === pLower || gp.includes(pLower);
        });
      }
      if (category && category.toLowerCase() !== "all") {
        const cLower = category.toLowerCase();
        filtered = filtered.filter(
          (g) => String(g.category || "").toLowerCase() === cLower
        );
      }
      if (featured) {
        filtered = filtered.filter((g) => g.featured === true);
      }

      if (searchQ) {
        const scored = filtered
          .map((g) => ({ game: g, score: scoreGameSearch(g, searchQ) }))
          .filter((entry) => entry.score > 0);
        scored.sort((a, b) => b.score - a.score);
        filtered = scored.map((entry) => entry.game);
      }

      let startIndex = 0;
      if (cursor) {
        const idx = filtered.findIndex((g) => g.id === cursor);
        if (idx >= 0) startIndex = idx + 1;
      }

      const sliced = filtered.slice(startIndex, startIndex + pageLimit);
      const hasMore = startIndex + pageLimit < filtered.length;
      const nextCursor =
        hasMore && sliced.length > 0 ? sliced[sliced.length - 1].id : null;

      res.setHeader("X-Cache", cacheHit ? "HIT" : "MISS");
      return res.json({
        games: sliced,
        hasMore,
        nextCursor,
        total: filtered.length,
      });
    }

    const cacheKey = `games:list:${pageLimit}:${cursor}:${platform}:${category}:${featured ? "1" : "0"}`;
    const cached = await getCached(cacheKey);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }

    let queryRef = adminDb.collection("games").orderBy("createdAt", "desc");
    if (cursor) {
      const cursorSnap = await adminDb.collection("games").doc(cursor).get();
      if (cursorSnap.exists) {
        queryRef = queryRef.startAfter(cursorSnap);
      }
    }

    const snap = await queryRef.limit(pageLimit + 1).get();
    const hasMore = snap.docs.length > pageLimit;
    const pageDocs = snap.docs.slice(0, pageLimit);

    let games = pageDocs
      .map((doc) => ({ id: doc.id, ...serializeFirestoreValue(doc.data()) }))
      .filter((g) => g.draft !== true && g.hidden !== true);

    if (platform && platform !== "all") {
      const pLower = platform.toLowerCase();
      games = games.filter((g) => (g.platform || "").toLowerCase().includes(pLower));
    }
    if (category && category !== "all") {
      const cLower = category.toLowerCase();
      games = games.filter((g) => (g.category || "").toLowerCase() === cLower);
    }
    if (featured) {
      games = games.filter((g) => g.featured === true);
    }

    const nextCursor = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;
    const payload = { games, hasMore, nextCursor };

    await setCached(cacheKey, payload, 60);
    res.setHeader("X-Cache", "MISS");
    return res.json(payload);
  } catch (error) {
    console.error("Load public games failed:", error);
    return res.status(500).json({ error: "Unable to load games catalog." });
  }
});

export default router;
