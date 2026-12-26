import express from "express";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { recordAdminAudit } from "../../lib/audit.js";

const router = express.Router();
const coupons = () => adminDb.collection("coupons");

const normalize = (value) =>
  typeof value === "string" ? value.trim().toUpperCase() : "";

function parseOptionalDate(value, endOfDay = false) {
  if (!value) return null;
  const str = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new Error("Invalid date format. Use YYYY-MM-DD.");
  }
  const [year, month, day] = str.split("-").map(Number);
  const date = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error("Date is invalid.");
  }
  return Timestamp.fromDate(date);
}

function expiryFromBody(body) {
  if (body.lifetime === true) return null;
  const ts = parseOptionalDate(body.expiresAt, true);
  if (!ts) {
    throw new Error("Choose an expiration date or select Lifetime.");
  }
  if (ts.toMillis() <= Date.now()) {
    throw new Error("Expiration date must be in the future.");
  }
  return ts;
}

function serialize(snapshot) {
  const data = snapshot.data() || {};
  return {
    code: data.code || snapshot.id,
    discountType: data.discountType === "flat" ? "flat" : "percent",
    discountPercent: Number(data.discountPercent) || 0,
    discountAmount: Number(data.discountAmount) || 0,
    minOrderAmount: Number(data.minOrderAmount) || 0,
    maxDiscountAmount: Number(data.maxDiscountAmount) || 0,
    maxUsesTotal: Number(data.maxUsesTotal) || 0,
    usedCount: Number(data.usedCount) || 0,
    maxUsesPerUser: Number(data.maxUsesPerUser) || 0,
    applicableGameIds: Array.isArray(data.applicableGameIds)
      ? data.applicableGameIds
      : [],
    applicablePlatforms: Array.isArray(data.applicablePlatforms)
      ? data.applicablePlatforms
      : [],
    isMaster: data.isMaster === true,
    isActive: data.isActive !== false,
    startsAt: data.startsAt?.toDate
      ? data.startsAt.toDate().toISOString().slice(0, 10)
      : null,
    expiresAt: data.expiresAt?.toDate
      ? data.expiresAt.toDate().toISOString().slice(0, 10)
      : null,
    lifetime: data.expiresAt == null,
    createdAt: data.createdAt?.toDate?.()?.toISOString() || null,
    updatedAt: data.updatedAt?.toDate?.()?.toISOString() || null,
  };
}

async function migrateLegacyCoupons() {
  const [settingsSnapshot, mainSnapshot] = await Promise.all([
    adminDb.collection("config").doc("settings").get(),
    adminDb.collection("config").doc("main").get(),
  ]);

  const legacy = [];
  if (settingsSnapshot.exists) {
    const data = settingsSnapshot.data() || {};
    const code = normalize(data.promoCode || data.couponCode);
    if (code) {
      legacy.push({
        code,
        discountPercent:
          Number(data.discountPercent) || (code === "WELCOME12" ? 12 : 10),
        expiresAt: data.expiresAt ?? null,
      });
    }
  }
  if (mainSnapshot.exists) {
    const data = mainSnapshot.data() || {};
    const code = normalize(data.promoCode || data.couponCode);
    if (code) {
      legacy.push({
        code,
        discountPercent: Number(data.discountPercent) || 10,
        expiresAt: data.expiresAt ?? null,
      });
    }
  }

  const validLegacy = legacy.filter((item) =>
    /^[A-Z0-9_-]{3,30}$/.test(item.code)
  );
  if (validLegacy.length > 0) {
    const refs = validLegacy.map((item) => coupons().doc(item.code));
    const existingSnaps = await adminDb.getAll(...refs);
    const batch = adminDb.batch();
    let writeCount = 0;

    validLegacy.forEach((item, idx) => {
      if (!existingSnaps[idx]?.exists) {
        batch.create(refs[idx], {
          code: item.code,
          discountType: "percent",
          discountPercent: item.discountPercent,
          discountAmount: 0,
          usedCount: 0,
          isActive: true,
          expiresAt: item.expiresAt,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          migratedFrom: "legacy-config",
        });
        writeCount += 1;
      }
    });

    if (writeCount > 0) {
      await batch.commit();
    }
  }
}

// GET /api/admin/coupons
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    await migrateLegacyCoupons();
    const snapshot = await coupons().get();
    const data = snapshot.docs
      .map(serialize)
      .sort((a, b) => a.code.localeCompare(b.code));
    return res.set("Cache-Control", "no-store").json({ coupons: data });
  } catch (error) {
    console.error("List coupons failed:", error);
    return res.status(500).json({ error: "Unable to load coupons." });
  }
});

// POST /api/admin/coupons
router.post("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const body = req.body || {};
    const code = normalize(body.code);
    const discountType = body.discountType === "flat" ? "flat" : "percent";
    const discountPercent = Number(body.discountPercent);
    const discountAmount = Number(body.discountAmount);

    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
      return res.status(400).json({
        error: "Code must be 3–30 characters using letters, numbers, _ or -.",
      });
    }

    if (discountType === "percent") {
      if (!Number.isFinite(discountPercent) || discountPercent < 1 || discountPercent > 99) {
        return res
          .status(400)
          .json({ error: "Discount percent must be between 1 and 99." });
      }
    } else {
      if (!Number.isFinite(discountAmount) || discountAmount < 1) {
        return res
          .status(400)
          .json({ error: "Flat discount amount must be at least ₹1." });
      }
    }

    let startsAt = null;
    let expiresAt = null;
    try {
      if (body.startsAt) startsAt = parseOptionalDate(body.startsAt, false);
      expiresAt = expiryFromBody(body);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }

    const docData = {
      code,
      discountType,
      discountPercent: discountType === "percent" ? discountPercent : 0,
      discountAmount: discountType === "flat" ? discountAmount : 0,
      minOrderAmount: Math.max(0, Number(body.minOrderAmount) || 0),
      maxDiscountAmount: Math.max(0, Number(body.maxDiscountAmount) || 0),
      maxUsesTotal: Math.max(0, Math.floor(Number(body.maxUsesTotal) || 0)),
      usedCount: 0,
      maxUsesPerUser: Math.max(0, Math.floor(Number(body.maxUsesPerUser) || 0)),
      applicableGameIds: Array.isArray(body.applicableGameIds)
        ? body.applicableGameIds.map((id) => String(id).trim()).filter(Boolean)
        : [],
      applicablePlatforms: Array.isArray(body.applicablePlatforms)
        ? body.applicablePlatforms.map((p) => String(p).trim()).filter(Boolean)
        : [],
      isMaster: body.isMaster === true,
      isActive: body.isActive !== false,
      startsAt,
      expiresAt,
      lifetime: expiresAt === null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    const reference = coupons().doc(code);
    await reference.create(docData);

    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "create_coupon",
      targetType: "coupon",
      targetId: code,
      summary: `Created ${discountType} coupon ${code}`,
    });

    const saved = await reference.get();
    return res.status(201).json({ ok: true, coupon: serialize(saved) });
  } catch (error) {
    if (error?.code === 6 || error?.code === "already-exists") {
      return res.status(409).json({
        error: "That coupon code already exists. Edit the existing coupon instead.",
      });
    }
    console.error("Create coupon failed:", error);
    return res.status(500).json({ error: "Unable to create coupon." });
  }
});

// PATCH /api/admin/coupons/:code
router.patch("/:code", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const code = normalize(req.params.code);
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
      return res.status(400).json({ error: "Invalid coupon code." });
    }

    const reference = coupons().doc(code);
    const snapshot = await reference.get();
    if (!snapshot.exists) {
      return res.status(404).json({ error: "Coupon not found." });
    }

    const body = req.body || {};
    const update = { updatedAt: FieldValue.serverTimestamp() };

    if (typeof body.isActive === "boolean") update.isActive = body.isActive;
    if (typeof body.isMaster === "boolean") update.isMaster = body.isMaster;
    if (body.discountType === "flat" || body.discountType === "percent") {
      update.discountType = body.discountType;
    }
    if (body.discountPercent !== undefined) {
      const d = Number(body.discountPercent);
      if (Number.isFinite(d) && d >= 0 && d <= 99) update.discountPercent = d;
    }
    if (body.discountAmount !== undefined) {
      const d = Number(body.discountAmount);
      if (Number.isFinite(d) && d >= 0) update.discountAmount = d;
    }
    if (body.minOrderAmount !== undefined) {
      update.minOrderAmount = Math.max(0, Number(body.minOrderAmount) || 0);
    }
    if (body.maxDiscountAmount !== undefined) {
      update.maxDiscountAmount = Math.max(0, Number(body.maxDiscountAmount) || 0);
    }
    if (body.maxUsesTotal !== undefined) {
      update.maxUsesTotal = Math.max(0, Math.floor(Number(body.maxUsesTotal) || 0));
    }
    if (body.maxUsesPerUser !== undefined) {
      update.maxUsesPerUser = Math.max(0, Math.floor(Number(body.maxUsesPerUser) || 0));
    }
    if (Array.isArray(body.applicableGameIds)) {
      update.applicableGameIds = body.applicableGameIds.filter(Boolean);
    }
    if (Array.isArray(body.applicablePlatforms)) {
      update.applicablePlatforms = body.applicablePlatforms.filter(Boolean);
    }
    if (body.startsAt !== undefined) {
      update.startsAt = body.startsAt ? parseOptionalDate(body.startsAt, false) : null;
    }
    if (body.lifetime === true) {
      update.expiresAt = null;
      update.lifetime = true;
    } else if (body.expiresAt !== undefined) {
      const ts = parseOptionalDate(body.expiresAt, true);
      if (ts && ts.toMillis() <= Date.now()) {
        return res.status(400).json({ error: "Expiration date must be in the future." });
      }
      update.expiresAt = ts;
      update.lifetime = ts === null;
    }

    await reference.update(update);
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "update_coupon",
      targetType: "coupon",
      targetId: code,
      summary: `Updated coupon ${code}`,
    });

    const saved = await reference.get();
    return res.json({ ok: true, coupon: serialize(saved) });
  } catch (error) {
    console.error("Update coupon failed:", error);
    return res.status(500).json({ error: "Unable to update coupon." });
  }
});

// DELETE /api/admin/coupons/:code
router.delete("/:code", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const code = normalize(req.params.code);
  try {
    await coupons().doc(code).delete();
    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "delete_coupon",
      targetType: "coupon",
      targetId: code,
      summary: `Deleted coupon ${code}`,
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Delete coupon failed:", error);
    return res.status(500).json({ error: "Unable to delete coupon." });
  }
});

export default router;
