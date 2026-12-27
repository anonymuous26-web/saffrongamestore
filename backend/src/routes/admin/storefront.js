import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../lib/firebaseAdmin.js";
import { requireAdmin } from "../../lib/adminAuthorization.js";
import { serializeFirestoreValue } from "../../lib/serialize.js";
import { recordAdminAudit } from "../../lib/audit.js";
import { delCachedPrefix } from "../../lib/cache.js";
import {
  DEFAULT_FAQS,
  DEFAULT_HELP_TABS,
  DEFAULT_SECTIONS,
} from "../storefront.js";
import {
  ALLOWED_FESTIVALS,
  getCampaignStatus,
  normalizeCampaign,
  normalizeIntensity,
  validateCampaign,
} from "../../lib/seasonalEngine.js";

const router = express.Router();
const storefrontRef = () => adminDb.collection("config").doc("storefront");
const settingsRef = () => adminDb.collection("config").doc("settings");

// GET /api/admin/storefront
router.get("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const [sfSnap, legacySnap] = await Promise.all([
      storefrontRef().get(),
      settingsRef().get(),
    ]);

    const sf = sfSnap.exists ? serializeFirestoreValue(sfSnap.data()) : {};
    const legacy = legacySnap.exists
      ? serializeFirestoreValue(legacySnap.data())
      : {};

    const sfFestival = sf.festivalEffects || {};
    const rawGiftMode = sfFestival.giftMode;
    const giftMode = ["none", "admin_coupon", "random_gift"].includes(rawGiftMode)
      ? rawGiftMode
      : sfFestival.giftEnabled && sfFestival.giftCouponCode
        ? "admin_coupon"
        : "none";

    return res.json({
      config: {
        announcement: {
          enabled: sf.announcement?.enabled !== false,
          text: sf.announcement?.text || legacy.marqueeText || "",
          couponCode:
            sf.announcement?.couponCode || legacy.promoCode || "",
          startsAt: sf.announcement?.startsAt || "",
          endsAt: sf.announcement?.endsAt || "",
        },
        festivalEffects: {
          theme: String(sfFestival.theme || "none"),
          intensity: normalizeIntensity(sfFestival.intensity),
          giftMode,
          giftEnabled: giftMode !== "none",
          giftCouponCode: String(sfFestival.giftCouponCode || ""),
          adminCouponDiscountPercent:
            Number(sfFestival.adminCouponDiscountPercent) || 15,
          giftLabel: String(sfFestival.giftLabel || ""),
          greetingText: String(sfFestival.greetingText || ""),
          randomMinPercent: Number(sfFestival.randomMinPercent) || 10,
          randomMaxPercent: Number(sfFestival.randomMaxPercent) || 30,
          randomGameCount: Number(sfFestival.randomGameCount) || 3,
        },
        seasonalCampaigns: (Array.isArray(sf.seasonalCampaigns)
          ? sf.seasonalCampaigns
          : []
        ).map((c, idx) => {
          const norm = normalizeCampaign(c, idx);
          return { ...norm, status: getCampaignStatus(norm, new Date()) };
        }),
        offerDisplay: {
          enabled: Boolean(sf.offerDisplay?.enabled),
          badge: String(sf.offerDisplay?.badge || "LIMITED OFFER"),
          title: String(sf.offerDisplay?.title || ""),
          description: String(sf.offerDisplay?.description || ""),
          discountText: String(sf.offerDisplay?.discountText || ""),
          ctaLabel: String(sf.offerDisplay?.ctaLabel || "Explore Offers"),
          ctaHref: String(sf.offerDisplay?.ctaHref || "/explore?discounted=true"),
        },
        maintenanceMode: {
          enabled: Boolean(sf.maintenanceMode?.enabled),
          title: String(
            sf.maintenanceMode?.title || "Store Under Maintenance"
          ),
          message: String(
            sf.maintenanceMode?.message ||
              "We are currently performing scheduled maintenance. Please check back shortly."
          ),
        },
        comingSoonPlatforms: {
          xbox: sf.comingSoonPlatforms?.xbox !== false,
          subscriptions: sf.comingSoonPlatforms?.subscriptions !== false,
        },
        heroSlides: Array.isArray(sf.heroSlides) ? sf.heroSlides : [],
        sideTiles: Array.isArray(sf.sideTiles) ? sf.sideTiles : [],
        sections:
          Array.isArray(sf.sections) && sf.sections.length > 0
            ? sf.sections
            : DEFAULT_SECTIONS,
        spotlightGameIds: Array.isArray(sf.spotlightGameIds)
          ? sf.spotlightGameIds
          : [],
        collections: Array.isArray(sf.collections) ? sf.collections : [],
        helpTabs: sf.helpTabs || DEFAULT_HELP_TABS,
        faqs:
          Array.isArray(sf.faqs) && sf.faqs.length > 0
            ? sf.faqs
            : DEFAULT_FAQS,
      },
    });
  } catch (error) {
    console.error("Admin load storefront failed:", error);
    return res
      .status(500)
      .json({ error: "Unable to load storefront configuration." });
  }
});

// PUT /api/admin/storefront
router.put("/", async (req, res) => {
  const auth = await requireAdmin(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  try {
    const body = req.body || {};
    const payload = { updatedAt: FieldValue.serverTimestamp() };

    if (body.announcement && typeof body.announcement === "object") {
      const text = String(body.announcement.text || "").trim().slice(0, 240);
      const couponCode = String(body.announcement.couponCode || "")
        .trim()
        .toUpperCase()
        .slice(0, 30);
      const startsAt = body.announcement.startsAt
        ? String(body.announcement.startsAt).trim()
        : null;
      const endsAt = body.announcement.endsAt
        ? String(body.announcement.endsAt).trim()
        : null;

      payload.announcement = {
        enabled: body.announcement.enabled !== false,
        text,
        couponCode,
        startsAt,
        endsAt,
      };

      // Keep legacy config/settings marqueeText synced
      if (text) {
        await settingsRef().set(
          { marqueeText: text, updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
      }
    }

    if (Array.isArray(body.heroSlides)) {
      payload.heroSlides = body.heroSlides.slice(0, 5).map((s, idx) => ({
        id: String(s?.id || `slide-${idx + 1}`),
        title: String(s?.title || "").trim().slice(0, 120),
        subtitle: String(s?.subtitle || "").trim().slice(0, 240),
        platform: String(s?.platform || "").trim().slice(0, 40),
        ctaLabel: String(s?.ctaLabel || "Explore Deal").trim().slice(0, 40),
        ctaHref: String(s?.ctaHref || "/explore").trim().slice(0, 200),
        imageUrl: String(s?.imageUrl || "").trim().slice(0, 500),
      }));
    }

    if (Array.isArray(body.sideTiles)) {
      payload.sideTiles = body.sideTiles.slice(0, 2).map((t, idx) => ({
        id: String(t?.id || `tile-${idx + 1}`),
        title: String(t?.title || "").trim().slice(0, 80),
        subtitle: String(t?.subtitle || "").trim().slice(0, 120),
        ctaHref: String(t?.ctaHref || "/explore").trim().slice(0, 200),
        imageUrl: String(t?.imageUrl || "").trim().slice(0, 500),
      }));
    }

    if (Array.isArray(body.sections)) {
      payload.sections = body.sections.map((sec) => ({
        key: String(sec?.key || ""),
        label: String(sec?.label || sec?.key || ""),
        visible: sec?.visible !== false,
        heading: String(sec?.heading || "").trim().slice(0, 100),
      }));
    }

    if (Array.isArray(body.spotlightGameIds)) {
      payload.spotlightGameIds = body.spotlightGameIds
        .map((id) => String(id || "").trim())
        .filter(Boolean)
        .slice(0, 12);
    }

    if (Array.isArray(body.collections)) {
      payload.collections = body.collections.slice(0, 10).map((col, idx) => ({
        id: String(col?.id || `col-${idx + 1}`),
        title: String(col?.title || "").trim().slice(0, 80),
        subtitle: String(col?.subtitle || "").trim().slice(0, 160),
        gameIds: Array.isArray(col?.gameIds)
          ? col.gameIds.map((g) => String(g).trim()).filter(Boolean)
          : [],
      }));
    }

    if (body.helpTabs && typeof body.helpTabs === "object") {
      const cleanTab = (tab, fallback) => ({
        title: String(tab?.title || fallback.title).trim().slice(0, 80),
        steps: Array.isArray(tab?.steps)
          ? tab.steps
              .map((s) => String(s || "").trim().slice(0, 300))
              .filter(Boolean)
          : fallback.steps,
        tutorialUrl: String(tab?.tutorialUrl || "").trim().slice(0, 300),
      });
      payload.helpTabs = {
        pc: cleanTab(body.helpTabs.pc, DEFAULT_HELP_TABS.pc),
        console: cleanTab(body.helpTabs.console, DEFAULT_HELP_TABS.console),
      };
    }

    if (Array.isArray(body.faqs)) {
      payload.faqs = body.faqs.slice(0, 40).map((f, idx) => ({
        id: String(f?.id || `faq-${idx + 1}`),
        category: String(f?.category || "General").trim().slice(0, 40),
        question: String(f?.question || "").trim().slice(0, 200),
        answer: String(f?.answer || "").trim().slice(0, 1000),
      }));
    }

    if (body.disableAllSeasonal === true) {
      const existingSf = (await storefrontRef().get()).data() || {};
      const existingCampaigns = Array.isArray(existingSf.seasonalCampaigns)
        ? existingSf.seasonalCampaigns
        : [];
      payload.seasonalCampaigns = existingCampaigns.map((c, idx) => ({
        ...normalizeCampaign(c, idx),
        enabled: false,
        mode: "off",
      }));
      payload.festivalEffects = {
        ...(existingSf.festivalEffects || {}),
        theme: "none",
        giftMode: "none",
        giftEnabled: false,
      };
    }

    if (Array.isArray(body.seasonalCampaigns)) {
      const normalizedList = [];
      for (let i = 0; i < body.seasonalCampaigns.length; i += 1) {
        const norm = normalizeCampaign(body.seasonalCampaigns[i], i);
        const validationError = validateCampaign(norm);
        if (validationError) {
          return res.status(400).json({ error: validationError });
        }
        normalizedList.push(norm);
      }
      payload.seasonalCampaigns = normalizedList;
    }

    if (body.festivalEffects && typeof body.festivalEffects === "object") {
      const allowedFestivals = new Set(["none", ...ALLOWED_FESTIVALS]);
      const allowedGiftModes = new Set(["none", "admin_coupon", "random_gift"]);
      const fe = body.festivalEffects;
      const giftMode = allowedGiftModes.has(fe.giftMode)
        ? fe.giftMode
        : fe.giftEnabled
          ? "admin_coupon"
          : "none";
      const minPct = Math.max(5, Math.min(80, Number(fe.randomMinPercent) || 10));
      const maxPct = Math.max(minPct, Math.min(90, Number(fe.randomMaxPercent) || 30));
      const gameCount = Math.max(1, Math.min(5, Number(fe.randomGameCount) || 3));
      const adminCouponDiscountPercent = Math.max(
        1,
        Math.min(99, Number(fe.adminCouponDiscountPercent) || 15)
      );
      const giftCouponCode =
        giftMode === "admin_coupon"
          ? String(fe.giftCouponCode || "").trim().toUpperCase().slice(0, 30)
          : "";

      payload.festivalEffects = {
        theme: allowedFestivals.has(fe.theme) ? fe.theme : "none",
        intensity: normalizeIntensity(fe.intensity),
        giftMode,
        giftEnabled: giftMode !== "none",
        giftCouponCode,
        adminCouponDiscountPercent,
        giftLabel: String(fe.giftLabel || "").trim().slice(0, 80),
        greetingText: String(fe.greetingText || "").trim().slice(0, 140),
        randomMinPercent: minPct,
        randomMaxPercent: maxPct,
        randomGameCount: gameCount,
      };

      // Ensure admin-created festival coupon exists in the Master Coupons collection
      if (
        giftMode === "admin_coupon" &&
        /^[A-Z0-9_-]{3,30}$/.test(giftCouponCode)
      ) {
        const couponRef = adminDb.collection("coupons").doc(giftCouponCode);
        const existingCoupon = await couponRef.get();
        if (!existingCoupon.exists) {
          await couponRef.set({
            code: giftCouponCode,
            discountType: "percent",
            discountPercent: adminCouponDiscountPercent,
            discountAmount: 0,
            minOrderAmount: 0,
            maxDiscountAmount: 0,
            maxUsesTotal: 0,
            usedCount: 0,
            maxUsesPerUser: 1,
            applicableGameIds: [],
            applicablePlatforms: [],
            isMaster: false,
            isActive: true,
            startsAt: null,
            expiresAt: null,
            lifetime: true,
            source: "festival_admin",
            festivalTheme: payload.festivalEffects.theme,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
    }

    if (body.offerDisplay && typeof body.offerDisplay === "object") {
      const od = body.offerDisplay;
      payload.offerDisplay = {
        enabled: Boolean(od.enabled),
        badge: String(od.badge || "LIMITED OFFER").trim().slice(0, 40),
        title: String(od.title || "").trim().slice(0, 120),
        description: String(od.description || "").trim().slice(0, 240),
        discountText: String(od.discountText || "").trim().slice(0, 40),
        ctaLabel: String(od.ctaLabel || "Explore Offers").trim().slice(0, 40),
        ctaHref: String(od.ctaHref || "/explore?discounted=true").trim().slice(0, 200),
      };
    }

    if (body.maintenanceMode && typeof body.maintenanceMode === "object") {
      const mm = body.maintenanceMode;
      payload.maintenanceMode = {
        enabled: Boolean(mm.enabled),
        title: String(mm.title || "Store Under Maintenance")
          .trim()
          .slice(0, 120),
        message: String(
          mm.message ||
            "We are currently performing scheduled maintenance. Please check back shortly."
        )
          .trim()
          .slice(0, 300),
      };
    }

    if (
      body.comingSoonPlatforms &&
      typeof body.comingSoonPlatforms === "object"
    ) {
      const cs = body.comingSoonPlatforms;
      payload.comingSoonPlatforms = {
        xbox: cs.xbox !== false,
        subscriptions: cs.subscriptions !== false,
      };
    }

    await storefrontRef().set(payload, { merge: true });
    await delCachedPrefix("storefront:");
    await delCachedPrefix("marquee:");

    await recordAdminAudit({
      adminUid: auth.user.uid,
      adminEmail: auth.user.email,
      action: "update_storefront",
      targetType: "config",
      targetId: "storefront",
      summary: `Updated storefront configuration (${Object.keys(payload).join(", ")})`,
    });

    return res.json({ ok: true });
  } catch (error) {
    console.error("Admin save storefront failed:", error);
    return res
      .status(500)
      .json({ error: "Unable to save storefront configuration." });
  }
});

export default router;
