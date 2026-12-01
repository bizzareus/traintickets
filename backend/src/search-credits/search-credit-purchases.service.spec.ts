import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SearchCreditPurchasesService } from './search-credit-purchases.service';
import {
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
} from './search-credits.constants';

const mockReq = (ip = '1.2.3.4'): Request =>
  ({ ip, headers: {} }) as unknown as Request;

function makeDeps() {
  const prisma = {
    user: { findUnique: jest.fn() },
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
    resolveUser: jest.fn().mockResolvedValue({ userId: 'u1' }),
  };

  const analytics = { capture: jest.fn() };

  const service = new SearchCreditPurchasesService(
    prisma as never,
    config as never,
    credits as never,
    analytics as never,
  );

  const muzobox = {
    post: jest.fn(),
    get: jest.fn(),
  };
  (service as unknown as { muzobox: typeof muzobox }).muzobox = muzobox;

  return { prisma, config, credits, analytics, service, muzobox };
}

describe('SearchCreditPurchasesService', () => {
  it('reuses a fresh pending purchase link idempotently instead of creating duplicates', async () => {
    const { prisma, service, muzobox } = makeDeps();
    prisma.searchCreditPurchase.findFirst.mockResolvedValue({
      purchaseRef: 'SC-REUSE',
      payUrl: 'https://muzobox.test/pay/reuse',
      amount: CREDIT_PACK_PRICE_INR,
      creditQuantity: CREDIT_PACK_QUANTITY,
      currency: 'INR',
    });

    const res = await service.createPurchase(mockReq(), {
      contactEmail: 'rider@lastberth.com',
    });
    expect(res).toEqual({
      purchaseRef: 'SC-REUSE',
      payUrl: 'https://muzobox.test/pay/reuse',
      amount: CREDIT_PACK_PRICE_INR,
      credits: CREDIT_PACK_QUANTITY,
      currency: 'INR',
    });
    expect(muzobox.post).not.toHaveBeenCalled();
  });

  it('validates email format and requires sign-in before creating purchase', async () => {
    const { credits, service } = makeDeps();
    await expect(
      service.createPurchase(mockReq(), { contactEmail: 'not-an-email' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    credits.resolveUser.mockResolvedValueOnce(null);
    await expect(
      service.createPurchase(mockReq(), { contactEmail: 'a@b.com' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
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
  });

  it('creates a discounted offer purchase and charges the discounted amount', async () => {
    const { prisma, service, muzobox } = makeDeps();
    prisma.searchCreditPurchase.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'offer1', ...data }),
    );
    prisma.searchCreditPurchase.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'offer1', ...data }),
    );
    prisma.user.findUnique.mockResolvedValue({
      phone: null,
      email: 'a@b.com',
      name: 'Rider',
    });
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
    });

    expect(prisma.searchCreditPurchase.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        amount: 80,
        creditQuantity: CREDIT_PACK_QUANTITY,
        originIpHash: 'ip-hash',
      }),
    });
    expect(offer.payUrl).toBe('https://muzobox.test/pay/offer');
    expect(muzobox.post).toHaveBeenCalledWith(
      'proxy-payments/create-link',
      expect.objectContaining({ amount: 80 }),
      expect.anything(),
    );
  });

  it('grants credits atomically once on verify and ignores duplicate callbacks', async () => {
    const { prisma, service, muzobox, analytics } = makeDeps();
    const pendingRow = {
      id: 'p1',
      purchaseRef: 'SC-100',
      userId: 'u1',
      amount: CREDIT_PACK_PRICE_INR,
      creditQuantity: CREDIT_PACK_QUANTITY,
      currency: 'INR',
      status: 'PENDING',
      muzoboxPaymentId: 'mz-1',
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
    expect(analytics.capture).toHaveBeenCalledTimes(1);

    // Duplicate callback against already-PAID purchase does not grant again.
    prisma.searchCreditPurchase.findUnique.mockResolvedValueOnce(paidRow);
    await expect(
      service.handleMuzoboxCallback('mz-1', 'SC-100'),
    ).resolves.toEqual({ received: true });
    expect(prisma.searchCreditWallet.upsert).toHaveBeenCalledTimes(1);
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
});
