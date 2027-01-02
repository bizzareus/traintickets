import { randomBytes, randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { isURL } from 'class-validator';
import { isPrismaUniqueViolation } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { PostHogAnalyticsService } from '../common/posthog-analytics.service';
import { posthog } from '../instrument';
import { METRIC } from '../common/metric-names';
import {
  createMuzoboxClient,
  muzoboxAuthHeaders,
  type MuzoboxPaymentLink,
  type MuzoboxPaymentStatus,
} from '../common/muzobox-client';
import { isValidEmail, normalizeEmailInput } from '../common/validation.utils';
import { NotificationService } from '../notification/notification.service';
import {
  SearchCreditsService,
  hashGuestToken,
  normalizePhone,
} from './search-credits.service';
import { hashIp, resolveClientIp } from './ip.util';
import { renderSearchCreditsPurchaseEmail } from './search-credits-email';
import {
  parseSearchCreditBonus,
  type SearchCreditOffer,
} from './search-credits-bonus';
import { verifyCreditCheckoutToken } from './credit-checkout-link';
import {
  CREDIT_PACK_CURRENCY,
  CREDIT_PACK_PRICE_INR,
  discountedPrice,
  PURCHASE_RECONCILE_MAX_AGE_MS,
  PURCHASE_RECONCILE_MIN_AGE_MS,
  SEARCH_CREDITS_BONUS_FLAG_KEY,
  SEARCH_CREDITS_PRICING_FLAG_KEY,
} from './search-credits.constants';

const newPurchaseRef = (): string =>
  `SC-${Date.now().toString(36).toUpperCase()}${randomUUID().slice(0, 4).toUpperCase()}`;

/**
 * ₹99 / 20-credit default pack checkout via the shared Muzobox proxy.
 * Browser callbacks/redirects are verification hints only; credits are
 * granted after server-to-server verification, atomically, exactly once.
 */
@Injectable()
export class SearchCreditPurchasesService {
  private readonly logger = new Logger(SearchCreditPurchasesService.name);
  private readonly muzobox: ReturnType<typeof createMuzoboxClient>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly credits: SearchCreditsService,
    @Optional() private readonly analytics?: PostHogAnalyticsService,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    this.muzobox = createMuzoboxClient(config);
  }

  async createPurchase(
    req: Request,
    input: {
      contactEmail?: string;
      contactMobile?: string;
      posthogDistinctId?: string;
      posthogAnonDistinctId?: string;
      exitDiscount?: boolean;
    },
  ) {
    const emailRaw = input.contactEmail?.trim() || null;
    const email = emailRaw ? normalizeEmailInput(emailRaw).toLowerCase() : null;
    const mobile = normalizePhone(input.contactMobile) || null;
    if (email && !isValidEmail(email)) {
      throw new BadRequestException('Enter a valid email address');
    }
    if (input.contactMobile?.trim() && !mobile) {
      throw new BadRequestException('Enter a valid mobile number');
    }
    // Signed-in and returning guest browsers keep the account they already
    // have. A new visitor must give a mobile so the credits have an owner.
    const actor = await this.credits.resolveUser(req);
    const holder = actor
      ? { userId: actor.userId, needsSignIn: false }
      : await this.ensureGuestHolder(mobile, email);
    const guestToken = actor ? null : randomBytes(32).toString('base64url');
    const userId = holder.userId;
    if (guestToken) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { contactSessionHash: hashGuestToken(guestToken) },
      });
    }
    const originIpHash = hashIp(resolveClientIp(req));
    const browserId = input.posthogDistinctId?.trim() || '';
    const { offer: baseOffer, variant } = await this.resolveOffer(
      browserId,
      input.posthogAnonDistinctId,
    );
    const exitDiscountApplied = input.exitDiscount === true;
    const offer: SearchCreditOffer = exitDiscountApplied
      ? { ...baseOffer, price: discountedPrice(baseOffer.price) }
      : baseOffer;
    const credits = offer.credits + offer.bonus;
    const reusePending = async (existing: {
      id: string;
      payUrl: string;
      purchaseRef: string;
      amount: number;
      creditQuantity: number;
      bonusCredits: number;
      bonusReason: string | null;
    }) => {
      if (guestToken) {
        await this.prisma.searchCreditPurchase.update({
          where: { id: existing.id },
          data: { guestTokenHash: hashGuestToken(guestToken) },
        });
      }
      return {
        ...this.toResponse(existing),
        ...(guestToken ? { guestToken, needsSignIn: holder.needsSignIn } : {}),
      };
    };

    if (exitDiscountApplied) {
      const existing = await this.resolveExistingExitDiscount(userId, offer);
      if (existing) return reusePending(existing);
    } else {
      // Idempotent checkout: reuse a recent pending link only when it is the
      // same pack. A different variant must not bill the previous price.
      const recent = await this.prisma.searchCreditPurchase.findFirst({
        where: {
          userId,
          status: 'PENDING',
          createdAt: { gte: new Date(Date.now() - 15 * 60_000) },
          amount: offer.price,
          creditQuantity: credits,
          bonusCredits: offer.bonus,
          exitDiscountApplied: false,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (recent?.payUrl) {
        return reusePending({ ...recent, payUrl: recent.payUrl });
      }
    }

    const started = await this.startCheckout({
      userId,
      originIpHash,
      email,
      mobile,
      offer,
      posthogDistinctId: browserId || null,
      pricingVariant: variant,
      exitDiscountApplied,
      guestTokenHash: guestToken ? hashGuestToken(guestToken) : null,
    });
    return {
      ...this.toResponse(started),
      ...(guestToken ? { guestToken, needsSignIn: holder.needsSignIn } : {}),
    };
  }

  /**
   * Enforce one-time exit discount per user without locking out unpaid retries,
   * misclassifying an in-flight Muzobox request as "already used", or replacing
   * a still-payable pending link whose pack no longer matches the current offer.
   */
  private async resolveExistingExitDiscount(
    userId: string,
    offer: SearchCreditOffer,
  ) {
    const existing = await this.prisma.searchCreditPurchase.findFirst({
      where: {
        userId,
        exitDiscountApplied: true,
        status: { in: ['PENDING', 'PAID'] },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!existing) return null;
    if (existing.status === 'PAID') {
      throw new BadRequestException(
        'This one-time 20% off offer has already been used.',
      );
    }

    const ageMs = Date.now() - existing.createdAt.getTime();
    if (!existing.payUrl) {
      if (ageMs < 60_000) {
        throw new ConflictException(
          'Your 20% off checkout is already being prepared. Please wait a moment and try again.',
        );
      }
      await this.prisma.searchCreditPurchase.updateMany({
        where: { id: existing.id, status: 'PENDING', payUrl: null },
        data: { status: 'FAILED' },
      });
      return null;
    }

    const samePack =
      existing.amount === offer.price &&
      existing.creditQuantity === offer.credits + offer.bonus &&
      existing.bonusCredits === offer.bonus;
    if (samePack && ageMs < 15 * 60_000) {
      return { ...existing, payUrl: existing.payUrl };
    }

    // A mismatched pack must not reuse the old link, and must not mark that
    // still-payable row FAILED: settlement ignores non-PENDING purchases.
    if (!samePack && !existing.muzoboxPaymentId) {
      throw new ConflictException(
        'Your 20% off checkout is still open. Complete that payment or try again in a moment.',
      );
    }

    const verified = existing.muzoboxPaymentId
      ? await this.reverify(existing, { strict: !samePack })
      : null;
    if (verified?.status === 'PAID') {
      throw new BadRequestException(
        'This one-time 20% off offer has already been used.',
      );
    }
    if (verified?.status === 'FAILED') {
      return null;
    }
    if (!samePack) {
      throw new ConflictException(
        'Your 20% off checkout is still open for a different pack. Complete that payment before starting a new one.',
      );
    }
    return { ...existing, payUrl: existing.payUrl };
  }

  /**
   * New mobiles get a wallet user the browser can spend immediately via the
   * guest/contact session token (no OTP). Email-only checkout is not enough —
   * payment still needs a mobile for Muzobox.
   */
  private async ensureGuestHolder(
    mobile: string | null,
    email: string | null,
  ): Promise<{ userId: string; needsSignIn: boolean }> {
    if (!mobile) {
      throw new BadRequestException('Enter a mobile number to pay');
    }
    const existing = await this.prisma.user.findFirst({
      where: { phone: mobile },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (existing) return { userId: existing.id, needsSignIn: false };

    const safeEmail = await this.unusedEmail(email);
    try {
      const created = await this.prisma.user.create({
        data: {
          name: mobile,
          phone: mobile,
          email: safeEmail,
          passwordHash: null,
          auth0Sub: null,
        },
        select: { id: true },
      });
      return { userId: created.id, needsSignIn: false };
    } catch (err) {
      if (!isPrismaUniqueViolation(err) || !safeEmail) throw err;
      const created = await this.prisma.user.create({
        data: {
          name: mobile,
          phone: mobile,
          email: null,
          passwordHash: null,
          auth0Sub: null,
        },
        select: { id: true },
      });
      return { userId: created.id, needsSignIn: false };
    }
  }

  private async unusedEmail(email: string | null): Promise<string | null> {
    if (!email) return null;
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    return existing ? null : email;
  }

  /**
   * Prices the multivariate experiment from the browser that saw the paywall.
   * While that experiment is live, never fall through to `search-credits-bonus`
   * (currently the ₹200 Year End pack) — that collapse makes every missed
   * assignment look like control and wrecks experiment results.
   */
  private async resolveOffer(
    distinctId: string,
    anonDistinctId?: string,
  ): Promise<{ offer: SearchCreditOffer; variant: string | null }> {
    if (distinctId) {
      const pricing = await this.analytics?.getFeatureFlagForUser(
        SEARCH_CREDITS_PRICING_FLAG_KEY,
        distinctId,
        anonDistinctId,
      );
      if (pricing) {
        return {
          offer: parseSearchCreditBonus(pricing.payload),
          variant: pricing.variant,
        };
      }
      // Browser was in the experiment funnel but flag eval missed — catalog
      // default, not the shared sale price.
      return { offer: parseSearchCreditBonus(null), variant: null };
    }

    const pricingLive = await this.analytics?.isFeatureFlagEnabled(
      SEARCH_CREDITS_PRICING_FLAG_KEY,
    );
    // Only the shared sale applies when the experiment is explicitly off.
    // `true` or unknown (PostHog blip) must not collapse onto the ₹200 sale.
    if (pricingLive !== false) {
      return { offer: parseSearchCreditBonus(null), variant: null };
    }

    return {
      offer: parseSearchCreditBonus(
        await this.analytics?.getFeatureFlagPayload(
          SEARCH_CREDITS_BONUS_FLAG_KEY,
        ),
      ),
      variant: null,
    };
  }

  /** One-time discounted copy of an abandoned purchase, created server-side. */
  createDiscountedOffer(anchor: {
    userId: string;
    originIpHash: string | null;
    contactEmail: string | null;
    contactMobile: string | null;
    amount: number;
    creditQuantity: number;
    bonusCredits: number;
    bonusReason: string | null;
    posthogDistinctId?: string | null;
  }) {
    return this.startCheckout({
      userId: anchor.userId,
      originIpHash: anchor.originIpHash,
      email: anchor.contactEmail,
      mobile: anchor.contactMobile,
      offer: {
        price: discountedPrice(anchor.amount),
        credits: anchor.creditQuantity - anchor.bonusCredits,
        bonus: anchor.bonusCredits,
        reason: anchor.bonusReason ?? '',
      },
      posthogDistinctId: anchor.posthogDistinctId ?? null,
    });
  }

  private async startCheckout(input: {
    userId: string;
    originIpHash: string | null;
    email: string | null;
    mobile: string | null;
    offer: SearchCreditOffer;
    posthogDistinctId?: string | null;
    pricingVariant?: string | null;
    exitDiscountApplied?: boolean;
    guestTokenHash?: string | null;
  }) {
    const { userId, email, mobile, offer } = input;
    const credits = offer.credits + offer.bonus;
    const purchaseRef = newPurchaseRef();
    let purchase: { id: string };
    try {
      purchase = await this.prisma.searchCreditPurchase.create({
        data: {
          purchaseRef,
          userId,
          originIpHash: input.originIpHash,
          amount: offer.price,
          creditQuantity: credits,
          bonusCredits: offer.bonus,
          bonusReason: offer.reason || null,
          currency: CREDIT_PACK_CURRENCY,
          status: 'PENDING',
          contactEmail: email,
          contactMobile: mobile,
          posthogDistinctId: input.posthogDistinctId || null,
          pricingVariant: input.pricingVariant || null,
          exitDiscountApplied: input.exitDiscountApplied === true,
          guestTokenHash: input.guestTokenHash || null,
        },
      });
    } catch (err) {
      if (input.exitDiscountApplied && isPrismaUniqueViolation(err)) {
        throw new ConflictException(
          'Your 20% off checkout is already being prepared. Please try again in a moment.',
        );
      }
      throw err;
    }

    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { phone: true, email: true, name: true },
      });
      const apiUrl = this.config
        .get<string>('API_URL')
        ?.trim()
        .replace(/\/$/, '');
      const { data } = await this.muzobox.post<MuzoboxPaymentLink>(
        'proxy-payments/create-link',
        {
          amount: offer.price,
          referenceId: purchaseRef,
          redirectUri: `search-credits/payment-complete?ref=${encodeURIComponent(purchaseRef)}`,
          callbackUrl: isURL(apiUrl ?? '', { require_protocol: true })
            ? `${apiUrl}/api/search-credits/muzobox-callback`
            : undefined,
          description: offer.reason
            ? `LastBerth ${credits} search credits (${offer.reason})`
            : `LastBerth ${credits} search credits`,
          customerName: user?.name?.trim() || 'LastBerth User',
          customerEmail: email ?? user?.email ?? undefined,
          customerMobile: mobile ?? user?.phone ?? undefined,
        },
        { headers: muzoboxAuthHeaders(this.config) },
      );
      if (
        !data?.id ||
        !data.payUrl ||
        data.amount !== offer.price ||
        data.referenceId !== purchaseRef
      ) {
        throw new Error('Muzobox returned an invalid payment link');
      }
      const payUrl = new URL(data.payUrl, 'https://muzobox.com');
      if (!['https:', 'http:'].includes(payUrl.protocol)) {
        throw new Error('Muzobox returned an invalid payment URL');
      }
      await this.prisma.searchCreditPurchase.update({
        where: { id: purchase.id },
        data: {
          muzoboxPaymentId: data.id,
          payUrl: payUrl.href,
          razorpayOrderId: data.razorpayOrderId ?? null,
        },
      });
      return {
        id: purchase.id,
        payUrl: payUrl.href,
        purchaseRef,
        amount: offer.price,
        creditQuantity: credits,
        bonusCredits: offer.bonus,
        bonusReason: offer.reason || null,
      };
    } catch (error) {
      await this.prisma.searchCreditPurchase.update({
        where: { id: purchase.id },
        data: { status: 'FAILED' },
      });
      this.logger.error(
        `Muzobox checkout failed for ${purchaseRef}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        'Payment system is currently unavailable. Please try again later.',
      );
    }
  }

  /**
   * Email checkout. The link is a LastBerth URL; the Muzobox pay URL is
   * returned only to the holder of the signed token, and only while pending.
   */
  async getEmailCheckout(purchaseRef: string, token: string) {
    if (!verifyCreditCheckoutToken(purchaseRef, token)) {
      throw new UnauthorizedException('Invalid payment link');
    }
    const purchase = await this.findPurchase(purchaseRef);
    const status = await this.resolveStatus(purchase);
    return {
      ...status,
      payUrl: status.status === 'PENDING' ? (purchase.payUrl ?? null) : null,
    };
  }

  async getStatus(purchaseRef: string, req?: Request) {
    const purchase = await this.findPurchase(purchaseRef);
    if (req) await this.assertOwner(purchase.userId, req);
    return this.resolveStatus(purchase);
  }

  async verify(purchaseRef: string, req: Request) {
    const purchase = await this.findPurchase(purchaseRef);
    await this.assertOwner(purchase.userId, req);
    return this.resolveStatus(purchase);
  }

  /** Provider callbacks are hints: re-read the stored payment server-side. */
  async handleMuzoboxCallback(paymentId: string, purchaseRef: string) {
    const purchase = await this.findPurchase(purchaseRef);
    if (purchase.muzoboxPaymentId !== paymentId) {
      throw new BadRequestException('Payment does not match this purchase');
    }
    if (purchase.status !== 'PENDING') return { received: true };
    await this.reverify(purchase);
    return { received: true };
  }

  /** Worker tick: confirm abandoned PENDING purchases via Muzobox status API. */
  async reconcilePendingPurchases(limit = 20): Promise<{
    checked: number;
    granted: number;
    failed: number;
  }> {
    const now = Date.now();
    const pending = await this.prisma.searchCreditPurchase.findMany({
      where: {
        status: 'PENDING',
        muzoboxPaymentId: { not: null },
        createdAt: {
          gte: new Date(now - PURCHASE_RECONCILE_MAX_AGE_MS),
          lte: new Date(now - PURCHASE_RECONCILE_MIN_AGE_MS),
        },
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });

    let granted = 0;
    let failed = 0;
    for (const purchase of pending) {
      const status = await this.reverify(purchase);
      if (status.status === 'PAID') granted += 1;
      else if (status.status === 'FAILED') failed += 1;
    }
    return { checked: pending.length, granted, failed };
  }

  private resolveStatus(
    purchase: Awaited<ReturnType<typeof this.findPurchase>>,
  ) {
    if (purchase.status === 'PENDING' && purchase.muzoboxPaymentId) {
      return this.reverify(purchase);
    }
    return this.toStatus(purchase);
  }

  private async findPurchase(purchaseRef: string) {
    const purchase = await this.prisma.searchCreditPurchase.findUnique({
      where: { purchaseRef },
    });
    if (!purchase) throw new NotFoundException('Purchase not found');
    return purchase;
  }

  private async assertOwner(ownerUserId: string, req: Request) {
    const caller = await this.credits.purchaseActor(req);
    if (!caller || caller.userId !== ownerUserId) {
      throw new UnauthorizedException(
        'This purchase belongs to another account',
      );
    }
  }

  private async reverify(
    purchase: Awaited<ReturnType<typeof this.findPurchase>>,
    { strict = false }: { strict?: boolean } = {},
  ) {
    let remote: MuzoboxPaymentStatus;
    try {
      const response = await this.muzobox.get<MuzoboxPaymentStatus>(
        `proxy-payments/${encodeURIComponent(purchase.muzoboxPaymentId!)}/status`,
        { headers: muzoboxAuthHeaders(this.config) },
      );
      remote = response.data;
    } catch (error) {
      this.logger.warn(
        `Muzobox status check failed for ${purchase.purchaseRef}: ${error instanceof Error ? error.message : String(error)}`,
      );
      if (strict) {
        throw new ServiceUnavailableException(
          'Payment system is currently unavailable. Please try again later.',
        );
      }
      return this.toStatus(purchase);
    }
    if (
      remote?.referenceId !== purchase.purchaseRef ||
      remote.amount !== purchase.amount ||
      (purchase.razorpayOrderId &&
        remote.razorpayOrderId !== purchase.razorpayOrderId)
    ) {
      this.logger.warn(
        `Muzobox payment does not match purchase ${purchase.purchaseRef}`,
      );
      if (strict) {
        throw new ServiceUnavailableException(
          'Payment system is currently unavailable. Please try again later.',
        );
      }
      return this.toStatus(purchase);
    }
    if (remote.status === 'paid' && remote.razorpayPaymentId) {
      return this.grantCredits(purchase.id, remote.razorpayPaymentId);
    }
    if (remote.status === 'failed') {
      await this.prisma.searchCreditPurchase.updateMany({
        where: { id: purchase.id, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      return this.toStatus(await this.findPurchase(purchase.purchaseRef));
    }
    return this.toStatus(purchase);
  }

  /**
   * Atomically mark PAID and credit the wallet. Conditional update + unique
   * purchase row make duplicate callbacks/polling grant exactly once.
   */
  private async grantCredits(purchaseId: string, razorpayPaymentId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const purchase = await tx.searchCreditPurchase.findUnique({
        where: { id: purchaseId },
      });
      if (!purchase) throw new NotFoundException('Purchase not found');
      if (purchase.status === 'PAID')
        return { already: true as const, purchase };
      const claimed = await tx.searchCreditPurchase.updateMany({
        where: { id: purchaseId, status: 'PENDING' },
        data: {
          status: 'PAID',
          razorpayPaymentId,
          paidAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        return {
          already: true as const,
          purchase: await tx.searchCreditPurchase.findUniqueOrThrow({
            where: { id: purchaseId },
          }),
        };
      }
      await tx.searchCreditWallet.upsert({
        where: { userId: purchase.userId },
        create: {
          userId: purchase.userId,
          totalPurchased: purchase.creditQuantity,
          balance: purchase.creditQuantity,
        },
        update: {
          totalPurchased: { increment: purchase.creditQuantity },
          balance: { increment: purchase.creditQuantity },
        },
      });
      return {
        already: false as const,
        purchase: await tx.searchCreditPurchase.findUniqueOrThrow({
          where: { id: purchaseId },
        }),
      };
    });

    if (!result.already) {
      this.capturePurchaseConversion(result.purchase);
      posthog?.metrics.count(METRIC.SEARCH_CREDIT_PURCHASES);
      await this.sendPurchaseEmail(result.purchase);
    }

    return this.toStatus(result.purchase);
  }

  /**
   * Attribute conversion + revenue to the browser person who saw the
   * experiment. Falls back to the Auth0 user id only when the checkout
   * request never sent a PostHog id (legacy / broken clients).
   */
  private capturePurchaseConversion(purchase: {
    purchaseRef: string;
    userId: string;
    amount: number;
    currency: string;
    creditQuantity: number;
    bonusCredits: number;
    bonusReason: string | null;
    posthogDistinctId: string | null;
    pricingVariant: string | null;
  }): void {
    const distinctId = purchase.posthogDistinctId?.trim() || purchase.userId;
    const properties = {
      purchase_ref: purchase.purchaseRef,
      $revenue: purchase.amount,
      revenue: purchase.amount,
      amount: purchase.amount,
      currency: purchase.currency,
      credits: purchase.creditQuantity,
      bonus_credits: purchase.bonusCredits,
      bonus_reason: purchase.bonusReason,
      product: 'search_credits_pack',
      verification_source: 'server_grant',
      ...(purchase.pricingVariant
        ? {
            $feature_flag: SEARCH_CREDITS_PRICING_FLAG_KEY,
            $feature_flag_response: purchase.pricingVariant,
          }
        : {}),
    };
    // Funnel metrics use checkout_completed; revenue dashboards use purchase_completed.
    this.analytics?.capture(
      'search_credits_checkout_completed',
      properties,
      distinctId,
    );
    this.analytics?.capture(
      'search_credits_purchase_completed',
      properties,
      distinctId,
    );
  }

  private async sendPurchaseEmail(
    purchase: Awaited<ReturnType<typeof this.findPurchase>>,
  ) {
    if (!this.notifications) return;
    const user = await this.prisma.user.findUnique({
      where: { id: purchase.userId },
      select: { email: true, name: true },
    });
    // Buyers who gave only a mobile number have no email: the owner still
    // gets the receipt (sendEmail Bcc's the owner on every buyer email).
    const to =
      purchase.contactEmail?.trim() ||
      user?.email?.trim() ||
      this.notifications.monitoringAdminEmail;
    if (!to) return;
    const { subject, html } = renderSearchCreditsPurchaseEmail({
      name: user?.name ?? purchase.contactMobile,
      credits: purchase.creditQuantity,
      bonusCredits: purchase.bonusCredits,
      bonusReason: purchase.bonusReason,
      amountInr: purchase.amount,
      purchaseRef: purchase.purchaseRef,
    });
    const sent = await this.notifications.sendEmail(to, subject, html);
    if (!sent) {
      this.logger.warn(
        `Purchase receipt email was not sent for ${purchase.purchaseRef}`,
      );
    }
  }

  private toResponse(purchase: {
    payUrl: string;
    purchaseRef: string;
    amount?: number;
    creditQuantity: number;
    bonusCredits?: number | null;
    bonusReason?: string | null;
  }) {
    const bonusCredits = purchase.bonusCredits ?? 0;
    return {
      purchaseRef: purchase.purchaseRef,
      payUrl: purchase.payUrl,
      amount: purchase.amount ?? CREDIT_PACK_PRICE_INR,
      credits: purchase.creditQuantity,
      bonusCredits,
      bonusReason: bonusCredits > 0 ? (purchase.bonusReason ?? null) : null,
      currency: CREDIT_PACK_CURRENCY,
    };
  }

  private async toStatus(
    purchase: Awaited<ReturnType<typeof this.findPurchase>>,
  ) {
    const wallet = await this.prisma.searchCreditWallet.findUnique({
      where: { userId: purchase.userId },
      select: { balance: true, totalPurchased: true },
    });
    return {
      purchaseRef: purchase.purchaseRef,
      status: purchase.status,
      amount: purchase.amount,
      credits: purchase.creditQuantity,
      bonusCredits: purchase.bonusCredits ?? 0,
      bonusReason: purchase.bonusReason ?? null,
      paidAt: purchase.paidAt?.toISOString() ?? null,
      balance: wallet?.balance ?? 0,
      totalPurchased: wallet?.totalPurchased ?? 0,
    };
  }
}
