import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { serializeFirestoreValue } from "../../lib/serialize.js";
import { recordAdminAudit } from "../../lib/audit.js";

const router = express.Router();

// GET /api/admin/reviews
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const rawLimit = Number(req.query.limit) || 40;
    const pageLimit = Math.max(1, Math.min(100, rawLimit));
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor.trim() : "";

    let q = adminDb.collection("reviews").orderBy("reportedCount", "desc");
    if (cursor) {
      const cursorSnap = await adminDb.collection("reviews").doc(cursor).get();
      if (cursorSnap.exists) {
        q = q.startAfter(cursorSnap);
      }
    }

    const snap = await q.limit(pageLimit + 1).get();
    const hasMore = snap.docs.length > pageLimit;
    const pageDocs = snap.docs.slice(0, pageLimit);
    const reviews = pageDocs.map((doc) => ({
      id: doc.id,
      ...serializeFirestoreValue(doc.data()),
    }));
    return res.json({
      reviews,
      hasMore,
      nextCursor: hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null,
    });
  } catch (error) {
    console.error("Admin load reviews failed:", error);
    return res.status(500).json({ error: "Unable to load reviews." });
  }
});

// PATCH /api/admin/reviews/:reviewId
router.patch("/:reviewId", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const { reviewId } = req.params;
  const status = req.body?.status;
  if (!["published", "hidden"].includes(status)) {
    return res.status(400).json({ error: "Status must be published or hidden." });
  }

  try {
    await adminDb.collection("reviews").doc(reviewId).update({
      status,
      moderatedBy: auth.user.uid,
      moderatedAt: FieldValue.serverTimestamp(),
    });
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "moderate_review",
      targetType: "review",
      targetId: reviewId,
      summary: `Set review ${reviewId} status to ${status}`,
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Moderate review failed:", error);
    return res.status(500).json({ error: "Unable to update review." });
  }
});

export default router;
