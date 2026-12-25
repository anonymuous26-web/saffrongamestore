import express from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { getCached, setCached } from "../lib/cache.js";
import { serializeFirestoreValue } from "../lib/serialize.js";

const router = express.Router();

// GET /api/games?limit=40&cursor=<docId>&platform=...&category=...&featured=true
router.get("/", async (req, res) => {
  try {
    const rawLimit = Number(req.query.limit) || 40;
    const pageLimit = Math.max(1, Math.min(100, rawLimit));
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor.trim() : "";
    const platform = typeof req.query.platform === "string" ? req.query.platform.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const featured = req.query.featured === "true";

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
