import { BadRequestException, NotFoundException } from '@nestjs/common';
import { buildCreditCheckoutUrl } from '../search-credits/credit-checkout-link';
import { CreditRetargetingService } from './credit-retargeting.service';

const MINUTE = 60_000;
const minutesAgo = (m: number) => new Date(Date.now() - m * MINUTE);

const anchor = (overrides: Record<string, unknown> = {}) => ({
  id: 'p1',
  purchaseRef: 'SC-1',
  userId: 'u1',
  status: 'PENDING',
  amount: 100,
  creditQuantity: 100,
  payUrl: 'https://pay/p1',
  originIpHash: 'ip-hash',
  contactEmail: 'user@example.com',
  contactMobile: null,
  createdAt: minutesAgo(20),
  user: { email: 'user@example.com' },
  ...overrides,
});

describe('CreditRetargetingService.runOnce', () => {
  let prisma: any;
  let notifications: { sendCreditRetargetingEmail: jest.Mock };
  let unsubscribes: { isUnsubscribed: jest.Mock };
  let credits: { adminResetIpQuota: jest.Mock };
  let purchases: { createDiscountedOffer: jest.Mock };
  let leader: { isLeader: jest.Mock };
  let service: CreditRetargetingService;

  beforeEach(() => {
    prisma = {
      creditRetargetingConfig: {
        upsert: jest.fn().mockResolvedValue({ enabled: true }),
      },
      searchCreditPurchase: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUniqueOrThrow: jest.fn(),
      },
      creditRetargeting: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
      cronRunLog: {
        create: jest.fn().mockResolvedValue({}),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ count: 0 }]),
    };
    notifications = {
      sendCreditRetargetingEmail: jest.fn().mockResolvedValue(true),
    };
    unsubscribes = { isUnsubscribed: jest.fn().mockResolvedValue(false) };
    credits = { adminResetIpQuota: jest.fn().mockResolvedValue({}) };
    purchases = {
      createDiscountedOffer: jest.fn().mockResolvedValue({
        id: 'offer1',
        payUrl: 'https://pay/offer',
        amount: 80,
        creditQuantity: 100,
      }),
    };
    leader = { isLeader: jest.fn().mockResolvedValue(true) };
    service = new CreditRetargetingService(
      prisma,
      notifications as any,
      unsubscribes as any,
      credits as any,
      purchases as any,
      leader as any,
    );
  });

  const inProgress = (anchorOverrides = {}, journeyOverrides = {}) => [
    {
      id: 'j1',
      userId: 'u1',
      offerPurchaseId: null,
      quotaExtendedAt: null,
      discountOfferedAt: null,
      anchorPurchase: anchor(anchorOverrides),
      ...journeyOverrides,
    },
  ];

  it('does nothing while disabled', async () => {
    prisma.creditRetargetingConfig.upsert.mockResolvedValue({ enabled: false });
    const result = await service.runOnce();
    expect(result.errors).toEqual(['Credit retargeting is disabled']);
    expect(prisma.searchCreditPurchase.findMany).not.toHaveBeenCalled();
  });

  it('sends the reminder with the existing pay link and records the journey', async () => {
    prisma.searchCreditPurchase.findMany.mockResolvedValue([anchor()]);
    const result = await service.runOnce();
    expect(result.sent).toBe(1);
    expect(notifications.sendCreditRetargetingEmail).toHaveBeenCalledWith({
      to: 'user@example.com',
      stage: 'REMINDER',
      payUrl: buildCreditCheckoutUrl('SC-1'),
      amount: 100,
      credits: 100,
    });
    expect(prisma.creditRetargeting.create).toHaveBeenCalled();
  });

  it('does not email users who paid since the abandoned purchase', async () => {
    prisma.searchCreditPurchase.findMany.mockResolvedValue([anchor()]);
    prisma.searchCreditPurchase.findFirst.mockResolvedValue({ id: 'paid' });
    const result = await service.runOnce();
    expect(result.sent).toBe(0);
    expect(notifications.sendCreditRetargetingEmail).not.toHaveBeenCalled();
  });

  it('does not email unsubscribed recipients', async () => {
    prisma.searchCreditPurchase.findMany.mockResolvedValue([anchor()]);
    unsubscribes.isUnsubscribed.mockResolvedValue(true);
    expect((await service.runOnce()).sent).toBe(0);
  });

  it('resets the IP quota before the 1 hour email', async () => {
    prisma.creditRetargeting.findMany.mockResolvedValue(
      inProgress({ createdAt: minutesAgo(65) }),
    );
    expect((await service.runOnce()).sent).toBe(1);
    expect(credits.adminResetIpQuota).toHaveBeenCalledWith('ip-hash');
    expect(notifications.sendCreditRetargetingEmail).toHaveBeenCalledWith(
      expect.objectContaining({ stage: 'QUOTA_EXTENSION' }),
    );
    expect(prisma.creditRetargeting.update).toHaveBeenCalledWith({
      where: { id: 'j1' },
      data: { quotaExtendedAt: expect.any(Date) },
    });
  });

  it('sends nothing when there is no IP to reset', async () => {
    prisma.creditRetargeting.findMany.mockResolvedValue(
      inProgress({ createdAt: minutesAgo(65), originIpHash: null }),
    );
    expect((await service.runOnce()).sent).toBe(0);
    expect(notifications.sendCreditRetargetingEmail).not.toHaveBeenCalled();
  });

  it('sends nothing when the IP has no quota record', async () => {
    credits.adminResetIpQuota.mockRejectedValue(new NotFoundException());
    prisma.creditRetargeting.findMany.mockResolvedValue(
      inProgress({ createdAt: minutesAgo(65) }),
    );
    expect((await service.runOnce()).sent).toBe(0);
    expect(notifications.sendCreditRetargetingEmail).not.toHaveBeenCalled();
  });

  it('creates one discounted offer at 12 hours and emails its link', async () => {
    purchases.createDiscountedOffer.mockResolvedValue({
      id: 'offer1',
      purchaseRef: 'SC-OFFER',
      payUrl: 'https://pay/offer',
      amount: 160,
      creditQuantity: 50,
    });
    prisma.creditRetargeting.findMany.mockResolvedValue(
      inProgress({
        createdAt: minutesAgo(12 * 60 + 5),
        status: 'FAILED',
        amount: 200,
        creditQuantity: 50,
      }),
    );
    expect((await service.runOnce()).sent).toBe(1);
    expect(purchases.createDiscountedOffer).toHaveBeenCalledTimes(1);
    expect(notifications.sendCreditRetargetingEmail).toHaveBeenCalledWith({
      to: 'user@example.com',
      stage: 'DISCOUNT_OFFER',
      payUrl: buildCreditCheckoutUrl('SC-OFFER'),
      amount: 160,
      originalAmount: 200,
      credits: 50,
    });
  });

  it('reuses the stored offer instead of creating another', async () => {
    prisma.searchCreditPurchase.findUniqueOrThrow.mockResolvedValue({
      id: 'offer1',
      purchaseRef: 'SC-OFFER',
      payUrl: 'https://pay/offer',
      amount: 80,
      creditQuantity: 100,
    });
    prisma.creditRetargeting.findMany.mockResolvedValue(
      inProgress(
        { createdAt: minutesAgo(12 * 60 + 5) },
        { offerPurchaseId: 'offer1' },
      ),
    );
    await service.runOnce();
    expect(purchases.createDiscountedOffer).not.toHaveBeenCalled();
  });

  it('skips when not the leader unless forced', async () => {
    leader.isLeader.mockResolvedValue(false);
    expect((await service.runOnce()).errors).toEqual(['Not leader instance']);
    expect((await service.runOnce({ force: true })).errors).toEqual([]);
  });

  it('includes the signed discount payment link in the overview when an offer exists', async () => {
    prisma.creditRetargeting.findMany.mockResolvedValue([
      {
        id: 'j1',
        userId: 'u1',
        email: 'user@example.com',
        reminderSentAt: minutesAgo(700),
        quotaExtendedAt: null,
        discountOfferedAt: minutesAgo(10),
        anchorPurchase: {
          purchaseRef: 'SC-1',
          createdAt: minutesAgo(730),
          status: 'PENDING',
        },
        offerPurchase: {
          purchaseRef: 'SC-OFFER',
          amount: 80,
          payUrl: 'https://pay/offer',
        },
        user: { name: 'Asha', creditPurchases: [] },
      },
      {
        id: 'j2',
        userId: 'u2',
        email: 'other@example.com',
        reminderSentAt: minutesAgo(20),
        quotaExtendedAt: null,
        discountOfferedAt: null,
        anchorPurchase: {
          purchaseRef: 'SC-2',
          createdAt: minutesAgo(40),
          status: 'PENDING',
        },
        offerPurchase: null,
        user: { name: 'Vikram', creditPurchases: [] },
      },
    ]);

    const overview = await service.getOverview();
    expect(overview.journeys[0].offerPayUrl).toBe(
      buildCreditCheckoutUrl('SC-OFFER'),
    );
    expect(overview.journeys[1].offerPayUrl).toBeNull();
  });

  it('creates and returns a discount payment link on demand for an unpaid journey', async () => {
    prisma.creditRetargeting.findUnique.mockResolvedValue(
      inProgress({ amount: 100 })[0],
    );
    purchases.createDiscountedOffer.mockResolvedValue({
      id: 'offer1',
      purchaseRef: 'SC-OFFER-1',
      payUrl: 'https://pay/offer',
      amount: 80,
      creditQuantity: 100,
    });

    const link = await service.createDiscountLink('j1');
    expect(link).toEqual({
      offerRef: 'SC-OFFER-1',
      offerAmount: 80,
      offerPayUrl: buildCreditCheckoutUrl('SC-OFFER-1'),
    });
    expect(prisma.creditRetargeting.update).toHaveBeenCalledWith({
      where: { id: 'j1' },
      data: { offerPurchaseId: 'offer1' },
    });
  });

  it('rejects discount link creation for missing or already-paid journeys', async () => {
    prisma.creditRetargeting.findUnique.mockResolvedValue(null);
    await expect(service.createDiscountLink('missing')).rejects.toThrow(
      NotFoundException,
    );

    prisma.creditRetargeting.findUnique.mockResolvedValue(inProgress()[0]);
    prisma.searchCreditPurchase.findFirst.mockResolvedValue({ id: 'paid-1' });
    await expect(service.createDiscountLink('j1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('excludes paywall exit-discount purchases from retargeting candidates and double-discounting', async () => {
    prisma.searchCreditPurchase.findMany.mockResolvedValue([]);
    await service.runOnce();
    expect(prisma.searchCreditPurchase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          exitDiscountApplied: false,
        }),
      }),
    );

    prisma.creditRetargeting.findMany.mockResolvedValue(
      inProgress(
        {
          amount: 79,
          exitDiscountApplied: true,
          createdAt: minutesAgo(26 * 60),
        },
        { quotaExtendedAt: minutesAgo(20 * 60) },
      ),
    );
    const result = await service.runOnce();
    expect(result.sent).toBe(0);
    expect(purchases.createDiscountedOffer).not.toHaveBeenCalled();
  });
});
