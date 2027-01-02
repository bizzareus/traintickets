/** Paywall copy experiment. Control keeps the current popup. */
export const SEARCH_CREDITS_PAYWALL_COPY_FLAG_KEY =
  "search-credits-paywall-copy";

export const PAYWALL_COPY_VARIANTS = [
  "control",
  "simple",
  "guarantee",
] as const;

export type PaywallCopyVariant = (typeof PAYWALL_COPY_VARIANTS)[number];

export const PAYWALL_REFUND_GUARANTEE =
  "Not happy? 100% refund if you ask within 24 hours.";

/** Unknown, unloaded, or inactive flags keep the current paywall. */
export function resolvePaywallCopyVariant(
  value: string | boolean | undefined,
): PaywallCopyVariant {
  return value === "simple" || value === "guarantee" ? value : "control";
}

export function isCompactPaywall(variant: PaywallCopyVariant): boolean {
  return variant !== "control";
}

/**
 * Inactive flags stay undefined after PostHog loads, so readiness follows
 * whether flags have loaded rather than whether this flag has a value.
 */
export function isPaywallCopyReady(
  posthogConfigured: boolean,
  flagsLoaded: boolean,
  enabled: boolean | undefined,
  variant: string | boolean | undefined,
): boolean {
  return (
    !posthogConfigured ||
    flagsLoaded ||
    enabled !== undefined ||
    typeof variant === "string"
  );
}
