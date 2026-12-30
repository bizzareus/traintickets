import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { secretsEqual } from '../common/webhook-signature';
import { expiresAtFromJwt } from './flight-jwt';

export const FLIGHT_API_SESSION_ID = 'default';

export type FlightTokenStatus = {
  present: boolean;
  length: number;
  updatedAt: string;
};

export type FlightSessionState = 'present' | 'absent' | 'expired';

export type FlightSessionLookup =
  | { state: 'present'; jwt: string }
  | { state: 'absent' | 'expired'; jwt: null };

@Injectable()
export class FlightApiSessionService {
  private readonly logger = new Logger(FlightApiSessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  authorize(webhookSecret?: string, authorization?: string): void {
    const expected = this.config
      .get<string>('FLIGHT_TOKEN_WEBHOOK_SECRET')
      ?.trim();
    if (!expected) {
      this.logger.warn(
        'flight-token webhook configured=false outcome=rejected',
      );
      throw new ServiceUnavailableException('Webhook is not configured');
    }
    const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (
      !secretsEqual(webhookSecret?.trim(), expected) &&
      !secretsEqual(bearer, expected)
    ) {
      this.logger.warn('flight-token webhook configured=true outcome=rejected');
      throw new UnauthorizedException('Unauthorized');
    }
    this.logger.log('flight-token webhook configured=true outcome=accepted');
  }

  async storeToken(
    token: string,
    expiresAtIso?: string,
  ): Promise<FlightTokenStatus> {
    const jwt = token.trim();
    if (!jwt) throw new BadRequestException('token is required');

    const expiresAt = expiresAtIso
      ? new Date(expiresAtIso)
      : expiresAtFromJwt(jwt);
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException('expiresAt must be an ISO timestamp');
    }

    const session = await this.prisma.flightApiSession.upsert({
      where: { id: FLIGHT_API_SESSION_ID },
      create: {
        id: FLIGHT_API_SESSION_ID,
        jwt,
        expiresAt,
        source: 'webhook',
      },
      update: { jwt, expiresAt, source: 'webhook' },
      select: { updatedAt: true },
    });

    const status = {
      present: jwt.length > 0,
      length: jwt.length,
      updatedAt: session.updatedAt.toISOString(),
    };
    this.logger.log(
      `Flight token stored present=${status.present} length=${status.length} updatedAt=${status.updatedAt}`,
    );
    return status;
  }

  /** Session presence for the cheapest-flight path. Never log `jwt`. */
  async inspectSession(): Promise<FlightSessionLookup> {
    const session = await this.prisma.flightApiSession.findUnique({
      where: { id: FLIGHT_API_SESSION_ID },
      select: { jwt: true, expiresAt: true },
    });
    if (!session?.jwt) return { state: 'absent', jwt: null };
    if (session.expiresAt && session.expiresAt.getTime() <= Date.now()) {
      return { state: 'expired', jwt: null };
    }
    return { state: 'present', jwt: session.jwt };
  }

  /** Unexpired session that lapses within `withinMs`. Never log `jwt`. */
  findExpiringSession(withinMs: number) {
    const now = Date.now();
    return this.prisma.flightApiSession.findFirst({
      where: {
        id: FLIGHT_API_SESSION_ID,
        expiresAt: { gt: new Date(now), lte: new Date(now + withinMs) },
      },
      select: { jwt: true },
    });
  }

  /** Replace the token unless another one was stored in the meantime. */
  async replaceToken(
    previousJwt: string,
    jwt: string,
    expiresAt: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.flightApiSession.updateMany({
      where: { id: FLIGHT_API_SESSION_ID, jwt: previousJwt },
      data: { jwt, expiresAt, source: 'refresh' },
    });
    return count > 0;
  }

  /** Stored JWT for outbound search calls. Never log the return value. */
  async getValidJwt(): Promise<string | null> {
    return (await this.inspectSession()).jwt;
  }
}
