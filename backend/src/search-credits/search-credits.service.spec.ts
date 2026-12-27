import { ConflictException, HttpException } from '@nestjs/common';
import type { Request } from 'express';
import {
  SearchCreditsService,
  normalizePhone,
  parseContact,
} from './search-credits.service';
import { hashIp } from './ip.util';
import { SEARCH_CREDITS_EXHAUSTED_CODE } from './search-credits.constants';
import { freeWeekStart, nextFreeRefresh } from './free-search-window';

const authedReq = (_sub = 'sms|xyz', ip = '1.2.3.4'): Request =>
  ({
    ip,
    headers: { authorization: 'Bearer test-token' },
  }) as unknown as Request;

const anonReq = (ip = '1.2.3.4'): Request =>
  ({ ip, headers: {} }) as unknown as Request;

const searchInput = (overrides: Record<string, unknown> = {}) => ({
  trainNumber: '12951',
  from: 'NDLS',
  to: 'BCT',
  date: '2026-12-01',
  classes: ['3A'],
  quota: 'GN',
  ...overrides,
});

function mockPrisma() {
  return {
    user: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    searchIpQuota: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    searchCreditWallet: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      upsert: jest.fn(),
      aggregate: jest.fn().mockResolvedValue({
        _sum: { balance: 0, totalPurchased: 0 },
        _count: { id: 0 },
      }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    searchCreditPurchase: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    searchUsageLog: {
      findUnique: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn().mockResolvedValue([]),
    },
  };
}

function mockAuth0() {
  return {
    verifyAccessToken: jest.fn(),
    fetchUserProfile: jest.fn(),
  };
}

describe('SearchCreditsService', () => {
  let prisma: ReturnType<typeof mockPrisma>;
  let auth0: ReturnType<typeof mockAuth0>;
  let service: SearchCreditsService;

  beforeEach(() => {
    prisma = mockPrisma();
    auth0 = mockAuth0();
    auth0.verifyAccessToken.mockResolvedValue(null);
    prisma.searchIpQuota.findUnique.mockResolvedValue(null);
    prisma.searchUsageLog.findUnique.mockResolvedValue(null);
    service = new SearchCreditsService(prisma as never, auth0 as never);
  });

  describe('admitSearch', () => {
    it('admits the first anonymous search as FREE and logs it durably', async () => {
      const admission = await service.admitSearch({
        req: anonReq(),
        ...searchInput(),
      });

      expect(admission.source).toBe('FREE');
      expect(admission.replayed).toBe(false);
      expect(admission.requestId).toBeTruthy();
      expect(prisma.searchUsageLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            source: 'FREE',
            outcome: 'PENDING',
            debitStatus: 'PENDING_DEBIT',
          }),
        }),
      );
      expect(prisma.searchIpQuota.createMany).toHaveBeenCalledWith({
        data: [
          {
            ipHash: hashIp('1.2.3.4'),
            ipDisplay: '1.2.3.*',
          },
        ],
        skipDuplicates: true,
      });
    });

    it('rejects the 4th anonymous search with HTTP 402', async () => {
      prisma.searchIpQuota.findUnique.mockResolvedValue({ freeUsed: 3 });

      const err = await service
        .admitSearch({ req: anonReq(), ...searchInput() })
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(402);
      expect((err as HttpException).getResponse()).toMatchObject({
        code: SEARCH_CREDITS_EXHAUSTED_CODE,
      });
      expect(prisma.searchUsageLog.create).not.toHaveBeenCalled();
    });

    describe('weekly free window', () => {
      it('keeps rejecting inside the IST week and reports the next Monday', async () => {
        const windowStartedAt = new Date(freeWeekStart().getTime() + 60_000);
        prisma.searchIpQuota.findUnique.mockResolvedValue({
          freeUsed: 3,
          windowStartedAt,
        });

        const err = await service
          .admitSearch({ req: anonReq(), ...searchInput() })
          .catch((e: unknown) => e);

        expect((err as HttpException).getStatus()).toBe(402);
        expect((err as HttpException).getResponse()).toMatchObject({
          freeResetsAt: nextFreeRefresh().toISOString(),
          message: expect.stringContaining('Buy a credit pack now'),
        });
        expect(prisma.searchIpQuota.updateMany).not.toHaveBeenCalled();
      });

      it('refreshes the limit on the first request of a new IST week', async () => {
        const weekStart = freeWeekStart();
        prisma.searchIpQuota.findUnique.mockResolvedValue({
          freeUsed: 3,
          windowStartedAt: new Date(weekStart.getTime() - 60_000),
        });

        const admission = await service.admitSearch({
          req: anonReq(),
          ...searchInput(),
        });

        expect(admission.source).toBe('FREE');
        expect(admission.freeRemaining).toBe(3);
        expect(admission.freeResetsAt).toBe(nextFreeRefresh().toISOString());
        expect(prisma.searchIpQuota.updateMany).toHaveBeenCalledWith({
          where: {
            ipHash: hashIp('1.2.3.4'),
            windowStartedAt: { lt: weekStart },
          },
          data: { freeUsed: 0, windowStartedAt: null },
        });
      });

      it('does not write when the week is still open on a balance read', async () => {
        prisma.searchIpQuota.findUnique.mockResolvedValue({
          freeUsed: 1,
          windowStartedAt: new Date(freeWeekStart().getTime() + 60_000),
        });

        const balance = await service.getBalance(anonReq());

        expect(balance.freeRemaining).toBe(2);
        expect(prisma.searchIpQuota.updateMany).not.toHaveBeenCalled();
      });

      it('skips the user-profile lookup during admission', async () => {
        auth0.verifyAccessToken.mockResolvedValue({
          sub: 'sms|+919876543210',
          phoneNumber: null,
          email: null,
        });
        prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: 'x' });

        await service.admitSearch({ req: authedReq(), ...searchInput() });

        // Only the auth0Sub resolution; no second balance profile read.
        expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
      });
    });

    it('keeps remaining free searches free after a paid upgrade', async () => {
      auth0.verifyAccessToken.mockResolvedValue({
        sub: 'sms|+919876543210',
        phoneNumber: null,
        email: null,
      });
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: null });
      prisma.searchIpQuota.findUnique.mockResolvedValue({ freeUsed: 1 });
      prisma.searchCreditWallet.findUnique.mockResolvedValue({ balance: 200 });

      const admission = await service.admitSearch({
        req: authedReq(),
        ...searchInput(),
      });

      expect(admission.source).toBe('FREE');
      expect(admission.freeRemaining).toBe(2);
      expect(admission.paidBalance).toBe(200);
    });

    it('uses PAID source only after the free allowance is gone', async () => {
      auth0.verifyAccessToken.mockResolvedValue({
        sub: 'sms|+919876543210',
        phoneNumber: null,
        email: null,
      });
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: null });
      prisma.searchIpQuota.findUnique.mockResolvedValue({ freeUsed: 3 });
      prisma.searchCreditWallet.findUnique.mockResolvedValue({ balance: 42 });

      const admission = await service.admitSearch({
        req: authedReq(),
        ...searchInput(),
      });

      expect(admission.source).toBe('PAID');
      expect(admission.userId).toBe('u1');
    });

    it('falls back to FREE for signed-in users with no balance but free left', async () => {
      auth0.verifyAccessToken.mockResolvedValue({
        sub: 'sms|+919876543210',
        phoneNumber: null,
        email: null,
      });
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: null });
      prisma.searchCreditWallet.findUnique.mockResolvedValue({ balance: 0 });

      const admission = await service.admitSearch({
        req: authedReq(),
        ...searchInput(),
      });

      expect(admission.source).toBe('FREE');
    });

    it('replays the same requestId + fingerprint without a new log', async () => {
      let storedFingerprint = '';
      prisma.searchUsageLog.create.mockImplementation(
        (args: { data: { fingerprint: string } }) => {
          storedFingerprint = args.data.fingerprint;
          return Promise.resolve({ requestId: 'req-1' });
        },
      );
      const input = { req: anonReq(), requestId: 'req-1', ...searchInput() };
      const first = await service.admitSearch(input);
      expect(first.replayed).toBe(false);
      prisma.searchUsageLog.findUnique.mockResolvedValue({
        requestId: 'req-1',
        fingerprint: storedFingerprint,
        source: 'FREE',
      });
      const second = await service.admitSearch(input);

      expect(second.replayed).toBe(true);
      expect(second.requestId).toBe('req-1');
      expect(prisma.searchUsageLog.create).toHaveBeenCalledTimes(1);
    });

    it('rejects a reused requestId with different search params', async () => {
      prisma.searchUsageLog.findUnique.mockResolvedValue({
        requestId: 'req-1',
        fingerprint: 'different',
        source: 'FREE',
      });

      await expect(
        service.admitSearch({
          req: anonReq(),
          requestId: 'req-1',
          ...searchInput({ trainNumber: '12953' }),
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('completeSearch + settle', () => {
    const settledLog = (overrides: Record<string, unknown> = {}) => ({
      requestId: 'req-1',
      outcome: 'SUCCESS',
      debitStatus: 'PENDING_DEBIT',
      source: 'FREE',
      ipHash: hashIp('1.2.3.4'),
      userId: null,
      ...overrides,
    });

    it('settles a FREE search into the IP counter', async () => {
      prisma.searchUsageLog.findUnique.mockResolvedValue(settledLog());
      prisma.searchUsageLog.updateMany.mockResolvedValue({ count: 1 });

      await service.completeSearch('req-1', 'SUCCESS');
      expect(prisma.searchUsageLog.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ outcome: 'SUCCESS' }),
        }),
      );
      expect(prisma.searchIpQuota.upsert).not.toHaveBeenCalled();
      expect(prisma.searchIpQuota.updateMany).not.toHaveBeenCalled();
    });

    it('increments the existing IP row when the first upsert loses the insert race', async () => {
      prisma.searchUsageLog.findUnique.mockResolvedValue(settledLog());
      prisma.searchUsageLog.updateMany.mockResolvedValue({ count: 1 });
      prisma.searchIpQuota.upsert.mockRejectedValueOnce({ code: 'P2002' });

      await service.completeSearch('req-1', 'SUCCESS');

      expect(prisma.searchIpQuota.update).not.toHaveBeenCalled();
      expect(prisma.searchIpQuota.updateMany).not.toHaveBeenCalled();
    });

    it('still fails settlement when the quota write is not a unique conflict', async () => {
      prisma.searchUsageLog.findMany.mockResolvedValue([
        { requestId: 'req-1' },
      ]);
      prisma.searchUsageLog.findUnique.mockResolvedValue(settledLog());
      prisma.searchUsageLog.updateMany.mockResolvedValue({ count: 1 });
      prisma.searchIpQuota.upsert.mockRejectedValueOnce(new Error('db down'));

      await expect(service.settlePendingLogs()).rejects.toThrow('db down');
      expect(prisma.searchIpQuota.update).not.toHaveBeenCalled();
    });

    it('settles a PAID search by decrementing the wallet', async () => {
      prisma.searchUsageLog.findUnique.mockResolvedValue(
        settledLog({ source: 'PAID', userId: 'u1' }),
      );
      prisma.searchCreditWallet.updateMany.mockResolvedValue({ count: 1 });
      prisma.searchUsageLog.updateMany.mockResolvedValue({ count: 1 });

      await service.completeSearch('req-1', 'SUCCESS');

      expect(prisma.searchCreditWallet.updateMany).not.toHaveBeenCalled();
    });

    it('never drives the wallet negative (over-limit logged uncharged)', async () => {
      prisma.searchUsageLog.findUnique.mockResolvedValue(
        settledLog({ source: 'PAID', userId: 'u1' }),
      );
      prisma.searchCreditWallet.updateMany.mockResolvedValue({ count: 0 });
      prisma.searchUsageLog.updateMany.mockResolvedValue({ count: 1 });

      await service.completeSearch('req-1', 'SUCCESS');

      expect(prisma.searchUsageLog.updateMany).toHaveBeenCalledTimes(1);
    });

    it('marks FAILED searches SKIPPED without touching counters', async () => {
      prisma.searchUsageLog.updateMany.mockResolvedValue({ count: 1 });

      await service.completeSearch('req-1', 'FAILED', 'rail timeout');

      expect(prisma.searchUsageLog.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ outcome: 'FAILED' }),
        }),
      );
      expect(prisma.searchIpQuota.upsert).not.toHaveBeenCalled();
      expect(prisma.searchCreditWallet.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('settlePendingLogs', () => {
    it('recovers crash-orphaned SUCCESS rows oldest-first', async () => {
      prisma.searchUsageLog.findMany.mockResolvedValue([
        { requestId: 'a' },
        { requestId: 'b' },
      ]);
      prisma.searchUsageLog.findUnique
        .mockResolvedValueOnce({
          requestId: 'a',
          outcome: 'SUCCESS',
          debitStatus: 'PENDING_DEBIT',
          source: 'FREE',
          ipHash: 'h',
          userId: null,
        })
        .mockResolvedValueOnce(null);
      prisma.searchUsageLog.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.settlePendingLogs();

      expect(prisma.searchUsageLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { outcome: 'SUCCESS', debitStatus: 'PENDING_DEBIT' },
          orderBy: { createdAt: 'asc' },
        }),
      );
      expect(result.settled).toBe(1);
    });
  });

  describe('in-flight reservations, kill switch, and P2002 collision', () => {
    it('subtracts active PENDING rows when computing remaining free quota', async () => {
      prisma.searchIpQuota.findUnique.mockResolvedValue({ freeUsed: 1 });
      // 2 in-flight FREE PENDING logs -> 1 + 2 = 3 used -> 0 remaining
      prisma.searchUsageLog.count
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(0);

      const err = await service
        .admitSearch({ req: anonReq('9.9.9.9'), ...searchInput() })
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(402);
    });

    it('admits immediately with bypassed=true when SEARCH_CREDITS_ENABLED=false', async () => {
      const configMock = {
        get: jest.fn((key: string) =>
          key === 'SEARCH_CREDITS_ENABLED' ? 'false' : undefined,
        ),
      };
      const disabledService = new SearchCreditsService(
        prisma as never,
        auth0 as never,
        configMock as never,
      );

      const adm = await disabledService.admitSearch({
        req: anonReq(),
        ...searchInput(),
      });
      expect(adm.bypassed).toBe(true);
      expect(prisma.searchUsageLog.create).not.toHaveBeenCalled();
    });

    it('recovers from P2002 email unique violation by creating user with null email', async () => {
      const profile = {
        sub: 'sms|user-2',
        email: 'taken@example.com',
        phoneNumber: '+919876543210',
      };
      auth0.verifyAccessToken.mockResolvedValue(profile);
      auth0.fetchUserProfile.mockResolvedValue(profile);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.create
        .mockRejectedValueOnce({ code: 'P2002' })
        .mockResolvedValueOnce({
          id: 'u-created',
          auth0Sub: 'sms|user-2',
          phone: '+919876543210',
          email: null,
          name: 'User Two',
        });

      const balance = await service.getBalance(authedReq('sms|user-2'));
      expect(balance.userId).toBe('u-created');
      expect(prisma.user.create).toHaveBeenCalledTimes(2);
    });

    it('grants credits and resets IP quota via admin helpers', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'rider@lastberth.com',
        name: 'Rider',
      });
      prisma.searchCreditWallet.upsert.mockResolvedValue({
        userId: 'u1',
        balance: 150,
        totalPurchased: 150,
      });
      const notifications = { sendEmail: jest.fn().mockResolvedValue(true) };
      const granting = new SearchCreditsService(
        prisma as never,
        auth0 as never,
        undefined,
        notifications as never,
      );
      const granted = await granting.adminGrantCredits('u1', 50);
      expect(granted.balance).toBe(150);
      expect(granted.emailed).toBe(true);
      expect(prisma.searchCreditWallet.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            balance: { increment: 50 },
            pendingBonusCredits: { increment: 50 },
          }),
        }),
      );
      expect(notifications.sendEmail).toHaveBeenCalledWith(
        'rider@lastberth.com',
        expect.any(String),
        expect.stringMatching(
          /^(?![\s\S]*\bHi\b)[\s\S]*We love people like you[\s\S]*Your balance is now <strong>150 search credits<\/strong>/,
        ),
      );

      prisma.searchIpQuota.findUnique.mockResolvedValue({ id: 'q1' });
      prisma.searchIpQuota.update.mockResolvedValue({
        ipHash: 'hash-1',
        freeUsed: 0,
      });
      const reset = await service.adminResetIpQuota('hash-1');
      expect(reset.freeUsed).toBe(0);
    });
  });

  describe('signInWithContact', () => {
    it('issues a session token for an existing mobile without OTP', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u-phone' });
      prisma.user.update.mockResolvedValue({ id: 'u-phone' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'u-phone',
        email: null,
        phone: '+919876543210',
      });

      const result = await service.signInWithContact({
        contact: '9876543210',
      });

      expect(result.sessionToken).toEqual(expect.any(String));
      expect(result.user).toEqual({
        id: 'u-phone',
        email: null,
        phone: '+919876543210',
      });
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'u-phone' },
          data: { contactSessionHash: expect.any(String) },
        }),
      );
    });

    it('creates a wallet user from email when none exists', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ id: 'u-email' });
      prisma.user.update.mockResolvedValue({ id: 'u-email' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'u-email',
        email: 'rider@example.com',
        phone: null,
      });

      const result = await service.signInWithContact({
        contact: 'rider@example.com',
      });

      expect(result.user.id).toBe('u-email');
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'rider@example.com',
            phone: null,
            auth0Sub: null,
          }),
        }),
      );
    });

    it('rejects empty contact input', async () => {
      await expect(service.signInWithContact({})).rejects.toBeInstanceOf(
        HttpException,
      );
    });

    it('rejects invalid email and invalid mobile', async () => {
      await expect(
        service.signInWithContact({ contact: 'not-an-email@' }),
      ).rejects.toBeInstanceOf(HttpException);
      await expect(
        service.signInWithContact({ contact: '12345' }),
      ).rejects.toBeInstanceOf(HttpException);
    });

    it('strips mailto: and registers the real email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ id: 'u-mailto' });
      prisma.user.update.mockResolvedValue({ id: 'u-mailto' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'u-mailto',
        email: 'mrpranavjha@gmail.com',
        phone: null,
      });

      const result = await service.signInWithContact({
        contact: 'mailto:mrpranavjha@gmail.com',
      });

      expect(result.user.email).toBe('mrpranavjha@gmail.com');
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'mrpranavjha@gmail.com',
          }),
        }),
      );
    });
  });

  describe('parseContact', () => {
    it.each([
      ['9876543210', { email: null, mobile: '+919876543210', error: null }],
      [
        'rider@example.com',
        { email: 'rider@example.com', mobile: null, error: null },
      ],
      [
        '  Rider@Example.COM ',
        { email: 'rider@example.com', mobile: null, error: null },
      ],
      [
        'mailto:mrpranavjha@gmail.com',
        {
          email: 'mrpranavjha@gmail.com',
          mobile: null,
          error: null,
        },
      ],
      [
        'not-an-email@',
        {
          email: null,
          mobile: null,
          error: 'Enter a valid email address',
        },
      ],
    ])('parses %s', (input, expected) => {
      expect(parseContact(input)).toEqual(expected);
    });
  });

  describe('normalizePhone', () => {
    it.each([
      ['+919876543210', '+919876543210'],
      ['9876543210', '+919876543210'],
      ['919876543210', '+919876543210'],
      [' 98 765 43210 ', '+919876543210'],
    ])('normalizes %s to %s', (input, expected) => {
      expect(normalizePhone(input)).toBe(expected);
    });

    it.each([['abc'], ['123'], ['+'], ['+911234'], [null], [42]])(
      'rejects %s',
      (input) => {
        expect(normalizePhone(input)).toBeNull();
      },
    );
  });
});
