/**
 * Tatkal Booking Logic, Timezone Calculations, and Surcharges for Indian Railways
 * All railway timings operate strictly under Indian Standard Time (IST: UTC+5:30).
 */

export type ClassCategory = "AC" | "NON_AC";

export type TatkalClassCode =
  "1A" | "2A" | "3A" | "3E" | "CC" | "EC" | "SL" | "2S";

export interface TatkalWindowResult {
  /** The date the train departs from its originating station (YYYY-MM-DD) */
  originDepartureDateStr: string;
  /** The date Tatkal booking opens (YYYY-MM-DD), 1 day prior to origin departure */
  tatkalBookingDateStr: string;
  /** Exact ISO timestamp of Tatkal window opening in IST */
  tatkalOpeningTimeIST: string;
  /** Display formatted string e.g. "10:00:00 AM IST" */
  tatkalOpeningTimeFormatted: string;
  /** Category selected */
  category: ClassCategory;
  /** Master List Freeze Window start (e.g. "09:50 AM IST") */
  masterListFreezeStart: string;
  /** Master List Freeze Window end (e.g. "10:10 AM IST") */
  masterListFreezeEnd: string;
  /** Recommended login time to avoid IRCTC session timeout (e.g. "09:58 AM IST") */
  recommendedLoginTime: string;
  /** Booking status relative to current IST time */
  status: "UPCOMING" | "LIVE_TODAY" | "ACTIVE_NOW" | "PAST";
  /** Milliseconds until opening from current time (negative if past) */
  msUntilOpening: number;
}

export interface TatkalSurchargeInfo {
  classCode: TatkalClassCode;
  className: string;
  category: ClassCategory;
  minCharge: number;
  maxCharge: number;
  ratePercentage: number;
  calculatedSurcharge: number;
}

export interface TatkalChecklistItem {
  id: string;
  title: string;
  description: string;
  timing: string;
  priority: "CRITICAL" | "RECOMMENDED" | "TIP";
}

/**
 * Returns current date/time in Indian Standard Time (UTC+5:30)
 */
export function getISTNow(): Date {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcMs + 5.5 * 3600000);
}

/**
 * Format a Date object into YYYY-MM-DD in IST
 */
export function formatYmdIST(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Format a Date object into a readable date string e.g. "Mon, 15 Sep 2026"
 */
export function formatReadableDateIST(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Calculates the exact Tatkal booking schedule for a given journey date and class.
 *
 * Rules:
 * - Tatkal opens 1 day before the train departs from its ORIGINATING station.
 * - AC Classes (2A, 3A, 3E, CC, EC) open at 10:00:00 AM IST.
 * - Non-AC Classes (Sleeper, 2S) open at 11:00:00 AM IST.
 * - 1AC (First AC) does NOT have Tatkal quota under Indian Railways rules.
 *
 * @param journeyDateStr Boarding date at passenger's station (YYYY-MM-DD)
 * @param category "AC" or "NON_AC"
 * @param originOffsetDays Days before boarding date that the train starts from origin (0 for same-day start, 1 for yesterday, 2 for 2 days ago)
 */
export function calculateTatkalWindow(
  journeyDateStr: string,
  category: ClassCategory,
  originOffsetDays: number = 0,
): TatkalWindowResult {
  const [jYear, jMonth, jDay] = journeyDateStr.split("-").map(Number);

  // Calculate Origin Departure Date: journeyDate - originOffsetDays
  const originDate = new Date(
    Date.UTC(jYear, jMonth - 1, jDay - originOffsetDays, 12, 0, 0),
  );
  const originDepartureDateStr = originDate.toISOString().slice(0, 10);

  // Tatkal opens 1 day before Origin Departure Date
  const tatkalDate = new Date(
    Date.UTC(
      originDate.getUTCFullYear(),
      originDate.getUTCMonth(),
      originDate.getUTCDate() - 1,
      12,
      0,
      0,
    ),
  );
  const tatkalBookingDateStr = tatkalDate.toISOString().slice(0, 10);

  const openHour = category === "AC" ? 10 : 11;
  const openMinute = 0;
  const openSecond = 0;

  // Exact target opening timestamp in UTC (which corresponds to 10:00 or 11:00 AM IST)
  // IST is UTC+5:30 -> 10:00 IST is 04:30 UTC, 11:00 IST is 05:30 UTC
  const [tY, tM, tD] = tatkalBookingDateStr.split("-").map(Number);
  const targetUtcMs = Date.UTC(
    tY,
    tM - 1,
    tD,
    openHour - 5,
    openMinute - 30,
    openSecond,
  );

  const now = new Date();
  const currentUtcMs = now.getTime();
  const msUntilOpening = targetUtcMs - currentUtcMs;

  const istNow = getISTNow();
  const todayYmdIST = formatYmdIST(istNow);

  let status: TatkalWindowResult["status"] = "UPCOMING";
  if (tatkalBookingDateStr === todayYmdIST) {
    if (msUntilOpening > 0) {
      status = "LIVE_TODAY";
    } else if (msUntilOpening >= -3600000) {
      // Active in the first 1 hour
      status = "ACTIVE_NOW";
    } else {
      status = "PAST";
    }
  } else if (tatkalBookingDateStr < todayYmdIST) {
    status = "PAST";
  } else {
    status = "UPCOMING";
  }

  const isAc = category === "AC";

  return {
    originDepartureDateStr,
    tatkalBookingDateStr,
    tatkalOpeningTimeIST: new Date(targetUtcMs).toISOString(),
    tatkalOpeningTimeFormatted: isAc ? "10:00:00 AM IST" : "11:00:00 AM IST",
    category,
    masterListFreezeStart: isAc ? "09:50 AM IST" : "10:50 AM IST",
    masterListFreezeEnd: isAc ? "10:10 AM IST" : "11:10 AM IST",
    recommendedLoginTime: isAc ? "09:58 AM IST" : "10:58 AM IST",
    status,
    msUntilOpening,
  };
}

/**
 * Tatkal Surcharge Tariffs for 2026 (Ministry of Railways / IRCTC)
 */
export const TATKAL_TARIFF_TABLE: Record<
  TatkalClassCode,
  {
    name: string;
    category: ClassCategory;
    ratePct: number;
    min: number;
    max: number;
  }
> = {
  SL: {
    name: "Sleeper Class (SL)",
    category: "NON_AC",
    ratePct: 10,
    min: 100,
    max: 200,
  },
  "2S": {
    name: "Second Sitting (2S)",
    category: "NON_AC",
    ratePct: 10,
    min: 15,
    max: 15,
  },
  "3A": {
    name: "AC 3 Tier (3A)",
    category: "AC",
    ratePct: 30,
    min: 300,
    max: 400,
  },
  "3E": {
    name: "AC 3 Economy (3E)",
    category: "AC",
    ratePct: 30,
    min: 300,
    max: 400,
  },
  CC: {
    name: "AC Chair Car (CC)",
    category: "AC",
    ratePct: 30,
    min: 125,
    max: 225,
  },
  "2A": {
    name: "AC 2 Tier (2A)",
    category: "AC",
    ratePct: 30,
    min: 400,
    max: 500,
  },
  EC: {
    name: "Executive Class (EC)",
    category: "AC",
    ratePct: 30,
    min: 400,
    max: 500,
  },
  "1A": {
    name: "First AC (1A) - No Tatkal",
    category: "AC",
    ratePct: 0,
    min: 0,
    max: 0,
  },
};

/**
 * Calculates exact Tatkal surcharge for a given class and optional base fare.
 */
export function getTatkalSurcharge(
  classCode: TatkalClassCode,
  baseFare: number = 0,
): TatkalSurchargeInfo {
  const tariff = TATKAL_TARIFF_TABLE[classCode] ?? TATKAL_TARIFF_TABLE.SL;

  let calculated = tariff.min;
  if (baseFare > 0 && tariff.ratePct > 0) {
    const rawSurcharge = Math.round((baseFare * tariff.ratePct) / 100);
    calculated = Math.min(Math.max(rawSurcharge, tariff.min), tariff.max);
  }

  return {
    classCode,
    className: tariff.name,
    category: tariff.category,
    minCharge: tariff.min,
    maxCharge: tariff.max,
    ratePercentage: tariff.ratePct,
    calculatedSurcharge: calculated,
  };
}

/**
 * Checklist items for maximum Tatkal booking speed
 */
export function getTatkalChecklist(): TatkalChecklistItem[] {
  return [
    {
      id: "master_list",
      title: "Pre-Save Passenger Master List",
      description:
        "Add all passenger names, ages, gender, and berth preferences in your IRCTC profile before 09:45 AM (AC) or 10:45 AM (Non-AC). IRCTC freezes Master List additions 10 minutes before the window opens.",
      timing: "15 mins before opening",
      priority: "CRITICAL",
    },
    {
      id: "aadhaar_otp",
      title: "Verify Aadhaar on IRCTC Account",
      description:
        "Linking your Aadhaar increases your monthly booking quota from 12 to 24 tickets and bypasses additional verification roadblocks during high-traffic Tatkal hours.",
      timing: "1 day before booking",
      priority: "RECOMMENDED",
    },
    {
      id: "login_timing",
      title: "Login Exactly 2 Minutes Prior",
      description:
        "Log in to IRCTC website or Rail Connect app at 09:58 AM (AC) or 10:58 AM (Non-AC). Logging in earlier risks session timeout; logging in later hits heavy server congestion.",
      timing: "2 mins before opening",
      priority: "CRITICAL",
    },
    {
      id: "fast_payment",
      title: "Use UPI Dynamic QR or IRCTC iMudra Wallet",
      description:
        "UPI QR Code (scanned from mobile) or IRCTC e-Wallet/iMudra bypasses bank SMS OTP latency, saving 15–30 crucial seconds at checkout.",
      timing: "During checkout",
      priority: "CRITICAL",
    },
    {
      id: "berth_checkbox",
      title: "Careful with 'Book Only If Confirmed Berths Allocated'",
      description:
        "Selecting this checkbox prevents booking waitlisted tickets if seats run out mid-transaction, but your money will be deducted and refunded within 3–5 working days.",
      timing: "On passenger details page",
      priority: "TIP",
    },
  ];
}

export interface TatkalFaqItem {
  question: string;
  answer: string;
}

export function getTatkalFaqs(): TatkalFaqItem[] {
  return [
    {
      question: "What time does Tatkal booking open?",
      answer:
        "Tatkal opens at 10:00 AM IST for AC classes (2A, 3A, 3E, CC, EC) and at 11:00 AM IST for Non-AC classes (Sleeper, 2S), one day before the train departs from its originating station.",
    },
    {
      question: "How is the Tatkal date calculated for multi-day trains?",
      answer:
        "Tatkal opens one day before the train leaves its originating station, not your boarding station. If a train leaves Kanyakumari on Monday and you board on Tuesday, Tatkal opens on Sunday at 10:00 AM or 11:00 AM IST.",
    },
    {
      question: "Is Tatkal available in 1st AC (1A)?",
      answer:
        "No. 1st AC (1A) and Executive Anubhuti coaches do not have a Tatkal quota. Tatkal is available for 2A, 3A, 3E, CC, EC, Sleeper, and 2S.",
    },
    {
      question: "Do I get a refund if I cancel a confirmed Tatkal ticket?",
      answer:
        "Confirmed Tatkal tickets normally have zero refund on cancellation. You get a full refund if the train is cancelled, delayed by more than 3 hours, or you are not accommodated in the booked class.",
    },
    {
      question: "How many Tatkal tickets can I book per day?",
      answer:
        "One user ID can book up to 2 Tatkal tickets per day between 08:00 AM and 12:00 PM. During the opening hour, at most 2 Tatkal PNRs can be generated from a single IP address.",
    },
    {
      question: "What should I do if Tatkal sells out?",
      answer:
        "Try Finding Smart Seats on LastBerth for confirmed contiguous segments on the same train, or check Chart Vacancy after chart preparation for current-availability berths.",
    },
    {
      question: "What is the difference between Tatkal and Premium Tatkal?",
      answer:
        "Regular Tatkal has fixed surcharges (roughly ₹100–₹500 by class). Premium Tatkal uses dynamic pricing that rises as seats sell out, is online-only, and also has zero refund on cancellation.",
    },
    {
      question: "When does IRCTC freeze the Master List?",
      answer:
        "You cannot add or edit Master List passengers from 09:50–10:10 AM IST for AC Tatkal and 10:50–11:10 AM IST for Non-AC. Save your list at least 15 minutes before opening.",
    },
  ];
}
