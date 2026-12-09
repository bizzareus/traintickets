import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { SearchCreditsController } from './search-credits.controller';

jest.mock('../common/admin-auth', () => ({
  ADMIN_PASSWORD_HEADER: 'x-admin-password',
  assertAdminAuth: jest.fn(({ headerPw }: { headerPw?: string }) => {
    if (headerPw !== 'secret-pw') {
      throw new UnauthorizedException('Admin auth required');
    }
  }),
}));

describe('SearchCreditsController', () => {
  const makeController = () => {
    const credits = {
      getBalance: jest.fn().mockResolvedValue({
        userId: 'u1',
        freeUsed: 3,
        freeRemaining: 0,
        paidBalance: 98,
        totalPurchased: 100,
        enforced: true,
        adminBypass: false,
        user: {
          id: 'u1',
          email: 'a@b.com',
          phone: '+919876543210',
          name: 'Rider',
        },
      }),
      getUserHistory: jest.fn().mockResolvedValue({
        balance: 98,
        totalPurchased: 100,
        purchases: [],
        searches: [],
      }),
      admitSearch: jest.fn().mockResolvedValue({
        requestId: 'req-1',
        source: 'PAID',
        freeRemaining: 0,
        paidBalance: 98,
        replayed: false,
        bypassed: false,
      }),
      completeSearch: jest.fn().mockResolvedValue({ ok: true }),
      signInWithContact: jest.fn().mockResolvedValue({
        sessionToken: 'sess-1',
        user: { id: 'u1', email: 'a@b.com', phone: '+919876543210' },
      }),
      signOutContact: jest.fn().mockResolvedValue(undefined),
      adminOverview: jest.fn().mockResolvedValue({ enforced: true }),
      adminGrantCredits: jest
        .fn()
        .mockResolvedValue({ userId: 'u1', balance: 198 }),
      adminResetIpQuota: jest
        .fn()
        .mockResolvedValue({ ipHash: 'h1', freeUsed: 0 }),
    };
    const purchases = {
      createPurchase: jest
        .fn()
        .mockResolvedValue({ purchaseRef: 'SC-1', payUrl: 'https://pay' }),
      getStatus: jest.fn().mockResolvedValue({ status: 'PAID' }),
      verify: jest.fn().mockResolvedValue({ status: 'PAID' }),
      handleMuzoboxCallback: jest.fn().mockResolvedValue({ received: true }),
    };
    return {
      controller: new SearchCreditsController(
        credits as never,
        purchases as never,
      ),
      credits,
      purchases,
    };
  };

  it('does not expose any client-callable /complete endpoint', () => {
    const proto = SearchCreditsController.prototype as unknown as Record<
      string,
      unknown
    >;
    expect(proto.complete).toBeUndefined();
  });

  it('returns wallet balance, user profile, and enforcement metadata', async () => {
    const { controller } = makeController();
    const res = await controller.balance({} as Request);
    expect(res).toMatchObject({
      authenticated: true,
      paidBalance: 98,
      totalPurchased: 100,
      enforced: true,
      adminBypass: false,
    });
  });

  it('treats anonymous balance (no userId) as unauthenticated', async () => {
    const { controller, credits } = makeController();
    credits.getBalance.mockResolvedValueOnce({
      userId: null,
      guest: false,
      freeUsed: 0,
      freeRemaining: 3,
      paidBalance: 0,
      totalPurchased: 0,
      enforced: true,
      adminBypass: false,
      user: null,
    });
    const res = await controller.balance({} as Request);
    expect(res.authenticated).toBe(false);
  });

  it('signs in and out via contact session endpoints', async () => {
    const { controller, credits } = makeController();
    await expect(
      controller.signIn({ contactMobile: '9876543210' }),
    ).resolves.toMatchObject({ sessionToken: 'sess-1' });
    expect(credits.signInWithContact).toHaveBeenCalledWith({
      contactMobile: '9876543210',
    });

    await expect(controller.signOut({} as Request)).resolves.toEqual({
      ok: true,
    });
    expect(credits.signOutContact).toHaveBeenCalled();
  });

  it('skips completeSearch in /admit when admission is bypassed (kill-switch/admin)', async () => {
    const { controller, credits } = makeController();
    credits.admitSearch.mockResolvedValueOnce({
      requestId: 'req-bypass',
      source: 'FREE',
      freeRemaining: 3,
      paidBalance: 0,
      replayed: false,
      bypassed: true,
    });

    const res = await controller.admit({} as Request, {
      trainNumber: '12951',
      from: 'NDLS',
      to: 'MMCT',
      date: '2026-12-01',
      markCompleted: true,
    });
    expect(res.bypassed).toBe(true);
    expect(credits.completeSearch).not.toHaveBeenCalled();
  });

  it('validates /admit inputs cleanly', async () => {
    const { controller } = makeController();
    await expect(
      controller.admit({} as Request, {
        trainNumber: '',
        from: 'NDLS',
        to: 'MMCT',
        date: '2026-12-01',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('gates admin routes through assertAdminAuth and forwards operations', async () => {
    const { controller, credits } = makeController();
    await expect(
      controller.adminOverview(undefined, {} as Request),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(
      controller.adminGrantCredits('secret-pw', {} as Request, 'u1', {
        credits: 100,
      }),
    ).resolves.toMatchObject({ balance: 198 });
    expect(credits.adminGrantCredits).toHaveBeenCalledWith('u1', 100);

    await expect(
      controller.adminResetIpQuota('secret-pw', {} as Request, 'h1'),
    ).resolves.toMatchObject({ freeUsed: 0 });
    expect(credits.adminResetIpQuota).toHaveBeenCalledWith('h1');
  });
});
