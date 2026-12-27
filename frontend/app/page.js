"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  onSnapshot,
  collection,
  query,
  orderBy,
  limit,
} from "firebase/firestore";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Gamepad2,
  Tv,
  Layers,
  Tag,
  Sparkles,
  Clock3,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  ShoppingCart,
  ExternalLink,
  Package,
} from "lucide-react";

import { db } from "@/firebase";
import { useCart } from "@/contexts/CartContext";
import { apiUrl, fetchJsonDeduped } from "@/lib/api";
import GameCard from "@/components/GameCard";

const PLATFORMS = [
  {
    name: "PC",
    subtitle: "Steam, Epic & Offline Editions",
    icon: Monitor,
    href: "/explore?platform=PC",
  },
  {
    name: "PlayStation",
    subtitle: "PS4 & PS5 Digital Editions",
    icon: Gamepad2,
    href: "/explore?platform=PlayStation",
  },
];

const GENRES = [
  "Action RPG",
  "Open-World Action",
  "Open-World RPG",
  "Action-Adventure",
  "Survival Horror",
  "FPS",
  "Racing",
  "Sports",
];

const DEFAULT_SECTIONS = [
  { key: "hero", visible: true, heading: "" },
  { key: "platforms", visible: true, heading: "Shop by Platform" },
  { key: "deals", visible: true, heading: "Featured Deals" },
  { key: "spotlight", visible: true, heading: "Featured Spotlight" },
  { key: "arrivals", visible: true, heading: "New Arrivals" },
  { key: "genres", visible: true, heading: "Browse by Genre" },
  { key: "how_it_works", visible: true, heading: "How It Works" },
];

const formatINR = (val) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val) || 0);

function toMillis(val) {
  if (!val) return 0;
  if (typeof val.toMillis === "function") return val.toMillis();
  if (typeof val.seconds === "number") return val.seconds * 1000;
  const parsed = Date.parse(val);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function Home() {
  const [games, setGames] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [storefront, setStorefront] = useState(null);
  const [loading, setLoading] = useState(true);
  const [gamesError, setGamesError] = useState(false);

  const [slideIndex, setSlideIndex] = useState(0);
  const [slideDir, setSlideDir] = useState("next");
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const heroDragStartX = useRef(null);
  const heroDragging = useRef(false);
  const [helpTab, setHelpTab] = useState("pc");
  const [homePlatform, setHomePlatform] = useState("all");

  const { addToCart } = useCart();

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    let unsub = () => {};

    Promise.all([
      fetchJsonDeduped("/api/games?limit=40"),
      fetchJsonDeduped("/api/games?platform=PC&limit=24"),
      fetchJsonDeduped("/api/games?platform=PlayStation&limit=24"),
      fetchJsonDeduped("/api/storefront"),
      fetchJsonDeduped("/api/bundles"),
    ]).then(([gamesData, pcData, psData, storefrontData, bundlesData]) => {
      if (!mounted) return;
      if (storefrontData) setStorefront(storefrontData);
      if (Array.isArray(bundlesData?.bundles)) setBundles(bundlesData.bundles);
      const mergedMap = new Map();
      for (const batch of [gamesData?.games, pcData?.games, psData?.games]) {
        if (Array.isArray(batch)) {
          for (const g of batch) {
            if (g?.id && !mergedMap.has(g.id)) mergedMap.set(g.id, g);
          }
        }
      }
      if (mergedMap.size > 0) {
        setGames(Array.from(mergedMap.values()));
        setLoading(false);
        setGamesError(false);
        return;
      }

      // Fallback to Firestore listener if backend catalog endpoint is unreachable
      const gamesQuery = query(
        collection(db, "games"),
        orderBy("createdAt", "desc"),
        limit(80)
      );
      unsub = onSnapshot(
        gamesQuery,
        (snap) => {
          if (!mounted) return;
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((g) => g.draft !== true && g.hidden !== true);
          setGames(list);
          setLoading(false);
          setGamesError(false);
        },
        (err) => {
          console.error("Games load error:", err);
          if (!mounted) return;
          setGamesError(true);
          setLoading(false);
        }
      );
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  // Build up to 5 hero slides (admin-configured or derived from featured games)
  const heroSlides = useMemo(() => {
    if (Array.isArray(storefront?.heroSlides) && storefront.heroSlides.length > 0) {
      return storefront.heroSlides.slice(0, 5);
    }
    const source = games.filter((g) => g.featured === true);
    const fallback = (source.length > 0 ? source : games).slice(0, 3);
    return fallback.map((g) => ({
      id: g.id,
      title: g.title || "Featured Release",
      subtitle: g.description || "Verified digital edition with manual UPI checkout.",
      platform: g.platform || "PC",
      ctaLabel: "View Game",
      ctaHref: `/games/${encodeURIComponent(g.id)}`,
      imageUrl: g.imageUrl || "",
    }));
  }, [storefront, games]);

  const sideTiles = useMemo(() => {
    if (Array.isArray(storefront?.sideTiles) && storefront.sideTiles.length > 0) {
      return storefront.sideTiles.slice(0, 2);
    }
    return [];
  }, [storefront]);

  const nextSlide = useCallback(() => {
    if (heroSlides.length <= 1) return;
    setSlideDir("next");
    setSlideIndex((prev) => (prev + 1) % heroSlides.length);
  }, [heroSlides.length]);

  const prevSlide = useCallback(() => {
    if (heroSlides.length <= 1) return;
    setSlideDir("prev");
    setSlideIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return undefined;
    const id = window.setInterval(nextSlide, 6000);
    return () => window.clearInterval(id);
  }, [heroPaused, heroSlides.length, nextSlide]);

  const homePlatformGames = useMemo(() => {
    if (homePlatform === "all") return games;
    const pLower = homePlatform.toLowerCase();
    return games.filter(
      (g) => String(g.platform || "PC").toLowerCase() === pLower
    );
  }, [games, homePlatform]);

  // Featured Deals (games with real originalPrice > price)
  const dealGames = useMemo(() => {
    return homePlatformGames
      .filter((g) => {
        const p = Number(g.price);
        const op = Number(g.originalPrice);
        return Number.isFinite(p) && Number.isFinite(op) && p > 0 && op > p;
      })
      .slice(0, 6);
  }, [homePlatformGames]);

  // Featured Spotlight (admin-ordered spotlightGameIds -> featured flag -> fallback)
  const spotlightGames = useMemo(() => {
    const ids = Array.isArray(storefront?.spotlightGameIds)
      ? storefront.spotlightGameIds
      : [];
    if (ids.length > 0) {
      const map = new Map(homePlatformGames.map((g) => [g.id, g]));
      const ordered = ids.map((id) => map.get(id)).filter(Boolean);
      if (ordered.length > 0) return ordered.slice(0, 6);
    }
    const marked = homePlatformGames.filter((g) => g.featured === true);
    return (marked.length > 0 ? marked : homePlatformGames).slice(0, 6);
  }, [homePlatformGames, storefront]);

  // New Arrivals (strictly sorted by createdAt)
  const newArrivals = useMemo(() => {
    return [...homePlatformGames]
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      .slice(0, 6);
  }, [homePlatformGames]);

  // Genre counts from actual catalog
  const genreCounts = useMemo(() => {
    const counts = new Map();
    for (const g of games) {
      const cat = String(g.category || "").trim();
      if (cat) counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return GENRES.map((name) => ({
      name,
      count: counts.get(name) || 0,
    }));
  }, [games]);

  const sections = useMemo(() => {
    return Array.isArray(storefront?.sections) && storefront.sections.length > 0
      ? storefront.sections
      : DEFAULT_SECTIONS;
  }, [storefront]);

  const helpTabs = storefront?.helpTabs || {
    pc: {
      title: "PC Account Setup",
      steps: [
        "Place your order and pay via the UPI QR code at checkout.",
        "Submit your UTR reference in My Orders for admin verification.",
        "Reveal your verified delivery instructions in My Orders.",
        "Follow the offline-mode setup guide before launching.",
      ],
      tutorialUrl: "",
    },
    console: {
      title: "PlayStation Setup",
      steps: [
        "Choose your console edition on the game page before adding to cart.",
        "Complete UPI payment and submit your UTR in My Orders.",
        "Track verification updates in your live order timeline.",
        "Follow the verified delivery instructions in My Orders.",
      ],
      tutorialUrl: "",
    },
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-10 h-[360px] animate-pulse rounded-2xl border border-glass-border bg-card" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-96 animate-pulse rounded-xl border border-glass-border bg-card"
            />
          ))}
        </div>
      </main>
    );
  }

  const currentSlide = heroSlides[slideIndex] || heroSlides[0];

  function renderSection(section) {
    if (section.visible === false) return null;

    switch (section.key) {
      case "hero": {
        if (!currentSlide) return null;
        return (
          <>
          <section
            key="hero"
            aria-label="Featured campaigns"
            className="grid gap-4 lg:grid-cols-12"
          >
            {/* Main Cinematic Carousel */}
            <div
              tabIndex={0}
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => {
                setHeroPaused(false);
                heroDragStartX.current = null;
                heroDragging.current = false;
                setDragOffsetX(0);
              }}
              onFocus={() => setHeroPaused(true)}
              onBlur={() => setHeroPaused(false)}
              onPointerDown={(e) => {
                if (e.target.closest("a, button")) return;
                heroDragStartX.current = e.clientX;
                heroDragging.current = true;
              }}
              onPointerMove={(e) => {
                if (!heroDragging.current || heroDragStartX.current === null) return;
                const dx = e.clientX - heroDragStartX.current;
                setDragOffsetX(Math.max(-90, Math.min(90, dx * 0.45)));
              }}
              onPointerUp={(e) => {
                if (!heroDragging.current || heroDragStartX.current === null) return;
                const dx = e.clientX - heroDragStartX.current;
                heroDragStartX.current = null;
                heroDragging.current = false;
                setDragOffsetX(0);
                if (Math.abs(dx) >= 40) {
                  if (dx < 0) nextSlide();
                  else prevSlide();
                }
              }}
              onPointerCancel={() => {
                heroDragStartX.current = null;
                heroDragging.current = false;
                setDragOffsetX(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") nextSlide();
                if (e.key === "ArrowLeft") prevSlide();
              }}
              style={{ touchAction: "pan-y" }}
              className={`relative select-none overflow-hidden rounded-2xl border border-glass-border bg-card cursor-grab active:cursor-grabbing ${
                sideTiles.length > 0 ? "lg:col-span-8" : "lg:col-span-12"
              }`}
            >
              <div
                key={slideIndex}
                style={
                  dragOffsetX
                    ? { transform: `translate3d(${dragOffsetX}px, 0, 0)`, transition: "none" }
                    : undefined
                }
                className={`relative aspect-[16/10] min-h-[280px] w-full sm:aspect-[21/9] sm:min-h-[340px] ${
                  slideDir === "prev" ? "animate-hero-prev" : "animate-hero-next"
                }`}
              >
                {currentSlide.imageUrl ? (
                  <img
                    src={currentSlide.imageUrl}
                    alt={currentSlide.title}
                    draggable={false}
                    loading={slideIndex === 0 ? "eager" : "lazy"}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-elevated" />
                )}

                {/* Readable scrim */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/60 to-transparent sm:bg-gradient-to-r sm:from-[#0B0B0D]/95 sm:via-[#0B0B0D]/65 sm:to-transparent" />

                <div className="absolute inset-0 flex flex-col justify-end p-5 sm:justify-center sm:p-10">
                  <div className="max-w-xl space-y-3">
                    {currentSlide.platform && (
                      <span className="inline-block rounded-md bg-accent px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white">
                        {currentSlide.platform}
                      </span>
                    )}

                    <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
                      {currentSlide.title}
                    </h1>

                    {currentSlide.subtitle && (
                      <p className="line-clamp-2 text-sm text-neutral-200 sm:text-base">
                        {currentSlide.subtitle}
                      </p>
                    )}

                    <div className="pt-1">
                      <Link
                        href={currentSlide.ctaHref || "/explore"}
                        className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
                      >
                        {currentSlide.ctaLabel || "Explore Deal"}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </div>

                {heroSlides.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={prevSlide}
                      aria-label="Previous campaign slide"
                      className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-black/60 text-white transition hover:border-accent hover:bg-black/80"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={nextSlide}
                      aria-label="Next campaign slide"
                      className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-black/60 text-white transition hover:border-accent hover:bg-black/80"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>

                    <div className="absolute bottom-3 right-4 flex items-center gap-1.5">
                      {heroSlides.map((s, idx) => (
                        <button
                          key={s.id || idx}
                          type="button"
                          onClick={() => setSlideIndex(idx)}
                          aria-label={`Go to slide ${idx + 1}`}
                          className={`h-2 cursor-pointer rounded-full transition-all ${
                            idx === slideIndex
                              ? "w-6 bg-accent"
                              : "w-2 bg-white/40 hover:bg-white/70"
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Optional 2 Side Campaign Tiles (Desktop only) */}
            {sideTiles.length > 0 && (
              <div className="hidden gap-4 lg:col-span-4 lg:grid lg:grid-rows-2">
                {sideTiles.map((tile, idx) => (
                  <Link
                    key={tile.id || idx}
                    href={tile.ctaHref || "/explore"}
                    className="group relative flex flex-col justify-end overflow-hidden rounded-2xl border border-glass-border bg-card p-5 transition hover:border-accent"
                  >
                    {tile.imageUrl && (
                      <img
                        src={tile.imageUrl}
                        alt={tile.title}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover opacity-50 transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/60 to-transparent" />
                    <div className="relative z-10">
                      <h2 className="text-lg font-bold text-white">
                        {tile.title}
                      </h2>
                      {tile.subtitle && (
                        <p className="mt-1 text-xs text-neutral-300">
                          {tile.subtitle}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {storefront?.offerDisplay?.enabled && storefront?.offerDisplay?.title && (
            <section
              aria-label="Running Store Offer"
              className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-accent/40 bg-gradient-to-r from-accent/15 via-card to-card p-5 sm:flex-row sm:items-center sm:p-6"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                    {storefront.offerDisplay.badge || "LIVE OFFER"}
                  </span>
                  {storefront.offerDisplay.discountText && (
                    <span className="rounded-full border border-success/40 bg-success/15 px-2.5 py-0.5 text-[11px] font-bold text-success">
                      {storefront.offerDisplay.discountText}
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-extrabold text-primary sm:text-2xl">
                  {storefront.offerDisplay.title}
                </h2>
                {storefront.offerDisplay.description && (
                  <p className="text-sm text-secondary">
                    {storefront.offerDisplay.description}
                  </p>
                )}
              </div>
              <Link
                href={storefront.offerDisplay.ctaHref || "/explore?discounted=true"}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-bold text-white transition hover:bg-accent-hover"
              >
                {storefront.offerDisplay.ctaLabel || "Explore Offers"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </section>
          )}
        </>
        );
      }

      case "platforms":
        return (
          <section key="platforms" aria-label="Shop by platform">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold tracking-tight text-primary sm:text-2xl">
                {section.heading || "Shop by Platform"}
              </h2>
              <Link
                href="/explore"
                className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
              >
                All platforms
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {PLATFORMS.map((p) => {
                const Icon = p.icon;
                return (
                  <Link
                    key={p.name}
                    href={p.href}
                    className="group relative flex flex-col justify-between rounded-xl border border-glass-border bg-card p-5 transition hover:border-accent hover:bg-elevated"
                  >
                    <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-primary group-hover:text-accent">
                        {p.name}
                      </h3>
                      <p className="mt-1 text-xs text-secondary">{p.subtitle}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        );

      case "deals":
        if (dealGames.length === 0 && bundles.length === 0) return null;
        return (
          <section key="deals" aria-label="Featured deals and bundles">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Tag className="h-5 w-5 text-accent" />
                <h2 className="text-xl font-bold tracking-tight text-primary sm:text-2xl">
                  {section.heading || "Featured Deals"}
                </h2>
              </div>
              <Link
                href="/explore?discounted=true"
                className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
              >
                View all deals
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {dealGames.length > 0 && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {dealGames.map((game) => (
                  <GameCard key={game.id} game={game} onAddToCart={addToCart} />
                ))}
              </div>
            )}

            {bundles.length > 0 && (
              <div className="mt-8">
                <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-primary">
                  <Package className="h-4 w-4 text-accent" />
                  Curated Bundles
                </h3>
                <div className="grid gap-5 md:grid-cols-2">
                  {bundles.slice(0, 4).map((bundle) => (
                    <div
                      key={bundle.id}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-glass-border bg-card p-5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-white">
                            Save {bundle.savingsPercent}%
                          </span>
                          <span className="text-xs text-secondary">
                            {bundle.games.length} Games Included
                          </span>
                        </div>
                        <h4 className="text-lg font-bold text-primary">
                          {bundle.title}
                        </h4>
                        <p className="line-clamp-1 text-xs text-secondary">
                          {bundle.games.map((g) => g.title).join(" + ")}
                        </p>
                        <div className="flex items-baseline gap-2 pt-1">
                          <span className="text-lg font-extrabold text-primary">
                            {formatINR(bundle.bundlePrice)}
                          </span>
                          <span className="text-xs text-secondary line-through">
                            {formatINR(bundle.originalTotal)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!bundle.inStock}
                        onClick={() =>
                          addToCart({
                            id: bundle.id,
                            bundleId: bundle.id,
                            title: bundle.title,
                            price: bundle.bundlePrice,
                            imageUrl: bundle.imageUrl,
                            stockCount: bundle.stockCount,
                          })
                        }
                        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
                      >
                        <ShoppingCart className="h-4 w-4" />
                        {bundle.inStock ? "Add Bundle" : "Out of Stock"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        );

      case "spotlight":
        if (spotlightGames.length === 0) return null;
        return (
          <section key="spotlight" aria-label="Featured spotlight">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-accent" />
                <h2 className="text-xl font-bold tracking-tight text-primary sm:text-2xl">
                  {section.heading || "Featured Spotlight"}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="group"
                  aria-label="Toggle between PC and PlayStation games"
                  className="inline-flex rounded-xl border border-glass-border bg-card p-1 text-xs font-semibold"
                >
                  {[
                    { value: "all", label: "All" },
                    { value: "PC", label: "PC Games" },
                    { value: "PlayStation", label: "PS4 / PS5" },
                  ].map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => setHomePlatform(tab.value)}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 transition ${
                        homePlatform === tab.value
                          ? "bg-accent text-white"
                          : "text-secondary hover:text-primary"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <Link
                  href={
                    homePlatform === "all"
                      ? "/explore?featured=true"
                      : `/explore?platform=${encodeURIComponent(homePlatform)}`
                  }
                  className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
                >
                  Explore {homePlatform === "all" ? "all" : homePlatform}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {spotlightGames.map((game) => (
                <GameCard key={game.id} game={game} onAddToCart={addToCart} />
              ))}
            </div>
          </section>
        );

      case "arrivals":
        if (newArrivals.length === 0) return null;
        return (
          <section key="arrivals" aria-label="New arrivals">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock3 className="h-5 w-5 text-accent" />
                <h2 className="text-xl font-bold tracking-tight text-primary sm:text-2xl">
                  {section.heading || "New Arrivals"}
                </h2>
              </div>
              <Link
                href="/explore?sort=newest"
                className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
              >
                View newest
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {newArrivals.map((game) => (
                <GameCard key={game.id} game={game} onAddToCart={addToCart} />
              ))}
            </div>
          </section>
        );

      case "genres":
        return (
          <section key="genres" aria-label="Browse by genre">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold tracking-tight text-primary sm:text-2xl">
                {section.heading || "Browse by Genre"}
              </h2>
              <Link
                href="/explore"
                className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
              >
                Full catalogue
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {genreCounts.map((g) => (
                <Link
                  key={g.name}
                  href={`/explore?category=${encodeURIComponent(g.name)}`}
                  className="flex items-center justify-between rounded-xl border border-glass-border bg-card px-4 py-3.5 text-sm font-semibold text-primary transition hover:border-accent hover:bg-elevated"
                >
                  <span>{g.name}</span>
                  <span className="rounded-md bg-elevated px-2 py-0.5 text-xs text-secondary">
                    {g.count}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        );

      case "how_it_works": {
        const activeHelp = helpTabs[helpTab] || helpTabs.pc;
        return (
          <section
            key="how_it_works"
            aria-label="How it works and setup guides"
            className="rounded-2xl border border-glass-border bg-card p-6 sm:p-8"
          >
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  Transparent Workflow
                </p>
                <h2 className="mt-1 text-2xl font-bold text-primary">
                  {section.heading || "How It Works"}
                </h2>
              </div>

              <div className="inline-flex rounded-lg border border-glass-border bg-background p-1">
                <button
                  type="button"
                  onClick={() => setHelpTab("pc")}
                  className={`cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                    helpTab === "pc"
                      ? "bg-accent text-white"
                      : "text-secondary hover:text-primary"
                  }`}
                >
                  PC Setup
                </button>
                <button
                  type="button"
                  onClick={() => setHelpTab("console")}
                  className={`cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                    helpTab === "console"
                      ? "bg-accent text-white"
                      : "text-secondary hover:text-primary"
                  }`}
                >
                  Console Setup
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: Gamepad2,
                  title: "1. Select Edition",
                  body: "Pick your platform or edition and add to cart.",
                },
                {
                  icon: QrCode,
                  title: "2. Pay via UPI",
                  body: "Scan or download the UPI QR at checkout.",
                },
                {
                  icon: ShieldCheck,
                  title: "3. Submit UTR",
                  body: "Enter your transaction reference in My Orders.",
                },
                {
                  icon: CheckCircle2,
                  title: "4. Verified Delivery",
                  body: "Reveal your verified setup details in My Orders.",
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="rounded-xl border border-glass-border bg-background p-4"
                  >
                    <Icon className="mb-3 h-5 w-5 text-accent" />
                    <h3 className="text-sm font-bold text-primary">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-secondary">
                      {step.body}
                    </p>
                  </div>
                );
              })}
            </div>

            {activeHelp && (
              <div className="mt-6 rounded-xl border border-glass-border bg-background p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-primary">
                    {activeHelp.title}
                  </h3>
                  {activeHelp.tutorialUrl && (
                    <a
                      href={activeHelp.tutorialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                    >
                      Watch setup guide
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
                <ol className="grid gap-2 text-xs leading-5 text-secondary sm:grid-cols-2">
                  {(activeHelp.steps || []).map((st, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="font-bold text-accent">{i + 1}.</span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        );
      }

      default:
        return null;
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {gamesError ? (
        <div className="rounded-2xl border border-glass-border bg-card py-16 text-center px-4">
          <p className="text-base text-secondary">
            Unable to load catalogue right now. Please check your connection.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-14">
          {sections.map((section) => renderSection(section))}
        </div>
      )}
    </main>
  );
}
