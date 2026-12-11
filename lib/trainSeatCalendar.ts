import moment from "moment";
import { getAdvanceReservationWindow } from "@/lib/advanceReservation";
import { extractAvailableSeatsCount } from "@/lib/specialTrains";

const IST_OFFSET_MINUTES = 330;
const DATE_FORMAT = "YYYY-MM-DD";

export type SeatStatusRow = {
  date: string;
  status: string;
};

export type DaySeatCount = {
  date: string;
  availableCount: number;
  /** True when at least one cached status row exists for this date. */
  hasCachedStatus: boolean;
};

export type CalendarCell = {
  date: string | null;
  day: number | null;
  inBookingWindow: boolean;
};

/** Sum confirmed/available seat counts across all classes for each journey date. */
export function aggregateAvailableSeatsByDate(
  seats: SeatStatusRow[],
): Map<string, DaySeatCount> {
  const byDate = new Map<string, DaySeatCount>();
  for (const seat of seats) {
    const date = seat.date?.trim();
    if (!date) continue;
    const prev = byDate.get(date) ?? {
      date,
      availableCount: 0,
      hasCachedStatus: false,
    };
    prev.availableCount += extractAvailableSeatsCount(seat.status);
    prev.hasCachedStatus = true;
    byDate.set(date, prev);
  }
  return byDate;
}

export function buildTrainSearchUrl(opts: {
  from: string;
  to: string;
  date: string;
  fromName?: string;
  toName?: string;
}): string {
  const params = new URLSearchParams({
    from: opts.from.trim().toUpperCase(),
    to: opts.to.trim().toUpperCase(),
    date: opts.date,
  });
  if (opts.fromName?.trim()) params.set("fromName", opts.fromName.trim());
  if (opts.toName?.trim()) params.set("toName", opts.toName.trim());
  return `/?${params.toString()}`;
}

function istMoment(now = new Date()) {
  return moment(now).utcOffset(IST_OFFSET_MINUTES);
}

/** First day of month containing `ymd` (YYYY-MM-DD), as YYYY-MM-DD in IST calendar terms. */
export function monthStartYmd(ymd: string): string {
  return moment(ymd, DATE_FORMAT, true).startOf("month").format(DATE_FORMAT);
}

export function shiftMonthYmd(ymd: string, deltaMonths: number): string {
  return moment(ymd, DATE_FORMAT, true)
    .add(deltaMonths, "months")
    .startOf("month")
    .format(DATE_FORMAT);
}

export function formatMonthYearLabel(ymd: string): string {
  return moment(ymd, DATE_FORMAT, true).format("MMMM YYYY");
}

/**
 * 7-column month grid (Sun→Sat). Leading/trailing pads use `date: null`.
 * `inBookingWindow` marks days bookable under the 60-day IRCTC window.
 */
export function buildMonthCalendarCells(
  monthYmd: string,
  now = new Date(),
): CalendarCell[] {
  const { minDate, maxDate } = getAdvanceReservationWindow(now);
  const start = moment(monthYmd, DATE_FORMAT, true).startOf("month");
  if (!start.isValid()) return [];

  const daysInMonth = start.daysInMonth();
  const leading = start.day(); // 0 = Sunday
  const cells: CalendarCell[] = [];

  for (let i = 0; i < leading; i++) {
    cells.push({ date: null, day: null, inBookingWindow: false });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = start.clone().date(day).format(DATE_FORMAT);
    cells.push({
      date,
      day,
      inBookingWindow: date >= minDate && date <= maxDate,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ date: null, day: null, inBookingWindow: false });
  }

  return cells;
}

export function defaultCalendarMonthYmd(now = new Date()): string {
  return istMoment(now).startOf("month").format(DATE_FORMAT);
}

export function canNavigateMonth(
  monthYmd: string,
  deltaMonths: number,
  now = new Date(),
): boolean {
  const { minDate, maxDate } = getAdvanceReservationWindow(now);
  const next = shiftMonthYmd(monthYmd, deltaMonths);
  const monthEnd = moment(next, DATE_FORMAT, true)
    .endOf("month")
    .format(DATE_FORMAT);
  const monthStart = next;
  // Overlaps booking window if month starts on/before max and ends on/after min
  return monthStart <= maxDate && monthEnd >= minDate;
}
