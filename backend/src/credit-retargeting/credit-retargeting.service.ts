import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreditRetargeting,
  Prisma,
  SearchCreditPurchase,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ChartCronLeaderService } from '../chart-cron/chart-cron-leader.service';
import { NotificationService } from '../notification/notification.service';
import { NotificationUnsubscribeService } from '../notification/notification-unsubscribe.service';
import type { CreditRetargetingStage } from '../notification/templates';
import { SearchCreditsService } from '../search-credits/search-credits.service';
import { buildCreditCheckoutUrl } from '../search-credits/credit-checkout-link';
import { SearchCreditPurchasesService } from '../search-credits/search-credit-purchases.service';
import {
  CREDIT_RETARGETING_CRON_NAME,
  JOURNEY_LIST_LIMIT,
  STAGE_DELAY_MS,
  STAGE_WINDOW_MS,
} from './credit-retargeting.constants';
import { dueStage } from './credit-retargeting.stages';
import type { RetargetingRunResult } from './credit-retargeting.types';

type Anchor = SearchCreditPurchase & { user: { email: string | null } };
type Candidate = { journey: CreditRetargeting | null; anchor: Anchor };

const withUserEmail = { user: { select: { email: true } } } as const;

const offerCheckoutUrl = (
  offer: { purchaseRef: string; payUrl: string | null } | null | undefined,
): string | null =>
  offer?.payUrl ? buildCreditCheckoutUrl(offer.purchaseRef) : null;

@Injectable()
export class CreditRetargetingService {
  private readonly logger = new Logger(CreditRetargetingService.name);
  private isRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly unsubscribes: NotificationUnsubscribeService,
    private readonly credits: SearchCreditsService,
    private readonly purchases: SearchCreditPurchasesService,
    private readonly leader: ChartCronLeaderService,
  ) {}

  getConfig() {
    return this.prisma.creditRetargetingConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });
  }

  updateConfig(enabled: boolean) {
    return this.prisma.creditRetargetingConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default', enabled },
      update: { enabled },
    });
  }

  async getOverview() {
    const [total, extended, offered, converted, lastRun, journeys] =
      await Promise.all([
        this.prisma.creditRetargeting.count(),
        this.prisma.creditRetargeting.count({
          where: { quotaExtendedAt: { not: null } },
        }),
        this.prisma.creditRetargeting.count({
          where: { discountOfferedAt: { not: null } },
        }),
        this.countConverted(),
        this.prisma.cronRunLog.findFirst({
          where: { cronName: CREDIT_RETARGETING_CRON_NAME },
          orderBy: { startedAt: 'desc' },
        }),
        this.prisma.creditRetargeting.findMany({
          orderBy: { createdAt: 'desc' },
          take: JOURNEY_LIST_LIMIT,
          include: {
            user: {
              select: {
                name: true,
                creditPurchases: {
                  where: { status: 'PAID' },
                  select: { paidAt: true },
                },
              },
            },
            anchorPurchase: {
              select: { purchaseRef: true, createdAt: true, status: true },
            },
            offerPurchase: {
              select: { purchaseRef: true, amount: true, payUrl: true },
            },
          },
        }),
      ]);

    return {
      stats: {
        journeys: total,
        remindersSent: total,
        quotaExtensions: extended,
        discountOffers: offered,
        converted,
        lastRun: lastRun && {
          startedAt: lastRun.startedAt.toISOString(),
          status: lastRun.status,
          emailsSent: lastRun.completedCount,
        },
      },
      journeys: journeys.map(
        ({ user, anchorPurchase, offerPurchase, ...journey }) => ({
          ...journey,
          userName: user.name,
          anchorRef: anchorPurchase.purchaseRef,
          anchorCreatedAt: anchorPurchase.createdAt,
          anchorStatus: anchorPurchase.status,
          offerRef: offerPurchase?.purchaseRef ?? null,
          offerAmount: offerPurchase?.amount ?? null,
          offerPayUrl: offerCheckoutUrl(offerPurchase),
          converted: user.creditPurchases.some(
            (p) => p.paidAt && p.paidAt >= anchorPurchase.createdAt,
          ),
        }),
      ),
    };
  }

  /** Journeys where the user paid for any pack after their anchor purchase. */
  private async countConverted(): Promise<number> {
    const [{ count }] = await this.prisma.$queryRaw<[{ count: number }]>`
      SELECT COUNT(*)::int AS count
      FROM credit_retargeting cr
      JOIN search_credit_purchase anchor ON anchor.id = cr.anchor_purchase_id
      WHERE EXISTS (
        SELECT 1 FROM search_credit_purchase paid
        WHERE paid.user_id = cr.user_id
          AND paid.status = 'PAID'
          AND paid.paid_at >= anchor.created_at
      )`;
    return count;
  }

  async runOnce(options?: { force?: boolean }): Promise<RetargetingRunResult> {
    const result: RetargetingRunResult = {
      scanned: 0,
      sent: 0,
      skipped: 0,
      errors: [],
    };
    if (this.isRunning) return { ...result, errors: ['Already running'] };
    if (
      !options?.force &&
      !(await this.leader.isLeader(CREDIT_RETARGETING_CRON_NAME))
    ) {
      return { ...result, errors: ['Not leader instance'] };
    }
    if (!(await this.getConfig()).enabled) {
      return { ...result, errors: ['Credit retargeting is disabled'] };
    }

    this.isRunning = true;
    const startedAt = new Date();
    try {
      const candidates = await this.findCandidates(startedAt);
      result.scanned = candidates.length;
      for (const candidate of candidates) {
        try {
          if (await this.processCandidate(candidate, startedAt)) result.sent++;
          else result.skipped++;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          result.errors.push(`${candidate.anchor.purchaseRef}: ${message}`);
          this.logger.error(
            `Credit retargeting failed for ${candidate.anchor.purchaseRef}`,
            err,
          );
        }
      }
      await this.logCronRun(startedAt, result);
      return result;
    } finally {
      this.isRunning = false;
    }
  }

  private async findCandidates(now: Date): Promise<Candidate[]> {
    const ago = (ms: number) => new Date(now.getTime() - ms);
    const [fresh, inProgress] = await Promise.all([
      this.prisma.searchCreditPurchase.findMany({
        where: {
          status: 'PENDING',
          payUrl: { not: null },
          exitDiscountApplied: false,
          createdAt: {
            gte: ago(STAGE_DELAY_MS.REMINDER + STAGE_WINDOW_MS),
            lte: ago(STAGE_DELAY_MS.REMINDER),
          },
          user: { creditRetargeting: null },
        },
        distinct: ['userId'],
        orderBy: { createdAt: 'asc' },
        include: withUserEmail,
      }),
      this.prisma.creditRetargeting.findMany({
        where: {
          OR: [{ quotaExtendedAt: null }, { discountOfferedAt: null }],
          anchorPurchase: {
            createdAt: {
              gte: ago(STAGE_DELAY_MS.DISCOUNT_OFFER + STAGE_WINDOW_MS),
            },
          },
        },
        include: { anchorPurchase: { include: withUserEmail } },
      }),
    ]);
    return [
      ...fresh.map((anchor) => ({ journey: null, anchor })),
      ...inProgress.map(({ anchorPurchase, ...journey }) => ({
        journey,
        anchor: anchorPurchase,
      })),
    ];
  }

  /** Returns true when an email was sent for the user's due stage. */
  private async processCandidate(
    { journey, anchor }: Candidate,
    now: Date,
  ): Promise<boolean> {
    const stage = dueStage(journey, anchor.createdAt, now);
    const email = anchor.contactEmail ?? anchor.user.email;
    if (!stage || !email) return false;
    if (stage !== 'DISCOUNT_OFFER' && anchor.status !== 'PENDING') return false;
    if (
      (await this.unsubscribes.isUnsubscribed(email)) ||
      (await this.hasPaidSince(anchor))
    ) {
      return false;
    }

    switch (stage) {
      case 'REMINDER':
        return this.sendReminder(anchor, email);
      case 'QUOTA_EXTENSION':
        return this.extendQuota(journey!, anchor, email);
      case 'DISCOUNT_OFFER':
        return this.offerDiscount(journey!, anchor, email);
    }
  }

  private async hasPaidSince(anchor: Anchor): Promise<boolean> {
    const paid = await this.prisma.searchCreditPurchase.findFirst({
      where: {
        userId: anchor.userId,
        status: 'PAID',
        paidAt: { gte: anchor.createdAt },
      },
      select: { id: true },
    });
    return !!paid;
  }

  private sendEmail(
    stage: CreditRetargetingStage,
    to: string,
    purchase: Pick<
      SearchCreditPurchase,
      'purchaseRef' | 'payUrl' | 'amount' | 'creditQuantity'
    >,
    originalAmount?: number,
  ): Promise<boolean> {
    if (!purchase.payUrl) return Promise.resolve(false);
    return this.notifications.sendCreditRetargetingEmail({
      to,
      stage,
      payUrl: buildCreditCheckoutUrl(purchase.purchaseRef),
      amount: purchase.amount,
      ...(originalAmount != null ? { originalAmount } : {}),
      credits: purchase.creditQuantity,
    });
  }

  private async sendReminder(anchor: Anchor, email: string) {
    if (!(await this.sendEmail('REMINDER', email, anchor))) return false;
    await this.prisma.creditRetargeting.create({
      data: {
        userId: anchor.userId,
        anchorPurchaseId: anchor.id,
        email,
        reminderSentAt: new Date(),
      },
    });
    return true;
  }

  private async extendQuota(
    journey: CreditRetargeting,
    anchor: Anchor,
    email: string,
  ) {
    if (!anchor.originIpHash) return false;
    try {
      await this.credits.adminResetIpQuota(anchor.originIpHash);
    } catch (err) {
      if (err instanceof NotFoundException) return false;
      throw err;
    }
    if (!(await this.sendEmail('QUOTA_EXTENSION', email, anchor))) return false;
    await this.prisma.creditRetargeting.update({
      where: { id: journey.id },
      data: { quotaExtendedAt: new Date() },
    });
    return true;
  }

  private async offerDiscount(
    journey: CreditRetargeting,
    anchor: Anchor,
    email: string,
  ) {
    if (anchor.exitDiscountApplied) return false;
    const offer = await this.findOrCreateOffer(journey, anchor);
    if (
      !offer.payUrl ||
      !(await this.sendEmail('DISCOUNT_OFFER', email, offer, anchor.amount))
    ) {
      return false;
    }
    await this.prisma.creditRetargeting.update({
      where: { id: journey.id },
      data: { discountOfferedAt: new Date() },
    });
    return true;
  }

  /** Returns the discounted offer checkout URL, creating one if not yet generated. */
  async createDiscountLink(journeyId: string) {
    const journey = await this.prisma.creditRetargeting.findUnique({
      where: { id: journeyId },
      include: { anchorPurchase: { include: withUserEmail } },
    });
    if (!journey) throw new NotFoundException('Retargeting journey not found');
    if (
      !journey.offerPurchaseId &&
      (await this.hasPaidSince(journey.anchorPurchase))
    ) {
      throw new BadRequestException('User has already paid');
    }

    const offer = await this.findOrCreateOffer(journey, journey.anchorPurchase);
    return {
      offerRef: offer.purchaseRef,
      offerAmount: offer.amount,
      offerPayUrl: offerCheckoutUrl(offer),
    };
  }

  /** Reuses the stored offer so a failed email never mints a second purchase. */
  private async findOrCreateOffer(journey: CreditRetargeting, anchor: Anchor) {
    if (journey.offerPurchaseId) {
      return this.prisma.searchCreditPurchase.findUniqueOrThrow({
        where: { id: journey.offerPurchaseId },
      });
    }
    const offer = await this.purchases.createDiscountedOffer(anchor);
    await this.prisma.creditRetargeting.update({
      where: { id: journey.id },
      data: { offerPurchaseId: offer.id },
    });
    return offer;
  }

  private async logCronRun(startedAt: Date, result: RetargetingRunResult) {
    const finishedAt = new Date();
    await this.prisma.cronRunLog
      .create({
        data: {
          cronName: CREDIT_RETARGETING_CRON_NAME,
          startedAt,
          finishedAt,
          durationMs: finishedAt.getTime() - startedAt.getTime(),
          status:
            result.errors.length > 0 && result.sent === 0 ? 'error' : 'success',
          isLeader: true,
          tasksClaimed: result.scanned,
          tasksRun: result.scanned,
          completedCount: result.sent,
          failedCount: result.errors.length,
          output: result as unknown as Prisma.InputJsonValue,
        },
      })
      .catch((err: unknown) =>
        this.logger.warn(
          `Failed to write cronRunLog: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
  }
}
