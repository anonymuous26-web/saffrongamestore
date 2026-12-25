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
