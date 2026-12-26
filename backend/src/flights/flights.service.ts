import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRetryingAxiosClient } from '../common/retrying-axios';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { FlightApiSessionService } from './flight-api-session.service';
import {
  parseCheapestOffer,
  type CheapestFlightOffer,
  type CheapestFlightResponse,
} from './flight-offer';
import {
  buildFlightSearchRequest,
  FLIGHT_SEARCH_HEADERS,
} from './flight-search-request';

const OFFER_TTL_MS = 10 * 60 * 1000;
const NO_OFFER: CheapestFlightResponse = { offer: null };

@Injectable()
export class FlightsService {
  private readonly logger = new Logger(FlightsService.name);
  private readonly http = createRetryingAxiosClient({
    serviceName: 'trip-management-flights',
    retries: 2,
    retryPost: true,
    timeoutMs: 20_000,
    maxResponseBytes: 8 * 1024 * 1024,
  });

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly sessions: FlightApiSessionService,
    private readonly config: ConfigService,
  ) {}

  async cheapest(
    from: string,
    to: string,
    date: string,
  ): Promise<CheapestFlightResponse> {
    const airports = await this.resolveAirports(from, to);
    if (!airports) return NO_OFFER;

    const cacheKey = `flight:cheapest:${airports.fromIata}:${airports.toIata}:${date}`;
    const cached = await this.cache.get<CheapestFlightOffer>(cacheKey);
    if (cached) return { offer: cached };

    const jwt = await this.sessions.getValidJwt();
    if (!jwt) return NO_OFFER;

    try {
      const url =
        this.config.get<string>('TRIP_MANAGEMENT_FLIGHT_SEARCH_URL')?.trim() ||
        'https://tripmanagement.in/Flight/Search';
      const response = await this.http.post<unknown>(
        url,
        buildFlightSearchRequest(airports.fromIata, airports.toIata, date),
        {
          headers: {
            ...FLIGHT_SEARCH_HEADERS,
            authorization: `Bearer ${jwt}`,
          },
        },
      );
      const offer = parseCheapestOffer(
        response.data,
        airports.fromIata,
        airports.toIata,
        date,
      );
      if (!offer) {
        this.logger.log(
          `No matching flight ${airports.fromIata}-${airports.toIata} ${date}`,
        );
        return NO_OFFER;
      }
      await this.cache.set(cacheKey, offer, OFFER_TTL_MS);
      return { offer };
    } catch {
      this.logger.warn(
        `Flight search failed ${airports.fromIata}-${airports.toIata} ${date}`,
      );
      return NO_OFFER;
    }
  }

  private async resolveAirports(
    from: string,
    to: string,
  ): Promise<{ fromIata: string; toIata: string } | null> {
    const rows = await this.prisma.stationAirportMap.findMany({
      where: { stationCode: { in: [from, to] } },
      select: { stationCode: true, airportIata: true },
    });
    const byStation = new Map(
      rows.map((row) => [row.stationCode, row.airportIata]),
    );
    const fromIata = byStation.get(from);
    const toIata = byStation.get(to);
    if (!fromIata || !toIata || fromIata === toIata) return null;
    return { fromIata, toIata };
  }
}
