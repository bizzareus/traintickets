import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CreditRetargetingService } from './credit-retargeting.service';

@Injectable()
export class CreditRetargetingCronService {
  private readonly logger = new Logger(CreditRetargetingCronService.name);

  constructor(private readonly retargeting: CreditRetargetingService) {}

  @Cron(process.env.CREDIT_RETARGETING_CRON_SCHEDULE ?? '*/5 * * * *')
  async handleTick() {
    try {
      const { scanned, sent, skipped, errors } =
        await this.retargeting.runOnce();
      this.logger.log(
        `Credit retargeting tick: scanned=${scanned}, sent=${sent}, skipped=${skipped}, errors=${errors.length}`,
      );
    } catch (err) {
      this.logger.error('Error in credit retargeting cron', err);
    }
  }
}
