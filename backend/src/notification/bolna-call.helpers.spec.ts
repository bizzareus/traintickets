import {
  buildSeatsFoundCallUserData,
  minAvailableSeatsLabel,
  toBolnaE164,
} from './bolna-call.helpers';

describe('bolna call helpers', () => {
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
