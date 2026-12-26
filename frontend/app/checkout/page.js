"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Minus,
  Plus,
  Trash2,
  Tag,
  Copy,
  CheckCircle2,
  MessageCircle,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { apiUrl } from "@/lib/api";
import { calculatePcCombo } from "@/lib/pcCombo";
import UpiQrBox from "@/components/payment/UpiQrBox";

const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_MERCHANT_WHATSAPP || "916283289121";
const SECONDARY_WHATSAPP_NUMBER = "917982456285";
const WHATSAPP_COMMUNITY_URL =
  "https://chat.whatsapp.com/EHUJCgdqlzXAxbYfNMjaEz";

const formatINR = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

export default function CheckoutPage() {
  const router = useRouter();
  const {
    currentUser,
    firebaseUser,
    getIdToken,
    openAuthModal,
    loading: authLoading,
  } = useAuth();
  const {
    cartItems,
    removeFromCart,
    updateQuantity,
    clearCart,
    isInitialized,
  } = useCart();

  const [loading, setLoading] = useState(false);
  const [joinedCommunity, setJoinedCommunity] = useState(false);
  const [error, setError] = useState("");
  const [createdOrder, setCreatedOrder] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [cancelSecondsLeft, setCancelSecondsLeft] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [orderCancelled, setOrderCancelled] = useState(false);

  const [promoCode, setPromoCode] = useState("");
  const [promoApplied, setPromoApplied] = useState(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState("");
  const [copiedRef, setCopiedRef] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);

  useEffect(() => {
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    setIdempotencyKey(generated);
  }, [cartItems]);

  useEffect(() => {
    if (!authLoading) {
      setAuthChecked(true);
    }
  }, [authLoading]);

  useEffect(() => {
    if (!createdOrder || orderCancelled) return;
    setCancelSecondsLeft(20);
    setCancelError("");

    const timer = window.setInterval(() => {
      setCancelSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [createdOrder, orderCancelled]);

  async function handleCancelOrder() {
    if (!createdOrder?.orderId || cancelling || orderCancelled || cancelSecondsLeft <= 0) {
      return;
    }

    setCancelling(true);
    setCancelError("");

    try {
      const idToken = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();

      if (!idToken) {
        throw new Error("Please sign in again to cancel your order.");
      }

      const response = await fetch(
        apiUrl(`/api/orders/${encodeURIComponent(createdOrder.orderId)}/cancel`),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
        }
      );

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not cancel the order.");
      }

      setOrderCancelled(true);
      setCancelSecondsLeft(0);
      setCreatedOrder((prev) =>
        prev
          ? { ...prev, status: "Cancelled", paymentStatus: "cancelled" }
          : prev
      );
    } catch (err) {
      setCancelError(err?.message || "Could not cancel the order.");
    } finally {
      setCancelling(false);
    }
  }

  const safeItems = Array.isArray(cartItems) ? cartItems : [];

  const totalItems = safeItems.reduce(
    (sum, item) => sum + Math.max(0, Number(item.quantity) || 0),
    0
  );

  // This is a display estimate only. The server calculates the real order total.
  const estimatedTotal = safeItems.reduce((sum, item) => {
    const price = Number(item.price);
    const quantity = Number(item.quantity);

    if (
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      return sum;
    }

    return sum + price * quantity;
  }, 0);

  const pcCombo = calculatePcCombo(safeItems);
  const comboDiscount = pcCombo.comboDiscount;
  const subtotalAfterCombo = Math.max(0, estimatedTotal - comboDiscount);

  const promoDiscount = promoApplied
    ? Math.min(subtotalAfterCombo, Number(promoApplied.discountAmount) || 0)
    : 0;
  const estimatedFinalTotal = Math.max(0, subtotalAfterCombo - promoDiscount);

  async function handleApplyPromo(event) {
    event.preventDefault();
    const code = promoCode.trim().toUpperCase();
    if (!code) {
      setPromoError("Enter a promo code first.");
      return;
    }
    if (!safeItems.length) {
      setPromoError("Add an item to your cart first.");
      return;
    }

    setPromoLoading(true);
    setPromoError("");

    try {
      const idToken = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();

      if (!idToken) {
        throw new Error("Please sign in to apply a promo code.");
      }

      const response = await fetch(apiUrl("/api/promos/validate"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          code,
          items: safeItems.map((item) => ({
            gameId: item.gameId || item.id,
            productId: item.gameId || item.id,
            id: item.gameId || item.id,
            variantId: item.variantId || undefined,
            bundleId: item.bundleId || undefined,
            quantity: Number(item.quantity) || 1,
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.valid === false || data?.success === false) {
        throw new Error(
          data?.error || data?.message || "This promo code is invalid."
        );
      }

      const discount = Number(
        data?.discountAmount ??
          data?.discount ??
          data?.promo?.discountAmount ??
          0
      );
      const percentage = Number(
        data?.discountPercentage ??
          data?.percentage ??
          data?.promo?.discountPercentage ??
          data?.promo?.percentage ??
          0
      );

      const calculatedDiscount =
        Number.isFinite(discount) && discount > 0
          ? Math.min(discount, estimatedTotal)
          : percentage > 0
            ? Math.min(estimatedTotal, (estimatedTotal * percentage) / 100)
            : 0;

      setPromoApplied({
        code,
        discountAmount: calculatedDiscount,
        discountPercentage: percentage,
      });
      setPromoCode(code);
    } catch (err) {
      setPromoApplied(null);
      setPromoError(err?.message || "Could not validate promo code.");
    } finally {
      setPromoLoading(false);
    }
  }

  function handleCopyReference() {
    if (!createdOrder?.orderId) return;
    navigator.clipboard?.writeText(String(createdOrder.orderId)).then(() => {
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!currentUser && !firebaseUser) {
      setError("Please sign in before placing your order.");
      return;
    }

    if (!safeItems.length) {
      setError("Your cart is empty. Add a game before checking out.");
      return;
    }

    if (!consentChecked) {
      setError(
        "Please confirm that you are 18+ years old and accept the Terms, Privacy Policy (DPDP Act), and Refund Policy."
      );
      return;
    }

    if (safeItems.some(
      (item) =>
        typeof item.id !== "string" ||
        !item.id.trim() ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1
    )) {
      setError("Your cart contains an invalid item. Please refresh your cart.");
      return;
    }

    setLoading(true);

    try {
      const idToken = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();

      if (!idToken) {
        throw new Error("Please sign in again before placing your order.");
      }

      const response = await fetch(apiUrl("/api/orders"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
        body: JSON.stringify({
          items: safeItems.map((item) => ({
            gameId: item.gameId || item.id,
            variantId: item.variantId || undefined,
            bundleId: item.bundleId || undefined,
            quantity: Number(item.quantity),
          })),
          ...(promoApplied?.code ? { promoCode: promoApplied.code } : {}),
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.error || "We couldn't create your order. Please try again."
        );
      }

      if (!result.orderId) {
        throw new Error(
          "The server response did not include an order reference. Please check your orders before retrying."
        );
      }

      // The server has confirmed order creation. Do not report order failure
      // just because clearing the local/Firestore cart subsequently fails.
      setCreatedOrder(result);

      try {
        await clearCart();
      } catch (cartError) {
        console.error(
          "Order created, but the cart could not be cleared:",
          cartError
        );
      }
    } catch (submitError) {
      console.error("Checkout request failed:", submitError);
      setError(
        submitError.message ||
          "Something went wrong while placing your order."
      );
    } finally {
      setLoading(false);
    }
  }

  if (!authChecked || authLoading || !isInitialized) {
    return (
      <main className="min-h-[80vh] flex items-center justify-center px-4">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-accent/20 border-t-accent" />
          <p className="text-secondary">Preparing your secure checkout...</p>
        </div>
      </main>
    );
  }

  if (createdOrder) {
    const formattedCountdown = `0:${String(cancelSecondsLeft).padStart(2, "0")}`;

    return (
      <main className="min-h-[80vh] px-4 py-12">
        <section className="mx-auto max-w-2xl rounded-2xl border border-glass-border/50 bg-card/60 p-6 text-center shadow-xl sm:p-10">
          <div
            className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border ${
              orderCancelled
                ? "border-red-400/30 bg-red-400/10"
                : "border-green-400/30 bg-green-400/10"
            }`}
          >
            {orderCancelled ? (
              <svg
                className="h-8 w-8 text-red-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  d="M18 6 6 18M6 6l12 12"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg
                className="h-8 w-8 text-green-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  d="m5 12 4 4L19 6"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>

          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            {orderCancelled ? "Order cancelled" : "Order received"}
          </p>

          <h1 className="mb-4 text-3xl font-bold text-primary">
            {orderCancelled ? "Your order has been cancelled" : "Your order is created"}
          </h1>

          <p className="mb-6 leading-7 text-secondary">
            {orderCancelled
              ? "This order was cancelled within the 20-second window. No payment is required."
              : "Your order has been recorded. It is still pending, and payment has not been verified by this checkout."}
          </p>

          <div className="mb-6 space-y-3 rounded-xl border border-glass-border/50 bg-background/50 p-4 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-secondary">Order reference</span>
              <div className="flex items-center gap-2">
                <span className="break-all font-mono text-sm text-accent">
                  {createdOrder.orderId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyReference}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-glass-border bg-card px-2 py-1 text-xs font-medium text-secondary transition hover:text-primary"
                >
                  {copiedRef ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-secondary">Order status</span>
              <span
                className={`rounded-full border px-3 py-1 text-sm ${
                  orderCancelled
                    ? "border-red-400/30 bg-red-400/10 text-red-300"
                    : "border-amber-400/30 bg-amber-400/10 text-amber-300"
                }`}
              >
                {createdOrder.status || "Pending"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-secondary">Payment status</span>
              <span
                className={`text-sm ${
                  orderCancelled ? "text-red-300" : "text-amber-300"
                }`}
              >
                {createdOrder.paymentStatus || "Unverified"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-glass-border/50 pt-3">
              <span className="text-secondary">Order total</span>
              <span className="text-xl font-bold text-accent">
                {formatINR(createdOrder.totalAmount)}
              </span>
            </div>
          </div>

          {!orderCancelled && (
            <>
              <div className="mb-6 rounded-xl border border-glass-border/50 bg-background/40 p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-secondary">
                  Pay via UPI & Download QR
                </p>
                <UpiQrBox
                  upiId={createdOrder.upiId}
                  amount={createdOrder.totalAmount}
                  orderRef={createdOrder.orderId}
                  size={190}
                  compact
                />
              </div>

              {/* 1-Minute Quick Cancel Bar */}
              <div className="mb-6 rounded-xl border border-glass-border/60 bg-background/40 p-4 text-left">
                {cancelSecondsLeft > 0 ? (
                  <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-300">
                          {formattedCountdown}
                        </span>
                        <span className="text-sm font-medium text-primary">
                          Quick cancel window
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-secondary">
                        Changed your mind? You can cancel this order within 20
                        seconds of placing it.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleCancelOrder}
                      disabled={cancelling}
                      className="shrink-0 cursor-pointer rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {cancelling
                        ? "Cancelling..."
                        : `Cancel Order (${cancelSecondsLeft}s)`}
                    </button>
                  </div>
                ) : (
                  <p className="text-center text-xs text-secondary">
                    The 20-second quick cancel window has ended. You can still
                    manage or delete unpaid orders from My Orders.
                  </p>
                )}

                {cancelError && (
                  <p role="alert" className="mt-2 text-xs text-red-400">
                    {cancelError}
                  </p>
                )}
              </div>

              <p className="mb-6 text-sm text-secondary">
                Do not treat this confirmation as proof of payment. Submit your
                UTR in My Orders after paying so an admin can verify the
                transaction.
              </p>
            </>
          )}

          {!orderCancelled && (
            <div className="mb-6 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-left">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Mandatory Post-Payment Steps
              </p>
              <p className="mt-1 text-sm text-primary">
                <strong>Step 1 (Mandatory):</strong> Join the Saffron Game Store
                WhatsApp Community first, then{" "}
                <strong>Step 2:</strong> notify the store on WhatsApp and{" "}
                <strong className="text-amber-300">
                  upload your payment screenshot
                </strong>{" "}
                in the chat.
              </p>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <a
                  href={WHATSAPP_COMMUNITY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setJoinedCommunity(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-accent/50 bg-accent/20 px-4 py-2.5 text-sm font-bold text-accent transition hover:bg-accent/30"
                >
                  <MessageCircle className="h-4 w-4" />
                  1. Join WhatsApp Community (Mandatory)
                </a>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-secondary">
                  <input
                    type="checkbox"
                    checked={joinedCommunity}
                    onChange={(e) => setJoinedCommunity(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  I have joined the WhatsApp Community
                </label>
              </div>

              <div className="mt-3 rounded-xl border border-glass-border bg-background/70 px-3 py-2 text-xs text-secondary">
                <strong className="text-primary">Screenshot Note:</strong> When
                you click <em>Notify on WhatsApp</em> below, please attach and
                send your UPI payment screenshot in the WhatsApp chat so Amay
                Pratap Singh / Saffron Game Store can verify your order.
              </div>
            </div>
          )}

          <div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
            {!orderCancelled && (
              joinedCommunity ? (
                <>
                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                      `Hi Saffron Game Store, I have joined the WhatsApp Community and placed order ${createdOrder.orderId} for ${formatINR(
                        createdOrder.totalAmount
                      )}. I am attaching my payment screenshot here for verification.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/15 px-5 py-3 font-semibold text-emerald-300 transition hover:bg-emerald-400/25"
                  >
                    <MessageCircle className="h-4 w-4" />
                    2. Notify on WhatsApp (Attach Screenshot)
                  </a>
                  <a
                    href={`https://wa.me/${SECONDARY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                      `Hi Saffron Game Store, I have joined the WhatsApp Community and placed order ${createdOrder.orderId} for ${formatINR(
                        createdOrder.totalAmount
                      )}. I am attaching my payment screenshot here for verification.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/20"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp #2 (+91 79824 56285)
                  </a>
                </>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Join the WhatsApp Community first (Step 1)"
                  className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-glass-border bg-card px-5 py-3 font-semibold text-secondary opacity-60"
                >
                  <MessageCircle className="h-4 w-4" />
                  2. Notify on WhatsApp (Join Community First)
                </button>
              )
            )}

            <Link
              href="/orders"
              className="rounded-xl bg-accent px-6 py-3 font-semibold text-black transition hover:opacity-90"
            >
              View my orders
            </Link>

            <Link
              href="/"
              className="rounded-xl border border-glass-border/50 bg-card px-6 py-3 font-semibold text-primary transition hover:bg-accent/10"
            >
              Continue shopping
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (!currentUser) {
    return (
      <main className="min-h-[80vh] px-4 py-12">
        <section className="mx-auto max-w-xl rounded-2xl border border-glass-border/50 bg-card/60 p-8 text-center">
          <h1 className="mb-3 text-2xl font-bold text-white">
            Sign in to continue
          </h1>

          <p className="mb-6 text-secondary">
            Sign in to place your order and access your order history.
          </p>

          <button
            type="button"
            onClick={() => openAuthModal?.("signin")}
            className="inline-flex cursor-pointer rounded-xl bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent-hover"
          >
            Sign in to continue
          </button>
        </section>
      </main>
    );
  }

  if (!safeItems.length) {
    return (
      <main className="min-h-[80vh] px-4 py-12">
        <section className="mx-auto max-w-xl rounded-2xl border border-glass-border/50 bg-card/60 p-8 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-accent/10">
            <svg
              className="h-8 w-8 text-accent"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 2-1.6L21 8H6"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="10" cy="20" r="1" />
              <circle cx="18" cy="20" r="1" />
            </svg>
          </div>

          <h1 className="mb-3 text-2xl font-bold text-white">
            Your cart is empty
          </h1>

          <p className="mb-6 text-secondary">
            Discover your next game and come back when you're ready to check out.
          </p>

          <Link
            href="/"
            className="inline-flex rounded-xl bg-accent px-6 py-3 font-semibold text-white transition hover:opacity-90"
          >
            Explore games
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-[80vh]">
      <div className="container mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <div className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            Saffron Game Store
          </p>

          <h1 className="text-3xl font-bold text-primary sm:text-4xl">
            Secure checkout
          </h1>

          <p className="mt-3 text-secondary">
            Review your order before submitting it.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-red-300"
          >
            <svg
              className="mt-0.5 h-5 w-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" strokeWidth="2" />
              <path
                d="M12 8v5m0 3h.01"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <p>{error}</p>
          </div>
        )}

        <div className="grid items-start gap-8 lg:grid-cols-[1.4fr_0.8fr]">
          <div className="space-y-6">
            <section className="rounded-2xl border border-glass-border/50 bg-card/50 p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-primary">Your Cart</h2>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-full bg-accent/10 px-3 py-1 text-sm text-accent">
                    {totalItems} {totalItems === 1 ? "item" : "items"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPromoApplied(null);
                      setPromoCode("");
                      setPromoError("");
                      clearCart?.();
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-glass-border bg-background/50 px-3 py-1 text-xs font-medium text-secondary transition hover:border-red-400/40 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear cart
                  </button>
                </div>
              </div>

              <div className="divide-y divide-glass-border/50">
                {safeItems.map((item) => {
                  const price = Number(item.price) || 0;
                  const quantity = Number(item.quantity) || 1;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        {item.imageUrl && (
                          <img
                            src={item.imageUrl}
                            alt={item.title || item.name || "Game"}
                            loading="lazy"
                            decoding="async"
                            className="h-14 w-20 shrink-0 rounded-xl border border-glass-border/60 object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words font-semibold text-primary">
                            {item.title || item.name || "Untitled game"}
                          </h3>

                          <p className="mt-1 text-sm text-secondary">
                            {formatINR(price)} each
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:justify-end sm:gap-4">
                        <div className="inline-flex items-center rounded-xl border border-glass-border bg-background/60 p-1">
                          <button
                            type="button"
                            onClick={() => updateQuantity?.(item.id, -1)}
                            disabled={quantity <= 1}
                            aria-label="Decrease quantity"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-secondary transition hover:bg-card hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[2rem] text-center text-sm font-semibold tabular-nums text-primary">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity?.(item.id, 1)}
                            disabled={quantity >= 10}
                            aria-label="Increase quantity"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-secondary transition hover:bg-card hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="min-w-[3.5rem] text-right font-semibold text-accent sm:min-w-[5rem]">
                          {formatINR(price * quantity)}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeFromCart?.(item.id)}
                          aria-label={`Remove ${item.title || "item"}`}
                          className="cursor-pointer rounded-lg p-2 text-secondary transition hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 border-t border-glass-border/50 pt-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-secondary">Estimated subtotal</span>
                  <span className="text-xl font-bold text-accent">
                    {formatINR(estimatedTotal)}
                  </span>
                </div>

                <p className="mt-3 text-xs leading-5 text-secondary">
                  Final pricing is recalculated by the server when your order
                  is submitted. This estimate is not a payment confirmation.
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-glass-border/50 bg-card/50 p-5 sm:p-6">
              <h2 className="mb-5 text-xl font-bold text-white">
                Customer information
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-glass-border/40 bg-background/40 p-4">
                  <p className="mb-1 text-xs uppercase tracking-wider text-secondary">
                    Name
                  </p>
                  <p className="break-words font-medium text-white">
                    {currentUser.displayName ||
                      currentUser.email?.split("@")[0] ||
                      "Customer"}
                  </p>
                </div>

                <div className="rounded-xl border border-glass-border/40 bg-background/40 p-4">
                  <p className="mb-1 text-xs uppercase tracking-wider text-secondary">
                    Email
                  </p>
                  <p className="break-all font-medium text-white">
                    {currentUser.email || "Not provided"}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm leading-6 text-secondary">
                Your signed-in account is associated with this order. Check
                your account's order history for updates.
              </p>
            </section>

            <section className="rounded-2xl border border-glass-border/50 bg-card/50 p-5 sm:p-6">
              <h2 className="mb-3 text-xl font-bold text-white">
                Payment information
              </h2>

              <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
                <svg
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-300"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" strokeWidth="1.8" />
                  <path
                    d="M12 8v4m0 4h.01"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>

                <div>
                  <p className="font-medium text-amber-200">
                    Payment is not processed here
                  </p>
                  <p className="mt-1 text-sm leading-6 text-secondary">
                    Submitting this form creates a pending order. Follow the
                    payment instructions provided by the marketplace. Your
                    order must not be considered paid until payment is verified.
                  </p>
                </div>
              </div>
            </section>
          </div>

          <aside className="lg:sticky lg:top-6">
            <section className="rounded-2xl border border-accent/20 bg-card/70 p-5 shadow-xl sm:p-6">
              <h2 className="mb-5 text-xl font-bold text-primary">
                Order total
              </h2>

              {/* Promo Code */}
              <form onSubmit={handleApplyPromo} className="mb-5">
                <label
                  htmlFor="checkout-promo"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary"
                >
                  <Tag className="h-3.5 w-3.5 text-accent" />
                  Promo Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="checkout-promo"
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="Enter code"
                    disabled={promoLoading || Boolean(promoApplied)}
                    className="min-w-0 flex-1 rounded-xl border border-glass-border bg-background/60 px-3 py-2 text-sm uppercase text-primary placeholder-secondary/60 focus:border-accent/50 focus:outline-none disabled:opacity-60"
                  />
                  {promoApplied ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPromoApplied(null);
                        setPromoCode("");
                        setPromoError("");
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-glass-border bg-background/60 px-3 py-2 text-xs font-semibold text-secondary transition hover:text-primary"
                    >
                      <X className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={promoLoading || !promoCode.trim()}
                      className="cursor-pointer rounded-xl border border-accent/30 bg-accent/15 px-4 py-2 text-xs font-semibold text-accent transition hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {promoLoading ? "Checking..." : "Apply"}
                    </button>
                  )}
                </div>
                {promoError && (
                  <p role="alert" className="mt-1.5 text-xs text-red-400">
                    {promoError}
                  </p>
                )}
                {promoApplied && (
                  <p className="mt-1.5 text-xs text-emerald-400">
                    Code <strong>{promoApplied.code}</strong> applied!
                  </p>
                )}
              </form>

              <div className="mb-3 flex justify-between gap-4 text-sm">
                <span className="text-secondary">Items</span>
                <span className="text-primary">{totalItems}</span>
              </div>

              <div className="mb-3 flex justify-between gap-4 text-sm">
                <span className="text-secondary">Estimated subtotal</span>
                <span className="text-primary">
                  {formatINR(estimatedTotal)}
                </span>
              </div>

              {comboDiscount > 0 && (
                <div className="mb-3 flex justify-between gap-4 text-sm text-emerald-400">
                  <span>{pcCombo.comboLabel || "PC Combo Offer"}</span>
                  <span>-{formatINR(comboDiscount)}</span>
                </div>
              )}

              {pcCombo.nudgeMessage && (
                <div className="mb-3 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-accent">
                  {pcCombo.nudgeMessage}
                </div>
              )}

              {promoDiscount > 0 && (
                <div className="mb-4 flex justify-between gap-4 text-sm text-emerald-400">
                  <span>Promo ({promoApplied?.code})</span>
                  <span>-{formatINR(promoDiscount)}</span>
                </div>
              )}

              <div className="border-t border-glass-border/50 pt-5">
                <div className="flex items-end justify-between gap-4">
                  <span className="text-secondary">Estimated total</span>
                  <span className="text-2xl font-bold text-accent">
                    {formatINR(estimatedFinalTotal)}
                  </span>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-3">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-glass-border bg-background/60 p-3 text-xs leading-5 text-secondary">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#FF6A00]"
                  />
                  <span>
                    I confirm I am <strong className="text-primary">18+</strong>{" "}
                    and agree to the{" "}
                    <Link href="/terms" className="text-accent hover:underline">
                      Terms
                    </Link>
                    ,{" "}
                    <Link
                      href="/privacy-policy"
                      className="text-accent hover:underline"
                    >
                      Privacy Policy (DPDP Act)
                    </Link>
                    , and{" "}
                    <Link
                      href="/refund-policy"
                      className="text-accent hover:underline"
                    >
                      Refund Policy
                    </Link>
                    .
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading || !safeItems.length || !consentChecked}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3.5 font-bold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading && (
                    <span
                      className="h-5 w-5 animate-spin rounded-full border-2 border-black/30 border-t-black"
                      aria-hidden="true"
                    />
                  )}

                  {loading ? "Creating your order..." : "Place order"}
                </button>

                <Link
                  href="/"
                  className="block w-full rounded-xl border border-glass-border/50 px-5 py-3 text-center font-medium text-primary transition hover:bg-accent/10"
                >
                  Continue shopping
                </Link>
              </form>

              <div className="mt-5 flex items-center justify-center gap-2 text-xs text-secondary">
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <rect
                    x="4"
                    y="10"
                    width="16"
                    height="11"
                    rx="2"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M8 10V7a4 4 0 0 1 8 0v3"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                <span>Authenticated order submission</span>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
