"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  onSnapshot,
  collection,
  query,
  orderBy,
  limit,
} from "firebase/firestore";
import {
  Search,
  X,
  ArrowUpDown,
  Sparkles,
  PackageCheck,
  Gamepad2,
  Compass,
  IndianRupee,
} from "lucide-react";

import { db } from "@/firebase";
import { useCart } from "@/contexts/CartContext";
import GameCard from "@/components/GameCard";

const CATEGORIES = [
  "all",
  "Action",
  "Adventure",
  "RPG",
  "Sports",
  "Racing",
  "Strategy",
  "Simulation",
  "Indie",
];

const PRICE_RANGES = [
  { value: "all", label: "All Prices" },
  { value: "under-199", label: "Under ₹199" },
  { value: "200-499", label: "₹200 – ₹499" },
  { value: "500-plus", label: "₹500 & Above" },
];

function ExploreContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("search") || "";

  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [priceRange, setPriceRange] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [gamesError, setGamesError] = useState(false);

  const { addToCart } = useCart();

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) {
      setSearchTerm(q);
    }
  }, [searchParams]);

  useEffect(() => {
    let isMounted = true;

    setLoading(true);
    setGamesError(false);

    const gamesRef = collection(db, "games");
    const gamesQuery = query(
      gamesRef,
      orderBy("createdAt", "desc"),
      limit(100)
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
        console.error("Error fetching games for explore:", error);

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

  const hasActiveFilters =
    searchTerm.trim() !== "" ||
    selectedCategory !== "all" ||
    priceRange !== "all" ||
    sortBy !== "newest" ||
    inStockOnly ||
    featuredOnly;

  const filteredGames = useMemo(() => {
    const queryText = searchTerm.trim().toLowerCase();

    const list = games.filter((game) => {
      const title = String(game.title || game.name || "").toLowerCase();
      const desc = String(game.description || "").toLowerCase();
      const category = String(game.category || "");
      const price = Number(game.price) || 0;

      const matchesSearch =
        !queryText || title.includes(queryText) || desc.includes(queryText);
      const matchesCategory =
        selectedCategory === "all" || category === selectedCategory;

      let matchesPrice = true;
      if (priceRange === "under-199") matchesPrice = price < 200;
      else if (priceRange === "200-499")
        matchesPrice = price >= 200 && price <= 499;
      else if (priceRange === "500-plus") matchesPrice = price >= 500;

      const stockCount = Number(game.stockCount);
      const hasStock =
        game.stockCount !== null &&
        game.stockCount !== undefined &&
        game.stockCount !== "" &&
        Number.isFinite(stockCount);
      const isOutOfStock = !game.upcoming && hasStock && stockCount <= 0;

      const matchesStock = !inStockOnly || (!isOutOfStock && !game.upcoming);
      const matchesFeatured = !featuredOnly || game.featured === true;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesPrice &&
        matchesStock &&
        matchesFeatured
      );
    });

    if (sortBy === "price-asc") {
      return [...list].sort(
        (a, b) => (Number(a.price) || 0) - (Number(b.price) || 0)
      );
    }
    if (sortBy === "price-desc") {
      return [...list].sort(
        (a, b) => (Number(b.price) || 0) - (Number(a.price) || 0)
      );
    }
    if (sortBy === "name-asc") {
      return [...list].sort((a, b) =>
        String(a.title || a.name || "").localeCompare(
          String(b.title || b.name || "")
        )
      );
    }

    return list;
  }, [
    games,
    searchTerm,
    selectedCategory,
    priceRange,
    sortBy,
    inStockOnly,
    featuredOnly,
  ]);

  function clearFilters() {
    setSearchTerm("");
    setSelectedCategory("all");
    setPriceRange("all");
    setSortBy("newest");
    setInStockOnly(false);
    setFeaturedOnly(false);
  }

  if (loading) {
    return (
      <div className="container mx-auto max-w-7xl px-4 py-12">
        <div className="mb-8 h-8 w-56 rounded-lg bg-accent/20 animate-pulse" />
        <div className="mb-8 h-32 rounded-2xl border border-glass-border bg-card/50 animate-pulse" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
    <main className="min-h-[80vh] py-10 sm:py-12">
      <div className="container mx-auto max-w-7xl px-4">
        {/* Explore Header */}
        <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              <Compass className="h-4 w-4" />
              Full Catalogue
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
              Explore Games
            </h1>
            <p className="mt-2 text-sm text-secondary sm:text-base">
              Search, filter by genre or budget, and find your next PC title.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="rounded-full border border-glass-border bg-card/80 px-3.5 py-1.5 font-medium text-secondary">
              Total: <strong className="text-primary">{games.length}</strong>
            </span>
            <span className="rounded-full border border-glass-border bg-card/80 px-3.5 py-1.5 font-medium text-secondary">
              Showing:{" "}
              <strong className="text-accent">{filteredGames.length}</strong>
            </span>
          </div>
        </header>

        {/* Search, Genre, Price Range & Sort Panel */}
        <section
          aria-label="Catalogue filters"
          className="mb-10 rounded-2xl border border-glass-border bg-card/80 p-4 shadow-lg backdrop-blur-md sm:p-5"
        >
          <div className="grid gap-4 md:grid-cols-12">
            {/* Search */}
            <div className="md:col-span-5">
              <label
                htmlFor="explore-search"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
              >
                Search Catalogue
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
                <input
                  id="explore-search"
                  type="text"
                  placeholder="Search title or keyword..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-xl border border-glass-border bg-background/70 py-2.5 pl-10 pr-9 text-sm text-primary placeholder-secondary/60 transition focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-secondary transition hover:text-primary"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Category */}
            <div className="sm:col-span-4 md:col-span-2">
              <label
                htmlFor="explore-category"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
              >
                Genre
              </label>
              <select
                id="explore-category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full rounded-xl border border-glass-border bg-background/70 px-3 py-2.5 text-sm text-primary transition focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === "all" ? "All Genres" : cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Price Range */}
            <div className="sm:col-span-4 md:col-span-2">
              <label
                htmlFor="explore-price"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
              >
                Budget
              </label>
              <div className="relative">
                <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary" />
                <select
                  id="explore-price"
                  value={priceRange}
                  onChange={(e) => setPriceRange(e.target.value)}
                  className="w-full rounded-xl border border-glass-border bg-background/70 py-2.5 pl-8 pr-3 text-sm text-primary transition focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/30"
                >
                  {PRICE_RANGES.map((range) => (
                    <option key={range.value} value={range.value}>
                      {range.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Sort */}
            <div className="sm:col-span-4 md:col-span-3">
              <label
                htmlFor="explore-sort"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
              >
                Sort By
              </label>
              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
                <select
                  id="explore-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full rounded-xl border border-glass-border bg-background/70 py-2.5 pl-10 pr-3.5 text-sm text-primary transition focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/30"
                >
                  <option value="newest">Newest Arrivals</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="name-asc">Title: A to Z</option>
                </select>
              </div>
            </div>
          </div>

          {/* Quick Genre Pills + Toggles */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-glass-border/60 pt-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                      active
                        ? "bg-accent text-black font-semibold shadow-sm"
                        : "border border-glass-border bg-background/50 text-secondary hover:border-accent/40 hover:text-primary"
                    }`}
                  >
                    {cat === "all" ? "All" : cat}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setInStockOnly((v) => !v)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                  inStockOnly
                    ? "border border-emerald-400/40 bg-emerald-400/15 text-emerald-300"
                    : "border border-glass-border bg-background/50 text-secondary hover:border-emerald-400/30 hover:text-primary"
                }`}
              >
                <PackageCheck className="h-3.5 w-3.5" />
                In Stock
              </button>

              <button
                type="button"
                onClick={() => setFeaturedOnly((v) => !v)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                  featuredOnly
                    ? "border border-accent/50 bg-accent/15 text-accent"
                    : "border border-glass-border bg-background/50 text-secondary hover:border-accent/30 hover:text-primary"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Featured
              </button>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-glass-border bg-background/60 px-3 py-1 text-xs font-medium text-primary transition hover:border-accent/50 hover:text-accent"
              >
                <X className="h-3 w-3" />
                Reset filters
              </button>
            )}
          </div>
        </section>

        {/* Results */}
        {gamesError ? (
          <div className="rounded-2xl border border-glass-border bg-card/70 py-16 text-center px-4">
            <p className="text-lg text-secondary">
              Unable to load games. Please check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-accent/20 px-5 py-2.5 text-sm font-semibold text-accent transition hover:bg-accent/30"
            >
              Try Again
            </button>
          </div>
        ) : filteredGames.length === 0 ? (
          <div className="rounded-2xl border border-glass-border bg-card/70 py-16 text-center px-4">
            <Gamepad2 className="mx-auto mb-3 h-10 w-10 text-accent/50" />
            <p className="text-lg font-medium text-primary">
              No games match your filters.
            </p>
            <p className="mt-1.5 text-sm text-secondary">
              Try clearing your search or expanding your price/genre selection.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-black transition hover:opacity-90"
              >
                Show All Games
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGames.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                onAddToCart={addToCart}
                className="hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300"
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto max-w-7xl px-4 py-12">
          <div className="mb-8 h-8 w-56 rounded-lg bg-accent/20 animate-pulse" />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-96 rounded-2xl border border-glass-border bg-card/50 animate-pulse"
              />
            ))}
          </div>
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}
