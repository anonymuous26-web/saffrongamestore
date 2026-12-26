import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin.js";

/**
 * Inside a Firestore transaction, restore stock for an order that reserved stock.
 * Reads all needed game docs first before writing.
 */
export async function restoreOrderStockInTx(tx, order) {
  if (!order?.stockReserved || order?.stockRestored) {
    return false;
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const gameIncrements = new Map();
  const variantIncrements = new Map();

  for (const item of items) {
    const qty = Number(item?.quantity) || 1;
    if (item?.bundleId && Array.isArray(item.bundleGameIds)) {
      for (const gId of item.bundleGameIds) {
        gameIncrements.set(gId, (gameIncrements.get(gId) || 0) + qty);
      }
    } else if (item?.variantId && item?.gameId) {
      const key = `${item.gameId}::${item.variantId}`;
      variantIncrements.set(key, (variantIncrements.get(key) || 0) + qty);
    } else if (item?.gameId) {
      gameIncrements.set(
        item.gameId,
        (gameIncrements.get(item.gameId) || 0) + qty
      );
    }
  }

  const allGameIds = new Set([
    ...gameIncrements.keys(),
    ...[...variantIncrements.keys()].map((k) => k.split("::")[0]),
  ]);

  const gameRefs = [...allGameIds].map((gId) =>
    adminDb.collection("games").doc(gId)
  );
  const gameSnaps = new Map();
  if (gameRefs.length > 0) {
    const snapshots = await Promise.all(gameRefs.map((ref) => tx.get(ref)));
    snapshots.forEach((snap) => {
      if (snap.exists) {
        gameSnaps.set(snap.id, { ref: snap.ref, data: snap.data() || {} });
      }
    });
  }

  for (const [gId, { ref, data }] of gameSnaps.entries()) {
    const patch = {};
    const addQty = gameIncrements.get(gId) || 0;
    if (addQty > 0 && data.stockCount != null && data.stockCount !== "") {
      const prev = Number(data.stockCount);
      patch.stockCount = prev + addQty;
      tx.set(adminDb.collection("inventoryLedger").doc(), {
        gameId: gId,
        variantId: null,
        variantLabel: "Standard",
        title: data.title || "Game",
        platform: data.platform || "PC",
        previousStock: prev,
        newStock: prev + addQty,
        delta: addQty,
        reason: `Stock restored (${order.orderId || order.id || "order"})`,
        adminUid: null,
        adminEmail: "system",
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    if (Array.isArray(data.variants)) {
      let touched = false;
      const nextVariants = data.variants.map((v) => {
        const vAdd = variantIncrements.get(`${gId}::${v.id}`) || 0;
        if (vAdd > 0 && v.stockCount != null && v.stockCount !== "") {
          touched = true;
          const prev = Number(v.stockCount);
          tx.set(adminDb.collection("inventoryLedger").doc(), {
            gameId: gId,
            variantId: v.id,
            variantLabel: v.label || v.edition || v.id,
            title: data.title || "Game",
            platform: data.platform || "PC",
            previousStock: prev,
            newStock: prev + vAdd,
            delta: vAdd,
            reason: `Stock restored (${order.orderId || order.id || "order"})`,
            adminUid: null,
            adminEmail: "system",
            createdAt: FieldValue.serverTimestamp(),
          });
          return { ...v, stockCount: prev + vAdd };
        }
        return v;
      });
      if (touched) patch.variants = nextVariants;
    }

    if (Object.keys(patch).length > 0) {
      patch.updatedAt = FieldValue.serverTimestamp();
      tx.update(ref, patch);
    }
  }

  return true;
}
