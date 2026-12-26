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
      throw new ServiceUnavailableException('Webhook is not configured');
    }
    const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (
      !secretsEqual(webhookSecret?.trim(), expected) &&
      !secretsEqual(bearer, expected)
    ) {
      throw new UnauthorizedException('Unauthorized');
    }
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

  /** Stored JWT for outbound search calls. Never log the return value. */
  async getValidJwt(): Promise<string | null> {
    const session = await this.prisma.flightApiSession.findUnique({
      where: { id: FLIGHT_API_SESSION_ID },
      select: { jwt: true, expiresAt: true },
    });
    if (!session?.jwt) return null;
    if (session.expiresAt && session.expiresAt.getTime() <= Date.now()) {
      return null;
    }
    return session.jwt;
  }
}
