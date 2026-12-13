import {
  buildCreditCheckoutUrl,
  signCreditCheckoutToken,
  verifyCreditCheckoutToken,
} from './credit-checkout-link';

describe('credit checkout links', () => {
  const prev = process.env.FRONTEND_URL;

  afterEach(() => {
    if (prev === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = prev;
  });

  it('builds a LastBerth URL and keeps the Muzobox link off it', () => {
    process.env.FRONTEND_URL = 'https://lastberth.com/';
    const url = buildCreditCheckoutUrl('SC-ABC');
    expect(url).toBe(
      `https://lastberth.com/search-credits/pay/SC-ABC?t=${signCreditCheckoutToken('SC-ABC')}`,
    );
    expect(url).not.toMatch(/muzobox/i);
    expect(
      verifyCreditCheckoutToken('SC-ABC', signCreditCheckoutToken('SC-ABC')),
    ).toBe(true);
    expect(
      verifyCreditCheckoutToken('SC-ABC', signCreditCheckoutToken('SC-OTHER')),
    ).toBe(false);
  });
});
