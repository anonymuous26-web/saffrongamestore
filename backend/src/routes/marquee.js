import express from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { getCached, setCached } from "../lib/cache.js";

const router = express.Router();

router.get("/", async (_req, res) => {
  try {
    const cached = await getCached("marquee:public");
    if (cached) {
      return res.set("Cache-Control", "no-store").json(cached);
    }

    const snapshot = await adminDb
      .collection("config")
      .doc("settings")
      .get();

    const data = snapshot.exists ? snapshot.data() : {};
    const payload = {
      marqueeText:
        typeof data.marqueeText === "string" && data.marqueeText.trim()
          ? data.marqueeText.trim()
          : "Welcome to Saffron Game Store!",
    };

    await setCached("marquee:public", payload, 60);
    return res.set("Cache-Control", "no-store").json(payload);
  } catch (error) {
    console.error("Public marquee loading failed:", error);

    return res.status(500).json({ error: "Unable to load marquee." });
  }
});

export default router;
