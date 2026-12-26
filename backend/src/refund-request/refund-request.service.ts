import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import type { ChartAlertPayment, RefundRequest } from '@prisma/client';
import { isAxiosError } from 'axios';
import type { AxiosInstance } from 'axios';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { RazorpayClient } from '../chart-alert-payments/razorpay.client';
import {
  createMuzoboxClient,
  muzoboxAuthHeaders,
} from '../common/muzobox-client';
import {
  extract10DigitIndianMobile,
  isValidEmail,
  normalizeEmailInput,
} from '../common/validation.utils';
import { to5DigitTrainNo } from '../irctc/irctc.service';

export type CreateRefundRequestInput = {
  kind?: string;
  email?: string;
  phone?: string;
  trainNumber?: string;
  journeyDate?: string;
  txnId?: string;
};

export type CreateRefundRequestResult = {
  id: string;
  duplicate: boolean;
  autoRefunded?: boolean;
  amount?: number;
  refundId?: string | null;
};

export type RefundResolveResult = {
  ok: true;
  status: 'RESOLVED' | 'REJECTED';
  refund?: {
    refundId?: string | null;
    razorpayPaymentId?: string | null;
    amount?: number;
    emailSent: boolean;
  };
};

interface MuzoboxRefundResponse {
  status?: string;
  amount?: number;
  referenceId?: string | null;
  razorpayPaymentId?: string | null;
  razorpayRefundId?: string;
  refundedAt?: string;
}

interface MuzoboxStatusResponse {
  status?: string;
  amount?: number;
  referenceId?: string | null;
  razorpayPaymentId?: string | null;
  razorpay_payment_id?: string | null;
  razorpayOrderId?: string | null;
  razorpay_order_id?: string | null;
}

const JOURNEY_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TRAIN_NUMBER_RE = /^\d{5}$/;
const DUPLICATE_WINDOW_MS = 24 * 3600 * 1000;

const isSearchCreditsKind = (kind: unknown): boolean =>
  typeof kind === 'string' && kind.trim().toUpperCase() === 'SEARCH_CREDITS';

const phoneLookupVariants = (phone: string | null | undefined): string[] => {
  const digits = extract10DigitIndianMobile(phone);
  return digits ? [digits, `91${digits}`, `+91${digits}`, `0${digits}`] : [];
};

@Injectable()
export class RefundRequestService {
  private readonly logger = new Logger(RefundRequestService.name);
  private readonly muzoboxClient: AxiosInstance;

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationService,
    private configService: ConfigService,
    @Optional() private razorpay?: RazorpayClient,
  ) {
    this.muzoboxClient = createMuzoboxClient(this.configService);
  }

  /**
   * Validate + store a refund request.
   * If the requested refund amount is <= 25, automatically initiates the refund
   * through Muzobox proxy API and emails the customer right away.
   * Otherwise, queues as PENDING for manual admin review.
   */
  async create(
    input: CreateRefundRequestInput,
  ): Promise<CreateRefundRequestResult> {
    if (isSearchCreditsKind(input.kind)) {
      return this.createCreditsRefund(input);
    }

    const email = String(input.email ?? '')
      .trim()
      .toLowerCase();
    if (!isValidEmail(email)) {
      throw new BadRequestException({
        code: 'INVALID_EMAIL',
        message: 'Email must be a valid email address.',
      });
    }

    const trainNumber = to5DigitTrainNo(input.trainNumber);
    if (!TRAIN_NUMBER_RE.test(trainNumber)) {
      throw new BadRequestException({
        code: 'INVALID_TRAIN_NUMBER',
        message: 'Train number must be 5 digits.',
      });
    }

    const journeyDate = String(input.journeyDate ?? '')
      .trim()
      .slice(0, 10);
    if (!JOURNEY_DATE_RE.test(journeyDate)) {
      throw new BadRequestException({
        code: 'INVALID_JOURNEY_DATE',
        message: 'Journey date must be in YYYY-MM-DD format.',
      });
    }

    const txnId =
      String(input.txnId ?? '')
        .trim()
        .slice(0, 255) || null;
    const journeyDateObj = new Date(journeyDate);

    const existing = await this.prisma.refundRequest.findFirst({
      where: {
        kind: 'CHART_ALERT',
        email,
        trainNumber,
        journeyDate: journeyDateObj,
        status: 'PENDING',
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
    });
    if (existing) {
      void this.sendAdminEmail({ ...existing, duplicate: true }).catch((err) =>
        this.logger.error(
          `Refund admin email failed (duplicate ${existing.id}): ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
      return { id: existing.id, duplicate: true };
    }

    const created = await this.prisma.refundRequest.create({
      data: {
        kind: 'CHART_ALERT',
        email,
        trainNumber,
        journeyDate: journeyDateObj,
        txnId,
      },
    });

    // Evaluate auto-refund: only for transaction-verified requests where the
    // payment's contact email matches, and amount <= 25.
    const {
      payment,
      razorpayPaymentId: initialPaymentId,
      matchedVia,
    } = await this.findPaymentAndRazorpayId(created);

    const paymentAmount = payment?.amount ?? 10;
    const txnVerified = matchedVia === 'txn';
    if (payment && txnVerified && paymentAmount <= 25) {
      const refundAmount = Math.max(1, Math.round(paymentAmount * 0.5));
      this.logger.log(
        `Auto-refund eligible for request ${created.id}: 50% amount=₹${refundAmount} (original=₹${paymentAmount}, <= 25, txn-verified). Initiating refund via Muzobox...`,
      );
      try {
        let razorpayPaymentId = initialPaymentId;
        let razorpayRefundId: string | null =
          payment.razorpayRefundId?.trim() || null;

        if (payment.refundStatus !== 'SUCCEEDED' || !razorpayRefundId) {
          const refundResult = await this.executeMuzoboxRefund(
            created,
            payment,
            razorpayPaymentId,
            refundAmount,
          );
          razorpayRefundId = refundResult.refundId;
          if (refundResult.razorpayPaymentId && !razorpayPaymentId) {
            razorpayPaymentId = refundResult.razorpayPaymentId;
          }
        }

        // Mark request as RESOLVED immediately
        await this.prisma.refundRequest.update({
          where: { id: created.id },
          data: {
            status: 'RESOLVED',
            refundId: razorpayRefundId,
            razorpayPaymentId,
            refundAmount,
            refundedAt: new Date(),
            refundError: null,
          },
        });

        // Email customer with 50% refund transaction ID and alert details
        void this.sendCustomerRefundEmail({
          entry: created,
          payment,
          amount: refundAmount,
          refundId: razorpayRefundId || 'N/A',
          paymentId: razorpayPaymentId || undefined,
        }).catch((err) =>
          this.logger.error(
            `Auto-refund email failed (${created.id}): ${err instanceof Error ? err.message : String(err)}`,
          ),
        );

        return {
          id: created.id,
          duplicate: false,
          autoRefunded: true,
          amount: refundAmount,
          refundId: razorpayRefundId,
        };
      } catch (autoErr) {
        this.logger.warn(
          `Auto-refund failed for request ${created.id}: ${autoErr instanceof Error ? autoErr.message : String(autoErr)}; falling back to manual admin review`,
        );
      }
    }

    // Default flow: notify admin for manual review (unverified requests or
    // auto-refund pending/failed)
    void this.sendAdminEmail({ ...created, duplicate: false }).catch((err) =>
      this.logger.error(
        `Refund admin email failed (${created.id}): ${err instanceof Error ? err.message : String(err)}`,
      ),
    );
    return {
      id: created.id,
      duplicate: false,
      autoRefunded: false,
      amount: txnVerified
        ? Math.max(1, Math.round((payment?.amount ?? 10) * 0.5))
        : undefined,
    };
  }

  /**
   * Queue a search-credits refund. The customer only needs to share the email
   * or phone used at checkout; fulfilment stays with admin review.
   */
  private async createCreditsRefund(
    input: CreateRefundRequestInput,
  ): Promise<CreateRefundRequestResult> {
    const emailRaw = normalizeEmailInput(
      String(input.email ?? ''),
    ).toLowerCase();
    const email = emailRaw || null;
    if (email && !isValidEmail(email)) {
      throw new BadRequestException({
        code: 'INVALID_EMAIL',
        message: 'Email must be a valid email address.',
      });
    }

    const phoneDigits = extract10DigitIndianMobile(input.phone);
    if (String(input.phone ?? '').trim() && !phoneDigits) {
      throw new BadRequestException({
        code: 'INVALID_PHONE',
        message: 'Phone must be a valid 10-digit Indian mobile number.',
      });
    }
    const phone = phoneDigits ? `+91${phoneDigits}` : null;

    if (!email && !phone) {
      throw new BadRequestException({
        code: 'CONTACT_REQUIRED',
        message:
          'Enter the email or phone number used for the credits purchase.',
      });
    }

    const existing = await this.prisma.refundRequest.findFirst({
      where: {
        kind: 'SEARCH_CREDITS',
        status: 'PENDING',
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
        OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])],
      },
    });
    if (existing) {
      void this.sendAdminEmail({ ...existing, duplicate: true }).catch((err) =>
        this.logger.error(
          `Refund admin email failed (duplicate ${existing.id}): ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
      return { id: existing.id, duplicate: true };
    }

    const created = await this.prisma.refundRequest.create({
      data: { kind: 'SEARCH_CREDITS', email, phone },
    });
    void this.sendAdminEmail({ ...created, duplicate: false }).catch((err) =>
      this.logger.error(
        `Refund admin email failed (${created.id}): ${err instanceof Error ? err.message : String(err)}`,
      ),
    );
    return { id: created.id, duplicate: false, autoRefunded: false };
  }

  /**
   * Preview/quote the refund amount from transaction ID / details before final submission.
   */
  async getQuote(input: CreateRefundRequestInput): Promise<{
    ok: true;
    found: boolean;
    amount: number;
    currency: string;
    autoRefundEligible: boolean;
    trainNumber: string;
    journeyDate: string;
  }> {
    const email = String(input.email ?? '')
      .trim()
      .toLowerCase();
    const trainNumber = to5DigitTrainNo(input.trainNumber);
    const journeyDate = String(input.journeyDate ?? '')
      .trim()
      .slice(0, 10);
    const txnId = String(input.txnId ?? '').trim() || null;

    const dummyEntry: RefundRequest = {
      id: 'quote-preview',
      kind: 'CHART_ALERT',
      email,
      phone: null,
      trainNumber,
      journeyDate: journeyDate ? new Date(journeyDate) : new Date(),
      txnId,
      status: 'PENDING',
      refundId: null,
      razorpayPaymentId: null,
      refundAmount: null,
      refundedAt: null,
      refundError: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const { payment, matchedVia } =
      await this.findPaymentAndRazorpayId(dummyEntry);
    // Only disclose payment existence/amount when the transaction reference
    // verifies against the email — otherwise this endpoint would be a
    // financial-status oracle for arbitrary people.
    // Refund policy: we process 50% of the amount.
    const verified = Boolean(payment && matchedVia === 'txn');
    const fullAmount = verified ? (payment?.amount ?? 0) : 0;
    const amount = verified ? Math.max(1, Math.round(fullAmount * 0.5)) : 0;
    const autoRefundEligible = verified && amount <= 25;

    return {
      ok: true,
      found: verified,
      amount,
      currency: 'INR',
      autoRefundEligible,
      trainNumber,
      journeyDate,
    };
  }

  /** Newest-first list for the admin dashboard with payment and 50% refund amounts. */
  async list() {
    const entries = await this.prisma.refundRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const txnIds = entries
      .map((e) => e.txnId?.trim())
      .filter((id): id is string => Boolean(id));

    const payments = txnIds.length
      ? await this.prisma.chartAlertPayment.findMany({
          where: {
            OR: [
              { id: { in: txnIds } },
              { razorpayPaymentId: { in: txnIds } },
              { muzoboxPaymentId: { in: txnIds } },
            ],
          },
          select: {
            id: true,
            razorpayPaymentId: true,
            muzoboxPaymentId: true,
            amount: true,
          },
        })
      : [];

    const paymentMap = new Map<string, number>();
    for (const p of payments) {
      if (p.id) paymentMap.set(p.id, p.amount);
      if (p.razorpayPaymentId) paymentMap.set(p.razorpayPaymentId, p.amount);
      if (p.muzoboxPaymentId) paymentMap.set(p.muzoboxPaymentId, p.amount);
    }

    const creditEntries = entries.filter((e) => e.kind === 'SEARCH_CREDITS');
    const creditPurchasesByRequest =
      await this.findCreditPurchasesForRequests(creditEntries);

    return entries.map((entry) => ({
      ...entry,
      paymentAmount:
        entry.kind === 'SEARCH_CREDITS'
          ? (creditPurchasesByRequest.get(entry.id)?.[0]?.amount ?? null)
          : entry.txnId
            ? (paymentMap.get(entry.txnId) ?? null)
            : null,
      creditPurchases: creditPurchasesByRequest.get(entry.id) ?? [],
    }));
  }

  private async findCreditPurchasesForRequests(
    entries: Array<{ id: string; email: string | null; phone: string | null }>,
  ): Promise<
    Map<
      string,
      Array<{
        id: string;
        purchaseRef: string;
        amount: number;
        creditQuantity: number;
        bonusCredits: number;
        contactEmail: string | null;
        contactMobile: string | null;
        paidAt: Date | null;
      }>
    >
  > {
    const result = new Map<
      string,
      Array<{
        id: string;
        purchaseRef: string;
        amount: number;
        creditQuantity: number;
        bonusCredits: number;
        contactEmail: string | null;
        contactMobile: string | null;
        paidAt: Date | null;
      }>
    >();
    if (!entries.length) return result;

    const emails = [
      ...new Set(
        entries
          .map((e) => e.email?.trim().toLowerCase())
          .filter((e): e is string => Boolean(e)),
      ),
    ];
    const phones = [
      ...new Set(entries.flatMap((e) => phoneLookupVariants(e.phone))),
    ];
    if (!emails.length && !phones.length) return result;

    const purchases = await this.prisma.searchCreditPurchase.findMany({
      where: {
        status: 'PAID',
        OR: [
          ...emails.map((email) => ({
            contactEmail: { equals: email, mode: 'insensitive' as const },
          })),
          ...emails.map((email) => ({
            user: { email: { equals: email, mode: 'insensitive' as const } },
          })),
          ...(phones.length
            ? [
                { contactMobile: { in: phones } },
                { user: { phone: { in: phones } } },
              ]
            : []),
        ],
      },
      select: {
        id: true,
        purchaseRef: true,
        amount: true,
        creditQuantity: true,
        bonusCredits: true,
        contactEmail: true,
        contactMobile: true,
        paidAt: true,
        user: { select: { email: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    for (const entry of entries) {
      const email = entry.email?.trim().toLowerCase() || null;
      const phoneDigits = extract10DigitIndianMobile(entry.phone);
      result.set(
        entry.id,
        purchases
          .filter((p) => {
            const purchaseEmail = String(p.contactEmail ?? p.user.email ?? '')
              .trim()
              .toLowerCase();
            const purchasePhone =
              extract10DigitIndianMobile(p.contactMobile) ||
              extract10DigitIndianMobile(p.user.phone);
            return (
              (email && purchaseEmail === email) ||
              (phoneDigits && purchasePhone === phoneDigits)
            );
          })
          .map(({ user: _user, ...purchase }) => purchase),
      );
    }
    return result;
  }

  /**
   * Resolve or reject a refund request.
   * On RESOLVE:
   * 1. Finds the chart alert payment and determines the Razorpay payment ID from txnId/details.
   * 2. Initiates the refund via the Muzobox proxy API (or direct Razorpay fallback).
   * 3. Updates the database records (both RefundRequest and ChartAlertPayment).
   * 4. Sends a confirmation email to the user with the Razorpay refund ID and alert details.
   */
  async setStatus(id: string, status: string): Promise<RefundResolveResult> {
    const normalized = String(status ?? '')
      .trim()
      .toUpperCase();
    if (!['RESOLVED', 'REJECTED'].includes(normalized)) {
      throw new BadRequestException({
        code: 'INVALID_STATUS',
        message: 'Status must be RESOLVED or REJECTED.',
      });
    }

    const entry = await this.prisma.refundRequest.findUnique({
      where: { id: String(id ?? '').trim() },
    });
    if (!entry) {
      throw new NotFoundException('Refund request not found');
    }

    if (normalized === 'REJECTED') {
      await this.prisma.refundRequest.update({
        where: { id: entry.id },
        data: { status: 'REJECTED' },
      });
      return { ok: true, status: 'REJECTED' };
    }

    // Credits refunds are fulfilled by admin after looking up the purchase.
    if (entry.kind === 'SEARCH_CREDITS') {
      await this.prisma.refundRequest.update({
        where: { id: entry.id },
        data: { status: 'RESOLVED' },
      });
      return { ok: true, status: 'RESOLVED' };
    }

    // 1. Locate payment and find Razorpay payment ID
    const { payment, razorpayPaymentId: initialPaymentId } =
      await this.findPaymentAndRazorpayId(entry);

    if (!payment) {
      throw new BadRequestException({
        code: 'PAYMENT_NOT_FOUND',
        message: `Could not find a matching chart alert payment for transaction ID "${entry.txnId || 'N/A'}" or email "${entry.email}". Please verify the transaction details.`,
      });
    }

    let razorpayPaymentId = initialPaymentId;
    let razorpayRefundId =
      payment.razorpayRefundId?.trim() || entry.refundId?.trim() || null;

    // Always process 50% of the amount instead of the full amount
    const originalAmount = payment.amount ?? 10;
    const targetRefundAmount = Math.max(1, Math.round(originalAmount * 0.5));
    const refundAmount =
      payment.refundStatus === 'SUCCEEDED' && payment.refundAmount != null
        ? payment.refundAmount
        : targetRefundAmount;

    // 2. Initiate refund via Muzobox proxy API if not already refunded
    if (payment.refundStatus === 'SUCCEEDED' && razorpayRefundId) {
      this.logger.log(
        `Payment ${payment.id} already marked SUCCEEDED with refundId=${razorpayRefundId}`,
      );
    } else {
      const refundResult = await this.executeMuzoboxRefund(
        entry,
        payment,
        razorpayPaymentId,
        refundAmount,
      );
      razorpayRefundId = refundResult.refundId;
      if (refundResult.razorpayPaymentId && !razorpayPaymentId) {
        razorpayPaymentId = refundResult.razorpayPaymentId;
      }
    }

    // 3. Update the RefundRequest record
    await this.prisma.refundRequest.update({
      where: { id: entry.id },
      data: {
        status: 'RESOLVED',
        refundId: razorpayRefundId,
        razorpayPaymentId,
        refundAmount,
        refundedAt: new Date(),
        refundError: null,
      },
    });

    // 4. Send email notification to the customer with refund ID and alert details
    const emailSent = await this.sendCustomerRefundEmail({
      entry,
      payment,
      amount: refundAmount,
      refundId: razorpayRefundId || 'N/A',
      paymentId: razorpayPaymentId || undefined,
    });

    return {
      ok: true,
      status: 'RESOLVED',
      refund: {
        refundId: razorpayRefundId,
        razorpayPaymentId,
        amount: refundAmount,
        emailSent,
      },
    };
  }

  /**
   * Find matching ChartAlertPayment and determine the Razorpay payment ID.
   * Matches by:
   * 1. payment.id (cuid payment reference from confirmation emails, e.g. cmwd7vein...)
   * 2. payment.razorpayPaymentId (e.g. pay_...)
   * 3. payment.muzoboxPaymentId (e.g. mb_...)
   * 4. payment.razorpayOrderId (e.g. order_...)
   * 5. payment.journeyRequestId
   * 6. Fallback: contactEmail + trainNumber + journeyDate on PAID payments
   */
  /**
   * Locate the payment a refund request refers to.
   *
   * Ownership rule (security): a payment is only *verified* when the caller
   * supplies the transaction reference emailed to the payer AND that payment's
   * contact email matches the request email. Email+train+date matching alone
   * never verifies ownership — it is only used so admin reviewers can see
   * which payment a request likely refers to.
   */
  private async findPaymentAndRazorpayId(entry: RefundRequest): Promise<{
    payment: ChartAlertPayment | null;
    razorpayPaymentId: string | null;
    matchedVia: 'txn' | 'profile' | null;
  }> {
    const txnId = entry.txnId?.trim() || null;
    const email = entry.email?.trim().toLowerCase();
    let payment: ChartAlertPayment | null = null;
    let matchedVia: 'txn' | 'profile' | null = null;

    const emailMatches = (candidate: ChartAlertPayment): boolean =>
      Boolean(email) &&
      String(candidate.contactEmail ?? '')
        .trim()
        .toLowerCase() === email;

    if (!email || !entry.trainNumber || !entry.journeyDate) {
      return { payment: null, razorpayPaymentId: null, matchedVia: null };
    }

    if (txnId) {
      // 1. Payment CUID reference (sent to users as paymentRef in confirmation email)
      const byCuid = await this.prisma.chartAlertPayment.findUnique({
        where: { id: txnId },
      });
      payment = byCuid ?? null;

      // 2. Direct Razorpay payment ID
      if (!payment) {
        payment = await this.prisma.chartAlertPayment.findFirst({
          where: { razorpayPaymentId: txnId },
        });
      }

      // 3. Muzobox payment ID
      if (!payment) {
        payment = await this.prisma.chartAlertPayment.findFirst({
          where: { muzoboxPaymentId: txnId },
        });
      }

      // 4. Razorpay order ID
      if (!payment) {
        payment = await this.prisma.chartAlertPayment.findFirst({
          where: { razorpayOrderId: txnId },
        });
      }

      // 5. Journey request ID
      if (!payment) {
        payment = await this.prisma.chartAlertPayment.findFirst({
          where: { journeyRequestId: txnId },
        });
      }

      // Ownership check: the transaction reference only counts when it
      // belongs to the email on the request. Anything else is unverified —
      // a leaked/forwarded paymentRef must not grant refund control.
      if (payment && !emailMatches(payment)) {
        return { payment: null, razorpayPaymentId: null, matchedVia: null };
      }
      if (payment) matchedVia = 'txn';
    }

    // 6. Fallback: search by email + trainNumber + journeyDate (admin-review
    // matching only — never sufficient for automatic refunds).
    if (!payment) {
      const candidates = await this.prisma.chartAlertPayment.findMany({
        where: {
          OR: [
            { contactEmail: { equals: email, mode: 'insensitive' } },
            { contactEmail: email },
          ],
          status: 'PAID',
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });

      const entryDateStr =
        entry.journeyDate instanceof Date
          ? entry.journeyDate.toISOString().slice(0, 10)
          : String(entry.journeyDate).slice(0, 10);
      const cleanEntryTrain = String(entry.trainNumber).replace(/\D/g, '');

      for (const candidate of candidates) {
        const payload = (candidate.journeyPayload ?? {}) as Record<string, any>;
        const pTrain = String(payload.trainNumber ?? '').replace(/\D/g, '');
        const pDate = String(payload.journeyDate ?? '').slice(0, 10);
        if (pTrain === cleanEntryTrain && pDate === entryDateStr) {
          payment = candidate;
          break;
        }
      }
      if (payment) matchedVia = 'profile';
    }

    if (!payment) {
      return { payment: null, razorpayPaymentId: null, matchedVia: null };
    }

    // Determine the Razorpay payment ID
    let razorpayPaymentId = payment.razorpayPaymentId?.trim() || null;

    // If missing on payment row and txnId starts with "pay_", txnId is the Razorpay payment ID
    if (!razorpayPaymentId && txnId && txnId.startsWith('pay_')) {
      razorpayPaymentId = txnId;
      await this.prisma.chartAlertPayment.update({
        where: { id: payment.id },
        data: { razorpayPaymentId },
      });
    }

    // If still missing and muzoboxPaymentId is present, query Muzobox status endpoint to fetch it
    if (!razorpayPaymentId && payment.muzoboxPaymentId) {
      try {
        const res = await this.muzoboxClient.get<MuzoboxStatusResponse>(
          `proxy-payments/${encodeURIComponent(payment.muzoboxPaymentId)}/status`,
          { headers: muzoboxAuthHeaders(this.configService) },
        );
        const remote = res.data ?? {};
        const remotePaymentId =
          remote.razorpayPaymentId || remote.razorpay_payment_id;
        if (remotePaymentId) {
          razorpayPaymentId = remotePaymentId;
          await this.prisma.chartAlertPayment.update({
            where: { id: payment.id },
            data: {
              razorpayPaymentId,
              razorpayOrderId:
                remote.razorpayOrderId ||
                remote.razorpay_order_id ||
                payment.razorpayOrderId,
            },
          });
        }
      } catch (err) {
        this.logger.warn(
          `Failed to check Muzobox status for payment ref=${payment.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return { payment, razorpayPaymentId, matchedVia };
  }

  /**
   * Initiate refund via Muzobox proxy payment refund endpoint.
   * Falls back to direct Razorpay if Muzobox proxy payment is unavailable and direct Razorpay is configured.
   */
  private async executeMuzoboxRefund(
    entry: RefundRequest,
    payment: ChartAlertPayment,
    razorpayPaymentId: string | null,
    refundAmount: number,
  ): Promise<{ refundId: string; razorpayPaymentId?: string | null }> {
    const proxyPaymentId =
      payment.muzoboxPaymentId?.trim() ||
      razorpayPaymentId?.trim() ||
      (entry.txnId?.startsWith('pay_') ? entry.txnId.trim() : null);

    if (!proxyPaymentId) {
      throw new BadRequestException({
        code: 'NO_PAYMENT_GATEWAY_ID',
        message: `Cannot initiate refund: No Muzobox payment ID or Razorpay payment ID found on payment ref=${payment.id}.`,
      });
    }

    try {
      const res = await this.muzoboxClient.post<MuzoboxRefundResponse>(
        `proxy-payments/${encodeURIComponent(proxyPaymentId)}/refund`,
        {
          amount: refundAmount,
          reason:
            `Manual 50% refund for ${entry.email ?? 'unknown'} - Train ${entry.trainNumber ?? 'N/A'}`.slice(
              0,
              500,
            ),
          referenceId: payment.id,
        },
        { headers: muzoboxAuthHeaders(this.configService) },
      );

      const data = res.data ?? {};
      const status = String(data.status ?? '').toLowerCase();
      if (status !== 'refunded' && status !== 'already_refunded') {
        throw new Error(
          `Muzobox refund returned unexpected status: ${String(data.status ?? 'missing')}`,
        );
      }

      const refundId =
        data.razorpayRefundId ??
        payment.razorpayRefundId ??
        `rfnd_mb_${payment.id}`;
      const foundPaymentId = data.razorpayPaymentId || razorpayPaymentId;

      await this.prisma.chartAlertPayment.update({
        where: { id: payment.id },
        data: {
          refundStatus: 'SUCCEEDED',
          razorpayRefundId: refundId,
          ...(foundPaymentId ? { razorpayPaymentId: foundPaymentId } : {}),
          refundAmount:
            typeof data.amount === 'number' ? data.amount : refundAmount,
          refundedAt: data.refundedAt ? new Date(data.refundedAt) : new Date(),
          refundResponse: data as unknown as Prisma.InputJsonValue,
          refundError: null,
        },
      });

      this.logger.log(
        `Muzobox refund succeeded for payment=${payment.id} refundId=${refundId} amount=${refundAmount}`,
      );

      return { refundId, razorpayPaymentId: foundPaymentId };
    } catch (err: unknown) {
      const msg = this.describeMuzoboxError(err);
      const lower = msg.toLowerCase();

      // Check if gateway reports already refunded
      if (
        lower.includes('already refunded') ||
        lower.includes('already_refunded') ||
        lower.includes('fully refunded already')
      ) {
        this.logger.warn(
          `Payment ${payment.id} was already refunded on gateway: ${msg}`,
        );
        const refundId =
          payment.razorpayRefundId || `rfnd_already_refunded_${payment.id}`;
        await this.prisma.chartAlertPayment.update({
          where: { id: payment.id },
          data: {
            refundStatus: 'SUCCEEDED',
            razorpayRefundId: refundId,
            refundAmount,
            refundedAt: new Date(),
            refundError: null,
          },
        });
        return { refundId, razorpayPaymentId };
      }

      // If direct Razorpay client is configured and we have a direct razorpayPaymentId, try fallback
      if (razorpayPaymentId && this.razorpay && this.razorpay.isConfigured) {
        try {
          this.logger.warn(
            `Muzobox refund failed (${msg}); attempting direct Razorpay refund for payment ${razorpayPaymentId}`,
          );
          const directRefund = await this.razorpay.createRefund({
            paymentId: razorpayPaymentId,
            amountPaise: refundAmount * 100,
            notes: {
              refundRequestId: entry.id,
              paymentRef: payment.id,
              reason:
                `Manual 50% refund for ${entry.email ?? 'unknown'} - Train ${entry.trainNumber ?? 'N/A'}`.slice(
                  0,
                  200,
                ),
            },
          });
          const refundId = directRefund.id || `rfnd_direct_${payment.id}`;
          await this.prisma.chartAlertPayment.update({
            where: { id: payment.id },
            data: {
              refundStatus: 'SUCCEEDED',
              razorpayRefundId: refundId,
              refundAmount,
              refundedAt: new Date(),
              refundError: null,
            },
          });
          return { refundId, razorpayPaymentId };
        } catch (directErr) {
          const directMsg =
            directErr instanceof Error ? directErr.message : String(directErr);
          const combinedMsg = `${msg}; Direct Razorpay: ${directMsg}`;
          await this.recordRefundFailure(entry.id, payment.id, combinedMsg);
          throw new BadRequestException(
            `Refund failed via Muzobox: ${msg}. Direct Razorpay fallback also failed: ${directMsg}`,
          );
        }
      }

      await this.recordRefundFailure(entry.id, payment.id, msg);
      throw new BadRequestException(msg);
    }
  }

  /** Record refund failure message on both models so the dashboard indicates why. */
  private async recordRefundFailure(
    refundRequestId: string,
    paymentId: string,
    error: string,
  ): Promise<void> {
    const errorSnippet = error.slice(0, 1000);
    await Promise.all([
      this.prisma.refundRequest.update({
        where: { id: refundRequestId },
        data: { refundError: errorSnippet },
      }),
      this.prisma.chartAlertPayment.update({
        where: { id: paymentId },
        data: { refundStatus: 'FAILED', refundError: errorSnippet },
      }),
    ]);
  }

  /** Send customer email notifying them of the refund and displaying the alert details. */
  private async sendCustomerRefundEmail(params: {
    entry: RefundRequest;
    payment: ChartAlertPayment;
    amount: number;
    refundId: string;
    paymentId?: string;
  }): Promise<boolean> {
    const { entry, payment, amount, refundId, paymentId } = params;
    const payload = (payment.journeyPayload ?? {}) as Record<string, any>;
    const trainNumber = String(
      payload.trainNumber || entry.trainNumber || '',
    ).trim();

    let trainName = String(payload.trainName || '').trim();
    if (!trainName) {
      try {
        const train = await this.prisma.trainList.findFirst({
          where: { trainNumber },
          select: { label: true },
        });
        if (train) {
          const dashIndex = train.label.indexOf('-');
          trainName =
            dashIndex >= 0
              ? train.label.slice(dashIndex + 1).trim()
              : train.label;
        }
      } catch {
        // Non-blocking lookup failure
      }
    }

    const fromStationCode = String(payload.fromStationCode || '').trim();
    const toStationCode = String(payload.toStationCode || '').trim();
    const journeyDateStr = String(
      payload.journeyDate ||
        (entry.journeyDate instanceof Date
          ? entry.journeyDate.toISOString().slice(0, 10)
          : (entry.journeyDate ?? '')),
    ).slice(0, 10);
    const classCode = String(payload.classCode || '').trim();
    const recipient =
      entry.email || String(payload.email || payment.contactEmail || '').trim();

    try {
      return await this.notifications.sendManualRefundProcessedEmail({
        email: recipient,
        amount,
        refundId,
        paymentId,
        trainNumber,
        trainName: trainName || undefined,
        fromStationCode: fromStationCode || undefined,
        toStationCode: toStationCode || undefined,
        journeyDate: journeyDateStr,
        classCode: classCode || undefined,
      });
    } catch (err) {
      this.logger.error(
        `Failed to send refund email to ${recipient} for request ${entry.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  }

  private sendAdminEmail(entry: {
    id: string;
    kind?: string | null;
    email: string | null;
    phone?: string | null;
    trainNumber: string | null;
    journeyDate: Date | null;
    txnId: string | null;
    createdAt: Date;
    duplicate: boolean;
  }): Promise<boolean> {
    return this.notifications.sendRefundRequestAdminEmail({
      id: entry.id,
      kind: entry.kind === 'SEARCH_CREDITS' ? 'SEARCH_CREDITS' : 'CHART_ALERT',
      email: entry.email ?? '',
      phone: entry.phone,
      trainNumber: entry.trainNumber ?? '',
      journeyDate: entry.journeyDate
        ? entry.journeyDate.toISOString().slice(0, 10)
        : '',
      txnId: entry.txnId,
      createdAt: entry.createdAt.toISOString(),
      duplicate: entry.duplicate,
    });
  }

  private describeMuzoboxError(err: unknown): string {
    if (isAxiosError(err)) {
      const payload = err.response?.data as
        | { message?: unknown; error?: unknown }
        | undefined;
      const fromBody =
        (Array.isArray(payload?.message)
          ? payload?.message.join('; ')
          : payload?.message) ?? payload?.error;
      if (typeof fromBody === 'string' && fromBody.trim())
        return `Muzobox refund failed: ${fromBody.trim().slice(0, 500)}`;
      if (err.response?.status)
        return `Muzobox refund failed with HTTP ${err.response.status}`;
      return `Muzobox refund request failed: ${err.message}`;
    }
    return err instanceof Error ? err.message : String(err);
  }
}
