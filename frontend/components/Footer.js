"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gamepad2, MessageCircle, ShieldCheck } from "lucide-react";

export default function Footer() {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="mt-auto border-t border-glass-border/50 bg-card/60 backdrop-blur-md">
      <div className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 sm:col-span-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-lg font-bold text-accent"
            >
              <Gamepad2 className="h-5 w-5" />
              Nexus Gaming Marketplace
            </Link>
            <p className="max-w-md text-sm leading-6 text-secondary">
              Affordable offline game accounts with manual UPI verification and
              fast digital delivery across India.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified UPI Checkout
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
              Store
            </h3>
            <ul className="space-y-2 text-sm text-secondary">
              <li>
                <Link href="/" className="transition hover:text-accent">
                  Browse Games
                </Link>
              </li>
              <li>
                <Link href="/orders" className="transition hover:text-accent">
                  My Orders
                </Link>
              </li>
              <li>
                <Link href="/checkout" className="transition hover:text-accent">
                  Checkout
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition hover:text-accent">
                  Contact Support
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
              Legal &amp; Support
            </h3>
            <ul className="space-y-2 text-sm text-secondary">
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
                <a
                  href="https://wa.me/916206648687"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-300 transition hover:text-emerald-200"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Support
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-glass-border/40 pt-6 text-xs text-secondary/80 sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} Nexus Gaming Marketplace. All
            rights reserved.
          </p>
          <p>Digital Game Accounts &bull; UPI Payments &bull; India</p>
        </div>
      </div>
    </footer>
  );
}
