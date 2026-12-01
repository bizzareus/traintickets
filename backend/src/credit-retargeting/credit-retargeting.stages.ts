import type { CreditRetargetingStage } from '../notification/templates';
import {
  STAGE_DELAY_MS,
  STAGE_ORDER,
  STAGE_WINDOW_MS,
} from './credit-retargeting.constants';

export interface JourneyProgress {
  quotaExtendedAt: Date | null;
  discountOfferedAt: Date | null;
}

/**
 * Next email due for a user, given how long their anchor purchase has been
 * unpaid. `journey` is null until the reminder has been sent.
 */
export function dueStage(
  journey: JourneyProgress | null,
  anchorCreatedAt: Date,
  now: Date,
): CreditRetargetingStage | null {
  const ageMs = now.getTime() - anchorCreatedAt.getTime();
  const sent: Record<CreditRetargetingStage, boolean> = {
    REMINDER: !!journey,
    QUOTA_EXTENSION: !!journey?.quotaExtendedAt,
    DISCOUNT_OFFER: !!journey?.discountOfferedAt,
  };
  return (
    STAGE_ORDER.find(
      (stage) =>
        !sent[stage] &&
        (journey || stage === 'REMINDER') &&
        ageMs >= STAGE_DELAY_MS[stage] &&
        ageMs < STAGE_DELAY_MS[stage] + STAGE_WINDOW_MS,
    ) ?? null
  );
}
