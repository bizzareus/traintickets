"use client";

import { useEffect } from "react";
import { useFeatureFlagEnabled } from "@posthog/react";
import { setEmailPersonPropertiesForFlags } from "@/lib/analytics/track";
import { CHART_ALERT_SEATS_FOUND_CALLS_FLAG } from "@/lib/chart-alert-call-consent";

/**
 * Seats-found phone calls stay off until PostHog enables the rollout flag
 * for the chart-alert email.
 */
export function useChartAlertSeatsFoundCallsEnabled(email?: string): boolean {
  const flagEnabled = useFeatureFlagEnabled(CHART_ALERT_SEATS_FOUND_CALLS_FLAG);
  const normalized = email?.trim().toLowerCase() ?? "";

  useEffect(() => {
    if (normalized) setEmailPersonPropertiesForFlags(normalized);
  }, [normalized]);

  return flagEnabled === true;
}
