import type { CreditRetargetingStage } from '../notification/templates';

export const CREDIT_RETARGETING_CRON_NAME = 'credit-retargeting';

const MINUTE_MS = 60_000;

/** Unpaid time after the abandoned purchase before each email is due. */
export const STAGE_DELAY_MS: Record<CreditRetargetingStage, number> = {
  REMINDER: 15 * MINUTE_MS,
  QUOTA_EXTENSION: 60 * MINUTE_MS,
  DISCOUNT_OFFER: 12 * 60 * MINUTE_MS,
};

/**
 * A stage is only sent while the purchase is this far past its delay, so a
 * long outage or first enabling never triggers a burst of stale emails.
 */
export const STAGE_WINDOW_MS = 60 * MINUTE_MS;

export const STAGE_ORDER: CreditRetargetingStage[] = [
  'REMINDER',
  'QUOTA_EXTENSION',
  'DISCOUNT_OFFER',
];

export const JOURNEY_LIST_LIMIT = 100;
