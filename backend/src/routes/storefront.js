import { randomBytes } from "node:crypto";
import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, verifyRequestUser } from "../lib/firebaseAdmin.js";
import { requireAdmin } from "../lib/adminAuthorization.js";
import { serializeFirestoreValue, toMillis } from "../lib/serialize.js";
import { getCached, setCached } from "../lib/cache.js";
import {
  ALLOWED_FESTIVALS,
  FESTIVAL_DEFAULTS,
  normalizeIntensity,
  resolveActiveSeasonalCampaign,
} from "../lib/seasonalEngine.js";

const router = express.Router();

export const DEFAULT_SECTIONS = [
  { key: "hero", label: "Campaign Hero", visible: true, heading: "" },
  {
    key: "platforms",
    label: "Shop by Platform",
    visible: true,
    heading: "Shop by Platform",
  },
  {
    key: "deals",
    label: "Featured Deals",
    visible: true,
    heading: "Featured Deals",
  },
  {
    key: "spotlight",
    label: "Featured Spotlight",
    visible: true,
    heading: "Featured Spotlight",
  },
  {
    key: "arrivals",
    label: "New Arrivals",
    visible: true,
    heading: "New Arrivals",
  },
  {
    key: "genres",
    label: "Browse by Genre",
    visible: true,
    heading: "Browse by Genre",
  },
  {
    key: "how_it_works",
    label: "How It Works & Help",
    visible: true,
    heading: "How It Works",
  },
];

export const DEFAULT_HELP_TABS = {
  pc: {
    title: "PC Account Setup",
    steps: [
      "Place your order and pay using the UPI QR code or UPI ID shown at checkout.",
      "Submit your 12-digit UTR reference in My Orders for admin verification.",
      "Once verified, open My Orders and click Reveal Delivery Details to view your setup guide and credentials.",
      "Follow the offline-mode launch instructions before starting your game.",
    ],
    tutorialUrl: "",
  },
  console: {
    title: "PlayStation Setup",
    steps: [
      "Select your PlayStation edition on the product page before adding to cart.",
      "Complete UPI payment and submit your UTR reference in My Orders.",
      "Wait for admin verification — status updates live in your order timeline.",
      "Use the verified delivery instructions in My Orders to activate your console access.",
    ],
    tutorialUrl: "",
  },
};

export const DEFAULT_FAQS = [
  {
    id: "faq-1",
    category: "Payments",
    question: "How does manual UPI payment verification work?",
    answer:
      "After placing your order, scan or download the UPI QR code and pay the exact order total. Then submit your UTR / transaction reference in My Orders. An admin verifies the payment against merchant records before marking the order Verified.",
  },
  {
    id: "faq-2",
    category: "Delivery",
    question: "Where do I find my game details after payment is verified?",
    answer:
      "Open My Orders, locate your verified order, and click 'Reveal Delivery Details'. Only your signed-in account can access those instructions or codes.",
  },
  {
    id: "faq-3",
    category: "Orders",
    question: "Can I cancel an order after placing it?",
    answer:
      "Unpaid orders can be cancelled within the 20-second quick cancel window on the checkout confirmation screen. Submitted or verified orders require a support ticket.",
  },
  {
    id: "faq-4",
    category: "Support",
    question: "What if I entered the wrong UTR or need help with setup?",
    answer:
      "Open the Support & FAQs page and create a support ticket linked to your Order ID, or contact us via WhatsApp from the Contact page.",
  },
];

function isWithinDateWindow(startsAt, endsAt, nowMs = Date.now()) {
  if (startsAt) {
    const startMs = toMillis(startsAt);
    if (Number.isFinite(startMs) && startMs > 0 && nowMs < startMs) {
      return false;
    }
  }
  if (endsAt) {
    const endMs = toMillis(endsAt);
    if (Number.isFinite(endMs) && endMs > 0 && nowMs > endMs) {
      return false;
    }
  }
  return true;
}

// GET /api/storefront
router.get("/", async (req, res) => {
  try {
    const previewId =
      typeof req.query?.seasonalPreview === "string"
        ? req.query.seasonalPreview.trim().slice(0, 64)
        : "";
    let authorizedPreviewId = "";
    if (previewId) {
      const adminCheck = await requireAdmin(req).catch(() => ({ ok: false }));
      if (adminCheck?.ok) {
        authorizedPreviewId = previewId;
      }
    }

    if (!authorizedPreviewId) {
      const cached = await getCached("storefront:public");
      if (cached) {
        return res.set("Cache-Control", "no-store").json(cached);
      }
    }

    const [storefrontSnap, settingsSnap] = await Promise.all([
      adminDb.collection("config").doc("storefront").get(),
      adminDb.collection("config").doc("settings").get(),
    ]);

    const sf = storefrontSnap.exists
      ? serializeFirestoreValue(storefrontSnap.data())
      : {};
    const legacy = settingsSnap.exists
      ? serializeFirestoreValue(settingsSnap.data())
      : {};

    const rawAnnouncement = sf.announcement || {};
    const announcementText =
      typeof rawAnnouncement.text === "string" && rawAnnouncement.text.trim()
        ? rawAnnouncement.text.trim()
        : typeof legacy.marqueeText === "string" && legacy.marqueeText.trim()
          ? legacy.marqueeText.trim()
          : "Welcome to Nexus Gaming Marketplace!";

    const announcementActive =
      rawAnnouncement.enabled !== false &&
      isWithinDateWindow(rawAnnouncement.startsAt, rawAnnouncement.endsAt);

    const heroSlides = Array.isArray(sf.heroSlides)
      ? sf.heroSlides
          .filter((s) => s && (s.title || s.imageUrl))
          .slice(0, 5)
      : [];

    const sideTiles = Array.isArray(sf.sideTiles)
      ? sf.sideTiles.filter((t) => t && t.title).slice(0, 2)
      : [];

    const sections =
      Array.isArray(sf.sections) && sf.sections.length > 0
        ? sf.sections
        : DEFAULT_SECTIONS;

    const sfFestival = sf.festivalEffects || {};
    const allowedFestivals = new Set(["none", ...ALLOWED_FESTIVALS]);
    const legacyTheme = allowedFestivals.has(sfFestival.theme)
      ? sfFestival.theme
      : "none";

    const serverNow = new Date();
    const resolvedSeasonal = resolveActiveSeasonalCampaign(
      sf.seasonalCampaigns || [],
      serverNow,
      { includePreviewId: authorizedPreviewId }
    );

    const activeFestivalTheme = resolvedSeasonal
      ? resolvedSeasonal.festivalType
      : legacyTheme;

    const seasonal = resolvedSeasonal
      ? resolvedSeasonal
      : legacyTheme !== "none"
        ? {
            id: `legacy-${legacyTheme}`,
            festivalType: legacyTheme,
            displayName: FESTIVAL_DEFAULTS[legacyTheme]?.displayName || legacyTheme,
            enabled: true,
            mode: "auto",
            intensity: normalizeIntensity(sfFestival.intensity),
            greetingText:
              String(sfFestival.greetingText || "").trim() ||
              FESTIVAL_DEFAULTS[legacyTheme]?.defaultGreeting ||
              "",
            heroDecoration: true,
            announcementDecoration: true,
            homepageParticles: true,
            showCountdown: legacyTheme === "new_year",
            countdownTargetIso: null,
            eidOccasion: "",
            collectionHref: "",
            resolvedStatus: "active",
          }
        : null;

    const rawGiftMode = sfFestival.giftMode;
    const giftMode = ["none", "admin_coupon", "random_gift"].includes(rawGiftMode)
      ? rawGiftMode
      : sfFestival.giftEnabled && sfFestival.giftCouponCode
        ? "admin_coupon"
        : "none";

    const responseBody = {
      announcement: announcementActive
        ? {
            enabled: true,
            text: announcementText,
            couponCode: String(
              rawAnnouncement.couponCode || legacy.promoCode || ""
            )
              .trim()
              .toUpperCase(),
            startsAt: rawAnnouncement.startsAt || null,
            endsAt: rawAnnouncement.endsAt || null,
          }
        : { enabled: false, text: "", couponCode: "" },
      seasonal,
      festivalEffects: {
        theme: activeFestivalTheme,
        intensity: seasonal?.intensity || normalizeIntensity(sfFestival.intensity),
        giftMode,
        giftEnabled: giftMode !== "none",
        giftCouponCode:
          giftMode === "admin_coupon"
            ? String(sfFestival.giftCouponCode || "").trim().toUpperCase()
            : "",
        giftLabel: String(sfFestival.giftLabel || "").trim(),
        greetingText:
          seasonal?.greetingText ||
          String(sfFestival.greetingText || "").trim(),
        randomMinPercent: Number(sfFestival.randomMinPercent) || 10,
        randomMaxPercent: Number(sfFestival.randomMaxPercent) || 30,
        randomGameCount: Number(sfFestival.randomGameCount) || 3,
      },
      offerDisplay: {
        enabled: Boolean(sf.offerDisplay?.enabled),
        badge: String(sf.offerDisplay?.badge || "LIMITED OFFER").trim(),
        title: String(sf.offerDisplay?.title || "").trim(),
        description: String(sf.offerDisplay?.description || "").trim(),
        discountText: String(sf.offerDisplay?.discountText || "").trim(),
        ctaLabel: String(sf.offerDisplay?.ctaLabel || "Explore Offers").trim(),
        ctaHref: String(sf.offerDisplay?.ctaHref || "/explore?discounted=true").trim(),
      },
      maintenanceMode: {
        enabled: Boolean(sf.maintenanceMode?.enabled),
        title: String(
          sf.maintenanceMode?.title || "Store Under Maintenance"
        ).trim(),
        message: String(
          sf.maintenanceMode?.message ||
            "We are currently performing scheduled maintenance. Please check back shortly."
        ).trim(),
      },
      comingSoonPlatforms: {
        xbox: sf.comingSoonPlatforms?.xbox !== false,
        subscriptions: sf.comingSoonPlatforms?.subscriptions !== false,
      },
      heroSlides,
      sideTiles,
      sections,
      spotlightGameIds: Array.isArray(sf.spotlightGameIds)
        ? sf.spotlightGameIds
        : [],
      collections: Array.isArray(sf.collections) ? sf.collections : [],
      helpTabs: sf.helpTabs || DEFAULT_HELP_TABS,
      faqs:
        Array.isArray(sf.faqs) && sf.faqs.length > 0 ? sf.faqs : DEFAULT_FAQS,
    };

    await setCached("storefront:public", responseBody, 60);
    if (res.headersSent) return;
    return res.set("Cache-Control", "no-store").json(responseBody);
  } catch (error) {
    console.error("Storefront config load failed:", error);
    if (res.headersSent) return;
    return res
      .status(500)
      .json({ error: "Unable to load storefront configuration." });
  }
});

// POST /api/storefront/claim-festival-gift
// Generates or returns a unique per-user random discount coupon valid on a
// random subset of games when festivalEffects.giftMode === "random_gift".
router.post("/claim-festival-gift", async (req, res) => {
  try {
    const sfSnap = await adminDb.collection("config").doc("storefront").get();
    const sf = sfSnap.exists ? sfSnap.data() || {} : {};
    const fe = sf.festivalEffects || {};

    if (!fe.theme || fe.theme === "none" || fe.giftMode !== "random_gift") {
      return res.status(400).json({
        error: "Random festival gifts are not currently enabled.",
      });
    }

    const user = await verifyRequestUser(req).catch(() => null);
    const visitorId = String(req.body?.visitorId || "")
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 64);

    if (!user?.uid && visitorId.length < 8) {
      return res.status(400).json({ error: "Missing visitor identifier." });
    }

    const claimOwner = user?.uid ? `uid_${user.uid}` : `vis_${visitorId}`;
    const claimId = `${fe.theme}_${claimOwner}`;
    const claimRef = adminDb.collection("festivalGiftClaims").doc(claimId);
    const existingClaim = await claimRef.get();

    if (existingClaim.exists) {
      const data = existingClaim.data() || {};
      return res.json({
        code: data.code,
        discountPercent: data.discountPercent,
        eligibleGames: Array.isArray(data.eligibleGames) ? data.eligibleGames : [],
        giftLabel: fe.giftLabel || `${data.discountPercent}% OFF Mystery Gift`,
      });
    }

    const gamesSnap = await adminDb.collection("games").limit(80).get();
    const activeGames = gamesSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .filter(
        (g) =>
          g.draft !== true &&
          g.hidden !== true &&
          (g.stockCount === undefined || Number(g.stockCount) > 0)
      );

    if (activeGames.length === 0) {
      return res
        .status(503)
        .json({ error: "No eligible games available for random gift." });
    }

    for (let i = activeGames.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [activeGames[i], activeGames[j]] = [activeGames[j], activeGames[i]];
    }

    const desiredCount = Math.max(
      1,
      Math.min(5, Number(fe.randomGameCount) || 3)
    );
    const pickedGames = activeGames
      .slice(0, Math.min(desiredCount, activeGames.length))
      .map((g) => ({ id: g.id, title: g.title || "Game" }));

    const minPct = Math.max(5, Math.min(80, Number(fe.randomMinPercent) || 10));
    const maxPct = Math.max(minPct, Math.min(90, Number(fe.randomMaxPercent) || 30));
    const discountPercent =
      minPct + Math.floor(Math.random() * (maxPct - minPct + 1));

    const code = `NXGIFT-${randomBytes(3).toString("hex").toUpperCase()}`;

    await Promise.all([
      adminDb
        .collection("coupons")
        .doc(code)
        .set({
          code,
          discountType: "percent",
          discountPercent,
          discountAmount: 0,
          minOrderAmount: 0,
          maxDiscountAmount: 0,
          maxUsesTotal: 1,
          usedCount: 0,
          maxUsesPerUser: 1,
          applicableGameIds: pickedGames.map((g) => g.id),
          applicablePlatforms: [],
          isMaster: false,
          isActive: true,
          startsAt: null,
          expiresAt: null,
          lifetime: true,
          source: "festival_random_gift",
          festivalTheme: fe.theme,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        }),
      claimRef.set({
        theme: fe.theme,
        owner: claimOwner,
        code,
        discountPercent,
        eligibleGames: pickedGames,
        createdAt: FieldValue.serverTimestamp(),
      }),
    ]);

    return res.status(201).json({
      code,
      discountPercent,
      eligibleGames: pickedGames,
      giftLabel: fe.giftLabel || `${discountPercent}% OFF Mystery Gift`,
    });
  } catch (error) {
    console.error("Claim festival gift failed:", error);
    return res
      .status(500)
      .json({ error: "Unable to generate your festival gift right now." });
  }
});

export default router;
