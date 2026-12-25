import express from "express";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { serializeFirestoreValue, toMillis } from "../../lib/serialize.js";
import { getCached, setCached } from "../../lib/cache.js";

const router = express.Router();

// GET /api/admin/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const fromParam = String(req.query.from || "").trim();
    const toParam = String(req.query.to || "").trim();
    const cacheKey = `admin:dashboard:${fromParam}:${toParam}`;

    const cached = await getCached(cacheKey);
    if (cached) {
      return res.set("Cache-Control", "no-store").json(cached);
    }

    const fromMs = fromParam ? Date.parse(`${fromParam}T00:00:00.000+05:30`) : null;
    const toMs = toParam ? Date.parse(`${toParam}T23:59:59.999+05:30`) : null;

    const [ordersSnapshot, gamesSnapshot] = await Promise.all([
      adminDb.collection("orders").get(),
      adminDb.collection("games").get(),
    ]);

    const allOrders = ordersSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    const orders = allOrders.filter((order) => {
      const ms = toMillis(order.createdAt);
      if (fromMs && Number.isFinite(fromMs) && (!ms || ms < fromMs)) return false;
      if (toMs && Number.isFinite(toMs) && (!ms || ms > toMs)) return false;
      return true;
    });

    const isVerified = (order) =>
      String(order.paymentStatus || order.status || "").toLowerCase() === "verified";

    const verified = orders.filter(isVerified);
    const pendingOrders = orders.filter(
      (order) => String(order.status || "").toLowerCase().includes("pending")
    );
    const pendingPayments = orders.filter((order) => {
      const paymentStatus = String(order.paymentStatus || "").toLowerCase();
      const submissionStatus = String(order.paymentSubmission?.status || "").toLowerCase();
      return paymentStatus === "awaiting_verification" || submissionStatus === "submitted";
    });
    const rejectedPayments = orders.filter((order) => {
      const paymentStatus = String(order.paymentStatus || "").toLowerCase();
      const submissionStatus = String(order.paymentSubmission?.status || "").toLowerCase();
      return paymentStatus === "rejected" || submissionStatus === "rejected";
    });
    const cancelledOrders = orders.filter(
      (order) =>
        String(order.paymentStatus || "").toLowerCase() === "cancelled" ||
        String(order.status || "").toLowerCase() === "cancelled"
    );

    // Revenue by day (last 14 days / filtered range)
    const revenueMap = new Map();
    const topGamesMap = new Map();
    for (const order of verified) {
      const ms = toMillis(order.createdAt);
      if (ms) {
        const dayKey = new Date(ms).toLocaleDateString("en-CA", {
          timeZone: "Asia/Kolkata",
        });
        revenueMap.set(
          dayKey,
          (revenueMap.get(dayKey) || 0) + (Number(order.totalAmount) || 0)
        );
      }
      const items = Array.isArray(order.items) ? order.items : [];
      for (const item of items) {
        const key = item.title || item.gameId || "Item";
        const prev = topGamesMap.get(key) || { title: key, units: 0, revenue: 0 };
        prev.units += Number(item.quantity) || 1;
        prev.revenue += Number(item.subtotal) || Number(item.unitPrice || item.price || 0);
        topGamesMap.set(key, prev);
      }
    }

    const revenueByDay = [...revenueMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([date, revenue]) => ({
        date,
        revenue: Math.round(revenue * 100) / 100,
      }));

    const topGames = [...topGamesMap.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    const lowStockGames = gamesSnapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((g) => {
        if (g.draft === true || g.upcoming === true) return false;
        const stock = Number(g.stockCount);
        return g.stockCount != null && Number.isFinite(stock) && stock <= 5;
      })
      .sort((a, b) => Number(a.stockCount) - Number(b.stockCount))
      .slice(0, 8)
      .map((g) => ({
        id: g.id,
        title: g.title || "Game",
        stockCount: Number(g.stockCount) || 0,
        price: Number(g.price) || 0,
      }));

    const recentOrders = [...orders]
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      .slice(0, 8)
      .map((order) => ({
        ...serializeFirestoreValue(order),
        createdAt: toMillis(order.createdAt),
        updatedAt: toMillis(order.updatedAt),
      }));

    const stats = {
      totalRevenue: verified.reduce(
        (sum, order) => sum + (Number(order.totalAmount) || 0),
        0
      ),
      pendingOrders: pendingOrders.length,
      pendingPayments: pendingPayments.length,
      verifiedOrders: verified.length,
      rejectedPayments: rejectedPayments.length,
      cancelledOrders: cancelledOrders.length,
      totalOrders: orders.length,
      totalGames: gamesSnapshot.size,
    };

    const payload = {
      stats,
      recentOrders,
      analytics: {
        revenueByDay,
        topGames,
        lowStockGames,
        statusBreakdown: [
          { label: "Verified", count: verified.length },
          { label: "Awaiting Review", count: pendingPayments.length },
          {
            label: "Unpaid / Pending",
            count: Math.max(0, pendingOrders.length - pendingPayments.length),
          },
          { label: "Rejected", count: rejectedPayments.length },
          { label: "Cancelled", count: cancelledOrders.length },
        ],
      },
    };

    await setCached(cacheKey, payload, 30);
    return res.set("Cache-Control", "no-store").json(payload);
  } catch (error) {
    console.error("Admin dashboard API failed:", error);
    return res
      .status(500)
      .json({ error: "Unable to load dashboard metrics from the server." });
  }
});

// GET /api/admin/dashboard/audit-logs
router.get("/audit-logs", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const snap = await adminDb
      .collection("adminAuditLogs")
      .orderBy("createdAt", "desc")
      .limit(50)
      .get();
    const logs = snap.docs.map((doc) => ({
      id: doc.id,
      ...serializeFirestoreValue(doc.data()),
    }));
    return res.json({ logs });
  } catch (error) {
    console.error("Audit logs load failed:", error);
    return res.status(500).json({ error: "Unable to load audit logs." });
  }
});

export default router;
