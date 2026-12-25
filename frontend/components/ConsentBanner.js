"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cookie, ShieldCheck, SlidersHorizontal, X } from "lucide-react";

const CONSENT_STORAGE_KEY = "nexus_consent_v1";

export function openCookiePreferences() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("nexus:open-consent"));
  }
}

export default function ConsentBanner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      } else {
        const parsed = JSON.parse(saved);
        setAgeConfirmed(Boolean(parsed?.age18Plus));
        setAnalyticsEnabled(Boolean(parsed?.analytics));
      }
    } catch {
      setVisible(true);
    }

    const handleReopen = () => {
      setError("");
      setShowCustomize(true);
      setVisible(true);
    };
    window.addEventListener("nexus:open-consent", handleReopen);
    return () => window.removeEventListener("nexus:open-consent", handleReopen);
  }, []);

  if (pathname?.startsWith("/admin") || !visible) {
    return null;
  }

  function saveConsent(analyticsChoice) {
    if (!ageConfirmed) {
      setError(
        "Please confirm that you are 18+ years old (or have verifiable guardian consent) to continue."
      );
      return;
    }

    const payload = {
      age18Plus: true,
      essentialCookies: true,
      analytics: Boolean(analyticsChoice),
      dpdpAccepted: true,
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(payload));
      window.dispatchEvent(new Event("nexus:consent-updated"));
    } catch {}

    setError("");
    setVisible(false);
  }

  return (
    <aside
      role="dialog"
      aria-label="Age restriction, DPDP privacy, and cookie consent"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-3xl rounded-2xl border border-glass-border bg-card p-5 shadow-2xl sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
            <Cookie className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-primary sm:text-base">
              18+ Age Confirmation, Cookies &amp; DPDP Consent
            </h2>
            <p className="text-xs text-secondary">
              Compliant with the Digital Personal Data Protection (DPDP) Act,
              2023
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => saveConsent(false)}
          aria-label="Accept essential cookies and close"
          className="cursor-pointer rounded-lg p-1.5 text-secondary transition hover:bg-elevated hover:text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-3 text-xs leading-5 text-secondary">
        We use strictly necessary <code className="text-primary">HttpOnly</code>{" "}
        session cookies for authentication and cart persistence. Review our{" "}
        <Link href="/privacy-policy" className="text-accent hover:underline">
          Privacy Policy
        </Link>
        ,{" "}
        <Link href="/terms" className="text-accent hover:underline">
          Terms
        </Link>
        , and{" "}
        <Link href="/data-security" className="text-accent hover:underline">
          Data Security
        </Link>{" "}
        standards.
      </p>

      {/* 18+ Age Restriction Checkbox */}
      <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-glass-border bg-background p-3 text-xs text-primary">
        <input
          type="checkbox"
          checked={ageConfirmed}
          onChange={(e) => {
            setAgeConfirmed(e.target.checked);
            if (e.target.checked) setError("");
          }}
          className="mt-0.5 h-4 w-4 accent-[#FF6A00]"
        />
        <span>
          <strong>18+ Age Restriction:</strong> I confirm that I am at least{" "}
          <strong>18 years of age</strong> (or accessing with verifiable
          parent/guardian consent) and consent to data processing under the DPDP
          Act, 2023.
        </span>
      </label>

      {showCustomize && (
        <div className="mt-3 space-y-2 rounded-xl border border-glass-border bg-background p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-primary">
                Strictly Necessary Cookies
              </p>
              <p className="text-secondary">
                Required for secure login, cart, and order protection.
              </p>
            </div>
            <span className="rounded bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
              ALWAYS ON
            </span>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-2 border-t border-glass-border pt-2">
            <div>
              <p className="font-semibold text-primary">
                Preferences &amp; Performance
              </p>
              <p className="text-secondary">
                Remembers theme mode, recently viewed games, and UI preferences.
              </p>
            </div>
            <input
              type="checkbox"
              checked={analyticsEnabled}
              onChange={(e) => setAnalyticsEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#FF6A00]"
            />
          </label>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={() => setShowCustomize((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-glass-border bg-background px-3.5 py-2 text-xs font-semibold text-secondary transition hover:border-accent hover:text-primary"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {showCustomize ? "Hide Options" : "Customize"}
        </button>

        <button
          type="button"
          onClick={() => saveConsent(false)}
          className="cursor-pointer rounded-lg border border-glass-border bg-elevated px-4 py-2 text-xs font-semibold text-primary transition hover:border-accent"
        >
          Essential Only
        </button>

        <button
          type="button"
          onClick={() => saveConsent(analyticsEnabled)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Accept &amp; Confirm 18+
        </button>
      </div>
    </aside>
  );
}
