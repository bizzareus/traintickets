import { Injectable, Logger } from '@nestjs/common';
import { fetchWithTimeout } from './fetch-with-timeout';

/** How long a fetched flag payload stays fresh before the next `/flags` call. */
const FLAG_PAYLOAD_TTL_MS = 60_000;
const FLAG_FETCH_TIMEOUT_MS = 3000;

const flagCacheKey = (
  flagKey: string,
  identity: {
    distinctId: string;
    anonDistinctId?: string;
    personProperties?: Record<string, string>;
  },
): string =>
  [
    flagKey,
    identity.distinctId,
    identity.anonDistinctId ?? '',
    JSON.stringify(identity.personProperties ?? {}),
  ].join('\n');

type FlagEvaluation = {
  enabled: boolean;
  variant: string | null;
  payload: unknown;
};

@Injectable()
export class PostHogAnalyticsService {
  private readonly logger = new Logger(PostHogAnalyticsService.name);
  private readonly host: string;
  private readonly apiKey: string | null;
  private readonly flagPayloadCaches = new Map<
    string,
    { value: FlagEvaluation | null; expiresAt: number }
  >();
  private readonly inflightFlagFetches = new Map<
    string,
    Promise<FlagEvaluation | null>
  >();

  constructor() {
    this.host = (
      process.env.POSTHOG_HOST?.trim() ||
      process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() ||
      'https://us.i.posthog.com'
    ).replace(/\/+$/, '');

    this.apiKey =
      process.env.POSTHOG_PROJECT_API_KEY?.trim() ||
      process.env.POSTHOG_API_KEY?.trim() ||
      process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() ||
      process.env.POSTHOG_KEY?.trim() ||
      null;

    if (this.apiKey) {
      this.logger.log(
        `[PostHogAnalytics] Initialized PostHog telemetry on host "${this.host}"`,
      );
    } else {
      this.logger.log(
        '[PostHogAnalytics] PostHog API key not configured, telemetry disabled in this environment',
      );
    }
  }

  get isEnabled(): boolean {
    return Boolean(this.apiKey);
  }

  /**
   * Capture an event to PostHog asynchronously (non-blocking fire-and-forget).
   */
  capture(
    event: string,
    properties: Record<string, unknown> = {},
    distinctId = 'backend-seat-cache',
  ): void {
    if (!this.apiKey) return;

    const payload = {
      api_key: this.apiKey,
      event,
      properties: {
        distinct_id: distinctId,
        $lib: 'node-backend',
        timestamp: new Date().toISOString(),
        ...properties,
      },
    };

    void fetchWithTimeout(
      `${this.host}/capture/`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      4000,
    )
      .then((response) => {
        if (!response.ok) {
          this.logger.warn(
            `[PostHogAnalytics] PostHog rejected "${event}" event with HTTP ${response.status}`,
          );
        }
      })
      .catch((err) => {
        this.logger.warn(
          `[PostHogAnalytics] Failed to send "${event}" event: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
  }

  /**
   * Latest evaluated payload for a feature flag (parsed JSON), cached ~1min.
   * Returns null when PostHog is unconfigured/unreachable, the flag is off,
   * or it has no payload — callers must treat null as "use defaults" and
   * never depend on this for correctness. Serves the last known payload
   * when a refresh fails (stale-on-error) so a PostHog blip doesn't flip
   * configured prices back to defaults.
   */
  async getFeatureFlagPayload(flagKey: string): Promise<unknown> {
    const evaluated = await this.readFlagPayload(flagKey, {
      distinctId: 'backend-flags',
    });
    return evaluated?.payload ?? null;
  }

  /**
   * Variant and payload for one browser. `anonDistinctId` keeps the variant
   * they saw before login when the flag persists across authentication.
   * Returns null when the flag is off or evaluation failed.
   */
  async getFeatureFlagForUser(
    flagKey: string,
    distinctId: string,
    anonDistinctId?: string,
  ): Promise<FlagEvaluation | null> {
    const id = distinctId.trim();
    if (!id) return null;
    const anon = anonDistinctId?.trim();
    const evaluated = await this.readFlagPayload(flagKey, {
      distinctId: id,
      ...(anon && anon !== id ? { anonDistinctId: anon } : {}),
    });
    if (!evaluated?.enabled) return null;
    return evaluated;
  }

  /**
   * Whether a flag is currently on for `distinctId` (or a shared probe id).
   * `null` means PostHog is unconfigured/unreachable — callers must not treat
   * that as "flag off".
   */
  async isFeatureFlagEnabled(
    flagKey: string,
    distinctId = 'backend-flags',
    personProperties?: Record<string, string>,
  ): Promise<boolean | null> {
    const id = distinctId.trim() || 'backend-flags';
    const evaluated = await this.readFlagPayload(flagKey, {
      distinctId: id,
      ...(personProperties ? { personProperties } : {}),
    });
    if (!evaluated) return null;
    return evaluated.enabled;
  }

  private async readFlagPayload(
    flagKey: string,
    identity: {
      distinctId: string;
      anonDistinctId?: string;
      personProperties?: Record<string, string>;
    },
  ): Promise<FlagEvaluation | null> {
    if (!this.apiKey) return null;
    const cacheKey = flagCacheKey(flagKey, identity);
    const cached = this.flagPayloadCaches.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) return cached.value;

    const inflight = this.inflightFlagFetches.get(cacheKey);
    if (inflight) return inflight;

    const fetchPromise = this.fetchFlagPayload(
      flagKey,
      identity,
      cached,
    ).finally(() => this.inflightFlagFetches.delete(cacheKey));
    this.inflightFlagFetches.set(cacheKey, fetchPromise);
    return fetchPromise;
  }

  private async fetchFlagPayload(
    flagKey: string,
    identity: {
      distinctId: string;
      anonDistinctId?: string;
      personProperties?: Record<string, string>;
    },
    stale: { value: FlagEvaluation | null } | undefined,
  ): Promise<FlagEvaluation | null> {
    const cacheKey = flagCacheKey(flagKey, identity);
    try {
      const response = await fetchWithTimeout(
        `${this.host}/flags?v=2`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: this.apiKey,
            distinct_id: identity.distinctId,
            ...(identity.anonDistinctId || identity.personProperties
              ? {
                  person_properties: {
                    ...(identity.personProperties ?? {}),
                    ...(identity.anonDistinctId
                      ? { $anon_distinct_id: identity.anonDistinctId }
                      : {}),
                  },
                }
              : {}),
          }),
        },
        FLAG_FETCH_TIMEOUT_MS,
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as {
        flags?: Record<
          string,
          {
            enabled?: boolean;
            variant?: unknown;
            payload?: unknown;
            metadata?: { payload?: unknown };
          }
        >;
      };
      const detail = data.flags?.[flagKey];
      const enabled = Boolean(detail?.enabled);
      const payload = enabled
        ? (detail?.metadata?.payload ?? detail?.payload ?? null)
        : null;
      const variant =
        enabled && typeof detail?.variant === 'string' ? detail.variant : null;
      const value: FlagEvaluation = { enabled, variant, payload };
      this.flagPayloadCaches.set(cacheKey, {
        value,
        expiresAt: Date.now() + FLAG_PAYLOAD_TTL_MS,
      });
      return value;
    } catch (err) {
      if (stale) {
        this.flagPayloadCaches.set(cacheKey, {
          value: stale.value,
          expiresAt: Date.now() + FLAG_PAYLOAD_TTL_MS,
        });
        return stale.value;
      }
      this.logger.warn(
        `[PostHogAnalytics] Failed to fetch "${flagKey}" flag payload: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }
}
