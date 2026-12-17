"use client";

import { useMemo } from "react";
import { useFeatureFlagEnabled, useFeatureFlagPayload } from "@posthog/react";
import {
  DEFAULT_SIDE_ADVERT_CREATIVE,
  parseSideAdvertCreatives,
  pickSideAdvertCreative,
  SIDE_ADVERTS_FLAG_KEY,
  type SideAdvertCreative,
} from "@/lib/ads/side-advert-creatives";

/**
 * Active side-advert creative from PostHog `side-adverts`, or the hardcoded
 * MakeMyTrip fallback while the flag is off / loading / malformed.
 *
 * When multiple creatives are configured, one is chosen at random and sticky
 * for the browser session (sessionStorage) so vertical + mobile stay in sync.
 */
export function useSideAdvertCreative(): SideAdvertCreative {
  const enabled = useFeatureFlagEnabled(SIDE_ADVERTS_FLAG_KEY);
  const payload = useFeatureFlagPayload(SIDE_ADVERTS_FLAG_KEY);

  return useMemo(() => {
    if (!enabled) return DEFAULT_SIDE_ADVERT_CREATIVE;
    const creatives = parseSideAdvertCreatives(payload);
    if (!creatives) return DEFAULT_SIDE_ADVERT_CREATIVE;
    return pickSideAdvertCreative(creatives);
  }, [enabled, payload]);
}
