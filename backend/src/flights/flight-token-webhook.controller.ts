import { Body, Controller, Headers, Post } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightTokenWebhookDto } from './flight-token-webhook.dto';

@Controller('api/webhooks/flight-token')
@SkipThrottle({ global: true })
export class FlightTokenWebhookController {
  constructor(private readonly sessions: FlightApiSessionService) {}

  @Post()
  async storeToken(
    @Body() body: FlightTokenWebhookDto,
    @Headers('x-webhook-secret') webhookSecret?: string,
    @Headers('authorization') authorization?: string,
  ) {
    this.sessions.authorize(webhookSecret, authorization);
    return this.sessions.storeToken(body.token, body.expiresAt);
  }
}
