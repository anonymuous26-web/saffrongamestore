import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { recordAdminAudit } from "../../lib/audit.js";
import { delCachedPrefix } from "../../lib/cache.js";

const router = express.Router();

function cleanVariants(rawVariants, fallbackPrice, fallbackPlatform) {
  if (!Array.isArray(rawVariants) || rawVariants.length === 0) return [];
  return rawVariants
    .map((v, idx) => {
      if (!v || typeof v !== "object") return null;
      const label = String(v.label || v.edition || `Edition ${idx + 1}`)
        .trim()
        .slice(0, 80);
      const price = Number(v.price ?? fallbackPrice);
      const stockCount = Number(v.stockCount ?? 0);
      if (!label || !Number.isFinite(price) || price < 0) return null;
      const origPrice = Number(v.originalPrice);
      return {
        id: String(v.id || `var-${idx + 1}`)
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, "")
          .slice(0, 40) || `var-${idx + 1}`,
        label,
        platform: String(v.platform || fallbackPlatform || "PC")
          .trim()
          .slice(0, 40),
        edition: String(v.edition || label).trim().slice(0, 60),
        price: Math.round(price * 100) / 100,
        originalPrice:
          Number.isFinite(origPrice) && origPrice > price
            ? Math.round(origPrice * 100) / 100
            : null,
        stockCount: Number.isInteger(stockCount) && stockCount >= 0 ? stockCount : 0,
        deliveryTerms: String(v.deliveryTerms || "").trim().slice(0, 200),
        available: v.available !== false,
      };
    })
    .filter(Boolean)
    .slice(0, 12);
}

function cleanGame(input) {
  if (!input || typeof input !== "object") return null;
  const title = String(input.title || "").trim();
  const description = String(input.description || "").trim();
  const category = String(input.category || "").trim();
  const price = Number(input.price);
  const stockCount = Number(input.stockCount);
  const imageUrl = String(input.imageUrl || "").trim();
  if (!title || !description || !category || !imageUrl) return null;
  if (
    !Number.isFinite(price) ||
    price < 0 ||
    !Number.isInteger(stockCount) ||
    stockCount < 0
  ) {
    return null;
  }

  const platform = String(input.platform || "PC").trim().slice(0, 40);
  const edition = String(input.edition || "Standard").trim().slice(0, 60);
  const publisher = String(input.publisher || "").trim().slice(0, 80);
  const rawYear = Number(input.releaseYear);
  const releaseYear =
    Number.isInteger(rawYear) && rawYear >= 1980 && rawYear <= 2035
      ? rawYear
      : null;
  const origPriceNum = Number(input.originalPrice);
  const originalPrice =
    Number.isFinite(origPriceNum) && origPriceNum > price
      ? Math.round(origPriceNum * 100) / 100
      : null;

  const screenshots = Array.isArray(input.screenshots)
    ? input.screenshots
        .map((u) => String(u || "").trim())
        .filter((u) => u.startsWith("http"))
        .slice(0, 8)
    : [];

  const trailerUrl = String(input.trailerUrl || "").trim().slice(0, 300);
  const deliveryTerms = String(input.deliveryTerms || "").trim().slice(0, 400);
  const requirements = String(input.requirements || "").trim().slice(0, 1000);
  const variants = cleanVariants(input.variants, price, platform);

  return {
    title,
    description,
    category,
    platform,
    edition,
    publisher,
    releaseYear,
    price,
    originalPrice,
    stockCount,
    imageUrl,
    screenshots,
    trailerUrl,
    deliveryTerms,
    requirements,
    variants,
    featured: input.featured === true,
    draft: input.draft === true,
    upcoming: input.upcoming === true,
  };
}

// POST /api/admin/games
router.post("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const body = req.body || {};
    const game = cleanGame(body.game);
    if (!game) {
      return res.status(400).json({
        error:
          "Enter a title, description, category, valid price and stock count, and upload an image.",
      });
    }
    const ref = adminDb.collection("games").doc();
    await ref.set({
      ...game,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "create_game",
      targetType: "game",
      targetId: ref.id,
      summary: `Created game "${game.title}" (₹${game.price})`,
    });
    await delCachedPrefix("games:");
    return res.status(201).json({ ok: true, gameId: ref.id });
  } catch (error) {
    console.error("Admin create game failed:", error);
    return res.status(500).json({
      error:
        "The game could not be created. Check server Firebase Admin configuration.",
    });
  }
});

// POST /api/admin/games/bulk
router.post("/bulk", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0 || items.length > 50) {
      return res
        .status(400)
        .json({ error: "Provide between 1 and 50 games for bulk update." });
    }

    const batch = adminDb.batch();
    let updatedCount = 0;

    for (const item of items) {
      const gameId = String(item?.id || "").trim();
      if (!gameId || gameId.includes("/")) continue;
      const update = { updatedAt: FieldValue.serverTimestamp() };
      if (item.price !== undefined) {
        const p = Number(item.price);
        if (!Number.isFinite(p) || p < 0) continue;
        update.price = Math.round(p * 100) / 100;
      }
      if (item.originalPrice !== undefined) {
        const op = Number(item.originalPrice);
        update.originalPrice =
          Number.isFinite(op) && op > 0 ? Math.round(op * 100) / 100 : null;
      }
      if (item.stockCount !== undefined) {
        const s = Number(item.stockCount);
        if (!Number.isInteger(s) || s < 0) continue;
        update.stockCount = s;
      }
      batch.update(adminDb.collection("games").doc(gameId), update);
      updatedCount += 1;
    }

    if (updatedCount === 0) {
      return res.status(400).json({ error: "No valid updates supplied." });
    }

    await batch.commit();
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "bulk_update_games",
      targetType: "game",
      targetId: "bulk",
      summary: `Bulk updated price/stock on ${updatedCount} games`,
    });

    await delCachedPrefix("games:");
    return res.json({ ok: true, updatedCount });
  } catch (error) {
    console.error("Bulk game update failed:", error);
    return res.status(500).json({ error: "Bulk update failed." });
  }
});

// PATCH /api/admin/games
router.patch("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const body = req.body || {};
    const gameId = String(body.gameId || "").trim();
    if (!gameId || gameId.includes("/")) {
      return res.status(400).json({ error: "Invalid game ID." });
    }

    const ref = adminDb.collection("games").doc(gameId);
    const existing = await ref.get();
    if (!existing.exists) {
      return res.status(404).json({ error: "This game no longer exists." });
    }

    if (body.updates && typeof body.updates === "object") {
      const updates = {};
      for (const field of ["featured", "draft", "upcoming"]) {
        if (typeof body.updates[field] === "boolean") {
          updates[field] = body.updates[field];
        }
      }
      if (Object.keys(updates).length === 0) {
        return res
          .status(400)
          .json({ error: "No valid game status was supplied." });
      }
      await ref.update({
        ...updates,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return res.json({ ok: true, gameId, updates });
    }

    const game = cleanGame(body.game);
    if (!game) {
      return res.status(400).json({ error: "Invalid game details." });
    }
    await ref.set(
      { ...game, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "update_game",
      targetType: "game",
      targetId: gameId,
      summary: `Updated game "${game.title}"`,
    });
    await delCachedPrefix("games:");
    return res.json({ ok: true, gameId });
  } catch (error) {
    console.error("Admin update game failed:", error);
    return res.status(500).json({
      error:
        "The game could not be updated. Check server Firebase Admin configuration.",
    });
  }
});

// DELETE /api/admin/games
router.delete("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const gameId = String(req.query.gameId || req.body?.gameId || "").trim();
    if (!gameId || gameId.includes("/")) {
      return res.status(400).json({ error: "Invalid game ID." });
    }
    await adminDb.collection("games").doc(gameId).delete();
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "delete_game",
      targetType: "game",
      targetId: gameId,
      summary: `Deleted game ${gameId}`,
    });
    await delCachedPrefix("games:");
    return res.json({ ok: true, gameId });
  } catch (error) {
    console.error("Admin delete game failed:", error);
    return res.status(500).json({ error: "The game could not be deleted." });
  }
});

export default router;
