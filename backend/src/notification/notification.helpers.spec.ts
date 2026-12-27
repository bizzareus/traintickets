import type { ScheduleStation } from '../irctc/irctc.service';
import {
  buildRefundRequestUrl,
  departureTimeAtStation,
  formatJourneyDateReadable,
  formatLegBoardingDestinationTimes,
  formatSegmentScheduleTimes,
  hasBookablePlanForNotification,
  parseAvailabilitySeatCount,
  normalizeIrctcTimeDisplay,
  arrivalTimeAtStation,
  journeyDateAtStation,
  resolveTrainStartDateStr,
} from './notification.helpers';

describe('notification.helpers', () => {
  describe('hasBookablePlanForNotification', () => {
    it('returns false when plan is missing or empty', () => {
      expect(hasBookablePlanForNotification({})).toBe(false);
      expect(hasBookablePlanForNotification({ bookingPlan: [] })).toBe(false);
    });

    it('returns false when every slot is empty', () => {
      expect(
        hasBookablePlanForNotification({
          bookingPlan: [{}, {}],
        }),
      ).toBe(false);
    });

    it('returns true when any slot has a non-empty instruction', () => {
      expect(
        hasBookablePlanForNotification({
          bookingPlan: [
            {},
            { instruction: 'NDLS - BCT - 3A', approx_price: 500 },
          ],
        }),
      ).toBe(true);
    });
  });

  describe('formatJourneyDateReadable', () => {
    it('formats YYYY-MM-DD as weekday, ordinal day, month (Asia/Kolkata)', () => {
      expect(formatJourneyDateReadable('2026-04-03')).toBe('Fri, 3rd April');
    });

    it('handles leading noise by trimming to first 10 chars', () => {
      expect(formatJourneyDateReadable('2026-01-01T12:00:00Z')).toBe(
        'Thu, 1st January',
      );
    });
  });

  describe('journeyDateAtStation', () => {
    const schedule: ScheduleStation[] = [
      { stationCode: 'SA', stationName: 'Salem Jn', dayCount: 2 },
      { stationCode: 'PUNE', stationName: 'Pune Jn', dayCount: '3' },
      { stationCode: 'LTT', stationName: 'Lokmanya Tilak T', dayCount: 3 },
    ];

    it('adds the schedule day difference to the journey origin date', () => {
      expect(journeyDateAtStation('2026-09-25', 'SA', 'PUNE', schedule)).toBe(
        '2026-09-26',
      );
    });

    it('keeps the journey date when station day counts are unavailable', () => {
      expect(
        journeyDateAtStation('2026-09-25', 'SA', 'PUNE', [
          { stationCode: 'SA', stationName: 'Salem Jn' },
          { stationCode: 'PUNE', stationName: 'Pune Jn' },
        ]),
      ).toBe('2026-09-25');
    });
  });

  describe('parseAvailabilitySeatCount', () => {
    it('reads AVL and CURR_AVL seat counts', () => {
      expect(parseAvailabilitySeatCount('AVL 4')).toBe(4);
      expect(parseAvailabilitySeatCount('CURR_AVL 26')).toBe(26);
      expect(parseAvailabilitySeatCount('AVAILABLE-0004')).toBe(4);
    });
  });

  describe('normalizeIrctcTimeDisplay', () => {
    it('inserts colon for 4-digit HHMM', () => {
      expect(normalizeIrctcTimeDisplay('0915')).toBe('09:15');
    });

    it('passes through values that already look like times', () => {
      expect(normalizeIrctcTimeDisplay('9:15')).toBe('9:15');
    });
  });

  describe('formatSegmentScheduleTimes', () => {
    const list: ScheduleStation[] = [
      {
        stationCode: 'NDLS',
        stationName: 'New Delhi',
        departureTime: '0915',
        arrivalTime: '0900',
      },
      {
        stationCode: 'BCT',
        stationName: 'Mumbai Central',
        arrivalTime: '2015',
        departureTime: '2020',
      },
    ];

    it('builds Dep and Arr line with normalized times', () => {
      expect(formatSegmentScheduleTimes(list, 'NDLS', 'BCT')).toBe(
        'Dep NDLS: 09:15 · Arr BCT: 20:15',
      );
    });

    it('returns empty string when schedule is missing', () => {
      expect(formatSegmentScheduleTimes(undefined, 'NDLS', 'BCT')).toBe('');
    });
  });

  describe('departureTimeAtStation / arrivalTimeAtStation', () => {
    it('prefers departure at origin, falls back to arrival', () => {
      const row: ScheduleStation = {
        stationCode: 'X',
        stationName: 'X',
        arrivalTime: '1000',
        departureTime: '',
      };
      expect(departureTimeAtStation(row)).toBe('10:00');
    });

    it('prefers arrival at destination, falls back to departure', () => {
      const row: ScheduleStation = {
        stationCode: 'Y',
        stationName: 'Y',
        departureTime: '1100',
        arrivalTime: '',
      };
      expect(arrivalTimeAtStation(row)).toBe('11:00');
    });
  });

  describe('formatLegBoardingDestinationTimes', () => {
    it('formats 24h boarding and destination times to 12h display', () => {
      expect(formatLegBoardingDestinationTimes('17:45', '00:15')).toBe(
        'Departure: 5:45 PM · Arrival: 12:15 AM',
      );
    });

    it('omits missing side cleanly', () => {
      expect(formatLegBoardingDestinationTimes('0915', null)).toBe(
        'Departure: 9:15 AM',
      );
      expect(formatLegBoardingDestinationTimes(null, null)).toBe('');
    });
  });

  describe('buildRefundRequestUrl', () => {
    it('prefills train, date, email, and txn', () => {
      expect(
        buildRefundRequestUrl({
          trainNumber: '11014',
          journeyDate: '2026-12-27',
          email: 'a@example.com',
          paymentRef: 'pay_123',
        }),
      ).toBe(
        'https://lastberth.com/refund?train=11014&date=2026-12-27&email=a%40example.com&txn=pay_123',
      );
    });
  });

  describe('resolveTrainStartDateStr', () => {
    it('subtracts dayCount - 1 when trainStartDate is absent', () => {
      expect(
        resolveTrainStartDateStr({
          journeyDateStr: '2026-11-26',
          fromStationCode: 'MTJ',
          stationScheduleList: [
            { stationCode: 'MTJ', stationName: 'Mathura Jn', dayCount: 2 },
          ],
        }),
      ).toBe('2026-11-25');
    });
  });
});
