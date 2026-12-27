"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Copy, Megaphone, X } from "lucide-react";
import { apiUrl } from "@/lib/api";

const DISMISS_KEY = "nexus_announcement_dismissed_v1";

export default function AnnouncementStrip() {
  const pathname = usePathname();
  const [announcement, setAnnouncement] = useState(null);
  const [seasonalMotif, setSeasonalMotif] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") {
        setDismissed(true);
        return;
      }
    } catch {}

    let active = true;
    fetch(apiUrl("/api/storefront"), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.seasonal?.announcementDecoration) {
          setSeasonalMotif(data.seasonal.festivalType || "");
        }
        if (!data?.announcement?.enabled || !data?.announcement?.text) {
          return;
        }
        setAnnouncement(data.announcement);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (pathname?.startsWith("/admin") || dismissed || !announcement?.text) {
    return null;
  }

  function handleCopy() {
    if (!announcement.couponCode) return;
    navigator.clipboard?.writeText(announcement.couponCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  }

  return (
    <div
      role="region"
      aria-label="Store announcement"
      className="relative z-50 border-b border-glass-border bg-elevated text-primary"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 text-xs sm:gap-3 sm:px-4 sm:text-sm">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center">
          {seasonalMotif === "christmas" ? (
            <span aria-hidden="true" className="hidden items-center gap-1 sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-[#39C982]" />
              <span className="h-2 w-2 rounded-full bg-[#F6C445]" />
              <span className="h-2 w-2 rounded-full bg-[#D9443F]" />
            </span>
          ) : seasonalMotif === "navratri" ? (
            <span aria-hidden="true" className="hidden items-center gap-1 sm:inline-flex">
              <span className="h-2 w-2 rotate-45 bg-[#F59E0B]" />
              <span className="h-2 w-2 rotate-45 bg-[#D946EF]" />
            </span>
          ) : null}
          <Megaphone className="h-3.5 w-3.5 shrink-0 text-accent" />
          <p className="line-clamp-2 font-medium sm:truncate">{announcement.text}</p>

          {announcement.couponCode && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-accent/40 bg-accent/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-accent transition hover:bg-accent/25"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-success" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  {announcement.couponCode}
                </>
              )}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss announcement"
          className="shrink-0 cursor-pointer rounded-md p-1 text-secondary transition hover:bg-card hover:text-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
