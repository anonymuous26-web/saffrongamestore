import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, verifyRequestUser } from "../lib/firebaseAdmin.js";
import { serializeFirestoreValue } from "../lib/serialize.js";
import { delCachedPrefix, getCached, setCached } from "../lib/cache.js";

const router = express.Router();

// GET /api/reviews/:gameId?limit=10&cursor=...
router.get("/:gameId", async (req, res) => {
  const { gameId } = req.params;
  if (!gameId || gameId.includes("/")) {
    return res.status(400).json({ error: "Invalid game ID." });
  }

  try {
    const limitParam = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const cursor = String(req.query.cursor || "").trim();
    const cacheKey = `reviews:${gameId}:${limitParam}:${cursor}`;

    const cached = await getCached(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const snap = await adminDb
      .collection("reviews")
      .where("gameId", "==", gameId)
      .get();

    const allPublished = snap.docs
      .map((doc) => ({ id: doc.id, ...serializeFirestoreValue(doc.data()) }))
      .filter((r) => r.status !== "hidden")
      .sort((a, b) => {
        const aMs = a.createdAt ? Date.parse(a.createdAt) : 0;
        const bMs = b.createdAt ? Date.parse(b.createdAt) : 0;
        return bMs - aMs;
      });

    const count = allPublished.length;
    const averageRating =
      count > 0
        ? Math.round(
            (allPublished.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) /
              count) *
              10
          ) / 10
        : 0;

    const startIdx = cursor
      ? Math.max(0, allPublished.findIndex((r) => r.id === cursor) + 1)
      : 0;
    const reviews = allPublished.slice(startIdx, startIdx + limitParam);
    const hasMore = startIdx + limitParam < allPublished.length;
    const nextCursor =
      hasMore && reviews.length > 0 ? reviews[reviews.length - 1].id : null;

    const payload = { reviews, count, averageRating, nextCursor, hasMore };
    await setCached(cacheKey, payload, 60);
    return res.json(payload);
  } catch (error) {
    console.error("Load reviews failed:", error);
    return res.status(500).json({ error: "Unable to load reviews." });
  }
});

// POST /api/reviews/:gameId
router.post("/:gameId", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid) {
      return res.status(401).json({ error: "Please sign in to post a review." });
    }

    const { gameId } = req.params;
    if (!gameId || gameId.includes("/")) {
      return res.status(400).json({ error: "Invalid game ID." });
    }

    const body = req.body || {};
    if (
      (typeof body.website === "string" && body.website.trim().length > 0) ||
      (typeof body.honeypot === "string" && body.honeypot.trim().length > 0)
    ) {
      return res.status(400).json({ error: "Spam protection triggered." });
    }
    const rating = Number(body.rating);
    const comment = String(body.comment || "").trim().slice(0, 800);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "Rating must be 1 to 5 stars." });
    }
    if (comment.length < 5) {
      return res
        .status(400)
        .json({ error: "Write at least 5 characters for your review." });
    }

    // Verify user has a verified purchase containing this game (query only verified orders)
    const ordersSnap = await adminDb
      .collection("orders")
      .where("userId", "==", user.uid)
      .where("paymentStatus", "==", "verified")
      .get();

    const hasVerifiedPurchase = ordersSnap.docs.some((doc) => {
      const order = doc.data() || {};
      const isVerified =
        String(order.paymentStatus || "").toLowerCase() === "verified" ||
        String(order.status || "").toLowerCase() === "verified";
      if (!isVerified) return false;
      const items = Array.isArray(order.items) ? order.items : [];
      return items.some((it) => it.gameId === gameId || it.id === gameId);
    });

    if (!hasVerifiedPurchase) {
      return res.status(403).json({
        error: "Only customers with a verified purchase of this game can review it.",
      });
    }

    const reviewId = `${gameId}_${user.uid}`;
    const ref = adminDb.collection("reviews").doc(reviewId);
    const existing = await ref.get();
    if (existing.exists) {
      return res
        .status(409)
        .json({ error: "You have already reviewed this game." });
    }

    await ref.set({
      gameId,
      userId: user.uid,
      userName: user.name || user.email?.split("@")[0] || "Verified Buyer",
      rating,
      comment,
      verifiedPurchase: true,
      status: "published",
      reportedCount: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    await delCachedPrefix(`reviews:${gameId}:`);

    return res.status(201).json({ ok: true, id: reviewId });
  } catch (error) {
    console.error("Create review failed:", error);
    return res.status(500).json({ error: "Could not submit review." });
  }
});

// POST /api/reviews/:reviewId/report
router.post("/:reviewId/report", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid) {
      return res.status(401).json({ error: "Please sign in to report a review." });
    }

    const { reviewId } = req.params;
    const ref = adminDb.collection("reviews").doc(reviewId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Review not found." });
    }

    await ref.update({
      reportedCount: FieldValue.increment(1),
      lastReportedBy: user.uid,
      lastReportedAt: FieldValue.serverTimestamp(),
    });

    return res.json({ ok: true });
  } catch (error) {
    console.error("Report review failed:", error);
    return res.status(500).json({ error: "Could not report review." });
  }
});

export default router;
