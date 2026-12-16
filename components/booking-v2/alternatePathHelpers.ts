/**
 * Pure helpers shared by the alternate-paths renderer and `app/(main)/page.tsx`.
 *
 * Extracted from page.tsx so `AlternatePathContent`/`SearchPnrPanel` and the
 * homepage can both use them without duplicating declarations.
 */

import moment from "moment";
import type { AlternateLeg } from "./alternatePathsTypes";

export { MONITOR_CONTACT_STORAGE_KEY } from "@/lib/contact";
export const LEG_ALERT_STORAGE_PREFIX = "lastBerth_leg_alert_";
export const IST_UTC_OFFSET_MINUTES = 330;

export function legAlertKey(
  trainNumber: string,
  from: string,
  to: string,
  date: string,
): string {
  const raw = `${trainNumber.trim()}|${from.trim().toUpperCase()}|${to.trim().toUpperCase()}|${date.trim().slice(0, 10)}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
  }
  return `${LEG_ALERT_STORAGE_PREFIX}${Math.abs(hash).toString(36)}`;
}

export function isLegAlertSet(
  trainNumber: string,
  from: string,
  to: string,
  date: string,
): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(legAlertKey(trainNumber, from, to, date)) ===
      "1"
    );
  } catch {
    return false;
  }
}

export function markLegAlertSet(
  trainNumber: string,
  from: string,
  to: string,
  date: string,
): void {
  try {
    window.localStorage.setItem(legAlertKey(trainNumber, from, to, date), "1");
  } catch {
    /* ignore */
  }
}

export function parseChartDateTimeIst(
  ymd: string,
  time: string,
  addDays: number,
): moment.Moment | null {
  const datePart = ymd.trim().slice(0, 10);
  const match = time.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart) || !match) return null;
  const chartMoment = moment
    .parseZone(`${datePart}T${match[1].padStart(2, "0")}:${match[2]}:00+05:30`)
    .add(addDays, "days");
  return chartMoment.isValid() ? chartMoment : null;
}

export function chartMomentHasPassedIst(chartMoment: moment.Moment): boolean {
  return Date.now() > chartMoment.valueOf();
}

export function formatChartMomentIst(chartMoment: moment.Moment): string {
  return chartMoment
    .clone()
    .utcOffset(IST_UTC_OFFSET_MINUTES)
    .format("ddd, MMM DD [at] h:mm A");
}

/** Convert 24h "HH:MM" to 12h "h:mm A" using moment. Returns original if parsing fails. */
export function formatTimeAmPm(time: string | null | undefined): string | null {
  if (!time?.trim()) return null;
  const m = moment(time.trim(), "HH:mm", true);
  return m.isValid() ? m.format("h:mm A") : time.trim();
}

/** Formats a date string (YYYY-MM-DD or ISO) to human-readable "D MMM YYYY". */
export function formatLegDate(
  dateStr?: string | null,
  fallbackDate?: string,
): string {
  const d = dateStr || fallbackDate;
  if (!d) return "";
  const m = moment(d, [
    "YYYY-MM-DD",
    "YYYY-MM-DDTHH:mm:ss.SSSZ",
    moment.ISO_8601,
  ]);
  return m.isValid() ? m.format("D MMM YYYY") : d;
}

export function formatDurationMinutes(mins: number | undefined): string {
  if (mins == null || Number.isNaN(mins)) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function hhMmToMinutes(time: string): number | null {
  const match = time.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function padHhMm(time: string): string | null {
  const match = time.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

/**
 * Minutes between an arriving leg's arrival and the next departing leg's
 * departure (connection layover). Uses boarding dates when present; otherwise
 * assumes same calendar day with midnight wrap.
 */
export function connectionLayoverMinutes(
  arriving: Pick<
    AlternateLeg,
    "arrivalTime" | "departureTime" | "boardingDate"
  >,
  departing: Pick<AlternateLeg, "departureTime" | "boardingDate">,
): number | null {
  const arrivalTime = arriving.arrivalTime?.trim();
  const departureTime = departing.departureTime?.trim();
  if (!arrivalTime || !departureTime) return null;

  const arrivalPad = padHhMm(arrivalTime);
  const departurePad = padHhMm(departureTime);
  if (!arrivalPad || !departurePad) return null;

  const arrivalBoard = arriving.boardingDate?.trim().slice(0, 10);
  const departureBoard = departing.boardingDate?.trim().slice(0, 10);
  const hasDates =
    Boolean(arrivalBoard && /^\d{4}-\d{2}-\d{2}$/.test(arrivalBoard)) &&
    Boolean(departureBoard && /^\d{4}-\d{2}-\d{2}$/.test(departureBoard));

  if (hasDates && arrivalBoard && departureBoard) {
    let arrivalDate = arrivalBoard;
    const legDep = arriving.departureTime
      ? hhMmToMinutes(arriving.departureTime)
      : null;
    const legArr = hhMmToMinutes(arrivalTime);
    if (legDep != null && legArr != null && legArr < legDep) {
      arrivalDate = moment
        .parseZone(`${arrivalBoard}T12:00:00+05:30`)
        .add(1, "day")
        .format("YYYY-MM-DD");
    }
    const start = moment.parseZone(
      `${arrivalDate}T${arrivalPad}:00+05:30`,
    );
    const end = moment.parseZone(
      `${departureBoard}T${departurePad}:00+05:30`,
    );
    if (!start.isValid() || !end.isValid()) return null;
    const mins = end.diff(start, "minutes");
    return mins >= 0 ? mins : null;
  }

  const arrMins = hhMmToMinutes(arrivalTime);
  const depMins = hhMmToMinutes(departureTime);
  if (arrMins == null || depMins == null) return null;
  let mins = depMins - arrMins;
  if (mins < 0) mins += 24 * 60;
  return mins;
}

export function getStationDisplayName(
  code: string,
  map?: Record<string, string>,
): string {
  if (!code) return code;
  const name = map?.[code.trim().toUpperCase()];
  if (name) return `${name} (${code})`;
  return code;
}

export function collapsedAlternatePathTimingSummary(legs: AlternateLeg[]): {
  timePart: string | null;
  durationLabel: string | null;
} | null {
  if (legs.length === 0) return null;
  const dep = formatTimeAmPm(legs[0]?.departureTime);
  const arr = formatTimeAmPm(legs[legs.length - 1]?.arrivalTime);
  const allDur = legs.every(
    (l) =>
      l.durationMinutes != null && !Number.isNaN(l.durationMinutes as number),
  );
  const totalMins = allDur
    ? legs.reduce((s, l) => s + (l.durationMinutes as number), 0)
    : null;
  let timePart: string | null = null;
  if (dep && arr) timePart = `${dep} → ${arr}`;
  else if (dep) timePart = `Dep ${dep}`;
  else if (arr) timePart = `Arr ${arr}`;
  const durationLabel =
    totalMins != null ? formatDurationMinutes(totalMins) : null;
  if (!timePart && !durationLabel) return null;
  return { timePart, durationLabel };
}

export function formatPassengerStatusDisplay(passenger: object): {
  bookingDisplay: string;
  currentDisplay: string;
  isConfirmed: boolean;
} {
  const p = passenger as Record<string, unknown>;
  const rawCurrent = String(
    p.currentStatusNew ??
      p.CurrentStatusNew ??
      p.CurrentStatus ??
      p.currentStatus ??
      p.ConfirmTktStatus ??
      "",
  ).trim();

  const rawBooking = String(p.BookingStatus ?? p.bookingStatus ?? "").trim();

  let coach = String(
    p.Coach ?? p.currentCoachId ?? p.bookingCoachId ?? "",
  ).trim();
  let seat = String(
    p.Berth ?? p.Seat ?? p.currentBerthNo ?? p.bookingBerthNo ?? "",
  ).trim();

  let mainCurrentStatus = rawCurrent;

  // Extract from slash or comma separated formats (e.g. "CNF/B3/36" or "CNF,B3,36,MB")
  if (rawCurrent.includes("/") || rawCurrent.includes(",")) {
    const parts = rawCurrent
      .split(/[/,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length >= 1) {
      mainCurrentStatus = parts[0];
      if (!coach && parts.length >= 2 && !/^\d+$/.test(parts[1])) {
        coach = parts[1];
      }
      if (!seat && parts.length >= 3) {
        seat = parts[2];
      } else if (!seat && parts.length === 2 && /^\d+$/.test(parts[1])) {
        seat = parts[1];
      }
    }
  }

  const upperCurrent = mainCurrentStatus.toUpperCase();
  const isConfirmed =
    upperCurrent === "CNF" ||
    upperCurrent.startsWith("CNF") ||
    upperCurrent.includes("CONFIRM");

  const statusLabel = isConfirmed
    ? "Confirm"
    : mainCurrentStatus || "Waitlisted";

  const currentParts: string[] = [statusLabel];
  if (coach) {
    // If coach already starts with 'Coach ', avoid duplicate
    currentParts.push(
      coach.toLowerCase().startsWith("coach") ? coach : `Coach ${coach}`,
    );
  }
  if (seat) {
    // If seat already starts with 'Seat ' or 'Berth ', avoid duplicate
    currentParts.push(
      seat.toLowerCase().startsWith("seat") ||
        seat.toLowerCase().startsWith("berth")
        ? seat
        : `Seat ${seat}`,
    );
  }

  const currentDisplay = `Current Status - ${currentParts.join(" / ")}`;
  const bookingDisplay = rawBooking
    ? rawBooking.toLowerCase().startsWith("booking")
      ? rawBooking
      : `Booking - ${rawBooking}`
    : "";

  return {
    bookingDisplay,
    currentDisplay,
    isConfirmed,
  };
}
