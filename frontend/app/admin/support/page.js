"use client";

import { useCallback, useEffect, useState } from "react";
import { HelpCircle, Star, RefreshCw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";

export default function AdminSupportPage() {
  const { firebaseUser, getIdToken } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) return;
      const [tRes, rRes] = await Promise.all([
        fetch(apiUrl("/api/admin/support/tickets"), {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => r.json()),
        fetch(apiUrl("/api/admin/reviews"), {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => r.json()),
      ]);
      setTickets(tRes.tickets || []);
      setReviews(rRes.reviews || []);
    } catch {} finally {
      setLoading(false);
    }
  }, [firebaseUser, getIdToken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function updateTicket(ticketId, status) {
    const token = getIdToken
      ? await getIdToken()
      : await firebaseUser?.getIdToken();
    await fetch(
      apiUrl(`/api/admin/support/tickets/${encodeURIComponent(ticketId)}`),
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          adminReply: replyDrafts[ticketId],
        }),
      }
    );
    loadAll();
  }

  async function moderateReview(reviewId, status) {
    const token = getIdToken
      ? await getIdToken()
      : await firebaseUser?.getIdToken();
    await fetch(
      apiUrl(`/api/admin/reviews/${encodeURIComponent(reviewId)}`),
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      }
    );
    loadAll();
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            Support Inbox &amp; Review Moderation
          </h1>
          <p className="mt-1 text-sm text-secondary">
            Respond to customer tickets and moderate reported reviews.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-glass-border bg-card px-4 py-2 text-xs font-semibold text-primary hover:border-accent"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </header>

      {/* Support Tickets */}
      <section className="rounded-2xl border border-glass-border bg-card p-6">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-primary">
          <HelpCircle className="h-5 w-5 text-accent" />
          Customer Tickets ({tickets.length})
        </h2>

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2].map((n) => (
              <div key={n} className="h-28 animate-pulse rounded-xl bg-background" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="rounded-xl border border-glass-border bg-background p-8 text-center">
            <HelpCircle className="mx-auto mb-2 h-8 w-8 text-accent/60" />
            <p className="text-sm font-semibold text-primary">Inbox is clear</p>
            <p className="mt-1 text-xs text-secondary">
              New customer support tickets will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="space-y-3 rounded-xl border border-glass-border bg-background p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-primary">{t.subject}</p>
                    <p className="text-xs text-secondary">
                      {t.userEmail} • {t.category}
                      {t.orderId ? ` • Order ${t.orderId}` : ""}
                    </p>
                  </div>
                  <span className="rounded bg-elevated px-2.5 py-1 text-xs font-semibold uppercase text-accent">
                    {t.status}
                  </span>
                </div>
                <p className="text-sm text-secondary">{t.message}</p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={replyDrafts[t.id] ?? t.adminReply ?? ""}
                    onChange={(e) =>
                      setReplyDrafts({ ...replyDrafts, [t.id]: e.target.value })
                    }
                    placeholder="Write support reply..."
                    className="flex-1 rounded-lg border border-glass-border bg-card px-3 py-2 text-sm text-primary"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateTicket(t.id, "in_progress")}
                      className="cursor-pointer rounded-lg border border-glass-border bg-card px-3 py-2 text-xs font-semibold text-primary hover:border-accent"
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTicket(t.id, "resolved")}
                      className="cursor-pointer rounded-lg bg-accent px-3 py-2 text-xs font-bold text-white hover:bg-accent-hover"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Review Moderation */}
      <section className="rounded-2xl border border-glass-border bg-card p-6">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-primary">
          <Star className="h-5 w-5 text-accent" />
          Verified Reviews ({reviews.length})
        </h2>

        {reviews.length === 0 ? (
          <p className="text-sm text-secondary">No reviews submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-glass-border bg-background p-4"
              >
                <div className="space-y-1">
                  <p className="text-sm font-bold text-primary">
                    {r.userName} • {r.rating}/5 ★{" "}
                    {r.reportedCount > 0 && (
                      <span className="ml-2 rounded bg-danger/15 px-2 py-0.5 text-xs text-danger">
                        {r.reportedCount} reports
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-secondary">{r.comment}</p>
                </div>
                <div className="flex gap-2">
                  {r.status === "hidden" ? (
                    <button
                      type="button"
                      onClick={() => moderateReview(r.id, "published")}
                      className="cursor-pointer rounded-lg border border-success/30 bg-success/15 px-3 py-1.5 text-xs font-semibold text-success"
                    >
                      Restore
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => moderateReview(r.id, "hidden")}
                      className="cursor-pointer rounded-lg border border-danger/30 bg-danger/15 px-3 py-1.5 text-xs font-semibold text-danger"
                    >
                      Hide
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
