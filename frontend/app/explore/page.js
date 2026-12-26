"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  SlidersHorizontal,
  Gamepad2,
  PackageCheck,
  Sparkles,
  Tag,
} from "lucide-react";

import { db } from "@/firebase";
import { useCart } from "@/contexts/CartContext";
import { matchesGameSearch, scoreGameSearch } from "@/lib/searchMatch";
import GameCard from "@/components/GameCard";
import { fetchJsonDeduped } from "@/lib/api";

const PLATFORMS = ["all", "PC", "PlayStation", "Xbox", "Subscriptions"];
const CATEGORIES = [
  "all",
  "Action",
  "Action RPG",
  "Action-Adventure",
  "Open-World Action",
  "Open-World RPG",
  "Survival Horror",
  "FPS",
  "JRPG",
  "Fighting",
  "Racing",
  "Sports",
  "Roguelike",
  "Strategy",
  "Simulation",
  "Platformer",
  "Adventure",
  "Survival",
  "Puzzle",
];
const PRICE_RANGES = [
  { value: "all", label: "All Prices" },
  { value: "under-199", label: "Under ₹199" },
  { value: "200-499", label: "₹200 – ₹499" },
  { value: "500-plus", label: "₹500+" },
];
const PAGE_SIZE = 12;

function ExploreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [games, setGames] = useState([]);
  const [comingSoonPlatforms, setComingSoonPlatforms] = useState({
    xbox: true,
    subscriptions: true,
  });
  const [searchResults, setSearchResults] = useState(null);
  const [serverNextCursor, setServerNextCursor] = useState(null);
  const [serverHasMore, setServerHasMore] = useState(false);
  const [loadingMoreServer, setLoadingMoreServer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [gamesError, setGamesError] = useState(false);

  const [searchInput, setSearchInput] = useState(
    searchParams.get("search") || ""
  );
  const [debouncedSearch, setDebouncedSearch] = useState(
    searchParams.get("search") || ""
  );
  const [selectedPlatform, setSelectedPlatform] = useState(
    searchParams.get("platform") || "all"
  );
  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get("category") || "all"
  );
  const [priceRange, setPriceRange] = useState(
    searchParams.get("price") || "all"
  );
  const [sortBy, setSortBy] = useState(
    searchParams.get("sort") || "newest"
  );
  const [inStockOnly, setInStockOnly] = useState(
    searchParams.get("inStock") === "true"
  );
  const [featuredOnly, setFeaturedOnly] = useState(
    searchParams.get("featured") === "true"
  );
  const [discountedOnly, setDiscountedOnly] = useState(
    searchParams.get("discounted") === "true"
  );

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { addToCart } = useCart();

  // Sync local state when URL changes (e.g. browser back/forward or navbar platform click)
  useEffect(() => {
    const s = searchParams.get("search") || "";
    setSearchInput(s);
    setDebouncedSearch(s);
    setSelectedPlatform(searchParams.get("platform") || "all");
    setSelectedCategory(searchParams.get("category") || "all");
    setPriceRange(searchParams.get("price") || "all");
    setSortBy(searchParams.get("sort") || "newest");
    setInStockOnly(searchParams.get("inStock") === "true");
    setFeaturedOnly(searchParams.get("featured") === "true");
    setDiscountedOnly(searchParams.get("discounted") === "true");
  }, [searchParams]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Push filter state to URL query params
  const syncUrl = useCallback(
    (overrides = {}) => {
      const next = {
        search:
          overrides.search !== undefined ? overrides.search : debouncedSearch,
        platform:
          overrides.platform !== undefined
            ? overrides.platform
            : selectedPlatform,
        category:
          overrides.category !== undefined
            ? overrides.category
            : selectedCategory,
        price: overrides.price !== undefined ? overrides.price : priceRange,
        sort: overrides.sort !== undefined ? overrides.sort : sortBy,
        inStock:
          overrides.inStock !== undefined ? overrides.inStock : inStockOnly,
        featured:
          overrides.featured !== undefined ? overrides.featured : featuredOnly,
        discounted:
          overrides.discounted !== undefined
            ? overrides.discounted
            : discountedOnly,
      };

      const params = new URLSearchParams();
      if (next.search) params.set("search", next.search);
      if (next.platform && next.platform !== "all")
        params.set("platform", next.platform);
      if (next.category && next.category !== "all")
        params.set("category", next.category);
      if (next.price && next.price !== "all") params.set("price", next.price);
      if (next.sort && next.sort !== "newest") params.set("sort", next.sort);
      if (next.inStock) params.set("inStock", "true");
      if (next.featured) params.set("featured", "true");
      if (next.discounted) params.set("discounted", "true");

      const qs = params.toString();
      router.replace(qs ? `/explore?${qs}` : "/explore", { scroll: false });
    },
    [
      debouncedSearch,
      selectedPlatform,
      selectedCategory,
      priceRange,
      sortBy,
      inStockOnly,
      featuredOnly,
      discountedOnly,
      router,
    ]
  );

  useEffect(() => {
    const currentUrlSearch = searchParams.get("search") || "";
    if (debouncedSearch !== currentUrlSearch) {
      syncUrl({ search: debouncedSearch });
    }
  }, [debouncedSearch, searchParams, syncUrl]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setGamesError(false);
    let unsub = () => {};

    fetchJsonDeduped("/api/storefront").then((sf) => {
      if (mounted && sf?.comingSoonPlatforms) {
        setComingSoonPlatforms(sf.comingSoonPlatforms);
      }
    });

    fetchJsonDeduped("/api/games?limit=48").then((gamesData) => {
      if (!mounted) return;
      if (Array.isArray(gamesData?.games)) {
        setGames(gamesData.games);
        setServerNextCursor(gamesData.nextCursor || null);
        setServerHasMore(Boolean(gamesData.hasMore));
        setLoading(false);
        setGamesError(false);
        return;
      }

      const gamesQuery = query(
        collection(db, "games"),
        orderBy("createdAt", "desc"),
        limit(150)
      );

      unsub = onSnapshot(
        gamesQuery,
        (snap) => {
          if (!mounted) return;
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((g) => g.draft !== true && g.hidden !== true);
          setGames(list);
          setServerNextCursor(null);
          setServerHasMore(false);
          setLoading(false);
          setGamesError(false);
        },
        (err) => {
          console.error("Explore load error:", err);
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

  useEffect(() => {
    let active = true;
    const q = debouncedSearch.trim();
    const hasFilter =
      Boolean(q) ||
      selectedPlatform !== "all" ||
      selectedCategory !== "all" ||
      featuredOnly;

    if (!hasFilter) {
      setSearchResults(null);
      return;
    }

    const params = new URLSearchParams({ limit: "100" });
    if (q) params.set("q", q);
    if (selectedPlatform !== "all") params.set("platform", selectedPlatform);
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    if (featuredOnly) params.set("featured", "true");

    fetchJsonDeduped(`/api/games?${params.toString()}`).then((data) => {
      if (!active) return;
      if (Array.isArray(data?.games)) {
        setSearchResults(data.games);
      } else {
        setSearchResults(null);
      }
    });

    return () => {
      active = false;
    };
  }, [debouncedSearch, selectedPlatform, selectedCategory, featuredOnly]);

  const filteredGames = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    const hasFilter =
      Boolean(q) ||
      selectedPlatform !== "all" ||
      selectedCategory !== "all" ||
      featuredOnly;
    const sourceGames =
      hasFilter && Array.isArray(searchResults) ? searchResults : games;

    const list = sourceGames.filter((g) => {
      if (q && !matchesGameSearch(g, q)) return false;

      const gamePlatform = String(g.platform || "PC").toLowerCase();
      if (
        selectedPlatform !== "all" &&
        gamePlatform !== selectedPlatform.toLowerCase()
      ) {
        return false;
      }

      if (
        selectedCategory !== "all" &&
        String(g.category || "").toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        return false;
      }

      const price = Number(g.price) || 0;
      if (priceRange === "under-199" && price >= 200) return false;
      if (priceRange === "200-499" && (price < 200 || price > 499)) return false;
      if (priceRange === "500-plus" && price < 500) return false;

      const stock = Number(g.stockCount);
      const hasStock =
        g.stockCount !== null &&
        g.stockCount !== undefined &&
        g.stockCount !== "" &&
        Number.isFinite(stock);
      const outOfStock = !g.upcoming && hasStock && stock <= 0;
      if (inStockOnly && (outOfStock || g.upcoming)) return false;

      if (featuredOnly && g.featured !== true) return false;

      const op = Number(g.originalPrice);
      const isDiscounted =
        Number.isFinite(op) && Number.isFinite(price) && price > 0 && op > price;
      if (discountedOnly && !isDiscounted) return false;

      return true;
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
        String(a.title || "").localeCompare(String(b.title || ""))
      );
    }
    if (sortBy === "discount-desc") {
      const pct = (g) => {
        const p = Number(g.price) || 0;
        const op = Number(g.originalPrice) || 0;
        return op > p && p > 0 ? (op - p) / op : 0;
      };
      return [...list].sort((a, b) => pct(b) - pct(a));
    }

    if (q && sortBy === "newest") {
      return [...list].sort(
        (a, b) => scoreGameSearch(b, q) - scoreGameSearch(a, q)
      );
    }

    return list;
  }, [
    games,
    searchResults,
    debouncedSearch,
    selectedPlatform,
    selectedCategory,
    priceRange,
    sortBy,
    inStockOnly,
    featuredOnly,
    discountedOnly,
  ]);

  const visibleGames = filteredGames.slice(0, visibleCount);
  const hasMore =
    visibleCount < filteredGames.length ||
    (!debouncedSearch.trim() && serverHasMore && Boolean(serverNextCursor));

  async function handleLoadMore() {
    if (visibleCount < filteredGames.length) {
      setVisibleCount((prev) => prev + PAGE_SIZE);
      return;
    }
    if (!serverHasMore || !serverNextCursor || loadingMoreServer) return;
    setLoadingMoreServer(true);
    try {
      const nextData = await fetchJsonDeduped(
        `/api/games?limit=48&cursor=${encodeURIComponent(serverNextCursor)}`
      );
      if (Array.isArray(nextData?.games) && nextData.games.length > 0) {
        setGames((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const merged = [...prev];
          for (const g of nextData.games) {
            if (!seen.has(g.id)) {
              seen.add(g.id);
              merged.push(g);
            }
          }
          return merged;
        });
        setServerNextCursor(nextData.nextCursor || null);
        setServerHasMore(Boolean(nextData.hasMore));
        setVisibleCount((prev) => prev + PAGE_SIZE);
      } else {
        setServerHasMore(false);
      }
    } finally {
      setLoadingMoreServer(false);
    }
  }

  const activeChips = [];
  if (debouncedSearch) {
    activeChips.push({
      key: "search",
      label: `Search: "${debouncedSearch}"`,
      clear: () => {
        setSearchInput("");
        setDebouncedSearch("");
        syncUrl({ search: "" });
      },
    });
  }
  if (selectedPlatform !== "all") {
    activeChips.push({
      key: "platform",
      label: `Platform: ${selectedPlatform}`,
      clear: () => {
        setSelectedPlatform("all");
        syncUrl({ platform: "all" });
      },
    });
  }
  if (selectedCategory !== "all") {
    activeChips.push({
      key: "category",
      label: `Genre: ${selectedCategory}`,
      clear: () => {
        setSelectedCategory("all");
        syncUrl({ category: "all" });
      },
    });
  }
  if (priceRange !== "all") {
    activeChips.push({
      key: "price",
      label:
        PRICE_RANGES.find((r) => r.value === priceRange)?.label || priceRange,
      clear: () => {
        setPriceRange("all");
        syncUrl({ price: "all" });
      },
    });
  }
  if (inStockOnly) {
    activeChips.push({
      key: "inStock",
      label: "In Stock",
      clear: () => {
        setInStockOnly(false);
        syncUrl({ inStock: false });
      },
    });
  }
  if (featuredOnly) {
    activeChips.push({
      key: "featured",
      label: "Featured",
      clear: () => {
        setFeaturedOnly(false);
        syncUrl({ featured: false });
      },
    });
  }
  if (discountedOnly) {
    activeChips.push({
      key: "discounted",
      label: "On Sale",
      clear: () => {
        setDiscountedOnly(false);
        syncUrl({ discounted: false });
      },
    });
  }

  function clearAll() {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedPlatform("all");
    setSelectedCategory("all");
    setPriceRange("all");
    setSortBy("newest");
    setInStockOnly(false);
    setFeaturedOnly(false);
    setDiscountedOnly(false);
    setVisibleCount(PAGE_SIZE);
    router.replace("/explore", { scroll: false });
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6 h-9 w-56 animate-pulse rounded-lg bg-card" />
        <div className="mb-8 h-28 animate-pulse rounded-xl border border-glass-border bg-card" />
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

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Marketplace Catalogue
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-primary">
            Explore Games
          </h1>
          <p className="mt-1 text-sm text-secondary">
            Filter by platform, genre, budget, or discount.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-lg border border-glass-border bg-card px-3 py-1.5 text-xs font-medium text-secondary">
            Showing{" "}
            <strong className="text-primary">{filteredGames.length}</strong> of{" "}
            {games.length}
          </span>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-glass-border bg-card px-3.5 py-2 text-xs font-semibold text-primary lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4 text-accent" />
            Filters
          </button>
        </div>
      </header>

      {/* PC Combo Offer Banner */}
      {(selectedPlatform === "all" || selectedPlatform === "PC") && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-primary">
            <Sparkles className="h-4 w-4 shrink-0 text-accent" />
            <span>
              <strong className="text-accent">PC Games Combo Offer:</strong>{" "}
              Any 3 PC Games <strong>₹499</strong> · Any 5 PC Games{" "}
              <strong>₹699</strong> · Any 7 PC Games <strong>₹899 + 1 FREE Game</strong>
            </span>
          </div>
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold text-white">
            Auto-applied in Cart
          </span>
        </div>
      )}

      {/* Filter Bar */}
      <section
        aria-label="Catalog filters"
        className={`mb-6 rounded-2xl border border-glass-border bg-card p-4 sm:p-5 ${
          mobileFiltersOpen ? "block" : "hidden lg:block"
        }`}
      >
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label
              htmlFor="catalog-search"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
            >
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
              <input
                id="catalog-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Title, publisher, edition..."
                className="w-full rounded-lg border border-glass-border bg-background py-2 pl-9 pr-8 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedSearch("");
                    syncUrl({ search: "" });
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-secondary hover:text-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-6 md:col-span-2">
            <label
              htmlFor="catalog-platform"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
            >
              Platform
            </label>
            <select
              id="catalog-platform"
              value={selectedPlatform}
              onChange={(e) => {
                setSelectedPlatform(e.target.value);
                syncUrl({ platform: e.target.value });
              }}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            >
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p === "all" ? "All Platforms" : p}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-6 md:col-span-2">
            <label
              htmlFor="catalog-genre"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
            >
              Genre
            </label>
            <select
              id="catalog-genre"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                syncUrl({ category: e.target.value });
              }}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === "all" ? "All Genres" : c}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-6 md:col-span-2">
            <label
              htmlFor="catalog-price"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
            >
              Price
            </label>
            <select
              id="catalog-price"
              value={priceRange}
              onChange={(e) => {
                setPriceRange(e.target.value);
                syncUrl({ price: e.target.value });
              }}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            >
              {PRICE_RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-6 md:col-span-2">
            <label
              htmlFor="catalog-sort"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
            >
              Sort
            </label>
            <div className="relative">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary" />
              <select
                id="catalog-sort"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  syncUrl({ sort: e.target.value });
                }}
                className="w-full rounded-lg border border-glass-border bg-background py-2 pl-8 pr-3 text-sm text-primary focus:border-accent focus:outline-none"
              >
                <option value="newest">Newest</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="discount-desc">Biggest Discount</option>
                <option value="name-asc">Title: A to Z</option>
              </select>
            </div>
          </div>
        </div>

        {/* Toggle Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-glass-border pt-4">
          <button
            type="button"
            onClick={() => {
              const next = !inStockOnly;
              setInStockOnly(next);
              syncUrl({ inStock: next });
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              inStockOnly
                ? "border-success bg-success/15 text-success"
                : "border-glass-border bg-background text-secondary hover:text-primary"
            }`}
          >
            <PackageCheck className="h-3.5 w-3.5" />
            In Stock Only
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !featuredOnly;
              setFeaturedOnly(next);
              syncUrl({ featured: next });
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              featuredOnly
                ? "border-accent bg-accent/15 text-accent"
                : "border-glass-border bg-background text-secondary hover:text-primary"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Featured
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !discountedOnly;
              setDiscountedOnly(next);
              syncUrl({ discounted: next });
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              discountedOnly
                ? "border-accent bg-accent/15 text-accent"
                : "border-glass-border bg-background text-secondary hover:text-primary"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Discounted
          </button>
        </div>
      </section>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.clear}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-glass-border bg-card px-3 py-1 text-xs font-medium text-primary transition hover:border-accent"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 text-secondary" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="cursor-pointer px-2 py-1 text-xs font-semibold text-accent hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Results Grid */}
      {gamesError ? (
        <div className="rounded-2xl border border-glass-border bg-card py-16 text-center">
          <p className="text-secondary">Unable to load catalogue.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white"
          >
            Retry
          </button>
        </div>
      ) : visibleGames.length === 0 &&
        ((selectedPlatform === "Xbox" && comingSoonPlatforms.xbox !== false) ||
          (selectedPlatform === "Subscriptions" &&
            comingSoonPlatforms.subscriptions !== false)) ? (
        <div className="rounded-2xl border border-accent/40 bg-card py-16 text-center px-4">
          <Sparkles className="mx-auto mb-3 h-10 w-10 text-accent" />
          <span className="inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent">
            Coming Soon
          </span>
          <h2 className="mt-3 text-xl font-bold text-primary">
            {selectedPlatform} Games Are Coming Soon
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-secondary">
            We are preparing verified {selectedPlatform} titles for Saffron Game Store. Browse our PC and PlayStation catalog in the meantime!
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedPlatform("PC");
                syncUrl({ platform: "PC" });
              }}
              className="cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
            >
              Browse PC Games
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPlatform("PlayStation");
                syncUrl({ platform: "PlayStation" });
              }}
              className="cursor-pointer rounded-lg border border-glass-border bg-background px-5 py-2.5 text-sm font-bold text-primary transition hover:border-accent"
            >
              Browse PS4 / PS5
            </button>
          </div>
        </div>
      ) : visibleGames.length === 0 ? (
        <div className="rounded-2xl border border-glass-border bg-card py-16 text-center px-4">
          <Gamepad2 className="mx-auto mb-3 h-10 w-10 text-accent" />
          <h2 className="text-lg font-bold text-primary">
            No games match these filters
          </h2>
          <p className="mt-1 text-sm text-secondary">
            Try removing a filter or searching with another keyword.
          </p>
          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="mt-5 cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
            >
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visibleGames.map((game) => (
              <GameCard key={game.id} game={game} onAddToCart={addToCart} />
            ))}
          </div>

          {hasMore && (
            <div className="mt-10 text-center">
              <button
                type="button"
                disabled={loadingMoreServer}
                onClick={handleLoadMore}
                className="cursor-pointer rounded-lg border border-glass-border bg-card px-6 py-3 text-sm font-semibold text-primary transition hover:border-accent hover:text-accent disabled:opacity-50"
              >
                {loadingMoreServer
                  ? "Loading..."
                  : visibleCount < filteredGames.length
                    ? `Load More (${filteredGames.length - visibleCount} remaining)`
                    : "Load More Games"}
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="h-96 animate-pulse rounded-xl border border-glass-border bg-card" />
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}
