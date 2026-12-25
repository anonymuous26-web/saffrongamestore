import { toMillis } from "./serialize.js";

export function normalizeCouponCode(value) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function roundMoney(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Evaluate a coupon document against cart items and user redemption count.
 * Returns { ok: true, discountAmount, discountType, discountValue, code, coupon }
 * or { ok: false, error }.
 */
export function evaluateCoupon({
  couponDoc,
  submittedCode,
  items = [],
  subtotal = 0,
  userRedemptionCount = 0,
  nowMillis = Date.now(),
}) {
  if (!couponDoc?.exists) {
    return { ok: false, error: "The promo code is invalid or expired." };
  }

  const coupon = couponDoc.data() || {};
  const code = normalizeCouponCode(coupon.code || couponDoc.id);

  if (code !== submittedCode || coupon.isActive !== true) {
    return { ok: false, error: "This promo code is inactive or invalid." };
  }

  if (coupon.startsAt != null) {
    const startMs = toMillis(coupon.startsAt);
    if (Number.isFinite(startMs) && startMs > 0 && nowMillis < startMs) {
      return { ok: false, error: "This promo code is not active yet." };
    }
  }

  if (coupon.expiresAt != null && coupon.lifetime !== true) {
    const expiryMs = toMillis(coupon.expiresAt);
    if (!Number.isFinite(expiryMs) || expiryMs <= nowMillis) {
      return { ok: false, error: "This promo code has expired." };
    }
  }

  const maxUsesTotal = Number(coupon.maxUsesTotal);
  const usedCount = Number(coupon.usedCount) || 0;
  if (Number.isFinite(maxUsesTotal) && maxUsesTotal > 0 && usedCount >= maxUsesTotal) {
    return {
      ok: false,
      error: "This promo code has reached its maximum redemption limit.",
    };
  }

  const maxUsesPerUser = Number(coupon.maxUsesPerUser);
  if (
    Number.isFinite(maxUsesPerUser) &&
    maxUsesPerUser > 0 &&
    userRedemptionCount >= maxUsesPerUser
  ) {
    return {
      ok: false,
      error: "You have already used this promo code the maximum number of times.",
    };
  }

  const minOrderAmount = Number(coupon.minOrderAmount);
  if (
    Number.isFinite(minOrderAmount) &&
    minOrderAmount > 0 &&
    subtotal < minOrderAmount
  ) {
    return {
      ok: false,
      error: `Minimum order of ₹${minOrderAmount.toFixed(0)} required for code ${code}.`,
    };
  }

  // Eligibility filtering by gameId or platform
  const allowedGames = Array.isArray(coupon.applicableGameIds)
    ? coupon.applicableGameIds.filter(Boolean)
    : [];
  const allowedPlatforms = Array.isArray(coupon.applicablePlatforms)
    ? coupon.applicablePlatforms.map((p) => String(p).toLowerCase())
    : [];

  let eligibleSubtotal = subtotal;
  if (allowedGames.length > 0 || allowedPlatforms.length > 0) {
    eligibleSubtotal = items.reduce((sum, item) => {
      const matchesGame =
        allowedGames.length === 0 || allowedGames.includes(item.gameId);
      const itemPlatform = String(item.platform || "").toLowerCase();
      const matchesPlatform =
        allowedPlatforms.length === 0 ||
        (itemPlatform && allowedPlatforms.includes(itemPlatform));

      if (matchesGame && matchesPlatform) {
        return sum + (Number(item.subtotal) || 0);
      }
      return sum;
    }, 0);

    if (eligibleSubtotal <= 0) {
      return {
        ok: false,
        error: `Code ${code} does not apply to the items in your cart.`,
      };
    }
  }

  const discountType =
    coupon.discountType === "flat" ? "flat" : "percent";
  const discountPercent = Number(coupon.discountPercent);
  const flatAmount = Number(coupon.discountAmount);

  let rawDiscount = 0;
  if (discountType === "flat") {
    if (!Number.isFinite(flatAmount) || flatAmount <= 0) {
      return { ok: false, error: "This promo code has an invalid discount." };
    }
    rawDiscount = Math.min(flatAmount, eligibleSubtotal);
  } else {
    if (
      !Number.isFinite(discountPercent) ||
      discountPercent < 1 ||
      discountPercent > 99
    ) {
      return { ok: false, error: "This promo code has an invalid discount." };
    }
    rawDiscount = eligibleSubtotal * (discountPercent / 100);
    const maxCap = Number(coupon.maxDiscountAmount);
    if (Number.isFinite(maxCap) && maxCap > 0) {
      rawDiscount = Math.min(rawDiscount, maxCap);
    }
  }

  const discountAmount = roundMoney(Math.min(rawDiscount, subtotal - 1 > 0 ? rawDiscount : subtotal));
  if (discountAmount <= 0 || subtotal - discountAmount <= 0) {
    return {
      ok: false,
      error: "Discount cannot reduce the order total to zero or less.",
    };
  }

  return {
    ok: true,
    code,
    discountType,
    discountPercent: discountType === "percent" ? discountPercent : 0,
    discountAmount,
    isMaster: coupon.isMaster === true,
    maxDiscountAmount: Number.isFinite(Number(coupon.maxDiscountAmount))
      ? Number(coupon.maxDiscountAmount)
      : null,
  };
}
