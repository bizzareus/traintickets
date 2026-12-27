import test from "node:test";
import assert from "node:assert/strict";
import {
  chartAlertClassPriceLabel,
  chartAlertListPriceForClass,
  chartAlertPriceForClass,
  getChartAlertErrorMessage,
  isMobilePaymentDevice,
  isUsableUpiIntent,
  launchUpiIntentWithFallback,
  parseChartAlertPriceOverrides,
} from "../chart-alert-payments";

test("chart alert pricing defaults to ₹100 for every class", () => {
  assert.equal(chartAlertPriceForClass("ANY"), 100);
  assert.equal(chartAlertPriceForClass(" any "), 100);
  assert.equal(chartAlertPriceForClass("3A"), 100);
  assert.equal(chartAlertPriceForClass("SL"), 100);
  assert.equal(chartAlertPriceForClass(""), 100);
  assert.equal(chartAlertPriceForClass(undefined), 100);
});

test("posthog payload overrides price per class with ANY catch-all", () => {
  const overrides = parseChartAlertPriceOverrides({ ANY: 100, "3A": 50 });
  assert.ok(overrides);
  assert.equal(chartAlertPriceForClass("3A", overrides), 50);
  assert.equal(chartAlertPriceForClass(" sl ", overrides), 100);
  assert.equal(chartAlertPriceForClass(undefined, overrides), 100);
  assert.equal(
    chartAlertPriceForClass("SL", parseChartAlertPriceOverrides({ sl: 30 })),
    30,
  );
  assert.equal(
    chartAlertPriceForClass(
      "1A",
      parseChartAlertPriceOverrides('{"1A": 150, "ANY": 100}'),
    ),
    150,
  );
  // Malformed/empty payloads fall back to the default
  assert.equal(
    chartAlertPriceForClass("3A", parseChartAlertPriceOverrides({})),
    100,
  );
  assert.equal(
    chartAlertPriceForClass("3A", parseChartAlertPriceOverrides(null)),
    100,
  );
});

test("chart alert list prices are twice the charged price", () => {
  assert.equal(chartAlertListPriceForClass("ANY"), 200);
  assert.equal(chartAlertListPriceForClass("3A"), 200);
  assert.equal(
    chartAlertListPriceForClass(
      "3A",
      parseChartAlertPriceOverrides({ "3A": 50 }),
    ),
    100,
  );
  assert.equal(
    chartAlertClassPriceLabel("ANY (Any Available Class)", "ANY"),
    "ANY (Any Available Class) — ₹200 → ₹100 (50% off)",
  );
});

import { createRequire } from "node:module";

test("getChartAlertErrorMessage triggers Sentry when payment system unavailable error is returned", () => {
  const req = createRequire(process.cwd() + "/index.js")("@sentry/nextjs");
  const original = req.captureException;
  const captured: unknown[] = [];
  req.captureException = (err: unknown) => {
    captured.push(err);
    return "mock-event-id";
  };

  try {
    const errorObj = {
      response: {
        data: {
          message:
            "Payment system is currently unavailable. Please try again later.",
        },
      },
    };

    const msg = getChartAlertErrorMessage(errorObj, "Fallback error");
    assert.equal(
      msg,
      "Payment system is currently unavailable. Please try again later.",
    );
    assert.equal(captured.length, 1);

    // Calling it again on the same object should not trigger Sentry twice
    getChartAlertErrorMessage(errorObj, "Fallback error");
    assert.equal(captured.length, 1);

    // Other errors do not trigger Sentry
    const regularErr = {
      response: {
        data: {
          message: "Invalid train number",
        },
      },
    };
    getChartAlertErrorMessage(regularErr, "Fallback error");
    assert.equal(captured.length, 1);
  } finally {
    req.captureException = original;
  }
});

test("chart alert pricing handles all common PNR travel classes", () => {
  // AC classes
  assert.equal(chartAlertPriceForClass("1A"), 100);
  assert.equal(chartAlertPriceForClass("2A"), 100);
  assert.equal(chartAlertPriceForClass("3A"), 100);
  // Standard sleeper & chair classes
  assert.equal(chartAlertPriceForClass("SL"), 100);
  assert.equal(chartAlertPriceForClass("3E"), 100);
  assert.equal(chartAlertPriceForClass("CC"), 100);
  assert.equal(chartAlertPriceForClass("2S"), 100);
  // Case & whitespace insensitive
  assert.equal(chartAlertPriceForClass(" 3a "), 100);
  assert.equal(chartAlertPriceForClass(" sl "), 100);
});

test("isMobilePaymentDevice detects mobile user agents and client hints", () => {
  assert.equal(isMobilePaymentDevice(undefined), false);
  assert.equal(
    isMobilePaymentDevice({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      userAgentData: { mobile: true },
    }),
    true,
  );
  assert.equal(
    isMobilePaymentDevice({
      userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8)",
      userAgentData: { mobile: false },
    }),
    false,
  );
  assert.equal(
    isMobilePaymentDevice({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)",
    }),
    true,
  );
  assert.equal(
    isMobilePaymentDevice({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    }),
    false,
  );
});

test("isUsableUpiIntent accepts real UPI intents and rejects placeholder VPAs", () => {
  assert.equal(
    isUsableUpiIntent(
      "upi://pay?pa=merchant@okaxis&pn=LastBerth&am=49&tn=ref1&cu=INR",
    ),
    true,
  );
  assert.equal(
    isUsableUpiIntent(
      "upi://pay?pa=pay@lastberth&pn=LastBerth&am=49&tn=cmxxdwc8f&cu=INR",
    ),
    false,
  );
  assert.equal(
    isUsableUpiIntent("upi://pay?pa=PAY@LASTBERTH&am=49&cu=INR"),
    false,
  );
  assert.equal(isUsableUpiIntent("upi://pay?am=49&cu=INR"), false);
  assert.equal(isUsableUpiIntent("https://muzobox.com/pay/123"), false);
  assert.equal(isUsableUpiIntent(undefined), false);
});

test("launchUpiIntentWithFallback calls onFallback when app does not open and onOpened when hidden", async () => {
  const winTarget = new EventTarget();
  const docTarget = new EventTarget() as EventTarget & {
    visibilityState: string;
  };
  docTarget.visibilityState = "visible";

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  (globalThis as Record<string, unknown>).window = winTarget;
  (globalThis as Record<string, unknown>).document = docTarget;

  try {
    // 1. Falls back after timeout if page stays visible
    let opened = 0;
    let fallback = 0;
    const navigated: string[] = [];
    const cleanup1 = launchUpiIntentWithFallback("upi://pay?pa=ok@upi&am=49", {
      timeoutMs: 25,
      navigate: (u) => navigated.push(u),
      onOpened: () => opened++,
      onFallback: () => fallback++,
    });
    assert.deepEqual(navigated, ["upi://pay?pa=ok@upi&am=49"]);
    await new Promise((r) => setTimeout(r, 50));
    cleanup1();
    assert.equal(opened, 0);
    assert.equal(fallback, 1);

    // 2. Marks opened and skips fallback when visibility flips to hidden
    opened = 0;
    fallback = 0;
    const cleanup2 = launchUpiIntentWithFallback("upi://pay?pa=ok@upi&am=49", {
      timeoutMs: 40,
      navigate: () => {},
      onOpened: () => opened++,
      onFallback: () => fallback++,
    });
    docTarget.visibilityState = "hidden";
    docTarget.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 60));
    cleanup2();
    assert.equal(opened, 1);
    assert.equal(fallback, 0);

    // 3. Falls back immediately when navigate throws synchronously
    opened = 0;
    fallback = 0;
    const cleanup3 = launchUpiIntentWithFallback("upi://pay?pa=ok@upi&am=49", {
      timeoutMs: 1000,
      navigate: () => {
        throw new Error("blocked");
      },
      onOpened: () => opened++,
      onFallback: () => fallback++,
    });
    cleanup3();
    assert.equal(opened, 0);
    assert.equal(fallback, 1);
  } finally {
    (globalThis as Record<string, unknown>).window = origWindow;
    (globalThis as Record<string, unknown>).document = origDocument;
  }
});
