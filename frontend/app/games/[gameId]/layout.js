const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

async function getGameForSeo(gameId) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `${API_URL}/api/games/${encodeURIComponent(gameId)}`,
      { signal: controller.signal, next: { revalidate: 300 } }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.game || data || null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }) {
  const gameId = Array.isArray(params?.gameId)
    ? params.gameId[0]
    : params?.gameId;

  const game = gameId ? await getGameForSeo(gameId) : null;

  if (!game?.title) {
    return {
      title: "Game Details",
      description:
        "View digital game edition details, pricing in INR, and instant UPI checkout on Saffron Game Store.",
      alternates: { canonical: `/games/${encodeURIComponent(gameId || "")}` },
    };
  }

  const platform = game.platform || "PC";
  const priceText =
    typeof game.price === "number" ? `₹${game.price}` : "";
  const description =
    (game.description || "").trim().slice(0, 155) ||
    `Buy ${game.title} (${platform}) digital edition${priceText ? ` for ${priceText}` : ""} on Saffron Game Store with verified UPI checkout.`;

  const images = game.imageUrl
    ? [{ url: game.imageUrl, alt: `${game.title} cover art` }]
    : undefined;

  return {
    title: `${game.title} (${platform})`,
    description,
    alternates: {
      canonical: `/games/${encodeURIComponent(gameId)}`,
    },
    openGraph: {
      title: `${game.title} (${platform}) | Saffron Game Store`,
      description,
      type: "website",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: `${game.title} (${platform})`,
      description,
      images: game.imageUrl ? [game.imageUrl] : undefined,
    },
  };
}

export default function GameDetailLayout({ children }) {
  return children;
}
