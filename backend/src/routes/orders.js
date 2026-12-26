import { createHash } from "node:crypto";
import express from "express";
import multer from "multer";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb, adminStorage, verifyRequestUser } from "../lib/firebaseAdmin.js";
import { serializeFirestoreValue, toMillis } from "../lib/serialize.js";
import { evaluateCoupon, normalizeCouponCode, roundMoney } from "../lib/couponEngine.js";
import { calculatePcCombo } from "../lib/pcCombo.js";
import { restoreOrderStockInTx } from "../lib/inventory.js";
import { delCachedPrefix } from "../lib/cache.js";

const router = express.Router();

const MAX_ITEMS = 30;
const MAX_QUANTITY_PER_ITEM = 10;
const MAX_GAME_ID_LENGTH = 150;
const MAX_TITLE_LENGTH = 200;
const PAYMENT_WINDOW_MS = 3 * 60 * 1000;

const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const UTR_PATTERN = /^[A-Z0-9-]{8,35}$/;

const ORDERS_COLLECTION = "orders";
const GAMES_COLLECTION = "games";
const COUPONS_COLLECTION = "coupons";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SCREENSHOT_BYTES },
});

class OrderValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "OrderValidationError";
    this.status = status;
  }
}

function money(value) {
  if (!Number.isFinite(value)) {
    throw new OrderValidationError("The order amount is invalid.");
  }

  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizePromoCode(value) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

function validGameId(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= MAX_GAME_ID_LENGTH &&
    !value.includes("/") &&
    !value.includes("\\")
  );
}

function getCartGameId(item) {
  return item?.gameId ?? item?.productId ?? item?.id;
}

function getExpiryMillis(value) {
  if (value == null) return null;

  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if (typeof value === "string" || typeof value === "number") {
    const result = new Date(value).getTime();
    return Number.isFinite(result) ? result : NaN;
  }

  return NaN;
}

function validateCartItems(items) {
  if (
    !Array.isArray(items) ||
    items.length < 1 ||
    items.length > MAX_ITEMS
  ) {
    throw new OrderValidationError(
      "Your cart is empty or contains too many items."
    );
  }

  const quantities = new Map();

  for (const item of items) {
    const rawGameId = getCartGameId(item);

    if (!validGameId(rawGameId)) {
      throw new OrderValidationError(
        "One or more cart items are invalid."
      );
    }

    const gameId = rawGameId.trim();
    const quantity = item.quantity;

    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY_PER_ITEM
    ) {
      throw new OrderValidationError(
        `Quantity must be between 1 and ${MAX_QUANTITY_PER_ITEM}.`
      );
    }

    const combined = (quantities.get(gameId) || 0) + quantity;

    if (combined > MAX_QUANTITY_PER_ITEM) {
      throw new OrderValidationError(
        `A game cannot be ordered more than ${MAX_QUANTITY_PER_ITEM} times.`
      );
    }

    quantities.set(gameId, combined);
  }

  return quantities;
}

function validateCouponSnapshot(snapshot, submittedCode, nowMillis) {
  if (!snapshot?.exists) {
    throw new OrderValidationError("The promo code is invalid or expired.");
  }

  const coupon = snapshot.data() || {};
  const code = normalizePromoCode(coupon.code || snapshot.id);
  const discountPercent = Number(coupon.discountPercent);

  if (
    code !== submittedCode ||
    coupon.isActive !== true ||
    !Number.isInteger(discountPercent) ||
    discountPercent < 1 ||
    discountPercent > 99
  ) {
    throw new OrderValidationError("The promo code is invalid or expired.");
  }

  if (coupon.expiresAt != null) {
    const expiryMillis = getExpiryMillis(coupon.expiresAt);

    if (
      !Number.isFinite(expiryMillis) ||
      expiryMillis <= nowMillis
    ) {
      throw new OrderValidationError("The promo code is invalid or expired.");
    }
  }

  return { code, discountPercent };
}

function calculateTotals(items, discountPercent) {
  const subtotal = money(
    items.reduce((sum, item) => sum + item.subtotal, 0)
  );

  if (subtotal <= 0) {
    throw new OrderValidationError(
      "The order total must be greater than zero."
    );
  }

  const discountAmount = money(
    subtotal * (discountPercent / 100)
  );

  const totalAmount = money(subtotal - discountAmount);

  if (totalAmount <= 0) {
    throw new OrderValidationError(
      "The final order amount must be greater than zero."
    );
  }

  return { subtotal, discountAmount, totalAmount };
}

const normalizeUtr = (value) =>
  String(value || "").trim().toUpperCase().replace(/\s+/g, "");
const claimId = (utr) => createHash("sha256").update(utr).digest("hex");

// POST /api/orders
router.post("/", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);

    if (!user?.uid) {
      return res
        .status(401)
        .json({ error: "Please sign in before placing an order." });
    }

    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Invalid request body." });
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length < 1 || rawItems.length > MAX_ITEMS) {
      return res
        .status(400)
        .json({ error: "Your cart is empty or contains too many items." });
    }

    // Normalize requested lines (supporting game + optional variantId, or bundleId)
    const normalizedLines = [];
    for (const item of rawItems) {
      const quantity = Number(item?.quantity);
      if (
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > MAX_QUANTITY_PER_ITEM
      ) {
        return res.status(400).json({
          error: `Quantity must be between 1 and ${MAX_QUANTITY_PER_ITEM}.`,
        });
      }

      if (item?.bundleId) {
        const bundleId = String(item.bundleId).trim();
        if (!bundleId || bundleId.includes("/")) {
          return res.status(400).json({ error: "Invalid bundle item." });
        }
        normalizedLines.push({ type: "bundle", bundleId, quantity });
      } else {
        const rawGameId = getCartGameId(item);
        if (!validGameId(rawGameId)) {
          return res
            .status(400)
            .json({ error: "One or more cart items are invalid." });
        }
        const gameId = rawGameId.trim();
        const variantId = item?.variantId ? String(item.variantId).trim() : null;
        normalizedLines.push({ type: "game", gameId, variantId, quantity });
      }
    }

    const suppliedPromoCode = normalizeCouponCode(body.promoCode);
    if (
      suppliedPromoCode &&
      !/^[A-Z0-9_-]{3,30}$/.test(suppliedPromoCode)
    ) {
      return res.status(400).json({ error: "The promo code format is invalid." });
    }

    const rawIdemKey = String(
      req.headers["idempotency-key"] || body.idempotencyKey || ""
    ).trim();
    if (rawIdemKey && !/^[A-Za-z0-9_:-]{8,80}$/.test(rawIdemKey)) {
      return res.status(400).json({ error: "Invalid Idempotency-Key format." });
    }

    const orderRef = adminDb.collection(ORDERS_COLLECTION).doc();
    const idemRef = rawIdemKey
      ? adminDb
          .collection("idempotencyKeys")
          .doc(`${user.uid}_${rawIdemKey}`)
      : null;
    const couponRef = suppliedPromoCode
      ? adminDb.collection(COUPONS_COLLECTION).doc(suppliedPromoCode)
      : null;
    const redemptionRef = suppliedPromoCode
      ? adminDb
          .collection("couponRedemptions")
          .doc(`${suppliedPromoCode}_${user.uid}`)
      : null;

    const now = Timestamp.now();
    const paymentExpiresAt = Timestamp.fromMillis(
      now.toMillis() + PAYMENT_WINDOW_MS
    );

    const createdOrder = await adminDb.runTransaction(async (transaction) => {
      if (idemRef) {
        const existingIdem = await transaction.get(idemRef);
        if (existingIdem.exists && existingIdem.data()?.response) {
          return {
            ...existingIdem.data().response,
            idempotentReplay: true,
          };
        }
      }

      const couponSnapshot = couponRef ? await transaction.get(couponRef) : null;
      const redemptionSnapshot = redemptionRef
        ? await transaction.get(redemptionRef)
        : null;

      // Collect all game IDs and bundle IDs needed
      const bundleIds = [
        ...new Set(
          normalizedLines
            .filter((l) => l.type === "bundle")
            .map((l) => l.bundleId)
        ),
      ];
      const bundleSnapshots = new Map();
      if (bundleIds.length > 0) {
        const bRefs = bundleIds.map((bId) => adminDb.collection("bundles").doc(bId));
        const bSnaps =
          typeof transaction.getAll === "function"
            ? await transaction.getAll(...bRefs)
            : await Promise.all(bRefs.map((ref) => transaction.get(ref)));
        bSnaps.forEach((bSnap, idx) => {
          if (!bSnap.exists || bSnap.data()?.isActive === false) {
            throw new OrderValidationError(
              "A bundle in your cart is no longer available."
            );
          }
          bundleSnapshots.set(bundleIds[idx], bSnap);
        });
      }

      const neededGameIds = new Set(
        normalizedLines.filter((l) => l.type === "game").map((l) => l.gameId)
      );
      for (const bSnap of bundleSnapshots.values()) {
        const gIds = Array.isArray(bSnap.data()?.gameIds)
          ? bSnap.data().gameIds
          : [];
        gIds.forEach((id) => neededGameIds.add(id));
      }

      const gameDocs = new Map();
      if (neededGameIds.size > 0) {
        const gameIdList = [...neededGameIds];
        const gRefs = gameIdList.map((gId) =>
          adminDb.collection(GAMES_COLLECTION).doc(gId)
        );
        const gSnaps =
          typeof transaction.getAll === "function"
            ? await transaction.getAll(...gRefs)
            : await Promise.all(gRefs.map((ref) => transaction.get(ref)));
        gSnaps.forEach((gSnap, idx) => {
          if (!gSnap.exists) {
            throw new OrderValidationError(
              "A game in your cart is no longer available. Refresh your cart."
            );
          }
          gameDocs.set(gameIdList[idx], gSnap);
        });
      }

      // Track stock deductions per game/variant inside this transaction
      const gameStockUpdates = new Map();
      const orderItems = [];

      for (const line of normalizedLines) {
        if (line.type === "bundle") {
          const bSnap = bundleSnapshots.get(line.bundleId);
          const bundle = bSnap.data() || {};
          const bundlePrice = money(Number(bundle.bundlePrice));
          if (bundlePrice <= 0) {
            throw new OrderValidationError("Bundle price is invalid.");
          }

          const includedIds = Array.isArray(bundle.gameIds)
            ? bundle.gameIds
            : [];
          for (const gId of includedIds) {
            const gSnap = gameDocs.get(gId);
            const g = gSnap.data() || {};
            if (g.available === false || g.draft === true) {
              throw new OrderValidationError(
                `${g.title || "A game"} in this bundle is currently unavailable.`
              );
            }
            if (g.stockCount != null && g.stockCount !== "") {
              const current =
                gameStockUpdates.get(gId)?.stockCount ?? Number(g.stockCount);
              if (!Number.isSafeInteger(current) || current < line.quantity) {
                throw new OrderValidationError(
                  `${g.title || "A game"} in this bundle does not have enough stock.`
                );
              }
              gameStockUpdates.set(gId, {
                ...(gameStockUpdates.get(gId) || {}),
                stockCount: current - line.quantity,
              });
            }
          }

          orderItems.push({
            gameId: bSnap.id,
            bundleId: bSnap.id,
            bundleGameIds: includedIds,
            title: String(bundle.title || "Game Bundle").slice(0, MAX_TITLE_LENGTH),
            platform: "Bundle",
            edition: `${includedIds.length} Games`,
            price: bundlePrice,
            unitPrice: bundlePrice,
            quantity: line.quantity,
            subtotal: money(bundlePrice * line.quantity),
          });
          continue;
        }

        const gSnap = gameDocs.get(line.gameId);
        const game = gSnap.data() || {};
        if (
          game.available === false ||
          game.inStock === false ||
          game.active === false ||
          game.isActive === false
        ) {
          throw new OrderValidationError(
            `${game.title || "A game"} is currently unavailable.`
          );
        }

        let unitPrice = Number(game.price);
        let variantLabel = null;
        let platform = game.platform || "PC";
        let edition = game.edition || "Standard";

        if (line.variantId) {
          const variants = Array.isArray(game.variants) ? [...game.variants] : [];
          const vIndex = variants.findIndex((v) => v.id === line.variantId);
          if (vIndex === -1 || variants[vIndex].available === false) {
            throw new OrderValidationError(
              `Selected option for ${game.title || "game"} is unavailable.`
            );
          }
          const v = variants[vIndex];
          unitPrice = Number(v.price);
          variantLabel = v.label || v.edition || line.variantId;
          platform = v.platform || platform;
          edition = v.edition || variantLabel;

          if (v.stockCount != null && v.stockCount !== "") {
            const pendingVariants =
              gameStockUpdates.get(line.gameId)?.variants ||
              variants.map((item) => ({ ...item }));
            const curStock = Number(pendingVariants[vIndex].stockCount);
            if (!Number.isSafeInteger(curStock) || curStock < line.quantity) {
              throw new OrderValidationError(
                `${game.title || "A game"} (${variantLabel}) does not have enough stock.`
              );
            }
            pendingVariants[vIndex].stockCount = curStock - line.quantity;
            gameStockUpdates.set(line.gameId, {
              ...(gameStockUpdates.get(line.gameId) || {}),
              variants: pendingVariants,
            });
          }
        } else if (game.stockCount != null && game.stockCount !== "") {
          const curStock =
            gameStockUpdates.get(line.gameId)?.stockCount ??
            Number(game.stockCount);
          if (!Number.isSafeInteger(curStock) || curStock < line.quantity) {
            throw new OrderValidationError(
              `${game.title || "A game"} does not have enough stock.`
            );
          }
          gameStockUpdates.set(line.gameId, {
            ...(gameStockUpdates.get(line.gameId) || {}),
            stockCount: curStock - line.quantity,
          });
        }

        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          throw new OrderValidationError(
            "A game has an invalid price. Please contact support."
          );
        }

        const price = money(unitPrice);
        const subtotal = money(price * line.quantity);
        orderItems.push({
          gameId: line.gameId,
          variantId: line.variantId || null,
          variantLabel,
          title: String(game.title || game.name || "Game").slice(
            0,
            MAX_TITLE_LENGTH
          ),
          platform,
          edition,
          price,
          unitPrice: price,
          quantity: line.quantity,
          subtotal,
        });
      }

      const subtotal = money(
        orderItems.reduce((sum, item) => sum + item.subtotal, 0)
      );
      if (subtotal <= 0) {
        throw new OrderValidationError("The order total must be greater than zero.");
      }

      const pcCombo = calculatePcCombo(orderItems);
      const comboDiscount = pcCombo.comboDiscount;
      const subtotalAfterCombo = roundMoney(subtotal - comboDiscount);

      let appliedPromoCode = null;
      let discountPercent = 0;
      let promoDiscount = 0;

      if (suppliedPromoCode) {
        const userRedemptionCount = redemptionSnapshot?.exists
          ? Number(redemptionSnapshot.data()?.count) || 0
          : 0;
        const evalResult = evaluateCoupon({
          couponDoc: couponSnapshot,
          submittedCode: suppliedPromoCode,
          items: orderItems,
          subtotal: subtotalAfterCombo,
          userRedemptionCount,
          nowMillis: now.toMillis(),
        });

        if (!evalResult.ok) {
          throw new OrderValidationError(evalResult.error);
        }

        appliedPromoCode = evalResult.code;
        discountPercent = evalResult.discountPercent;
        promoDiscount = evalResult.discountAmount;

        transaction.update(couponRef, {
          usedCount: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp(),
        });

        transaction.set(
          redemptionRef,
          {
            code: appliedPromoCode,
            userId: user.uid,
            count: userRedemptionCount + 1,
            lastUsedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }

      const discountAmount = roundMoney(comboDiscount + promoDiscount);
      const totalAmount = roundMoney(subtotal - discountAmount);
      if (totalAmount <= 0) {
        throw new OrderValidationError(
          "The final order amount must be greater than zero."
        );
      }

      // Apply atomic stock reservations
      for (const [gId, stockPatch] of gameStockUpdates.entries()) {
        transaction.update(adminDb.collection(GAMES_COLLECTION).doc(gId), {
          ...stockPatch,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      for (const item of orderItems) {
        if (item.bundleId) continue;
        transaction.set(adminDb.collection("inventoryLedger").doc(), {
          gameId: item.gameId,
          variantId: item.variantId || null,
          variantLabel: item.variantLabel || item.edition || "Standard",
          title: item.title || "Game",
          platform: item.platform || "PC",
          previousStock: null,
          newStock: null,
          delta: -Math.abs(Number(item.quantity) || 1),
          reason: `Order placed (${orderRef.id})`,
          adminUid: user.uid,
          adminEmail: user.email || null,
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      const timeline = [
        {
          status: "Order Created",
          at: now.toMillis(),
          note: "Pending manual UPI payment",
        },
      ];

      const orderData = {
        orderId: orderRef.id,
        userId: user.uid,
        userEmail: user.email || null,
        userName: user.name || user.email?.split("@")[0] || "Customer",
        items: orderItems,
        subtotal,
        comboDiscount,
        comboLabel: pcCombo.comboLabel,
        promoCodeUsed: appliedPromoCode,
        discountPercent,
        discountAmount,
        totalAmount,
        currency: "INR",
        stockReserved: gameStockUpdates.size > 0,
        stockRestored: false,

        status: "Pending",
        paymentStatus: "unverified",
        paymentMethod: "manual_upi",
        paymentReference: orderRef.id,
        timeline,

        createdAt: now,
        expiresAt: paymentExpiresAt,
        updatedAt: FieldValue.serverTimestamp(),
      };

      transaction.create(orderRef, orderData);

      const resultPayload = {
        orderId: orderRef.id,
        paymentReference: orderRef.id,
        items: orderItems,
        subtotal,
        promoCode: appliedPromoCode,
        discountPercent,
        discountAmount,
        totalAmount,
        currency: "INR",
        status: "Pending",
        paymentStatus: "unverified",
        timeline,
        expiresAt: paymentExpiresAt.toMillis(),
      };

      if (idemRef) {
        transaction.set(idemRef, {
          userId: user.uid,
          key: rawIdemKey,
          orderId: orderRef.id,
          response: resultPayload,
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      return resultPayload;
    });

    await delCachedPrefix("admin:dashboard:");
    if (!createdOrder?.idempotentReplay) {
      await delCachedPrefix("games:");
    }

    if (res.headersSent) return;
    return res
      .status(201)
      .set("Cache-Control", "no-store")
      .json(createdOrder);
  } catch (error) {
    if (res.headersSent) return;
    if (error instanceof OrderValidationError) {
      return res.status(error.status).json({ error: error.message });
    }

    console.error("Order creation failed:", error);
    return res
      .status(500)
      .json({ error: "Could not create your order. Please try again." });
  }
});

// GET /api/orders/mine?limit=20&cursor=...
router.get("/mine", async (req, res) => {
  const user = await verifyRequestUser(req);
  if (!user?.uid) {
    return res.status(401).json({ error: "Sign in required." });
  }

  try {
    const limitParam = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const cursor = String(req.query.cursor || "").trim();

    let q = adminDb
      .collection("orders")
      .where("userId", "==", user.uid)
      .orderBy("createdAt", "desc")
      .limit(limitParam + 1);

    if (cursor) {
      const cursorSnap = await adminDb.collection("orders").doc(cursor).get();
      if (cursorSnap.exists) {
        q = adminDb
          .collection("orders")
          .where("userId", "==", user.uid)
          .orderBy("createdAt", "desc")
          .startAfter(cursorSnap)
          .limit(limitParam + 1);
      }
    }

    const snap = await q.get();
    const hasMore = snap.docs.length > limitParam;
    const pageDocs = hasMore ? snap.docs.slice(0, limitParam) : snap.docs;

    const orders = pageDocs
      .filter((doc) => doc.data()?.archivedByCustomer !== true)
      .map((doc) => {
        const data = serializeFirestoreValue(doc.data());
        const hasFulfillment = Boolean(
          data?.fulfillment?.instructions || data?.fulfillment?.accessCode
        );
        // Never include fulfillment secrets in list response; customer fetches via /fulfillment
        delete data.fulfillment;
        return {
          id: doc.id,
          ...data,
          hasFulfillment,
        };
      });

    const nextCursor =
      hasMore && pageDocs.length > 0
        ? pageDocs[pageDocs.length - 1].id
        : null;

    return res.json({ orders, nextCursor, hasMore });
  } catch (error) {
    console.error("Customer order history failed:", error);
    return res.status(500).json({ error: "Could not load your orders." });
  }
});

// GET /api/orders/:orderId/fulfillment (only owning customer, only verified orders)
router.get("/:orderId/fulfillment", async (req, res) => {
  const user = await verifyRequestUser(req);
  if (!user?.uid) {
    return res.status(401).json({ error: "Sign in required." });
  }

  const { orderId } = req.params;
  if (!orderId || orderId.includes("/")) {
    return res.status(400).json({ error: "Invalid order reference." });
  }

  try {
    const snap = await adminDb.collection(ORDERS_COLLECTION).doc(orderId).get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Order not found." });
    }
    const order = snap.data() || {};
    if (order.userId !== user.uid) {
      return res.status(403).json({ error: "Access denied." });
    }
    const isVerified =
      String(order.paymentStatus || "").toLowerCase() === "verified" ||
      String(order.status || "").toLowerCase() === "verified";
    if (!isVerified) {
      return res.status(403).json({
        error: "Delivery details are only available after payment verification.",
      });
    }

    return res.set("Cache-Control", "no-store").json({
      orderId,
      fulfillment: serializeFirestoreValue(order.fulfillment || null),
    });
  } catch (error) {
    console.error("Fulfillment fetch failed:", error);
    return res.status(500).json({ error: "Could not load delivery details." });
  }
});

// POST /api/orders/:orderId/payment-submission
router.post(
  "/:orderId/payment-submission",
  (req, res, next) => {
    upload.single("screenshot")(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          return res
            .status(400)
            .json({ error: "Screenshot must be 5 MB or smaller." });
        }
        return res.status(400).json({ error: "Invalid screenshot upload." });
      }
      return next();
    });
  },
  async (req, res) => {
    let uploadedPath = null;
    try {
      const user = await verifyRequestUser(req);
      if (!user?.uid) {
        return res
          .status(401)
          .json({ error: "Please sign in to submit payment details." });
      }

      const { orderId } = req.params;
      if (!orderId || orderId.includes("/")) {
        return res.status(400).json({ error: "Invalid order reference." });
      }

      const utr = normalizeUtr(req.body?.utr);
      const screenshot = req.file;

      if (!UTR_PATTERN.test(utr)) {
        return res.status(400).json({
          error:
            "Enter a valid UPI transaction reference (8–35 letters, numbers or hyphens). ",
        });
      }

      const hasScreenshot = Boolean(screenshot && screenshot.size > 0);
      if (hasScreenshot && screenshot.size > MAX_SCREENSHOT_BYTES) {
        return res
          .status(400)
          .json({ error: "Screenshot must be 5 MB or smaller." });
      }
      if (
        hasScreenshot &&
        !["image/jpeg", "image/png", "image/webp"].includes(screenshot.mimetype)
      ) {
        return res
          .status(400)
          .json({ error: "Screenshot must be a JPG, PNG or WebP image." });
      }

      const orderRef = adminDb.collection("orders").doc(orderId);
      const claimRef = adminDb.collection("paymentUtrClaims").doc(claimId(utr));
      const orderSnap = await orderRef.get();

      if (!orderSnap.exists) {
        return res.status(404).json({ error: "Order not found." });
      }

      const order = orderSnap.data();
      if (order.userId !== user.uid) {
        return res
          .status(403)
          .json({ error: "You cannot submit payment for this order." });
      }
      if (order.paymentStatus === "verified" || order.status === "Verified") {
        return res
          .status(409)
          .json({ error: "This order is already marked as paid." });
      }
      if (
        order.paymentStatus === "awaiting_verification" ||
        order.paymentSubmission?.status === "submitted"
      ) {
        return res.status(409).json({
          error:
            "A payment submission is already awaiting review for this order.",
        });
      }
      if (
        !Number.isFinite(order.totalAmount) ||
        order.totalAmount <= 0 ||
        order.currency !== "INR"
      ) {
        return res.status(409).json({
          error: "The order amount is invalid. Please contact support.",
        });
      }

      if (hasScreenshot) {
        const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
        if (!bucketName) {
          return res.status(503).json({
            error:
              "Screenshot uploads are not configured. Remove the screenshot or contact the store.",
          });
        }
        const ext =
          screenshot.mimetype === "image/png"
            ? "png"
            : screenshot.mimetype === "image/webp"
              ? "webp"
              : "jpg";
        uploadedPath = `payment-evidence/${user.uid}/${orderId}/${Date.now()}-${claimId(utr).slice(0, 12)}.${ext}`;
        const bucket = adminStorage.bucket(bucketName);
        await bucket.file(uploadedPath).save(screenshot.buffer, {
          resumable: false,
          metadata: {
            contentType: screenshot.mimetype,
            cacheControl: "private, max-age=0, no-transform",
          },
          public: false,
        });
      }

      await adminDb.runTransaction(async (tx) => {
        const [freshOrderSnap, claimSnap] = await Promise.all([
          tx.get(orderRef),
          tx.get(claimRef),
        ]);
        if (!freshOrderSnap.exists) {
          throw Object.assign(new Error("Order not found."), { status: 404 });
        }
        const freshOrder = freshOrderSnap.data();
        if (freshOrder.userId !== user.uid) {
          throw Object.assign(
            new Error("You cannot submit payment for this order."),
            { status: 403 }
          );
        }
        if (
          freshOrder.paymentStatus === "verified" ||
          freshOrder.status === "Verified"
        ) {
          throw Object.assign(
            new Error("This order is already marked as paid."),
            { status: 409 }
          );
        }
        if (
          freshOrder.paymentStatus === "awaiting_verification" ||
          freshOrder.paymentSubmission?.status === "submitted"
        ) {
          throw Object.assign(
            new Error(
              "A payment submission is already awaiting review for this order."
            ),
            { status: 409 }
          );
        }
        if (claimSnap.exists) {
          throw Object.assign(
            new Error(
              "This transaction reference has already been submitted for another order."
            ),
            { status: 409 }
          );
        }

        tx.create(claimRef, {
          normalizedUtr: utr,
          orderId,
          userId: user.uid,
          createdAt: FieldValue.serverTimestamp(),
        });
        const prevTimeline = Array.isArray(freshOrder.timeline)
          ? freshOrder.timeline
          : [];
        tx.update(orderRef, {
          paymentStatus: "awaiting_verification",
          paymentSubmission: {
            utr,
            status: "submitted",
            screenshotPath: uploadedPath,
            submittedAt: FieldValue.serverTimestamp(),
          },
          timeline: [
            ...prevTimeline,
            {
              status: "Payment Submitted",
              at: Date.now(),
              note: `UTR ${utr} submitted for verification`,
            },
          ],
          updatedAt: FieldValue.serverTimestamp(),
        });
      });

      return res.status(200).json({
        ok: true,
        message:
          "Payment details submitted. Your order remains unpaid until an admin verifies the transaction.",
      });
    } catch (error) {
      if (uploadedPath && process.env.FIREBASE_STORAGE_BUCKET) {
        try {
          await adminStorage
            .bucket(process.env.FIREBASE_STORAGE_BUCKET)
            .file(uploadedPath)
            .delete({ ignoreNotFound: true });
        } catch {}
      }
      const status = error?.status || 500;
      if (status !== 500) {
        return res.status(status).json({ error: error.message });
      }
      console.error("Payment submission failed:", error);
      return res.status(500).json({
        error: "Could not submit payment details. Please try again.",
      });
    }
  }
);

// POST /api/orders/:orderId/cancel (20-second quick cancel window)
router.post("/:orderId/cancel", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid) {
      return res.status(401).json({ error: "Please sign in first." });
    }

    const { orderId } = req.params;
    if (!orderId || orderId.includes("/")) {
      return res.status(400).json({ error: "Invalid order reference." });
    }

    const orderRef = adminDb.collection(ORDERS_COLLECTION).doc(orderId);

    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        throw Object.assign(new Error("Order not found."), { status: 404 });
      }

      const order = snap.data() || {};
      if (order.userId !== user.uid) {
        throw Object.assign(
          new Error("You do not have permission to cancel this order."),
          { status: 403 }
        );
      }

      const pStatus = String(order.paymentStatus || "").toLowerCase();
      const oStatus = String(order.status || "").toLowerCase();

      if (pStatus === "verified" || oStatus === "verified") {
        throw Object.assign(
          new Error("Verified orders cannot be cancelled."),
          { status: 409 }
        );
      }

      if (pStatus === "cancelled" || oStatus === "cancelled") {
        throw Object.assign(
          new Error("This order is already cancelled."),
          { status: 409 }
        );
      }

      const createdMs = toMillis(order.createdAt);
      if (createdMs && Date.now() - createdMs > 25 * 1000) {
        throw Object.assign(
          new Error("The 20-second cancellation window has expired."),
          { status: 409 }
        );
      }

      const restored = await restoreOrderStockInTx(tx, order);
      const prevTimeline = Array.isArray(order.timeline) ? order.timeline : [];

      tx.update(orderRef, {
        status: "Cancelled",
        paymentStatus: "cancelled",
        stockRestored: restored ? true : Boolean(order.stockRestored),
        cancelledAt: FieldValue.serverTimestamp(),
        timeline: [
          ...prevTimeline,
          {
            status: "Cancelled",
            at: Date.now(),
            note: "Cancelled by customer within 20-second window",
          },
        ],
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return res.json({
      ok: true,
      orderId,
      status: "Cancelled",
      paymentStatus: "cancelled",
    });
  } catch (error) {
    const status = error?.status || 500;
    if (status !== 500) {
      return res.status(status).json({ error: error.message });
    }
    console.error("Cancel order failed:", error);
    return res.status(500).json({ error: "Could not cancel the order." });
  }
});

// DELETE /api/orders/:orderId (remove past order from user's history)
router.delete("/:orderId", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid) {
      return res.status(401).json({ error: "Please sign in first." });
    }

    const { orderId } = req.params;
    if (!orderId || orderId.includes("/")) {
      return res.status(400).json({ error: "Invalid order reference." });
    }

    const orderRef = adminDb.collection(ORDERS_COLLECTION).doc(orderId);
    const snap = await orderRef.get();

    if (!snap.exists) {
      return res.status(404).json({ error: "Order not found." });
    }

    const order = snap.data() || {};
    if (order.userId !== user.uid) {
      return res
        .status(403)
        .json({ error: "You do not have permission to delete this order." });
    }

    // Soft-archive so payment and inventory audit history are never erased
    await orderRef.update({
      archivedByCustomer: true,
      archivedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return res.json({ ok: true, orderId });
  } catch (error) {
    console.error("Delete order failed:", error);
    return res.status(500).json({ error: "Could not delete the order." });
  }
});

export default router;
