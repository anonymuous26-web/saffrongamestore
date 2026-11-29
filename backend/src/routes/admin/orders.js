import express from "express";
import ExcelJS from "exceljs";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { toMillis } from "../../lib/serialize.js";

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

// GET /api/admin/orders/export?status=...&from=...&to=...
router.get("/export", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const statusFilter = String(req.query.status || "all").toLowerCase().trim();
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
      const createdMs = toMillis(data.createdAt);

      if (fromMs && Number.isFinite(fromMs) && (!createdMs || createdMs < fromMs)) {
        return;
      }
      if (toMs && Number.isFinite(toMs) && (!createdMs || createdMs > toMs)) {
        return;
      }

      const pStatus = String(data.paymentStatus || "").toLowerCase();
      const oStatus = String(data.status || "").toLowerCase();
      const isVerified = pStatus === "verified" || oStatus === "verified";
      const isRejected = pStatus === "rejected" || oStatus === "rejected";
      const isPending =
        pStatus === "pending_verification" ||
        pStatus === "pending" ||
        oStatus === "pending verification";

      if (statusFilter === "verified" && !isVerified) return;
      if (statusFilter === "rejected" && !isRejected) return;
      if (statusFilter === "pending" && !isPending) return;
      if (statusFilter === "unpaid" && (isVerified || isRejected || isPending)) return;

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
            .map((item) => `${item?.title || "Item"} x${item?.quantity || 1}`)
            .join(", ")
        : "";

      rows.push({
        orderId: doc.id,
        date: formatExcelDate(data.createdAt),
        customerName: data.userName || data.customerName || "Customer",
        customerEmail: data.userEmail || data.customerEmail || "",
        items: itemsSummary,
        promoCode: data.promoCode || "",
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
    workbook.creator = "Nexus Gaming Admin";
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
      fgColor: { argb: "FF1E293B" },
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
      { metric: "Gross Verified Revenue (INR)", value: Math.round(verifiedRevenue * 100) / 100 },
      { metric: "Total Verified Discounts (INR)", value: Math.round(verifiedDiscount * 100) / 100 },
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
      `attachment; filename="nexus-orders-${todayStr}.xlsx"`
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
      const updatePayload = {
        paymentStatus: approved ? "verified" : "rejected",
        status: approved ? "Verified" : "Rejected",
        reviewedBy: auth.user.uid,
        reviewedByEmail: auth.user.email || null,
        reviewedAt: FieldValue.serverTimestamp(),
        reviewNote: note || null,
        updatedAt: FieldValue.serverTimestamp(),
      };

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

export default router;
