import express from "express";
import { adminDb } from "../lib/firebaseAdmin.js";
import { serializeFirestoreValue, toMillis } from "../lib/serialize.js";
import { getCached, setCached } from "../lib/cache.js";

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
    title: "PlayStation & Xbox Setup",
    steps: [
      "Select your PlayStation or Xbox edition on the product page before adding to cart.",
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
      "Unpaid orders can be cancelled within the 1-minute quick cancel window on the checkout confirmation screen. Submitted or verified orders require a support ticket.",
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
router.get("/", async (_req, res) => {
  try {
    const cached = await getCached("storefront:public");
    if (cached) {
      return res.set("Cache-Control", "no-store").json(cached);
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
    return res.set("Cache-Control", "no-store").json(responseBody);
  } catch (error) {
    console.error("Storefront config load failed:", error);
    return res
      .status(500)
      .json({ error: "Unable to load storefront configuration." });
  }
});

export default router;
