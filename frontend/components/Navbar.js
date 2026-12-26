"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import {
  Gamepad2,
  Search,
  Heart,
  User,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Sun,
  Moon,
  ShieldCheck,
  ShoppingBag,
  ClipboardList,
  HelpCircle,
  LoaderCircle,
} from "lucide-react";

import { db } from "@/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { fetchJsonDeduped } from "@/lib/api";
import { matchesGameSearch, scoreGameSearch } from "@/lib/searchMatch";

const THEME_KEY = "nexus-theme";

const PLATFORM_LINKS = [
  { label: "Explore", href: "/explore" },
  { label: "PC", href: "/explore?platform=PC" },
  { label: "PlayStation", href: "/explore?platform=PlayStation" },
];

const formatINR = (val) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val) || 0);

function getInitialTheme() {
  if (typeof window === "undefined") return "dark";
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export default function Navbar() {
  const {
    currentUser,
    isAdmin,
    authError,
    loginWithGoogle,
    loginWithGoogleRedirect,
    logout,
    loading,
  } = useAuth();
  const { totalItems } = useCart();

  const router = useRouter();
  const pathname = usePathname();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [theme, setTheme] = useState("dark");
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState("");

  // Debounced search & suggestions
  const [searchText, setSearchText] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [catalogCache, setCatalogCache] = useState([]);
  const [remoteSuggestions, setRemoteSuggestions] = useState(null);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const searchBoxRef = useRef(null);
  const mobileSearchBoxRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const initialTheme = getInitialTheme();
    setTheme(initialTheme);
    document.documentElement.classList.toggle("light", initialTheme === "light");
    document.documentElement.dataset.theme = initialTheme;
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("light", next === "light");
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchText.trim().toLowerCase());
      setActiveIndex(-1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  // Lazy load catalog fallback for search suggestions on first focus
  const ensureCatalogLoaded = useCallback(async () => {
    if (catalogCache.length > 0) return;
    try {
      const apiData = await fetchJsonDeduped("/api/games?limit=48");
      if (Array.isArray(apiData?.games) && apiData.games.length > 0) {
        setCatalogCache(apiData.games);
        return;
      }
      const q = query(
        collection(db, "games"),
        orderBy("createdAt", "desc"),
        limit(150)
      );
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((g) => g.draft !== true && g.hidden !== true);
      setCatalogCache(list);
    } catch {}
  }, [catalogCache.length]);

  useEffect(() => {
    let active = true;
    if (!debouncedQuery || debouncedQuery.length < 1) {
      setRemoteSuggestions(null);
      return;
    }

    fetchJsonDeduped(
      `/api/games?q=${encodeURIComponent(debouncedQuery)}&limit=8`
    ).then((data) => {
      if (!active) return;
      if (Array.isArray(data?.games)) {
        setRemoteSuggestions(data.games);
      } else {
        setRemoteSuggestions(null);
      }
    });

    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  const suggestions = useMemo(() => {
    if (!debouncedQuery || debouncedQuery.length < 1) return [];
    if (Array.isArray(remoteSuggestions)) {
      return remoteSuggestions.slice(0, 6);
    }
    return catalogCache
      .map((g) => ({ g, score: scoreGameSearch(g, debouncedQuery) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((item) => item.g);
  }, [catalogCache, debouncedQuery, remoteSuggestions]);

  useEffect(() => {
    function handleOutside(e) {
      const inDesktopSearch = searchBoxRef.current?.contains(e.target);
      const inMobileSearch = mobileSearchBoxRef.current?.contains(e.target);
      if (!inDesktopSearch && !inMobileSearch) {
        setSuggestionsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
    setSuggestionsOpen(false);
  }, [pathname]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      setSuggestionsOpen(false);
      router.push(`/games/${encodeURIComponent(suggestions[activeIndex].id)}`);
      return;
    }
    const q = searchText.trim();
    setSuggestionsOpen(false);
    setMobileMenuOpen(false);
    router.push(q ? `/explore?search=${encodeURIComponent(q)}` : "/explore");
  }

  function handleSearchKeyDown(e) {
    if (!suggestionsOpen || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Escape") {
      setSuggestionsOpen(false);
    }
  }

  async function handleLogin() {
    if (authBusy || loading) return;
    setAuthBusy(true);
    setAuthNotice("");
    try {
      const user = await loginWithGoogle();
      if (!user) {
        setAuthNotice("Sign-in window closed before completing. Tap 'Use Redirect Sign-In' if popup was blocked.");
      }
    } catch (err) {
      console.error("Sign in failed:", err);
      const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
      const inAppBrowser = /WhatsApp|FBAN|FBAV|Instagram|Line/i.test(ua);
      if (inAppBrowser) {
        setAuthNotice(
          "Google Sign-In is blocked inside in-app browsers (like WhatsApp). Open this link in Safari or Chrome to sign in."
        );
      } else if (err?.code === "auth/popup-closed-by-user") {
        setAuthNotice(
          "Sign-in popup closed before completing. If your browser blocked it, tap 'Use Redirect Sign-In' below."
        );
      } else {
        setAuthNotice(
          err?.message || "Google sign-in failed. Please try again."
        );
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    setProfileOpen(false);
    setMobileMenuOpen(false);
    await logout?.();
  }

  const isDark = theme === "dark";
  const wishlistCount = Array.isArray(currentUser?.wishlist)
    ? currentUser.wishlist.length
    : 0;
  const avatar = currentUser?.photoURL || "";
  const displayName =
    currentUser?.displayName ||
    currentUser?.email?.split("@")[0] ||
    "Account";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-glass-border bg-header/95 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-2 sm:gap-3">
          {/* Left: Mobile trigger + Wordmark + Platform Links */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3 lg:gap-6">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-glass-border bg-card text-primary transition hover:border-accent sm:h-10 sm:w-10 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>

            <Link
              href="/"
              className="flex min-w-0 shrink-0 items-center gap-1.5 text-sm font-extrabold tracking-tight text-primary sm:gap-2.5 sm:text-lg"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-white sm:h-9 sm:w-9">
                <Gamepad2 className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="truncate">
                SAFFRON<span className="text-accent">STORE</span>
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 lg:flex"
            >
              {PLATFORM_LINKS.map((item) => {
                const active =
                  item.href === "/explore" && pathname === "/explore";
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-elevated text-primary"
                        : "text-secondary hover:bg-card hover:text-primary"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Center: Prominent Search Bar (Desktop) */}
          <div
            ref={searchBoxRef}
            className="relative hidden max-w-md flex-1 md:block"
          >
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
              <input
                type="search"
                value={searchText}
                onFocus={() => {
                  ensureCatalogLoaded();
                  setSuggestionsOpen(true);
                }}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setSuggestionsOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search games (e.g. GTA V, RDR2, PC)..."
                aria-label="Search marketplace"
                aria-expanded={suggestionsOpen && suggestions.length > 0}
                className="w-full rounded-lg border border-glass-border bg-card py-2 pl-10 pr-20 text-sm text-primary placeholder-secondary transition focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Submit search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md bg-accent px-2.5 py-1 text-xs font-bold text-white transition hover:bg-accent-hover"
              >
                Search
              </button>
            </form>

            {suggestionsOpen && suggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Search suggestions"
                className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-glass-border bg-card shadow-2xl"
              >
                {suggestions.map((item, idx) => (
                  <Link
                    key={item.id}
                    href={`/games/${encodeURIComponent(item.id)}`}
                    onClick={() => setSuggestionsOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 text-sm transition ${
                      idx === activeIndex
                        ? "bg-elevated text-primary"
                        : "hover:bg-elevated/70 text-primary"
                    }`}
                  >
                    <img
                      src={item.imageUrl || "https://placehold.co/80x50/171719/F5F5F5?text=Game"}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-10 w-14 shrink-0 rounded-md border border-glass-border object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{item.title}</p>
                      <p className="truncate text-xs text-secondary">
                        {item.platform || "PC"}
                        {item.edition ? ` • ${item.edition}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold text-accent">
                      {formatINR(item.price)}
                    </span>
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  className="w-full border-t border-glass-border bg-elevated px-3.5 py-2 text-left text-xs font-semibold text-accent transition hover:bg-card"
                >
                  View all results for &ldquo;{searchText.trim()}&rdquo;
                </button>
              </div>
            )}
          </div>

          {/* Right: Theme, Wishlist, Cart, Account */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
              title={`Switch to ${isDark ? "light" : "dark"} mode`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-glass-border bg-card text-xs font-semibold text-primary transition hover:border-accent sm:w-auto sm:gap-1.5 sm:px-2.5"
            >
              {isDark ? (
                <Moon className="h-4 w-4 text-accent" />
              ) : (
                <Sun className="h-4 w-4 text-accent" />
              )}
              <span className="hidden md:inline">
                {isDark ? "Dark" : "Light"}
              </span>
            </button>

            <Link
              href="/wishlist"
              aria-label="Wishlist"
              className="relative hidden h-9 w-9 items-center justify-center rounded-lg border border-glass-border bg-card text-secondary transition hover:border-accent hover:text-primary sm:flex"
            >
              <Heart className="h-4 w-4" />
              {wishlistCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <Link
              href="/checkout"
              aria-label={`Cart and checkout, ${totalItems} items`}
              className="relative flex h-9 items-center gap-1.5 rounded-lg border border-glass-border bg-card px-2.5 text-xs font-semibold text-primary transition hover:border-accent"
            >
              <ShoppingBag className="h-4 w-4 text-accent" />
              <span className="hidden sm:inline">Cart</span>
              <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
                {totalItems}
              </span>
            </Link>

            {/* Account */}
            {currentUser ? (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((v) => !v)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  className="flex h-9 items-center gap-2 rounded-lg border border-glass-border bg-card px-2.5 text-sm font-medium text-primary transition hover:border-accent"
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-6 w-6 rounded-md object-cover"
                    />
                  ) : (
                    <User className="h-4 w-4 text-accent" />
                  )}
                  <span className="hidden max-w-24 truncate xl:inline">
                    {displayName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-secondary" />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-50 mt-2 w-56 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-glass-border bg-card py-1.5 shadow-2xl"
                  >
                    <div className="border-b border-glass-border px-3.5 py-2">
                      <p className="truncate text-sm font-semibold text-primary">
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-secondary">
                        {currentUser.email}
                      </p>
                    </div>

                    <Link
                      href="/orders"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-primary transition hover:bg-elevated"
                    >
                      <ClipboardList className="h-4 w-4 text-accent" />
                      My Orders
                    </Link>

                    <Link
                      href="/wishlist"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-primary transition hover:bg-elevated"
                    >
                      <Heart className="h-4 w-4 text-accent" />
                      Wishlist
                    </Link>

                    <Link
                      href="/support"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-primary transition hover:bg-elevated"
                    >
                      <HelpCircle className="h-4 w-4 text-accent" />
                      FAQs &amp; Support
                    </Link>

                    {isAdmin && (
                      <Link
                        href="/admin"
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm font-semibold text-accent transition hover:bg-elevated"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Admin Panel
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 border-t border-glass-border px-3.5 py-2 text-left text-sm text-danger transition hover:bg-elevated"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleLogin}
                disabled={authBusy || loading}
                className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-2.5 text-xs font-bold text-white transition hover:bg-accent-hover disabled:opacity-60 sm:px-3.5"
              >
                {authBusy ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <User className="h-4 w-4" />
                )}
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-glass-border bg-header px-4 py-4 lg:hidden">
          <div ref={mobileSearchBoxRef} className="relative mb-4">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
              <input
                type="search"
                value={searchText}
                onFocus={() => {
                  ensureCatalogLoaded();
                  setSuggestionsOpen(true);
                }}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setSuggestionsOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search games (e.g. GTA V, RDR2)..."
                aria-label="Mobile search"
                aria-expanded={suggestionsOpen && suggestions.length > 0}
                className="w-full rounded-lg border border-glass-border bg-card py-2.5 pl-10 pr-20 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Submit mobile search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md bg-accent px-2.5 py-1 text-xs font-bold text-white transition hover:bg-accent-hover"
              >
                Search
              </button>
            </form>

            {suggestionsOpen && suggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Mobile search suggestions"
                className="mt-2 overflow-hidden rounded-xl border border-glass-border bg-card shadow-2xl"
              >
                {suggestions.map((item, idx) => (
                  <Link
                    key={item.id}
                    href={`/games/${encodeURIComponent(item.id)}`}
                    onClick={() => {
                      setSuggestionsOpen(false);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-3 px-3.5 py-2.5 text-sm transition ${
                      idx === activeIndex
                        ? "bg-elevated text-primary"
                        : "hover:bg-elevated/70 text-primary"
                    }`}
                  >
                    <img
                      src={item.imageUrl || "https://placehold.co/80x50/171719/F5F5F5?text=Game"}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-10 w-14 shrink-0 rounded-md border border-glass-border object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{item.title}</p>
                      <p className="truncate text-xs text-secondary">
                        {item.platform || "PC"}
                        {item.edition ? ` • ${item.edition}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold text-accent">
                      {formatINR(item.price)}
                    </span>
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  className="w-full border-t border-glass-border bg-elevated px-3.5 py-2 text-left text-xs font-semibold text-accent transition hover:bg-card"
                >
                  View all results for &ldquo;{searchText.trim()}&rdquo;
                </button>
              </div>
            )}
          </div>

          <nav className="grid grid-cols-2 gap-2">
            {PLATFORM_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="rounded-lg border border-glass-border bg-card px-3 py-2.5 text-sm font-medium text-primary transition hover:border-accent"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/orders"
              className="rounded-lg border border-glass-border bg-card px-3 py-2.5 text-sm font-medium text-primary transition hover:border-accent"
            >
              My Orders
            </Link>
            <Link
              href="/wishlist"
              className="rounded-lg border border-glass-border bg-card px-3 py-2.5 text-sm font-medium text-primary transition hover:border-accent"
            >
              Wishlist {wishlistCount > 0 ? `(${wishlistCount})` : ""}
            </Link>
            <Link
              href="/support"
              className="rounded-lg border border-glass-border bg-card px-3 py-2.5 text-sm font-medium text-primary transition hover:border-accent"
            >
              FAQs &amp; Support
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="col-span-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2.5 text-sm font-semibold text-accent"
              >
                Admin Panel
              </Link>
            )}
          </nav>
        </div>
      )}
      {(authNotice || authError) && (
        <div
          role="alert"
          className="border-t border-red-500/30 bg-red-500/10 px-4 py-2 text-center text-xs text-red-200"
        >
          <span>{authNotice || authError}</span>
          <button
            type="button"
            onClick={() => loginWithGoogleRedirect?.()}
            className="ml-3 rounded bg-accent px-2 py-0.5 font-semibold text-white hover:bg-accent-hover"
          >
            Use Redirect Sign-In
          </button>
          <button
            type="button"
            onClick={() => setAuthNotice("")}
            className="ml-3 font-semibold underline hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}
    </header>
  );
}
