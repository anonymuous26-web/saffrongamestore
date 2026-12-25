import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { serializeFirestoreValue } from "../../lib/serialize.js";
import { recordAdminAudit } from "../../lib/audit.js";
import { delCachedPrefix } from "../../lib/cache.js";

const router = express.Router();
const bundlesCol = () => adminDb.collection("bundles");

// GET /api/admin/bundles
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const snap = await bundlesCol().orderBy("createdAt", "desc").get();
    const bundles = snap.docs.map((doc) => ({
      id: doc.id,
      ...serializeFirestoreValue(doc.data()),
    }));
    return res.json({ bundles });
  } catch (error) {
    console.error("Admin load bundles failed:", error);
    return res.status(500).json({ error: "Unable to load bundles." });
  }
});

// POST /api/admin/bundles
router.post("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const body = req.body || {};
    const title = String(body.title || "").trim().slice(0, 120);
    const description = String(body.description || "").trim().slice(0, 500);
    const imageUrl = String(body.imageUrl || "").trim().slice(0, 500);
    const bundlePrice = Number(body.bundlePrice);
    const gameIds = Array.isArray(body.gameIds)
      ? [...new Set(body.gameIds.map((id) => String(id).trim()).filter(Boolean))]
      : [];

    if (!title || gameIds.length < 2 || !Number.isFinite(bundlePrice) || bundlePrice <= 0) {
      return res.status(400).json({
        error: "Provide a bundle title, at least 2 games, and a positive bundle price.",
      });
    }

    const ref = bundlesCol().doc();
    await ref.set({
      title,
      description,
      imageUrl,
      gameIds,
      bundlePrice: Math.round(bundlePrice * 100) / 100,
      isActive: body.isActive !== false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "create_bundle",
      targetType: "bundle",
      targetId: ref.id,
      summary: `Created bundle "${title}" (₹${bundlePrice}) with ${gameIds.length} games`,
    });
    await delCachedPrefix("bundles:");

    return res.status(201).json({ ok: true, id: ref.id });
  } catch (error) {
    console.error("Create bundle failed:", error);
    return res.status(500).json({ error: "Unable to create bundle." });
  }
});

// PATCH /api/admin/bundles/:bundleId
router.patch("/:bundleId", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const { bundleId } = req.params;
  if (!bundleId || bundleId.includes("/")) {
    return res.status(400).json({ error: "Invalid bundle ID." });
  }

  try {
    const ref = bundlesCol().doc(bundleId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Bundle not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: FieldValue.serverTimestamp() };
    if (typeof body.isActive === "boolean") updates.isActive = body.isActive;
    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim().slice(0, 120);
    }
    if (typeof body.description === "string") {
      updates.description = body.description.trim().slice(0, 500);
    }
    if (typeof body.imageUrl === "string") {
      updates.imageUrl = body.imageUrl.trim().slice(0, 500);
    }
    if (body.bundlePrice != null && Number(body.bundlePrice) > 0) {
      updates.bundlePrice = Math.round(Number(body.bundlePrice) * 100) / 100;
    }
    if (Array.isArray(body.gameIds) && body.gameIds.length >= 2) {
      updates.gameIds = [
        ...new Set(body.gameIds.map((id) => String(id).trim()).filter(Boolean)),
      ];
    }

    await ref.update(updates);
    await delCachedPrefix("bundles:");
    return res.json({ ok: true, id: bundleId });
  } catch (error) {
    console.error("Update bundle failed:", error);
    return res.status(500).json({ error: "Unable to update bundle." });
  }
});

// DELETE /api/admin/bundles/:bundleId
router.delete("/:bundleId", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const { bundleId } = req.params;
  try {
    await bundlesCol().doc(bundleId).delete();
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "delete_bundle",
      targetType: "bundle",
      targetId: bundleId,
      summary: `Deleted bundle ${bundleId}`,
    });
    await delCachedPrefix("bundles:");
    return res.json({ ok: true });
  } catch (error) {
    console.error("Delete bundle failed:", error);
    return res.status(500).json({ error: "Unable to delete bundle." });
  }
});

export default router;
