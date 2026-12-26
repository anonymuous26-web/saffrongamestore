import express from "express";
import { adminDb, verifyRequestUser } from "../lib/firebaseAdmin.js";
import {
  evaluateCoupon,
  normalizeCouponCode,
  roundMoney,
} from "../lib/couponEngine.js";
import { calculatePcCombo } from "../lib/pcCombo.js";

const router = express.Router();

const MAX_ITEMS = 30;
const MAX_QUANTITY_PER_GAME = 10;
const MAX_GAME_ID_LENGTH = 150;

const COUPONS_COLLECTION = "coupons";
const GAMES_COLLECTION = "games";
const BUNDLES_COLLECTION = "bundles";

function jsonResponse(res, data, status = 200) {
  return res
    .status(status)
    .set("Cache-Control", "no-store, max-age=0")
    .json(data);
}

function jsonError(res, message, status = 400) {
  return jsonResponse(res, { valid: false, error: message }, status);
}

// POST /api/promos/validate
router.post("/validate", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid) {
      return jsonError(res, "Please sign in to apply a promo code.", 401);
    }

    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError(res, "Invalid request body.", 400);
    }

    const code = normalizeCouponCode(body.code || body.promoCode);
    if (!code || !/^[A-Z0-9_-]{3,30}$/.test(code)) {
      return jsonError(res, "Enter a valid promo code.", 400);
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > MAX_ITEMS) {
      return jsonError(
        res,
        "Your cart is empty or contains too many items.",
        400
      );
    }

    const bundleIds = new Set();
    const gameIds = new Set();

    for (const item of rawItems) {
      const qty = Number(item?.quantity);
      if (!Number.isSafeInteger(qty) || qty < 1 || qty > MAX_QUANTITY_PER_GAME) {
        return jsonError(
          res,
          `Quantity must be between 1 and ${MAX_QUANTITY_PER_GAME}.`,
          400
        );
      }

      if (item?.bundleId) {
        const bId = String(item.bundleId).trim();
        if (!bId || bId.includes("/")) {
          return jsonError(res, "Invalid bundle item.", 400);
        }
        bundleIds.add(bId);
      } else {
        const gameId = String(
          item?.gameId ?? item?.productId ?? item?.id ?? ""
        ).trim();
        if (!gameId || gameId.length > MAX_GAME_ID_LENGTH || gameId.includes("/")) {
          return jsonError(res, "One or more cart items are invalid.", 400);
        }
        gameIds.add(gameId);
      }
    }

    // Batch fetch all needed bundles, games, coupon, and redemption in parallel (no N+1)
    const bundleRefs = [...bundleIds].map((id) =>
      adminDb.collection(BUNDLES_COLLECTION).doc(id)
    );
    const gameRefs = [...gameIds].map((id) =>
      adminDb.collection(GAMES_COLLECTION).doc(id)
    );
    const redemptionId = `${code}_${user.uid}`;

    const [bundleSnaps, gameSnaps, couponDoc, redemptionDoc] = await Promise.all([
      bundleRefs.length ? adminDb.getAll(...bundleRefs) : Promise.resolve([]),
      gameRefs.length ? adminDb.getAll(...gameRefs) : Promise.resolve([]),
      adminDb.collection(COUPONS_COLLECTION).doc(code).get(),
      adminDb.collection("couponRedemptions").doc(redemptionId).get(),
    ]);

    const bundleMap = new Map(bundleSnaps.map((s) => [s.id, s]));
    const gameMap = new Map(gameSnaps.map((s) => [s.id, s]));

    const resolvedItems = [];
    for (const item of rawItems) {
      const qty = Number(item.quantity);
      if (item?.bundleId) {
        const bSnap = bundleMap.get(String(item.bundleId).trim());
        if (!bSnap?.exists || bSnap.data()?.isActive === false) {
          return jsonError(res, "A bundle in your cart is unavailable.", 400);
        }
        const price = Number(bSnap.data().bundlePrice);
        resolvedItems.push({
          gameId: bSnap.id,
          bundleId: bSnap.id,
          platform: "Bundle",
          quantity: qty,
          subtotal: roundMoney(price * qty),
        });
        continue;
      }

      const gameId = String(
        item?.gameId ?? item?.productId ?? item?.id ?? ""
      ).trim();
      const gSnap = gameMap.get(gameId);
      if (!gSnap?.exists) {
        return jsonError(res, "A game in your cart is no longer available.", 400);
      }
      const game = gSnap.data() || {};
      let unitPrice = Number(game.price);
      let platform = game.platform || "PC";

      if (item?.variantId && Array.isArray(game.variants)) {
        const v = game.variants.find((vr) => vr.id === item.variantId);
        if (!v) {
          return jsonError(res, "Selected edition/variant is unavailable.", 400);
        }
        unitPrice = Number(v.price);
        if (v.platform) platform = v.platform;
      }

      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return jsonError(res, "A game has an invalid price.", 400);
      }

      resolvedItems.push({
        gameId,
        platform,
        unitPrice,
        quantity: qty,
        subtotal: roundMoney(unitPrice * qty),
      });
    }

    const subtotal = roundMoney(
      resolvedItems.reduce((sum, it) => sum + it.subtotal, 0)
    );
    const pcCombo = calculatePcCombo(resolvedItems);
    const subtotalAfterCombo = roundMoney(subtotal - pcCombo.comboDiscount);

    const userRedemptionCount = redemptionDoc.exists
      ? Number(redemptionDoc.data()?.count) || 0
      : 0;

    const evaluation = evaluateCoupon({
      couponDoc,
      submittedCode: code,
      items: resolvedItems,
      subtotal: subtotalAfterCombo,
      userRedemptionCount,
    });

    if (!evaluation.ok) {
      return jsonError(res, evaluation.error, 400);
    }

    const finalTotal = roundMoney(subtotal - evaluation.discountAmount);

    return jsonResponse(res, {
      valid: true,
      code: evaluation.code,
      discountType: evaluation.discountType,
      discountPercent: evaluation.discountPercent,
      discountPercentage: evaluation.discountPercent,
      discountAmount: evaluation.discountAmount,
      subtotal,
      finalTotal,
      isMaster: evaluation.isMaster,
      message:
        evaluation.discountType === "flat"
          ? `${evaluation.code} applied — ₹${evaluation.discountAmount} off`
          : `${evaluation.code} applied — ${evaluation.discountPercent}% off (₹${evaluation.discountAmount} saved)`,
    });
  } catch (error) {
    console.error("Promo validation failed:", error);
    return jsonError(res, "Unable to validate promo code right now.", 500);
  }
});

export default router;
