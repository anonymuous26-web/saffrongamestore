"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, ShieldCheck } from "lucide-react";
import { openCookiePreferences } from "@/components/ConsentBanner";

const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_MERCHANT_WHATSAPP || "916283289121";
const SECONDARY_WHATSAPP_NUMBER = "917982456285";

export default function Footer() {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="mt-auto border-t border-glass-border bg-header">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 sm:col-span-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-primary"
            >
              <img
                src="/logo-mark.png"
                alt="Saffron Game Store logo"
                className="h-8 w-8 object-contain"
              />
              SAFFRON<span className="text-accent">STORE</span>
            </Link>
            <p className="max-w-md text-sm leading-6 text-secondary">
              Digital PC and console game editions with transparent pricing,
              manual UPI verification, and dedicated customer support.
            </p>
            <div className="inline-flex items-center gap-2 rounded-lg border border-glass-border bg-card px-3 py-1.5 text-xs font-medium text-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              Server-Verified UPI Checkout
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
              Marketplace
            </h3>
            <ul className="space-y-2.5 text-sm text-secondary">
              <li>
                <Link href="/explore" className="transition hover:text-accent">
                  All Games
                </Link>
              </li>
              <li>
                <Link
                  href="/explore?platform=PC"
                  className="transition hover:text-accent"
                >
                  PC Games
                </Link>
              </li>
              <li>
                <Link
                  href="/explore?platform=PlayStation"
                  className="transition hover:text-accent"
                >
                  PlayStation
                </Link>
              </li>
              <li>
                <Link href="/orders" className="transition hover:text-accent">
                  Track Orders
                </Link>
              </li>
              <li>
                <Link href="/support" className="transition hover:text-accent">
                  FAQs &amp; Support Tickets
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
              Legal &amp; Contact
            </h3>
            <ul className="space-y-2.5 text-sm text-secondary">
              <li>
                <Link
                  href="/privacy-policy"
                  className="transition hover:text-accent"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="transition hover:text-accent">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  href="/refund-policy"
                  className="transition hover:text-accent"
                >
                  Refund Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/data-security"
                  className="transition hover:text-accent"
                >
                  Data Security
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition hover:text-accent">
                  Contact &amp; Grievance Officer
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openCookiePreferences}
                  className="cursor-pointer transition hover:text-accent"
                >
                  Cookie Preferences
                </button>
              </li>
              <li>
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-success transition hover:opacity-85"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Support #1
                </a>
              </li>
              <li>
                <a
                  href="mailto:saffrongamestation@gmail.com"
                  className="transition hover:text-accent"
                >
                  saffrongamestation@gmail.com
                </a>
              </li>
              <li>
                <a
                  href={`https://wa.me/${SECONDARY_WHATSAPP_NUMBER}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-success transition hover:opacity-85"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Support #2
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-glass-border pt-6 text-xs text-secondary sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} Nexus Gaming Marketplace. All
            rights reserved. (18+ Only)
          </p>
          <p>
            DPDP Act, 2023 Compliant &bull; Grievance Officer: Mon–Sat, 10 AM –
            7 PM IST
          </p>
        </div>
      </div>
    </footer>
  );
}
