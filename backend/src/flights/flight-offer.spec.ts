import { parseCheapestOffer } from './flight-offer';

function envelope(segments: unknown[]) {
  return {
    status: 'OK',
    onwardJourneys: [],
    content: JSON.stringify({ Journeys: [{ Segments: segments }] }),
  };
}

function segment(opts: {
  origin?: string;
  destination?: string;
  departureDate?: string;
  departureTime?: string;
  arrivalTime?: string;
  duration?: string;
  fare?: number;
  fallbackFare?: number;
  brand?: string;
  flightName?: string;
  operatedBy?: string;
  flightNumbers?: string;
  carrierCode?: string;
  flightNumber?: string;
  extraLegs?: Array<{
    origin: string;
    destination: string;
    carrierCode: string;
    flightNumber: string;
    arrivalTime: string;
  }>;
}) {
  const origin = opts.origin ?? 'DEL';
  const destination = opts.destination ?? 'CCU';
  const firstLeg = {
    Origin: origin,
    Destination: opts.extraLegs?.[0]?.origin ?? destination,
    DepartureDate: opts.departureDate ?? 'Wed-30Dec2026',
    DepartureTime: opts.departureTime ?? '16:35',
    ArrivalTime: opts.extraLegs ? '18:00' : (opts.arrivalTime ?? '18:45'),
    FlightName: opts.flightName ?? 'IndiGo',
    OperatedBy: opts.operatedBy ?? '',
    CarrierCode: opts.carrierCode ?? '6E',
    FlightNumber: opts.flightNumber ?? '2589',
    NumberOfStops: '0',
  };
  const legs = [
    firstLeg,
    ...(opts.extraLegs ?? []).map((leg) => ({
      Origin: leg.origin,
      Destination: leg.destination,
      DepartureDate: opts.departureDate ?? 'Wed-30Dec2026',
      DepartureTime: '20:45',
      ArrivalTime: leg.arrivalTime,
      FlightName: opts.flightName ?? 'IndiGo',
      OperatedBy: '',
      CarrierCode: leg.carrierCode,
      FlightNumber: leg.flightNumber,
      NumberOfStops: '0',
    })),
  ];
  return {
    FlightNumbers: opts.flightNumbers ?? '6E2589',
    NearByAirport: false,
    Bonds: [{ Legs: legs, JourneyTime: opts.duration ?? '02h 10m' }],
    Fare: {
      BrandName: opts.brand ?? 'Saver',
      TotalFareWithOutMarkUp: opts.fare,
      PaxFares: [{ TotalFare: opts.fallbackFare ?? opts.fare ?? 0 }],
    },
  };
}

describe('parseCheapestOffer', () => {
  it('drops segments whose airports or date do not match', () => {
    const offer = parseCheapestOffer(
      envelope([
        segment({
          origin: 'DEL',
          destination: 'DED',
          departureDate: 'Mon-04Jan2027',
          fare: 3300,
        }),
        segment({ origin: 'DXN', destination: 'CCU', fare: 4000 }),
        segment({ origin: 'DEL', destination: 'CCU', fare: 9287 }),
      ]),
      'DEL',
      'CCU',
      '2026-12-30',
    );
    expect(offer?.fare).toBe(9287);
    expect(offer?.fromIata).toBe('DEL');
    expect(offer?.toIata).toBe('CCU');
  });

  it('keeps the lowest price across fare brands', () => {
    const offer = parseCheapestOffer(
      envelope([
        segment({ brand: 'FlexiPlus', fare: 8824, flightNumber: '2589' }),
        segment({ brand: 'Saver', fare: 8457, flightNumber: '2589' }),
        segment({ brand: 'IndigoUpFront', fare: 11187, flightNumber: '2589' }),
      ]),
      'DEL',
      'CCU',
      '2026-12-30',
    );
    expect(offer).toMatchObject({
      fare: 8457,
      carrier: 'IndiGo',
      flightNumbers: ['6E2589'],
      departureTime: '16:35',
      arrivalTime: '18:45',
      duration: '02h 10m',
      stops: 0,
    });
  });

  it('falls back to PaxFares TotalFare and counts connection stops from legs', () => {
    const offer = parseCheapestOffer(
      envelope([
        segment({
          fare: undefined,
          fallbackFare: 9287,
          extraLegs: [
            {
              origin: 'VNS',
              destination: 'CCU',
              carrierCode: '6E',
              flightNumber: '6502',
              arrivalTime: '22:05',
            },
          ],
          flightNumber: '2423',
          duration: '06h 50m',
        }),
      ]),
      'DEL',
      'CCU',
      '2026-12-30',
    );
    expect(offer).toMatchObject({
      fare: 9287,
      flightNumbers: ['6E2423', '6E6502'],
      arrivalTime: '22:05',
      stops: 1,
    });
  });

  it('keeps OperatedBy when it differs from the marketing carrier', () => {
    const offer = parseCheapestOffer(
      envelope([
        segment({
          flightName: 'Air India',
          operatedBy: 'Air India Express',
          carrierCode: 'AI',
          flightNumber: '9836',
          fare: 12000,
        }),
      ]),
      'DEL',
      'CCU',
      '2026-12-30',
    );
    expect(offer?.carrier).toBe('Air India');
    expect(offer?.operatedBy).toBe('Air India Express');
  });

  it('returns null when status is not OK or content is missing', () => {
    expect(
      parseCheapestOffer(
        { status: 'ERR', content: '{}' },
        'DEL',
        'CCU',
        '2026-12-30',
      ),
    ).toBeNull();
    expect(
      parseCheapestOffer({ status: 'OK' }, 'DEL', 'CCU', '2026-12-30'),
    ).toBeNull();
  });
});
