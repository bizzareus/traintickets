import {
  bolnaFromPhoneNumber,
  buildSeatsFoundCallUserData,
  COACH_DETAILS_UNAVAILABLE,
  DEFAULT_BOLNA_FROM_PHONE,
  formatCoachDetails,
  hasRequiredCallDetails,
  minAvailableSeatsLabel,
  phoneCallEmailNotice,
  spokenCallUserName,
  toBolnaE164,
} from './bolna-call.helpers';

describe('bolna call helpers', () => {
  it('uses the configured caller ID or the default from-number', () => {
    expect(bolnaFromPhoneNumber(' +911111111111 ')).toBe('+911111111111');
    expect(bolnaFromPhoneNumber('')).toBe(DEFAULT_BOLNA_FROM_PHONE);
    expect(bolnaFromPhoneNumber(undefined)).toBe(DEFAULT_BOLNA_FROM_PHONE);
  });

  it('mentions the caller ID and chart time in the email notice', () => {
    expect(
      phoneCallEmailNotice({
        fromPhone: DEFAULT_BOLNA_FROM_PHONE,
        times: ['4 Nov 2026, 8:45 PM IST', '5 Nov 2026, 11:00 AM IST'],
      }),
    ).toBe(
      'You will get a call from +918064276144 at 4 Nov 2026, 8:45 PM IST and 5 Nov 2026, 11:00 AM IST.',
    );
    expect(
      phoneCallEmailNotice({
        fromPhone: DEFAULT_BOLNA_FROM_PHONE,
        times: [],
      }),
    ).toBe('You will get a call from +918064276144 around chart preparation.');
  });

  it('formats recipient numbers as E.164 with a plus', () => {
    expect(toBolnaE164('9876543210')).toBe('+919876543210');
    expect(toBolnaE164('+91 9876543210')).toBe('+919876543210');
  });

  it('uses the minimum seat count across split legs', () => {
    expect(
      minAvailableSeatsLabel([
        {
          instruction: 'NDLS - CNB - 3A',
          approx_price: 100,
          availability: 'AVL 8',
        },
        {
          instruction: 'CNB - PNBE - 3A',
          approx_price: 100,
          availability: 'CURR_AVL 3',
        },
      ]),
    ).toBe('3');
  });

  it('keeps a real name and drops emails or the old there fallback', () => {
    expect(spokenCallUserName(' Asha ')).toBe('Asha');
    expect(spokenCallUserName('there')).toBe('');
    expect(spokenCallUserName('asha@example.com')).toBe('');
    expect(spokenCallUserName('')).toBe('');
  });

  it('speaks vacant coach berths and falls back to coach counts', () => {
    expect(
      formatCoachDetails({
        classCode: '3A',
        vbd: [
          {
            coachName: 'B2',
            bdd: [
              { berthNo: 12, berthCode: 'LB', enable: true, bsd: [] },
              {
                berthNo: 13,
                berthCode: 'MB',
                enable: true,
                bsd: [{ occupancy: true }],
              },
            ],
          },
        ],
      }),
    ).toBe('B2 berth 12 lower');
    expect(
      formatCoachDetails({
        classCode: 'SL',
        coaches: [
          { coachName: 'S4', classCode: 'SL', vacantBerths: 2 },
          { coachName: 'B1', classCode: '3A', vacantBerths: 4 },
        ],
      }),
    ).toBe('S4 has 2 vacant berths');
    expect(formatCoachDetails({ classCode: '3A' })).toBe(
      COACH_DETAILS_UNAVAILABLE,
    );
  });

  it('builds the Bolna user_data variables', () => {
    expect(
      buildSeatsFoundCallUserData({
        userName: 'Asha',
        trainName: 'Rajdhani',
        trainNumber: '12301',
        journeyDate: '2026-12-24',
        boardingStation: 'New Delhi',
        destinationStation: 'Howrah',
        classCode: '3A',
        chartNumber: 2,
        result: {
          status: 'success',
          vacantBerth: { vbd: [], error: null },
          bookingPlan: [
            {
              instruction: 'NDLS - HWH - 3A',
              approx_price: 2000,
              availability: 'AVL 4',
            },
          ],
          structuredSeats: [
            {
              coach: 'B1',
              berth: 21,
              class: '3A',
              seat: '21',
              from: 'NDLS',
              to: 'HWH',
            },
          ],
        },
      }),
    ).toEqual({
      user_name: 'Asha',
      available_seats: '4',
      train_name: 'Rajdhani',
      train_number: '12301',
      journey_date: 'Thu, 24th December',
      boarding_station: 'New Delhi',
      destination_station: 'Howrah',
      travel_class: '3A',
      chart_label: 'second chart',
      coach_details: 'B1 berth 21',
      berth_count: '4',
    });
  });

  it('requires the core spoken fields before a call is placed', () => {
    const complete = {
      train_name: 'Rajdhani',
      train_number: '12301',
      journey_date: 'Thu, 24th December',
      boarding_station: 'New Delhi',
      destination_station: 'Howrah',
      travel_class: '3A',
      chart_label: 'first chart',
      available_seats: '4',
    };
    expect(hasRequiredCallDetails(complete)).toBe(true);
    expect(hasRequiredCallDetails({ ...complete, boarding_station: '' })).toBe(
      false,
    );
    expect(
      hasRequiredCallDetails({ ...complete, destination_station: '' }),
    ).toBe(false);
    expect(
      hasRequiredCallDetails({ ...complete, available_seats: 'available' }),
    ).toBe(false);
  });
});
