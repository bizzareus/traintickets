/** Lifetime free ticket searches per client IP. */
export const FREE_SEARCHES_PER_IP = 3;

/** Introductory pack: ₹100 buys 100 non-expiring search credits. */
export const CREDIT_PACK_PRICE_INR = 100;
export const CREDIT_PACK_QUANTITY = 100;
export const CREDIT_PACK_CURRENCY = 'INR';

/** Retargeting offer: percentage taken off the pack price. */
export const CREDIT_PACK_DISCOUNT_PERCENT = 20;
export const discountedPackPrice = (): number =>
  Math.round(
    (CREDIT_PACK_PRICE_INR * (100 - CREDIT_PACK_DISCOUNT_PERCENT)) / 100,
  );

/** 402 body code the frontend paywall listens for. */
export const SEARCH_CREDITS_EXHAUSTED_CODE = 'SEARCH_CREDITS_EXHAUSTED';

/** Upper bound for one worker settle tick. */
export const SETTLE_BATCH_LIMIT = 200;

/** Max age before an unfinished PENDING search log stops reserving quota. */
export const INFLIGHT_RESERVATION_TTL_MS = 10 * 60_000;

/** Min/max age window for reconciling abandoned PENDING purchases via Muzobox. */
export const PURCHASE_RECONCILE_MIN_AGE_MS = 2 * 60_000;
export const PURCHASE_RECONCILE_MAX_AGE_MS = 24 * 60 * 60_000;
