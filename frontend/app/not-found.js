import Link from "next/link";
import { Compass, Gamepad2, Home } from "lucide-react";

export const metadata = {
  title: "Page Not Found (404)",
  description: "The page you requested could not be found on Nexus Gaming Marketplace.",
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl items-center justify-center px-4 py-16 text-center">
      <section className="w-full rounded-2xl border border-glass-border bg-card p-8 sm:p-12">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <Gamepad2 className="h-7 w-7" />
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
          Error 404
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-primary sm:text-4xl">
          Page Not Found
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-secondary">
          The page or game link you followed does not exist or may have been
          moved.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover"
          >
            <Home className="h-4 w-4" />
            Back to Home
          </Link>
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 rounded-lg border border-glass-border bg-background px-5 py-2.5 text-sm font-semibold text-primary transition hover:border-accent"
          >
            <Compass className="h-4 w-4 text-accent" />
            Explore Games
          </Link>
        </div>
      </section>
    </main>
  );
}
