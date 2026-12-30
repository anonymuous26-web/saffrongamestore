export const ALLOWED_FESTIVALS = [
  "christmas",
  "new_year",
  "diwali",
  "holi",
  "navratri",
  "durga_puja",
  "makar_sankranti",
  "janmashtami",
  "rama_navami",
  "easter",
];

export const ALLOWED_MODES = ["auto", "preview", "off"];
export const ALLOWED_INTENSITIES = ["subtle", "standard", "static"];

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const FESTIVAL_DEFAULTS = {
  christmas: {
    displayName: "Christmas",
    defaultGreeting: "Merry Christmas from Saffron Game Store.",
    recurring: true,
    accentPrimary: "#39C982",
    accentSecondary: "#D9443F",
  },
  new_year: {
    displayName: "New Year",
    defaultGreeting: "Happy New Year from Saffron Game Store.",
    recurring: true,
    accentPrimary: "#FF6A00",
    accentSecondary: "#F6C445",
  },
  diwali: {
    displayName: "Diwali",
    defaultGreeting: "Happy Diwali from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#F6C445",
    accentSecondary: "#D946EF",
  },
  holi: {
    displayName: "Holi",
    defaultGreeting: "Happy Holi from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#EC4899",
    accentSecondary: "#06B6D4",
  },
  navratri: {
    displayName: "Navratri",
    defaultGreeting: "Happy Navratri from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#F59E0B",
    accentSecondary: "#D946EF",
  },
  durga_puja: {
    displayName: "Durga Puja",
    defaultGreeting: "Shubho Sharadiya from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#DC2626",
    accentSecondary: "#F8FAFC",
  },
  makar_sankranti: {
    displayName: "Makar Sankranti",
    defaultGreeting: "Happy Makar Sankranti & Pongal from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#F59E0B",
    accentSecondary: "#38BDF8",
  },
  janmashtami: {
    displayName: "Janmashtami",
    defaultGreeting: "Happy Krishna Janmashtami from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#38BDF8",
    accentSecondary: "#F6C445",
  },
  rama_navami: {
    displayName: "Rama Navami",
    defaultGreeting: "Happy Rama Navami from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#FF6A00",
    accentSecondary: "#F6C445",
  },
  easter: {
    displayName: "Easter",
    defaultGreeting: "Happy Easter from Saffron Game Store.",
    recurring: false,
    accentPrimary: "#FDE68A",
    accentSecondary: "#39C982",
  },
};

function getTimeZoneOffsetMinutes(date, timeZone = DEFAULT_TIMEZONE) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(date);

    const map = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = Number(p.value);
    }
    const asUtc = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      map.hour === 24 ? 0 : map.hour,
      map.minute,
      map.second
    );
    return Math.round((asUtc - date.getTime()) / 60000);
  } catch {
    // Fallback to IST (+330 mins) if invalid timezone string
    return 330;
  }
}

export function getZonedParts(now = new Date(), timeZone = DEFAULT_TIMEZONE) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const map = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = Number(p.value);
    }
    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour: map.hour === 24 ? 0 : map.hour,
      minute: map.minute,
      second: map.second,
    };
  } catch {
    return {
      year: now.getUTCFullYear(),
      month: now.getUTCMonth() + 1,
      day: now.getUTCDate(),
      hour: now.getUTCHours(),
      minute: now.getUTCMinutes(),
      second: now.getUTCSeconds(),
    };
  }
}

/**
 * Parse an ISO timestamp or local date-time string ("YYYY-MM-DDTHH:mm")
 * in the specified IANA timezone to epoch milliseconds.
 */
export function parseZonedTimestamp(value, timeZone = DEFAULT_TIMEZONE) {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // If explicit offset / Z is already present, parse directly.
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }

  const m = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (!m) {
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4] || 0);
  const minute = Number(m[5] || 0);
  const second = Number(m[6] || 0);

  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  const offsetMins = getTimeZoneOffsetMinutes(utcGuess, timeZone);
  return utcGuess.getTime() - offsetMins * 60000;
}

/**
 * Compute recurring annual window for Christmas (Dec 24 00:00 -> Dec 26 23:59:59)
 * and New Year (Dec 31 00:00 -> Jan 2 23:59:59, crossing calendar years).
 */
export function getRecurringWindowMs(
  festivalType,
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE
) {
  const { year, month } = getZonedParts(now, timeZone);
  const pad = (n) => String(n).padStart(2, "0");

  if (festivalType === "christmas") {
    const startMs = parseZonedTimestamp(`${year}-12-24T00:00:00`, timeZone);
    const endMs = parseZonedTimestamp(`${year}-12-26T23:59:59`, timeZone);
    return { startMs, endMs };
  }

  if (festivalType === "new_year") {
    // If we are in January (days 1-2+), the window started Dec 31 of year - 1.
    const startYear = month === 1 ? year - 1 : year;
    const endYear = startYear + 1;
    const startMs = parseZonedTimestamp(`${startYear}-12-31T00:00:00`, timeZone);
    const endMs = parseZonedTimestamp(`${endYear}-01-02T23:59:59`, timeZone);
    const midnightMs = parseZonedTimestamp(
      `${pad(endYear)}-01-01T00:00:00`,
      timeZone
    );
    return { startMs, endMs, midnightMs };
  }

  return { startMs: null, endMs: null };
}

export function normalizeIntensity(val) {
  if (val === "static") return "static";
  if (val === "standard" || val === "festive" || val === "celebration") {
    return "standard";
  }
  return "subtle";
}

export function normalizeCampaign(raw = {}, idx = 0) {
  const festivalType = ALLOWED_FESTIVALS.includes(raw.festivalType)
    ? raw.festivalType
    : "christmas";
  const defaults = FESTIVAL_DEFAULTS[festivalType];
  const timezone =
    typeof raw.timezone === "string" && raw.timezone.trim()
      ? raw.timezone.trim().slice(0, 60)
      : DEFAULT_TIMEZONE;

  const mode = ALLOWED_MODES.includes(raw.mode)
    ? raw.mode
    : raw.enabled === false
      ? "off"
      : "auto";

  return {
    id: String(raw.id || `${festivalType}-${idx + 1}`).trim().slice(0, 64),
    festivalType,
    displayName: String(raw.displayName || defaults.displayName)
      .trim()
      .slice(0, 60),
    enabled: raw.enabled !== false && mode !== "off",
    mode,
    useRecurringDates: Boolean(
      raw.useRecurringDates && (festivalType === "christmas" || festivalType === "new_year")
    ),
    startAt: String(raw.startAt || "").trim().slice(0, 40),
    endAt: String(raw.endAt || "").trim().slice(0, 40),
    timezone,
    priority: Number.isFinite(Number(raw.priority)) ? Number(raw.priority) : 10,
    intensity: normalizeIntensity(raw.intensity),
    greetingText: String(raw.greetingText || "").trim().slice(0, 140),
    heroDecoration: raw.heroDecoration !== false,
    announcementDecoration: raw.announcementDecoration !== false,
    homepageParticles: raw.homepageParticles !== false,
    showCountdown: festivalType === "new_year" && Boolean(raw.showCountdown),
    collectionHref: String(raw.collectionHref || "").trim().slice(0, 200),
  };
}

export function getCampaignStatus(campaign, now = new Date()) {
  if (!campaign || !campaign.enabled || campaign.mode === "off") {
    return "disabled";
  }
  if (campaign.mode === "preview") {
    return "preview";
  }

  const nowMs = now.getTime();
  const tz = campaign.timezone || DEFAULT_TIMEZONE;

  let startMs = parseZonedTimestamp(campaign.startAt, tz);
  let endMs = parseZonedTimestamp(campaign.endAt, tz);

  if (
    campaign.useRecurringDates &&
    (campaign.festivalType === "christmas" || campaign.festivalType === "new_year")
  ) {
    const rec = getRecurringWindowMs(campaign.festivalType, now, tz);
    startMs = rec.startMs;
    endMs = rec.endMs;
  }

  if (startMs === null || endMs === null) {
    return "disabled";
  }
  if (nowMs < startMs) return "scheduled";
  if (nowMs > endMs) return "expired";
  return "active";
}

export function validateCampaign(campaign) {
  if (!ALLOWED_FESTIVALS.includes(campaign.festivalType)) {
    return `Unsupported festival "${campaign.festivalType}".`;
  }
  const tz = campaign.timezone || DEFAULT_TIMEZONE;
  const usesRecurring =
    campaign.useRecurringDates &&
    (campaign.festivalType === "christmas" || campaign.festivalType === "new_year");

  if (!usesRecurring && campaign.enabled && campaign.mode === "auto") {
    const startMs = parseZonedTimestamp(campaign.startAt, tz);
    const endMs = parseZonedTimestamp(campaign.endAt, tz);
    if (startMs === null || endMs === null) {
      return `${campaign.displayName}: Start and End date/time are required before activating.`;
    }
    if (endMs <= startMs) {
      return `${campaign.displayName}: End date/time must be after Start date/time.`;
    }
  } else if (campaign.startAt && campaign.endAt) {
    const startMs = parseZonedTimestamp(campaign.startAt, tz);
    const endMs = parseZonedTimestamp(campaign.endAt, tz);
    if (startMs !== null && endMs !== null && endMs <= startMs) {
      return `${campaign.displayName}: End date/time must be after Start date/time.`;
    }
  }
  return null;
}

/**
 * Deterministically resolve the winning seasonal campaign for public visitors.
 * Preview campaigns are excluded unless includePreviewForAdmin is true.
 */
export function resolveActiveSeasonalCampaign(
  campaigns = [],
  now = new Date(),
  { includePreviewId = "" } = {}
) {
  const normalized = Array.isArray(campaigns)
    ? campaigns.map((c, idx) => normalizeCampaign(c, idx))
    : [];

  if (includePreviewId) {
    const previewTarget = normalized.find(
      (c) => c.id === includePreviewId && c.mode !== "off"
    );
    if (previewTarget) {
      return { ...previewTarget, resolvedStatus: "preview" };
    }
  }

  const active = normalized.filter((c) => getCampaignStatus(c, now) === "active");
  if (active.length === 0) return null;

  active.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const aStart = parseZonedTimestamp(a.startAt, a.timezone) || 0;
    const bStart = parseZonedTimestamp(b.startAt, b.timezone) || 0;
    if (bStart !== aStart) return bStart - aStart;
    return a.id.localeCompare(b.id);
  });

  const winner = active[0];
  let countdownTargetIso = null;
  if (winner.festivalType === "new_year" && winner.showCountdown) {
    const rec = getRecurringWindowMs("new_year", now, winner.timezone);
    if (rec.midnightMs) {
      countdownTargetIso = new Date(rec.midnightMs).toISOString();
    }
  }

  return {
    ...winner,
    resolvedStatus: "active",
    countdownTargetIso,
  };
}
