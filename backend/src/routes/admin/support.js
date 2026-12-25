import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { serializeFirestoreValue } from "../../lib/serialize.js";
import { recordAdminAudit } from "../../lib/audit.js";

const router = express.Router();

// GET /api/admin/support/tickets
router.get("/tickets", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const rawLimit = Number(req.query.limit) || 40;
    const pageLimit = Math.max(1, Math.min(100, rawLimit));
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor.trim() : "";

    let q = adminDb.collection("supportTickets").orderBy("createdAt", "desc");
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
    console.error("Admin load tickets failed:", error);
    return res.status(500).json({ error: "Unable to load support tickets." });
  }
});

// PATCH /api/admin/support/tickets/:ticketId
router.patch("/tickets/:ticketId", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const { ticketId } = req.params;
  const body = req.body || {};
  const status = body.status;
  const adminReply =
    typeof body.adminReply === "string"
      ? body.adminReply.trim().slice(0, 1500)
      : undefined;

  if (status && !["open", "in_progress", "resolved", "closed"].includes(status)) {
    return res.status(400).json({ error: "Invalid ticket status." });
  }

  try {
    const ref = adminDb.collection("supportTickets").doc(ticketId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Ticket not found." });
    }

    const updates = {
      updatedAt: FieldValue.serverTimestamp(),
      updatedByEmail: auth.user.email || null,
    };
    if (status) updates.status = status;
    if (adminReply !== undefined) updates.adminReply = adminReply;

    await ref.update(updates);
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "update_ticket",
      targetType: "supportTicket",
      targetId: ticketId,
      summary: `Updated ticket ${ticketId} (${status || "reply"})`,
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Admin update ticket failed:", error);
    return res.status(500).json({ error: "Unable to update ticket." });
  }
});

export default router;
