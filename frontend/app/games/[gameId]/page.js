"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";
import {
  ArrowLeft,
  Bell,
  Check,
  Flag,
  Heart,
  Loader2,
  Package,
  Play,
  ShieldCheck,
  ShoppingCart,
  Star,
} from "lucide-react";

import { db } from "@/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { apiUrl } from "@/lib/api";
import GameCard from "@/components/GameCard";

const RECENTLY_VIEWED_KEY = "nexus_recently_viewed_v1";

const formatINR = (val) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val) || 0);

function getEmbedUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const url = rawUrl.trim();
  const ytMatch = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/
  );
  if (ytMatch) {
    return `https://www.youtube-nocookie.com/embed/${ytMatch[1]}`;
  }
  return "";
}

export default function GameDetailPage() {
  const params = useParams();
  const gameId = Array.isArray(params?.gameId)
    ? params.gameId[0]
    : params?.gameId;

  const { currentUser, firebaseUser, getIdToken, updateWishlist } = useAuth();
  const { addToCart } = useCart();

  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [activeImage, setActiveImage] = useState("");
  const [showTrailer, setShowTrailer] = useState(false);

  const [adding, setAdding] = useState(false);
  const [cartError, setCartError] = useState("");
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [optimisticWishlist, setOptimisticWishlist] = useState(null);

  // Stock alert opt-in
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");

  // Related & Recently Viewed
  const [relatedGames, setRelatedGames] = useState([]);
  const [recentGames, setRecentGames] = useState([]);

  // Reviews
  const [reviews, setReviews] = useState([]);
  const [avgRating, setAvgRating] = useState(0);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewWebsite, setReviewWebsite] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");

  const fetchGameAndExtras = useCallback(async () => {
    if (!gameId) {
      setPageError("Game ID is missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setPageError("");

    try {
      const snap = await getDoc(doc(db, "games", gameId));
      if (!snap.exists()) {
        setPageError("Game not found.");
        setLoading(false);
        return;
      }

      const data = { id: snap.id, ...snap.data() };
      setGame(data);
      setActiveImage(data.imageUrl || "");

      const variants = Array.isArray(data.variants) ? data.variants : [];
      if (variants.length > 0) {
        const firstAvailable =
          variants.find((v) => v.available !== false) || variants[0];
        setSelectedVariantId(firstAvailable.id);
      } else {
        setSelectedVariantId("");
      }

      // Save & load recently viewed
      try {
        const raw = localStorage.getItem(RECENTLY_VIEWED_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        const prev = Array.isArray(parsed) ? parsed : [];
        const next = [
          {
            id: data.id,
            title: data.title,
            price: data.price,
            originalPrice: data.originalPrice || null,
            imageUrl: data.imageUrl,
            platform: data.platform || "PC",
            category: data.category || "Game",
            stockCount: data.stockCount,
          },
          ...prev.filter((item) => item?.id !== data.id),
        ].slice(0, 6);
        localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
        setRecentGames(next.filter((item) => item.id !== data.id).slice(0, 3));
      } catch {}

      // Load related games by genre
      if (data.category) {
        const relSnap = await getDocs(
          query(
            collection(db, "games"),
            where("category", "==", data.category),
            limit(6)
          )
        );
        setRelatedGames(
          relSnap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((g) => g.id !== data.id && g.draft !== true)
            .slice(0, 3)
        );
      }

      // Load reviews
      fetch(apiUrl(`/api/reviews/${encodeURIComponent(gameId)}`))
        .then((r) => (r.ok ? r.json() : null))
        .then((resData) => {
          if (resData) {
            setReviews(resData.reviews || []);
            setAvgRating(resData.averageRating || 0);
          }
        })
        .catch(() => {});
    } catch (err) {
      console.error("Load game detail failed:", err);
      setPageError("Unable to load this game.");
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    fetchGameAndExtras();
  }, [fetchGameAndExtras]);

  const variants = useMemo(
    () => (Array.isArray(game?.variants) ? game.variants : []),
    [game]
  );
  const selectedVariant = useMemo(
    () => variants.find((v) => v.id === selectedVariantId) || null,
    [variants, selectedVariantId]
  );

  const activePrice = Number(selectedVariant?.price ?? game?.price);
  const activeOriginal = Number(
    selectedVariant?.originalPrice ?? game?.originalPrice
  );
  const hasDiscount =
    Number.isFinite(activeOriginal) &&
    Number.isFinite(activePrice) &&
    activePrice > 0 &&
    activeOriginal > activePrice;
  const savingsPct = hasDiscount
    ? Math.round(((activeOriginal - activePrice) / activeOriginal) * 100)
    : 0;

  const rawStock = selectedVariant?.stockCount ?? game?.stockCount;
  const stockCount =
    rawStock !== null && rawStock !== undefined && rawStock !== ""
      ? Math.max(0, Number(rawStock))
      : null;
  const hasStock = stockCount !== null && Number.isFinite(stockCount);
  const isOutOfStock = !game?.upcoming && hasStock && stockCount <= 0;

  const galleryImages = useMemo(() => {
    if (!game) return [];
    const list = [game.imageUrl, ...(Array.isArray(game.screenshots) ? game.screenshots : [])];
    return [...new Set(list.filter(Boolean))];
  }, [game]);

  const trailerEmbed = getEmbedUrl(game?.trailerUrl);
  const serverWishlisted =
    Array.isArray(currentUser?.wishlist) &&
    currentUser.wishlist.includes(game?.id);
  const isWishlisted =
    optimisticWishlist !== null ? optimisticWishlist : serverWishlisted;

  async function handleAddToCart() {
    if (!game || adding || isOutOfStock) return;
    setAdding(true);
    setCartError("");
    try {
      await addToCart({
        id: game.id,
        gameId: game.id,
        variantId: selectedVariant?.id || null,
        variantLabel: selectedVariant?.label || null,
        title: selectedVariant
          ? `${game.title} — ${selectedVariant.label}`
          : game.title,
        platform: selectedVariant?.platform || game.platform || "PC",
        edition: selectedVariant?.edition || game.edition || "Standard",
        price: activePrice,
        stockCount: stockCount,
        imageUrl: game.imageUrl,
        upcoming: game.upcoming === true,
      });
    } catch (err) {
      setCartError(err?.message || "Could not add to cart.");
    } finally {
      setAdding(false);
    }
  }

  async function handleStockAlert() {
    if (!game || alertBusy) return;
    setAlertBusy(true);
    setAlertMessage("");
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) {
        setAlertMessage("Sign in to opt in for back-in-stock alerts.");
        return;
      }
      const res = await fetch(apiUrl("/api/alerts/stock"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          gameId: game.id,
          variantId: selectedVariant?.id || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setAlertMessage(
        data.message || data.error || "Stock alert preference saved."
      );
    } catch {
      setAlertMessage("Could not save stock alert.");
    } finally {
      setAlertBusy(false);
    }
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    setReviewError("");
    setReviewSuccess("");
    if (reviewWebsite.trim().length > 0) {
      setReviewError("Spam protection triggered.");
      return;
    }
    if (reviewComment.trim().length < 5) {
      setReviewError("Write at least 5 characters for your review.");
      return;
    }
    setReviewBusy(true);
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) {
        throw new Error("Please sign in to submit a review.");
      }
      const res = await fetch(
        apiUrl(`/api/reviews/${encodeURIComponent(gameId)}`),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            rating: reviewRating,
            comment: reviewComment,
            website: reviewWebsite,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not submit review.");
      }
      setReviewSuccess("Review published.");
      setReviewComment("");
      const refreshed = await fetch(
        apiUrl(`/api/reviews/${encodeURIComponent(gameId)}`)
      ).then((r) => r.json());
      setReviews(refreshed.reviews || []);
      setAvgRating(refreshed.averageRating || 0);
    } catch (err) {
      setReviewError(err?.message || "Could not submit review.");
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleReportReview(reviewId) {
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) return;
      await fetch(
        apiUrl(`/api/reviews/${encodeURIComponent(reviewId)}/report`),
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
    } catch {}
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
        <div className="mb-6 h-5 w-36 animate-pulse rounded bg-card" />
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="aspect-[16/10] w-full animate-pulse rounded-2xl border border-glass-border bg-card" />
            <div className="flex gap-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 w-24 animate-pulse rounded-lg bg-card" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="h-[380px] animate-pulse rounded-2xl border border-glass-border bg-card p-6" />
          </div>
        </div>
      </main>
    );
  }

  if (pageError || !game) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-glass-border bg-card p-8">
          <h1 className="text-2xl font-bold text-primary">
            {pageError || "Game not found"}
          </h1>
          <Link
            href="/explore"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Explore
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/explore"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-secondary transition hover:text-accent"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Catalogue
      </Link>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Cover, Screenshots & On-demand Trailer */}
        <div className="space-y-4 lg:col-span-7">
          <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-glass-border bg-card">
            {showTrailer && trailerEmbed ? (
              <iframe
                src={trailerEmbed}
                title={`${game.title} trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            ) : (
              <img
                src={
                  activeImage ||
                  "https://placehold.co/1200x750/171719/F5F5F5?text=Saffron+Game+Store"
                }
                alt={game.title}
                decoding="async"
                className="h-full w-full object-cover"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {galleryImages.map((imgUrl, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setShowTrailer(false);
                  setActiveImage(imgUrl);
                }}
                className={`h-16 w-24 cursor-pointer overflow-hidden rounded-lg border transition ${
                  !showTrailer && activeImage === imgUrl
                    ? "border-accent"
                    : "border-glass-border opacity-75 hover:opacity-100"
                }`}
              >
                <img
                  src={imgUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}

            {trailerEmbed && (
              <button
                type="button"
                onClick={() => setShowTrailer((v) => !v)}
                className={`inline-flex h-16 cursor-pointer items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition ${
                  showTrailer
                    ? "border-accent bg-accent text-white"
                    : "border-glass-border bg-card text-primary hover:border-accent"
                }`}
              >
                <Play className="h-4 w-4" />
                {showTrailer ? "Show Cover" : "Load Trailer"}
              </button>
            )}
          </div>
        </div>

        {/* Right: Title, Variants, Price, Actions */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-glass-border bg-card p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md bg-elevated px-2.5 py-1 font-semibold text-primary">
                {selectedVariant?.platform || game.platform || "PC"}
              </span>
              <span className="rounded-md border border-glass-border px-2.5 py-1 text-secondary">
                {game.category || "Game"}
              </span>
              {game.publisher && (
                <span className="text-secondary">{game.publisher}</span>
              )}
              {game.releaseYear && (
                <span className="rounded-md border border-glass-border px-2.5 py-1 text-secondary">
                  {game.releaseYear}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
              {game.title}
            </h1>

            {reviews.length > 0 && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-secondary">
                <Star className="h-4 w-4 fill-accent text-accent" />
                <strong className="text-primary">{avgRating}</strong>
                <span>({reviews.length} verified reviews)</span>
              </div>
            )}

            {/* Variant Selector */}
            {variants.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Select Edition / Option
                </p>
                <div className="grid gap-2">
                  {variants.map((v) => {
                    const selected = v.id === selectedVariant?.id;
                    const vOut =
                      v.available === false ||
                      (v.stockCount != null && Number(v.stockCount) <= 0);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                          selected
                            ? "border-accent bg-accent/10 text-primary"
                            : "border-glass-border bg-background text-secondary hover:border-accent/50 hover:text-primary"
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-primary">{v.label}</p>
                          <p className="text-xs text-secondary">
                            {v.platform || game.platform || "PC"}
                            {vOut ? " • Out of stock" : ""}
                          </p>
                        </div>
                        <span className="font-bold text-primary">
                          {formatINR(v.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Price & Stock */}
            <div className="mt-6 border-t border-glass-border pt-5">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-extrabold tabular-nums text-primary">
                  {formatINR(activePrice)}
                </span>
                {hasDiscount && (
                  <>
                    <span className="text-base text-secondary line-through">
                      {formatINR(activeOriginal)}
                    </span>
                    <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-bold text-white">
                      Save {savingsPct}%
                    </span>
                  </>
                )}
              </div>

              {hasStock && (
                <p
                  className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold ${
                    isOutOfStock ? "text-danger" : "text-success"
                  }`}
                >
                  <Package className="h-3.5 w-3.5" />
                  {isOutOfStock
                    ? "Currently out of stock"
                    : `${stockCount} available`}
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={adding || isOutOfStock}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {adding ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShoppingCart className="h-4 w-4" />
                )}
                {adding
                  ? "Adding..."
                  : isOutOfStock
                    ? "Out of Stock"
                    : game.upcoming
                      ? "Pre-order Now"
                      : "Add to Cart"}
              </button>

              <button
                type="button"
                disabled={wishlistBusy}
                onClick={async () => {
                  if (!currentUser || wishlistBusy) return;
                  setOptimisticWishlist(!isWishlisted);
                  setWishlistBusy(true);
                  try {
                    await updateWishlist(game.id);
                    setOptimisticWishlist(null);
                  } catch {
                    setOptimisticWishlist(null);
                  } finally {
                    setWishlistBusy(false);
                  }
                }}
                aria-label="Toggle wishlist"
                className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-glass-border bg-background text-primary transition hover:border-accent"
              >
                <Heart
                  className={`h-5 w-5 ${
                    isWishlisted ? "fill-accent text-accent" : "text-secondary"
                  }`}
                />
              </button>
            </div>

            {cartError && (
              <p role="alert" className="mt-3 text-xs text-danger">
                {cartError}
              </p>
            )}

            {/* Back-in-stock Opt-In */}
            {isOutOfStock && (
              <div className="mt-4 rounded-xl border border-glass-border bg-background p-3.5">
                <button
                  type="button"
                  onClick={handleStockAlert}
                  disabled={alertBusy}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-glass-border bg-card px-4 py-2 text-xs font-semibold text-primary transition hover:border-accent"
                >
                  <Bell className="h-3.5 w-3.5 text-accent" />
                  {alertBusy ? "Saving..." : "Notify Me When Back in Stock"}
                </button>
                {alertMessage && (
                  <p className="mt-2 text-center text-xs text-secondary">
                    {alertMessage}
                  </p>
                )}
              </div>
            )}

            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-glass-border bg-background p-3.5 text-xs text-secondary">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <span>
                {selectedVariant?.deliveryTerms ||
                  game.deliveryTerms ||
                  "Manual UPI verification. Delivery details become available in My Orders once payment is verified by an admin."}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Description & Requirements */}
      <section className="mt-10 grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-glass-border bg-card p-6 lg:col-span-7">
          <h2 className="mb-3 text-lg font-bold text-primary">
            About This Game
          </h2>
          <p className="whitespace-pre-line text-sm leading-7 text-secondary">
            {game.description}
          </p>
        </div>

        {game.requirements && (
          <div className="rounded-2xl border border-glass-border bg-card p-6 lg:col-span-5">
            <h2 className="mb-3 text-lg font-bold text-primary">
              System / Platform Requirements
            </h2>
            <p className="whitespace-pre-line text-sm leading-6 text-secondary">
              {game.requirements}
            </p>
          </div>
        )}
      </section>

      {/* Verified Purchase Reviews */}
      <section className="mt-10 rounded-2xl border border-glass-border bg-card p-6">
        <h2 className="mb-5 text-xl font-bold text-primary">
          Verified Buyer Reviews
        </h2>

        {currentUser && (
          <form
            onSubmit={handleSubmitReview}
            className="mb-8 rounded-xl border border-glass-border bg-background p-4"
          >
            <div className="hidden" aria-hidden="true">
              <label htmlFor="review-website">Website</label>
              <input
                id="review-website"
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={reviewWebsite}
                onChange={(e) => setReviewWebsite(e.target.value)}
              />
            </div>
            <p className="mb-3 text-sm font-semibold text-primary">
              Write a review (requires verified purchase of this game)
            </p>
            <div className="mb-3 flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`${star} stars`}
                  className="cursor-pointer p-1"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= reviewRating
                        ? "fill-accent text-accent"
                        : "text-secondary"
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share your experience with this title..."
              className="w-full rounded-lg border border-glass-border bg-card p-3 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
            />
            {reviewError && (
              <p className="mt-2 text-xs text-danger">{reviewError}</p>
            )}
            {reviewSuccess && (
              <p className="mt-2 flex items-center gap-1 text-xs text-success">
                <Check className="h-3.5 w-3.5" />
                {reviewSuccess}
              </p>
            )}
            <button
              type="submit"
              disabled={reviewBusy}
              className="mt-3 cursor-pointer rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
            >
              {reviewBusy ? "Submitting..." : "Submit Review"}
            </button>
          </form>
        )}

        {reviews.length === 0 ? (
          <p className="text-sm text-secondary">
            No verified reviews yet for this game.
          </p>
        ) : (
          <div className="space-y-4">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-glass-border bg-background p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-primary">
                      {rev.userName || "Verified Buyer"}
                    </span>
                    <span className="rounded bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                      Verified Purchase
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReportReview(rev.id)}
                    title="Report review"
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-secondary hover:text-danger"
                  >
                    <Flag className="h-3 w-3" />
                    Report
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`h-3.5 w-3.5 ${
                        s <= (Number(rev.rating) || 0)
                          ? "fill-accent text-accent"
                          : "text-secondary/40"
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-2 text-sm text-secondary">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Related Games */}
      {relatedGames.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-xl font-bold text-primary">
            Related Games
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {relatedGames.map((g) => (
              <GameCard key={g.id} game={g} onAddToCart={addToCart} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentGames.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-xl font-bold text-primary">
            Recently Viewed
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recentGames.map((g) => (
              <GameCard key={g.id} game={g} onAddToCart={addToCart} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
