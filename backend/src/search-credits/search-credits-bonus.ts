import {
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
  MAX_SEARCH_CREDIT_BONUS,
  MAX_SEARCH_CREDIT_PACK_PRICE_INR,
} from './search-credits.constants';

export type SearchCreditOffer = {
  price: number;
  credits: number;
  bonus: number;
  reason: string;
};

const DEFAULT_OFFER: SearchCreditOffer = {
  price: CREDIT_PACK_PRICE_INR,
  credits: CREDIT_PACK_QUANTITY,
  bonus: 0,
  reason: '',
};

const positiveInt = (value: unknown, fallback: number, max: number): number => {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : NaN;
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(Math.floor(parsed), max);
};

/**
 * Pack price, base credits, and optional bonus from the PostHog payload.
 * Missing or invalid price/credits stay at ₹100 for 100 credits.
 * `bonus: 0` adds nothing extra.
 */
export function parseSearchCreditBonus(payload: unknown): SearchCreditOffer {
  let raw = payload;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return DEFAULT_OFFER;
    }
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return DEFAULT_OFFER;
  }
  const record = raw as Record<string, unknown>;
  const bonus = positiveInt(record.bonus, 0, MAX_SEARCH_CREDIT_BONUS);
  const reason =
    bonus > 0 && typeof record.reason === 'string'
      ? record.reason.trim().replace(/\s+/g, ' ').slice(0, 80)
      : '';
  return {
    price: positiveInt(
      record.price,
      CREDIT_PACK_PRICE_INR,
      MAX_SEARCH_CREDIT_PACK_PRICE_INR,
    ),
    credits: positiveInt(
      record.credits,
      CREDIT_PACK_QUANTITY,
      MAX_SEARCH_CREDIT_BONUS,
    ),
    bonus,
    reason,
  };
}
