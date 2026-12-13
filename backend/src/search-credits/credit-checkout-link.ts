import { createHmac } from 'crypto';
import { safeCompareStrings } from '../common/admin-auth';

/**
 * Email CTAs must stay on LastBerth. The Muzobox pay URL stays on the purchase
 * row and is loaded into an iframe only after this token is checked.
 */
function checkoutSecret(): string {
  return (
    process.env.CHART_TIME_INGESTION_PASSWORD?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    'credit-checkout-link-salt'
  );
}

export function signCreditCheckoutToken(purchaseRef: string): string {
  return createHmac('sha256', checkoutSecret())
    .update(`credit-checkout:${purchaseRef.trim()}`)
    .digest('hex');
}

export function verifyCreditCheckoutToken(
  purchaseRef: string | undefined | null,
  token: string | undefined | null,
): boolean {
  const ref = String(purchaseRef ?? '').trim();
  const provided = String(token ?? '').trim();
  if (!ref || !provided) return false;
  return safeCompareStrings(signCreditCheckoutToken(ref), provided);
}

/** LastBerth page that embeds the stored Muzobox checkout for this purchase. */
export function buildCreditCheckoutUrl(purchaseRef: string): string {
  const baseUrl = (process.env.FRONTEND_URL || 'https://lastberth.com').replace(
    /\/$/,
    '',
  );
  const ref = encodeURIComponent(purchaseRef.trim());
  return `${baseUrl}/search-credits/pay/${ref}?t=${signCreditCheckoutToken(purchaseRef)}`;
}
