import { createHash, randomBytes, randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type {
  SearchUsageDebitStatus,
  SearchUsageOutcome,
  SearchUsageSource,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isPrismaUniqueViolation } from '../common/prisma-errors';
import { ADMIN_PASSWORD_HEADER, assertAdminAuth } from '../common/admin-auth';
import { isValidEmail, normalizeEmailInput } from '../common/validation.utils';
import { NotificationService } from '../notification/notification.service';
import { renderSearchCreditsBonusEmail } from './search-credits-email';
import { Auth0Service } from './auth0.service';
import { hashIp, ipDisplay, resolveClientIp } from './ip.util';
import {
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
  FREE_SEARCHES_PER_IP,
  INFLIGHT_RESERVATION_TTL_MS,
  SEARCH_CREDIT_GUEST_HEADER,
  SEARCH_CREDITS_EXHAUSTED_CODE,
  SETTLE_BATCH_LIMIT,
} from './search-credits.constants';
import {
  formatFreeRefreshIst,
  freeWeekStart,
  nextFreeRefresh,
} from './free-search-window';

export type SearchIdentity = {
  userId: string | null;
  /** True when identity came from a contact/guest browser token (no Auth0). */
  guest: boolean;
  ip: string;
  ipHash: string;
};

export function hashGuestToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type CreditUserProfile = {
  phone: string | null;
  email: string | null;
};

export type CreditBalance = SearchIdentity & {
  freeUsed: number;
  freeRemaining: number;
  /** Next Monday 00:00 IST. Null only when admission bypasses the quota. */
  freeResetsAt: string | null;
  paidBalance: number;
  totalPurchased: number;
  pendingBonusCredits: number;
  enforced: boolean;
  adminBypass: boolean;
  user: CreditUserProfile | null;
};

export type Admission = CreditBalance & {
  requestId: string;
  source: SearchUsageSource;
  replayed: boolean;
  bypassed: boolean;
};

export type AdmitSearchInput = {
  req: Request;
  requestId?: string;
  trainNumber: string;
  from: string;
  to: string;
  date: string;
  classes?: string[];
  quota?: string;
};

const fingerprintOf = (parts: {
  trainNumber: string;
  from: string;
  to: string;
  date: string;
  classes: string[];
  quota: string;
}): string =>
  createHash('sha256')
    .update(
      [
        parts.trainNumber.toUpperCase(),
        parts.from.toUpperCase(),
        parts.to.toUpperCase(),
        parts.date,
        [...parts.classes]
          .map((c) => c.toUpperCase())
          .sort()
          .join(','),
        parts.quota.toUpperCase(),
      ].join('|'),
    )
    .digest('hex');

/** E.164-ish normalization; bare 10-digit Indian numbers assume +91. */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().replace(/[\s-]/g, '');
  if (/^\+\d{10,15}$/.test(v)) return v;
  if (/^\d{10}$/.test(v)) return `+91${v}`;
  if (/^91\d{10}$/.test(v)) return `+${v}`;
  return null;
}

/**
 * Detect whether a single contact string is an email or mobile, then validate.
 * `@` → email; otherwise phone (Indian 10-digit / E.164).
 */
export function parseContact(raw: unknown): {
  email: string | null;
  mobile: string | null;
  error: string | null;
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    return {
      email: null,
      mobile: null,
      error: 'Enter a mobile number or email to sign in',
    };
  }
  const contact = raw.trim();
  if (contact.includes('@')) {
    const email = normalizeEmailInput(contact).toLowerCase();
    return isValidEmail(email)
      ? { email, mobile: null, error: null }
      : {
          email: null,
          mobile: null,
          error: 'Enter a valid email address',
        };
  }
  const mobile = normalizePhone(contact);
  return mobile
    ? { email: null, mobile, error: null }
    : {
        email: null,
        mobile: null,
        error: 'Enter a valid mobile number',
      };
}

/**
 * Credit admission + durable usage ledger. The request path validates
 * settled balances minus active in-flight reservations and persists a PENDING
 * log; balance mutation happens in settlePendingLogs (async worker + immediate settle).
 */
@Injectable()
export class SearchCreditsService {
  private readonly logger = new Logger(SearchCreditsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth0: Auth0Service,
    @Optional() private readonly config?: ConfigService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  isEnforcementEnabled(): boolean {
    const raw = (
      this.config?.get<string>('SEARCH_CREDITS_ENABLED') ??
      process.env.SEARCH_CREDITS_ENABLED
    )
      ?.trim()
      .toLowerCase();
    return raw !== 'false' && raw !== '0' && raw !== 'off' && raw !== 'no';
  }

  isAdminBypass(req?: Request): boolean {
    if (!req) return false;
    const raw = req.headers?.[ADMIN_PASSWORD_HEADER];
    const headerPw = Array.isArray(raw) ? raw[0] : raw;
    try {
      assertAdminAuth({ headerPw, req });
      return true;
    } catch {
      return false;
    }
  }

  extractBearer(req: Request): string | null {
    const header = req.headers.authorization;
    if (typeof header !== 'string') return null;
    const [scheme, token] = header.split(' ');
    return scheme?.toLowerCase() === 'bearer' && token ? token : null;
  }

  /**
   * Resolve (and lazily provision) the DB user for a verified Auth0 token.
   * Null = anonymous visitor. Never merges into an unrelated or password-owned
   * account: lookup is by auth0Sub first, then by verified phone only when that
   * row has no other owner, and email collisions fall back to email=null.
   */
  async resolveUser(
    req: Request,
  ): Promise<{ userId: string; guest: boolean } | null> {
    const token = this.extractBearer(req);
    if (!token) {
      const guestId = await this.guestUserId(req);
      return guestId ? { userId: guestId, guest: true } : null;
    }
    const identity = await this.auth0.verifyAccessToken(token);
    if (!identity) return null;
    const bySub = await this.prisma.user.findUnique({
      where: { auth0Sub: identity.sub },
      select: { id: true, phone: true },
    });
    if (bySub) {
      // Lazy profile fill: passwordless-SMS access tokens don't carry the
      // phone claim, so fetch /userinfo once and cache it on the row.
      if (!bySub.phone) void this.fillProfile(token, bySub.id);
      return { userId: bySub.id, guest: false };
    }
    // First sight: verify via /userinfo (Auth0 validates the token) so the
    // phone/email come from the provider, never from client input.
    const profile = await this.auth0.fetchUserProfile(token);
    if (!profile || profile.sub !== identity.sub) return null;
    const phone = normalizePhone(profile.phoneNumber);
    const email = profile.email?.trim() || null;

    if (phone) {
      const candidates = await this.prisma.user.findMany({
        where: { phone, auth0Sub: null },
        select: { id: true, passwordHash: true, email: true },
        take: 2,
      });
      const unclaimed = candidates.filter((c) => c.passwordHash == null);
      if (unclaimed.length === 1) {
        const safeEmail = await this.assignableEmail(email, unclaimed[0].id);
        await this.prisma.user.update({
          where: { id: unclaimed[0].id },
          data: {
            auth0Sub: identity.sub,
            phoneVerifiedAt: new Date(),
            ...(safeEmail ? { email: safeEmail } : {}),
          },
        });
        return { userId: unclaimed[0].id, guest: false };
      }
    }

    const safeEmail = await this.assignableEmail(email);
    try {
      const created = await this.createAuth0User(
        identity.sub,
        phone,
        safeEmail,
      );
      return { userId: created.id, guest: false };
    } catch (err) {
      if (!isPrismaUniqueViolation(err)) throw err;
      const raced = await this.prisma.user.findUnique({
        where: { auth0Sub: identity.sub },
        select: { id: true },
      });
      if (raced) return { userId: raced.id, guest: false };
      if (!safeEmail) throw err;
      try {
        const retried = await this.createAuth0User(identity.sub, phone, null);
        return { userId: retried.id, guest: false };
      } catch (retryErr) {
        if (!isPrismaUniqueViolation(retryErr)) throw retryErr;
        const racedAfterRetry = await this.prisma.user.findUnique({
          where: { auth0Sub: identity.sub },
          select: { id: true },
        });
        if (racedAfterRetry)
          return { userId: racedAfterRetry.id, guest: false };
        throw retryErr;
      }
    }
  }

  private async createAuth0User(
    auth0Sub: string,
    phone: string | null,
    email: string | null,
  ) {
    return this.prisma.user.create({
      data: {
        name: phone ?? email ?? 'Wallet User',
        email,
        phone,
        phoneVerifiedAt: phone ? new Date() : null,
        auth0Sub,
        passwordHash: null,
      },
      select: { id: true },
    });
  }

  private async assignableEmail(
    email: string | null,
    excludeUserId?: string,
  ): Promise<string | null> {
    if (!email) return null;
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing && existing.id !== excludeUserId) {
      this.logger.warn(
        `Email already belongs to another User row (${existing.id}); leaving email unset`,
      );
      return null;
    }
    return email;
  }

  private async fillProfile(token: string, userId: string): Promise<void> {
    try {
      const identity = await this.auth0.verifyAccessToken(token);
      if (!identity) return;
      const profile = await this.auth0.fetchUserProfile(token);
      if (!profile || profile.sub !== identity.sub) return;
      const phone = normalizePhone(profile.phoneNumber);
      if (!phone) return;
      await this.prisma.user.updateMany({
        where: { id: userId, phone: null },
        data: { phone, phoneVerifiedAt: new Date() },
      });
    } catch {
      // Best-effort enrichment; the wallet works without it.
    }
  }

  /**
   * Who may read or pay for a purchase. Contact/guest tokens stay valid even
   * when the same mobile later gets an Auth0 link.
   */
  async purchaseActor(req: Request): Promise<{ userId: string } | null> {
    if (this.extractBearer(req)) return this.resolveUser(req);
    const guestId = await this.guestUserId(req);
    return guestId ? { userId: guestId } : null;
  }

  async identityFor(req: Request): Promise<SearchIdentity> {
    const ip = resolveClientIp(req);
    const user = await this.resolveUser(req);
    return {
      userId: user?.userId ?? null,
      guest: user?.guest === true,
      ip,
      ipHash: hashIp(ip),
    };
  }

  /**
   * Sign in with a single contact string (email or mobile) — no OTP.
   * Issues a browser session token the client stores as `x-search-credit-guest`.
   */
  async signInWithContact(input: { contact?: string }): Promise<{
    sessionToken: string;
    user: { id: string; email: string | null; phone: string | null };
  }> {
    const parsed = parseContact(input.contact);
    if (parsed.error || (!parsed.email && !parsed.mobile)) {
      throw new BadRequestException(
        parsed.error ?? 'Enter a mobile number or email to sign in',
      );
    }

    const userId = await this.findOrCreateContactUser(
      parsed.mobile,
      parsed.email,
    );
    const sessionToken = randomBytes(32).toString('base64url');
    await this.prisma.user.update({
      where: { id: userId },
      data: { contactSessionHash: hashGuestToken(sessionToken) },
    });
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, phone: true },
    });
    return { sessionToken, user };
  }

  async signOutContact(req: Request): Promise<void> {
    const token = this.headerValue(req, SEARCH_CREDIT_GUEST_HEADER);
    if (!token || token.length > 128) return;
    const hash = hashGuestToken(token);
    await this.prisma.user.updateMany({
      where: { contactSessionHash: hash },
      data: { contactSessionHash: null },
    });
  }

  private async findOrCreateContactUser(
    mobile: string | null,
    email: string | null,
  ): Promise<string> {
    if (mobile) {
      const byPhone = await this.prisma.user.findFirst({
        where: { phone: mobile },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
      });
      if (byPhone) {
        const safeEmail = email
          ? await this.assignableEmail(email, byPhone.id)
          : null;
        if (safeEmail) {
          await this.prisma.user.updateMany({
            where: { id: byPhone.id, email: null },
            data: { email: safeEmail },
          });
        }
        return byPhone.id;
      }
    }
    if (email) {
      const byEmail = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true, phone: true },
      });
      if (byEmail) {
        if (mobile && !byEmail.phone) {
          await this.prisma.user.updateMany({
            where: { id: byEmail.id, phone: null },
            data: { phone: mobile },
          });
        }
        return byEmail.id;
      }
    }

    const safeEmail = email ? await this.assignableEmail(email) : null;
    try {
      const created = await this.prisma.user.create({
        data: {
          name: mobile ?? email ?? 'Wallet User',
          phone: mobile,
          email: safeEmail,
          passwordHash: null,
          auth0Sub: null,
        },
        select: { id: true },
      });
      return created.id;
    } catch (err) {
      if (!isPrismaUniqueViolation(err)) throw err;
      if (mobile) {
        const raced = await this.prisma.user.findFirst({
          where: { phone: mobile },
          select: { id: true },
          orderBy: { createdAt: 'asc' },
        });
        if (raced) return raced.id;
      }
      if (email) {
        const raced = await this.prisma.user.findUnique({
          where: { email },
          select: { id: true },
        });
        if (raced) return raced.id;
      }
      throw err;
    }
  }

  private headerValue(req: Request, name: string): string {
    const raw = req.headers[name];
    return (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
  }

  /**
   * User id for a contact/guest browser token — purchase-bound or user session.
   */
  private async guestUserId(req: Request): Promise<string | null> {
    const token = this.headerValue(req, SEARCH_CREDIT_GUEST_HEADER);
    if (!token || token.length > 128) return null;
    const hash = hashGuestToken(token);
    const bySession = await this.prisma.user.findUnique({
      where: { contactSessionHash: hash },
      select: { id: true },
    });
    if (bySession) return bySession.id;
    const purchase = await this.prisma.searchCreditPurchase.findUnique({
      where: { guestTokenHash: hash },
      select: { userId: true },
    });
    return purchase?.userId ?? null;
  }

  /** `withProfile: false` skips the user-row lookup (admission doesn't need it). */
  async getBalance(req: Request, withProfile = true): Promise<CreditBalance> {
    const identity = await this.identityFor(req);
    return this.balanceFor(identity, req, withProfile);
  }

  /**
   * Lazy weekly refresh, run on the request that observes a prior IST week (no cron).
   * One conditional write per IP per week; the guard makes concurrent resets safe.
   */
  private async refreshExpiredFreeWindow(
    ipHash: string,
    weekStart: Date,
  ): Promise<void> {
    await this.prisma.searchIpQuota.updateMany({
      where: { ipHash, windowStartedAt: { lt: weekStart } },
      data: { freeUsed: 0, windowStartedAt: null },
    });
  }

  private async balanceFor(
    identity: SearchIdentity,
    req?: Request,
    withProfile = true,
  ): Promise<CreditBalance> {
    const staleCutoff = new Date(Date.now() - INFLIGHT_RESERVATION_TTL_MS);
    const activeReservationWhere = {
      createdAt: { gte: staleCutoff },
      OR: [
        { outcome: 'PENDING' as const },
        {
          outcome: 'SUCCESS' as const,
          debitStatus: 'PENDING_DEBIT' as const,
        },
      ],
    };

    const [quota, wallet, userRow, inflightFree, inflightPaid] =
      await Promise.all([
        this.prisma.searchIpQuota.findUnique({
          where: { ipHash: identity.ipHash },
          select: { freeUsed: true, windowStartedAt: true },
        }),
        identity.userId
          ? this.prisma.searchCreditWallet.findUnique({
              where: { userId: identity.userId },
              select: {
                balance: true,
                totalPurchased: true,
                pendingBonusCredits: true,
              },
            })
          : null,
        identity.userId && withProfile
          ? this.prisma.user.findUnique({
              where: { id: identity.userId },
              select: { phone: true, email: true },
            })
          : null,
        this.prisma.searchUsageLog.count({
          where: {
            ipHash: identity.ipHash,
            source: 'FREE',
            ...activeReservationWhere,
          },
        }),
        identity.userId
          ? this.prisma.searchUsageLog.count({
              where: {
                userId: identity.userId,
                source: 'PAID',
                ...activeReservationWhere,
              },
            })
          : 0,
      ]);

    const now = new Date();
    const weekStart = freeWeekStart(now);
    let settledFreeUsed = quota?.freeUsed ?? 0;
    const windowStartedAt = quota?.windowStartedAt ?? null;
    if (windowStartedAt && windowStartedAt < weekStart) {
      await this.refreshExpiredFreeWindow(identity.ipHash, weekStart);
      settledFreeUsed = 0;
    }

    const effectiveFreeUsed = settledFreeUsed + inflightFree;
    const paidBalance = Math.max(0, (wallet?.balance ?? 0) - inflightPaid);
    return {
      ...identity,
      freeUsed: Math.min(FREE_SEARCHES_PER_IP, effectiveFreeUsed),
      freeRemaining: Math.max(0, FREE_SEARCHES_PER_IP - effectiveFreeUsed),
      freeResetsAt: nextFreeRefresh(now).toISOString(),
      paidBalance,
      totalPurchased: wallet?.totalPurchased ?? 0,
      pendingBonusCredits: wallet?.pendingBonusCredits ?? 0,
      enforced: this.isEnforcementEnabled(),
      adminBypass: this.isAdminBypass(req),
      user: userRow
        ? { phone: userRow.phone ?? null, email: userRow.email ?? null }
        : null,
    };
  }

  /**
   * Validate credits (including active in-flight reservations) and durably log
   * the admitted search. Throws 402 when exhausted. Idempotent on requestId:
   * transport retries replay the same admission; a reused id with different
   * search params is rejected (409).
   */
  async admitSearch(input: AdmitSearchInput): Promise<Admission> {
    const trainNumber = input.trainNumber.trim().toUpperCase();
    const from = input.from.trim().toUpperCase();
    const to = input.to.trim().toUpperCase();
    const date = input.date.trim();
    const classes = (input.classes ?? [])
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean);
    const quota = (input.quota?.trim() || 'GN').toUpperCase();
    const requestId = input.requestId?.trim() || randomUUID();

    if (!this.isEnforcementEnabled() || this.isAdminBypass(input.req)) {
      const ip = resolveClientIp(input.req);
      return {
        userId: null,
        guest: false,
        ip,
        ipHash: hashIp(ip),
        freeUsed: 0,
        freeRemaining: FREE_SEARCHES_PER_IP,
        freeResetsAt: null,
        paidBalance: 0,
        totalPurchased: 0,
        pendingBonusCredits: 0,
        enforced: this.isEnforcementEnabled(),
        adminBypass: this.isAdminBypass(input.req),
        user: null,
        requestId,
        source: 'FREE',
        replayed: false,
        bypassed: true,
      };
    }

    const fingerprint = fingerprintOf({
      trainNumber,
      from,
      to,
      date,
      classes,
      quota,
    });

    // Independent lookups run together: balance (identity + quota + wallet) and
    // the idempotency check. Admission skips the profile row it never uses.
    const [balance, existing] = await Promise.all([
      this.getBalance(input.req, false),
      this.prisma.searchUsageLog.findUnique({ where: { requestId } }),
    ]);
    const replayed = this.replayOf(existing, requestId, fingerprint, balance);
    if (replayed) return replayed;

    // A purchase adds credits on top of the free allowance.
    // Remaining free searches are not taken from the paid wallet.
    const source: SearchUsageSource | null =
      balance.freeRemaining > 0
        ? 'FREE'
        : balance.userId && balance.paidBalance > 0
          ? 'PAID'
          : null;
    if (!source) {
      const refreshAt = new Date(balance.freeResetsAt ?? nextFreeRefresh());
      throw new HttpException(
        {
          statusCode: 402,
          code: SEARCH_CREDITS_EXHAUSTED_CODE,
          message: `You've used your ${FREE_SEARCHES_PER_IP} free searches. They refresh on ${formatFreeRefreshIst(refreshAt)}. Buy a credit pack now — ${CREDIT_PACK_QUANTITY} credits for ₹${CREDIT_PACK_PRICE_INR}, and they never expire.`,
          freeRemaining: 0,
          freeResetsAt: balance.freeResetsAt,
          paidBalance: balance.paidBalance,
        },
        402,
      );
    }

    try {
      await this.prisma.searchUsageLog.create({
        data: {
          requestId,
          fingerprint,
          userId: balance.userId,
          ipHash: balance.ipHash,
          trainNumber,
          fromStation: from,
          toStation: to,
          journeyDate: date || null,
          classes,
          quota,
          source,
          outcome: 'PENDING',
          debitStatus: 'PENDING_DEBIT',
        },
      });
    } catch (err) {
      if (!isPrismaUniqueViolation(err)) throw err;
      const raced = this.replayOf(
        await this.prisma.searchUsageLog.findUnique({ where: { requestId } }),
        requestId,
        fingerprint,
        balance,
      );
      if (raced) return raced;
      throw err;
    }
    // Off the hot path: record the IP label on the first search of a fresh week.
    if (balance.freeUsed === 0) void this.ensureQuotaRow(balance);
    return {
      ...balance,
      requestId,
      source,
      replayed: false,
      bypassed: false,
    };
  }

  /** Mark a search finished. SUCCESS settles async; FAILED is never charged. */
  async completeSearch(
    requestId: string,
    outcome: SearchUsageOutcome,
    error?: string,
  ): Promise<void> {
    if (outcome !== 'SUCCESS' && outcome !== 'FAILED') return;
    try {
      await this.prisma.searchUsageLog.updateMany({
        where: { requestId, outcome: 'PENDING' },
        data: {
          outcome,
          error: error?.slice(0, 500) ?? null,
          completedAt: new Date(),
          ...(outcome === 'FAILED'
            ? { debitStatus: 'SKIPPED' as SearchUsageDebitStatus }
            : {}),
        },
      });
    } catch (err) {
      this.logger.warn(
        `completeSearch failed for ${requestId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return;
    }
    // Keep request path lightweight and deterministic; cron-based settlement
    // handles debits shortly after completion.
  }

  /** Settle one log; safe to call repeatedly (conditional transitions only). */
  async settleOne(requestId: string): Promise<void> {
    await this.settleWhere({ requestId });
  }

  /** Worker tick: settle oldest unsettled SUCCESS logs. Crash-recoverable. */
  async settlePendingLogs(limit = SETTLE_BATCH_LIMIT): Promise<{
    settled: number;
    skipped: number;
    overLimit: number;
  }> {
    const rows = await this.prisma.searchUsageLog.findMany({
      where: { outcome: 'SUCCESS', debitStatus: 'PENDING_DEBIT' },
      orderBy: { createdAt: 'asc' },
      take: Math.min(Math.max(limit, 1), SETTLE_BATCH_LIMIT),
      select: { requestId: true },
    });
    let settled = 0;
    let skipped = 0;
    let overLimit = 0;
    for (const row of rows) {
      const outcome = await this.settleWhere({ requestId: row.requestId });
      if (outcome === 'SETTLED') settled += 1;
      else if (outcome === 'OVER_LIMIT_UNCHARGED') overLimit += 1;
      else skipped += 1;
    }
    return { settled, skipped, overLimit };
  }

  /** Worker cleanup: expire crashed/orphaned PENDING searches so reservations release. */
  async expireStalePendingLogs(
    maxAgeMs = INFLIGHT_RESERVATION_TTL_MS,
  ): Promise<number> {
    const cutoff = new Date(Date.now() - maxAgeMs);
    const res = await this.prisma.searchUsageLog.updateMany({
      where: { outcome: 'PENDING', createdAt: { lt: cutoff } },
      data: {
        outcome: 'FAILED',
        debitStatus: 'SKIPPED',
        error: 'Expired stale pending search',
        completedAt: new Date(),
      },
    });
    return res.count;
  }

  async getUserHistory(req: Request) {
    const user = await this.resolveUser(req);
    if (!user) throw new UnauthorizedException('Sign in is required');
    const [wallet, userRow, purchases, searches] = await Promise.all([
      this.prisma.searchCreditWallet.findUnique({
        where: { userId: user.userId },
        select: { balance: true, totalPurchased: true, updatedAt: true },
      }),
      this.prisma.user.findUnique({
        where: { id: user.userId },
        select: { phone: true, email: true },
      }),
      this.prisma.searchCreditPurchase.findMany({
        where: { userId: user.userId },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          purchaseRef: true,
          amount: true,
          creditQuantity: true,
          currency: true,
          status: true,
          paidAt: true,
          createdAt: true,
        },
      }),
      this.prisma.searchUsageLog.findMany({
        where: { userId: user.userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          requestId: true,
          trainNumber: true,
          fromStation: true,
          toStation: true,
          journeyDate: true,
          source: true,
          outcome: true,
          debitStatus: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      balance: wallet?.balance ?? 0,
      totalPurchased: wallet?.totalPurchased ?? 0,
      user: userRow
        ? { phone: userRow.phone ?? null, email: userRow.email ?? null }
        : null,
      purchases,
      searches,
    };
  }

  async adminOverview() {
    const [
      walletAgg,
      paidCount,
      pendingCount,
      usageCounts,
      wallets,
      purchases,
      ipQuotas,
      recentSearches,
    ] = await Promise.all([
      this.prisma.searchCreditWallet.aggregate({
        _sum: { balance: true, totalPurchased: true },
        _count: { id: true },
      }),
      this.prisma.searchCreditPurchase.count({ where: { status: 'PAID' } }),
      this.prisma.searchCreditPurchase.count({ where: { status: 'PENDING' } }),
      this.prisma.searchUsageLog.groupBy({
        by: ['source', 'outcome'],
        _count: { id: true },
      }),
      this.prisma.searchCreditWallet.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 50,
        include: {
          user: { select: { id: true, phone: true, email: true, name: true } },
        },
      }),
      this.prisma.searchCreditPurchase.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          user: { select: { phone: true, email: true } },
        },
      }),
      this.prisma.searchIpQuota.findMany({
        where: { freeUsed: { gt: 0 } },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      }),
      this.prisma.searchUsageLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          requestId: true,
          userId: true,
          ipHash: true,
          trainNumber: true,
          fromStation: true,
          toStation: true,
          journeyDate: true,
          source: true,
          outcome: true,
          debitStatus: true,
          error: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      enforced: this.isEnforcementEnabled(),
      summary: {
        walletsCount: walletAgg._count.id,
        totalCreditsRemaining: walletAgg._sum.balance ?? 0,
        totalCreditsPurchased: walletAgg._sum.totalPurchased ?? 0,
        paidPurchases: paidCount,
        pendingPurchases: pendingCount,
        usageBreakdown: usageCounts.map((u) => ({
          source: u.source,
          outcome: u.outcome,
          count: u._count.id,
        })),
      },
      wallets,
      purchases,
      ipQuotas,
      recentSearches,
    };
  }

  async adminGrantCredits(userId: string, credits: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const wallet = await this.prisma.searchCreditWallet.upsert({
      where: { userId },
      create: {
        userId,
        totalPurchased: credits,
        balance: credits,
        pendingBonusCredits: credits,
      },
      update: {
        totalPurchased: { increment: credits },
        balance: { increment: credits },
        pendingBonusCredits: { increment: credits },
      },
    });

    const email = user.email?.trim();
    let emailed = false;
    if (email && this.notifications) {
      const { subject, html } = renderSearchCreditsBonusEmail({
        credits,
        balance: wallet.balance,
      });
      emailed = await this.notifications.sendEmail(email, subject, html);
    }
    return { ...wallet, emailed };
  }

  /** Clears the one-time bonus banner after the signed-in user has seen it. */
  async dismissBonusNotice(req: Request): Promise<void> {
    const user = await this.resolveUser(req);
    if (!user) throw new UnauthorizedException('Sign in is required');
    await this.prisma.searchCreditWallet.updateMany({
      where: { userId: user.userId },
      data: { pendingBonusCredits: 0 },
    });
  }

  async adminResetIpQuota(ipHash: string) {
    const quota = await this.prisma.searchIpQuota.findUnique({
      where: { ipHash },
      select: { id: true },
    });
    if (!quota) throw new NotFoundException('IP quota record not found');
    return this.prisma.searchIpQuota.update({
      where: { ipHash },
      data: { freeUsed: 0, windowStartedAt: null },
    });
  }

  private async ensureQuotaRow(balance: SearchIdentity): Promise<void> {
    try {
      // ON CONFLICT DO NOTHING. Prisma upsert is SELECT-then-INSERT and throws
      // P2002 when two first searches for the same IP insert together.
      await this.prisma.searchIpQuota.createMany({
        data: [{ ipHash: balance.ipHash, ipDisplay: ipDisplay(balance.ip) }],
        skipDuplicates: true,
      });
    } catch (err) {
      this.logger.warn(
        `ensureQuotaRow failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /** Count one settled free search. A lost insert race still increments the winner's row. */
  private async incrementFreeUsed(ipHash: string, now: Date): Promise<void> {
    try {
      await this.prisma.searchIpQuota.upsert({
        where: { ipHash },
        create: { ipHash, freeUsed: 1, windowStartedAt: now },
        update: { freeUsed: { increment: 1 } },
      });
    } catch (err) {
      if (!isPrismaUniqueViolation(err)) throw err;
      await this.prisma.searchIpQuota.update({
        where: { ipHash },
        data: { freeUsed: { increment: 1 } },
      });
    }
  }

  private replayOf(
    existing: { fingerprint: string; source: SearchUsageSource } | null,
    requestId: string,
    fingerprint: string,
    balance: CreditBalance,
  ): Admission | null {
    if (!existing) return null;
    if (existing.fingerprint !== fingerprint) {
      throw new ConflictException(
        'This search request ID was already used for a different search',
      );
    }
    return {
      ...balance,
      requestId,
      source: existing.source,
      replayed: true,
      bypassed: false,
    };
  }

  private async settleWhere(where: {
    requestId: string;
  }): Promise<'SETTLED' | 'SKIPPED' | 'OVER_LIMIT_UNCHARGED' | 'NOT_FOUND'> {
    const log = await this.prisma.searchUsageLog.findUnique({ where });
    if (
      !log ||
      log.outcome !== 'SUCCESS' ||
      log.debitStatus !== 'PENDING_DEBIT'
    ) {
      return log ? 'SKIPPED' : 'NOT_FOUND';
    }
    if (log.source === 'FREE') {
      const updated = await this.prisma.searchUsageLog.updateMany({
        where: { requestId: log.requestId, debitStatus: 'PENDING_DEBIT' },
        data: { debitStatus: 'SETTLED' },
      });
      if (updated.count === 0) return 'SKIPPED';
      const now = new Date();
      await this.incrementFreeUsed(log.ipHash, now);
      // Open this IST week on the first settled search only.
      await this.prisma.searchIpQuota.updateMany({
        where: { ipHash: log.ipHash, windowStartedAt: null },
        data: { windowStartedAt: now },
      });
      return 'SETTLED';
    }
    if (!log.userId) {
      await this.prisma.searchUsageLog.updateMany({
        where: { requestId: log.requestId, debitStatus: 'PENDING_DEBIT' },
        data: { debitStatus: 'SKIPPED', error: 'Paid source without user' },
      });
      return 'SKIPPED';
    }
    // Atomic guard: decrement only when balance remains, so concurrent
    // settlers can never drive the wallet negative.
    const decremented = await this.prisma.searchCreditWallet.updateMany({
      where: { userId: log.userId, balance: { gt: 0 } },
      data: { balance: { decrement: 1 } },
    });
    if (decremented.count === 1) {
      await this.prisma.searchUsageLog.updateMany({
        where: { requestId: log.requestId, debitStatus: 'PENDING_DEBIT' },
        data: { debitStatus: 'SETTLED' },
      });
      return 'SETTLED';
    }
    await this.prisma.searchUsageLog.updateMany({
      where: { requestId: log.requestId, debitStatus: 'PENDING_DEBIT' },
      data: { debitStatus: 'OVER_LIMIT_UNCHARGED' },
    });
    return 'OVER_LIMIT_UNCHARGED';
  }
}
