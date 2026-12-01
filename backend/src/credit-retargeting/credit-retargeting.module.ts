import { Module } from '@nestjs/common';
import { CronLeaderModule } from '../chart-cron/cron-leader.module';
import { NotificationModule } from '../notification/notification.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SearchCreditsModule } from '../search-credits/search-credits.module';
import { CreditRetargetingController } from './credit-retargeting.controller';
import { CreditRetargetingCronService } from './credit-retargeting.cron';
import { CreditRetargetingService } from './credit-retargeting.service';

@Module({
  imports: [
    PrismaModule,
    NotificationModule,
    CronLeaderModule,
    SearchCreditsModule,
  ],
  controllers: [CreditRetargetingController],
  providers: [CreditRetargetingService, CreditRetargetingCronService],
})
export class CreditRetargetingModule {}
