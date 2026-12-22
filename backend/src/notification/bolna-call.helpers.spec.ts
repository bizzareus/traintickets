import {
  bolnaFromPhoneNumber,
  buildSeatsFoundCallUserData,
  DEFAULT_BOLNA_FROM_PHONE,
  minAvailableSeatsLabel,
  phoneCallEmailNotice,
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
    ).toBe('3 Seats');
  });

  it('builds the seven Bolna user_data variables', () => {
    expect(
      buildSeatsFoundCallUserData({
        userName: 'Asha',
        trainName: 'Rajdhani',
        trainNumber: '12301',
        journeyDate: '2026-12-24',
        boardingStation: 'New Delhi',
        classCode: '3A',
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
        },
      }),
    ).toEqual({
      user_name: 'Asha',
      available_seats: '4 Seats',
      train_name: 'Rajdhani',
      train_number: '12301',
      journey_date: 'Thu, 24th December',
      boarding_station: 'New Delhi',
      travel_class: '3A',
    });
  });
});
