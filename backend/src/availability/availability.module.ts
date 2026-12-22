import { Module } from '@nestjs/common';
import { AvailabilityController } from './availability.controller';
import { AvailabilityService } from './availability.service';
import { JourneyTaskService } from './journey-task.service';
import { BrowserUseModule } from '../browser-use/browser-use.module';
import { ChartTimeModule } from '../chart-time/chart-time.module';
import { IrctcModule } from '../irctc/irctc.module';
import { Service2Module } from '../service2/service2.module';
import { TrainCompositionModule } from '../train-composition/train-composition.module';
import { NotificationModule } from '../notification/notification.module';
import { BookingV2Module } from '../booking-v2/booking-v2.module';
import { AlternativeSearchTaskModule } from './alternative-search-task.module';
import { ChartAlertRefundsService } from '../chart-alert-payments/chart-alert-refunds.service';
import { RazorpayModule } from '../chart-alert-payments/razorpay.module';
import { SearchCreditsModule } from '../search-credits/search-credits.module';
import { PostHogAnalyticsService } from '../common/posthog-analytics.service';
import { ChartAlertPhoneCallGate } from './chart-alert-phone-call-gate';

@Module({
  imports: [
    BrowserUseModule,
    ChartTimeModule,
    IrctcModule,
    TrainCompositionModule,
    Service2Module,
    NotificationModule,
    BookingV2Module,
    AlternativeSearchTaskModule,
    RazorpayModule,
    SearchCreditsModule,
  ],
  controllers: [AvailabilityController],
  providers: [
    AvailabilityService,
    JourneyTaskService,
    ChartAlertRefundsService,
    PostHogAnalyticsService,
    ChartAlertPhoneCallGate,
  ],
  exports: [
    AvailabilityService,
    JourneyTaskService,
    ChartAlertRefundsService,
    AlternativeSearchTaskModule,
    ChartAlertPhoneCallGate,
  ],
})
export class AvailabilityModule {}
