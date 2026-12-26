import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { serializeFirestoreValue, toMillis } from "../../lib/serialize.js";
import { restoreOrderStockInTx } from "../../lib/inventory.js";
import { recordAdminAudit } from "../../lib/audit.js";

const router = express.Router();

// GET /api/admin/payment-submissions
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const snap = await adminDb
      .collection("orders")
      .where("paymentStatus", "==", "awaiting_verification")
      .get();
    const orders = snap.docs
      .map((doc) => ({
        doc,
        submittedAtMillis: toMillis(doc.data()?.paymentSubmission?.submittedAt),
      }))
      .sort((a, b) => a.submittedAtMillis - b.submittedAtMillis)
      .map(({ doc }) => ({
        id: doc.id,
        ...serializeFirestoreValue(doc.data()),
      }));
    return res.json({ orders });
  } catch (error) {
    console.error("Admin payment queue failed:", error);
    return res
      .status(500)
      .json({ error: "Could not load payment submissions." });
  }
});

// PATCH /api/admin/payment-submissions/:orderId
router.patch("/:orderId", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const { orderId } = req.params;
  if (!orderId || orderId.includes("/")) {
    return res.status(400).json({ error: "Invalid order reference." });
  }

  const body = req.body;
  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Invalid request body." });
  }

  const decision = body?.decision;
  const note =
    typeof body?.note === "string" ? body.note.trim().slice(0, 500) : "";

  if (!["approve", "reject"].includes(decision)) {
    return res
      .status(400)
      .json({ error: "Decision must be approve or reject." });
  }
  if (decision === "reject" && !note) {
    return res
      .status(400)
      .json({ error: "Add a short reason when rejecting a payment." });
  }

  const ref = adminDb.collection("orders").doc(orderId);
  try {
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw Object.assign(new Error("Order not found."), { status: 404 });
      }
      const order = snap.data();
      if (order.paymentStatus === "verified" || order.status === "Verified") {
        throw Object.assign(
          new Error("This order has already been marked paid."),
          { status: 409 }
        );
      }
      if (
        order.paymentStatus !== "awaiting_verification" ||
        order.paymentSubmission?.status !== "submitted"
      ) {
        throw Object.assign(
          new Error("This order has no payment submission awaiting review."),
          { status: 409 }
        );
      }
      if (
        !Number.isFinite(order.totalAmount) ||
        order.totalAmount <= 0 ||
        order.currency !== "INR"
      ) {
        throw Object.assign(
          new Error("Order amount is invalid; payment cannot be approved."),
          { status: 409 }
        );
      }

      const approved = decision === "approve";
      let stockRestored = Boolean(order.stockRestored);
      if (!approved) {
        const restored = await restoreOrderStockInTx(tx, order);
        if (restored) stockRestored = true;
      }
      const prevTimeline = Array.isArray(order.timeline) ? order.timeline : [];
      const rawFulfillment = body.fulfillment;
      const fulfillmentPayload =
        approved && rawFulfillment && typeof rawFulfillment === "object"
          ? {
              instructions: String(rawFulfillment.instructions || "").trim().slice(0, 1500),
              accessCode: String(rawFulfillment.accessCode || "").trim().slice(0, 500),
              accountPassword: String(rawFulfillment.accountPassword || "").trim().slice(0, 300),
              otp: String(rawFulfillment.otp || "").trim().slice(0, 60),
              notes: String(rawFulfillment.notes || "").trim().slice(0, 500),
              deliveredAt: Date.now(),
            }
          : null;

      const patch = {
        paymentStatus: approved ? "verified" : "rejected",
        status: approved ? "Verified" : "Rejected",
        stockRestored,
        reviewNote: note || null,
        reviewedBy: auth.user.uid,
        reviewedByEmail: auth.user.email || null,
        reviewedAt: FieldValue.serverTimestamp(),
        timeline: [
          ...prevTimeline,
          {
            status: approved ? "Verified & Fulfilled" : "Rejected",
            at: Date.now(),
            note: note || (approved ? "Payment verified by admin" : "Payment rejected"),
          },
        ],
        paymentSubmission: {
          ...order.paymentSubmission,
          status: approved ? "approved" : "rejected",
          reviewNote: note || null,
          reviewedBy: auth.user.uid,
          reviewedByEmail: auth.user.email || null,
          reviewedAt: FieldValue.serverTimestamp(),
        },
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (
        fulfillmentPayload &&
        (fulfillmentPayload.instructions ||
          fulfillmentPayload.accessCode ||
          fulfillmentPayload.accountPassword ||
          fulfillmentPayload.otp ||
          fulfillmentPayload.notes)
      ) {
        patch.fulfillment = fulfillmentPayload;
      }

      tx.update(ref, patch);
      return {
        orderId,
        paymentStatus: approved ? "verified" : "rejected",
        status: approved ? "Verified" : "Rejected",
      };
    });

    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: decision === "approve" ? "verify_payment" : "reject_payment",
      targetType: "order",
      targetId: orderId,
      summary: `${decision === "approve" ? "Approved" : "Rejected"} payment for ${orderId}`,
    });

    return res.json({ ok: true, ...result });
  } catch (error) {
    const status = error?.status || 500;
    if (status !== 500) {
      return res.status(status).json({ error: error.message });
    }
    console.error("Payment verification failed:", error);
    return res
      .status(500)
      .json({ error: "Could not update payment status." });
  }
});

export default router;
