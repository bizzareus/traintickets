import { Module } from '@nestjs/common';
import { AdminFlightLeadsController } from './admin-flight-leads.controller';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightLeadsService } from './flight-leads.service';
import { FlightTokenWebhookController } from './flight-token-webhook.controller';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';

@Module({
  controllers: [
    FlightTokenWebhookController,
    FlightsController,
    AdminFlightLeadsController,
  ],
  providers: [FlightApiSessionService, FlightsService, FlightLeadsService],
})
export class FlightsModule {}
