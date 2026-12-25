import Link from "next/link";

export const metadata = {
  title: "Privacy Policy (DPDP Act 2023) | Nexus Gaming Marketplace",
  description:
    "DPDP Act 2023 compliant privacy policy for Nexus Gaming Marketplace.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border bg-card p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Legal &bull; DPDP Act, 2023
        </p>
        <h1 className="mb-2 text-3xl font-bold text-primary">Privacy Policy</h1>
        <p className="mb-8 text-sm text-secondary">
          Last updated: December 2026 &bull; Compliant with the Digital Personal
          Data Protection (DPDP) Act, 2023 (India)
        </p>

        <div className="space-y-6 text-sm leading-7 text-secondary">
          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              1. Data Fiduciary &amp; Purpose Limitation
            </h2>
            <p>
              <strong>Nexus Gaming Marketplace</strong> acts as the Data
              Fiduciary for personal data collected on this platform. We collect
              only the minimum data strictly necessary: your Google account
              display name, email address, Firebase user ID, order line items,
              and UPI transaction reference (UTR) submitted for payment
              verification.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              2. Age Restriction (18+ Only) &amp; Children&apos;s Data
            </h2>
            <p>
              In compliance with <strong>Section 9 of the DPDP Act, 2023</strong>
              , this marketplace is intended strictly for users aged{" "}
              <strong>18 years and older</strong>. Persons under 18 may not
              register, submit personal data, or place orders without verifiable
              parent/legal guardian consent.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              3. Cookies &amp; Consent Withdrawal
            </h2>
            <p>
              We use strictly necessary <code>HttpOnly</code>,{" "}
              <code>Secure</code>, and <code>SameSite</code> session cookies for
              authentication and optional preference storage for UI theme and
              recently viewed titles. You may modify or withdraw your cookie
              consent at any time using the{" "}
              <strong>Cookie Preferences</strong> link in the website footer.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              4. Your Rights as a Data Principal (DPDP Act Sections 11–14)
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Right to Access:</strong> Request a summary of personal
                data processed and order history associated with your account.
              </li>
              <li>
                <strong>Right to Correction &amp; Erasure:</strong> Request
                correction of inaccurate profile data or erasure of personal
                data no longer required for legal, tax, or fraud-audit
                obligations.
              </li>
              <li>
                <strong>Right to Grievance Redressal:</strong> Escalate any
                privacy or data concern to our designated Grievance Officer.
              </li>
              <li>
                <strong>Right to Nominate:</strong> Nominate another individual
                to exercise your rights in the event of incapacity.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold text-primary">
              5. Data Security &amp; Retention
            </h2>
            <p>
              We never sell or rent your personal data, and we never store UPI
              PINs or banking passwords. Read our full{" "}
              <Link
                href="/data-security"
                className="text-accent hover:underline"
              >
                Data Security
              </Link>{" "}
              page for technical safeguards.
            </p>
          </section>

          <section className="rounded-xl border border-glass-border bg-background p-5">
            <h2 className="mb-2 text-lg font-semibold text-primary">
              6. Grievance Officer &amp; Timings
            </h2>
            <p>
              <strong>Designation:</strong> Grievance Officer, Nexus Gaming
              Marketplace
              <br />
              <strong>Working Hours / Timings:</strong> Monday to Saturday,
              10:00 AM – 7:00 PM IST (closed on public holidays)
              <br />
              <strong>Response SLA:</strong> Acknowledgment within 24 hours;
              final resolution within 15 business days
              <br />
              <strong>Contact Channels:</strong>{" "}
              <Link href="/support" className="text-accent hover:underline">
                Support Ticket Portal
              </Link>{" "}
              or{" "}
              <Link href="/contact" className="text-accent hover:underline">
                Contact Page
              </Link>
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
