"use client";

import { useEffect, useState } from "react";
import { useFeatureFlagEnabled } from "@posthog/react";
import { fetchAuth0ProfileState } from "@/lib/search-credits";
import { identifySignedInUser } from "@/lib/analytics/track";
import { CHART_ALERT_SEATS_FOUND_CALLS_FLAG } from "@/lib/chart-alert-call-consent";

/**
 * Seats-found phone calls stay off until Auth0 has a signed-in profile and
 * PostHog enables the rollout flag for that person.
 */
export function useChartAlertSeatsFoundCallsEnabled(): boolean {
  const flagEnabled = useFeatureFlagEnabled(CHART_ALERT_SEATS_FOUND_CALLS_FLAG);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchAuth0ProfileState().then(({ profile }) => {
      if (cancelled) return;
      if (profile?.sub && profile.email) {
        identifySignedInUser(profile);
        setSignedIn(true);
        return;
      }
      setSignedIn(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return signedIn && flagEnabled === true;
}
