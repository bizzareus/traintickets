import { DateTime } from 'luxon';
import {
  formatFreeRefreshIst,
  freeWeekStart,
  nextFreeRefresh,
} from './free-search-window';

describe('free search week', () => {
  const ist = (iso: string) =>
    DateTime.fromISO(iso, { zone: 'Asia/Kolkata' }).toJSDate();

  it('starts each week on Monday 00:00 IST', () => {
    expect(freeWeekStart(ist('2026-12-16T15:04')).toISOString()).toBe(
      '2026-12-13T18:30:00.000Z',
    );
    expect(freeWeekStart(ist('2026-12-14T00:00')).toISOString()).toBe(
      '2026-12-13T18:30:00.000Z',
    );
  });

  it('names the following Monday, including at the boundary', () => {
    expect(nextFreeRefresh(ist('2026-12-13T23:59')).toISOString()).toBe(
      '2026-12-13T18:30:00.000Z',
    );
    expect(nextFreeRefresh(ist('2026-12-14T00:00')).toISOString()).toBe(
      '2026-12-20T18:30:00.000Z',
    );
    expect(formatFreeRefreshIst(nextFreeRefresh(ist('2026-12-16T15:04')))).toBe(
      'Mon, 21 Dec, 12:00 AM IST',
    );
  });
});
