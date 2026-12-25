import express from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { serializeFirestoreValue } from "../lib/serialize.js";
import { getCached, setCached } from "../lib/cache.js";

const router = express.Router();

// GET /api/bundles?limit=20&cursor=...
router.get("/", async (req, res) => {
  try {
    const limitParam = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const cursor = String(req.query.cursor || "").trim();
    const cacheKey = `bundles:list:${limitParam}:${cursor}`;

    const cached = await getCached(cacheKey);
    if (cached) {
      return res.set("Cache-Control", "no-store").json(cached);
    }

    let q = adminDb
      .collection("bundles")
      .orderBy("createdAt", "desc")
      .limit(limitParam + 1);

    if (cursor) {
      const cursorSnap = await adminDb.collection("bundles").doc(cursor).get();
      if (cursorSnap.exists) {
        q = adminDb
          .collection("bundles")
          .orderBy("createdAt", "desc")
          .startAfter(cursorSnap)
          .limit(limitParam + 1);
      }
    }

    const bundlesSnap = await q.get();
    const hasMore = bundlesSnap.docs.length > limitParam;
    const pageDocs = hasMore
      ? bundlesSnap.docs.slice(0, limitParam)
      : bundlesSnap.docs;

    // Collect only the unique gameIds referenced in this page (fixes N+1 / full scan)
    const referencedGameIds = new Set();
    pageDocs.forEach((doc) => {
      const gIds = doc.data()?.gameIds;
      if (Array.isArray(gIds)) gIds.forEach((id) => referencedGameIds.add(id));
    });

    const gamesMap = new Map();
    if (referencedGameIds.size > 0) {
      const gameRefs = [...referencedGameIds].map((id) =>
        adminDb.collection("games").doc(id)
      );
      const gameSnaps = await adminDb.getAll(...gameRefs);
      gameSnaps.forEach((snap) => {
        if (snap.exists) gamesMap.set(snap.id, { id: snap.id, ...snap.data() });
      });
    }

    const bundles = [];
    pageDocs.forEach((doc) => {
      const data = doc.data() || {};
      if (data.isActive === false) return;

      const gameIds = Array.isArray(data.gameIds) ? data.gameIds : [];
      const resolvedGames = gameIds
        .map((id) => gamesMap.get(id))
        .filter((g) => g && g.draft !== true && g.hidden !== true);

      if (resolvedGames.length < 2) return;

      const originalTotal = resolvedGames.reduce(
        (sum, g) => sum + (Number(g.price) || 0),
        0
      );
      const bundlePrice = Number(data.bundlePrice) || 0;
      const savings = Math.max(
        0,
        Math.round((originalTotal - bundlePrice) * 100) / 100
      );
      const savingsPercent =
        originalTotal > 0 && savings > 0
          ? Math.round((savings / originalTotal) * 100)
          : 0;

      let minStock = null;
      for (const g of resolvedGames) {
        if (g.stockCount != null && g.stockCount !== "") {
          const s = Number(g.stockCount);
          if (Number.isFinite(s)) {
            minStock = minStock === null ? s : Math.min(minStock, s);
          }
        }
      }

      bundles.push({
        id: doc.id,
        title: data.title || "Game Bundle",
        description: data.description || "",
        imageUrl: data.imageUrl || resolvedGames[0]?.imageUrl || "",
        bundlePrice,
        originalTotal,
        savings,
        savingsPercent,
        stockCount: minStock,
        inStock: minStock === null || minStock > 0,
        games: resolvedGames.map((g) => ({
          id: g.id,
          title: g.title || g.name || "Game",
          price: Number(g.price) || 0,
          imageUrl: g.imageUrl || "",
          platform: g.platform || "PC",
        })),
        ...serializeFirestoreValue({ createdAt: data.createdAt }),
      });
    });

    const nextCursor =
      hasMore && pageDocs.length > 0
        ? pageDocs[pageDocs.length - 1].id
        : null;

    const payload = { bundles, nextCursor, hasMore };
    await setCached(cacheKey, payload, 60);
    return res.set("Cache-Control", "no-store").json(payload);
  } catch (error) {
    console.error("Load bundles failed:", error);
    return res.status(500).json({ error: "Unable to load bundles." });
  }
});

export default router;
