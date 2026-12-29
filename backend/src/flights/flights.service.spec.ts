import { Test } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRetryingAxiosClient } from '../common/retrying-axios';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightsService } from './flights.service';

jest.mock('../common/retrying-axios', () => ({
  createRetryingAxiosClient: jest.fn(),
}));

const JWT = 'header.payload.signature-secret';

function searchEnvelope(fare: number) {
  return {
    status: 'OK',
    content: JSON.stringify({
      Journeys: [
        {
          Segments: [
            {
              FlightNumbers: '6E2589',
              Bonds: [
                {
                  JourneyTime: '02h 10m',
                  Legs: [
                    {
                      Origin: 'DEL',
                      Destination: 'CCU',
                      DepartureDate: 'Wed-30Dec2026',
                      DepartureTime: '16:35',
                      ArrivalTime: '18:45',
                      FlightName: 'IndiGo',
                      OperatedBy: '',
                      CarrierCode: '6E',
                      FlightNumber: '2589',
                    },
                  ],
                },
              ],
              Fare: { TotalFareWithOutMarkUp: fare },
            },
          ],
        },
      ],
    }),
  };
}

describe('FlightsService', () => {
  const post = jest.fn();
  const findMany = jest.fn();
  const cacheGet = jest.fn();
  const cacheSet = jest.fn();
  const inspectSession = jest.fn();
  let service: FlightsService;
  let warnSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    post.mockResolvedValue({ status: 200, data: searchEnvelope(8457) });
    findMany.mockResolvedValue([
      { stationCode: 'NDLS', airportIata: 'DEL' },
      { stationCode: 'HWH', airportIata: 'CCU' },
    ]);
    cacheGet.mockResolvedValue(null);
    cacheSet.mockResolvedValue(undefined);
    inspectSession.mockResolvedValue({ state: 'present', jwt: JWT });
    jest.mocked(createRetryingAxiosClient).mockReturnValue({
      post,
    } as unknown as ReturnType<typeof createRetryingAxiosClient>);

    const module = await Test.createTestingModule({
      providers: [
        FlightsService,
        ConfigService,
        {
          provide: PrismaService,
          useValue: { stationAirportMap: { findMany } },
        },
        {
          provide: CacheService,
          useValue: { get: cacheGet, set: cacheSet },
        },
        {
          provide: FlightApiSessionService,
          useValue: { inspectSession },
        },
      ],
    }).compile();
    service = module.get(FlightsService);
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns no offer when a station is unmapped or airports match', async () => {
    findMany.mockResolvedValueOnce([
      { stationCode: 'NDLS', airportIata: 'DEL' },
    ]);
    await expect(
      service.cheapest('NDLS', 'XYZ', '2026-12-30'),
    ).resolves.toEqual({
      offer: null,
    });

    findMany.mockResolvedValueOnce([
      { stationCode: 'NDLS', airportIata: 'DEL' },
      { stationCode: 'GGN', airportIata: 'DEL' },
    ]);
    await expect(
      service.cheapest('NDLS', 'GGN', '2026-12-30'),
    ).resolves.toEqual({
      offer: null,
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('returns no offer when the stored JWT is missing or expired', async () => {
    inspectSession.mockResolvedValueOnce({ state: 'absent', jwt: null });
    await expect(
      service.cheapest('NDLS', 'HWH', '2026-12-30'),
    ).resolves.toEqual({
      offer: null,
    });
    expect(post).not.toHaveBeenCalled();
    expect(logSpy.mock.calls.flat().join(' ')).toContain('session absent');
    expect(logSpy.mock.calls.flat().join(' ')).not.toContain(JWT);

    inspectSession.mockResolvedValueOnce({ state: 'expired', jwt: null });
    await expect(
      service.cheapest('NDLS', 'HWH', '2026-12-30'),
    ).resolves.toEqual({
      offer: null,
    });
    expect(logSpy.mock.calls.flat().join(' ')).toContain('session expired');
  });

  it('searches with the stored JWT, caches the offer, and never logs the token', async () => {
    const result = await service.cheapest('NDLS', 'HWH', '2026-12-30');
    expect(result.offer).toMatchObject({
      fromIata: 'DEL',
      toIata: 'CCU',
      fare: 8457,
      carrier: 'IndiGo',
      stops: 0,
    });
    expect(post).toHaveBeenCalledTimes(1);
    const [url, body, options] = post.mock.calls[0] as [
      string,
      { FlightKey: string; CacheKey: string },
      { headers: Record<string, string> },
    ];
    expect(url).toBe('https://tripmanagement.in/Flight/Search');
    expect(body.FlightKey).toBe('DEL_CCU_30122026');
    expect(body.CacheKey).toBe('DEL_CCU_30-Dec-2026_0');
    expect(options.headers.authorization).toBe(`Bearer ${JWT}`);
    expect(options.headers.origin).toBe('https://tripmgt.in');
    expect(options.headers.referer).toBe('https://tripmgt.in/');
    expect(cacheSet).toHaveBeenCalledWith(
      'flight:cheapest:DEL:CCU:2026-12-30',
      result.offer,
      12 * 60 * 60 * 1000,
    );
    expect(JSON.stringify(result)).not.toContain(JWT);
    expect(warnSpy.mock.calls.flat().join(' ')).not.toContain(JWT);
    expect(logSpy.mock.calls.flat().join(' ')).not.toContain(JWT);
  });

  it('returns a cached offer without calling trip-management', async () => {
    cacheGet.mockResolvedValueOnce({
      fromIata: 'DEL',
      toIata: 'CCU',
      date: '2026-12-30',
      fare: 8457,
      carrier: 'IndiGo',
      operatedBy: null,
      flightNumbers: ['6E2589'],
      departureTime: '16:35',
      arrivalTime: '18:45',
      duration: '02h 10m',
      stops: 0,
    });
    const result = await service.cheapest('NDLS', 'HWH', '2026-12-30');
    expect(result.offer?.fare).toBe(8457);
    expect(post).not.toHaveBeenCalled();
    expect(inspectSession).not.toHaveBeenCalled();
  });

  it('returns no offer when the fare API fails', async () => {
    post.mockRejectedValueOnce(new Error('upstream unavailable'));
    await expect(
      service.cheapest('NDLS', 'HWH', '2026-12-30'),
    ).resolves.toEqual({
      offer: null,
    });
    expect(warnSpy.mock.calls.flat().join(' ')).not.toContain(JWT);
  });
});
