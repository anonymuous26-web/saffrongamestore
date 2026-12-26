import express from "express";
import ExcelJS from "exceljs";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { recordAdminAudit } from "../../lib/audit.js";
import { delCachedPrefix } from "../../lib/cache.js";
import { serializeFirestoreValue } from "../../lib/serialize.js";

const router = express.Router();

const GAMES_COLLECTION = "games";
const ORDERS_COLLECTION = "orders";
const LEDGER_COLLECTION = "inventoryLedger";
const LOW_STOCK_THRESHOLD = 5;

function getStockStatus(stock) {
  if (stock <= 0) return "out";
  if (stock <= LOW_STOCK_THRESHOLD) return "low";
  return "healthy";
}

function buildSkuRows(games, reservedByKey) {
  const skus = [];
  for (const game of games) {
    const variants = Array.isArray(game.variants) ? game.variants : [];
    if (variants.length > 0) {
      for (const v of variants) {
        const stockCount = Math.max(0, Number(v.stockCount ?? game.stockCount ?? 0));
        const key = `${game.id}::${v.id}`;
        const reserved = reservedByKey.get(key) || 0;
        skus.push({
          skuKey: key,
          gameId: game.id,
          variantId: v.id,
          variantLabel: v.label || v.edition || v.id,
          title: game.title || "Untitled",
          platform: game.platform || "PC",
          edition: v.platform || v.edition || game.edition || "",
          category: game.category || "",
          publisher: game.publisher || "",
          price: Number(v.price ?? game.price ?? 0),
          stockCount,
          reservedCount: reserved,
          status: getStockStatus(stockCount),
          draft: game.draft === true,
          upcoming: game.upcoming === true,
        });
      }
    } else {
      const stockCount = Math.max(0, Number(game.stockCount ?? 0));
      const key = `${game.id}::base`;
      const reserved = reservedByKey.get(key) || 0;
      skus.push({
        skuKey: key,
        gameId: game.id,
        variantId: null,
        variantLabel: "Standard",
        title: game.title || "Untitled",
        platform: game.platform || "PC",
        edition: game.edition || "Standard",
        category: game.category || "",
        publisher: game.publisher || "",
        price: Number(game.price ?? 0),
        stockCount,
        reservedCount: reserved,
        status: getStockStatus(stockCount),
        draft: game.draft === true,
        upcoming: game.upcoming === true,
      });
    }
  }
  return skus;
}

async function computeReservedStockMap() {
  const reservedByKey = new Map();
  const pendingSnap = await adminDb
    .collection(ORDERS_COLLECTION)
    .where("paymentStatus", "==", "unverified")
    .limit(300)
    .get();

  for (const doc of pendingSnap.docs) {
    const order = doc.data() || {};
    if (!order.stockReserved || order.stockRestored) continue;
    const statusLower = String(order.status || "").toLowerCase();
    if (statusLower === "cancelled" || statusLower === "rejected") continue;

    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      const qty = Math.max(1, Number(item?.quantity) || 1);
      if (item?.bundleId && Array.isArray(item.bundleGameIds)) {
        for (const gId of item.bundleGameIds) {
          const k = `${gId}::base`;
          reservedByKey.set(k, (reservedByKey.get(k) || 0) + qty);
        }
      } else if (item?.gameId) {
        const k = item.variantId
          ? `${item.gameId}::${item.variantId}`
          : `${item.gameId}::base`;
        reservedByKey.set(k, (reservedByKey.get(k) || 0) + qty);
      }
    }
  }

  return reservedByKey;
}

async function loadInventorySnapshot() {
  const [gamesSnap, reservedByKey] = await Promise.all([
    adminDb.collection(GAMES_COLLECTION).orderBy("title", "asc").get(),
    computeReservedStockMap(),
  ]);

  const games = gamesSnap.docs.map((doc) => ({
    id: doc.id,
    ...serializeFirestoreValue(doc.data()),
  }));

  const allSkus = buildSkuRows(games, reservedByKey);
  const summary = {
    totalTitles: games.length,
    totalSkus: allSkus.length,
    totalUnitsInStock: allSkus.reduce((s, r) => s + r.stockCount, 0),
    totalReservedUnits: allSkus.reduce((s, r) => s + r.reservedCount, 0),
    lowStockCount: allSkus.filter((r) => r.status === "low").length,
    outOfStockCount: allSkus.filter((r) => r.status === "out").length,
    healthyCount: allSkus.filter((r) => r.status === "healthy").length,
  };

  return { allSkus, summary };
}

function filterSkus(skus, queryParams) {
  const platform = String(queryParams.platform || "all").trim().toLowerCase();
  const status = String(queryParams.status || "all").trim().toLowerCase();
  const q = String(queryParams.q || "").trim().toLowerCase();

  return skus.filter((row) => {
    if (platform !== "all" && row.platform.toLowerCase() !== platform) {
      return false;
    }
    if (status !== "all" && row.status !== status) {
      return false;
    }
    if (q) {
      const hay = `${row.title} ${row.variantLabel} ${row.publisher} ${row.category} ${row.platform}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// GET /api/admin/inventory
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const { allSkus, summary } = await loadInventorySnapshot();
    const skus = filterSkus(allSkus, req.query || {});
    return res.json({ skus, summary });
  } catch (error) {
    console.error("Admin load inventory failed:", error);
    return res.status(500).json({ error: "Unable to load inventory." });
  }
});

// GET /api/admin/inventory/ledger
router.get("/ledger", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const snap = await adminDb
      .collection(LEDGER_COLLECTION)
      .orderBy("createdAt", "desc")
      .limit(60)
      .get();

    const entries = snap.docs.map((doc) => ({
      id: doc.id,
      ...serializeFirestoreValue(doc.data()),
    }));

    return res.json({ entries });
  } catch (error) {
    console.error("Admin load inventory ledger failed:", error);
    return res.status(500).json({ error: "Unable to load stock movement ledger." });
  }
});

// PATCH /api/admin/inventory/adjust
router.patch("/adjust", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const body = req.body || {};
    const gameId = String(body.gameId || "").trim();
    const variantId = body.variantId ? String(body.variantId).trim() : null;
    const reason = String(body.reason || "Manual adjustment")
      .trim()
      .slice(0, 120);

    if (!gameId || gameId.includes("/")) {
      return res.status(400).json({ error: "Invalid game ID." });
    }

    const hasSetStock = body.setStock !== undefined && body.setStock !== null && body.setStock !== "";
    const hasDelta = body.delta !== undefined && body.delta !== null && body.delta !== "";
    if (!hasSetStock && !hasDelta) {
      return res.status(400).json({ error: "Provide setStock or delta." });
    }

    const setStockVal = hasSetStock ? Number(body.setStock) : null;
    const deltaVal = hasDelta ? Number(body.delta) : null;

    if (
      (hasSetStock && (!Number.isInteger(setStockVal) || setStockVal < 0 || setStockVal > 100000)) ||
      (hasDelta && (!Number.isInteger(deltaVal) || Math.abs(deltaVal) > 100000))
    ) {
      return res.status(400).json({ error: "Stock adjustment must be a valid integer." });
    }

    const gameRef = adminDb.collection(GAMES_COLLECTION).doc(gameId);
    const ledgerRef = adminDb.collection(LEDGER_COLLECTION).doc();

    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists) {
        return { notFound: true };
      }
      const game = snap.data() || {};
      let previousStock = 0;
      let newStock = 0;
      let variantLabel = "Standard";

      if (variantId) {
        const variants = Array.isArray(game.variants) ? [...game.variants] : [];
        const vIdx = variants.findIndex((v) => v.id === variantId);
        if (vIdx === -1) {
          return { variantNotFound: true };
        }
        previousStock = Math.max(0, Number(variants[vIdx].stockCount ?? 0));
        newStock = hasSetStock
          ? setStockVal
          : Math.max(0, previousStock + deltaVal);
        variantLabel = variants[vIdx].label || variants[vIdx].edition || variantId;
        variants[vIdx] = { ...variants[vIdx], stockCount: newStock };
        tx.update(gameRef, {
          variants,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        previousStock = Math.max(0, Number(game.stockCount ?? 0));
        newStock = hasSetStock
          ? setStockVal
          : Math.max(0, previousStock + deltaVal);
        tx.update(gameRef, {
          stockCount: newStock,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      const delta = newStock - previousStock;
      tx.set(ledgerRef, {
        gameId,
        variantId: variantId || null,
        variantLabel,
        title: game.title || "Untitled",
        platform: game.platform || "PC",
        previousStock,
        newStock,
        delta,
        reason,
        adminUid: auth.user.uid,
        adminEmail: auth.user.email || null,
        createdAt: FieldValue.serverTimestamp(),
      });

      return {
        ok: true,
        title: game.title || "Untitled",
        variantLabel,
        previousStock,
        newStock,
        delta,
      };
    });

    if (result.notFound) {
      return res.status(404).json({ error: "Game not found." });
    }
    if (result.variantNotFound) {
      return res.status(404).json({ error: "Variant not found." });
    }

    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "adjust_inventory",
      targetType: "game",
      targetId: gameId,
      summary: `Adjusted stock for "${result.title}" (${result.variantLabel}): ${result.previousStock} -> ${result.newStock} (${reason})`,
    });

    await delCachedPrefix("games:");
    return res.json(result);
  } catch (error) {
    console.error("Admin inventory adjust failed:", error);
    return res.status(500).json({ error: "Could not adjust stock." });
  }
});

// POST /api/admin/inventory/bulk-restock
router.post("/bulk-restock", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
    const mode = body.mode === "set" ? "set" : "add";
    const amount = Number(body.amount);
    const reason = String(body.reason || "Bulk restock").trim().slice(0, 120);

    if (items.length === 0) {
      return res.status(400).json({ error: "Select at least one SKU to restock." });
    }
    if (!Number.isInteger(amount) || amount < 0 || amount > 10000) {
      return res.status(400).json({ error: "Enter a valid integer restock amount." });
    }

    // Group updates by gameId so games with multiple variants update cleanly in one write
    const byGame = new Map();
    for (const item of items) {
      const gId = String(item?.gameId || "").trim();
      if (!gId || gId.includes("/")) continue;
      if (!byGame.has(gId)) byGame.set(gId, []);
      byGame.get(gId).push(item.variantId ? String(item.variantId).trim() : null);
    }

    const gameRefs = [...byGame.keys()].map((id) =>
      adminDb.collection(GAMES_COLLECTION).doc(id)
    );
    const gameSnaps = gameRefs.length ? await adminDb.getAll(...gameRefs) : [];

    const batch = adminDb.batch();
    let updatedSkus = 0;

    for (const snap of gameSnaps) {
      if (!snap.exists) continue;
      const game = snap.data() || {};
      const targets = byGame.get(snap.id) || [];
      let baseStock = Number(game.stockCount ?? 0);
      let baseChanged = false;
      const variants = Array.isArray(game.variants)
        ? game.variants.map((v) => ({ ...v }))
        : [];
      let variantsChanged = false;

      for (const variantId of targets) {
        if (variantId) {
          const idx = variants.findIndex((v) => v.id === variantId);
          if (idx === -1) continue;
          const prev = Math.max(0, Number(variants[idx].stockCount ?? 0));
          const next = mode === "set" ? amount : prev + amount;
          variants[idx].stockCount = next;
          variantsChanged = true;
          updatedSkus += 1;
          batch.set(adminDb.collection(LEDGER_COLLECTION).doc(), {
            gameId: snap.id,
            variantId,
            variantLabel: variants[idx].label || variants[idx].edition || variantId,
            title: game.title || "Untitled",
            platform: game.platform || "PC",
            previousStock: prev,
            newStock: next,
            delta: next - prev,
            reason,
            adminUid: auth.user.uid,
            adminEmail: auth.user.email || null,
            createdAt: FieldValue.serverTimestamp(),
          });
        } else {
          const prev = Math.max(0, Number(baseStock));
          const next = mode === "set" ? amount : prev + amount;
          baseStock = next;
          baseChanged = true;
          updatedSkus += 1;
          batch.set(adminDb.collection(LEDGER_COLLECTION).doc(), {
            gameId: snap.id,
            variantId: null,
            variantLabel: "Standard",
            title: game.title || "Untitled",
            platform: game.platform || "PC",
            previousStock: prev,
            newStock: next,
            delta: next - prev,
            reason,
            adminUid: auth.user.uid,
            adminEmail: auth.user.email || null,
            createdAt: FieldValue.serverTimestamp(),
          });
        }
      }

      const patch = { updatedAt: FieldValue.serverTimestamp() };
      if (baseChanged) patch.stockCount = baseStock;
      if (variantsChanged) patch.variants = variants;
      if (baseChanged || variantsChanged) {
        batch.update(snap.ref, patch);
      }
    }

    if (updatedSkus === 0) {
      return res.status(400).json({ error: "No matching SKUs found." });
    }

    await batch.commit();
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "bulk_restock_inventory",
      targetType: "inventory",
      targetId: "bulk",
      summary: `Bulk ${mode === "set" ? `set stock to ${amount}` : `added +${amount}`} on ${updatedSkus} SKUs (${reason})`,
    });

    await delCachedPrefix("games:");
    return res.json({ ok: true, updatedSkus });
  } catch (error) {
    console.error("Bulk restock failed:", error);
    return res.status(500).json({ error: "Bulk restock failed." });
  }
});

// GET /api/admin/inventory/export
router.get("/export", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const { allSkus } = await loadInventorySnapshot();
    const skus = filterSkus(allSkus, req.query || {});

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Saffron Game Store Admin";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Inventory Report");
    sheet.columns = [
      { header: "Title", key: "title", width: 34 },
      { header: "Platform", key: "platform", width: 14 },
      { header: "Edition / Variant", key: "variantLabel", width: 24 },
      { header: "Genre", key: "category", width: 18 },
      { header: "Publisher", key: "publisher", width: 24 },
      { header: "Price (INR)", key: "price", width: 14 },
      { header: "Available Stock", key: "stockCount", width: 16 },
      { header: "Reserved (Pending)", key: "reservedCount", width: 18 },
      { header: "Health Status", key: "status", width: 14 },
    ];
    sheet.getRow(1).font = { bold: true };

    for (const row of skus) {
      sheet.addRow({
        title: row.title,
        platform: row.platform,
        variantLabel: row.variantLabel,
        category: row.category,
        publisher: row.publisher,
        price: row.price,
        stockCount: row.stockCount,
        reservedCount: row.reservedCount,
        status: row.status.toUpperCase(),
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="saffron-inventory-${new Date().toISOString().slice(0, 10)}.xlsx"`
    );
    return res.send(Buffer.from(buffer));
  } catch (error) {
    console.error("Inventory export failed:", error);
    return res.status(500).json({ error: "Could not export inventory." });
  }
});

export default router;
