import { Module } from '@nestjs/common';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightTokenWebhookController } from './flight-token-webhook.controller';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';

@Module({
  controllers: [FlightTokenWebhookController, FlightsController],
  providers: [FlightApiSessionService, FlightsService],
})
export class FlightsModule {}
