import { AuthProvider } from "@/contexts/AuthContext";
import { CartProvider } from "@/contexts/CartContext";
import AnnouncementStrip from "@/components/AnnouncementStrip";
import Navbar from "@/components/Navbar";
import SeasonalBackdrop from "@/components/SeasonalBackdrop";
import PageTransition from "@/components/PageTransition";
import Footer from "@/components/Footer";
import ConsentBanner from "@/components/ConsentBanner";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import FestivalOverlay from "@/components/FestivalOverlay";
import MaintenanceGate from "@/components/MaintenanceGate";
import DebugGuard from "@/components/DebugGuard";
import "./globals.css";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://saffrongamestore.vercel.app";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Saffron Game Store | Digital PC & Console Games",
    template: "%s | Saffron Game Store",
  },
  description:
    "Discover and purchase digital PC and PlayStation game editions in INR with server-verified UPI checkout and dedicated support.",
  keywords: [
    "Saffron Game Store",
    "buy PC games India",
    "PlayStation digital games INR",
    "PS5 games India",
    "UPI game store",
    "digital game keys India",
  ],
  alternates: {
    canonical: "/",
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } }
    : {}),
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/icon.svg",
  },
  openGraph: {
    type: "website",
    siteName: "Saffron Game Store",
    title: "Saffron Game Store | Digital PC & Console Games",
    description:
      "Digital PC & PlayStation game editions in INR with verified UPI checkout.",
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "Saffron Game Store",
    description:
      "Digital PC & PlayStation game editions in INR with verified UPI checkout.",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Saffron Game Store",
    url: SITE_URL,
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_URL}/explore?search={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-background text-primary">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <AuthProvider>
          <CartProvider>
            <MaintenanceGate>
              <AnnouncementStrip />
              <Navbar />
              <SeasonalBackdrop />
              <PageTransition>{children}</PageTransition>
              <Footer />
              <FestivalOverlay />
              <ConsentBanner />
            </MaintenanceGate>
            <AnalyticsTracker />
            <DebugGuard />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
