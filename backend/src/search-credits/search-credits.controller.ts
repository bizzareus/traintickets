import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ADMIN_PASSWORD_HEADER, assertAdminAuth } from '../common/admin-auth';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '../common/cache-control';
import { SearchCreditsService } from './search-credits.service';
import { SearchCreditPurchasesService } from './search-credit-purchases.service';
import {
  AdminGrantCreditsDto,
  AdmitSearchDto,
  ContactSignInDto,
  CreatePurchaseDto,
  MuzoboxCallbackDto,
} from './search-credits.dto';

@Controller('api/search-credits')
export class SearchCreditsController {
  constructor(
    private readonly credits: SearchCreditsService,
    private readonly purchases: SearchCreditPurchasesService,
  ) {}

  @Get('balance')
  @Header('Cache-Control', PRIVATE_NO_STORE_CACHE_CONTROL)
  @Throttle({ global: { limit: 60, ttl: 60_000 } })
  async balance(@Req() req: Request) {
    const balance = await this.credits.getBalance(req);
    return {
      // Contact/guest browser sessions count as signed in for the wallet UI.
      authenticated: balance.userId != null,
      guest: balance.guest,
      freeUsed: balance.freeUsed,
      freeRemaining: balance.freeRemaining,
      freeResetsAt: balance.freeResetsAt,
      paidBalance: balance.paidBalance,
      totalPurchased: balance.totalPurchased,
      pendingBonusCredits: balance.pendingBonusCredits,
      enforced: balance.enforced,
      adminBypass: balance.adminBypass,
      user: balance.user,
    };
  }

  @Post('session')
  @Throttle({ global: { limit: 20, ttl: 60_000 } })
  async signIn(@Body() body: ContactSignInDto) {
    return this.credits.signInWithContact(body ?? {});
  }

  @Post('session/logout')
  @Throttle({ global: { limit: 30, ttl: 60_000 } })
  async signOut(@Req() req: Request) {
    await this.credits.signOutContact(req);
    return { ok: true as const };
  }

  @Post('bonus-notice/dismiss')
  @Throttle({ global: { limit: 20, ttl: 60_000 } })
  async dismissBonusNotice(@Req() req: Request) {
    await this.credits.dismissBonusNotice(req);
    return { ok: true as const };
  }

  @Get('history')
  @Throttle({ global: { limit: 30, ttl: 60_000 } })
  async history(@Req() req: Request) {
    return this.credits.getUserHistory(req);
  }

  /**
   * Lightweight admission for cached previews (no search computation).
   * Live scans admit and settle inside BookingV2Controller.
   */
  @Post('admit')
  @Throttle({ global: { limit: 30, ttl: 60_000 } })
  async admit(@Req() req: Request, @Body() body: AdmitSearchDto) {
    if (
      !body?.trainNumber?.trim() ||
      !body?.from?.trim() ||
      !body?.to?.trim()
    ) {
      throw new BadRequestException('trainNumber, from, and to are required');
    }
    const admission = await this.credits.admitSearch({
      req,
      requestId: body.searchRequestId,
      trainNumber: body.trainNumber,
      from: body.from,
      to: body.to,
      date: body.date ?? '',
      classes: body.classes,
      quota: body.quota,
    });
    if (body.markCompleted === true && !admission.bypassed) {
      await this.credits.completeSearch(admission.requestId, 'SUCCESS');
    }
    return {
      allowed: true as const,
      requestId: admission.requestId,
      source: admission.source,
      freeRemaining: admission.freeRemaining,
      paidBalance: admission.paidBalance,
      bypassed: admission.bypassed,
    };
  }

  @Post('purchases')
  @Throttle({ global: { limit: 10, ttl: 60_000 } })
  async createPurchase(@Req() req: Request, @Body() body: CreatePurchaseDto) {
    return this.purchases.createPurchase(req, body ?? {});
  }

  @Get('purchases/:ref/checkout')
  @Header('Cache-Control', PRIVATE_NO_STORE_CACHE_CONTROL)
  @Throttle({ global: { limit: 40, ttl: 60_000 } })
  async emailCheckout(@Param('ref') ref: string, @Query('t') token?: string) {
    if (!ref?.trim()) throw new BadRequestException('ref is required');
    return this.purchases.getEmailCheckout(ref.trim(), token ?? '');
  }

  @Get('purchases/:ref')
  @Header('Cache-Control', PRIVATE_NO_STORE_CACHE_CONTROL)
  @Throttle({ global: { limit: 30, ttl: 60_000 } })
  async purchaseStatus(@Req() req: Request, @Param('ref') ref: string) {
    if (!ref?.trim()) throw new BadRequestException('ref is required');
    return this.purchases.getStatus(ref.trim(), req);
  }

  @Post('purchases/:ref/verify')
  @Throttle({ global: { limit: 20, ttl: 60_000 } })
  async verifyPurchase(@Req() req: Request, @Param('ref') ref: string) {
    if (!ref?.trim()) throw new BadRequestException('ref is required');
    return this.purchases.verify(ref.trim(), req);
  }

  @Post('muzobox-callback')
  @Throttle({ global: { limit: 10, ttl: 60_000 } })
  async muzoboxCallback(@Body() body: MuzoboxCallbackDto) {
    if (!body?.paymentId?.trim() || !body?.referenceId?.trim()) {
      throw new BadRequestException('paymentId and referenceId are required');
    }
    return this.purchases.handleMuzoboxCallback(
      body.paymentId.trim(),
      body.referenceId.trim(),
    );
  }

  @Get('admin/overview')
  async adminOverview(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    return this.credits.adminOverview();
  }

  @Post('admin/wallets/:userId/grant')
  async adminGrantCredits(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
    @Param('userId') userId: string,
    @Body() body: AdminGrantCreditsDto,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    if (!userId?.trim()) throw new BadRequestException('userId is required');
    return this.credits.adminGrantCredits(userId.trim(), body.credits);
  }

  @Post('admin/ip-quotas/:ipHash/reset')
  async adminResetIpQuota(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
    @Param('ipHash') ipHash: string,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    if (!ipHash?.trim()) throw new BadRequestException('ipHash is required');
    return this.credits.adminResetIpQuota(ipHash.trim());
  }
}
