import { Controller, Get, Headers, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ADMIN_PASSWORD_HEADER, assertAdminAuth } from '../common/admin-auth';
import { FlightLeadsService } from './flight-leads.service';

@Controller('api/admin')
export class AdminFlightLeadsController {
  constructor(private readonly leads: FlightLeadsService) {}

  @Get('flight-leads')
  @Throttle({ global: { limit: 30, ttl: 60_000 } })
  list(
    @Headers(ADMIN_PASSWORD_HEADER) pw: string | undefined,
    @Req() req: Request,
  ) {
    assertAdminAuth({ headerPw: pw, req });
    return this.leads.list();
  }
}
