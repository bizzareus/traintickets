"use client";

import { useFeatureFlagEnabled } from "posthog-js/react";
import { isAdminUser } from "@/lib/admin";

/**
 * PostHog kill-switch flag for the Search Credits paywall.
 * Enabled unless explicitly set to `false` in PostHog, and disabled on
 * verified admin browsers (mirrored by backend `admin_session` bypass).
 */
export function useSearchCreditsFeatureFlag(): boolean {
  const flagEnabled = useFeatureFlagEnabled("search-credits-paywall");
  if (isAdminUser()) return false;
  return flagEnabled !== false;
}
