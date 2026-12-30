export const SEASONAL_FESTIVALS = [
  {
    id: "christmas",
    label: "Christmas",
    datesHint: "Dec 24–26 (Recurring)",
    recurring: true,
    defaultGreeting: "Merry Christmas from Saffron Game Store.",
    accent: "#39C982",
    secondary: "#D9443F",
  },
  {
    id: "new_year",
    label: "New Year",
    datesHint: "Dec 31–Jan 2 (Recurring)",
    recurring: true,
    defaultGreeting: "Happy New Year from Saffron Game Store.",
    accent: "#FF6A00",
    secondary: "#F6C445",
  },
  {
    id: "diwali",
    label: "Diwali",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Happy Diwali from Saffron Game Store.",
    accent: "#F6C445",
    secondary: "#D946EF",
  },
  {
    id: "holi",
    label: "Holi",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Happy Holi from Saffron Game Store.",
    accent: "#EC4899",
    secondary: "#06B6D4",
  },
  {
    id: "navratri",
    label: "Navratri",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Happy Navratri from Saffron Game Store.",
    accent: "#F59E0B",
    secondary: "#D946EF",
  },
  {
    id: "durga_puja",
    label: "Durga Puja",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Shubho Sharadiya from Saffron Game Store.",
    accent: "#DC2626",
    secondary: "#F8FAFC",
  },
  {
    id: "makar_sankranti",
    label: "Makar Sankranti",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Happy Makar Sankranti & Pongal from Saffron Game Store.",
    accent: "#F59E0B",
    secondary: "#38BDF8",
  },
  {
    id: "janmashtami",
    label: "Janmashtami",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Happy Krishna Janmashtami from Saffron Game Store.",
    accent: "#38BDF8",
    secondary: "#F6C445",
  },
  {
    id: "rama_navami",
    label: "Rama Navami",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Happy Rama Navami from Saffron Game Store.",
    accent: "#FF6A00",
    secondary: "#F6C445",
  },
  {
    id: "easter",
    label: "Easter",
    datesHint: "Configurable annual dates",
    recurring: false,
    defaultGreeting: "Happy Easter from Saffron Game Store.",
    accent: "#FDE68A",
    accentText: "#0B0B0D",
    secondary: "#39C982",
  },
];

export const SEASONAL_MAP = Object.fromEntries(
  SEASONAL_FESTIVALS.map((f) => [f.id, f])
);

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export function normalizeSeasonalIntensity(value) {
  if (value === "static") return "static";
  if (value === "standard" || value === "festive" || value === "celebration") {
    return "standard";
  }
  return "subtle";
}

export function getVisitorMotionOff() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("saffron_seasonal_motion_off") === "1";
  } catch {
    return false;
  }
}

export function setVisitorMotionOff(off) {
  if (typeof window === "undefined") return;
  try {
    if (off) {
      window.localStorage.setItem("saffron_seasonal_motion_off", "1");
    } else {
      window.localStorage.removeItem("saffron_seasonal_motion_off");
    }
    window.dispatchEvent(new Event("saffron:seasonal-pref"));
  } catch {}
}
