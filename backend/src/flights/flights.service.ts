import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAxiosError } from 'axios';
import { createRetryingAxiosClient } from '../common/retrying-axios';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { FlightApiSessionService } from './flight-api-session.service';
import {
  parseCheapestOfferResult,
  type CheapestFlightOffer,
  type CheapestFlightResponse,
} from './flight-offer';
import {
  buildFlightSearchRequest,
  FLIGHT_SEARCH_HEADERS,
} from './flight-search-request';

const OFFER_TTL_MS = 12 * 60 * 60 * 1000;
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
    const tag = `from=${from} to=${to} date=${date}`;
    this.logger.log(`cheapest-flight start ${tag}`);

    const { fromIata, toIata } = await this.lookupAirports(from, to);
    this.logger.log(
      `cheapest-flight map ${tag} fromIata=${fromIata ?? 'unmapped'} toIata=${toIata ?? 'unmapped'}`,
    );
    if (!fromIata || !toIata) {
      return this.respond(tag, null, 'unmapped');
    }
    if (fromIata === toIata) {
      return this.respond(tag, null, 'same_airport');
    }

    const pair = `${fromIata}-${toIata}`;
    const cacheKey = `flight:cheapest:${fromIata}:${toIata}:${date}`;
    const cached = await this.cache.get<CheapestFlightOffer>(cacheKey);
    if (cached) {
      this.logger.log(
        `cheapest-flight cache hit ${tag} pair=${pair} fare=${cached.fare}`,
      );
      return this.respond(tag, cached, 'cache');
    }
    this.logger.log(`cheapest-flight cache miss ${tag} pair=${pair}`);

    const session = await this.sessions.inspectSession();
    this.logger.log(`cheapest-flight session ${session.state} ${tag}`);
    if (session.state !== 'present') {
      return this.respond(tag, null, `session_${session.state}`);
    }

    const startedAt = Date.now();
    this.logger.log(`cheapest-flight search start ${tag} pair=${pair}`);
    try {
      const response = await this.search(fromIata, toIata, date, session.jwt);
      this.logger.log(
        `cheapest-flight search done ${tag} pair=${pair} status=${response.status ?? 'ok'} durationMs=${Date.now() - startedAt}`,
      );

      const parsed = parseCheapestOfferResult(
        response.data,
        fromIata,
        toIata,
        date,
      );
      this.logger.log(
        parsed.offer
          ? `cheapest-flight parse ${tag} pair=${pair} matching=${parsed.matchingCount} fare=${parsed.offer.fare}`
          : `cheapest-flight parse ${tag} pair=${pair} matching=${parsed.matchingCount} fare=null reason=${parsed.reason}`,
      );
      if (!parsed.offer) {
        return this.respond(tag, null, parsed.reason);
      }
      await this.cache.set(cacheKey, parsed.offer, OFFER_TTL_MS);
      return this.respond(tag, parsed.offer, 'ok');
    } catch (error) {
      const status = isAxiosError(error)
        ? (error.response?.status ?? error.code ?? 'network')
        : 'error';
      this.logger.warn(
        `cheapest-flight search failed ${tag} pair=${pair} status=${status} durationMs=${Date.now() - startedAt}`,
      );
      return this.respond(tag, null, 'search_failed');
    }
  }

  /** Uncached trip-management search, returning the raw response. */
  search(fromIata: string, toIata: string, date: string, jwt: string) {
    const url =
      this.config.get<string>('TRIP_MANAGEMENT_FLIGHT_SEARCH_URL')?.trim() ||
      'https://tripmanagement.in/Flight/Search';
    return this.http.post<unknown>(
      url,
      buildFlightSearchRequest(fromIata, toIata, date),
      { headers: { ...FLIGHT_SEARCH_HEADERS, authorization: `Bearer ${jwt}` } },
    );
  }

  private respond(
    tag: string,
    offer: CheapestFlightOffer | null,
    reason: string,
  ): CheapestFlightResponse {
    this.logger.log(
      `cheapest-flight response ${tag} offer=${offer ? offer.fare : 'null'} reason=${reason}`,
    );
    return offer ? { offer } : NO_OFFER;
  }

  private async lookupAirports(
    from: string,
    to: string,
  ): Promise<{ fromIata: string | undefined; toIata: string | undefined }> {
    const rows = await this.prisma.stationAirportMap.findMany({
      where: { stationCode: { in: [from, to] } },
      select: { stationCode: true, airportIata: true },
    });
    const byStation = new Map(
      rows.map((row) => [row.stationCode, row.airportIata]),
    );
    return { fromIata: byStation.get(from), toIata: byStation.get(to) };
  }
}
