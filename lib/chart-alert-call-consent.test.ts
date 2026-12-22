import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chartAlertCallConsentLabel,
  chartAlertCallSignupFields,
  chartAlertMobileConsentError,
} from "./chart-alert-call-consent";

test("consent label includes formatted chart time when available", () => {
  assert.equal(
    chartAlertCallConsentLabel("19:08"),
    "Call me around chart preparation (7:08 PM IST) if seats are found",
  );
  assert.equal(
    chartAlertCallConsentLabel(null),
    "Call me around chart preparation if seats are found",
  );
  assert.equal(
    chartAlertCallConsentLabel("Wed, Dec 22 at 7:08 PM"),
    "Call me around chart preparation (Wed, Dec 22 at 7:08 PM) if seats are found",
  );
});

test("consent requires a valid Indian mobile", () => {
  assert.equal(
    chartAlertMobileConsentError({ mobile: "", phoneCallConsent: true }),
    "Please enter your mobile number to receive a phone call.",
  );
  assert.match(
    chartAlertMobileConsentError({
      mobile: "12345",
      phoneCallConsent: true,
    }) ?? "",
    /valid 10-digit Indian mobile/,
  );
  assert.equal(
    chartAlertMobileConsentError({
      mobile: "9876543210",
      phoneCallConsent: true,
    }),
    null,
  );
  assert.equal(
    chartAlertMobileConsentError({ mobile: "", phoneCallConsent: false }),
    null,
  );
});

test("signup fields omit call consent unless the rollout is enabled", () => {
  assert.deepEqual(chartAlertCallSignupFields(false, "9876543210", true), {
    phoneCallConsent: false,
  });
  assert.deepEqual(chartAlertCallSignupFields(true, "9876543210", true), {
    mobile: "9876543210",
    phoneCallConsent: true,
  });
});
