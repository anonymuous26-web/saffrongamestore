"use client";

/**
 * Red Christmas/Festival Shopping Bag Gift SVG (matching the user's IconScout
 * Christmas Shopping Bag palette: crimson bag, gold handles, pastel/green/blue
 * gift boxes & golden stars popping out when opened). Used uniformly across all
 * 4 festivals whenever a coupon is assigned.
 */
export function AnimatedGiftBox({ open }) {
  return (
    <svg
      width="128"
      height="128"
      viewBox="0 0 220 220"
      fill="none"
      className="mx-auto drop-shadow-[0_12px_24px_rgba(217,68,63,0.35)]"
      style={
        !open
          ? { animation: "nexusGiftWiggle 2.6s ease-in-out infinite" }
          : undefined
      }
    >
      <defs>
        <linearGradient id="nxBagGrad" x1="40" y1="70" x2="180" y2="205" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EC6A60" />
          <stop offset="50%" stopColor="#D9443F" />
          <stop offset="100%" stopColor="#A92F2F" />
        </linearGradient>
        <linearGradient id="nxGoldGrad" x1="70" y1="20" x2="150" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE08A" />
          <stop offset="55%" stopColor="#F6C445" />
          <stop offset="100%" stopColor="#D9A12C" />
        </linearGradient>
      </defs>

      {/* Subtle shadow */}
      <ellipse cx="110" cy="202" rx="64" ry="8" fill="rgba(0,0,0,0.3)" />

      {/* Popping Gift Boxes & Stars when opened */}
      {open && (
        <g>
          {/* Golden glow */}
          <ellipse cx="110" cy="78" rx="68" ry="38" fill="rgba(255,215,102,0.28)" />

          {/* Left Blue Gift Box */}
          <g transform="translate(52, 42) rotate(-14)">
            <rect x="0" y="0" width="34" height="32" rx="5" fill="#6C8FC4" stroke="#2A4270" strokeWidth="2.5" />
            <rect x="14" y="0" width="6" height="32" fill="#FFF4E3" />
            <path d="M17 0 C10 -9, 3 -4, 11 0 Z M17 0 C24 -9, 31 -4, 23 0 Z" stroke="#FFF4E3" strokeWidth="2.5" fill="none" />
          </g>

          {/* Center Green Gift Box */}
          <g transform="translate(92, 26)">
            <rect x="0" y="0" width="36" height="38" rx="5" fill="#4AA873" stroke="#1E6B44" strokeWidth="2.5" />
            <rect x="15" y="0" width="6" height="38" fill="#F6C445" />
            <path d="M18 0 C11 -10, 4 -4, 12 0 Z M18 0 C25 -10, 32 -4, 24 0 Z" stroke="#F6C445" strokeWidth="2.5" fill="none" />
          </g>

          {/* Right Pink Gift Box */}
          <g transform="translate(136, 46) rotate(14)">
            <rect x="0" y="0" width="34" height="28" rx="5" fill="#F7A8B8" stroke="#D9627E" strokeWidth="2.5" />
            <rect x="14" y="0" width="6" height="28" fill="#FFF4E3" />
            <path d="M17 0 C10 -9, 3 -4, 11 0 Z M17 0 C24 -9, 31 -4, 23 0 Z" stroke="#FFF4E3" strokeWidth="2.5" fill="none" />
          </g>

          {/* Sparkle Stars */}
          <polygon points="36,78 40,86 48,88 40,91 36,99 32,91 24,88 32,86" fill="#F6C445" />
          <polygon points="184,74 188,82 196,84 188,87 184,95 180,87 172,84 180,82" fill="#F6C445" />
          <circle cx="62" cy="24" r="4" fill="#FFE08A" />
          <circle cx="158" cy="22" r="4.5" fill="#7FB6DE" />
        </g>
      )}

      {/* Back Handle */}
      <path
        d="M78 82 C77 56, 90 42, 110 42 C130 42, 143 56, 142 82"
        stroke="url(#nxGoldGrad)"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />

      {/* Bag Top Opening */}
      <ellipse cx="110" cy="84" rx="58" ry="12" fill="#832028" stroke="#A92F2F" strokeWidth="2" />

      {/* Main Red Bag Body */}
      <path
        d="M52 86 C52 82, 56 80, 60 80 L160 80 C164 80, 168 82, 168 86 L178 178 C179 188, 172 196, 162 196 L58 196 C48 196, 41 188, 42 178 Z"
        fill="url(#nxBagGrad)"
        stroke="#832028"
        strokeWidth="3"
      />

      {/* Bag Fold Line & Polka Dots */}
      <line x1="56" y1="98" x2="164" y2="98" stroke="#A92F2F" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="72" cy="126" r="3" fill="#FFF4E3" opacity="0.75" />
      <circle cx="148" cy="120" r="3" fill="#FFF4E3" opacity="0.75" />
      <circle cx="66" cy="166" r="3" fill="#FFF4E3" opacity="0.75" />
      <circle cx="154" cy="162" r="3" fill="#FFF4E3" opacity="0.75" />
      <circle cx="110" cy="176" r="3" fill="#FFF4E3" opacity="0.75" />

      {/* Gold Seal Badge on Bag */}
      <circle cx="110" cy="140" r="22" fill="url(#nxGoldGrad)" stroke="#A8761B" strokeWidth="2.5" />
      <polygon
        points="110,124 114,134 125,135 117,142 119,153 110,147 101,153 103,142 95,135 106,134"
        fill="#FFF4E3"
      />

      {/* Front Handle */}
      <path
        d="M78 88 C77 62, 90 48, 110 48 C130 48, 143 62, 142 88"
        stroke="url(#nxGoldGrad)"
        strokeWidth="7.5"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="78" cy="90" r="4.5" fill="#FFF4E3" />
      <circle cx="142" cy="90" r="4.5" fill="#FFF4E3" />
    </svg>
  );
}

/**
 * Interactive Diwali Diyas & Lamps row along the bottom of the screen.
 * Starts unlit if the user hasn't lit them yet, and glows brightly once lit
 * with the matchstick action.
 */
export function DiwaliDiyaRow({ lit = false, litDiyas = null, onLight, onLightDiya }) {
  const diyaPositions = [0, 1, 2, 3, 4];

  return (
    <div
      aria-label="Diwali Diyas"
      className="pointer-events-none fixed bottom-2 left-1/2 z-40 flex -translate-x-1/2 items-end gap-4 sm:gap-8"
    >
      {diyaPositions.map((idx) => {
        const isLit = Array.isArray(litDiyas) ? Boolean(litDiyas[idx]) : Boolean(lit);
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              if (onLightDiya) {
                const rect = e.currentTarget.getBoundingClientRect();
                onLightDiya(idx, rect);
              } else if (onLight) {
                onLight();
              }
            }}
            aria-label={`Diya ${idx + 1} ${isLit ? "lit" : "unlit — click to light manually"}`}
            title={isLit ? "Diya lit for Diwali!" : "Click to light this diya manually"}
            className={`pointer-events-auto group flex flex-col items-center transition-transform duration-300 ${
              !isLit ? "cursor-pointer hover:scale-110" : "cursor-default"
            } ${idx === 1 || idx === 3 ? "hidden sm:flex" : "flex"}`}
          >
            <svg width="56" height="52" viewBox="0 0 56 52" fill="none">
              {isLit && (
                <>
                  <ellipse cx="28" cy="18" rx="14" ry="15" fill="rgba(251,191,36,0.34)" />
                  <path
                    d="M28 4 Q35 14 28 24 Q21 14 28 4 Z"
                    fill="#FDE047"
                    style={{
                      transformOrigin: "28px 23px",
                      animation: "nexusFlame 1.1s ease-in-out infinite",
                    }}
                  />
                  <path d="M28 10 Q31 15 28 21 Q25 15 28 10 Z" fill="#FF6A00" />
                </>
              )}
              {!isLit && (
                <line x1="28" y1="20" x2="28" y2="27" stroke="#71717A" strokeWidth="2" strokeLinecap="round" />
              )}
              <path
                d="M7 27 Q28 45 49 27 L42 40 Q28 47 14 40 Z"
                fill={isLit ? "#B45309" : "#52525B"}
                stroke={isLit ? "#FBBF24" : "#A1A1AA"}
                strokeWidth="1.6"
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Animated Matchstick SVG shown inside the Diwali prompt.
 */
export function MatchstickSvg({ lighting }) {
  return (
    <svg
      width="84"
      height="54"
      viewBox="0 0 84 54"
      fill="none"
      className="mx-auto"
      style={
        lighting
          ? { animation: "nexusGiftWiggle 0.9s ease-in-out infinite" }
          : undefined
      }
    >
      {/* Flame */}
      <ellipse cx="20" cy="18" rx="12" ry="12" fill="rgba(251,191,36,0.35)" />
      <path
        d="M20 5 Q27 14 20 24 Q13 14 20 5 Z"
        fill="#FDE047"
        style={{
          transformOrigin: "20px 23px",
          animation: "nexusFlame 0.9s ease-in-out infinite",
        }}
      />
      <path d="M20 11 Q23 16 20 22 Q17 16 20 11 Z" fill="#FF6A00" />
      {/* Match head & wooden stick */}
      <line x1="22" y1="25" x2="76" y2="46" stroke="#D97706" strokeWidth="5.5" strokeLinecap="round" />
      <ellipse cx="21" cy="24" rx="5" ry="4" transform="rotate(22 21 24)" fill="#DC2626" />
    </svg>
  );
}
