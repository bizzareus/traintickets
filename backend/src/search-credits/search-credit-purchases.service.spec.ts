import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { signCreditCheckoutToken } from './credit-checkout-link';
import { SearchCreditPurchasesService } from './search-credit-purchases.service';
import {
  DEFAULT_SEARCH_CREDIT_OFFER,
  parseSearchCreditBonus,
} from './search-credits-bonus';
import {
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
  SEARCH_CREDITS_BONUS_FLAG_KEY,
  SEARCH_CREDITS_PRICING_FLAG_KEY,
} from './search-credits.constants';

const mockReq = (ip = '1.2.3.4'): Request =>
  ({ ip, headers: {} }) as unknown as Request;

function makeDeps() {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
    searchCreditWallet: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    searchCreditPurchase: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) =>
    fn(prisma),
  );

  const config = {
    get: jest.fn((key: string) => {
      const env: Record<string, string> = {
        API_URL: 'https://api.lastberth.com',
        MUZOBOX_BASE_URL: 'https://muzobox.test',
        MUZOBOX_SECRET_KEY: 'mz-secret',
      };
      return env[key];
    }),
  };

  const credits = {
    resolveUser: jest.fn().mockResolvedValue({ userId: 'u1', guest: false }),
    purchaseActor: jest.fn().mockResolvedValue({ userId: 'u1' }),
  };

  const analytics = {
    capture: jest.fn(),
    getFeatureFlagPayload: jest.fn().mockResolvedValue(null),
    getFeatureFlagForUser: jest.fn().mockResolvedValue(null),
    isFeatureFlagEnabled: jest.fn().mockResolvedValue(false),
  };
  const notifications = {
    sendEmail: jest.fn().mockResolvedValue(true),
    monitoringAdminEmail: 'me@kartikarora.in',
  };

  const service = new SearchCreditPurchasesService(
    prisma as never,
    config as never,
    credits as never,
    analytics as never,
    notifications as never,
  );

  const muzobox = {
    post: jest.fn(),
    get: jest.fn(),
  };
  (service as unknown as { muzobox: typeof muzobox }).muzobox = muzobox;

  return {
    prisma,
    config,
    credits,
    analytics,
    notifications,
    service,
    muzobox,
  };
}

describe('parseSearchCreditBonus', () => {
  it('reads bonus and reason, and treats 0 as no bonus', () => {
    expect(
      parseSearchCreditBonus({
        price: 150,
        credits: 80,
        bonus: 100,
        reason: 'Diwali Sale',
      }),
    ).toEqual({
      price: 150,
      credits: 80,
      bonus: 100,
      reason: 'Diwali Sale',
    });
    expect(parseSearchCreditBonus({ bonus: 0, reason: 'Diwali Sale' })).toEqual(
      {
        price: CREDIT_PACK_PRICE_INR,
        credits: CREDIT_PACK_QUANTITY,
        bonus: 0,
        reason: '',
      },
    );
    expect(
      parseSearchCreditBonus('{"bonus": 25, "reason": "Black Friday Sale"}'),
    ).toEqual({
      price: CREDIT_PACK_PRICE_INR,
      credits: CREDIT_PACK_QUANTITY,
      bonus: 25,
      reason: 'Black Friday Sale',
    });
    expect(parseSearchCreditBonus(null)).toEqual(DEFAULT_SEARCH_CREDIT_OFFER);
  });
});

describe('SearchCreditPurchasesService', () => {
  it('reuses a fresh pending purchase link idempotently instead of creating duplicates', async () => {
    const { prisma, service, muzobox } = makeDeps();
    prisma.searchCreditPurchase.findFirst.mockResolvedValue({
      purchaseRef: 'SC-REUSE',
      payUrl: 'https://muzobox.test/pay/reuse',
      amount: CREDIT_PACK_PRICE_INR,
      creditQuantity: CREDIT_PACK_QUANTITY,
      bonusCredits: DEFAULT_SEARCH_CREDIT_OFFER.bonus,
      bonusReason: DEFAULT_SEARCH_CREDIT_OFFER.reason,
    });

    const res = await service.createPurchase(mockReq(), {
      contactEmail: 'rider@lastberth.com',
    });
    expect(res).toEqual({
      purchaseRef: 'SC-REUSE',
      payUrl: 'https://muzobox.test/pay/reuse',
      amount: CREDIT_PACK_PRICE_INR,
      credits: CREDIT_PACK_QUANTITY,
      bonusCredits: DEFAULT_SEARCH_CREDIT_OFFER.bonus,
      bonusReason: DEFAULT_SEARCH_CREDIT_OFFER.reason,
      currency: 'INR',
    });
    expect(muzobox.post).not.toHaveBeenCalled();
  });

  it('does not reuse a pending link for a different pack', async () => {
    const { prisma, service, muzobox, analytics } = makeDeps();
    analytics.getFeatureFlagForUser.mockResolvedValue({
      enabled: true,
      variant: 'mid_bonus',
      payload: { price: 149, credits: 20, bonus: 10, reason: 'Bonus pack' },
    });
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-new',
      purchaseRef: 'SC-NEWPACK',
      amount: 149,
    });
    prisma.user.findUnique.mockResolvedValue(null);
    muzobox.post.mockRejectedValueOnce(new Error('timeout'));

    await expect(
      service.createPurchase(mockReq(), { posthogDistinctId: 'browser-1' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(prisma.searchCreditPurchase.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          amount: 149,
          creditQuantity: 30,
          bonusCredits: 10,
        }),
      }),
    );
    expect(prisma.searchCreditPurchase.create).toHaveBeenCalled();
  });

  it('validates contact details and requires a mobile number for guests', async () => {
    const { credits, service } = makeDeps();
    await expect(
      service.createPurchase(mockReq(), { contactEmail: 'not-an-email' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    credits.resolveUser.mockResolvedValueOnce(null);
    await expect(
      service.createPurchase(mockReq(), { contactEmail: 'a@b.com' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    credits.resolveUser.mockResolvedValueOnce(null);
    await expect(
      service.createPurchase(mockReq(), { contactMobile: '123' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('opens a guest checkout on a new or existing mobile without OTP', async () => {
    const { prisma, service, muzobox, credits } = makeDeps();
    credits.resolveUser.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'guest-1' });
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-guest',
      purchaseRef: 'SC-GUEST',
      amount: CREDIT_PACK_PRICE_INR,
    });
    prisma.searchCreditPurchase.update.mockResolvedValue({});
    muzobox.post.mockImplementation(
      async (_url: string, body: { amount: number; referenceId: string }) => ({
        data: {
          id: 'pay-1',
          payUrl: 'https://muzobox.test/pay/guest',
          amount: body.amount,
          referenceId: body.referenceId,
        },
      }),
    );

    const created = await service.createPurchase(mockReq(), {
      contactMobile: '9876543210',
    });
    expect(created.needsSignIn).toBe(false);
    expect(created.guestToken).toEqual(expect.any(String));
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          phone: '+919876543210',
          auth0Sub: null,
        }),
      }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'guest-1' },
        data: expect.objectContaining({
          contactSessionHash: expect.any(String),
        }),
      }),
    );

    credits.resolveUser.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValueOnce({ id: 'member-1' });
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-member',
      purchaseRef: 'SC-MEMBER',
      amount: CREDIT_PACK_PRICE_INR,
    });
    const existing = await service.createPurchase(mockReq(), {
      contactMobile: '9876543210',
    });
    expect(existing.needsSignIn).toBe(false);
    expect(prisma.searchCreditPurchase.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'member-1' }),
      }),
    );
  });

  it('locks a PostHog bonus payload into the checkout and skips a zero bonus', async () => {
    const { prisma, service, muzobox, analytics } = makeDeps();
    // Bonus sale only applies when the pricing experiment is confirmed off.
    analytics.isFeatureFlagEnabled.mockResolvedValue(false);
    analytics.getFeatureFlagPayload.mockResolvedValue({
      price: 100,
      credits: 100,
      bonus: 100,
      reason: 'Diwali Sale',
    });
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-bonus',
      purchaseRef: 'SC-BONUS',
      amount: CREDIT_PACK_PRICE_INR,
    });
    prisma.user.findUnique.mockResolvedValue(null);
    muzobox.post.mockRejectedValueOnce(new Error('timeout'));

    await expect(service.createPurchase(mockReq(), {})).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(analytics.getFeatureFlagForUser).not.toHaveBeenCalled();
    expect(analytics.isFeatureFlagEnabled).toHaveBeenCalledWith(
      SEARCH_CREDITS_PRICING_FLAG_KEY,
    );
    expect(analytics.getFeatureFlagPayload).toHaveBeenCalledWith(
      SEARCH_CREDITS_BONUS_FLAG_KEY,
    );
    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 100,
          creditQuantity: 200,
          bonusCredits: 100,
          bonusReason: 'Diwali Sale',
        }),
      }),
    );
  });

  it.each([true, null])(
    'does not bill the ₹200 sale flag when pricing experiment enabled=%s',
    async (pricingLive) => {
      const { prisma, service, muzobox, analytics } = makeDeps();
      analytics.isFeatureFlagEnabled.mockResolvedValue(pricingLive);
      analytics.getFeatureFlagPayload.mockResolvedValue({
        price: 200,
        credits: 25,
        bonus: 25,
        reason: 'Year End Sale',
      });
      prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
      prisma.searchCreditPurchase.create.mockResolvedValue({
        id: 'p-default',
        purchaseRef: 'SC-DEFAULT',
        amount: CREDIT_PACK_PRICE_INR,
      });
      prisma.user.findUnique.mockResolvedValue(null);
      muzobox.post.mockRejectedValueOnce(new Error('timeout'));

      await expect(
        service.createPurchase(mockReq(), {}),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);

      expect(analytics.getFeatureFlagPayload).not.toHaveBeenCalled();
      expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amount: CREDIT_PACK_PRICE_INR,
            creditQuantity: CREDIT_PACK_QUANTITY,
            bonusCredits: DEFAULT_SEARCH_CREDIT_OFFER.bonus,
            bonusReason: DEFAULT_SEARCH_CREDIT_OFFER.reason,
            pricingVariant: null,
          }),
        }),
      );
    },
  );

  it('keeps catalog defaults when a browser id misses experiment assignment', async () => {
    const { prisma, service, muzobox, analytics } = makeDeps();
    analytics.getFeatureFlagForUser.mockResolvedValue(null);
    analytics.getFeatureFlagPayload.mockResolvedValue({
      price: 200,
      credits: 25,
      bonus: 25,
      reason: 'Year End Sale',
    });
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-miss',
      purchaseRef: 'SC-MISS',
      amount: CREDIT_PACK_PRICE_INR,
    });
    prisma.user.findUnique.mockResolvedValue(null);
    muzobox.post.mockRejectedValueOnce(new Error('timeout'));

    await expect(
      service.createPurchase(mockReq(), { posthogDistinctId: 'browser-miss' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(analytics.getFeatureFlagPayload).not.toHaveBeenCalled();
    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: CREDIT_PACK_PRICE_INR,
          creditQuantity: CREDIT_PACK_QUANTITY,
          bonusCredits: DEFAULT_SEARCH_CREDIT_OFFER.bonus,
          bonusReason: DEFAULT_SEARCH_CREDIT_OFFER.reason,
          posthogDistinctId: 'browser-miss',
          pricingVariant: null,
        }),
      }),
    );
  });

  it('charges the experiment variant for the browser distinct id', async () => {
    const { prisma, service, muzobox, analytics } = makeDeps();
    analytics.getFeatureFlagForUser.mockResolvedValue({
      enabled: true,
      variant: 'starter',
      payload: {
        price: 99,
        credits: 15,
        bonus: 5,
        reason: 'Starter pack',
      },
    });
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-variant',
      purchaseRef: 'SC-VARIANT',
      amount: 99,
    });
    prisma.user.findUnique.mockResolvedValue(null);
    muzobox.post.mockRejectedValueOnce(new Error('timeout'));

    await expect(
      service.createPurchase(mockReq(), {
        contactEmail: 'Rider@Lastberth.com',
        posthogDistinctId: 'anon-device',
        posthogAnonDistinctId: 'anon-device',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(analytics.getFeatureFlagForUser).toHaveBeenCalledWith(
      SEARCH_CREDITS_PRICING_FLAG_KEY,
      'anon-device',
      'anon-device',
    );
    expect(analytics.getFeatureFlagPayload).not.toHaveBeenCalled();
    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 99,
          creditQuantity: 20,
          bonusCredits: 5,
          bonusReason: 'Starter pack',
          posthogDistinctId: 'anon-device',
          pricingVariant: 'starter',
        }),
      }),
    );
  });

  it('creates a new purchase via Muzobox and marks FAILED if Muzobox fails', async () => {
    const { prisma, service, muzobox } = makeDeps();
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p1',
      purchaseRef: 'SC-NEW',
      amount: CREDIT_PACK_PRICE_INR,
    });
    prisma.user.findUnique.mockResolvedValue({
      phone: '+919876543210',
      email: 'a@b.com',
      name: 'Rider',
    });
    muzobox.post.mockRejectedValueOnce(new Error('timeout'));

    await expect(service.createPurchase(mockReq(), {})).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(prisma.searchCreditPurchase.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { status: 'FAILED' },
    });
    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: CREDIT_PACK_PRICE_INR,
          creditQuantity: CREDIT_PACK_QUANTITY,
          bonusCredits: DEFAULT_SEARCH_CREDIT_OFFER.bonus,
          bonusReason: DEFAULT_SEARCH_CREDIT_OFFER.reason,
        }),
      }),
    );
  });

  it('creates a discounted offer with the same credits and bonus at 20% off', async () => {
    const { prisma, service, muzobox } = makeDeps();
    prisma.searchCreditPurchase.create.mockResolvedValue({ id: 'offer1' });
    prisma.user.findUnique.mockResolvedValue(null);
    muzobox.post.mockImplementation(
      (_url: string, body: { amount: number; referenceId: string }) =>
        Promise.resolve({
          data: {
            id: 'mz1',
            payUrl: 'https://muzobox.test/pay/offer',
            amount: body.amount,
            referenceId: body.referenceId,
          },
        }),
    );

    const offer = await service.createDiscountedOffer({
      userId: 'u1',
      originIpHash: 'ip-hash',
      contactEmail: null,
      contactMobile: null,
      amount: 100,
      creditQuantity: 200,
      bonusCredits: 100,
      bonusReason: 'Diwali Sale',
    });

    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        amount: 80,
        creditQuantity: 200,
        bonusCredits: 100,
        originIpHash: 'ip-hash',
      }),
    });
    expect(muzobox.post).toHaveBeenCalledWith(
      'proxy-payments/create-link',
      expect.objectContaining({ amount: 80 }),
      expect.anything(),
    );
    expect(offer).toMatchObject({
      id: 'offer1',
      payUrl: 'https://muzobox.test/pay/offer',
      amount: 80,
    });
  });

  it('applies 20% off server-side when exitDiscount is requested and does not reuse full-price pending links', async () => {
    const { prisma, service, muzobox, analytics } = makeDeps();
    analytics.getFeatureFlagForUser.mockResolvedValue({
      enabled: true,
      variant: 'mid_bonus',
      payload: { price: 149, credits: 20, bonus: 10, reason: 'Bonus pack' },
    });
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-exit',
      purchaseRef: 'SC-EXIT',
      amount: 119,
    });
    prisma.searchCreditPurchase.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue(null);
    muzobox.post.mockImplementation(
      (_url: string, body: { amount: number; referenceId: string }) =>
        Promise.resolve({
          data: {
            id: 'mz-exit',
            payUrl: 'https://muzobox.test/pay/exit',
            amount: body.amount,
            referenceId: body.referenceId,
          },
        }),
    );

    const created = await service.createPurchase(mockReq(), {
      posthogDistinctId: 'browser-exit',
      exitDiscount: true,
    });

    expect(prisma.searchCreditPurchase.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'u1',
          exitDiscountApplied: true,
          status: { in: ['PENDING', 'PAID'] },
        }),
      }),
    );
    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 119,
          creditQuantity: 30,
          bonusCredits: 10,
          bonusReason: 'Bonus pack',
          pricingVariant: 'mid_bonus',
          exitDiscountApplied: true,
        }),
      }),
    );
    expect(created).toMatchObject({
      amount: 119,
      credits: 30,
      bonusCredits: 10,
      payUrl: 'https://muzobox.test/pay/exit',
    });
  });

  it('rejects exitDiscount once already PAID and handles in-flight or stale PENDING exit checkouts', async () => {
    const { prisma, service, muzobox } = makeDeps();

    // Already PAID -> 400 BadRequest
    prisma.searchCreditPurchase.findFirst.mockResolvedValueOnce({
      id: 'p-paid-exit',
      status: 'PAID',
      createdAt: new Date(),
    });
    await expect(
      service.createPurchase(mockReq(), { exitDiscount: true }),
    ).rejects.toBeInstanceOf(BadRequestException);

    // In-flight PENDING (no payUrl yet, <60s) -> 409 Conflict (not "already used")
    prisma.searchCreditPurchase.findFirst.mockResolvedValueOnce({
      id: 'p-inflight-exit',
      status: 'PENDING',
      payUrl: null,
      createdAt: new Date(),
    });
    await expect(
      service.createPurchase(mockReq(), { exitDiscount: true }),
    ).rejects.toBeInstanceOf(ConflictException);

    // Stale unpaid PENDING (>15m with payUrl, Muzobox still pending) -> resumes existing link
    const staleRow = {
      id: 'p-stale-exit',
      purchaseRef: 'SC-STALE-EXIT',
      userId: 'u1',
      status: 'PENDING',
      payUrl: 'https://muzobox.test/pay/stale-exit',
      muzoboxPaymentId: 'mz-stale',
      amount: 79,
      creditQuantity: 20,
      bonusCredits: 5,
      bonusReason: 'Starter pack',
      createdAt: new Date(Date.now() - 30 * 60_000),
    };
    prisma.searchCreditPurchase.findFirst.mockResolvedValueOnce(staleRow);
    prisma.searchCreditWallet.findUnique.mockResolvedValue({
      balance: 0,
      totalPurchased: 0,
    });
    muzobox.get.mockResolvedValueOnce({
      data: {
        referenceId: 'SC-STALE-EXIT',
        amount: 79,
        status: 'pending',
      },
    });
    const resumed = await service.createPurchase(mockReq(), {
      exitDiscount: true,
    });
    expect(resumed).toMatchObject({
      purchaseRef: 'SC-STALE-EXIT',
      payUrl: 'https://muzobox.test/pay/stale-exit',
      amount: 79,
    });
    expect(prisma.searchCreditPurchase.create).not.toHaveBeenCalled();

    // Pending exit link with a different pack -> resume the stored checkout
    const differentPackRow = {
      ...staleRow,
      id: 'p-old-pack',
      purchaseRef: 'SC-OLD-PACK',
      payUrl: 'https://muzobox.test/pay/old-pack',
      muzoboxPaymentId: 'mz-old-pack',
      amount: 160,
      creditQuantity: 50,
      bonusCredits: 25,
      createdAt: new Date(),
    };
    prisma.searchCreditPurchase.findFirst.mockResolvedValueOnce(
      differentPackRow,
    );
    muzobox.get.mockResolvedValueOnce({
      data: { referenceId: 'SC-OLD-PACK', amount: 160, status: 'created' },
    });

    const resumedMismatch = await service.createPurchase(mockReq(), {
      exitDiscount: true,
    });
    expect(muzobox.get).toHaveBeenCalled();
    expect(prisma.searchCreditPurchase.updateMany).not.toHaveBeenCalledWith({
      where: { id: 'p-old-pack', status: 'PENDING' },
      data: { status: 'FAILED' },
    });
    expect(prisma.searchCreditPurchase.create).not.toHaveBeenCalled();
    expect(resumedMismatch).toMatchObject({
      purchaseRef: 'SC-OLD-PACK',
      amount: 160,
      credits: 50,
      payUrl: 'https://muzobox.test/pay/old-pack',
    });
  });

  it('resumes a mismatched exit checkout when Muzobox status cannot be confirmed', async () => {
    const { prisma, service, muzobox } = makeDeps();
    prisma.searchCreditPurchase.findFirst.mockResolvedValueOnce({
      id: 'p-unconfirmed-exit',
      purchaseRef: 'SC-UNCONFIRMED-EXIT',
      userId: 'u1',
      status: 'PENDING',
      payUrl: 'https://muzobox.test/pay/unconfirmed',
      muzoboxPaymentId: 'mz-unconfirmed',
      amount: 119,
      creditQuantity: 30,
      bonusCredits: 10,
      bonusReason: 'Bonus pack',
      createdAt: new Date(),
    });
    prisma.searchCreditWallet.findUnique.mockResolvedValue({
      balance: 0,
      totalPurchased: 0,
    });
    muzobox.get.mockRejectedValueOnce(new Error('Muzobox timeout'));

    const resumed = await service.createPurchase(mockReq(), {
      exitDiscount: true,
    });
    expect(resumed).toMatchObject({
      purchaseRef: 'SC-UNCONFIRMED-EXIT',
      payUrl: 'https://muzobox.test/pay/unconfirmed',
      amount: 119,
      credits: 30,
    });
    expect(prisma.searchCreditPurchase.updateMany).not.toHaveBeenCalled();
    expect(prisma.searchCreditPurchase.create).not.toHaveBeenCalled();
  });

  it('opens a new exit checkout at the current pack after a mismatched link fails', async () => {
    const { prisma, service, muzobox } = makeDeps();
    const failedRow = {
      id: 'p-failed-exit',
      purchaseRef: 'SC-FAILED-EXIT',
      userId: 'u1',
      status: 'FAILED',
      payUrl: 'https://muzobox.test/pay/failed-pack',
      muzoboxPaymentId: 'mz-failed-pack',
      amount: 119,
      creditQuantity: 30,
      bonusCredits: 10,
      bonusReason: 'Bonus pack',
      createdAt: new Date(),
    };
    prisma.searchCreditPurchase.findFirst.mockResolvedValueOnce({
      ...failedRow,
      status: 'PENDING',
    });
    prisma.searchCreditPurchase.findUnique.mockResolvedValue(failedRow);
    prisma.searchCreditPurchase.updateMany.mockResolvedValue({ count: 1 });
    prisma.searchCreditWallet.findUnique.mockResolvedValue({
      balance: 0,
      totalPurchased: 0,
    });
    prisma.searchCreditPurchase.create.mockResolvedValue({
      id: 'p-new-exit',
      purchaseRef: 'SC-NEW-EXIT',
      amount: 79,
    });
    prisma.searchCreditPurchase.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue(null);
    muzobox.get.mockResolvedValueOnce({
      data: {
        referenceId: 'SC-FAILED-EXIT',
        amount: 119,
        status: 'failed',
      },
    });
    muzobox.post.mockImplementation(
      (_url: string, body: { amount: number; referenceId: string }) =>
        Promise.resolve({
          data: {
            id: 'mz-new-exit',
            payUrl: 'https://muzobox.test/pay/new-exit',
            amount: body.amount,
            referenceId: body.referenceId,
          },
        }),
    );

    const created = await service.createPurchase(mockReq(), {
      exitDiscount: true,
    });
    expect(created).toMatchObject({
      amount: 79,
      credits: 20,
      payUrl: 'https://muzobox.test/pay/new-exit',
    });
    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 79,
          creditQuantity: 20,
          bonusCredits: 5,
          exitDiscountApplied: true,
        }),
      }),
    );
  });

  it('turns concurrent exitDiscount unique-index races into ConflictException', async () => {
    const { prisma, service } = makeDeps();
    prisma.searchCreditPurchase.findFirst.mockResolvedValue(null);
    prisma.searchCreditPurchase.create.mockRejectedValueOnce({ code: 'P2002' });

    await expect(
      service.createPurchase(mockReq(), { exitDiscount: true }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('grants credits atomically once on verify and ignores duplicate callbacks', async () => {
    const { prisma, service, muzobox, analytics, notifications } = makeDeps();
    const pendingRow = {
      id: 'p1',
      purchaseRef: 'SC-100',
      userId: 'u1',
      amount: CREDIT_PACK_PRICE_INR,
      creditQuantity: CREDIT_PACK_QUANTITY,
      currency: 'INR',
      status: 'PENDING',
      muzoboxPaymentId: 'mz-1',
      posthogDistinctId: 'ph-browser-1',
      pricingVariant: 'starter',
      paidAt: null,
    };
    const paidRow = {
      ...pendingRow,
      status: 'PAID',
      razorpayPaymentId: 'rzp-1',
      paidAt: new Date(),
    };

    prisma.searchCreditPurchase.findUnique
      .mockResolvedValueOnce(pendingRow) // findPurchase in verify()
      .mockResolvedValueOnce(pendingRow); // inside grantCredits $transaction
    prisma.searchCreditPurchase.updateMany.mockResolvedValue({ count: 1 });
    prisma.searchCreditWallet.upsert.mockResolvedValue({
      userId: 'u1',
      balance: 100,
    });
    prisma.searchCreditPurchase.findUniqueOrThrow.mockResolvedValue(paidRow);
    prisma.user.findUnique.mockResolvedValue({
      email: 'rider@lastberth.com',
      name: 'Rider',
    });
    prisma.searchCreditWallet.findUnique.mockResolvedValue({ balance: 100 });
    muzobox.get.mockResolvedValue({
      data: {
        referenceId: 'SC-100',
        amount: CREDIT_PACK_PRICE_INR,
        status: 'paid',
        razorpayPaymentId: 'rzp-1',
      },
    });

    const verified = await service.verify('SC-100', mockReq());
    expect(verified).toMatchObject({
      purchaseRef: 'SC-100',
      status: 'PAID',
      balance: 100,
    });
    expect(prisma.searchCreditWallet.upsert).toHaveBeenCalledTimes(1);
    expect(analytics.capture).toHaveBeenCalledTimes(2);
    expect(analytics.capture).toHaveBeenCalledWith(
      'search_credits_checkout_completed',
      expect.objectContaining({
        purchase_ref: 'SC-100',
        $revenue: CREDIT_PACK_PRICE_INR,
        revenue: CREDIT_PACK_PRICE_INR,
        currency: 'INR',
      }),
      'ph-browser-1',
    );
    expect(analytics.capture).toHaveBeenCalledWith(
      'search_credits_purchase_completed',
      expect.objectContaining({
        purchase_ref: 'SC-100',
        $revenue: CREDIT_PACK_PRICE_INR,
        $feature_flag: SEARCH_CREDITS_PRICING_FLAG_KEY,
        $feature_flag_response: 'starter',
      }),
      'ph-browser-1',
    );
    expect(notifications.sendEmail).toHaveBeenCalledWith(
      'rider@lastberth.com',
      expect.stringMatching(/purchase/i),
      expect.stringMatching(/successfully/i),
    );

    // Duplicate callback against already-PAID purchase does not grant again.
    prisma.searchCreditPurchase.findUnique.mockResolvedValueOnce(paidRow);
    await expect(
      service.handleMuzoboxCallback('mz-1', 'SC-100'),
    ).resolves.toEqual({ received: true });
    expect(prisma.searchCreditWallet.upsert).toHaveBeenCalledTimes(1);
    expect(notifications.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('sends the receipt to the owner when the buyer has no email', async () => {
    const { prisma, service, notifications } = makeDeps();
    prisma.user.findUnique.mockResolvedValue({ email: null, name: null });

    await (
      service as unknown as {
        sendPurchaseEmail: (p: object) => Promise<void>;
      }
    ).sendPurchaseEmail({
      userId: 'u1',
      contactEmail: null,
      contactMobile: '+919876543210',
      creditQuantity: 200,
      bonusCredits: 100,
      bonusReason: 'Year End Sale',
      amount: 100,
      purchaseRef: 'SC-1',
    });

    expect(notifications.sendEmail).toHaveBeenCalledWith(
      'me@kartikarora.in',
      expect.stringMatching(/purchase/i),
      expect.stringContaining('+919876543210'),
    );
  });

  it('rejects verify from a non-owner and handles mismatched callback', async () => {
    const { prisma, credits, service } = makeDeps();
    prisma.searchCreditPurchase.findUnique.mockResolvedValue({
      id: 'p1',
      purchaseRef: 'SC-OTHER',
      userId: 'u-other',
      status: 'PENDING',
      muzoboxPaymentId: 'mz-1',
    });
    credits.resolveUser.mockResolvedValueOnce({ userId: 'u-attacker' });
    await expect(service.verify('SC-OTHER', mockReq())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    prisma.searchCreditPurchase.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.verify('SC-MISSING', mockReq()),
    ).rejects.toBeInstanceOf(NotFoundException);

    prisma.searchCreditPurchase.findUnique.mockResolvedValueOnce({
      purchaseRef: 'SC-1',
      muzoboxPaymentId: 'mz-expected',
      status: 'PENDING',
    });
    await expect(
      service.handleMuzoboxCallback('mz-wrong', 'SC-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reconciles abandoned PENDING purchases server-side in worker', async () => {
    const { prisma, service, muzobox } = makeDeps();
    const row = {
      id: 'p-rec',
      purchaseRef: 'SC-REC',
      userId: 'u1',
      amount: CREDIT_PACK_PRICE_INR,
      creditQuantity: CREDIT_PACK_QUANTITY,
      currency: 'INR',
      status: 'PENDING',
      muzoboxPaymentId: 'mz-rec',
      paidAt: null,
    };
    prisma.searchCreditPurchase.findMany.mockResolvedValue([row]);
    prisma.searchCreditPurchase.findUnique.mockResolvedValue(row);
    prisma.searchCreditPurchase.updateMany.mockResolvedValue({ count: 1 });
    prisma.searchCreditWallet.upsert.mockResolvedValue({
      userId: 'u1',
      balance: 100,
    });
    prisma.searchCreditPurchase.findUniqueOrThrow.mockResolvedValue({
      ...row,
      status: 'PAID',
    });
    prisma.searchCreditWallet.findUnique.mockResolvedValue({ balance: 100 });
    muzobox.get.mockResolvedValue({
      data: {
        referenceId: 'SC-REC',
        amount: CREDIT_PACK_PRICE_INR,
        status: 'paid',
        razorpayPaymentId: 'rzp-rec',
      },
    });

    const out = await service.reconcilePendingPurchases(10);
    expect(out).toEqual({ checked: 1, granted: 1, failed: 0 });
  });

  it('returns the Muzobox link for a signed email checkout and hides it once paid', async () => {
    const { prisma, service } = makeDeps();
    const pending = {
      purchaseRef: 'SC-MAIL',
      userId: 'u1',
      amount: 199,
      creditQuantity: 50,
      bonusCredits: 0,
      bonusReason: null,
      status: 'PENDING',
      payUrl: 'https://muzobox.test/pay/mail?order=1',
      muzoboxPaymentId: null,
      paidAt: null,
    };
    prisma.searchCreditPurchase.findUnique.mockResolvedValue(pending);
    prisma.searchCreditWallet.findUnique.mockResolvedValue({
      balance: 0,
      totalPurchased: 0,
    });

    const open = await service.getEmailCheckout(
      'SC-MAIL',
      signCreditCheckoutToken('SC-MAIL'),
    );
    expect(open.payUrl).toBe('https://muzobox.test/pay/mail?order=1');
    expect(open.amount).toBe(199);

    await expect(
      service.getEmailCheckout('SC-MAIL', 'nope'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    prisma.searchCreditPurchase.findUnique.mockResolvedValue({
      ...pending,
      status: 'PAID',
      paidAt: new Date('2026-12-12T12:00:00.000Z'),
    });
    const paid = await service.getEmailCheckout(
      'SC-MAIL',
      signCreditCheckoutToken('SC-MAIL'),
    );
    expect(paid.status).toBe('PAID');
    expect(paid.payUrl).toBeNull();
  });
});
