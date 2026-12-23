import { Module } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { ChartTimeModule } from '../chart-time/chart-time.module';
import { ShortLinkModule } from '../short-link/short-link.module';
import { TrainCompositionModule } from '../train-composition/train-composition.module';

import { NotificationDeduplicationService } from './notification-deduplication.service';
import { NotificationUnsubscribeService } from './notification-unsubscribe.service';
import { NotificationUnsubscribeController } from './notification-unsubscribe.controller';
import { BolnaCallService } from './bolna-call.service';

@Module({
  imports: [ChartTimeModule, ShortLinkModule, TrainCompositionModule],
  controllers: [NotificationUnsubscribeController],
  providers: [
    NotificationDeduplicationService,
    NotificationUnsubscribeService,
    BolnaCallService,
    NotificationService,
  ],
  exports: [
    NotificationDeduplicationService,
    NotificationUnsubscribeService,
    BolnaCallService,
    NotificationService,
  ],
})
export class NotificationModule {}
