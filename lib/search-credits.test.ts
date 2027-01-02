import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  CREDIT_PACK_DISCOUNT_PERCENT,
  CREDIT_PACK_PRICE_INR,
  CREDIT_PACK_QUANTITY,
  DEFAULT_SEARCH_CREDIT_OFFER,
  ExhaustedError,
  describeFreeReset,
  discountedCreditPackPrice,
  freeSearchRefreshOffer,
  hasConsumedPaywallExitOffer,
  markPaywallExitOfferConsumed,
  parseSearchCreditBonus,
  SEARCH_CREDITS_EXHAUSTED_CODE,
  consumePendingCreditResume,
  mergeWalletActivity,
  normalizeCreditsError,
  peekLastReturnToUrl,
  peekPendingCreditResume,
  saveLastReturnToUrl,
  savePendingCreditResume,
  throwIfExhaustedResponse,
} from "./search-credits";

function installMockSessionWindow() {
  const store = new Map<string, string>();
  const mockWindow = {
    location: { pathname: "/", search: "?from=NDLS&to=MMCT&date=2026-12-01" },
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
  (globalThis as unknown as { window?: unknown }).window = mockWindow;
  return store;
}

describe("search-credits client helpers", () => {
  test("search credit bonus payload adds credits only when bonus is above 0", () => {
    assert.deepEqual(
      parseSearchCreditBonus({
        price: 100,
        credits: 100,
        bonus: 100,
        reason: "Diwali Sale",
      }),
      { price: 100, credits: 100, bonus: 100, reason: "Diwali Sale" },
    );
    assert.deepEqual(
      parseSearchCreditBonus(
        '{"price":"200","credits":"150","bonus":"50","reason":"Black Friday Sale"}',
      ),
      { price: 200, credits: 150, bonus: 50, reason: "Black Friday Sale" },
    );
    assert.deepEqual(
      parseSearchCreditBonus({ bonus: 0, reason: "Diwali Sale" }),
      {
        price: CREDIT_PACK_PRICE_INR,
        credits: CREDIT_PACK_QUANTITY,
        bonus: 0,
        reason: "",
      },
    );
    assert.deepEqual(parseSearchCreditBonus(null), DEFAULT_SEARCH_CREDIT_OFFER);
  });

  test("free reset note names Monday and the IST refresh when known", () => {
    assert.equal(
      describeFreeReset(null),
      "Free searches refresh every Monday at 12:00 am IST.",
    );
    assert.equal(
      describeFreeReset("not-a-date"),
      "Free searches refresh every Monday at 12:00 am IST.",
    );
    assert.equal(
      describeFreeReset("2026-12-13T18:30:00.000Z"),
      "Free searches refresh on Mon, 14 Dec, 12:00 am IST.",
    );
    assert.equal(
      freeSearchRefreshOffer("2026-12-13T18:30:00.000Z"),
      "Your free searches refresh on Mon, 14 Dec, 12:00 am IST. Buy a credit pack now to search before then.",
    );
  });

  test("402 body carries freeResetsAt into ExhaustionInfo", () => {
    const err = normalizeCreditsError({
      response: {
        status: 402,
        data: {
          code: SEARCH_CREDITS_EXHAUSTED_CODE,
          freeRemaining: 0,
          freeResetsAt: "2026-12-02T10:00:00.000Z",
        },
      },
    }) as ExhaustedError;
    assert.equal(err.info.freeResetsAt, "2026-12-02T10:00:00.000Z");
  });

  const origWindow = (globalThis as unknown as { window?: unknown }).window;

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window?: unknown }).window = origWindow;
    }
  });

  test("normalizeCreditsError converts axios 402 SEARCH_CREDITS_EXHAUSTED to ExhaustedError", () => {
    const err = normalizeCreditsError({
      response: {
        status: 402,
        data: {
          code: SEARCH_CREDITS_EXHAUSTED_CODE,
          freeRemaining: 0,
          paidBalance: 0,
        },
      },
    });
    assert.ok(err instanceof ExhaustedError);
    assert.deepEqual(err.info, {
      freeRemaining: 0,
      freeResetsAt: null,
      paidBalance: 0,
    });
  });

  test("normalizeCreditsError preserves unrelated errors untouched", () => {
    const boom = new Error("upstream down");
    assert.equal(normalizeCreditsError(boom), boom);
  });

  test("throwIfExhaustedResponse parses streaming 402 JSON body", async () => {
    const resp = new Response(
      JSON.stringify({
        code: SEARCH_CREDITS_EXHAUSTED_CODE,
        freeRemaining: 0,
        paidBalance: 0,
      }),
      { status: 402, headers: { "Content-Type": "application/json" } },
    );
    await assert.rejects(
      () => throwIfExhaustedResponse(resp),
      (err: unknown) =>
        err instanceof ExhaustedError && err.info.paidBalance === 0,
    );
  });

  test("throwIfExhaustedResponse handles non-JSON 402 and passes 200 through", async () => {
    await throwIfExhaustedResponse(new Response("ok", { status: 200 }));
    await assert.rejects(
      () =>
        throwIfExhaustedResponse(
          new Response("Payment Required", { status: 402 }),
        ),
      (err: unknown) => err instanceof ExhaustedError,
    );
  });

  test("pending search resume saves, peeks, and consumes once", () => {
    installMockSessionWindow();
    savePendingCreditResume({
      kind: "best_trains",
      from: "NDLS",
      to: "MMCT",
      date: "2026-12-01",
    });
    const peeked = peekPendingCreditResume();
    assert.equal(peeked?.kind, "best_trains");
    assert.equal(peeked?.from, "NDLS");

    const consumed = consumePendingCreditResume();
    assert.equal(consumed?.kind, "best_trains");
    assert.equal(peekPendingCreditResume(), null);
  });

  test("saveLastReturnToUrl rejects unsafe non-relative return URLs", () => {
    installMockSessionWindow();
    saveLastReturnToUrl("https://evil.example.com/phish");
    assert.equal(peekLastReturnToUrl(), null);
    saveLastReturnToUrl("//evil.example.com");
    assert.equal(peekLastReturnToUrl(), null);

    saveLastReturnToUrl("/?from=NDLS&to=MMCT");
    assert.equal(peekLastReturnToUrl(), "/?from=NDLS&to=MMCT");
  });

  test("discountedCreditPackPrice computes 20% off matching backend rounding", () => {
    assert.equal(CREDIT_PACK_DISCOUNT_PERCENT, 20);
    assert.equal(discountedCreditPackPrice(99), 79);
    assert.equal(discountedCreditPackPrice(100), 80);
    assert.equal(discountedCreditPackPrice(149), 119);
    assert.equal(discountedCreditPackPrice(199), 159);
    assert.equal(discountedCreditPackPrice(200), 160);
  });

  test("paywall exit offer consumption flag persists in localStorage once marked", () => {
    const local = new Map<string, string>();
    (globalThis as unknown as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => local.get(k) ?? null,
        setItem: (k: string, v: string) => {
          local.set(k, v);
        },
      },
    };
    assert.equal(hasConsumedPaywallExitOffer(), false);
    markPaywallExitOfferConsumed();
    assert.equal(hasConsumedPaywallExitOffer(), true);
  });

  test("mergeWalletActivity sorts purchases and searches newest-first", () => {
    const merged = mergeWalletActivity(
      [
        {
          purchaseRef: "SC-1",
          amount: 199,
          creditQuantity: 15,
          currency: "INR",
          status: "PAID",
          paidAt: "2026-12-01T10:00:00.000Z",
          createdAt: "2026-12-01T10:00:00.000Z",
        },
      ],
      [
        {
          requestId: "req-old",
          trainNumber: "12951",
          fromStation: "NDLS",
          toStation: "MMCT",
          journeyDate: "2026-12-05",
          source: "FREE",
          outcome: "SUCCESS",
          debitStatus: "SETTLED",
          createdAt: "2026-11-30T09:00:00.000Z",
        },
        {
          requestId: "req-new",
          trainNumber: "12952",
          fromStation: "NDLS",
          toStation: "MMCT",
          journeyDate: "2026-12-06",
          source: "PAID",
          outcome: "SUCCESS",
          debitStatus: "SETTLED",
          createdAt: "2026-12-02T08:00:00.000Z",
        },
      ],
    );
    assert.deepEqual(
      merged.map((m) => m.id),
      ["search-req-new", "purchase-SC-1", "search-req-old"],
    );
  });
});
