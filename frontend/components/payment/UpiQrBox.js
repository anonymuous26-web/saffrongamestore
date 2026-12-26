"use client";

import { useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Download, ExternalLink, CheckCircle2 } from "lucide-react";

const DEFAULT_UPI_ID = process.env.NEXT_PUBLIC_UPI_ID || "9821153844@omni";
const DEFAULT_MERCHANT =
  process.env.NEXT_PUBLIC_MERCHANT_NAME || "Amay Pratap Singh";

export function buildUpiLink({
  upiId = DEFAULT_UPI_ID,
  merchantName = DEFAULT_MERCHANT,
  amount,
  transactionReference,
}) {
  const cleanUpi = String(upiId || "").trim();
  if (!cleanUpi) return "";

  const numAmount = Number(amount);
  const params = new URLSearchParams({
    pa: cleanUpi,
    pn: merchantName,
    cu: "INR",
  });

  if (Number.isFinite(numAmount) && numAmount > 0) {
    params.set("am", numAmount.toFixed(2));
  }

  if (transactionReference) {
    params.set("tr", String(transactionReference));
    params.set("tn", `Saffron Game Store order ${transactionReference}`);
  } else {
    params.set("tn", "Saffron Game Store order");
  }

  return `upi://pay?${params.toString()}`;
}

export default function UpiQrBox({
  upiId = DEFAULT_UPI_ID,
  upiLink: providedLink = "",
  merchantName = DEFAULT_MERCHANT,
  amount = 0,
  orderRef = "",
  size = 200,
  showOpenApp = true,
  compact = false,
}) {
  const qrWrapperRef = useRef(null);
  const [downloaded, setDownloaded] = useState(false);

  const effectiveUpiId = String(upiId || DEFAULT_UPI_ID).trim();

  const resolvedLink = useMemo(() => {
    if (providedLink) return providedLink;
    return buildUpiLink({
      upiId: effectiveUpiId,
      merchantName,
      amount,
      transactionReference: orderRef,
    });
  }, [providedLink, effectiveUpiId, merchantName, amount, orderRef]);

  function handleDownloadQr() {
    const svg = qrWrapperRef.current?.querySelector("svg");
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([svgData], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      const cardWidth = 440;
      const cardHeight = 560;
      const canvas = document.createElement("canvas");
      canvas.width = cardWidth;
      canvas.height = cardHeight;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }

      // White card background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cardWidth, cardHeight);

      // Subtle top accent bar
      ctx.fillStyle = "#FF6A00";
      ctx.fillRect(0, 0, cardWidth, 10);

      // Merchant title
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(merchantName, cardWidth / 2, 52);

      // Amount text
      const formattedAmount =
        Number.isFinite(Number(amount)) && Number(amount) > 0
          ? `Pay ₹${Number(amount).toFixed(2)}`
          : "Scan & Pay via UPI";
      ctx.fillStyle = "#FF6A00";
      ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
      ctx.fillText(formattedAmount, cardWidth / 2, 84);

      // Draw QR code centered
      const qrDrawSize = 300;
      const qrX = (cardWidth - qrDrawSize) / 2;
      const qrY = 108;
      ctx.drawImage(img, qrX, qrY, qrDrawSize, qrDrawSize);

      // UPI ID & Order Reference footer
      ctx.fillStyle = "#334155";
      ctx.font = "15px system-ui, -apple-system, sans-serif";
      if (effectiveUpiId) {
        ctx.fillText(`UPI ID: ${effectiveUpiId}`, cardWidth / 2, 446);
      }
      if (orderRef) {
        ctx.fillStyle = "#475569";
        ctx.font = "13px monospace";
        ctx.fillText(`Ref: ${orderRef}`, cardWidth / 2, 476);
      }
      ctx.fillStyle = "#64748b";
      ctx.font = "12px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "Scan with GPay, PhonePe, Paytm, or any UPI app",
        cardWidth / 2,
        516
      );

      URL.revokeObjectURL(url);

      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      const safeRef = String(orderRef || "payment")
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 24);
      link.href = pngUrl;
      link.download = `saffron-upi-qr-${safeRef || "order"}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2500);
    };

    img.src = url;
  }

  if (!resolvedLink) {
    return (
      <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-center text-xs text-amber-200">
        UPI payment QR is not configured yet. Please contact the store on
        WhatsApp for payment details.
      </div>
    );
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <div
        ref={qrWrapperRef}
        className="mx-auto flex w-fit items-center justify-center rounded-2xl bg-white p-4 shadow-sm"
      >
        <QRCodeSVG
          value={resolvedLink}
          size={size}
          level="H"
          includeMargin
          bgColor="#ffffff"
          fgColor="#090b12"
          title={`UPI payment QR${orderRef ? ` for order ${orderRef}` : ""}`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={handleDownloadQr}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-glass-border/60 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          {downloaded ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              QR Downloaded
            </>
          ) : (
            <>
              <Download className="h-4 w-4 text-accent" />
              Download QR
            </>
          )}
        </button>

        {showOpenApp && (
          <a
            href={resolvedLink}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-bold text-white transition hover:bg-accent-hover"
          >
            Open UPI app
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
