import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Nexus Gaming Marketplace — Digital PC & Console Games";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          backgroundColor: "#0B0B0D",
          color: "#F5F5F5",
          border: "8px solid #171719",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "58px",
              height: "58px",
              borderRadius: "14px",
              backgroundColor: "#FF6A00",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "34px",
              fontWeight: 900,
              color: "#FFFFFF",
            }}
          >
            N
          </div>
          <span style={{ fontSize: "34px", fontWeight: 800, letterSpacing: "2px" }}>
            NEXUS GAMING
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 900,
              lineHeight: 1.1,
              color: "#F5F5F5",
            }}
          >
            Digital PC &amp; Console Games
          </div>
          <div style={{ fontSize: "28px", color: "#A7A7AF" }}>
            Verified UPI Checkout &bull; Transparent INR Pricing &bull; Instant
            Order Tracking
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #303034",
            paddingTop: "24px",
            fontSize: "22px",
            color: "#FF6A00",
            fontWeight: 700,
          }}
        >
          <span>PC &bull; PlayStation &bull; Xbox &bull; Subscriptions</span>
          <span>nexusgaming.in</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
