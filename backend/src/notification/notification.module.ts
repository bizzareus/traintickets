import { Module } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { ChartTimeModule } from '../chart-time/chart-time.module';
import { ShortLinkModule } from '../short-link/short-link.module';
import { TrainCompositionModule } from '../train-composition/train-composition.module';
import { WasenderProvider } from './whatsapp-providers/wasender.provider';
import { Msg91Provider } from './whatsapp-providers/msg91.provider';
import { WhatsAppProviderFactory } from './whatsapp-providers/whatsapp.provider-factory';

import { NotificationDeduplicationService } from './notification-deduplication.service';
import { NotificationUnsubscribeService } from './notification-unsubscribe.service';
import { NotificationUnsubscribeController } from './notification-unsubscribe.controller';
import { BolnaCallService } from './bolna-call.service';

@Module({
  imports: [ChartTimeModule, ShortLinkModule, TrainCompositionModule],
  controllers: [NotificationUnsubscribeController],
  providers: [
    WasenderProvider,
    Msg91Provider,
    WhatsAppProviderFactory,
    NotificationDeduplicationService,
    NotificationUnsubscribeService,
    BolnaCallService,
    NotificationService,
  ],
  exports: [
    WasenderProvider,
    Msg91Provider,
    WhatsAppProviderFactory,
    NotificationDeduplicationService,
    NotificationUnsubscribeService,
    BolnaCallService,
    NotificationService,
  ],
})
export class NotificationModule {}
