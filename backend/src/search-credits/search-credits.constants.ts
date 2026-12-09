/** Free ticket searches per client IP in each 24h window. */
export const FREE_SEARCHES_PER_IP = 3;

/** Free searches refresh lazily on the first request after this window. */
export const FREE_SEARCH_WINDOW_MS = 24 * 60 * 60_000;

/** Introductory pack: ₹100 buys 100 non-expiring search credits. */
export const CREDIT_PACK_PRICE_INR = 100;
export const CREDIT_PACK_QUANTITY = 100;
export const CREDIT_PACK_CURRENCY = 'INR';

/** Retargeting offer: percentage taken off the abandoned pack price. */
export const CREDIT_PACK_DISCOUNT_PERCENT = 20;
export const discountedPrice = (amount: number): number =>
  Math.round((amount * (100 - CREDIT_PACK_DISCOUNT_PERCENT)) / 100);

/**
 * PostHog payload flag.
 * `{ "price": 100, "credits": 100, "bonus": 100, "reason": "Diwali Sale" }`.
 */
export const SEARCH_CREDITS_BONUS_FLAG_KEY = 'search-credits-bonus';
/** Multivariate pricing experiment. Payload matches the bonus flag. */
export const SEARCH_CREDITS_PRICING_FLAG_KEY = 'search-credits-pack-pricing';
export const MAX_SEARCH_CREDIT_BONUS = 10_000;
export const MAX_SEARCH_CREDIT_PACK_PRICE_INR = 100_000;

/** 402 body code the frontend paywall listens for. */
export const SEARCH_CREDITS_EXHAUSTED_CODE = 'SEARCH_CREDITS_EXHAUSTED';

/** Browser header for a guest checkout. Auth0 wins when both are present. */
export const SEARCH_CREDIT_GUEST_HEADER = 'x-search-credit-guest';

/** Upper bound for one worker settle tick. */
export const SETTLE_BATCH_LIMIT = 200;

/** Max age before an unfinished PENDING search log stops reserving quota. */
export const INFLIGHT_RESERVATION_TTL_MS = 10 * 60_000;

/** Min/max age window for reconciling abandoned PENDING purchases via Muzobox. */
export const PURCHASE_RECONCILE_MIN_AGE_MS = 2 * 60_000;
export const PURCHASE_RECONCILE_MAX_AGE_MS = 24 * 60 * 60_000;
