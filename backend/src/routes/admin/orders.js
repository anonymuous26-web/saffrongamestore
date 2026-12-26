import express from "express";
import ExcelJS from "exceljs";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { serializeFirestoreValue, toMillis } from "../../lib/serialize.js";
import { restoreOrderStockInTx } from "../../lib/inventory.js";
import { recordAdminAudit } from "../../lib/audit.js";
import { delCachedPrefix } from "../../lib/cache.js";

const router = express.Router();

function formatExcelDate(value) {
  const ms = toMillis(value);
  if (!ms) return "";
  return new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function matchesOrderFilters(id, data, { statusFilter, fromMs, toMs, q }) {
  const createdMs = toMillis(data.createdAt);
  if (fromMs && Number.isFinite(fromMs) && (!createdMs || createdMs < fromMs)) {
    return false;
  }
  if (toMs && Number.isFinite(toMs) && (!createdMs || createdMs > toMs)) {
    return false;
  }

  const pStatus = String(data.paymentStatus || "").toLowerCase();
  const oStatus = String(data.status || "").toLowerCase();
  const isVerified = pStatus === "verified" || oStatus === "verified";
  const isRejected = pStatus === "rejected" || oStatus === "rejected";
  const isCancelled = pStatus === "cancelled" || oStatus === "cancelled";
  const isPending =
    pStatus === "awaiting_verification" ||
    pStatus === "pending" ||
    oStatus === "pending verification";

  if (statusFilter === "verified" && !isVerified) return false;
  if (statusFilter === "rejected" && !isRejected) return false;
  if (statusFilter === "cancelled" && !isCancelled) return false;
  if (statusFilter === "pending" && !isPending) return false;
  if (
    statusFilter === "unpaid" &&
    (isVerified || isRejected || isCancelled || isPending)
  ) {
    return false;
  }

  if (q) {
    const haystack = [
      id,
      data.userName,
      data.customerName,
      data.userEmail,
      data.customerEmail,
      data.utr,
      data.paymentSubmission?.utr,
      data.promoCodeUsed,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  return true;
}

// GET /api/admin/orders?q=...&status=...&from=...&to=...&limit=25&cursor=...
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const statusFilter = String(req.query.status || "all").toLowerCase().trim();
    const q = String(req.query.q || "").toLowerCase().trim();
    const fromParam = String(req.query.from || "").trim();
    const toParam = String(req.query.to || "").trim();
    const fromMs = fromParam ? Date.parse(`${fromParam}T00:00:00.000+05:30`) : null;
    const toMs = toParam ? Date.parse(`${toParam}T23:59:59.999+05:30`) : null;
    const limitParam = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const cursor = String(req.query.cursor || "").trim();

    let queryRef = adminDb
      .collection("orders")
      .orderBy("createdAt", "desc")
      .limit(limitParam + 1);

    if (cursor) {
      const cursorSnap = await adminDb.collection("orders").doc(cursor).get();
      if (cursorSnap.exists) {
        queryRef = adminDb
          .collection("orders")
          .orderBy("createdAt", "desc")
          .startAfter(cursorSnap)
          .limit(limitParam + 1);
      }
    }

    const snap = await queryRef.get();
    const hasMore = snap.docs.length > limitParam;
    const pageDocs = hasMore ? snap.docs.slice(0, limitParam) : snap.docs;

    const orders = [];
    pageDocs.forEach((doc) => {
      const data = doc.data() || {};
      if (!matchesOrderFilters(doc.id, data, { statusFilter, fromMs, toMs, q })) {
        return;
      }
      const serialized = serializeFirestoreValue(data);
      const hasFulfillment = Boolean(
        serialized?.fulfillment?.instructions ||
          serialized?.fulfillment?.accessCode ||
          serialized?.fulfillment?.accountPassword ||
          serialized?.fulfillment?.otp
      );
      const currentOtp = serialized?.fulfillment?.otp || "";
      delete serialized.fulfillment;
      orders.push({
        id: doc.id,
        ...serialized,
        hasFulfillment,
        currentOtp,
      });
    });

    const nextCursor =
      hasMore && pageDocs.length > 0
        ? pageDocs[pageDocs.length - 1].id
        : null;

    return res.set("Cache-Control", "no-store").json({
      orders,
      nextCursor,
      hasMore,
    });
  } catch (error) {
    console.error("Admin list orders failed:", error);
    return res.status(500).json({ error: "Could not load orders." });
  }
});

// GET /api/admin/orders/export?status=...&from=...&to=...&q=...
router.get("/export", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const statusFilter = String(req.query.status || "all").toLowerCase().trim();
    const q = String(req.query.q || "").toLowerCase().trim();
    const fromParam = String(req.query.from || "").trim();
    const toParam = String(req.query.to || "").trim();

    const fromMs = fromParam ? Date.parse(`${fromParam}T00:00:00.000+05:30`) : null;
    const toMs = toParam ? Date.parse(`${toParam}T23:59:59.999+05:30`) : null;

    const snap = await adminDb
      .collection("orders")
      .orderBy("createdAt", "desc")
      .get();

    const rows = [];
    let verifiedCount = 0;
    let pendingCount = 0;
    let rejectedCount = 0;
    let unpaidCount = 0;
    let verifiedRevenue = 0;
    let verifiedDiscount = 0;

    snap.forEach((doc) => {
      const data = doc.data() || {};
      if (!matchesOrderFilters(doc.id, data, { statusFilter, fromMs, toMs, q })) {
        return;
      }

      const pStatus = String(data.paymentStatus || "").toLowerCase();
      const oStatus = String(data.status || "").toLowerCase();
      const isVerified = pStatus === "verified" || oStatus === "verified";
      const isRejected = pStatus === "rejected" || oStatus === "rejected";
      const isPending =
        pStatus === "awaiting_verification" ||
        pStatus === "pending" ||
        oStatus === "pending verification";

      const totalAmount = Number(data.totalAmount) || 0;
      const discountAmount = Number(data.discountAmount) || 0;
      const subtotal = Number(data.subtotal) || totalAmount + discountAmount;

      if (isVerified) {
        verifiedCount += 1;
        verifiedRevenue += totalAmount;
        verifiedDiscount += discountAmount;
      } else if (isRejected) {
        rejectedCount += 1;
      } else if (isPending) {
        pendingCount += 1;
      } else {
        unpaidCount += 1;
      }

      const itemsSummary = Array.isArray(data.items)
        ? data.items
            .map(
              (item) =>
                `${item?.title || "Item"}${item?.variantLabel ? ` (${item.variantLabel})` : ""} x${item?.quantity || 1}`
            )
            .join(", ")
        : "";

      rows.push({
        orderId: doc.id,
        date: formatExcelDate(data.createdAt),
        customerName: data.userName || data.customerName || "Customer",
        customerEmail: data.userEmail || data.customerEmail || "",
        items: itemsSummary,
        promoCode: data.promoCodeUsed || data.promoCode || "",
        subtotal,
        discountAmount,
        totalAmount,
        status: data.status || "Pending Payment",
        paymentStatus: data.paymentStatus || "unpaid",
        utr: data.utr || data.paymentSubmission?.utr || "",
        reviewNote: data.reviewNote || data.paymentSubmission?.reviewNote || "",
      });
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Saffron Game Store Admin";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Orders & Sales");
    sheet.columns = [
      { header: "Order ID", key: "orderId", width: 24 },
      { header: "Placed On (IST)", key: "date", width: 22 },
      { header: "Customer Name", key: "customerName", width: 22 },
      { header: "Customer Email", key: "customerEmail", width: 28 },
      { header: "Items", key: "items", width: 38 },
      { header: "Promo Code", key: "promoCode", width: 14 },
      { header: "Subtotal (INR)", key: "subtotal", width: 15 },
      { header: "Discount (INR)", key: "discountAmount", width: 15 },
      { header: "Total Amount (INR)", key: "totalAmount", width: 18 },
      { header: "Order Status", key: "status", width: 18 },
      { header: "Payment Status", key: "paymentStatus", width: 20 },
      { header: "UTR / Reference", key: "utr", width: 22 },
      { header: "Admin Note", key: "reviewNote", width: 28 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF171719" },
    };

    rows.forEach((row) => sheet.addRow(row));

    const summary = workbook.addWorksheet("Summary");
    summary.columns = [
      { header: "Metric", key: "metric", width: 32 },
      { header: "Value", key: "value", width: 24 },
    ];
    summary.getRow(1).font = { bold: true };
    summary.addRows([
      { metric: "Total Exported Orders", value: rows.length },
      { metric: "Verified Orders", value: verifiedCount },
      { metric: "Pending Verification", value: pendingCount },
      { metric: "Rejected Orders", value: rejectedCount },
      { metric: "Unpaid / Other Orders", value: unpaidCount },
      {
        metric: "Gross Verified Revenue (INR)",
        value: Math.round(verifiedRevenue * 100) / 100,
      },
      {
        metric: "Total Verified Discounts (INR)",
        value: Math.round(verifiedDiscount * 100) / 100,
      },
      { metric: "Filter Status", value: statusFilter },
      { metric: "Exported At (IST)", value: formatExcelDate(new Date()) },
    ]);

    const buffer = await workbook.xlsx.writeBuffer();
    const todayStr = new Date().toISOString().slice(0, 10);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="saffron-orders-${todayStr}.xlsx"`
    );
    return res.send(Buffer.from(buffer));
  } catch (error) {
    console.error("Admin orders export failed:", error);
    return res.status(500).json({ error: "Could not export orders." });
  }
});

// PATCH /api/admin/orders/:orderId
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

  const decision = body.decision;
  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";

  if (!["approve", "reject"].includes(decision)) {
    return res
      .status(400)
      .json({ error: "Decision must be approve or reject." });
  }

  if (decision === "reject" && !note) {
    return res
      .status(400)
      .json({ error: "Add a short reason when rejecting an order." });
  }

  const rawFulfillment = body.fulfillment;
  const fulfillmentPayload =
    decision === "approve" &&
    rawFulfillment &&
    typeof rawFulfillment === "object"
      ? {
          instructions: String(rawFulfillment.instructions || "")
            .trim()
            .slice(0, 1500),
          accessCode: String(rawFulfillment.accessCode || "")
            .trim()
            .slice(0, 500),
          accountPassword: String(rawFulfillment.accountPassword || "")
            .trim()
            .slice(0, 300),
          otp: String(rawFulfillment.otp || "")
            .trim()
            .slice(0, 60),
          notes: String(rawFulfillment.notes || "").trim().slice(0, 500),
          deliveredAt: Date.now(),
        }
      : null;

  const ref = adminDb.collection("orders").doc(orderId);

  try {
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw Object.assign(new Error("Order not found."), { status: 404 });
      }

      const order = snap.data();
      if (
        decision === "approve" &&
        (order.paymentStatus === "verified" || order.status === "Verified")
      ) {
        throw Object.assign(
          new Error("This order has already been marked verified."),
          { status: 409 }
        );
      }

      if (
        !Number.isFinite(order.totalAmount) ||
        order.totalAmount <= 0 ||
        order.currency !== "INR"
      ) {
        throw Object.assign(
          new Error("Order amount is invalid; status cannot be updated."),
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
      const updatePayload = {
        paymentStatus: approved ? "verified" : "rejected",
        status: approved ? "Verified" : "Rejected",
        stockRestored,
        reviewedBy: auth.user.uid,
        reviewedByEmail: auth.user.email || null,
        reviewedAt: FieldValue.serverTimestamp(),
        reviewNote: note || null,
        timeline: [
          ...prevTimeline,
          {
            status: approved ? "Verified & Fulfilled" : "Rejected",
            at: Date.now(),
            note: note || (approved ? "Payment verified by admin" : "Payment rejected"),
          },
        ],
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
        updatePayload.fulfillment = fulfillmentPayload;
      }

      if (order.paymentSubmission) {
        updatePayload.paymentSubmission = {
          ...order.paymentSubmission,
          status: approved ? "approved" : "rejected",
          reviewNote: note || null,
          reviewedBy: auth.user.uid,
          reviewedByEmail: auth.user.email || null,
          reviewedAt: FieldValue.serverTimestamp(),
        };
      }

      tx.update(ref, updatePayload);

      return {
        orderId,
        paymentStatus: updatePayload.paymentStatus,
        status: updatePayload.status,
      };
    });

    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: decision === "approve" ? "verify_order" : "reject_order",
      targetType: "order",
      targetId: orderId,
      summary: `${decision === "approve" ? "Verified" : "Rejected"} order ${orderId}${note ? `: ${note}` : ""}`,
    });
    await delCachedPrefix("admin:dashboard:");

    return res.json({ ok: true, ...result });
  } catch (error) {
    const status = error?.status || 500;
    if (status !== 500) {
      return res.status(status).json({ error: error.message });
    }
    console.error("Admin order status update failed:", error);
    return res.status(500).json({ error: "Could not update order status." });
  }
});

// PATCH /api/admin/orders/:orderId/otp
// Updates ONLY the OTP field in fulfillment on verified orders so new OTPs can
// be sent without altering Account ID, Password, or Setup Instructions.
router.patch("/:orderId/otp", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const { orderId } = req.params;
  if (!orderId || orderId.includes("/")) {
    return res.status(400).json({ error: "Invalid order reference." });
  }

  const otp = String(req.body?.otp || "").trim().slice(0, 60);
  if (!otp) {
    return res.status(400).json({ error: "Please enter an OTP value." });
  }

  const ref = adminDb.collection("orders").doc(orderId);
  try {
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: "Order not found." });
    }
    const order = snap.data() || {};
    if (order.paymentStatus !== "verified" && order.status !== "Verified") {
      return res
        .status(409)
        .json({ error: "OTP can only be updated on verified orders." });
    }

    await ref.update({
      "fulfillment.otp": otp,
      "fulfillment.otpUpdatedAt": Date.now(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "update_order_otp",
      targetType: "order",
      targetId: orderId,
      summary: `Updated delivery OTP for order ${orderId}`,
    });

    return res.json({ ok: true, orderId, otp });
  } catch (error) {
    console.error("Failed to update order OTP:", error);
    return res.status(500).json({ error: "Could not update order OTP." });
  }
});

export default router;
