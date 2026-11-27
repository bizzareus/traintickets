import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  ExhaustedError,
  SEARCH_CREDITS_EXHAUSTED_CODE,
  consumePendingCreditResume,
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
    assert.deepEqual(err.info, { freeRemaining: 0, paidBalance: 0 });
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
});
