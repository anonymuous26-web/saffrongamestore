"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  Gift,
  Copy,
  Check,
  X,
  Sparkles,
  Flame,
  LoaderCircle,
  Bell,
  Volume2,
  VolumeX,
  Flower2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl, fetchJsonDeduped } from "@/lib/api";
import {
  AnimatedGiftBox,
  DiwaliDiyaRow,
  MatchstickSvg,
} from "@/components/FestivalScenes";

const FESTIVAL_META = {
  christmas: {
    label: "Merry Christmas",
    badge: "Christmas Special",
    wishBanner:
      "Merry Christmas! Enjoy the snowfall and warm holiday wishes from Nexus.",
    defaultGreeting:
      "Merry Christmas! Unwrap your festive gift bag for a special discount.",
  },
  new_year: {
    label: "Happy New Year",
    badge: "New Year Celebration",
    wishBanner:
      "Happy New Year! Celebrate with fireworks, sprinkles & epic gaming deals.",
    defaultGreeting:
      "Happy New Year! Unwrap your festive gift bag for a New Year reward.",
  },
  holi: {
    label: "Happy Holi",
    badge: "Festival of Colors",
    wishBanner:
      "Happy Holi! Click anywhere on the website to burst colorful water balloons.",
    defaultGreeting:
      "Holi Hai! Unwrap your festive gift bag for a colorful discount.",
  },
  diwali: {
    label: "Happy Diwali",
    badge: "Festival of Lights",
    wishBanner:
      "Shubh Deepavali! Light up the diyas & celebrate the Festival of Lights.",
    defaultGreeting:
      "Shubh Deepavali! Unwrap your festive gift bag for a Diwali reward.",
  },
  navratri: {
    label: "Happy Navratri",
    badge: "Festival of Nine Nights",
    wishBanner:
      "Happy Navratri! Celebrate nine nights of devotion and color.",
    defaultGreeting:
      "Happy Navratri! Unwrap your festive gift bag for a festive reward.",
  },
  durga_puja: {
    label: "Shubho Durga Puja",
    badge: "Sharadiya Celebration",
    wishBanner:
      "Shubho Durga Puja! Celebrate Sharadiya with crimson blooms & festive offers.",
    defaultGreeting:
      "Shubho Bijoya! Unwrap your Sharadiya gift bag for a special reward.",
  },
  makar_sankranti: {
    label: "Happy Makar Sankranti",
    badge: "Harvest & Kite Festival",
    wishBanner:
      "Happy Makar Sankranti & Pongal! Soar into fresh gaming deals.",
    defaultGreeting:
      "Happy Makar Sankranti! Unwrap your harvest gift bag for a reward.",
  },
  janmashtami: {
    label: "Happy Janmashtami",
    badge: "Krishna Janmashtami",
    wishBanner:
      "Happy Janmashtami! Bask in midnight starlight & peacock-feather serenity.",
    defaultGreeting:
      "Hare Krishna! Unwrap your Janmashtami gift bag for a festive reward.",
  },
  rama_navami: {
    label: "Happy Rama Navami",
    badge: "Auspicious Celebration",
    wishBanner:
      "Happy Rama Navami! Ring the temple bell and celebrate with warm wishes.",
    defaultGreeting:
      "Jai Shri Ram! Unwrap your festive gift bag for a special reward.",
  },
  easter: {
    label: "Happy Easter",
    badge: "Spring Celebration",
    wishBanner:
      "Happy Easter! Enjoy warm golden candlelight & spring wishes from Saffron.",
    defaultGreeting:
      "Happy Easter! Unwrap your spring gift bag for a special reward.",
  },
};

const INTENSITY_MULTIPLIER = {
  subtle: 0.55,
  festive: 1,
  celebration: 1.5,
};

export default function FestivalOverlay() {
  const pathname = usePathname();
  const { firebaseUser, getIdToken } = useAuth();
  const canvasRef = useRef(null);
  const spawnBurstRef = useRef(null);

  const [effects, setEffects] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [giftOpened, setGiftOpened] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Per-user random gift claim state
  const [claimedGift, setClaimedGift] = useState(null);
  const [claimingGift, setClaimingGift] = useState(false);
  const [claimError, setClaimError] = useState("");

  // Diwali manual per-diya lighting state
  const [litDiyas, setLitDiyas] = useState([false, false, false, false, false]);
  const [diyaPromptOpen, setDiyaPromptOpen] = useState(false);
  const [lightingAnim, setLightingAnim] = useState(false);
  const allDiyasLit = litDiyas.every(Boolean);

  // Interactive temple bell chime & muted state (Rama Navami)
  const audioCtxRef = useRef(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const [bellSwinging, setBellSwinging] = useState(false);

  const isAdmin = pathname?.startsWith("/admin");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    setReducedMotion(Boolean(mq?.matches));
    const onChange = (e) => setReducedMotion(e.matches);
    mq?.addEventListener?.("change", onChange);
    return () => mq?.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    if (isAdmin) return;
    let mounted = true;
    fetchJsonDeduped("/api/storefront", 15_000).then((data) => {
      if (!mounted) return;
      const fe = data?.festivalEffects;
      if (fe && fe.theme && fe.theme !== "none" && FESTIVAL_META[fe.theme]) {
        setEffects(fe);
        try {
          if (sessionStorage.getItem(`nexus_festival_hide_${fe.theme}`) === "1") {
            setDismissed(true);
          }
          if (fe.theme === "diwali") {
            const savedList = sessionStorage.getItem("nexus_diwali_lit_list");
            if (savedList) {
              const parsed = JSON.parse(savedList);
              if (Array.isArray(parsed) && parsed.length === 5) {
                setLitDiyas(parsed.map(Boolean));
                if (!parsed.every(Boolean)) {
                  setDiyaPromptOpen(true);
                }
              }
            } else {
              setDiyaPromptOpen(true);
            }
          }
        } catch {}
      } else {
        setEffects(null);
      }
    });
    return () => {
      mounted = false;
    };
  }, [isAdmin, pathname]);

  const handleLightSingleDiya = useCallback((idx, rect) => {
    setLitDiyas((prev) => {
      if (prev[idx]) return prev;
      const next = prev.map((v, i) => (i === idx ? true : v));
      try {
        sessionStorage.setItem("nexus_diwali_lit_list", JSON.stringify(next));
      } catch {}
      return next;
    });
    if (typeof window !== "undefined" && spawnBurstRef.current && rect) {
      spawnBurstRef.current(
        rect.left + rect.width / 2,
        rect.top + 14,
        ["#ffd700", "#ff6a00", "#ff9e00", "#fff3b0"]
      );
    }
  }, []);

  const handleLightAllDiyas = useCallback(() => {
    if (allDiyasLit) return;
    setLightingAnim(true);
    setTimeout(() => {
      const next = [true, true, true, true, true];
      setLitDiyas(next);
      setLightingAnim(false);
      setDiyaPromptOpen(false);
      try {
        sessionStorage.setItem("nexus_diwali_lit_list", JSON.stringify(next));
      } catch {}
      if (typeof window !== "undefined" && spawnBurstRef.current) {
        spawnBurstRef.current(window.innerWidth * 0.5, window.innerHeight * 0.35, [
          "#ffd700",
          "#ff6a00",
          "#ff9e00",
          "#fff3b0",
        ]);
      }
    }, 550);
  }, [allDiyasLit]);

  useEffect(() => {
    if (
      isAdmin ||
      dismissed ||
      reducedMotion ||
      !effects?.theme ||
      !FESTIVAL_META[effects.theme]
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const theme = effects.theme;
    const mult = INTENSITY_MULTIPLIER[effects.intensity] || 1;
    const isMobile = window.innerWidth < 640;
    const baseCount = isMobile ? 38 : 70;
    const count = Math.round(baseCount * mult);

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const holiColors = [
      "#ff2e93",
      "#ffd600",
      "#00e5ff",
      "#76ff03",
      "#ff6a00",
      "#b388ff",
    ];
    const fireworkColors = [
      "#ff6a00",
      "#ffd700",
      "#ff3d71",
      "#00e5ff",
      "#39c982",
      "#ffffff",
    ];
    const diwaliColors = ["#ffd700", "#ff6a00", "#ff9e00", "#fff3b0", "#ff3d71"];
    const durgaColors = ["#e11d48", "#fffdf7", "#f6c445", "#fb7185"];
    const sankrantiColors = ["#ff6a00", "#f6c445", "#38bdf8", "#ef4444"];
    const janmashtamiColors = ["#10b981", "#3b82f6", "#f6c445", "#6ee7b7"];
    const ramaColors = ["#ff7a1a", "#f6c445", "#fff1d6", "#ff9e00"];
    const easterColors = ["#f3d573", "#a78bfa", "#fffbeb", "#fde68a"];
    const navratriColors = ["#ff6a00", "#f6c445", "#ec4899", "#fbbf24"];

    const particles = [];
    const bursts = [];
    const rings = [];

    // Christmas: Snowfall particles only
    if (theme === "christmas") {
      for (let i = 0; i < count; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1.5 + Math.random() * 3.5,
          vy: 0.7 + Math.random() * 1.6,
          vx: (Math.random() - 0.5) * 0.6,
          alpha: 0.45 + Math.random() * 0.5,
        });
      }
    }

    // New Year: Sprinkles evenly drifting across the entire screen
    if (theme === "new_year") {
      for (let i = 0; i < Math.round(count * 0.85); i += 1) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          w: 4 + Math.random() * 5,
          h: 2 + Math.random() * 3,
          vy: 0.8 + Math.random() * 1.4,
          vx: (Math.random() - 0.5) * 0.8,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.08,
          color: fireworkColors[i % fireworkColors.length],
          alpha: 0.8,
        });
      }
    }

    // Durga Puja: Crimson & shiuli petals drifting gently
    if (theme === "durga_puja") {
      const petalCount = Math.max(12, Math.round(count * 0.55));
      for (let i = 0; i < petalCount; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          rx: 4 + Math.random() * 4,
          ry: 2.2 + Math.random() * 2.5,
          vy: 0.55 + Math.random() * 0.9,
          vx: (Math.random() - 0.5) * 0.7,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.04,
          color: durgaColors[i % durgaColors.length],
          alpha: 0.55 + Math.random() * 0.3,
        });
      }
    }

    // Makar Sankranti: Minimal diamond kites soaring near outer sky edges
    if (theme === "makar_sankranti") {
      const kiteCount = isMobile ? 5 : 9;
      for (let i = 0; i < kiteCount; i += 1) {
        const leftLane = i % 2 === 0;
        const x = leftLane
          ? width * (0.04 + Math.random() * 0.18)
          : width * (0.78 + Math.random() * 0.18);
        particles.push({
          x,
          y: height * (0.14 + Math.random() * 0.65),
          size: 10 + Math.random() * 7,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -0.25 - Math.random() * 0.35,
          sway: Math.random() * Math.PI * 2,
          color: sankrantiColors[i % sankrantiColors.length],
          alpha: 0.7,
        });
      }
    }

    // Janmashtami / Rama Navami / Easter / Navratri: Atmospheric rising/pulsing motes
    if (
      theme === "janmashtami" ||
      theme === "rama_navami" ||
      theme === "easter" ||
      theme === "navratri"
    ) {
      const palette =
        theme === "janmashtami"
          ? janmashtamiColors
          : theme === "rama_navami"
            ? ramaColors
            : theme === "easter"
              ? easterColors
              : navratriColors;
      const moteCount = Math.max(14, Math.round(count * 0.5));
      for (let i = 0; i < moteCount; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1.8 + Math.random() * 2.8,
          vy: -(0.35 + Math.random() * 0.7),
          vx: (Math.random() - 0.5) * 0.4,
          phase: Math.random() * Math.PI * 2,
          color: palette[i % palette.length],
          alpha: 0.4 + Math.random() * 0.45,
        });
      }
    }

    const spawnFirework = (x, y, palette) => {
      const color = palette[Math.floor(Math.random() * palette.length)];
      const sparkCount = isMobile ? 22 : 34;
      for (let i = 0; i < sparkCount; i += 1) {
        const angle =
          (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.16;
        const speed = 1.6 + Math.random() * 3.6;
        bursts.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          decay: 0.015 + Math.random() * 0.015,
          color,
          r: 1.8 + Math.random() * 1.8,
        });
      }
    };

    spawnBurstRef.current = spawnFirework;

    // Holi: Burst a water balloon + gulal splash ONLY when user clicks on the page
    const spawnBalloonBurst = (x, y) => {
      const color = holiColors[Math.floor(Math.random() * holiColors.length)];
      rings.push({ x, y, r: 8, maxR: 58, color, alpha: 0.95 });
      const dropCount = isMobile ? 26 : 42;
      for (let i = 0; i < dropCount; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.8 + Math.random() * 5.2;
        bursts.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.8,
          life: 1,
          decay: 0.016 + Math.random() * 0.014,
          color: i % 3 === 0 ? color : holiColors[Math.floor(Math.random() * holiColors.length)],
          r: 2.5 + Math.random() * 4.2,
        });
      }
    };

    const handleGlobalClick = (e) => {
      if (theme !== "holi") return;
      spawnBalloonBurst(e.clientX, e.clientY);
    };

    if (theme === "holi") {
      window.addEventListener("click", handleGlobalClick);
    }

    let frameId = 0;
    let tick = 0;

    const render = () => {
      frameId = window.requestAnimationFrame(render);
      if (document.hidden) return;

      tick += 1;
      ctx.clearRect(0, 0, width, height);

      if (theme === "christmas") {
        ctx.fillStyle = "#ffffff";
        for (const p of particles) {
          p.y += p.vy;
          p.x += p.vx + Math.sin(tick * 0.02 + p.r) * 0.3;
          if (p.y > height + 8) {
            p.y = -8;
            p.x = Math.random() * width;
          }
          if (p.x > width + 8) p.x = -8;
          if (p.x < -8) p.x = width + 8;

          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (theme === "new_year") {
        // Sprinkles drifting evenly everywhere
        for (const p of particles) {
          p.y += p.vy;
          p.x += p.vx;
          p.rot += p.vrot;
          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
        // Evenly distributed firecracker bursts across the whole screen (not from bottom)
        const burstInterval = Math.max(20, Math.round(48 / mult));
        if (tick % burstInterval === 0) {
          spawnFirework(
            width * (0.08 + Math.random() * 0.84),
            height * (0.08 + Math.random() * 0.78),
            fireworkColors
          );
        }
      } else if (theme === "diwali") {
        // Evenly distributed Diwali firecracker bursts across upper & mid sky
        const burstInterval = Math.max(24, Math.round(54 / mult));
        if (tick % burstInterval === 0) {
          spawnFirework(
            width * (0.1 + Math.random() * 0.8),
            height * (0.1 + Math.random() * 0.55),
            diwaliColors
          );
        }
      } else if (theme === "durga_puja") {
        for (const p of particles) {
          p.y += p.vy;
          p.x += p.vx + Math.sin(tick * 0.025 + p.rot) * 0.45;
          p.rot += p.vrot;
          if (p.y > height + 14) {
            p.y = -12;
            p.x = Math.random() * width;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (theme === "makar_sankranti") {
        for (const p of particles) {
          p.sway += 0.025;
          p.x += p.vx + Math.sin(p.sway) * 0.45;
          p.y += p.vy;
          if (p.y < -36) {
            p.y = height + 32;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.sin(p.sway) * 0.14);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.78, 0);
          ctx.lineTo(0, p.size);
          ctx.lineTo(-p.size * 0.78, 0);
          ctx.closePath();
          ctx.fill();
          // Minimal kite tail
          ctx.strokeStyle = "rgba(255,255,255,0.35)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, p.size);
          ctx.quadraticCurveTo(
            Math.sin(p.sway * 2) * 8,
            p.size + 12,
            Math.cos(p.sway) * 6,
            p.size + 24
          );
          ctx.stroke();
          ctx.restore();
        }
      } else if (
        theme === "janmashtami" ||
        theme === "rama_navami" ||
        theme === "easter" ||
        theme === "navratri"
      ) {
        for (const p of particles) {
          p.y += p.vy;
          p.x += p.vx + Math.sin(tick * 0.02 + p.phase) * 0.28;
          if (p.y < -12) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          const pulse = 0.6 + 0.4 * Math.sin(tick * 0.05 + p.phase);
          ctx.globalAlpha = p.alpha * pulse;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Render expanding balloon pop rings (Holi)
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.r += 2.6;
        ring.alpha -= 0.045;
        if (ring.alpha <= 0 || ring.r >= ring.maxR) {
          rings.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, ring.alpha);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Render firework & balloon splash sparks
      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        const b = bursts[i];
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.06;
        b.vx *= 0.985;
        b.life -= b.decay;
        if (b.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, b.life);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    frameId = window.requestAnimationFrame(render);
    return () => {
      spawnBurstRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      if (theme === "holi") {
        window.removeEventListener("click", handleGlobalClick);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [effects, dismissed, isAdmin, reducedMotion]);

  if (isAdmin || dismissed || !effects?.theme || !FESTIVAL_META[effects.theme]) {
    return null;
  }

  const meta = FESTIVAL_META[effects.theme];

  const giftMode =
    effects.giftMode ||
    (effects.giftEnabled && effects.giftCouponCode ? "admin_coupon" : "none");

  const hasGift =
    (giftMode === "admin_coupon" && Boolean(effects.giftCouponCode?.trim())) ||
    giftMode === "random_gift";

  const activeCouponCode =
    giftMode === "random_gift"
      ? claimedGift?.code || ""
      : effects.giftCouponCode || "";

  function getOrCreateVisitorId() {
    try {
      let id = localStorage.getItem("nexus_visitor_id");
      if (!id || id.length < 8) {
        id = `nx_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
        localStorage.setItem("nexus_visitor_id", id);
      }
      return id;
    } catch {
      return `nx_${Date.now().toString(36)}`;
    }
  }

  function handleDismiss() {
    setDismissed(true);
    setGiftModalOpen(false);
    setDiyaPromptOpen(false);
    try {
      sessionStorage.setItem(`nexus_festival_hide_${effects.theme}`, "1");
    } catch {}
  }

  async function handleOpenGift() {
    setGiftModalOpen(true);
    setGiftOpened(false);
    setClaimError("");

    if (giftMode !== "random_gift" || claimedGift?.code) {
      return;
    }

    const cacheKey = `nexus_random_gift_${effects.theme}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.code) {
          setClaimedGift(parsed);
          return;
        }
      }
    } catch {}

    setClaimingGift(true);
    try {
      const token = getIdToken
        ? await getIdToken().catch(() => null)
        : await firebaseUser?.getIdToken?.().catch(() => null);
      const res = await fetch(apiUrl("/api/storefront/claim-festival-gift"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ visitorId: getOrCreateVisitorId() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.code) {
        throw new Error(data.error || "Could not unlock your mystery gift.");
      }
      setClaimedGift(data);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(data));
      } catch {}
    } catch (err) {
      setClaimError(err?.message || "Could not unlock your mystery gift.");
    } finally {
      setClaimingGift(false);
    }
  }

  function handleCopyCoupon() {
    if (!activeCouponCode) return;
    navigator.clipboard?.writeText(activeCouponCode).catch(() => {});
    setCopied(true);
    // Play the Shopping Bag Gift Opening SVG animation when user copies the code
    setGiftOpened(true);
    setTimeout(() => setCopied(false), 2200);
  }

  function handleRingTempleBell() {
    setBellSwinging(true);
    setTimeout(() => setBellSwinging(false), 700);
    if (!reducedMotion) {
      spawnBurstRef.current?.(96, window.innerHeight - 64, [
        "#FF7A1A",
        "#F6C445",
        "#FFF1D6",
      ]);
    }
    if (soundMuted || typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const freqs = [528, 792, 1056];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.08 / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.45);
      });
    } catch {}
  }

  function handleOfferPushpanjali() {
    if (typeof window === "undefined" || reducedMotion) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const palette = ["#e11d48", "#fffdf7", "#f6c445", "#fb7185"];
    spawnBurstRef.current?.(w * 0.25, h * 0.28, palette);
    spawnBurstRef.current?.(w * 0.5, h * 0.22, palette);
    spawnBurstRef.current?.(w * 0.75, h * 0.28, palette);
  }

  return (
    <>
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40"
        />
      )}

      {/* Diwali Manual Interactive Diyas Row */}
      {effects.theme === "diwali" && (
        <DiwaliDiyaRow litDiyas={litDiyas} onLightDiya={handleLightSingleDiya} />
      )}

      {/* Rama Navami Interactive Temple Bell Control */}
      {effects.theme === "rama_navami" && (
        <div className="pointer-events-none fixed bottom-4 left-4 z-40 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRingTempleBell}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-amber-500/45 bg-card/90 px-3.5 py-2 text-xs font-bold text-primary shadow-xl backdrop-blur transition hover:border-accent"
          >
            <Bell
              className={`h-4 w-4 text-accent transition-transform ${
                bellSwinging ? "rotate-12 scale-110" : ""
              }`}
            />
            <span>Ring Temple Bell</span>
          </button>
          <button
            type="button"
            onClick={() => setSoundMuted((prev) => !prev)}
            aria-label={soundMuted ? "Unmute chime" : "Mute chime"}
            className="pointer-events-auto inline-flex cursor-pointer items-center justify-center rounded-full border border-glass-border bg-card/90 p-2 text-secondary shadow-xl backdrop-blur transition hover:text-primary"
          >
            {soundMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-accent" />
            )}
          </button>
        </div>
      )}

      {/* Durga Puja Interactive Pushpanjali Blossom Trigger */}
      {effects.theme === "durga_puja" && (
        <div className="pointer-events-none fixed bottom-4 left-4 z-40">
          <button
            type="button"
            onClick={handleOfferPushpanjali}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-rose-500/45 bg-card/90 px-3.5 py-2 text-xs font-bold text-primary shadow-xl backdrop-blur transition hover:border-rose-400"
          >
            <Flower2 className="h-4 w-4 text-rose-400" />
            <span>Offer Pushpanjali</span>
          </button>
        </div>
      )}

      {/* Diwali Matchstick Prompt when website turns on */}
      {effects.theme === "diwali" && diyaPromptOpen && !allDiyasLit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Light Diwali Diyas"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-sm rounded-2xl border border-amber-500/40 bg-card p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setDiyaPromptOpen(false)}
              aria-label="Skip lighting diyas"
              className="absolute right-4 top-4 cursor-pointer rounded-lg p-1 text-secondary transition hover:bg-elevated hover:text-primary"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-400">
              <Flame className="h-3.5 w-3.5" />
              Shubh Deepavali
            </div>

            <MatchstickSvg lighting={lightingAnim} />

            <h2 className="mt-3 text-lg font-extrabold text-primary">
              Light Up the Diyas!
            </h2>
            <p className="mt-1.5 text-xs text-secondary">
              Click each diya along the bottom to light it manually — or light them all together.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setDiyaPromptOpen(false)}
                className="cursor-pointer rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
              >
                Light Manually
              </button>
              <button
                type="button"
                onClick={handleLightAllDiyas}
                disabled={lightingAnim}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-hover disabled:opacity-60"
              >
                <Flame className="h-4 w-4" />
                {lightingAnim ? "Lighting..." : "Light All"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Gift Button (ONLY when giftMode is admin_coupon or random_gift) */}
      <div className="pointer-events-none fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
        {hasGift && (
          <button
            type="button"
            onClick={handleOpenGift}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-amber-400/70 bg-card/95 px-4 py-2 text-xs font-bold text-primary shadow-xl backdrop-blur transition hover:scale-105 hover:border-accent"
            style={
              !reducedMotion
                ? { animation: "nexusGiftWiggle 2.8s ease-in-out infinite" }
                : undefined
            }
          >
            <Gift className="h-4 w-4 text-accent" />
            <span>
              {effects.giftLabel ||
                (giftMode === "random_gift"
                  ? "Open Your Mystery Gift"
                  : `${meta.label} Gift`)}
            </span>
          </button>
        )}

        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-glass-border bg-card/90 px-3 py-1.5 text-[11px] font-semibold text-secondary shadow-lg backdrop-blur">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span className="text-primary">{meta.label}</span>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Hide festival effects"
            title="Hide festival effects"
            className="cursor-pointer rounded-full p-0.5 text-secondary transition hover:bg-elevated hover:text-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Same Shopping-Bag Gift Opening SVG Modal across all 4 festivals */}
      {giftModalOpen && hasGift && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${meta.label} Gift`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-glass-border bg-card p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setGiftModalOpen(false)}
              aria-label="Close gift popup"
              className="absolute right-4 top-4 cursor-pointer rounded-lg p-1 text-secondary transition hover:bg-elevated hover:text-primary"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-accent">
              <Gift className="h-3.5 w-3.5" />
              {meta.badge}
            </div>

            <div className="my-1">
              <AnimatedGiftBox open={giftOpened} />
            </div>

            <h2 className="text-xl font-extrabold text-primary">
              {giftMode === "random_gift" && claimedGift?.discountPercent
                ? `${claimedGift.discountPercent}% OFF Mystery Gift!`
                : effects.giftLabel || `${meta.label} Special Gift`}
            </h2>
            <p className="mt-2 text-sm text-secondary">
              {effects.greetingText || meta.defaultGreeting}
            </p>

            {claimingGift ? (
              <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-glass-border bg-background py-4 text-xs font-semibold text-secondary">
                <LoaderCircle className="h-4 w-4 animate-spin text-accent" />
                Generating your personal gift code...
              </div>
            ) : claimError ? (
              <p className="mt-4 text-xs text-danger">{claimError}</p>
            ) : (
              <>
                <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-dashed border-accent/60 bg-background px-4 py-3 text-left">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      {giftOpened ? "Gift Unwrapped!" : "Copy Code to Unwrap Gift"}
                    </p>
                    <p className="font-mono text-lg font-extrabold text-primary">
                      {activeCouponCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCoupon}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                {giftMode === "random_gift" &&
                  Array.isArray(claimedGift?.eligibleGames) &&
                  claimedGift.eligibleGames.length > 0 && (
                    <div className="mt-4 rounded-xl border border-glass-border bg-background p-3 text-left">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                        Valid Only On These Games:
                      </p>
                      <ul className="space-y-1">
                        {claimedGift.eligibleGames.map((g) => (
                          <li key={g.id}>
                            <Link
                              href={`/games/${encodeURIComponent(g.id)}`}
                              onClick={() => setGiftModalOpen(false)}
                              className="text-xs font-semibold text-accent hover:underline"
                            >
                              {g.title} →
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </>
            )}

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setGiftModalOpen(false)}
                className="cursor-pointer rounded-lg border border-glass-border px-4 py-2 text-xs font-semibold text-secondary transition hover:text-primary"
              >
                Close
              </button>
              <Link
                href="/explore"
                onClick={() => setGiftModalOpen(false)}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
              >
                Browse Games
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
