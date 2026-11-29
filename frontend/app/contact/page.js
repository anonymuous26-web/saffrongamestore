import Link from "next/link";
import { MessageCircle, Clock, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Contact & Support | Nexus Gaming Marketplace",
  description:
    "Get in touch with Nexus Gaming Marketplace for order help, UPI payment verification, or technical support.",
};

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border/50 bg-card/60 p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Support
        </p>
        <h1 className="mb-4 text-3xl font-bold text-primary">
          Contact &amp; Customer Support
        </h1>
        <p className="mb-8 text-sm leading-7 text-secondary">
          Need help with a UPI payment, order verification, or game setup? Reach
          out to our support team directly and share your Order Reference ID.
        </p>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-glass-border/50 bg-background/50 p-6">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
              <MessageCircle className="h-5 w-5" />
            </div>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              WhatsApp Support
            </h2>
            <p className="mb-4 text-sm text-secondary">
              Fastest response for payment verification and delivery queries.
            </p>
            <a
              href="https://wa.me/916206648687?text=Hi%20Nexus%20Gaming%2C%20I%20need%20help%20with%20my%20order."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-emerald-400"
            >
              <MessageCircle className="h-4 w-4" />
              Chat on WhatsApp (+91 62066 48687)
            </a>
          </div>

          <div className="rounded-xl border border-glass-border/50 bg-background/50 p-6">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Clock className="h-5 w-5" />
            </div>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              Support Hours &amp; Order Status
            </h2>
            <p className="mb-4 text-sm text-secondary">
              Support is available daily from 10:00 AM to 10:00 PM IST. You can
              also track your order verification status anytime.
            </p>
            <Link
              href="/orders"
              className="inline-flex items-center gap-2 rounded-xl border border-glass-border bg-card px-4 py-2.5 text-sm font-semibold text-primary transition hover:border-accent/50 hover:text-accent"
            >
              <ShieldCheck className="h-4 w-4 text-accent" />
              Check My Orders
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
