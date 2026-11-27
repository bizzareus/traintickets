import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ChartCronLeaderService } from '../chart-cron/chart-cron-leader.service';
import { SearchCreditsService } from './search-credits.service';
import { SearchCreditPurchasesService } from './search-credit-purchases.service';

/**
 * Reconciles asynchronously-settled search debits, expires crashed PENDING
 * reservations, and verifies stale PENDING Muzobox purchases. Only fires in
 * the worker process (the only context with ScheduleModule).
 */
@Injectable()
export class SearchCreditsSettlerService {
  private readonly logger = new Logger(SearchCreditsSettlerService.name);
  private settling = false;
  private reconciling = false;

  constructor(
    private readonly credits: SearchCreditsService,
    private readonly purchases: SearchCreditPurchasesService,
    @Optional() private readonly leader?: ChartCronLeaderService,
  ) {}

  @Cron('*/30 * * * * *')
  async settleDueSearches(): Promise<void> {
    if (this.settling) return;
    if (this.leader && !(await this.leader.isLeader('search-credits-settle'))) {
      return;
    }
    this.settling = true;
    try {
      const result = await this.credits.settlePendingLogs();
      if (result.settled > 0 || result.overLimit > 0) {
        this.logger.log(
          `Settled search debits: settled=${result.settled} overLimit=${result.overLimit} skipped=${result.skipped}`,
        );
      }
    } catch (err) {
      this.logger.warn(
        `Search debit settle tick failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.settling = false;
    }
  }

  @Cron('*/5 * * * *')
  async reconcileAndExpire(): Promise<void> {
    if (this.reconciling) return;
    if (
      this.leader &&
      !(await this.leader.isLeader('search-credits-reconcile'))
    ) {
      return;
    }
    this.reconciling = true;
    try {
      const expired = await this.credits.expireStalePendingLogs();
      const purchases = await this.purchases.reconcilePendingPurchases();
      if (expired > 0 || purchases.granted > 0 || purchases.failed > 0) {
        this.logger.log(
          `Search credits maintenance: expiredPending=${expired} purchasesChecked=${purchases.checked} granted=${purchases.granted} failed=${purchases.failed}`,
        );
      }
    } catch (err) {
      this.logger.warn(
        `Search credits maintenance tick failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.reconciling = false;
    }
  }
}
