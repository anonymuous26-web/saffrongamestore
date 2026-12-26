"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";
import UpiQrBox from "@/components/payment/UpiQrBox";

const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_MERCHANT_WHATSAPP || "916283289121";
const SECONDARY_WHATSAPP_NUMBER = "917982456285";
const WHATSAPP_COMMUNITY_URL =
  "https://chat.whatsapp.com/EHUJCgdqlzXAxbYfNMjaEz";

export default function PaymentSubmissionForm({ order, onSubmitted }) {
  const { firebaseUser } = useAuth();
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [joinedCommunity, setJoinedCommunity] = useState(false);

  const alreadySubmitted =
    order.paymentStatus === "awaiting_verification" ||
    order.paymentSubmission?.status === "submitted";
  const isPaid =
    order.paymentStatus === "verified" || order.status === "Verified";
  const isCancelled =
    order.paymentStatus === "cancelled" || order.status === "Cancelled";

  if (alreadySubmitted || isPaid || isCancelled) {
    if (isPaid || isCancelled) {
      return (
        <p className="mt-3 text-sm text-secondary">
          {isPaid ? "Payment verified." : "This order was cancelled."}
        </p>
      );
    }

    return (
      <div className="mt-3 space-y-3 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-xs">
        <p className="font-semibold text-primary">
          Payment details submitted. Awaiting admin verification.
        </p>
        <p className="text-secondary">
          <strong className="text-primary">Mandatory:</strong> Join the Saffron
          Game Store WhatsApp Community first, then notify us on WhatsApp and{" "}
          <strong className="text-amber-300">
            upload your payment screenshot
          </strong>{" "}
          in the chat.
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={WHATSAPP_COMMUNITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setJoinedCommunity(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/50 bg-accent/20 px-3 py-2 font-bold text-accent transition hover:bg-accent/30"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            1. Join WhatsApp Community
          </a>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-secondary">
            <input
              type="checkbox"
              checked={joinedCommunity}
              onChange={(e) => setJoinedCommunity(e.target.checked)}
              className="h-3.5 w-3.5 accent-accent"
            />
            Joined
          </label>

          {joinedCommunity ? (
            <>
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  `Hi Saffron Game Store, I have joined the WhatsApp Community and submitted payment for order ${order.id}. Attaching my payment screenshot here.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/15 px-3 py-2 font-bold text-emerald-300 transition hover:bg-emerald-400/25"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                2. Notify on WhatsApp (Upload Screenshot)
              </a>
              <a
                href={`https://wa.me/${SECONDARY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  `Hi Saffron Game Store, I have joined the WhatsApp Community and submitted payment for order ${order.id}. Attaching my payment screenshot here.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 font-semibold text-emerald-200 transition hover:bg-emerald-400/20"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp #2 (+91 79824 56285)
              </a>
            </>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-glass-border bg-card px-3 py-2 font-semibold text-secondary opacity-60"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              2. Notify on WhatsApp (Join Community First)
            </button>
          )}
        </div>
      </div>
    );
  }

  async function submit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (!firebaseUser) throw new Error("Please sign in again.");
      const form = new FormData();
      form.set("utr", utr);
      const token = await firebaseUser.getIdToken();
      const response = await fetch(
        apiUrl(`/api/orders/${encodeURIComponent(order.id)}/payment-submission`),
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: form,
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not submit payment details.");
      }
      setMessage(data.message || "Submitted for review.");
      setUtr("");
      formElement?.reset();
      onSubmitted?.();
    } catch (e) {
      setError(e.message || "Submission failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-4 space-y-3 border-t border-glass-border/50 pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Submit UPI payment details</h4>
        <button
          type="button"
          onClick={() => setShowQr((prev) => !prev)}
          className="rounded-lg border border-glass-border bg-white/5 px-3 py-1.5 text-xs font-medium text-accent transition hover:bg-white/10"
        >
          {showQr ? "Hide Payment QR" : "Show / Download Payment QR"}
        </button>
      </div>
      {showQr && (
        <div className="rounded-xl border border-glass-border/50 bg-background/40 p-4">
          <UpiQrBox
            amount={order.totalAmount}
            orderRef={order.id}
            size={180}
            compact
          />
        </div>
      )}
      <p className="text-sm text-secondary">
        Order amount: <strong>₹{Number(order.totalAmount || 0).toFixed(2)}</strong>.
        Enter the UTR/transaction reference from your UPI app. The order remains
        unpaid until the store verifies the transaction.
      </p>
      <label className="block text-sm">
        UPI transaction reference / UTR
        <input
          required
          value={utr}
          onChange={(e) => setUtr(e.target.value)}
          minLength={8}
          maxLength={35}
          autoComplete="off"
          className="mt-1 w-full rounded-lg border border-glass-border bg-card px-3 py-2"
          placeholder="e.g. 123456789012"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-green-400">
          {message}
        </p>
      )}
      <button
        disabled={busy}
        className="rounded-lg bg-accent px-4 py-2 font-semibold text-black disabled:opacity-50"
      >
        {busy ? "Submitting…" : "Submit payment details"}
      </button>
    </form>
  );
}
