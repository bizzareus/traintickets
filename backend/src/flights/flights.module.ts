import { Module } from '@nestjs/common';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightTokenWebhookController } from './flight-token-webhook.controller';

@Module({
  controllers: [FlightTokenWebhookController],
  providers: [FlightApiSessionService],
})
export class FlightsModule {}
