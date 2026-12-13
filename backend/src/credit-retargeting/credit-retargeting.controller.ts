import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { ADMIN_PASSWORD_HEADER, assertAdminAuth } from '../common/admin-auth';
import { CreditRetargetingService } from './credit-retargeting.service';

@Controller('api/admin/marketing/credit-retargeting')
export class CreditRetargetingController {
  constructor(private readonly retargeting: CreditRetargetingService) {}

  @Get()
  getOverview(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    return this.retargeting.getOverview();
  }

  @Get('config')
  getConfig(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    return this.retargeting.getConfig();
  }

  @Put('config')
  updateConfig(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
    @Body('enabled') enabled: unknown,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    if (typeof enabled !== 'boolean') {
      throw new BadRequestException('enabled must be a boolean');
    }
    return this.retargeting.updateConfig(enabled);
  }

  @Post('run-now')
  @HttpCode(HttpStatus.OK)
  runNow(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    return this.retargeting.runOnce({ force: true });
  }

  @Post('journeys/:id/discount-link')
  @HttpCode(HttpStatus.OK)
  createDiscountLink(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
    @Param('id') id: string,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    return this.retargeting.createDiscountLink(id);
  }
}
