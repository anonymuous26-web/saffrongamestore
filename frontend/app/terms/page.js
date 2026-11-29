import Link from "next/link";

export const metadata = {
  title: "Terms of Service | Nexus Gaming Marketplace",
  description:
    "Terms and conditions for purchasing digital game accounts on Nexus Gaming Marketplace.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border/50 bg-card/60 p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Legal
        </p>
        <h1 className="mb-4 text-3xl font-bold text-primary">Terms of Service</h1>
        <p className="mb-8 text-sm text-secondary">
          Last updated: November 2026
        </p>

        <div className="space-y-6 text-sm leading-7 text-secondary">
          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              1. Acceptance of Terms
            </h2>
            <p>
              By accessing or placing an order on Nexus Gaming Marketplace, you
              agree to comply with these Terms of Service and our{" "}
              <Link
                href="/refund-policy"
                className="text-accent hover:underline"
              >
                Refund Policy
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              2. Digital Products &amp; Offline Accounts
            </h2>
            <p>
              Products listed on this marketplace are digital shared offline
              game accounts unless explicitly stated otherwise. Buyers must
              follow the provided offline-mode usage instructions and must not
              attempt to change account passwords, emails, or security
              settings.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              3. Payment Verification
            </h2>
            <p>
              Orders placed via UPI remain in pending status until a store
              administrator verifies the UTR/transaction reference against
              received merchant funds. Submitting fake, duplicate, or altered
              UTR references will result in order rejection and account
              suspension.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              4. Pricing &amp; Availability
            </h2>
            <p>
              All prices are listed in Indian Rupees (INR) and are subject to
              change without prior notice. Final order totals and promo
              discounts are calculated and validated on our server at checkout.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              5. Support
            </h2>
            <p>
              For order assistance or account access help, please visit our{" "}
              <Link href="/contact" className="text-accent hover:underline">
                Contact page
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
