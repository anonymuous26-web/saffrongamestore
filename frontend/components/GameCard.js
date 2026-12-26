"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Heart,
  ShoppingCart,
  AlertCircle,
  CheckCircle2,
  Package,
  LoaderCircle,
  SlidersHorizontal,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

const FALLBACK_IMAGE =
  "https://placehold.co/800x500/171719/F5F5F5?text=Nexus+Gaming";

const formatINR = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

export default function GameCard({ game, onAddToCart, className = "" }) {
  const { currentUser, updateWishlist } = useAuth();

  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState("");
  const [cartSuccess, setCartSuccess] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [optimisticWishlist, setOptimisticWishlist] = useState(null);
  const [wishlistError, setWishlistError] = useState("");
  const [imageError, setImageError] = useState(false);

  if (!game || !game.id) {
    return null;
  }

  const title = game.title || game.name || "Untitled game";
  const description = game.description || "";
  const platform = game.platform || "PC";
  const edition = game.edition || "";

  const variants = Array.isArray(game.variants) ? game.variants : [];
  const hasMultipleVariants = variants.length > 1;

  const price = Number(game.price);
  const originalPrice = Number(game.originalPrice);
  const hasDiscount =
    Number.isFinite(originalPrice) &&
    Number.isFinite(price) &&
    price > 0 &&
    originalPrice > price;
  const savingsPercent = hasDiscount
    ? Math.round(((originalPrice - price) / originalPrice) * 100)
    : 0;

  const stockCount =
    game.stockCount !== null &&
    game.stockCount !== undefined &&
    game.stockCount !== ""
      ? Math.max(0, Number(game.stockCount))
      : null;
  const hasStockCount = stockCount !== null && Number.isFinite(stockCount);
  const isOutOfStock = !game.upcoming && hasStockCount && stockCount <= 0;
  const isLowStock =
    !game.upcoming && hasStockCount && stockCount > 0 && stockCount <= 5;

  const wishlist = Array.isArray(currentUser?.wishlist)
    ? currentUser.wishlist
    : [];
  const serverWishlisted = wishlist.includes(game.id);
  const isWishlisted =
    optimisticWishlist !== null ? optimisticWishlist : serverWishlisted;

  const imageUrl = !imageError && game.imageUrl ? game.imageUrl : FALLBACK_IMAGE;
  const detailHref = `/games/${encodeURIComponent(String(game.id))}`;

  async function handleAddToCart(event) {
    event.preventDefault();
    event.stopPropagation();

    if (cartLoading) return;
    setCartError("");
    setCartSuccess(false);

    if (typeof onAddToCart !== "function") {
      setCartError("Cart is unavailable on this page.");
      return;
    }
    if (isOutOfStock) {
      setCartError("This title is currently out of stock.");
      return;
    }

    setCartLoading(true);
    try {
      await onAddToCart(game);
      setCartSuccess(true);
    } catch (error) {
      setCartError(error?.message || "Could not add this game to your cart.");
    } finally {
      setCartLoading(false);
    }
  }

  async function handleWishlistToggle(event) {
    event.preventDefault();
    event.stopPropagation();
    setWishlistError("");

    if (!currentUser) {
      setWishlistError("Sign in to save games to your wishlist.");
      return;
    }
    if (typeof updateWishlist !== "function" || wishlistLoading) return;

    const nextState = !isWishlisted;
    setOptimisticWishlist(nextState);
    setWishlistLoading(true);
    try {
      await updateWishlist(game.id);
      setOptimisticWishlist(null);
    } catch (error) {
      setOptimisticWishlist(null);
      setWishlistError(error?.message || "Could not update wishlist.");
    } finally {
      setWishlistLoading(false);
    }
  }

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-xl border border-glass-border bg-card transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-accent/60 hover:shadow-[0_14px_32px_-12px_rgba(255,106,0,0.22)] ${className}`}
    >
      {/* Artwork */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-elevated">
        <Link href={detailHref} className="block h-full w-full">
          <img
            src={imageUrl}
            alt={title}
            loading="lazy"
            onError={() => setImageError(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
          />
        </Link>

        {/* Top badges */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-header/90 px-2 py-0.5 text-[11px] font-semibold text-primary backdrop-blur-sm">
            {platform}
          </span>
          {savingsPercent > 0 && (
            <span className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-bold text-white">
              -{savingsPercent}%
            </span>
          )}
          {game.upcoming && (
            <span className="rounded-md bg-elevated/95 px-2 py-0.5 text-[11px] font-semibold text-primary">
              Pre-order
            </span>
          )}
        </div>

        {/* Wishlist button — always visible without hover */}
        <button
          type="button"
          onClick={handleWishlistToggle}
          disabled={wishlistLoading}
          aria-pressed={isWishlisted}
          aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
          className="absolute right-3 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-glass-border bg-header/90 text-primary transition hover:border-accent disabled:opacity-60"
        >
          {wishlistLoading ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Heart
              className={`h-4 w-4 ${
                isWishlisted ? "fill-accent text-accent" : "text-secondary"
              }`}
            />
          )}
        </button>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-secondary">
          <span className="truncate font-medium uppercase tracking-wider">
            {game.category || "Game"}
          </span>
          {edition && (
            <span className="truncate rounded border border-glass-border bg-elevated px-1.5 py-0.5 text-[11px]">
              {edition}
            </span>
          )}
        </div>

        <Link href={detailHref} className="mb-1.5 block">
          <h3 className="line-clamp-2 min-h-[3rem] text-base font-bold leading-6 text-primary transition-colors group-hover:text-accent">
            {title}
          </h3>
        </Link>

        {description && (
          <p className="mb-4 line-clamp-2 text-xs leading-5 text-secondary">
            {description}
          </p>
        )}

        {/* Price & Stock */}
        <div className="mt-auto border-t border-glass-border pt-3">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-extrabold tabular-nums text-primary">
                {Number.isFinite(price) && price >= 0
                  ? formatINR(price)
                  : "Unavailable"}
              </span>
              {hasDiscount && (
                <span className="text-xs text-secondary line-through tabular-nums">
                  {formatINR(originalPrice)}
                </span>
              )}
            </div>

            {hasStockCount && (
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  isOutOfStock
                    ? "text-danger"
                    : isLowStock
                      ? "text-amber-400"
                      : "text-success"
                }`}
              >
                <Package className="h-3 w-3" />
                {isOutOfStock ? "Out of stock" : `${stockCount} left`}
              </span>
            )}
          </div>

          {/* Primary Action */}
          {hasMultipleVariants ? (
            <Link
              href={detailHref}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-glass-border bg-elevated px-4 py-2.5 text-sm font-semibold text-primary transition hover:border-accent hover:text-accent"
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              <span>Select Options</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={cartLoading || isOutOfStock}
              className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {cartLoading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <ShoppingCart className="h-4 w-4" />
              )}
              <span>
                {cartLoading
                  ? "Adding..."
                  : isOutOfStock
                    ? "Out of Stock"
                    : game.upcoming
                      ? "Pre-order"
                      : "Add to Cart"}
              </span>
            </button>
          )}
        </div>

        {(cartError || wishlistError) && (
          <div
            role="alert"
            className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-danger/30 bg-danger/10 p-2 text-xs text-danger"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{cartError || wishlistError}</span>
          </div>
        )}

        {cartSuccess && (
          <div
            role="status"
            className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-success/30 bg-success/10 p-2 text-xs text-success"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Added to cart</span>
          </div>
        )}
      </div>
    </article>
  );
}
