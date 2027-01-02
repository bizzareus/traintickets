"use client";

import { useState, useSyncExternalStore } from "react";
import {
  useFeatureFlagEnabled,
  useFeatureFlagVariantKey,
  usePostHog,
} from "@posthog/react";
import {
  isPaywallCopyReady,
  resolvePaywallCopyVariant,
  SEARCH_CREDITS_PAYWALL_COPY_FLAG_KEY,
  type PaywallCopyVariant,
} from "@/lib/search-credits-paywall";

const POSTHOG_CONFIGURED = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim());

/** Local QA override: `?paywall=simple|guarantee|control` or localStorage. */
function readPaywallCopyOverride(): PaywallCopyVariant | null {
  if (typeof window === "undefined") return null;
  const param = new URLSearchParams(window.location.search).get("paywall");
  const stored = window.localStorage.getItem("exp_paywall_copy");
  const value = param || stored;
  return value === "control" || value === "simple" || value === "guarantee"
    ? value
    : null;
}

/**
 * Read only while the paywall is open so homepage visits are not exposures.
 * Call this from a child that mounts with the open dialog.
 */
export function useSearchCreditsPaywallCopy(): {
  variant: PaywallCopyVariant;
  ready: boolean;
} {
  const [override] = useState(readPaywallCopyOverride);
  const client = usePostHog();
  const enabled = useFeatureFlagEnabled(SEARCH_CREDITS_PAYWALL_COPY_FLAG_KEY);
  const raw = useFeatureFlagVariantKey(SEARCH_CREDITS_PAYWALL_COPY_FLAG_KEY);
  const flagsLoaded = useSyncExternalStore(
    (onStoreChange) => client.onFeatureFlags(onStoreChange),
    () => Boolean(client.featureFlags?.hasLoadedFlags),
    () => false,
  );
  if (override) return { variant: override, ready: true };
  return {
    variant: resolvePaywallCopyVariant(raw),
    ready: isPaywallCopyReady(POSTHOG_CONFIGURED, flagsLoaded, enabled, raw),
  };
}
