import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  isCompactPaywall,
  isPaywallCopyReady,
  resolvePaywallCopyVariant,
} from "./search-credits-paywall";

describe("paywall copy experiment", () => {
  test("keeps control for missing, inactive, and unknown flag values", () => {
    assert.equal(resolvePaywallCopyVariant(undefined), "control");
    assert.equal(resolvePaywallCopyVariant(false), "control");
    assert.equal(resolvePaywallCopyVariant(true), "control");
    assert.equal(resolvePaywallCopyVariant("control"), "control");
    assert.equal(resolvePaywallCopyVariant("variant-a"), "control");
  });

  test("accepts the simple and guarantee variants", () => {
    assert.equal(resolvePaywallCopyVariant("simple"), "simple");
    assert.equal(resolvePaywallCopyVariant("guarantee"), "guarantee");
    assert.equal(isCompactPaywall("control"), false);
    assert.equal(isCompactPaywall("simple"), true);
    assert.equal(isCompactPaywall("guarantee"), true);
  });

  test("treats loaded flags as ready even when the flag has no value", () => {
    assert.equal(isPaywallCopyReady(false, false, undefined, undefined), true);
    assert.equal(isPaywallCopyReady(true, false, undefined, undefined), false);
    assert.equal(isPaywallCopyReady(true, true, undefined, undefined), true);
    assert.equal(isPaywallCopyReady(true, false, true, "simple"), true);
  });
});
