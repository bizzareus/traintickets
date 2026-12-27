import { DateTime } from 'luxon';

/** Free searches share one calendar week, Monday 00:00 Asia/Kolkata. */
export const FREE_SEARCH_ZONE = 'Asia/Kolkata';

function weekStart(now: Date): DateTime {
  const dt = DateTime.fromJSDate(now, { zone: FREE_SEARCH_ZONE });
  return dt.startOf('day').minus({ days: dt.weekday - 1 });
}

/** Monday 00:00 IST of the week that contains `now`. */
export function freeWeekStart(now = new Date()): Date {
  return weekStart(now).toJSDate();
}

/** The following Monday 00:00 IST. Always after `now`. */
export function nextFreeRefresh(now = new Date()): Date {
  return weekStart(now).plus({ weeks: 1 }).toJSDate();
}

export function formatFreeRefreshIst(at: Date): string {
  return DateTime.fromJSDate(at, { zone: FREE_SEARCH_ZONE }).toFormat(
    "ccc, d LLL, h:mm a 'IST'",
  );
}
