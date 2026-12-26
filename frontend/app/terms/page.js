import Link from "next/link";

export const metadata = {
  title: "Terms of Service | Saffron Game Store",
  description:
    "Terms, 18+ eligibility, DPDP consent, and UPI verification rules for Saffron Game Store.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border bg-card p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Legal
        </p>
        <h1 className="mb-2 text-3xl font-bold text-primary">
          Terms of Service
        </h1>
        <p className="mb-8 text-sm text-secondary">
          Last updated: December 2026
        </p>

        <div className="space-y-6 text-sm leading-7 text-secondary">
          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              1. 18+ Age Eligibility &amp; Acceptance
            </h2>
            <p>
              By accessing Saffron Game Store or placing an order, you
              confirm that you are at least <strong>18 years old</strong> (or
              have verifiable parent/guardian consent) and agree to these Terms,
              our{" "}
              <Link
                href="/privacy-policy"
                className="text-accent hover:underline"
              >
                Privacy Policy (DPDP Act, 2023)
              </Link>
              , and our{" "}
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
              2. Digital Products &amp; Usage Terms
            </h2>
            <p>
              Products listed are digital PC and console game editions/access
              configured per each product&apos;s delivery terms. Buyers must
              follow the provided setup instructions and must not alter account
              passwords, emails, or security settings on shared offline
              editions.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              3. Server-Verified Pricing &amp; Manual UPI Verification
            </h2>
            <p>
              All prices are in Indian Rupees (INR). Discounts, stock, and totals
              are verified on our server using idempotency protection to prevent
              duplicate orders. Submitting a UTR reference does not mark an
              order paid; orders remain pending until an administrator verifies
              receipt against merchant UPI records.{" "}
              <strong>
                Order approval generally takes 1–24 hours after you have paid
                for the game you want.
              </strong>{" "}
              Submitting fake or altered UTRs results in immediate rejection and
              account suspension.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              4. Governing Law &amp; Jurisdiction
            </h2>
            <p>
              These Terms are governed by the laws of India, including the
              Information Technology Act, 2000 and the Digital Personal Data
              Protection Act, 2023.
            </p>
          </section>

          <section className="rounded-xl border border-glass-border bg-background p-5">
            <h2 className="mb-2 text-lg font-semibold text-primary">
              5. Grievance Officer &amp; Support Timings
            </h2>
            <p>
              <strong>Grievance Officer:</strong> Saffron Game Store
              <br />
              <strong>Timings:</strong> Monday – Saturday, 10:00 AM – 7:00 PM
              IST (excluding public holidays)
              <br />
              <strong>Escalation:</strong>{" "}
              <Link href="/support" className="text-accent hover:underline">
                Open a Support Ticket
              </Link>{" "}
              or visit{" "}
              <Link href="/contact" className="text-accent hover:underline">
                Contact Us
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
