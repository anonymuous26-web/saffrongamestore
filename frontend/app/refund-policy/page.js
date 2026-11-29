import Link from "next/link";

export const metadata = {
  title: "Refund Policy | Nexus Gaming Marketplace",
  description:
    "Refund and replacement policy for digital game account orders at Nexus Gaming Marketplace.",
};

export default function RefundPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border/50 bg-card/60 p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Legal
        </p>
        <h1 className="mb-4 text-3xl font-bold text-primary">Refund Policy</h1>
        <p className="mb-8 text-sm text-secondary">
          Last updated: November 2026
        </p>

        <div className="space-y-6 text-sm leading-7 text-secondary">
          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              1. Digital Goods Policy
            </h2>
            <p>
              Because our products are digital game account credentials, all
              verified and delivered orders are generally final and
              non-refundable once access details have been issued.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              2. When You Are Eligible for a Refund or Replacement
            </h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                The product is out of stock or cannot be delivered within 24
                hours of payment verification.
              </li>
              <li>
                Provided credentials fail to work upon first login and our
                support team cannot provide a working replacement.
              </li>
              <li>
                You accidentally paid twice for the same order reference (verified
                against merchant UPI records).
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              3. Non-Refundable Cases
            </h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Compatibility issues on your PC/hardware (please verify game
                system requirements before purchasing).
              </li>
              <li>
                Account lockouts caused by modifying credentials or violating
                offline-mode instructions.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              4. How to Request a Refund
            </h2>
            <p>
              Contact us within 24 hours of purchase with your Order ID and UTR
              number via our{" "}
              <Link href="/contact" className="text-accent hover:underline">
                Contact page
              </Link>
              . Approved refunds are processed back to your original UPI ID
              within 2–5 business days.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
