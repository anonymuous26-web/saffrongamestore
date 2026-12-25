"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { apiUrl } from "@/lib/api";

const CONSENT_STORAGE_KEY = "nexus_consent_v1";
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "";

function readAnalyticsConsent() {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.dpdpAccepted === true && parsed?.analytics === true;
  } catch {
    return false;
  }
}

export default function AnalyticsTracker() {
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const syncConsent = () => setAllowed(readAnalyticsConsent());
    syncConsent();

    window.addEventListener("storage", syncConsent);
    window.addEventListener("nexus:consent-updated", syncConsent);
    return () => {
      window.removeEventListener("storage", syncConsent);
      window.removeEventListener("nexus:consent-updated", syncConsent);
    };
  }, []);

  useEffect(() => {
    if (!allowed || !pathname) return;

    let loadMs = null;
    let ttfbMs = null;
    try {
      const navEntry = performance.getEntriesByType?.("navigation")?.[0];
      if (navEntry) {
        if (Number.isFinite(navEntry.domContentLoadedEventEnd) && navEntry.domContentLoadedEventEnd > 0) {
          loadMs = Math.round(navEntry.domContentLoadedEventEnd);
        }
        if (Number.isFinite(navEntry.responseStart) && navEntry.responseStart > 0) {
          ttfbMs = Math.round(navEntry.responseStart);
        }
      }
    } catch {
      // Ignore performance API errors
    }

    const payload = JSON.stringify({ path: pathname, loadMs, ttfbMs });
    const endpoint = apiUrl("/api/analytics/pageview");

    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon(endpoint, blob);
    } else {
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }

    if (GA_ID && typeof window.gtag === "function") {
      window.gtag("config", GA_ID, { page_path: pathname });
    }
  }, [allowed, pathname]);

  if (!allowed || !GA_ID) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`}
        strategy="afterInteractive"
      />
      <Script id="nexus-ga-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${GA_ID}', { anonymize_ip: true });
        `}
      </Script>
    </>
  );
}
