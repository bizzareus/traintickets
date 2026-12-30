import { Module } from '@nestjs/common';
import { CronLeaderModule } from '../chart-cron/cron-leader.module';
import { AdminFlightLeadsController } from './admin-flight-leads.controller';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightLeadsService } from './flight-leads.service';
import { FlightTokenRefreshCron } from './flight-token-refresh.cron';
import { FlightTokenWebhookController } from './flight-token-webhook.controller';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';

@Module({
  imports: [CronLeaderModule],
  controllers: [
    FlightTokenWebhookController,
    FlightsController,
    AdminFlightLeadsController,
  ],
  providers: [
    FlightApiSessionService,
    FlightsService,
    FlightLeadsService,
    FlightTokenRefreshCron,
  ],
})
export class FlightsModule {}
