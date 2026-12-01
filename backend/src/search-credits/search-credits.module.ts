import { Module } from '@nestjs/common';
import { CronLeaderModule } from '../chart-cron/cron-leader.module';
import { PostHogAnalyticsService } from '../common/posthog-analytics.service';
import { NotificationModule } from '../notification/notification.module';
import { Auth0Service } from './auth0.service';
import { SearchCreditsService } from './search-credits.service';
import { SearchCreditPurchasesService } from './search-credit-purchases.service';
import { SearchCreditsSettlerService } from './search-credits-settler.service';
import { SearchCreditsController } from './search-credits.controller';

@Module({
  imports: [CronLeaderModule, NotificationModule],
  controllers: [SearchCreditsController],
  providers: [
    Auth0Service,
    SearchCreditsService,
    SearchCreditPurchasesService,
    SearchCreditsSettlerService,
    PostHogAnalyticsService,
  ],
  exports: [Auth0Service, SearchCreditsService, SearchCreditPurchasesService],
})
export class SearchCreditsModule {}
