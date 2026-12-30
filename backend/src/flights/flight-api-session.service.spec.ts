import { Test } from '@nestjs/testing';
import {
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { FlightApiSessionService } from './flight-api-session.service';

const SECRET = 'flight-webhook-secret-value';
const TOKEN =
  'header.' +
  Buffer.from(JSON.stringify({ exp: 1_800_000_000 })).toString('base64url') +
  '.sig';

describe('FlightApiSessionService', () => {
  let service: FlightApiSessionService;
  let upsert: jest.Mock;
  let findUnique: jest.Mock;
  let findFirst: jest.Mock;
  let updateMany: jest.Mock;
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  const originalSecret = process.env.FLIGHT_TOKEN_WEBHOOK_SECRET;

  beforeEach(async () => {
    process.env.FLIGHT_TOKEN_WEBHOOK_SECRET = SECRET;
    upsert = jest.fn().mockResolvedValue({
      updatedAt: new Date('2026-12-26T18:00:00.000Z'),
    });
    findUnique = jest.fn();
    findFirst = jest.fn().mockResolvedValue(null);
    updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const module = await Test.createTestingModule({
      providers: [
        FlightApiSessionService,
        ConfigService,
        {
          provide: PrismaService,
          useValue: {
            flightApiSession: { upsert, findUnique, findFirst, updateMany },
          },
        },
      ],
    }).compile();
    service = module.get(FlightApiSessionService);
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.FLIGHT_TOKEN_WEBHOOK_SECRET;
    } else {
      process.env.FLIGHT_TOKEN_WEBHOOK_SECRET = originalSecret;
    }
    jest.restoreAllMocks();
  });

  it('rejects a missing webhook configuration', () => {
    delete process.env.FLIGHT_TOKEN_WEBHOOK_SECRET;
    expect(() => service.authorize(SECRET)).toThrow(
      ServiceUnavailableException,
    );
    expect(warnSpy.mock.calls.flat().join(' ')).toContain(
      'configured=false outcome=rejected',
    );
    expect(warnSpy.mock.calls.flat().join(' ')).not.toContain(SECRET);
  });

  it('rejects a bad secret', () => {
    expect(() => service.authorize('wrong-secret')).toThrow(
      UnauthorizedException,
    );
    expect(() => service.authorize(undefined, 'Bearer wrong-secret')).toThrow(
      UnauthorizedException,
    );
    const logs = warnSpy.mock.calls.flat().join(' ');
    expect(logs).toContain('configured=true outcome=rejected');
    expect(logs).not.toContain(SECRET);
    expect(logs).not.toContain('wrong-secret');
  });

  it('accepts x-webhook-secret or a Bearer secret', () => {
    expect(() => service.authorize(SECRET)).not.toThrow();
    expect(() =>
      service.authorize(undefined, `Bearer ${SECRET}`),
    ).not.toThrow();
    expect(logSpy.mock.calls.flat().join(' ')).toContain(
      'configured=true outcome=accepted',
    );
    expect(logSpy.mock.calls.flat().join(' ')).not.toContain(SECRET);
  });

  it('stores the token without returning or logging the JWT', async () => {
    const status = await service.storeToken(TOKEN);

    expect(upsert).toHaveBeenCalledWith({
      where: { id: 'default' },
      create: {
        id: 'default',
        jwt: TOKEN,
        expiresAt: new Date(1_800_000_000 * 1000),
        source: 'webhook',
      },
      update: {
        jwt: TOKEN,
        expiresAt: new Date(1_800_000_000 * 1000),
        source: 'webhook',
      },
      select: { updatedAt: true },
    });
    expect(status).toEqual({
      present: true,
      length: TOKEN.length,
      updatedAt: '2026-12-26T18:00:00.000Z',
    });
    expect(JSON.stringify(status)).not.toContain(TOKEN);
    expect(logSpy.mock.calls.flat().join(' ')).not.toContain(TOKEN);
    expect(logSpy.mock.calls.flat().join(' ')).toContain(
      `length=${TOKEN.length}`,
    );
  });

  it('prefers an explicit expiresAt over the JWT exp claim', async () => {
    await service.storeToken(TOKEN, '2027-01-01T00:00:00.000Z');
    expect(upsert).toHaveBeenCalledWith({
      where: { id: 'default' },
      create: {
        id: 'default',
        jwt: TOKEN,
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        source: 'webhook',
      },
      update: {
        jwt: TOKEN,
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        source: 'webhook',
      },
      select: { updatedAt: true },
    });
  });

  it('looks up only unexpired sessions inside the refresh window', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await service.findExpiringSession(60_000);
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: 'default',
        expiresAt: { gt: new Date(1_000_000), lte: new Date(1_060_000) },
      },
      select: { jwt: true },
    });
  });

  it('replaces the token and expiry only if it is unchanged', async () => {
    const expiresAt = new Date('2027-01-01T00:00:00.000Z');
    await expect(service.replaceToken('old', TOKEN, expiresAt)).resolves.toBe(
      true,
    );
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'default', jwt: 'old' },
      data: { jwt: TOKEN, expiresAt, source: 'refresh' },
    });
  });

  it('returns the JWT only while it is present and unexpired', async () => {
    findUnique.mockResolvedValueOnce(null);
    await expect(service.inspectSession()).resolves.toEqual({
      state: 'absent',
      jwt: null,
    });
    findUnique.mockResolvedValueOnce(null);
    await expect(service.getValidJwt()).resolves.toBeNull();

    findUnique.mockResolvedValueOnce({
      jwt: TOKEN,
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(service.inspectSession()).resolves.toEqual({
      state: 'expired',
      jwt: null,
    });

    findUnique.mockResolvedValueOnce({
      jwt: TOKEN,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(service.inspectSession()).resolves.toEqual({
      state: 'present',
      jwt: TOKEN,
    });
  });
});
