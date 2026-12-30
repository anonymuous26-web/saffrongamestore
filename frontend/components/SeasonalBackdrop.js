"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import { fetchJsonDeduped } from "@/lib/api";
import {
  SEASONAL_MAP,
  getVisitorMotionOff,
  normalizeSeasonalIntensity,
  setVisitorMotionOff,
} from "@/lib/seasonal";

const EXCLUDED_PREFIXES = [
  "/admin",
  "/cart",
  "/checkout",
  "/orders",
  "/support",
];

function NewYearCountdown({ targetIso }) {
  const [remaining, setRemaining] = useState(null);

  useEffect(() => {
    if (!targetIso) return;
    const targetMs = Date.parse(targetIso);
    if (!Number.isFinite(targetMs)) return;

    const tick = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setRemaining({ done: true, h: 0, m: 0, s: 0 });
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      setRemaining({ done: false, h, m, s });
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  if (!remaining || remaining.done) return null;
  const pad = (n) => String(n).padStart(2, "0");

  return (
    <span className="ml-2 inline-flex items-center rounded-md border border-[#F6C445]/40 bg-[#FF6A00]/15 px-2 py-0.5 font-mono text-[11px] font-bold text-[#F6C445]">
      {pad(remaining.h)}:{pad(remaining.m)}:{pad(remaining.s)}
    </span>
  );
}

export default function SeasonalBackdrop({
  previewCampaign = null,
  forcedPath = "",
}) {
  const routePathname = usePathname();
  const pathname = forcedPath || routePathname || "/";

  const [seasonal, setSeasonal] = useState(previewCampaign);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visitorOff, setVisitorOffState] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [nyBurstActive, setNyBurstActive] = useState(false);
  const [wishPopupOpen, setWishPopupOpen] = useState(false);

  const isExcluded = EXCLUDED_PREFIXES.some((p) => pathname.startsWith(p));
  const isHome = pathname === "/";
  const isCatalogOrProduct =
    pathname.startsWith("/explore") || pathname.startsWith("/games");

  useEffect(() => {
    if (previewCampaign) {
      setSeasonal(previewCampaign);
      return;
    }
    if (isExcluded) return;

    let mounted = true;
    fetchJsonDeduped("/api/storefront", 15_000)
      .then((data) => {
        if (!mounted) return;
        const s = data?.seasonal || null;
        if (s && s.festivalType && SEASONAL_MAP[s.festivalType]) {
          setSeasonal(s);
        } else {
          setSeasonal(null);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [previewCampaign, isExcluded]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    setReducedMotion(Boolean(mq?.matches));
    setVisitorOffState(getVisitorMotionOff());

    const onMq = (e) => setReducedMotion(e.matches);
    const onPref = () => setVisitorOffState(getVisitorMotionOff());
    const onVis = () => setTabHidden(document.hidden);

    mq?.addEventListener?.("change", onMq);
    window.addEventListener("saffron:seasonal-pref", onPref);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      mq?.removeEventListener?.("change", onMq);
      window.removeEventListener("saffron:seasonal-pref", onPref);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    if (
      !isHome ||
      seasonal?.festivalType !== "new_year" ||
      reducedMotion ||
      visitorOff ||
      normalizeSeasonalIntensity(seasonal?.intensity) === "static"
    ) {
      return;
    }
    try {
      const key = "saffron_ny_burst_v1";
      if (sessionStorage.getItem(key) === "1") return;
      sessionStorage.setItem(key, "1");
      setNyBurstActive(true);
      const timer = setTimeout(() => setNyBurstActive(false), 3200);
      return () => clearTimeout(timer);
    } catch {
      return;
    }
  }, [isHome, seasonal?.festivalType, seasonal?.intensity, reducedMotion, visitorOff]);

  useEffect(() => {
    const s = seasonal;
    if (!isHome || !s?.festivalType || !SEASONAL_MAP[s.festivalType]) {
      setWishPopupOpen(false);
      return;
    }
    try {
      const key = `saffron_wish_popup_${s.festivalType}`;
      if (sessionStorage.getItem(key) !== "1") {
        setWishPopupOpen(true);
      }
    } catch {
      setWishPopupOpen(true);
    }
  }, [isHome, seasonal]);

  function dismissWishPopup() {
    setWishPopupOpen(false);
    if (!seasonal?.festivalType) return;
    try {
      sessionStorage.setItem(`saffron_wish_popup_${seasonal.festivalType}`, "1");
    } catch {}
  }

  const meta = seasonal?.festivalType
    ? SEASONAL_MAP[seasonal.festivalType]
    : null;

  const intensity = normalizeSeasonalIntensity(seasonal?.intensity);
  const animateParticles =
    isHome &&
    Boolean(seasonal?.homepageParticles !== false) &&
    intensity !== "static" &&
    !reducedMotion &&
    !visitorOff &&
    !tabHidden;

  const particleSpecs = useMemo(() => {
    if (!animateParticles || !meta) return [];
    const count = intensity === "standard" ? 12 : 6;
    return Array.from({ length: count }, (_, idx) => ({
      id: idx,
      // Keep particles near outer edges (left 0-14% or right 86-98%) so center hero/cards stay clear
      leftPct: idx % 2 === 0 ? 2 + (idx * 2) % 12 : 86 + (idx * 2) % 12,
      delaySec: (idx * 0.65).toFixed(2),
      durationSec: (6 + (idx % 4) * 1.4).toFixed(1),
    }));
  }, [animateParticles, intensity, meta]);

  if (isExcluded || !seasonal || !meta || (!isHome && !isCatalogOrProduct)) {
    return null;
  }

  const greeting = seasonal.greetingText || meta.defaultGreeting;

  return (
    <>
      {/* Festival Wish Popup (shown once per session on homepage when a festival is active) */}
      {isHome && wishPopupOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${meta.label} greeting`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) dismissWishPopup();
          }}
        >
          <div
            className="relative w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-2xl"
            style={{
              borderColor: `${meta.accent}55`,
              boxShadow: `0 20px 50px -15px ${meta.accent}40`,
            }}
          >
            <button
              type="button"
              onClick={dismissWishPopup}
              aria-label="Close festival greeting"
              className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-secondary transition hover:bg-elevated hover:text-primary"
            >
              <X className="h-4 w-4" />
            </button>

            <div
              className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border"
              style={{
                borderColor: `${meta.accent}44`,
                backgroundColor: `${meta.accent}1A`,
                color: meta.accent,
              }}
            >
              <Sparkles className="h-6 w-6" />
            </div>

            <p
              className="text-xs font-bold uppercase tracking-[0.18em]"
              style={{ color: meta.accent }}
            >
              {meta.label}
            </p>

            <h2 className="mt-2 text-lg font-bold text-primary">
              {greeting}
            </h2>

            {seasonal.festivalType === "new_year" && seasonal.showCountdown && (
              <div className="mt-3 flex justify-center">
                <NewYearCountdown targetIso={seasonal.countdownTargetIso} />
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {seasonal.collectionHref && (
                <Link
                  href={seasonal.collectionHref}
                  onClick={dismissWishPopup}
                  className="rounded-xl px-4 py-2 text-xs font-bold transition"
                  style={{
                    backgroundColor: meta.accent,
                    color: meta.accentText || "#ffffff",
                  }}
                >
                  Explore Offers
                </Link>
              )}
              <button
                type="button"
                onClick={dismissWishPopup}
                className="cursor-pointer rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
              >
                Continue to Store
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Homepage-only edge decorative layer (non-interactive, below menus/modals) */}
      {isHome && seasonal.heroDecoration !== false && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 hidden overflow-hidden md:block"
        >
          {/* Subtle atmospheric radial bloom */}
          <div
            className="absolute inset-x-0 top-16 h-64 opacity-35"
            style={{
              background: `radial-gradient(ellipse 70% 50% at 50% 0%, ${meta.accent}24, transparent 70%)`,
            }}
          />
          {/* Edge corner SVG motifs */}
          {seasonal.festivalType === "christmas" && (
            <div
              className="absolute inset-x-0 top-16 h-1 opacity-70"
              style={{
                background:
                  "linear-gradient(90deg, rgba(57,201,130,0.45), transparent 25%, transparent 75%, rgba(217,68,63,0.45))",
              }}
            />
          )}

          {seasonal.festivalType === "diwali" && (
            <svg
              viewBox="0 0 64 64"
              className="absolute bottom-6 left-4 h-12 w-12 opacity-75"
              fill="none"
            >
              <path
                d="M12 38c0 10 9 16 20 16s20-6 20-16H12z"
                fill="#D97706"
              />
              <path
                d="M32 14c5 7 6 13 0 18-6-5-5-11 0-18z"
                fill="#F6C445"
              />
            </svg>
          )}

          {seasonal.festivalType === "navratri" && (
            <div
              className="absolute inset-x-0 top-16 h-1"
              style={{
                background:
                  "repeating-linear-gradient(90deg, #F59E0B 0 14px, #D946EF 14px 28px, transparent 28px 36px)",
                opacity: 0.5,
              }}
            />
          )}

          {seasonal.festivalType === "holi" && (
            <>
              <div
                className="absolute -left-10 top-28 h-28 w-28 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(236,72,153,0.16)" }}
              />
              <div
                className="absolute -right-10 top-36 h-28 w-28 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(6,182,212,0.16)" }}
              />
            </>
          )}
          {seasonal.festivalType === "durga_puja" && (
            <>
              <div
                className="absolute inset-x-0 top-16 h-1 opacity-75"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(225,29,72,0.55), rgba(246,196,69,0.35) 20%, transparent 40%, transparent 60%, rgba(246,196,69,0.35) 80%, rgba(225,29,72,0.55))",
                }}
              />
              <div
                className="absolute -left-8 top-24 h-32 w-32 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(225,29,72,0.16)" }}
              />
              <div
                className="absolute -right-8 top-24 h-32 w-32 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(246,196,69,0.14)" }}
              />
            </>
          )}
          {seasonal.festivalType === "makar_sankranti" && (
            <>
              <div
                className="absolute right-8 top-24 h-24 w-24 rotate-45 rounded-md border opacity-25"
                style={{
                  borderColor: "rgba(255,106,0,0.65)",
                  background:
                    "linear-gradient(135deg, rgba(255,106,0,0.18), rgba(56,189,248,0.14))",
                }}
              />
              <div
                className="absolute left-10 top-32 h-16 w-16 rotate-45 rounded-sm border opacity-20"
                style={{
                  borderColor: "rgba(246,196,69,0.6)",
                  background:
                    "linear-gradient(135deg, rgba(246,196,69,0.16), transparent)",
                }}
              />
            </>
          )}
          {seasonal.festivalType === "janmashtami" && (
            <>
              <div
                className="absolute -left-10 top-24 h-36 w-36 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(16,185,129,0.16)" }}
              />
              <div
                className="absolute -right-10 top-28 h-36 w-36 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(59,130,246,0.18)" }}
              />
            </>
          )}
          {seasonal.festivalType === "rama_navami" && (
            <>
              <div
                className="absolute inset-x-0 top-16 h-1 opacity-75"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(255,122,26,0.6), rgba(246,196,69,0.4) 22%, transparent 45%, transparent 55%, rgba(246,196,69,0.4) 78%, rgba(255,122,26,0.6))",
                }}
              />
              <div
                className="absolute -left-8 top-28 h-28 w-28 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(255,122,26,0.16)" }}
              />
              <div
                className="absolute -right-8 top-28 h-28 w-28 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(246,196,69,0.16)" }}
              />
            </>
          )}
          {seasonal.festivalType === "easter" && (
            <>
              <div
                className="absolute -left-10 top-28 h-32 w-32 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(243,213,115,0.16)" }}
              />
              <div
                className="absolute -right-10 top-32 h-32 w-32 rounded-full blur-2xl"
                style={{ backgroundColor: "rgba(167,139,250,0.16)" }}
              />
            </>
          )}

          {/* Lightweight New Year once-per-session burst */}
          {seasonal.festivalType === "new_year" && nyBurstActive && (
            <div className="absolute inset-x-0 top-20 flex justify-between px-12">
              <Sparkles className="h-8 w-8 animate-ping text-[#FF6A00]" />
              <Sparkles className="h-8 w-8 animate-ping text-[#F6C445]" />
            </div>
          )}

          {/* Edge-only CSS transform particles */}
          {particleSpecs.map((p) => {
            const color = p.id % 2 === 0 ? meta.accent : meta.secondary;
            if (seasonal.festivalType === "christmas") {
              return (
                <svg
                  key={p.id}
                  viewBox="0 0 24 24"
                  className="saffron-seasonal-particle absolute -top-6 h-3.5 w-3.5"
                  style={{
                    left: `${p.leftPct}%`,
                    color: p.id % 3 === 0 ? "#E0F2FE" : color,
                    animationDuration: `${p.durationSec}s`,
                    animationDelay: `${p.delaySec}s`,
                    animationPlayState: tabHidden ? "paused" : "running",
                  }}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" />
                </svg>
              );
            }
            if (seasonal.festivalType === "navratri" || seasonal.festivalType === "new_year") {
              return (
                <span
                  key={p.id}
                  className="saffron-seasonal-particle absolute -top-4 h-2.5 w-2.5 rotate-45 rounded-[2px]"
                  style={{
                    left: `${p.leftPct}%`,
                    backgroundColor: color,
                    boxShadow: `0 0 8px ${color}88`,
                    animationDuration: `${p.durationSec}s`,
                    animationDelay: `${p.delaySec}s`,
                    animationPlayState: tabHidden ? "paused" : "running",
                  }}
                />
              );
            }
            return (
              <span
                key={p.id}
                className="saffron-seasonal-particle absolute -top-4 h-2 w-2 rounded-full"
                style={{
                  left: `${p.leftPct}%`,
                  backgroundColor: color,
                  boxShadow: `0 0 10px ${color}99`,
                  animationDuration: `${p.durationSec}s`,
                  animationDelay: `${p.delaySec}s`,
                  animationPlayState: tabHidden ? "paused" : "running",
                }}
              />
            );
          })}
        </div>
      )}

      <style jsx global>{`
        @keyframes saffronSeasonalDrift {
          0% {
            transform: translate3d(0, 0, 0);
            opacity: 0;
          }
          15% {
            opacity: 0.75;
          }
          85% {
            opacity: 0.6;
          }
          100% {
            transform: translate3d(12px, 85vh, 0);
            opacity: 0;
          }
        }
        .saffron-seasonal-particle {
          animation-name: saffronSeasonalDrift;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          will-change: transform, opacity;
        }
        @media (prefers-reduced-motion: reduce) {
          .saffron-seasonal-particle {
            animation: none !important;
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}
