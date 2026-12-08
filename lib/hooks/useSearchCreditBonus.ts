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

/**
 * Live PostHog pack price, credits, and optional bonus.
 *
 * The multivariate pricing experiment always wins over `search-credits-bonus`.
 * While that experiment is on (or still loading), we never flash the shared
 * sale payload — today that sale is ₹200, same as experiment `control`, which
 * made every slow/flag-miss checkout look like a ₹200 conversion.
 */
export function useSearchCreditBonus(): SearchCreditOffer & {
  variant: string | null;
} {
  const pricingEnabled = useFeatureFlagEnabled(SEARCH_CREDITS_PRICING_FLAG_KEY);
  const pricingVariant = useFeatureFlagVariantKey(
    SEARCH_CREDITS_PRICING_FLAG_KEY,
  );
  const pricingPayload = useFeatureFlagPayload(SEARCH_CREDITS_PRICING_FLAG_KEY);
  const bonusEnabled = useFeatureFlagEnabled(SEARCH_CREDITS_BONUS_FLAG_KEY);
  const bonusPayload = useFeatureFlagPayload(SEARCH_CREDITS_BONUS_FLAG_KEY);
  return useMemo(() => {
    if (pricingEnabled === true || typeof pricingVariant === "string") {
      if (typeof pricingVariant === "string") {
        return {
          ...parseSearchCreditBonus(pricingPayload),
          variant: pricingVariant,
        };
      }
      // Experiment is live but this render does not have a variant yet.
      return { ...DEFAULT_OFFER, variant: null };
    }
    if (pricingEnabled === undefined) {
      // Flags still loading — prefer catalog default over the sale flash.
      return { ...DEFAULT_OFFER, variant: null };
    }
    return {
      ...(bonusEnabled ? parseSearchCreditBonus(bonusPayload) : DEFAULT_OFFER),
      variant: null,
    };
  }, [
    pricingEnabled,
    pricingVariant,
    pricingPayload,
    bonusEnabled,
    bonusPayload,
  ]);
}
