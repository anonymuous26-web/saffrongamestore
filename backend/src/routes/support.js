import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, verifyRequestUser } from "../lib/firebaseAdmin.js";
import { serializeFirestoreValue } from "../lib/serialize.js";

const router = express.Router();

// GET /api/support/tickets
router.get("/tickets", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid) {
      return res.status(401).json({ error: "Please sign in to view tickets." });
    }

    const rawLimit = Number(req.query.limit) || 25;
    const pageLimit = Math.max(1, Math.min(100, rawLimit));
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor.trim() : "";

    let q = adminDb
      .collection("supportTickets")
      .where("userId", "==", user.uid)
      .orderBy("createdAt", "desc");

    if (cursor) {
      const cursorSnap = await adminDb.collection("supportTickets").doc(cursor).get();
      if (cursorSnap.exists) {
        q = q.startAfter(cursorSnap);
      }
    }

    const snap = await q.limit(pageLimit + 1).get();
    const hasMore = snap.docs.length > pageLimit;
    const pageDocs = snap.docs.slice(0, pageLimit);

    const tickets = pageDocs.map((doc) => ({
      id: doc.id,
      ...serializeFirestoreValue(doc.data()),
    }));

    return res.json({
      tickets,
      hasMore,
      nextCursor: hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null,
    });
  } catch (error) {
    console.error("Load support tickets failed:", error);
    return res.status(500).json({ error: "Unable to load support tickets." });
  }
});

// POST /api/support/tickets
router.post("/tickets", async (req, res) => {
  try {
    const user = await verifyRequestUser(req);
    if (!user?.uid) {
      return res.status(401).json({ error: "Please sign in to submit a ticket." });
    }

    const body = req.body || {};
    if (
      (typeof body.website === "string" && body.website.trim().length > 0) ||
      (typeof body.honeypot === "string" && body.honeypot.trim().length > 0)
    ) {
      return res.status(400).json({ error: "Spam protection triggered." });
    }
    const subject = String(body.subject || "").trim().slice(0, 140);
    const category = String(body.category || "Order Issue").trim().slice(0, 50);
    const orderId = String(body.orderId || "").trim().slice(0, 80);
    const message = String(body.message || "").trim().slice(0, 1500);

    if (subject.length < 3 || message.length < 10) {
      return res.status(400).json({
        error: "Please enter a subject and at least 10 characters describing your issue.",
      });
    }

    const ref = adminDb.collection("supportTickets").doc();
    await ref.set({
      userId: user.uid,
      userEmail: user.email || null,
      userName: user.name || user.email?.split("@")[0] || "Customer",
      orderId: orderId || null,
      subject,
      category,
      message,
      status: "open",
      adminReply: "",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return res.status(201).json({ ok: true, id: ref.id });
  } catch (error) {
    console.error("Create support ticket failed:", error);
    return res.status(500).json({ error: "Could not submit support ticket." });
  }
});

export default router;
