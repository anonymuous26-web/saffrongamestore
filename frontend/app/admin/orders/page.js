
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock3,
  AlertCircle,
  ExternalLink,
  Search,
  KeyRound,
} from "lucide-react";

import { useAuth } from "@/contexts/AuthContext";
import ExportOrdersButton from "@/components/admin/ExportOrdersButton";
import { apiUrl } from "@/lib/api";

function formatDate(value) {
  if (!value) return "—";

  let date;

  if (typeof value.toDate === "function") {
    date = value.toDate();
  } else if (typeof value.seconds === "number") {
    date = new Date(value.seconds * 1000);
  } else if (typeof value._seconds === "number") {
    date = new Date(value._seconds * 1000);
  } else if (typeof value === "number") {
    date = new Date(value < 1e12 ? value * 1000 : value);
  } else {
    date = new Date(value);
  }

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatMoney(value) {
  const amount = Number(value);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export default function AdminOrdersPage() {
  const {
    firebaseUser,
    loading: authLoading,
  } = useAuth();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [debouncedSearchQ, setDebouncedSearchQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fulfillmentDrafts, setFulfillmentDrafts] = useState({});
  const [otpDrafts, setOtpDrafts] = useState({});
  const [otpBusyId, setOtpBusyId] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQ(searchQ.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQ]);

  const loadSubmissions = useCallback(
    async ({ silent = false, cursor = "" } = {}) => {
      if (!firebaseUser) {
        setOrders([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (cursor) {
        setLoadingMore(true);
      } else if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const token = await firebaseUser.getIdToken();
        const params = new URLSearchParams();
        if (statusFilter) params.set("status", statusFilter);
        if (debouncedSearchQ) params.set("q", debouncedSearchQ);
        if (fromDate) params.set("from", fromDate);
        if (toDate) params.set("to", toDate);
        if (cursor) params.set("cursor", cursor);
        params.set("limit", "25");

        const endpoint =
          statusFilter === "pending" && !debouncedSearchQ && !fromDate && !toDate && !cursor
            ? "/api/admin/payment-submissions"
            : `/api/admin/orders?${params.toString()}`;

        const response = await fetch(apiUrl(endpoint), {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.error ||
              (response.status === 403
                ? "Your account is not authorized to access payment moderation."
                : "Could not load orders.")
          );
        }

        const incoming = Array.isArray(data.orders) ? data.orders : [];
        setOrders((prev) => (cursor ? [...prev, ...incoming] : incoming));
        setNextCursor(data.nextCursor || null);
        setHasMore(Boolean(data.hasMore));
      } catch (err) {
        console.error("Failed to load admin orders:", err);
        setError(
          err instanceof Error
            ? err.message
            : "An unexpected error occurred."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [firebaseUser, statusFilter, debouncedSearchQ, fromDate, toDate]
  );

  useEffect(() => {
    if (authLoading) return;

    if (!firebaseUser) {
      setOrders([]);
      setLoading(false);
      return;
    }

    loadSubmissions();
  }, [authLoading, firebaseUser, loadSubmissions]);

  const handleDecision = async (order, decision) => {
    if (!firebaseUser || busyId) return;

    let note = "";

    if (decision === "reject") {
      const response = window.prompt(
        "Enter the reason for rejecting this payment submission:"
      );

      if (response === null) return;

      note = response.trim();

      if (!note) {
        setError("A rejection reason is required.");
        return;
      }
    }

    if (decision === "approve") {
      const confirmed = window.confirm(
        `Have you verified the transaction in the merchant's actual UPI records and confirmed receipt of ${formatMoney(order.totalAmount)} for order ${order.orderId || order.id}?`
      );

      if (!confirmed) return;
    }

    setBusyId(order.id);
    setError("");
    setNotice("");

    try {
      const token = await firebaseUser.getIdToken();
      const draft = fulfillmentDrafts[order.id] || {};
      const useSubmissionEndpoint =
        order.paymentStatus === "awaiting_verification" ||
        order.paymentSubmission?.status === "submitted";

      const targetUrl = useSubmissionEndpoint
        ? `/api/admin/payment-submissions/${encodeURIComponent(order.id)}`
        : `/api/admin/orders/${encodeURIComponent(order.id)}`;

      const response = await fetch(apiUrl(targetUrl), {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          decision,
          note,
          ...(decision === "approve" &&
          (draft.accessCode ||
            draft.accountPassword ||
            draft.otp ||
            draft.instructions ||
            draft.notes)
            ? { fulfillment: draft }
            : {}),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error || "The payment decision could not be saved."
        );
      }

      setNotice(
        decision === "approve"
          ? `Payment verified for order ${order.orderId || order.id}.`
          : `Payment submission rejected for order ${order.orderId || order.id}.`
      );

      await loadSubmissions({ silent: true });
    } catch (err) {
      console.error("Failed to update payment decision:", err);
      setError(
        err instanceof Error
          ? err.message
          : "The payment decision could not be saved."
      );
    } finally {
      setBusyId("");
    }
  };

  const handleUpdateOtp = async (order) => {
    if (!firebaseUser || otpBusyId) return;
    const otp = String(
      otpDrafts[order.id] ?? order.currentOtp ?? ""
    ).trim();
    if (!otp) {
      setError("Please enter an OTP value before saving.");
      return;
    }

    setOtpBusyId(order.id);
    setError("");
    setNotice("");
    try {
      const token = await firebaseUser.getIdToken();
      const response = await fetch(
        apiUrl(`/api/admin/orders/${encodeURIComponent(order.id)}/otp`),
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ otp }),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not update OTP.");
      }
      setNotice(`Updated OTP for order ${order.orderId || order.id}.`);
      await loadSubmissions({ silent: true });
    } catch (err) {
      setError(err?.message || "Could not update OTP.");
    } finally {
      setOtpBusyId("");
    }
  };

  if (authLoading || loading) {
    return (
      <main
        className="container mx-auto min-h-[60vh] px-4 py-10"
        aria-busy="true"
      >
        <h1 className="text-2xl font-bold">Payment Verification</h1>

        <div className="mt-6 space-y-4">
          {[1, 2].map((item) => (
            <div
              key={item}
              className="glass animate-pulse rounded-xl p-6"
            >
              <div className="mb-4 h-5 w-48 rounded bg-accent/20" />
              <div className="mb-2 h-4 w-64 rounded bg-accent/10" />
              <div className="h-4 w-36 rounded bg-accent/10" />
            </div>
          ))}
        </div>

        <p className="sr-only">Loading payment submissions…</p>
      </main>
    );
  }

  if (!firebaseUser) {
    return (
      <main className="container mx-auto flex min-h-[60vh] flex-col items-center justify-center px-4 py-12 text-center">
        <ShieldCheck
          className="mb-4 h-12 w-12 text-accent"
          aria-hidden="true"
        />

        <h1 className="text-2xl font-bold">Admin access required</h1>

        <p className="mt-2 max-w-md text-secondary">
          Sign in with an authorized administrator account to review payment
          submissions.
        </p>
      </main>
    );
  }

  return (
    <main className="container mx-auto min-h-[60vh] px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm text-accent">ADMINISTRATION</p>
          <h1 className="text-2xl font-bold sm:text-3xl">
            Payment Verification
          </h1>
          <p className="mt-2 text-sm text-secondary">
            Review customer UPI submissions before marking orders as paid.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ExportOrdersButton
            status={statusFilter}
            from={fromDate}
            to={toDate}
            label="Export Excel (.xlsx)"
          />
          <button
            type="button"
            onClick={() => loadSubmissions({ silent: true })}
            disabled={refreshing || Boolean(busyId)}
            className="inline-flex items-center gap-2 rounded-lg border border-glass-border px-4 py-2 text-sm font-medium transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </header>

      <div className="mb-6 rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-200">
        <strong>Verification rule:</strong> A UTR or screenshot alone does not
        prove payment. Check the transaction in the merchant's actual UPI
        records, confirm the amount received, and only then approve.
      </div>

      {/* Search & Filters */}
      <div className="mb-6 grid gap-3 rounded-xl border border-glass-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
          <input
            type="search"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search Ref ID, email, or UTR..."
            className="w-full rounded-lg border border-glass-border bg-background py-2 pl-9 pr-3 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
        >
          <option value="pending">Awaiting Verification</option>
          <option value="all">All Orders</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
          <option value="unpaid">Unpaid</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
          className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
          className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300"
        >
          {notice}
        </div>
      )}

      {orders.length === 0 ? (
        <section className="glass rounded-xl border border-glass-border/50 p-10 text-center">
          <CheckCircle2
            className="mx-auto mb-4 h-12 w-12 text-green-400"
            aria-hidden="true"
          />

          <h2 className="text-xl font-semibold">
            No submissions awaiting review
          </h2>

          <p className="mt-2 text-secondary">
            New customer payment submissions will appear here.
          </p>

          {error && (
            <button
              type="button"
              onClick={() => loadSubmissions()}
              className="mt-4 rounded-lg border border-glass-border px-4 py-2"
            >
              Retry loading
            </button>
          )}
        </section>
      ) : (
        <section aria-label="Payment submissions" className="space-y-5">
          <p className="text-sm text-secondary">
            {orders.length}{" "}
            {orders.length === 1 ? "submission" : "submissions"} awaiting review
          </p>

          {orders.map((order) => {
            const isBusy = busyId === order.id;

            return (
              <article
                key={order.id}
                className="glass rounded-xl border border-glass-border/50 p-4 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="break-words text-lg font-bold">
                      Order #{order.orderId || order.id}
                    </h2>

                    <p className="mt-1 break-all text-sm text-secondary">
                      Customer UID: {order.userId || "Unavailable"}
                    </p>

                    <p className="mt-3 text-2xl font-bold">
                      {formatMoney(order.totalAmount)}
                    </p>
                  </div>

                  {order.paymentStatus === "verified" || order.status === "Verified" ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1.5 text-sm text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Verified
                    </span>
                  ) : order.paymentStatus === "rejected" || order.status === "Rejected" ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-red-500/15 px-3 py-1.5 text-sm text-red-300">
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Rejected
                    </span>
                  ) : order.paymentStatus === "cancelled" || order.status === "Cancelled" ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-zinc-500/15 px-3 py-1.5 text-sm text-secondary">
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Cancelled
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 rounded-full bg-yellow-500/10 px-3 py-1.5 text-sm text-yellow-300">
                      <Clock3 className="h-4 w-4" aria-hidden="true" />
                      Awaiting verification
                    </span>
                  )}
                </div>

                <div className="mt-5 grid gap-4 rounded-lg border border-glass-border/50 p-4 text-sm sm:grid-cols-2">
                  <div className="min-w-0">
                    <p className="text-secondary">UPI transaction reference</p>
                    <p className="mt-1 break-all font-mono">
                      {order.paymentSubmission?.utr || "Not provided"}
                    </p>
                  </div>

                  <div>
                    <p className="text-secondary">Submission date</p>
                    <p className="mt-1">
                      {formatDate(order.paymentSubmission?.submittedAt)}
                    </p>
                  </div>

                  <div>
                    <p className="text-secondary">Order reference</p>
                    <p className="mt-1 break-all">
                      {order.orderId || order.id}
                    </p>
                  </div>

                  <div>
                    <p className="text-secondary">Order date</p>
                    <p className="mt-1">{formatDate(order.createdAt)}</p>
                  </div>
                </div>

                {order.paymentSubmission?.screenshotUrl && (
                  <a
                    href={order.paymentSubmission.screenshotUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-accent underline underline-offset-4"
                  >
                    View submitted screenshot
                    <ExternalLink
                      className="h-4 w-4"
                      aria-hidden="true"
                    />
                  </a>
                )}

                {Array.isArray(order.items) && order.items.length > 0 && (
                  <div className="mt-4 rounded-lg border border-glass-border/50 bg-background/50 p-3 text-xs text-secondary">
                    <strong className="text-primary">Items:</strong>{" "}
                    {order.items
                      .map(
                        (it) =>
                          `${it.title || "Game"}${it.variantLabel ? ` (${it.variantLabel})` : ""} × ${it.quantity || 1}`
                      )
                      .join(", ")}
                  </div>
                )}

                {order.paymentStatus !== "verified" &&
                  order.status !== "Verified" && (
                    <details className="mt-4 rounded-lg border border-glass-border/60 bg-background/40 p-3 text-xs">
                      <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-accent">
                        <KeyRound className="h-3.5 w-3.5" />
                        Attach Delivery Code / Instructions (Optional, sent on Verify)
                      </summary>
                      <div className="mt-3 space-y-2">
                        <input
                          value={fulfillmentDrafts[order.id]?.accessCode || ""}
                          onChange={(e) =>
                            setFulfillmentDrafts((prev) => ({
                              ...prev,
                              [order.id]: {
                                ...(prev[order.id] || {}),
                                accessCode: e.target.value,
                              },
                            }))
                          }
                          placeholder="Activation code / account ID"
                          className="w-full rounded-lg border border-glass-border bg-card px-3 py-1.5 text-primary"
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            value={
                              fulfillmentDrafts[order.id]?.accountPassword || ""
                            }
                            onChange={(e) =>
                              setFulfillmentDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...(prev[order.id] || {}),
                                  accountPassword: e.target.value,
                                },
                              }))
                            }
                            placeholder="Account password (optional)"
                            className="w-full rounded-lg border border-glass-border bg-card px-3 py-1.5 text-primary"
                          />
                          <input
                            value={fulfillmentDrafts[order.id]?.otp || ""}
                            onChange={(e) =>
                              setFulfillmentDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...(prev[order.id] || {}),
                                  otp: e.target.value,
                                },
                              }))
                            }
                            placeholder="Initial OTP (optional, editable later)"
                            className="w-full rounded-lg border border-glass-border bg-card px-3 py-1.5 text-primary"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={fulfillmentDrafts[order.id]?.instructions || ""}
                          onChange={(e) =>
                            setFulfillmentDrafts((prev) => ({
                              ...prev,
                              [order.id]: {
                                ...(prev[order.id] || {}),
                                instructions: e.target.value,
                              },
                            }))
                          }
                          placeholder="Setup instructions for the customer..."
                          className="w-full rounded-lg border border-glass-border bg-card p-2 text-primary"
                        />
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isBusy || Boolean(busyId)}
                            onClick={() => handleDecision(order, "approve")}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-green-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {isBusy
                              ? "Verifying & Saving…"
                              : "Submit & Verify Payment"}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy || Boolean(busyId)}
                            onClick={() => handleDecision(order, "reject")}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Reject Order
                          </button>
                        </div>
                      </div>
                    </details>
                  )}

                {(order.paymentStatus === "verified" ||
                  order.status === "Verified") && (
                  <div className="mt-4 rounded-xl border border-accent/30 bg-background/50 p-3.5 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-accent">
                      <KeyRound className="h-3.5 w-3.5" />
                      Update Delivery OTP (Only Editable Field)
                    </p>
                    <p className="mt-1 text-[11px] text-secondary">
                      Account ID, Password &amp; Setup Instructions are locked
                      after verification. Enter a new OTP whenever one arrives.
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <input
                        value={
                          otpDrafts[order.id] !== undefined
                            ? otpDrafts[order.id]
                            : order.currentOtp || ""
                        }
                        onChange={(e) =>
                          setOtpDrafts((prev) => ({
                            ...prev,
                            [order.id]: e.target.value,
                          }))
                        }
                        placeholder="Enter latest OTP"
                        className="min-w-44 flex-1 rounded-lg border border-glass-border bg-card px-3 py-1.5 font-mono text-sm text-primary focus:border-accent focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={otpBusyId === order.id}
                        onClick={() => handleUpdateOtp(order)}
                        className="cursor-pointer rounded-lg bg-accent px-3.5 py-1.5 font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
                      >
                        {otpBusyId === order.id ? "Saving..." : "Submit OTP"}
                      </button>
                      {(otpDrafts[order.id] !== undefined
                        ? otpDrafts[order.id]
                        : order.currentOtp || ""
                      ).trim() !== "" && (
                        <button
                          type="button"
                          disabled={isBusy || Boolean(busyId)}
                          onClick={() => handleDecision(order, "reject")}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white transition hover:bg-red-500 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Reject Order
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {order.paymentStatus !== "verified" &&
                  order.status !== "Verified" && (
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={isBusy || Boolean(busyId)}
                        onClick={() => handleDecision(order, "approve")}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 font-semibold text-white transition hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        {isBusy ? "Saving…" : "Verify payment"}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || Boolean(busyId)}
                        onClick={() => handleDecision(order, "reject")}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Reject submission
                      </button>
                    </div>
                  )}
              </article>
            );
          })}

          {hasMore && nextCursor && (
            <div className="pt-4 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => loadSubmissions({ cursor: nextCursor })}
                className="cursor-pointer rounded-lg border border-glass-border bg-card px-5 py-2.5 text-sm font-semibold text-primary transition hover:border-accent disabled:opacity-50"
              >
                {loadingMore ? "Loading..." : "Load More Orders"}
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
