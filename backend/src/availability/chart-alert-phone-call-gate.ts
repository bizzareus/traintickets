import { Injectable } from '@nestjs/common';
import { PostHogAnalyticsService } from '../common/posthog-analytics.service';

export const CHART_ALERT_SEATS_FOUND_CALLS_FLAG =
  'chart-alert-seats-found-calls';

/**
 * Phone-call consent is honored when the submitted chart-alert email
 * matches the PostHog rollout flag.
 */
@Injectable()
export class ChartAlertPhoneCallGate {
  constructor(private readonly posthog: PostHogAnalyticsService) {}

  async allowed(email?: string | null): Promise<boolean> {
    const normalized = email?.trim().toLowerCase() ?? '';
    if (!normalized) return false;
    return (
      (await this.posthog.isFeatureFlagEnabled(
        CHART_ALERT_SEATS_FOUND_CALLS_FLAG,
        normalized,
        { email: normalized },
      )) === true
    );
  }
}
