import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { isAxiosError } from 'axios';
import { DateTime } from 'luxon';
import { ChartCronLeaderService } from '../chart-cron/chart-cron-leader.service';
import { createRetryingAxiosClient } from '../common/retrying-axios';
import { FlightApiSessionService } from './flight-api-session.service';
import { decodeFlightJwt, findRenewedJwt } from './flight-jwt';
import { FLIGHT_SEARCH_HEADERS } from './flight-search-request';
import { FlightsService } from './flights.service';

const REFRESH_LEAD_MS = 60_000;
const PORTAL_URL = 'https://tripmgt.in/admin_edit';

/** Keeps optional portal cookies but always uses the stored JWT. */
function portalCookies(jwt: string, extra = ''): string {
  return [
    ...extra
      .split(';')
      .map((cookie) => cookie.trim())
      .filter((cookie) => cookie && !/^jwt=/i.test(cookie)),
    `jwt=${jwt}`,
  ].join('; ');
}

/** Renews the flight JWT one minute before it expires. Worker process only. */
@Injectable()
export class FlightTokenRefreshCron {
  private readonly logger = new Logger(FlightTokenRefreshCron.name);
  private readonly http = createRetryingAxiosClient({
    serviceName: 'tripmgt-user-detail',
    retries: 1,
    timeoutMs: 8_000,
  });
  private running = false;
  private attemptedJwt: string | null = null;

  constructor(
    private readonly sessions: FlightApiSessionService,
    private readonly flights: FlightsService,
    private readonly leader: ChartCronLeaderService,
    private readonly config: ConfigService,
  ) {}

  @Cron('*/10 * * * * *')
  async handleTick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const session = await this.sessions.findExpiringSession(REFRESH_LEAD_MS);
      if (!session || session.jwt === this.attemptedJwt) return;
      if (!(await this.leader.isLeader('flight-token-refresh'))) return;
      this.attemptedJwt = session.jwt;
      await this.refresh(session.jwt);
    } catch (error) {
      const status = isAxiosError(error)
        ? (error.response?.status ?? error.code ?? 'network')
        : error instanceof Error
          ? error.name
          : 'error';
      this.logger.warn(`flight-token refresh failed status=${status}`);
    } finally {
      this.running = false;
    }
  }

  private async refresh(jwt: string): Promise<void> {
    await this.touchUserDetail(jwt);

    const date = DateTime.now().plus({ days: 7 }).toFormat('yyyy-MM-dd');
    const { headers, data } = await this.flights.search(
      'DEL',
      'BOM',
      date,
      jwt,
    );
    const renewed = findRenewedJwt(
      JSON.stringify([headers, data]),
      jwt,
      Date.now() + REFRESH_LEAD_MS,
    );
    if (!renewed) {
      this.logger.warn('flight-token refresh outcome=no_new_token');
      return;
    }

    const replaced = await this.sessions.replaceToken(
      jwt,
      renewed.jwt,
      renewed.expiresAt,
    );
    this.logger.log(
      `flight-token refresh outcome=${replaced ? 'replaced' : 'superseded'} expiresAt=${renewed.expiresAt.toISOString()}`,
    );
  }

  /** Warm-up call before the search; its response is ignored. */
  private async touchUserDetail(jwt: string): Promise<void> {
    const userId = decodeFlightJwt(jwt)?.nameid;
    if (!userId) return;
    try {
      await this.http.get(`${PORTAL_URL}/data.aspx`, {
        params: { Action: 'UserDetail', Data1: userId },
        maxRedirects: 0,
        validateStatus: () => true,
        headers: {
          accept: '*/*',
          cookie: portalCookies(jwt, this.config.get('TRIPMGT_COOKIES')),
          referer: `${PORTAL_URL}/?ID=${encodeURIComponent(userId)}`,
          'user-agent': FLIGHT_SEARCH_HEADERS['user-agent'],
          'x-requested-with': 'XMLHttpRequest',
        },
      });
    } catch {
      this.logger.warn('flight-token refresh user-detail call failed');
    }
  }
}
