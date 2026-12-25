import Link from "next/link";

export const metadata = {
  title: "Refund Policy | Nexus Gaming Marketplace",
  description:
    "Refund, 1-minute cancellation, and replacement policy for Nexus Gaming Marketplace.",
};

export default function RefundPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border bg-card p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Legal
        </p>
        <h1 className="mb-2 text-3xl font-bold text-primary">Refund Policy</h1>
        <p className="mb-8 text-sm text-secondary">
          Last updated: December 2026
        </p>

        <div className="space-y-6 text-sm leading-7 text-secondary">
          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              1. 1-Minute Quick Cancellation (Before Payment)
            </h2>
            <p>
              Unpaid orders can be cancelled immediately on the checkout
              confirmation screen within 1 minute of creation, automatically
              releasing reserved stock.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              2. Digital Goods Policy
            </h2>
            <p>
              Because our products are digital game editions and access
              credentials, verified and delivered orders are generally final once
              delivery details have been issued.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              3. Eligible Refund or Replacement Cases
            </h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                The item is out of stock or cannot be delivered within 24 hours
                of payment verification.
              </li>
              <li>
                Issued credentials fail upon first login and our support team
                cannot provide a working replacement.
              </li>
              <li>
                Duplicate payment was made for the same order reference
                (verified against merchant UPI records).
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              4. Non-Refundable Cases
            </h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Hardware/PC incompatibility (please check system requirements on
                the product page before ordering).
              </li>
              <li>
                Account lockouts caused by modifying credentials or violating
                offline-mode setup instructions.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              5. Refund Timeline &amp; Grievance Escalation
            </h2>
            <p>
              Submit a ticket within 24 hours via{" "}
              <Link href="/support" className="text-accent hover:underline">
                Support &amp; FAQs
              </Link>{" "}
              with your Order ID and UTR. Approved refunds are processed back to
              your original UPI ID within 2–5 business days. For escalations,
              contact our Grievance Officer (Mon–Sat, 10:00 AM – 7:00 PM IST)
              via{" "}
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
