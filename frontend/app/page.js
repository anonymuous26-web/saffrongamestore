"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  onSnapshot,
  collection,
  query,
  orderBy,
  limit,
} from "firebase/firestore";
import {
  ShieldCheck,
  Zap,
  Headphones,
  Sparkles,
  QrCode,
  Gamepad2,
  CheckCircle2,
  ArrowRight,
  Compass,
  Clock3,
} from "lucide-react";

import { db } from "@/firebase";
import { useCart } from "@/contexts/CartContext";
import GameCard from "@/components/GameCard";
import MarqueeBanner from "@/components/MarqueeBanner";

export default function Home() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gamesError, setGamesError] = useState(false);

  const { addToCart } = useCart();

  useEffect(() => {
    let isMounted = true;

    setLoading(true);
    setGamesError(false);

    const gamesRef = collection(db, "games");
    const gamesQuery = query(
      gamesRef,
      orderBy("createdAt", "desc"),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      gamesQuery,
      (snapshot) => {
        if (!isMounted) return;

        const gamesData = snapshot.docs
          .map((doc) => ({ id: doc.id, ...doc.data() }))
          .filter((game) => game.draft !== true && game.hidden !== true);

        setGames(gamesData);
        setLoading(false);
        setGamesError(false);
      },
      (error) => {
        console.error("Error fetching games:", error);

        if (!isMounted) return;

        setGamesError(true);
        setLoading(false);
      }
    );

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const featuredGames = useMemo(() => {
    const marked = games.filter((g) => g.featured === true);
    return (marked.length > 0 ? marked : games).slice(0, 6);
  }, [games]);

  const newArrivals = useMemo(() => {
    const featuredIds = new Set(featuredGames.map((g) => g.id));
    const others = games.filter((g) => !featuredIds.has(g.id));
    return (others.length > 0 ? others : games).slice(0, 6);
  }, [games, featuredGames]);

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center py-12 px-4">
        <div className="h-7 w-52 mb-4 bg-accent/20 rounded-lg animate-pulse" />
        <div className="h-5 w-72 mb-8 bg-accent/10 rounded-lg animate-pulse" />
        <div className="container mx-auto grid gap-6 sm:grid-cols-2 lg:grid-cols-3 max-w-7xl">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-96 rounded-2xl border border-glass-border bg-card/50 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] relative overflow-hidden">
      {/* Background atmosphere */}
      <div className="absolute inset-0 -z-10 pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--background)_0,_var(--background)_35%,rgba(0,229,255,0.06)_80%)]" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg width%3D%2260%22 height%3D%2260%22 viewBox%3D%220 0 60 60%22 xmlns%3D%22http://www.w3.org/2000/svg%22%3E%3Cg fill%3D%22none%22 fill-rule%3D%22evenodd%22%3E%3Cg fill%3D%22%2300E5FF%22 fill-opacity%3D%220.04%22%3E%3Ccircle cx%3D%2230%22 cy%3D%2230%22 r%3D%222%22/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')]" />
      </div>

      <div className="relative z-10">
        <MarqueeBanner />

        <div className="container mx-auto max-w-7xl px-4 py-10 sm:py-14">
          {/* Storefront Hero */}
          <header className="mb-14 text-center">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              Verified Digital Storefront
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-5xl">
              <span className="text-accent">Nexus</span> Gaming Marketplace
            </h1>

            <p className="mx-auto mt-3 max-w-2xl text-base text-secondary sm:text-lg">
              Premium shared offline game accounts at unbeatable prices, backed
              by verified UPI checkout.
            </p>

            {/* Trust Strip */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs font-medium text-secondary sm:gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-glass-border bg-card/80 px-3.5 py-1.5 backdrop-blur-sm">
                <Zap className="h-3.5 w-3.5 text-accent" />
                Fast Digital Delivery
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-glass-border bg-card/80 px-3.5 py-1.5 backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Verified UPI Checkout
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-glass-border bg-card/80 px-3.5 py-1.5 backdrop-blur-sm">
                <Headphones className="h-3.5 w-3.5 text-accent" />
                WhatsApp Support
              </span>
            </div>

            {/* Hero CTAs */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/explore"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-6 py-3 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(0,229,255,0.25)] transition hover:opacity-95"
              >
                <Compass className="h-4 w-4" />
                Explore Full Catalogue ({games.length})
              </Link>

              <Link
                href="/orders"
                className="inline-flex items-center gap-2 rounded-xl border border-glass-border bg-card/80 px-6 py-3 text-sm font-semibold text-primary transition hover:border-accent/50 hover:text-accent"
              >
                My Orders
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </header>

          {gamesError ? (
            <div className="rounded-2xl border border-glass-border bg-card/70 py-16 text-center px-4">
              <p className="text-lg text-secondary">
                Unable to load games. Please check your connection and try
                again.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 rounded-xl bg-accent/20 px-5 py-2.5 text-sm font-semibold text-accent transition hover:bg-accent/30"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="space-y-16">
              {/* Featured Spotlight */}
              <section aria-label="Featured Games">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                      Handpicked Titles
                    </p>
                    <h2 className="mt-1 text-2xl font-bold text-primary">
                      Featured Spotlight
                    </h2>
                  </div>

                  <Link
                    href="/explore"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent transition hover:underline"
                  >
                    Browse all games
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {featuredGames.map((game) => (
                    <GameCard
                      key={game.id}
                      game={game}
                      onAddToCart={addToCart}
                      className="hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300"
                    />
                  ))}
                </div>
              </section>

              {/* New Arrivals */}
              {newArrivals.length > 0 && games.length > 6 && (
                <section aria-label="New Arrivals">
                  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                        <Clock3 className="h-3.5 w-3.5" />
                        Just Added
                      </p>
                      <h2 className="mt-1 text-2xl font-bold text-primary">
                        New Arrivals
                      </h2>
                    </div>

                    <Link
                      href="/explore"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent transition hover:underline"
                    >
                      Search &amp; filter all ({games.length})
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>

                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {newArrivals.map((game) => (
                      <GameCard
                        key={game.id}
                        game={game}
                        onAddToCart={addToCart}
                        className="hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300"
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* How It Works */}
          <section
            aria-label="How Nexus Gaming works"
            className="mt-16 rounded-2xl border border-glass-border bg-card/70 p-6 backdrop-blur-md sm:p-8"
          >
            <div className="mb-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                Simple &amp; Transparent
              </p>
              <h2 className="mt-1 text-2xl font-bold text-primary">
                How It Works
              </h2>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div className="rounded-xl border border-glass-border/70 bg-background/50 p-5">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-primary">
                  1. Pick Your Game
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Browse our catalogue, check stock availability, and click Add
                  to Cart to go straight to checkout.
                </p>
              </div>

              <div className="rounded-xl border border-glass-border/70 bg-background/50 p-5">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <QrCode className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-primary">
                  2. Pay via UPI QR
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Scan or download the UPI QR code at checkout or in My Orders
                  and submit your UTR reference.
                </p>
              </div>

              <div className="rounded-xl border border-glass-border/70 bg-background/50 p-5">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-primary">
                  3. Verified &amp; Delivered
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Our team verifies your transaction quickly and updates your
                  order status in real time.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Floating scroll-to-top button */}
        <div className="fixed bottom-6 right-6 z-40 flex items-center justify-center">
          <button
            type="button"
            aria-label="Scroll to top"
            onClick={() => {
              window.scrollTo({
                top: 0,
                behavior: "smooth",
              });
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-glass-border bg-card/90 text-accent shadow-md backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:bg-accent/20 hover:shadow-lg"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M5 10l7-7m0 0l7 7m-7-7v18"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
