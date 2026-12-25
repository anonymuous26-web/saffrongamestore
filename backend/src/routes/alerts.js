import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, verifyRequestUser } from "../lib/firebaseAdmin.js";

const router = express.Router();

// POST /api/alerts/stock
router.post("/stock", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid || !user?.email) {
      return res
        .status(401)
        .json({ error: "Please sign in to opt in to stock alerts." });
    }

    const body = req.body || {};
    const gameId = String(body.gameId || "").trim();
    const variantId = String(body.variantId || "").trim();
    if (!gameId || gameId.includes("/")) {
      return res.status(400).json({ error: "Invalid game ID." });
    }

    const alertId = `${gameId}_${variantId || "default"}_${user.uid}`;
    await adminDb.collection("stockAlerts").doc(alertId).set({
      gameId,
      variantId: variantId || null,
      userId: user.uid,
      email: user.email,
      optedIn: true,
      notified: false,
      createdAt: FieldValue.serverTimestamp(),
    });

    return res.status(201).json({
      ok: true,
      message: "You are opted in for back-in-stock notifications for this title.",
    });
  } catch (error) {
    console.error("Stock alert opt-in failed:", error);
    return res.status(500).json({ error: "Could not save stock alert." });
  }
});

export default router;
