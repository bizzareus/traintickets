import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { PostHogAnalyticsService } from '../common/posthog-analytics.service';
import { Auth0Service } from '../search-credits/auth0.service';

export const CHART_ALERT_SEATS_FOUND_CALLS_FLAG =
  'chart-alert-seats-found-calls';

function bearerToken(req?: Request): string | null {
  const header = req?.headers.authorization;
  if (typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/**
 * Phone-call consent is honored only for a signed-in Auth0 user whose
 * verified email matches the PostHog rollout flag.
 */
@Injectable()
export class ChartAlertPhoneCallGate {
  constructor(
    private readonly auth0: Auth0Service,
    private readonly posthog: PostHogAnalyticsService,
  ) {}

  async allowed(req?: Request): Promise<boolean> {
    const token = bearerToken(req);
    if (!token) return false;
    const identity = await this.auth0.verifyAccessToken(token);
    if (!identity) return false;
    const email = (
      identity.email ||
      (await this.auth0.fetchUserProfile(token))?.email ||
      ''
    )
      .trim()
      .toLowerCase();
    if (!email) return false;
    return (
      (await this.posthog.isFeatureFlagEnabled(
        CHART_ALERT_SEATS_FOUND_CALLS_FLAG,
        identity.sub,
        { email, signed_in: 'true' },
      )) === true
    );
  }
}
