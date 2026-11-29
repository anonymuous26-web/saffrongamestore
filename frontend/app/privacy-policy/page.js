import Link from "next/link";

export const metadata = {
  title: "Privacy Policy | Nexus Gaming Marketplace",
  description:
    "How Nexus Gaming Marketplace collects, uses, and protects your account and order information.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border/50 bg-card/60 p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Legal
        </p>
        <h1 className="mb-4 text-3xl font-bold text-primary">Privacy Policy</h1>
        <p className="mb-8 text-sm text-secondary">
          Last updated: November 2026
        </p>

        <div className="space-y-6 text-sm leading-7 text-secondary">
          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              1. Information We Collect
            </h2>
            <p>
              When you sign in with Google and place an order on Nexus Gaming
              Marketplace, we collect your name, email address, Firebase user
              ID, order items, and any UPI transaction reference (UTR) you
              submit for payment verification.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              2. How We Use Your Information
            </h2>
            <p>
              We use your information strictly to create and track your orders,
              verify manual UPI payments, deliver purchased digital access
              credentials, and provide customer support via WhatsApp or email.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              3. Data Storage &amp; Security
            </h2>
            <p>
              Authentication is handled securely through Google Firebase
              Authentication. Order records are stored in Google Cloud
              Firestore with server-enforced access rules so only you and
              authorized store administrators can view your orders.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              4. Third-Party Services
            </h2>
            <p>
              We do not sell or rent your personal data. Payments are made
              directly through your chosen UPI application; we do not store your
              UPI PIN, bank credentials, or card numbers.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              5. Contact Us
            </h2>
            <p>
              If you have questions about your data or wish to request deletion
              of your account records, please reach out via our{" "}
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
