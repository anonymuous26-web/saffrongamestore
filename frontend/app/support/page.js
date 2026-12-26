"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  HelpCircle,
  Search,
  Send,
  CheckCircle2,
  Clock3,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";

function SupportContent() {
  const searchParams = useSearchParams();
  const initialOrderId = searchParams.get("orderId") || "";

  const { currentUser, firebaseUser, getIdToken, openAuthModal } = useAuth();

  const [faqs, setFaqs] = useState([]);
  const [faqQuery, setFaqQuery] = useState("");
  const [tickets, setTickets] = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);

  const [orderId, setOrderId] = useState(initialOrderId);
  const [category, setCategory] = useState("Order Issue");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");

  useEffect(() => {
    fetch(apiUrl("/api/storefront"), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.faqs)) setFaqs(data.faqs);
      })
      .catch(() => {});
  }, []);

  const loadTickets = useCallback(async () => {
    if (!firebaseUser && !currentUser) return;
    setTicketsLoading(true);
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) return;
      const res = await fetch(apiUrl("/api/support/tickets"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setTickets(data.tickets || []);
      }
    } catch {} finally {
      setTicketsLoading(false);
    }
  }, [firebaseUser, currentUser, getIdToken]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter((f) =>
      [f.question, f.answer, f.category]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [faqs, faqQuery]);

  async function handleSubmitTicket(e) {
    e.preventDefault();
    setSubmitError("");
    setSubmitSuccess("");
    if (website.trim().length > 0) {
      setSubmitError("Spam protection triggered.");
      return;
    }
    if (subject.trim().length < 3) {
      setSubmitError("Subject must be at least 3 characters.");
      return;
    }
    if (message.trim().length < 10) {
      setSubmitError("Please write at least 10 characters describing your issue.");
      return;
    }
    setSubmitting(true);
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) {
        throw new Error("Please sign in to submit a support ticket.");
      }
      const res = await fetch(apiUrl("/api/support/tickets"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId, category, subject, message, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not submit ticket.");
      }
      if (data.ticket) {
        setTickets((prev) => [data.ticket, ...prev]);
      }
      setSubmitSuccess("Support ticket created. You can track its status below.");
      setSubject("");
      setMessage("");
      loadTickets();
    } catch (err) {
      setSubmitError(err?.message || "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          Help Center
        </p>
        <h1 className="mt-1 text-3xl font-extrabold text-primary">
          FAQs &amp; Support Tickets
        </h1>
        <p className="mt-1.5 text-sm text-secondary">
          Find instant answers or open an order-linked support ticket.
        </p>
      </header>

      {/* Searchable FAQs */}
      <section className="mb-12 rounded-2xl border border-glass-border bg-card p-6">
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <h2 className="flex items-center gap-2 text-lg font-bold text-primary">
            <HelpCircle className="h-5 w-5 text-accent" />
            Frequently Asked Questions
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Search FAQs..."
              className="w-full rounded-lg border border-glass-border bg-background py-2 pl-9 pr-3 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filteredFaqs.length === 0 ? (
            <p className="text-sm text-secondary">No matching FAQs found.</p>
          ) : (
            filteredFaqs.map((faq) => (
              <details
                key={faq.id}
                className="group rounded-xl border border-glass-border bg-background p-4"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-primary">
                  <span>{faq.question}</span>
                  <span className="rounded bg-elevated px-2 py-0.5 text-[11px] text-secondary">
                    {faq.category}
                  </span>
                </summary>
                <p className="mt-3 border-t border-glass-border pt-3 text-sm leading-6 text-secondary">
                  {faq.answer}
                </p>
              </details>
            ))
          )}
        </div>
      </section>

      {/* Support Tickets */}
      <section className="grid gap-8 lg:grid-cols-12">
        <div className="rounded-2xl border border-glass-border bg-card p-6 lg:col-span-6">
          <h2 className="mb-4 text-lg font-bold text-primary">
            Open a Support Ticket
          </h2>

          {!currentUser ? (
            <div className="rounded-xl border border-glass-border bg-background p-5 text-center">
              <p className="mb-4 text-sm text-secondary">
                Sign in to create and track order support tickets.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal?.("signin")}
                className="cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
              >
                Sign in to continue
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitTicket} className="space-y-4">
              <div className="hidden" aria-hidden="true">
                <label htmlFor="support-website">Website</label>
                <input
                  id="support-website"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                >
                  <option value="Order Issue">Order Issue</option>
                  <option value="Payment / UTR">Payment / UTR</option>
                  <option value="Delivery / Setup">Delivery / Setup</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
                  Order Reference ID (Optional)
                </label>
                <input
                  type="text"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="Paste your order ID if applicable"
                  className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
                  Subject
                </label>
                <input
                  required
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your issue"
                  className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
                  Message
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe the issue clearly..."
                  className="w-full rounded-lg border border-glass-border bg-background p-3 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
                />
              </div>

              {submitError && (
                <p className="flex items-center gap-1.5 text-xs text-danger">
                  <AlertCircle className="h-4 w-4" />
                  {submitError}
                </p>
              )}
              {submitSuccess && (
                <p className="flex items-center gap-1.5 text-xs text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  {submitSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? "Submitting..." : "Submit Ticket"}
              </button>
            </form>
          )}
        </div>

        <div className="rounded-2xl border border-glass-border bg-card p-6 lg:col-span-6">
          <h2 className="mb-4 text-lg font-bold text-primary">Your Tickets</h2>
          {!currentUser ? (
            <p className="text-sm text-secondary">
              Sign in to view your support ticket history.
            </p>
          ) : ticketsLoading ? (
            <div className="space-y-3" aria-busy="true">
              {[1, 2].map((n) => (
                <div key={n} className="h-24 animate-pulse rounded-xl bg-background" />
              ))}
            </div>
          ) : tickets.length === 0 ? (
            <div className="rounded-xl border border-glass-border bg-background p-8 text-center">
              <HelpCircle className="mx-auto mb-2 h-8 w-8 text-accent/60" />
              <p className="text-sm font-semibold text-primary">No support tickets yet</p>
              <p className="mt-1 text-xs text-secondary">
                If you need help with an order or UTR, submit a ticket on the left.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-glass-border bg-background p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-primary">
                      {t.subject}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-elevated px-2 py-0.5 text-[11px] font-semibold uppercase text-accent">
                      <Clock3 className="h-3 w-3" />
                      {t.status}
                    </span>
                  </div>
                  {t.orderId && (
                    <p className="mt-1 font-mono text-xs text-secondary">
                      Order: {t.orderId}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-secondary">{t.message}</p>
                  {t.adminReply && (
                    <div className="mt-3 rounded-lg border border-accent/30 bg-accent/10 p-3 text-xs text-primary">
                      <strong className="text-accent">Support Reply:</strong>{" "}
                      {t.adminReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

export default function SupportPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="h-80 animate-pulse rounded-2xl border border-glass-border bg-card" />
        </div>
      }
    >
      <SupportContent />
    </Suspense>
  );
}
