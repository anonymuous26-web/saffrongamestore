import Link from "next/link";
import { ShieldCheck, Lock, Server, KeyRound, EyeOff } from "lucide-react";

export const metadata = {
  title: "Data Security | Nexus Gaming Marketplace",
  description:
    "How Nexus Gaming Marketplace protects your account, sessions, orders, and personal data.",
};

export default function DataSecurityPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="rounded-2xl border border-glass-border bg-card p-6 sm:p-10">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Trust &amp; Security
        </p>
        <h1 className="mb-4 text-3xl font-bold text-primary">
          Data Security &amp; Infrastructure Protection
        </h1>
        <p className="mb-8 text-sm leading-7 text-secondary">
          Nexus Gaming Marketplace implements defense-in-depth safeguards
          aligned with the Digital Personal Data Protection (DPDP) Act, 2023.
        </p>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="rounded-xl border border-glass-border bg-background p-5">
            <Lock className="mb-3 h-5 w-5 text-accent" />
            <h2 className="mb-1.5 text-base font-bold text-primary">
              HttpOnly &amp; Secure Sessions
            </h2>
            <p className="text-xs leading-6 text-secondary">
              Authentication uses Google Firebase Auth paired with server-issued{" "}
              <code>HttpOnly</code>, <code>Secure</code>, and{" "}
              <code>SameSite</code> session cookies so tokens cannot be read by
              browser scripts.
            </p>
          </div>

          <div className="rounded-xl border border-glass-border bg-background p-5">
            <Server className="mb-3 h-5 w-5 text-accent" />
            <h2 className="mb-1.5 text-base font-bold text-primary">
              Server-Side Verification &amp; Rate Limiting
            </h2>
            <p className="text-xs leading-6 text-secondary">
              All prices, coupons, stock levels, and order totals are calculated
              on the server inside atomic transactions. API rate limiting and
              idempotency keys prevent bots and duplicate charges.
            </p>
          </div>

          <div className="rounded-xl border border-glass-border bg-background p-5">
            <ShieldCheck className="mb-3 h-5 w-5 text-success" />
            <h2 className="mb-1.5 text-base font-bold text-primary">
              Injection &amp; Access Controls
            </h2>
            <p className="text-xs leading-6 text-secondary">
              Input sanitization strips prototype-pollution and NoSQL query
              operators. Least-privilege Firestore security rules ensure users
              can only read their own order records.
            </p>
          </div>

          <div className="rounded-xl border border-glass-border bg-background p-5">
            <EyeOff className="mb-3 h-5 w-5 text-accent" />
            <h2 className="mb-1.5 text-base font-bold text-primary">
              Zero Financial Credential Storage
            </h2>
            <p className="text-xs leading-6 text-secondary">
              Payments happen inside your own UPI app. We never collect, see, or
              store your UPI PIN, bank password, or debit/credit card numbers.
            </p>
          </div>
        </div>

        <div className="mt-8 rounded-xl border border-glass-border bg-background p-5 text-sm leading-7 text-secondary">
          <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-primary">
            <KeyRound className="h-4 w-4 text-accent" />
            Vulnerability &amp; Security Reporting
          </h2>
          <p>
            If you discover a security issue or suspect unauthorized access to
            your account, please contact our Grievance Officer immediately via
            our{" "}
            <Link href="/contact" className="text-accent hover:underline">
              Contact page
            </Link>{" "}
            or open a high-priority ticket on the{" "}
            <Link href="/support" className="text-accent hover:underline">
              Support page
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
