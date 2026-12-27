import Link from "next/link";
import { MessageCircle, Clock, ShieldCheck, Scale, Mail } from "lucide-react";

export const metadata = {
  title: "Contact & Grievance Officer | Saffron Game Store",
  description:
    "Contact Saffron Game Store support or reach our DPDP Act Grievance Officer.",
};

const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_MERCHANT_WHATSAPP || "916283289121";
const SECONDARY_WHATSAPP_NUMBER = "917982456285";

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border bg-card p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Support &amp; Compliance
        </p>
        <h1 className="mb-4 text-3xl font-bold text-primary">
          Contact &amp; Grievance Officer
        </h1>
        <p className="mb-8 text-sm leading-7 text-secondary">
          Need help with UPI payment verification, game setup, or a DPDP Act
          2023 data request? Use the official channels below.
        </p>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-glass-border bg-background p-6">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-success/15 text-success">
              <MessageCircle className="h-5 w-5" />
            </div>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              WhatsApp Support
            </h2>
            <p className="mb-4 text-sm text-secondary">
              Fastest response for payment verification and order setup help.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  "Hi Saffron Game Store, I need help with my order."
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-success px-4 py-2.5 text-sm font-bold text-black transition hover:opacity-90"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp #1 (+{WHATSAPP_NUMBER})
              </a>
              <a
                href={`https://wa.me/${SECONDARY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  "Hi Saffron Game Store, I need help with my order."
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-success/40 bg-success/15 px-4 py-2.5 text-sm font-bold text-success transition hover:bg-success/25"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp #2 (+{SECONDARY_WHATSAPP_NUMBER})
              </a>
            </div>
            <div className="mt-4 border-t border-glass-border pt-3">
              <a
                href="mailto:saffrongamestation@gmail.com"
                className="inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"
              >
                <Mail className="h-4 w-4" />
                saffrongamestation@gmail.com
              </a>
            </div>
          </div>

          <div className="rounded-xl border border-glass-border bg-background p-6">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Clock className="h-5 w-5" />
            </div>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              Support Hours &amp; Tickets
            </h2>
            <p className="mb-4 text-sm text-secondary">
              Support operates <strong>Monday – Saturday, 10:00 AM – 7:00 PM IST</strong>.
              Track orders or open a ticket anytime.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/support"
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
              >
                Open Ticket
              </Link>
              <Link
                href="/orders"
                className="inline-flex items-center gap-2 rounded-xl border border-glass-border bg-card px-4 py-2.5 text-sm font-semibold text-primary transition hover:border-accent"
              >
                <ShieldCheck className="h-4 w-4 text-accent" />
                My Orders
              </Link>
            </div>
          </div>
        </div>

        {/* Grievance Officer Section (DPDP Act 2023) */}
        <section className="mt-8 rounded-xl border border-glass-border bg-background p-6">
          <div className="mb-3 flex items-center gap-2.5">
            <Scale className="h-5 w-5 text-accent" />
            <h2 className="text-lg font-bold text-primary">
              Grievance Officer (DPDP Act, 2023 &amp; IT Rules)
            </h2>
          </div>
          <div className="grid gap-4 text-sm text-secondary sm:grid-cols-2">
            <div>
              <p>
                <strong className="text-primary">Designation:</strong> Grievance
                Officer, Saffron Game Store
              </p>
              <p className="mt-1">
                <strong className="text-primary">Office Timings:</strong> Monday
                to Saturday, 10:00 AM – 7:00 PM IST (closed on public holidays)
              </p>
            </div>
            <div>
              <p>
                <strong className="text-primary">Acknowledgment SLA:</strong>{" "}
                Within 24 hours
              </p>
              <p className="mt-1">
                <strong className="text-primary">Resolution SLA:</strong> Within
                15 business days of receiving the complaint
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
