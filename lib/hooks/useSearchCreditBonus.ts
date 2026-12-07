"use client";

import { useMemo } from "react";
import {
  useFeatureFlagEnabled,
  useFeatureFlagPayload,
  useFeatureFlagVariantKey,
} from "@posthog/react";
import {
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
  parseSearchCreditBonus,
  SEARCH_CREDITS_BONUS_FLAG_KEY,
  SEARCH_CREDITS_PRICING_FLAG_KEY,
  type SearchCreditOffer,
} from "@/lib/search-credits";

const DEFAULT_OFFER: SearchCreditOffer = {
  price: CREDIT_PACK_PRICE_INR,
  credits: CREDIT_PACK_QUANTITY,
  bonus: 0,
  reason: "",
};

/** Live PostHog pack price, credits, and optional bonus. */
export function useSearchCreditBonus(): SearchCreditOffer & {
  variant: string | null;
} {
  const pricingVariant = useFeatureFlagVariantKey(
    SEARCH_CREDITS_PRICING_FLAG_KEY,
  );
  const pricingPayload = useFeatureFlagPayload(SEARCH_CREDITS_PRICING_FLAG_KEY);
  const bonusEnabled = useFeatureFlagEnabled(SEARCH_CREDITS_BONUS_FLAG_KEY);
  const bonusPayload = useFeatureFlagPayload(SEARCH_CREDITS_BONUS_FLAG_KEY);
  return useMemo(() => {
    if (typeof pricingVariant === "string" && pricingPayload != null) {
      return {
        ...parseSearchCreditBonus(pricingPayload),
        variant: pricingVariant,
      };
    }
    return {
      ...(bonusEnabled ? parseSearchCreditBonus(bonusPayload) : DEFAULT_OFFER),
      variant: null,
    };
  }, [pricingVariant, pricingPayload, bonusEnabled, bonusPayload]);
}
