"use client";

import { useMemo } from "react";
import { useFeatureFlagEnabled, useFeatureFlagPayload } from "@posthog/react";
import {
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
  parseSearchCreditBonus,
  SEARCH_CREDITS_BONUS_FLAG_KEY,
  type SearchCreditOffer,
} from "@/lib/search-credits";

const DEFAULT_OFFER: SearchCreditOffer = {
  price: CREDIT_PACK_PRICE_INR,
  credits: CREDIT_PACK_QUANTITY,
  bonus: 0,
  reason: "",
};

/** Live PostHog pack price, credits, and optional bonus. */
export function useSearchCreditBonus(): SearchCreditOffer {
  const enabled = useFeatureFlagEnabled(SEARCH_CREDITS_BONUS_FLAG_KEY);
  const payload = useFeatureFlagPayload(SEARCH_CREDITS_BONUS_FLAG_KEY);
  return useMemo(
    () => (enabled ? parseSearchCreditBonus(payload) : DEFAULT_OFFER),
    [enabled, payload],
  );
}
